import { CatmullRomCurve3, MathUtils, Vector3 } from 'three'
import { offshoreVisits } from './voyages.js'

// Metres relative to the charted face of Pier T. Positive Z is out into West Basin.
export function localPoint(site,lon,lat) {
  const east = (lon-site.longitude)*92650, south = (site.latitude-lat)*110920
  const c = Math.cos(site.yaw), s = Math.sin(site.yaw)
  return new Vector3(east*c-south*s,0,east*s+south*c)
}

function channel(points,duration,closed=false) {
  const line = new CatmullRomCurve3(points,closed)
  line.arcLengthDivisions = points.length*100
  const length = line.getLength()
  return time=>{
    // Ease into and out of the turning basin, with constant ground speed between ramps.
    const ramp = 160
    const edge = Math.min(time,duration-time)
    const distance = edge<ramp?edge*edge/(2*ramp):edge-ramp/2
    const u = distance/(duration-ramp)
    const progress = time<duration/2?u:1-u
    const position = line.getPointAt(progress)
    // Use a hull-length chord, not a point tangent, through tight turning circles.
    const span = 85/length
    const at = u=>line.getPointAt(closed?(u+1)%1:MathUtils.clamp(u,0,1))
    const direction = at(progress+span).sub(at(progress-span))
    return {position,yaw:Math.atan2(-direction.z,direction.x),
      speed:length/(duration-ramp)*Math.min(1,edge/ramp)}
  }
}

const serviceDuration = 1520
const turnDuration = 480
const queensPeriod = 10800
const angelsPeriod = 7200
const smooth = MathUtils.smoothstep

export function trafficSchedule(site) {
  const route = points=>points.map(([lon,lat])=>localPoint(site,lon,lat))
  const queens = channel([
    new Vector3(365,0,118),new Vector3(580,0,118),new Vector3(1030,0,360),
    ...route([
      [-118.222,33.7517],[-118.218,33.7495],[-118.2173,33.7455],
      [-118.214,33.7405],[-118.205,33.7347],[-118.195,33.7294],
      [-118.1851,33.7232],[-118.183,33.714],[-118.182,33.7],
      [-118.18,33.685],[-118.179,33.674],[-118.178,33.663],
      [-118.176,33.654],[-118.17,33.651],[-118.166,33.656],
      [-118.172,33.666],[-118.176,33.678],[-118.178,33.692],
      [-118.18,33.708],[-118.1825,33.7232],[-118.19,33.7293],
      [-118.201,33.735],[-118.211,33.741],[-118.216,33.745],
      [-118.22,33.7484],[-118.225,33.7495],
    ]),
    new Vector3(860,0,560),new Vector3(420,0,436),new Vector3(0,0,410),
    new Vector3(-295,0,410),
  ],queensPeriod-serviceDuration-turnDuration)
  const angelsPoints = route([
    [-118.2735,33.729],[-118.272,33.726],[-118.2708,33.722],
    [-118.268,33.718],[-118.26,33.714],
    [-118.2494,33.71],[-118.245,33.699],[-118.241,33.684],
    [-118.237,33.673],[-118.232,33.67],[-118.228,33.674],
    [-118.234,33.685],[-118.241,33.701],[-118.2466,33.71],
    [-118.257,33.716],[-118.266,33.719],[-118.269,33.721],
    [-118.2706,33.726],[-118.2719,33.729],[-118.273,33.7297],
  ])
  const angels = channel(angelsPoints,angelsPeriod,true)
  const ships = []
  for (let i=0;i<4;i++) {
    ships.push({name:`West Basin ${i+1}`,length:295,gate:'Queens Gate',sample(seconds) {
      const t = (seconds+i*queensPeriod/4)%queensPeriod
      if (t<serviceDuration) return {service:t/10}
      if (t<queensPeriod-turnDuration) {
        const pose = queens(t-serviceDuration)
        return {...pose,phase:t<5920?'Outbound':'Inbound'}
      }
      const elapsed = t-queensPeriod+turnDuration
      const u = smooth(elapsed,180,turnDuration)
      const f = Math.max(0,(elapsed-180)/300)
      return {position:new Vector3(-295,0,410-302*u),yaw:Math.PI*(1-smooth(elapsed,0,180)),
        phase:elapsed<180?'Turning':'Berth approach',speed:302*6*f*(1-f)/300}
    }})
    ships.push({name:`Main Channel ${i+1}`,length:204,gate:'Angels Gate',sample(seconds) {
      const t = (seconds+730+i*angelsPeriod/4)%angelsPeriod
      return {...angels(t),phase:t<angelsPeriod/2?'Outbound':'Inbound'}
    }})
  }
  return ships
}

export function waitingFleet(site,visits) {
  const anchors = []
  return offshoreVisits(visits)
    .map(v=>{
      const position = localPoint(site,+v['Waited at lon'],+v['Waited at lat'])
      // Visit medians can overlap. Separate swing circles in the simulated queue.
      const tanker = v.Type==='Tanker'
      const length = +v['Length m'] || (tanker?230:295)
      const radius = length/2+60
      while (anchors.some(a=>a.position.distanceTo(position)<radius+a.radius)) position.z += 50
      anchors.push({position,radius})
      const index = Number(v.Ship.slice(1))
      return {name:v.Ship,length,tanker,gate:tanker?'Tanker':'Cargo',
        wait:{days:+v['Days waiting'],port:v.Port,entry:v['Entered the harbour'],lat:+v['Waited at lat'],lon:+v['Waited at lon']},
        sample:seconds=>({
        position,yaw:-site.yaw+Math.PI+.18*Math.sin(index+seconds/370),speed:0,phase:'Waiting',
      })}
    })
}
