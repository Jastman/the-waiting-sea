"""Blender terminal kit. Positive Y runs inland; quay elevation is 3 m."""
import math
import random


def build(box, beam, finish, colors, bays, verts, faces, slots):
    orange, cream, steel, rubber, glass = 'b74729','d5d6cc','45505b','242529','253943'
    gold, concrete, navy = 'd89934','92918b','263546'
    chrome, silver, red = 'aab3b3','d6dfdf','be2c19'
    smooth_faces = []

    def loft(rows, color, axis='z', sides=20, power=1):
        """Elliptical cross-sections sharing vertices for smooth shading."""
        start = len(verts)
        for k, (x,y,z,rx,ry) in enumerate(rows):
            for i in range(sides):
                a = math.tau*i/sides
                c, s = math.cos(a), math.sin(a)
                u = rx*math.copysign(abs(c)**power,c)
                v = ry*math.copysign(abs(s)**power,s)
                verts.append((x+u,y+v,z) if axis=='z' else (x+u,y,z-v))
                if k:
                    j = start+k*sides+i
                    n = start+k*sides+(i+1)%sides
                    smooth_faces.append(len(faces))
                    faces.append((j-sides,n-sides,n,j))
                    slots.append(color)
        faces.extend([tuple(range(start,start+sides))[::-1],tuple(range(len(verts)-sides,len(verts)))])
        slots.extend([color,color])

    def rounded(name):
        obj = finish(name)
        for i in smooth_faces:
            obj.data.polygons[i].use_smooth = True
        smooth_faces.clear()
        return obj

    def oval(x,y,z,w,d,h,color):
        loft([(x,y,z+h*math.sin(a),w*math.cos(a),d*math.cos(a))
              for a in (i*math.pi/10 for i in range(-5,6))],color,sides=14)

    random.seed(306)
    from pier import build_coast
    fits = build_coast(verts,faces,slots,finish,beam)
    # Low draw-call silhouette for distant vessels on the shipping lanes.
    loft([(0,0,-4,138,18),(0,0,14,147,21)],navy,power=.36)
    for x in range(-126,126,18):
        if x==-90:
            continue
        for side in (-1,1):
            box(x,side*9,22,17,17,16,random.choice(colors))
    box(-88,0,29,12,27,30,cream)
    box(-84,0,42,10,41,3,cream)
    box(-96,0,43,6,9,11,red)
    rounded('TrafficHull')
    # Product carrier: continuous tank deck, pipe racks, manifold and aft accommodation.
    loft([(0,0,-6,139,17),(0,0,3,144,20)],'8d392b',sides=48,power=.42)
    loft([(0,0,3,144,20),(0,0,15,147,21)],navy,sides=48,power=.42)
    loft([(0,0,15,147,21),(0,0,15.4,147,21)],'8c6854',sides=48,power=.42)
    for y in (-4,-2,0,2,4):
        beam((-78,y,16.5),(114,y,16.5),.41,silver)
        beam((10,y,16.5),(10,y,19),.38,red)
    for x in range(-70,116,12):
        box(x,0,15.85,.48,12,.95,steel)
        for side in (-1,1):
            y = side*12
            oval(x,y,15.65,2.2,2.2,.55,chrome)
            beam((x,y,16),(x,side*5,16),.23,cream)
            box(x,side*19.8,16,.09,.09,1.35,cream)
    for side in (-1,1):
        box(20,side*19.8,16.67,190,.08,.08,cream)
        box(11,side*11,17.9,14,16,.38,steel)
        for x in range(6,18,2):
            beam((x,side*4,19),(x,side*19,19),.37,silver)
        beam((28,side*10,15),(28,side*10,27),.71,gold)
        beam((28,side*10,26),(4,side*10,22),.52,gold)
    box(-94,0,27,26,27,24,cream)
    for z in range(20,40,3):
        box(-94,0,z,26.6,28,.42,silver)
        for y in range(-12,13,3):
            box(-80.9,y,z+1.4,.3,1.3,1.12,glass)
    box(-85,0,41,12,41,4,cream)
    box(-85,0,42,12.2,41.2,1.36,glass)
    for y in range(-20,21,2):
        box(-78.82,y,42,.18,.13,1.5,cream)
    box(-110,0,34,8,10,33,red)
    box(-110,0,50,8.1,10.1,4,steel)
    beam((-86,0,43),(-86,0,54),.4,cream)
    rounded('Tanker')
    random.seed(306)
    box(0,77,2.955,360,154,.09,concrete)
    for y in (5,31):
        box(0,y,3.08,350,.4,.16,steel)
    for x in range(-174,175,12):
        for y in (15,21,55,65):
            box(x,y,3.02,5,.18,.03,cream)
        box(x,-.28,1.4,2,1.2,4,rubber)
    finish('SatelliteApron')
    for x in range(-168,169,14):
        if x%98==0:
            continue
        for y in (91,119):
            for row in range(5):
                for level in range(random.randint(1,4)):
                    box(x,y+row*2.6,4.36+level*2.71,12.18,2.44,2.65,random.choice(colors))
    finish('SatelliteStacks')
    random.seed(306)
    layout = random.Random(812)
    for i in range(-8,9):
        x = i*166
        for y in (319,331):
            if not fits(x,y,166,10):
                continue
            box(x,y,2.94,166,10,.07,'474951')
            for j in range(-78,79,12):
                box(x+j,y,3,6,.15,.07,cream)
        for j in range(5):
            y = 424+187*j
            if not fits(x,y,156,150):
                continue
            height = 10+(i*47+j*17)%14
            use = layout.random()
            if y<800:
                use = 1
            if use<.6:
                depth = layout.choice((82,107,126))
                width = layout.choice((94,118,146))
                roof = layout.choice(('a3a29a','848989','959c9f','bdb9af','828383'))
                box(x,y,height*.5+2.9,width,depth,height,'7f8586')
                box(x,y,height+3,width+3,depth+3,1,roof)
                for k in range(12-width//2,width//2-5,12):
                    box(x+k,y-depth/2,6.1,6,.5,6,steel)
                    box(x+k,y-depth/2-1,9.4,7,3,.34,chrome)
                    if layout.random()<.5:
                        box(x+k,y+12,height+4,2.8,depth*.59,.96,chrome)
            elif use<.79:
                for dx in (-39,29):
                    for dy in (-32,32):
                        a,b = x+dx,y+dy
                        loft([(a,b,2.8,26,26),(a,b,height+9,26,26),
                              (a,b,height+11,4,4)],'c4c0b4',sides=32)
                        for h in (7,height+8):
                            loft([(a,b,h,26.1,26.1),(a,b,h+.42,26.1,26.1)],steel,sides=32)
            else:
                for k in range(9):
                    for row in range(5):
                        if layout.random()<.23:
                            continue
                        h = 2.7*layout.randint(1,5)
                        box(x-56+k*14,y-58+row*26,2.9+h/2,12.2,15,h,layout.choice(colors))
        for y in (349,530):
            if not fits(x,y,6,1):
                continue
            box(x,y,19,.45,.45,32,steel)
            box(x,y,35,6,1,.5,cream)
    for i in range(-14,15):
        x = i*98
        for y in range(-850,311,28):
            if (abs(x)<350 and y>=-10) or (abs(x)<565 and 0<y<80) or not fits(x,y,96,26):
                continue
            box(x,y-10,2.93,96,5,.04,'54565a')
            for j in range(-3,4):
                if layout.random()<.12:
                    continue
                height = layout.randint(1,5)*2.7
                box(x+j*13,y+1,2.9+height/2,12.15,12.9,height,layout.choice(colors))
        if abs(x)>350 and fits(x,35,98,65):
            for y in (5,31):
                box(x,y,3,98,.4,.21,steel)
            for y in (15,21,67):
                for j in range(-42,43,12):
                    box(x+j,y,2.95,6,.16,.05,cream)
    rounded('District')
    box(0,145,-3,600,290,12,concrete)
    box(0,147,3,598,284,.04,'8e8b85')
    finish('Pavement')
    for x in range(-294,295,12):
        box(x,-.28,1.4,2,1.2,4,rubber)
        box(x,1,3.34,.7,.8,.7,gold)
        for y in (15,21,67,75):
            box(x,y,3.04,6,.16,.035,cream)
    for y in (5,31):
        box(0,y,3.1,580,.45,.2,steel)
        box(0,y,3.21,580,.12,.04,concrete)
    for y in (18,66,76):
        for x in range(-215,216,54):
            sign = -1 if y==76 else 1
            box(x,y,3.033,3.2,.25,.015,cream)
            for side in (-1,1):
                beam((x+sign*1.6,y,3.036),(x+sign*.45,y+side*.78,3.036),.06,cream)
    for x in range(-280,281,10):
        box(x,36,3.031,1.4,.43,.015,rubber)
        for i in range(-5,6):
            box(x+i*.12,36,3.043,.025,.43,.01,concrete)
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
    finish('Infrastructure')
    for x in range(-266,267,14):
        if abs(x)%98 < 10:
            continue
        for y in (91,119,147,191,219):
            for row in range(5):
                for level in range(random.randint(2,5)):
                    box(x,y+row*2.6,4.36+level*2.71,12.18,2.44,2.65,random.choice(colors))
    finish('Stacks')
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
    box(4,-10,20.9,2.3,2.2,1.2,steel)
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
        for z in (65.5,66,66.5):
            box(s*4.15,1,z,.075,116,.075,steel)
        for y in range(-56,59,2):
            box(s*4.15,y,66,.075,.075,1.1,steel)
        for y in range(-56,56,4):
            beam((s*3.74,y,62.65),(s*3.74,y+4,65.4),.075,steel)
        box(s*3.95,1,65.45,.9,116,.12,steel)
        for y in (5,31):
            for i in range(-2,3):
                box(x+i,y,3.6,.77,1.25,.74,rubber)
            for side in (-1,1):
                for h in range(7,63,3):
                    offset = (15-y)*(h-5)/59
                    box(x*(1-.15*(h-5)/59)+side*1.25,y+offset,h,.1,2.56,.13,steel)
        for z in range(11,60,6):
            dx = x*(1-.15*(z-5)/59)
            y = 5+10*(z-5)/59
            box(dx,y-1.5,z,3.6,2,.13,steel)
            box(dx,y-2.45,z+1,3.6,.07,.07,gold)
            for i in (-1,0,1):
                box(dx+i*1.7,y-2.45,z+.5,.07,.07,1,gold)
        for side in (-1,1):
            beam((x+side*.34,3.5,4.5),(x*.85+side*.34,13.5,64),.05,steel)
        for i in range(176):
            box(x*(1-.15*i/176),3.5+10*i/176,4.5+i*.338,.72,.055,.05,chrome)
        for y in (-56,-34,-12,35,56):
            beam((s*3,6,95),(s*3,y,65),.23,steel)
    box(0,6,95,8,2,2,orange)
    for y in range(-56,58,4):
        box(0,y,65,7,.45,.6,steel)
    box(0,45,69,10,19,7,cream)
    box(0,45,70,10.1,19.1,2,orange)
    for s in (-1,1):
        for i in range(8):
            box(s*5.09,38+i*2,69.9,.08,1.64,1.25,glass)
        for y in range(37,54):
            box(s*5.04,y,67.3,.08,.06,3.4,chrome)
    box(0,55,61,9,7,5,steel)
    finish('QuayCrane')
    box(0,0,0,9,5,2,orange)
    # The operating cab rides outboard of the hoist lines at x=4.
    box(5.02,0,-.57,2.94,2.25,.65,orange)
    for y in (-.94,.94):
        beam((4.3,y,.77),(6.39,y,-.62),.09,steel)
    finish('Trolley')
    for z in (0,2.2):
        box(0,0,z,2.17,2.36,.13,cream)
    for s in (-1,1):
        for f in (-1,1):
            box(s*1.01,f*1.09,1.1,.09,.09,2.2,cream)
        box(0,s*1.09,.19,2.1,.08,.29,gold)
        box(0,s*1.09,1.93,2.1,.08,.065,steel)
        box(s*1.01,0,.19,.08,2.2,.29,gold)
        box(s*1.01,0,1.93,.08,2.2,.065,steel)
        box(-1.04,s*.85,2.23,.23,.3,.16,steel)
        box(-1.16,s*.85,2.23,.02,.21,.11,cream)
        beam((-.99,s*.29,.32),(-.99,s*.8,1.55),.012,rubber)
    box(.99,0,1.1,.08,.89,1.69,steel)
    finish('OperatorCab')
    box(0,0,1.1,2.02,2.18,2.08,'ffffff')
    finish('CabGlass')

    # Common workstation coordinates are relative to the seated rig.
    box(0,0,.55,.22,.29,.36,steel)
    box(.065,0,.735,.51,.49,.107,rubber)
    box(-.18,0,1.044,.11,.48,.64,navy)
    box(-.18,0,1.423,.12,.28,.15,rubber)
    finish('Seat')
    for s in (-1,1):
        box(.24,s*.255,.941,.54,.122,.12,steel)
        for i in range(4):
            box(.09+i*.05,s*.255,1.009,.025,.034,.02,red if i==1 else gold)
        beam((.417,s*.241,1),(.417,s*.241,1.195),.016,rubber)
        oval(.417,s*.241,1.195,.037,.037,.047,steel)
        box(.59,s*.4,1.27,.056,.23,.17,rubber)
        box(.56,s*.4,1.27,.008,.205,.143,'629da0')
        for j in range(3):
            box(.553,s*.4,1.231+j*.039,.009,.132,.009,cream)
    rounded('Console')
    for i in range(32):
        def rim(j):
            a = math.tau*j/32
            return (.425-.064*math.sin(a),.228*math.cos(a),1.2+.219*math.sin(a))
        beam(rim(i),rim(i+1),.014,rubber)
        if i in (0,16,24):
            beam((.425,0,1.2),rim(i),.024,steel)
    beam((.425,0,1.2),(.68,0,.84),.049,rubber)
    finish('Wheel')
    # A pair of open bridge wings mounted beside the wheelhouse.
    for s in (-1,1):
        for x in (-88.44,-86.73,-85.02,-83.31,-81.6,-79.89):
            box(x,s*20.62,42.5,.105,.097,1.46,cream)
        box(-84,s*20.61,41.78,9.22,.19,.11,steel)
        box(-84,s*20.61,43.22,9.22,.24,.13,cream)
        for z in (44.46,44.97,45.45):
            box(-84,s*20.89,z,10,.047,.047,cream)
        for x in range(-89,-78,2):
            box(x,s*20.89,44.87,.051,.051,1.13,cream)
        box(-83,s*20.89,44.7,1.04,.39,.63,steel)
        oval(-83,s*21.07,44.81,.18,.14,.19,red if s>0 else '349470')
        box(-84,s*21.66,40.73,9,2.4,.22,cream)
        for i in range(7):
            box(-88.4+i*1.46,s*22.8,41.42,.057,.057,1.18,cream)
        for z in (41.32,41.99):
            box(-84,s*22.8,z,8.9,.055,.055,cream)
            for x in (-88.4,-79.62):
                box(x,s*21.7,z,.055,2.22,.055,cream)
        box(-80.42,s*21.68,41.33,.42,1.1,1,steel)
        box(-80.42,s*21.68,41.86,.51,1.16,.1,navy)
        for j in range(4):
            box(-80.54,s*(21.34+.22*j),41.946,.15,.144,.068,chrome)
        for x in (-87,-81):
            beam((x,s*13,36),(x,s*22.5,40.6),.125,cream)
    finish('BridgeWings')
    for s in (-1,1):
        for j in range(8):
            x = 111+j*2.1
            y = (18-(x-111)*.37)*s
            box(x,y,15.98,.055,.055,1.22,cream)
            for h in (15.94,16.55):
                beam((x,y,h),(x+2.1,y-.777*s,h),.028,cream)
        box(122,s*10.3,15.53,3.4,1.6,.25,steel)
        for x in (121,123):
            loft([(x,s*10.3,z,r,r) for z,r in
                  [(15.6,.41),(16.25,.41),(16.32,.5),(16.41,.5)]],navy)
        for j in range(5):
            for x in (121,123):
                oval(x,s*10.3,15.74+j*.083,.46,.46,.053,'bba27c')
            box(122,s*10.3+.42,15.74+j*.083,2,.07,.073,'bba27c')
            box(122,s*10.3-.42,15.74+j*.083,2,.07,.073,'bba27c')
    rounded('Foredeck')
    for x in (-4,4):
        for y in (-.88,.88):
            box(x,y,.5,.075,.075,1,rubber)
    finish('Cables')
    box(0,0,.57,11.9,1.23,.48,'cc8524')
    for s in (-1,1):
        box(s*5.86,0,.35,.39,2.38,.65,gold)
        box(0,s*1.06,.47,11.95,.2,.39,gold)
        for x in (-5.85,-4,-2,2,4,5.85):
            box(x,s*.88,.78,.28,.36,.55,steel)
            box(x,s*1.18,.44,.29,.09,.31,'e6dfb5')
        for x in (-5.85,5.85):
            box(x,s*1.05,.119,.28,.27,.24,steel)
        for i in range(-5,5):
            beam((i,s*1.06,.76),(i+.55,s*1.06,.32),.047,rubber)
    for x in (-4,4):
        box(x,0,.91,.71,1.65,.22,steel)
    finish('Spreader')
    for i,(x,y,z) in enumerate(bays):
        color = [orange,'32a3a7',gold][i]
        box(0,0,1.33,12.15,2.4,2.66,color)
        for side in (-1,1):
            for h in (.065,2.595):
                box(0,side*1.198,h,12.12,.069,.13,color)
                for end in (-6,6):
                    box(end,side*1.165,h,.16,.136,.13,steel)
            for j in (-.9,-.25,.25,.9):
                box(side*6.1,j,1.33,.06,.06,2.55,chrome)
        finish(f'Lift{i}').location = (x,y,z)

    box(0,0,1.19,12.5,2.48,.22,steel)
    box(6.2,0,.79,5.9,1.66,.44,rubber)
    for i in range(-6,7):
        box(i,0,1.01,.11,2.43,.19,steel)
    loft([(7.74,0,.98,1.41,1.17),(7.75,0,1.18,1.5,1.26),
          (7.75,0,1.95,1.5,1.26),(7.72,0,2.06,1.47,1.22)],cream,power=.18,sides=40)
    box(6.33,0,2.49,.09,2.09,1.08,cream)
    box(8.86,0,2.059,.51,2.14,.109,navy)
    loft([(7.58,0,3,1.41,1.27),(7.58,0,3.12,1.42,1.28),
          (7.54,0,3.25,1.26,1.12)],cream,power=.22,sides=40)
    box(9.29,0,.75,.26,2.52,.42,steel)
    box(9.254,0,1.5,.06,1.48,.82,rubber)
    for i in range(7):
        box(9.29,0,1.17+i*.1,.032,1.42,.026,chrome)
    beam((9.2,0,2),(8.88,0,3.03),.031,steel)
    for i in range(-2,3):
        oval(8.9,i*.41,3.12,.052,.073,.046,gold)
    box(7.26,0,3.31,1.03,1.44,.16,chrome)
    for i in range(-5,6):
        box(7.26,i*.11,3.399,.74,.043,.025,steel)
    oval(7.85,-.81,3.31,.115,.115,.13,gold)
    for side in (-1,1):
        beam((8.86,side*.7,3.04),(9.12,side*.7,3.03),.036,steel)
    box(9.04,0,3.04,.29,2.32,.067,steel)
    for s in (-1,1):
        for x in (-5.3,-4.1,5.2,8.35):
            box(x-.61,s*1.05,.64,.07,.47,.77,rubber)
            box(x,s*1.03,1.121,1.13,.53,.074,steel)
        for j in range(7):
            box(6.77,s*1.27,1.4+j*.052,.53,.03,.027,steel)
        box(6.1,s*.95,.7,.088,.42,.21,red)
        box(-6.25,s*.96,1.152,.12,.32,.138,red)
        box(9.255,s*.95,1.17,.1,.39,.24,chrome)
        box(9.31,s*.95,1.15,.03,.31,.14,'fff3cf')
        box(9.31,s*.95,1.27,.03,.31,.055,gold)
        beam((9.13,s*1.16,2),(8.81,s*1.1,3.04),.06,cream)
        beam((9.22,s*.22,2.08),(9.16,s*.93,2.26),.018,rubber)
        for x in (6.44,7.42):
            box(x,s*1.217,2.51,.093,.098,1.01,cream)
        for z in (.51,.74,.97):
            box(7.02,s*1.05,z,1.06,.56,.074,chrome)
        box(7.68,s*1.273,1.83,.26,.053,.044,rubber)
        for i in range(12):
            box(-5.72+i,s*1.286,1.19,.41,.013,.069,red if i%2 else cream)
        for x in (6.48,7.39,8.94):
            box(x,s*1.26,1.55,.016,.02,.85,steel)
        for z in (2.18,2.72):
            beam((8.72,s*1.18,z),(8.78,s*1.56,z),.024,steel)
        box(8.8,s*1.57,2.45,.12,.22,.64,rubber)
        box(8.73,s*1.57,2.45,.02,.2,.57,chrome)
        box(0,s*1.26,1.12,12,.05,.15,gold)
        box(7.56,s*1.32,1.65,1.9,.08,.19,orange)
        box(6.08,s*1.1,2.1,.17,.17,2.6,steel)
    rounded('Tractor')
    loft([(7.72,0,2,1.48,1.24),(7.56,0,3.04,1.31,1.18)],'ffffff',power=.2,sides=40)
    rounded('Windscreen')
    for s in (-1,1):
        for profile,color in [
            ([(-.19,.45),(-.16,.516),(-.12,.54),(.12,.54),(.16,.516),(.19,.45)],rubber),
            ([(-.20,.303),(-.18,.334),(.18,.334),(.20,.303)],chrome),
            ([(-.205,.239),(.205,.239)],steel),
            ([(-.245,.126),(.245,.126)],chrome)]:
            loft([(0,s*1.04+d,0,r,r) for d,r in profile],color,'y',32)
        for i in range(10):
            a = math.tau*i/10
            x,z = .184*math.cos(a),.184*math.sin(a)
            loft([(x,s*1.04+d,z,.023,.023) for d in (-.22,.22)],silver,'y',6)
    rounded('Axle')

    # Tapered sections follow the garment silhouette. Limb origins are joints.
    def garment(rows,color):
        loft([(x,0,z,w,d) for z,x,w,d in rows],color)

    from crew import sculpt_face, protection, wardrobe
    vest, tape = 'f1691c','d9e1ca'
    garment([(.78,0,.107,.135),(.85,0,.134,.181),(.99,0,.122,.159)],navy)
    # Cut the tape into the same continuous garment so it cannot float or
    # intersect the chest on the shoulder turn.
    rows = [(.89,0,.146,.18),(.9,0,.15,.186),(.92,0,.152,.185),(.956,.006,.14,.174),
            (.97,.005,.155,.187),(.985,0,.142,.18),(1.01,.004,.15,.185),
            (1.053,.006,.153,.187),(1.071,.006,.146,.186),(1.085,.003,.152,.19),
            (1.105,.009,.15,.19),(1.148,.01,.153,.195),(1.21,.015,.155,.206),
            (1.27,.014,.157,.214),(1.33,.011,.153,.222),(1.365,.01,.145,.228),
            (1.404,.007,.12,.21),(1.432,.002,.107,.179),(1.465,0,.09,.109)]
    first = len(verts)
    first_face = len(faces)
    segments = 80
    loft([(x,0,z,w,d) for z,x,w,d in rows],vest,sides=segments)
    for j,(z,x,w,d) in enumerate(rows):
        for i in range(segments):
            a = math.tau*i/segments
            fold = .003*math.sin(14*a+7*z)+.002*math.cos(21*a-15*z)
            fold += .004*math.sin(9*a+24*z)*math.sin(17*z)
            verts[first+j*segments+i] = (x+(w+fold)*math.cos(a),(d+fold)*math.sin(a),
                                         z+.005*math.sin(3*a+9*z))
            if j:
                face = first_face+(j-1)*segments+i
                band = abs(math.sin(a+math.pi/segments))
                if j in (7,11) or (j>11 and .45<band<.66):
                    slots[face] = tape
                elif j==1 or (j>11 and .39<band<.45):
                    slots[face] = orange
    # Bind directly to the last row instead of intersecting two collars.
    start = first+(len(rows)-1)*segments
    for level,(z,w,d) in enumerate([(1.471,.092,.109),(1.482,.087,.098),(1.486,.08,.09)]):
        for i in range(segments):
            a = math.tau*i/segments
            verts.append((-.004+w*math.cos(a),d*math.sin(a),z))
            k = start+level*segments+i
            n = start+level*segments+(i+1)%segments
            faces.append((k,n,n+segments,k+segments))
            slots.append('435460' if level==2 else navy)
    for j in range(len(rows)-1):
        a,b = verts[first+j*segments],verts[first+(j+1)*segments]
        beam(a,b,.005,rubber)
    box(.169,0,1.333,.011,.014,.017,chrome)
    box(.176,0,1.316,.003,.008,.026,steel)
    for s in (-1,1):
        box(.131,s*.079,.967,.04,.086,.083,orange)
        box(.149,s*.079,.99,.014,.09,.031,vest)
        oval(.156,s*.079,.993,.003,.005,.005,steel)
    loft([(.152,-.095,z,r,d) for z,r,d in [
        (1.208,.016,.029),(1.217,.024,.037),(1.333,.024,.037),(1.34,.018,.032)]],
        rubber,power=.3)
    for j in range(7):
        box(.176,-.095,1.229+.006*j,.003,.05,.002,steel)
    box(.176,-.095,1.296,.003,.053,.027,glass)
    for j in range(4):
        box(.178,-.112+.009*j,1.296,.002,.004,.006,'9db99f')
    oval(.174,-.116,1.322,.004,.003,.003,'bbd848')
    for y in (-.102,-.077):
        loft([(.153,y,z,.008,.008) for z in (1.332,1.354)],steel)
    loft([(.15,-.119,z,r,r) for z,r in [(1.33,.006),(1.36,.005),(1.453,.003)]],rubber)
    box(.156,.08,1.29,.019,.066,.09,steel)
    box(.166,.08,1.29,.002,.062,.086,cream)
    box(.168,.08,1.326,.002,.062,.014,'236660')
    box(.168,.094,1.301,.002,.023,.026,'8397a3')
    oval(.17,.094,1.304,.002,.006,.008,navy)
    for i in range(4):
        box(.168,.066,1.29+.006*i,.002,.019,.002,steel)
    for i in range(16):
        box(.168,.057+i*.003,1.263,.002,.001+i%2*.0008,.012,rubber)
    box(.16,.08,1.342,.018,.02,.02,chrome)
    rounded('Worker')
    sculpt_face(verts,faces,slots,rounded)
    garment([(-.01,-.017,.082,.078),(.06,-.016,.07,.066),(.105,-.026,.071,.069)],'a16547')
    rounded('Neck')
    protection(oval,loft,beam,box,rounded)
    garment([(-.436,.003,.065,.066),(-.397,.005,.082,.082),(-.36,0,.074,.075),
             (-.32,0,.083,.083),(-.18,0,.097,.085),(-.065,0,.11,.089),(.033,0,.087,.081)],navy)
    for s in (-1,1):
        box(0,s*.084,-.19,.108,.021,.12,'304355')
        box(0,s*.091,-.14,.12,.019,.032,navy)
    rounded('Thigh')
    garment([(-.392,0,.069,.069),(-.354,.005,.081,.074),(-.32,0,.072,.067),
             (-.184,-.009,.082,.074),(-.09,-.008,.083,.08),(-.062,0,.072,.073),
             (-.032,0,.081,.075),(.018,0,.072,.067)],navy)
    garment([(-.305,0,.076,.071),(-.27,0,.078,.074)],tape)
    rounded('Shin')
    garment([(-.087,.055,.146,.062),(-.061,.055,.146,.062),(-.039,.056,.14,.061)],rubber)
    garment([(-.058,.054,.143,.062),(-.015,.053,.139,.061),(.014,.026,.105,.061),
             (.05,0,.075,.061),(.091,0,.072,.06)],'48352a')
    for j in range(5):
        for s in (-1,1):
            beam((.103-j*.007,s*.038,.009+.014*j),(.097-j*.007,-s*.038,.023+.014*j),.003,'98734d')
    for j in range(10):
        box(-.062+j*.026,0,-.076,.009,.114,.014,'19191b')
    rounded('Boot')
    garment([(-.309,0,.052,.05),(-.255,0,.067,.06),(-.242,.005,.059,.058),
             (-.229,.006,.069,.063),(-.15,0,.068,.065),(-.12,.005,.076,.071),
             (-.103,0,.069,.062),(-.092,0,.074,.068),(-.041,0,.079,.074),
             (.017,0,.077,.069),(.048,0,.059,.055),(.062,0,.028,.031)],navy)
    garment([(-.176,0,.072,.069),(-.146,0,.071,.069)],tape)
    rounded('Sleeve')
    garment([(-.258,0,.04,.041),(-.22,0,.057,.054),(-.185,0,.053,.052),
             (-.09,0,.067,.063),(-.035,0,.062,.061),(.018,0,.054,.05)],navy)
    garment([(-.274,0,.045,.043),(-.24,0,.048,.046)],rubber)
    garment([(-.259,0,.047,.046),(-.252,0,.047,.046)],gold)
    oval(.012,0,-.295,.043,.033,.065,'95734e')
    for i in range(4):
        x = (i-1.5)*.019+.009
        z = -.364+.006*abs(i-2)
        oval(x,0,z+.02,.011,.019,.035,'73543a')
        oval(x,-.012,z-.009,.01,.013,.022,rubber)
    oval(.047,0,-.297,.024,.026,.044,rubber)
    rounded('Glove')
    wardrobe(oval,loft,beam,box,rounded,garment,rows)
    # Inspection rooms are cutaways: the front and starboard walls are open.
    box(0,0,-.085,7,6,.17,steel)
    box(-3.4,0,1.55,.15,6,3.1,cream)
    box(0,2.96,1.55,7,.13,3.1,cream)
    for i in range(-6,7):
        box(i*.52,0,.001,.008,6,.002,chrome)
        box(i*.52,2.876,1.55,.027,.034,3.1,chrome)
    for i in range(-5,6):
        box(-3.31,i*.52,1.55,.028,.025,3.1,chrome)
    for z in (.13,2.93):
        box(-3.27,0,z,.09,6,.12,navy)
        box(0,2.84,z,7,.09,.12,navy)
    for i in (-1,1):
        box(-3.21,i*1.55,2.65,.21,1.21,.16,steel)
        box(-3.09,i*1.55,2.65,.045,1.12,.11,'ffffed')
    finish('DutyRoom')
    box(.66,0,1.05,.76,2.2,.083,navy)
    for s in (-1,1):
        box(.67,s*.96,.53,.59,.09,1.06,chrome)
        box(.86,s*.36,1.35,.066,.065,.5,steel)
        box(.79,s*.36,1.49,.063,.67,.42,rubber)
        box(.75,s*.36,1.49,.018,.62,.374,'457783')
        for j in range(9):
            box(.738,s*.36,1.35+j*.032,.005,.42-.18*math.sin(j),.009,'bfdcd1')
        box(.8,s*.84,1.2,.18,.14,.24,steel)
    box(.43,0,1.11,.23,.55,.046,rubber)
    for i in range(12):
        for j in range(4):
            box(.36+j*.046,(i-5.5)*.042,1.139,.036,.034,.013,chrome)
    for i in range(7):
        y = -2.15+i*.42
        box(-2.92,y,1.11,.67,.4,2.18,'456370')
        box(-2.57,y,1.67,.04,.32,.54,glass)
        for j in range(4):
            box(-2.53,y,1.51+j*.09,.042,.17,.031,chrome)
        for j in range(7):
            box(-2.56,y,.43+j*.059,.02,.28,.018,navy)
    box(-.34,2.82,1.67,.05,.05,.04,cream)
    box(-.05,2.82,1.73,3.12,.053,1.41,navy)
    box(-.05,2.78,1.73,3,.042,1.29,'d3e3d8')
    for i in range(8):
        box(-.05,2.754,1.24+i*.134,2.8,.005,.009,steel)
    for i in range(9):
        box(-1.45+i*.35,2.754,1.71,.008,.005,1.07,steel)
        box(-1.37+i*.35,2.742,1.24+(i*3%7)*.134,.15,.014,.09,orange)
    finish('PlanningDesk')
    for y in (-1.75,.3,2):
        box(-1.94,y,.25,1.51,1.22,.5,navy)
        loft([(-1.94,y,h,r,r) for h,r in [(.49,.52),(.6,.6),(1.76,.6),(1.85,.53),(1.96,.53)]],'32706b')
        for h in (.69,1.6,1.83):
            loft([(-1.94,y,z,.625,.625) for z in (h,h+.047)],steel)
        beam((-1.94,y,1.99),(-1.94,y,2.4),.12,chrome)
        beam((-1.94,y,2.4),(-3.32,y,2.4),.12,chrome)
        for i in range(4):
            box(-1.39,y-.24+i*.16,1.16,.15,.039,.67,chrome)
    for h in (.34,.6,2.28,2.57):
        beam((-3,2.56,h),(3,2.56,h),.075,gold)
    box(.59,0,.67,.43,1.26,1.34,steel)
    for i in (-1,0,1):
        oval(.365,i*.37,1.173,.021,.125,.125,cream)
        for z in (.72,.84,.96):
            box(.359,i*.37,z,.038,.165,.053,gold)
    rounded('PlantRoom')
    for i in (-2,-1,0,1,2):
        box(-2.91,i*.95,1.07,.71,.92,2.14,chrome)
        box(-2.54,i*.95,1.58,.04,.77,.75,glass)
        for j in range(3):
            box(-2.51,i*.95,.28+j*.26,.05,.78,.22,steel)
            box(-2.47,i*.95,.32+j*.26,.04,.24,.03,chrome)
    box(.74,0,.51,.76,2.75,1.02,chrome)
    for y in (-.94,.94):
        loft([(.75,y,z,.243,.243) for z in (1.02,1.24)],steel)
        loft([(.75,y,z,.251,.251) for z in (1.24,1.26)],silver)
        oval(.75,y,1.28,.067,.067,.032,rubber)
    box(.62,0,1.052,.48,.72,.06,'b58956')
    rounded('Galley')
