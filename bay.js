import { loadTracks, segments } from './tracks.js'
import Papa from 'papaparse'
import { createLab } from './lab.js'
import { cesium, ionConfig } from './ion.js'
import { sampleVoyage, activity, defaultTime, offshoreVisits, queueStart } from './voyages.js'
import structures from './harbor-structures.json' with {type:'json'}
import berths from './berths.json' with {type:'json'}

const $ = selector => document.querySelector(selector)

// The small multiples are screen-space pictograms, not invented AIS fixes.
function tally(count, color, label) {
  const canvas = document.createElement('canvas')
  canvas.width = 352
  canvas.height = 62 + 25*Math.ceil(count/10)
  const ctx = canvas.getContext('2d')
  ctx.scale(2,2)
  ctx.fillStyle = color
  ctx.font = '600 12px monospace'
  ctx.fillText(`${count}  ${label}`,9,17)
  for(let i=0;i<count;i++) {
    const x = 12+i%10*16, y = 33+Math.floor(i/10)*12.5
    ctx.beginPath()
    ctx.arc(x,y,3.4,0,2*Math.PI)
    ctx.fill()
  }
  return canvas
}

function vesselIcon() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 96
  const ctx = canvas.getContext('2d')
  ctx.lineWidth = 5
  ctx.strokeStyle = '#071c29'
  ctx.fillStyle = 'white'
  const hull = new Path2D('M48 5 L65 28 L65 83 Q48 91 31 83 L31 28 Z')
  ctx.fill(hull)
  ctx.stroke(hull)
  ctx.fillStyle = '#0a2b39'
  ctx.fillRect(36,63,24,9)
  ctx.fillRect(40,32,16,22)
  return canvas
}

export async function createBay(notify,onSelect,setViews,chartShips) {
  const read = async path=>{
    if (path==='ion-config.json') return ionConfig()
    const r = await fetch('./'+path)
    if (!r.ok) throw new Error(`Cannot load ${path}: ${r.status}`)
    return path.endsWith('.csv') ? r.text() : r.json()
  }
  const [C, land, csv, route, hours, fixes, fleet, voyages] = await Promise.all([
    cesium(),read('shore.json'),read('ships.csv'),read('way-in.geojson'),read('october.json'),read('january.json'),read('fleet.json'),
    read('voyages.json'),
  ])
  const visits = Papa.parse(csv,{header:true,skipEmptyLines:true}).data
  const color = C.Color.fromCssColorString
  const icon = vesselIcon()
  let chosen = 0, snapshotTime
  const pos = C.Cartesian3.fromDegrees
  const viewer = new C.Viewer('map',{
    baseLayer:false,baseLayerPicker:false,animation:false,timeline:false,geocoder:false,
    navigationHelpButton:false,homeButton:false,fullscreenButton:false,sceneModePicker:false,
    selectionIndicator:false,infoBox:false,skyBox:false,skyAtmosphere:false,requestRenderMode:true,
    maximumRenderTimeChange:Infinity,sceneMode:C.SceneMode.SCENE2D,
    mapMode2D:C.MapMode2D.ROTATE,
  })
  const {scene,camera,entities} = viewer
  const waterInk = '#102e40', landInk = '#31525b'
  scene.globe.baseColor = color(waterInk)
  scene.globe.showGroundAtmosphere = false
  scene.backgroundColor = color(waterInk)
  const controls = scene.screenSpaceCameraController
  controls.maximumZoomDistance = 280000
  controls.minimumZoomDistance = 1500
  let tilted = false, current, tracks
  const reset = ()=>{
    if (!tilted && ['simulation','queue'].includes(current?.[0])) {
      camera.setView({destination:pos(-118.32,33.46,Math.max(145000,106000*innerWidth/innerHeight))})
      scene.requestRender()
      return
    }
    if (current?.[0]==='fleet') {
      camera.setView({destination:pos(-118.2405,innerWidth<=760?33.754:33.748,Math.max(9600,5900*innerWidth/innerHeight))})
      scene.requestRender()
      return
    }
    const [lon,lat,range] = current?.[0]==='fixes' ? [-118.21,33.738,20000]
      : ['visits','queue'].includes(current?.[0]) ? [-118.24,33.54,105000] : [-118.21,33.675,62000]
    if (tilted) {
      camera.lookAt(pos(lon,lat),new C.HeadingPitchRange(0,-Math.PI/4,range))
      camera.lookAtTransform(C.Matrix4.IDENTITY)
    } else camera.setView({destination:pos(lon,lat,range)})
    scene.requestRender()
  }
  $('#home').onclick = reset
  $('#in').onclick = ()=>camera.zoomIn(camera.positionCartographic.height*.27)
  $('#out').onclick = ()=>camera.zoomOut(camera.positionCartographic.height*.35)
  const line = (points,stroke,width=1)=>({
    positions:C.Cartesian3.fromDegreesArray(points),width,material:color(stroke),granularity:C.Math.toRadians(.05),
  })
  const chartMarks = []
  const fills = []
  function printArea(points,ink,height) {
    fills.push(new C.GeometryInstance({
      geometry:C.PolygonGeometry.fromPositions({
        positions:C.Cartesian3.fromDegreesArray(points),height,
        vertexFormat:C.PerInstanceColorAppearance.FLAT_VERTEX_FORMAT,
      }),
      attributes:{color:C.ColorGeometryInstanceAttribute.fromColor(color(ink))},
    }))
  }
  for (const ring of land) {
    const points = ring.flat()
    printArea(points,landInk,0)
    chartMarks.push(entities.add({polyline:line(points,'#96bcbc',1.45)}))
  }
  for (const [kind,,,ring] of structures) {
    printArea(ring.flat(),kind==='BRIDGE'?'#abc0b6':'#4b6b70',1)
  }
  // Print the chart in flat ink, without Cesium's time-dependent sun shading.
  const chartFill = scene.primitives.add(new C.Primitive({
    geometryInstances:fills,allowPicking:false,
    appearance:new C.PerInstanceColorAppearance({flat:true,translucent:false}),
  }))
  for(let x=-119.5;x<-117;x+=.05) chartMarks.push(entities.add({polyline:line([x,32.5,x,34.7],'#b1cbd32d')}))
  for(let y=32.5;y<34.7;y+=.05) chartMarks.push(entities.add({polyline:line([-119.5,y,-117,y],'#b1cbd32d')}))
  for (const [lon,lat,text,limit] of [
    [-118.29,33.741,'SAN PEDRO'],[-118.18,33.785,'LONG BEACH'],[-118.09,33.74,'SEAL BEACH'],
    [-118.36,33.8,'TORRANCE'],[-118.13,33.62,'San Pedro Bay'],
    [-118.242,33.759,'PIER T',21000],[-118.258,33.733,'PIER 400',21000],
    [-118.258,33.751,'TERMINAL ISLAND',21000],[-118.235,33.748,'West Basin',19000],
    [-118.271,33.724,'Main Channel',13000],
  ]) {
    const water = text!==text.toUpperCase()
    chartMarks.push(entities.add({position:pos(lon,lat,30),label:{
      text,font:water?'italic 20px Georgia':'600 15px "Barlow Condensed", sans-serif',
      fillColor:color(water?'#a2d3df':'#e2ebe6'),outlineColor:color(water?waterInk:landInk),
      outlineWidth:3,style:C.LabelStyle.FILL_AND_OUTLINE,
      disableDepthTestDistance:Infinity,distanceDisplayCondition:new C.DistanceDisplayCondition(0,limit??180000),
      scaleByDistance:new C.NearFarScalar(10000,1.1,100000,.72),
    }}))
  }
  for (const [number,lon,lat] of berths) {
    chartMarks.push(entities.add({position:pos(lon,lat,3),label:{
      text:number,font:'12px monospace',fillColor:color('#ffd09e'),
      outlineColor:color(waterInk),outlineWidth:3,style:C.LabelStyle.FILL_AND_OUTLINE,
      distanceDisplayCondition:new C.DistanceDisplayCondition(0,3400),
      disableDepthTestDistance:Infinity,
    }}))
  }
  const scale = $('#chartScale'), compass = scale.querySelector('svg')
  const scaleText = scale.querySelector('output'), bar = scale.querySelector('i')
  const measure = new C.EllipsoidGeodesic()
  scene.postRender.addEventListener(()=>{
    scale.hidden = scene.mode!==C.SceneMode.SCENE2D || !entities.show
    if (scale.hidden) return
    const {clientWidth:w,clientHeight:h} = scene.canvas
    const a = camera.pickEllipsoid(new C.Cartesian2(w/2,h/2))
    const b = camera.pickEllipsoid(new C.Cartesian2(w/2+100,h/2))
    if (!a || !b) {
      scale.hidden = true
      return
    }
    measure.setEndPoints(C.Cartographic.fromCartesian(a),C.Cartographic.fromCartesian(b))
    const nm = measure.surfaceDistance/1852
    const length = [50,20,10,5,2,1,.5,.2,.1,.05,.02,.01].find(n=>n<=nm) ?? .005
    const label = `${length} NM`
    if (scaleText.textContent!==label) scaleText.textContent = label
    bar.style.width = `${100*length/nm}px`
    compass.style.transform = `rotate(${-camera.heading}rad)`
  })
  let imagery, aerial = false
  function syncImagery() {
    const show = aerial && scene.mode===C.SceneMode.SCENE2D
    if (imagery) imagery.show = show
    chartFill.show = entities.show && !show
    for (const mark of chartMarks) mark.show = !show
    $('#aerial').setAttribute('aria-pressed',show)
    $('#aerial').hidden = scene.mode!==C.SceneMode.SCENE2D
    $('#brief').disabled = show
    $('#brief').title = show?'Switch off Google imagery before exporting.':''
    $('#brief').textContent = show?'Use 3D to export without imagery':'Export one-page briefing ↓'
    scene.requestRender()
  }
  scene.morphComplete.addEventListener(syncImagery)
  function fallback() {
    aerial = false
    syncImagery()
    notify(new Error('Google satellite imagery unavailable. Restored the offline chart.'))
  }
  async function setAerial(enabled,auto=false) {
    $('#aerial').disabled = true
    try {
      if (enabled && !imagery) {
        const {accessToken} = await ionConfig()
        if (!accessToken) {
          if (!auto) notify(new Error('Google Maps Satellite is not enabled on this deployment.'))
          return
        }
        const provider = await C.IonImageryProvider.fromAssetId(3830182,{accessToken})
        provider.errorEvent.addEventListener(()=>{if (imagery?.show) fallback()})
        imagery = viewer.imageryLayers.addImageryProvider(provider)
      }
      aerial = enabled
      syncImagery()
    } catch { fallback() }
    finally { $('#aerial').disabled = false }
  }
  $('#aerial').onclick = ()=>setAerial(!aerial)
  setAerial(true,true)
  let cloud, showCloud = false
  function refreshCloud() {
    const available = current?.[0]==='fixes' && tilted
    $('#ion').hidden = !available
    $('#ion').textContent = showCloud?'Hide all-day ion cloud':'Stream all-day ion cloud'
    $('#ion').setAttribute('aria-pressed',showCloud)
    if (cloud) cloud.show = available && showCloud
    scene.requestRender()
  }
  $('#ion').onclick = async ()=>{
    $('#ion').disabled = true
    $('#error').hidden = true
    try {
      if (!cloud) {
        const {assetId,accessToken} = await read('ion-config.json')
        if (!Number.isSafeInteger(assetId) || assetId<1 || !accessToken) {
          notify(new Error('The all-day point cloud is not enabled on this deployment. Hourly AIS tracks remain available.'))
          return
        }
        $('#ion').textContent = 'Connecting to ion…'
        const resource = await C.IonResource.fromAssetId(assetId,{accessToken})
        const tiles = await C.Cesium3DTileset.fromUrl(resource)
        tiles.tileVisible.addEventListener(tile=>{
          if (tile.content.pointsLength>0) $('#ion').dataset.loaded = 'true'
        })
        tiles.style = new C.Cesium3DTileStyle({pointSize:'3.0'})
        tiles.tileFailed.addEventListener(()=>{
          if (!showCloud) return
          showCloud = false
          refreshCloud()
          notify(new Error('An ion tile failed to load. The local hourly observations remain available.'))
        })
        cloud = scene.primitives.add(tiles)
      }
      showCloud = !showCloud
    } catch {
      notify(new Error('Could not stream the ion tileset. Check the network, asset type and public token permissions.'))
    } finally {
      $('#ion').disabled = false
      refreshCloud()
    }
  }
  const data = new C.CustomDataSource('Bay reports')
  await viewer.dataSources.add(data)
  const queue = offshoreVisits(visits).map(v=>({...v,
    hoursToEntry:(Date.parse(v['Entered the harbour'])-Date.parse(queueStart))/3600000,
  }))
  const remaining = day=>queue.filter(v=>v.hoursToEntry>day*24)
  const filtered = index => visits.filter(v=>
    Number(v['First slowed'].slice(8,10))<=index+1 &&
    (!$('#kind').value || v.Type===$('#kind').value) &&
    Number(v['Days waiting']) >= $('#minimum').valueAsNumber)
  const byHour = fixes.map(rows=>{
    const groups = new Map()
    for (const [id,seconds,lon,lat,speed] of rows) {
      if (!groups.has(id)) groups.set(id,[])
      groups.get(id).push({lon,lat,speed,time:seconds*1000})
    }
    for (const points of groups.values()) points.sort((a,b)=>a.time-b.time)
    return groups
  })
  const selectedTracks = index => new Map([...byHour[index]].filter(
    ([,points])=>points.at(-1).speed >= $('#velocity').valueAsNumber))
  function metrics(key,index) {
    if (key==='queue') {
      const count = remaining(index).length
      return [count,queue.length-count,'Still waiting','Entered']
    }
    if (key==='hours') return [...hours[index],'In zone','Area fixes']
    if (key==='fixes') {
      const subset = selectedTracks(index)
      return [subset.size,[...subset.values()].reduce((n,points)=>n+points.length,0),'Vessels','Fixes']
    }
    const rows = filtered(index)
    return [rows.length,rows.filter(v=>v['Waited at lon']).length,'Visits','Mapped']
  }
  $('#export').onclick = ()=>{
    const [key,index] = current
    const visitMode = key==='visits'
    const point = (lon,lat,properties)=>({type:'Feature',geometry:lon===null?null:{type:'Point',coordinates:[lon,lat]},properties})
    const features = visitMode
      ? filtered(index).map(v=>point(v['Waited at lon']?+v['Waited at lon']:null,+v['Waited at lat'],v))
      : [...selectedTracks(index)].flatMap(([id,points])=>points.map(p=>point(p.lon,p.lat,{
          vessel:id,utc:new Date(p.time).toISOString(),speed_kn:p.speed,
        })))
    const source = visitMode
      ? 'Plotlay, CC BY 4.0 https://github.com/cjmuldoon/plotlay-la-ship-queue · MarineCadastre.gov USCG/BOEM/NOAA · © OpenStreetMap contributors ODbL. Filtered visits; median stops, missing locations retained as null.'
      : 'Filtered AIS observations, 1 Jan 2024 UTC · https://github.com/sadiqali1212/Los-Angles-and-LongBeach-PortCongestion-Analysis · Anonymous IDs'
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([JSON.stringify({type:'FeatureCollection',source,features})],{type:'application/geo+json'}))
    link.download = `san-pedro-${key}-${$('time').dateTime.replaceAll(':','-')}.geojson`
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),1000)
  }
  const detail = $('#detail')
  fleet.forEach((ship,i)=>$('#mapShip').add(new Option(ship.name,i)))
  $('#mapShip').onchange = e=>choose(e.target.selectedIndex,true)
  function choose(index,zoom) {
    locate(index,zoom,snapshotTime)
    onSelect(index,snapshotTime)
  }
  const simulation = $('#chartSimulation')
  let timer, lastUpdate
  function stopSimulation() {
    clearInterval(timer)
  }
  function drawSimulation(zoom=false) {
    const now = performance.now()
    const ships = chartShips((now-lastUpdate)/1000)
    if (!ships) return stopSimulation()
    lastUpdate = now
    ships.forEach((v,i)=>{
      const id = 'sim-'+i
      const marker = data.entities.getById(id)
      if (!marker) addShip(id,v,i===simulation.selectedIndex)
      else {
        marker.position = pos(v.lon,v.lat)
        marker.billboard.rotation = -C.Math.toRadians(v.heading)
      }
    })
    const ship = ships[simulation.selectedIndex]
    if (zoom) camera.setView({destination:pos(ship.lon,ship.lat,5200)})
    detail.hidden = false
    detail.textContent = `${ship.name} · ${ship.phase}\n${ship.lat.toFixed(5)}° N · ${(-ship.lon).toFixed(5)}° W\n`+
      (ship.wait?`${ship.wait.days} days waiting · ${ship.wait.port} · Sep 2021 visit`:'Simulated port traffic')
    $('#mapnote').textContent = `${$('#watchStatus').textContent.split(' · ')[0]} elapsed · Select a ship to board in 3D`
    scene.requestRender()
  }
  simulation.onchange = ()=>{
    $('#watchShip').selectedIndex = simulation.selectedIndex
    data.entities.removeAll()
    drawSimulation(true)
  }
  viewer.screenSpaceEventHandler.setInputAction(({position})=>{
    const selected = scene.pick(position)?.id
    if (current?.[0]==='simulation' && $('#lab').hidden) {
      if (selected?.id?.startsWith('sim-')) {
        simulation.selectedIndex = Number(selected.id.slice(4))
        simulation.onchange()
      }
      return
    }
    if (current?.[0]==='fleet' && $('#lab').hidden) {
      const index = fleet.findIndex(v=>selected?.id==='fleet-'+v.id)
      if (index>=0) choose(index,false)
      return
    }
    detail.hidden = !selected?.description
    detail.textContent = selected?.description?.getValue(viewer.clock.currentTime) ?? ''
  },C.ScreenSpaceEventType.LEFT_CLICK)
  function perspective(enabled) {
    if (enabled===tilted) return
    tilted = enabled
    if (tilted) scene.morphTo3D(0)
    else scene.morphTo2D(0)
    setViews(!tilted)
    $('#tilt').setAttribute('aria-pressed',tilted)
    reset()
    update(...current)
  }
  $('#tilt').onclick = ()=>perspective(!tilted)
  function update(key,index,report) {
    stopSimulation()
    const changed = current?.[0]!==key
    current = [key,index,report]
    const flat = key==='fleet' || key==='simulation'
    if (flat && tilted) return perspective(false)
    simulation.hidden = key!=='simulation'
    $('#mapShip').hidden = key!=='fleet'
    $('#tilt').hidden = flat
    refreshCloud()
    if (changed) reset()
    const scale = $('#height').valueAsNumber
    detail.hidden = true
    $('#heightFilter').hidden = !tilted || (key==='reports' && !!tracks)
    $('#waitFilter').hidden = $('#typeFilter').hidden = key!=='visits'
    $('#speedFilter').hidden = key!=='fixes'
    $('#export').hidden = key!=='visits' && key!=='fixes'
    $('#export').disabled = $('#waiting').textContent==='0'
    $('#knots').textContent = `${$('#velocity').value} kn`
    $('#threshold').textContent = `${$('#minimum').value} d`
    $('#factor').textContent = `${scale}×`
    if (key==='simulation') {
      const picker = $('#watchShip')
      simulation.replaceChildren(...Array.from(picker.options,o=>o.cloneNode(true)))
      simulation.selectedIndex = picker.selectedIndex
      data.entities.removeAll()
      lastUpdate = performance.now()
      drawSimulation(true)
      timer = setInterval(drawSimulation,250)
      return
    }
    if (key==='fleet') {
      locate(chosen,false,snapshotTime)
      return
    }
    const stamp = $('time').dateTime
    viewer.clock.currentTime = C.JulianDate.fromIso8601(stamp.includes('T')?stamp:stamp+'T12:00:00-07:00')
    data.entities.removeAll()
    const add = opts=>data.entities.add(opts)
    const column = (lon,lat,height,radius,ink,description)=>{
      if (tilted && height>0) add({
        position:pos(lon,lat,height/2),description,
        cylinder:{length:height,topRadius:radius,bottomRadius:radius,material:color(ink).withAlpha(.8)},
      })
      add({position:pos(lon,lat,height),description,point:{
        pixelSize:9,color:color(ink),outlineColor:color('#122431'),outlineWidth:1,
      }})
    }
    if (key==='queue') {
      const waiting = remaining(index)
      for (const v of waiting) {
        const hours = v.hoursToEntry-index*24
        column(+v['Waited at lon'],+v['Waited at lat'],hours*22*scale,300,
          hours<=24?'#ffac68':'#a6dbdc',`${v.Ship} · ${v.Port}\nEntry ${v['Entered the harbour'].slice(5,16).replace('T',' ')} PDT · ${v.Gate}`)
      }
      $('#mapnote').textContent = `Sep 15 group only · Median stops · ${waiting.length?'Orange enters within 24 h':'All 55 entered'}${tilted?' · Height = time left':''}`
    } else if (key==='visits') {
      for (const f of route.features) {
        const coords = f.geometry.coordinates
        if (f.geometry.type==='LineString') add({polyline:line(coords.flat(),'#e5dbb4ad',2),description:'Representative approach via Queens Gate · 160.1 km'})
        else if (f.properties.width_m) add({position:pos(...coords,12),point:{color:C.Color.WHITE,pixelSize:8},
          description:`${f.properties.name}\nApprox. ${f.properties.width_m} m · ${f.properties.visits_through} visits`})
      }
      for (const v of filtered(index)) {
        if (!v['Waited at lon']) continue
        const wait = Number(v['Days waiting'])
        const info = `${v.Ship} · ${v.Type}\n${wait} days · ${v.Gate==='other'?'Gate unknown':v.Gate}\nSlowed ${v['First slowed'].slice(5,16).replace('T',' ')} PDT\nEntered ${v['Entered the harbour'].slice(5,16).replace('T',' ')} PDT\nLength ${v['Length m']?v['Length m']+' m':'unknown'} · Draft ${v['Draft m']?v['Draft m']+' m':'unknown'}`
        column(+v['Waited at lon'],+v['Waited at lat'],tilted?wait*580*scale:0,300,
          v.Type==='Tanker'?'#a6dbdc':'#ffac68',info)
      }
      $('#mapnote').textContent = `Median stops · Orange cargo / blue tanker · ${tilted?'Height = days waited':'Select a point'} · Plotlay / © OSM`
    } else if (key==='hours') {
      const [n,pings] = hours[index]
      const boundary = [-118.35,33.55,-118.05,33.55,-118.05,33.75,-118.17,33.75,-118.17,33.70,-118.27,33.70,-118.27,33.75,-118.35,33.75,-118.35,33.55]
      const height = tilted ? n*85*scale : 0
      add({polygon:{hierarchy:C.Cartesian3.fromDegreesArray(boundary),height,extrudedHeight:0,material:color('#ffac684d')},
        polyline:line(boundary,'#ffac68',2),description:`${n} cargo and tanker vessels in the study zone\n${pings} AIS fixes in the wider area`})
      $('#mapnote').textContent = `Cargo + tanker study zone · ${tilted?'Height = vessels':'Hourly counts, not positions'}`
    } else if (key==='reports' && !tracks) {
      const [,waiting,berthed] = report
      for (const [x,y,count,ink,label] of [
        [-118.245,33.65,waiting,'#ffac68','WAITING'],[-118.218,33.727,berthed,'#a6dbdc','AT BERTH'],
      ]) {
        if (tilted) column(x,y,count*80*scale,920,ink,`${count} container ships · ${label}\nSymbolic location`)
        else add({position:pos(x,y,100),billboard:{
          image:tally(count,ink,label),scale:innerWidth<760 ? .32 : .5,
          scaleByDistance:new C.NearFarScalar(55000,1,125000,.48),
        }})
      }
      $('#mapnote').textContent = (tilted?'Height = ships':'1 dot = 1 ship')+' · Counts, not positions'
    } else {
      const observations = key==='fixes' ? selectedTracks(index) : tracks[index]
      let total = 0
      for (const [id,points] of observations) {
        const {lines,slowMs} = segments(points)
        total += slowMs
        for (const path of lines) {
          if (path.length>2) data.entities.add({polyline:line(path,'#ffac68a0',1.7)})
          else data.entities.add({position:pos(...path),point:{pixelSize:3,color:color('#ffac68')}})
        }
        const last = points.at(-1)
        const ship = key==='fixes' && fleet.find(v=>v.id===id)
        const info = (ship?`${ship.name} · ${ship.length} m\n`:'')+`Last fix · ${new Date(last.time).toISOString().slice(11,19)} UTC\n${last.lat}°, ${last.lon}°\n${points.length} fixes${key==='fixes'?` · ${last.speed} kn`:''}`
        column(last.lon,last.lat,tilted && key==='fixes'?last.speed*55*scale:0,40,'#fff4de',info)
      }
      $('#mapnote').textContent = key==='fixes'
        ? `Jan 2024 · White = last fix · ${tilted?'Height = speed in knots':'Select a fix'}`
        : `${observations.size} AIS ${observations.size===1?'vessel':'vessels'} · All types · ${(total/3600000).toFixed(1)} low-speed vessel-hours`
    }
    scene.requestRender()
  }
  $('#upload').onclick = ()=>{
    if (tracks) {
      tracks = null
      $('#upload').lastChild.textContent = ' AIS'
      update(...current)
    } else $('#csv').click()
  }
  $('#csv').onchange = async event=>{
    if (!event.target.files.length) return
    $('#upload').disabled = true
    $('#upload').lastChild.textContent = ' …'
    $('#error').hidden = true
    try {
      tracks = await loadTracks([...event.target.files])
      update(...current)
    } catch(error) { notify(error) }
    finally {
      $('#upload').lastChild.textContent = tracks?' Clear':' AIS'
      $('#upload').disabled = false
      event.target.value = ''
    }
  }
  function addShip(id,v,active) {
      data.entities.add({id,position:pos(v.lon,v.lat),
        billboard:{image:icon,width:active?29:23,height:active?29:23,
          scaleByDistance:new C.NearFarScalar(1800,1.2,10500,.62),
          color:color(active?'#ffac68':'#b9f4f1'),rotation:-C.Math.toRadians(v.heading),
          alignedAxis:C.Cartesian3.UNIT_Z,disableDepthTestDistance:Infinity},
        label:active?{text:v.name,font:'bold 13px monospace',showBackground:true,backgroundColor:color('#193838'),
          pixelOffset:new C.Cartesian2(0,-29),disableDepthTestDistance:Infinity}:undefined,
      })
  }
  function locate(index=chosen,closeup,at) {
    chosen = index
    $('#mapShip').selectedIndex = index
    const vessel = fleet[index]
    const track = voyages[vessel.id]
    snapshotTime = at!=null && sampleVoyage(track,at)?at:defaultTime(track)
    viewer.clock.currentTime = C.JulianDate.fromDate(new Date(snapshotTime*1000))
    const snapshot = fleet.map(v=>{
      const fix = sampleVoyage(voyages[v.id],snapshotTime)
      return fix && {...v,...fix}
    })
    const ship = snapshot[index]
    if (closeup || ship.lat<33.725 || ship.lon< -118.28 || ship.lon> -118.19) {
      camera.setView({destination:pos(ship.lon,ship.lat,3600)})
    }
    data.entities.removeAll()
    snapshot.forEach((v,i)=>{
      if (v) addShip('fleet-'+v.id,v,i===index)
    })
    const description = `${ship.name} · ${ship.tanker?'Tanker':'Container ship'} · ${activity(ship)}\n${ship.length} × ${ship.beam} m · Draft ${ship.draft} m\n${ship.interpolated?'Interpolated':'AIS fix'} · ${new Date(ship.time*1000).toISOString().slice(11,19)} UTC`
    $('#mapnote').textContent = 'Jan 1, 2024 · Select a ship · Switch to 3D to explore'
    detail.textContent = `${description}\n${ship.lat.toFixed(5)}° N · ${(-ship.lon).toFixed(5)}° W`
    detail.hidden = false
    scene.requestRender()
  }
  const lab = await createLab({C,viewer,read,notify,byHour,fixes,fleet,icon,setViews,restore:()=>{
    setViews(!tilted)
    data.show = entities.show = true
    syncImagery()
    if (tilted) scene.morphTo3D(0)
    else scene.morphTo2D(0)
    reset()
    update(...current)
  },hide:()=>{
    stopSimulation()
    chartFill.show = data.show = entities.show = false
    if (cloud) cloud.show = false
  }})
  const scanPanel = $('#scanPanel')
  const scanView = $('#scanView')
  const places = [
    [-118.235,33.741,16000],[-118.2386055,33.752691,1200],
    [-118.2537638,33.7195637,2600],[-118.2573905,33.7360251,2300],
    [-118.2025256,33.7571899,1900],[-118.2110615,33.7657945,2200],
    [-118.22116,33.765,1400],
  ]
  let scan, generation = 0
  scanView.onchange = ()=>{
    const [lon,lat,range] = places[scanView.selectedIndex]
    camera.lookAt(pos(lon,lat),new C.HeadingPitchRange(.24,-.65,range))
    camera.lookAtTransform(C.Matrix4.IDENTITY)
    scene.requestRender()
  }
  function closeScan() {
    if (scanPanel.hidden) return
    generation++
    scanPanel.hidden = true
    if (scan) scene.primitives.remove(scan)
    scan = undefined
    scene.globe.show = entities.show = data.show = true
    controls.minimumZoomDistance = 1500
    scene.morphTo2D(0)
    setViews(true)
    reset()
    syncImagery()
  }
  async function openScan() {
    const id = ++generation
    scanPanel.hidden = false
    setViews(false)
    chartFill.show = entities.show = data.show = false
    scene.morphTo3D(0)
    controls.minimumZoomDistance = 2
    scanView.selectedIndex = 0
    scanView.onchange()
    try {
      const {accessToken} = await ionConfig()
      const resource = await C.IonResource.fromAssetId(2275207,{accessToken})
      if (id!==generation) return
      const tiles = await C.Cesium3DTileset.fromUrl(resource,{
        maximumScreenSpaceError:innerWidth<=760?10:5,enableCollision:true,
        cacheBytes:256*1024*1024,maximumCacheOverflowBytes:128*1024*1024,
        showCreditsOnScreen:true,
      })
      if (id!==generation) return tiles.destroy()
      scan = scene.primitives.add(tiles)
      scene.globe.show = false
      tiles.tileFailed.addEventListener(()=>{
        if (id===generation) notify(new Error('Some 3D imagery tiles are unavailable. Check ion access and coverage.'))
      })
      scene.requestRender()
    } catch {
      if (id!==generation) return
      closeScan()
      notify(new Error('Could not open Google Photorealistic 3D Tiles. Check ion asset 2275207.'))
    }
  }
  return {update,hours,metrics,locate,lab,openScan,closeScan,stopSimulation,flat:()=>perspective(false)}
}
