import test from 'node:test'
import assert from 'node:assert/strict'
import { dispatchQuay, shipCompany, terminalCompany } from './workforce.js'

test('every employee has a stable identity and reports within a single chain of command',()=>{
  const names = new Set(), ids = new Set()
  for (let i=0;i<91;i++) {
    const team = i<9?terminalCompany(i,'Port',i===0):shipCompany(i,'Ship',i%2===1)
    const [root] = team.members
    assert.equal(root.role,i<9?'Terminal director':'Master')
    for (const p of team.members) {
      assert.ok(p.story && p.task && p.location)
      assert.ok(!ids.has(p.id) && !names.has(p.name))
      ids.add(p.id)
      names.add(p.name)
      let boss = p
      const chain = new Set()
      while (boss.manager) {
        assert.ok(!chain.has(boss))
        chain.add(boss)
        assert.ok(boss.manager.reports.includes(boss))
        boss = boss.manager
      }
      assert.equal(boss,root)
    }
  }
  const pump = shipCompany(21,'Tanker',true).at('pump')
  assert.equal(pump.manager.role,'Chief officer')
  assert.equal(pump.story,shipCompany(21,'Tanker',true).at('pump').story)
})

test('anchorage duties change hands, while off-camera workers and supervisors process reports',()=>{
  const ship = shipCompany(21,'Tanker',true)
  const first = ship.at('oow')
  ship.sail(0,'Waiting')
  ship.sail(14399,'Waiting')
  assert.equal(ship.at('oow'),first)
  assert.match(first.task,/Anchor watch/)
  assert.ok(ship.at('cook').done>0)
  ship.sail(14400,'Waiting')
  assert.notEqual(ship.at('oow'),first)
  assert.ok(first.resting)
  assert.match(ship.at('oow').task,/Anchor watch/)
  ship.sail(14401,'Outbound')
  assert.match(ship.at('oow').task,/Outbound/)
  assert.equal(ship.at('oow').manager,ship.at('chief'))
  assert.equal(ship.at('oiler').manager,ship.at('engine'))
  assert.ok(ship.posts.get('oow').filter(p=>!p.resting).length===1)
})

test('advancing, pausing and rewinding preserve independent assignments and sign-offs',()=>{
  const team = terminalCompany(0,'Pier T',true)
  const snapshot = ()=>team.members.map(p=>[p.task,p.last,p.since,p.done])
  const advance = t=>team.update(t,'Yard',{})
  advance(300)
  const expected = snapshot()
  assert.ok(expected.some(([task,last])=>/Review .*report/.test(task+last)))
  advance(300)
  assert.deepEqual(snapshot(),expected)
  advance(28801)
  assert.equal(team.at('walk1').shift,1)
  advance(0)
  for (let i=1;i<=300;i++) advance(i)
  assert.deepEqual(snapshot(),expected)
})

test('dispatch waits for the assigned person, reverses for loading and replays the same sequence',()=>{
  const team = terminalCompany(1,'Quay')
  const dispatch = dispatchQuay(team,0)
  const first = dispatch(0)
  assert.equal(first.job.actor,team.at('planner'))
  const next = dispatch(first.job.end)
  assert.equal(next.job.actor,team.at('dispatch'))
  assert.equal(next.progress,0)
  assert.ok(dispatch(500).reverse)
  const replay = dispatch(10)
  assert.equal(replay.job.actor,first.job.actor)
  const other = terminalCompany(2,'Quay')
  other.at('planner').years = first.job.actor.years+5
  assert.ok(dispatchQuay(other,0)(0).job.end<first.job.end)
})

test('a box can be stacked only once and only after the tally clerk receives it',()=>{
  const team = terminalCompany(0,'Pier T',true)
  const moves = [{depart:90}]
  let check, stack
  for (let tick=0;tick<=300;tick++) {
    const orders = {}
    team.yard.step(tick,tick,moves,orders)
    if (orders.clerk) check = tick
    if (orders.dispatch) {
      assert.match(orders.dispatch,/SNDU 014320/)
      assert.equal(stack,undefined)
      stack = tick
      assert.ok(Object.values(orders).some(task=>task.includes('Stack SNDU 014320')))
    }
    team.update(tick,'Discharge',orders)
  }
  assert.ok(check>90 && stack>check)
})
