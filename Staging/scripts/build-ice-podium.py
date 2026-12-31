#!/usr/bin/env python3
"""
The streak podium's ice (founder's pick, 24 Dec 2026): three clear ice blocks with snow caps for first, second and
third place, a feathery frost for the panel's corners, and the small sprites the motion uses (snowflakes, a melt
drop, a glint and the band of light that sweeps across a block). Light theme: the ice is shaded to read on a pale
panel (darker outer edges with a bright line inside, soft blue-grey snow undersides).

Everything is procedural (no photos, no licences): a cloudy core with radial streaks, tiny bubbles and hairline
cracks inside, the back edges seen through the ice, a refraction band and a bright rim, frost along the edges, a
specular streak, a wet film down one side, and a lumpy snow cap with a little glitter.

    python3 scripts/build-ice-podium.py

Writes apps/mobile/assets/ice/*.webp (1x, @2x, @3x) and apps/mobile/src/ui/iceGeometry.ts (where the app puts the
numbers, the sweep and the drops). Each block is two layers, the body and an overlay (frost, shine and snow), so
the place number sits inside the ice.
"""
import json, math, os, random
import numpy as np
import cv2

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'apps', 'mobile', 'assets', 'ice')
GEO = os.path.join(HERE, '..', 'apps', 'mobile', 'src', 'ui', 'iceGeometry.ts')
os.makedirs(OUT, exist_ok=True)
P = 3 * 3   # px per dp: the 3x output, supersampled 3 times
OUTS = {}   # name -> BGRA at 3x

def save_rgba(name, col, alpha):
    col = down(col); alpha = down(alpha)
    OUTS[name] = np.dstack([col[..., 2], col[..., 1], col[..., 0], alpha * 255]).clip(0, 255).astype(np.uint8)

def fbm(h,w,scales=(40,16,6,2.5),amps=(.5,.28,.15,.07),seed=0):
    r=np.random.default_rng(seed); acc=np.zeros((h,w),np.float32)
    for s,a in zip(scales,amps):
        sm=r.random((int(h/(s*P))+3,int(w/(s*P))+3)).astype(np.float32)
        acc+=cv2.resize(sm,(w,h),interpolation=cv2.INTER_CUBIC)*a
    return acc/sum(amps)
def rr_mask(h,w,pts,rad):
    m=np.zeros((h,w),np.uint8); cv2.fillPoly(m,[np.round(np.array(pts)*16).astype(np.int32)],255,cv2.LINE_AA,4)
    if rad>0:
        k=rad*P
        b=cv2.GaussianBlur(m.astype(np.float32)/255,(0,0),k*.6)
        m=np.clip((b-.5)*6+.5,0,1)
        return m
    return m.astype(np.float32)/255
def down(a):  # SS 3 -> output
    h,w=a.shape[:2]; return cv2.resize(a,(w//3,h//3),interpolation=cv2.INTER_AREA)
def block(name,F,W=104,T=14,seed=1,margin=8,capH=12,light=False):
    r=random.Random(seed); npr=np.random.default_rng(seed)
    w=(W+2*margin)*P; h=(capH+T+F+4)*P
    x0,x1=margin*P,(margin+W)*P; yf0=(capH+T)*P; yf1=yf0+F*P; yt=capH*P; ins=7*P
    Mf=rr_mask(h,w,[(x0,yf0),(x1,yf0),(x1,yf1),(x0,yf1)],5)
    Mt=rr_mask(h,w,[(x0+ins,yt),(x1-ins,yt),(x1,yf0+1*P),(x0,yf0+1*P)],4)
    Mt=np.clip(Mt-Mf*0.0,0,1)
    yy,xx=np.mgrid[0:h,0:w].astype(np.float32)
    df=cv2.distanceTransform((Mf>.5).astype(np.uint8),cv2.DIST_L2,5)/P  # dp
    # front body
    t=np.clip((yy-yf0)/(F*P),0,1)
    topc=np.array([150,186,202.]); botc=np.array([70,108,128.])
    if light: topc=np.array([214,232,239.]); botc=np.array([168,198,211.])
    col=topc*(1-t[...,None])+botc*t[...,None]
    n=fbm(h,w,seed=seed)
    col*=(0.94+0.12*n[...,None])
    cx,cy=(x0+x1)/2,yf0+F*P*.55
    # cloudy core with radial streaks
    ang=np.arctan2(yy-cy,xx-cx); rad=np.hypot((xx-cx)/(W*P*.5),(yy-cy)/(F*P*.5))
    streak=fbm(h,w,(10,4),(.6,.4),seed+4)
    radial=0.5+0.5*np.sin(ang*7+streak*16)
    core=np.exp(-(rad/0.50)**2.0)*(0.78+0.22*radial)*(0.6+0.8*(fbm(h,w,(16,6,2.5),(.5,.3,.2),seed+3)-.5))
    core=np.clip(core,0,1)
    col=col*(1-core[...,None]*.75)+np.array([240,246,249.])*core[...,None]*.75
    alpha=Mf*np.clip((0.62 if light else 0.42)+0.5*core+0.18*t,0,1)
    # back-face edges seen through the ice
    bk=np.zeros((h,w),np.float32); ix0,ix1=x0+9*P,x1-9*P; iy0,iy1=yf0+6*P,yf1-10*P
    for (p,q) in (((ix0,iy0),(ix0,iy1)),((ix1,iy0),(ix1,iy1)),((ix0,iy1),(ix1,iy1)),((ix0,iy0),(ix1,iy0))):
        cv2.line(bk,(int(p[0]*16),int(p[1]*16)),(int(q[0]*16),int(q[1]*16)),1.0,max(1,int(.5*P)),cv2.LINE_AA,4)
    for (p,q) in (((x0+2*P,yf1-2*P),(ix0,iy1)),((x1-2*P,yf1-2*P),(ix1,iy1)),((x0+2*P,yf0+2*P),(ix0,iy0)),((x1-2*P,yf0+2*P),(ix1,iy0))):
        cv2.line(bk,(int(p[0]*16),int(p[1]*16)),(int(q[0]*16),int(q[1]*16)),0.6,max(1,int(.4*P)),cv2.LINE_AA,4)
    bk=cv2.GaussianBlur(bk,(0,0),.9*P)*Mf
    if light:
        col=col*(1-bk[...,None]*.16)
    else:
        col=col+(255-col)*bk[...,None]*.38
    alpha=np.maximum(alpha,bk*.55)
    # side faces seen as lighter strips
    side=(np.exp(-((xx-(x0+4.5*P))/(2.6*P))**2)+np.exp(-((xx-(x1-4.5*P))/(2.6*P))**2))*Mf
    col=col+(255-col)*side[...,None]*.18
    # refraction band + rim
    band=np.exp(-((df-6.5)/2.5)**2)
    col*=(1-(0.30 if light else 0.22)*band[...,None])
    inner=np.exp(-((df-2.2)/.7)**2)
    col=col+(255-col)*inner[...,None]*.45
    rim=np.exp(-df/0.55)
    if light:
        outer=np.exp(-df/0.35); col=col*(1-outer[...,None]*.42)
        rim=np.exp(-((df-1.0)/.45)**2)
    col=col+(255-col)*rim[...,None]*.85
    alpha=np.maximum(alpha,Mf*np.maximum(rim*.95,inner*.6))
    # darker contact at bottom
    bot=np.exp(-np.clip(yf1-yy,0,None)/(3*P))*Mf
    col*=(1-0.12*bot[...,None])
    bev=np.zeros_like(df)
    # cracks
    cr=np.zeros((h,w),np.float32)
    for _ in range(r.randint(2,4)):
        px,py=cx+r.uniform(-.25,.25)*W*P,cy+r.uniform(-.2,.2)*F*P; a=r.uniform(0,math.pi)
        pts=[(px,py)]
        for k in range(r.randint(3,6)):
            a+=r.uniform(-.6,.6); L=r.uniform(4,10)*P
            px+=math.cos(a)*L; py+=math.sin(a)*L; pts.append((px,py))
        cv2.polylines(cr,[np.round(np.array(pts)*16).astype(np.int32)],False,1.0,max(1,int(.35*P)),cv2.LINE_AA,4)
    crg=cv2.GaussianBlur(cr,(0,0),1.6*P)
    cr*=Mf; crg*=Mf
    col=col+(255-col)*(cr*.55+crg*.25)[...,None]
    # bubbles
    for _ in range(int(14+F*.25)):
        bx=cx+npr.normal(0,W*P*.16); by=cy+npr.normal(0,F*P*.18); br_=npr.uniform(.35,1.1)*P
        if not (x0+8*P<bx<x1-8*P and yf0+8*P<by<yf1-8*P): continue
        cv2.circle(col,(int(bx*16),int(by*16)),int(br_*16),(150,180,196),max(1,int(.3*P)),cv2.LINE_AA,4)
        cv2.circle(col,(int((bx-br_*.35)*16),int((by-br_*.35)*16)),int(br_*.35*16),(255,255,255),-1,cv2.LINE_AA,4)
    # top face
    tt=np.clip((yy-yt)/((yf0-yt)+1),0,1)
    tcol=np.array([206,228,237.])*(1-tt[...,None])+np.array([226,240,246.])*tt[...,None]
    tcol*=(0.95+0.08*n[...,None])
    col=col*(1-Mt[...,None])+tcol*Mt[...,None]*1.0+col*0
    col=np.where(Mt[...,None]>Mf[...,None],tcol,col)
    alpha=np.maximum(alpha,Mt*.92)
    # edge between top and front
    eg=np.exp(-((yy-yf0)/(0.5*P))**2)*np.clip(Mf+Mt,0,1)*((xx>x0+2*P)&(xx<x1-2*P))
    col=col+(255-col)*eg[...,None]*.85
    body_col,body_a=col.copy(),alpha.copy()
    save_rgba(name+'-body',body_col,body_a)
    # ---------- overlay (frost, specular, snow cap)
    oc=np.zeros((h,w,3),np.float32)+255; oa=np.zeros((h,w),np.float32)
    grain=cv2.GaussianBlur(np.random.default_rng(seed+9).random((h,w)).astype(np.float32),(0,0),.5*P)
    grain=np.clip((grain-.47)*7,0,1)
    edgew=np.exp(-df/7)
    edgew=np.exp(-df/4.5)*np.clip((yf1-yy)/(10*P),0,1)
    fr=Mf*(grain*(0.02+0.42*edgew)+0.12*edgew)
    oa=np.maximum(oa,fr)
    # specular diagonal streaks
    u=(xx-x0)-(yy-yf0)*0.55
    s1=np.exp(-((u-W*P*.26)/(6*P))**2)*.16+np.exp(-((u-W*P*.36)/(1.1*P))**2)*.42
    s1*=Mf*np.clip(1-(yy-yf0)/(F*P*1.1),0.2,1)
    oa=np.maximum(oa,s1)
    # wet film on right side
    wf=np.exp(-((xx-(x1-7*P))/(3*P))**2)*Mf*(0.5+0.5*fbm(h,w,(30,10),(.6,.4),seed+5))*.22
    oa=np.maximum(oa,wf)
    # snow cap
    xs=np.arange(w,dtype=np.float32)
    lump=fbm(1*P*4,w,(18,7,3),(.55,.3,.15),seed+11)[0]
    lump2=fbm(1*P*4,w,(14,5),(.6,.4),seed+12)[0]
    inside=((xs>x0-1*P)&(xs<x1+1*P))
    ctop=yt+1.5*P-(capH*.42*P)*np.clip(np.sin(np.clip((xs-x0)/(x1-x0),0,1)*math.pi),0,1)**.35-(lump-.5)*2.4*P
    cbot=yf0+(1.2+3.4*(lump2-.35))*P
    cbot=np.maximum(cbot,yf0+.4*P)
    edgefall=np.clip(np.minimum(xs-x0,x1-xs)/(5*P),0,1)
    ctop=np.where(inside,ctop*edgefall+(yf0)*(1-edgefall),h+10)
    cbot=np.where(inside,cbot,0)
    cm=np.clip((yy-ctop[None,:])/(.8*P),0,1)*np.clip((cbot[None,:]-yy)/(.8*P),0,1)
    cm=cv2.GaussianBlur(cm,(0,0),.5*P)
    depth=np.clip((yy-ctop[None,:])/((cbot-ctop)[None,:]+1e-3),0,1)
    sn=fbm(h,w,(8,3,1.2),(.6,.28,.12),seed+13)
    scol=np.array([252,253,254.])*(1-depth[...,None]**2*.9)+np.array([178,198,212.])*(depth[...,None]**2*.9)
    scol*=(0.96+0.06*sn[...,None])
    sh2=np.zeros((h,w),np.float32)
    if light:
        scol=np.array([255,255,255.])*(1-depth[...,None]**1.4)+np.array([168,192,206.])*(depth[...,None]**1.4)
        scol*=(0.95+0.08*sn[...,None])
        sh2=np.clip(1-((yy-ctop[None,:]+1.2*P)/(1.6*P))**2,0,1)*(yy<ctop[None,:]+0.4*P)*(cm<.5)*inside[None,:]
        sh2=cv2.GaussianBlur(sh2.astype(np.float32),(0,0),.8*P)
    # contact shadow of cap onto front face
    csh=np.exp(-np.clip(yy-cbot[None,:],0,None)/(2.2*P))*(yy>cbot[None,:])*Mf
    oc=oc*(1-cm[...,None])+scol*cm[...,None]
    oc=np.where((cm<.05)[...,None]&((csh>.05)|(sh2>.02))[...,None],np.array([60,90,110.]),oc)
    oa=np.maximum(oa,sh2*.16*(cm<.05))
    oa=np.maximum(oa,csh*.22)
    oa=np.maximum(oa,cm)
    # glitter on cap
    gl=np.zeros((h,w),np.float32)
    for _ in range(40):
        gx=int(npr.uniform(x0,x1)); gy=int(npr.uniform(ctop[gx],cbot[gx]))
        cv2.circle(gl,(gx,gy),int(npr.uniform(.3,.6)*P),float(npr.uniform(.6,1)),-1,cv2.LINE_AA)
    oc=oc*(1-gl[...,None])+255*gl[...,None]
    save_rgba(name+'-over',oc,np.clip(oa,0,1))
    return dict(w=W+2*margin,h=capH+T+F+4,x0=margin,W=W,yf0=capH+T,F=F,yt=capH,capbot=float(np.median(cbot[inside])/P))
def frost(W,H,seed=5,amount=1.0):
    rnd=random.Random(seed); S=2; f=np.zeros((H*S,W*S),np.float32)
    def br(x,y,a,L,w,d):
        if d>7 or L<2.5: return
        x2,y2=x+L*math.cos(a),y+L*math.sin(a)
        cv2.line(f,(int(x*4),int(y*4)),(int(x2*4),int(y2*4)),min(1,.35+.15*w),1,cv2.LINE_AA,2)
        n=max(1,int(L/3.2))
        for i in range(1,n+1):
            t=i/(n+1); px,py=x+(x2-x)*t,y+(y2-y)*t
            for s_ in (1,-1):
                if rnd.random()<.85: br(px,py,a+s_*math.radians(58+rnd.uniform(-6,6)),L*(.34-.18*t)*rnd.uniform(.8,1.15),w*.7,d+2)
        if rnd.random()<.95: br(x2,y2,a+rnd.uniform(-.18,.18),L*.82,w*.9,d+1)
    for _ in range(int(22*amount)):
        side=rnd.choice(['l','r','b','b','c','c'])
        if side=='l': x,y,a=0,rnd.uniform(H*S*.2,H*S),rnd.uniform(-.8,.3)
        elif side=='r': x,y,a=W*S,rnd.uniform(H*S*.2,H*S),math.pi+rnd.uniform(-.3,.8)
        elif side=='b': x,y,a=rnd.uniform(0,W*S),H*S,-math.pi/2+rnd.uniform(-.8,.8)
        else:
            x,y=rnd.choice([(0,H*S),(W*S,H*S)]); a=(-math.pi/4 if x==0 else -3*math.pi/4)+rnd.uniform(-.4,.4)
        br(x,y,a,rnd.uniform(26,50),2,0)
    f=cv2.resize(f,(W,H),interpolation=cv2.INTER_AREA)
    f=np.clip(f*1.6,0,1)
    yy,xx=np.mgrid[0:H,0:W]; edge=np.minimum.reduce([xx/W,(W-xx)/W,(H-yy)/H*0.7,yy/H*2.2])
    el=np.hypot((xx-W/2)/(W/2),(yy-H*.40)/(H*.62)); haze=np.clip((el-.62)/.55,0,1)**1.5
    fr=f*np.clip(1-edge*2.6,0,1)**.8
    grain=cv2.GaussianBlur(np.random.default_rng(seed).random((H,W)).astype(np.float32),(0,0),.7)
    haze=np.clip(haze*(0.85+0.3*grain),0,1)
    return np.clip(fr,0,1),haze

# ── Sprites ───────────────────────────────────────────────────────────────────────────────────────────────
def sprite_dot(name, r_dp, soft):
    s = int(math.ceil((r_dp * 2 + 2) * 3)); c = s / 2
    yy, xx = np.mgrid[0:s, 0:s].astype(np.float32); d = np.hypot(xx - c + .5, yy - c + .5) / (r_dp * 3)
    core = np.clip(1 - d, 0, 1) ** (0.6 if soft else 0.25)
    a = np.where(d < 1, core, 0) * (0.75 if soft else 1)
    ring = np.exp(-((d - .85) / .14) ** 2) * (0.10 if soft else 0.30)
    col = np.dstack([np.full_like(d, 255)] * 3)
    col = col * (1 - ring[..., None]) + np.array([208, 196, 170.]) * ring[..., None]   # BGR: a soft blue-grey edge so a flake reads on a pale sky
    OUTS[name] = np.dstack([col, np.clip(a + ring, 0, 1)[..., None] * 255]).clip(0, 255).astype(np.uint8)

def sprite_drop(name, r_dp=3.2):
    s = int(math.ceil(r_dp * 2.6 * 3)); c = s / 2
    yy, xx = np.mgrid[0:s, 0:s].astype(np.float32)
    rx, ry = r_dp * 3, r_dp * 3 * 1.18
    d = np.hypot((xx - c) / rx, (yy - c) / ry)
    m = np.clip((1 - d) * rx, 0, 1)
    col = np.array([196, 168, 120.]) * (1 - np.clip(1 - d, 0, 1)[..., None] ** .6) + np.array([246, 238, 226.]) * np.clip(1 - d, 0, 1)[..., None] ** .6
    hl = np.exp(-(((xx - (c - rx * .35)) / (rx * .28)) ** 2 + ((yy - (c - ry * .4)) / (ry * .22)) ** 2))
    col = col * (1 - hl[..., None]) + 255 * hl[..., None]
    a = m * np.clip(.45 + .5 * d + hl, 0, 1)
    OUTS[name] = np.dstack([col, a[..., None] * 255]).clip(0, 255).astype(np.uint8)

def sprite_glint(name, r_dp=7):
    s = int(r_dp * 2 * 3); c = s / 2
    g = np.zeros((s, s), np.float32)
    for ang, amp, ln in ((0, 1, 1), (90, 1, 1), (45, .35, .55), (135, .35, .55)):
        dx, dy = math.cos(math.radians(ang)), math.sin(math.radians(ang)); L = c * ln
        tmp = np.zeros((s, s), np.float32)
        cv2.line(tmp, (int((c - dx * L) * 16), int((c - dy * L) * 16)), (int((c + dx * L) * 16), int((c + dy * L) * 16)), 1.0, 2, cv2.LINE_AA, 4)
        yy, xx = np.mgrid[0:s, 0:s]; tmp *= np.exp(-np.hypot(xx - c, yy - c) / (L * .4 + 1)) * amp
        g = np.maximum(g, tmp)
    cv2.circle(g, (int(c), int(c)), int(s * .07), 1.0, -1, cv2.LINE_AA)
    g = cv2.GaussianBlur(g, (0, 0), .8)
    halo = cv2.GaussianBlur(g, (0, 0), 3) * .6
    col = np.dstack([np.full_like(g, 255)] * 3)
    col = col * (1 - halo[..., None] * .5) + np.array([200, 175, 140.]) * halo[..., None] * .5
    OUTS[name] = np.dstack([col, np.clip(g + halo * .5, 0, 1)[..., None] * 255]).clip(0, 255).astype(np.uint8)

def sprite_sweep(name, w_dp=56, h_dp=8):
    w, h = w_dp * 3, h_dp * 3
    x = np.linspace(-1, 1, w, dtype=np.float32)
    a = np.exp(-(x / .32) ** 2) * .55 + np.exp(-(x / .05) ** 2) * .4
    a = np.repeat(a[None, :], h, 0)
    OUTS[name] = np.dstack([np.full((h, w), 255, np.float32)] * 3 + [a * 255]).clip(0, 255).astype(np.uint8)

# ── Render ────────────────────────────────────────────────────────────────────────────────────────────────
geo = {}
for place, F, seed in ((1, 112, 1), (2, 86, 2), (3, 66, 3)):
    g = block(f'block-{place}', F, seed=seed, light=True)
    geo[place] = dict(w=g['w'], h=g['h'], faceLeft=g['x0'], faceWidth=g['W'], faceTop=g['yf0'], faceHeight=g['F'], capBottom=round(g['capbot'], 1))
# The streak page's Now-vs-Best pair (founder's pick F, 31 Dec 2026): two wider, slightly lower blocks that fill the card.
wide = {}
for place, F, seed in ((1, 104, 11), (2, 80, 12)):
    g = block(f'wide-{place}', F, W=148, seed=seed, light=True)
    wide[place] = dict(w=g['w'], h=g['h'], faceLeft=g['x0'], faceWidth=g['W'], faceTop=g['yf0'], faceHeight=g['F'], capBottom=round(g['capbot'], 1))
f, hz = frost(360 * 3, 260 * 3, seed=41, amount=1.4)
a = np.clip(f * .9, 0, 1)
OUTS['frost'] = np.dstack([np.full_like(a, 226), np.full_like(a, 212), np.full_like(a, 196), a * 255]).astype(np.uint8)
sprite_dot('flake', 2.2, False); sprite_dot('flake-soft', 5, True)
sprite_drop('drop'); sprite_glint('glint'); sprite_sweep('sweep')

for name, im in OUTS.items():
    h, w = im.shape[:2]
    for scale, suffix in ((3, '@3x'), (2, '@2x'), (1, '')):
        out = im if scale == 3 else cv2.resize(im, (max(1, round(w * scale / 3)), max(1, round(h * scale / 3))), interpolation=cv2.INTER_AREA)
        cv2.imwrite(os.path.join(OUT, f'{name}{suffix}.webp'), out, [cv2.IMWRITE_WEBP_QUALITY, 92])

sizes = {k: [round(v.shape[1] / 3, 1), round(v.shape[0] / 3, 1)] for k, v in OUTS.items() if not k.startswith(('block-', 'wide-'))}
with open(GEO, 'w') as fh:
    fh.write('// Written by scripts/build-ice-podium.py: the ice podium\'s images, in dp. Do not edit by hand.\n')
    fh.write('export const ICE = ' + json.dumps({'blocks': geo, 'wide': wide, 'sprites': sizes}, indent=2) + ' as const;\n')
print('wrote', len(OUTS) * 3, 'images')
