import test from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { preview } from 'vite'

test('Pages uses deployment-only ion settings for terrain, satellite and 3D imagery',async t=>{
  const base = '/the-waiting-sea/'
  const server = await preview({base,preview:{host:'127.0.0.1',port:4195,strictPort:true}})
  t.after(()=>server.httpServer.close())
  const browser = await chromium.launch({args:['--enable-unsafe-swiftshader']})
  t.after(()=>browser.close())
  const page = await browser.newPage({viewport:{width:960,height:640},deviceScaleFactor:.5})
  page.setDefaultTimeout(90000)
  const errors = []
  await page.route('**/ion-config.json',route=>route.fulfill({json:{accessToken:'test-only'}}))
  await page.route('**/scan.json',route=>route.fulfill({json:{
    asset:{version:'1.1'},geometricError:0,
    root:{geometricError:0,boundingVolume:{region:[-2.065,.587,-2.060,.590,0,1]}},
  }}))
  page.on('pageerror',e=>errors.push(e.message))
  page.on('response',r=>{if (r.status()>=400) errors.push(r.url())})
  await page.route('**/cesium/Cesium.js',async route=>{
    const response = await route.fetch()
    await route.fulfill({response,body:await response.text()+`;
      Cesium.IonResource.fromAssetId = async (id,options)=>{
        if (id===2275207) {
          window.scanRequest = [id,options.accessToken]
          return new Cesium.Resource({url:new URL('./scan.json',location.href).href})
        }
        window.terrainRequest = [id,options.accessToken]
        return {credits:[]}
      }
      Cesium.CesiumTerrainProvider.fromUrl = async ()=>({})
      const sample = async (_,level,points)=>{
        window.inland = points.length>1000 && points.every(p=>{
          const lon = Cesium.Math.toDegrees(p.longitude), lat = Cesium.Math.toDegrees(p.latitude)
          return !(lon>-118.29 && lon< -118.12 && lat<33.79) && lat>33.70
        })
        for (const p of points) p.height = 220
        return points
      }
      window.Cesium = new Proxy(Cesium,{get:(target,key)=>key==='sampleTerrain'?sample:target[key]})
      Cesium.IonImageryProvider.fromAssetId = async (id,options)=>{
        window.satelliteRequest = [id,options.accessToken]
        return new Cesium.GridImageryProvider()
      }
    `})
  })
  await page.goto('http://127.0.0.1:4195'+base+'report.html')
  await page.locator('.start').first().click()
  await page.click('#about')
  assert.equal(await page.locator('#sources input').count(),0)
  await page.click('#sources [aria-label=Close]')
  await page.click('#explore')
  await page.waitForSelector('#terrainCredits:not([hidden]), #error:not([hidden])',{state:'attached'})
  assert.ok(await page.isHidden('#error'),await page.textContent('#error')+JSON.stringify(errors))
  assert.deepEqual(await page.evaluate(()=>[window.terrainRequest,window.inland]),[[1,'test-only'],true])
  await page.click('#chart')
  await page.waitForSelector('#aerial[aria-pressed=true]')
  assert.deepEqual(await page.evaluate(()=>window.satelliteRequest),[3830182,'test-only'])
  assert.ok(await page.isDisabled('#brief'))
  await page.click('#aerial')
  assert.ok(await page.isEnabled('#brief'))
  await page.click('#models')
  await page.click('#enterTerminal')
  const scan = page.waitForResponse('**/scan.json')
  await page.click('#scanPort')
  await scan
  assert.deepEqual(await page.evaluate(()=>window.scanRequest),[2275207,'test-only'])
  await page.selectOption('#scanView',{label:'Pier T · West Basin'})
  await page.click('#returnPort')
  await page.waitForSelector('#terminalPanel:visible')
  assert.ok(await page.isHidden('#scanPanel'))
  assert.deepEqual(errors,[])
})
