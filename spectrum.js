import * as T from 'three/webgpu'
import { Fn, cos, float, invocationLocalIndex, sin, storage, textureStore, uint, uniform,
  uvec2, vec2, vec4, workgroupArray, workgroupBarrier, workgroupId } from 'three/tsl'
import { makeCascade, evaluate, coxMunkMss } from './graphics/ocean-spectrum-check.mjs'

// One workgroup handles one complete row or column. Radix-2 butterflies
// ping-pong in shared memory; the second dispatch reads transposed rows.
function transform(n,read,write) {
  const reverse = new T.StorageBufferAttribute(n,1,Uint32Array)
  for (let i=0;i<n;i++) {
    for (let bit=1;bit<n;bit*=2) reverse.array[i] = reverse.array[i]*2 + ((i&bit)?1:0)
  }
  const indices = storage(reverse,'uint',n).toReadOnly()
  return Fn(()=>{
    const x = invocationLocalIndex
    const row = workgroupId.x
    let src = workgroupArray('vec4',n), dst = workgroupArray('vec4',n)
    src.element(x).assign(read(indices.element(x),row))
    workgroupBarrier()
    for (let half=1;half<n;half*=2) {
      const even = x.bitAnd(uint(~half>>>0))
      const a = src.element(even).toVar()
      const b = src.element(even.add(uint(half))).toVar()
      const phase = float(x.bitAnd(uint(2*half-1))).mul(Math.PI/half)
      const product = b.mul(cos(phase)).add(vec4(b.y.negate(),b.x,b.w.negate(),b.z).mul(sin(phase)))
      dst.element(x).assign(a.add(product))
      workgroupBarrier()
      ;[src,dst] = [dst,src]
    }
    write(x,row,src.element(x))
  })().compute(n*n,[n])
}

export function gpuBand(n,span) {
  const initial = new T.StorageBufferAttribute(n*n,2)
  const seed = storage(initial,'vec2',n*n).toReadOnly()
  const intermediate = storage(new T.StorageBufferAttribute(n*n,4),'vec4',n*n)
  const map = new T.StorageTexture(n,n)
  map.type = T.HalfFloatType
  const time = uniform(0)
  const rows = transform(n,(x,y)=>{
    const k = vec2(x,y).add(n/2).mod(n).sub(n/2).mul(2*Math.PI/span).toVar()
    const omega = k.length().mul(9.81).sqrt()
    const theta = omega.mul(time)
    const a = seed.element(y.mul(uint(n)).add(x)).toVar()
    const opposite = i=>uint(n).sub(i).mod(uint(n))
    const b = seed.element(opposite(y).mul(uint(n)).add(opposite(x))).toVar()
    const r = a.x.add(b.x).mul(cos(theta)).sub(a.y.add(b.y).mul(sin(theta))).toVar()
    const i = a.x.sub(b.x).mul(sin(theta)).add(a.y.sub(b.y).mul(cos(theta))).toVar()
    // Two complex transforms: height + i*compression, slopeX + i*slopeZ.
    const q = k.length()
    return vec4(r.sub(i.mul(q)),i.add(r.mul(q)),
      k.x.mul(i).negate().sub(k.y.mul(r)),k.x.mul(r).sub(k.y.mul(i)))
  },(x,y,value)=>intermediate.element(x.mul(uint(n)).add(y)).assign(value))
  const columns = transform(n,(y,x)=>intermediate.element(x.mul(uint(n)).add(y)),
    (y,x,value)=>textureStore(map,uvec2(x,y),value))
  return {
    map,
    load(cascade) {
      initial.array.set(cascade.h0)
      initial.needsUpdate = true
    },
    step(renderer,t) {
      time.value = t
      renderer.compute([rows,columns])
    },
  }
}

// Use the same spectral equations on devices without GPU storage bindings.
function cpuBand(n) {
  const pixels = new Uint16Array(n*n*4)
  const map = new T.DataTexture(pixels,n,n,T.RGBAFormat,T.HalfFloatType)
  const pack = T.DataUtils.toHalfFloat
  let cascade
  return {
    map,
    load(value) { cascade = value },
    step(renderer,t) {
      const {height,heightImag:compression,slopeX,slopeZ} = evaluate(cascade,t,true)
      for(let j=0;j<n*n;j++) {
        pixels[j*4] = pack(height[j])
        pixels[j*4+1] = pack(compression[j])
        pixels[j*4+2] = pack(slopeX[j])
        pixels[j*4+3] = pack(slopeZ[j])
      }
      map.needsUpdate = true
    },
  }
}

export function createSpectrum(renderer) {
  const gpu = renderer.backend.isWebGPUBackend
  const n = gpu ? 128 : 64
  const lengths = [147,27,5.3]
  const bands = lengths.map((span,index)=>{
    const band = gpu ? gpuBand(n,span) : cpuBand(n)
    const {map} = band
    map.wrapS = map.wrapT = T.RepeatWrapping
    map.minFilter = map.magFilter = T.LinearFilter
    const kMin = [0,.62,3.3][index]
    const kMax = [ .62,3.3,18 ][index]
    return {...band,span,kMin,kMax,variance:uniform(0)}
  })
  let last = -Infinity
  const roughness = uniform(0)
  return {
    bands,roughness,
    wind(vector) {
      const U = T.MathUtils.clamp(vector.length(),1.5,18)
      // The reference evolves exp(+i omega t), so the wave vector points upwind.
      const windDir = Math.atan2(-vector.z,-vector.x)
      let total = 0
      for (const band of bands) {
        const {span:L,kMin,kMax} = band
        const c = makeCascade({N:n,L,kMin,kMax,U,windDir,fetch:18000,seedValue:Math.round(L*110)})
        let variance = 0
        for (let j=0;j<n*n;j++) {
          const x = (j%n+n/2)%n-n/2, y = (Math.floor(j/n)+n/2)%n-n/2
          variance += 2*(x*x+y*y)*c.dk**2*(c.h0[j*2]**2+c.h0[j*2+1]**2)
        }
        band.variance.value = variance
        total += variance
        band.load(c)
      }
      roughness.value = Math.max(.0015,coxMunkMss(U)-total)
      last = -Infinity
    },
    update(seconds) {
      if (!gpu && seconds-last<1/30) return
      for (const band of bands) band.step(renderer,seconds)
      last = seconds
    },
  }
}
