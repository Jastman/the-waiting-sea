"""Export the Blender harbor for the real-time pass, retaining world transforms."""
from pathlib import Path
import bpy
import numpy as np
from PIL import Image

bpy.ops.wm.open_mainfile(filepath=str(Path("harbor.blend").resolve()))
bpy.ops.object.select_all(action="DESELECT")
for obj in bpy.context.scene.objects:
    if obj.type != "MESH" or obj.name == "Pacific swell":
        continue
    if obj.name == "Outer harbor":
        continue
    obj.select_set(True)
selected = list(bpy.context.selected_objects)
# Concentrate vertices around the viewer and expand gradually to the horizon.
bpy.ops.mesh.primitive_grid_add(x_subdivisions=384, y_subdivisions=384, size=2)
grid = bpy.context.object
grid.name = "Water"
for vertex in grid.data.vertices:
    for axis in (0,1):
        t = vertex.co[axis]
        vertex.co[axis] = 85*t + 950*t**3 + 11000*t**15
for obj in selected:
    obj.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(Path("public/port.glb").resolve()), use_selection=True,
                          export_cameras=False, export_lights=False)

# Periodic, wind-biased spectrum for the small-scale reflection normals.
n = 512
kx, ky = np.meshgrid(np.fft.fftfreq(n),np.fft.fftfreq(n))
k = np.hypot(kx,ky)
noise = np.random.default_rng(22).normal(size=(n,n))
spectrum = np.fft.fft2(noise) * np.exp(-(.012/(k+1e-9))**2) / (k*k+1e-9)
spectrum *= (.25 + np.abs(ky)/(k+1e-9)) * np.exp(-(k/.28)**2)
slopes = [np.fft.ifft2(1j*q*spectrum).real for q in (kx,ky)]
normal = np.dstack([*slopes,np.full_like(k,slopes[1].std()*3.8)])
normal /= np.linalg.norm(normal,axis=2,keepdims=True)
Image.fromarray(np.rint((normal+1)*127.5).astype('uint8')).save('public/swell.png')
