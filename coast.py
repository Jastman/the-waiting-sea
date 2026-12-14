"""GSHHG regional coast with NOAA ENC harbor land, in WGS84."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.request import urlretrieve

import fiona
from mpl_toolkits.basemap import Basemap
from shapely import Polygon, union_all
from shapely.geometry import shape

region = Basemap(llcrnrlon=-120, llcrnrlat=32, urcrnrlon=-116, urcrnrlat=35, resolution="f")
regional = union_all([Polygon(p.get_coords()).buffer(0) for p in region.landpolygons])
source = "https://raw.githubusercontent.com/liuzhenyu-0803/navscene/71d595806e59ad0be61086a9227e48913c8dc5ba/data/US"
coverage, land = [], []
with TemporaryDirectory() as tmp:
    for suffix in ("CC","CD","CE","DC","DD","DE"):
        name = "US5LGB" + suffix
        path = Path(tmp) / (name + ".000")
        urlretrieve(f"{source}/{name}/{name}.000", path)
        for layer, target in [("M_COVR",coverage), ("LNDARE",land)]:
            with fiona.open(path, layer=layer) as features:
                for feature in features:
                    if feature.geometry.type == "Polygon" and feature.properties.get("CATCOV",1)==1:
                        target.append(shape(feature.geometry).buffer(0))

coast = regional.difference(union_all(coverage)).union(union_all(land)).simplify(.000009)
with open("public/shore.json", "w") as f:
    json.dump([[[round(x,6),round(y,6)] for x,y in p.exterior.coords]
               for p in coast.geoms if p.area>1e-9], f, separators=(',', ':'))
