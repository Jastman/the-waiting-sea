import test from 'node:test'
import assert from 'node:assert/strict'
import { portCall, transfer } from './terminal.js'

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
