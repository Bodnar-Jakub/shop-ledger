"""Animals with bones: a pony, two dogs, a cat and hens.
    python tools/gfx/crew_beasts.py [pony] [dog] [cat] [hen]      then always writes public/gfx/models/crew-beasts.glb and src/three/beasts.json, the joints
uv1 holds how long the fur is (metres, times ten) and is nothing on hooves, noses and straps.
"""
import pickle, sys
from scipy.spatial import cKDTree
from crew_sdf import *
from crew_heads import KEEP, facing_out
from crew_goblins import dyed, worn, low

LEGS = ('FL', 'FR', 'HL', 'HR')
def joints_of(d):
    """Mirrors the left legs, and lists joints as name -> [parent, x, y, z]."""
    out = {}
    for n, (p, *at) in d.items():
        out[n] = [p, *at]
        if n[-1:] == 'L' or n[:2] in ('FL', 'HL'): f = lambda s: s and (s[0] + 'R' + s[2:] if s[:2] in ('FL', 'HL') else s[:-1] + 'R' if s[-1] == 'L' else s); out[f(n)] = [f(p), -at[0], *at[1:]]
    return out
def follow(m, J, radii, soft, only=None, power=4):
    """Weighs every point by how near each bone runs."""
    names = list(J); kids = {n: [k for k in J if J[k][0] == n] for n in names}; pulls = {}
    for n in names:
        a = V(J[n][1:]); ends = [V(J[k][1:]) for k in kids[n]]; ends = [e for e, k in zip(ends, kids[n]) if n[:2] not in LEGS or k[:2] in LEGS] or [a + V(radii[n][1]) if isinstance(radii.get(n), tuple) else a]
        if n == 'trunk': ends = [V(radii['trunk'][1]), V(radii['trunk'][2])]; a = ends[0]; ends = ends[1:]
        r = radii.get(n, .03); r = r[0] if isinstance(r, tuple) else r; d = np.min([cap(a, e + 1e-5, r)(m.v) for e in ends], 0); w = (soft / (np.maximum(d, 0) + soft)) ** power
        if n[:2] in LEGS: w = w * (ramp(-soft * .5, soft * .5, m.v[:, 0]) if n[1] == 'L' else ramp(soft * .5, -soft * .5, m.v[:, 0]))
        pulls[n] = w
    return bind(m, pulls, names)
def fur(m, amount): m.uv2 = V(np.column_stack([np.broadcast_to(amount(m.v) if callable(amount) else amount, len(m.v)) * 10, np.zeros(len(m.v))])); return m
def laid(m, mat, scale=1.):
    o = boxed(m, mat, scale); o.uv2 = m.uv2[cKDTree(m.v).query(o.v)[1]]; return o
class Animal:
    def __init__(s, J, radii, soft): s.J, s.radii, s.soft, s.all = joints_of(J), radii, soft, []; s.radii = {**radii, **{k[0] + 'R' + k[2:] if k[:2] in ('FL', 'HL') else k[:-1] + 'R': v if not isinstance(v, tuple) else (v[0], (-v[1][0], *v[1][1:])) for k, v in radii.items() if k[:2] in ('FL', 'HL') or k[-1] == 'L'}}; s.names = list(s.J)
    def add(s, mat, m, col=None, length=0., bone=None, scale=1.):
        if col is not None: paint(m, col)
        elif m.col is None: m.col = np.ones_like(m.v)
        bind(m, bone, s.names) if bone else (m.w is None and follow(m, s.J, s.radii, s.soft)); fur(m, length)
        if m.uv is None: m = laid(m, mat, scale)
        s.all.append((mat, m)); return m
    def eyes(s, at, r, bone='head', out=.0):
        for i in (1, -1):
            c = V([i * at[0], *at[1:]]); way = V([i, .15, .55 + out]); way /= np.linalg.norm(way); x = np.cross([0, 1, 0], way); x /= np.linalg.norm(x); R = np.column_stack([x, np.cross(way, x), way]); a = lathe([(math.sin(t) * r, math.cos(t) * r) for t in np.linspace(.0001, math.pi * .6, 11)], 20, R=rot(math.pi / 2)); a.normals(); a.uv = a.v[:, :2] / (r * .86); a.col = np.ones_like(a.v); a.col[np.hypot(a.v[:, 0], a.v[:, 1]) < r * .87, 0] = 0; facing_out(a); a.v = V(a.v @ R.T + c); a.n = V(a.n @ R.T); bind(a, bone, s.names); fur(a, 0); s.all.append(('eye', a))
    def locks(s, roots, way, long, r, col, bone=None, seg=5, mat='fur', sag=.5, clump=6, spread=.12, seed=1):
        g, ms = np.random.default_rng(seed), []
        for p, w, l in zip(roots, way, long):
            for _ in range(clump):
                w2 = V(w) + V(g.normal(0, spread, 3)); l2 = l * g.uniform(.6, 1.1); a, b = g.normal(0, .25, 2); pts = V([V(p) + V(g.normal(0, r * 2.2, 3)) + w2 * l2 * t + V([a * t * t * l2 * .4, -sag * l2 * t * t, b * t * t * l2 * .3]) for t in np.linspace(0, 1, seg + 1)]); q = strand(pts, np.append(np.linspace(1, .75, seg), .08) * r, 3); q.col = V(np.repeat(np.linspace(.55, 1.15, seg + 1), 3)[:, None] * g.uniform(.6, 1.25) * V(col)); root = Mesh(np.tile(V(p), (len(q.v), 1)), q.f)
                if bone == 'near': q.v2 = None; follow(root, s.J, s.radii, s.soft); q.j, q.w = root.j, root.w
                elif bone == 'self': follow(q, s.J, s.radii, s.soft)
                else: bind(q, bone, s.names)
                ms.append(q)
        m = facing_out(merge(ms)); m.uv = V(np.column_stack([m.v[:, 0] * 12 + m.v[:, 2] * 5, m.v[:, 1] * 2])); fur(m, 0); s.all.append((mat, m))
def mir(*fs): return [mirror(f) for f in fs]
def coat(P, base, seed, k=1.): return np.repeat((1 + k * (.22 * fbm(P, 9 / k if False else 9, seed, 3) + .12 * fbm(P * V([1, 1, .25]), 60, seed + 2, 2)))[:, None], 3, 1) * V(base)

def pony():
    J = {'trunk': [None, 0, 1.0, 0], 'neck': ['trunk', 0, 1.12, .50], 'neck2': ['neck', 0, 1.32, .66], 'head': ['neck2', 0, 1.51, .80], 'jaw': ['head', 0, 1.46, .87], 'earL': ['head', .055, 1.60, .80], 'tail1': ['trunk', 0, 1.18, -.66], 'tail2': ['tail1', 0, 1.02, -.74], 'tail3': ['tail2', 0, .80, -.76],
         'FL0': ['trunk', .11, 1.10, .34], 'FL1': ['FL0', .13, .82, .41], 'FL2': ['FL1', .13, .47, .41], 'FL3': ['FL2', .13, .16, .40], 'HL0': ['trunk', .11, 1.04, -.46], 'HL1': ['HL0', .13, .78, -.34], 'HL2': ['HL1', .13, .48, -.50], 'HL3': ['HL2', .13, .16, -.475]}
    A = Animal(J, {'trunk': (.20, (0, 1.02, -.42), (0, 1.02, .34)), 'neck': .14, 'neck2': .10, 'head': (.07, (0, -.17, .32)), 'jaw': (.03, (0, -.12, .20)), 'earL': (.02, (.01, .13, 0)), 'tail1': .03, 'tail2': .03, 'tail3': (.03, (0, -.3, 0)), 'FL0': .05, 'FL1': .05, 'FL2': .03, 'FL3': (.03, (0, -.14, .03)), 'HL0': .09, 'HL1': .06, 'HL2': .035, 'HL3': (.03, (0, -.14, .03))}, .045)
    ribs = melt(.10, ell((0, 1.02, .13), (.225, .265, .40)), ell((0, .975, -.12), (.23, .255, .38)), ell((0, 1.075, -.42), (.205, .225, .26)), ell((0, .99, .42), (.16, .23, .19)), ell((0, 1.20, .30), (.06, .09, .20)), chain([(0, 1.10, .46), (0, 1.30, .64), (0, 1.47, .775)], [.175, .130, .098]))
    legs = mir(melt(.05, ell((.125, .95, .39), (.068, .20, .125), rot(.25)), chain([(.13, .84, .40), (.13, .66, .41), (.13, .50, .412)], [.080, .057, .046]), ell((.13, .465, .415), (.046, .058, .050))), melt(.018, chain([(.13, .47, .41), (.13, .40, .405), (.13, .24, .402), (.13, .17, .40)], [.044, .033, .030, .036]), ell((.13, .155, .392), (.036, .036, .044)), chain([(.13, .15, .40), (.13, .075, .432)], [.034, .041])),
        melt(.06, ell((.115, .97, -.43), (.105, .22, .17), rot(-.2)), chain([(.13, .80, -.35), (.13, .66, -.42), (.13, .52, -.495)], [.105, .066, .044]), ell((.13, .485, -.51), (.040, .060, .055))), melt(.018, chain([(.13, .49, -.505), (.13, .40, -.495), (.13, .24, -.482), (.13, .17, -.475)], [.045, .036, .033, .038]), ell((.13, .155, -.485), (.037, .036, .046)), chain([(.13, .15, -.475), (.13, .075, -.443)], [.035, .042])))
    f = melt(.035, ribs, legs[0], legs[2]); f = melt(.02, f, legs[1], legs[3]); sk = melt(.025, ell((0, 1.515, .845), (.076, .080, .090)), chain([(0, 1.50, .87), (0, 1.41, 1.0), (0, 1.335, 1.105)], [.070, .056, .047]), ell((0, 1.322, 1.125), (.050, .050, .056)), ell((0, 1.292, 1.120), (.036, .028, .040)), *mir(ell((.036, 1.455, .895), (.034, .072, .078)), chain([(.050, 1.535, .905), (.052, 1.49, .97), (.036, 1.42, 1.02)], [.016, .011, .008]), ell((.066, 1.535, .905), (.018, .020, .026)))); f = melt(.04, f, sk)
    ear = mirror(lambda P: both(melt(.006, chain([(.050, 1.585, .815), (.066, 1.650, .805), (.070, 1.735, .815)], [.026, .031, .004])), lambda P: -ell((.068, 1.665, .838), (.021, .060, .022))(P), .003)(P)); f = melt(.012, f, ear); f = cut(f, mirror(ell((.030, 1.330, 1.172), (.010, .016, .012), rot(0, 0, -.4))), .006); f = cut(f, mirror(chain([(0, 1.302, 1.18), (.034, 1.312, 1.13), (.038, 1.330, 1.075)], [.0032, .0035, .002])), .003); f = cut(f, mirror(ell((.081, 1.533, .915), .0165)), .003)
    g = lambda P: f(P) - .006 * ramp(-.1, .5, noise(P, 6, 3)) - .004 * ridge(P * V([1, .7, 1]), 11, 4, 2) * ramp(.6, .9, P[:, 1])
    def col(P):
        y = P[:, 1]; C = coat(P, dyed('fur', '#6b4d38'), 3); pale = np.maximum(ramp(.90, .74, y) * (np.abs(P[:, 0]) < .16) * (np.abs(P[:, 2]) < .33), ramp(1.36, 1.30, y) * ramp(1.05, 1.13, P[:, 2])); C = C + (coat(P, dyed('fur', '#9a8064'), 4) - C) * pale[:, None] * .8; C = C + (dyed('fur', '#33231a') - C) * (ramp(.60, .36, y) * .85)[:, None]; bl = ramp(.022, .012, np.abs(P[:, 0]) + .006 * noise(P, 30, 3)) * ramp(.90, .95, P[:, 2]) * ramp(1.33, 1.38, y); C = C + (dyed('fur', '#e6dccb') - C) * bl[:, None]; sock = ramp(.30, .26, y + .02 * noise(P, 20, 1)) * (P[:, 0] > 0) * (P[:, 2] < 0); C = C + (dyed('fur', '#d8ccb8') - C) * sock[:, None]; return C * (1 - .5 * (np.linalg.norm(np.column_stack([np.abs(P[:, 0]), P[:, 1:]]) - V([.081, 1.533, .915]), axis=1) < .022))[:, None]
    A.add('fur', solid(g, (-.32, .05, -.75), (.32, 1.78, 1.22), .0085, 15000), col, lambda P: .006 * ramp(.2, .5, P[:, 1]))
    hoof = mirror(union(drum((.13, .036, .440), .062, .036, .008, None, .046), drum((.13, .036, -.436), .064, .036, .008, None, .047))); A.add('bone polish=0.4', solid(lambda P: hoof(P) - .0015 * np.sin(P[:, 1] * 420), (-.23, -.01, -.53), (.23, .09, .53), .0062, 1500), dyed('bone', '#3a2f27')); A.eyes((.070, 1.533, .912), .0185)
    rng = np.random.default_rng(3); t = rng.uniform(0, 1, 150); y = np.interp(t, [0, .5, 1], [1.27, 1.455, 1.60]); z = np.interp(t, [0, .5, 1], [.38, .60, .80]); A.locks(np.column_stack([rng.normal(0, .008, 150), y, z]), np.column_stack([np.full(150, .75), np.full(150, .25), np.full(150, .05)]), rng.uniform(.17, .30, 150), .0052, dyed('fur', '#33221a'), 'near', 4, sag=.95, clump=4, spread=.16)
    A.locks([(rng.normal(0, .015), 1.61, .835) for _ in range(20)], [(rng.normal(0, .18), .15, .9) for _ in range(20)], rng.uniform(.13, .20, 20), .004, dyed('fur', '#33221a'), 'head', sag=.75, seed=4)
    k = 46; A.locks([(rng.normal(0, .022), 1.18 - .02 * rng.random(), -.655) for _ in range(k)], [(rng.normal(0, .10), -.50, -.42) for _ in range(k)], rng.uniform(.60, .85, k), .0068, dyed('fur', '#2e1f18'), 'self', 7, sag=.42, clump=6, seed=5, spread=.05)
    for z0 in (.375, -.505): A.locks([(i * .13 + math.sin(a) * .036, .155, z0 + .02 + math.cos(a) * .040) for i in (1, -1) for a in np.linspace(1.4, 4.9, 9)], [(math.sin(a) * .35, -.75, math.cos(a) * .35) for i in (1, -1) for a in np.linspace(1.4, 4.9, 9)], [.09] * 18, .0035, dyed('fur', '#4a3426'), 'near', 3, clump=5, seed=6)
    # Harness: a stuffed collar with its wooden hames, a pad with a girth, breeching and a bridle.
    body_ = lambda P: ribs(P) - .004; CR = rot(-.42); co = lambda P: ring((0, 1.085, .50), .205, .040, CR)(P * V([1.08, 1, 1])); colr = lambda P: np.hypot(np.maximum(np.abs(body_(P) - .022) - .010, 0), (V(P - V([0, 1.08, .475])) @ V([0, -.42, .91]))) - .028; A.add('leather', solid(lambda P: colr(P) - .003 * noise(P, 26, 3), (-.32, .70, .2), (.32, 1.45, .72), .0082, 2600), worn('leather', '#4d2f1b', 4, 0), bone='trunk')
    def strap(field, mid, half, off=.004, thick=.007, lo=(-.32, .6, -.8), hi=(.32, 1.4, .7), n=1500, c='#3a2415', bone='trunk'): A.add('leather', solid(both(shell(field, off, thick), lambda P: np.abs(mid(P)) - half, .002), lo, hi, .0066, n), worn('leather', c, 6, 0), bone=bone)
    strap(body_, lambda P: P[:, 2] + .02 + .05 * (P[:, 1] - 1), .030); strap(body_, lambda P: P[:, 2] + .02 + .05 * (P[:, 1] - 1), .055, .010, .016, (-.3, 1.17, -.2), (.3, 1.4, .2), 700, '#5a3822'); strap(melt(.05, ribs, legs[2]), lambda P: P[:, 1] - 1.00 - .10 * np.maximum(P[:, 2] + .2, 0) - 9 * (P[:, 2] > .30), .022, .006, .007, (-.34, .85, -.8), (.34, 1.15, .32), 1900)
    for m_, h in ((lambda P: (P - V([0, 1.40, 1.03])) @ V([0, -.60, .80]), .011), (lambda P: (P - V([0, 1.545, .86])) @ V([0, -.30, .95]), .011)): strap(sk, m_, h, .003, .005, (-.12, 1.2, .7), (.12, 1.7, 1.2), 500, bone='head')
    for i in (1, -1): c = drop(sk, [(i * .3, 1.415, 1.02)], (-i, 0, 0))[0]; q = drop(sk, [(i * .3, 1.55, .853)], (-i, 0, 0))[0]; A.add('leather', facing_out(strand([c + V([i * .006, 0, 0]), (c + q) / 2 + V([i * .010, 0, 0]), q + V([i * .006, 0, 0])], .0065, 5)), dyed('leather', '#3a2415'), bone='head'); A.add('brass', solid(ring(c + V([i * .010, 0, 0]), .017, .0042, rot(0, 0, math.pi / 2)), c - .04, c + .04, .003, 260), None, bone='head')
    for i in (1, -1): p = [(i * .125, 1.33, .42), (i * .215, 1.13, .50), (i * .20, .93, .585), (i * .09, .80, .60)]; A.add('oak', solid(chain(p, [.012, .019, .018, .012]), (-.3, .7, .3), (.3, 1.45, .7), .007, 500), worn('oak', '#7a5534', 3, 0), bone='trunk'); c = V([i * .245, 1.02, .52]); A.add('brass', solid(ring(c, .024, .006, rot(0, 0, math.pi / 2)), c - .05, c + .05, .0042, 260), None, bone='trunk')
    return A

def small(kind):
    dog = kind != 'cat'; k = 1. if dog else .585; X = lambda *p: tuple(v * k for v in p)
    if dog:
        J = {'trunk': [None, 0, .36, 0], 'neck': ['trunk', 0, .42, .20], 'head': ['neck', 0, .505, .275], 'jaw': ['head', 0, .485, .305], 'earL': ['head', .042, .555, .268], 'tail1': ['trunk', 0, .415, -.245], 'tail2': ['tail1', 0, .46, -.33], 'tail3': ['tail2', 0, .53, -.385],
             'FL0': ['trunk', .050, .40, .15], 'FL1': ['FL0', .060, .295, .165], 'FL2': ['FL1', .060, .150, .160], 'FL3': ['FL2', .060, .045, .165], 'HL0': ['trunk', .050, .37, -.17], 'HL1': ['HL0', .062, .265, -.115], 'HL2': ['HL1', .062, .135, -.215], 'HL3': ['HL2', .062, .042, -.195]}
        body_ = melt(.045, ell((0, .365, .10), (.082, .108, .145)), ell((0, .375, -.04), (.072, .082, .155)), ell((0, .378, -.165), (.070, .080, .090)), ell((0, .335, .175), (.055, .080, .055)), chain([(0, .40, .17), (0, .465, .235), (0, .515, .272)], [.068, .053, .047]))
        head = melt(.018, ell((0, .527, .290), (.054, .050, .060)), chain([(0, .515, .325), (0, .503, .375), (0, .497, .405)], [.033, .026, .021]), chain([(0, .486, .315), (0, .478, .395)], [.022, .014]), *mir(ell((.032, .505, .300), (.024, .026, .030)), chain([(.012, .548, .330), (.030, .550, .322)], [.011, .010])))
        ear = mirror(lambda P: ell((0, .004, 0), (.024, .047, .0065))(V((P - V([.066, .530, .270])) @ rot(0, .5, .42) + V([[0, 0, 1]]) * (9 * ((P[:, 1] - .545) ** 2)[:, None]))) * .8); eye_ = (.0265, .5335, .3345); er = .0092; nose = (0, .5075, .4215); mz = (.0, .4895)
        limbs = [melt(.02, ell((.052, .355, .150), (.030, .075, .048)), chain([(.060, .30, .165), (.060, .22, .163), (.060, .155, .160)], [.034, .024, .0185]), chain([(.060, .155, .160), (.060, .09, .160), (.060, .050, .165)], [.0185, .0145, .0165])), melt(.02, ell((.054, .335, -.165), (.038, .085, .066)), chain([(.062, .275, -.12), (.062, .20, -.165), (.062, .145, -.21)], [.040, .024, .0165]), chain([(.062, .142, -.213), (.062, .09, -.205), (.062, .045, -.197)], [.0175, .0135, .0160]))]; paws = [(.060, .175), (.062, -.180)]; pr = 1.
        tail = chain([(0, .41, -.235), (0, .445, -.31), (0, .50, -.365), (0, .57, -.385)], [.026, .021, .017, .008])
    else:
        J = {'trunk': [None, 0, .205, 0], 'neck': ['trunk', 0, .235, .115], 'head': ['neck', 0, .272, .155], 'jaw': ['head', 0, .262, .175], 'earL': ['head', .024, .308, .155], 'tail1': ['trunk', 0, .235, -.150], 'tail2': ['tail1', 0, .235, -.225], 'tail3': ['tail2', 0, .275, -.285],
             'FL0': ['trunk', .026, .225, .095], 'FL1': ['FL0', .032, .165, .108], 'FL2': ['FL1', .032, .085, .104], 'FL3': ['FL2', .032, .025, .108], 'HL0': ['trunk', .028, .215, -.105], 'HL1': ['HL0', .036, .150, -.065], 'HL2': ['HL1', .036, .078, -.130], 'HL3': ['HL2', .036, .024, -.118]}
        body_ = melt(.028, ell((0, .205, .065), (.045, .054, .085)), ell((0, .203, -.025), (.047, .053, .095)), ell((0, .210, -.105), (.044, .051, .056)), chain([(0, .222, .10), (0, .256, .135), (0, .275, .150)], [.038, .031, .030]))
        head = melt(.010, ell((0, .286, .168), (.0400, .0355, .0370)), *mir(ell((.0135, .2705, .1985), (.0135, .0105, .0110)), ell((.026, .272, .178), (.017, .016, .018))), ell((0, .2805, .2020), (.0095, .0100, .0110)), ell((0, .2600, .1940), (.0115, .0075, .0100)))
        ear = mirror(both(both(slab((.0275, .322, .158), (.030, .036, .0045), .003, rot(-.15, .35, 0)), lambda P: (P[:, 0] - .0275) * .80 + (P[:, 1] - .345) * .55, .003), lambda P: -(P[:, 0] - .0275) * .88 + (P[:, 1] - .345) * .42, .003)); eye_ = (.0178, .2905, .1952); er = .0084; nose = (0, .2790, .2115); mz = (0, .2675)
        limbs = [melt(.012, ell((.028, .200, .092), (.017, .042, .028)), chain([(.032, .168, .106), (.032, .12, .106), (.032, .088, .104)], [.0185, .0135, .0115]), chain([(.032, .088, .104), (.032, .05, .104), (.032, .028, .107)], [.0115, .0098, .0108])), melt(.012, ell((.030, .188, -.100), (.022, .048, .040)), chain([(.036, .155, -.068), (.036, .115, -.10), (.036, .083, -.127)], [.0225, .0145, .0105]), chain([(.036, .082, -.129), (.036, .05, -.124), (.036, .026, -.119)], [.0110, .0092, .0105]))]; paws = [(.032, .114), (.036, -.110)]; pr = .62
        tail = chain([(0, .232, -.145), (0, .230, -.215), (0, .262, -.275), (.006, .320, -.300)], [.0125, .0115, .0110, .0075])
    rad = {'trunk': (.06 * k, (0, .37 * (1 if dog else .56), -.16 * k), (0, .37 * (1 if dog else .56), .11 * k)), 'neck': .045 * k, 'head': (.035 * k, (0, 0, .09 * k)), 'jaw': (.010 * k, (0, -.004, .08 * k)), 'earL': (.010 * k, (.02 * k, -.04 if dog else .035, 0)), 'tail1': .015 * k, 'tail2': .012 * k, 'tail3': (.01 * k, (0, .06, -.01)), 'FL0': .022 * k, 'FL1': .018 * k, 'FL2': .012 * k, 'FL3': (.012 * k, (0, -.02 * k, .03 * k)), 'HL0': .035 * k, 'HL1': .022 * k, 'HL2': .012 * k, 'HL3': (.012 * k, (0, -.02 * k, .03 * k))}
    A = Animal(J, rad, .012 * k); toes = [melt(.006 * pr, ell((x, .016 * pr, z), (.0205 * pr, .0165 * pr, .027 * pr)), *[ell((x + dx * pr, .0135 * pr, z + dz * pr), (.0082 * pr, .0125 * pr, .0155 * pr)) for dx, dz in ((-.0155, .019), (-.0052, .026), (.0060, .026), (.0160, .019))]) for x, z in paws]
    f = melt(.022 * k, body_, *mir(limbs[0], limbs[1])); f = melt(.010 * k, f, *mir(*toes)); f = melt(.020 * k, f, head); f = melt(.008 * k, f, tail); f = melt(.005 * k, f, ear); ns = ell(nose, (.0105 * pr, .0082 * pr, .0075 * pr) if dog else (.0045, .0032, .0032)); f = cut(f, mirror(ell(eye_, er * 1.02)), .002 * k); my = mz[1]; f = cut(f, mirror(chain([(0, my, nose[2] + .004), (.014 * pr * (1 if dog else .8), my - .003 * pr, nose[2] - .020 * pr), (.024 * pr * (1 if dog else .8), my + .001, nose[2] - .055 * pr * (1 if dog else .5))], [.0014, .0018, .0010])), .001)
    g = lambda P: f(P) - .0022 * k * fbm(P, 24 / k, 3, 2); res = .0042 * (1 if dog else .56); lo, hi = ((-.13, -.004, -.42), (.13, .63, .45)) if dog else ((-.075, -.002, -.32), (.075, .38, .23)); m = solid(g, lo, hi, res, 7500); m2 = solid(ns, V(nose) - .03, V(nose) + .03, res * .45, 260)
    el = lambda P: np.linalg.norm(np.column_stack([np.abs(P[:, 0]), P[:, 1:]]) - V(eye_), axis=1)
    def length(P):
        y, z = P[:, 1], P[:, 2]; hd = np.exp(-np.maximum(head(P), 0) / (.02 * k)); leg = ramp(.20 * k, .08 * k, y); L = (.021 if dog else .0125) * (1 - .55 * leg) * (1 - .62 * hd) * (1 - .5 * np.exp(-np.maximum(ear(P), 0) / .003)); tl = np.exp(-np.maximum(tail(P), 0) / .01); L = L * (1 + (.9 if dog else .55) * tl); L = L * (1 + .55 * near(P, (0, .40 * (1 if dog else .56), .20 * k), .09 * k)); return L * ramp(er * 1.05, er * 2.0, el(P)) * ramp(0, .012 * k, ns(P)) * ramp(.004, .02 * k, y)
    def pattern(which):
        def c(P):
            x, y, z = P.T; n = fbm(P, 11 / k, 5, 3); at = lambda C, h, w: C + (coat(P, dyed('fur', h), 7) - C) * np.clip(w, 0, 1)[:, None]
            if which == 'dog': C = coat(P, dyed('fur', '#9a6a3c'), 3); C = at(C, '#4a3222', ramp(.02, .10, y - .385 + .05 * n) * ramp(.22, .1, z)); C = at(C, '#d9c3a0', ramp(.32, .26, y + .03 * n) * ramp(.28, .24, y) * .9); C = at(C, '#d9c3a0', near(P, (0, .34, .22), .085) * 1.2); C = at(C, '#d9c3a0', ramp(.345, .375, z) * .95 + ramp(.012, .006, np.abs(x)) * ramp(.30, .33, z)); C = at(C, '#3c281b', np.exp(-np.maximum(ear(P), 0) / .004) * .85)
            elif which == 'hound': C = coat(P, dyed('fur', '#77736c'), 3); C = at(C, '#2f2c2b', ramp(-.02, .08, y - .37 + .06 * n) * .85); C = at(C, '#c9beaa', ramp(.28, .22, y) + ramp(.37, .39, z)); C = at(C, '#2a2625', np.exp(-np.maximum(ear(P), 0) / .004)); C = at(C, '#a8784a', bell(np.abs(x) - .025, .008) * bell(y - .552, .007) * ramp(.3, .32, z))
            else: st = np.sin(z * 190 + 3.2 * n + np.abs(x) * 25 + (y - .2) * 45); C = coat(P, dyed('fur', '#5d564e'), 3); C = at(C, '#26221f', ramp(.1, .7, st) * ramp(.15, .19, y) * .85); C = at(C, '#8d7a62', ramp(.17, .14, y) * .4); C = at(C, '#d8d0c2', ramp(.055, .045, y + .004 * n) + near(P, (0, .195, .15), .042) * 1.3 + near(P, (0, .264, .205), .016) * 1.2); C = at(C, '#26221f', ramp(.012, .003, np.abs(np.abs(x) - .012)) * ramp(.305, .312, y) * .7)
            return C * (1 - .75 * ramp(er * 1.5, er * 1.02, el(P)))[:, None] * (1 - .8 * bell(y - my, .0012) * ramp(nose[2] - .06 * pr, nose[2] - .03 * pr, z))[:, None]
        return c
    A.eyes(eye_, er, out=.75 if dog else 1.3); A.add('ceramic wet=0.8', m2, dyed('ceramic', '#1b1614' if dog else '#8a4a44'), bone='head'); A.locks([V([i * (.018 if dog else .012), nose[1] - .010 * pr, nose[2] - .012 * pr]) for i in (1, -1) for _ in range(6)], [(i * 1., rngv, .35) for i in (1, -1) for rngv in np.linspace(-.3, .3, 6)], [.034 if dog else .040] * 12, .00035, dyed('fur', '#e8e2d6'), 'head', 4, clump=1, sag=.2)
    if dog: ne = chain([(0, .40, .17), (0, .465, .235), (0, .515, .272)], [.064, .050, .045]); cl = both(shell(ne, .010, .005), lambda P: np.abs((P - V([0, .447, .222])) @ V([0, .72, .69])) - .0085, .002); A.add('leather', solid(cl, (-.1, .33, .1), (.1, .56, .34), .0036, 700), worn('leather', '#7a2f22', 3, 0), bone='neck'); tag = drop(lambda P: ne(P) - .016, [(0, .43, .5)], (0, 0, -1))[0] + V([0, -.022, .004]); A.add('brass', solid(drum(tag, .010, .0018, .001, rot(math.pi / 2)), tag - .02, tag + .02, .002, 120), None, bone='neck')
    skins = {n: paint(copy(m), pattern(n)) for n in (('dog', 'hound') if dog else ('cat',))}; A.skins = {}
    for n, q in skins.items(): follow(q, A.J, A.radii, A.soft); fur(q, length); A.skins[n] = laid(q, 'fur', .5)
    return A

def feather(p, way, up, long, wide, col, tip, curl=.15, seg=4):
    """One feather: a vane folded a little along its quill."""
    way = V(way) / np.linalg.norm(way); up = V(up); up = up - way * (up @ way); up /= np.linalg.norm(up); side = np.cross(up, way); v, c, f = [], [], []
    for i in range(seg + 1): t = i / seg; w = wide * (math.sin(math.pi * min(1, .16 + t * .80)) ** .7) * (1 if i < seg else .25); m = V(p) + way * long * t - up * long * curl * t * t; v += [m - side * w - up * w * .28, m, m + side * w - up * w * .28]; q = V(col) * (.50 + .5 * t) if t < .8 else V(tip); c += [q * .92, q * 1.08, q * .92]
    for i in range(seg):
        a = i * 3
        for s in (0, 1): f += [[a + s, a + s + 1, a + s + 4], [a + s, a + s + 4, a + s + 3]]
    m = Mesh(v, f); m.normals(); m.col = V(c); m.n = V(m.n * np.sign((m.n @ up).sum())); m.f = m.f if (np.cross(m.v[m.f[0, 1]] - m.v[m.f[0, 0]], m.v[m.f[0, 2]] - m.v[m.f[0, 0]]) @ up) > 0 else m.f[:, ::-1].copy(); m.uv = V(np.column_stack([np.tile([0, .06, .12], seg + 1), np.repeat(np.arange(seg + 1) / seg * long * 2, 3)])); return m
def hen():
    J = {'trunk': [None, 0, .17, 0], 'neck': ['trunk', 0, .215, .070], 'neck2': ['neck', 0, .262, .098], 'head': ['neck2', 0, .308, .108], 'tail1': ['trunk', 0, .215, -.095], 'wingL': ['trunk', .062, .205, .045], 'HL1': ['trunk', .034, .145, -.005], 'HL2': ['HL1', .036, .085, -.022], 'HL3': ['HL2', .036, .012, .002]}
    A = Animal(J, {'trunk': (.055, (0, .18, -.06), (0, .18, .04)), 'neck': .025, 'neck2': .018, 'head': (.014, (0, 0, .02)), 'tail1': (.02, (0, .06, -.05)), 'wingL': (.008, (.01, -.02, -.10)), 'HL1': .012, 'HL2': .004, 'HL3': (.004, (0, -.008, .03))}, .010); rng = np.random.default_rng(4)
    b = melt(.03, ell((0, .180, .010), (.066, .066, .088), rot(-.15)), ell((0, .165, .050), (.056, .058, .052)), ell((0, .200, -.075), (.036, .036, .055), rot(.5)), chain([(0, .205, .062), (0, .258, .098), (0, .305, .108)], [.044, .024, .0165])); hd = melt(.006, b, ell((0, .312, .114), (.0175, .0180, .0230))); hd = cut(hd, mirror(ell((.0165, .317, .121), .0048)), .001); plume = mirror(ell((.036, .135, -.006), (.024, .034, .028))); f = melt(.014, hd, plume)
    A.add('fur', solid(f, (-.09, .09, -.14), (.09, .34, .15), .0042, 2600), lambda P: coat(P, dyed('fur', '#ffffff'), 3) * .62 * (1 - .4 * ramp(.2, .13, P[:, 1]))[:, None])
    out = []; hits = []; k = 0
    while len(out) < 700:
        t, y = rng.uniform(-math.pi, math.pi), rng.uniform(.105, .305); c = V([0, y, np.interp(y, [.1, .2, .26, .31], [-.01, -.01, .098, .108])]); d = V([math.sin(t), 0, math.cos(t)]); p = drop(f, [c + d * .16], -d)[0]; k += 1
        if p[1] > .298 or abs(f(p[None])[0]) > .002: continue
        n = grad(f, p[None], .003)[0]; hk = ramp(.20, .27, p[1]) * (p[2] > .03); way = V([0, -.55, -1.]) * (1 - hk) + V([0, -1.15, -.10 + (p[2] - .1) * 4]) * hk; way = way - n * (way @ n); way = way / np.linalg.norm(way) + n * .30; l = mix(.040, .030, hk) * rng.uniform(.8, 1.2) * (1.15 if p[2] < -.05 else 1); g = rng.uniform(.75, 1.15); q = feather(p + n * .0015, way, n, l, mix(.0118, .0062, hk), dyed('fur') * g, dyed('fur') * g * (1.25 if rng.random() < .75 else .7), .20); root = Mesh(np.tile(p, (len(q.v), 1)), q.f); follow(root, A.J, A.radii, A.soft); q.j, q.w = root.j, root.w; out.append(q)
    for i in (1, -1):
        for row, (n, l, w, y0) in enumerate(((9, .062, .0115, .212), (9, .085, .0105, .198), (8, .108, .0095, .184))):
            for j in range(n): u = j / (n - 1); p = V([i * (.064 + .010 * math.sin(u * 3) + .003 * (2 - row)), y0 - .012 * u, .050 - .075 * u]); q = feather(p, (i * .02, -.16 - .22 * (1 - u) + .10 * row, -1), (i, .25, 0), l * (1 - .15 * abs(u - .5)), w, dyed('fur') * rng.uniform(.6, .9), dyed('fur') * (.42 if row == 2 else .95), .05); bind(q, 'wingL' if i > 0 else 'wingR', A.names); out.append(q)
    for j in range(17): u = (j / 16 - .5) * 2; q = feather((u * .016, .215, -.095), (u * .42, 1.05 - abs(u) * .55, -.80), (np.sign(u) * .8 + .01, .5, .4), rng.uniform(.085, .118) * (1 - .15 * abs(u)), .0135, dyed('fur') * .6, dyed('fur') * .30, .16); bind(q, 'tail1', A.names); out.append(q)
    m = merge(out); fur(m, 0); m.uv2[:, 1] = 1; A.all.append(('fur', m))
    red = union(*[ell((0, .334 + dy, z), (.0028, r, r * .85)) for z, dy, r in ((.126, .001, .0075), (.116, .005, .0095), (.105, .005, .0100), (.095, .001, .0085))], ell((0, .328, .110), (.0032, .009, .021)), mirror(ell((.0065, .2915, .1285), (.0028, .0105, .0055))), mirror(ell((.0168, .3165, .1210), (.0022, .0085, .0105)))); A.add('wax wet=0.2', solid(red, (-.03, .27, .07), (.03, .36, .15), .0017, 1500), dyed('wax', '#b3231b'), bone='head'); bk = melt(.002, chain([(0, .3135, .130), (0, .3115, .142), (0, .3060, .1525)], [.0062, .0045, .0008]), chain([(0, .3070, .130), (0, .3050, .146)], [.0045, .0009])); A.add('bone polish=0.4', solid(bk, (-.02, .29, .11), (.02, .33, .17), .0016, 420), dyed('bone', '#d9a94a'), bone='head'); A.eyes((.0150, .3170, .1215), .0046, out=-.35)
    leg = mirror(melt(.003, chain([(.035, .125, -.012), (.036, .085, -.022), (.036, .045, -.008), (.036, .012, .001)], [.0105, .0062, .0045, .0056]), *[chain([(.036, .011, .002), (.036 + dx * .5, .0085, .002 + dz * .5), (.036 + dx, .0045, .002 + dz)], [.0050, .0042, .0026]) for dx, dz in ((0, .044), (.022, .034), (-.020, .035), (-.004, -.022))])); A.add('scales', solid(lambda P: leg(P) - .0007 * np.sin(P[:, 1] * 900) * ramp(.01, .02, P[:, 1]), (-.075, -.001, -.05), (.075, .15, .065), .0024, 2200), dyed('scales', '#c9923c')); return A

def lesser(m, mat):
    """For slow machines: sculpted parts thinned out; eyes stay as they are."""
    if mat == 'eye': return copy(m, uv2=m.uv2)
    o = low(m, .2); o = o if o.uv is not None else boxed(o, mat); o.uv2 = m.uv2[cKDTree(m.v).query(o.v)[1]]; return o
def gather():
    parts, J = [], {}
    for n in ('pony', 'dog', 'cat', 'hen'):
        p = os.path.join(KEEP, f'beast_{n}.pkl')
        if not os.path.exists(p): continue
        joints, all_, skins = pickle.load(open(p, 'rb')); J[n] = joints; all_ = [('fur dye=a' if n == 'hen' and m == 'fur' else m, q) for m, q in all_]
        for mat in dict.fromkeys(m for m, _ in all_): qs = [q for m, q in all_ if m == mat]; o = merge(qs); o.uv2 = np.concatenate([q.uv2 for q in qs]); parts.append((n + '/' + ('eyes' if mat == 'eye' else 'body'), mat, o))
        for k, q in skins.items(): parts.append((f'{n}/coat_{k}', 'fur', q))
    write('crew-beasts', parts + [(n + '@low', mat, lesser(q, mat)) for n, mat, q in parts]); json.dump(J, open(os.path.join(ROOT, 'src', 'three', 'beasts.json'), 'w'), indent=1, default=float)
if __name__ == '__main__':
    for n in sys.argv[1:]:
        A = hen() if n == 'hen' else pony() if n == 'pony' else small(n); sk = getattr(A, 'skins', {}); ms = [q for m, q in A.all if m != 'eye'] + list(sk.values())
        keep = [(q, q.uv2) for q in ms]; shade([q for m, q in A.all if m != 'eye'] + list(sk.values())[:1], .10 if n != 'pony' else .25, 32, .75)
        if len(sk) > 1: a, b = list(sk.values())[:2]; pal = None; shade([b], .10, 32, .75)
        J = {k: [v[0], *[round(float(x), 4) for x in v[1:]]] for k, v in A.J.items()}; pickle.dump((J, A.all, sk), open(os.path.join(KEEP, f'beast_{n}.pkl'), 'wb')); print(n, sum(len(q.f) for q in ms), flush=True)
        if os.environ.get('LOOK'): mean = V(json.load(open(MATS + '/fur.json'))['mean']); v = [copy(q, col=q.col * mean if m == 'fur' else q.col * .2) for m, q in A.all] + [copy(q, col=q.col * mean) for q in list(sk.values())[:1]]; look(v, os.environ['LOOK'] + n + '.png', ((.6, .15), (1.57, 0), (3.6, .2)), px=640)
    gather()
