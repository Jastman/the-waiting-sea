import { createIcons, CloudSun, Info, Maximize, Play, Pause, X, Plus, Minus, LocateFixed, Upload, Volume2, VolumeX } from 'lucide'
import { weatherController } from './weather.js'
import { ionConfig } from './ion.js'

const icons = { CloudSun, Info, Maximize, Play, Pause, X, Plus, Minus, LocateFixed, Upload, Volume2, VolumeX }
const $ = selector => document.querySelector(selector)
const reports = [
  [18, 70, 97-70, 'Port Technology', 'https://www.porttechnology.org/news/shipping/southern-california-more-records-broken-as-vessels-at-anchor-reaches-triple-figures/'],
  [19, 68, 30, 'Western Overseas', 'https://www.westernoverseas.com/port-congestion-update-10-22-21/'],
  [20, 71, 33, 'Seatrade', 'https://www.seatrade-maritime.com/ports-logistics/vessels-waiting-at-la-long-beach-ports-back-at-record-levels'],
  [21, 79, 29, 'Seatrade', 'https://www.seatrade-maritime.com/ports-logistics/record-79-containerships-queued-at-la-long-beach-ports'],
]
let day = 0, speed = 1, timer, bay, dataset = 'reports'
const archive = $('#archive')
const frames = {
  reports:{end:3, label:'Daily report', ticks:[0,1,2,3], tick:i=>`Oct ${18+i}`},
  hours:{end:95, label:'2021 · PDT', ticks:[0,24,48,72], tick:i=>`Oct ${18+i/24}`},
  visits:{end:14, label:'2021 · Arrived by', ticks:[0,5,10,14], tick:i=>`Sep ${1+i}`},
  queue:{end:19,label:'2021 · Noon PDT',ticks:[0,5,10,15,19],tick:i=>i<16?`Sep ${15+i}`:`Oct ${i-15}`},
  fixes:{end:23, label:'2024 · UTC', ticks:[0,8,16,23], tick:i=>`${String(i).padStart(2,'0')}:00`},
}
const cursor = {reports:0,hours:0,visits:14,fixes:0,queue:0}
const range = $('.ruler input')
for (const [date, waiting, berth, name, url] of reports) {
  $('tbody').insertAdjacentHTML('beforeend',`<tr><td>Oct ${date}</td><td>${waiting}</td><td>${berth}</td><td><a href="${url}" target="_blank" rel="noreferrer">${name}</a></td></tr>`)
}
function configure(key) {
  if (timer) play(false)
  dataset = key
  if (key==='fleet' || key==='simulation') {
    $('#upload').hidden = true
    bay.update(key,0)
    return
  }
  const {end,label,ticks,tick} = frames[key]
  range.max = end
  range.setAttribute('aria-label',label)
  $('.date small').textContent = label
  $('.labels').replaceChildren()
  for (const i of ticks) {
    const button = document.createElement('button')
    button.textContent = tick(i)
    button.onclick = () => select(i)
    button.style.position = 'absolute'
    button.style.left = `${100*i/end}%`
    $('.labels').append(button)
  }
  $('.ticks').replaceChildren()
  if (key==='hours') {
    const max = Math.max(...bay.hours.map(([n])=>n))
    for (const [n] of bay.hours) {
      const bar = document.createElement('i')
      bar.style.height = `${100*n/max}%`
      $('.ticks').append(bar)
    }
  }
  $('#upload').hidden = key!=='reports'
  select(cursor[key])
}
function select(index) {
  day = cursor[dataset] = index
  if (dataset==='reports' && document.body.dataset.mode==='harbor' && flight) weather.start(reports[index][0])
  const hourly = dataset==='hours' || dataset==='fixes'
  const start = {reports:'2021-10-18',hours:'2021-10-18',visits:'2021-09-01',queue:'2021-09-15',fixes:'2024-01-01'}[dataset]
  const iso = new Date(Date.parse(start)+index*(hourly?3600000:86400000)).toISOString()
  const date = new Date(iso).toLocaleDateString('en-US',{timeZone:'UTC',month:'short',day:'numeric'})
  $('time').textContent = hourly ? `${date} · ${iso.slice(11,16)} ${dataset==='fixes'?'UTC':'PDT'}` : `${date}, 2021`
  $('time').dateTime = hourly ? iso.slice(0,16)+(dataset==='fixes'?'Z':'-07:00') : iso.slice(0,10)
  const [a,b,labelA,labelB] = dataset==='reports'
    ? [reports[day][1],reports[day][2],'Waiting','At berth']
    : bay.metrics(dataset,day)
  $('#waiting').textContent = a
  $('#berthed').textContent = b
  $('#waiting + span').lastChild.textContent = labelA
  $('#berthed + span').lastChild.textContent = labelB
  range.value = index
  range.setAttribute('aria-valuetext', $('time').textContent)
  range.style.setProperty('--progress',`${index/Number(range.max)*100}%`)
  for (const [i, button] of [...$('.labels').children].entries()) button.setAttribute('aria-current',frames[dataset].ticks[i]===day)
  for (const [i,bar] of [...$('.ticks').children].entries()) bar.classList.toggle('active',i===day)
  if (bay && document.body.dataset.mode==='map') bay.update(dataset,index,reports[index])
}
function play(enabled) {
  clearInterval(timer)
  timer = enabled ? setInterval(()=>{
    select((day+1)%(frames[dataset].end+1))
    if (dataset==='queue' && day===frames.queue.end) play(false)
  }, (dataset==='reports'?3000:900)/speed) : null
  $('#play').setAttribute('aria-label',enabled?'Pause timeline':'Play timeline')
  $('#play').innerHTML = `<i data-lucide="${enabled?'pause':'play'}"></i>`
  createIcons({icons})
}
range.oninput = () => select(range.valueAsNumber)
$('#play').onclick = () => play(!timer)
$('#speed').onclick = () => {
  speed = speed===4 ? 1 : speed*2
  $('#speed').textContent = `${speed}×`
  if (timer) play(true)
}
$('#about').onclick = () => $('#sources').showModal()
$('#expand').hidden = !document.fullscreenEnabled
$('#expand').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch(error) { notify(error) }
}
function notify(error) {
  $('#error').textContent = error.message
  $('#error').hidden = false
  $('#error').onclick = () => $('#error').hidden = true
}
const ambience = new Audio()
ambience.loop = true
ambience.volume = .55
$('#audio').onclick = async ()=>{
  try {
    if (!ambience.src) ambience.src = './venice.mp3'
    if (ambience.paused) await ambience.play()
    else ambience.pause()
    $('#audio').setAttribute('aria-pressed',!ambience.paused)
    $('#audio').innerHTML = `<i data-lucide="${ambience.paused?'volume-x':'volume-2'}"></i>`
    createIcons({icons})
  } catch(error) { notify(error) }
}
let flight, loading, selectedShip, returnToTerminal = false, recordTime
const weatherPanel = $('#weatherPanel')
$('.tools').append(weatherPanel)
const weather = weatherController((values,instant)=>flight?.setWeather(values,instant))
function showWeather(open) {
  weatherPanel.hidden = !open
  $('#weatherToggle').setAttribute('aria-expanded',open)
  if (document.body.dataset.mode==='map' || !flight) {
    if (open) weather.start(reports[cursor.reports][0])
    else weather.stop()
  }
}
$('#weatherToggle').onclick = ()=>showWeather(weatherPanel.hidden)
document.addEventListener('pointerdown',event=>{
  if (!weatherPanel.hidden && !event.target.closest('#weatherPanel,#weatherToggle')) showWeather(false)
})
document.addEventListener('keydown',event=>{
  if (event.key==='Escape' && !weatherPanel.hidden) {
    showWeather(false)
    $('#weatherToggle').focus()
  }
})
function setViews(flat) {
  $('#models').setAttribute('aria-pressed',!flat)
  $('#chart').setAttribute('aria-pressed',flat)
}
function showPanels(visible) {
  document.body.classList.toggle('panelsHidden',!visible)
  $('#fold').setAttribute('aria-expanded',visible)
  $('#fold').textContent = visible?'Hide panels':'Show panels'
}
$('#fold').onclick = ()=>showPanels($('#fold').getAttribute('aria-expanded')!=='true')
function mode(map, flying=false) {
  bay?.closeScan()
  bay?.lab.close()
  bay?.stopSimulation()
  showWeather(false)
  weather.stop()
  flight?.stop()
  document.body.dataset.mode = flying?'flight':map?'map':'harbor'
  $('#explore').setAttribute('aria-pressed',map || flying)
  $('#views').hidden = !map && !flying
  $('#fold').hidden = $('#views').hidden
  showPanels(true)
  $('#scene').setAttribute('aria-pressed',!map && !flying)
  $('#layers').hidden = !map || !bay
  setViews(map)
  $('#map').hidden = $('aside').hidden = $('#mapnote').hidden = !map
  $('#caption').textContent = map?'NOAA ENC + GSHHG · WGS 84':'San Pedro Bay · California'
  $('#error').hidden = true
}
async function startScene(target) {
  try {
    loading ??= import('./flight.js').then(({createFlight})=>
      createFlight($('#port'),index=>{ selectedShip = index },at=>openChart(true,at),notify))
    flight = await loading
    if (document.body.dataset.mode!==target) return
    weather.start(reports[cursor.reports][0])
    flight.start(target==='harbor'?undefined:selectedShip,target==='flight' && returnToTerminal,target==='harbor',recordTime)
    if (target==='flight') recordTime = undefined
  } catch(error) {
    loading = null
    if (document.body.dataset.mode!==target) return
    mode(false)
    configure('reports')
    notify(error)
  }
}
async function openModels() {
  if ($('#explore').disabled) return
  if (document.body.dataset.mode==='harbor' && flight && selectedShip===undefined) {
    selectedShip = flight.record.active
    recordTime = flight.record.clock
    returnToTerminal = false
  }
  mode(false,true)
  play(false)
  $('#explore').disabled = true
  await startScene('flight')
  $('#explore').disabled = false
}
$('#explore').onclick = openModels
$('#enterBay').onclick = async ()=>{
  await openModels()
  if (flight && document.body.dataset.mode==='flight') flight.offshore()
}
$('#models').onclick = ()=>{
  if (!$('#lab').hidden) return bay.lab.setFlat(false)
  return openModels()
}
archive.onchange = ()=>{
  if (archive.value==='simulation') returnToTerminal = true
  if (archive.value==='fleet' && returnToTerminal) {
    returnToTerminal = false
    bay.locate(selectedShip,true,recordTime)
  }
  configure(archive.value)
}
for (const id of ['kind','minimum','height','velocity']) {
  $('#'+id).oninput = () => select(day)
}
$('#scene').onclick = () => {
  if (document.body.dataset.mode==='flight' && flight) {
    returnToTerminal = !$('#terminalPanel').hidden
    recordTime = returnToTerminal?undefined:flight.record.clock
  }
  mode(false)
  $('#layers').hidden = true
  configure('reports')
  startScene('harbor')
}
async function openChart(closeup=false,at) {
  if ($('#chart').disabled) return
  returnToTerminal = document.body.dataset.mode==='flight' && !$('#terminalPanel').hidden
  recordTime = at??(!returnToTerminal?flight?.record.clock:undefined)
  mode(true)
  play(false)
  const simulation = returnToTerminal && !$('#watch').hidden
  archive.querySelector('[value=simulation]').disabled = !simulation
  archive.value = simulation?'simulation':'fleet'
  if (!bay) {
    $('#chart').disabled = true
    $('#mapnote').textContent = 'Loading coastline…'
    try {
      const { createBay } = await import('./bay.js')
      bay = await createBay(notify,(index,time)=>{
        selectedShip = index
        recordTime = time
        returnToTerminal = false
      },setViews,dt=>flight.chartShips(dt))
    } catch(error) {
      mode(false)
      notify(error)
    } finally { $('#chart').disabled = false }
  }
  if (bay && document.body.dataset.mode==='map') {
    $('#layers').hidden = false
    configure(archive.value)
    if (!simulation) bay.locate(selectedShip,closeup,recordTime)
  }
}
$('#chart').onclick = ()=>{
  if (!$('#scanPanel').hidden) return bay.closeScan()
  if (!$('#lab').hidden) return bay.lab.setFlat(true)
  if (document.body.dataset.mode==='map') return bay?.flat()
  return openChart()
}
$('#scanPort').onclick = async ()=>{
  const button = $('#scanPort')
  button.disabled = true
  try {
    if (!(await ionConfig()).accessToken) {
      notify(new Error('Google Photorealistic 3D Tiles are not enabled on this deployment.'))
      return
    }
    if (document.body.dataset.mode!=='flight' || $('#terminalPanel').hidden) return
    await openChart()
    if (bay && document.body.dataset.mode==='map') await bay.openScan()
  } catch (error) { notify(error) }
  finally { button.disabled = false }
}
$('#returnPort').onclick = openModels
$('#clearance').onclick = async ()=>{
  await openChart()
  if (!bay || document.body.dataset.mode!=='map') return
  archive.value = 'queue'
  cursor.queue = 0
  configure('queue')
  play(true)
}
$('#inspect').onclick = ()=>{
  selectedShip = undefined
  returnToTerminal = false
  openModels()
}
$('#toLab').onclick = async ()=>{
  await openChart()
  if (bay && document.body.dataset.mode==='map') $('#openLab').click()
}
$('#openLab').onclick = ()=>{
  play(false)
  bay.lab.open()
}
$('#replayShip').onclick = async ()=>{
  await $('#toLab').onclick()
  if ($('#lab').hidden) return
  $('#study').value = 'replay'
  $('#study').dispatchEvent(new Event('change'))
  $('#voyageTime').value = $('#voyageTime').min
  $('#voyageTime').dispatchEvent(new Event('input'))
}
$('#toPort').onclick = async ()=>{
  await openModels()
  if (document.body.dataset.mode==='flight') $('#enterTerminal').click()
}
configure('reports')
createIcons({icons})
startScene('harbor')
