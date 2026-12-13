import test from 'node:test'
import assert from 'node:assert/strict'
import { portCall, transfer } from './terminal.js'

test('each load travels with its ship, hoist and outbound truck without jumping',()=>{
  const bay = {x:-6,y:29.43,z:-13.64}
  const inbound = portCall(12)
  assert.deepEqual(transfer(12,bay).cargo,[inbound.x+bay.x,bay.y,inbound.z+bay.z])
  assert.deepEqual(portCall(52),portCall(60))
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
