import bpy, math, random, sys
F=0.3048; LH=3.09; H=2.74; TP=LH+H; GAR=-0.36; GROUND=-0.39
OUT=sys.argv[sys.argv.index('--out')+1] if '--out' in sys.argv else '/home/claude/blend/out.png'
RES=int(sys.argv[sys.argv.index('--res')+1]) if '--res' in sys.argv else 640
SAM=int(sys.argv[sys.argv.index('--sam')+1]) if '--sam' in sys.argv else 48
DUSK='--dusk' in sys.argv
CAM=sys.argv[sys.argv.index('--cam')+1] if '--cam' in sys.argv else 'hero'
import os
TEX=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','public','assets','tex')+'/'
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene; sc.render.engine='CYCLES'
sc.cycles.device='CPU'; sc.cycles.samples=SAM; sc.cycles.use_adaptive_sampling=True
sc.cycles.use_denoising=True
ASP=float(sys.argv[sys.argv.index('--aspect')+1]) if '--aspect' in sys.argv else 0.625
sc.render.resolution_x=RES; sc.render.resolution_y=int(RES*ASP)
sc.render.image_settings.file_format='PNG'
sc.view_settings.view_transform='AgX'; sc.view_settings.exposure=-0.25; sc.view_settings.look='AgX - Base Contrast'
rnd=random.Random(7)

def wx(x): return (44-x)*F
def wy(y): return y*F   # plan y -> world y (front = +y)

def mat_img(name,img,scale,color=None,rough=0.8,nrm=None,nstr=1.0,metal=0.0):
    m=bpy.data.materials.new(name); m.use_nodes=True
    nt=m.node_tree; b=nt.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal
    tc=nt.nodes.new('ShaderNodeTexCoord'); mp=nt.nodes.new('ShaderNodeMapping')
    mp.inputs['Scale'].default_value=(scale,scale,scale)
    nt.links.new(tc.outputs['Object'],mp.inputs['Vector'])
    ti=nt.nodes.new('ShaderNodeTexImage'); ti.image=bpy.data.images.load(TEX+img); ti.projection='BOX'; ti.projection_blend=0.3
    nt.links.new(mp.outputs['Vector'],ti.inputs['Vector'])
    if color:
        mix=nt.nodes.new('ShaderNodeMix'); mix.data_type='RGBA'; mix.blend_type='MULTIPLY'; mix.inputs['Factor'].default_value=1.0
        mix.inputs[6].default_value=(1,1,1,1); nt.links.new(ti.outputs['Color'],mix.inputs[6])
        mix.inputs[7].default_value=(*color,1); nt.links.new(mix.outputs[2],b.inputs['Base Color'])
    else:
        nt.links.new(ti.outputs['Color'],b.inputs['Base Color'])
    if nrm:
        tn=nt.nodes.new('ShaderNodeTexImage'); tn.image=bpy.data.images.load(TEX+nrm); tn.image.colorspace_settings.name='Non-Color'
        tn.projection='BOX'; tn.projection_blend=0.3
        nt.links.new(mp.outputs['Vector'],tn.inputs['Vector'])
        nm=nt.nodes.new('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value=nstr
        nt.links.new(tn.outputs['Color'],nm.inputs['Color']); nt.links.new(nm.outputs['Normal'],b.inputs['Normal'])
    return m

def mat_plain(name,color,rough=0.8,metal=0.0,emit=0,anis=0):
    m=bpy.data.materials.new(name); m.use_nodes=True
    b=m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value=(*color,1); b.inputs['Roughness'].default_value=rough
    b.inputs['Metallic'].default_value=metal
    if anis: b.inputs['Anisotropic'].default_value=anis
    if emit:
        b.inputs['Emission Color'].default_value=(*color,1); b.inputs['Emission Strength'].default_value=emit
    return m

def srgb(h):
    h=h.lstrip('#'); v=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    return tuple(c/12.92 if c<=0.04045 else ((c+0.055)/1.055)**2.4 for c in v)

Mbrick=mat_img('brick','brick_col.jpg',0.6,rough=.85,nrm='brick_nrm.jpg',nstr=1.2)
Mlap=mat_img('lap','siding_col.jpg',0.55,rough=.75,nrm='siding_nrm.jpg')
Mshingle=mat_plain('shingle',srgb('37393f'),rough=.97)
_sn=Mshingle.node_tree; _sb=_sn.nodes['Principled BSDF']
_st=_sn.nodes.new('ShaderNodeTexImage'); _st.image=bpy.data.images.load(TEX+'shingle_nrm.jpg'); _st.image.colorspace_settings.name='Non-Color'; _st.projection='BOX'
_sc2=_sn.nodes.new('ShaderNodeTexCoord'); _sm=_sn.nodes.new('ShaderNodeMapping'); _sm.inputs['Scale'].default_value=(1,1,1)
_sn.links.new(_sc2.outputs['Object'],_sm.inputs['Vector']); _sn.links.new(_sm.outputs['Vector'],_st.inputs['Vector'])
_snm=_sn.nodes.new('ShaderNodeNormalMap'); _snm.inputs['Strength'].default_value=1.2
_sn.links.new(_st.outputs['Color'],_snm.inputs['Color']); _sn.links.new(_snm.outputs['Normal'],_sb.inputs['Normal'])
Mconc=mat_img('conc','concrete_col.jpg',3,color=srgb('bdbab2'),rough=.95,nrm='concrete_nrm.jpg',nstr=.5)
Mgrass=mat_img('grass','grass_col.jpg',2.2,color=(0.5,0.57,0.38),rough=1.0,nrm='grass_nrm.jpg',nstr=.8)
Mcedar=mat_img('cedar','walnut_col.jpg',0.7,color=srgb('c8905a'),rough=.6)
Mwalnut=mat_img('walnut','walnut_col.jpg',0.7,color=srgb('6b4a30'),rough=.65)
MgarD=mat_img('gard','walnut_col.jpg',0.9,color=srgb('c99a62'),rough=.5)
MgarT=mat_img('gart','walnut_col.jpg',0.9,color=srgb('8a5e33'),rough=.55)
Mbronze=mat_plain('bronze',srgb('6b4c33'),rough=.45,metal=.7,anis=.4)
Mtrim=mat_plain('trim',srgb('f4f2ee'),rough=.6)
Mblack=mat_plain('black',srgb('17191c'),rough=.4)
Mglass=mat_plain('glass',srgb('cfd8dc'),rough=.04)
_g=Mglass.node_tree.nodes['Principled BSDF']
_g.inputs['Transmission Weight'].default_value=0.85
_g.inputs['IOR'].default_value=1.45
Mglow=mat_plain('glow',srgb('ffd9a0'),emit=18)
Mbark=mat_plain('bark',srgb('5e4a3a'),rough=1)
MleafT=mat_plain('leafT',srgb('44633a'),rough=1)
Mclay=mat_plain('clay',srgb('9d5a3c'),rough=.9)
def mat_canopy(name,c1,c2):
    m=bpy.data.materials.new(name); m.use_nodes=True
    nt=m.node_tree; b=nt.nodes['Principled BSDF']; b.inputs['Roughness'].default_value=1.0
    tc=nt.nodes.new('ShaderNodeTexCoord')
    nz=nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value=9; nz.inputs['Detail'].default_value=6
    nt.links.new(tc.outputs['Object'],nz.inputs['Vector'])
    ramp=nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position=0.35; ramp.color_ramp.elements[0].color=(*srgb(c1),1)
    ramp.color_ramp.elements[1].position=0.65; ramp.color_ramp.elements[1].color=(*srgb(c2),1)
    nt.links.new(nz.outputs['Fac'],ramp.inputs['Fac']); nt.links.new(ramp.outputs['Color'],b.inputs['Base Color'])
    bp=nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=0.7
    nt.links.new(nz.outputs['Fac'],bp.inputs['Height']); nt.links.new(bp.outputs['Normal'],b.inputs['Normal'])
    return m
Mfall=[mat_canopy('f0','8a4312','d97a28'),mat_canopy('f1','7a2413','c84f26'),mat_canopy('f2','a86a14','e8b84a'),mat_canopy('f3','833413','d2692c')]
Mmum=[mat_plain('m'+str(i),srgb(c),rough=1) for i,c in enumerate(['d2691e','b33a28','d9a62e'])]
MpumpO=mat_plain('pO',srgb('d5641f'),rough=.6); MpumpW=mat_plain('pW',srgb('e8e2d2'),rough=.65)
Mburg=mat_plain('burg',srgb('5f2430'),rough=1); Mshrub=mat_plain('shr',srgb('4c6b35'),rough=1)

def box(mat,x0,x1,y0,y1,z0,z1,name='b'):
    x0,x1=min(x0,x1),max(x0,x1); y0,y1=min(y0,y1),max(y0,y1); z0,z1=min(z0,z1),max(z0,z1)
    bpy.ops.mesh.primitive_cube_add(size=2,location=((x0+x1)/2,(y0+y1)/2,(z0+z1)/2))
    o=bpy.context.object; o.scale=((x1-x0)/2,(y1-y0)/2,(z1-z0)/2); o.name=name
    o.data.materials.append(mat); return o
def boxm(mat,cx,cy,cz,sx,sy,sz,rot=(0,0,0)):
    bpy.ops.mesh.primitive_cube_add(size=2,location=(cx,cy,cz),rotation=rot)
    o=bpy.context.object; o.scale=(sx/2,sy/2,sz/2); o.data.materials.append(mat); return o
def prism(mat,x0,x1,y0,y1,zb,ridge_y,zr,name='roof'):
    # gable prism: ridge along x at y=ridge_y height zr, eaves at y0,y1 height zb
    import bmesh
    me=bpy.data.meshes.new(name); ob=bpy.data.objects.new(name,me); bpy.context.collection.objects.link(ob)
    bm=bmesh.new()
    vs=[]
    for x in (x0,x1):
        a=bm.verts.new((x,y0,zb)); b=bm.verts.new((x,ridge_y,zr)); c=bm.verts.new((x,y1,zb))
        vs.append((a,b,c))
    (a0,b0,c0),(a1,b1,c1)=vs
    bm.faces.new((a0,b0,b1,a1)); bm.faces.new((b0,c0,c1,b1)); bm.faces.new((a0,c0,c1,a1)); 
    bm.faces.new((a0,b0,c0)); bm.faces.new((a1,b1,c1))
    bm.to_mesh(me); bm.free(); ob.data.materials.append(mat); return ob
def prismX(mat,y0,y1,x0,x1,zb,ridge_x,zr,name='roofx',th=0.16):
    for xa in (x0,x1):
        L=math.hypot(ridge_x-xa,zr-zb)+0.1
        ang=math.atan2(zr-zb,ridge_x-xa)
        boxm(mat,(xa+ridge_x)/2,(y0+y1)/2,(zb+zr)/2+th/2,L,abs(y1-y0),th,rot=(0,-ang,0))

# ---------- ground ----------
box(Mgrass,-150,170,-120,260,GROUND-0.25,GROUND,'lawn')
Mforest=mat_plain('forest',srgb('5d6b3f'),rough=1)
Mforest2=mat_plain('forest2',srgb('77683a'),rough=1)
for i in range(26):
    fx=-140+i*11.5+rnd.random()*6; fy=170+rnd.random()*40
    bpy.ops.mesh.primitive_uv_sphere_add(radius=6+rnd.random()*5,location=(fx,fy,GROUND+3+rnd.random()*3))
    o=bpy.context.object; o.scale=(1,1,0.75); bpy.ops.object.shade_smooth()
    o.data.materials.append(Mfall[rnd.randrange(4)] if rnd.random()<0.75 else Mforest)
for i in range(60):
    fx=-180+i*6.5+rnd.random()*5; fy=-45-rnd.random()*35
    rr2=2.5+rnd.random()*2.5
    bpy.ops.mesh.primitive_uv_sphere_add(radius=rr2,location=(fx,fy,GROUND+rr2*0.8))
    o=bpy.context.object; o.scale=(1,1,0.8); bpy.ops.object.shade_smooth()
    o.data.materials.append(Mfall[rnd.randrange(4)] if rnd.random()<0.7 else Mforest)
    if rnd.random()<0.5:
        boxm(Mbark,fx+rnd.random(),fy,GROUND+rr2*0.35,0.25,0.25,rr2*0.9)
box(Mconc,wx(1.5),wx(19.5),wy(34.3),wy(78),GROUND+0.004,GROUND+0.016,'drive')   # driveway
box(Mconc,wx(23.2),wx(29.8),wy(38.9),wy(62),GROUND+0.004,GROUND+0.014,'walk')
Mjoint=mat_plain('joint',srgb('c3c0b8'),rough=.95)
for jy in (41,48,55,62,69): box(Mjoint,wx(1.7),wx(19.3),wy(jy)-0.02,wy(jy)+0.02,GROUND+0.0165,GROUND+0.0185)
box(Mjoint,wx(10.46),wx(10.54),wy(34.5),wy(69),GROUND+0.0165,GROUND+0.0185)

# ---------- walls ----------
def wall_with_openings(mat,x0,x1,y0,y1,z0,z1,openings,axis='x'):
    x0,x1=min(x0,x1),max(x0,x1); y0,y1=min(y0,y1),max(y0,y1)
    openings=[(min(a0,a1),max(a0,a1),zb,zt) for a0,a1,zb,zt in openings]
    cuts=[(x0 if axis=='x' else y0)]
    for a0,a1,zb,zt in sorted(openings): cuts+= [a0,a1]
    cuts.append(x1 if axis=='x' else y1)
    for i in range(0,len(cuts),2):
        if cuts[i+1]-cuts[i]<0.01: continue
        if axis=='x': box(mat,cuts[i],cuts[i+1],y0,y1,z0,z1)
        else: box(mat,x0,x1,cuts[i],cuts[i+1],z0,z1)
    for a0,a1,zb,zt in openings:
        if zb>z0+0.01:
            if axis=='x': box(mat,a0,a1,y0,y1,z0,zb)
            else: box(mat,x0,x1,a0,a1,z0,zb)
        if zt<z1-0.01:
            if axis=='x': box(mat,a0,a1,y0,y1,zt,z1)
            else: box(mat,x0,x1,a0,a1,zt,z1)

MglowDay=mat_plain('glowday',srgb('ffd2a0'),emit=9)
Minner2=mat_plain('inner2',srgb('14161a'),rough=.6)
def win(x0,x1,y,zb,zt,axis='front',cols=None,rows=None,cedar=False,glow=False):
    w=abs(x1-x0); h=zt-zb
    if axis=='front':
        x0,x1=min(x0,x1),max(x0,x1); w=x1-x0
        box(Mtrim,x0-0.06,x1+0.06,y-0.02,y+0.06,zb-0.07,zt+0.07)
        box(Minner2,x0+0.015,x1-0.015,y+0.058,y+0.062,zb+0.015,zt-0.015)
        if DUSK or glow: box(Mglow if DUSK else MglowDay,x0+0.1,x1-0.1,y+0.0625,y+0.0635,zb+0.08,zt-0.08)
        box(Mglass,x0,x1,y+0.065,y+0.095,zb,zt)
        cols=cols or max(2,round(w/0.42)); rows=rows or max(2,round(h/0.55))
        for i in range(cols+1):
            boxm(Mblack,x0+w*i/cols,y+0.11,(zb+zt)/2,0.035,0.03,h+0.02)
        for j in range(rows+1):
            boxm(Mblack,(x0+x1)/2,y+0.11,zb+h*j/rows,w+0.02,0.03,0.035)
        boxm(Mblack,(x0+x1)/2,y+0.1,zt+0.015,w+0.06,0.035,0.05)
        boxm(Mblack,(x0+x1)/2,y+0.1,zb-0.015,w+0.06,0.035,0.05)
        boxm(Mblack,x0-0.015,y+0.1,(zb+zt)/2,0.05,0.035,h+0.08)
        boxm(Mblack,x1+0.015,y+0.1,(zb+zt)/2,0.05,0.035,h+0.08)
        if cedar:
            box(Mcedar,x0-0.12,x1+0.12,y+0.02,y+0.12,zt+0.05,zt+0.21)
            box(Mcedar,x0-0.16,x1+0.16,y+0.02,y+0.14,zt+0.21,zt+0.26)
            box(Mcedar,x0-0.10,x1+0.10,y+0.02,y+0.13,zb-0.13,zb-0.05)
            box(Mcedar,x0-0.10,x0-0.02,y+0.02,y+0.10,zb-0.05,zt+0.05)
            box(Mcedar,x1+0.02,x1+0.10,y+0.02,y+0.10,zb-0.05,zt+0.05)
    else: # side wall at x=y param; openings along y: reuse by swapping
        pass

# front wall lower (y=31.5): lap? brick. openings: door 23.8-26.8, window 33.5-41.5 (1.15-2.05)
FW=wy(31.5)
wall_with_openings(Mbrick,wx(0),wx(44),FW-0.12,FW,0,LH,[(wx(23.8),wx(26.8),0,2.1),(wx(33.5),wx(41.5),1.15,2.05)])
# front wall upper: brick wings + lap center
wall_with_openings(Mbrick,wx(0),wx(21),FW-0.12,FW,LH,TP,[])
wall_with_openings(Mlap,wx(21),wx(30.5),FW-0.11,FW+0.012,LH,TP,[(wx(21.8),wx(23.8),LH+0.8,LH+2.2),(wx(26.2),wx(28.2),LH+0.8,LH+2.2)])
wall_with_openings(Mbrick,wx(30.5),wx(44),FW-0.12,FW,LH,TP,[(wx(35.5),wx(39),LH+0.7,LH+2.3)])
# garage wing front (y=34) with garage door
GW=wy(34)
wall_with_openings(Mbrick,wx(0),wx(21),GW-0.12,GW,GAR,LH,[(wx(2.5),wx(18.5),GAR,GAR+2.13)])
# garage side walls + main side walls
box(Mbrick,wx(0)-0.12,wx(0),wy(0),wy(34),0,LH); box(Mbrick,wx(0)-0.12,wx(0),wy(0),wy(31.5),LH,TP)
wall_with_openings(Mbrick,wx(44),wx(44)+0.12,wy(0.5),wy(31.5),0,LH,[(wy(0.5),wy(6.5),0.85,2.1),(wy(10.5),wy(14.5),1.07,2.1),(wy(21.5),wy(27.5),0.85,2.1)],axis='y')
wall_with_openings(Mbrick,wx(44),wx(44)+0.12,wy(0),wy(31.5),LH,TP,[(wy(3),wy(8),LH+0.85,LH+2.1),(wy(21.5),wy(27.5),LH+0.85,LH+2.1)],axis='y')
box(Mbrick,wx(0),wx(44),wy(0)-0.12,wy(0),0,TP)   # rear
box(Mbrick,wx(32),wx(44),wy(-2)-0.12,wy(0),0,H)  # rear bay
box(Mbrick,wx(32)-0.12,wx(32),wy(-2),wy(0),0,H); box(Mbrick,wx(44),wx(44)+0.12,wy(-2),wy(0),0,H)
# side-wall windows: simple dark glass with trim on x=44 (visible in hero from right? camera from front-left; skip detail glass bars on sides)
for (yy0,yy1,zb,zt) in [(0.5,6.5,0.85,2.1),(10.5,14.5,1.07,2.1),(21.5,27.5,0.85,2.1)]:
    box(Mglass,wx(44)+0.1,wx(44)+0.14,wy(yy0),wy(yy1),zb,zt)
for (yy0,yy1,zb,zt) in [(3,8,LH+0.85,LH+2.1),(21.5,27.5,LH+0.85,LH+2.1)]:
    box(Mglass,wx(44)+0.1,wx(44)+0.14,wy(yy0),wy(yy1),zb,zt)

Minner=mat_plain('inner',srgb('23272c'),rough=.9)
box(Minner,wx(1),wx(43),wy(1),wy(30.5),0.1,TP-0.1,'core')
# interior glow planes behind lower front windows
box(Mglow if DUSK else Minner,wx(34),wx(41),FW-0.35,FW-0.3,1.2,2.0)

# front windows (detailed)
win(wx(33.5),wx(41.5),FW,1.15,2.05,cols=7,rows=2,glow=True)
win(wx(9),wx(12),wy(34)+0.02,LH+0.75,LH+2.55,cols=2,rows=4,cedar=True)
win(wx(21.8),wx(23.8),FW,LH+0.8,LH+2.2,cols=2,rows=3)
win(wx(26.2),wx(28.2),FW,LH+0.8,LH+2.2,cols=2,rows=3,glow=True)
win(wx(35.5),wx(39),FW,LH+0.7,LH+2.3,cols=3,rows=4,cedar=True,glow=True)

# front door: dark full-lite
box(Mtrim,wx(23.8)-0.06,wx(26.8)+0.06,FW-0.02,FW+0.08,0,2.16)
box(Mblack,wx(23.8),wx(26.8),FW+0.085,FW+0.13,0,2.1)
Mpane=mat_plain('pane',srgb('262b30'),rough=.32,metal=.05)
if DUSK:
    box(Minner2,wx(24.0),wx(26.6),FW+0.1305,FW+0.1315,0.2,1.98)
    Mglow2=mat_plain('glow2',srgb('ffd9a0'),emit=14)
    box(Mglow2,wx(24.6),wx(26.0),FW+0.132,FW+0.1325,0.5,1.75)
    box(Mglass,wx(24.05),wx(26.55),FW+0.134,FW+0.138,0.25,1.95)
else:
    box(Mpane,wx(24.05),wx(26.55),FW+0.134,FW+0.138,0.25,1.95)
boxm(Mblack,min(wx(24.05),wx(26.55))+0.06,FW+0.15,1.05,0.03,0.03,0.25)

# garage door carriage
gx0,gx1=sorted((wx(2.5),wx(18.5))); gz0,gz1=GAR,GAR+2.13; secH=2.13/4; pw=(gx1-gx0-0.12)/4
box(MgarD,gx0,gx1,GW-0.06,GW-0.01,gz0,gz1)
for k in range(4):
    cx=gx0+0.06+pw*(k+0.5)
    box(Mglass,cx-pw/2+0.1,cx+pw/2-0.1,GW-0.012,GW-0.008,gz0+3*secH+0.0,gz0+4*secH-0.12)
    for mcol in (-1,0,1):
        boxm(MgarT,cx+mcol*(pw-0.24)/3.1,GW-0.005,gz0+3.5*secH,0.04,0.02,secH-0.28)
    boxm(MgarT,cx,GW-0.005,gz0+3*secH+0.02,pw-0.1,0.02,0.06); boxm(MgarT,cx,GW-0.005,gz0+4*secH-0.08,pw-0.1,0.02,0.06)
    bh=3*secH-0.14; by=gz0+0.07; ang=math.atan2(pw-0.27,bh-0.2); dl=math.hypot(pw-0.27,bh-0.2)
    boxm(MgarT,cx-pw/2+0.09,GW-0.005,by+bh/2,0.06,0.02,bh); boxm(MgarT,cx+pw/2-0.09,GW-0.005,by+bh/2,0.06,0.02,bh)
    boxm(MgarT,cx,GW-0.005,by+0.03,pw-0.1,0.02,0.06); boxm(MgarT,cx,GW-0.005,by+bh-0.03,pw-0.1,0.02,0.06)
    boxm(MgarT,cx,GW-0.003,by+bh/2,0.075,0.018,dl-0.1,rot=(0,ang,0))
    boxm(MgarT,cx,GW-0.003,by+bh/2,0.075,0.018,dl-0.1,rot=(0,-ang,0))
box(Mtrim,gx0-0.08,gx1+0.08,GW-0.05,GW+0.02,gz1,gz1+0.12)

# ---------- roofs ----------
p=8/12; oh=1.2
hE=TP-oh*F*p; hR=TP+15.75*F*p
prism(Mshingle,wx(-1.2),wx(45.2),wy(-oh),wy(31.5+oh),hE,wy(15.75),hR)
# gable prisms on front
for xc,hw,yb,p2,e,fz in ((10.5,10.5,16,1.35,LH+0.15,34),(37,7,21,1.3,LH+1.2,31.5)):
    r=e+(hw+1)*F*p2
    prismX(Mshingle,wy(yb),wy(fz+1.2),wx(xc-hw-1),wx(xc+hw+1),e,wx(xc),r)
    # gable face
    import bmesh
    me=bpy.data.meshes.new('gf'); ob=bpy.data.objects.new('gf',me); bpy.context.collection.objects.link(ob)
    bm=bmesh.new(); Z=wy(fz)+0.02
    a=bm.verts.new((wx(xc-hw),Z,e)); b=bm.verts.new((wx(xc+hw),Z,e)); c=bm.verts.new((wx(xc),Z,r-0.04))
    a2=bm.verts.new((wx(xc-hw),Z-0.3,e)); b2=bm.verts.new((wx(xc+hw),Z-0.3,e)); c2=bm.verts.new((wx(xc),Z-0.3,r-0.04))
    bm.faces.new((a,b,c)); bm.faces.new((a2,b2,c2)); bm.faces.new((a,b,b2,a2)); bm.faces.new((a,c,c2,a2)); bm.faces.new((b,c,c2,b2))
    bm.to_mesh(me); bm.free(); ob.data.materials.append(Mbrick)
    if fz>32: box(Mbrick,wx(xc-hw),wx(xc+hw),wy(fz)-0.3,wy(fz)+0.02,LH-0.05,e+0.05)
    boxm(Mcedar,wx(xc),wy(31.5)+0.06,r-1.15,0.5,0.1,0.7)
# bronze awnings
def shed(mat,x0,x1,yF,yB,zF,zB,th=0.05):
    x0,x1=min(x0,x1),max(x0,x1)
    import bmesh
    me=bpy.data.meshes.new('shed'); ob=bpy.data.objects.new('shed',me); bpy.context.collection.objects.link(ob)
    bm=bmesh.new()
    v=[bm.verts.new(q) for q in [(x0,yF,zF),(x1,yF,zF),(x1,yB,zB),(x0,yB,zB),
                                  (x0,yF,zF+th),(x1,yF,zF+th),(x1,yB,zB+th),(x0,yB,zB+th)]]
    for idx in [(0,1,2,3),(4,5,6,7),(0,1,5,4),(2,3,7,6),(0,3,7,4),(1,2,6,5)]:
        bm.faces.new([v[i] for i in idx])
    bm.to_mesh(me); bm.free(); ob.data.materials.append(mat)
    n=max(3,int((x1-x0)/0.45))
    for i in range(n+1):
        xx=x0+(x1-x0)*i/n
        L=math.hypot((yF-yB),(zB-zF))
        boxm(mat,xx,(yF+yB)/2,(zF+zB)/2+th+0.012,0.03,0.03,L*0.98,rot=(math.atan2(yF-yB,zB-zF),0,0))
    return ob
shed(Mbronze,wx(1.7),wx(19.3),wy(35.15),wy(33.95),2.18,2.82)
Mgutter=mat_plain('gutter',srgb('3c3b39'),rough=.6,metal=.3)
box(Mgutter,wx(-1.2),wx(45.2),wy(32.6),wy(32.8),hE-0.2,hE-0.03)
shed(Mbronze,wx(20.5),wx(32.5),wy(37.4),wy(31.5),H+0.14,LH+0.5)
# porch posts/beam/slab/steps
for px in (21.7,31.3):
    boxm(Mwalnut,wx(px),wy(36.1),H/2,0.17,0.17,H+0.02); box(Mbrick,wx(px)-0.17,wx(px)+0.17,wy(36.1)-0.17,wy(36.1)+0.17,GROUND,0.5)
box(Mwalnut,wx(21.7)-0.15,wx(31.3)+0.15,wy(36.1)-0.1,wy(36.1)+0.1,H-0.1,H+0.14)
box(Mconc,wx(21),wx(32),wy(31.5),wy(36.5),GROUND,0.02,'porch')
Mstep=mat_img('step','walnut_col.jpg',0.8,color=srgb('9b6b3f'),rough=.68)
box(Mstep,wx(23),wx(30),wy(36.5),wy(37.3),GROUND,-0.09)
box(Mstep,wx(23),wx(30),wy(37.3),wy(38.1),GROUND,-0.19)
box(Mstep,wx(23),wx(30),wy(38.1),wy(38.9),GROUND,-0.29)
# sconces
for sx,sy in ((22.9,31.6),(27.7,31.6),(1.2,34.1),(19.8,34.1)):
    boxm(Mblack,wx(sx),wy(sy)+0.12 if sy>33 else wy(31.5)+0.12,2.2,0.18,0.14,0.34)
    boxm(Mglow,wx(sx),(wy(sy)+0.12 if sy>33 else wy(31.5)+0.12),2.18,0.1,0.08,0.2)

# ---------- yard ----------
def blobobj(mat,r,cx,cy,cz,squash=0.85):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r,location=(cx,cy,cz),segments=24,ring_count=16)
    o=bpy.context.object; o.scale=(1,1,squash)
    md=o.modifiers.new('d','DISPLACE'); t=bpy.data.textures.new('n','CLOUDS'); t.noise_scale=r*0.3
    md.texture=t; md.strength=r*0.75
    md2=o.modifiers.new('d2','DISPLACE'); t2=bpy.data.textures.new('n2','CLOUDS'); t2.noise_scale=r*0.12
    md2.texture=t2; md2.strength=r*0.2
    bpy.ops.object.shade_smooth(); o.data.materials.append(mat); return o

leafmesh=None
def mk_leaf():
    global leafmesh
    bpy.ops.mesh.primitive_plane_add(size=0.14)
    o=bpy.context.object
    m=mat_plain('leafP',srgb('c0671f'),rough=1)
    nt=m.node_tree; b=nt.nodes['Principled BSDF']
    oi=nt.nodes.new('ShaderNodeObjectInfo'); hu=nt.nodes.new('ShaderNodeHueSaturation')
    hu.inputs['Color'].default_value=(*srgb('c0671f'),1)
    ramp=nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].color=(*srgb('a63c1d'),1); ramp.color_ramp.elements[1].color=(*srgb('d9a62e'),1)
    nt.links.new(oi.outputs['Random'],ramp.inputs['Fac']); nt.links.new(ramp.outputs['Color'],b.inputs['Base Color'])
    b.inputs['Roughness'].default_value=1.0
    o.data.materials.append(m); o.hide_render=False; o.location=(0,-50,-5)
    leafmesh=o; return o
mk_leaf()

def canopy_particles(o,count):
    ps=o.modifiers.new('p','PARTICLE_SYSTEM').particle_system
    st=ps.settings; st.type='HAIR'; st.count=count; st.hair_length=0.08
    st.render_type='OBJECT'; st.instance_object=leafmesh
    st.particle_size=1.0; st.size_random=0.6; st.use_rotations=True; st.rotation_mode='NOR'; st.phase_factor_random=2.0; st.rotation_factor_random=1.0

def maple(x,y,sc):
    cx,cy=wx(x),wy(y)
    bpy.ops.mesh.primitive_cone_add(radius1=0.17*sc,radius2=0.07*sc,depth=2.2*sc,location=(cx,cy,GROUND+1.1*sc),vertices=10)
    bpy.context.object.data.materials.append(Mbark)
    base=rnd.randrange(4)
    bl=blobobj(Mfall[base],1.0*sc,cx,cy,GROUND+2.7*sc,0.85); canopy_particles(bl,700)
    for i in range(5):
        a=i/5*6.283+rnd.random()*0.8; d=(0.45+rnd.random()*0.3)*sc
        m=Mfall[(base+(1 if rnd.random()<0.35 else 0))%4]
        b2=blobobj(m,(0.55+rnd.random()*0.3)*sc,cx+math.cos(a)*d,cy+math.sin(a)*d,GROUND+(2.3+rnd.random()*0.9)*sc,0.82)
        canopy_particles(b2,400)

for x,y,scl in ((-8,44,1.15),(-11,32,0.9),(50,44,1.2),(52.5,27,0.95),(-16,58,1.35),(56,60,1.4),(-12,18,0.95),(52,12,0.9),(-6,6,1.0),(49,4,1.0)):
    maple(x,y,scl)

def mum(x,y,mi):
    cx,cy=wx(x),wy(y)
    bpy.ops.mesh.primitive_cylinder_add(radius=0.13,depth=0.24,location=(cx,cy,GROUND+0.12),vertices=16)
    bpy.context.object.data.materials.append(Mclay)
    blobobj(Mmum[mi],0.21,cx,cy,GROUND+0.34,0.72)
def pumpkin(x,y,s,m):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=s,location=(wx(x),wy(y),GROUND+s*0.6))
    o=bpy.context.object; o.scale=(1,1,0.68); bpy.ops.object.shade_smooth(); o.data.materials.append(m)
    boxm(Mbark,wx(x),wy(y),GROUND+s*1.05,0.025,0.025,s*0.45)
def shrub(x,y,r,m=None): blobobj(m or Mshrub,r,wx(x),wy(y),GROUND+r*0.62,0.8)
def topiary(x,y):
    boxm(Mbark,wx(x),wy(y),GROUND+1.15,0.08,0.08,2.3)
    k=0
    for h,r in ((0.35,0.5),(0.78,0.44),(1.18,0.38),(1.55,0.32),(1.88,0.26),(2.16,0.2),(2.38,0.14)):
        off=0.08*(1 if k%2 else -1); k+=1
        blobobj(MleafT,r,wx(x)+off,wy(y)-off*0.6,GROUND+h,0.6)

def mumP(x,y,mi,ph,r):
    cx,cy=wx(x),wy(y)
    bpy.ops.mesh.primitive_cylinder_add(radius=0.1+ph*0.3,depth=ph,location=(cx,cy,GROUND+ph/2),vertices=18)
    bpy.context.object.data.materials.append(Mclay)
    blobobj(Mmum[mi],r,cx,cy,GROUND+ph+r*0.5,0.72)
mumP(22.6,33.1,0,0.5,0.3);mum(23.2,32.5,1);pumpkin(21.9,32.8,0.17,MpumpO);mumP(30.9,32.9,0,0.5,0.3)
mumP(22.4,39.2,0,0.34,0.26);mumP(30.4,39.0,2,0.34,0.26)
pumpkin(22.9,37.5,0.16,MpumpO);pumpkin(23.25,38.2,0.12,MpumpW)
pumpkin(29.6,37.3,0.2,MpumpO);pumpkin(29.95,38.1,0.13,MpumpO);pumpkin(29.3,38.7,0.11,MpumpW)
mum(35.2,34.3,2);mum(41.6,34.2,0);mum(0.9,35.9,1)
topiary(32.4,33.1)
si=0
for px,py in ((33.6,33.6),(36,33.9),(38.4,33.6),(40.8,33.9),(43.2,33.6),(0.1,35.6)):
    shrub(px,py,0.42+rnd.random()*0.16,Mburg if si%3==1 else None); si+=1
shrub(30.9,38.1,0.3,Mburg); shrub(22.0,38.0,0.3)
# small red maple at the garage corner
boxm(Mbark,wx(-1.3),wy(36.3),GROUND+0.45,0.07,0.07,0.9)
for i in range(4):
    blobobj(Mfall[1],0.38+rnd.random()*0.12,wx(-1.3)+(rnd.random()-0.5)*0.5,wy(36.3)+(rnd.random()-0.5)*0.5,GROUND+0.95+rnd.random()*0.4,0.7)
# porch chairs
def chair(x,y,rot):
    cx,cy=wx(x),wy(y); rr=math.radians(rot)
    def cb(dx,dy,cz,sx,sy,sz,rx=0):
        wxp=cx+dx*math.cos(rr)-dy*math.sin(rr); wyp=cy+dx*math.sin(rr)+dy*math.cos(rr)
        boxm(Mcedar,wxp,wyp,cz,sx,sy,sz,rot=(rx,0,rr))
    for f in (-1,1):
        cb(f*0.24,0.17,0.21,0.045,0.045,0.42); cb(f*0.24,-0.21,0.5,0.05,0.05,1.0,rx=-0.1)
        cb(f*0.24,-0.02,0.42,0.045,0.44,0.04); cb(f*0.27,-0.02,0.58,0.055,0.52,0.04)
    cb(0,-0.02,0.44,0.46,0.44,0.04)
    for h in (0.66,0.8,0.94): cb(0,-0.235,h,0.43,0.028,0.1,rx=-0.1)
chair(28.1,33.2,-10); chair(29.5,33.4,8)
for i in range(140):
    lx=wx(rnd.uniform(-10,54)); ly=wy(rnd.uniform(36,78))
    bpy.ops.mesh.primitive_plane_add(size=0.08+rnd.random()*0.06,location=(lx,ly,GROUND+0.02),rotation=(0,0,rnd.random()*6.283))
    bpy.context.object.data.materials.append(Mfall[rnd.randrange(3)])
# scattered leaves
for cxx,cyy,rad,n in ((-7,42,4.5,160),(48.5,40,4.5,160),(-10,33,3.5,100),(5,44,6,70),(16,50,6,50),(33,40,4,60)):
    for i in range(n):
        a=rnd.random()*6.283; d=math.sqrt(rnd.random())*rad
        bpy.ops.mesh.primitive_plane_add(size=0.09+rnd.random()*0.06,location=(wx(cxx)+math.cos(a)*d,wy(cyy)+math.sin(a)*d,GROUND+0.02),rotation=(0,0,rnd.random()*6.283))
        o=bpy.context.object; o.data.materials.append(Mfall[rnd.randrange(3)])

# ---------- light & camera ----------
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True
bgn=w.node_tree.nodes['Background']; skyn=w.node_tree.nodes.new('ShaderNodeTexSky')
skyn.sky_type='MULTIPLE_SCATTERING'
sun=bpy.data.lights.new('sun','SUN'); so=bpy.data.objects.new('sun',sun); bpy.context.collection.objects.link(so)
if DUSK:
    skyn.sun_elevation=math.radians(4); skyn.sun_rotation=math.radians(140)
    try: skyn.sun_intensity=0.3
    except Exception: pass
    bgn.inputs['Strength'].default_value=0.12
    sun.energy=6; sun.angle=math.radians(2); sun.color=(1.0,0.55,0.3)
    so.rotation_euler=(math.radians(86),0,math.radians(140+180))
else:
    skyn.sun_elevation=math.radians(44); skyn.sun_rotation=math.radians(208)
    bgn.inputs['Strength'].default_value=0.068
    sun.energy=17; sun.angle=math.radians(0.6); sun.color=(1.0,0.89,0.74)
    so.rotation_euler=(math.radians(46),0,math.radians(208+180))
try: skyn.sun_disc=False
except Exception: pass
w.node_tree.links.new(skyn.outputs['Color'],bgn.inputs['Color'])
sc.cycles.pixel_filter_type='BLACKMAN_HARRIS'
cam=bpy.data.cameras.new('c'); cam.lens={'porch':35,'card':50}.get(CAM,68); co=bpy.data.objects.new('cam',cam); bpy.context.collection.objects.link(co)
import mathutils
if CAM=='hero': pos=(wx(22),wy(175),2.6); look=(wx(22.3),wy(31.5),3.3)
elif CAM=='card': pos=(wx(22),wy(185),2.4); look=(wx(22.3),wy(31.5),5.0)
elif CAM=='angle': pos=(wx(-26),wy(120),2.4); look=(wx(18),wy(31.5),3.2)
else: pos=(wx(30),wy(52),1.6); look=(wx(26),wy(33),2.2)
co.location=pos
d=mathutils.Vector(look)-mathutils.Vector(pos); co.rotation_euler=d.to_track_quat('-Z','Y').to_euler()
sc.camera=co
bpy.ops.render.render(write_still=True)
bpy.data.images['Render Result'].save_render(OUT)
print('rendered',OUT)
