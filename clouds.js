import * as T from 'three/webgpu'
import { Fn, If, Loop, Break, cameraPosition, dot, exp, float, normalize, positionWorld,
  smoothstep, texture3D, uniform, vec3, vec4 } from 'three/tsl'

export async function cloudLayer(sky) {
  const response = await fetch('./clouds.bin')
  if (!response.ok) throw new Error(`Cloud volume unavailable: ${response.status}`)
  const field = new Uint8Array(await response.arrayBuffer())
  if (field.length!==96**3) throw new Error('Invalid cloud volume')
  const volume = new T.Data3DTexture(field,96,96,96)
  volume.format = T.RedFormat
  volume.minFilter = volume.magFilter = T.LinearFilter
  volume.wrapS = volume.wrapT = volume.wrapR = T.RepeatWrapping
  volume.needsUpdate = true
  const offset = uniform(new T.Vector3())
  const cover = uniform(.54)
  const base = uniform(650), thickness = uniform(850)
  const tint = uniform(new T.Color())
  const fill = uniform(new T.Color())
  const haze = uniform(new T.Color())
  const baseSky = sky.material.colorNode
  const noise = p=>texture3D(volume,p,0).r
  const sun = sky.sunPosition
  sky.material.colorNode = Fn(()=>{
    const ray = normalize(positionWorld.sub(cameraPosition)).toVar()
    const skyRGB = baseSky.rgb.toVar()
    const trans = float(1).toVar()
    const light = vec3(0).toVar()
    // Intersect the weather-dependent layer from either side.
    const dy = ray.y.abs().max(.0001).mul(ray.y.greaterThanEqual(0).select(1,-1))
    const a = base.sub(cameraPosition.y).div(dy)
    const b = base.add(thickness).sub(cameraPosition.y).div(dy)
    const enter = a.min(b).max(0).toVar()
    const exit = a.max(b).min(12000).toVar()
    const step = exit.sub(enter).div(24).toVar()
    const threshold = float(.91).sub(cover.mul(.77))
    const glow = dot(ray,sun).max(0).pow(10)
    If(step.greaterThan(0).and(cover.greaterThan(0)),()=>{
      Loop(24,({i})=>{
        const t = enter.add(float(i).add(.5).mul(step)).toVar()
        const p = cameraPosition.add(ray.mul(t)).toVar()
        const h = p.y.sub(base).div(thickness)
        const profile = smoothstep(0,.18,h).mul(float(1).sub(smoothstep(.56,1,h)))
        const uvw = p.sub(offset).mul(vec3(.000108,.00024,.000108)).toVar()
        const shape = noise(uvw).mul(.84).add(noise(uvw.mul(3.9)).mul(.16))
        const density = smoothstep(threshold,threshold.add(.22),shape)
          .mul(profile).mul(float(1).sub(smoothstep(8000,12000,t))).toVar()
        const opacity = float(1).sub(exp(density.mul(step).mul(-.0035))).toVar()
        const shade = noise(uvw.add(sun.mul(.049))).sub(threshold).max(0)
        const direct = exp(shade.mul(-5)).mul(h.mul(.55).add(.45))
        const radiance = fill.add(tint.mul(direct).mul(glow.mul(1.7).add(1)))
        light.addAssign(radiance.mul(opacity).mul(trans))
        trans.mulAssign(float(1).sub(opacity))
        If(trans.lessThan(.015),()=>Break())
      })
    })
    const horizon = smoothstep(0,base.mul(.00014),ray.y.max(0))
    return vec4(haze.mul(float(1).sub(horizon)).add(skyRGB.mul(trans).add(light).mul(horizon)),1)
  })()
  return {offset,cover,tint,fill,haze,base,thickness}
}

export function rainField(scene) {
  const count = 4500
  const positions = new T.BufferAttribute(new Float32Array(count*6),3)
  const random = new Float32Array(count*3)
  for (let i=0;i<random.length;i++) random[i] = T.MathUtils.seededRandom(i===0?371:undefined)
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position',positions)
  const rain = new T.LineSegments(geometry,new T.LineBasicMaterial({
    color:0xc6deef,transparent:true,opacity:.32,depthWrite:false,
  }))
  rain.frustumCulled = false
  scene.add(rain)
  let elapsed = 0
  const wrap = T.MathUtils.euclideanModulo
  return (camera,wind,amount,dt)=>{
    rain.visible = amount>0
    if (!rain.visible) return
    elapsed += dt
    const n = Math.min(count,Math.ceil(count*Math.sqrt(amount/7)))
    geometry.setDrawRange(0,n*2)
    for (let i=0;i<n;i++) {
      const x = wrap(random[3*i]*60+elapsed*wind.x-camera.x,60)-30
      const z = wrap(random[3*i+1]*60+elapsed*wind.z-camera.z,60)-30
      const y = wrap(random[3*i+2]*36-elapsed*(8+i%4)-camera.y,36)-18
      positions.setXYZ(i*2,x,y,z)
      positions.setXYZ(i*2+1,x+wind.x*.023,y-.22,z+wind.z*.023)
    }
    rain.position.copy(camera)
    positions.needsUpdate = true
  }
}
