"""Rebuild AIS extracts with selected public cargo names and no MMSI numbers."""
import csv
import io
import json
import os
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.request import urlopen

out = Path("public")
local = os.getenv('AIS_CSV')

def fetch(path):
    if local:
        return Path(local if path.endswith('la_long_beach_data.csv') else out / Path(path).name).read_bytes()
    with urlopen("https://raw.githubusercontent.com/" + path, timeout=60) as response:
        return response.read()

def rows(path):
    return csv.DictReader(io.StringIO(fetch(path).decode("utf-8-sig")))

visits = "cjmuldoon/plotlay-la-ship-queue/332a7de9dae0e7e187b8900ffdc7a84e46204d21/data/"
for name in ("ships.csv", "way-in.geojson"):
    (out / name).write_bytes(fetch(visits + name))

hours = []
start = datetime(2021, 10, 18, 7)
for row in [] if local else rows("adwaithpajith/Port-Congestion-Forecasting/b6a368ba0478001a46f583371e486b408979ba9b/data/congestion_features.csv"):
    hour = datetime.fromisoformat(row["hour"])
    if start <= hour < start + timedelta(days=4):
        assert hour == start + timedelta(hours=len(hours)) and row["data_gap"] == "False"
        hours.append([int(row["queue_length"]), int(row["total_pings"])])
if not local:
    assert len(hours) == 96 and sum(h[1] for h in hours) == 194320
    (out / "october.json").write_text(json.dumps(hours))

vessels = {}
fleet = {}
tracks = {}
fixes = [[] for _ in range(24)]
for row in rows("sadiqali1212/Los-Angles-and-LongBeach-PortCongestion-Analysis/94bc598919ef20b3483ece873330da46684e7ae2/la_long_beach_data.csv"):
    dt = datetime.fromisoformat(row["BaseDateTime"]).replace(tzinfo=timezone.utc)
    assert dt.date().isoformat() == "2024-01-01"
    key = vessels.setdefault(row["MMSI"], len(vessels)+1)
    if key in (34,40,100,107,31,23,6,35,24,29,102):
        tracks.setdefault(key,[]).append([int(dt.timestamp()),float(row["LON"]),float(row["LAT"]),
                                         float(row["SOG"]),int(float(row["Heading"])),int(float(row["Status"]))])
        if key not in fleet or int(dt.timestamp()) < fleet[key]["time"]:
            fleet[key] = dict(id=key, name=row["VesselName"], time=int(dt.timestamp()),
                              lat=float(row["LAT"]), lon=float(row["LON"]), speed=float(row["SOG"]),
                              heading=float(row["Heading"]), length=float(row["Length"]),
                              beam=float(row["Width"]), draft=float(row["Draft"]),tanker=int(float(row["VesselType"]))==80)
    fixes[dt.hour].append([key, int(dt.timestamp()), float(row["LON"]), float(row["LAT"]), float(row["SOG"])])
assert len(vessels) == 149 and sum(map(len, fixes)) == 53643
(out / "january.json").write_text(json.dumps(fixes, separators=(",", ":")))
for ship in fleet.values():
    points = [p for hour in fixes for p in hour if p[0] == ship["id"]]
    ship["reports"] = len(points)
    ship["peak"] = max(p[4] for p in points)
    assert ship["time"] < 1704067500 and 0 <= ship["heading"] < 360
(out / "fleet.json").write_text(json.dumps(sorted(fleet.values(), key=lambda v: -v["length"]), indent=2))
(out / "voyages.json").write_text(json.dumps({k:sorted(v) for k,v in tracks.items()},separators=(',',':')))
