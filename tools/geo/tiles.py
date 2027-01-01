import math,os,urllib.request,concurrent.futures as cf
R={'kenting':(21.95,120.80,.36,.38,.10,.11),'r139':(23.96,120.62,.36,.55,.17,.10),'dapeng':(22.445,120.47,.30,.45,.05,.055),'hehuan':(24.10,121.22,.33,.36,.125,.13)}
def xy(lat,lon,z): n=2**z; return int((lon+180)/360*n), int((1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*n)
J=set()
for k,(la,lo,a,b,c,d) in R.items():
  for z,dy,dx in ((10,a,b),(13,c,d)):
    x0,y0=xy(la+dy,lo-dx,z); x1,y1=xy(la-dy,lo+dx,z)
    for x in range(x0,x1+1):
      for y in range(y0,y1+1): J.add((z,x,y))
os.makedirs('t',exist_ok=True)
def g(t):
  f='t/%d_%d_%d.png'%t
  if not os.path.exists(f):
    r=urllib.request.Request('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/%d/%d/%d.png'%t,headers={'User-Agent':'road-geometry-fetch/1.0'})
    open(f,'wb').write(urllib.request.urlopen(r,timeout=40).read())
with cf.ThreadPoolExecutor(12) as e: list(e.map(g,J))
print(len(J),'tiles')
