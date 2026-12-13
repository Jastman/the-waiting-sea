import * as T from 'three/webgpu'
import { uv, float, time, vec2, sin, smoothstep, texture, uniform } from 'three/tsl'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

// Only distort reflected light below the hull; all geometry and lighting
// in this shot come from the same Blender camera.
export async function animateWater(canvas) {
  const plate = await new T.TextureLoader().loadAsync('./harbor.webp')
  plate.colorSpace = T.SRGBColorSpace
  const renderer = new T.WebGPURenderer({canvas})
  await renderer.init()
  const camera = new T.OrthographicCamera(-1,1,1,-1,0,2)
  camera.position.z = 1
  const scene = new T.Scene()
  const scale = uniform(new T.Vector2())
  const offset = uniform(new T.Vector2())
  const p = uv().mul(scale).add(offset)
  const hull = smoothstep(.35,.4,p.x).mul(float(1).sub(smoothstep(.91,.93,p.x)))
  const depth = float(.51).sub(p.y).sub(hull.mul(p.x.mul(.18).add(.005)))
  const wave = sin(p.y.mul(413).add(time.mul(1.3)).add(sin(p.x.mul(56).sub(time))))
    .add(sin(p.y.mul(192).sub(time.mul(.79)).add(p.x.mul(31))))
  const material = new T.MeshBasicNodeMaterial()
  material.colorNode = texture(plate,p.add(vec2(0,wave.mul(.0019).mul(smoothstep(0,.22,depth)))))
  scene.add(new T.Mesh(new T.PlaneGeometry(2,2),material))
  new ResizeObserver(()=>{
    const w = canvas.clientWidth, h = canvas.clientHeight
    if (!w || !h) return
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.5))
    renderer.setSize(w,h,false)
    scale.value.set(Math.min(1,w/h/1.6),Math.min(1,1.6*h/w))
    offset.value.set((1-scale.value.x)*(innerWidth<=760 ? .66 : .5),(1-scale.value.y)/2)
  }).observe(canvas)
  let last = 0
  renderer.setAnimationLoop(now=>{
    if (now-last<40 || document.body.dataset.mode!=='harbor' || document.querySelector('dialog[open]')) return
    last = now
    renderer.render(scene,camera)
  })
}

let model
export async function inspect(dialog) {
  const canvas = dialog.querySelector('canvas')
  if (!model) {
    const renderer = new T.WebGPURenderer({ canvas, alpha:true, antialias:true })
    await renderer.init()
    const scene = new T.Scene()
    const gltf = await new GLTFLoader().loadAsync('./carrier.glb')
    const camera = new T.PerspectiveCamera(35,1,1,3000)
    const sun = new T.DirectionalLight(0xffd4a5,2.8)
    sun.position.set(100,160,120)
    scene.add(gltf.scene,sun,new T.HemisphereLight(0xfff3ed,0x7f939e,1.7))
    const controls = new OrbitControls(camera,canvas)
    controls.enablePan = false
    controls.minDistance = 65
    controls.maxDistance = 900
    controls.target.set(0,18,0)
    const draw = () => renderer.render(scene,camera)
    controls.addEventListener('change',draw)
    model = () => {
      camera.aspect = canvas.clientWidth/canvas.clientHeight
      camera.updateProjectionMatrix()
      renderer.setPixelRatio(Math.min(devicePixelRatio,2))
      renderer.setSize(canvas.clientWidth,canvas.clientHeight,false)
      camera.position.set(210,112,240).multiplyScalar(Math.max(1,1.5/camera.aspect))
      controls.update()
      draw()
    }
    new ResizeObserver(()=>{if(dialog.open) model()}).observe(canvas)
  }
  if (dialog.open) model()
}
