import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { Group, Raycaster, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import Papa from 'papaparse'
import { trafficSchedule, waitingFleet } from './marine.js'
import { createCrew } from './crew.js'
import { shipCompany, terminalCompany } from './workforce.js'
import { portCall, transfer, stepPose, hipLevel } from './terminal.js'

async function terminalScene() {
  const data = await readFile('public/terminal.glb')
  const {scene} = await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')
  return scene
}

test('operators stay with their controls and a distant rig can move to the ship',async ()=>{
  const kit = await terminalScene()
  const crew = createCrew((name,parent)=>{
    const mesh = kit.getObjectByName(name).clone()
    parent.add(mesh)
    return mesh
  })
  const trolley = new Group(), ship = new Group()
  const driver = {id:0,seed:0,team:{shore:true}}
  crew.crane(trolley,5.56,-3.16,0,()=>driver)
  crew.aboard(ship)
  ship.position.x = 500
  const camera = {position:new Vector3(2,0,10)}
  crew.update(camera,0)
  const operator = trolley.getObjectByName('Worker')
  const control = trolley.getObjectByName('Console')
  const position = mesh=>mesh.getWorldPosition(new Vector3())
  const before = position(operator)
  trolley.updateMatrixWorld()
  const ray = new Raycaster(before.clone().add(new Vector3(0,1.2,3)),new Vector3(0,0,-1))
  assert.equal(crew.pick(ray),driver)
  const grip = operator.getObjectByName('Glove')
  const hand = grip.localToWorld(new Vector3(.01,-.32,0))
  const stick = control.localToWorld(new Vector3(.417,1.195,-.241))
  assert.ok(hand.distanceTo(stick)<.06)
  trolley.position.z -= 27
  crew.update(camera,10)
  assert.equal(position(operator).z,before.z-27)
  assert.equal(operator.parent,control.parent)
  camera.position.set(420,43,24)
  crew.update(camera,11)
  assert.equal(ship.getObjectByName('Worker'),operator)
  assert.equal(trolley.getObjectByName('Worker'),undefined)
  assert.equal(crew.pick(ray),undefined)
  assert.equal(operator.getObjectByName('Thigh').rotation.z,-.135)
})

test('reusing a rig restores the correct face, uniform, rank and protective equipment',async ()=>{
  const kit = await terminalScene()
  const crew = createCrew((name,parent)=>{
    const part = kit.getObjectByName(name).clone()
    parent.add(part)
    return part
  })
  const vessel = shipCompany(20,'Carrier')
  const master = vessel.at('master')
  const rig = crew.person(new Group(),master)
  const face = [...rig.head.morphTargetInfluences]
  assert.equal(rig.rank.geometry,kit.getObjectByName('Rank4').geometry)
  assert.equal(rig.hat.geometry,kit.getObjectByName('MasterCap').geometry)
  assert.ok(rig.limbs.every(l=>l.hand.visible))
  crew.identity(rig,vessel.at('bosun'))
  assert.notDeepEqual(rig.head.morphTargetInfluences,face)
  assert.equal(rig.body.geometry,kit.getObjectByName('DeckJacket').geometry)
  assert.ok(!rig.rank.visible && rig.protection.every(mesh=>mesh.visible))
  crew.identity(rig,terminalCompany(0,'Pier T',true).at('walk4'))
  assert.equal(rig.hat.geometry,kit.getObjectByName('Hardhat').geometry)
  crew.identity(rig,master)
  assert.deepEqual(rig.head.morphTargetInfluences,face)
  assert.ok(rig.rank.visible && rig.protection.every(mesh=>!mesh.visible))
})

test('the exported apron joins Pier T along its back and sides and leaves West Basin open',async ()=>{
  const scene = await terminalScene()
  const shore = scene.getObjectByName('Shore')
  const pavement = scene.getObjectByName('Pavement')
  const ray = new Raycaster(new Vector3(),new Vector3(0,-1,0))
  function ground(x,z) {
    ray.ray.origin.set(x,100,z)
    return ray.intersectObjects([shore,pavement])[0]?.object
  }
  for (const x of [-299,-150,0,150,299]) {
    assert.equal(ground(x,-289.9),pavement)
    assert.equal(ground(x,-290.1),shore)
    assert.equal(ground(x,-550),shore)
  }
  for (const x of [-301,301]) assert.equal(ground(x,-150),shore)
  for (let t=0;t<=152;t+=4) {
    const {x,z} = portCall(t)
    for (const dx of [-148,0,148]) assert.equal(ground(x+dx,z-21),undefined)
  }
})

test('continuous vessel schedules hand off to a single berth without jumping or overlapping',async ()=>{
  const chart = (await terminalScene()).getObjectByName('Shore').userData
  const ships = trafficSchedule(chart)
  const previous = []
  for (let t=0;t<=21600;t+=2) {
    const poses = ships.map(ship=>ship.sample(t))
    assert.ok(poses.filter(p=>p.service!==undefined).length<=1)
    const positions = poses.map(p=>p.position ?? portCall(p.service))
    positions.forEach(({x,z},i)=>{
      const yaw = poses[i].yaw ?? 0
      if (previous[i]) {
        assert.ok(Math.hypot(x-previous[i].x,z-previous[i].z)<12)
        assert.ok(Math.cos(yaw-previous[i].yaw)>Math.cos(Math.PI/36))
      }
      for (let j=0;j<i;j++) assert.ok(Math.hypot(x-positions[j].x,z-positions[j].z)>200)
      previous[i] = {x,z,yaw}
    })
  }
  const visits = Papa.parse(await readFile('public/ships.csv','utf8'),{header:true}).data
  const queue = waitingFleet(chart,visits)
  assert.ok(queue.some(v=>v.tanker) && queue.some(v=>!v.tanker))
  for (const [i,ship] of queue.entries()) {
    const {position} = ship.sample(0)
    for (const other of queue.slice(i+1)) {
      assert.ok(position.distanceTo(other.sample(0).position)>(ship.length+other.length)/2)
    }
  }
})

test('boots stay level, plant during stance and clear the deck during swing',()=>{
  for(const scale of [.96,1.05]){
    for(let i=0;i<100;i++){
      const t = i/100
      const height = hipLevel(t)
      const {hip,knee,ankle} = stepPose(t,height,scale)
      const sole = height-.4*(Math.cos(hip)+Math.cos(hip+knee))-.087
      assert.ok(Math.abs(hip+knee+ankle)<1e-8)
      assert.ok(sole>=-1e-8)
      if (t<=.5) {
        assert.ok(sole<.002)
        assert.ok(Math.abs(scale*.4*(Math.sin(hip)+Math.sin(hip+knee))+1.32*t-.33)<.002)
      }
      if (t===.75) assert.ok(sole>.1)
    }
  }
})

test('each load travels with its ship, hoist and outbound truck without jumping',()=>{
  const bay = {x:-6,y:29.43,z:-13.64}
  const inbound = portCall(12)
  assert.deepEqual(transfer(12,bay).cargo,[inbound.x+bay.x,bay.y,inbound.z+bay.z])
  assert.equal(portCall(52).x,portCall(60).x)
  for (const t of [52,62,72,92,98]) {
    const before = transfer(t-.001,bay), after = transfer(t+.001,bay)
    before.cargo.forEach((v,i)=>assert.ok(Math.abs(v-after.cargo[i])<.001))
  }
  const crossing = transfer(67,bay)
  assert.equal(crossing.cargo[2],crossing.hookZ)
  assert.ok(crossing.bottom>40)
  const delivered = transfer(109,bay)
  assert.equal(delivered.truck,delivered.cargo[0])
  assert.ok(delivered.truck>bay.x)
  assert.ok(portCall(129).z>portCall(94).z)
})

test('independent lifts keep trailers separated and hold cargo until release',()=>{
  const bays = [-56.4,-6,44.4].map((x,i)=>({x,y:i===1?29.43:35.01,z:-13.64}))
  const states = t=>bays.map((bay,i)=>transfer(t,bay,i))
  assert.equal(new Set(states(67).map(s=>s.hookZ)).size,3)
  for(let tick=0;tick<1520;tick++){
    const trucks = states(tick/10)
    trucks.forEach((s,i)=>{
      if(i) assert.ok(s.truck-trucks[i-1].truck>16)
      if(s.delivered) assert.deepEqual(s.cargo,[s.truck,4.32,-18])
      if(s.hookZ<9.35 && s.hookZ>-17.99) assert.ok(s.bottom>=48)
    })
  }
})
