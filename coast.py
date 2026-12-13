"""Export a small WGS84 shoreline extract from GSHHG via Basemap."""
import json
from mpl_toolkits.basemap import Basemap

region = Basemap(llcrnrlon=-120, llcrnrlat=32, urcrnrlon=-116, urcrnrlat=35, resolution="f")
with open("public/shore.json", "w") as f:
    json.dump([p.get_coords().round(5).tolist() for p in region.landpolygons], f, separators=(',', ':'))
