"""Blender terminal kit. Positive Y runs inland; quay elevation is 3 m."""
import math
import random


def build(box, beam, finish, colors, bays):
    orange, cream, steel, rubber, glass = 'eb572b','edf0de','334453','17222b','25485a'
    gold, concrete, navy = 'ffb12e','92918b','1b3643'
    random.seed(306)
    box(0,145,-3,600,290,12,concrete)
    box(0,147,3,598,284,.04,'596068')
    for x in range(-294,295,12):
        box(x,-.28,1.4,2,1.2,4,rubber)
        box(x,1,3.34,.7,.8,.7,gold)
        for y in (15,21,67,75):
            box(x,y,3.04,6,.16,.035,cream)
    for y in (5,31):
        box(0,y,3.1,580,.45,.2,steel)
        box(0,y,3.21,580,.12,.04,concrete)
    for y in (2,34,38,44,61,82):
        box(0,y,3.04,592,.19,.03,gold)
    for x in range(-296,297,4):
        box(x,38,3.6,.1,.1,1.2,gold)
    for z in (3.55,4.14):
        box(0,38,z,592,.09,.09,gold)
    for x in (-257,257):
        for y in (5,31):
            box(x,y,10,54,2,14,'758a92')
        box(x,18,18,55,30,2,cream)
        for i in range(-24,25,6):
            box(x+i,18,17,.45,27,1.2,steel)
        for y in (6,30):
            box(x,y,6,55,.6,.6,gold)
    for x in range(-260,261,65):
        for y in (48,175):
            box(x,y,18,.6,.6,30,steel)
            box(x,y,33,8,1,.6,steel)
            for i in range(-3,4):
                box(x+i,y-.6,33,.8,.55,1,cream)
    for x in (-196,0,196):
        box(x,261,12,176,46,18,'80939b')
        box(x,261,21,179,48,1,cream)
        for i in range(-80,81,10):
            box(x+i,237.8,7,6,1,8,navy)
            box(x+i,237,11,7,1,.5,gold)
            box(x+i,237.8,17,8,1,2,glass)
    for x in range(-266,267,14):
        if abs(x)%98 < 10:
            continue
        for y in (91,119,147,191,219):
            for row in range(5):
                for level in range(random.randint(2,5)):
                    box(x,y+row*2.6,4.36+level*2.71,12.18,2.44,2.65,random.choice(colors))
    for y in (91,119,147,191,219):
        for edge in (-4,15):
            box(0,y+edge,3.05,565,.22,.05,gold)
    for x in (-274,274):
        for y in (66,76):
            box(x,y,10,36,9,1,cream)
            for side in (-1,1):
                box(x,y+side*4.42,6.5,35,.35,7,steel)
    finish('Wharf')

    for s in (-1,1):
        for y in (-10,10):
            box(s*6,y,1,4,1.6,2,steel)
            box(s*6,y,12,1.2,1.2,21,gold)
            beam((s*6,y,9),(0,y,21),.33,gold)
        box(s*6,0,23,1.6,25,2,gold)
        box(0,s*10,22,13,1,1.2,gold)
    box(6,-10,18,3,2.4,3,cream)
    box(6,-10,18.5,3.1,2.5,1.45,glass)
    finish('YardGantry')

    # Landside A-frame, waterside cantilever and bracing.
    for y in (5,31):
        box(0,y,10,22,1.8,2,orange)
    for s in (-1,1):
        x = s*10
        for y in (5,31):
            box(x,y,4.5,6,2,2.6,steel)
            beam((x,y,5),(x*.85,15,64),1.25,orange)
        beam((x,5,17),(x,31,17),.72,orange)
        beam((x,6,18),(x,24,45),.5,orange)
        beam((x,30,18),(x,10,45),.5,orange)
        beam((x*.85,15,64),(x*.38,6,95),1,orange)
        box(s*3,1,64,1.4,116,3,cream)
        for y in (-56,-34,-12,35,56):
            beam((s*3,6,95),(s*3,y,65),.23,steel)
    box(0,6,95,8,2,2,orange)
    for y in range(-56,58,4):
        box(0,y,65,7,.45,.6,steel)
    box(0,45,69,10,19,7,cream)
    box(0,45,70,10.1,19.1,2,orange)
    box(0,55,61,9,7,5,steel)
    finish('QuayCrane')
    box(0,0,0,9,5,2,orange)
    box(4,0,-2,2.6,3,3,cream)
    box(4,0,-2,2.7,3.1,2,glass)
    finish('Trolley')
    for x in (-4,4):
        for y in (-.88,.88):
            box(x,y,.5,.075,.075,1,rubber)
    finish('Cables')
    box(0,0,.48,12,2.35,.96,gold)
    for x in range(-5,6,2):
        box(x,0,.5,.45,2.39,1,steel)
    finish('Spreader')
    for i,(x,y,z) in enumerate(bays):
        color = [orange,'32a3a7',gold][i]
        box(0,0,1.33,12.15,2.4,2.66,color)
        for side in (-1,1):
            for j in range(-19,20):
                box(j*.3,side*1.2,1.33,.08,.08,2.5,color)
            for j in (-.9,-.25,.25,.9):
                box(side*6.1,j,1.33,.06,.06,2.55,cream)
        finish(f'Lift{i}').location = (x,y,z)

    box(0,0,1.12,12.5,2.5,.36,steel)
    box(7.7,0,1.8,3,2.55,2.5,cream)
    box(7.8,0,2.5,2.95,2.63,.99,glass)
    box(7.65,0,3.12,3.12,2.7,.22,cream)
    box(9.22,0,1.45,.14,2.1,.8,steel)
    box(7.7,0,3.33,.5,.45,.24,gold)
    for s in (-1,1):
        box(9.3,s*.97,1.15,.14,.48,.24,cream)
        box(0,s*1.26,1.12,12,.05,.15,gold)
        for x in (-5.3,-4.1,5.2,8.35):
            for r,c in ((.54,rubber),(.29,concrete)):
                for a in range(8):
                    angle = math.pi*a/8
                    dx,dz = r*.84*math.cos(angle),r*.84*math.sin(angle)
                    y = s*(1.12 if c==rubber else 1.33)
                    beam((x-dx,y,.54-dz),(x+dx,y,.54+dz),r*.34,c)
        box(8.85,s*1.45,2.4,.17,.17,.48,rubber)
        box(7.56,s*1.32,1.65,1.9,.08,.19,orange)
        box(6.08,s*1.1,2.1,.17,.17,2.6,steel)
    finish('Tractor')

    box(0,0,1.11,.32,.5,.62,orange)
    for h in (1,1.3):
        box(0,0,h,.34,.51,.06,cream)
    for side in (-1,1):
        for x in (-.17,.17):
            box(x,side*.16,1.2,.03,.05,.44,cream)
        box(0,side*.14,.85,.36,.25,.13,navy)
    box(0,0,1.58,.27,.28,.31,'ab7450')
    box(.13,0,1.6,.04,.3,.09,navy)
    box(0,0,1.78,.34,.35,.19,gold)
    box(.06,0,1.7,.46,.38,.05,gold)
    finish('Worker')
    box(0,0,-.36,.2,.2,.75,navy)
    box(.045,0,-.72,.32,.22,.16,rubber)
    finish('Leg')
    box(0,0,-.27,.16,.15,.54,navy)
    box(0,0,-.53,.17,.16,.16,gold)
    finish('Arm')
