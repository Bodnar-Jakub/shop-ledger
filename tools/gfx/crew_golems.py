"""Three stone figures: a mossy porter of field stones, a sooty smith of split basalt with a fire inside, and a dressed-stone guardian in steel.
    python tools/gfx/crew_golems.py [porter] [smith] [guardian]      then always writes public/gfx/models/crew-golems.glb
Every piece moves with one bone. "dye=a" is the stone itself, which the game colours.
"""
import pickle, sys
from crew_sdf import *
from crew_heads import KEEP, facing_out
from crew_goblins import dyed, worn, strap_, low, other, SWAP
EMBER = '#ff8a24'
FEW = .36  # Triangles given to every piece, of the number asked for.

def stone(f, seed, rough_=1.0, crack=1.0, chips=0, box=None):
    """Weathers a shape: uneven, chipped along the edges, cracked."""
    rng = np.random.default_rng(seed); cuts = []
    if chips and box is not None:
        c, h = V(box[0]), V(box[1])
        for _ in range(chips): d = V(rng.choice([-1, 1], 3) * rng.uniform(.4, 1, 3) * (rng.random(3) > .28)); d = d if np.linalg.norm(d) > .3 else V([1, 1, 0]); d /= np.linalg.norm(d); cuts.append((d, (np.abs(d) * h).sum() * rng.uniform(.80, .97) + d @ c))
    def g(P):
        q = P + np.column_stack([noise(P, 7, seed + i * 3) for i in range(3)]) * .010 * rough_; d = f(V(q))
        for n, k in cuts: d = np.maximum(d, P @ n - k + .003 * noise(P, 22, seed + 2))
        d = d - rough_ * (.0065 * fbm(P, 11, seed, 3) - .0045 * ramp(.35, .75, ridge(P, 16, seed + 1, 3)) * .6)
        c = ridge(P, 3.1, seed + 5, 2); return d + crack * .013 * ramp(.905, .975, c) * ramp(-.2, .2, noise(P, 3, seed + 8))
    return g
def rocky(f, seed, soot=0.):
    def c(P):
        n = grad(f, P, .004); inner = f(P - n * .016) + .016; edge = ramp(.001, .010, inner); cr = ramp(.0, .006, f(P + n * .010) * -1 + .010); m = 1 + .32 * fbm(P, 5, seed, 4) + .16 * fbm(P, 28, seed + 2, 2); m = m * (1 + .42 * edge) * (1 - .55 * cr) * (1 - .30 * ramp(.35, .0, P[:, 1])); a, _, i = cells(P, 16, seed); li = ramp(.36, .22, a + .12 * noise(P, 50, seed)) * (i > .82) * (1 - soot)
        C = np.repeat(m[:, None], 3, 1); C = C + (V([1.25, 1.3, 1.05]) * 1.1 - C) * (li * .55)[:, None]; C *= (1 - soot * ramp(.1, .5, fbm(P, 7, seed + 9, 3)) * .65)[:, None]; return C * dyed('rock')
    return c

class Golem:
    def __init__(s, up, sh): s.up, s.sh, s.all, s.stones = up, sh, [], []
    def add(s, bone, mat, f, lo, hi, res, tris, col=None, lift=True, two=False, crumbs=.02):
        m = solid(f, lo, hi, res, max(60, int(tris * FEW)), fine=res * .4, crumbs=crumbs); s.put(bone, mat, m, col, lift, two); return m
    def put(s, bone, mat, m, col=None, lift=True, two=False):
        paint(m, 1. if col is None else col) if not np.isscalar(col) else paint(m, V([col] * 3)); bind(m, bone)
        for q in ([m, other(m)] if two else [m]):
            q = boxed(q, mat, .55 if mat.startswith('rock') else 1.)
            if lift: q.v[:, 1] += s.up
            s.all.append((mat, q))
    def rock(s, bone, c, h, seed, round_=.05, tris=1700, chips=5, rough_=1., crack=1., R=None, moss=0., f=None, two=False, lift=True, soot=0., runes=(), res=.0085, taper=0.):
        """One stone about c, with moss lying on it and signs cut into its front."""
        c, h = V(c), V(h); base = f or slab(c, h, round_, R); 
        if taper: b0 = base; base = lambda P: b0(V(np.column_stack([c[0] + (P[:, 0] - c[0]) / (1 + taper * (P[:, 1] - c[1]) / h[1]), P[:, 1], P[:, 2]])))
        g = stone(base, seed, rough_, crack, chips, (c, h)); lines = [drop(g, np.column_stack([np.array(r)[:, 0] + c[0], np.array(r)[:, 1] + c[1], np.full(len(r), c[2] + h[2] * 2)]), (0, 0, -1)) for r in runes]
        if lines: groove = union(*[chain(l, .0125, straight=True) for l in lines]); g0 = g; g = cut(g0, groove, .006)
        e = h.max() * .35 + .03; lo, hi = c - h - e, c + h + e; m = s.add(bone, 'rock dye=a', g, lo, hi, res, tris, rocky(g, seed, soot), lift, two)
        if lines: glow = facing_out(merge([strand(curve(l + V([0, 0, -.0065]), None, 3)[0], .0062, 6) for l in lines])); s.put(bone, 'plain glow=0.8', glow, dyed('plain', EMBER), lift, two)
        if moss:
            def thick(P): n = grad(g, P, .006); return .024 * (ramp(.35, .8, n[:, 1]) * ramp(-.35 / max(moss, .1), .25, noise(P, 7, seed + 11) + (moss - .7) * .6) + .25 * ramp(.1, .5, n[:, 1]) * ramp(.1, .4, noise(P, 12, seed + 12)) * moss) - .005 + .006 * noise(P, 32, seed + 1)
            mf = lambda P: np.maximum(g(P) - thick(P), -g(P) - .012); mm = largest(facing(grow(mf, lo, hi, res * .8), mf), .02); mm.v = settle(mf, mm.v, 1, res * .4)
            mm.f = mm.f[g(V(mm.v[mm.f].mean(1))) > -.002]; k, i = np.unique(mm.f, return_inverse=True); mm = thin(largest(Mesh(mm.v[k], i.reshape(-1, 3)), .03), int(tris * FEW * .6)); mm.n = grad(mf, mm.v, res * .4)
            s.put(bone, 'moss', mm, lambda P: dyed('moss', '#5c6e30') * (1 + .5 * fbm(P, 20, seed, 3))[:, None], lift, two)
        return g
    def band(s, bone, f, y, wide, seed, lo, hi, mat='rusty', col=None, off=.004, two=False, rivets=8, thick=.014, c=(0, 0)):
        """An iron band laid round a stone, riveted."""
        g = lambda P: both(shell(lambda Q: f(Q), -.012 + off, thick + .012), lambda P: np.abs(P[:, 1] - y) - wide, .005)(P) - .0015 * noise(P, 40, seed); s.add(bone, mat, g, lo, hi, .0062, 1300, col, True, two)
        if rivets:
            a = np.arange(rivets) / rivets * 6.283 + .3; p = drop(lambda P: f(P) - thick - off, np.column_stack([c[0] + np.sin(a) * .8, np.full(rivets, y), c[1] + np.cos(a) * .8]), (0, 0, 1)) if False else np.vstack([drop(lambda P: f(P) - thick - off, [(c[0] + math.sin(t) * .8, y, c[1] + math.cos(t) * .8)], (-math.sin(t), 0, -math.cos(t))) for t in a]); s.put(bone, 'iron', facing_out(merge([ball_(q, .0105) for q in p])), None, True, two)
def ball_(c, r, n=5): return lathe([(math.sin(t) * r + 1e-5, -math.cos(t) * r) for t in np.linspace(0, math.pi, n + 2)], 8, c)
def bar(a, b, half, seed=0, r=.006):
    """A squared beam between two points."""
    a, b = V(a), V(b); d = b - a; L = np.linalg.norm(d); y = d / L; x = np.cross(y, [0, 0, 1]) if abs(y[2]) < .9 else np.cross(y, [1, 0, 0]); x /= np.linalg.norm(x); R = V(np.column_stack([x, y, np.cross(x, y)])); g = slab((a + b) / 2, (half[0], L / 2, half[1]), r, R); return lambda P: g(P) - .003 * noise(P, 13, seed) - .0012 * noise(P * V([1, .15, 1]), 90, seed)
RUNES = [[[(0, .06), (0, -.06)], [(0, .06), (.035, .025), (0, -.005)]], [[(-.03, -.06), (0, .06), (.03, -.06)], [(-.018, -.012), (.018, -.012)]], [[(-.028, .06), (.028, .0), (-.028, -.06)], [(.028, .06), (-.028, 0), (.028, -.06)]], [[(0, .062), (0, -.062)], [(-.032, .035), (0, .0), (.032, .035)]]]
def rune(i, x=0, y=0, k=1.): return [[(p[0] * k + x, p[1] * k + y) for p in l] for l in RUNES[i]]

def porter():
    s = Golem(0, .55); R = s.rock; far = lambda c, r: (V(c) - r, V(c) + r)
    R('hips', (0, .84, 0), (.27, .115, .20), 1, .09, 1900, 3, moss=.3); R('spine', (0, 1.0, 0), (.30, .11, .215), 2, .09, 1500, 3)
    ch = melt(.10, ell((0, 1.38, -.01), (.47, .335, .285)), slab((0, 1.33, .02), (.36, .22, .235), .12)); core = V([0, 1.375, .0]); z0 = drop(ch, [(0, 1.375, .8)], (0, 0, -1))[0, 2]; hollow = drum((0, 1.375, z0), .105, .06, .01, rot(math.pi / 2)); chest = lambda P: cut(ch, hollow, .015)(P)
    g = R('chest', (0, 1.36, 0), (.46, .33, .27), 3, .1, 6200, 7, f=chest, moss=.75, runes=rune(0, -.235, -.05, 1.15) + rune(3, .235, -.05, 1.15), res=.0088)
    hz = z0 - .035; s.add('chest', 'plain glow=1.5', lambda P: ell((0, 1.375, hz), (.082, .082, .05))(P) - .006 * noise(P, 30, 3), *far((0, 1.375, hz), .11), .006, 700, lambda P: dyed('plain', '#ff7d1e') * (.45 + 1.1 * ramp(-.2, .5, fbm(P, 24, 4, 3)))[:, None])
    cage = union(ring((0, 1.375, z0 + .004), .112, .016, rot(math.pi / 2), .8), *[chain([(math.sin(t) * .108, 1.375 + math.cos(t) * .108, z0 + .006), (0, 1.375, z0 + .042), (-math.sin(t) * .108, 1.375 - math.cos(t) * .108, z0 + .006)], .0085) for t in (0, 1.05, 2.1)]); s.add('chest', 'rusty', cage, *far((0, 1.375, z0), .16), .0055, 2200)
    R('chest', (0, 1.665, -.03), (.30, .085, .20), 5, .07, 1500, 2, moss=.8)
    for i, bone in ((1, 'chest'), (-1, 'chest')): R(bone, (i * .425, 1.60, -.02), (.155, .150, .165), 8 + i, .12, 1900, 3, moss=1.1)
    # A broad, patient face under one long brow.
    face = melt(.04, slab((0, 1.865, .04), (.205, .155, .175), .09), ell((0, 1.80, .13), (.15, .075, .10))); face = melt(.03, face, ell((0, 1.855, .225), (.048, .062, .045))); eyes = mirror(ell((.098, 1.895, .235), (.050, .036, .055))); face = cut(face, eyes, .012); mouth = chain([(-.10, 1.772, .24), (0, 1.758, .262), (.10, 1.776, .24)], .0095); face = cut(face, mouth, .006); R('head', (0, 1.87, .05), (.21, .16, .19), 12, .08, 3000, 0, f=face, rough_=.7, moss=.9, res=.0072)
    eg = mirror(lambda P: ell((.098, 1.893, .196), (.032, .024, .022))(P)); s.add('head', 'plain glow=1.5', eg, (-.16, 1.84, .15), (.16, 1.95, .24), .005, 460, dyed('plain', EMBER)); R('jaw', (0, 1.705, .065), (.15, .055, .15), 13, .045, 900, 2, moss=.2)
    for side, i in (('L', 1), ('R', -1)):
        bf = lambda P, i=i: chain([(i * .025, 1.948, .232), (i * .10, 1.965, .235), (i * .185, 1.935, .185)], [.022, .032, .024])(P); R('brow' + side, (i * .10, 1.95, .21), (.085, .03, .04), 14 + i, .02, 700, 0, f=bf, rough_=.6, crack=0, moss=1.2, res=.007)
    R('thighL', (.19, .625, 0), (.135, .175, .15), 20, .085, 1300, 3, two=True); R('shinL', (.19, .43, .025), (.105, .085, .12), 21, .07, 800, 2, two=True); R('shinL', (.19, .275, 0), (.130, .125, .14), 22, .07, 1200, 3, two=True, moss=.25)
    R('footL', (.19, .078, .05), (.158, .076, .215), 23, .055, 1500, 3, two=True, moss=.45, f=both(lambda P: slab((.19, .082, .05), (.158, .085, .215), .06)(P), lambda P: .002 - P[:, 1], .004)); R('upperL', (.55, 1.40, 0), (.118, .195, .13), 24, .085, 1400, 3, two=True, moss=.3); R('foreL', (.55, 1.17, 0), (.105, .075, .115), 25, .07, 700, 2, two=True)
    fa = R('foreL', (.555, .955, 0), (.145, .165, .155), 26, .075, 2000, 3, two=True, moss=.35, runes=rune(1, 0, .01, 1.1)); s.band('foreL', slab((.555, .955, 0), (.145, .165, .155), .075), .835, .021, 3, (.35, .78, -.2), (.76, .89, .2), two=True, c=(.555, 0)); hand(s, 1., 30)
    # What it carries things with: a frame of ash poles, a basket, a rolled blanket and a pair of straps.
    w = lambda c='#8a6540': worn('oak', c, 3, 0)
    for i in (-1, 1):
        s.add('chest', 'oak', bar((i * .345, .88, -.355), (i * .375, 2.36, -.39), (.031, .029), i + 5), (i * .36 - .08, .85, -.45), (i * .36 + .08, 2.4, -.3), .0075, 500, w()); s.add('chest', 'oak', bar((i * .36, 1.09, -.34), (i * .35, 1.07, -.82), (.026, .022), i), (i * .36 - .06, 1.0, -.86), (i * .36 + .06, 1.16, -.3), .007, 260, w())
        fs = lambda P: np.minimum(ch(P), np.minimum(slab((0, 1.665, -.03), (.30, .085, .20), .07)(P), ell((i * .425, 1.60, -.02), .165)(P))) - .024; pts = [(i * .30, 1.10, -.36), (i * .30, 1.12, .20), (i * .285, 1.35, .30), (i * .275, 1.62, .25), (i * .27, 1.79, 0), (i * .29, 1.74, -.24), (i * .34, 1.70, -.37)]; c, _ = curve(pts, None, 6); d = fs(c); gr = grad(fs, c, .004); c = c - gr * d[:, None]; c[0] = pts[0]; c[-1] = pts[-1]; s.add('chest', 'leather', lambda P, c=c: strap_(P, c, .036, .0055) - .002 * noise(P, 25, 3), (min(i * .2, i * .42), 1.0, -.42), (max(i * .2, i * .42), 1.9, .42), .0065, 1300, worn('leather', '#6a4527', 5, 0))
    for y_ in (1.02, 1.60, 2.24): s.add('chest', 'oak', bar((-.43, y_, -.365 - (y_ - 1) * .02), (.43, y_ + .012, -.365 - (y_ - 1) * .02), (.026, .024), int(y_ * 9)), (-.48, y_ - .06, -.47), (.48, y_ + .07, -.3), .0075, 420, w('#7a5735')); lash(s, [(i * (.345 + (y_ - .88) * .02), y_ + .006, -.365 - (y_ - 1) * .02) for i in (-1, 1)])
    basket(s); q = lambda P: drum((0, 1.90, -.59), .125, .40, .03, rot(0, 0, math.pi / 2))(P) - .007 * noise(P * V([.6, 1, 1]), 14, 3) - .004 * np.sin(np.hypot(P[:, 1] - 1.90, P[:, 2] + .59) * 420) * ramp(.36, .39, np.abs(P[:, 0])); s.add('chest', 'wool', q, (-.44, 1.74, -.75), (.44, 2.06, -.42), .008, 2000, lambda P: dyed('wool', '#8a7450') * (1 - .45 * bell(((P[:, 0] * 4) % 1) - .5, .12))[:, None])
    for i in (-1, 1): s.add('chest', 'leather', both(shell(drum((0, 1.90, -.59), .125, .42, .03, rot(0, 0, math.pi / 2)), .003, .008), lambda P, i=i: np.abs(P[:, 0] - i * .22) - .021, .003), (i * .22 - .05, 1.74, -.75), (i * .22 + .05, 2.06, -.42), .006, 500, worn('leather', '#4a2f1b', 6, 0))
    sprouts(s); return s.all
def lash(s, at):
    for c in at: s.put('chest', 'linen', facing_out(merge([strand([(c[0] + math.sin(t) * .044 + (t / 6.283 - 1.5) * .0, c[1] + (t / 6.283 - 1.5) * .016 * k, c[2] + math.cos(t) * .042) for t in np.linspace(0, 18.8, 26)], .0068, 4) for k in (1, -1)])), dyed('linen', '#b39a6a'))
def basket(s):
    """Woven from split willow, with things in it."""
    c, h = V([0, 1.385, -.60]), V([.315, .245, .185])
    def f(P):
        q = P - c; w = 1 + .10 * (q[:, 1] / h[1]); d = slab((0, 0, 0), h, .06)(V(q / np.column_stack([w, np.ones(len(P)), w]))); a = np.where(np.abs(q[:, 0]) / h[0] > np.abs(q[:, 2]) / h[2], q[:, 2], q[:, 0]); row = q[:, 1] / .026; k = np.floor(row); wv = np.cos(a / .032 * math.pi + k * math.pi); d = d - .0085 * np.sqrt(np.clip(1 - ((row - k - .5) * 2) ** 2, 0, 1)) * (.55 + .45 * wv); d = np.maximum(d, -(slab((0, .06, 0), h - .022, .05)(V(q / np.column_stack([w, np.ones(len(P)), w]))))); return np.maximum(d, q[:, 1] - h[1] + .012) * .8
    s.add('chest', 'straw', f, c - h - .06, c + h + .06, .0066, 9000, lambda P: V([.62, .50, .36])[None] * (1 + .5 * fbm(P, 9, 2, 3))[:, None] * (.75 + .25 * np.cos((P[:, 1] - c[1]) / .026 * math.pi) ** 2)[:, None])
    rim = [(math.copysign(min(abs(math.cos(t)) ** .5, 1), math.cos(t)) * .345, 1.625, -.60 + math.copysign(abs(math.sin(t)) ** .5, math.sin(t)) * .203) for t in np.linspace(0, 6.283, 49)]; s.put('chest', 'straw', facing_out(strand(rim, .017, 7)), V([.6, .45, .3]))
    for p, r, col, m in (((-.17, 1.60, -.58), .085, '#8d7a55', 'linen'), ((.03, 1.61, -.55), .075, '#7d5a3a', 'leather'), ((.19, 1.60, -.63), .09, '#9c8a64', 'linen')): s.add('chest', m, lambda P, p=p, r=r: ell(p, (r, r * .85, r))(P) - .012 * noise(P, 14, r * 99), V(p) - r * 1.4, V(p) + r * 1.4, .007, 500, dyed(m, col))
    s.add('chest', 'oak', cap((.10, 1.5, -.66), (.16, 1.86, -.70), .015), (.05, 1.45, -.75), (.22, 1.9, -.6), .006, 200, dyed('oak', '#8a6540')); s.put('chest', 'paper', facing_out(lathe([(.001, 1.50), (.028, 1.50), (.029, 1.86), (.022, 1.861), (.021, 1.80), (.001, 1.80)], 14, (-.05, 0, -.68))), V([.8, .75, .65]))
def sprouts(s):
    """Small green things that found the shoulders."""
    rng = np.random.default_rng(5); ms = []
    for (x, y, z), n in (((.45, 1.755, -.04), 26), ((-.40, 1.76, .02), 18), ((.05, 2.01, 0), 14), ((-.12, 1.745, -.10), 10)):
        for _ in range(n): a = rng.uniform(0, 6.28); l = rng.uniform(.045, .115); p = V([x + rng.normal(0, .05), y - .02, z + rng.normal(0, .05)]); w = V([math.sin(a), 0, math.cos(a)]) * l * .55; q = strand([p, p + V([0, l * .55, 0]) + w * .3, p + V([0, l * .8, 0]) + w], [.0042, .0036, .0004], 3); q.col = V(np.full((len(q.v), 3), rng.uniform(.6, 1.3))) * dyed('grass', '#6f8a34'); ms.append((q, 'head' if y > 1.9 else 'chest'))
    for b in ('head', 'chest'): s.put(b, 'grass', facing_out(merge([q for q, k in ms if k == b])), None)
    for x, z, k in ((.50, .05, 1.), (.465, .075, .7), (.53, .025, .6), (-.46, -.06, .85)): y = 1.735; s.put('chest', 'ceramic', lathe([(.011 * k, y), (.008 * k, y + .045 * k), (.001, y + .046 * k)], 9, (x, 0, z)), dyed('ceramic', '#cfc09a')); s.put('chest', 'ceramic wet=0.5', lathe([(.003, y + .040 * k), (.034 * k, y + .036 * k), (.036 * k, y + .044 * k), (.024 * k, y + .064 * k), (.001, y + .070 * k)], 14, (x, 0, z)), dyed('ceramic', '#a4502c'))
def hand(s, k, seed, soot=0., round_=.045):
    c = lambda x, y, z: (.55 if s.sh == .55 else s.sh, y, z); x = s.sh; R = s.rock; R('handL', (x, .70, 0), (.125 * k, .072 * k, .135 * k), seed, round_, 1100, 3, two=True, soot=soot)
    for j, z in enumerate((-.095, 0, .095)): R('fingersL', (x + .012, .60 - (k - 1) * .12, z * k), (.052 * k, .066 * k, .042 * k), seed + 1 + j, .024, 480, 1, two=True, crack=0, rough_=.7, soot=soot); R('fingersL', (x - .004, .515 - (k - 1) * .20, z * k * .96), (.044 * k, .040 * k, .038 * k), seed + 5 + j, .022, 360, 1, two=True, crack=0, rough_=.7, soot=soot)
    R('handL', (x - .055 * k, .635 - (k - 1) * .06, .115 * k), (.042 * k, .068 * k, .040 * k), seed + 9, .024, 420, 1, two=True, crack=0, rough_=.7, R=rot(-.3, 0, -.25), soot=soot)

def smith():
    s = Golem(0, .54); sharp = dict(rough_=.8, soot=.8); far = lambda c, r: (V(c) - r, V(c) + r); R = lambda b, c, h, seed, round_=.018, tris=1500, chips=9, **k: s.rock(b, c, h, seed, round_, tris, chips, **{**sharp, **k}); lava = lambda c=1.: (lambda P: dyed('plain', '#ff6a12') * (.25 + 1.5 * ramp(-.25, .5, fbm(P, 16, 4, 3)))[:, None] * c)
    R('hips', (0, .84, 0), (.255, .11, .20), 41); R('spine', (0, 1.005, 0), (.285, .10, .215), 42)
    # The chest is a furnace: a mouth with an iron frame, bars, and coals behind them.
    door = slab((0, 1.42, .28), (.215, .135, .20), .03); ch = cut(slab((0, 1.38, -.01), (.415, .315, .275), .03), door, .008); R('chest', (0, 1.38, -.01), (.415, .315, .275), 43, tris=6500, chips=16, f=ch); s.add('chest', 'plain glow=1.5', lambda P: slab((0, 1.42, .10), (.20, .125, .02), .01)(P) - .03 * ramp(-.1, .5, noise(P, 16, 2)), (-.24, 1.26, .05), (.24, 1.58, .2), .007, 900, lava(.8))
    rng = np.random.default_rng(6); coal = union(*[slab((rng.uniform(-.17, .17), 1.305 + rng.uniform(0, .035), rng.uniform(.14, .23)), (.03, .024, .028), .008, rot(*rng.uniform(0, 3, 3))) for _ in range(26)]); s.add('chest', 'plain glow=1.3', coal, (-.24, 1.25, .08), (.24, 1.40, .28), .006, 1700, lava(.75), crumbs=0)
    fr = cut(slab((0, 1.42, .275), (.265, .185, .026), .01), slab((0, 1.42, .28), (.205, .125, .1), .02), .004); s.add('chest', 'iron', lambda P: fr(P) - .0015 * noise(P, 30, 2), (-.3, 1.2, .23), (.3, 1.64, .33), .0058, 1900); s.put('chest', 'iron', facing_out(merge([ball_((x, y, .302), .0125) for x in (-.235, 0, .235) for y in (1.265, 1.575)] + [ball_((x, 1.42, .302), .0125) for x in (-.235, .235)])))
    for x in (-.135, -.045, .045, .135): s.add('chest', 'rusty', lambda P, x=x: chain([(x, 1.28, .285), (x * 1.04, 1.42, .305), (x, 1.56, .285)], .0125)(P) - .002 * noise(P, 40, 3), (x - .04, 1.26, .25), (x + .04, 1.59, .33), .0055, 260)
    R('chest', (0, 1.665, -.03), (.27, .06, .20), 44, tris=1100)
    for i in (-1, 1):
        R('chest', (i * .43, 1.60, -.02), (.145, .125, .165), 46 + i, .02, 1700, 12, R=rot(0, 0, i * -.22)); s.add('chest', 'iron', lambda P, i=i: chain([(i * .20, 1.55, -.26), (i * .20, 1.68, -.27), (i * .215, 1.98 + i * .03, -.265)], [.078, .072, .070], straight=True)(P) - .004 * noise(P, 9, i + 3), (i * .21 - .12, 1.45, -.38), (i * .21 + .12, 2.12, -.14), .0075, 900)
        top = V([i * .216, 2.03 + i * .03, -.265]); s.add('chest', 'rusty', union(cut(drum(top, .092, .030, .006), drum(top + V([0, .03, 0]), .070, .05)), ring(top - V([0, .16, 0]), .073, .012)), *far(top - V([0, .07, 0]), .17), .006, 1200); s.add('chest', 'plain glow=1.3', ell(top, (.07, .012, .07)), *far(top, .1), .008, 200, lava(.7))
    face = melt(.012, slab((0, 1.865, .04), (.195, .150, .175), .022), slab((0, 1.945, .075), (.215, .040, .190), .016)); face = cut(face, mirror(slab((.095, 1.888, .25), (.048, .024, .06), .006, rot(0, 0, .18))), .004); face = cut(face, slab((0, 1.782, .24), (.10, .012, .05), .004), .003); R('head', (0, 1.87, .04), (.21, .15, .19), 50, tris=2800, chips=8, f=face, res=.007, rough_=.6)
    s.add('head', 'plain glow=1.5', union(mirror(slab((.095, 1.888, .198), (.044, .022, .012), .006, rot(0, 0, .18))), slab((0, 1.782, .205), (.095, .010, .01), .004)), (-.17, 1.75, .15), (.17, 1.93, .24), .0046, 700, dyed('plain', '#ff7a18'), crumbs=0); R('jaw', (0, 1.70, .075), (.165, .056, .155), 51, tris=800, chips=6)
    for i in (-1, 1): c = V([i * .098, 2.035, .175]); T = rot(math.pi / 2 - .45, 0, 0); s.add('head', 'brass', union(ring(c, .052, .0115, T, 1.8), drum(c - T @ V([0, .01, 0]), .05, .012, .003, T)), *far(c, .085), .005, 1100, V([.7, .62, .5])); s.add('head', 'ceramic wet=1', ell(c + T @ V([0, .004, 0]), (.044, .012, .044), T), *far(c, .07), .005, 260, dyed('ceramic', '#2c3a34')); R('brow' + ('L' if i > 0 else 'R'), (i * .10, 1.935, .262), (.066, .018, .022), 52 + i, .006, 260, 3, R=rot(0, 0, i * .22), crack=0, res=.006)
    st = lambda P: np.maximum(np.abs(slab((0, 1.885, .04), (.212, .30, .200), .05)(P) - .004) - .005, np.abs(P[:, 1] - 2.012 + .12 * (P[:, 2] - .04)) - .020); s.add('head', 'leather', st, (-.25, 1.92, -.2), (.25, 2.1, .28), .0056, 1000, worn('leather', '#3a2415', 3, 0))
    kw = dict(two=True); R('thighL', (.19, .62, 0), (.125, .175, .145), 60, tris=1200, **kw); R('shinL', (.19, .43, .03), (.10, .07, .115), 61, tris=700, **kw); R('shinL', (.19, .275, 0), (.118, .12, .13), 62, tris=1100, **kw); R('footL', (.19, .076, .05), (.158, .075, .215), 63, tris=1400, f=both(slab((.19, .080, .05), (.158, .082, .215), .02), lambda P: .002 - P[:, 1], .003), **kw); R('upperL', (.54, 1.39, 0), (.112, .195, .125), 64, tris=1300, **kw); s.rock('foreL', (.54, 1.17, 0), (.10, .07, .11), 65, .05, 600, 2, two=True, soot=.6)
    R('foreL', (.55, .95, 0), (.178, .165, .19), 66, tris=2300, chips=12, runes=rune(2, 0, .0, 1.2), taper=-.12, **kw)
    for y_ in (1.055, .845): s.band('foreL', lambda P, y_=y_: slab((.55, .95, 0), (.178 * (1.09 if y_ < .9 else .93), .165, .19), .02)(P), y_, .022, 5, (.3, y_ - .05, -.26), (.8, y_ + .05, .26), 'iron', None, .008, True, 10, c=(.55, 0))
    hand(s, 1.3, 70, .8, .016)
    # Its apron, burnt and thick, on straps over the shoulders.
    ap = lambda P: slab((0, .80, .235 - .02), (.275, .30, .012), .006)(V(np.column_stack([P[:, 0], P[:, 1], P[:, 2] + .5 * P[:, 0] ** 2 * .9 + .010 * np.sin(P[:, 0] * 30 + 1) * ramp(.9, .55, P[:, 1]) + .008 * noise(P, 6, 4)]))); hole = lambda P: -np.minimum(ell((.17, .54, .24), (.035, .03, .1))(P), P[:, 1] - .52 - .02 * noise(P, 14, 3)); ap = both(ap, hole, .003); m = solid(ap, (-.31, .45, .12), (.31, 1.13, .30), .0065, 2600); worn_ = worn('leather', '#6a4224', 7, .5, .9, .5); paint(m, worn_); y = m.v[:, 1]; hp = ramp(.86, .78, y) * .55; l = ramp(-.1, .1, m.v[:, 0]); bind(m, {'hips': (1 - hp) * (1 - ramp(.96, 1.06, y)), 'thighL': hp * l, 'thighR': hp * (1 - l), 'spine': ramp(.96, 1.06, y)}); s.all.append(('leather', boxed(m, 'leather')))
    s.add('hips', 'leather', lambda P: both(shell(slab((0, .92, 0), (.27, .2, .225), .05), .012, .012), lambda P: np.abs(P[:, 1] - .93) - .032, .004)(P) - .002 * noise(P, 20, 2), (-.34, .86, -.3), (.34, 1.0, .3), .0068, 1200, worn('leather', '#33200f', 9, 0)); s.add('hips', 'brass', cut(slab((0, .93, .268), (.05, .042, .009), .005), slab((0, .93, .268), (.030, .024, .02), .003)), (-.07, .87, .24), (.07, .99, .29), .005, 300)
    for x, mat in ((.20, 'steel'), (.255, 'iron')): s.put('hips', mat, facing_out(strand([(x, .90, .235), (x + .005, .80, .262), (x, .66, .262)], [.010, .008, .013], 7)), V([.7, .7, .7]))
    return s.all

def guardian():
    s = Golem(.14, .47); far = lambda c, r: (V(c) - r, V(c) + r); neat = dict(rough_=.45, crack=.8); R = lambda b, c, h, seed, round_=.028, tris=1400, chips=3, **k: s.rock(b, c, h, seed, round_, tris, chips, **{**neat, **k}); up = .14; steel = lambda P: V([.82, .84, .88])[None] * (1 - .45 * ramp(.1, .55, fbm(P, 12, 3, 4)) + .25 * ramp(.2, .6, ridge(P, 30, 5, 2)) * .4)[:, None]; gold = V([.85, .72, .5])
    R('hips', (0, .84, 0), (.235, .11, .195), 81); R('spine', (0, 1.005, 0), (.25, .10, .205), 82); tr = lambda P: slab((0, 1.36, 0), (.36, .32, .235), .10)(V(np.column_stack([P[:, 0] / (1 + .30 * (P[:, 1] - 1.36)), P[:, 1:]]))); R('chest', (0, 1.36, 0), (.36, .31, .235), 83, tris=3000, f=tr, moss=.25); R('chest', (0, 1.655, -.02), (.25, .07, .18), 84, tris=1000)
    # Breastplate with a keel, gilded edges and a stone that glows.
    keel = lambda P: tr(P) - .010 - .045 * np.exp(-np.abs(P[:, 0]) / .07) * ramp(1.05, 1.3, P[:, 1]) * ramp(1.68, 1.48, P[:, 1]) * (P[:, 2] > 0) - .012 * mirror(ell((.17, 1.47, .22), (.17, .13, .14)))(P).__lt__(0); neck_ = ell((0, 1.72, .22), (.17, .13, .2)); arms_ = mirror(ell((.44, 1.55, 0), (.10, .19, .22))); area = lambda P: np.maximum(np.maximum(1.10 - .06 * np.exp(-np.abs(P[:, 0]) / .1) - P[:, 1], P[:, 1] - 1.63), np.maximum(-neck_(P), -arms_(P)))
    kf = lambda P: tr(P) - .010 - .045 * np.exp(-np.abs(P[:, 0]) / .07) * ramp(1.05, 1.3, P[:, 1]) * ramp(1.68, 1.48, P[:, 1]) * ramp(0, .1, P[:, 2]) - .020 * near(np.column_stack([np.abs(P[:, 0]), P[:, 1:]]), (.18, 1.47, .22), .15); s.add('chest', 'steel', both(shell(kf, 0, .012), area, .003), (-.5, 1.0, -.4), (.5, 1.68, .42), .0075, 6500, steel); s.add('chest', 'gold', both(shell(kf, .010, .009), lambda P: np.maximum(area(P), -area(P) - .020), .003), (-.5, 1.0, -.4), (.5, 1.68, .42), .0068, 5200, gold * .9)
    c = drop(kf, [(0, 1.43, .8)], (0, 0, -1))[0]; s.add('chest', 'plain glow=1.5', ell(c, (.045, .058, .034)), *far(c, .08), .006, 360, dyed('plain', EMBER)); s.add('chest', 'gold', union(lambda P: np.maximum(np.abs(ell(c, (.055, .068, .06))(P)) - .008, np.abs(P[:, 2] - c[2] - .006) - .012), mirror(chain([c + V([.06, .02, 0]), c + V([.12, .06, -.030]), c + V([.17, .05, -.050]), c + V([.20, .09, -.075])], [.011, .010, .008, .003]))), c - .24, c + .24, .0056, 1700, gold)
    # Shoulders in three overlapping plates.
    for j, (dy, r, k) in enumerate(((0, .185, 1.), (-.075, .178, .96), (-.140, .165, .92))):
        sf = lambda P, dy=dy, r=r: ell((.445, 1.58 + dy, 0), (r, r * .72, r * 1.08), rot(0, 0, -.35)); f = both(shell(sf(None) if False else ell((.445, 1.58 + dy, 0), (r, r * .72, r * 1.08), rot(0, 0, -.35)), 0, .011), lambda P, dy=dy: 1.565 + dy - .30 * (P[:, 0] - .445) - P[:, 1], .003); s.add('chest' if j == 0 else 'upperL', 'steel', f, (.2, 1.38, -.24), (.72, 1.78, .24), .0072, 1500, steel, two=True)
        s.add('chest' if j == 0 else 'upperL', 'gold', both(shell(ell((.445, 1.58 + dy, 0), (r, r * .72, r * 1.08), rot(0, 0, -.35)), .006, .010), lambda P, dy=dy: np.abs(1.578 + dy - .30 * (P[:, 0] - .445) - P[:, 1]) - .011, .003), (.2, 1.38, -.24), (.72, 1.78, .24), .0066, 1000, gold, two=True)
    # A carved face behind an open helmet.
    face = melt(.02, slab((0, 1.855, .045), (.165, .165, .16), .07), slab((0, 1.905, .19), (.13, .016, .022), .012)); face = melt(.012, face, chain([(0, 1.90, .20), (0, 1.835, .232), (0, 1.825, .205)], [.014, .022, .018])); face = cut(face, mirror(ell((.075, 1.880, .215), (.044, .020, .05))), .006); face = cut(face, chain([(-.055, 1.775, .215), (0, 1.779, .222), (.055, 1.775, .215)], .0065), .004); R('head', (0, 1.86, .05), (.17, .165, .17), 90, tris=2400, chips=0, f=face, res=.0066, rough_=.25, crack=.5); R('jaw', (0, 1.705, .06), (.12, .05, .135), 91, tris=700); s.add('head', 'plain glow=1.5', mirror(ell((.075, 1.879, .190), (.032, .013, .018))), (-.13, 1.85, .15), (.13, 1.91, .22), .0045, 460, dyed('plain', EMBER))
    hl = melt(.03, ell((0, 1.94, .035), (.225, .235, .235)), slab((0, 1.80, .02), (.205, .16, .20), .09)); opening = union(lambda P: np.maximum(slab((0, 1.79, .25), (.115, .135, .2), .03)(P), -slab((0, 1.80, .30), (.021, .12, .4), .01)(P)), lambda P: P[:, 1] - 1.685); hm = cut(both(shell(hl, 0, .013), lambda P: 1.675 + .35 * np.maximum(-P[:, 2], 0) * 0 - P[:, 1]), opening, .003); hm = cut(hm, slab((0, 1.878, .28), (.150, .026, .16), .012), .003); s.add('head', 'steel', hm, (-.28, 1.65, -.26), (.28, 2.22, .32), .0072, 5200, steel); s.add('head', 'gold', union(both(shell(hl, .009, .009), lambda P: np.abs(P[:, 1] - 1.945 - .12 * P[:, 2]) - .016, .003), both(shell(hl, .007, .012), lambda P: np.maximum(np.abs(P[:, 0]) - .017, 1.95 - P[:, 1]), .003)), (-.28, 1.85, -.26), (.28, 2.23, .32), .0066, 1900, gold)
    rng = np.random.default_rng(8); hair = []
    for _ in range(330): t = rng.uniform(-.55, 2.5); x = rng.normal(0, .009); b = V([x, 1.94 + math.cos(t) * .245, .035 - math.sin(t) * .245]); o = V([rng.normal(0, .10), math.cos(t), -math.sin(t)]); l = rng.uniform(.09, .15); q = strand([b, b + o * l * .5 + V([0, 0, -.01]), b + o * l + V([0, -.015, -.045])], [.0052, .0048, .001], 3); q.col = V(np.full((len(q.v), 3), rng.uniform(.55, 1.25))) * dyed('fur', '#7a2025'); hair.append(q)
    s.put('head', 'fur', facing_out(merge(hair)))
    kw = dict(two=True); R('thighL', (.19, .655, 0), (.118, .205, .14), 100, tris=1100, **kw); R('shinL', (.19, .31, 0), (.095, .175, .11), 101, tris=900, **kw); R('shinL', (.19, .075, 0), (.088, .075, .10), 106, tris=700, **kw); R('footL', (.19, .078 - up, .05), (.135, .07, .19), 102, tris=900, f=both(slab((.19, .080 - up, .05), (.135, .078, .19), .04), lambda P: .002 - up - P[:, 1], .003), **kw)
    gr = lambda P: chain([(.19, .47, .0), (.19, .32, -.004), (.19, .16, 0)], [.142, .150, .132])(P) - .022 * np.exp(-np.abs(P[:, 0] - .19) / .035) * (P[:, 2] > 0); s.add('shinL', 'steel', both(shell(gr, 0, .011), lambda P: np.maximum(np.maximum(.13 - P[:, 1], P[:, 1] - .475), -.07 - P[:, 2]), .003), (0, .08, -.2), (.4, .52, .22), .0070, 1900, steel, two=True); kn = ell((.19, .485, .035), (.125, .115, .135)); s.add('shinL', 'steel', both(shell(kn, 0, .012), lambda P: -.02 - P[:, 2], .003), (.03, .34, -.1), (.36, .63, .2), .0066, 900, steel, two=True); s.add('shinL', 'gold', union(both(shell(kn, .006, .012), lambda P: np.maximum(np.abs(P[:, 1] - .485) - .012, -.015 - P[:, 2]), .003), both(shell(gr, .006, .010), lambda P: np.maximum(np.abs(P[:, 1] - .155) - .014, -.06 - P[:, 2]), .003)), (0, .1, -.2), (.4, .56, .22), .0064, 1100, gold, two=True)
    sb = lambda P: slab((.19, .09 - up, .055), (.150, .09, .21), .05)(P); s.add('footL', 'steel', lambda P: both(shell(sb, 0, .010), lambda P: np.maximum(.035 - up - P[:, 1], P[:, 1] - .2 + up), .003)(P) - .004 * np.abs(np.sin((P[:, 2]) * 48)) * ramp(0, .05, P[:, 2]), (0, -.13, -.2), (.4, .06, .32), .0068, 1500, steel, two=True)
    R('upperL', (.47, 1.37, 0), (.098, .185, .115), 103, tris=1100, **kw); s.rock('foreL', (.47, 1.17, 0), (.088, .065, .10), 104, .05, 600, 2, two=True); R('foreL', (.47, .95, 0), (.100, .15, .112), 105, tris=900, runes=rune(3, 0, .02, .9), **kw); va = lambda P: chain([(.47, 1.10, 0), (.47, .82, 0)], [.150, .125])(P); slot = slab((.47, .97, .16), (.050, .085, .08), .02); s.add('foreL', 'steel', cut(both(shell(va, 0, .011), lambda P: np.maximum(.80 - P[:, 1], P[:, 1] - 1.09), .003), slot, .004), (.28, .76, -.2), (.66, 1.13, .2), .0068, 1800, steel, two=True); s.add('foreL', 'gold', union(*[both(shell(va, .006, .011), lambda P, y=y: np.abs(P[:, 1] - y) - .013, .003) for y in (.82, 1.075)]), (.28, .76, -.2), (.66, 1.13, .2), .0062, 1500, gold, two=True); hand(s, 1., 110, 0., .03)
    # Tabard front and back, and a girdle.
    for sg, y0 in ((1, .50), (-1, .56)):
        tb = lambda P, sg=sg, y0=y0: slab((0, (y0 + .94) / 2, sg * .222), (.142, (.94 - y0) / 2, .007), .004)(V(np.column_stack([P[:, 0], P[:, 1] + .02 * np.abs(P[:, 0]) / .14 * -1, P[:, 2] - sg * (.012 * np.sin(P[:, 0] * 42 + 1) * ramp(.9, .55, P[:, 1]) + .02 * ramp(.9, .5, P[:, 1]))]))); a, b_ = (-.18, y0 - .06, sg * .23 - .06), (.18, .98, sg * .23 + .06); m = solid(tb, a, b_, .0055, 3600); y = m.v[:, 1]; l = ramp(-.08, .08, m.v[:, 0]); hp = ramp(.86, .74, y) * .6
        def tcol(P, y0=y0): C = np.tile(dyed('velvet', '#6e2226'), (len(P), 1)); e = (np.abs(P[:, 0]) > .118) | (P[:, 1] < y0 + .045); C = np.where(e[:, None], dyed('velvet', '#b48a3c'), C); return C * (1 - .4 * ramp(.7, .5, P[:, 1]) * ramp(0, .5, noise(P, 12, 3) + .3))[:, None]
        paint(m, tcol); bind(m, {'hips': 1 - hp, 'thighL': hp * l, 'thighR': hp * (1 - l)}); q = boxed(m, 'velvet'); q.v[:, 1] += up; s.all.append(('velvet', q))
    s.add('hips', 'gold', lambda P: both(shell(slab((0, .93, 0), (.24, .2, .205), .05), .010, .013), lambda P: np.abs(P[:, 1] - .935) - .030, .005)(P) - .004 * np.sin(np.arctan2(P[:, 0], P[:, 2]) * 24), (-.32, .88, -.28), (.32, .99, .28), .0066, 1900, gold * .8)
    # The shield on its left arm, and the halberd on its back.
    x = .47 + .205; sx, sy = lambda P: (P[:, 2] - .02), lambda P: P[:, 1] - 1.03
    def outline(P): u, v = np.abs(sx(P)), sy(P); w = np.where(v > 0, .30, .30 * np.sqrt(np.clip(1 - (np.minimum(v, 0) / .56) ** 2, 0, 1)) ** 1.25); return np.maximum((u - w) * .8, np.maximum(v - .40 - .025 * np.cos(u * 10), -v - .56))
    face_ = lambda P: P[:, 0] - x + .32 * sx(P) ** 2 - .020 * np.exp(-np.abs(sx(P)) / .03); lo, hi = (x - .10, .44, -.33), (x + .06, 1.49, .37); s.add('foreL', 'steel', both(lambda P: np.abs(face_(P)) - .012, outline, .004), lo, hi, .0078, 2600, steel); s.add('foreL', 'velvet', both(lambda P: np.abs(face_(P) - .013) - .003, lambda P: np.maximum(outline(P) + .055, -np.minimum(np.abs(sx(P)), np.abs(sy(P) - .10)) + .022), .001), lo, hi, .0066, 2200, lambda P: dyed('velvet', '#7a2529') * (1 - .5 * ramp(.1, .5, fbm(P, 9, 4, 3)))[:, None]); s.add('foreL', 'gold', union(both(lambda P: np.abs(face_(P) - .008) - .013, lambda P: np.maximum(outline(P), -outline(P) - .030), .004), both(lambda P: np.abs(face_(P) - .012) - .006, lambda P: np.maximum(outline(P) + .02, np.minimum(np.abs(sx(P)), np.abs(sy(P) - .10)) - .016), .002)), lo, hi, .0070, 4200, gold); e = V([x + .012, 1.13, .02]); s.add('foreL', 'steel', cut(ell(e, (.055, .085, .085)), ell(e + V([.05, 0, 0]), .040)), *far(e, .11), .006, 900, steel); s.add('foreL', 'plain glow=1.2', ell(e + V([.030, 0, 0]), (.024, .036, .036)), *far(e, .08), .006, 240, dyed('plain', EMBER)); s.add('foreL', 'leather', union(*[chain([(.47, y, -.13), (.60, y, -.10), (x - .02, y, -.05)], .018) for y in (.90, 1.06)]), (.4, .85, -.2), (.72, 1.12, 0), .007, 300, dyed('leather', '#3a2415'))
    T = rot(0, 0, .09); o = V([-.30, 1.5, -.335]); at = lambda f: moved(f, o, T); s.add('chest', 'oak', lambda P: at(cap((0, -1.05, 0), (0, 1.05, 0), .0265))(P) - .002 * noise(P, 14, 2), (-.52, .4, -.40), (-.1, 2.62, -.27), .0075, 900, worn('oak', '#6a4629', 4, 0))
    def axe(P): q = V((P - o) @ T); u, v = -q[:, 0], q[:, 1] - .93; w = .026 * (1 - ramp(.05, .33, u) * .92); e = np.maximum(np.hypot(u - .02, v * .92) - .325, np.maximum(-(np.hypot(u - .14, v - .33) - .235), -(np.hypot(u - .14, v + .33) - .235))); d = np.maximum(np.maximum(np.abs(q[:, 2]) - w, e), -u - .0); sp = np.maximum(np.abs(q[:, 0]) + np.abs(q[:, 2]) * 1.6 - .052 * (1.42 - q[:, 1]) / .36, np.maximum(1.05 - q[:, 1], q[:, 1] - 1.42)) * .8; hk = np.maximum(np.maximum(np.abs(v + .02 + .9 * (u + .03) ** 2 * 3) - .048 * (1 - ramp(.02, .24, -u)), np.abs(q[:, 2]) - .015), np.maximum(u, -u - .24)) * .8; so = np.maximum(np.maximum(np.abs(q[:, 0]) - .040, np.abs(q[:, 2]) - .037), np.maximum(.72 - q[:, 1], q[:, 1] - 1.10)); return np.minimum(np.minimum(d, sp), np.minimum(hk, so))
    s.add('chest', 'steel', axe, (-.85, 2.1, -.41), (-.05, 2.98, -.26), .0066, 3200, steel); s.add('chest', 'gold', at(union(ring((0, .72, 0), .036, .014), ring((0, 1.10, 0), .038, .012), ring((0, -1.03, 0), .026, .012))), (-.52, .4, -.42), (-.1, 2.7, -.25), .006, 700, gold); return s.all

KINDS = {'porter': porter, 'smith': smith, 'guardian': guardian}
def gather():
    parts = []
    for n in KINDS:
        p = os.path.join(KEEP, f'golem_{n}.pkl')
        if not os.path.exists(p): continue
        all_ = pickle.load(open(p, 'rb'))
        for lod, ms in (('', all_), ('@low', [(m, boxed(low(q, .16), m, .55 if m.startswith('rock') else 1.)) for m, q in all_])):
            for mat in dict.fromkeys(m for m, _ in ms): parts.append((n + lod, mat, merge([q for m, q in ms if m == mat])))
    write('crew-golems', parts)
if __name__ == '__main__':
    for n in sys.argv[1:]: all_ = KINDS[n](); shade([q for m, q in all_ if 'glow' not in m], .16, 36, .9, [q for m, q in all_ if 'glow' in m]); pickle.dump(all_, open(os.path.join(KEEP, f'golem_{n}.pkl'), 'wb')); print(n, sum(len(q.f) for _, q in all_), flush=True)
    gather()
