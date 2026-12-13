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

const storageKey = 'soundings:ion:'+location.pathname
export async function ionConfig() {
  const local = sessionStorage.getItem(storageKey)
  if (local) return JSON.parse(local)
  const response = await fetch('./ion-config.json')
  if (!response.ok) throw new Error('Could not read ion configuration.')
  return response.json()
}

export function configureIon(notify) {
  const form = document.querySelector('#ionSetup')
  form.onsubmit = event=>{
    event.preventDefault()
    const accessToken = form.elements.token.value.trim()
    const assetId = form.elements.cloud.valueAsNumber
    if (!accessToken) return form.elements.token.focus()
    try {
      sessionStorage.setItem(storageKey,JSON.stringify({accessToken,assetId}))
      location.reload()
    } catch { notify(new Error('Session storage is unavailable. Configure ion-config.json instead.')) }
  }
  document.querySelector('#clearIon').onclick = ()=>{
    sessionStorage.removeItem(storageKey)
    location.reload()
  }
}
