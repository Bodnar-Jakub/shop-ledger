"""Goblin heads: seven faces from one set of measures, with moving lids, jaw, brows and gaze, and their own baked skin.
    python tools/gfx/crew_heads.py [face ...]      (writes public/gfx/crew/face*.webp and half-made parts to the folder CREW_KEEP, which crew_goblins.py puts together)
Points are measured from the middle of the head, which stands at (0, faceY, FORE) on the rig.
"""
import pickle, sys, tempfile
from crew_sdf import *
KEEP = os.environ.get('CREW_KEEP') or os.path.join(tempfile.gettempdir(), 'crew'); os.makedirs(KEEP, exist_ok=True)

# eye: half the distance between the eyes, height, depth, radius; lid: how far down the upper lid rests, in radians above the middle.
BASE = dict(seed=0, w=1.0, eye=(0.043, 0.006, 0.079, 0.0265), lid=0.42, lidtilt=0.0, cheek=1.0, chin=1.0, chinlong=0.0, jaw=1.0, brow=1.0, browtilt=0.0, nose='hook', nosesize=1.0, mouth=0.05, smile=0.010, mouthy=-0.062, ear=1.0, earup=0.10, earback=0.35, eardroop=0.0, wrinkle=0.6, warts=5, freckles=0.0, teeth='snaggle', lips=1.0, sag=0.0)
FACES = {
    'nib': dict(seed=1, nose='hook', w=0.95, chin=1.1, chinlong=0.014, brow=1.15, browtilt=0.25, ear=1.05, earup=0.16, warts=4, teeth='snaggle', wrinkle=0.7, smile=0.014),
    'snub': dict(seed=2, nose='bulb', w=1.07, eye=(0.046, 0.008, 0.080, 0.028), cheek=1.5, chin=0.7, jaw=1.12, brow=0.7, mouth=0.056, smile=0.019, ear=0.95, earup=0.02, wrinkle=0.25, warts=2, freckles=1.0, teeth='gap', lid=0.55),
    'elder': dict(seed=3, nose='droop', w=0.98, eye=(0.042, 0.004, 0.076, 0.0245), lid=0.16, lidtilt=-0.22, cheek=0.7, chin=1.25, chinlong=0.010, brow=1.25, browtilt=-0.15, ear=1.12, earup=-0.10, eardroop=0.05, wrinkle=1.25, warts=8, teeth='few', smile=0.008, sag=1.0),
    'brute': dict(seed=4, nose='flat', w=1.08, eye=(0.047, 0.008, 0.080, 0.0235), lid=0.28, lidtilt=0.12, cheek=1.15, chin=1.6, jaw=1.45, brow=1.75, browtilt=0.2, mouth=0.060, smile=0.004, mouthy=-0.066, ear=0.8, earup=0.05, wrinkle=0.7, warts=6, teeth='tusks', lips=1.2),
    'lass': dict(seed=5, nose='pert', w=0.94, eye=(0.044, 0.006, 0.080, 0.0295), lid=0.5, cheek=1.25, chin=0.7, jaw=0.85, brow=0.45, mouth=0.042, smile=0.013, ear=1.02, earup=0.2, earback=0.45, wrinkle=0.12, warts=1, freckles=0.8, teeth='gap', lips=1.35),
    'lank': dict(seed=6, nose='long', w=0.9, eye=(0.040, 0.014, 0.077, 0.027), lid=0.10, lidtilt=-0.1, cheek=0.8, chin=0.9, chinlong=0.022, jaw=0.85, brow=1.0, browtilt=-0.2, mouth=0.044, mouthy=-0.074, smile=0.006, ear=1.2, earup=-0.18, eardroop=0.08, wrinkle=0.5, warts=3, teeth='buck'),
    'imp': dict(seed=7, nose='button', w=1.0, eye=(0.046, 0.002, 0.079, 0.0315), lid=0.62, cheek=1.35, chin=0.6, jaw=0.9, brow=0.55, mouth=0.050, mouthy=-0.066, smile=0.018, ear=1.22, earup=0.12, earback=0.25, wrinkle=0.08, warts=0, freckles=0.6, teeth='gap', lid2=0),
}
NOSE = {  # points from between the eyes to the tip and radii, then the size and place of the nostril wings
    'hook': ([(0, .022, .098), (0, .006, .116), (0, -.010, .140), (0, -.030, .156), (0, -.045, .152)], [.011, .0125, .0145, .0145, .008], (.0115, .0135, -.030, .130)),
    'bulb': ([(0, .016, .098), (0, .002, .108), (0, -.014, .126)], [.010, .013, .0235], (.012, .021, -.022, .112)),
    'droop': ([(0, .022, .096), (0, .002, .114), (0, -.022, .136), (0, -.046, .144)], [.0115, .0135, .0175, .0155], (.0135, .0165, -.034, .121)),
    'flat': ([(0, .018, .102), (0, .002, .108), (0, -.018, .118)], [.013, .0155, .017], (.0155, .0215, -.022, .108)),
    'pert': ([(0, .016, .097), (0, -.002, .106), (0, -.014, .125)], [.008, .0095, .0125], (.009, .0115, -.019, .111)),
    'long': ([(0, .026, .094), (0, .002, .112), (0, -.024, .136), (0, -.040, .154)], [.0105, .0125, .0145, .0125], (.0105, .0135, -.036, .132)),
    'button': ([(0, .010, .098), (0, -.004, .105), (0, -.015, .118)], [.007, .010, .0155], (.009, .012, -.020, .108)),
}
SKULL = melt(0.03, ell((0, .038, -.022), (.099, .088, .104)), ell((0, -.004, .012), (.088, .078, .084)))

def ear_frame(k):
    """The ear's own axes: along it, across it and through it."""
    along = V([math.cos(k['earup']) * math.cos(k['earback']), math.sin(k['earup']), -math.cos(k['earup']) * math.sin(k['earback'])]); through = np.cross(along, [0, 1, 0]); through /= np.linalg.norm(through); through = -through if through[2] < 0 else through
    across = np.cross(through, along); return V(np.column_stack([along, across, through]))
def ear(k):
    """A long pointed ear with a rolled rim, a hollow, and a few nicks."""
    R, long, root, rng = ear_frame(k), 0.205 * k['ear'], V([.082 * k['w'], .002, -.012]), np.random.default_rng(k['seed'])
    nicks = [(rng.uniform(.45, .9), rng.choice([-1, 1]), rng.uniform(.006, .012)) for _ in range(2 + k['seed'] % 2)]
    def place(P):
        q = np.column_stack([np.abs(P[:, 0]), P[:, 1:]]) - root; q = q @ R; u = np.clip(q[:, 0] / long, -.2, 1.15); q[:, 1] += k['eardroop'] * u ** 2 * 1.4 - 0.012 * np.sin(u * 3); q[:, 2] -= 0.02 * np.sin(u * 3.0); return q, u
    def f(P):
        side = np.sign(P[:, 0]); q, u = place(P); t = np.clip(u, 0, 1); wide = (0.050 * np.sqrt(np.clip(t + .06, 0, 1)) * (1 - t) ** 0.72 * 1.55 + 0.0012) * k['ear'] ** 0.5
        v = q[:, 1] / np.maximum(wide, 1e-3); bow = 0.013 * (v * v - .5) * (1 - t) + 0.004 * np.sin(u * 9 + side) * v
        edge = np.abs(q[:, 1]) - wide; w = np.abs(q[:, 2] - bow) - (0.0022 + 0.0016 * (1 - t)); rim = np.hypot(edge + .0005, q[:, 2] - bow - .001) - (.0032 * (1 - t) ** .5 + .0012)
        over = q[:, 0] - long; d = np.maximum(np.maximum(edge * 0.75, w), np.maximum(over, -q[:, 0] - .02)); d = smin(d, np.maximum(rim, over), 0.004)
        # The inner fold, from the root to half way.
        fold = np.hypot(q[:, 1] - wide * .32 * np.cos(u * 4), q[:, 2] - bow - .003) - .0036 * ramp(.75, .15, u); d = smin(d, np.maximum(np.maximum(fold, over), -q[:, 0]), .005)
        for a, s, r in nicks: d = -smin(-d, np.hypot(q[:, 0] - a * long, q[:, 1] - s * (0.050 * math.sqrt(a) * (1 - a) ** .72 * 1.55 * k['ear'] ** .5 + .001)) - r * .55, .002)
        return d * .8
    f.place = place; f.long = long; return f

def make(name):
    k = {**BASE, **FACES[name]}; s, (ex, ey, ez, er) = k['seed'], k['eye']; rng = np.random.default_rng(s * 7 + 1); E = ear(k); w = k['w']; my, mw = k['mouthy'], k['mouth']; pts, rad, (wr, wx, wy, wz) = NOSE[k['nose']]; ns = k['nosesize']
    c, b, j = k['cheek'], k['brow'], k['jaw']; drop_ = -.034 * j - k['chinlong']
    base = melt(.030, lambda P: SKULL(P / V([w, 1, 1])) * min(1, w), ell((0, -.020, .034), (.074 * w, .072, .066)), mirror(chain([(.062 * w, -.030, -.004), (.050 * w * j ** .4, -.072, .022), (.018, -.088 + k['chinlong'] * -.6, .056)], [.028, .026 * j ** .5, .024])), ell((0, -.092 + drop_ * .35, .066), (.022 * k['chin'] ** .5 + .004, .018 * k['chin'], .020)))
    base = melt(.022, base, mirror(ell((.060 * w, -.022, .068), (.026 * c ** .5, .021 * c ** .5, .024 * c ** .5))))
    bt = k['browtilt']; ridge_ = mirror(chain([(.008, ey + .031 - bt * .02, ez + .026), (ex, ey + .040, ez + .021 + .003 * b), (ex + .031, ey + .030 + bt * .03, ez - .006), (ex + .044, ey + .016, ez - .034)], [.0085 * b, .0115 * b, .0085 * b, .004]))
    base = melt(.024, base, ridge_)
    hollow = mirror(ell((ex, ey, ez + .010), (er * 1.24, er * 1.13, er * 1.2))); base = cut(base, hollow, .012)
    nose = melt(.010, chain(pts, np.array(rad) * ns), mirror(ell((wx, wy, wz), (wr, wr * .9, wr * 1.15)))); base = melt(.013, base, nose)
    base = cut(base, mirror(ell((wx * .72, wy - wr * .55, wz + wr * .55), (wr * .42, wr * .5, wr * .62), rot(.5, .3, 0))), .003)
    # Mouth: where it runs, and how far forward the face is there.
    xs = np.linspace(-1.25, 1.25, 41); curve_y = lambda x: my + k['smile'] * (np.clip(np.abs(x) / mw, 0, 1.2) ** 2) + .0025 * np.sin(x * 60 + s) * (np.abs(x) < mw * 1.3)
    zs = drop(base, np.column_stack([xs * mw, curve_y(xs * mw), np.full(41, .2)]), (0, 0, -1))[:, 2]; front = lambda x: np.interp(x, xs * mw, zs).astype(f32); t = np.linspace(-1, 1, 21); L = k['lips']
    up = chain(np.column_stack([t * mw, curve_y(t * mw) + .0062, front(t * mw) - .0035]), .0058 * L * (1 - .6 * t ** 4), straight=True); low = chain(np.column_stack([t * mw * .94, curve_y(t * mw) - .0078, front(t * mw) - .0035]), .0072 * L * (1 - .55 * t ** 4), straight=True)
    base = melt(.009, base, up, low)
    def slit(P): x = P[:, 0]; return np.maximum(np.maximum(np.abs(P[:, 1] - curve_y(x)) - .0014 * np.clip(1.2 - (np.abs(x) / mw) ** 3, .25, 1), np.abs(x) - mw), front(x) - .020 - P[:, 2])
    inside = ell((0, my - .001, .050), (mw * .92, .020, .036)); inner = cut(inside, lambda P: front(P[:, 0]) - .012 - P[:, 2])
    # Skin round the eyes: a fold above, a bag below.
    ring_ = lambda a0, a1, r, off, th: mirror(chain([(ex + math.cos(a) * r, ey + math.sin(a) * r * .93, ez + math.sqrt(max(0, er * er * 1.25 - (r * .9) ** 2)) + off) for a in np.linspace(a0, a1, 9)], th * np.sin(np.linspace(.35, 2.8, 9)) + .0008, 3))
    bag = ring_(math.pi * 1.04, math.pi * 1.96, er * .93, .0005, .0042); bag2 = ring_(math.pi * 1.1, math.pi * 1.9, er * 1.28, -.002, .0035 + .003 * k['sag']); fold = ring_(.08, math.pi - .08, er * 1.10, .0015, .0050 + .001 * k['sag'])
    base = melt(.005, base, bag, fold); base = melt(.009, base, bag2)
    if k['wrinkle'] > .2: # from the nose round the mouth
        lines = mirror(chain([(wx + wr * .9, wy + .008, wz - .012), (mw * .86, my + .024, .083), (mw * 1.18, my + .002, .070), (mw * 1.1, my - .022, .062)], [.002, .0045, .004, .0015])); on = base; base = lambda P, on=on, lines=lines: on(P) + .0042 * min(1.3, k['wrinkle']) * np.exp(-np.maximum(lines(P), 0) / .0045)
    neck = chain([(0, -.050, -.030), (0, -.105, -.034), (0, -.165, -.036)], [.054 * w, .044, .050]); base = melt(.022, base, neck); base = melt(.014, base, E)
    warts = []
    for _ in range(k['warts']):
        a = rng.uniform(-1.25, 1.25); y = rng.uniform(-.09, .09); p = drop(base, [(math.sin(a) * .3, y, math.cos(a) * .3)], (-math.sin(a), 0, -math.cos(a)))[0]
        if np.hypot(abs(p[0]) - ex, p[1] - ey) > er * 1.35 and not (abs(p[1] - my) < .018 and abs(p[0]) < mw * 1.1): warts.append((p, rng.uniform(.0022, .0048)))
    if warts: base = melt(.004, base, *[ell(p, r) for p, r in warts])
    W = k['wrinkle']
    def folds(P):
        x, y, z = P.T; ax = np.abs(x); d = np.zeros(len(P), f32); n = noise(P, 14, s) * .010
        brow = ramp(ey + .036, ey + .052, y) * ramp(ey + .115, ey + .07, y) * ramp(.0, .05, z); d += -.0016 * W * brow * (.5 + .5 * np.sin((y + n + .10 * ax * ax) * 640)) ** 2 * ramp(.085, .055, ax)
        d += -.0016 * W * bell(ax - .008, .0035) * bell(y - ey - .032, .013) * ramp(.05, .09, z) # a frown
        ang = np.arctan2(y - ey, ax - ex - er * .8); r = np.hypot(ax - ex - er * .8, y - ey); d += -.0014 * W * ramp(.006, .012, r) * ramp(.036, .018, r) * (.5 + .5 * np.sin(ang * 13 + n * 60)) ** 2 * ramp(1.25, .8, np.abs(ang)) # crow's feet
        d += -.0010 * W * ramp(.03, .0, np.abs(y - my + .034)) * (.5 + .5 * np.sin((x + n) * 420)) ** 2 * ramp(.045, .02, ax) * ramp(.05, .08, z)
        d += -.0016 * W * ramp(-.105, -.125, y) * (.5 + .5 * np.sin((y + n * 1.5) * 420)) ** 2 # the neck
        return d + noise(P, 26, s + 2) * .0016 + noise(P, 60, s + 5) * .0005
    f = lambda P: base(P) - folds(P); f = cut(f, union(slit, inner), .0018)
    q_ear = lambda P: E.place(P)
    def fine(P):
        a, b_, _ = cells(P, 420, s); q, u = q_ear(P); inear = ramp(.02, .3, u) * (E(P) < .004); d = -.00022 * ramp(.35, .0, a) * (1 - inear * .6) + .00016 * (b_ - a) + fbm(P, 300, s, 2) * .00016
        # Veins that branch along the ears.
        v = ridge(np.column_stack([u * 1.1 + 5, q[:, 1] * 24, q[:, 2] * 0]), 3.2, s, 2); d += inear * .0007 * ramp(.74, .95, v) + .00035 * ridge(P, 60, s + 1, 2) * W; return d
    ff = lambda P: f(P) - fine(P)
    skin_ = Skin(k, E, base, curve_y, my, mw, ex, ey, er, warts)
    lo, hi = (-.33, -.17, -.17), (.33, .145, .19); m = grow(f, lo, hi, .0017); m = largest(facing(m, f), .3); m.v = settle(f, m.v, 1)
    out = {}
    for lod, tris in (('', 15000), ('@low', 3600)):
        q = thin(m, tris); q.v = settle(f, q.v, 1); q.normals(); out[lod] = q
    # Lids: thin caps that turn about the middle of the eyes.
    def lid(P):
        q = np.column_stack([np.abs(P[:, 0]) - ex, P[:, 1] - ey, P[:, 2] - ez]); r = np.linalg.norm(q, axis=1); edge = k['lid'] + k['lidtilt'] * q[:, 0] / er; y2 = q[:, 1] * np.cos(edge) - q[:, 2] * np.sin(edge)
        d = np.abs(r - er * 1.055) - .0011; roll = np.hypot(r - er * 1.06, y2) - .0021; return smin(np.maximum(np.maximum(d, -y2), np.maximum(-.9 * q[:, 2] - q[:, 1] * .55, -(q[:, 2] + er * .55))), np.maximum(roll, -q[:, 2]), .001)
    L_ = {'': solid(lid, (-.09, -.05, .02), (.09, .06, .13), .0013, 1500), '@low': solid(lid, (-.09, -.05, .02), (.09, .06, .13), .0013, 420)}
    for lod in out:
        h, l = out[lod], L_[lod]; l.normals(); jaw_weights(h, k, curve_y, mw, my); bind(l, 'lids'); out[lod] = (h, l)
    h, l = unwrap(out['']); bake('face_' + name, [h, l], [(ff, skin_), (lambda P: lid(P) - fine(P) * .7 + .0005 * ridge(P * V([.3, 1, 1]), 150, 3, 2) * W, skin_.lid)], 1024, .03)
    # The rough version borrows the picture from the nearest point of the fine one.
    from scipy.spatial import cKDTree
    res = {'': merge([h, l])}
    lows = []
    for (fine_, rough_) in zip((h, l), out['@low']): lows.append(borrow(rough_, fine_))
    res['@low'] = merge(lows)
    for q in res.values(): q.col = np.ones_like(q.v)
    ew = eyes(k); tw = teeth(k, curve_y, front, my, mw); bw = brows(k, f, rng)
    pickle.dump(dict(k=k, skin=res, eyes=ew, teeth=tw, hair=bw, over=None), open(os.path.join(KEEP, f'face_{name}.pkl'), 'wb')); return res

def borrow(rough_, fine_):
    """Each triangle takes its place in the picture from the island of the fine mesh that lies nearest to its middle."""
    import trimesh
    t = trimesh.Trimesh(fine_.v, fine_.f, process=False); e = np.vstack([fine_.f[:, [0, 1]], fine_.f[:, [1, 2]]])
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    _, lab = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (len(fine_.v),) * 2)); isl = lab[fine_.f[:, 0]]; mid = rough_.v[rough_.f].mean(1); from trimesh.proximity import closest_point
    _, _, ti = closest_point(t, mid); own = isl[ti]; o = Mesh(rough_.v[rough_.f].reshape(-1, 3), np.arange(len(rough_.f) * 3).reshape(-1, 3)); o.n = rough_.n[rough_.f].reshape(-1, 3); o.j = rough_.j[rough_.f].reshape(-1, 4); o.w = rough_.w[rough_.f].reshape(-1, 4); uv = np.zeros((len(o.v), 2), f32); lab3 = np.repeat(own, 3)
    for i in np.unique(own):
        sel = np.nonzero(lab3 == i)[0]; sub = trimesh.Trimesh(fine_.v, fine_.f[isl == i], process=False); cp, _, tt = closest_point(sub, o.v[sel]); tri = sub.faces[tt]; b = trimesh.triangles.points_to_barycentric(fine_.v[tri], cp); uv[sel] = (fine_.uv[tri] * np.nan_to_num(b)[:, :, None]).sum(1)
    o.uv = uv; return o

class Skin:
    """Where the skin is pale, flushed, speckled, veined or dirty. The goblin's own colour multiplies it."""
    def __init__(s, k, E, base, cy, my, mw, ex, ey, er, warts): s.__dict__.update(locals()); del s.__dict__['s']
    def __call__(s, P, N, ao, thin_):
        k, sd = s.k, s.k['seed']; x, y, z = P.T; ax = np.abs(x); one = np.ones((len(P), 1), f32); C = one * V([.74, .74, .70]); n1 = fbm(P, 16, sd, 4); n2 = fbm(P, 45, sd + 3, 3); at = lambda C, c, w: C + (V(c) - C) * np.clip(w, 0, 1)[:, None]
        C = at(C, [.60, .74, .52], ramp(.0, .5, n1) * .8); C = at(C, [.88, .74, .50], ramp(.0, .55, -n1) * .75); C *= (1 + n2 * .30)[:, None]
        nose = near(P, [0, NOSE[k['nose']][0][-1][1], NOSE[k['nose']][0][-1][2]], .026); q, u = s.E.place(P); inear = ramp(.03, .25, u) * (s.E(P) < .005)
        C = at(C, [.98, .56, .46], nose * .62); C = at(C, [.98, .60, .48], (near(np.abs(P), [.064, .030, .075], .024) + 0) * .0 + bell(ax - .064, .02) * bell(y + .028, .018) * ramp(.03, .07, z) * .5)
        C = at(C, [.96, .56, .44], inear * ramp(.1, .8, u) * .55); front = N[:, 2] > .15; C = at(C, [.95, .50, .42], inear * front * ramp(.7, .1, np.abs(q[:, 1]) / .03) * .45)
        v = ridge(np.column_stack([u * 1.1 + 5, q[:, 1] * 24, q[:, 2] * 0]), 3.2, sd, 2); C = at(C, [.52, .24, .25], inear * ramp(.70, .95, v) * .55)
        r = np.hypot(ax - s.ex, (y - s.ey)); C = at(C, [.56, .42, .46], bell(r - s.er * 1.0, .010) * ramp(.03, .06, z) * (.45 + .25 * k['sag'])); C = at(C, [.93, .88, .70], ramp(-.035, -.10, y) * ramp(.02, .07, z) * .35)
        yc = s.cy(x); lips = bell(y - yc, .0085 * k['lips']) * ramp(s.mw * 1.1, s.mw * .9, ax) * ramp(.045, .07, z); C = at(C, [.62, .34, .33], lips * .72)
        a, b, i = cells(P, 95, sd + 9); C = at(C, [.50, .37, .22], ramp(.30, .16, a) * (i > 1 - .28 * k['freckles'] - .06) * ramp(-.05, .0, y) * ramp(.0, .06, z) * .7)
        a, b, i = cells(P, 38, sd + 4); C = at(C, [.42, .44, .28], ramp(.34, .2, a + n2 * .1) * (i > .80) * ramp(.055, .085, y - z * .12) * .6) # liver spots over the crown
        for p, w in s.warts: C = at(C, [.66, .42, .32], near(P, p, w * 1.5) * .8)
        inside = np.maximum(ramp(.055, .02, ax) * bell(y - s.my, .02) * (z < .080) * (np.abs(N[:, 2]) < 2) * (s.base(P) < -.004), 0); C = at(C, [.30, .07, .07], inside)
        C *= (.42 + .58 * ao ** 1.1)[:, None]; C = at(C, C * V([1.15, .82, .70]), (1 - ao) * .8); C *= (1 - .22 * ramp(.1, .5, fbm(P, 30, sd + 8, 3)))[:, None]
        rough = .56 + n2 * .10 - .14 * nose - .16 * lips + .10 * inear - .10 * bell(ax, .03) * ramp(.03, .07, y) - .3 * (inside > .5); return C, rough
    def lid(s, P, N, ao, thin_):
        n = fbm(P, 60, 4, 3); C = V([.80, .66, .56])[None] * (1 + n * .3)[:, None]; edge = np.ones(len(P)); C = C * (.5 + .5 * ao)[:, None]; return C, .46 + n * .1

def jaw_weights(m, k, cy, mw, my):
    x, y, z = m.v.T; ax = np.abs(x); ex, ey, ez, er = k['eye']; s = y - cy(np.clip(x, -mw, mw)); wide = np.maximum(ax - mw, 0) * 1.0 + .0004; jaw = ramp(wide, -wide, s) * ramp(-.075, .005, z) * ramp(-.125, -.098, y) ; hold = ramp(.0, -.07, z) * .4; jaw = jaw * (1 - hold)
    neck = ramp(-.088, -.128, y) * (1 - jaw); side = ramp(-.012, .012, x); brow = bell(ax - ex, .03) * bell(y - ey - .040, .013) * ramp(.05, .08, z) * .95; free = (1 - jaw) * (1 - neck)
    corner = np.exp(-((ax - mw) ** 2 + (y - my - k['smile']) ** 2) / .014 ** 2) * ramp(.03, .055, z) * .9; mid = (1 - corner)
    bind(m, {'head': free * (1 - brow) * mid, 'jaw': jaw * mid, 'neck': neck * mid, 'browL': free * brow * side * mid, 'browR': free * brow * (1 - side) * mid, 'cornerL': corner * side, 'cornerR': corner * (1 - side)})

def eyes(k):
    """Balls, and the coloured fronts that slide over them. uv is the place on the front of the eye; red of the point colour is 0 on the coloured part."""
    ex, ey, ez, er = k['eye']; out = []
    for s in (1, -1):
        a = lathe([(math.sin(t) * er, math.cos(t) * er) for t in np.linspace(.0001, math.pi * .62, 13)], 28, R=rot(math.pi / 2)); a.normals(); a.uv = a.v[:, :2] / er; a.v = a.v + V([s * ex, ey, ez]); a.col = np.ones_like(a.v); bind(a, 'head')
        ir = er * .60; R = er * 1.012; b = lathe([(math.sin(t) * R, math.cos(t) * R + .0016 * math.cos(min(1, t / .56) * math.pi / 2)) for t in np.linspace(.0001, math.asin(ir / R), 9)], 28, R=rot(math.pi / 2)); b.normals(); b.uv = b.v[:, :2] / ir; b.v = b.v + V([s * ex, ey, ez]); b.col = np.ones_like(b.v); b.col[:, 0] = 0; bind(b, 'gaze'); out += [a, b]
    return facing_out(merge(out))
def facing_out(m):
    a, b, c = (m.v[m.f[:, i]] for i in range(3)); n = np.cross(b - a, c - a); bad = (n * m.n[m.f[:, 0]]).sum(1) < 0
    m.f[bad] = m.f[bad][:, ::-1]; return m

def teeth(k, cy, front, my, mw):
    rng, out = np.random.default_rng(k['seed'] + 40), []
    def tooth(x, up, wide, long, sharp, lean=0., out_=0.):
        d = 1 if up else -1; z = float(front(np.array([x * .9]))[0]) - .0075 + out_; y = float(cy(np.array([x]))[0]) + d * .006; n = 6; t = np.linspace(0, 1, n); r = wide * (1 - sharp * t ** 1.6) * np.where(t > .95, .55, 1); p = np.column_stack([x + lean * t * long, y - d * t * long, z + np.sin(t * 1.5) * .002 * np.ones(n)])
        q = strand(p, r, 8); q.v[:, 2] = z + (q.v[:, 2] - z) * .7; e = Mesh(np.vstack([q.v, p[-1:]]), np.vstack([q.f, [[(n - 1) * 8 + i, (n - 1) * 8 + (i + 1) % 8, n * 8] for i in range(8)]])); e.normals(); e = fix(e, p); shade_ = .55 + .45 * np.append(np.repeat(t, 8), 1); e.col = V(shade_[:, None] * V([1, .93, .74]) * rng.uniform(.75, 1)); bind(e, 'head' if up else 'jaw'); return e
    def fix(m, p):
        c = p.mean(0); a, b, cc = (m.v[m.f[:, i]] for i in range(3)); n = np.cross(b - a, cc - a); mid = (a + b + cc) / 3; ax = p[np.abs(mid[:, None, 1] - p[None, :, 1]).argmin(1)]; bad = (n * (mid - ax)).sum(1) < 0; m.f[bad] = m.f[bad][:, ::-1]; return m.normals()
    kind = k['teeth']; row = np.linspace(-.82, .82, 9)
    for i, t in enumerate(row):
        if kind == 'gap' and i == 5: continue
        if kind == 'few' and i in (1, 3, 4, 7): continue
        out.append(tooth(t * mw + rng.normal(0, .0006), True, .0042 + rng.uniform(-.0007, .0009), .0105 + rng.uniform(-.002, .003), .35 + .4 * rng.random(), rng.normal(0, .12)))
        if kind == 'few' and i in (2, 6): continue
        out.append(tooth(t * mw * .92 + rng.normal(0, .0006), False, .0038 + rng.uniform(-.0006, .0008), .0095 + rng.uniform(-.002, .003), .4 + .4 * rng.random(), rng.normal(0, .12)))
    if kind == 'snaggle': out += [tooth(.55 * mw, False, .0046, .021, .85, .12, .0075), tooth(-.32 * mw, True, .0042, .0165, .7, -.1, .0068)]
    if kind == 'tusks': out += [tooth(s * .62 * mw, False, .0066, .030 + s * .003, .88, s * .12, .0085) for s in (1, -1)]
    if kind == 'buck': out += [tooth(s * .0052, True, .0052, .0185, .12, 0, .0062) for s in (1, -1)]
    if kind == 'gap': out += [tooth(-.45 * mw, True, .0040, .0145, .8, 0, .006)]
    if kind == 'few': out += [tooth(-.5 * mw, False, .0044, .0175, .75, .1, .007)]
    m = merge(out); m.uv = V(m.v[:, :2] / .3); return m

def brows(k, f, rng):
    """Bristles: eyebrows on their own bones, and tufts in the ears."""
    ex, ey, ez, er = k['eye']; out = []; bushy = 1.0 + .6 * k['sag'] + .3 * (k['brow'] > 1.1)
    if k['seed'] in (5, 7): bushy = .6
    for s, bone in ((1, 'browL'), (-1, 'browR')):
        n = int(46 * bushy); t = rng.uniform(-1, 1, n); x = s * (ex + t * .026); y = ey + .039 - .006 * t ** 2 + k['browtilt'] * t * .016 + rng.normal(0, .0028, n); p = drop(f, np.column_stack([x, y, np.full(n, .22)]), (0, 0, -1))
        for i in range(n):
            g = grad(f, p[i:i + 1])[0]; way = V([s * (.7 + .3 * t[i]), .45 - .5 * (t[i] > .5) + rng.normal(0, .25), .35]); long = rng.uniform(.009, .016) * bushy ** .7; q = [p[i] - g * .001, p[i] + g * .003 + way * long * .4, p[i] + g * .003 + way * long + V([0, -long * .25, 0])]; h = strand(q, [.0011, .0009, .0002]); h.col = np.full_like(h.v, rng.uniform(.65, 1.2)); out.append(bind(h, bone))
    E = ear(k); R = ear_frame(k)
    for s in (1, -1):
        for _ in range(16 if k['seed'] in (5, 7) else 26):
            a = V([.082 * k['w'], .002, -.012]) + R @ V([rng.uniform(.012, .05), rng.uniform(-.016, .016), .004]); way = R @ V([rng.uniform(.6, 1.1), rng.normal(0, .35), rng.uniform(.4, .8)]); long = rng.uniform(.018, .040); q = np.array([a, a + way * long * .5 + V([0, .002, 0]), a + way * long + V([0, -long * .3, 0])]); q[:, 0] *= s; h = strand(q, [.0010, .0008, .0002]); h.col = np.full_like(h.v, rng.uniform(.7, 1.25)); out.append(bind(h, 'head'))
    m = merge(out); m.uv = V(np.column_stack([m.v[:, 0] * 30, m.v[:, 1] * 4])); return m

if __name__ == '__main__':
    import time
    for n in sys.argv[1:] or FACES: t = time.time(); make(n); print(n, round(time.time() - t), 's', flush=True)
