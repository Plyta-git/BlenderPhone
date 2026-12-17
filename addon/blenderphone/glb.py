"""A narrow, self-contained GLB subset. Never resolve URIs or send Blender metadata."""
import base64
import json
import math
import struct
from collections import defaultdict

import bpy
from mathutils import Matrix, Quaternion, Vector

LIMIT = 6 * 1024 * 1024
Y_UP = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))
Z_UP = Y_UP.transposed()
LIGHTS = "KHR_lights_punctual"


def material_info(mat):
    color = (0.65, 0.65, 0.65, 1)
    roughness, metallic = 0.6, 0
    if mat:
        color, roughness, metallic = mat.diffuse_color, mat.roughness, mat.metallic
        if mat.node_tree:
            for node in mat.node_tree.nodes:
                if node.type == 'BSDF_PRINCIPLED':
                    color = node.inputs['Base Color'].default_value
                    roughness = node.inputs['Roughness'].default_value
                    metallic = node.inputs['Metallic'].default_value
                    break
    return {"doubleSided": True, "pbrMetallicRoughness": {
        "baseColorFactor": [min(1.0, max(0, c)) for c in color[:3]] + [1.0],
        "roughnessFactor": roughness, "metallicFactor": metallic}}


def check_isolation(scene, initial_ids):
    # Reject indirect references too, e.g. a Boolean using a private object.
    blocked = set(initial_ids)
    for other in bpy.data.scenes:
        if other != scene:
            for obj in other.objects:
                blocked.add(obj.session_uid)
                if obj.data:
                    blocked.add(obj.data.session_uid)
    refs = defaultdict(list)
    for target, owners in bpy.data.user_map().items():
        for owner in owners:
            refs[owner].append(target)
    todo, seen = list(scene.objects), set()
    while todo:
        item = todo.pop()
        if item in seen:
            continue
        seen.add(item)
        if item.session_uid in blocked or item.library:
            raise ValueError("Usuń powiązania z innymi scenami lub bibliotekami")
        todo.extend(refs[item])


def initial_ids():
    return {item.session_uid for table in (bpy.data.scenes, bpy.data.objects,
            bpy.data.meshes, bpy.data.curves, bpy.data.lights) for item in table}


def export(scene, old_ids, limit):
    if bpy.context.scene != scene:
        raise ValueError("Wróć do sceny gry")
    check_isolation(scene, old_ids)
    visible = [obj for obj in scene.objects if obj.visible_get()]
    for obj in visible:
        if obj.mode == 'EDIT':
            obj.update_from_editmode()
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    binary, lights, material_ids = bytearray(), [], {}
    doc = {"asset": {"version": "2.0"}, "scene": 0, "scenes": [{"nodes": []}],
           "nodes": [], "meshes": [], "accessors": [], "bufferViews": [], "materials": []}

    def accessor(values, positions=False):
        start = len(binary)
        count = len(values)
        if start + count * (12 if positions else 4) > limit:
            raise ValueError("Za duży model • uprość siatkę")
        if positions:
            for v in values:
                binary.extend(struct.pack('<3f', *v))
        else:
            binary.extend(struct.pack(f'<{count}I', *values))
        index = len(doc["accessors"])
        doc["bufferViews"].append({"buffer": 0, "byteOffset": start,
                                   "byteLength": len(binary) - start,
                                   "target": 34962 if positions else 34963})
        info = {"bufferView": index, "componentType": 5126 if positions else 5125,
                "count": count, "type": "VEC3" if positions else "SCALAR"}
        if positions:
            info["min"] = [min(v[i] for v in values) for i in range(3)]
            info["max"] = [max(v[i] for v in values) for i in range(3)]
        doc["accessors"].append(info)
        return index

    for source in visible:
        obj = source.evaluated_get(deps)
        transform = Y_UP @ obj.matrix_world
        if obj.type == 'LIGHT':
            light = obj.data
            kind = {'SUN': 'directional', 'SPOT': 'spot'}.get(light.type, 'point')
            q = transform.to_quaternion()
            node = {"extensions": {LIGHTS: {"light": len(lights)}},
                    "translation": list(transform.translation), "rotation": [q.x, q.y, q.z, q.w]}
            lights.append({"type": kind, "color": list(light.color),
                           "intensity": max(0, light.energy)})
        elif obj.type in {'MESH', 'CURVE', 'SURFACE', 'FONT'}:
            mesh = obj.to_mesh()
            if mesh is None:
                continue
            try:
                mesh.calc_loop_triangles()
                if not mesh.loop_triangles:
                    continue
                if (len(mesh.vertices) + len(mesh.loop_triangles)) * 12 + len(binary) > limit:
                    raise ValueError("Za duży model • uprość siatkę")
                positions = accessor([transform @ v.co for v in mesh.vertices], True)
                grouped = defaultdict(list)
                reverse = transform.determinant() < 0
                for tri in mesh.loop_triangles:
                    indices = tri.vertices[:]
                    grouped[tri.material_index].extend(indices[::-1] if reverse else indices)
                primitives = []
                for slot, faces in grouped.items():
                    mat = obj.material_slots[slot].material if slot < len(obj.material_slots) else None
                    if mat not in material_ids:
                        material_ids[mat] = len(doc["materials"])
                        doc["materials"].append(material_info(mat))
                    primitives.append({"attributes": {"POSITION": positions},
                                       "indices": accessor(faces), "material": material_ids[mat]})
                node = {"mesh": len(doc["meshes"])}
                doc["meshes"].append({"primitives": primitives})
            finally:
                obj.to_mesh_clear()
        else:
            continue
        doc["scenes"][0]["nodes"].append(len(doc["nodes"]))
        doc["nodes"].append(node)
    if not doc["meshes"]:
        raise ValueError("Brak widocznych powierzchni w scenie gry")
    if lights:
        doc["extensionsUsed"] = [LIGHTS]
        doc["extensions"] = {LIGHTS: {"lights": lights}}
    doc["buffers"] = [{"byteLength": len(binary)}]
    data = json.dumps(doc, allow_nan=False, separators=(',', ':')).encode()
    data += b' ' * (-len(data) % 4)
    length = 28 + len(data) + len(binary)
    if length > limit:
        raise ValueError("Za duży model • uprość siatkę")
    raw = (struct.pack('<4sIII4s', b'glTF', 2, length, len(data), b'JSON') + data
           + struct.pack('<I4s', len(binary), b'BIN\0') + binary)
    return base64.b64encode(raw).decode('ascii')


def ensure(condition):
    if not condition:
        raise ValueError("Nieobsługiwany lub uszkodzony GLB")


def numbers(values, count, bound=1e7):
    ensure(len(values) == count and all(isinstance(n, (float, int)) and abs(n) <= bound for n in values))
    return values


def at(table, index):
    ensure(type(index) is int and 0 <= index < len(table))
    return table[index]


def parse(encoded):
    raw = base64.b64decode(encoded, validate=True)
    magic, version, size, n, tag = struct.unpack_from('<4sIII4s', raw)
    ensure((magic, version, size, tag) == (b'glTF', 2, len(raw), b'JSON') and size <= LIMIT)
    doc = json.loads(raw[20:20+n])
    length, tag = struct.unpack_from('<I4s', raw, 20+n)
    ensure(tag == b'BIN\0' and length == size - n - 28)
    binary = memoryview(raw)[28+n:]
    budget = LIMIT
    # Cap expansion of unindexed primitives, repeated accessors and material slots.
    triangles, slot_count = 0, 0

    def read(index, positions=False):
        nonlocal budget
        acc = at(doc['accessors'], index)
        view = at(doc['bufferViews'], acc['bufferView'])
        ensure(view['buffer'] == 0 and 'sparse' not in acc)
        if positions:
            ensure(acc['type'] == 'VEC3' and acc['componentType'] == 5126)
            fmt = struct.Struct('<3f')
        else:
            ensure(acc['type'] == 'SCALAR')
            fmt = struct.Struct({5121: '<B', 5123: '<H', 5125: '<I'}[acc['componentType']])
        offset = view.get('byteOffset', 0) + acc.get('byteOffset', 0)
        stride, count = view.get('byteStride', fmt.size), acc['count']
        budget -= count * (12 if positions else 4)
        ensure(budget >= 0 and count > 0 and stride >= fmt.size and offset >= 0
               and offset + (count - 1) * stride + fmt.size <= length)
        return [fmt.unpack_from(binary, offset + i*stride) for i in range(count)]

    items, visited = [], set()

    def visit(index, parent, depth):
        nonlocal triangles, slot_count
        ensure(depth < 64 and index not in visited and len(visited) < 2048)
        visited.add(index)
        node = at(doc['nodes'], index)
        if 'matrix' in node:
            v = numbers(node['matrix'], 16)
            local = Matrix([v[i:i+4] for i in range(0, 16, 4)]).transposed()
        else:
            rot = numbers(node.get('rotation', [0, 0, 0, 1]), 4, 1.01)
            local = Matrix.LocRotScale(Vector(numbers(node.get('translation', [0]*3), 3)),
                    Quaternion((rot[3], *rot[:3])), Vector(numbers(node.get('scale', [1]*3), 3)))
        world = parent @ local
        for row in world:
            numbers(row, 4)
        if 'mesh' in node:
            vertices, faces, slots, cached = [], [], [], {}
            for primitive in at(doc['meshes'], node['mesh'])['primitives']:
                ensure(primitive.get('mode', 4) == 4 and len(slots) < 1024)
                position = primitive['attributes']['POSITION']
                if position not in cached:
                    points = read(position, True)
                    cached[position] = (len(vertices), len(points))
                    vertices.extend(numbers(world @ Vector(numbers(p, 3)), 3) for p in points)
                start, count = cached[position]
                if 'indices' in primitive:
                    indices = [i + start for i, in read(primitive['indices'])]
                    ensure(min(indices) >= start and max(indices) < start + count)
                else:
                    indices = range(start, start + count)
                triangles += len(indices) // 3
                slot_count += 1
                ensure(len(indices) % 3 == 0 and triangles <= 524288 and slot_count <= 4096)
                faces.extend(indices[i:i+3] for i in range(0, len(indices), 3))
                mat = primitive.get('material')
                info = {} if mat is None else at(doc['materials'], mat).get('pbrMetallicRoughness', {})
                color = numbers(info.get('baseColorFactor', [1]*4), 4, 1)
                params = numbers([info.get('roughnessFactor', 1), info.get('metallicFactor', 1)], 2, 1)
                slots.append((mat, color, params, len(indices)//3))
            if faces:
                items.append(('MESH', vertices, faces, slots))
        if LIGHTS in node.get('extensions', {}):
            lamp = at(doc['extensions'][LIGHTS]['lights'], node['extensions'][LIGHTS]['light'])
            kind = {'directional': 'SUN', 'point': 'POINT', 'spot': 'SPOT'}[lamp['type']]
            color = numbers(lamp.get('color', [1]*3), 3, 1)
            energy, = numbers([lamp.get('intensity', 1)], 1)
            items.append(('LIGHT', kind, world, (color, energy)))
        for child in node.get('children', []):
            visit(child, world, depth+1)

    for index in at(doc['scenes'], doc.get('scene', 0))['nodes']:
        visit(index, Z_UP, 0)
    ensure(any(item[0] == 'MESH' for item in items))
    return items


def load(scene, encoded):
    materials = {}
    for kind, a, b, attrs in parse(encoded):
        if kind == 'MESH':
            data = bpy.data.meshes.new("Forma")
            data.from_pydata(a, [], b)
            indices = []
            for slot, (key, color, params, count) in enumerate(attrs):
                if key not in materials:
                    mat = bpy.data.materials.new("Kolor")
                    mat.diffuse_color = color
                    mat.roughness, mat.metallic = params
                    if bpy.app.version < (5, 0, 0):
                        mat.use_nodes = True
                    node = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
                    node.inputs['Base Color'].default_value = color
                    node.inputs['Roughness'].default_value, node.inputs['Metallic'].default_value = params
                    materials[key] = mat
                data.materials.append(materials[key])
                indices.extend([slot]*count)
            data.polygons.foreach_set('material_index', indices)
            data.validate()
            data.update()
        else:
            data = bpy.data.lights.new("Światło", a)
            data.color, data.energy = attrs
        obj = bpy.data.objects.new(data.name, data)
        scene.collection.objects.link(obj)
        if kind == 'LIGHT':
            obj.matrix_world = b
