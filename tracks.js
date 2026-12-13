import Papa from 'papaparse'

// Marine Cadastre BaseDateTime is UTC (even when the suffix is omitted).
// The four reports fall entirely within Pacific daylight time.
const start = Date.parse('2021-10-18T07:00:00Z')
const dayMs = 86400000
export function addPoint(days, row) {
  const lon = Number(row.LON), lat = Number(row.LAT)
  if (!(lon >= -118.55 && lon <= -117.95 && lat >= 33.43 && lat <= 33.8)) return
  if (!/^\d{9}$/.test(row.MMSI) || !/^\d{4}-\d\d-\d\d[T ]\d\d:\d\d:\d\d(\.\d+)?Z?$/.test(row.BaseDateTime)) return
  const time = Date.parse(row.BaseDateTime.replace(/Z?$/, 'Z'))
  const index = Math.floor((time-start)/dayMs)
  if (!days[index]) return
  const day = days[index]
  if (!day.has(row.MMSI)) day.set(row.MMSI,[])
  const speed = row.SOG?.trim() ? Number(row.SOG) : NaN
  day.get(row.MMSI).push({time,lon,lat,slow:speed>=0 && speed<0.5})
}

export function segments(points) {
  const lines = []
  let previous, slowMs = 0
  for (const p of points.sort((a,b)=>a.time-b.time)) {
    if (!previous || p.time-previous.time > 1800000) lines.push([])
    else if (previous.slow && p.slow) slowMs += p.time-previous.time
    lines.at(-1).push(p.lon,p.lat)
    previous = p
  }
  return {lines,slowMs}
}

export async function loadTracks(files) {
  const days = Array.from({length:4},()=>new Map())
  for (const file of files) await new Promise((resolve,reject)=>{
    Papa.parse(file,{
      header:true, skipEmptyLines:'greedy', chunkSize:1024*1024,
      chunk({data,errors,meta},parser) {
        if (errors.length || !['MMSI','BaseDateTime','LAT','LON','SOG'].every(k=>meta.fields.includes(k))) {
          reject(new Error('Expected a valid Marine Cadastre CSV with MMSI, BaseDateTime, LAT, LON and SOG.'))
          parser.abort()
          return
        }
        for (const row of data) addPoint(days,row)
      },
      complete:resolve, error:reject,
    })
  })
  if (!days.some(day=>day.size)) throw new Error('No valid bay observations for Oct 18–21, 2021 in these files.')
  return days
}
