import { atTime, cellSize, east, latAt, lonAt, midnight, north, parseSurveys,
  scenario, soundings, stamp, tideAt, trackFor, traffic, volume } from './analysis.js'

const $ = selector=>document.querySelector(selector)
const value = id=>Number($(id).value)
const metres = n=>n===null?'Unknown':`${n.toFixed(2)} m`
const clearance = (depth,tide,draft)=>depth===null?null:depth+tide-draft

function download(name,body,type) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([body],{type}))
  link.download = name
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}

export async function createLab({C,viewer,read,notify,byHour,fixes,fleet,hide,restore,icon,setViews}) {
  const {scene,camera} = viewer
  const {levels} = await read('tides.json')
  const source = await viewer.dataSources.add(new C.CustomDataSource('Voyage lab'))
  const add = options=>source.entities.add(options)
  const pos = C.Cartesian3.fromDegrees
  const color = C.Color.fromCssColorString
  const control = scene.screenSpaceCameraController
  const originalTerrain = viewer.terrainProvider
  const panel = $('#lab'), study = $('#study'), view = $('#labCamera')
  const slider = $('#voyageTime'), profile = $('#profile'), grid = $('#grid')
  const track = trackFor(fixes,107).filter(row=>row[1]>=midnight+3929)
  const neighbours = [...byHour[1]].filter(([id])=>id!==107).map(([id,points])=>({
    track:points.map(p=>[id,p.time/1000,p.lon,p.lat,p.speed]),
    marker:add({show:false,point:{pixelSize:6,color:color('#e6eee3'),outlineColor:color('#0d2330'),outlineWidth:1}}),
  }))
  const start = track[0][1], end = track.at(-1)[1]
  slider.min = start
  slider.max = end
  slider.value = midnight+4839
  const series = Array.from({length:301},(_,i)=>atTime(track,start+(end-start)*i/300))
  let survey = scenario(), synced = true, timer, point, terrain, enabled = false
  let polygon = [], cells = [], diff = false, extras = []
  const model = new C.CustomShader({
    uniforms:{draft:{type:C.UniformType.FLOAT,value:13.1}},
    vertexShaderText:`void vertexMain(VertexInput vsInput, inout czm_modelVertexOutput vsOutput) {
      if (vsOutput.positionMC.y < 0.0) vsOutput.positionMC.y *= draft / 13.1;
    }`,
  })
  const vessel = add({model:{uri:'./replay.glb',customShader:model,runAnimations:false}})
  const marker = add({billboard:{image:icon,width:36,height:36,color:color('#ffab60'),disableDepthTestDistance:Infinity}})
  const route = add({polyline:{
    positions:C.Cartesian3.fromDegreesArray(track.flatMap(r=>[r[2],r[3]])),
    width:3,material:color('#ffaf65'),arcType:C.ArcType.NONE,
  }})
  let seabed, bedGrid
  function showBed(show) {
    if (seabed) seabed.show = show
    if (!show || bedGrid===survey) return
    if (seabed) scene.primitives.remove(seabed)
    seabed = null
    bedGrid = survey
    const instances = []
    // Retain cell boundaries: no triangles across unsurveyed water.
    for (let j=-53;j<=24;j++) for (let i=-16;i<=58;i++) {
      const [,depth] = survey.sample(i,j)
      if (depth===null) continue
      const x = i*cellSize, y = j*cellSize
      const tone = C.Math.clamp((depth-12)/9,0,1)
      const tint = C.Color.lerp(color('#85c3b5'),color('#10304b'),tone,new C.Color())
      const points = [[0,0],[49.6,0],[49.6,49.6],[0,49.6]].flatMap(([dx,dy])=>{
        const q = pos(lonAt(x+dx),latAt(y+dy),-depth)
        return [q.x,q.y,q.z]
      })
      instances.push(new C.GeometryInstance({
        geometry:new C.Geometry({
          attributes:{position:new C.GeometryAttribute({componentDatatype:C.ComponentDatatype.DOUBLE,
            componentsPerAttribute:3,values:new Float64Array(points)})},
          indices:new Uint16Array([0,1,2,0,2,3]),primitiveType:C.PrimitiveType.TRIANGLES,
          boundingSphere:C.BoundingSphere.fromVertices(points),
        }),
        attributes:{color:C.ColorGeometryInstanceAttribute.fromColor(tint)},
      }))
    }
    if (instances.length) seabed = scene.primitives.add(new C.Primitive({
      geometryInstances:instances,asynchronous:false,allowPicking:false,
      appearance:new C.PerInstanceColorAppearance({flat:true,translucent:false}),
    }))
  }
  const gauge = add({polyline:{positions:[],width:5,material:color('#80eee3'),arcType:C.ArcType.NONE}})
  const surface = add({rectangle:{coordinates:C.Rectangle.fromDegrees(-118.24,33.7,-118.17,33.78),
    height:0,material:color('#1f91a8').withAlpha(.3)}})
  source.show = false
  for (const id of ['#hourA','#hourB']) {
    byHour.forEach((_,i)=>$(id).add(new Option(`${String(i).padStart(2,'0')}:00 UTC`,i)))
  }
  $('#hourA').value = 1
  $('#hourB').value = 12
  $('#compareShip').add(new Option('Copy reported draft to B…',''))
  for (const ship of fleet) $('#compareShip').add(new Option(`${ship.name} · ${ship.draft} m`,ship.draft))
  $('#compareShip').onchange = e=>{
    if (e.target.value) $('#draftB').value = e.target.value
    render()
  }

  function play(on) {
    clearInterval(timer)
    timer = null
    $('#sail').textContent = on?'Pause':'Play 30×'
    if (!on) return
    if (value('#voyageTime')>=end) slider.value = start
    const initial = Number(slider.value), now = performance.now()
    timer = setInterval(()=>{
      slider.value = initial+Math.floor((performance.now()-now)*.03)
      if (Number(slider.value)>=end) play(false)
      polygon = []
      render()
    },100)
  }
  $('#sail').onclick = ()=>play(!timer)
  function seek(t) {
    play(false)
    polygon = []
    slider.value = t
    render()
  }
  slider.oninput = ()=>seek(Number(slider.value))
  profile.onpointerdown = event=>{
    profile.setPointerCapture(event.pointerId)
    seek(start+(end-start)*event.offsetX/profile.clientWidth)
  }
  profile.onpointermove = event=>{
    if (profile.hasPointerCapture(event.pointerId)) seek(start+(end-start)*event.offsetX/profile.clientWidth)
  }
  $('#shallow').onclick = ()=>{
    const sorted = series.filter(p=>p && soundings(survey,p)[1]!==null)
      .sort((a,b)=>soundings(survey,a)[1]-soundings(survey,b)[1])
    if (!sorted.length) return notify(new Error('No recent survey coverage along this track.'))
    seek(sorted[0].t)
  }
  function drawProfile(t,tide,draft) {
    const ctx = profile.getContext('2d')
    const speed = ['traffic','replay'].includes(study.value)
    const samples = series.map(p=>p && (speed?p.speed:soundings(survey,p)[1]))
    const range = Math.max(speed?10:20,...samples)
    const y = v=>speed?105-v*96/range:8+v*94/range
    ctx.clearRect(0,0,1000,112)
    ctx.lineWidth = 4
    ctx.strokeStyle = '#84ded6'
    ctx.beginPath()
    samples.forEach((v,i)=>{
      if (v===null) return
      const x = i*1000/(series.length-1)
      if (samples[i-1]==null) ctx.moveTo(x,y(v))
      else ctx.lineTo(x,y(v))
    })
    ctx.stroke()
    if (!speed) {
      ctx.fillStyle = '#fbac64'
      ctx.fillRect(0,y(draft-tide),1000,3)
    }
    ctx.fillStyle = '#fff'
    ctx.fillRect(996*(t-start)/(end-start),0,4,112)
    $('#profileLabel').textContent = speed?'Speed · 0–10 kn':`Depth 0–${Math.ceil(range)} m · Orange keel`
  }
  function focus() {
    const {lon,lat,bearing} = point
    const target = pos(lon,lat)
    if (view.value==='chart') {
      camera.setView({destination:pos(lon,lat,6500)})
    } else if (view.value==='bridge') {
      camera.setView({destination:pos(lonAt(east(lon)-94*Math.sin(bearing)),
        latAt(north(lat)-94*Math.cos(bearing)),48),orientation:{heading:bearing,pitch:-.125,roll:0}})
    } else if (view.value==='under') {
      camera.lookAt(pos(lon,lat,-11),new C.HeadingPitchRange(bearing+Math.PI/2,-.048,135))
      camera.lookAtTransform(C.Matrix4.IDENTITY)
    } else {
      const overhead = view.value==='overhead'
      const wide = ['traffic','change'].includes(study.value)
      camera.lookAt(target,new C.HeadingPitchRange(overhead?0:bearing+.95,
        overhead?-Math.PI/2:wide?-1.05:-.32,wide?2450:overhead?1800:790))
      camera.lookAtTransform(C.Matrix4.IDENTITY)
    }
    scene.requestRender()
  }
  function updateView() {
    const flat = view.value==='chart'
    setViews(flat)
    if (flat && scene.mode!==C.SceneMode.SCENE2D) scene.morphTo2D(0)
    if (!flat && scene.mode!==C.SceneMode.SCENE3D) scene.morphTo3D(0)
    const section = !flat && (view.value==='under' || ['keel','compare'].includes(study.value))
    control.enableCollisionDetection = !section
    scene.globe.translucency.enabled = section
    scene.globe.translucency.frontFaceAlpha = section ? .14 : 1
    scene.globe.translucency.backFaceAlpha = section ? .1 : 1
    viewer.entities.show = !section
    route.show = !['bridge','under'].includes(view.value) && study.value!=='traffic'
    render()
  }
  view.onchange = updateView
  function changeStudy() {
    play(false)
    for (const block of panel.querySelectorAll('[data-study]')) {
      block.hidden = !block.dataset.study.split(' ').includes(study.value)
    }
    view.value = ['traffic','change'].includes(study.value)?'chart':'orbit'
    updateView()
  }
  study.onchange = changeStudy

  function drawTraffic() {
    const a = value('#hourA'), b = value('#hourB')
    const text = []
    for (const [i,h] of [a,b].entries()) {
      const stats = traffic(byHour[h],point)
      const ink = color(i?'#7dd9df':'#ffa960')
      text.push(`${i?'Blue':'Orange'} ${h}:00 · ${stats.count} ships · ${stats.minutes.toFixed(1)} slow min\n${stats.bins.join(' / ')} fixes`)
      for (const path of stats.paths) {
        if (path.length<4) {
          extras.push(add({position:pos(...path),point:{pixelSize:4,color:ink}}))
          continue
        }
        extras.push(add({polyline:{positions:C.Cartesian3.fromDegreesArray(path),width:2,material:ink}}))
      }
    }
    extras.push(add({position:pos(point.lon,point.lat),ellipse:{semiMajorAxis:600,semiMinorAxis:600,
      height:0,material:color('#79dce8').withAlpha(.08),outline:true,outlineColor:color('#91dedb')}}))
    $('#flows').textContent = text.join('\n\n')
    $('#labResult').textContent = 'Move the replay slider to select another channel segment.'
  }
  function drawGrid() {
    const ctx = grid.getContext('2d')
    const left = Math.floor(east(point.lon)/cellSize)-12
    const top = Math.floor(north(point.lat)/cellSize)+8
    cells = []
    ctx.clearRect(0,0,480,320)
    for (let y=0;y<16;y++) for (let x=0;x<24;x++) {
      const i = left+x, j = top-1-y
      const [a,b] = survey.sample(i,j)
      cells.push({x,y,i,j,a,b})
      const depth = x<value('#swipe')?a:b
      const change = a===null || b===null ? null : b-a
      ctx.fillStyle = diff ? change===null?'#20323c':`hsl(${change>0?180:25} 65% ${18+Math.min(55,Math.abs(change)*60)}%)`
        : depth===null?'#20323c':`hsl(193 55% ${Math.max(12,Math.min(85,55-(depth-16)*14))}%)`
      ctx.fillRect(x*20,y*20,20,20)
    }
    if (!diff) {
      ctx.fillStyle = 'white'
      ctx.fillRect(value('#swipe')*20-1,0,2,320)
    }
    ctx.strokeStyle = '#fff'
    ctx.lineWidth = 3
    ctx.beginPath()
    polygon.forEach(([x,y])=>ctx.lineTo(x*20,y*20))
    ctx.closePath()
    ctx.stroke()
    ctx.fillStyle = 'white'
    for (const [x,y] of polygon) ctx.fillRect(x*20-3,y*20-3,6,6)
    $('#gridLegend').textContent = diff?'Teal: deeper · Orange: shallower · Grey: unknown':'Left: earlier · Right: later · Darker: deeper · Grey: unknown'
    const stats = volume(cells,polygon)
    $('#labResult').textContent = polygon.length>0 && polygon.length<3?'Add more corners to finish the area.':
      `${stats.count} paired cells · ${stats.missing} missing\n`+(stats.count?
        `Deeper +${Math.round(stats.deeper)} m³\nShallower −${Math.round(stats.shallower)} m³`:'Volume unknown')
    extras.push(add({rectangle:{
      coordinates:C.Rectangle.fromDegrees(lonAt(left*50),latAt((top-16)*50),lonAt((left+24)*50),latAt(top*50)),
      height:1,material:new C.ImageMaterialProperty({image:grid.toDataURL(),transparent:false}),
    }}))
  }
  grid.onclick = e=>{
    play(false)
    polygon.push([24*e.offsetX/grid.clientWidth,16*e.offsetY/grid.clientHeight])
    render()
  }
  $('#clearArea').onclick = ()=>{ polygon = []; render() }
  $('#difference').onclick = ()=>{
    diff = !diff
    $('#difference').setAttribute('aria-pressed',diff)
    $('#difference').textContent = diff?'Show swipe':'Show change'
    $('#swipe').disabled = diff
    render()
  }
  $('#gridTemplate').onclick = ()=>{
    const rows = ['date,datum,lon,lat,depth_m,uncertainty_m']
    const seen = new Set()
    for (const p of series) {
      if (!p) continue
      const left = Math.floor(east(p.lon)/50), top = Math.floor(north(p.lat)/50)
      for (let i=left-12;i<left+12;i++) for (let j=top-8;j<top+8;j++) {
        const key = `${lonAt((i+.5)*50).toFixed(7)},${latAt((j+.5)*50).toFixed(7)}`
        if (seen.has(key)) continue
        seen.add(key)
        rows.push(`,MLLW,${key},,`,`,MLLW,${key},,`)
      }
    }
    download('survey-centers.csv',rows.join('\n'),'text/csv')
  }
  $('#uploadGrid').onclick = ()=>$('#surveys').click()
  $('#surveys').onchange = async e=>{
    const file = e.target.files[0]
    if (!file) return
    try {
      survey = parseSurveys(await file.text())
      $('#error').hidden = true
      if (enabled) render()
    } catch(error) { notify(error) }
    finally { e.target.value = '' }
  }
  $('#demoGrid').onclick = ()=>{ survey = scenario(); render() }
  $('#syncTide').onclick = ()=>{ synced = true; render() }
  for (const id of ['#draftA','#draftB','#tideTime','#tideB','#opacity','#hourA','#hourB','#swipe']) {
    $(id).oninput = ()=>{
      if (id==='#tideTime') synced = false
      if (id==='#draftB') $('#compareShip').value = ''
      render()
    }
  }
  function render() {
    if (!enabled) return
    const t = Number(slider.value)
    const mode = study.value
    const section = ['compare','keel'].includes(mode)
    const draft = section?value('#draftA'):13.1
    const timeA = synced || !section?t:midnight+360*value('#tideTime')
    const tide = tideAt(levels,timeA)
    if (synced) $('#tideTime').value = Math.round((t-midnight)/360)
    model.setUniform('draft',draft)
    $('#aisTime').textContent = stamp(t)+' UTC'
    viewer.clock.currentTime = C.JulianDate.fromDate(new Date(t*1000))
    $('#draftRead').textContent = metres(draft)
    $('#draftReadB').textContent = metres(value('#draftB'))
    $('#tideRead').textContent = `${stamp(timeA)} · ${metres(tide)}`
    const secondTime = midnight+360*value('#tideB')
    const other = tideAt(levels,secondTime)
    $('#tideReadB').textContent = `${stamp(secondTime)} · ${metres(other)}`
    drawProfile(t,tide,draft)
    for (const e of extras) source.entities.remove(e)
    extras = []
    point = atTime(track,t)
    vessel.show = marker.show = gauge.show = surface.show = false
    if (!point) {
      $('#reportFix').textContent = 'AIS gap · Position unknown'
      $('#labResult').textContent = 'Unknown'
      scene.requestRender()
      return
    }
    const {lon,lat,bearing,speed} = point
    const [,depth,uncertainty] = soundings(survey,point)
    const gap = clearance(depth,tide,draft)
    const flat = view.value==='chart'
    vessel.show = !flat
    marker.show = flat
    marker.billboard.rotation = -bearing
    vessel.position = marker.position = pos(lon,lat,tide)
    vessel.orientation = C.Transforms.headingPitchRollQuaternion(pos(lon,lat),
      new C.HeadingPitchRoll(bearing-Math.PI/2,0,0))
    const cut = !flat && (section || view.value==='under')
    const regional = viewer.terrainProvider!==originalTerrain
    $('#depthSource').textContent = (regional?'Ion terrain · Context only\n':'')+
      (cut || section || mode==='change' ? survey.label : '')
    $('#depthSource').hidden = !$('#depthSource').textContent
    showBed(cut && !regional)
    gauge.show = cut && depth!==null && !regional
    surface.show = cut
    surface.rectangle.height = tide
    surface.rectangle.material = color('#238da6').withAlpha(value('#opacity')/100)
    if (gauge.show) {
      gauge.polyline.positions = [pos(lon,lat,tide-draft),pos(lon,lat,-depth)]
    }
    $('#reportFix').textContent = `${lat.toFixed(5)}° N · ${(-lon).toFixed(5)}° W\n${speed.toFixed(1)} kn · ${speed<.5?'Low speed':speed<5?'Maneuvering speed':'Under way'}`
    if (mode==='traffic') drawTraffic()
    else if (mode==='change') drawGrid()
    else if (mode==='replay') $('#labResult').textContent = `AIS · ${track.length} fixes\n${stamp(start)} – ${stamp(end)} UTC`
    else {
      const b = clearance(depth,other,value('#draftB'))
      $('#labResult').textContent = `Depth ${metres(depth)}${uncertainty!=null?' ± '+metres(uncertainty):''}\nStatic gap A · ${metres(gap)}`+
        (mode==='compare'?`\nStatic gap B · ${metres(b)}\nB − A · ${metres(b===null?null:b-gap)}`:'')
    }
    for (const neighbour of neighbours) {
      const nearby = (mode==='replay' || mode==='traffic') && atTime(neighbour.track,t)
      neighbour.marker.show = Boolean(nearby)
      if (nearby) neighbour.marker.position = pos(nearby.lon,nearby.lat,3)
    }
    focus()
  }
  $('#bathy').onclick = async ()=>{
    const button = $('#bathy')
    button.disabled = true
    try {
      if (!terrain) {
        const {accessToken} = await read('ion-config.json')
        if (!accessToken) throw new Error('World Bathymetry requires a restricted ion token with access to asset 2426648 in ion-config.json.')
        const resource = await C.IonResource.fromAssetId(2426648,{accessToken})
        terrain = await C.CesiumTerrainProvider.fromUrl(resource,{requestVertexNormals:true})
        terrain.errorEvent.addEventListener(()=>{
          if (viewer.terrainProvider!==terrain) return
          viewer.terrainProvider = originalTerrain
          scene.globe.material = undefined
          render()
          button.setAttribute('aria-pressed','false')
          notify(new Error('Bathymetry unavailable. Restored offline terrain.'))
        })
      }
      if (!enabled) return
      const active = viewer.terrainProvider!==terrain
      viewer.terrainProvider = active?terrain:originalTerrain
      scene.globe.material = active?C.Material.fromType('ElevationContour',{
        spacing:5,width:1.4,color:color('#66e5cc'),
      }):undefined
      button.setAttribute('aria-pressed',active)
      if (active) view.value = 'overhead'
      updateView()
    } catch(error) { notify(error) }
    finally { button.disabled = false }
  }
  $('#brief').onclick = ()=>{
    play(false)
    const remove = scene.postRender.addEventListener(()=>{
      remove()
      const lines = [$('#reportFix'),$('#labResult'),$('#flows'),$('#draftRead'),$('#tideRead'),$('#draftReadB'),$('#tideReadB')]
        .filter(el=>el.getClientRects().length).map(el=>el.closest('label')?.innerText || el.innerText)
      const text = [...lines,survey.label].join('\n').replaceAll('&','&amp;').replaceAll('<','&lt;')
      download('voyage-brief.html',`<!doctype html><meta charset="utf-8"><title>Voyage brief</title>
        <style>body{max-width:730px;margin:auto;font:13px system-ui}img{width:100%;max-height:36vh;object-fit:contain;background:#102b3a}pre{white-space:pre-wrap} @page{margin:12mm}</style>
        <h1>Soundings · ${study.selectedOptions[0].text}</h1>
        <p>OOCL POLAND · 1 Jan 2024 · ${stamp(Number(slider.value))} UTC</p>
        <img alt="Cesium view" src="${scene.canvas.toDataURL()}"><pre>${text}</pre>
        <p>${$('#profileLabel').textContent} · ${stamp(start)} – ${stamp(end)}</p><img alt="Track profile" src="${profile.toDataURL()}">
        <p>Sources: Marine Cadastre AIS extract · NOAA 9410660 harmonic prediction, MLLW · CesiumJS · GSHHG.
        ${viewer.terrainProvider===terrain?'Cesium World Bathymetry / GEBCO.':''}
        Local depth cells only; world terrain excluded. Static point gap; no squat, motion or safety allowance. Not for navigation.</p>`,'text/html')
    })
    scene.requestRender()
  }
  function close() {
    if (!enabled) return
    enabled = false
    play(false)
    panel.hidden = true
    source.show = false
    showBed(false)
    scene.globe.material = undefined
    viewer.terrainProvider = originalTerrain
    $('#bathy').setAttribute('aria-pressed','false')
    scene.globe.translucency.enabled = false
    control.minimumZoomDistance = 1500
    control.enableCollisionDetection = true
    restore()
  }
  $('#closeLab').onclick = close
  return {close,setFlat(flat){
    view.value = flat?'chart':'orbit'
    updateView()
  },open(){
    hide()
    enabled = source.show = true
    panel.hidden = false
    control.minimumZoomDistance = 1
    changeStudy()
  }}
}
