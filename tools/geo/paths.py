import json,math,heapq
from PIL import Image,ImageDraw
def load(f): return json.load(open(f,encoding='utf8'))['elements']
def M(lat,lon,la0,lo0): return ((lon-lo0)*111320*math.cos(math.radians(la0)),-(lat-la0)*110574)
def graph(ways,la0,lo0,oneway=False):
    G={};P={}
    for w in ways:
        g=w.get('geometry') or []; pr=None
        for p in g:
            k=(round(p['lat'],7),round(p['lon'],7)); P[k]=M(k[0],k[1],la0,lo0)
            if pr is not None:
                d=math.dist(P[k],P[pr]); G.setdefault(pr,[]).append((k,d))
                if not(oneway and w['tags'].get('oneway')=='yes'): G.setdefault(k,[]).append((pr,d))
                else: G.setdefault(k,[])
            pr=k
    B={}
    for k,p in P.items(): B.setdefault((int(p[0]//40),int(p[1]//40)),[]).append(k)
    for k,p in P.items():
        cx,cz=int(p[0]//40),int(p[1]//40)
        for i in(-1,0,1):
            for j in(-1,0,1):
                for m in B.get((cx+i,cz+j),[]):
                    d=math.dist(p,P[m])
                    if m!=k and d<40: G[k].append((m,d*3+5))
    return G,P
def near(P,q,la0,lo0): m=M(*q,la0,lo0); return min(P,key=lambda k:math.dist(P[k],m))
def route(G,P,pts,la0,lo0):
    out=[]
    for a,b in zip(pts,pts[1:]):
        A,B=near(P,a,la0,lo0),near(P,b,la0,lo0); D={A:0};pv={};h=[(0,A)]
        while h:
            d,u=heapq.heappop(h)
            if u==B: break
            if d>D[u]: continue
            for v,w in G[u]:
                if d+w<D.get(v,1e18): D[v]=d+w;pv[v]=u;heapq.heappush(h,(d+w,v))
        if B not in D: print('NO PATH',a,b,len(D)); return None
        s=[B]
        while s[-1]!=A: s.append(pv[s[-1]])
        s.reverse(); print(' leg',a,b,round(D[B])); out+=s if not out else s[1:]
    return [P[k] for k in out]
