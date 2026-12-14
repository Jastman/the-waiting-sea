import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { Raycaster, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import Papa from 'papaparse'
import { trafficSchedule, waitingFleet } from './marine.js'
import { portCall, transfer, stepPose, hipLevel } from './terminal.js'

async function terminalScene() {
  const data = await readFile('public/terminal.glb')
  const {scene} = await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')
  return scene
}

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
