"""Close-range quayside portrait, facing +X. Head landmarks are in millimetres."""
import math
import numpy as np


def sculpt_face(verts, faces, slots, rounded):
    # Height, chin-to-forehead contour, occiput, half breadth. Subdivide the
    # profile before displacing the front surface so the nose and lips share skin.
    profile = np.array([
        (47,73,45,14), (50,89,19,28), (57,96,-12,43), (65,97,-39,52),
        (76,94,-55,58), (88,96,-73,64), (105,97,-91,68), (124,95,-104,71),
        (144,94,-111,75), (161,91,-113,76), (174,92,-112,75),
        (186,98,-110,76), (203,97,-103,77), (228,92,-90,76),
        (251,77,-70,62), (269,44,-40,42), (275,9,-11,10)
    ])
    z, angle = np.mgrid[47:275:129j,-np.pi:np.pi:161j]
    front, back, width = [np.interp(z,profile[:,0],v) for v in profile.T[1:]]
    y = width*np.sin(angle)
    u = abs(y)
    c = np.cos(angle)
    x = (front+back+(front-back)*c)/2
    def patch(a,b,w,h):
        return np.exp(-((u-a)/w)**2-((z-b)/h)**2)*(c>0)

    # Zygomatic arch, orbital recess, brow, jaw and nasolabial folds.
    x += 12*patch(47,143,21,19)-8*patch(33,165,21,10)+6*patch(37,185,21,7)
    x += 5*patch(49,89,16,18)-3*patch(45,114,16,16)
    fold = patch(22+(126-z)*.39,113,3,17)
    x -= 2.1*fold
    tip = patch(0,136,11,9)
    wing = patch(13,131,7,6)
    nostril = patch(9,128,4,2.2)
    x += 15*patch(0,153,9,24)+19*tip+11*wing-4*nostril+3*patch(0,127,4,5)
    x += 2*patch(5,118,2,7)-1.4*patch(0,118,3,6)
    line = 101-.9*np.cos(u*.36)*np.exp(-(u/10)**2)-.003*u*u
    upper = patch(0,line+3.2,23,3.4)
    lower = patch(0,96,21,4.2)
    seam = patch(0,line,24,1.5)
    x += 4*upper+4*lower-1.8*seam-3*patch(0,88,15,4)-3*patch(24,99,4,5)
    # Pigmentation and occlusion are baked per vertex, independent of the sun.
    skin = np.broadcast_to([201.,137.,103.],x.shape+(3,)).copy()
    skin += (tip+wing+patch(39,142,19,14))[...,None]*[12,-6,-4]
    skin -= (upper+lower)[...,None]*[26,49,29]
    shade = .34*patch(31,168,27,13)+.27*patch(0,126,18,5)+.23*fold
    shade += .83*nostril+.84*seam+.28*patch(23,99,4,4)+.24*patch(0,88,15,5)
    shade += .3*np.clip((z-180)/33,0,1)+.32*np.clip((68-z)/20,0,1)
    skin *= (1-np.clip(shade,0,.94))[...,None]
    rng = np.random.default_rng(405)
    eye = np.clip(1-((u-33)/14)**2-((z-165)/4.5)**2,0,1)*(c>0)
    iris = ((u-33)**2+(z-165)**2<29)[...,None]
    skin = skin*(1-eye[...,None])+np.where(iris,[42,32,26],[228,217,203])*eye[...,None]
    skin *= 1-.77*patch(34,185-(u-36)**2*.009,19,3)[...,None]
    skin *= 1-.42*patch(33,170,15,1)[...,None]
    skin += rng.normal(0,3,z.shape)[...,None]
    cols = z.shape[1]
    verts.extend(np.stack([x,y,z],axis=-1).reshape(-1,3)*.001)
    for row in range(len(z)-1):
        for k in range(row*cols,(row+1)*cols-1):
            faces.append((k,k+1,k+cols+1,k+cols))
            slots.append('c98967')
    obj = rounded('Head')
    mesh = obj.data
    for polygon in mesh.polygons:
        polygon.use_smooth = True
    indices = np.empty(len(mesh.loops),dtype=np.int32)
    mesh.loops.foreach_get('vertex_index',indices)
    rgba = np.ones((len(indices),4),dtype='f')
    rgba[:,:3] = np.clip(skin.reshape(-1,3)[indices]/255,0,1)
    mesh.color_attributes.active_color.data.foreach_set('color_srgb',rgba.ravel())
    obj.shape_key_add(name='Basis')
    def shape(name,dx,dy,dz):
        coords = np.stack([x+dx,y+dy,z+dz],axis=-1)
        key = obj.shape_key_add(name=name)
        key.data.foreach_set('co',np.ascontiguousarray(coords*.001,dtype='f').ravel())
    jaw = np.clip((103-z)/6,0,1)*np.clip((x+45)/125,0,1)
    shape('Radio',-jaw*2.4-1.4*seam,0,-jaw*5.5)
    shape('Structure',5*patch(0,67,26,18)-3*tip,y*.1*patch(47,91,27,28),-4*patch(0,59,50,24))
    shape('Jaw',-6*patch(0,68,44,21),-y*.18*np.exp(-((z-87)/32)**2),4*jaw)
    shape('Nose',6*tip+3*patch(0,148,11,20),y*.23*wing,2*tip)
    shape('Cheek',4*patch(46,140,20,19),y*.07*patch(53,126,24,31),0)
    shape('Maturity',-3*fold-1.4*patch(41,156,19,2),.05*y*patch(55,102,23,28),-2*upper)
    # A separate cropped beard follows the jaw rather than being painted onto everyone.
    for i in range(46):
        for j in range(61):
            k = j+50
            h = z[i,k]
            verts.append(((x[i,k]+2.2)*.001,y[i,k]*.00104,(h-1.5)*.001))
            if i and j and h<min(137,84+.014*u[i,k]**2):
                end = len(verts)-1
                faces.append((end-62,end-61,end,end-1))
                slots.append('ffffff')
    rounded('Beard')


def wardrobe(oval, loft, beam, box, rounded, garment, rows):
    white, ink, brass, tape = 'edf0e9','151f2c','e5b443','d5dfd7'
    # Soft crown, black band and patent peak with a fouled-anchor badge.
    loft([(x,0,h,w,d) for x,h,w,d in [
        (0,.198,.113,.095),(0,.223,.115,.098),(.016,.254,.132,.119),
        (.02,.269,.135,.12),(.015,.276,.121,.108)]],white,sides=48)
    loft([(0,0,h,.117,.1) for h in (.196,.224)],ink,sides=48)
    loft([(.097,0,h,.076,.099) for h in (.191,.198)],ink,sides=40)
    loft([(0,0,h,.119,.102) for h in (.2,.205)],brass,sides=48)
    oval(.133,0,.236,.012,.026,.027,ink)
    beam((.146,0,.22),(.146,0,.252),.002,brass)
    for s in (-1,1):
        beam((.146,0,.223),(.144,s*.014,.233),.002,brass)
        beam((.146,0,.244),(.146,s*.009,.244),.0015,brass)
    rounded('MasterCap')
    for i in range(3):
        loft([(0,0,h,w,d) for h,w,d in [
            (.201+i*.006,.111,.092),(.23,.106,.091),(.263,.078,.071),
            (.28+i*.007,.044,.047),(.286+i*.007,.004,.005)]],white,sides=42)
        oval(-.065,0,.188,.049,.083,.073,white)
        for s in (-1,1):
            oval(-.022,s*.074,.202,.055,.018,.045,white)
        for j in range(21):
            a = (j-10)*.114
            oval(.081*math.cos(a),.075*math.sin(a),.233+i*.006,
                 .026,.014,.022+.009*math.cos(5*a+i),white)
        if i==2:
            oval(-.121,0,.171,.048,.056,.052,white)
        rounded(f'Hair{i}')
    for s in (-1,1):
        oval(-.014,s*.078,.143,.017,.011,.032,'c88866')
    rounded('Ears')
    for outfit,color in [('Officer',white),('Shore','94b4c3'),('Cook',white),
                         ('Deck','dc561a'),('Engine','325673'),('Lime','d8e32d')]:
        work = outfit in ('Deck','Engine','Lime')
        garment([(.78,0,.107,.135),(.85,0,.134,.181),(.99,0,.122,.159)],color if work else ink)
        loft([(x,0,z,w,d) for z,x,w,d in rows],color,sides=40)
        if work:
            garment([(1.059,.006,.156,.194),(1.102,.009,.155,.198)],tape)
            if outfit=='Lime':
                garment([(.96,.004,.157,.191),(1.003,.004,.154,.19)],tape)
        else:
            garment([(.899,0,.154,.19),(.945,.003,.154,.188)],ink)
            box(.159,0,.921,.009,.062,.032,'889299')
        for s in (-1,1):
            box(.154,s*.08,1.257,.013,.096,.103,color)
            box(.16,s*.08,1.297,.014,.101,.029,color)
            oval(.169,s*.08,1.289,.004,.005,.005,ink)
            beam((.09,s*.077,1.439),(.153,s*.041,1.382),.023,color)
            if work:
                beam((.143,s*.116,1.33),(.016,s*.133,1.446),.02,tape)
                beam((-.016,s*.133,1.446),(-.128,s*.117,1.33),.02,tape)
            if outfit=='Officer':
                beam((0,s*.103,1.474),(0,s*.247,1.417),.008,ink)
                for j in range(8):
                    y = .108+j*.018
                    box(0,s*y,1.478-j*.007,.068,.02,.01,ink)
                oval(0,s*.113,1.487,.006,.006,.004,brass)
        for j in range(7):
            oval(.163,0,1.12+.041*j,.006,.005,.005,ink if work else 'd2d9d7')
        box(.162,.08,1.33,.008,.073,.019,ink)
        box(.167,.08,1.33,.003,.053,.004,brass)
        rounded(outfit+'Jacket')
    for rank in range(1,5):
        for s in (-1,1):
            for j in range(rank):
                box(0,s*(.228-j*.018),1.437+j*.007,.069,.01,.005,brass)
        rounded(f'Rank{rank}')
    for name,color in [('White',white),('Blue','94b4c3'),('Deck','dc561a'),('Engine','325673')]:
        garment([(-.306,0,.061,.058),(-.254,0,.072,.063),(-.224,0,.066,.064),
                 (-.15,0,.073,.068),(-.084,0,.079,.074),(-.018,0,.078,.075),
                 (.024,0,.069,.067),(.063,0,.029,.033)],color)
        if name in ('Deck','Engine'):
            garment([(-.18,0,.076,.071),(-.145,0,.076,.071)],tape)
        rounded(name+'Sleeve')
        if name in ('Deck','Engine'):
            garment([(-.434,0,.067,.068),(-.39,0,.082,.082),(-.32,0,.079,.078),
                     (-.18,0,.094,.084),(-.06,0,.11,.089),(.03,0,.087,.08)],color)
            box(0,.084,-.19,.11,.02,.126,color)
            rounded(name+'Thigh')
            garment([(-.392,0,.069,.069),(-.35,0,.081,.074),(-.32,0,.073,.071),
                     (-.18,0,.082,.078),(-.06,0,.076,.074),(.018,0,.072,.067)],color)
            garment([(-.305,0,.077,.074),(-.267,0,.079,.076)],tape)
            rounded(name+'Shin')
        garment([(-.255,0,.045,.044),(-.21,0,.059,.053),(-.17,0,.055,.053),
                 (-.085,0,.066,.063),(.015,0,.056,.054)],color)
        garment([(-.262,0,.049,.048),(-.229,0,.049,.05)],color)
        rounded(name+'Cuff')
    oval(.012,0,-.296,.042,.029,.059,'c98967')
    for i in range(4):
        oval((i-1.5)*.018+.01,0,-.351+.007*abs(i-2),.01,.018,.042,'c98967')
    oval(.051,-.013,-.301,.016,.02,.038,'c98967')
    rounded('Hand')
    garment([(-.392,0,.069,.069),(-.34,0,.077,.073),(-.188,-.008,.081,.076),
             (-.08,0,.081,.078),(.018,0,.072,.067)],ink)
    rounded('Trouser')
    loft([(0,0,h,w,d) for h,w,d in [(.197,.11,.094),(.225,.119,.099),
        (.254,.115,.097),(.277,.104,.09),(.292,.065,.055),(.296,.009,.008)]],white)
    rounded('GalleyCap')


def protection(oval, loft, beam, box, rounded):
    trim, graphite, steel = '161d23','35434b','9ba7a7'
    # Independent curved polycarbonate lenses and gasket, with temple arms
    # extending behind the hearing protector's cushion.
    def lens(s,rim):
        rows = []
        for i in range(25):
            v = i/24
            y = .043+(.036+rim)*(2*v-1)
            h = (.021+rim)*max(.01,1-(2*v-1)**4)**.35
            rows.append((.116-7*(y-.007)**2-2*rim,s*y,.165+.007*v,.004,h))
        loft(rows[::s],trim if rim else '345669','y',20,.72)
    for s in (-1,1):
        lens(s,0)
    rounded('Visor')
    for s in (-1,1):
        lens(s,.0025)
        beam((.112,0,.178),(.112,s*.026,.181),.004,trim)
        beam((.075,s*.078,.181),(-.029,s*.084,.162),.004,trim)
        beam((.074,s*.081,.181),(.042,s*.083,.175),.0014,steel)
        oval(-.015,s*.073,.142,.02,.011,.034,'bc7754')
        for at,w,d,h,color in [
            (.084,.045,.014,.057,trim),(.1,.043,.015,.055,graphite),
            (.111,.04,.014,.051,'b73e13'),(.12,.036,.01,.046,'e56c20'),
            (.129,.022,.003,.027,trim)]:
            oval(-.016,s*at,.148,w,d,h,color)
        for f in (-1,1):
            beam((-.021,s*.106,.227),(-.016+f*.032,s*.131,.162),.0024,steel)
            oval(-.016+f*.032,s*.126,.162,.005,.006,.006,trim)
        box(-.021,s*.11,.221,.04,.016,.024,trim)
        for z in (.14,.147,.154):
            box(-.016,s*.132,z,.023,.002,.002,steel)
    # Curved boom and foam windscreen.
    points = [(0,-.125,.132),(.036,-.118,.111),(.083,-.087,.099),(.123,-.045,.097)]
    for a,b in zip(points,points[1:]):
        beam(a,b,.0026,trim)
    oval(.124,-.037,.097,.011,.019,.011,graphite)
    rounded('Headset')
    shell = 'ffb532'
    loft([(0,0,z,w,d) for z,w,d in [
        (.205,.115,.096),(.211,.12,.102),(.224,.119,.101),(.231,.115,.099),
        (.251,.111,.096),(.271,.102,.09),(.289,.084,.078),(.302,.058,.06),
        (.309,.026,.029),(.31,.005,.006)]],shell,sides=48)
    loft([(x,0,z,w,d) for x,z,w,d in [
        (.027,.199,.147,.107),(.027,.203,.148,.108),(.026,.205,.145,.107),
        (.004,.215,.12,.102)]],shell,sides=48,power=.83)
    for i in (-1,0,1):
        oval(.001,i*.031,.293,.079,.009,.021-.004*abs(i),shell)
    rounded('Hardhat')
    for s in (-1,1):
        for x in (-.05,-.034,-.018,0,.018):
            oval(x,s*(.096-1.9*x*x),.246,.005,.002,.002,graphite)
        beam((.047,s*.09,.231),(.078,s*.074,.231),.004,'e1e9e2')
    loft([(0,0,.202,.114,.095),(0,0,.209,.115,.097)],trim,sides=40)
    oval(.114,0,.24,.005,.022,.021,'183548')
    for s in (-1,1):
        beam((.119,0,.25),(.119,s*.013,.235),.002,'ece4ca')
    rounded('HelmetTrim')
