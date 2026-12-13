import * as T from 'three/webgpu'

const $ = selector=>document.querySelector(selector)
const cycle = 152
const smooth = T.MathUtils.smoothstep
const mix = T.MathUtils.lerp
const berth = 23
const trailer = 4.32
const lane = -18

export function portCall(t) {
  const inbound = smooth(t,0,40)
  const outbound = smooth(t,108,cycle)
  const x = -295*(1-inbound)+365*outbound
  const z = berth+85*(1-smooth(t,8,40))+95*smooth(t,108,143)
  const phase = t<30?'Inbound approach':t<40?'Alongside':t<52?'Locking spreaders':
    t<62?'Hoisting cargo':t<72?'Crossing the quay':t<92?'Lowering to chassis':
    t<98?'Releasing cargo':t<108?'Trucks outbound':'Vessel departure'
  return {x,z,phase}
}

export function transfer(t,bay) {
  const {x,y,z} = bay
  const ship = portCall(t)
  const truck = x-315*(1-smooth(t,2,39))+330*smooth(t,98,137)
  const across = smooth(t,62,72)
  const hookZ = mix(berth+z,lane,across)
  const height = mix(mix(53,y,smooth(t,40,52)),48,smooth(t,52,62))
  const bottom = mix(mix(height,trailer,smooth(t,72,92)),53,smooth(t,94,107))
  return {
    truck,hookZ,bottom,
    cargo:t<52?[x+ship.x,y,z+ship.z]:t<92?[x,bottom,hookZ]:[truck,trailer,lane],
  }
}

export function createTerminal(kit,template) {
  const root = new T.Group()
  root.visible = false
  const material = new T.MeshStandardMaterial({vertexColors:true,roughness:.72})
  function part(name,parent=root) {
    const mesh = kit.getObjectByName(name).clone()
    mesh.material = material
    mesh.castShadow = mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }
  part('Wharf')
  const ship = template.clone()
  ship.rotation.set(0,0,0)
  ship.traverse(o=>{ if(o.isMesh) o.castShadow = o.receiveShadow = true })
  root.add(ship)
  const stations = [0,1,2].map(i=>{
    const cargo = part(`Lift${i}`)
    const bay = cargo.position.clone()
    part('QuayCrane').position.x = bay.x
    return {bay,cargo,trolley:part('Trolley'),cables:part('Cables'),
      spreader:part('Spreader'),truck:part('Tractor')}
  })
  const drivers = Array.from({length:10},(_,i)=>{
    const truck = part('Tractor')
    if (i%3!==0) part(`Lift${i%3}`,truck).position.set(0,1.3,0)
    return truck
  })
  const gantries = [96,124,152,196,224].map((row,i)=>{
    const frame = part('YardGantry')
    frame.position.set(0,3.03,-row)
    const load = part(`Lift${i%3}`,frame)
    const hook = part('Spreader',frame)
    const lines = part('Cables',frame)
    return {frame,load,hook,lines}
  })
  const crew = Array.from({length:14},()=>{
    const body = part('Worker')
    const limbs = [-1,1].map(side=>{
      const leg = part('Leg',body), arm = part('Arm',body)
      leg.position.set(0,.8,side*.13)
      arm.position.set(0,1.38,side*.34)
      return {side,leg,arm}
    })
    return {body,limbs}
  })

  let time = 0, playing = !matchMedia('(prefers-reduced-motion: reduce)').matches
  const play = $('#shiftPlay'), slider = $('#shiftTime')
  function setPlaying(value) {
    playing = value
    play.textContent = value?'Pause':'Play'
  }
  setPlaying(playing)
  function update(dt) {
    if (playing) time = (time+dt*Number($('#shiftSpeed').value))%cycle
    const {x,z,phase} = portCall(time)
    ship.position.set(x,0,z)
    if ($('#taskPhase').textContent!==phase) $('#taskPhase').textContent = phase
    slider.value = time
    for (const {bay,cargo,trolley,cables,spreader,truck} of stations) {
      const state = transfer(time,bay)
      const hook = state.bottom+2.66
      trolley.position.set(bay.x,61,state.hookZ)
      spreader.position.set(bay.x,hook,state.hookZ)
      cables.position.copy(spreader.position)
      cables.scale.y = 61-hook
      truck.position.set(state.truck,3.02,lane)
      truck.visible = Math.abs(state.truck)<255
      cargo.position.set(...state.cargo)
      cargo.visible = time<92 || truck.visible
    }
    drivers.forEach((truck,i)=>{
      const sign = i%2?1:-1
      truck.position.set(sign*((time*550/76+i*55)%550-275),3.02,sign===1?-66:-76)
      truck.rotation.y = sign===1?0:Math.PI
    })
    gantries.forEach(({frame,load,hook,lines},i)=>{
      const angle = time*Math.PI/38+i*1.7
      frame.position.x = 155*Math.sin(angle)
      load.position.set(0,15.2+1.45*Math.cos(angle)**2,5*Math.cos(angle))
      hook.position.copy(load.position)
      hook.position.y += 2.66
      lines.position.copy(hook.position)
      lines.scale.y = 22.5-hook.position.y
    })
    crew.forEach(({body,limbs},i)=>{
      const phase = time*Math.PI/19+i*1.8
      const walk = Math.sin(phase)
      body.position.set((i%7-3)*48+8*walk,3.03,-40-i%2*2.3)
      body.rotation.y = Math.cos(phase)>0?0:Math.PI
      const step = Math.sin(walk*32)*.57
      for (const {leg,arm,side} of limbs) {
        leg.rotation.z = side*step
        arm.rotation.z = -side*step*.8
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
  function focus(camera,controls) {
    const views = {
      overview:[[0,15,-15],[230,170,410]],
      arrival:[[-135,17,42],[95,80,390]],
      crane:[[-6,41,-2],[36,17,44]],
      truck:[[-4,6,lane],[19,5,11]],
      crew:[[0,4.1,-41],[11,2,9]],
      yard:[[0,7,-148],[102,91,110]],
    }
    const [target,offset] = views[$('#terminalView').value]
    controls.target.set(...target)
    camera.position.set(...offset).multiplyScalar(Math.max(1,1.35/camera.aspect)).add(controls.target)
    controls.maxDistance = 1800
    controls.update()
  }
  return {root,update,focus}
}
