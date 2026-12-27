"""Goblin bodies, clothes, hats and hair, and the file that holds them and the faces of crew_heads.py.
    python tools/gfx/crew_goblins.py [limbs] [clothes] [hats]      then always writes public/gfx/models/crew-goblins.glb
Clothes come in three builds and four trades. "dye=a", "dye=b" and "dye=h" in the name of a surface let the game colour it: main cloth, second cloth, hair.
"""
import pickle, sys
from crew_sdf import *
from crew_heads import KEEP, FACES, SKULL, borrow, facing_out
from scipy.interpolate import PchipInterpolator

FORE = .03
# The same measures as in src/three/crew.ts.
BUILDS = {
    'plain': dict(hipX=.075, hipY=.42, thigh=.185, shin=.17, ankle=.065, spineY=.51, chestY=.60, shX=.15, shY=.745, upper=.19, fore=.18, neckY=.78, headY=.82, faceY=.922, wide=1.0, belly=.018, limb=1.0),
    'stout': dict(hipX=.084, hipY=.41, thigh=.18, shin=.165, ankle=.065, spineY=.495, chestY=.59, shX=.172, shY=.735, upper=.185, fore=.18, neckY=.775, headY=.815, faceY=.915, wide=1.2, belly=.058, limb=1.14),
    'lean': dict(hipX=.068, hipY=.475, thigh=.215, shin=.195, ankle=.065, spineY=.57, chestY=.665, shX=.138, shY=.815, upper=.215, fore=.205, neckY=.85, headY=.89, faceY=.99, wide=.88, belly=.004, limb=.88),
}
_line = {}
def trunk(levels, soft=1.0):
    """A body from rings: height, half width, how far to the front and to the back, and how far its middle is shifted."""
    a = np.array(levels, float); fs = [PchipInterpolator(a[:, 0], a[:, i]) for i in range(1, 5)]; lo, hi = a[0, 0], a[-1, 0]; ys = np.linspace(lo, hi, 256); T = np.stack([f(ys) for f in fs], 1).astype(f32)
    def at(y): t = np.clip((y - lo) / (hi - lo) * 255, 0, 254.999); i = t.astype(int); w = (t - i)[:, None]; return T[i] * (1 - w) + T[i + 1] * w
    def f(P):
        L = at(P[:, 1]); z = P[:, 2] - L[:, 3]; r = np.where(z > 0, L[:, 1], L[:, 2]); k = np.hypot(P[:, 0] / L[:, 0], z / r); d = (k - 1) * np.minimum(L[:, 0], r) * .92; o = np.maximum(np.maximum(lo - P[:, 1], P[:, 1] - hi), 0); return np.where(o > 0, np.hypot(np.maximum(d, 0), o), d)
    f.at = at; f.lo = lo; f.hi = hi; return f
def between(y0, y1): return lambda P: np.maximum(y0 - P[:, 1], P[:, 1] - y1)
def angle(P): return np.arctan2(P[:, 0], P[:, 2])

class Body:
    """One build: its trunk under the clothes, and where cloth hangs."""
    def __init__(s, name):
        s.name = name; s.m = m = BUILDS[name]; s.y = y = lambda t: np.interp(t, [0, .42, .51, .60, .745, .78, 1.28], [0, m['hipY'], m['spineY'], m['chestY'], m['shY'], m['neckY'], m['neckY'] + .5]); w, b = m['wide'], m['belly']
        s.belt = y(.468); s.core = lambda hem, flare, more=0.: trunk([(y(hem), (.100 + flare) * w + more, .100 + flare * .8 + b * .5 + more, .100 + flare + more, 0), (y(.42), .108 * w + flare * .25 + more, .106 + b + more, .104 + flare * .2 + more, 0), (s.belt, .100 * w + more, .098 + b * 1.05 + more, .092 + more, 0), (y(.53), .110 * w + more, .106 + b * 1.05 + more, .096 + more, 0), (y(.61), .121 * w + more, .104 + b * .7 + more, .108 + more, -.002), (y(.69), .134 * w + more, .092 + b * .25 + more, .114 + more, -.006), (y(.74), .118 * w + more, .076 + more, .102 + more, -.010), (y(.772), .078 + more, .064 + more, .076 + more, -.010), (y(.80), .066 + more, .060 + more, .066 + more, -.008)])
    def shirt(s, hem, flare, folds=1.0, more=0., seed=0):
        m = s.m; c = s.core(hem, flare, more); caps = mirror(ell((m['shX'] - .018, m['shY'] - .012, -.004), (.050 * m['limb'] ** .5 + more, .044 + more, .052 + more))); solid_ = melt(.03, c, caps); hy = s.y(hem)
        def fold(P):
            x, y, z = P.T; a = angle(P); low = ramp(s.belt, hy, y); d = .0105 * np.sin(a * 9 + seed + .9 * np.sin(a * 2 + seed) + y * 6) * low * ramp(0, .3, low) + .0042 * np.sin(a * 19 + 1.3 + seed * 2) * bell(y - s.belt + .028, .03) + .0032 * np.sin(a * 17 + seed) * bell(y - s.belt - .032, .024)
            q = P @ rot(0, 0, .5 * 1); up = ramp(s.belt, s.belt + .05, y) * ramp(s.y(.76), s.y(.70), y); d += (.0065 * (ridge(np.column_stack([np.abs(x) * 1.2 + y * .8, y * 1.6 - np.abs(x) * .9, z * .8]), 7, seed + 2, 2) - .45)) * up; d -= .010 * bell(y - s.belt, .011); return d * folds
        f = lambda P: solid_(P) - fold(P); f.smooth = lambda P: solid_(P) - fold(P) * .4; return f

def edges(solid_, lo, hi, thick=.006):
    """Cloth: hollow, open below and above."""
    inner = lambda P: solid_(P) + thick; return both(cut(solid_, inner, .002), between(lo, hi), .003)
def spot_on(f, x, y, front=1): return drop(f, [(x, y, .4 * front)], (0, 0, -front))[0]
def on(f, xy, front=1): xy = np.array(xy); return drop(f, np.column_stack([xy, np.full(len(xy), .4 * front)]), (0, 0, -front))

# ---- how the parts follow the bones
def pull_trunk(b, m, arms=.5):
    y = b.y; x, h, z = m.v.T; k = b.m; hips = 1 - ramp(y(.45), y(.53), h); chest = ramp(y(.55), y(.63), h); arm = arms * ramp(k['shX'] - .045, k['shX'] + .012, np.abs(x)) * ramp(y(.62), y(.70), h); neck = ramp(y(.765), y(.80), h) * .8; rest = (1 - arm) * (1 - neck)
    legs = .95 * ramp(y(.43), y(.33), h); left = ramp(-.045, .045, x); return bind(m, {'hips': hips * rest * (1 - legs), 'thighL': legs * left, 'thighR': legs * (1 - left), 'spine': np.maximum(0, 1 - hips - chest) * rest, 'chest': chest * rest, 'upperL': arm * (x > 0) * (1 - neck), 'upperR': arm * (x <= 0) * (1 - neck), 'neck': neck})
def pull_arm(b, m):
    k = b.m; h = m.v[:, 1]; el = k['shY'] - k['upper']; top = .55 * ramp(k['shY'] - .035, k['shY'] + .02, h); low = ramp(el + .04, el - .04, h); return bind(m, {'chest': top, 'upperL': (1 - top) * (1 - low), 'foreL': low})
def pull_leg(b, m):
    k = b.m; h = m.v[:, 1]; kn = k['hipY'] - k['thigh']; top = ramp(k['hipY'] - .05, k['hipY'] + .03, h); low = ramp(kn + .04, kn - .04, h); foot = ramp(k['ankle'] + .035, k['ankle'] - .005, h); return bind(m, {'hips': top, 'thighL': (1 - top) * (1 - low), 'shinL': low * (1 - foot), 'footL': foot})
SWAP = {i: BONES.index(n[:-1] + ('R' if n[-1] == 'L' else 'L')) for i, n in enumerate(BONES) if n[-1] in 'LR' and n[:-1] in ('upper', 'fore', 'hand', 'fingers', 'thigh', 'shin', 'foot', 'brow', 'corner')}
def other(m): o = flipped(m); o.j = np.vectorize(lambda i: SWAP.get(i, i))(m.j).astype(np.uint8) if m.j is not None else None; return o

class Set:
    """Everything one goblin wears: (surface, mesh)."""
    def __init__(s): s.all = []
    def add(s, mat, m, col=None, scale=1.0, turn=False, two=False):
        for q in ([m, other(m)] if two else [m]):
            q = copy(q)
            if col is not None: paint(q, col)
            elif q.col is None: q.col = np.ones_like(q.v)
            if q.uv is None: q = boxed(q, mat, scale, turn)
            s.all.append((mat, q))
        return m
def dyed(mat, hex_=None):
    """Point colour that makes a surface look like this, or white for one the game dyes."""
    mean = V(json.load(open(os.path.join(MATS, mat.split(' ')[0] + '.json')))['mean']); return (linear(hex_) if hex_ else V([1, 1, 1])) / mean
def worn(mat, hex_, seed, dirt=.5, low=.0, high=.3):
    c = dyed(mat, hex_)
    return lambda P: c[None] * ((1 + .30 * fbm(P, 9, seed, 3)) * (1 - dirt * ramp(high, low, P[:, 1] + .05 * noise(P, 20, seed))) * (1 - .35 * ramp(.15, .55, fbm(P, 13, seed + 4, 3))))[:, None]

def seam(out, f, pts, bone, colour='#c9b48a', long=.007, gap=.013, thick=.0011, lift=.0008):
    """Stitches along a line that lies on f."""
    p = V(pts); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; ms = []
    for a in np.arange(0, d[-1] - long * .5, gap):
        q = np.array([[np.interp(a + t * long, d, p[:, i]) for i in range(3)] for t in (0, .5, 1)]); g = grad(f, V(q[1:2]))[0]; q += g * (np.array([-.0005, lift, -.0005])[:, None]); ms.append(strand(q, [thick * .7, thick, thick * .7], 4))
    if ms:
        m = facing_out(merge(ms)); (bone(m) if callable(bone) else bind(m, bone)); out.add('linen', m, dyed('linen', colour))
def patch(out, b, f, x, y, w, h, tilt, mat, col, pull, seed, front=1):
    c = spot_on(f, x, y, front); R = rot(0, 0, tilt)
    box_ = lambda P: slab((0, 0, 0), (w, h, .06), .006)(V(np.column_stack([(P[:, 0] - c[0]), P[:, 1] - c[1], P[:, 2] - c[2]]) @ R)) + .0025 * noise(P, 60, seed)
    p = both(shell(f, .0006, .0032), box_, .002); m = solid(p, c - V([w + h] * 3), c + V([w + h] * 3), .0026, 700); pull(m); out.add(mat, m, col)
    e = [(-w, -h), (w, -h), (w, h), (-w, h), (-w, -h)]; l = np.vstack([np.linspace(e[i], e[i + 1], 12) for i in range(4)]) * .86; l = l @ rot(0, 0, tilt)[:2, :2].T + c[:2]; seam(out, lambda P: f(P) - .0038, on(lambda P: f(P) - .0038, l, front), pull)

def boots(b, out, seed, hex_='#4a3220'):
    m = b.m; x, a, L = m['hipX'], m['ankle'], m['limb']; top = a + .115
    foot = melt(.03, chain([(x, .034, -.030), (x + .003, .036, .030), (x + .007, .034, .085)], [.034 * L, .036 * L, .037 * L]), chain([(x + .007, .036, .088), (x + .008, .044, .112)], [.034, .024])); leg = chain([(x, .05, -.006), (x, .09, -.008), (x, .13, -.008), (x, top, -.006)], [.037 * L, .037 * L, .045 * L, .052 * L]); f0 = melt(.022, foot, leg); f0 = both(f0, lambda P: .008 - P[:, 1], .006)
    def fold(P): y = P[:, 1]; return .0042 * np.sin((y + .10 * (P[:, 2]) + .3 * noise(P, 9, seed) * .05) * 210) * bell(y - .088, .024) + .0025 * fbm(P, 18, seed, 3) + .0022 * np.sin(P[:, 2] * 260 + y * 90) * bell(P[:, 2] - .055, .018) * ramp(.03, .05, y)
    f = lambda P: f0(P) - fold(P); f = both(f, lambda P: P[:, 1] - top, .002); f = cut(f, chain([(x, .10, -.007), (x, top + .05, -.006)], [.032, .047 * L]), .003)
    lo, hi = (x - .08, -.005, -.09), (x + .08, top + .02, .16); q = pull_leg(b, solid(f, lo, hi, .0032, 2600)); out.add('leather', q, worn('leather', hex_, seed, .5, .0, .05), two=True)
    cuff = both(shell(lambda P: f0(P), -.002, .0085), lambda P: np.maximum(top - .034 + .006 * noise(P, 25, seed) - P[:, 1], P[:, 1] - top - .003), .004); q = pull_leg(b, solid(cuff, (x - .09, top - .06, -.09), (x + .09, top + .02, .09), .0032, 900)); out.add('leather', q, worn('leather', '#6b4a2c', seed + 1, .2), two=True)
    sole = both(both(push(foot, lambda P: .0055), lambda P: P[:, 1] - .0125, .002), lambda P: .0005 - P[:, 1], .001); q = pull_leg(b, solid(sole, lo, hi, .0032, 500)); out.add('leather', q, dyed('leather', '#1d150f'), two=True)
    strap = both(shell(f0, .001, .005), lambda P: np.abs(P[:, 1] - .083 - .25 * P[:, 2]) - .008, .002); q = pull_leg(b, solid(strap, lo, hi, .003, 600)); out.add('leather', q, dyed('leather', '#2e1f14'), two=True); s = drop(f0, [(x + .2, .075, .012)], (-1, 0, 0))[0]
    bk = moved(cut(slab((0, 0, 0), (.003, .0115, .0095), .002), slab((0, 0, 0), (.01, .0075, .0058), .001)), s + V([.006, .006, 0])); q = pull_leg(b, solid(bk, s - .02, s + .03, .0013, 200)); out.add('brass', q, None, two=True)
def trousers(b, out, seed, mat, end, cuffed, col=None, patchy=True):
    """`end`: how far above the ground they stop."""
    m = b.m; x, h, k, L = m['hipX'], m['hipY'], m['hipY'] - m['thigh'], m['limb']; f0 = chain([(x * .9, h + .01, -.004), (x, (h + k) / 2, .002), (x, k, .004), (x, (k + end) / 2 + .02 * cuffed, -.002), (x, end, -.006)], [.066 * L, .062 * L, .053 * L, (.044 if cuffed else .052) * L, (.047 if not cuffed else .031) * L])
    def fold(P): x_, y, z = P.T; a = np.arctan2(x_ - x, z); return .0062 * (ridge(np.column_stack([a * .5, y * 9 + z * 6, a * 0 + seed]), 1.6, seed, 2) - .4) + .0045 * np.sin(y * 170 + a * 1.5) * bell(y - k, .03) + .004 * np.sin(a * 7 + seed) * ramp(end + .06, end, y)
    f = lambda P: f0(P) - fold(P); f = cut(both(f, lambda P: end - P[:, 1], .003), chain([(x, end - .05, -.004), (x, end + .06, -.004)], [.041 * L if not cuffed else .026 * L, .036 * L if not cuffed else .028 * L]), .002); q = pull_leg(b, solid(f, (x - .1, end - .01, -.1), (x + .1, h + .1, .1), .0036, 1900)); out.add(mat, q, col, two=True)
    if patchy: patch(out, b, f0, x + .004, k + .004, .026, .024, .15, 'leather', worn('leather', '#7a5836', seed, .3), lambda q: pull_leg(b, q), seed)
def sleeves(b, out, seed, mat, short, col=None, cuff=None):
    m = b.m; x, t, L = m['shX'], m['shY'], m['limb']; el, wr = t - m['upper'], t - m['upper'] - m['fore']; end = el - .012 if short else wr + .016; pts = [(x - .022, t - .008, -.002), (x - .003, t - .06, 0), (x, el + .03, -.003), (x, el - .012, -.002)] + ([] if short else [(x, (el + wr) / 2, 0), (x, end, 0)]); rad = [.046 * L, .046 * L, .042 * L, .042 * L] + ([] if short else [.040 * L, .034 * L]); f0 = chain(pts, rad)
    def fold(P): y = P[:, 1]; a = np.arctan2(P[:, 0] - x, P[:, 2]); return .0060 * (ridge(np.column_stack([a * .45, y * 10 + P[:, 2] * 5, a * 0 + seed]), 1.5, seed + 1, 2) - .4) + .0038 * np.sin(y * 190 + a * 1.4) * bell(y - el - .004, .035) + .0045 * np.sin(y * 230 + a) * (0 if short else 1) * bell(y - end - .03, .022)
    f = lambda P: f0(P) - fold(P); f = cut(both(f, lambda P: end - P[:, 1], .003), chain([(x, end - .05, 0), (x, end + .06, 0)], [.030 * L, .034 * L]), .002); q = pull_arm(b, solid(f, (x - .1, end - .01, -.1), (x + .09, t + .06, .1), .0034, 1700)); out.add(mat, q, col, two=True)
    if short: c = both(shell(lambda P: f0(P) + .001 + .002 * noise(P, 40, seed), .0, .010), lambda P: np.maximum(end - .006 - P[:, 1], P[:, 1] - end - .026 + .3 * P[:, 2] * .2), .006)
    else: c = both(shell(chain([(x, end + .05, 0), (x, end - .02, 0)], [.034 * L, .033 * L]), .001, .0065), lambda P: np.maximum(end - .006 - P[:, 1], P[:, 1] - end - .030), .003)
    q = pull_arm(b, solid(c, (x - .08, end - .02, -.08), (x + .08, end + .06, .08), .003, 800)); out.add(*(cuff or (mat, col))[:1], q, (cuff or (mat, col))[1], two=True)
def belt(b, out, f, seed, y, hex_='#3b2616', wide=.0145, buckle=True, tilt=0.):
    mid = lambda P: P[:, 1] - y - tilt * P[:, 0]; g = both(shell(f, .0025, .0065), lambda P: np.abs(mid(P)) - wide - .0008 * noise(P, 30, seed), .003); q = pull_trunk(b, solid(g, (-.24, y - .07, -.24), (.24, y + .07, .24), .003, 1500), 0); out.add('leather', q, worn('leather', hex_, seed, 0))
    if buckle:
        c = spot_on(lambda P: f(P) - .009, 0, y) + V([0, 0, .002]); r = cut(slab((0, 0, 0), (.0215, .0205, .0035), .003), slab((0, 0, 0), (.0135, .0125, .02), .003)); r = union(r, cap((-.018, 0, .002), (.016, 0, .004), .0022)); q = bind(solid(moved(r, c), c - .03, c + .03, .0018, 500), 'hips'); out.add('brass', q, None)
        e = c + V([.036, 0, -.001]); tail = [e, e + V([.016, -.010, -.002]), e + V([.022, -.035, -.004]), e + V([.021, -.062, .002])]; a, _ = curve(tail, None, 5); t = lambda P: strap_(P, a, .0105, .0026); q = pull_trunk(b, solid(t, e - .08, e + .08, .0022, 300), 0); out.add('leather', q, worn('leather', hex_, seed + 1, 0)); loop = moved(cut(slab((0, 0, 0), (.0045, wide + .004, .006), .002), slab((0, 0, 0), (.02, wide, .003), 0)), c + V([.034, 0, -.003])); q = bind(solid(loop, c - .06, c + .06, .002, 160), 'hips'); out.add('leather', q, dyed('leather', '#2a1a10'))
def strap_(P, a, half, thick, up=(1, 0, 0)):
    """A flat band along a line, lying across `up`."""
    best = np.full(len(P), 9., f32); u = V(up)
    for i in range(len(a) - 1): d = a[i + 1] - a[i]; t = np.clip(((P - a[i]) @ d) / (d @ d), 0, 1); q = P - a[i] - t[:, None] * d; s = q @ u; r = np.sqrt(np.maximum((q * q).sum(1) - s * s, 0)); best = np.minimum(best, np.maximum(np.abs(s) - half, r - thick) if thick > .0 else r)
    return best
def pouch(b, out, f, x, y, s, seed, hex_='#6e4d2e', back=False):
    c = spot_on(f, x, y, -1 if back else 1); g = grad(f, c[None])[0]; g[1] = 0; g /= np.linalg.norm(g); R = V(np.column_stack([np.cross([0, 1, 0], g), [0, 1, 0], g])); c = c + g * .014 * s
    q0 = lambda P: P @ R.T * 1  # noqa
    f0 = melt(.012, ell((0, -.030, .004), (.027, .026, .019)), ell((0, -.012, .002), (.021, .020, .014))); fl = both(shell(f0, .0008, .0030), lambda P: np.maximum(-.026 - .010 * np.cos(P[:, 0] * 60) - P[:, 1], -P[:, 2] - .008), .002)
    def loc(h): return lambda P: h(V((P - c) @ R / s)) * s
    q = bind(solid(loc(lambda P: f0(P) - .0018 * fbm(P, 60, seed, 2)), c - .07 * s, c + .07 * s, .0028, 700), 'hips'); out.add('leather', q, worn('leather', hex_, seed, 0)); q = bind(solid(loc(fl), c - .07 * s, c + .07 * s, .0025, 500), 'hips'); out.add('leather', q, worn('leather', '#533820', seed + 1, 0)); bt = c + R @ V([0, -.0315, .025]) * s; q = bind(solid(ell(bt, (.0048, .0048, .0036)), bt - .008, bt + .008, .0012, 80), 'hips'); out.add('brass', q, None)
def collar(b, out, mat, col, r=.0072, big=(.072, .066), y=.785, seed=0):
    h = b.y(y); a = np.linspace(-math.pi, math.pi, 25)[:-1]; p = [(math.sin(t) * big[0], h + .010 * math.cos(t) * -1 + .004 * math.sin(t * 5 + seed), math.cos(t) * big[1] - .008) for t in a]; f0 = chain(p + p[:1], [r] * 25, 2); f = lambda P: f0(P) - .002 * noise(P, 50, seed); q = pull_trunk(b, solid(f, (-.12, h - .05, -.12), (.12, h + .05, .12), .003, 900)); out.add(mat, q, col)

def outfit(b, trade):
    """Who wears what: smith, porter, clerk or tinker."""
    out, m, y = Set(), b.m, b.y; sd = {'smith': 3, 'porter': 5, 'clerk': 7, 'tinker': 9}[trade] + {'plain': 0, 'stout': 20, 'lean': 40}[b.name]; pt = lambda q: pull_trunk(b, q); box_ = (-.27, .1, -.27), (.27, y(.84), .27)
    if trade == 'smith':
        s = b.shirt(.36, .012, seed=sd); out.add('linen dye=b', pt(solid(edges(s, y(.36), y(.787)), *box_, .0042, 3000)), dyed('linen')); sleeves(b, out, sd, 'linen dye=b', True, dyed('linen')); trousers(b, out, sd, 'wool', .115, True, worn('wool', '#4a3f36', sd)); boots(b, out, sd)
        # The apron: a bib, a wide skirt and a pocket, tied behind.
        big = b.shirt(.27, .032, .35, .004, sd + 1); a_ = lambda P: np.abs(angle(P)); bib = lambda P: np.maximum(a_(P) - np.interp(P[:, 1], [y(.25), y(.45), y(.50), y(.70)], [1.35, 1.45, 1.1, .62]).astype(f32), np.maximum(y(.275) + .004 * noise(P, 20, sd) - P[:, 1], P[:, 1] - y(.70))) * .12 if False else np.maximum((a_(P) - np.interp(P[:, 1], [y(.25), y(.45), y(.50), y(.70)], [1.35, 1.45, 1.1, .62]).astype(f32)) * .11, np.maximum(y(.275) + .004 * noise(P, 20, sd) - P[:, 1], P[:, 1] - y(.70)))
        ap = both(shell(big, .003, .0050), bib, .003); out.add('leather', pt(solid(ap, *box_, .0040, 3200)), worn('leather', '#6d4627', sd, .45, .2, .45)); rim = both(shell(big, .0075, .0032), lambda P: np.maximum(bib(P), -bib(P) - .009), .002); out.add('leather', pt(solid(rim, *box_, .0036, 1800)), dyed('leather', '#3a2415'))
        ft = lambda P: big(P) - .008; pk = both(shell(ft, 0, .0055), lambda P: np.maximum(np.abs(P[:, 0]) - .050, np.maximum(y(.335) - P[:, 1], P[:, 1] - y(.405) - .012 * (P[:, 0] / .05) ** 2)) if True else 0, .003); pk = both(pk, lambda P: -P[:, 2]); out.add('leather', pt(solid(pk, (-.09, y(.30), .02), (.09, y(.44), .27), .0032, 800)), worn('leather', '#5a3a20', sd + 2, 0)); l = [(-.044, y(.402)), (-.044, y(.34)), (.044, y(.34)), (.044, y(.402))]; seam(out, lambda P: ft(P) - .0055, on(lambda P: ft(P) - .0055, np.vstack([np.linspace(l[i], l[i + 1], 14) for i in range(3)])), pt)
        for i in (-1, 1):
            pts = np.vstack([drop(ft, [(i * .062, y(.69), .4)], (0, 0, -1)), drop(ft, [(i * .066, y(.735), .4)], (0, 0, -1)), drop(ft, [(i * .062, .99 * 1.2, -.01)], (0, -1, 0)), drop(ft, [(i * .045, y(.70), -.4)], (0, 0, 1)), drop(ft, [(0, y(.60), -.4)], (0, 0, 1)), drop(ft, [(-i * .06, y(.50), -.4)], (0, 0, 1))]); c, _ = curve(pts, None, 6); c = settle(ft, c, 4); q = pt(solid(lambda P: strap_(P, c, .0100, .0036), *box_, .0032, 700)); out.add('leather', q, worn('leather', '#3f2817', sd + 3, 0))
            t = spot_on(lambda P: ft(P) - .002, i * .062, y(.688)); out.add('brass', pt(solid(ell(t, (.0060, .0060, .0042)), t - .01, t + .01, .0014, 90)))
        belt(b, out, lambda P: big(P) - .004, sd, b.belt, '#2f1e12'); pouch(b, out, lambda P: big(P) - .012, -.085 * m['wide'], b.belt - .004, .9, sd)
        # A hammer through a loop.
        c = drop(lambda P: big(P) - .014, [(.4, b.belt, .035)], (-1, 0, 0))[0]; hd = melt(.004, slab(c + V([.004, .040, 0]), (.0105, .0105, .024), .003), cap(c + V([.004, .040, .020]), c + V([.004, .040, .028]), .012, .013)); out.add('steel', bind(solid(hd, c - .07, c + .09, .0022, 420), 'hips'), V([.6, .6, .62])); out.add('oak', bind(solid(cap(c + V([.004, .058, 0]), c + V([.006, -.085, .004]), .0062, .0078), c - .1, c + .08, .0024, 200), 'hips'))
        collar(b, out, 'linen dye=b', dyed('linen'), .0085, seed=sd)
    elif trade == 'porter':
        s = b.shirt(.29, .035, seed=sd); out.add('wool dye=a', pt(solid(edges(s, y(.29), y(.785)), *box_, .0042, 3600)), worn('wool', '#ffffff', sd, .35, .22, .42)); trim = both(shell(s, .0004, .004), lambda P: np.abs(P[:, 1] - y(.29) - .013) - .009, .002); out.add('wool dye=b', pt(solid(trim, *box_, .0036, 1500)), dyed('wool')); sleeves(b, out, sd, 'wool dye=a', False, dyed('wool'), ('wool dye=b', dyed('wool'))); trousers(b, out, sd, 'linen', .135, False, worn('linen', '#6d5c47', sd))
        patch(out, b, s, -.05, y(.36), .024, .021, .2, 'wool dye=b', dyed('wool'), pt, sd); patch(out, b, s, .055, y(.62), .019, .022, -.25, 'linen', worn('linen', '#9b8560', sd, 0), pt, sd + 1, -1)
        # A shoulder cape with a hood hanging down behind, its edge cut in points.
        w, sx = m['wide'], m['shX']; cp = trunk([(y(.60), sx + .062, .135 + m['belly'] * .8, .155, -.004), (y(.66), sx + .055, .128 + m['belly'] * .6, .148, -.004), (y(.72), sx + .036, .110, .134, -.006), (y(.755), sx - .008, .088, .108, -.008), (y(.785), .080, .072, .080, -.008), (y(.80), .074, .068, .073, -.008)]); cs = mirror(ell((sx - .016, m['shY'] - .014, -.004), (.066 * m['limb'] ** .5, .062, .070))); cp = melt(.035, cp, cs); cf = lambda P: cp(P) - .0075 * np.sin(angle(P) * 7 + sd + 1.2 * np.sin(angle(P) * 2)) * ramp(y(.76), y(.62), P[:, 1]); hem = lambda P: y(.625) + .011 * np.abs(((angle(P) / math.pi * 11 + .25) % 1) * 2 - 1) + .004 * noise(P, 12, sd) - P[:, 1]
        cape = both(cut(cf, lambda P: cf(P) + .006, .002), lambda P: np.maximum(hem(P), P[:, 1] - y(.795)), .003); out.add('wool dye=b', pt(solid(cape, *box_, .0040, 3400)), worn('wool', '#ffffff', sd + 3, 0)); hood = melt(.02, ell((0, y(.755), -.118), (.070, .036, .040)), chain([(0, y(.76), -.14), (.012, y(.70), -.168), (.020, y(.645), -.170)], [.034, .022, .008])); hood = cut(hood, ell((0, y(.79), -.10), (.050, .034, .030)), .006); hf = lambda P: hood(P) - .003 * np.sin(P[:, 1] * 190 + np.abs(P[:, 0]) * 60) - .003 * fbm(P, 22, sd, 2); out.add('wool dye=b', bind(solid(hf, (-.12, y(.62), -.22), (.12, y(.83), .0), .0036, 1300), 'chest'), dyed('wool')); collar(b, out, 'wool dye=b', dyed('wool'), .0095, (.076, .069), .79, sd)
        c = spot_on(lambda P: cf(P), 0, y(.742)); out.add('brass', bind(solid(union(ring(c + V([0, 0, .003]), .0135, .0026, rot(math.pi / 2 - .3)), cap(c + V([-.018, .004, .004]), c + V([.018, -.006, .005]), .0019, .0012)), c - .03, c + .03, .0014, 420), 'chest')); belt(b, out, s, sd, b.belt, '#523521', .0125); belt(b, out, lambda P: s(P) - .006, sd + 1, b.belt - .020, '#7d6238', .0052, False, .06); pouch(b, out, lambda P: s(P) - .008, .070 * w, b.belt - .010, 1.1, sd); pouch(b, out, lambda P: s(P) - .008, -.078 * w, b.belt - .008, .85, sd + 1, '#805f3b')
        wraps(b, out, sd)
    elif trade == 'clerk':
        s = b.shirt(.36, .014, .9, seed=sd); out.add('linen', pt(solid(edges(s, y(.375), y(.787)), *box_, .0042, 2400)), worn('linen', '#cdbd99', sd, .1)); sleeves(b, out, sd, 'linen', True, worn('linen', '#cdbd99', sd, 0)); trousers(b, out, sd, 'wool dye=b', .150, False, worn('wool', '#ffffff', sd, .3, .1, .3), False)
        big = b.shirt(.40, .010, .45, .005, sd + 1); gap = lambda P: np.where(P[:, 2] > 0, .010 + .055 * ramp(y(.62), y(.77), P[:, 1]) + .035 * ramp(y(.45), y(.39), P[:, 1]) - np.abs(P[:, 0]), -.1); hole = mirror(ell((m['shX'] + .012, m['shY'] - .035, 0), (.052, .068, .066))); vest = both(shell(big, .0015, .0055), lambda P: np.maximum(np.maximum(gap(P), -hole(P)), np.maximum(y(.392) - P[:, 1] - .05 * bell(np.abs(P[:, 0]) - .035, .03) * (P[:, 2] > 0) * .4, P[:, 1] - y(.772))), .003); out.add('velvet dye=a', pt(solid(vest, *box_, .0038, 3400)), worn('velvet', '#ffffff', sd, 0)); rim = both(shell(big, .0066, .0024), lambda P: np.maximum(gap(P), -gap(P) - .007), .001); rim = both(rim, lambda P: np.maximum(np.maximum(-hole(P), -P[:, 2]), np.maximum(y(.40) - P[:, 1], P[:, 1] - y(.765)))); out.add('leather', pt(solid(rim, *box_, .0032, 900)), worn('leather', '#8a6338', sd, 0))
        for i in range(4):
            t = spot_on(lambda P: big(P) - .007, .017 + .0015 * i, y(.445 + i * .043)); out.add('brass', pt(solid(both(ell(t, (.0070, .0070, .0046)), lambda P: -cap(t + V([0, 0, .0055]), t + V([0, 0, .02]), .0028)(P), .001), t - .011, t + .011, .0013, 130)))
        # A knotted scarf.
        a = np.linspace(-math.pi, math.pi, 25)[:-1]; ring_ = [(math.sin(t) * .080, y(.778) - .016 * math.cos(t), math.cos(t) * .076 - .006) for t in a]; sc = chain(ring_ + ring_[:1], [.0165] * 25, 2); kn = V([0, y(.752), .083]); sc = melt(.007, sc, ell(kn, (.0165, .0145, .0125)), chain([kn, kn + V([.018, -.026, .010]), kn + V([.030, -.060, .012])], [.008, .0125, .0145]), chain([kn, kn + V([-.012, -.024, .013]), kn + V([-.014, -.048, .016])], [.008, .0115, .0125])); sf = lambda P: sc(P) - .0036 * np.sin(angle(P) * 3 + P[:, 1] * 330 + noise(P, 14, sd) * 4) - .0016 * noise(P, 60, sd); out.add('linen dye=b', pt(solid(sf, (-.13, y(.66), -.12), (.13, y(.83), .13), .0032, 2200)), dyed('linen'))
        belt(b, out, lambda P: s(P) - .001, sd, y(.425), '#33211a', .0105); pouch(b, out, lambda P: big(P) - .006, .082 * m['wide'], y(.43), 1.0, sd, '#7a2f26'); c = drop(lambda P: big(P) - .008, [(-.4, y(.43), .03)], (1, 0, 0))[0]; book = slab(c + V([-.006, -.038, 0]), (.0115, .036, .027), .003, rot(0, .1, .06)); out.add('leather', bind(solid(book, c - .09, c + .06, .0025, 260), 'hips'), worn('leather', '#5b2a22', sd, 0)); out.add('paper', bind(solid(slab(c + V([-.006, -.038, .0022]), (.0085, .0335, .0265), .001, rot(0, .1, .06)), c - .09, c + .06, .0025, 120), 'hips')); wraps(b, out, sd, False)
    else:
        s = b.shirt(.31, .028, 1.1, seed=sd); out.add('linen dye=a', pt(solid(edges(s, y(.31), y(.787)), *box_, .0042, 3400)), worn('linen', '#ffffff', sd, .45, .22, .45)); sleeves(b, out, sd, 'linen dye=a', False, dyed('linen')); trousers(b, out, sd, 'wool', .115, True, worn('wool', '#3f3a3c', sd)); boots(b, out, sd, '#5d4128')
        patch(out, b, s, .045, y(.63), .021, .024, .15, 'wool dye=b', dyed('wool'), pt, sd); patch(out, b, s, -.055, y(.37), .026, .019, -.2, 'leather', worn('leather', '#8a6440', sd, 0), pt, sd + 1); patch(out, b, s, .040, y(.36), .017, .020, .4, 'wool', worn('wool', '#7c7566', sd, 0), pt, sd + 2); patch(out, b, s, -.03, y(.58), .024, .024, .1, 'wool dye=b', dyed('wool'), pt, sd + 3, -1); collar(b, out, 'linen dye=a', dyed('linen'), .008, seed=sd)
        # Leather sleeves on the forearms, laced.
        x, L = m['shX'], m['limb']; wr, el = m['shY'] - m['upper'] - m['fore'], m['shY'] - m['upper']; br = both(shell(chain([(x, el - .03, 0), (x, wr + .04, 0)], [.0425 * L, .0375 * L], straight=True), .0005, .0055), lambda P: np.maximum(wr + .040 - P[:, 1], P[:, 1] - el + .036), .004); out.add('leather', pull_arm(b, solid(br, (x - .08, wr, -.08), (x + .08, el, .08), .0032, 1000)), worn('leather', '#6b472a', sd, 0), two=True)
        for i in range(4): h = wr + .055 + i * .022; q = facing_out(merge([strand([(x + .044 * L + .002, h, -.009), (x + .047 * L + .002, h + .005, 0), (x + .044 * L + .002, h + .010, .009)], [.0014] * 3, 4), strand([(x + .044 * L + .002, h + .010, -.009), (x + .0475 * L + .002, h + .005, 0), (x + .044 * L + .002, h, .009)], [.0014] * 3, 4)])); out.add('linen', pull_arm(b, q), dyed('linen', '#c8b388'), two=True)
        # A bag on a long strap.
        fs = lambda P: s.smooth(P) - .005; pts = [drop(fs, [(-.085, y(.755), .2)], (0, -.4, -1))[0], *on(fs, [(-.05, y(.69)), (.0, y(.60)), (.05, y(.52))]), drop(fs, [(.4, y(.44), .02)], (-1, 0, 0))[0], *on(fs, [(.05, y(.52)), (.0, y(.61)), (-.05, y(.70))], -1), drop(fs, [(-.085, y(.755), -.2)], (0, -.5, 1))[0], drop(fs, [(-.085, 1.2, -.01)], (0, -1, 0))[0]]; c, _ = curve(pts + pts[:1], None, 7); c = settle(fs, c, 5); q = pt(solid(lambda P: strap_(P, c, .0115, .0036, (.62, .78, 0)), *box_, .0034, 1200)); out.add('leather', q, worn('leather', '#4a2f1b', sd, 0))
        h = drop(fs, [(.4, y(.43), .01)], (-1, 0, 0))[0] + V([.028, -.045, 0]); bag0 = melt(.01, slab(h, (.024, .046, .056), .016), ell(h + V([.004, -.02, 0]), (.029, .032, .054))); bag = lambda P: bag0(P) - .0022 * fbm(P, 28, sd, 2); out.add('leather', bind(solid(bag, h - .11, h + .11, .0036, 1000), 'hips'), worn('leather', '#80593a', sd, .0)); fl = both(shell(bag0, .001, .0042), lambda P: np.maximum(h[1] - .008 - .012 * np.cos((P[:, 2] - h[2]) * 26) - P[:, 1], h[0] - .012 - P[:, 0]), .003); out.add('leather', bind(solid(fl, h - .11, h + .11, .0034, 800), 'hips'), worn('leather', '#5f3f26', sd + 1, 0)); t = h + V([.036, -.020, 0]); out.add('brass', bind(solid(union(slab(t, (.003, .010, .007), .002)), t - .02, t + .02, .0015, 120), 'hips'))
        roll = lambda P: drum(h + V([0, .062, 0]), .019, .058, .003, rot(math.pi / 2))(P) + .0025 * np.sin(np.hypot(P[:, 0] - h[0], P[:, 1] - h[1] - .062) * 900) * (np.abs(P[:, 2] - h[2]) > .05); out.add('wool dye=b', bind(solid(roll, h - .1, h + .1, .003, 700), 'hips'), dyed('wool')); belt(b, out, s, sd, b.belt, '#3a2717', .0125)
    return out
def wraps(b, out, seed, cloth=True):
    """Strips of cloth wound round bare ankles, or just a cord."""
    m = b.m; x, a = m['hipX'], m['ankle']; L = m['limb'] ** .5
    if cloth: f0 = chain([(x, a + .018, -.010), (x, a + .10, -.008)], [.031 * L, .040 * L], straight=True); f = both(shell(f0, -.004, .007), lambda P: np.maximum(a + .008 - P[:, 1], P[:, 1] - a - .098), .004); g = lambda P: f(P) - .0028 * np.sin((P[:, 1] + (np.arctan2(P[:, 0] - x, P[:, 2]) / 6.283) * .0165) * 6.283 / .0165) - .001 * noise(P, 50, seed); q = pull_leg(b, solid(g, (x - .07, a - .01, -.08), (x + .07, a + .12, .07), .003, 1400)); out.add('linen', q, worn('linen', '#a8926b', seed, .35, .05, .2), two=True)
    else: r = [(x + math.sin(t) * .031 * L, a + .012 + .004 * math.cos(t * 2), -.010 + math.cos(t) * .031 * L) for t in np.linspace(0, 6.283, 19)]; q = pull_leg(b, facing_out(strand(r, [.0028] * 19, 6))); out.add('leather', q, dyed('leather', '#5a3a22'), two=True)

# ---- hands and feet, all from one picture
def limbs():
    k = [-.0285, -.0095, .0095, .0275]; long = [.054, .066, .070, .060]
    def finger(z, y0, ln, r, inn, out_): return melt(.004, chain([(0, y0 + .012, z * .82), (.0028, y0 - ln * .30, z), (.0005, y0 - ln * .66, z * 1.06), (-.0065, y0 - ln, z * 1.08)], [r * 1.05, r, r * .92, r * .80]), ell((.0032, y0 - ln * .32, z), r * 1.17), ell((.0008, y0 - ln * .68, z * 1.05), r * 1.08))
    palm = melt(.014, chain([(0, .010, 0), (-.001, -.022, .001), (-.002, -.052, 0)], [.0185, .0195, .0165]), ell((-.0015, -.044, 0), (.0135, .034, .034)), ell((-.008, -.030, .021), (.0125, .023, .0135)), ell((-.007, -.040, -.020), (.0105, .022, .012))); arm = chain([(0, .006, 0), (0, .05, -.001), (.001, .115, -.003), (0, .165, -.005), (0, .195, -.004), (0, .25, 0)], [.0168, .0178, .0245, .0245, .0235, .0255])
    thumb = melt(.004, chain([(-.004, -.010, .016), (-.007, -.036, .034), (-.0105, -.060, .042), (-.0145, -.080, .040)], [.0125, .0112, .0102, .0082]), ell((-.0068, -.037, .035), .0122), ell((-.0105, -.061, .042), .0108))
    hand0 = melt(.0075, melt(.02, palm, arm), *[finger(z, -.072, l, .0092, 0, 0) for z, l in zip(k, long)], thumb, *[ell((.0062, -.069, z * .93), (.0088, .0098, .0085)) for z in k]); hand0 = melt(.012, hand0, ell((0, .190, -.022), (.013, .016, .012)), ell((.013, .012, -.008), .009))
    nails = [ell((.0015, -.072 - l + .004, z * 1.08), (.0062, .0098, .0058), rot(0, 0, .35)) for z, l in zip(k, long)] + [ell((-.0085, -.079, .043), (.0055, .0092, .0058), rot(0, 0, .3))]; nail = union(*nails)
    tend = [chain([(.0098, -.064, z * .88), (.0120, -.030, z * .55), (.0135, .0, z * .2)], .0018) for z in k]; veins = chain([(.012, -.045, .010), (.0145, -.018, .002), (.0135, .012, .008), (.018, .06, .012), (.016, .11, .018)], .0016)
    def h_f(P): d = hand0(P); d = d - .0014 * np.exp(-np.maximum(union(*tend)(P), 0) / .0022) - .0016 * np.exp(-np.maximum(veins(P), 0) / .0018); d = d - .0008 * np.sin(P[:, 1] * 900) * sum(bell(P[:, 1] + .072 + l * t, .005) for l in long[1:2] for t in (.32, .68)) * (P[:, 0] > 0); return smin(d, nail(P), .0012)
    # A broad foot with four toes.
    tz = [(-.0225, .078, .0165), (-.002, .092, .0130), (.0155, .088, .0115), (.030, .078, .0100)]
    foot0 = melt(.022, chain([(0, -.010, -.012), (0, .05, -.010), (.001, .11, -.012), (0, .17, -.004), (0, .23, .002)], [.0265, .0255, .0325, .0315, .036]), ell((.001, -.040, -.030), (.0255, .024, .026)), ell((.002, -.034, .030), (.034, .027, .048)), ell((.002, -.043, .058), (.039, .019, .026))); foot0 = melt(.007, foot0, *[melt(.003, chain([(x, -.045, z - .034), (x * 1.08, -.0475 + .004, z - .006), (x * 1.12, -.0495, z + .012)], [r, r, r * .9]), ell((x * 1.12, -.0485, z + .013), (r * 1.10, r * .95, r * 1.05))) for x, z, r in tz], ell((-.024, .002, -.010), .0125), ell((.025, -.002, -.012), .0115)); foot0 = both(foot0, lambda P: -.0645 - P[:, 1], .006); tn = union(*[ell((x * 1.12, -.0485 + r * .52, z + .017), (r * .72, r * .5, r * .82), rot(.35)) for x, z, r in tz]); ft = union(*[chain([(x * 1.0, -.028, z - .030), (x * .6, -.012, z * .3), (x * .2, .012, .008)], .002) for x, z, r in tz])
    def f_f(P): d = foot0(P) - .0016 * np.exp(-np.maximum(ft(P), 0) / .0025); return smin(d, tn(P), .0012)
    def fine(P): a, b, _ = cells(P, 380, 2); return -.00022 * ramp(.35, 0, a) + .00016 * (b - a) + fbm(P, 220, 3, 2) * .0002 + .0005 * (ridge(P * V([1, 1.8, 1]), 75, 4, 2) - .4) + .0007 * fbm(P, 45, 7, 3)
    def tone(which):
        nl = nail if which == 'hand' else tn
        def c(P, N, ao, th):
            n1, n2 = fbm(P, 20, 5, 4), fbm(P, 60, 6, 3); C = np.ones((len(P), 1), f32) * V([.74, .74, .70]); at = lambda C, c, w: C + (V(c) - C) * np.clip(w, 0, 1)[:, None]; C = at(C, [.60, .74, .52], ramp(0, .5, n1) * .8); C = at(C, [.88, .74, .50], ramp(0, .55, -n1) * .75); C *= (1 + n2 * .3)[:, None]
            if which == 'hand': kn = sum(near(P, (.006, -.069, z * .93), .012) + near(P, (.006, -.072 - l * .32, z), .009) + near(P, (.004, -.072 - l, z), .012) for z, l in zip(k, long)); C = at(C, [.92, .56, .46], kn * .55); C = at(C, [.95, .72, .60], ramp(.1, .6, -N[:, 0]) * ramp(.0, -.03, P[:, 1]) * .5)
            else: C = at(C, [.92, .56, .46], sum(near(P, (x * 1.12, -.045, z + .008), .015) for x, z, r in tz) * .5); C = at(C, [.36, .28, .20], ramp(-.030, -.062, P[:, 1] + n2 * .012) * .75)
            C = at(C, [.50, .56, .62], np.exp(-np.maximum((veins if which == 'hand' else ft)(P), 0) / .002) * .3); on_ = nl(P) < .0006; C = np.where(on_[:, None], V([.66, .56, .38]) * (1 + n2 * .5)[:, None], C); C *= (.42 + .58 * ao)[:, None]; C = at(C, C * V([1.15, .82, .7]), (1 - ao) * .8); return C, np.where(on_, .34, .60 + n2 * .1)
        return c
    boxes = [((-.05, -.17, -.06), (.05, .235, .07)), ((-.065, -.075, -.075), (.065, .215, .13))]; fs = [h_f, f_f]; out = {}
    for lod, tris in (('', (4200, 3400)), ('@low', (900, 700))):
        ms = []
        for f, (lo, hi), n in zip(fs, boxes, tris): q = solid(f, lo, hi, .0015, n); q.normals(); ms.append(q)
        h, f = ms; y = h.v[:, 1]; low = ramp(.175, .235, y); fin = ramp(-.066, -.082, y) * ((h.v[:, 2] < .034) | (y < -.088)); thumb_ = (thumb(h.v) < .003) & (h.v[:, 2] > .02); fin = fin * ~thumb_; hd = ramp(.022, -.012, y); bind(h, {'upperL': low * .9, 'foreL': (1 - low * .9) * (1 - hd), 'handL': hd * (1 - fin), 'fingersL': hd * fin}); y = f.v[:, 1]; an = ramp(.035, -.005, y); kn = ramp(.14, .20, y); bind(f, {'footL': an, 'shinL': (1 - an) * (1 - kn), 'thighL': kn}); out[lod] = ms
    ms = unwrap(out['']); bake('goblin_limbs', ms, [(lambda P, f=f: f(P) - fine(P), tone(w)) for f, w in zip(fs, ('hand', 'foot'))], 1024, .02); res = {}
    for lod, q in (('', ms), ('@low', [borrow(a, b) for a, b in zip(out['@low'], ms)])):
        for m in q: m.col = np.ones_like(m.v)
        res[lod] = q
    pickle.dump(res, open(os.path.join(KEEP, 'limbs.pkl'), 'wb'))

# ---- what goes on the head, around (0, 0, 0) as its middle
def hats():
    rng = np.random.default_rng(3); res = {}; wide = lambda P: SKULL(P / V([1.06, 1, 1.02])); edge = lambda y0, slope, bump=.0, s=0: lambda P: y0 + slope * P[:, 2] + bump * noise(P, 18, s) - P[:, 1]
    def piece(name, *items):
        o = Set()
        for mat, m, col in items: bind(m, 'head'); o.add(mat, m, col)
        res['hat_' + name] = o.all
    lo, hi = (-.17, .0, -.30), (.17, .40, .19)
    # A long felt cap that has gone soft and folds over.
    e = edge(.052, .20, .010, 1); tip = chain([(0, .10, -.02), (.004, .165, -.050), (.016, .215, -.095), (.040, .225, -.150), (.070, .185, -.190), (.082, .140, -.200)], [.088, .062, .044, .032, .021, .010]); cone_ = melt(.035, lambda P: wide(P) - .009, tip); ff = lambda P: cone_(P) - .0055 * (ridge(P * V([1, 1.6, 1]), 9, 3, 2) - .45) * ramp(.09, .14, P[:, 1]) - .0026 * np.sin(P[:, 1] * 150 + P[:, 2] * 80 + noise(P, 9, 2) * 3) * ramp(.11, .16, P[:, 1]); felt = both(cut(ff, lambda P: wide(P) - .003, .002), e, .003); br = lambda P: wide(P) - .011; brim = both(shell(lambda P: br(P) - .010 * ramp(.10, .055, P[:, 1] - .2 * P[:, 2]), 0, .009), lambda P: np.maximum(e(P) - .004, -e(P) - .030 - .006 * noise(P, 14, 5)), .006); ball_ = lambda P: ell((.084, .128, -.202), .0165)(P) - .004 * noise(P, 90, 3)
    piece('peak', ('wool dye=a', solid(felt, lo, hi, .0042, 2600), dyed('wool')), ('wool dye=b', solid(brim, lo, hi, .0040, 1700), dyed('wool')), ('wool dye=b', solid(ball_, (.05, .09, -.24), (.12, .17, -.16), .003, 500), dyed('wool')))
    # A leather cap of four panels, with goggles pushed up.
    e = edge(.054, .16, .003, 2); sh = lambda P: wide(P) - .0075 - .0030 * np.exp(-np.minimum(np.abs(P[:, 0]), np.abs(P[:, 2] + .02)) / .004) * ramp(.05, .1, P[:, 1]); cp = both(cut(sh, lambda P: wide(P) - .003, .002), e, .003); band = both(shell(lambda P: wide(P) - .0072, 0, .006), lambda P: np.maximum(e(P) - .002, -e(P) - .017), .003); lens, rims, glass = [], [], []
    for s in (1, -1): c = drop(lambda P: wide(P) - .010, [(s * .040, .098, .3)], (0, 0, -1))[0]; R = rot(-.55 + math.pi / 2, 0, -s * .30); rims.append(union(ring(c, .0245, .0052, R, 1.6), drum(c - R @ V([0, .003, 0]), .0235, .006, .002, R))); glass.append(ell(c + R @ V([0, .003, 0]), (.021, .006, .021), R))
    gs = both(shell(lambda P: wide(P) - .0125, 0, .0045), lambda P: np.abs(P[:, 1] - .088 - .12 * P[:, 2]) - .0085, .002); gs = cut(gs, union(*[(lambda P, g=g: g(P) - .006) for g in glass])); br_ = cap((-.016, .100, .112), (.016, .100, .112), .0045)
    piece('goggles', ('leather', solid(cp, lo, hi, .004, 2200), worn('leather', '#6a4729', 5, 0)), ('leather', solid(band, lo, hi, .0036, 1300), worn('leather', '#3b2516', 6, 0)), ('leather', solid(gs, lo, hi, .0034, 900), worn('leather', '#2b1b11', 7, 0)), ('brass', solid(union(*rims, br_), lo, hi, .0024, 1800), None), ('ceramic wet=1', solid(union(*glass), lo, hi, .0026, 500), dyed('ceramic', '#3a5a55')))
    # A kerchief tied behind.
    e = edge(.060, .22, .004, 3); kf = lambda P: wide(P) - .0072 - .0038 * (ridge(P * V([1, .6, .8]), 11, 6, 2) - .4) - .002 * np.sin((P[:, 1] - .3 * P[:, 2]) * 190 + noise(P, 12, 4) * 3) * ramp(-.04, -.10, P[:, 2]); kc = both(cut(kf, lambda P: wide(P) - .003, .002), e, .003); kn = V([0, .030, -.136]); tails = melt(.007, ell(kn, (.018, .014, .013)), chain([kn, kn + V([.022, -.020, -.020]), kn + V([.034, -.062, -.026])], [.008, .014, .012]), chain([kn, kn + V([-.020, -.026, -.016]), kn + V([-.026, -.074, -.018])], [.008, .014, .010])); tl = lambda P: tails(P * 1) - .003 * np.sin(P[:, 0] * 260 + P[:, 1] * 60); fold = both(shell(lambda P: wide(P) - .0085, 0, .0065), lambda P: np.maximum(e(P) - .002, -e(P) - .020), .005)
    piece('scarf', ('linen dye=b', solid(kc, lo, hi, .004, 2400), dyed('linen')), ('linen dye=b', solid(fold, lo, hi, .0036, 1400), dyed('linen') * .8), ('linen dye=b', solid(tl, (-.08, -.08, -.22), (.08, .07, -.08), .0032, 1000), dyed('linen')))
    # Somebody's old cooking pot, dented, with its handle sticking up behind.
    a, R = V([0, .062, -.010]), rot(-.16, 0, .07); prof = [(.119, 0), (.124, .004), (.119, .010), (.122, .060), (.112, .098), (.086, .112), (.001, .116)]
    def pot(P):
        q = V((P - a) @ R); r = np.hypot(q[:, 0], q[:, 2] / 1.06) + .006 * near(q, (.09, .07, .07), .035) + .004 * near(q, (-.08, .05, .085), .03); o = np.maximum(r - np.interp(q[:, 1], [0, .06, .09, .105, .115], [.119, .123, .115, .098, .07]).astype(f32), q[:, 1] - .112); d = both(lambda _: o, lambda _: -q[:, 1])(P); d = np.maximum(d, -(np.maximum(r - np.interp(q[:, 1], [0, .06, .10], [.1125, .1165, .0925]).astype(f32), q[:, 1] - .1065))); return d + .0008 * noise(q, 40, 3)
    rim = moved(ring((0, .002, 0), .1195, .0042), a, R); rim = lambda P, r=rim: r(P * V([1, 1, .97])); hnd = moved(chain([(0, .040, -.120), (0, .046, -.165), (0, .060, -.225), (0, .062, -.262)], [.0095, .0065, .0070, .0095]), a, R); rv = moved(union(*[ell((x, .040, -.128), .0052) for x in (-.013, .013)]), a, R)
    piece('pot', ('copper polish=0.5', solid(union(pot, rim), lo, hi, .0032, 3600), lambda P: V([.80, .74, .70])[None] * (1 - .55 * ramp(.1, .55, fbm(P, 16, 5, 3)) - .25 * ramp(.13, .18, P[:, 1]))[:, None]), ('iron', solid(union(hnd, rv), (-.05, .03, -.32), (.05, .22, -.1), .003, 700), None))
    # A straw hat that has seen some rain.
    def straw(P):
        q = V((P - V([0, .058, -.008])) @ rot(-.20, 0, -.05)); a_ = np.arctan2(q[:, 0], q[:, 2]); r = np.hypot(q[:, 0], q[:, 2] / 1.05); y = q[:, 1] - .016 * np.sin(a_ * 2 + .8) * ramp(.11, .2, r) - .008 * np.sin(a_ * 5) * ramp(.13, .2, r) + .05 * ramp(.10, .22, r); crown = np.maximum(np.abs(np.hypot(np.maximum(r - .070, 0), np.maximum(y - .045, 0)) - .046) - .0028, -y); crown = np.where(y < .045, np.maximum(np.abs(r - .116) - .0028, -y), crown); brim_ = np.maximum(np.abs(y) - .0032, np.maximum(r - .198 - .006 * noise(np.column_stack([a_ * .9, a_ * 0, a_ * 0]), 3, 4), .112 - r)); return smin(crown, brim_, .004) * .8 - .0011 * np.sin(np.where(r > .118, r, r + y) * 700)
    bd = lambda P: np.maximum(np.abs(np.hypot(P[:, 0], (P[:, 2] + .008) / 1.05) - .1195) - .0035, np.abs((P - V([0, .058, -.008])) @ rot(-.20, 0, -.05)[:, 1] - .018) - .012); piece('straw', ('straw', solid(straw, (-.23, -.03, -.24), (.23, .22, .23), .0038, 4200), lambda P: V([.78, .74, .66])[None] * (1 - .4 * ramp(.1, .5, fbm(P, 10, 5, 3)))[:, None]), ('wool dye=b', solid(bd, (-.14, .02, -.15), (.14, .13, .14), .0036, 900), dyed('wool')))
    # A hood, worn up. The ears come out through its sides.
    hs = melt(.035, lambda P: wide(P) - .016, ell((0, -.045, -.035), (.092, .075, .072)), chain([(0, .10, -.07), (.006, .125, -.135), (.018, .100, -.190)], [.060, .036, .011])); hf = lambda P: hs(P) - .0045 * np.sin(np.arctan2(P[:, 1], P[:, 2] + .02) * 11 + 2 * np.sin(P[:, 0] * 30)) * ramp(.04, -.03, P[:, 2]) - .003 * fbm(P, 16, 6, 2); open_ = ell((0, -.018, .125), (.098, .100, .118)); hd = cut(cut(hf, lambda P: hf(P) + .0065, .002), open_, .006); hd = cut(hd, mirror(ell((.112, .004, -.020), (.05, .040, .034), rot(0, 0, 0))), .004); hd = both(hd, lambda P: -.135 - P[:, 1], .003); rim = both(lambda P: np.abs(open_(P)) - .006, lambda P: np.abs(hf(P) + .001) - .0065, .005); rim = both(rim, lambda P: -.128 - P[:, 1])
    piece('hood', ('wool dye=b', solid(hd, (-.17, -.14, -.24), (.17, .2, .17), .0040, 3600), dyed('wool')), ('wool dye=b', solid(rim, (-.17, -.14, -.1), (.17, .2, .17), .0036, 1600), dyed('wool') * .75))
    # ---- hair
    def locks(name, n, root, way, long, r=.0021, curl=.3, clump=5, seg=5):
        g, ms = np.random.default_rng(len(name) * 7 + 2), []
        while len(ms) < n:
            p0 = V(root(g)); p = settle(SKULL, p0[None], 4)[0]; nn = grad(SKULL, p[None])[0]; w0 = V(way(p, nn, g)); ln = long(p, g); tw = g.uniform(0, 6.3); shade_ = g.uniform(.55, 1.25)
            for _ in range(clump):
                o = V(g.normal(0, .0045, 3)); l2 = ln * g.uniform(.7, 1.1); w = w0 + V(g.normal(0, .13, 3)); pts = []
                for t in np.linspace(0, 1, seg + 1): q = p + o - nn * .003 + nn * l2 * .28 * math.sin(t * 2.2) + w * l2 * t + V([0, -.45 * l2 * t * t, 0]) + V([math.cos(tw + t * 5), 0, math.sin(tw + t * 5)]) * l2 * curl * .16 * t; pts.append(q)
                pts = V(pts); d = SKULL(pts); pts += grad(SKULL, pts) * np.maximum(.004 - d, 0)[:, None]; h = strand(pts, np.append(r * np.linspace(1, .6, seg), r * .12), 3); h.col = np.full_like(h.v, shade_ * g.uniform(.85, 1.15)) * (np.repeat(np.linspace(.6, 1.1, seg + 1), 3))[:, None]; ms.append(h)
        m = facing_out(merge(ms)); bind(m, 'head'); m.uv = V(np.column_stack([m.v[:, 0] * 25 + m.v[:, 2] * 9, m.v[:, 1] * 3])); res['hair_' + name] = [('fur dye=h', copy(m, col=m.col * dyed('fur')))]
    top = lambda y0, z0=.03: (lambda g: (g.uniform(-.09, .09), g.uniform(y0, .13), g.uniform(-.13, z0)))
    locks('mop', 420, lambda g: (g.uniform(-.1, .1), g.uniform(.06, .13), g.uniform(-.13, .055)), lambda p, n, g: n * V([.8, .15, .8]) + V([0, .05, .25 if p[2] > .02 else -.1]), lambda p, g: g.uniform(.05, .085), .0023, .8)
    locks('knot', 260, lambda g: (g.normal(0, .016), .13, -.035 + g.normal(0, .016)), lambda p, n, g: V([p[0] * 9, 1.3, -.35 + (p[2] + .035) * 6]), lambda p, g: g.uniform(.07, .12), .0022, .5)
    locks('fringe', 330, lambda g: (g.choice([-1, 1]) * g.uniform(.02, .1), g.uniform(-.0, .05), g.uniform(-.14, -.05)), lambda p, n, g: n * .7 + V([0, -.25, -.25]), lambda p, g: g.uniform(.035, .075), .0021, .7)
    locks('crest', 330, lambda g: (g.normal(0, .007), .12, g.uniform(-.13, .055)), lambda p, n, g: n * V([.3, 1, 1]) + V([0, .1, -.35]), lambda p, g: g.uniform(.055, .085), .0023, .2)
    locks('bob', 620, lambda g: (g.uniform(-.1, .1), g.uniform(.03, .13), g.uniform(-.13, .035)), lambda p, n, g: n * .15 + V([p[0] * 6, -.75, -.30 + p[2] * 2]), lambda p, g: g.uniform(.08, .13), .0023, .5)
    locks('under', 200, lambda g: (g.choice([-1, 1]) * g.uniform(.0, .1), g.uniform(-.01, .035), g.uniform(-.14, -.035)), lambda p, n, g: n * .35 + V([0, -.6, -.1]), lambda p, g: g.uniform(.03, .06), .0021, .7)
    pickle.dump(res, open(os.path.join(KEEP, 'hats.pkl'), 'wb'))

def clothes(only=None):
    for bn in BUILDS:
        b = Body(bn); m = b.m; head = moved(ell((0, .02, 0), (.10, .10, .105)), (0, m['faceY'], FORE)); hm = grow(head, (-.2, m['faceY'] - .2, -.2), (.2, m['faceY'] + .2, .2), .012)
        for t in ('smith', 'porter', 'clerk', 'tinker'):
            if only and f'{bn}_{t}' not in only: continue
            o = outfit(b, t); ms = [q for _, q in o.all]; shade(ms, .11, 40, .9, [hm]); ao_floor(ms); pickle.dump(o.all, open(os.path.join(KEEP, f'dress_{bn}_{t}.pkl'), 'wb')); print(bn, t, sum(len(q.f) for q in ms), flush=True)
def ao_floor(ms): pass

def low(m, ratio):
    """A rough copy that keeps its points' colours and bones."""
    from scipy.spatial import cKDTree
    base = Mesh(m.v, m.f); key = np.round(m.v * 1e5).astype(np.int64); _, i, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); q = thin(Mesh(m.v[i], inv.ravel()[m.f]), max(12, int(len(m.f) * ratio))); q.normals(); _, k = cKDTree(m.v).query(q.v)
    for a in ('col', 'j', 'w'): x = getattr(m, a); setattr(q, a, None if x is None else x[k])
    return q
def gather():
    """One file from everything that has been made."""
    parts = []; group = lambda node, all_: [parts.append((node, mat, merge([q for a, q in all_ if a == mat]))) for mat in dict.fromkeys(a for a, _ in all_)]
    def both_ways(node, all_, r, keep=1.):
        group(node, all_ if keep == 1 else [(mat, boxed(low(q, keep), mat)) for mat, q in all_]); group(node + '@low', [(mat, boxed(low(q, r), mat)) for mat, q in all_])
    L = pickle.load(open(os.path.join(KEEP, 'limbs.pkl'), 'rb'))
    for lod, ms in L.items():
        for n, m in zip(('hand', 'foot'), ms): parts += [(f'{n}L{lod}', 'skin goblin_limbs', m), (f'{n}R{lod}', 'skin goblin_limbs', other(m))]
    for n in FACES:
        p = os.path.join(KEEP, f'face_{n}.pkl')
        if not os.path.exists(p): continue
        d = pickle.load(open(p, 'rb'))
        for lod, m in d['skin'].items(): parts.append((f'face_{n}{lod}', f'skin face_{n}', m))
        parts.append((f'eyes_{n}', 'eye', d['eyes'])); t = d['teeth']; t.col = t.col * dyed('bone', '#d9c79a'); h = d['hair']; group(f'bits_{n}', [('bone polish=0.6', t), ('fur dye=h', copy(h, col=h.col * dyed('fur')))])
    for n, all_ in pickle.load(open(os.path.join(KEEP, 'hats.pkl'), 'rb')).items(): both_ways(n, all_, .45 if n[:3] == 'hat' else .35, 1. if n[:3] == 'hat' else .7)
    for bn in BUILDS:
        for t in ('smith', 'porter', 'clerk', 'tinker'):
            p = os.path.join(KEEP, f'dress_{bn}_{t}.pkl')
            if os.path.exists(p): both_ways(f'dress_{bn}_{t}', pickle.load(open(p, 'rb')), .2, .75)
    write('crew-goblins', parts)
if __name__ == '__main__':
    a = sys.argv[1:]
    if 'limbs' in a: limbs()
    if 'hats' in a: hats()
    if 'clothes' in a: clothes([x for x in a if '_' in x])
    gather()
