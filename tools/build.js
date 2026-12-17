import {build} from 'esbuild'
import {readFileSync, writeFileSync} from 'node:fs'

for (const [name, contents] of Object.entries({
  peer: "export {Peer} from 'peerjs'",
  scene: `export {WebGLRenderer, Color, Group, Mesh, MeshStandardMaterial, MeshBasicMaterial,
    PerspectiveCamera, Scene, Box3, Vector3, DirectionalLight, HemisphereLight,
    SphereGeometry, CylinderGeometry, TorusGeometry, GridHelper, LoadingManager,
    ACESFilmicToneMapping, SRGBColorSpace} from 'three'
    export {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
    export {OrbitControls} from 'three/addons/controls/OrbitControls.js'
    export {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'`
})) {
  await build({stdin:{contents, resolveDir: process.cwd()}, bundle:true, format:'esm',
    minify:true, legalComments:'inline', outfile:'vendor/'+name+'.js'})
}
const licenses = ['three','peerjs','webrtc-adapter','sdp','eventemitter3','peerjs-js-binarypack'].map(name =>
  name+'\n'+readFileSync('node_modules/'+name+'/LICENSE'+(name==='webrtc-adapter'?'.md':''),'utf8'))
writeFileSync('vendor/LICENSES.txt', licenses.join('\n\n'))
