import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'

test('WebGPU inverse transforms match the shared spectral reference',async t=>{
  const server = await createServer({cacheDir:'node_modules/.vite-spectrum',server:{host:'127.0.0.1',port:4192,strictPort:true},plugins:[{
    name:'ocean-reference',
    resolveId:id=>id==='/ocean-reference.js'?id:null,
    load:id=>id==='/ocean-reference.js'?'export * from "three/webgpu"':null,
  }]})
  await server.listen()
  t.after(()=>server.close())
  const browser = await chromium.launch({args:['--enable-unsafe-webgpu','--use-angle=vulkan',
    '--enable-features=Vulkan','--use-vulkan=swiftshader','--disable-vulkan-surface']})
  t.after(()=>browser.close())
  const page = await browser.newPage({reducedMotion:'reduce'})
  const errors = []
  page.on('console',m=>{
    if (m.type()==='error' || m.type()==='warning') errors.push(m.text().slice(0,700))
  })
  await page.goto('http://127.0.0.1:4192')
  const results = await page.evaluate(async()=>{
    const {gpuBand} = await import('/spectrum.js')
    const {evaluate,makeCascade} = await import('/graphics/ocean-spectrum-check.mjs')
    const T = await import('/ocean-reference.js')
    const renderer = new T.WebGPURenderer()
    await renderer.init()
    if (!renderer.backend.isWebGPUBackend) return null
    const n = 128
    const band = gpuBand(n,27)
    const results = []
    for (const U of [5,11]) {
      const c = makeCascade({N:n,L:27,U,kMin:.62,kMax:3.3,seedValue:2970,fetch:18000})
      const reference = evaluate(c,3.7,true)
      band.load(c)
      band.step(renderer,3.7)
      const values = await renderer.backend.copyTextureToBuffer(band.map,0,0,n,n,0)
      const errors = [0,0,0,0]
      for (const [j,key] of ['height','heightImag','slopeX','slopeZ'].entries()) {
        reference[key].forEach((v,i)=>{
          const measured = T.DataUtils.fromHalfFloat(values[i*4+j])
          errors[j] = Math.max(errors[j],Math.abs(measured-v))
        })
      }
      results.push(errors)
    }
    renderer.dispose()
    return results
  })
  if (!results) return t.skip('No WebGPU adapter')
  assert.deepEqual(errors,[])
  for (const errors of results) assert.ok(errors.every(v=>v<.001),JSON.stringify(results))
})
