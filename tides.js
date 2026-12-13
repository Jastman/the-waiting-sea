import { writeFileSync } from 'node:fs'
import { stationsById } from '@neaps/tide-database'
import { createTidePredictor } from '@neaps/tide-predictor'

const station = stationsById.get('noaa/9410660')
const {MSL,MLLW} = station.datums
const predictor = createTidePredictor(station.harmonic_constituents,{offset:MSL-MLLW})
const levels = Array.from({length:241},(_,i)=>{
  const time = new Date(Date.UTC(2024,0,1,0,i*6))
  return Number(predictor.getWaterLevelAtTime({time}).level.toFixed(3))
})
writeFileSync('public/tides.json',JSON.stringify({station:station.source,datum:'MLLW',levels}))
