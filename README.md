# Port of LA

Explore San Pedro Bay through historical ship traffic, a CesiumJS voyage
replay and a working container terminal rendered with Three.js and WebGPU.

**Watch the [40-second trailer with sound](https://jastman.github.io/the-waiting-sea/report.html#trailer)** · 720p, 30 fps

The cut follows EVER LOVELY, TARBET SPIRIT, MSC ISTANBUL and NYK OCEANUS
alongside simulated bridge, crane and truck operations at Pier T. It uses
native-rate captures and an animated AIS chart, not frame interpolation.

[Download the MP4](https://raw.githubusercontent.com/Jastman/the-waiting-sea/main/public/The-Waiting-Sea.mp4) · [Cesium ion setup](ION-SETUP.txt)

## Run locally

From source, run `npm ci && npm run build` with Node 22.12+ first.
The prebuilt site runs without API keys. From this directory run
`python -m http.server 8000 --bind 127.0.0.1 --directory dist`
and open http://127.0.0.1:8000. Serve `dist` over HTTP, not via `file://`.
Prebuilt site-only ZIP: extract it and serve the folder containing index.html
instead of `dist`. `report.html` is the accompanying public field report.

## GitHub Pages

For the prebuilt site, select **Settings → Pages → Deploy from a branch**
and save `gh-pages` with `/(root)`. The trailer player is at `report.html#trailer`.

For ion-enabled deployment, select GitHub Actions and run **Publish Port of LA**
from a branch allowed by the `github-pages` environment. `main` builds from
source. To deploy the prebuilt `gh-pages` branch, include the same workflow
and copy `configure-pages.js` to `.github/configure-pages.js` on that branch.
The workflow requires the restricted browser token, configures the artifact
and opens the public app in Chrome to check that World Terrain samples
replaced the modeled backdrop. Local builds need no token.

For development use Node 22.12+ and `npm ci && npm run dev`. To check the
production build run `npm run build`, `npx playwright install chromium`, then
`npm test`. Set `CAPTURE=1` to record browser views during the test.

## Netlify

Use `netlify.toml` for a Git-connected site (Node 22, `npm run build`,
publish `dist`). For manual deployment, upload the **contents** of `dist`
with `index.html` at the root. Do not publish the source directory.

## Explore

Choose **Explore**, then **2D** for a top-down Cesium chart of the eleven
ships. Select a heading-oriented ship icon or choose its name. **3D**
returns to the Blender model for the selected ship. Within Voyage lab the
same switch changes the replay camera without changing the timestamp.

**Hide panels** clears the view without stopping playback. The offline
chart uses flat ink for NOAA land, structures and bridge footprints. The
nautical-mile scale measures a geodesic across the center of the view.
The register's deck plan is schematic: length and beam scale to the
reported dimensions, not to surveyed container positions.

Harbor and Explore share an interactive 3D scene. A Blender still covers
initial loading. Harbor opens on EVER LOVELY departing Los Angeles on
January 1, 2024 UTC. Use the arrows for three more recorded passages or
**Offshore queue** for the separate 55-ship simulation. The 2021 counts
remain available under Explore → 2D → Port reports.
Drag to orbit, use the wheel to zoom or right-drag to pan. WASD translates,
Q/E descends/ascends and Shift accelerates. On touch, use a two-finger pan
or pinch. Face sun aligns the view with the solar azimuth. The slider changes
local time on the independent October lighting date. SunCalc drives the sky,
directional light, shadows and water highlights at 33.675 N, 118.21 W.
Weather drives light intensity and cloud shapes. The velocity-buffer
blur starts disabled when the device requests reduced motion.

Choose one of eight container ships or three tankers. **At anchor** selects
TARBET SPIRIT. Nearby ships share the same UTC playback time. Position,
heading and speed interpolate between fixes up to five minutes apart;
the window menu jumps across gaps without fabricating a voyage.
Locate in 2D zooms to the current replay position.
`archive.py` extracts `voyages.json` and `fleet.json` from the January AIS
archive. Blender variants include an aft bridge, a split bridge and funnel
(`SPLIT_BRIDGE=1 python model.py`), and a tanker with deck piping.
Names, length, beam and heading come from AIS. Hull paint,
container layout and equipment positions are modeled. The map and ship
cards retain the AIS antenna coordinates. Where a centered hull would
overlap land, the 3D model moves sideways by the smallest whole-metre
offset that clears the quay by 1.5 m (6–12 m for three vessels).

### Port operations

**Run full bay simulation** starts a shared clock for the offshore queue,
transits through Queens Gate and Angels Gate, and nine working quays.
Choose a vessel to follow, ride the bridge or bow, or fly to any of the
296 NOAA berth entries. WASD detaches the camera. The clock defaults to
1×; pause or accelerate without changing the schedule. Reduced-motion
users can press Play. **Short port call** returns to the scrubbed sequence.
Switch to **2D** to follow all 71 simulated positions on the same clock.
Choose a ship on the chart, then **3D** to board. **Replay the 55 harbor
entries** opens a separate noon-by-noon history of this group through
October 4. Markers disappear after recorded entry; no arrival paths are
invented. This is not the total queue size: it excludes subsequent arrivals.

The simulation uses 55 visits spanning noon PDT on September 15, 2021,
including eight tankers. Waiting positions are visit summaries, not
simultaneous fixes. Overlapping swing circles are separated. V102 and V138
lack measured lengths and use 295 m and 230 m respectively. The eight
sailing vessels and eight alongside the other quays are separate simulated
traffic, not reconstructed AIS. The West Basin circuit hands ships to the
Pier T crane sequence every 45 simulation minutes. Lanes, operating times,
vessel assignments and recurring load cycles are not dispatch records.
The simulation is neither a navigation tool nor a live harbor feed.

Choose **Explore → 3D → Port operations**. The 152-second port call loops
from approach through three ship-to-truck transfers and departure. Select
Arrival, Lift, Handoff or Exit to jump in time. Dragging the timeline pauses
the action. Play at 1×, 2× or 4×; reduced-motion users start paused.
Choose **Pier T · West Basin** for a wide view of Terminal Island, its
waterways and bridge connections. The camera menu jumps between seven
locations without changing the clock.
Use the same orbit, pan, zoom and flight controls to explore freely.
**AIS fleet** returns to the previously selected recorded vessel.
The three cranes have separate lock, hoist, traverse, handoff and return
times. The phase readout follows the center crane; trucks clear the same
lane front to back. The simulated schedule is compressed, not a throughput estimate.

In the short call, **Ship · Bridge wing** and **Crane 02 · Operator cab**
travel with the ship and trolley. **Yard tractor · Driver** and **Quayside
crew** also work in the full simulation. Use WASD to release the camera.
The walking rig solves two-link legs from moving ankle targets, keeping
the boots planted during stance. `crew.py` builds an original procedural
face with jaw and facial proportion shape keys, protective glasses and a
radio headset. `crew.js` reuses articulated rigs at nearby workstations,
including the gantries, bridge consoles and tanker decks. These are modeled
people, not human scans or recorded crew movements.

### Inspect the workforce

In Explore 3D, use **View ship’s crew**, **Crew & port workforce**, or
tap a visible worker. Select a ship or quay, then search its roster by name,
trade, department or workstation. Follow the reporting links up to the
master or terminal director and back down to each watch. **Follow at station**
tracks a person on the exterior model. For other active jobs, **Visit modeled
cutaway** shows a representative Blender workroom, not a surveyed interior.
Close the register or press Escape to return. The clock continues while
browsing; use the port playback controls to pause or accelerate it.

`workforce.js` runs local, rule-based agents independent of camera range.
The full bay has nine terminal teams and 71 ship companies. The eleven AIS
views and short call have separate fictional crews. Four-hour watches and
eight-hour shore shifts rotate through three teams. Workers take orders,
run their own rounds and submit reports to supervisors. At Pier T a released
box must reach the interchange and pass tally before a free gantry takes it.
At the other quays, the assigned operator's experience affects move duration.
The vessel routes and Pier T crane choreography remain scheduled. Playback
runs in the browser, not on a persistent dispatch server. No names, histories,
rosters or job events are records of real employees.

Each identity has a repeatable face, build and work outfit. The master wears
four stripes; bridge officers, deck and engineering ratings, catering staff
and terminal workers use separate uniform sets. The synthetic roster uses
approximately 1.5% women at sea and 14% ashore as scenario weights, not
measured demographics for these vessels, employers or the port.

Truck axles turn with vehicle travel. The 600 × 290 m active apron lies
on the Port of Long Beach's Pier T, along the West Basin face between
(-118.244333, 33.751010) and (-118.232878, 33.754372). `pier.py` aligns
the apron to that NOAA edge, checks the entire approach and departure
envelope against land, and triangulates the surrounding chart polygons.
`harbor-structures.json` contains BRIDGE, BUISGL and SILTNK polygon
features extracted by `coast.py`. Bridge approaches, unreported heights,
yard rows, auxiliary buildings and crane locations are modeled.

This is a compressed simulation of a container terminal, not a live feed,
surveyed port layout or replay of a named ship. The Blender carrier is
295 m long. Hoists, vehicles, yard movements and pedestrian routes use the
simulation clock, independent of the weather and solar controls.
Run `TERMINAL=1 python model.py` with Shapely 2.1+ and the Blender dependencies listed
below to regenerate `terminal.blend` and `public/terminal.glb`. Run
`python graphics/surfaces.py` with NumPy and Pillow from the project
root to regenerate the apron, paint, corrugated panel, twill and skin maps.
`public/quay-probe.webp` is a fixed panorama captured on the modeled apron
for view-dependent lens reflections. The
movable boxes use positions derived from the carrier's seeded stack layout.

### Real-time ocean

The live ocean follows the [spectral ocean skill](https://github.com/scottstts/Threejs-Awesome-Graphics-Agent-Skills/tree/9384ecd3073733427b21748eb07d10b288142392/skills/threejs-spectral-ocean).
`graphics/ocean-spectrum-check.mjs` adapts Scott Sun's MIT-licensed
JONSWAP generator and CPU reference for repeatable browser use. WebGPU
computes three 128 x 128 inverse FFTs over 147, 27 and 5.3 metre patches,
with separate wavelength bands. WebGL2 uses 64 x 64 CPU transforms.
The Blender grid follows the camera while the wave phases stay in world
coordinates. Wind controls wave energy and direction; rain adds fine
roughness. The fixed 18 km fetch and 1.5–18 m/s simulation wind range
model local wind waves, not measured swell or a forecast of harbor conditions.

Run `node graphics/ocean-spectrum-check.mjs --self-test` for spectral checks.
`node --test spectrum.test.js` compares WebGPU height, compression and both
slopes against the CPU reference at two wind speeds using a software adapter.
See `graphics/LICENSE` for the license.

### Weather

Use the cloud-and-sun icon immediately left of sound to configure 3D
weather. Escape, another click on the icon or clicking outside dismisses
the panel. Explore starts with an offline marine cloud preset. Choose Current for
Open-Meteo's model-based current conditions (15-minute refresh, local sun
time locked to the reading), or Historical for hourly reanalysis on the
October 2021 date selected in Port reports. These modes send the fixed bay
coordinates, not your device location. The app explicitly switches back to
Marine if a reading is unavailable, invalid or stale. Clear, Sea fog and
Rain are also simulated presets. The historical mode estimates visibility
from precipitation. Millimetres refer to the API reporting interval, not a
rainfall rate. Wind is reported as direction from, clockwise from north.
Weather data: [Open-Meteo](https://open-meteo.com/) under CC BY 4.0.
The free API is for noncommercial use; review service terms before deployment.

The local WebGPU/TSL shader adapts the bounded march, layered density,
light extinction and surface response guidance from
[Threejs Awesome Graphics Agent Skills](https://github.com/scottstts/Threejs-Awesome-Graphics-Agent-Skills/tree/9384ecd3073733427b21748eb07d10b288142392/skills/threejs-volumetric-clouds).
`graphics/march-plan.mjs` is the original MIT-licensed planner (see
`graphics/LICENSE`). `node --test weather.test.js` checks the 24-step,
12 km plan. Cloud base, thickness, extinction and shading respond to cover
and precipitation in both 3D views. Rebuild the density texture using `python graphics/volume.py`
with NumPy. The weather feed does not locate or reconstruct individual clouds.

The speaker toggles a local 79-second Venice Beach wave recording, not a
recording of the 2021 queue: stomachache, Freesound 157881 (CC0), via
https://github.com/fspecii/focus-ambient-sounds/tree/950ffa20917d8220927006351b7716e494e50284
converted to MP3 with short fades.

## Voyage lab

Open **Explore → 2D → Voyage lab**, jump there from Port operations or choose
OOCL POLAND in Explore 3D and select **Replay departure**. The five studies
share a Cesium camera and a UTC replay cursor. The separate WebGPU terminal
retains its own simulation clock; it is not the observed departure.

- **Beneath the keel**: select Underwater to view the measured or scenario
  cell beneath the reference point. Drag the profile or choose the shallowest
  of 301 time samples. The colored profile shows the later grid depth vs.
  time, not distance. The orange line is the selected draft minus tide.
  Static gap = depth below MLLW + predicted tide above MLLW − draft.
  This is a single point, not the swept footprint or a safe passage window.
- **Replay departure**: 28 AIS reports, Jan 1 2024 01:05:29–01:36:58 UTC.
  Select Play for 30× playback, or use the scrubber. Position and speed
  interpolate between fixes up to 180 seconds apart. Course follows track
  segments, not reported heading. Nearby white dots use the same clock.
  The Blender carrier uses the reported dimensions, not a hull survey.
  `REPLAY=1 python model.py` rebuilds the draft-adjustable replay GLB.
- **Seabed change**: swipe between epochs, or select Show change. Draw a
  polygon on the north-up inset. The estimate sums depth change × 2,500 m²
  for paired cell centers inside the outline. No polygon selects the whole
  inset. Separate deeper/shallower totals are not a cause attribution or a
  significance test. Missing cells are excluded, never zero-filled.
- **Channel traffic**: select a route position and compare two UTC hours
  in a 600 m radius. Counts are distinct identifiers, speed bins count
  fixes, and slow minutes sum only consecutive in-area fixes under 0.5 kn
  at most three minutes apart. No interpolation across hour boundaries.
- **What if?**: compare two draft and tide combinations at one position.
  Copy a second reported draft or adjust manually. Changes do not modify
  the original observations. Export the current study as standalone HTML
  with the map, profile and assumptions. Open it to print or save as PDF.

**Data boundary:** the included A/B depths are mathematical scenarios,
not surveys. Use **CSV template** and provide one file with
`date,datum,lon,lat,depth_m,uncertainty_m`. Retain only measured cells,
one row per date per center. Supply exactly two ISO dates, `MLLW`, WGS84
decimal degrees and nonnegative depth and uncertainty in metres. Grid origin
is −118.22°, 33.75°; local X = 92,650 × Δlongitude, Y = 110,920 × Δlatitude.
Cell centers are 25 + 50n metres on both axes; coordinate tolerance 0.5 m.
Resample surveys and transform vertical datums before importing. The
later grid drives the profile and point gap; gaps show Unknown. Inputs
stay local. The displayed uncertainty is the supplied depth uncertainty,
not the total uncertainty of the clearance calculation.

Run `node tides.js` to rebuild six-minute harmonic predictions for Jan 1
UTC from 37 public-domain NOAA Los Angeles Outer Harbor station 9410660
constituents via the Neaps tide database and predictor, using MSL minus
MLLW as the offset. Station predictions are not observed water levels or
a spatial tide model. No squat, vessel motion or safety margins are included.
Not for navigation.

**World bathymetry** streams Cesium ion terrain asset 2426648 with 5 m
contours. Enable it at deployment as described below. No LAS upload is needed for terrain. The terrain
is regional context only: its heights are not used as MLLW soundings. Turn
it off for the local cell cutaway. The local scene uses zero as its MLLW
display reference, not an ellipsoid-to-chart-datum transformation.

## Optional Cesium ion streaming

See `ION-SETUP.txt`. Use a single restricted public `assets:read` token
for the uploaded LAS asset and four Asset Depot IDs: 1 (World Terrain),
3830182 (Google Maps Satellite), 2275207 (Google Photorealistic 3D Tiles)
and 2426648 (World Bathymetry). Restrict it to the Pages site and assets.
Set the repository Actions secret `CESIUM_ION_PUBLIC_TOKEN` and optional
variable `CESIUM_AIS_ASSET_ID`. Choose **Settings → Pages → GitHub Actions**
and run **Publish Port of LA**. The deployment step writes only the build
artifact, never the source tree. A prebuilt branch does not receive secrets.
The resulting browser token is public. Never use private or write credentials;
static hosting cannot conceal a client-side token. There is no visitor form.

**Port operations → Port imagery** streams real 3D imagery where available.
It replaces the simulation while open so captured ships and cranes are not
drawn twice. Imagery is not live and may differ from the chart or AIS date.

Explore samples World Terrain at level 10 on a 150 m grid across a 24 km
window centered on the initial ship. The inland mask excludes the port,
open water and shoreline cells using GSHHG and a geographic buffer.
Only the background ranges are replaced. The terminal and ocean remain
Blender and WebGPU geometry. These ellipsoid heights are visual context,
not survey data. Without terrain access the Blender ranges remain.

1. In https://ion.cesium.com/ upload `san-pedro-ais-2024-01-01.las`
   as a point cloud, tile to 3D Tiles, and keep the source RGB colors.
   The embedded projection is WGS 84 / UTM zone 11N (EPSG:32611), metres.
   Use ellipsoid height, not geoid correction. Check placement at San Pedro Bay.
2. Set `CESIUM_AIS_ASSET_ID` to the numeric ion asset ID and redeploy.
3. Under Explore → 2D select Jan 2024 · AIS tracks → Extrude data → Stream all-day ion cloud.
   This optional, static context layer is independent of the hourly timeline
   and filters. Turn it off for a single hour. The app does not upload data.

The LAS contains 53,643 real AIS position reports, not bathymetry or lidar.
Z is a constant 0 m display reference, not a height measurement. RGB encodes
speed below 0.5 knots (blue) vs. at least 0.5 (orange). LAS intensity stores
tenths of a knot, GPS time uses adjusted standard GPS seconds. Tiling may
omit attributes and coincident points. Retain the JSON for time analysis.
Rebuild with `pip install laspy==2.7.0 pyproj numpy` and `python export_ion.py`.

## Interactive bay

Select a historical dataset in 2D and use **Extrude data** to inspect
height columns on the globe. Drag to pan, wheel to zoom,
and Ctrl-drag in 3D to orbit. Select individual points or columns for details.
The height slider changes the visual scale, never the recorded measurements.
The offline chart needs no token. Google Maps Satellite streams via ion
in 2D when configured. Its imagery is independent of the historical date.
The satellite layer turns off in 3D and cannot be exported in briefings.

- October 2021 port reports are daily container ship counts, not positions.
- October hourly AIS covers 96 hours of derived cargo and tanker counts in
  a study zone. The wider fix count includes positions outside that zone.
- September 2021 visits accumulate by first slowdown date. Filter by type
  and minimum wait. Columns show the final estimated time to entry in days,
  even if the entry fell after the selected date. Missing locations are not
  plotted and export as null geometry. The line is a representative approach.
- January 1, 2024 tracks show one UTC hour at a time. Height is last observed
  speed in knots. The speed filter retains the whole hour of points for
  matching vessels. GeoJSON exports the filtered observations, not the lines.

## Artwork

Open `harbor.blend` in Blender 4.3. The ship, cranes, distant vessels,
mountains, ocean and procedural sky are editable in Blender.
The world texture is packed. The web app uses a
Cycles loading image and a separate orbitable GLB export
of the same vessel. Three.js selects WebGPU when available, otherwise WebGL2.
CesiumJS renders the geographic view separately.

To regenerate the original artwork (overwrites the scene, GLB and WebP), use
Python 3.11 with `pip install bpy==4.3.0 "numpy<2" pillow` and run
`SAVE=1 WIDTH=2304 SAMPLES=14 python model.py` from this directory.
Then run `python export_scene.py` to rebuild `public/port.glb` with the
variable-density ocean grid and generate the fine ripple map.

## Records and shoreline

Data & sources in the app links each daily report and explains the estimates.
Run `python archive.py` to regenerate the bundled extracts from pinned public
sources listed in the script. September data: Plotlay (CC BY 4.0), AIS from
USCG Navigation Center, BOEM, NOAA Office for Coastal Management; breakwaters
© OpenStreetMap contributors (ODbL). October hourly statistics: Adwaith Pajith's
Marine Cadastre analysis. January tracks: sadiqali1212's LA/Long Beach AIS
extract, grouped by UTC hour with numeric IDs and separate cargo profiles.

No October 2021 individual tracks are bundled. Select Explore → 2D → Port reports → AIS to import Marine Cadastre
CSV files with MMSI, BaseDateTime (UTC), LAT, LON and SOG (knots). Use a
small San Pedro Bay extract. To cover four Pacific days include October
18 through October 22, 2021 UTC. The last seven hours of October 21 local
time occur on October 22 UTC. The track summary is not a queue estimate.

`public/shore.json` is a regional extract of GSHHG (Wessel and Smith,
https://www.soest.hawaii.edu/pwessel/gshhg/), distributed under LGPL.
Within Los Angeles and Long Beach harbors, `coast.py` replaces that coarse
outline with NOAA ENC 1:12,000 land polygons (LNDARE, cells US5LGBCC,
CD, CE, DC, DD and DE, [pinned chart mirror](https://github.com/liuzhenyu-0803/navscene/tree/71d595806e59ad0be61086a9227e48913c8dc5ba/data/US)).
The same extract provides the berth directory (`berths.json`) and
`harbor-details.json` shoreline constructions, pontoons, moorings, piles,
dry dock, lateral buoys and beacons. Their 3D profiles are modeled.
These generalized chart outlines postdate the AIS fixes. Icons mark AIS
reference points, not surveyed hull footprints. Not for navigation.
Rebuild with `pip install basemap==1.4.1 basemap-data-hires==2.0.0 fiona shapely`
in a Python 3.11 environment and `python coast.py`.
