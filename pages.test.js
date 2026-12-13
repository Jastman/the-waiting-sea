import test from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { preview } from 'vite'

test('project Pages path, tab-only ion settings, inland terrain and automatic satellite',async t=>{
  const base = '/the-waiting-sea/'
  const server = await preview({base,preview:{host:'127.0.0.1',port:4195,strictPort:true}})
  t.after(()=>server.httpServer.close())
  const browser = await chromium.launch({args:['--enable-unsafe-swiftshader']})
  t.after(()=>browser.close())
  const page = await browser.newPage({viewport:{width:960,height:640},deviceScaleFactor:.5})
  page.setDefaultTimeout(90000)
  const errors = []
  page.on('pageerror',e=>errors.push(e.message))
  page.on('response',r=>{if (r.status()>=400) errors.push(r.url())})
  await page.route('**/cesium/Cesium.js',async route=>{
    const response = await route.fetch()
    await route.fulfill({response,body:await response.text()+`;
      Cesium.IonResource.fromAssetId = async (id,options)=>{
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
  await page.fill('#ionSetup [name=token]','test-only')
  await Promise.all([page.waitForEvent('load'),page.click('#ionSetup [type=submit]')])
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
  assert.deepEqual(errors,[])
})
