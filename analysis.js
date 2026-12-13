import Papa from 'papaparse'

export const midnight = 1704067200
export const cellSize = 50
export const east = lon=>(lon+118.22)*92650
export const north = lat=>(lat-33.75)*110920
export const lonAt = x=>x/92650-118.22
export const latAt = y=>y/110920+33.75
const blend = (a,b,f)=>a+(b-a)*f
export const stamp = t=>new Date(t*1000).toISOString().slice(11,19)

export function trackFor(fixes,id) {
  return fixes.flat().filter(row=>row[0]===id).sort((a,b)=>a[1]-b[1])
}

export function atTime(track,t) {
  const i = track.findIndex(row=>row[1]>=t)
  if (i<0 || t<track[0][1]) return null
  const a = track[Math.max(0,i-1)], b = track[Math.max(1,i)] || a
  if (a[1]<t && b[1]>t && b[1]-a[1]>180) return null
  const f = (t-a[1])/(b[1]-a[1] || 1)
  const lon = blend(a[2],b[2],f), lat = blend(a[3],b[3],f)
  const bearing = Math.atan2(east(b[2])-east(a[2]),north(b[3])-north(a[3]))
  return {lon,lat,bearing,speed:blend(a[4],b[4],f),t}
}

export function tideAt(levels,t) {
  const step = (t-midnight)/360
  const i = Math.floor(step)
  return blend(levels[i],levels[Math.min(i+1,240)],step-i)
}

export function traffic(groups,center) {
  let count = 0, slow = 0
  const bins = [0,0,0], paths = []
  for (const points of groups.values()) {
    let last, found = false, path
    for (const point of points) {
      if (Math.hypot(east(point.lon)-east(center.lon),north(point.lat)-north(center.lat))>600) {
        last = null
        continue
      }
      found = true
      bins[point.speed<.5?0:point.speed<5?1:2]++
      if (!last || point.time-last.time>180000) {
        path = []
        paths.push(path)
      } else if (last.speed<.5 && point.speed<.5) slow += point.time-last.time
      path.push(point.lon,point.lat)
      last = point
    }
    if (found) count++
  }
  return {count,minutes:slow/60000,bins,paths}
}

// Grid cells are addressed by their southwest corner in the local metre grid.
export function scenario() {
  return {
    label:'Scenario A → B · 50 m cells · No survey',
    sample(i,j) {
      const a = 16.3+.94*Math.sin(i*.19+j*.24)+.46*Math.cos(j*.32)
      return [a,a+.94*Math.exp(-((i-3)**2+(j+3)**2)/16)-.68*Math.exp(-((i-1)**2+(j-3)**2)/22)+.22*Math.sin(i*.34-j*.18)]
    },
  }
}

export function parseSurveys(csv) {
  const {data,errors} = Papa.parse(csv,{header:true,skipEmptyLines:'greedy'})
  const dates = new Map()
  for (const row of data) {
    const {date,datum,lon,lat,depth_m,uncertainty_m} = row
    const x = east(+lon)/cellSize-.5, y = north(+lat)/cellSize-.5
    const i = Math.round(x), j = Math.round(y)
    if (errors.length || datum!=='MLLW' || !/^\d{4}-\d\d-\d\d$/.test(date) ||
        !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0,10)!==date ||
        ![lon,lat,depth_m,uncertainty_m].every(v=>v?.trim() && Number.isFinite(+v)) ||
        +depth_m<0 || +uncertainty_m<0 || Math.abs(x-i)>.01 || Math.abs(y-j)>.01) {
      throw new Error('Expected dated MLLW measurements at 50 m grid centers. Download the CSV template.')
    }
    if (!dates.has(date)) dates.set(date,new Map())
    const cells = dates.get(date)
    const key = `${i},${j}`
    if (cells.has(key)) throw new Error('Duplicate survey cell on '+date)
    cells.set(key,[+depth_m,+uncertainty_m])
  }
  if (dates.size!==2) throw new Error('Supply exactly two different survey dates.')
  const [a,b] = [...dates.keys()].sort()
  return {
    label:`${a} → ${b} · 50 m · MLLW`,
    sample(i,j) {
      const key = `${i},${j}`
      const old = dates.get(a).get(key), recent = dates.get(b).get(key)
      return [old?.[0]??null,recent?.[0]??null,recent?.[1]??null,old?.[1]??null]
    },
  }
}

export function soundings(grid,point) {
  return grid.sample(Math.floor(east(point.lon)/cellSize),Math.floor(north(point.lat)/cellSize))
}

export function inside(x,y,polygon) {
  let result = false
  for (let i=0,j=polygon.length-1;i<polygon.length;j=i++) {
    const [a,b] = polygon[i], [c,d] = polygon[j]
    if ((b>y)!==(d>y) && x<(c-a)*(y-b)/(d-b)+a) result = !result
  }
  return result
}

export function volume(cells,polygon) {
  let deeper = 0, shallower = 0, missing = 0, count = 0
  for (const {x,y,a,b} of cells) {
    if (polygon.length>=3 && !inside(x+.5,y+.5,polygon)) continue
    if (a===null || b===null) { missing++; continue }
    count++
    const delta = (b-a)*cellSize**2
    if (delta>0) deeper += delta
    else shallower -= delta
  }
  return {deeper,shallower,count,missing}
}
