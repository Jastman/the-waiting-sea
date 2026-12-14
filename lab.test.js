import test from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { preview } from 'vite'
import { atTime, latAt, lonAt, parseSurveys, traffic, volume } from './analysis.js'

const header = 'date,datum,lon,lat,depth_m,uncertainty_m'
const rows = ['2021-01-01','2023-10-01'].map((date,i)=>
  `${date},MLLW,${lonAt(25)},${latAt(-25)},${15+i},0.12`)
const csv = [header,...rows].join('\n')

test('grids enforce a common datum and no extrapolation, volume counts paired cell centers',()=>{
  const grids = parseSurveys(csv)
  assert.deepEqual(grids.sample(0,-1),[15,16,.12,.12])
  assert.equal(grids.sample(1,-1)[1],null)
  assert.throws(()=>parseSurveys(csv.replace('MLLW','NAVD88')))
  assert.throws(()=>parseSurveys(csv+'\n'+rows[0]))
  const cells = [{x:0,y:0,a:15,b:16},{x:1,y:0,a:null,b:14},{x:3,y:0,a:17,b:15}]
  assert.deepEqual(volume(cells,[[0,0],[2,0],[2,1],[0,1]]),{deeper:2500,shallower:0,count:1,missing:1})
})

test('replay and traffic exclude unsupported time intervals',()=>{
  assert.equal(atTime([[1,0,0,0,1],[1,181,1,1,2]],90),null)
  const center = {lon:-118.22,lat:33.75}
  const points = [0,60000,300000].map(time=>({...center,time,speed:0}))
  const stats = traffic(new Map([[1,points]]),center)
  assert.equal(stats.minutes,1)
  assert.equal(stats.paths.length,2)
})

test('voyage lab connects all five studies, local grids, playback and the briefing',async t=>{
  const server = await preview({preview:{host:'127.0.0.1',port:4188,strictPort:true}})
  t.after(()=>server.httpServer.close())
  const browser = await chromium.launch({args:['--enable-unsafe-swiftshader']})
  t.after(()=>browser.close())
  const page = await browser.newPage({viewport:{width:1152,height:760},reducedMotion:'reduce'})
  const errors = []
  page.on('pageerror',e=>{errors.push(e.message); console.log(e.stack.slice(0,420))})
  page.on('console',m=>{if(m.type()==='error') console.log(m.text().slice(0,600))})
  const shot = async name=>{
    if (!process.env.CAPTURE) return
    await page.waitForTimeout(1300)
    await page.screenshot({path:`preview.lab-${name}.jpg`})
  }
  await page.goto('http://127.0.0.1:4188')
  await page.click('#explore')
  await page.click('#chart')
  await page.click('#openLab')
  await shot('orbit')
  await page.click('#chart')
  assert.equal(await page.inputValue('#labCamera'),'chart')
  await page.click('#models')
  assert.equal(await page.inputValue('#labCamera'),'orbit')
  await page.selectOption('#labCamera','under')
  await shot('under')
  await page.click('#bathy')
  await page.waitForSelector('#error:visible')
  assert.match(await page.textContent('#error'),/2426648/)
  await page.click('#error')
  const baseline = await page.textContent('#labResult')
  await page.route('**/ion-config.json',r=>r.fulfill({json:{accessToken:'test-only'}}))
  await page.route('https://api.cesium.com/v1/assets/2426648/endpoint*',r=>r.fulfill({
    headers:{'access-control-allow-origin':'*'},
    json:{type:'TERRAIN',url:'http://127.0.0.1:4188/terrain/',accessToken:'test-only',attributions:[]},
  }))
  await page.route('**/terrain/layer.json*',r=>r.fulfill({json:{
    format:'heightmap-1.0',version:'1.0',tiles:['{z}/{x}/{y}.terrain'],maxzoom:0,
  }}))
  const tile = Buffer.alloc(65*65*2+2)
  for (let i=0;i<65*65;i++) tile.writeUInt16LE(4900,i*2)
  await page.route('**/*.terrain*',r=>r.fulfill({body:tile,contentType:'application/octet-stream'}))
  const terrainRequest = page.waitForRequest('**/*.terrain*')
  await page.click('#bathy')
  await terrainRequest
  await page.waitForSelector('#bathy[aria-pressed=true]')
  assert.equal(await page.textContent('#labResult'),baseline)
  await page.click('#bathy')
  await page.waitForSelector('#bathy[aria-pressed=false]')
  await page.selectOption('#study','replay')
  await page.selectOption('#labCamera','bridge')
  await shot('bridge')
  const initial = await page.inputValue('#voyageTime')
  await page.click('#sail')
  await page.waitForFunction(t=>document.querySelector('#voyageTime').value!==t,initial)
  await page.click('#sail')
  await page.selectOption('#study','change')
  await page.click('#difference')
  for (const [x,y] of [[20,30],[175,130],[35,132]]) await page.locator('#grid').click({position:{x,y}})
  assert.match(await page.textContent('#labResult'),/paired cells/)
  await shot('change')
  await page.selectOption('#study','traffic')
  await page.selectOption('#hourB','3')
  assert.match(await page.textContent('#flows'),/slow min/)
  await shot('traffic')
  await page.selectOption('#study','compare')
  await page.selectOption('#compareShip','13.9')
  await shot('compare')
  await page.evaluate(()=>{
    const time = document.querySelector('#voyageTime')
    time.value = 1704072039
    time.dispatchEvent(new Event('input'))
  })
  await page.setInputFiles('#surveys',{name:'survey.csv',mimeType:'text/csv',buffer:Buffer.from(csv)})
  await page.getByText(/16.00 m ± 0.12/).waitFor()
  assert.match(await page.textContent('#labResult'),/Static gap B/)
  const download = page.waitForEvent('download')
  await page.click('#brief')
  assert.equal((await download).suggestedFilename(),'voyage-brief.html')
  await page.click('#closeLab')
  assert.ok(await page.isVisible('#archive'))
  assert.deepEqual(errors,[])
  assert.equal(await page.locator('.cesium-widget-errorPanel').count(),0)
})
