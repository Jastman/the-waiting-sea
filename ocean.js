import * as T from 'three/webgpu'
import { Fn, If, cameraPosition, cameraViewMatrix, dot, exp, float, dFdx, dFdy, mix, normalize,
  positionLocal, positionWorld, reflector, smoothstep, texture, uniform, vec2, vec3, vec4 } from 'three/tsl'
import { createSpectrum } from './spectrum.js'

export function createOcean(renderer,scene,camera,geometry,detail) {
  const spectrum = createSpectrum(renderer)
  const material = new T.MeshBasicNodeMaterial()
  const mesh = new T.Mesh(geometry,material)
  const mirror = reflector({resolutionScale:.75,generateMipmaps:true})
  mirror.target.rotation.x = -Math.PI/2
  mesh.add(mirror.target)
  // Three flips mirror UVs but copies the off-axis ship-card projection unchanged.
  const reflectedCamera = mirror.reflector.getVirtualCamera(camera)
  scene.onBeforeRender = (renderer,scene,view)=>{
    if (view!==reflectedCamera) return
    view.projectionMatrix.elements[8] = -camera.projectionMatrix.elements[8]
    view.projectionMatrixInverse.copy(view.projectionMatrix).invert()
  }
  detail.wrapS = detail.wrapT = T.RepeatWrapping
  detail.anisotropy = 8
  const sun = uniform(new T.Vector3())
  const radiance = uniform(new T.Color())
  const light = uniform(1)
  const rain = uniform(0)
  const offset = uniform(new T.Vector2())
  const origin = uniform(new T.Vector2())
  const wakes = Array.from({length:2},()=>({
    stern:uniform(new T.Vector2()),axis:uniform(new T.Vector2()),strength:uniform(0),
  }))
  const center = new T.Vector3()
  const sample = (band,p)=>texture(band.map,p.div(band.span).add(.5/band.map.image.width),0)

  material.positionNode = Fn(()=>{
    const p = positionLocal.xz.add(origin)
    const distance = positionLocal.xz.length()
    const long = sample(spectrum.bands[0],p).toVar()
    const short = sample(spectrum.bands[1],p)
    const height = long.x.mul(smoothstep(0,1,float(1300).sub(distance).div(990)))
      .add(short.x.mul(float(1).sub(smoothstep(35,215,distance))))
    const displaced = positionLocal.xz.sub(long.zw.mul(1.1))
    return vec3(displaced.x,height,displaced.y)
  })()

  material.colorNode = Fn(()=>{
    const p = positionWorld.xz
    const eye = normalize(cameraPosition.sub(positionWorld)).toVar()
    const distance = cameraPosition.sub(positionWorld).length().toVar()
    // A slanted pixel covers more wavelengths toward the horizon. Return
    // unresolved slope energy to the microfacet lobe rather than losing it.
    const footprint = dFdx(p).length().mul(dFdy(p).length()).sqrt().toVar()
    const field = vec4(0).toVar()
    const variance = spectrum.roughness.toVar()
    for (const band of spectrum.bands) {
      const weight = float(1).sub(smoothstep(.65,5.2,footprint.mul(band.kMax)))
      field.addAssign(sample(band,p).mul(weight))
      variance.addAssign(band.variance.mul(float(1).sub(weight.mul(weight))))
    }
    const ripples = texture(detail,p.mul(.052).add(offset)).xy
      .add(texture(detail,vec2(p.y,p.x.negate()).mul(.119).sub(offset.mul(1.46))).xy).sub(1)
    const fine = ripples.mul(rain.mul(.32).add(.21)).mul(float(1).sub(smoothstep(.1,1.7,footprint)))
    const slope = field.zw.add(fine).toVar()
    const normal = normalize(vec3(slope.x.negate(),1,slope.y.negate())).toVar()
    const facing = dot(normal,eye).clamp(0,1)
    const fresnel = float(1).sub(facing).pow(5).mul(.98).add(.02)
    const viewSlope = cameraViewMatrix.mul(vec4(normal.x,0,normal.z,0)).xyz
    const distortion = vec2(viewSlope.x.mul(-.095),viewSlope.z.mul(.32))
      .mul(float(1).sub(smoothstep(1200,6500,distance)))
    mirror.uvNode = mirror.uvNode.add(distortion).clamp(.001,.999)
    mirror.levelNode = variance.sqrt().mul(7).add(smoothstep(500,5000,distance).mul(2))
    const reflected = mirror.rgb.toVar()
    const waterBody = mix(vec3(.004,.015,.031),vec3(.012,.052,.075),
      field.x.mul(1.25).add(.35).clamp(0,1)).mul(light)
    const half = normalize(eye.add(sun))
    const alignment = dot(half,normal).clamp(0,1)
    const sigma = variance.add(.001).add(rain.mul(.007))
    const glint = exp(alignment.sub(1).mul(2).div(sigma)).div(sigma)
      .mul(sun.y.max(0).sqrt()).mul(fresnel).mul(smoothstep(.008,.12,eye.y))
    const foam = smoothstep(.38,.63,field.y).mul(smoothstep(.03,.22,field.x)).toVar()
    // Propeller wash and diverging foam lines ride the displaced wave surface.
    for (const {stern,axis,strength} of wakes) {
      If(strength.greaterThan(0),()=>{
        const delta = stern.sub(p)
        const aft = dot(delta,axis)
        const lateral = dot(delta,vec2(axis.y,axis.x.negate())).add(ripples.x.mul(8)).abs()
        const width = aft.max(0).mul(.09).add(7)
        const wash = float(1).sub(smoothstep(0,width,lateral))
        const edge = lateral.sub(aft.mul(.22).add(15)).abs()
        const trail = wash.add(float(1).sub(smoothstep(0,6,edge)).mul(.5))
        const fade = smoothstep(-10,8,aft).mul(float(1).sub(smoothstep(20,430,aft)))
        foam.addAssign(trail.mul(fade).mul(strength).mul(ripples.y.add(.36).clamp(0,.85)))
      })
    }
    const surface = mix(waterBody,reflected,fresnel).add(radiance.mul(glint))
    return mix(surface,vec3(.73,.81,.82).mul(light),foam.min(1))
  })()

  const wind = new T.Vector3()
  let seconds = 0
  return {
    mesh,
    weather(vector,dir,color,daylight,cover,wet) {
      if (!wind.equals(vector) || seconds===0) {
        wind.copy(vector)
        spectrum.wind(wind)
      }
      sun.value.copy(dir)
      radiance.value.copy(color).multiplyScalar(1.4*daylight*(1-cover**2))
      light.value = .035+daylight*(1-.52*cover)
      rain.value = wet
    },
    update(camera,dt,sailing=[]) {
      const nearby = sailing.filter(v=>v.pose.speed>.2)
      for (const vessel of nearby) vessel.distance = vessel.model.getWorldPosition(center).distanceTo(camera)
      nearby.sort((a,b)=>a.distance-b.distance)
      wakes.forEach(({stern,axis,strength},i)=>{
        const ship = nearby[i]
        strength.value = 0
        if (!ship || ship.distance>2200) return
        const model = ship.model
        model.getWorldPosition(center)
        const yaw = model.rotation.y+model.parent.parent.rotation.y
        axis.value.set(Math.cos(yaw),-Math.sin(yaw))
        stern.value.set(center.x,center.z).addScaledVector(axis.value,-ship.length*.48)
        strength.value = Math.min(1,ship.pose.speed/3.5)
      })
      // Snap by metres to avoid moving the sampling grid with every camera tremor.
      mesh.position.set(Math.round(camera.x),0,Math.round(camera.z))
      origin.value.set(mesh.position.x,mesh.position.z)
      offset.value.x -= dt*wind.x*.005
      offset.value.y -= dt*wind.z*.005
      seconds += dt
      spectrum.update(seconds)
    },
  }
}
