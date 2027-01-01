import sys,math,json,zlib,base64,numpy as np
from PIL import Image,ImageDraw
from paths import *
key=sys.argv[1]
C={
 'kenting':dict(o=(21.935,120.81),hs=1/1.9,vs=.75,minR=40,cell=16,src='kt.json'),
 'r139':dict(o=(23.96,120.62),hs=1/3.35,vs=.5,minR=30,cell=24,src='r139.json'),
 'dapeng':dict(o=(22.445,120.47),hs=1/1.5,vs=1,minR=34,cell=9,src='dp.json'),
 'hehuan':dict(o=(24.145,121.28),hs=1,vs=1,minR=33,cell=18,src='hehuan.json')}[key]
if key=='hehuan': import hehuan as hh
la,lo=C['o']; hs=C['hs']; E=load(C['src'])
W=lambda a,b: tuple(v*hs for v in M(a,b,la,lo))
hw=[w for w in E if w['type']=='way' and (w.get('tags')or{}).get('highway')]
if key=='kenting':
    G,P=graph(hw,la,lo); raw=route(G,P,[(21.9628,120.7598),(21.9425,120.8045),(21.9335,120.8235),(21.9040,120.8525),(21.9640,120.8398)],la,lo)
elif key=='r139':
    G,P=graph(hw,la,lo); raw=route(G,P,[(24.0775,120.5455),(24.0530,120.584),(24.0195,120.599),(23.9685,120.6255),(23.9030,120.637),(23.8575,120.6295),(23.8392,120.6345)],la,lo)
    a=raw[-1]; b=M(23.8317,120.6325,la,lo); raw+= [tuple(a[k]+(b[k]-a[k])*t/6 for k in(0,1)) for t in range(1,8)]
elif key=='hehuan': raw=hh.path(E,la,lo)
else:
    ring=[w for w in hw if '鵬灣' in w['tags'].get('name','') or w['tags']['highway']=='tertiary']
    G,P=graph(ring,la,lo); raw=route(G,P,[(22.4560,120.4745),(22.4600,120.4600),(22.4522,120.4530),(22.4500,120.4550),(22.4395,120.4720),(22.4335,120.4835),(22.4420,120.4895),(22.4500,120.4878),(22.4550,120.4862)],la,lo)
    cx,cz=M(22.4545,120.4835,la,lo)
    circ=[(265,15),(200,45),(130,42),(80,8),(48,-45),(40,-80),(18,-108),(-15,-122),(-120,-157),(-230,-196),(-262,-203),(-300,-194),(-325,-160),(-326,-125),(-305,-90),(-280,-55),(-263,-15),(-256,40),(-252,150),(-248,300),(-243,440),(-239,560),(-235,625),(-215,655),(-175,663),(-60,668),(20,668),(60,640),(72,600),(55,560)]
    i=min(range(len(raw)),key=lambda i:math.dist(raw[i],(cx+300,cz+45))); raw=raw[:i]+[(cx+x,cz+z) for x,z in circ]
raw=np.array(raw)*hs
def resample(p,ds):
    d=np.r_[0,np.cumsum(np.hypot(*np.diff(p,axis=0).T))]; k=np.r_[True,np.diff(d)>1e-6]; p=p[k];d=d[k]
    n=int(d[-1]/ds); t=np.arange(n+1)*ds; return np.c_[np.interp(t,d,p[:,0]),np.interp(t,d,p[:,1])]
def curv(p,ds):
    th=np.unwrap(np.arctan2(np.diff(p[:,0]),np.diff(p[:,1]))); return np.r_[0,np.diff(th)/ds,0],th
p=resample(raw,4.); q=p.copy()
ker=np.array([1,4,6,4,1.])/16
for it in range(6000):
    pp=np.pad(q,((2,2),(0,0)),mode='edge'); 
    for e in (0,1): # linear extrapolate ends
        pp[0]=3*q[0]-2*q[1] if 0 else q[0]*3-q[1]*2; pp[1]=2*q[0]-q[1]; pp[-1]=q[-1]*3-q[-2]*2; pp[-2]=2*q[-1]-q[-2]
    sm=np.c_[np.convolve(pp[:,0],ker,'valid'),np.convolve(pp[:,1],ker,'valid')]
    k,_=curv(q,4.); bad=np.abs(k)>1/C['minR']
    if it>=12 and not bad.any(): break
    w=np.convolve(bad.astype(float),np.ones(15),'same')>0
    if it<12: w[:]=True
    q=np.where(w[:,None],sm,q)
    if it%20==19: q=resample(q,4.)
print(key,'smooth iters',it,'len raw %.0f -> %.0f'%(len(p)*4,len(q)*4),'dev max %.1f'%max(np.min(np.hypot(*(q-x).T)) for x in p[::10]))
# straighten the first 170 m for the grid
q=resample(q,2.)
A=10.; q=resample(q,A)
t0=q[17]-q[16]; t0/=np.hypot(*t0)
for i in range(17): q[i]=q[17]-t0*A*(17-i)
def bspline(q,sub=10):
    p=np.vstack([2*q[0]-q[1],q,2*q[-1]-q[-2]]); u=np.arange(sub)/sub
    B=np.stack([(1-u)**3,3*u**3-6*u**2+4,-3*u**3+3*u**2+3*u+1,u**3],1)/6
    o=np.concatenate([B@p[i:i+4] for i in range(len(p)-3)]+[(p[-3:]*np.array([[1],[4],[1]])/6).sum(0)[None]]); return resample(o,1.)
X=bspline(q); th=np.unwrap(np.arctan2(np.diff(X[:,0]),np.diff(X[:,1]))); print('L',len(X),'min R',1/np.max(np.abs(np.convolve(np.diff(th),np.ones(9)/9,'valid'))))
ctr=((X[:,0].min()+X[:,0].max())/2,(X[:,1].min()+X[:,1].max())/2)
# DEM
cache={}
def tile(z,x,y):
    if (z,x,y) not in cache:
        try: a=np.asarray(Image.open('t/%d_%d_%d.png'%(z,x,y)).convert('RGB')).astype(float); cache[z,x,y]=a[...,0]*256+a[...,1]+a[...,2]/256-32768
        except FileNotFoundError: cache[z,x,y]=None
    return cache[z,x,y]
def dem(XX,ZZ,z,miss=-60):
    lon=lo+XX/hs/(111320*math.cos(math.radians(la))); lat=la-ZZ/hs/110574; n=2**z*256
    px=(lon+180)/360*n-.5; py=(1-np.arcsinh(np.tan(np.radians(lat)))/math.pi)/2*n-.5
    out=np.full(XX.shape,float(miss)); x0=np.floor(px).astype(int);y0=np.floor(py).astype(int);fx=px-x0;fy=py-y0; acc=np.zeros(XX.shape); ok=np.ones(XX.shape,bool)
    for dx in(0,1):
        for dy in(0,1):
            xi=x0+dx;yi=y0+dy;v=np.zeros(XX.shape)
            for t in set(zip((xi//256).ravel(),(yi//256).ravel())):
                m=(xi//256==t[0])&(yi//256==t[1]);T=tile(z,*map(int,t))
                if T is None: ok[m]=False
                else: v[m]=T[yi[m]%256,xi[m]%256]
            acc+=v*(fx if dx else 1-fx)*(fy if dy else 1-fy)
    out[ok]=acc[ok]; return out
def blur(a,r):
    n=math.ceil(3*r);k=np.exp(-np.arange(-n,n+1)**2/(2*r*r)) if r>0 else np.ones(1);k/=k.sum();b=np.pad(a,((n,n),(n,n)),mode='edge')
    b=np.apply_along_axis(lambda v:np.convolve(v,k,'valid'),0,b);return np.apply_along_axis(lambda v:np.convolve(v,k,'valid'),1,b)
def edt(mask): # distance (cells) to nearest True
    INF=1e12;f=np.where(mask,0.,INF)
    def d1(f):
        n=len(f);d=np.empty(n);v=[0]*n;z=[0.]*(n+1);k=0;z[0]=-INF;z[1]=INF
        for q_ in range(1,n):
            s_=((f[q_]+q_*q_)-(f[v[k]]+v[k]**2))/(2*q_-2*v[k])
            while s_<=z[k]: k-=1; s_=((f[q_]+q_*q_)-(f[v[k]]+v[k]**2))/(2*q_-2*v[k])
            k+=1;v[k]=q_;z[k]=s_;z[k+1]=INF
        k=0
        for q_ in range(n):
            while z[k+1]<q_: k+=1
            d[q_]=(q_-v[k])**2+f[v[k]]
        return d
    f=np.apply_along_axis(d1,0,f);return np.sqrt(np.apply_along_axis(d1,1,f))
def grid(c,pad): 
    x0=math.floor((X[:,0].min()-pad)/c)*c;x1=X[:,0].max()+pad;z0=math.floor((X[:,1].min()-pad)/c)*c;z1=X[:,1].max()+pad
    nx=int((x1-x0)/c)+2;nz=int((z1-z0)/c)+2;return x0,z0,nx,nz,*np.meshgrid(x0+np.arange(nx)*c,z0+np.arange(nz)*c)
SS=4
def poly_mask(polys,x0,z0,nx,nz,c,fill=1,base=0):
    im=Image.new('L',(nx*SS,nz*SS),base);d=ImageDraw.Draw(im)
    for pl,v in polys: 
        if len(pl)>2: d.polygon([((x-x0)/c*SS+SS/2,(z-z0)/c*SS+SS/2) for x,z in pl],fill=v)
    return np.asarray(im)
def geom(w): return [W(g['lat'],g['lon']) for g in w.get('geometry') or []]
c=C['cell'];x0,z0,nx,nz,XX,ZZ=grid(c,520 if key!='r139' else 620)
fc=128 if key=='hehuan' else 256; fx0,fz0,fnx,fnz,FX,FZ=grid(fc,11500 if key=='hehuan' else 14600)
far=dem(FX,FZ,10); sea=far<=0
nb=lambda m:(m|np.roll(m,1,0)|np.roll(m,-1,0)|np.roll(m,1,1)|np.roll(m,-1,1))
l1=nb(~sea); l2=nb(l1); far=np.where(sea,np.where(l1,-6,np.where(l2,-24,-60)),np.maximum(far*C['vs'],2))
if key=='hehuan': # 遠山 128 m 一格；雲海底下看不到的山谷壓平，省資料量
    f13=dem(FX,FZ,13,-9999); far=np.maximum(np.where(f13>-9000,f13,dem(FX,FZ,10))-hh.BASE,2440-hh.BASE)
def sdf(land): # land bool at SS res -> signed distance metres on grid
    a=edt(land)-edt(~land); a=-a*c/SS; return a[SS//2::SS,SS//2::SS][:nz,:nx]
def coast_land(ways):
    # stitch coastline: flood from line; land = left of the direction
    im=Image.new('L',(nx*SS,nz*SS),0);d=ImageDraw.Draw(im)
    T=lambda p:((p[0]-x0)/c*SS+SS/2,(p[1]-z0)/c*SS+SS/2)
    for w in ways: d.line([T(p) for p in geom(w)],fill=255,width=1)
    seeds=[]
    for w in ways:
        g=[T(p) for p in geom(w)]
        for a,b in zip(g,g[1:]):
            L=math.dist(a,b)
            if L<6: continue
            mx,my=(a[0]+b[0])/2,(a[1]+b[1])/2; ux,uy=(b[0]-a[0])/L,(b[1]-a[1])/L
            seeds.append((int(mx+uy*3),int(my-ux*3),128)); seeds.append((int(mx-uy*3),int(my+ux*3),64)) # image y down: left = (uy,-ux)
    for sx,sy,v in seeds:
        if 0<=sx<im.width and 0<=sy<im.height and im.getpixel((sx,sy))==0: ImageDraw.floodfill(im,(sx,sy),v)
    a=np.asarray(im); print('coast px land',(a==128).mean(),'sea',(a==64).mean(),'unk',(a==0).mean()); im.save('coast_%s.png'%key); return (a!=64)
if key=='r139':
    H=dem(XX,ZZ,13)*C['vs']; H=blur(H,1)
elif key=='hehuan':
    H=blur(dem(XX,ZZ,13)-hh.BASE,.8)
elif key=='kenting':
    land=coast_land([w for w in E if (w.get('tags')or{}).get('natural')=='coastline']); D=sdf(land)
    H=blur(dem(XX,ZZ,13),1)*C['vs']; Hl=np.maximum(H,np.minimum(.4+D*.055,3.2)); 
    H=np.where(D>0,Hl,np.maximum(D*.06,-14)); 
else:
    cw=[w for w in E if (w.get('tags')or{}).get('natural')=='coastline']
    land=coast_land(cw).copy()
    pol=[(geom(w),1) for w in E if (w.get('tags')or{}).get('natural')=='water' and w['type']=='way']
    for w in E:
        if w['type']=='relation':
            for m in w.get('members',[]):
                if m.get('role')=='outer' and m.get('geometry'): pol.append(([W(g['lat'],g['lon']) for g in m['geometry']],1))
    wm=poly_mask(pol,x0,z0,nx,nz,c)>0
    # keep dikes between ponds: draw outlines as land
    im=Image.fromarray((wm*255).astype(np.uint8));d=ImageDraw.Draw(im)
    for pl,_ in pol:
        A_=0.5*abs(sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(pl,pl[1:]+pl[:1])))
        if A_<30000: d.line([((x-x0)/c*SS+SS/2,(z-z0)/c*SS+SS/2) for x,z in pl+pl[:1]],fill=0,width=3)
    wm=np.asarray(im)>127
    D=sdf(land&~wm); H=np.where(D>0,np.minimum(.3+D*.28,2.6),np.maximum(D*.16,-5))
bm=None
if key=='kenting':
    bp=[(geom(w),1) for w in E if (w.get('tags')or{}).get('natural')=='beach' and w['type']=='way']
    bm=poly_mask(bp,x0,z0,nx,nz,c)>0; bm=blur(bm.reshape(nz,SS,nx,SS).mean((1,3)).astype(float),1); bm=(np.clip(bm*2.2,0,1)*15).round(); print('beach cells',(bm>7).sum())
# road profile
si=np.arange(0,len(X),10); gx=(X[si,0]-x0)/c; gz=(X[si,1]-z0)/c
def bil(H,gx,gz):
    a=np.floor(gx).astype(int);b=np.floor(gz).astype(int);u=gx-a;v=gz-b;return (H[b,a]*(1-u)+H[b,a+1]*u)*(1-v)+(H[b+1,a]*(1-u)+H[b+1,a+1]*u)*v
y=bil(H,gx,gz)
if key=='kenting': y=np.maximum(y,4.6)+.6
if key=='dapeng':
    w0=[i*10 for i in range(len(y)) if y[i]<0.3]; print('path over water at',w0)
    y[:]=3.0; b0=int(np.mean([v for v in w0 if 1500<v<2600])/10); C['bridge']=b0*10
    d=np.abs(np.arange(len(y))*10.-b0*10); y+=np.where(d<330,17*(.5+.5*np.cos(np.pi*np.clip((d-30)/300,0,1))),0)
def sm(y,r):
    k=np.hanning(2*r+3)[1:-1];k/=k.sum();return np.convolve(np.pad(y,r,mode='edge'),k,'valid')
if key=='hehuan':
    p_=W(*hh.POI['wuling']); y=hh.profile(y,sm,int(np.hypot(X[si,0]-p_[0],X[si,1]-p_[1]).argmin()))
    for _ in range(3): H=hh.condition(H,XX,ZZ,X[si,0],X[si,1],y-bil(H,gx,gz))
    e_=y-bil(H,gx,gz); print('cut/fill left: max %.1f rms %.2f'%(np.abs(e_).max(),e_.std()))
    wood=poly_mask(hh.areas(E,geom,'wood'),x0,z0,nx,nz,c)>0; wood=(blur(wood.reshape(nz,SS,nx,SS).mean((1,3)).astype(float),.6)*15).round(); scree=poly_mask(hh.areas(E,geom,'scree'),x0,z0,nx,nz,c)>0; scree=(blur(scree.reshape(nz,SS,nx,SS).mean((1,3)).astype(float),.6)*15).round(); print('wood %.2f scree %.3f'%((wood>7).mean(),(scree>7).mean()))
elif key!='dapeng':
    G_=.085 if key=='r139' else .075
    y=sm(y,8)
    for _ in range(400):
        g=np.diff(y)/10; bad=np.abs(g)>G_
        if not bad.any(): break
        y=np.where(np.convolve(np.r_[bad,False]|np.r_[False,bad],np.ones(7),'same')>0,sm(y,4),y)
    y=sm(y,5)
print('road y',y.min(),y.max(),'max grade',np.abs(np.diff(y)/10).max())
# relative coordinates to track centre
def enc(a,q):
    b=np.round(a/q).astype(np.int32); r=b.copy(); r[:,1:]=b[:,1:]-b[:,:-1]; r[1:,1:]-=(b[:-1,1:]-b[:-1,:-1]); r[1:,0]=b[1:,0]-b[:-1,0]
    z_=np.where(r>=0,2*r,-2*r-1).astype(np.uint16); raw=(z_&255).astype(np.uint8).tobytes()+(z_>>8).astype(np.uint8).tobytes()
    co=zlib.compressobj(9,zlib.DEFLATED,-15); o=co.compress(raw)+co.flush(); return base64.b64encode(o).decode()
# far outside corridor quantise coarser
from math import dist
res=dict(p0=[round(float(q[0,0]-ctr[0]),2),round(float(q[0,1]-ctr[1]),2)],px=enc((q[:,0]-q[0,0])[None,:],.01),pz=enc((q[:,1]-q[0,1])[None,:],.01),np=len(q),vs=C['vs'],y=enc(y[None,:],.05),ny=len(y),
 g=[round(x0-ctr[0],2),round(z0-ctr[1],2),c,nx,nz],q=.2 if key in('r139','hehuan') else .1,f=[round(fx0-ctr[0],2),round(fz0-ctr[1],2),fc,fnx,fnz])
res['h']=enc(H,res['q']);res['fh']=enc(far,2.)
if 'bridge' in C: res['bridge']=C['bridge']
if key=='hehuan': res['alt0']=hh.BASE; res['w']=enc(wood,1); res['r']=enc(scree,1)
def ps(a,b):
    p_=W(a,b);d=np.hypot(X[:,0]-p_[0],X[:,1]-p_[1]);i=int(d.argmin());i=min(i,len(X)-2);t=X[i+1]-X[i];t/=np.hypot(*t);n=(t[1],-t[0]);v=(p_[0]-X[i,0],p_[1]-X[i,1]);return i,round(v[0]*n[0]+v[1]*n[1])
POI={'kenting':dict(npp=(21.9584,120.7512),nanwan=(21.9590,120.7635),dajian=(21.9588,120.7982),paifang=(21.9467,120.796),dajie0=(21.9470,120.7935),caesar=(21.943,120.8049),xiaowan=(21.9413,120.8047),dayuan=(21.9388,120.8155),sail=(21.9312,120.8238),shadao=(21.9150,120.8405),park=(21.9042,120.8507),light=(21.9022,120.8527),longpan=(21.9277,120.8477),fcs=(21.9405,120.8462),end=(21.957,120.8395)),
'r139':dict(paifang=(24.0771,120.5489),buddha=(24.0786,120.5489),yinhang=(24.0529,120.5878),t74=(24.0350,120.5900),huatan=(24.0195,120.599),fengshan=(23.9408,120.6376),r148=(23.9685,120.6255),sky=(23.9086,120.6316),hengshan=(23.9000,120.637),chishui=(23.8575,120.6295),shoutian=(23.8317,120.6309)),
'dapeng':dict(hq=(22.457,120.4788),nw=(22.4600,120.4600),bridge=(22.4502,120.4546),qingzhou=(22.4464,120.456),binwan=(22.4396,120.4749),marina=(22.4384,120.4757),se=(22.4335,120.4835),police=(22.4425,120.4922),kart=(22.4499,120.4868),track=(22.4553,120.481)),
'hehuan':hh.POI if key=='hehuan' else 0}[key]
if key=='dapeng':
    e=(cx+130,cz+42); POI['link']=(la-e[1]/110574,lo+e[0]/(111320*math.cos(math.radians(la)))); e=(cx-256,cz+40); POI['strait']=(la-e[1]/110574,lo+e[0]/(111320*math.cos(math.radians(la))))
for k,v in POI.items(): i,d=ps(*v); print('  POI',k,'s',i,'d',d,'y %.1f'%y[min(i//10,len(y)-1)])
res['poi']={k:[round(W(*v)[0]-ctr[0],1),round(W(*v)[1]-ctr[1],1)] for k,v in POI.items()}
if bm is not None: res['b']=enc(bm,1)
res['len']=len(X); js=json.dumps(res,separators=(',',':')); open('geo_%s.json'%key,'w').write(js); print('bytes',len(js),'grid',nx,nz,'far',fnx,fnz)
# preview
a=np.clip(H/ max(1,H.max())*200+40,0,255);im=np.stack([a*.8,a,a*.6],-1); im[H<0]=np.stack([H*0+20,120+H*6,190+H*3],-1)[H<0]
im=Image.fromarray(im.clip(0,255).astype(np.uint8)).resize((nx*3,nz*3));d=ImageDraw.Draw(im);d.line([((x-x0)/c*3,(z-z0)/c*3) for x,z in X[::5]],fill='red',width=2)
for i in range(0,len(X),500): d.text(((X[i,0]-x0)/c*3,(X[i,1]-z0)/c*3),str(i),fill='white')
for k,v in POI.items(): x,z=W(*v); d.text(((x-x0)/c*3,(z-z0)/c*3),k,fill='yellow')
im.thumbnail((1100,1100)); im.save('prev_%s.png'%key)
if key=='hehuan':
    print('profile', ' '.join('%d:%.0f'%(i*10,y[i]) for i in range(0,len(y),20))); g=np.diff(y)/10; print('grade per 400 m',' '.join('%d:%.0f%%'%(i*10,100*g[i:i+40].mean()) for i in range(0,len(g),40)),'peak at',int(y.argmax())*10,y.max())
