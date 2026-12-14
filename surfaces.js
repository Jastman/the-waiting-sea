import * as T from 'three/webgpu'
import { equirectUV, reflectVector, texture as sample, vec3 } from 'three/tsl'

const palettes = new Set(['c64e2e','96301d','ec7032','2a5966','163348','567789','b8b7a2','793e2f','236660','cdac72'])
const stackRows = [91,119,147,191,219]

export function stencil(parent,text,width,height,x,y,z,side,ink='#e9e6d6') {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = ink
  ctx.font = 'bold 106px monospace'
  ctx.textAlign = 'center'
  ctx.fillText(text,512,101,980)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const marking = new T.Mesh(new T.PlaneGeometry(width,height),
    new T.MeshStandardMaterial({map,alphaTest:.35,roughness:.82,polygonOffset:true,polygonOffsetFactor:-1}))
  marking.position.set(x,y,z*side)
  marking.rotation.y = side<0?Math.PI:0
  parent.add(marking)
}

export async function loadSurfaces() {
  const loader = new T.TextureLoader()
  const [apron,paint,corrugated,twill,pores,probe] = await Promise.all([
    'apron','paint','corrugated','twill','pores','quay-probe',
  ].map(async name=>{
    const map = await loader.loadAsync(`./${name}.webp`)
    map.wrapS = map.wrapT = T.RepeatWrapping
    map.anisotropy = 4
    map.flipY = false
    return map
  }))
  probe.colorSpace = T.SRGBColorSpace
  probe.flipY = true
  probe.wrapT = T.ClampToEdgeWrapping
  function texture(mesh,map,scale) {
    mesh.material.map = map
    mesh.material.bumpMap = map
    mesh.material.bumpScale = scale
    const geo = mesh.geometry
    if (geo.hasAttribute('uv')) return
    const {position:p,normal:n} = geo.attributes
    const uv = new T.BufferAttribute(new Float32Array(p.count*2),2)
    const yard = mesh.name.endsWith('Stacks')
    const lift = mesh.name.startsWith('Lift')
    for(let i=0;i<p.count;i++){
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
      const end = Math.abs(n.getX(i))>.9, roof = Math.abs(n.getY(i))>.9
      if (map===corrugated) {
        // Reconstruct the local panel from the seeded Blender bay and tier spacing.
        const dx = lift?x:yard?x-Math.round(x/14)*14:x+132-Math.round((x+132)/12.6)*12.6
        const dy = lift?y-1.33:yard?y-4.36-Math.round((y-4.36)/2.71)*2.71:
          y-16.87-Math.round((y-16.87)/2.79)*2.79
        const row = yard?stackRows.find(r=>-z>=r-1.23 && -z<r+12):0
        const pitch = yard?2.6:2.48
        const center = yard?row:1.24
        const dz = lift?z:z+center-Math.round((z+center)/pitch)*pitch
        const u = end?dz/2.44:dx/12.28
        uv.setXY(i,(end ? .75 : .25)+T.MathUtils.clamp(u,-.495,.495)*.5,
          .5+T.MathUtils.clamp(roof?dz/2.44:dy/2.7,-.495,.495))
      } else {
        const size = map===pores ? .14 : map===twill ? .24 : mesh.name==='Shore'?90:map===apron?16:4
        uv.setXY(i,(end?z:x)/size,(roof?-z:y)/size)
      }
    }
    geo.setAttribute('uv',uv)
  }
  return {
    vessel(root) {
      root.traverse(o=>{
        if (!o.isMesh) return
        if (palettes.has(o.material.name)) texture(o,corrugated,.36)
        else texture(o,paint,.12)
      })
    },
    terminal(mesh,yaw) {
      const name = mesh.name
      if (name==='CabGlass' || name==='Windscreen') {
        mesh.material = new T.MeshStandardMaterial({
          color:0x779ea2,transparent:true,opacity:.16,roughness:.2,depthWrite:false,
        })
      } else if (name==='Visor') {
        // One local panorama, reprojected as the head and camera turn.
        const lens = new T.MeshStandardNodeMaterial({roughness:.16})
        const local = reflectVector.transformDirection(new T.Matrix4().makeRotationY(-yaw))
        lens.colorNode = sample(probe,equirectUV(local)).rgb.mul(vec3(.3,.52,.63)).add(.016)
        mesh.material = lens
      } else if (['Head','Neck','Ears','Hand'].includes(name)) {
        texture(mesh,pores,.0004)
        mesh.material.roughness = .58
      } else if (/^(Worker|Glove|Trouser)$|Jacket$|Sleeve$|Cuff$|Thigh$|Shin$|Cap$/.test(name)) {
        texture(mesh,twill,.001)
      } else if (/^(Hardhat|HelmetTrim|Headset|Boot|Beard|Hair\d|Rank\d)$/.test(name)) {
        mesh.material.roughness = .55
      } else if (name==='Pavement' || name==='Shore' || name==='SatelliteApron') texture(mesh,apron,.45)
      else if (name.endsWith('Stacks') || name.startsWith('Lift')) texture(mesh,corrugated,.36)
      else if (name!=='District') texture(mesh,paint,.14)
    },
  }
}
