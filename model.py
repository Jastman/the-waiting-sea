"""Build the editorial seascape and reusable, metre-scale vessel in Blender 4.3."""
import math
import os
import random
from math import sin, cos, pi

import bpy
import numpy as np
from mathutils import Vector
from PIL import Image

random.seed(41)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = int(os.getenv('SAMPLES', '5'))
scene.cycles.max_bounces = 3
scene.cycles.use_denoising = True
scene.render.resolution_x = int(os.getenv('WIDTH', '1200'))
scene.render.resolution_y = int(scene.render.resolution_x * .625)
scene.render.resolution_percentage = 100
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
scene.render.image_settings.file_format = 'PNG'
scene.render.filepath = os.path.abspath('preview.png')

verts, faces, slots, paints = [], [], [], {}

def paint(hexcode):
    if hexcode not in paints:
        m = bpy.data.materials.new(hexcode)
        m.use_nodes = True
        rgba = tuple((v/255)**2.2 for v in bytes.fromhex(hexcode)) + (1,)
        m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = rgba
        paints[hexcode] = m
    return paints[hexcode]

def face(points, color):
    faces.append(tuple(range(len(verts), len(verts)+len(points))))
    verts.extend(points)
    slots.append(color)

def finish(name):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    materials = list(dict.fromkeys(slots))
    for c in materials:
        mesh.materials.append(paint(c))
    mesh.polygons.foreach_set("material_index", [materials.index(c) for c in slots])
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    if os.getenv('TERMINAL') and name != 'Container carrier • 295 m':
        colors = mesh.color_attributes.new(name='Color', type='BYTE_COLOR', domain='CORNER')
        rgb = {c: [v/255 for v in bytes.fromhex(c)] + [1] for c in materials}
        colors.data.foreach_set('color_srgb', [v for c, polygon in zip(slots, faces)
                                               for _ in polygon for v in rgb[c]])
        mesh.materials.clear()
    verts.clear()
    faces.clear()
    slots.clear()
    return obj

def prism(a, b, c):
    face(a[::-1], c)
    face(b, c)
    for i in range(len(a)):
        face([a[i-1], a[i], b[i], b[i-1]], c)

def box(x, y, z, w, d, h, c):
    def ring(e):
        return [(x+i*w/2, y+j*d/2, e) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]]
    prism(ring(z-h/2), ring(z+h/2), c)

def beam(a, b, r, c):
    axis = (Vector(b)-Vector(a)).normalized()
    u = axis.orthogonal().normalized()*r
    v = axis.cross(u)
    prism(*[[Vector(p) + i*u+j*v for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]] for p in (a,b)], c)

white, dark, rust, yellow = 'ebe6cf','14212c','b23e20','ffb248'
# Flared bow, flat midbody and transom. Waterline is local z=0.
def hull(z):
    return [(x, side*y, z) for side in (-1,1) for x,y in
            [(-145,14),(-139,19),(-114,21),(80,21),(108,20),(123,17),
             (135,12),(143,6),(145+z*.35,.35)][:: -side]]

if os.getenv('REPLAY'):
    def section(z, width, length):
        return [(x*length,y*width,z) for x,y,_ in hull(z)]
    prism(section(-13.1,.71,.89),section(-10,.94,.97),rust)
    prism(section(-10,.94,.97),section(-6,1,1),rust)
for low, high, c in [(-6,2.2,rust),(2.2,2.6,'da693a'),(2.6,15,dark),(15,15.4,'a2a096')]:
    prism(hull(low),hull(high),c)
for i in range(-130,120,7):
    for s in [-1,1]:
        box(i,s*20.8,16,.09,.09,1.4,white)
        box(i,s*20.8,16.6,7,.06,.06,white)
for s in [-1,1]:
    for i in range(8):
        box(99+i*1.2,s*20.11,13,.85,.14,.5,'07090c')
    for x in [70,0,-70]:
        for h in range(6):
            box(x,21.03*s,3+h*.45,.55,.07,.14,white)
    box(130,s*12,16.8,3,1,2.8,dark)
    beam((129,s*12,18),(141,0,18),.2,rust)
for x in [-141,138]:
    box(x,0,23,.45,.45,16,white)
    box(x,0,28,.35,8,.22,white)
    for s in [-1,1]:
        beam((x,0,28),(x-4,9*s,16),.06,dark)

colors = ['c64e2e','96301d','ec7032','2a5966','163348','567789','b8b7a2','793e2f','236660','cdac72']
transfer_bays = []
split = os.getenv('SPLIT_BRIDGE')
for bay in range(20):
    x = -132+bay*12.6
    if bay in ((2,3,13,14) if split else (3,4)):
        continue
    count = random.choice([5,6,6,7]) if bay < 18 else 21-bay
    for row in range(16):
        y = (row-7.5)*2.48
        if abs(x)>115 and abs(y)>16:
            continue
        height = count-random.choice([0,0,0,1])
        if bay in (6,10,14) and row == 13:
            transfer_bays.append((x,y,16.87+(height-1)*2.79+1.4))
        for layer in range(height):
            z = 16.87+layer*2.79
            c = random.choice(colors)
            box(x,y,z,12.28,2.39,2.7,c)
            if row in (0,15):
                for dx in range(-5,6):
                    box(x+dx,y+math.copysign(1.21,y),z,.1,.08,2.52,c)
            if bay>=17 or layer>=count-2:
                for dy in [-.94,.94]:
                    box(x+6.17,y+dy,z,.07,.08,2.45,'78726a')
            if layer==height-1:
                for dy in [-.8,0,.8]:
                    box(x,y+dy,z+1.36,12.1,.1,.06,c)

bridge_start = len(verts)
box(-88,0,28,13,26,26,white)
for i in range(7):
    z = 21+i*3.3
    box(-88,0,z,14,28,.45,white)
    for s in [-1,1]:
        for j in range(5):
            box(-93+2.5*j,s*13.05,z+1.6,.9,.1,1,dark)
        if i<4:
            box(-88,s*14.6,z,10,1,.4,rust)
box(-84,0,42,9,41,3.5,white)
box(-84,0,42.5,9.15,41.2,1.35,dark)
box(-84,0,44,10,42,.7,white)
for i in range(23):
    box(-79.39,i*1.8-19.8,42.5,.18,.13,1.5,white)
funnel_start = len(verts)
box(-96,0,43,6,9,10,rust)
box(-96,0,48,6,9,3,dark)
for x in [-95,-97]:
    for y in [-3,0,3]:
        box(x,y,50,1.2,1.5,2,dark)
antenna_start = len(verts)
for i in range(13):
    y = (i-6)*2.8
    box(-84,y,46,.15,.15,random.uniform(4,10),white)
box(-84,0,51,.6,.6,15,white)
for z in (49,53,56):
    box(-84,0,z,.4,9,.35,white)
for s in [-1,1]:
    beam((-84,0,57),(-84,s*17,44),.05,dark)
    box(-91,15*s,31,7,3,2.5,'ff541c')
if split:
    for i in range(bridge_start,len(verts)):
        if not funnel_start<=i<antenna_start:
            x,y,z = verts[i]
            verts[i] = (x+126,y,z)
    box(-96,0,25,13,16,20,white)
    for z in (19,23,27,31,35):
        box(-96,0,z,14,17,.42,white)
    for side in (-1,1):
        for i in range(8):
            box(-101+i*1.45,side*8.1,32.5,.82,.1,.75,dark)
ship = finish('Container carrier • 295 m')
if split:
    bpy.ops.export_scene.gltf(filepath=os.path.abspath('public/twin-island.glb'),export_texcoords=False)
    raise SystemExit
if os.getenv('REPLAY'):
    ship.scale = (366/295,48/42,1)
    ship.rotation_euler.z = -pi/2
    bpy.ops.export_scene.gltf(filepath=os.path.abspath('public/replay.glb'),export_texcoords=False)
    raise SystemExit
if os.getenv('TERMINAL'):
    bpy.data.objects.remove(ship, do_unlink=True)
    from terminal import build
    build(box, beam, finish, colors, transfer_bays, verts, faces, slots)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath('terminal.blend'))
    bpy.ops.export_scene.gltf(filepath=os.path.abspath('public/terminal.glb'),
                              export_materials='NONE', export_vertex_color='ACTIVE', export_extras=True)
    raise SystemExit
ship.select_set(True)
bpy.ops.export_scene.gltf(filepath=os.path.abspath('public/carrier.glb'),use_selection=True,
                          export_texcoords=False,export_cameras=False)
ship.location = (42,0,0)
ship.rotation_euler.z = -.94

# Haze is baked into the distant silhouettes rather than a costly volume.
def emissive(code, energy):
    m = paint(code)
    bs = m.node_tree.nodes['Principled BSDF']
    bs.inputs['Emission Color'].default_value = bs.inputs['Base Color'].default_value
    bs.inputs['Emission Strength'].default_value = energy

for depth, c, luminous in [(4700,'e4aa81',1.3),(3300,'b38772',1.1),(2350,'92736b',.9)]:
    emissive(c,luminous)
    prev = None
    for i in range(-350,351):
        x = i*12
        z = depth*(.018+.009*sin(i*.034+depth)+.004*cos(i*.128)+.002*sin(.38*i)+random.uniform(-.001,.001))
        if prev:
            face([(x-12,depth,-10),(x,depth,-10),(x,depth,z),prev],c)
        prev=(x,depth,z)
finish('Coastal ranges')
c='745d56'
emissive(c,.75)
for i in range(-42,43):
    box(i*32,1800,4,32,45,random.uniform(10,34),c)
for x in [-990,-912,-821,-730,-401,-289,-196,416,502,581,713,837,944,1025]:
    h=random.uniform(65,92)
    for s in (-1,1):
        beam((x+20*s,1750,0),(x+9*s,1750,h*.59),2,c)
        beam((x+9*s,1750,h*.59),(x,1750,h),1.6,c)
    box(x+19,1750,h*.59,124,7,4,c)
    for d in (-42,44,78):
        beam((x,1750,h),(x+d,1750,h*.59),.55,c)
    box(x-24,1750,h*.64,29,8,7,c)
finish('Terminal • gantry cranes')
for x,y in [(-618,980),(-338,560),(625,1190),(849,1310)]:
    c='494551'
    emissive(c,.7)
    box(x,y,5,185,26,18,c)
    box(x-52,y,22,12,20,20,c)
    for i in range(11):
        box(x-80+i*15,y,17,14,26,random.uniform(7,19),c)
finish('Distant freighters')

# Deterministic cloud plate for the world shader.
rng = np.random.default_rng(71)
W,H=4096,2048
u,v=np.meshgrid(np.linspace(-pi,pi,W,dtype='f'),np.linspace(pi/2,-pi/2,H,dtype='f'))
noise=np.zeros_like(u)
for i in range(7):
    a = rng.normal(size=(64<<i,20<<i)).astype('f')
    noise += np.array(Image.fromarray(a).resize((W,H),Image.Resampling.BICUBIC))*.64**i
cloud = np.clip((noise-.18)*.63,0,.84)
def blend(a,b,t):
    return np.array(a,dtype='f')+(np.array(b,dtype='f')-np.array(a,dtype='f'))*t[...,None]
sky = blend([1.85,.81,.37],[.035,.115,.21],1-np.exp(-np.maximum(v,0)*17))
sky = blend(sky,[.49,.34,.29],cloud)
# Blender's equirectangular map faces +Y at one quarter of its width.
dist = np.hypot(u+pi/2-.306,v-.078)
sky += np.exp(-dist*12)[...,None]*np.array([5,1.72,.35])
sky += (dist<.014)[...,None]*np.array([28,18,8])
img=bpy.data.images.new('Pacific dusk',W,H,float_buffer=True)
img.pixels.foreach_set(np.dstack([sky[::-1],np.ones_like(u)]).astype('f').ravel())
img.pack()
scene.world=bpy.data.worlds.new('Sky')
scene.world.use_nodes=True
nodes=scene.world.node_tree.nodes
env=nodes.new('ShaderNodeTexEnvironment')
env.image=img
scene.world.node_tree.links.new(env.outputs[0],nodes['Background'].inputs[0])

bpy.ops.mesh.primitive_plane_add(size=12000)
sea=bpy.context.object
sea.name='Pacific swell'
ocean=sea.modifiers.new('Wind waves','OCEAN')
ocean.resolution=16
ocean.spatial_size=120
ocean.repeat_x=9
ocean.repeat_y=12
ocean.wave_scale=.85
ocean.choppiness=.8
ocean.wind_velocity=6
sea.location=(-480,-300,0)
m=paint('092433')
sea.data.materials.append(m)
t=m.node_tree
bs=t.nodes['Principled BSDF']
bs.inputs['Roughness'].default_value=.14
bs.inputs['Metallic'].default_value=.34
coords=t.nodes.new('ShaderNodeTexCoord')
tex=t.nodes.new('ShaderNodeTexNoise')
tex.inputs['Scale'].default_value=1.6
bump=t.nodes.new('ShaderNodeBump')
bump.inputs['Strength'].default_value=.32
bump.inputs['Distance'].default_value=.045
t.links.new(coords.outputs['Object'],tex.inputs[0])
t.links.new(tex.outputs[0],bump.inputs['Height'])
t.links.new(bump.outputs[0],bs.inputs['Normal'])
bpy.ops.mesh.primitive_plane_add(size=6000,location=(0,0,-1))
bpy.context.object.name='Outer harbor'
bpy.context.object.data.materials.append(m)
bpy.ops.object.light_add(type='SUN')
fill=bpy.context.object
fill.rotation_euler=Vector((.5,1,-.38)).to_track_quat('-Z','Y').to_euler()
fill.data.energy=.93
fill.data.angle=.5
fill.data.color=(1,.8,.68)
bpy.ops.object.light_add(type='SUN')
sun=bpy.context.object
sun.rotation_euler=Vector((-.32,-1,-.19)).to_track_quat('-Z','Y').to_euler()
sun.data.energy=4
sun.data.angle=.04
sun.data.color=(1,.57,.29)
bpy.ops.object.camera_add(location=(0,-435,54))
scene.camera=cam=bpy.context.object
cam.rotation_euler=Vector((0,435,-36)).to_track_quat('-Z','Y').to_euler()
cam.data.lens=36
cam.data.clip_end=9000
if os.getenv('SAVE'):
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath('harbor.blend'),compress=True)
bpy.ops.render.render(write_still=True)
if os.getenv('SAVE'):
    Image.open('preview.png').convert('RGB').save('public/harbor.webp', quality=95)
