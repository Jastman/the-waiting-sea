import * as T from 'three/webgpu'
import { stencil } from './surfaces.js'
import { createTraffic } from './traffic.js'
import { createCrew } from './crew.js'
import { activity } from './voyages.js'
import { dressHull } from './surfaces.js'
import { dispatchQuay, shipCompany, terminalCompany } from './workforce.js'

const $ = selector=>document.querySelector(selector)
const cycle = 152
const smooth = T.MathUtils.smoothstep
const mix = T.MathUtils.lerp
const berth = 23
const trailer = 4.32
const lane = -18
const stride = 1.32
export const hipLevel = step=>.842-.04*Math.cos(step*Math.PI*4)

// Solve a two-link leg from a planted ankle. The swing foot clears the deck.
export function stepPose(phase,hipHeight,scale) {
  const u = (phase%1+1)%1
  const swing = Math.max(0,2*u-1)
  const x = stride/scale*(.25-u+smooth(swing,0,1))
  const drop = hipHeight-.087-.115*Math.sin(Math.PI*swing)**2
  const knee = Math.acos(T.MathUtils.clamp((x*x+drop*drop-2*.4**2)/(2*.4**2),-1,1))
  return {hip:Math.atan2(x,drop)+knee/2,knee:-knee,ankle:-Math.atan2(x,drop)+knee/2}
}

export function portCall(t) {
  const inbound = smooth(t,0,40)
  const outbound = smooth(t,108,cycle)
  const x = -295*(1-inbound)+365*outbound
  const z = berth+85*(1-smooth(t,8,40))+95*smooth(t,108,143)
  const phase = t<30?'Inbound approach':t<40?'Alongside':t<52?'Locking spreader':
    t<62?'Hoisting cargo':t<72?'Crossing the quay':t<92?'Lowering to chassis':
    t<98?'Releasing cargo':t<108?'Trucks outbound':'Vessel departure'
  return {x,z,phase}
}

// Times run aft to forward. The lead tractor clears the shared lane first.
const moves = [
  {start:51,lock:62,lift:70,land:81,release:102,depart:109},
  {start:40,lock:52,lift:62,land:72,release:92,depart:98},
  {start:36,lock:47,lift:55,land:64,release:83,depart:90},
]
export function transfer(t,bay,index=1) {
  const {x,y,z} = bay
  const ship = portCall(t)
  const {start,lock,lift,land,release,depart} = moves[index]
  const truck = x-365*(1-smooth(t,3,51-5*index))+365*smooth(t,depart,depart+39)
  const across = smooth(t,lift,land)
  const hookZ = mix(lane,berth+z,smooth(t,start-10,start)*(1-across))
  const height = mix(mix(53,y,smooth(t,start,lock-1)),48,smooth(t,lock,lift))
  const bottom = mix(mix(height,trailer,smooth(t,land,release-1)),53,smooth(t,release+1,release+14))
  return {
    truck,hookZ,bottom,delivered:t>=release,
    cargo:t<lock?[x+ship.x,y,z+ship.z]:t<release?[x,bottom,hookZ]:[truck,trailer,lane],
  }
}

export function createTerminal(kit,template,surfaces,origin,visits,carriers,fleet) {
  const site = new T.Group()
  const {longitude,latitude,yaw} = kit.getObjectByName('Shore').userData
  site.position.set((longitude-origin.lon)*92650,0,(origin.lat-latitude)*110920)
  site.rotation.y = yaw
  const root = new T.Group()
  site.add(root)
  root.visible = false
  kit.traverse(mesh=>{
    if (!mesh.isMesh) return
    const painted = ['QuayCrane','Tractor','Trolley','Spreader','YardGantry'].includes(mesh.name)
    mesh.material = new T.MeshStandardMaterial({
      vertexColors:true,roughness:painted ? .43 : .78,metalness:painted ? .25 : 0,
    })
    surfaces.terminal(mesh,yaw)
  })
  function part(name,parent=root) {
    const mesh = kit.getObjectByName(name).clone()
    mesh.castShadow = mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }
  for (const name of ['Shore','Facilities','Waterfront','District']) part(name,site).castShadow = false
  const pavement = part('Pavement',site)
  part('Infrastructure',site)
  part('Stacks',site)
  part('Wharf',site)
  for (const x of [-510,-449,-382,361,418,504]) {
    const crane = part('QuayCrane',site)
    crane.position.set(x,-.1,0)
    crane.castShadow = false
  }
  // Short-range contact darkening below moving objects supplements the wide sun map.
  const shade = document.createElement('canvas')
  shade.width = shade.height = 128
  const ctx = shade.getContext('2d')
  const fade = ctx.createRadialGradient(64,64,0,64,64,64)
  fade.addColorStop(0,'rgba(0,0,0,.85)')
  fade.addColorStop(.5,'rgba(0,0,0,.48)')
  fade.addColorStop(1,'rgba(0,0,0,0)')
  ctx.fillStyle = fade
  ctx.fillRect(0,0,128,128)
  const contact = new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({
    map:new T.CanvasTexture(shade),transparent:true,depthWrite:false,
  }))
  contact.rotation.x = -Math.PI/2
  function shadow(parent,width,depth) {
    const patch = contact.clone()
    patch.scale.set(width,depth,1)
    parent.add(patch)
    return patch
  }
  const axles = []
  const staff = createCrew(part)
  const shortPier = terminalCompany(0,'Pier T · West Basin',true)
  const bayPier = terminalCompany(0,'Pier T · West Basin',true)
  let pier = shortPier
  const call = shipCompany(9,'Pier T · Short call')
  const archive = carriers.map((carrier,i)=>{
    const company = shipCompany(100+i,fleet[i].name,fleet[i].tanker)
    if (fleet[i].tanker) part('Tanker',carrier)
    dressHull(carrier,fleet[i])
    staff.aboard(carrier,fleet[i].tanker,()=>company)
    return company
  })
  function tractor(company,key) {
    const truck = part('Tractor')
    part('Windscreen',truck)
    staff.station(truck,'drive',8.03,1.115,-.52,0,()=>(company===shortPier?pier:company).at(key))
    shadow(truck,21,4.5).position.set(1,.012,0)
    for (const x of [-5.3,-4.1,5.2,8.35]) {
      const axle = part('Axle',truck)
      axle.position.set(x,.54,0)
      axles.push({truck,axle})
      for (const side of [-1,1]) shadow(truck,1.65,.83).position.set(x,.016,side*1.04)
    }
    return truck
  }
  const ship = template.clone()
  ship.rotation.set(0,0,0)
  staff.aboard(ship,false,()=>watch.hidden?call:traffic.alongside)
  const serviceMarks = [-1,1].map(side=>stencil(ship,'PIER T',52,6,0,9,21.04,side))
  const callMark = serviceMarks[0].material
  ship.traverse(o=>{ if(o.isMesh) o.castShadow = o.receiveShadow = !o.material.alphaTest })
  root.add(ship)
  function trolley(parent,company,i) {
    const carriage = part('Trolley',parent)
    staff.crane(carriage,5.56,-3.16,0,()=>(company===shortPier?pier:company).at(`sts${i}`))
    return carriage
  }
  const stations = [0,1,2].map(i=>{
    const cargo = part(`Lift${i}`)
    for (const side of [-1,1]) stencil(cargo,`SNDU  0${14320+i}`,3,.45,-4*side,2.18,1.235,side)
    const bay = cargo.position.clone()
    const crane = part('QuayCrane',site)
    crane.position.x = bay.x
    stencil(crane,`STS  0${i+1}`,9,1.45,0,10,-4.09,1)
    return {bay,cargo,display:$(`#hoist${i}`),trolley:trolley(root,pier,i),cables:part('Cables'),
      spreader:part('Spreader'),truck:tractor(pier,`truck${i}`)}
  })
  const otherQuays = Object.entries(kit.getObjectByName('Shore').userData.quays).map(([name,[x,z,yaw]],index)=>{
    const company = terminalCompany(index+1,name)
    const quay = new T.Group()
    quay.position.set(x,0,z)
    quay.rotation.y = yaw
    root.add(quay)
    part('SatelliteApron',quay).castShadow = false
    part('SatelliteStacks',quay)
    const equipment = stations.map(({bay},i)=>{
      part('QuayCrane',quay).position.x = bay.x
      const truck = tractor(company,`truck${i}`)
      quay.add(truck)
      return {bay,truck,trolley:trolley(quay,company,i),cables:part('Cables',quay),
        spreader:part('Spreader',quay),cargo:part(`Lift${i}`,quay)}
    })
    return {quay,equipment,company,dispatch:dispatchQuay(company,index*73)}
  })
  function craneTask(t,i) {
    const move = moves[i]
    return t<move.start-10?'Ready':t<move.start?'Positioning':
      t<move.lock?'Locking':t<move.lift?'Lifting':t<move.land?'Traversing':
      t<move.release?'Lowering':t<move.depart?'Releasing':'Clear'
  }
  function transferOrders(t,reverse=false) {
    const orders = {}
    const inbound = reverse?'Return empty chassis to staging':'Bring empty chassis to the crane'
    const outbound = reverse?'Bring export container to the crane':'Deliver released container to the yard'
    for (const [i,move] of moves.entries()) {
      const state = craneTask(t,i)
      const step = reverse?({Lifting:'Lowering',Lowering:'Lifting',Locking:'Releasing',Releasing:'Locking'})[state]??state:state
      if (state!=='Ready' && state!=='Clear') orders[`sts${i}`] = `${step} · ${reverse?'Load':'Discharge'} SNDU 0${14320+i}`
      orders[`truck${i}`] = t<51-5*i?inbound:t<move.depart?`Hold chassis under crane 0${i+1}`:outbound
    }
    return orders
  }
  function placeHoist({trolley,spreader,cables,bay},state) {
    const hook = state.bottom+2.66
    trolley.position.set(bay.x,61,state.hookZ)
    spreader.position.set(bay.x,hook,state.hookZ)
    cables.position.copy(spreader.position)
    cables.scale.y = 61-hook
  }
  const traffic = createTraffic(kit,template,site,ship,visits,staff.aboard,seconds=>{
    for (const {equipment,company,dispatch} of otherQuays) {
      for (let tick=company.now+1;tick<=seconds;tick++) {
        const {time,reverse,job} = dispatch(tick)
        const orders = transferOrders(time,reverse)
        orders[job.key] = job.task
        company.update(tick,job.task,orders)
      }
      const {time:t} = dispatch(seconds)
      equipment.forEach((station,i)=>{
        const {bay,cargo,truck} = station
        const state = transfer(t,bay,i)
        placeHoist(station,state)
        truck.position.set(state.truck,3.02,lane)
        truck.visible = Math.abs(state.truck)<169
        if (t<moves[i].lock) cargo.position.set(bay.x,bay.y,berth+bay.z)
        else cargo.position.set(...state.cargo)
        cargo.visible = !state.delivered || truck.visible
      })
    }
  },otherQuays.map(q=>q.company),portCall)
  const drivers = Array.from({length:10},(_,i)=>{
    const truck = tractor(pier,`driver${i}`)
    if (i%3!==0) part(`Lift${i%3}`,truck).position.set(0,1.3,0)
    return truck
  })
  const gantries = [96,124,152,196,224].map((row,i)=>{
    const frame = part('YardGantry')
    staff.crane(frame,4,18.06,10,()=>pier.at(`rtg${i}`))
    frame.position.set(0,3.03,-row)
    const load = part(`Lift${i%3}`,frame)
    const hook = part('Spreader',frame)
    const lines = part('Cables',frame)
    return {frame,load,hook,lines}
  })
  const crew = Array.from({length:14},(_,i)=>{
    const agent = pier.at(`walk${i}`)
    const rig = staff.person(root,agent)
    const {body,limbs} = rig
    for (const limb of limbs) limb.patch = shadow(root,.63,.35)
    return {...rig,agent}
  })

  let time = 0, playing = !matchMedia('(prefers-reduced-motion: reduce)').matches
  let seconds = 610, directedTime = 0, directedSpeed = '2'
  const play = $('#shiftPlay'), slider = $('#shiftTime')
  function setPlaying(value) {
    playing = value
    play.textContent = value?'Pause':'Play'
  }
  setPlaying(playing)
  const watch = $('#watch')
  $('#watchToggle').onclick = ()=>{
    watch.hidden = !watch.hidden
    pier = watch.hidden?shortPier:bayPier
    traffic.group.visible = !watch.hidden
    traffic.release()
    if (watch.hidden) time = directedTime
    else {
      directedTime = time
      directedSpeed = $('#shiftSpeed').value
    }
    $('#watchToggle').textContent = watch.hidden?'Run full bay simulation →':'← Short port call'
    $('#watchToggle').setAttribute('aria-expanded',!watch.hidden)
    slider.hidden = $('#phaseJumps').hidden = !watch.hidden
    $('#shiftSpeed').value = watch.hidden?directedSpeed:'1'
    for (const option of $('#shiftSpeed').options) option.hidden = watch.hidden && +option.value>4
    for (const option of $('#terminalView').options) {
      if (!['wing','cab'].includes(option.value)) continue
      option.hidden = !watch.hidden
      if (option.hidden && option.selected) $('#terminalView').value = 'overview'
    }
    update(0)
    $('#terminalView').onchange()
  }
  function workPier(clock,t) {
    const alongside = t!==undefined
    const phase = alongside?portCall(t).phase:'Berth available'
    const orders = alongside?transferOrders(t):{}
    if (alongside) {
      orders.foreman = `Coordinate ship gang · ${phase}`
      orders.planner = `Reconcile bay plan · ${phase}`
      orders.dispatch = t<92?'Stage three chassis under assigned cranes':'Route loaded chassis to yard blocks'
      if (watch.hidden) call.sail(clock,phase)
    }
    drivers.forEach((_,i)=>{
      const distance = (clock/76+i/10)%1
      orders[`driver${i}`] = distance<.1?'Leave gatehouse and enter yard lane':distance>.9?'Approach gatehouse':
        i%3?'Haul loaded chassis through the yard':'Return empty chassis to staging'
    })
    pier.yard.step(clock,t,moves,orders)
    pier.update(clock,phase,orders)
  }
  function update(dt) {
    const advance = playing?dt*Number($('#shiftSpeed').value):0
    traffic.group.visible = root.visible && !watch.hidden
    for (const {quay} of otherQuays) quay.visible = !watch.hidden
    if (watch.hidden) time = (time+advance)%cycle
    else seconds += advance
    const service = watch.hidden?time:traffic.update(seconds)
    const yardTime = watch.hidden?time:seconds
    time = service ?? 0
    ship.visible = service!==undefined
    if (ship.visible) {
      const mark = watch.hidden?callMark:traffic.fleet[ship.userData.watchIndex].mark
      for (const label of serviceMarks) label.material = mark
    }
    const {x,z,phase} = portCall(time)
    ship.position.set(x,0,z)
    const status = ship.visible?phase:'Berth available'
    const clock = Math.floor(yardTime)
    if (clock<pier.now || pier.phase==='Shift handover') workPier(0,0)
    for (let tick=pier.now+1;tick<=clock;tick++) {
      workPier(tick,watch.hidden?tick:traffic.serviceAt(tick))
    }
    if ($('#taskPhase').textContent!==status) $('#taskPhase').textContent = status
    slider.value = time
    for (const [i,{bay,cargo,truck,display}] of stations.entries()) {
      const state = transfer(time,bay,i)
      const status = craneTask(time,i)
      if (display.textContent!==status) display.textContent = status
      placeHoist(stations[i],state)
      truck.position.set(state.truck,3.02,lane)
      truck.visible = Math.abs(state.truck)<287
      cargo.position.set(...state.cargo)
      cargo.visible = ship.visible && (!state.delivered || truck.visible)
    }
    drivers.forEach((truck,i)=>{
      const sign = i%2?1:-1
      truck.position.set(sign*((yardTime*550/76+i*55)%550-275),3.02,sign===1?-66:-76)
      truck.rotation.y = sign===1?0:Math.PI
    })
    for (const {truck,axle} of axles) axle.rotation.z = -truck.position.x*Math.cos(truck.rotation.y)/.54
    gantries.forEach(({frame,load,hook,lines},i)=>{
      const angle = pier.yard.angle(i,yardTime)
      frame.position.x = 98*Math.sin(angle)
      load.position.set(0,15.2+1.45*Math.cos(angle)**2,5*Math.cos(angle))
      hook.position.copy(load.position)
      hook.position.y += 2.66
      lines.position.copy(hook.position)
      lines.scale.y = 22.5-hook.position.y
    })
    crew.forEach((rig,i)=>{
      const {body,head,limbs} = rig
      const agent = pier.at(`walk${i}`)
      if (rig.agent!==agent) {
        rig.agent = agent
        staff.identity(rig,agent)
      }
      const scale = rig.height
      const phase = yardTime*Math.PI/19+i*1.8
      // Walk the sector at the start of a new assignment, then work on site.
      const duration = 18+agent.years*.35
      const u = Math.min(1,Math.max(0,(yardTime-agent.since)/duration))
      const direction = agent.done%2?-1:1
      const walk = direction*8*(2*smooth(u,0,1)-1)
      const step = walk*Math.sign(direction)/stride
      const height = hipLevel(step)
      body.position.set((i%7-3)*48+walk,3.02+scale*(height-.86),-40-i%2*2.3)
      body.rotation.y = Math.PI*(direction<0?smooth(u,0,.1):1-smooth(u,0,.1))
      const sway = Math.cos(step*Math.PI*2)*(1-smooth(u,.91,1))
      head.rotation.y = .35*Math.sin(phase*4+i)+.035*sway
      head.rotation.z = .055*Math.sin(phase*5+i)+.02*Math.sin(step*4*Math.PI)
      head.rotation.x = .026*sway
      const call = (yardTime+i*5)%19
      const speaking = smooth(call,0,.3)*(1-smooth(call,2.4,3))
      head.morphTargetInfluences[head.morphTargetDictionary.Radio] =
        speaking*(.5+.3*Math.sin(call*21)+.2*Math.sin(call*33))
      for (const {leg,shin,foot,arm,elbow,side,patch} of limbs) {
        const pose = stepPose(step+(side>0 ? .5 : 0),height,scale)
        leg.rotation.z = pose.hip
        shin.rotation.z = pose.knee
        foot.rotation.z = pose.ankle
        foot.updateWorldMatrix(true,false)
        root.worldToLocal(patch.position.set(.05,-.087,0).applyMatrix4(foot.matrixWorld))
        patch.position.y = 3.029
        patch.rotation.set(-Math.PI/2,body.rotation.y,0,'YXZ')
        arm.position.x = side*.024*sway
        arm.rotation.z = side*.29*sway-.21
        arm.rotation.x = side*(.072+.028*Math.sin(phase*3))
        elbow.rotation.y = side*(.18+.14*sway)
        elbow.rotation.z = .41+.08*Math.sin(phase*3+i)+smooth(u,.93,1)*(.7+.3*Math.sin(phase*4))
      }
    })
  }
  function seek(t) {
    time = t
    update(0)
  }
  slider.oninput = ()=>{
    setPlaying(false)
    seek(Number(slider.value))
  }
  play.onclick = ()=>setPlaying(!playing)
  for (const button of document.querySelectorAll('[data-seek]')) {
    button.onclick = ()=>seek(Number(button.dataset.seek))
  }
  let tracking
  const previous = new T.Vector3(), shift = new T.Vector3()
  function releaseCrew() {
    tracking = undefined
  }
  function followCrew(camera,controls) {
    if (!tracking) return
    shift.subVectors(tracking.position,previous).setY(0).applyQuaternion(site.quaternion)
    camera.position.add(shift)
    controls.target.add(shift)
    previous.copy(tracking.position)
  }
  function focus(camera,controls) {
    traffic.release()
    const view = $('#terminalView').value
    const {trolley} = stations[1]
    const truck = drivers[3]
    tracking = {crew:crew[3].body,driver:truck,wing:ship,cab:trolley}[view]
    if (tracking) previous.copy(tracking.position)
    controls.minDistance = tracking ? .65 : 6
    const views = {
      overview:[[0,15,-15],[230,170,410]],
      basin:[[0,0,-460],[510,1210,1610]],
      arrival:[[-135,17,42],[95,80,390]],
      crane:[[-6,41,-2],[36,17,44]],
      truck:[[-4,6,lane],[19,5,11]],
      crew:[[crew[3].body.position.x,4.33,-42.3],[1.34*Math.cos(crew[3].body.rotation.y),.37,1.24]],
      cab:[[trolley.position.x+5.56,58.93,trolley.position.z],[-1.2,.39,7]],
      wing:[[ship.position.x-82,42,ship.position.z+21],[10,3,9]],
      driver:[[truck.position.x+7.5,5.25,truck.position.z],[2.7,1,-8.2]],
      yard:[[0,7,-148],[102,91,110]],
    }
    const [target,offset] = views[view]
    site.localToWorld(controls.target.set(...target))
    camera.position.set(...offset).applyQuaternion(site.quaternion)
      .multiplyScalar(Math.max(1,1.35/camera.aspect)).add(controls.target)
    controls.maxDistance = Math.max(4800,camera.position.distanceTo(controls.target))
    controls.update()
  }
  function weather(wet) {
    pavement.material.roughness = .87-.6*wet
    pavement.material.color.setScalar(1-.42*wet)
  }
  function updateStaff(camera,elapsed) {
    const now = Math.floor(elapsed)
    if (!root.visible) {
      archive.forEach((company,i)=>{
        const pose = carriers[i].userData.fix
        if (!pose) return
        const phase = activity(pose)
        const duty = phase==='At anchor'?'Waiting':phase==='Moored'?'At berth':phase
        if (company.now!==now || company.phase!==duty) company.sail(now,duty)
      })
    }
    staff.update(camera,root.visible ? (watch.hidden?time:seconds) : elapsed,crew)
  }
  function teams() {
    if (!root.visible) return archive
    if (watch.hidden) return [pier,call]
    return [pier,...otherQuays.map(q=>q.company),...traffic.fleet.map(v=>v.company)]
  }
  function workplace(agent) {
    const walker = crew.find(rig=>rig.agent===agent)
    return walker?{mount:walker.body,role:'walk'}:staff.workplace(agent)
  }
  return {site,root,update,focus,weather,traffic,followCrew,releaseCrew,updateStaff,
    teams,workplace,staff,part,get pier(){return pier},archive}
}
