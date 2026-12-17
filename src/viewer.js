import * as T from '../vendor/scene.js'
import {decode} from './glb.js'

// A small hard-surface character. Memory uses reproducible variants of the toy.
function mascot(seed) {
  const body = new T.Group()
  const demo = seed == null
  let value = seed || 1
  const pick = arr=>arr[(value = (Math.imul(value,1664525)+1013904223)>>>0) % arr.length]
  const shell = demo ? 0x9970ff : pick([0xff7550,0x53b9ff,0xd584fc,0x28c99c,0xffbb33])
  const ink=0x211d38, ivory=0xfff0d7, orange=0xff6524, led=demo?0xc1ff39:pick([0xff8549,0xc1ff39,0x44fff8])
  function piece(parent,g,color,x,y,z,glow=false) {
    const m = new T.Mesh(g,glow ? new T.MeshBasicMaterial({color}) :
      new T.MeshStandardMaterial({color,roughness:.31,metalness:.1}))
    m.position.set(x,y,z)
    parent.add(m)
    return m
  }
  const box=(p,c,x,y,z,w,h,d,r=.075,glow)=>piece(p,new T.RoundedBoxGeometry(w,h,d,4,r),c,x,y,z,glow)
  const ball=(p,c,x,y,z,r)=>piece(p,new T.SphereGeometry(r,36,24),c,x,y,z)
  const tube=(p,c,x,y,z,r,h)=>piece(p,new T.CylinderGeometry(r,r,h,40),c,x,y,z)
  const head = new T.Group()
  head.position.y=.82
  head.rotation.z=.095
  body.add(head)
  box(head,shell,0,0,-.08,2.52,1.79,1.66,.44)
  box(head,ivory,0,0,.26,2.55,1.8,1.14,.42)
  box(head,ink,0,0,.677,2.31,1.51,.49,.33)
  box(head,0x11112a,0,0,.78,2.2,1.39,.33,.31)
  const eyes = demo?2:pick([1,2,3])
  for(let i=0;i<eyes;i++) {
    const x=(i-(eyes-1)/2)*(eyes===2?.94:.62)
    box(head,led,x,.08,.947,.205,.48,.07,.095,true)
  }
  if (eyes!==3) {
    for(let i=-1;i<=1;i++) box(head,led,i*.1,-.28+Math.abs(i)*.047,.955,.147,.069,.04,.025,true).rotation.z=i*.65
  }
  const aerial = demo?1:pick([0,1,2])
  for (let i=0;i<aerial;i++) {
    const x = aerial===1?.36:i===0?-.64:.64
    tube(head,ink,x,.93,0,.16,.15)
    tube(head,ivory,x,1.12,0,.055,.4)
    ball(head,orange,x,1.38,0,.19)
  }
  tube(body,ink,0,-.18,0,.42,.42)
  box(body,shell,0,-.89,0,1.59,1.27,1.16,.31)
  box(body,ivory,0,-.9,.45,1.38,.94,.33,.19)
  box(body,ink,-.13,-.88,.62,.75,.46,.085,.075)
  for(let i=0;i<3;i++) box(body,led,-.34+i*.21,-.88,.672,.113,.237,.04,.02,true)
  ball(body,orange,.42,-.87,.612,.134)
  const arms = demo ? 1 : pick([-1,0,1,2])
  for(const s of [-1,1]) {
    tube(head,ink,1.27*s,0,0,.49,.17).rotation.z=Math.PI/2
    tube(head,shell,1.37*s,0,0,.4,.18).rotation.z=Math.PI/2
    tube(head,orange,1.48*s,0,0,.22,.07).rotation.z=Math.PI/2
    const leg = new T.Group()
    body.add(leg)
    leg.position.set(.44*s,-1.47,0)
    leg.rotation.x=s*.29
    leg.rotation.z=s*.16
    tube(leg,ink,0,-.15,0,.246,.45)
    box(leg,ivory,0,-.52,.07,.69,.6,.87,.19)
    box(leg,shell,0,-.754,.07,.685,.21,.87,.1)
    const arm = new T.Group()
    body.add(arm)
    const wave=arms===s||arms===2
    arm.position.set(.85*s,-.68,0)
    arm.rotation.z=s*(wave?1.87:.56)
    arm.rotation.x=-.38
    ball(arm,ink,0,0,0,.31)
    tube(arm,ivory,0,-.42,0,.255,.54)
    tube(arm,shell,0,-.66,0,.286,.19)
    ball(arm,ink,0,-.86,0,.22)
    const claw = new T.Group()
    arm.add(claw)
    claw.position.y=-1
    claw.rotation.z=s*(wave?.74:-.65)
    box(claw,orange,0,-.1,0,.64,.34,.47,.13)
    for (const f of [-1,1]) box(claw,orange,.23*f,-.316,0,.185,.42,.42,.08).rotation.z=f*.2
  }
  return body
}

function disposeTree(tree) {
  tree.traverse(n=>{
    n.geometry?.dispose()
    for (const m of [n.material].flat()) if (m) {
      for (const v of Object.values(m)) if (v?.isTexture) {v.dispose(); v.source?.data?.close?.()}
      m.dispose()
    }
  })
}

export function show(element,{model,parts,memory}={}) {
  const demo = !model && !parts && memory == null
  const scene = new T.Scene(), group = new T.Group()
  scene.add(group)
  let renderer
  try {renderer = new T.WebGLRenderer({alpha:true,antialias:true})}
  catch {
    element.textContent = 'Włącz WebGL 2, aby oglądać obiekty w 3D.'
    return ()=>{}
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio,2))
  const canvas = renderer.domElement
  canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none'
  element.replaceChildren(canvas)
  const camera = new T.PerspectiveCamera(33,1,.01,1000)
  const controls = new T.OrbitControls(camera,canvas)
  controls.enablePan = false
  controls.enableDamping = true
  controls.enableZoom = !demo
  const light=(color,intensity,x,y,z)=>{
    const l=new T.DirectionalLight(color,intensity)
    l.position.set(x,y,z)
    scene.add(l)
  }
  scene.add(new T.HemisphereLight(0xfffaff,0x9284da,1.48))
  light(0xffefe0,2.3,-4,6,4)
  light(0xc1c5ff,1.15,5,2,1)
  light(0xb898ff,3.8,1,3,-4)
  let stopped=false, fitted=false, frame, toy
  function resize() {
    const w=element.clientWidth || 1,h=element.clientHeight || 1
    renderer.setSize(w,h,false)
    camera.aspect=w/h
    if (!fitted || demo) {
      const distance = (demo ? 9.55 : 11.6) / Math.min(1,camera.aspect*(demo?1.09:1))
      camera.position.set(demo?.43:.48,demo?.23:.32,1).setLength(distance)
      controls.minDistance=1
      controls.maxDistance=distance*5
      fitted=w>1 && h>1
    }
    camera.updateProjectionMatrix()
    controls.update()
  }
  resize()
  const motion = demo && !matchMedia('(prefers-reduced-motion: reduce)').matches
  let dirty = true
  controls.addEventListener('change',()=>dirty=true)
  function animate(ms) {
    if(stopped) return
    frame = requestAnimationFrame(animate)
    if (motion && toy) {
      toy.position.y=Math.sin(ms*.002)*.085
      toy.rotation.y=Math.sin(ms*.001)*.17
      toy.rotation.z=-.105+Math.sin(ms*.0014)*.035
    }
    controls.update()
    if (dirty || motion) renderer.render(scene,camera)
    dirty=false
  }
  const resizer = new ResizeObserver(()=>{resize(); dirty=true})
  resizer.observe(element)
  async function load() {
    if (parts || model) {
      const manager=new T.LoadingManager()
      manager.setURLModifier(url=>{if (!url.startsWith('blob:')) throw Error();return url})
      const loader=new T.GLTFLoader(manager)
      for (const [i,data] of (parts || [model]).entries()) {
        if (!data) continue
        const gltf=await loader.parseAsync(decode(data),'')
        if (stopped) {disposeTree(gltf.scene);return}
        gltf.scene.position.y+=2*i
        group.add(gltf.scene)
      }
      const bounds=new T.Box3().setFromObject(group)
      const size=bounds.getSize(new T.Vector3())
      const scale=5.65/size.length()
      if (!Number.isFinite(scale)) throw Error()
      group.scale.setScalar(scale)
      group.position.copy(bounds.getCenter(new T.Vector3())).multiplyScalar(-scale)
    } else {
      toy = mascot(memory)
      group.add(toy)
    }
    animate(0)
  }
  load().catch(()=>{if (!stopped) element.textContent='Nie można wyświetlić modelu. Sprawdź format GLB i kompresję.'})
  return ()=>{
    stopped=true
    resizer.disconnect()
    cancelAnimationFrame(frame)
    controls.dispose()
    disposeTree(scene)
    renderer.dispose()
    renderer.forceContextLoss()
    canvas.remove()
  }
}
