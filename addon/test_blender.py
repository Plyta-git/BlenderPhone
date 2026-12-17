"""Run with blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python addon/test_blender.py"""
import base64
import json
from pathlib import Path
import socket
import sys
import tempfile
import time

import bpy

assert bpy.app.background and not bpy.data.filepath
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "BlenderPhone.zip"))
import blenderphone as bp

bp.register()
game = bp.game
original = bpy.context.scene
private = original.objects["Cube"]
private.name = "never-send-me"
assert bpy.ops.blenderphone.connect() == {"FINISHED"}
server = game.server


def request(payload, method="POST", host=None, origin="https://plyta-git.github.io", secret=None):
    body = json.dumps(payload)
    headers = [
        f"{method} /sync HTTP/1.1",
        f"Host: {host or '127.0.0.1:' + str(server.port)}",
        f"Origin: {origin}",
        f"Authorization: Bearer {secret or server.secret}",
        f"Content-Length: {len(body)}",
        "Content-Type: application/json",
    ]
    with socket.create_connection(("127.0.0.1", server.port), timeout=1) as client:
        client.sendall(("\r\n".join(headers) + "\r\n\r\n" + body).encode())
        for _ in range(10):
            bp.timer()
            if not server.clients:
                break
        return client.recv(65536)


msg = dict(session="t", phase="lobby", roundId="1", task="model", remaining=30_000, restrictions=[])


def sync(**changes):
    msg.update(changes)
    data = request(msg)
    assert b"200 OK" in data, data[:256]
    return json.loads(data.split(b"\r\n\r\n")[1])


assert b"204 No Content" in request({}, method='OPTIONS')
assert b"403 Forbidden" in request(msg, secret="wrong")
assert not request(msg, host="unsafe.host")
assert not request(msg, origin="https://plyta-git.github.io.fake")
sync()
assert bpy.context.scene == original
sync(phase="play", restrictions=list(bp.SHORTCUTS))
scene = bpy.context.scene
assert scene != original and not scene.objects and game.keys
area = next(area for area in bpy.context.screen.areas if area.type == 'VIEW_3D')
with bpy.context.temp_override(area=area):
    assert all(cls.poll(bpy.context) for cls in bp.blockers.values())
scene.collection.objects.link(private)
try:
    bp.glb.export(scene, game.old_ids, bp.glb.LIMIT)
    raise AssertionError("private object linked to game scene")
except ValueError:
    pass
scene.collection.objects.unlink(private)
bpy.ops.mesh.primitive_cube_add(location=(4, 5, 6))
obj = bpy.context.object
obj.name = "redacted"
obj.modifiers.new("Smooth", 'SUBSURF').levels = 1
mat = bpy.data.materials.new("secret")
if bpy.app.version < (5, 0, 0):
    mat.use_nodes = True
mat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value = (.1, .2, .3, 1)
obj.data.materials.append(mat)
bpy.ops.object.light_add(type='SUN')
bpy.ops.mesh.primitive_cube_add()
bpy.context.object.hide_set(True)
assert bpy.ops.blenderphone.submit() == {'FINISHED'}
assert not bpy.ops.blenderphone.submit.poll()
first = sync()["model"]
raw = base64.b64decode(first)
assert all(word not in raw for word in (b"secret", b"never-send-me", b"redacted", b"uri"))
items = bp.glb.parse(first)
assert len(items) == 2 and len(items[0][1]) == 26 and items[1][1] == "SUN"
assert abs(items[0][3][0][1][0] - .1) < .001
assert abs(sum(v.x for v in items[0][1])/26 - 4) < .001
assert 'model' not in sync(submitted=True)
assert 'model' not in sync(remaining=-20_000, phase='collect')
assert not game.keys
with bpy.context.temp_override(area=area):
    assert not any(cls.poll(bpy.context) for cls in bp.blockers.values())
# Check the GLB with Blender's independent built-in importer.
with tempfile.TemporaryDirectory() as testdir:
    path = Path(testdir) / "model.glb"
    path.write_bytes(raw)
    count = len(scene.objects)
    assert bpy.ops.import_scene.gltf(filepath=str(path)) == {'FINISHED'}
    assert len(scene.objects) >= count + 2
assert sync(roundId="2", mode="evolution", phase="play", submitted=False,
            previous=first, remaining=5_000) == {'loaded': '2'}
assert len(bpy.context.scene.objects) == 2 and bpy.context.scene != scene
assert 'model' not in sync(phase="grace", remaining=0)
assert game.clock()[0].endswith("20 s")
assert 'model' not in sync(phase="grace", remaining=-19_500)
assert not game.pending
auto = sync(phase="collect", remaining=-20_000)
assert auto["roundId"] == "2" and auto["model"]
assert len(bp.glb.parse(auto["model"])) == 2
assert 'model' not in sync(submitted=True)
sync(phase="gallery")
assert bpy.context.scene == original and original.objects.get("never-send-me") == private
sync(roundId="3", mode="sabotage", phase="play", submitted=False, remaining=1000)
assert game.keys
bpy.ops.mesh.primitive_cube_add()
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.subdivide()
edit_mesh = bp.glb.export(bpy.context.scene, game.old_ids, bp.glb.LIMIT)
assert len(bp.glb.parse(edit_mesh)[0][1]) == 26
assert bpy.context.mode == 'EDIT_MESH'
game.last = time.monotonic() - bp.HEARTBEAT - 1
game.due = time.monotonic() - 0.1
bp.timer()
assert game.server is None and not game.pending and not game.keys and bpy.context.scene == original
bp.unregister()
assert not bp.bindings
print("PASS: BlenderPhone ZIP, HTTP, privacy, GLB, countdown, key restrictions, heartbeat")
