# 合歡山公路（台 14 甲線，昆陽前的髮夾彎 → 武嶺 → 小風口）專用的路形與地形處理，由 gen.py 呼叫
import math,numpy as np
from PIL import Image,ImageDraw
from paths import M
WAYS=[230126537,775079329,450762825,325390960,512264680,775079328,1120383106] # 台 14 甲由霧社到大禹嶺的 OSM 路段，依序相接（用最短路徑會在髮夾彎抄近路）
KM=(27200,36650)   # 取用的真實里程（公尺，自霧社起算）
BASE=2880          # 高度基準：遊戲高度 0 ＝ 海拔 2880 公尺
WULING=3275
def arc(cx,cz,R,a0,a1,n=14): return [(cx+R*math.cos(math.radians(a0+(a1-a0)*i/n)),cz+R*math.sin(math.radians(a0+(a1-a0)*i/n))) for i in range(n+1)] # 0°=東、90°=南
def line(a,b,step=8):
    n=max(1,int(math.dist(a,b)/step)); return [(a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n) for i in range(n+1)]
# 三處髮夾彎就地放寬：真實迴轉半徑只有 12～25 m，這裡改成約 40 m，上下兩層路隔開 80 m 以上；其餘照真實路形
R=41
KUNYANG=[(-1233,2644),(-1195,2672),(-1165,2700)]+arc(-1135,2675,38,140,90,5)+line((-1120,2713),(-935,2713))+arc(-930,2713-R,R,90,-90)+line((-935,2713-2*R),(-1090,2713-2*R))+arc(-1095,2713-3*R,R,90,270)+line((-1090,2713-4*R),(-800,2713-4*R))+arc(-795,2713-5*R,R,90,-42)+[(-792,2466),(-820,2436)]
LOOP=[(390,-1509),(366,-1555),(341,-1589),(330,-1630),(318,-1672),(296,-1712)]+arc(222,-1805,42,62,90,4)+arc(215,-1805,42,90,270)+line((222,-1847),(300,-1847))+arc(312,-1803,44,-90,0,8)+[(360,-1775),(372,-1740),(396,-1690),(428,-1645),(465,-1611)]
SOUTH=[(465,-1611),(500,-1575),(527,-1537),(542,-1490),(549,-1440)]+arc(589,-1425,40,175,5)+[(640,-1462),(672,-1500),(709,-1533)]
def path(E,la,lo):
    W={w['id']:w for w in E if w['type']=='way'}; P=[]
    for i in WAYS:
        g=[M(p['lat'],p['lon'],la,lo) for p in W[i]['geometry']]
        if P and math.dist(g[0],P[-1])>math.dist(g[-1],P[-1]): g.reverse()
        P+=g[1:] if P else g
    P=np.array(P); D=np.r_[0,np.cumsum(np.hypot(*np.diff(P,axis=0).T))]; print('full road %.1f km'%(D[-1]/1000))
    t=np.r_[KM[0],D[(D>KM[0])&(D<KM[1])],KM[1]]; raw=[(float(np.interp(s,D,P[:,0])),float(np.interp(s,D,P[:,1]))) for s in t]
    out=[]; lo_=KM[0]
    for a,b,S in ((27810,29060,KUNYANG),(34500,35300,LOOP),(35300,35810,SOUTH)):
        out+=[p for p,s in zip(raw,t) if lo_<=s<a]+[tuple(map(float,p)) for p in S]; lo_=b+1
    return out+[p for p,s in zip(raw,t) if s>=lo_]
def smoothstep(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def profile(h,sm,iw,G=.11):
    """路面高程：抹掉高程圖的雜訊（陡坡上誤差可達十幾公尺），坡度不超過 G，武嶺對齊 3275 m"""
    y=sm(np.maximum(h,0),14)
    for _ in range(3000):
        bad=np.abs(np.diff(y)/10)>G
        if not bad.any(): break
        y=np.where(np.convolve(np.r_[bad,False]|np.r_[False,bad],np.ones(9),'same')>0,sm(y,5),y)
    y=sm(y,6); i=np.arange(len(y)); d=WULING-BASE-y[iw]; print('武嶺 correction %.1f m'%d); y=y+d*np.exp(-((i-iw)/95.)**2)
    return sm(np.minimum(y,WULING-BASE+.3-.0035*(i-iw)**2*(np.abs(i-iw)<60)-12*(np.abs(i-iw)>=60)),5) # 武嶺是全線最高點
def condition(H,XX,ZZ,px,pz,e):
    """讓地形服貼真實路面：沿線的高差（路面－高程圖）向兩側內插，60 m 內完全修正，330 m 外不動"""
    out=H.copy(); f=np.c_[XX.ravel(),ZZ.ravel()]; o=out.ravel()
    for a in range(0,len(f),4000):
        q=f[a:a+4000]; d2=(q[:,0][:,None]-px[None])**2+(q[:,1][:,None]-pz[None])**2; w=(d2+150.)**-2.
        o[a:a+4000]+=(w*e[None]).sum(1)/w.sum(1)*(1-smoothstep(60,330,np.sqrt(d2.min(1))))
    return o.reshape(H.shape)
def areas(E,geom,kind): return [(geom(w),1) for w in E if w['type']=='way' and (w.get('tags')or{}).get('natural')==kind and len(w.get('geometry')or[])>2]
POI=dict(kunyang=(24.1225,121.2724),kunwc=(24.12318,121.27214),maintrail=(24.1336,121.2716),deck=(24.13712,121.27576),wuling=(24.1371,121.2761),wpark=(24.13729,121.27534),wwc=(24.13694,121.27636),easttrail=(24.1404,121.2862),ski=(24.13959,121.28748),songxue=(24.14083,121.28573),visitor=(24.14243,121.28452),jianshan=(24.1444,121.2836),shimentrail=(24.1461,121.2843),shimen=(24.1524,121.2845),kenan=(24.15373,121.2829),hq=(24.16211,121.28713),hqpark=(24.16159,121.28706),xiaofengkou=(24.1629,121.2881),xfpark=(24.16261,121.28827),northtrail=(24.16571,121.28935),mainpk=(24.14263,121.27122),eastpk=(24.1357,121.2811),northpk=(24.1815,121.2816),qilaiN=(24.1183,121.3345),qilai=(24.0865,121.3233))
