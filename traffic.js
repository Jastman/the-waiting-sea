import * as T from 'three/webgpu'
import Papa from 'papaparse'
import berths from './berths.json' with {type:'json'}
import { localPoint, trafficSchedule, waitingFleet } from './marine.js'
import { shipCompany } from './workforce.js'
import { stencil } from './surfaces.js'

const $ = selector=>document.querySelector(selector)
const up = new T.Vector3(0,1,0)
const wrap = angle=>Math.atan2(Math.sin(angle),Math.cos(angle))

export function createTraffic(kit,template,site,serviceShip,visits,aboard,berthWork,quays,portCall) {
  const chart = kit.getObjectByName('Shore').userData
  const group = new T.Group()
  group.visible = false
  site.add(group)
  const picker = $('#watchShip'), view = $('#watchView'), dock = $('#watchBerth')
  const fleet = [...trafficSchedule(chart)]
  const sailing = fleet.slice()
  for (const [name,[x,z,yaw]] of Object.entries(chart.quays)) {
    const position = new T.Vector3(x+23*Math.sin(yaw),0,z+23*Math.cos(yaw))
    const quay = quays.find(q=>q.name===name)
    fleet.push({name,gate:'Alongside',length:295,sample:()=>({position,yaw,speed:0,phase:`Cargo transfer · ${quay.phase}`})})
  }
  fleet.push(...waitingFleet(chart,Papa.parse(visits,{header:true}).data))
  const offshore = fleet.filter(v=>v.wait).sort((a,b)=>
    Number(b.wait.lat<33.69 && b.wait.port==='Los Angeles')-Number(a.wait.lat<33.69 && a.wait.port==='Los Angeles') ||
    b.wait.days-a.wait.days)
  const distant = kit.getObjectByName('TrafficHull')
  for (const [index,vessel] of fleet.entries()) {
    const model = new T.LOD()
    const hull = (vessel.tanker?kit.getObjectByName('Tanker'):template).clone()
    hull.rotation.set(0,0,0)
    hull.position.set(0,0,0)
    for (const side of [-1,1]) {
      const label = stencil(hull,vessel.name.toUpperCase(),40,4.5,
        vessel.tanker?0:75,11,vessel.tanker?20.98:21.08,side)
      vessel.mark = label.material
    }
    vessel.company = shipCompany(20+index,vessel.name,vessel.tanker)
    aboard(hull,vessel.tanker,()=>vessel.company)
    model.addLevel(hull,0)
    if (!vessel.tanker) model.addLevel(distant.clone(),1250,.12)
    model.scale.setScalar(vessel.length/295)
    model.userData.watchIndex = index
    hull.traverse(o=>{if (o.isMesh) o.castShadow = o.receiveShadow = !o.material.alphaTest})
    group.add(model)
    vessel.model = model
    picker.add(new Option(`${vessel.name} · ${vessel.gate}${vessel.wait?` · ${vessel.wait.days} d wait`:''}`,index))
  }
  const destinations = [...berths].sort((a,b)=>a[0].localeCompare(b[0],'en',{numeric:true}))
  for (const [name,lon,lat] of destinations) {
    dock.add(new Option(`${name} · ${lat.toFixed(4)}° N ${(-lon).toFixed(4)}° W`,dock.length))
  }
  const last = new T.Vector3(), center = new T.Vector3()
  let lastYaw = 0, attached = false, selected = fleet[0], alongside
  function update(seconds) {
    berthWork(seconds)
    alongside = undefined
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
        alongside = vessel.company
        serviceShip.userData.watchIndex = model.userData.watchIndex
      }
      const clock = Math.floor(seconds)
      const {company} = vessel
      if (company.now!==clock) {
        if (sailing.includes(vessel)) {
          for (let tick=company.now+1;tick<=clock;tick++) {
            const sample = vessel.sample(tick)
            company.sail(tick,sample.phase??portCall(sample.service).phase)
          }
        } else company.sail(clock,pose.phase)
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
  function chartShips() {
    return fleet.map(v=>{
      const model = v.model.visible?v.model:serviceShip
      const {x,z} = model.position
      const c = Math.cos(chart.yaw), s = Math.sin(chart.yaw)
      return {name:v.name,length:v.length,wait:v.wait,
        phase:v.pose.phase??$('#taskPhase').textContent,
        lon:chart.longitude+(x*c+z*s)/92650,lat:chart.latitude-(z*c-x*s)/110920,
        heading:90-T.MathUtils.radToDeg(chart.yaw+model.rotation.y)}
    })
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
      const {wait,length} = selected
      $('#waitRecord').textContent = wait?
        `${length} m · ${wait.days} days waiting · ${wait.port} entry ${wait.entry.slice(5,16).replace('T',' ')} PDT · 2021 visit ID, not a vessel name`:
        'Modeled traffic · San Pedro Bay'
      if (view.value==='free') view.value = 'follow'
      board()
    }
    function next(list) {
      picker.selectedIndex = fleet.indexOf(list[(list.indexOf(selected)+1)%list.length])
      picker.onchange()
    }
    $('#offshore').onclick = ()=>next(offshore)
    $('#inbound').onclick = ()=>next(sailing.filter(v=>v.gate==='Angels Gate'))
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
  function serviceAt(tick) {
    for (const ship of sailing) {
      if (ship.gate!=='Queens Gate') continue
      const {service} = ship.sample(tick)
      if (service!==undefined) return service
    }
  }
  return {group,update,follow,release,bind,pick,sailing,fleet,serviceAt,chartShips,
    get selected(){return selected.company},get alongside(){return alongside}}
}
