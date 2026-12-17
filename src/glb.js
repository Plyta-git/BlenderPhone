export const MAX = 6 * 1024 * 1024

// Validate on both ends. Never let a model initiate a fetch for another asset.
export function decode(model, limit = MAX) {
  if (typeof model !== 'string' || model.length > Math.ceil(limit/3)*4)
    throw Error('Model przekracza limit rozmiaru.')
  try {
    const bytes = Uint8Array.from(atob(model), c => c.charCodeAt(0))
    const view = new DataView(bytes.buffer)
    const word = i => view.getUint32(i,true)
    const check = test => { if (!test) throw Error() }
    check(bytes.length <= limit && word(0) === 0x46546c67 && word(4) === 2 && word(8) === bytes.length)
    const end = 20 + word(12)
    check(word(16) === 0x4e4f534a && word(end+4) === 0x004e4942 && end+8+word(end) === bytes.length)
    const doc = JSON.parse(new TextDecoder().decode(bytes.subarray(20,end)))
    check(doc.asset.version === '2.0' && doc.buffers.length === 1 && doc.buffers[0].byteLength <= word(end))
    check(!('uri' in doc.buffers[0]) && doc.meshes.length && doc.nodes.length <= 4096)
    for (const image of doc.images || []) {
      check(!('uri' in image) && ['image/jpeg','image/png','image/webp'].includes(image.mimeType))
    }
    const seen = new Set()
    let count = 0
    function visit(id, level) {
      check(level < 96 && Number.isInteger(id) && !seen.has(id))
      seen.add(id)
      const n = doc.nodes[id]
      if (n.mesh != null) {
        for (const p of doc.meshes[n.mesh].primitives) {
          count += doc.accessors[p.attributes.POSITION].count
          check(count <= 2000000)
        }
      }
      for (const child of n.children || []) visit(child,level+1)
    }
    for (const scene of doc.scenes) {
      seen.clear()
      for (const id of scene.nodes) visit(id,0)
    }
    check(count > 0)
    for (const a of doc.accessors) check(Number.isInteger(a.count) && a.count > 0 && a.count <= 2000000)
    return bytes.buffer
  } catch {
    throw Error('Wymagany samodzielny GLB 2.0 z siatką, bez zewnętrznych plików. Wyłącz kompresję i uprość model.')
  }
}
