import * as T from 'three/webgpu'
import Papa from 'papaparse'
import berths from './berths.json' with {type:'json'}
import { localPoint, trafficSchedule, waitingFleet } from './marine.js'

const $ = selector=>document.querySelector(selector)
const up = new T.Vector3(0,1,0)
const wrap = angle=>Math.atan2(Math.sin(angle),Math.cos(angle))

export function createTraffic(kit,template,site,serviceShip,visits,berthWork) {
  const chart = kit.getObjectByName('Shore').userData
  const group = new T.Group()
  group.visible = false
  site.add(group)
  const picker = $('#watchShip'), view = $('#watchView'), dock = $('#watchBerth')
  const fleet = [...trafficSchedule(chart)]
  const sailing = fleet.slice()
  for (const [name,[x,z,yaw]] of Object.entries(chart.quays)) {
    const position = new T.Vector3(x+23*Math.sin(yaw),0,z+23*Math.cos(yaw))
    fleet.push({name,gate:'Alongside',length:295,sample:()=>({position,yaw,speed:0,phase:'Cargo transfer'})})
  }
  fleet.push(...waitingFleet(chart,Papa.parse(visits,{header:true}).data))
  const distant = kit.getObjectByName('TrafficHull')
  for (const [index,vessel] of fleet.entries()) {
    const model = new T.LOD()
    const hull = (vessel.tanker?kit.getObjectByName('Tanker'):template).clone()
    hull.rotation.set(0,0,0)
    hull.position.set(0,0,0)
    model.addLevel(hull,0)
    if (!vessel.tanker) model.addLevel(distant.clone(),1250,.12)
    model.scale.setScalar(vessel.length/295)
    model.userData.watchIndex = index
    hull.traverse(o=>{if (o.isMesh) o.castShadow = o.receiveShadow = true})
    group.add(model)
    vessel.model = model
    picker.add(new Option(`${vessel.name} · ${vessel.gate}`,index))
  }
  const destinations = [...berths].sort((a,b)=>a[0].localeCompare(b[0],'en',{numeric:true}))
  for (const [name,lon,lat] of destinations) {
    dock.add(new Option(`${name} · ${lat.toFixed(4)}° N ${(-lon).toFixed(4)}° W`,dock.length))
  }
  const last = new T.Vector3(), center = new T.Vector3()
  let lastYaw = 0, attached = false, selected = fleet[0]
  function update(seconds) {
    berthWork(seconds)
    let service
    for (const vessel of fleet) {
      const pose = vessel.sample(seconds)
      const {model} = vessel
      model.visible = pose.service===undefined
      if (model.visible) {
        model.position.copy(pose.position)
        model.rotation.y = pose.yaw
        if (vessel.gate!=='Alongside') {
          model.rotation.z = .002*Math.sin(seconds*.47+model.userData.watchIndex)
          model.position.y = .18*Math.sin(seconds*.63+model.userData.watchIndex)
        }
      } else {
        service = pose.service
        serviceShip.userData.watchIndex = model.userData.watchIndex
      }
      vessel.pose = pose
    }
    const clock = new Date(seconds*1000).toISOString().slice(11,19)
    const {phase,speed} = selected.pose
    const label = `${clock} · ${selected.name} · ${phase?`${phase} · ${(speed*1.94384).toFixed(1)} kn`:$('#taskPhase').textContent}`
    if ($('#watchStatus').textContent!==label) $('#watchStatus').textContent = label
    return service
  }
  function subject() {
    return selected.model.visible?selected.model:serviceShip
  }
  function release() {
    attached = false
    view.value = 'free'
  }
  function follow(camera,controls,reset=false) {
    if (!reset && !attached) return
    const model = subject()
    model.getWorldPosition(center)
    const yaw = site.rotation.y+model.rotation.y
    if (reset) {
      const aboard = view.value==='bridge' || view.value==='bow'
      const [eye,target] = view.value==='bridge'? [[-77,43,0],[230,26,0]]:
        view.value==='bow'? [[137,19,0],[370,12,0]]:[[136,90,352],[0,20,0]]
      controls.minDistance = aboard?1:6
      controls.maxDistance = 6000
      camera.position.set(...eye).multiplyScalar(model.scale.x).applyAxisAngle(up,yaw).add(center)
      controls.target.set(...target).multiplyScalar(model.scale.x).applyAxisAngle(up,yaw).add(center)
      attached = true
    } else {
      for (const point of [camera.position,controls.target]) {
        point.sub(last).applyAxisAngle(up,wrap(yaw-lastYaw)).add(center)
      }
      camera.lookAt(controls.target)
    }
    last.copy(center)
    lastYaw = yaw
  }
  function bind(camera,controls,focus) {
    const board = ()=>{
      if (view.value==='free') return release()
      dock.selectedIndex = 0
      follow(camera,controls,true)
      focus()
    }
    picker.onchange = ()=>{
      selected = fleet[picker.selectedIndex]
      if (view.value==='free') view.value = 'follow'
      board()
    }
    view.onchange = board
    dock.onchange = ()=>{
      if (!dock.selectedIndex) return
      const [,lon,lat] = destinations[dock.selectedIndex-1]
      release()
      site.localToWorld(controls.target.copy(localPoint(chart,lon,lat)))
      camera.position.set(120,195,360).add(controls.target)
      focus()
    }
  }
  function pick(raycaster) {
    const models = group.children.filter(m=>m.visible).map(m=>m.levels[m.getCurrentLevel()].object)
    if (serviceShip.visible) models.push(serviceShip)
    const hit = raycaster.intersectObjects(models,true)[0]
    if (!hit) return
    let obj = hit.object
    while (obj && obj.userData.watchIndex===undefined) obj = obj.parent
    if (!obj) return
    picker.selectedIndex = obj.userData.watchIndex
    picker.onchange()
  }
  return {group,update,follow,release,bind,pick,sailing}
}
