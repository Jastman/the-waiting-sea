import * as T from 'three/webgpu'
import { dot, int, mix, mrt, output, pass, uniform, vec3, vec4, velocity } from 'three/tsl'
import { motionBlur } from 'three/addons/tsl/display/MotionBlur.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { SkyMesh } from 'three/addons/objects/SkyMesh.js'
import { createOcean } from './ocean.js'
import { createTerminal } from './terminal.js'
import { personnel } from './ledger.js'
import { addBackdrop } from './terrain.js'
import { loadSurfaces } from './surfaces.js'
import { activity, defaultTime, sampleVoyage, stories, windowFor } from './voyages.js'
import SunCalc from 'suncalc'
import { cloudLayer, rainField } from './clouds.js'

const $ = selector=>document.querySelector(selector)

export async function createFlight(canvas,onSelect,locate,notify) {
  const renderer = new T.WebGPURenderer({canvas,antialias:true})
  await renderer.init()
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(40,1,.4,30000)
  const [{scene:port},{scene:kit},normal,surfaces,fleet,visits,{scene:split},tracks] = await Promise.all([
    new GLTFLoader().loadAsync('./port.glb'),
    new GLTFLoader().loadAsync('./terminal.glb'),
    new T.TextureLoader().loadAsync('./swell.png'),
    loadSurfaces(),
    fetch('./fleet.json').then(r=>{
      if (!r.ok) throw new Error('Cannot load the ship directory')
      return r.json()
    }),
    fetch('./ships.csv').then(r=>{
      if (!r.ok) throw new Error('Cannot load the offshore waiting records')
      return r.text()
    }),
    new GLTFLoader().loadAsync('./twin-island.glb'),
    fetch('./voyages.json').then(r=>{
      if (!r.ok) throw new Error('Cannot load recorded voyages')
      return r.json()
    }),
  ])
  const plane = port.getObjectByName('Water')
  const ocean = createOcean(renderer,scene,camera,plane.geometry,normal)
  plane.removeFromParent()
  const template = port.children.find(o=>o.name.startsWith('Container_carrier'))
  surfaces.vessel(template)
  surfaces.vessel(split)
  const picker = $('#shipPicker')
  const {portOffsets} = kit.getObjectByName('Shore').userData
  const carriers = fleet.map((v,i)=>{
    picker.add(new Option(v.name,String(i)))
    const twin = [34,100,107].includes(v.id)
    const ship = v.tanker?new T.Group():(twin?split:template).clone()
    ship.userData.bridgeOffset = twin?126:0
    ship.scale.set(v.length/295,v.beam/42,v.beam/42)
    port.add(ship)
    return ship
  })
  template.removeFromParent()
  port.children.find(o=>o.name.startsWith('Distant_freighters'))?.removeFromParent()
  port.children.find(o=>o.name.startsWith('Terminal'))?.removeFromParent()
  const terminal = createTerminal(kit,template,surfaces,fleet[0],visits,carriers,fleet)
  scene.add(terminal.site)
  $('#fleetPanel details').open = innerWidth>760
  port.traverse(mesh=>{
    if (!mesh.isMesh) return
    mesh.material.emissive.setScalar(0)
    mesh.material.roughness = .65
    mesh.receiveShadow = mesh.castShadow = !mesh.material.alphaTest
  })
  const sky = new SkyMesh()
  sky.scale.setScalar(22000)
  sky.turbidity.value = 4
  sky.rayleigh.value = 2.5
  sky.material.fog = false
  const skyExposure = uniform(new T.Vector3())
  sky.material.colorNode = sky.material.colorNode.mul(vec4(skyExposure,1))
  const clouds = await cloudLayer(sky)
  const rain = rainField(scene)
  const wind = new T.Vector3()
  let rainfall = 0
  const sun = new T.DirectionalLight()
  sun.castShadow = true
  sun.shadow.mapSize.set(2048,2048)
  sun.shadow.autoUpdate = false
  Object.assign(sun.shadow.camera,{left:-210,right:210,top:210,bottom:-210,near:2,far:1300})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.normalBias = .09
  sun.shadow.bias = -.000055
  const ambient = new T.HemisphereLight(0xe1eeff,0x566476)
  scene.fog = new T.FogExp2(0xffceaa,.00037)
  scene.add(port,ocean.mesh,sky,sun,sun.target,ambient)
  addBackdrop(scene,port,fleet[0]).catch(()=>notify(new Error('Cesium terrain unavailable. Using the Blender backdrop.')))
  function setWeather({cover,bearing,wind:speed,rain,visibility},instant) {
    const {azimuth,altitude} = SunCalc.getPosition(instant,33.675,-118.21)
    const zone = {timeZone:'America/Los_Angeles'}
    $('#localTime').textContent = instant.toLocaleTimeString('en-US',{...zone,hourCycle:'h23',hour:'2-digit',minute:'2-digit',timeZoneName:'short'})
    $('#solarDate').textContent = instant.toLocaleDateString('en-US',{...zone,month:'short',day:'numeric',year:'numeric'})
    // East is +X and north is -Z. SunCalc measures azimuth westward from south.
    const dir = new T.Vector3(-Math.sin(azimuth)*Math.cos(altitude),Math.sin(altitude),Math.cos(azimuth)*Math.cos(altitude))
    const high = T.MathUtils.clamp(dir.y*2.4,0,1)
    skyExposure.value.set(.21,.105,.065).lerp(new T.Vector3(.22,.26,.32),high)
    sun.position.copy(dir).multiplyScalar(600).add(sun.target.position)
    sun.shadow.needsUpdate = true
    sun.color.set(0xff9e54).lerp(new T.Color(0xfff4e3),high)
    const daylight = T.MathUtils.smoothstep(dir.y,-.11,.045)
    const overcast = cover/100
    const wet = Math.min(1,rain/2)
    const angle = bearing*Math.PI/180
    wind.set(-Math.sin(angle)*speed,0,Math.cos(angle)*speed)
    rainfall = rain
    clouds.cover.value = overcast
    clouds.base.value = T.MathUtils.lerp(970,240,Math.max(wet,overcast**2))
    clouds.thickness.value = 540+620*overcast+420*wet
    clouds.tint.value.copy(sun.color).multiplyScalar((1.65-.65*wet)*daylight)
    clouds.fill.value.setRGB(.11,.135,.18).multiplyScalar((.04+.96*daylight)*(1-.65*wet))
    skyExposure.value.multiplyScalar((.045+.955*daylight)*(1-.6*overcast))
    sky.turbidity.value = 2+overcast*6
    sun.intensity = (2.2+high*2)*daylight*(1-.91*overcast**2)
    ambient.intensity = .09+daylight*(1.03+high*.49)
    terminal.weather(wet)
    scene.fog.color.set(0xffbb88).lerp(new T.Color(0xbad9ec),high)
    scene.fog.color.lerp(new T.Color(0x82929e),overcast*.8).multiplyScalar(.05+.95*daylight)
    scene.fog.density = 1.98/Math.max(200,visibility)
    clouds.haze.value.copy(scene.fog.color)
    port.traverse(mesh=>{ if (mesh.isMesh) mesh.material.roughness = .65-.4*wet })
    sky.sunPosition.value.copy(dir)
    ocean.weather(wind,dir,sun.color,daylight,overcast,wet)
  }

  const controls = new OrbitControls(camera,canvas)
  controls.enableDamping = true
  controls.dampingFactor = .12
  controls.minDistance = 6
  controls.maxDistance = 1600
  controls.maxPolarAngle = Math.PI*.61
  const keys = new Set()
  let active = 0, harbor = false
  const scrub = $('#recordTime'), play = $('#recordPlay')
  const sailing = carriers.map((model,i)=>({model,length:fleet[i].length,pose:{speed:0}}))
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  let clock, story = 0, playing = !reducedMotion.matches
  const stamp = t=>new Date(t*1000).toISOString().slice(11,19)
  function positionFleet() {
    carriers.forEach((model,i)=>{
      const v = fleet[i]
      const fix = sampleVoyage(tracks[v.id],clock)
      model.userData.fix = fix
      sailing[i].pose.speed = fix?fix.speed*.514444:0
      if (!fix) return
      model.position.set((fix.lon-fleet[0].lon)*92650,0,(fleet[0].lat-fix.lat)*110920)
      model.rotation.y = T.MathUtils.degToRad(90-fix.heading)
      model.translateZ(-(portOffsets[v.id]??0))
    })
    showFleet()
    const fix = carriers[active].userData.fix
    const label = `${stamp(clock)} UTC · ${activity(fix)} · ${fix.speed.toFixed(1)} kn`
    $('#voyageReadout').textContent = label
    $('#storyTime').textContent = label
    $('#shipFix').textContent = `${fix.interpolated?'Interpolated':'Recorded'} · ${fix.heading.toFixed(0)}°\n${fix.lat.toFixed(5)}° N · ${(-fix.lon).toFixed(5)}° W`
    scrub.value = Math.floor(clock)
    play.textContent = playing?'Pause':'Play'
  }
  const displacement = new T.Vector3()
  function advanceRecord(next) {
    displacement.copy(carriers[active].position)
    clock = next
    positionFleet()
    displacement.subVectors(carriers[active].position,displacement)
    ledger.translateReturn(displacement)
    if (!ledger.tracking) {
      camera.position.add(displacement)
      controls.target.add(displacement)
    }
    sun.position.add(displacement)
    sun.target.position.add(displacement)
  }
  play.onclick = ()=>{
    if (clock>=+scrub.max) advanceRecord(+scrub.min)
    playing = !playing
    play.textContent = playing?'Pause':'Play'
  }
  scrub.oninput = ()=>{playing=false;advanceRecord(+scrub.value)}
  function chapter(i) {
    story = i
    const {title,detail,id,at} = stories[i]
    $('#storyTitle').textContent = title
    $('#storyDetail').textContent = detail
    jump(fleet.findIndex(v=>v.id===id),1704067200+at)
  }
  $('#nextStory').onclick = ()=>chapter((story+1)%stories.length)
  $('#prevStory').onclick = ()=>chapter((story+stories.length-1)%stories.length)
  function offshore() {
    switchTerminal(true)
    if ($('#watch').hidden) $('#watchToggle').click()
    $('#offshore').click()
  }
  $('#openOffshore').onclick = offshore
  $('#anchorage').onclick = ()=>jump(fleet.findIndex(v=>v.id===102))
  const ledger = personnel(terminal,camera,controls,scene,relight,jump)
  function showFleet() {
    carriers.forEach((ship,i)=>{
      ship.visible = !terminal.root.visible && !!ship.userData.fix && (i===active || (!harbor && $('#neighbors').checked))
    })
    sun.shadow.needsUpdate = true
  }
  $('#neighbors').onchange = showFleet
  function focusTerminal() {
    keys.clear()
    terminal.focus(camera,controls)
    relight()
  }
  function relight() {
    controls.update()
    const direction = sun.position.clone().sub(sun.target.position)
    sun.target.position.copy(controls.target)
    sun.position.copy(sun.target.position).add(direction)
    sun.shadow.needsUpdate = true
    canvas.focus()
  }
  terminal.traffic.bind(camera,controls,()=>{
    terminal.releaseCrew()
    relight()
  })
  function switchTerminal(enabled,at) {
    ledger.close()
    terminal.root.visible = enabled
    terminal.traffic.group.visible = enabled && !$('#watch').hidden
    showFleet()
    $('#fleetPanel').hidden = enabled
    $('#terminalPanel').hidden = !enabled
    $('#sunView').hidden = enabled
    resize()
    if (enabled) {
      terminal.update(0)
      focusTerminal()
    } else {
      terminal.releaseCrew()
      controls.minDistance = 6
      jump(active,at??clock)
    }
  }
  $('#enterTerminal').onclick = ()=>switchTerminal(true)
  $('#leaveTerminal').onclick = ()=>switchTerminal(false)
  $('#terminalView').onchange = focusTerminal
  const framingDistance = ()=>{
    const available = !harbor && innerWidth>760?1-$('#fleetPanel').offsetWidth/innerWidth:1
    const width = harbor && innerWidth>760?2.12:1.7/available
    return fleet[active].length*Math.max(harbor?1.56:1.32,width/camera.aspect)
  }
  const reset = ()=>{
    if (terminal.root.visible) return focusTerminal()
    keys.clear()
    const ship = carriers[active]
    const distance = framingDistance()
    controls.target.copy(ship.position)
    controls.target.y = 21*ship.scale.y
    camera.position.set(.38,.14,.92).applyQuaternion(ship.quaternion)
      .multiplyScalar(distance).add(controls.target)
    controls.maxDistance = Math.max(1600,distance*1.25)
    const direction = sun.position.clone().sub(sun.target.position)
    sun.target.position.copy(ship.position)
    sun.position.copy(ship.position).add(direction)
    sun.shadow.needsUpdate = true
    controls.update()
    previous = 0
  }
  function jump(i,at) {
    active = (i+fleet.length)%fleet.length
    const ship = fleet[active]
    const track = tracks[ship.id]
    clock = at!=null && sampleVoyage(track,at)?at:defaultTime(track)
    const [start,end] = windowFor(track,clock)
    scrub.min = start
    scrub.max = end
    const windows = $('#recordWindow')
    windows.replaceChildren()
    for (const [k,p] of track.entries()) {
      if (k && p[0]-track[k-1][0]<=300) continue
      const [a,b] = windowFor(track,p[0])
      windows.add(new Option(`${stamp(a)} – ${stamp(b)} UTC`,a,false,a===start))
    }
    windows.hidden = windows.length===1
    windows.onchange = ()=>jump(active,+windows.value)
    play.disabled = scrub.disabled = start===end
    if (start===end) playing = false
    positionFleet()
    if (!harbor) onSelect(active)
    picker.selectedIndex = active
    $('#replayShip').hidden = ship.id!==107
    const {length,beam,draft,peak,reports} = ship
    $('#footprint').setAttribute('transform',`translate(8 34) scale(${length/399} ${beam/54})`)
    const activity = peak===0 ? 'All reports showed zero speed.' : `Peak reported speed: ${peak} kn.`
    $('#shipDescription').textContent = `${ship.tanker?'Tanker':'Container ship'} · ${reports} AIS reports on January 1, 2024. ${activity}`
    $('#dimensions').replaceChildren()
    for (const [label,value] of Object.entries({length,beam,draft})) {
      const group = document.createElement('div')
      const term = document.createElement('dt')
      const amount = document.createElement('dd')
      term.textContent = label
      amount.textContent = `${value} m`
      group.append(term,amount)
      $('#dimensions').append(group)
    }
    reset()
    if (!harbor) canvas.focus()
  }
  picker.onchange = ()=>jump(picker.selectedIndex)
  $('#nextShip').onclick = ()=>jump(active+1)
  $('#prevShip').onclick = ()=>jump(active-1)
  $('#locateShip').onclick = ()=>locate(clock)
  const raycaster = new T.Raycaster()
  const press = new T.Vector2()
  canvas.addEventListener('pointerdown',e=>press.set(e.clientX,e.clientY))
  canvas.addEventListener('click',e=>{
    if (press.distanceTo(new T.Vector2(e.clientX,e.clientY))>5) return
    raycaster.setFromCamera(new T.Vector2(e.clientX/canvas.clientWidth*2-1,1-e.clientY/canvas.clientHeight*2),camera)
    if (ledger.indoors) return
    if (!harbor) {
      const agent = terminal.staff.pick(raycaster)
      if (agent) {
        if (document.body.classList.contains('panelsHidden')) $('#fold').click()
        return ledger.open(agent)
      }
      ledger.close()
    }
    if (terminal.root.visible) {
      if (terminal.traffic.group.visible) terminal.traffic.pick(raycaster)
      return
    }
    const hit = raycaster.intersectObjects(carriers.filter(ship=>ship.visible))[0]
    if (hit) {
      if (harbor) return $('#inspect').click()
      let vessel = hit.object
      while (vessel.parent!==port) vessel = vessel.parent
      jump(carriers.indexOf(vessel),clock)
      $('#fleetPanel details').open = true
    }
  })
  $('#resetFlight').onclick = ()=>{
    ledger.close()
    reset()
    canvas.focus()
  }
  $('#sunView').onclick = ()=>{
    ledger.close()
    const direction = sun.position.clone().sub(sun.target.position).setY(0).normalize()
    // Look down the sun path from beside the ship, not through its deck.
    const length = fleet[active].length
    const side = new T.Vector3().crossVectors(direction,camera.up)
    controls.target.copy(carriers[active].position).addScaledVector(side,.24*length).setY(12)
    camera.position.copy(controls.target).addScaledVector(direction,-length*1.18)
    camera.position.y = 34
    controls.update()
    canvas.focus()
  }
  window.addEventListener('keydown',e=>{
    if (e.key==='Escape') ledger.close()
    if (document.body.dataset.mode==='map' || document.querySelector('dialog[open],input:focus,select:focus')) return
    if (!e.ctrlKey && !e.metaKey && ['KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE','ShiftLeft'].includes(e.code)) {
      e.preventDefault()
      keys.add(e.code)
      ledger.release()
      terminal.releaseCrew()
      if (terminal.traffic.group.visible) terminal.traffic.release()
    }
  })
  window.addEventListener('keyup',e=>keys.delete(e.code))
  window.addEventListener('blur',()=>keys.clear())
  canvas.addEventListener('pointerdown',()=>canvas.focus())
  const forward = new T.Vector3(), delta = new T.Vector3()
  function move(dt) {
    camera.getWorldDirection(forward)
    forward.y = 0
    forward.normalize()
    delta.crossVectors(forward,camera.up).multiplyScalar(keys.has('KeyD')-keys.has('KeyA'))
    delta.addScaledVector(forward,keys.has('KeyW')-keys.has('KeyS'))
    delta.y = keys.has('KeyE')-keys.has('KeyQ')
    delta.normalize().multiplyScalar(dt*(keys.has('ShiftLeft')?170:60))
    controls.target.add(delta)
    camera.position.add(delta)
    controls.update()
    camera.position.y = Math.max(4.65,camera.position.y)
    controls.target.y = Math.max(1,controls.target.y)
  }
  const post = new T.PostProcessing(renderer)
  const beauty = pass(scene,camera)
  beauty.setMRT(mrt({output,velocity}))
  const shutter = uniform(0)
  const motion = beauty.getTextureNode('velocity').xy.mul(shutter).clamp(-.035,.035)
  // Keep detail in dark hull plating and take the chroma out of hard sun.
  const exposure = motionBlur(beauty.getTextureNode('output'),motion,int(8)).rgb
  const grey = dot(exposure,vec3(.2126,.7152,.0722))
  const negative = mix(vec3(grey),exposure,.72).mul(vec3(1.04,1.01,.94))
  post.outputNode = vec4(negative.add(vec3(.009,.014,.016)),1)
  const blur = $('#blur')
  blur.checked = !matchMedia('(prefers-reduced-motion: reduce)').matches
  let resolution = 1
  const flightStatus = $('#flightStatus')
  function resize() {
    if (!canvas.clientHeight) return
    const hint = innerWidth<=760?'Drag to orbit · Pinch to zoom · Two fingers to pan':
      'Drag to orbit · Right-drag to pan · Scroll to zoom · WASD to move · Q / E down / up'
    if (flightStatus.textContent!==hint) flightStatus.textContent = hint
    const previousDistance = framingDistance()
    camera.aspect = canvas.clientWidth/canvas.clientHeight
    // Keep the bow visible beside the open ship card on smaller desktops.
    if (harbor) {
      const distance = framingDistance()
      controls.maxDistance = Math.max(1600,distance*1.25)
      camera.position.sub(controls.target).multiplyScalar(distance/previousDistance).add(controls.target)
      camera.setViewOffset(canvas.clientWidth,canvas.clientHeight,innerWidth>760?-.14*canvas.clientWidth:0,-.06*canvas.clientHeight,canvas.clientWidth,canvas.clientHeight)
    } else if (document.body.classList.contains('panelsHidden')) {
      camera.clearViewOffset()
    } else if (innerWidth>760) {
      const panel = terminal.root.visible?$('#terminalPanel'):$('#fleetPanel')
      camera.setViewOffset(canvas.clientWidth,canvas.clientHeight,panel.offsetWidth/2,0,canvas.clientWidth,canvas.clientHeight)
    } else if (innerHeight>540) {
      const panel = terminal.root.visible?$('#terminalPanel'):$('#fleetPanel')
      const center = (document.querySelector('header').offsetHeight+panel.getBoundingClientRect().top)/2
      camera.setViewOffset(canvas.clientWidth,canvas.clientHeight,0,canvas.clientHeight/2-center,canvas.clientWidth,canvas.clientHeight)
    } else camera.clearViewOffset()
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.25)*resolution)
    renderer.setSize(canvas.clientWidth,canvas.clientHeight,false)
  }
  const layout = new ResizeObserver(resize)
  for (const element of [canvas,$('#terminalPanel'),$('#fleetPanel')]) layout.observe(element)
  $('#fleetPanel details').ontoggle = resize
  const anchor = new T.Vector3()
  const inspect = $('#inspect')
  let previous = 0, slowFrames = 0
  function frame(now) {
    if (document.querySelector('dialog[open]')) {
      keys.clear()
      return
    }
    const elapsed = previous ? (now-previous)/1000 : 0
    const weatherDt = Math.min(2,elapsed)
    const dt = Math.min(.1,weatherDt)
    slowFrames = dt>.06 ? slowFrames+1 : 0
    if (slowFrames===5 && resolution>.8) {
      resolution = .8
      slowFrames = 0
      resize()
    }
    previous = now
    move(dt)
    if (terminal.root.visible) {
      terminal.update(terminal.traffic.group.visible?elapsed:weatherDt)
      terminal.followCrew(camera,controls)
      if (terminal.traffic.group.visible) {
        terminal.traffic.follow(camera,controls)
        forward.subVectors(controls.target,sun.target.position)
        sun.position.add(forward)
        sun.target.position.copy(controls.target)
      }
      sun.shadow.needsUpdate = true
    }
    if (!terminal.root.visible && (harbor?!reducedMotion.matches:playing) && elapsed) {
      const next = clock+elapsed*(harbor?24:+$('#recordSpeed').value)
      if (harbor && next>+scrub.max) chapter((story+1)%stories.length)
      else if (next>=+scrub.max) {
        playing = false
        advanceRecord(+scrub.max)
      } else advanceRecord(next)
    }
    ledger.update()
    terminal.updateStaff(camera,clock-1704067200)
    sky.position.copy(camera.position)
    clouds.offset.value.addScaledVector(wind,weatherDt)
    rain(camera.position,wind,rainfall,weatherDt)
    ocean.update(camera.position,weatherDt,terminal.traffic.group.visible?terminal.traffic.sailing:
      terminal.root.visible?[]:sailing.filter(v=>v.model.visible))
    shutter.value = dt && blur.checked ? Math.min(.42,.006/dt) : 0
    post.render()
    if (harbor) {
      anchor.set(15,31,0).applyMatrix4(carriers[active].matrixWorld).project(camera)
      inspect.hidden = Math.abs(anchor.z)>1 || Math.abs(anchor.x)>.95 || Math.abs(anchor.y)>.7
      inspect.style.left = `clamp(70px,${50*(1+anchor.x)}%,100% - 70px)`
      inspect.style.bottom = `${50*(1+anchor.y)}%`
    }
    canvas.classList.add('ready')
  }
  return {
    setWeather,offshore,
    chartShips(dt) {
      if (!terminal.traffic.group.visible) return
      terminal.update(dt)
      return terminal.traffic.chartShips()
    },
    get record(){return {active,clock}},
    start(index,terminalMode,landing,at) {
      harbor = landing
      active = index??fleet.findIndex(v=>v.id===stories[story].id)
      clock = index===undefined?1704067200+stories[story].at:at??defaultTime(tracks[fleet[index].id])
      resize()
      switchTerminal(terminalMode,clock)
      if (terminalMode && terminal.traffic.group.visible) {
        $('#watchShip').onchange()
      }
      if (harbor) chapter(story)
      previous = 0
      renderer.setAnimationLoop(frame)
    },
    stop() {
      ledger.close()
      renderer.setAnimationLoop(null)
      keys.clear()
    },
  }
}
