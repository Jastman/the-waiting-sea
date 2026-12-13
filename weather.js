export const presets = {
  marine:{cover:54,wind:5,bearing:265,rain:0,visibility:8000},
  clear:{cover:0,wind:2,bearing:220,rain:0,visibility:24000},
  fog:{cover:95,wind:1,bearing:240,rain:0,visibility:750},
  storm:{cover:100,wind:12,bearing:205,rain:5,visibility:2400},
}

const fields = 'temperature_2m,cloud_cover,wind_speed_10m,wind_direction_10m,precipitation'
export function weatherURL(mode,day) {
  const params = new URLSearchParams({latitude:33.675,longitude:-118.21,wind_speed_unit:'ms',timezone:'UTC'})
  if (mode==='live') {
    params.set('current',fields+',visibility')
    return `https://api.open-meteo.com/v1/forecast?${params}`
  }
  params.set('start_date',`2021-10-${day}`)
  params.set('end_date',`2021-10-${day+1}`)
  params.set('hourly',fields)
  return `https://archive-api.open-meteo.com/v1/archive?${params}`
}

export function readConditions(data,instant) {
  const live = !instant
  const record = live ? data.current : data.hourly
  const i = live ? -1 : record?.time?.indexOf(instant.toISOString().slice(0,13)+':00')
  const get = key=>live ? record?.[key] : record?.[key]?.[i]
  const [temperature,cover,wind,bearing,rain] = fields.split(',').map(get)
  const visibility = live ? get('visibility') : Math.max(1500,12000/(1+rain))
  const stamp = new Date(get('time')+'Z')
  if (![temperature,cover,wind,bearing,rain,visibility,stamp.getTime()].every(Number.isFinite) ||
      cover<0 || cover>100 || wind<0 || bearing<0 || bearing>360 || rain<0 || visibility<0) {
    throw new Error('Incomplete weather data')
  }
  if (live && Math.abs(Date.now()-stamp.getTime())>3600000) throw new Error('Weather data is stale')
  return {temperature,cover,wind,bearing,rain,visibility,stamp}
}

export function weatherController(render) {
  const mode = document.querySelector('#weather')
  const status = document.querySelector('#conditions')
  const sun = document.querySelector('#sun')
  let day, data, request, timer
  function update() {
    const instant = new Date(Date.UTC(2021,9,day,7,sun.valueAsNumber))
    const live = mode.value==='live'
    const values = data ? readConditions(data,live?null:instant) : presets[mode.value]
    const {cover,wind,bearing,rain,temperature,stamp} = values
    const info = data ? `${temperature}°C · ` : 'Preset · '
    status.textContent = `${info}${cover}% cloud · ${wind} m/s from ${bearing}° · ${rain} mm`+
      (data ? ` · ${stamp.toISOString().slice(11,16)} UTC` : '')
    sun.disabled = live
    render(values,live ? stamp : instant)
  }
  function stop() {
    request?.abort()
    clearTimeout(timer)
  }
  async function refresh() {
    stop()
    data = null
    if (presets[mode.value]) return update()
    request = new AbortController()
    const {signal} = request
    const timeout = setTimeout(()=>request?.signal===signal && request.abort('timeout'),12000)
    sun.disabled = true
    status.textContent = 'Loading Open-Meteo…'
    try {
      const result = await fetch(weatherURL(mode.value,day),{signal})
      if (!result.ok) throw new Error(`Weather service HTTP ${result.status}`)
      const payload = await result.json()
      if (signal.aborted) return
      data = payload
      if (mode.value==='archive') {
        for (let h=8;h<=17;h++) readConditions(data,new Date(Date.UTC(2021,9,day,h+7)))
      }
      update()
      if (mode.value==='live') timer = setTimeout(refresh,900000)
    } catch (error) {
      if (signal.aborted && signal.reason!=='timeout') return
      data = null
      mode.value = 'marine'
      update()
      status.textContent = `Weather unavailable · Marine preset active`
      console.warn('Open-Meteo unavailable:',error)
    } finally { clearTimeout(timeout) }
  }
  sun.oninput = update
  mode.onchange = refresh
  return {start(selected){
    day = selected
    if (!presets[mode.value]) render(presets.marine,new Date(Date.UTC(2021,9,day,7,sun.valueAsNumber)))
    refresh()
  }, stop}
}
