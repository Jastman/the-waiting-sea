import test from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { preview } from 'vite'

test('the terminal can be explored, paused and scrubbed separately from AIS',async t=>{
  const server = await preview({preview:{host:'127.0.0.1',port:4194,strictPort:true}})
  t.after(()=>server.httpServer.close())
  const browser = await chromium.launch({args:['--enable-unsafe-swiftshader']})
  t.after(()=>browser.close())
  const page = await browser.newPage({viewport:{width:960,height:640},reducedMotion:'reduce',
    deviceScaleFactor:process.env.CAPTURE?1:.5})
  page.setDefaultTimeout(90000)
  const errors = []
  page.on('pageerror',error=>errors.push(error.message))
  page.on('console',m=>{ if(m.type()==='error') errors.push(m.text().slice(0,350)) })
  await page.goto('http://127.0.0.1:4194')
  await page.click('#explore')
  await page.click('#shipCrew')
  assert.equal(await page.textContent('#rank'),'Master')
  await page.fill('#findCrew','engine cadet')
  await page.click('#supervisor button')
  assert.equal(await page.textContent('#rank'),'Chief engineer')
  await page.click('#visit')
  await page.waitForFunction(()=>document.querySelector('#visit').textContent==='Leave workstation')
  await page.click('#closeLedger')
  await page.click('#enterTerminal',{timeout:60000})
  assert.equal(await page.textContent('#shiftPlay'),'Play')
  assert.ok(await page.isHidden('#fleetPanel'))
  await page.click('#shiftPlay')
  await page.waitForFunction(()=>Number(document.querySelector('#shiftTime').value)>0)
  await page.click('#shiftPlay')
  for (const [view,value,phase] of [
    ['basin',12,'Inbound approach'],['overview',36,'Alongside'],['crane',66,'Crossing the quay'],
    ['truck',92,'Releasing cargo'],['crew',105,'Trucks outbound'],['wing',14,'Inbound approach'],
    ['driver',90,'Lowering to chassis'],['cab',65,'Crossing the quay'],['yard',120,'Vessel departure'],
  ]) {
    await page.evaluate(([view,value])=>{
      const slider = document.querySelector('#shiftTime')
      slider.value = value
      slider.dispatchEvent(new Event('input'))
      const picker = document.querySelector('#terminalView')
      picker.value = view
      picker.dispatchEvent(new Event('change'))
    },[view,value])
    assert.equal(await page.textContent('#taskPhase'),phase)
    if (view==='crane') {
      assert.deepEqual(await page.locator('.hoists output').allTextContents(),['Lifting','Traversing','Lowering'])
    }
    if (view==='cab') {
      await page.click('#fold')
      assert.ok(await page.isHidden('#terminalPanel'))
      await page.click('#fold')
      assert.ok(await page.isVisible('#terminalPanel'))
      assert.equal(await page.inputValue('#terminalView'),'cab')
    }
    if (process.env.CAPTURE) {
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
      await page.screenshot({path:`preview.port-${view}.jpg`,timeout:60000})
    }
    assert.equal(Number(await page.inputValue('#shiftTime')),value)
  }
  await page.click('[data-seek="52"]')
  await page.click('#portCrew')
  assert.match(await page.textContent('#assignment'),/Lifting/)
  await page.click('#visit')
  await page.click('#shiftPlay')
  await page.waitForFunction(()=>document.querySelector('#assignment').textContent.includes('Traversing'))
  await page.click('#shiftPlay')
  await page.click('#closeLedger')
  await page.evaluate(()=>{
    const slider = document.querySelector('#shiftTime')
    slider.value = 120
    slider.dispatchEvent(new Event('input'))
  })
  await page.click('#watchToggle')
  assert.equal(await page.inputValue('#shiftSpeed'),'1')
  await page.selectOption('#watchShip',{label:'Main Channel 2 · Angels Gate'})
  await page.selectOption('#watchView','bridge')
  await page.waitForFunction(()=>document.querySelector('#watchStatus').textContent.includes('Main Channel 2'))
  const paused = await page.textContent('#watchStatus')
  await page.click('#shiftPlay')
  await page.waitForFunction(old=>document.querySelector('#watchStatus').textContent!==old,paused)
  await page.click('#shiftPlay')
  await page.click('#offshore')
  assert.match(await page.textContent('#waitRecord'),/days waiting · Los Angeles/)
  await page.selectOption('#watchShip',{label:'V093 · Tanker · 7.4 d wait'})
  await page.waitForFunction(()=>document.querySelector('#watchStatus').textContent.includes('Waiting'))
  await page.click('#portCrew')
  assert.equal(await page.locator('#company option').count(),80)
  assert.match(await page.textContent('#company option:checked'),/V093/)
  await page.fill('#findCrew','pump operator')
  assert.equal(await page.textContent('#rank'),'Pump operator')
  await page.selectOption('#company',{index:1})
  assert.equal(await page.textContent('#rank'),'Terminal director')
  await page.click('#closeLedger')
  await page.selectOption('#watchBerth',{index:1})
  assert.equal(await page.inputValue('#watchView'),'free')
  await page.click('#watchToggle')
  assert.equal(await page.inputValue('#shiftTime'),'120')
  await page.click('#leaveTerminal')
  assert.ok(await page.isVisible('#fleetPanel'))
  assert.equal(await page.textContent('#shipPicker option:checked'),'EVER LOVELY')
  await page.selectOption('#shipPicker',{label:'OOCL POLAND'})
  await page.click('#replayShip')
  await page.waitForSelector('#study:visible')
  await page.waitForFunction(()=>document.querySelector('#study').value==='replay')
  assert.equal(await page.textContent('#aisTime'),'01:05:29 UTC')
  await page.click('#toPort')
  await page.waitForSelector('#terminalPanel:visible')
  assert.equal(await page.inputValue('#terminalView'),'yard')
  await page.click('#toLab')
  await page.waitForSelector('#study:visible')
  assert.equal(await page.inputValue('#study'),'replay')
  assert.deepEqual(errors,[])
})
