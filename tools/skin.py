"""Makes the wood, parchment and frames of the interface, in src/ui/skin. Needs numpy and pillow: python3 tools/skin.py"""
import numpy as np, os
from PIL import Image
O=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','src','ui','skin')
R=np.random.default_rng(7)
def noise(h,w,sx,sy,seed=None):
    "periodic noise, feature size sx by sy pixels, about -1..1"
    r=np.random.default_rng(seed) if seed is not None else R
    f=np.fft.fft2(r.standard_normal((h,w))); y=np.fft.fftfreq(h)[:,None]; x=np.fft.fftfreq(w)[None]
    n=np.real(np.fft.ifft2(f*np.exp(-((x*sx)**2+(y*sy)**2)*6))); return n/(n.std()*2.2)
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def lit(h,k=1.0,wrap=True):
    if wrap: gx=(np.roll(h,-1,1)-np.roll(h,1,1))/2; gy=(np.roll(h,-1,0)-np.roll(h,1,0))/2
    else: gy,gx=np.gradient(h)
    gx,gy=gx*k,gy*k; n=np.sqrt(gx*gx+gy*gy+1); L=np.array([-.45,-.65,.62]); L=L/np.linalg.norm(L)
    d=(-gx*L[0]-gy*L[1]+L[2])/n; return np.clip(d/L[2],0,2.2)
def col(c): return np.array([int(c[i:i+2],16) for i in (1,3,5)],float)
def mix(a,b,t): return col(a)*(1-t[...,None])+col(b)*t[...,None]
def save(n,rgb,a=None):
    rgb=np.clip(rgb,0,255).astype('u1')
    if a is not None: rgb=np.dstack([rgb,(np.clip(a,0,1)*255).astype('u1')])
    im=Image.fromarray(rgb)
    im.save(f'{O}/{n}.png',optimize=True) if a is not None else im.save(f'{O}/{n}.webp',quality=86,method=6)
def grain(h,w,seed,scale=1):
    "lengthwise wood, periodic; returns tone 0..1 and height"
    warp=noise(h,w,260*scale,46*scale,seed)*13*scale; y=np.arange(h)[:,None]+warp
    ring=np.sin(2*np.pi*np.round(h/(15*scale))*y/h+noise(h,w,330*scale,20*scale,seed+1)*2.2)
    fib=noise(h,w,130*scale,1.6*scale,seed+2); pore=ss(.55,1.3,noise(h,w,46*scale,1.5*scale,seed+3))
    t=np.clip(.5+ring*.17+fib*.16+noise(h,w,300,60,seed+4)*.14-pore*.26,0,1); return t,ring*.35+fib*.5-pore*1.3
def planks(name,w,ph,n,dark,light,seed,k=.55,gap=5):
    rows=[];hs=[]
    for i in range(n):
        t,g=grain(ph,w,seed+i*11); y=np.arange(ph)[:,None]*np.ones((1,w)); d=np.minimum(y,ph-1-y); x0=int(np.random.default_rng(seed+i).integers(0,w)); x=np.arange(w)[None]*np.ones((ph,1)); dx=np.abs((x-x0+w/2)%w-w/2); d=np.minimum(d,dx)
        e=ss(0,gap,d); tone=1+np.random.default_rng(seed+i+99).uniform(-.12,.12); c=mix(dark,light,t)*tone*(.28+.72*e)[...,None]; h=g+e*5
        for s in (-1,1):
            for yy in (.2,.8):
                r=np.hypot((x-(x0+s*20)+w/2)%w-w/2,y-ph*yy); m=ss(6.5,5,r); h=h*(1-m)+m*(6+np.sqrt(np.clip(36-r*r,0,None))*.5); c=c*(1-m[...,None])+col('#3b3734')*m[...,None]; c*=(1-.4*ss(10,6,r)*(1-m))[...,None]
        rows.append(c);hs.append(h)
    save(name,np.vstack(rows)*lit(np.vstack(hs),k)[...,None])
planks('planks',1024,128,4,'#1d120a','#3c2616',1)
t,g=grain(160,1024,87,1); save('beam',mix('#2b190c','#643d1e',t)*lit(g,.6)[...,None])
f=noise(1024,1024,420,420,51)*.5+noise(1024,1024,90,90,52)*.35+noise(1024,1024,4,4,53)*.22+noise(1024,1024,26,3,54)*.16
save('parchment',mix('#cfae78','#efdcb2',np.clip(.62+f*.42,0,1))*lit(noise(1024,1024,5,5,55)*.7,.09)[...,None])
# --- frames: 9-slice, corner C, middle M
def frame(name,T,C,M,fn):
    N=2*C+M; y,x=np.mgrid[0:N,0:N].astype(float); 
    fx=np.minimum(x,N-1-x); fy=np.minimum(y,N-1-y); c,h,a=fn(N,x,y,fx,fy,np.minimum(fx,fy)); save(name,c*lit(h,.6,False)[...,None],a)
def rivet(h,c,fx,fy,px,py,r,cl):
    d=np.hypot(fx-px,fy-py); m=ss(r+.8,r-.8,d); c=c*(1-.55*ss(r+5,r,d)*(1-m))[...,None]; h=h*(1-m)+m*(h.max()*0+12+np.sqrt(np.clip(r*r-d*d,0,None))*.9); return h,c*(1-m[...,None])+col(cl)*m[...,None]
def ends(N,C,M,seed,a,b,T):
    "wood running along each side, mitred; the middle repeats"
    t,g=grain(T,M,seed,.8); idx=(np.arange(N)-C)%M; H=(t[:,idx],g[:,idx]); return H
def wood(T,C,M,plate,rv,a='#4a2c13',b='#96632f',seed=120,ir='#34363b'):
    def fn(N,x,y,fx,fy,d):
        (t,g)=ends(N,C,M,seed,a,b,T); di=np.clip(d,0,T-1).astype(int); hor=fy<=fx; along=np.where(hor,x,y).astype(int); al=(d<T-.5)*1.
        c=mix(a,b,t[di,along]); p=np.sin(np.pi*np.clip((d+.5)/T,0,1)); groove=ss(2.5,0,np.abs(d-T*.74)); h=g[di,along]*.9+ss(0,9,d)*6+ss(T,T-7,d)*5-groove*4; c*=(.55+.45*ss(0,6,np.minimum(d,T-d)))[...,None]*(1-.45*groove)[...,None]
        c*=(1-.5*ss(1.6,0,np.abs(fx-fy)))[...,None]
        L=C-4; o=np.minimum(fx,fy); far=np.maximum(fx,fy); w=T+3; tip=L-np.abs(o-w/2)*.75; q=np.minimum(np.minimum(tip-far,w-o),np.minimum(fx,fy)+3); m=ss(-.6,.6,q)
        n=noise(N,N,3,3,9)*.5+noise(N,N,16,16,8)*.5; ic=mix(plate[0],plate[1],np.clip(.5+n*.3,0,1)); sh=ss(-7,0,q)*(1-m); c=c*(1-.5*sh)[...,None]
        h=h*(1-m)+m*(11+ss(0,4,q)*3+n*.7); c=c*(1-m[...,None])+ic*m[...,None]; al=np.maximum(al,m)
        for px,py in ((T*.5,T*.5),(L*.76,T*.5),(T*.5,L*.76)): h,c=rivet(h,c,fx,fy,px,py,rv,plate[2])
        return c,h,al
    return fn
frame('frame',36,96,256,wood(36,96,256,('#1e2024','#42454b','#5c6066'),6))
frame('frame-small',18,48,192,wood(18,48,192,('#1e2024','#42454b','#5c6066'),3.4,seed=140))
