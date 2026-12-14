"""Build Pier T and its connecting waterways in the same tangent plane as flight.js."""
import json
import math
from pathlib import Path

import numpy as np
import shapely as geo


def build_coast(verts, faces, slots, finish, beam):
    west = np.array([-118.244333, 33.751010])
    east = np.array([-118.232878, 33.754372])
    origin = (west+east)/2
    metres = np.array([92650,110920])
    along = (east-west)*metres
    along /= np.linalg.norm(along)
    inland = np.array([-along[1],along[0]])

    def local(ring):
        return geo.Polygon(((np.array(ring)-origin)*metres) @ np.array([along,inland]).T).buffer(0)

    rings = json.loads(Path('public/shore.json').read_text())
    land = geo.union_all([local(r) for r in rings]).intersection(geo.box(-11500,-11500,11500,11500))
    apron = geo.box(-300,0,300,290)
    if not land.buffer(.01).covers(apron) or land.intersects(geo.box(-446,-140,516,-1)):
        raise ValueError('Pier T apron or swept hull conflicts with the chart')

    def surface(area, bottom, top, color, side):
        for polygon in geo.get_parts(area):
            if polygon.geom_type != 'Polygon':
                continue
            for triangle in geo.constrained_delaunay_triangles(polygon).geoms:
                start = len(verts)
                verts.extend((x,y,top) for x,y in geo.orient_polygons(triangle).exterior.coords[:-1])
                faces.append((start,start+1,start+2))
                slots.append(color)
            for ring in geo.get_rings(geo.orient_polygons(polygon)):
                for a,b in zip(ring.coords,ring.coords[1:]):
                    start = len(verts)
                    verts.extend([(*a,bottom),(*b,bottom),(*b,top),(*a,top)])
                    faces.append((start,start+1,start+2,start+3))
                    slots.append(side)

    surround = land.difference(apron)
    surface(surround,-8,2.9,'777773','595954')
    shore = finish('Shore')
    shore['longitude'],shore['latitude'] = map(float, origin)
    shore['yaw'] = math.atan2(along[1],along[0])
    offsets = {}
    for ship in json.loads(Path('public/fleet.json').read_text()):
        center = ([ship['lon'],ship['lat']]-origin)*metres
        angle = math.radians(ship['heading'])
        axis = np.array([math.sin(angle),math.cos(angle)])
        port = np.array([-axis[1],axis[0]])
        # An AIS antenna is not a hull centroid. Fit the full envelope sideways only.
        for shift in range(1+int(ship['beam']/2)):
            for distance in (shift,-shift):
                hull = geo.Polygon([(center+axis*x*ship['length']/2+port*(distance+y*ship['beam']/2))
                                    @ np.array([along,inland]).T for x,y in [(-1,-1),(1,-1),(1,1),(-1,1)]])
                if land.distance(hull)>1.5:
                    offsets[str(ship['id'])] = distance
                    break
            else:
                continue
            break
        else:
            raise ValueError(f"Cannot place hull of {ship['name']} at reported heading")
    shore['portOffsets'] = offsets

    # Long, straight container quay faces from the same ENC coastline.
    terminals = {
        (-118.252521,33.73058):'Pier 400 · 402',
        (-118.252433,33.733521):'Pier 300 · 303',
        (-118.277249,33.756405):'West Basin · 100',
        (-118.279924,33.76836):'West Basin · 128',
        (-118.206472,33.74503):'Pier G · 213',
        (-118.213833,33.757541):'Middle Harbor · 26',
        (-118.194562,33.736559):'Pier J · 268',
        (-118.20792,33.741119):'Pier G · 205',
    }
    quays = {}
    aprons = []
    for ring in rings:
        for a,b in zip(ring,ring[1:]):
            name = terminals.get(tuple(a))
            if not name:
                continue
            center = ((np.array(a)+b)*.5-origin)*metres
            axis = (np.array(b)-a)*metres
            axis /= np.linalg.norm(axis)
            normal = np.array([-axis[1],axis[0]])
            def xy(x,y):
                return (center+x*axis+y*normal) @ np.array([along,inland]).T
            if not land.contains(geo.Point(xy(0,10))):
                axis,normal = -axis,-normal
            pad = geo.Polygon([xy(x,y) for x,y in [(-180,0),(180,0),(180,154),(-180,154)]])
            water = geo.Polygon([xy(x,y) for x,y in [(-151,-1),(151,-1),(151,-46),(-151,-46)]])
            if not land.buffer(.01).covers(pad) or land.intersects(water):
                raise ValueError(f'Invalid terminal envelope at {name}')
            aprons.append(pad)
            x,y = xy(0,0)
            quays[name] = [float(x),float(-y),math.atan2(axis[1],axis[0])-shore['yaw']]
    if len(quays)!=len(terminals):
        raise ValueError('Missing charted terminal edge')
    shore['quays'] = quays

    buildings = []
    for kind,name,height,ring in json.loads(Path('harbor-structures.json').read_text()):
        shape = local(ring)
        if shape.distance(geo.Point(0,0))>6500:
            continue
        if kind!='BRIDGE':
            shape = shape.intersection(surround)
            if shape.area>8:
                surface(shape,2.85,2.9+(height or 10),'aba9a3','878986')
                buildings.append(shape)
            continue
        clearance = height or (1.8 if name=='Henry Ford Avenue Bridge' else 9)
        deck = clearance+2.5
        surface(shape,clearance,deck,'66696b','a2a4a2')
        if name not in ('Long Beach International Gateway Bridge','Commodore Schuyler F. Heim Bridge'):
            continue
        corners = np.array(shape.minimum_rotated_rectangle.exterior.coords[:4])
        a,b,c,d = corners
        if np.linalg.norm(a-b)>np.linalg.norm(b-c):
            a,b,c,d = b,c,d,a
        start,end = (a+b)/2,(c+d)/2
        direction = (end-start)/np.linalg.norm(end-start)
        normal = np.array([-direction[1],direction[0]])
        # Chart polygons stop at the banks. Continue the deck onto land.
        for point,sign in [(start,-1),(end,1)]:
            limit = point+sign*direction*deck*9
            for side in range(-3,4):
                offset = normal*side*3
                beam((*(point+offset),deck-1.5),(*(limit+offset),3.5),1.55,'7a7c7b')
            for t in np.arange(0,1,.15):
                xy = point+(limit-point)*t
                beam((*xy,-3),(*xy,deck-2-t*(deck-5)),2.5,'989993')
            if clearance>60:
                beam((*point,-4),(*point,156),4,'b8b8ae')
                for i in range(1,12):
                    for side in (-1,1):
                        anchor = point+direction*side*i*9
                        beam((*point,110+i*4),(*anchor,deck),.22,'dedcd1')
    finish('Facilities')
    for kind,geometry,category,colors,coords in json.loads(Path('harbor-details.json').read_text()):
        def project(points):
            return ((np.array(points)-origin)*metres) @ np.array([along,inland]).T
        if geometry=='Point':
            x,y = project(coords)
            if abs(x)>11000 or abs(y)>11000:
                continue
            if kind in ('BOYLAT','BCNLAT'):
                color = 'be3826' if '3' in (colors or []) else '28845d'
                beam((x,y,-1),(x,y,1.2),1.05,color)
                beam((x,y,1),(x,y,4),.28,color)
                beam((x,y,4),(x,y,4.5),.44,'e0e0ce')
            else:
                size = 2 if kind=='MORFAC' else .45
                beam((x,y,-3),(x,y,3.5),size,'5c5652')
                beam((x,y,3.5),(x,y,3.8),size,'dbd0b7')
        elif geometry=='LineString':
            points = geo.LineString(project(coords)).simplify(.6).coords
            level = 1 if kind=='PONTON' else 2.55
            for a,b in zip(np.array(points),np.array(points)[1:]):
                if np.linalg.norm(b-a)<.1 or max(abs(a))>11000:
                    continue
                if min(a[1],b[1])<2 and max(a[1],b[1])>-2 and abs(a[0])<600:
                    continue
                beam((*a,level-1),(*b,level-1),1,'817d75')
        elif geometry=='Polygon':
            area = local(coords[0]).difference(land)
            surface(area,-2,1 if kind=='PONTON' else 2.6,'85837d','5d5b55')
    finish('Waterfront')
    usable = surround.difference(geo.union_all(buildings+aprons))
    geo.prepare(usable)
    return lambda x,y,w,d: usable.covers(geo.box(x-w/2,y-d/2,x+w/2,y+d/2))
