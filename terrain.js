import * as T from 'three/webgpu'
import { cesium, ionConfig } from './ion.js'

// Keep the complete terminal and both harbor entrances out of the terrain grid.
export function inland(lon,lat) {
  return lat>33.793 || (lon< -118.302 && lat>33.705) || (lon> -118.105 && lat>33.765)
}

export async function addBackdrop(scene,port,origin) {
  const {accessToken} = await ionConfig()
  if (!accessToken) return
  const [C,response] = await Promise.all([cesium(),fetch('./shore.json')])
  if (!response.ok) throw new Error('Missing land mask')
  const land = await response.json()
  const resource = await C.IonResource.fromAssetId(1,{accessToken})
  const provider = await C.CesiumTerrainProvider.fromUrl(resource)
  const size = 161, step = 150, half = (size-1)/2
  const mask = document.createElement('canvas')
  mask.width = mask.height = size
  const ctx = mask.getContext('2d')
  for (const ring of land) {
    ctx.beginPath()
    for (const [lon,lat] of ring) {
      ctx.lineTo(half+.5+(lon-origin.lon)*92650/step,half+.5+(origin.lat-lat)*110920/step)
    }
    ctx.fill()
  }
  const pixels = ctx.getImageData(0,0,size,size).data
  const grid = new Int32Array(size*size).fill(-1)
  const samples = [], positions = []
  for (let i=0;i<grid.length;i++) {
    const x = (i%size-half)*step, z = (Math.floor(i/size)-half)*step
    const lon = origin.lon+x/92650, lat = origin.lat-z/110920
    if (pixels[4*i+3]!==255 || !inland(lon,lat)) continue
    grid[i] = samples.length
    samples.push(C.Cartographic.fromDegrees(lon,lat))
    positions.push(x,0,z)
  }
  await C.sampleTerrain(provider,10,samples,true)
  samples.forEach(({height},i)=>{
    if (!Number.isFinite(height)) throw new Error('Missing terrain elevation')
    positions[i*3+1] = height
  })
  const triangles = []
  for (let i=0;i<grid.length-size;i++) {
    if (i%size===size-1) continue
    const a = grid[i], b = grid[i+1], c = grid[i+size], d = grid[i+size+1]
    if ([a,b,c,d].some(j=>j<0 || positions[3*j+1]<=0)) continue
    triangles.push(a,c,b,b,c,d)
  }
  if (!triangles.length) throw new Error('No inland terrain coverage')
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setIndex(triangles)
  geometry.computeVertexNormals()
  const hills = new T.Mesh(geometry,new T.MeshStandardMaterial({color:0x78796c,roughness:1}))
  hills.name = 'Cesium World Terrain'
  scene.add(hills)
  const ranges = port.children.find(child=>child.name.startsWith('Coastal'))
  if (ranges) ranges.visible = false
  const credits = document.querySelector('#terrainCredits')
  credits.hidden = false
  for (const credit of resource.credits || []) {
    credits.append(' · ',credit.element.cloneNode(true))
  }
}
