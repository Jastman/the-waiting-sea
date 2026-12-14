import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { preview } from 'vite'
import { addPoint, segments } from './tracks.js'
import { inside } from './analysis.js'
import { activity, defaultTime, sampleVoyage, stories, windowFor } from './voyages.js'

test('replay wraps north and never fills AIS gaps longer than five minutes',()=>{
  const track = [[0,-118,33,0,359,1],[300,-119,34,8,1,0],[601,-120,35,0,180,5]]
  assert.deepEqual(sampleVoyage(track,150),{
    time:150,lon:-118.5,lat:33.5,speed:4,heading:0,status:1,interpolated:true,
  })
  for (const time of [-1,301,600,602]) assert.equal(sampleVoyage(track,time),undefined)
  assert.equal(activity(sampleVoyage(track,300)),'Underway')
  assert.equal(activity(sampleVoyage(track,601)),'Moored')
  assert.deepEqual(windowFor(track,150),[0,300])
  assert.deepEqual(windowFor(track,601),[601,601])
})

test('each Harbor story has continuous reports through departure',async()=>{
  const tracks = JSON.parse(await readFile('public/voyages.json','utf8'))
  assert.equal(defaultTime(tracks[6]),1704069306)
  for (const {id,at} of stories) {
    const t = 1704067200+at
    const track = tracks[id]
    const [,end] = windowFor(track,t)
    assert.ok(end-t>600)
    const first = sampleVoyage(track,t)
    if (id===29) assert.equal(activity(first),'At anchor')
    const last = sampleVoyage(track,end)
    assert.equal(activity(last),'Underway')
    assert.ok(Math.hypot(first.lon-last.lon,first.lat-last.lat)>.005)
  }
})

test('fleet icons use the original AIS fixes and lie off the charted land',async()=>{
  const [fleet,shore,tracks] = await Promise.all(['fleet','shore','january'].map(async name=>
    JSON.parse(await readFile(`public/${name}.json`,'utf8'))))
  for (const {id,time,lon,lat,name} of fleet) {
    assert.ok(tracks[0].some(([v,t,x,y])=>v===id && time===t && lon===x && lat===y),name)
    assert.ok(!shore.some(ring=>inside(lon,lat,ring)),name)
  }
})

test('AIS uses Pacific dates and does not draw through missing fixes',()=>{
  const days = Array.from({length:4},()=>new Map())
  for (const hour of ['06:59','07:00','07:30','08:01']) {
    addPoint(days,{MMSI:'111111111',LON:-118.2,LAT:33.69,SOG:'0.2',BaseDateTime:`2021-10-19T${hour}:00`})
  }
  assert.equal(days[0].get('111111111').length,1)
  const {lines,slowMs} = segments(days[1].get('111111111'))
  assert.deepEqual(lines.map(line=>line.length),[4,2])
  assert.equal(slowMs,1800000)
})

test('harbor, vessel inspection, daily reports, Cesium map and local AIS import',async t=>{
  const server = await preview({preview:{host:'127.0.0.1',port:4190,strictPort:true}})
  t.after(()=>server.httpServer.close())
  const browser = await chromium.launch({args:['--enable-unsafe-swiftshader']})
  t.after(()=>browser.close())
  const page = await browser.newPage({viewport:{width:1440,height:900}})
  const errors = []
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',msg=>{if(['error','warning'].includes(msg.type())) console.log(msg.text().slice(0,300))})
  page.setDefaultTimeout(90000)
  const shot = async name=>{
    if (process.env.CAPTURE) {
      await page.waitForTimeout(1400)
      await page.screenshot({path:`preview.${name}.jpg`,quality:90})
    }
  }
  await page.goto('http://127.0.0.1:4190')
  await page.waitForSelector('#port.ready')
  await shot('desktop')
  await page.click('#inspect')
  await page.waitForSelector('#fleetPanel:visible')
  await shot('ship')
  await page.click('#scene')
  await page.click('#enterBay')
  await page.waitForFunction(()=>document.querySelector('#watchStatus').textContent.includes('Waiting'))
  await page.click('#chart')
  await page.waitForSelector('#chartSimulation')
  assert.equal(await page.locator('#chartSimulation option').count(),71)
  assert.match(await page.textContent('#detail'),/Waiting\n33\.[0-6]\d+° N/)
  await page.selectOption('#chartSimulation',{label:'Main Channel 2 · Angels Gate'})
  await page.click('#models')
  await page.waitForFunction(()=>document.querySelector('#watchStatus').textContent.includes('Main Channel 2'))
  await page.click('#clearance')
  await page.click('#play[aria-label="Pause timeline"]')
  await page.locator('.ruler input').press('Home')
  assert.equal(await page.textContent('#waiting'),'55')
  await page.getByRole('button',{name:'Sep 20'}).click()
  assert.equal(await page.textContent('#waiting'),'26')
  assert.equal(await page.textContent('#berthed'),'29')
  await page.locator('.ruler input').press('End')
  assert.equal(await page.textContent('#waiting'),'0')
  assert.equal(await page.textContent('#berthed'),'55')
  await page.click('#models')
  await page.click('#leaveTerminal')
  await page.click('#scene')
  assert.deepEqual(await page.locator('nav > button').allTextContents(),['Harbor','Explore'])
  await page.click('#weatherToggle')
  assert.ok(await page.isVisible('#weatherPanel'))
  await page.keyboard.press('Escape')
  assert.ok(await page.isHidden('#weatherPanel'))
  await page.click('#explore')
  await page.click('#chart')
  await page.waitForSelector('#map canvas')
  await page.waitForSelector('#mapShip')
  assert.equal(await page.locator('#mapShip option').count(),11)
  await page.waitForSelector('#chartScale output:visible')
  assert.match(await page.textContent('#chartScale output'),/^[\d.]+ NM$/)
  await page.click('#fold')
  assert.ok(await page.isHidden('#layers'))
  await page.click('#fold')
  assert.ok(await page.isVisible('#mapShip'))
  await shot('fleet')
  await page.selectOption('#archive','reports')
  await page.getByRole('button',{name:'Oct 21'}).click()
  assert.equal(await page.textContent('#waiting'),'79')
  await page.getByText(/Counts, not positions/).waitFor()
  await shot('map')
  await page.setInputFiles('#csv',{name:'test.csv',mimeType:'text/csv',buffer:Buffer.from(
    'MMSI,LON,LAT,SOG,BaseDateTime\n111111111,-118.25,33.645,0.1,2021-10-21T14:00:00\n111111111,-118.2501,33.645,0.2,2021-10-21T14:15:00'
  )})
  await page.getByText(/1 AIS vessel .*0.3 low-speed vessel-hours/).waitFor()
  await page.click('#upload')
  await page.selectOption('#archive','hours')
  assert.equal(await page.textContent('#berthed'),'1958')
  await page.locator('.ruler input').press('End')
  assert.equal(await page.textContent('time'),'Oct 21 · 23:00 PDT')
  await page.click('#tilt')
  await page.waitForFunction(()=>window.Cesium && document.querySelector('#tilt').getAttribute('aria-pressed')==='true')
  await shot('hours')
  for(let i=0;i<8;i++){
    await page.mouse.click(720,440)
    if (await page.isVisible('#detail')) break
    await page.waitForTimeout(350)
  }
  await page.getByText(/cargo and tanker vessels in the study zone/).waitFor()
  await page.mouse.click(1100,280)
  await page.selectOption('#archive','visits')
  assert.equal(await page.textContent('#waiting'),'151')
  assert.equal(await page.textContent('#berthed'),'120')
  await shot('visits')
  await page.selectOption('#kind','Tanker')
  assert.equal(await page.textContent('#waiting'),'34')
  await page.selectOption('#kind','')
  await page.locator('#minimum').press('End')
  assert.equal(await page.textContent('#waiting'),'2')
  await page.locator('#height').press('End')
  assert.equal(await page.textContent('#factor'),'3×')
  const download = page.waitForEvent('download')
  await page.click('#export')
  const geo = JSON.parse(await readFile(await (await download).path(),'utf8'))
  assert.deepEqual(geo.features.map(f=>f.properties.Ship),['V094','V133'])
  assert.deepEqual(geo.features[0].geometry.coordinates,[-118.2057,33.704])
  await page.locator('#height').press('Home')
  for (let i=0;i<3;i++) await page.locator('#height').press('ArrowRight')
  await page.selectOption('#archive','fixes')
  assert.equal(await page.textContent('#berthed'),'2704')
  await shot('tracks')
  await page.route('**/ion-config.json', route=>route.fulfill({json:{assetId:123,accessToken:'test-only'}}))
  await page.route('https://api.cesium.com/v1/assets/123/endpoint*', route=>route.fulfill({
    headers:{'access-control-allow-origin':'*'},
    json:{type:'3DTILES',url:'http://127.0.0.1:4190/test-tileset.json',accessToken:'test-only',attributions:[]},
  }))
  await page.route('**/test-tileset.json',route=>route.fulfill({json:{
    asset:{version:'1.1'},geometricError:0,
    root:{geometricError:0,boundingVolume:{region:[-2.065,.587,-2.060,.590,0,1]}},
  }}))
  await page.click('#ion')
  await page.waitForSelector('#ion[aria-pressed=true]')
  await page.click('#ion')
  assert.equal(await page.getAttribute('#ion','aria-pressed'),'false')
  await page.click('#chart')
  await shot('2d')
  await page.locator('#velocity').press('ArrowRight')
  assert.ok(Number(await page.textContent('#berthed'))<2704)
  await page.route('https://api.cesium.com/v1/assets/3830182/endpoint*',route=>route.fulfill({
    status:403,headers:{'access-control-allow-origin':'*'},json:{message:'Unavailable'},
  }))
  await page.click('#aerial')
  await page.getByText(/Google satellite imagery unavailable/).waitFor()
  assert.equal(await page.getAttribute('#aerial','aria-pressed'),'false')
  await page.selectOption('#archive','reports')
  await page.click('#scene')
  await page.setViewportSize({width:390,height:844})
  await shot('mobile')
  await page.click('#about')
  assert.equal(await page.locator('tbody tr').count(),4)
  assert.deepEqual(errors,[])
})
