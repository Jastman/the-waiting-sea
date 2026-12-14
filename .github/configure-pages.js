import { writeFile } from 'node:fs/promises'

// Only a URL- and asset-restricted browser token may go in the public artifact.
const accessToken = process.env.CESIUM_ION_PUBLIC_TOKEN?.trim() ?? ''
const id = process.env.CESIUM_AIS_ASSET_ID?.trim()
const assetId = id ? Number(id) : null
if (id && (!Number.isSafeInteger(assetId) || assetId<1)) {
  throw new Error('CESIUM_AIS_ASSET_ID must be a positive integer.')
}
await writeFile('dist/ion-config.json',JSON.stringify({assetId,accessToken}))
