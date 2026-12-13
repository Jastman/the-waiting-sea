import test from 'node:test'
import assert from 'node:assert/strict'
import { readConditions, weatherURL } from './weather.js'
import { plan } from './graphics/march-plan.mjs'

test('the marine layer resolves 240 m shapes at the planned view angles',()=>{
  const {rows} = plan({bottom:650,top:1500,eye:64,steps:24,feature:240,maxDist:12000})
  assert.ok(rows.every(row=>row.banding!=='risk'))
})

test('late Pacific afternoon selects the following UTC day, not the previous weather hour',()=>{
  const url = new URL(weatherURL('archive',21))
  assert.equal(url.searchParams.get('end_date'),'2021-10-22')
  const hourly = {time:['2021-10-21T23:00','2021-10-22T00:00'],temperature_2m:[20,18],
    cloud_cover:[1,80],wind_speed_10m:[0,4],wind_direction_10m:[20,90],precipitation:[0,2]}
  const result = readConditions({hourly},new Date('2021-10-21T17:30:00-07:00'))
  assert.equal(result.cover,80)
  assert.equal(result.rain,2)
  assert.throws(()=>readConditions({hourly},new Date('2021-10-21T08:00:00-07:00')),/Incomplete/)
})

test('current weather rejects missing and stale readings without treating zero as missing',()=>{
  const current = {time:new Date().toISOString().slice(0,16),temperature_2m:15,cloud_cover:0,
    wind_speed_10m:0,wind_direction_10m:0,precipitation:0,visibility:10000}
  assert.equal(readConditions({current}).cover,0)
  assert.throws(()=>readConditions({current:{...current,visibility:null}}),/Incomplete/)
  assert.throws(()=>readConditions({current:{...current,time:'2021-10-21T00:00'}}),/stale/)
})
