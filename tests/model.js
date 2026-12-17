// Self-contained, generated tetrahedron. No user files are used in tests.
export function tetra(red = 1, extra = {}) {
  const pos = new Float32Array([0,2,0,-1,0,1,1,0,1, 0,2,0,1,0,1,0,0,-1,
    0,2,0,0,0,-1,-1,0,1, -1,0,1,0,0,-1,1,0,1])
  const text = JSON.stringify({asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0}],
    meshes:[{primitives:[{attributes:{POSITION:0},material:0}]}],
    materials:[{doubleSided:true,pbrMetallicRoughness:{baseColorFactor:[red,.3,1,1],metallicFactor:0}}],
    buffers:[{byteLength:pos.byteLength}],bufferViews:[{buffer:0,byteLength:pos.byteLength}],
    accessors:[{bufferView:0,componentType:5126,count:12,type:'VEC3',min:[-1,0,-1],max:[1,2,1]}],...extra})
  const json=Buffer.from(text.padEnd(Math.ceil(text.length/4)*4))
  const header = (...nums)=>Buffer.from(new Uint32Array(nums).buffer)
  return Buffer.concat([header(0x46546c67,2,json.length+pos.byteLength+28,json.length,0x4e4f534a),
    json,header(pos.byteLength,0x004e4942),Buffer.from(pos.buffer)])
}
