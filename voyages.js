// AIS observations: epoch second, longitude, latitude, knots, heading, navigation status.
export function sampleVoyage(track,time) {
  let lo = 0, hi = track.length
  while (lo<hi) {
    const mid = (lo+hi)>>1
    if (track[mid][0]<=time) lo = mid+1
    else hi = mid
  }
  const a = track[lo-1], b = track[lo]
  if (!a || (time!==a[0] && (!b || b[0]-a[0]>300))) return
  const u = time===a[0]?0:(time-a[0])/(b[0]-a[0])
  const blend = i=>u?a[i]+(b[i]-a[i])*u:a[i]
  const heading = u?(a[4]+((b[4]-a[4]+540)%360-180)*u+360)%360:a[4]
  return {time,lon:blend(1),lat:blend(2),speed:blend(3),heading,status:a[5],interpolated:u!==0}
}

export function defaultTime(track) {
  // Skip isolated fixes when a continuous replay is available.
  return (track.find((p,i)=>track[i+1]?.[0]-p[0]<=300)??track[0])[0]
}

export function windowFor(track,second) {
  let i = track.findIndex(p=>p[0]>=second)
  if (i<0) i = track.length-1
  let j = i
  while (i && track[i][0]-track[i-1][0]<=300) i--
  while (j+1<track.length && track[j+1][0]-track[j][0]<=300) j++
  return [track[i][0],track[j][0]]
}

export function activity({status,speed}) {
  if (status===1) return 'At anchor'
  if (status===5) return 'Moored'
  return speed<.5?'Stopped':'Underway'
}

export const queueStart = '2021-09-15T12:00-07:00'
export function offshoreVisits(visits) {
  return visits.filter(v=>v['First slowed']<=queueStart && queueStart<v['Entered the harbour'] &&
    v['Waited at lon'] && v['Waited at lat'])
}

export const stories = [
  {id:35,at:4558,title:'Bound for Angels Gate',detail:'EVER LOVELY · Leaving the berth'},
  {id:6,at:2106,title:'Outbound at dusk',detail:'NYK OCEANUS · Los Angeles Main Channel'},
  {id:29,at:12500,title:'Weighing anchor',detail:'ANWAAR TRABLUS · Tanker departure'},
  {id:107,at:3929,title:'Across the bay',detail:'OOCL POLAND · Long Beach departure'},
]
