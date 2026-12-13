"""Bake seamless, repeatable billow and erosion fields for the harbor sky."""
from pathlib import Path
import numpy as np

rng = np.random.default_rng(671)
n = 96
z, y, x = np.meshgrid(*([np.fft.fftfreq(n)]*3), indexing="ij")
k = np.sqrt(x*x+y*y+z*z)

def field(freq):
    spectrum = np.fft.fftn(rng.normal(size=k.shape))
    values = np.fft.ifftn(spectrum * np.exp(-(k*n/freq)**2)).real
    return values / values.std()

shape = field(5) + .53*field(11) + .28*field(23) + .13*field(42)
erosion = np.abs(field(15)) + .5*np.abs(field(32))
values = np.clip(.53 + .18*shape - .075*erosion, 0, 1)
np.rint(values*255).astype(np.uint8).tofile(Path(__file__).parents[1]/"public/clouds.bin")
