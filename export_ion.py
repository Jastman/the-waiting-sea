"""Georeferenced AIS samples for ion's LAS point-cloud tiler (not lidar)."""
import json
from pathlib import Path

import laspy
import numpy as np
from pyproj import CRS, Transformer

rows = np.asarray([r for hour in json.loads(Path("public/january.json").read_text()) for r in hour])
_, seconds, lon, lat, speed = rows.T
crs = CRS.from_epsg(32611)
east, north = Transformer.from_crs(4326, crs, always_xy=True).transform(lon, lat)
header = laspy.LasHeader(point_format=3, version="1.2")
header.add_crs(crs)
header.offsets = [east.min(), north.min(), 0]
header.scales = [.01, .01, .01]
header.global_encoding.gps_time_type = laspy.header.GpsTimeType.STANDARD
cloud = laspy.LasData(header)
cloud.x, cloud.y, cloud.z = east, north, np.zeros_like(east)
# LAS adjusted standard GPS seconds; GPS was 18 seconds ahead of UTC in 2024.
cloud.gps_time = seconds - 315964800 + 18 - 1e9
cloud.intensity = np.rint(speed*10).astype(np.uint16)
rgb = np.where((speed < .5)[:,None], [166,219,220], [255,172,104])
cloud.red, cloud.green, cloud.blue = (rgb * 257).T
cloud.return_number = cloud.number_of_returns = np.ones(len(rows), dtype=np.uint8)
target = "san-pedro-ais-2024-01-01.las"
cloud.write(target)
check = laspy.read(target)
assert check.header.parse_crs() == crs and len(check.points) == 53643
assert np.max(np.abs(check.x-east)) < .006 and np.max(np.abs(check.y-north)) < .006
assert np.all(check.gps_time == cloud.gps_time) and np.all(check.intensity == cloud.intensity)
