let loading
export function cesium() {
  if (loading) return loading
  const base = new URL(import.meta.env.DEV?'./node_modules/cesium/Build/Cesium/':'./cesium/',document.baseURI).href
  window.CESIUM_BASE_URL = base
  const css = document.createElement('link')
  css.href = base+'Widgets/widgets.css'
  css.rel = 'stylesheet'
  document.head.append(css)
  loading = new Promise((resolve,reject)=>{
    const script = document.createElement('script')
    script.src = base+'Cesium.js'
    script.onload = ()=>resolve(window.Cesium)
    script.onerror = ()=>{
      loading = null
      reject(new Error('Could not load CesiumJS.'))
    }
    document.head.append(script)
  })
  return loading
}

export async function ionConfig() {
  const response = await fetch('./ion-config.json',{cache:'no-cache'})
  if (!response.ok) throw new Error('Could not read ion configuration.')
  return response.json()
}
