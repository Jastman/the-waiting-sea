"""Deterministic tileable wear maps for the working terminal."""
import numpy as np
from PIL import Image, ImageDraw

rng = np.random.default_rng(209)


def noise(w,h):
    values = rng.standard_normal((h,w)).astype('f')
    return np.asarray(Image.fromarray(np.tile(values,(3,3))).resize(
        (3072,3072),Image.Resampling.BICUBIC))[1024:2048,1024:2048]


def save(name,a):
    Image.fromarray(np.uint8(np.clip(a,0,255))).save(f'public/{name}.webp',quality=94)


y,x = np.mgrid[:1024,:1024]/1024
grain = rng.standard_normal(x.shape)
stains = noise(6,7)*12+noise(21,19)*10+noise(81,90)*6
apron = 186+stains+grain*29+noise(290,320)*15
for coord in (x,y):
    seam = abs((coord*4+noise(32,32)*.001)%1-.5)
    apron -= 90*np.exp(-seam*170)+22*np.exp(-seam*32)
for lane in (2,6,12):
    for side in (-1,1):
        delta = (y*16-lane-side*1.03+noise(6,2)*.025)
        apron -= (31+noise(9,48)*9)*np.exp(-delta**2*5)
cracks = Image.new('L',(1024,1024))
draw = ImageDraw.Draw(cracks)
for _ in range(25):
    p = rng.integers(100,924,2)
    drift = rng.normal(size=2)*2
    for j in range(rng.integers(6,48)):
        q = p+drift+rng.normal(size=2)*2
        draw.line([tuple(p),tuple(q)],fill=60,width=1)
        p = q
save('apron',apron-np.asarray(cracks))
save('paint',205+stains+grain*12+noise(205,6)*8-55*(noise(190,180)>1.8))

# One ISO box per tile; directional edge darkening is baked into the ribs.
roll = np.cos(2*np.pi*40*x)
ridge = np.clip(roll*2,-1,1)
edge = np.minimum(np.minimum(x,1-x)*4.5,np.minimum(y,1-y))
steel = 192+grain*7+stains*.45+noise(240,6)*10
steel += (11*ridge+22*np.gradient(ridge,axis=1)*2)*(edge>.039)
steel -= np.exp(-edge*18)*(83+noise(130,4)*31)
steel += 38*((edge>.024)&(edge<.036))
door = 183+stains*.8+grain*8
door -= 85*((abs(x-.5)<.009)|(edge<.034))
for u in (.09,.39,.61,.91):
    door -= 77*(abs(x-u-.012)<.014)
    door += 68*(abs(x-u)<.009)
    for v in (.11,.37,.63,.89):
        door += 50*((abs(x-u)<.028)&(abs(y-v)<.012))
for v in (.08,.24,.41,.57,.74,.91):
    door -= 34*(abs(y-v)<.022)
save('corrugated',np.hstack([steel,door]))

# Eight pixels per crossed yarn. Fine grain tiles independently on skin.
warp = np.cos(2*np.pi*x*128)
weft = np.cos(2*np.pi*y*128)
twill = np.where((np.floor(x*128)+np.floor(y*128))%3,warp,weft)
save('twill',213+grain*8+twill*24+noise(16,16)*6+noise(75,72)*6)
save('pores',236+grain*5+noise(228,228)*8+noise(37,36)*4-42*(noise(391,397)>1.7))
