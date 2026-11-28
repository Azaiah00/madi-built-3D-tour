import json, numpy as np, time
from PIL import Image
P=json.load(open('plan.json')); F=0.3048; V=P['vol']; VS=V['vs']; NX,NY=V['nx'],V['ny']; HZ=np.array(V['hz'],np.float32); NZ=len(HZ)
X0,Y0=V['x0']*F,V['y0']*F; DOOR=2.03
PASS={'win':None,'door':(0,DOOR),'cased':(0,DOOR),'front':(0,DOOR),'ext':(0.05,2.0)}
def pieces(l):
    B=[];E=[]
    for w in [w for w in P['walls'] if w['l']==l]:
        ops=sorted([o for o in P['open'] if o['l']==l and o['a']==w['a'] and abs(o['c']-w['c'])<0.05 and o['t']>w['f'] and o['f']<w['t']],key=lambda o:o['f'])
        cur=w['f']-w['th']/2; segs=[]
        for o in ops:
            if o['f']>cur: segs.append((cur,o['f'],None))
            k=o['k']
            if k=='win': ps=(o.get('sill',0.85),o.get('head',2.1))
            elif k in PASS: ps=PASS[k]
            else: ps=None
            segs.append((o['f'],o['t'],ps)); cur=o['t']
            if w['ext'] and k in('win','ext','front'): E.append((w,o,ps))
        if w['t']+w['th']/2>cur: segs.append((cur,w['t']+w['th']/2,None))
        for f,t,ps in segs:
            a=(f*F,w['c']*F) if w['a']=='h' else (w['c']*F,f*F); b=(t*F,w['c']*F) if w['a']=='h' else (w['c']*F,t*F)
            B.append((a[0],a[1],b[0],b[1],ps[0] if ps else 1.0,ps[1] if ps else -1.0))
    return np.array(B,np.float32),E
def emit_samples(E):
    S=[]
    for w,o,ps in E:
        n=max(1,int(round((o['t']-o['f'])*F/0.3))); hs=np.linspace(ps[0],ps[1],4)[:-1]+(ps[1]-ps[0])/6
        A=((o['t']-o['f'])*F/n)*((ps[1]-ps[0])/3)
        for i in range(n):
            u=(o['f']+(o['t']-o['f'])*(i+0.5)/n)*F
            for h in hs:
                x,y=(u,w['c']*F) if w['a']=='h' else (w['c']*F,u)
                nx,ny=(0,-w['ext']) if w['a']=='h' else (-w['ext'],0)
                S.append((x,y,h,A,nx,ny))
    return np.array(S,np.float32)
def vis(p,e,B):
    # p (n,3) e (m,3) B (k,6) -> (n,m) bool
    r=e[None,:,:2]-p[:,None,:2]                      # n,m,2
    a=B[:,0:2]; s=B[:,2:4]-B[:,0:2]                  # k,2
    ap=a[None,None,:,:]-p[:,None,None,:2]            # n,1,k,2
    den=r[:,:,None,0]*s[None,None,:,1]-r[:,:,None,1]*s[None,None,:,0]
    den=np.where(np.abs(den)<1e-9,1e-9,den)
    t=(ap[...,0]*s[None,None,:,1]-ap[...,1]*s[None,None,:,0])/den
    u=(ap[...,0]*r[:,:,None,1]-ap[...,1]*r[:,:,None,0])/den
    hit=(t>1e-4)&(t<0.999)&(u>=0)&(u<=1)
    hz=p[:,None,None,2]+t*(e[None,:,None,2]-p[:,None,None,2])
    ok=(hz>=B[None,None,:,4])&(hz<=B[None,None,:,5])
    return ~np.any(hit&~ok,axis=2)
def accum(E6,idx,p,contrib,d):
    for k in range(3):
        E6[0,k][idx]+= (contrib*np.maximum(d[...,k],0)).sum(1)
        E6[1,k][idx]+= (contrib*np.maximum(-d[...,k],0)).sum(1)
xs=X0+(np.arange(NX)+0.5)*VS; ys=Y0+(np.arange(NY)+0.5)*VS
GX,GY=np.meshgrid(xs,ys)                             # NY,NX
def rect_mask(rs,pad=0):
    m=np.zeros((NY,NX),bool)
    for r in rs: m|=(GX>r[0]*F-pad)&(GX<r[2]*F+pad)&(GY>r[1]*F-pad)&(GY<r[3]*F+pad)
    return m
skyA=np.zeros((2*NZ,NY,NX,3),np.float32); skyB=np.zeros_like(skyA); lampA=np.zeros_like(skyA); lampB=np.zeros_like(skyA)
for l in (0,1):
    t0=time.time(); B,E=pieces(l); S=emit_samples(E)
    inside=rect_mask(P['inside'][str(l)])
    inwall=np.zeros((NY,NX),bool)
    for w in [w for w in P['walls'] if w['l']==l]:
        h=w['th']/2
        r=[w['f']-h,w['c']-h,w['t']+h,w['c']+h] if w['a']=='h' else [w['c']-h,w['f']-h,w['c']+h,w['t']+h]
        inwall|=(GX>r[0]*F)&(GX<r[2]*F)&(GY>r[1]*F)&(GY<r[3]*F)
    valid=inside&~inwall
    jj,ii=np.nonzero(valid); n=len(jj)
    pts=np.zeros((NZ*n,3),np.float32)
    for z in range(NZ): pts[z*n:(z+1)*n]=np.stack([GX[jj,ii],GY[jj,ii],np.full(n,HZ[z])],1)
    # lamps / cans as point emitters
    LE=[(c[0]*F,c[1]*F,2.68,1.5,1) for c in P['cans'][str(l)]]+[(q[1]*F,q[2]*F,q[3],q[4]*0.35,0) for q in P['lamps'] if q[0]==l]
    LE=np.array(LE,np.float32)
    Es=np.zeros((2,3,NZ*n),np.float32); El=np.zeros((2,3,NZ*n),np.float32)
    CH=120
    for c0 in range(0,NZ*n,CH):
        p=pts[c0:c0+CH]; idx=slice(c0,c0+len(p))
        d=S[None,:,:3]-p[:,None,:]; r2=np.maximum((d*d).sum(2),0.09); dn=d/np.sqrt(r2)[...,None]
        cosw=np.maximum(-(dn[...,0]*S[None,:,4]+dn[...,1]*S[None,:,5]),0)
        sm=np.clip((dn[...,2]+0.1)/0.25,0,1); sm=sm*sm*(3-2*sm); Lw=(0.45+0.55*sm)/np.pi
        con=Lw*S[None,:,3]*cosw/r2*vis(p,S[:,:3],B)
        accum(Es,idx,p,con,dn)
        d=LE[None,:,:3]-p[:,None,:]; r2=np.maximum((d*d).sum(2),0.12); dn=d/np.sqrt(r2)[...,None]
        ce=np.where(LE[None,:,4]>0,np.maximum(dn[...,2],0),1.0)
        con=LE[None,:,3]*ce/r2*vis(p,LE[:,:3],B)
        accum(El,idx,p,con,dn)
    # link masks for diffusion
    def links(dx,dy,h):
        a=np.stack([GX,GY],-1).reshape(-1,2); b=a+np.array([dx,dy],np.float32)*VS
        out=np.ones(len(a),bool)
        for k0 in range(0,len(a),4000):
            pa=np.concatenate([a[k0:k0+4000],np.full((len(a[k0:k0+4000]),1),h,np.float32)],1); pb=np.concatenate([b[k0:k0+4000],np.full((len(a[k0:k0+4000]),1),h,np.float32)],1)
            r=pb[:,:2]-pa[:,:2]; aa=B[:,0:2]; s=B[:,2:4]-B[:,0:2]; ap=aa[None]-pa[:,None,:2]
            den=r[:,None,0]*s[None,:,1]-r[:,None,1]*s[None,:,0]; den=np.where(np.abs(den)<1e-9,1e-9,den)
            t=(ap[...,0]*s[None,:,1]-ap[...,1]*s[None,:,0])/den; u=(ap[...,0]*r[:,None,1]-ap[...,1]*r[:,None,0])/den
            hit=(t>=0)&(t<=1)&(u>=0)&(u<=1); ok=(h>=B[None,:,4])&(h<=B[None,:,5])
            out[k0:k0+4000]=~np.any(hit&~ok,1)
        return out.reshape(NY,NX)
    def to_grid(E): 
        G=np.zeros((2,3,NZ,NY,NX),np.float32)
        for z in range(NZ): G[:,:,z,jj,ii]=E[:,:,z*n:(z+1)*n]
        return G
    def bounce(G,rho=0.6,it=140,al=0.16):
        Bc=rho*G.mean((0,1))                                   # NZ,NY,NX
        v=valid[None].repeat(NZ,0)
        ox=np.stack([links(1,0,h)&valid&np.roll(valid,-1,1) for h in HZ]); oy=np.stack([links(0,1,h)&valid&np.roll(valid,-1,0) for h in HZ])
        ox[:,:,-1]=False; oy[:,-1,:]=False
        for _ in range(it):
            fx=ox*(np.roll(Bc,-1,2)-Bc); fy=oy*(np.roll(Bc,-1,1)-Bc); fz=np.zeros_like(Bc); fz[:-1]=(Bc[1:]-Bc[:-1])*v[:-1]
            Bc=Bc+al*(fx-np.roll(fx,1,2)+fy-np.roll(fy,1,1)+fz-np.roll(fz,1,0)*np.concatenate([np.zeros((1,NY,NX)),np.ones((NZ-1,NY,NX))]))
        ind=Bc*1.9
        G=G.copy(); G+=ind[None,None]; G[1,2]+=0.5*ind; G[0,2]-=0.25*ind      # ceilings see the floor; floors see the darker ceiling
        return np.maximum(G,0)
    Gs=bounce(to_grid(Es)); Gl=bounce(to_grid(El))
    # outside + invalid fill
    porch=rect_mask([[21,31.5,32,36.5]]) if l==0 else np.zeros((NY,NX),bool)
    def finish(G,sky):
        out=np.zeros((NZ,NY,NX,6),np.float32)
        for s_ in (0,1):
            for k in range(3): out[...,s_*3+k]=G[s_,k]
        if sky:
            o_=np.array([0.11,0.11,0.16,0.11,0.11,0.07],np.float32)   # +x,+y,+up,-x,-y,-up
            om=~inside
            out[:,om]=o_; out[:,om&porch]=o_*0.55
        fill=inside&inwall
        for _ in range(3):
            acc=np.zeros_like(out); cnt=np.zeros((NZ,NY,NX,1),np.float32); ok=(~fill)[None,...,None].astype(np.float32)
            for dy in (-1,0,1):
                for dx in (-1,0,1):
                    acc+=np.roll(np.roll(out*ok,dy,1),dx,2); cnt+=np.roll(np.roll(ok,dy,1),dx,2)
            newv=acc/np.maximum(cnt,1); upd=fill&(cnt[0,...,0]>0)
            out[:,upd]=newv[:,upd]; fill=fill&~upd
        return out
    fs=finish(Gs,True); fl=finish(Gl,False)
    # channel order for textures: A=(+x,+up,+z south) B=(-x,-up,-z)
    skyA[l*NZ:(l+1)*NZ]=fs[...,[0,2,1]]; skyB[l*NZ:(l+1)*NZ]=fs[...,[3,5,4]]
    lampA[l*NZ:(l+1)*NZ]=fl[...,[0,2,1]]; lampB[l*NZ:(l+1)*NZ]=fl[...,[3,5,4]]
    print('level',l,'voxels',n*NZ,'emit',len(S),'block',len(B),'t',round(time.time()-t0,1),'sky mean/max inside',float(fs[:,valid].mean()),float(fs[:,valid].max()),'lamp mean/max',float(fl[:,valid].mean()),float(fl[:,valid].max()))
def save(vol,name,mx):
    v=np.sqrt(np.clip(vol/mx,0,1)); atlas=np.concatenate([v[z] for z in range(vol.shape[0])],axis=1)   # NY, NX*8, 3
    Image.fromarray((atlas*255+0.5).astype(np.uint8)).save('public/assets/'+name+'.png',optimize=True)
save(skyA,'vol_sky_a',1.0); save(skyB,'vol_sky_b',1.0); save(lampA,'vol_lamp_a',2.0); save(lampB,'vol_lamp_b',2.0)
# debug view: mean irradiance at h=1.0 for both levels
dbg=np.concatenate([np.sqrt(np.clip((skyA[1]+skyB[1]).mean(-1)/0.6,0,1)),np.sqrt(np.clip((skyA[5]+skyB[5]).mean(-1)/0.6,0,1)),np.sqrt(np.clip((lampA[1]+lampB[1]).mean(-1)/1.0,0,1)),np.sqrt(np.clip((lampA[5]+lampB[5]).mean(-1)/1.0,0,1))],1)
Image.fromarray((dbg*255).astype(np.uint8)).resize((NX*4*3,NY*3)).save('vol_debug.png')
