import * as T from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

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
