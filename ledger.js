import * as T from 'three/webgpu'

const $ = selector=>document.querySelector(selector)

export function personnel(terminal,camera,controls,scene,relight,jump) {
  const ledger = $('#ledger'), company = $('#company'), employee = $('#employee'), search = $('#findCrew')
  const {traffic,staff} = terminal
  let panel, teams, team, person, following, saved, room, occupant, rooms
  const last = new T.Vector3(), offset = new T.Vector3(), rotation = new T.Quaternion()

  function cutaway() {
    room = new T.Group()
    scene.add(room)
    terminal.part('DutyRoom',room)
    rooms = ['PlanningDesk','PlantRoom','Galley'].map(name=>terminal.part(name,room))
    occupant = staff.person(room,person)
    const light = new T.HemisphereLight(0xfff8eb,0x9aaabb,1.3)
    room.add(light)
  }
  function release() {
    if (!following) return
    following = null
    if (room?.visible) room.visible = false
    camera.position.copy(saved.eye)
    controls.target.copy(saved.target)
    controls.minDistance = saved.min
    controls.maxDistance = saved.max
    relight()
  }
  function visit() {
    if (following) return release()
    if (person.resting) return
    const archive = terminal.archive.indexOf(team)
    if (archive>=0 && $('#shipPicker').selectedIndex!==archive) jump(archive)
    const ship = traffic.fleet.findIndex(v=>v.company===team)
    if (ship>=0) {
      $('#watchShip').selectedIndex = ship
      $('#watchShip').onchange()
    }
    terminal.releaseCrew()
    traffic.release()
    const station = terminal.workplace(person)
    saved = {eye:camera.position.clone(),target:controls.target.clone(),min:controls.minDistance,max:controls.maxDistance}
    if (!station) {
      if (!room) cutaway()
      room.visible = true
      room.position.copy(controls.target).setY(240)
      const type = /engine|workshop|pump|electrical/i.test(person.home)?1:/galley|mess/i.test(person.home)?2:0
      rooms.forEach((mesh,i)=>mesh.visible = i===type)
      staff.identity(occupant,person)
    }
    following = station?.mount??room
    following.getWorldPosition(last)
    following.getWorldQuaternion(rotation)
    controls.target.copy(last).addScaledVector(camera.up,1.15)
    const outboard = ['bridge','deck','master'].includes(station?.role)
    offset.set(station?1.7:-1.1,station?.role==='lift' ? .65 : 1,outboard?Math.sign(following.position.z)*3.5:3.5)
    offset.applyQuaternion(rotation).multiplyScalar(Math.max(outboard?1.3:1.1,1/camera.aspect))
    camera.position.copy(controls.target).add(offset)
    controls.minDistance = .75
    controls.maxDistance = station?80:8
    relight()
    refresh()
  }
  function refresh() {
    if (!person) return
    const {role,shift,location,task,since,until,last:prior,resting} = person
    const watch = shift===null?'Day staff':`${team.shore?'Shift':'Watch'} ${'ABC'[shift]}`
    $('#rank').textContent = role
    $('#duty').textContent = `${watch} · ${person.department} · ${location}`
    $('#assignment').textContent = task
    $('#jobProgress').hidden = !Number.isFinite(until)
    if (Number.isFinite(until)) $('#jobProgress').value = (team.now-since)/(until-since)
    const elapsed = team.now-since
    const age = elapsed<60?`${elapsed}s`:`${Math.floor(elapsed/60)}m`
    $('#logEntry').textContent = `${age} ${resting?'off duty':'on task'}${prior?` · Last: ${prior}`:''}`
    $('#visit').hidden = resting
    $('#visit').textContent = following?'Leave workstation':terminal.workplace(person)?'Follow at station →':'Visit modeled cutaway →'
  }
  function select(next) {
    release()
    person = next
    ledger.querySelector('article').hidden = !person
    $('#noCrew').hidden = !!person
    employee.hidden = !person
    if (!person) return
    employee.value = person.id
    $('#story').textContent = person.story
    const link = p=>{
      const button = document.createElement('button')
      button.textContent = `${p.name} · ${p.role} →`
      button.onclick = ()=>{search.value=''; list(p)}
      return button
    }
    $('#supervisor').replaceChildren(person.manager?link(person.manager):'Head of command')
    const reports = $('#reports')
    reports.replaceChildren()
    if (person.reports.length) {
      const title = document.createElement('small')
      title.textContent = `Direct reports · ${person.reports.length}`
      reports.append(title,...person.reports.map(link))
    }
    refresh()
    panel.scrollTop = 0
  }
  function list(preferred) {
    team = teams[company.selectedIndex]
    const query = search.value.trim().toLowerCase()
    const matches = team.members.filter(p=>`${p.name} ${p.role} ${p.home} ${p.department} ${p.key==='master'?'captain':''}`.toLowerCase().includes(query))
    matches.sort((a,b)=>Number(a.resting)-Number(b.resting))
    employee.replaceChildren(...matches.map(p=>new Option(`${p.name} · ${p.role} · ${p.home}${p.shift===null?'':' · '+'ABC'[p.shift]}`,p.id)))
    select(preferred??matches.find(p=>!p.resting)??matches[0])
  }
  function open(p) {
    teams = terminal.teams()
    panel = $(terminal.root.visible?'#terminalPanel':'#fleetPanel')
    panel.classList.add('reading')
    panel.prepend(ledger)
    ledger.hidden = false
    company.replaceChildren(...teams.map(t=>new Option(`${t.shore?'Quay':'Ship'} · ${t.name} (${t.members.length})`,t.index)))
    company.value = p.team.index
    search.value = ''
    list(p)
    $('#closeLedger').focus()
  }
  function close() {
    release()
    ledger.hidden = true
    panel?.classList.remove('reading')
    person = null
  }
  $('#closeLedger').onclick = close
  $('#visit').onclick = ()=>{visit();refresh()}
  $('#shipCrew').onclick = ()=>open(terminal.archive[$('#shipPicker').selectedIndex].at('master'))
  $('#portCrew').onclick = ()=>open(traffic.group.visible?traffic.selected.at('master'):terminal.pier.at('sts1'))
  company.onchange = ()=>{search.value='';list()}
  search.oninput = ()=>list()
  employee.onchange = ()=>select(team.members.find(p=>p.id===Number(employee.value)))
  let tick
  function update() {
    if (!person) return
    if (following===room && room?.visible) {
      const phase = team.now*.83+person.id
      occupant.head.rotation.y = .32*Math.sin(phase)
      for (const {arm,elbow,side} of occupant.limbs) {
        arm.rotation.z = .54+.18*side*Math.cos(phase)
        elbow.rotation.z = .96+.19*Math.sin(phase)
      }
      if (person.resting || terminal.workplace(person)) release()
    } else if (following) {
      const station = terminal.workplace(person)
      if (!station) release()
      else {
        following = station.mount
        following.getWorldPosition(offset)
        offset.sub(last)
        camera.position.add(offset)
        controls.target.add(offset)
        last.add(offset)
      }
    }
    if (tick!==team.now) {
      tick = team.now
      refresh()
    }
  }
  function translateReturn(delta) {
    if (!following) return
    saved.eye.add(delta)
    saved.target.add(delta)
  }
  return {open,close,update,release,translateReturn,get tracking(){return !!following},get indoors(){return room?.visible}}
}
