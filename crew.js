import * as T from 'three/webgpu'

export function uniform(agent) {
  if (!agent) return 'Worker'
  const {team,key,seed} = agent
  if (team.shore) {
    if (['director','super','yard','planner','dispatch','gate','maintenance','safety','clerk'].includes(key)) return 'Shore'
    return key==='foreman' || seed%2 ? 'Lime' : 'Worker'
  }
  if (['master','oow','chief','cadet'].includes(key)) return 'Officer'
  if (['cook','steward'].includes(key)) return 'Cook'
  if (['ab','helm'].includes(key)) return 'Shore'
  return agent.department==='Engineering'?'Engine':'Deck'
}

export function createCrew(part) {
  const wardrobe = new T.Group(), garments = new Map()
  function fit(mesh,name) {
    if (!garments.has(name)) garments.set(name,part(name,wardrobe))
    const garment = garments.get(name)
    mesh.geometry = garment.geometry
    mesh.material = garment.material
  }
  const helmets = [0xffb532,0xe4ded2,0xe95e1c].map(color=>new T.MeshStandardMaterial({color,roughness:.32}))
  function identity(rig,agent) {
    const {body,head,neck,hat,hair,beard,ears,rank,limbs,protection} = rig
    const {seed=0,woman=false,years=0,key,shift} = agent??{}
    const style = uniform(agent)
    const port = style==='Worker' || style==='Lime'
    const coveralls = style==='Deck' || style==='Engine'
    const ppe = port || coveralls
    fit(body,style==='Worker'?'Worker':style+'Jacket')
    for (const item of protection) item.visible = ppe
    hat.visible = ppe || key==='master' || style==='Cook'
    if (ppe) {
      fit(hat,'Hardhat')
      hat.material = helmets[key==='foreman' || key==='ce'?1:seed%3]
    } else if (hat.visible) fit(hat,key==='master'?'MasterCap':'GalleyCap')
    rank.visible = style==='Officer'
    if (rank.visible) {
      const bars = {master:4,chief:3,cadet:1,oow:shift===0?1:2}
      fit(rank,`Rank${bars[key]}`)
    }
    const unit = bit=>((seed>>>bit)&255)/255
    const tone = new T.Color([0xfff6e9,0xeecfbd,0xc99c82,0x997361,0xffdec3,0xfff9fa,0x80574a][(seed>>>9)%7])
    tone.multiplyScalar(.86+.28*unit(20))
    for (const mesh of [head,neck,ears]) mesh.material.color.copy(tone)
    hair.visible = !hat.visible
    const cut = woman && seed%3 ? 2 : seed%2
    const tint = hair.material
    fit(hair,`Hair${cut}`)
    hair.material = tint
    const hairColor = years>20 && seed%2 ? 0x837c72 : [0x231b19,0x171719,0x65422d,0x43302a,0x997353][(seed>>>17)%5]
    hair.material.color.setHex(hairColor)
    beard.visible = !woman && years>3 && seed%4===0
    beard.material.color.setHex(hairColor)
    head.scale.set(.96+.08*unit(0),.95+.1*unit(8),.94+.12*unit(16))
    const morph = (name,value)=>{head.morphTargetInfluences[head.morphTargetDictionary[name]] = value}
    morph('Structure',unit(5))
    morph('Jaw',woman ? .55+.45*unit(13) : .65*unit(13))
    morph('Nose',unit(21))
    morph('Cheek',unit(10))
    morph('Maturity',Math.min(1,years/32+.15*unit(24)))
    const height = (woman ? .9 : .955)+unit(3)*.12
    const build = (woman ? .85 : .91)+unit(15)*.18
    rig.height = height
    body.scale.set(build,height,build)
    const sleeve = style==='Shore'?'Blue':coveralls?style:'White'
    for (const {leg,shin,arm,elbow,hand} of limbs) {
      fit(leg,coveralls?style+'Thigh':'Thigh')
      fit(shin,coveralls?style+'Shin':ppe?'Shin':'Trouser')
      fit(arm,port?'Sleeve':sleeve+'Sleeve')
      fit(elbow,ppe?'Glove':sleeve+'Cuff')
      hand.visible = !ppe
      hand.material.color.copy(tone)
    }
    rig.agentId = agent?.id
  }
  function person(parent,agent) {
    const body = part('Worker',parent)
    const head = part('Head',body)
    const neck = part('Neck',body)
    const hat = part('Hardhat',head)
    const protection = ['HelmetTrim','Headset','Visor'].map(name=>part(name,head))
    const hair = part('Hair0',head), beard = part('Beard',head), ears = part('Ears',head)
    const rank = part('Rank4',body)
    for (const mesh of [head,neck,hair,beard,ears]) mesh.material = mesh.material.clone()
    neck.position.y = head.position.y = 1.427
    const limbs = [-1,1].map(side=>{
      const leg = part('Thigh',body), shin = part('Shin',leg), foot = part('Boot',shin)
      const arm = part('Sleeve',body), elbow = part('Glove',arm)
      leg.position.set(0,.86,side*.095)
      shin.position.y = foot.position.y = -.4
      arm.position.set(0,1.36,side*.236)
      elbow.position.y = -.285
      const hand = part('Hand',elbow)
      hand.material = hand.material.clone()
      return {side,leg,shin,foot,arm,elbow,hand}
    })
    const rig = {body,head,neck,hat,hair,beard,ears,rank,protection,limbs}
    identity(rig,agent)
    return rig
  }

  // Keep the full joint rig only on nearby equipment. The station stays
  // in its parent's frame, even when the trolley or hull changes course.
  const stations = [], pool = [], center = new T.Vector3()
  const occupied = new Map()
  function station(parent,role,x,y,z,yaw=0,occupant) {
    const mount = new T.Group()
    mount.position.set(x,y,z)
    mount.rotation.y = yaw
    parent.add(mount)
    if (role==='drive' || role==='lift') {
      part('Seat',mount)
      part(role==='drive'?'Wheel':'Console',mount)
    }
    stations.push({mount,role,id:stations.length,occupant})
  }
  function crane(parent,x,y,z,occupant) {
    const cab = part('OperatorCab',parent)
    cab.position.set(x,y,z)
    part('CabGlass',cab)
    station(cab,'lift',0,-.29,0,Math.PI,occupant)
  }
  function aboard(hull,tanker=false,company) {
    const wings = part('BridgeWings',hull)
    wings.position.x = hull.userData.bridgeOffset??0
    if (!tanker) part('Foredeck',hull)
    if (company) station(wings,'master',-83,40.84,21.85,-.43,()=>company()?.at('master'))
    for (const side of [-1,1]) {
      station(wings,'bridge',-81,40.84,21.7*side,0,()=>company?.()?.at(side===1?'oow':'ab'))
      station(hull,'deck',tanker?90:121,15.4,side*(tanker?15:9),-side*.83,()=>company?.()?.at(side===1?'bosun':'deck'))
    }
  }
  function active(mount) {
    for (let node=mount;node;node=node.parent) {
      if (!node.visible && !node.parent?.isLOD) return false
    }
    return true
  }
  function workplace(person) {
    if (person.resting) return
    return stations.find(s=>s.occupant?.()===person && active(s.mount))
  }
  function update(camera,time,walkers=[]) {
    let used = 0
    occupied.clear()
    for (const {body,agent} of walkers) {
      if (active(body)) occupied.set(body,agent)
    }
    for (const {mount,role,id,occupant} of stations) {
      if (!active(mount) || mount.getWorldPosition(center).distanceToSquared(camera.position)>160**2) continue
      const agent = occupant?.()
      if (agent?.resting) continue
      const identityId = agent?.id??id
      const rig = pool[used] ??= person(mount,agent)
      used++
      const {body,head,limbs} = rig
      if (body.parent!==mount) mount.add(body)
      if (rig.agentId!==agent?.id) identity(rig,agent)
      occupied.set(body,agent)
      body.visible = true
      const seated = role==='drive' || role==='lift'
      if (seated) body.scale.set(1,1,1)
      const phase = identityId*2.39
      const look = Math.sin(.83*time+phase)
      const reach = Math.sin(1.65*time+phase)
      head.rotation.y = (seated ? .21 : .57)*look
      head.rotation.z = (role==='lift'?-.54:role==='bridge'?-.17:0)+.07*reach
      body.rotation.y = seated?0:.14*look
      for (const {side,leg,shin,arm,elbow} of limbs) {
        leg.rotation.z = seated?1.54:side*.135
        shin.rotation.z = seated?-1.37:0
        if (role==='deck' || role==='master') {
          const radio = side===1 ? T.MathUtils.smoothstep(look,.35,.95) : 0
          arm.rotation.z = .07*reach+.65*radio
          elbow.rotation.z = .18+2.35*radio
        } else {
          const movement = side*reach*(role==='drive' ? .025 : .065)
          arm.rotation.z = (seated ? .36 : .66)+movement
          elbow.rotation.z = (seated?1.54:.86)-movement*1.5
        }
      }
    }
    for (let i=used;i<pool.length;i++) pool[i].body.visible = false
  }
  function pick(ray) {
    const hit = ray.intersectObjects([...occupied.keys()],true).find(h=>h.object.visible)
    if (!hit) return
    let node = hit.object
    while (node && !occupied.has(node)) node = node.parent
    return occupied.get(node)
  }
  return {person,station,crane,aboard,update,workplace,pick,identity}
}
