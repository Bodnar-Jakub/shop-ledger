"""Whatever lives under the storeroom: a wet, folded bulk that fills the pit, its lids, and long feelers. Around the middle of the hatch, the floor at 0.
    python tools/gfx/crew_deep.py      writes public/gfx/models/crew-deep.glb and public/gfx/crew/deep*.webp
"""
from crew_sdf import *
# Middle and size of every eye, two and two; the same as in src/three/deep.ts.
EYES = [(.02, -.40, -.20, .12, .215), (-.40, -.60, -.34, .036, .066), (.44, -.52, -.30, .042, .074), (.27, -.62, -.40, .030, .054)]
at = [((x + i * gap, y, z), r) for x, y, z, r, gap in EYES for i in (-1, 1)]
TILT = rot(-.85); fwd = V([0, math.sin(.85), math.cos(.85)])

def body():
    f0 = melt(.12, ell((0, -.98, .02), (.60, .50, .52)), ell((0, -.62, -.24), (.38, .17, .20)), ell((0, -.80, .24), (.44, .22, .24)))
    f0 = melt(.09, f0, *[ell(((x), y - .09, z + .03), (gap + r * 1.6, .13, .10)) for x, y, z, r, gap in EYES[1:]]); f0 = melt(.05, f0, *[ell(V(c) - fwd * r * .30, r * 1.33) for c, r in at]); snout = melt(.05, ell((0, -.60, .08), (.15, .09, .17)), ell((0, -.63, .20), (.11, .06, .08))); f0 = melt(.09, f0, snout)
    line = lambda x: -.735 - .02 * np.cos(x * 9) + .10 * x * x; yz = np.linspace(-.44, .44, 33); lips = drop(f0, np.column_stack([yz, np.full(33, -.0), .44 - .55 * yz ** 2]), (0, -1, 0)); up = chain(lips + V([0, .008, -.030]), .026, straight=True); dn = chain(lips + V([0, -.004, .030]), .030, straight=True); f0 = melt(.035, f0, up, dn); f0 = cut(f0, chain(lips + V([0, .012, 0]), .012, straight=True), .02)
    f0 = cut(f0, mirror(ell((.045, -.575, .235), (.016, .045, .028), rot(.4, .5, .3))), .012); f0 = cut(f0, union(*[ell(V(c) + fwd * r * .25, r * 1.04) for c, r in at]), .008)
    def f(P):
        d = f0(P); e = np.min(np.stack([np.linalg.norm(P - V(c), axis=1) / r for c, r in at]), 0); calm = ramp(1.15, 2.0, e); w = P + np.column_stack([noise(P, 3, i) for i in range(3)]) * .10; fold = np.abs(np.sin(w[:, 1] * 30 + 2.2 * noise(w, 3, 7) + w[:, 2] * 9)) ** .55; d = d - calm * (.020 * (fold - .6) * ramp(-.35, .25, noise(P, 3.2, 12)) + .012 * noise(P, 6, 4) + .004 * noise(P, 17, 5)); d = d - (1 - calm) * .008 * np.sin(e * 30 + noise(P, 12, 2) * 2) * ramp(1.1, 1.3, e)
        a, b, i = cells(w, 22, 6); d = d - calm * .011 * ramp(.42, .1, a) * (i > .62); return d
    return f, lips
def fine(P): a, b, _ = cells(P, 120, 3); return .0011 * (b - a) - .0009 * ramp(.3, 0, a) + .0014 * (ridge(P, 40, 5, 3) - .4) + .0006 * fbm(P, 150, 2, 2)
def skin_(P, N, ao, th):
    n1, n2 = fbm(P, 5, 3, 4), fbm(P, 24, 5, 3); C = np.ones((len(P), 1), f32) * V([.34, .30, .34]); mixin = lambda C, c, w: C + (V(c) - C) * np.clip(w, 0, 1)[:, None]; C = mixin(C, [.17, .24, .22], ramp(-.1, .45, n1)); C = mixin(C, [.52, .36, .33], ramp(.0, .5, -n1) * .7); a, b, i = cells(P, 22, 6); C = mixin(C, [.62, .52, .36], ramp(.42, .15, a) * (i > .62) * .55); v = ridge(P, 9, 8, 3); C = mixin(C, [.40, .12, .16], ramp(.72, .92, v) * .5)
    e = np.min(np.stack([np.linalg.norm(P - V(c), axis=1) / r for c, r in at]), 0); C = mixin(C, [.55, .22, .20], ramp(1.7, 1.0, e) * .75); C = mixin(C, [.45, .16, .20], bell(P[:, 1] + .735, .03) * (P[:, 2] > .1) * .4); C *= (1 + n2 * .4)[:, None] * (.25 + .75 * ao)[:, None]; return C, .42 + .14 * n2
def lid(sign):
    """Half a shell round an eye of size 1 that looks to the front; it turns about the middle."""
    def f(P):
        y = P[:, 1] * sign; r = np.linalg.norm(P, axis=1); d = np.abs(r - 1.10 - .02 * np.sin(np.arctan2(y, np.maximum(P[:, 2], .01)) * 14 + noise(P, 3, 2) * 2)) - .045; roll = np.hypot(r - 1.10, y - .02) - .075 - .012 * noise(P, 9, 4); return smin(np.maximum(np.maximum(d, -y), -P[:, 2] - .35 - .2 * y), np.maximum(roll, -P[:, 2] - .3), .05)
    return f
def feelers():
    rng, out = np.random.default_rng(4), []
    for k, (x, z) in enumerate([(-.56, .10), (.57, .22), (-.50, .44), (.52, -.44), (.12, .47), (-.57, -.40)]):
        long = [.95, .85, .70, .80, .55, .9][k]; n = 44; t = np.linspace(0, 1, n); a = rng.uniform(0, 6); ix, iz = -np.sign(x) * (abs(x) > .3), -np.sign(z) * (abs(z) > .3); c = np.column_stack([x + ix * (.20 * ramp(.55, 1, t) * np.sin(t * 5) ** 2 + .05 * t) + .04 * np.sin(t * 7 + a), -1.10 + long * np.sin(np.minimum(t * 1.25, 1.35) * 1.16) - .16 * ramp(.75, 1, t), z + iz * (.10 * t) + .10 * np.cos(t * 6 + a) * t]); r = .050 * (1 - t) ** .8 + .0045
        m = tube_(c, r, 12, t, k); out.append(m)
        # Suckers, two rows, towards the middle of the pit.
        for j in range(8, 40): 
            s = V([ix or -.3, .25, iz or -.3]); s /= np.linalg.norm(s); w = np.gradient(c, axis=0)[j]; w /= np.linalg.norm(w); s = s - w * (s @ w); s /= np.linalg.norm(s); q = np.cross(w, s)
            for side in (-1, 1): p = c[j] + (s * .82 + q * side * .5) * r[j] * .96; n_ = s * .82 + q * side * .5; n_ /= np.linalg.norm(n_); Rm = np.column_stack([np.cross(n_, w), n_, w]); rr = r[j] * .34; b = lathe([(rr * .75, -rr * .3), (rr, rr * .15), (rr * .8, rr * .42), (rr * .5, rr * .25), (.0001, -rr * .1)], 9, p, Rm); b.uv = np.tile(V([t[j], .9]), (len(b.v), 1)); b.uv2 = np.tile(V([t[j], k]), (len(b.v), 1)); b.col = np.tile(V([1.5, 1.2, 1.1]), (len(b.v), 1)); out.append(b)
    m = merge(out); m.uv2 = np.concatenate([o.uv2 for o in out]); from crew_heads import facing_out; return facing_out(m)
def tube_(c, r, sides, t, k):
    m = strand(c, r, sides); n = len(c); m.uv = V(np.column_stack([np.tile(np.arange(sides) / sides * .5, n), np.repeat(t * 2.5, sides)])); m.uv2 = V(np.column_stack([np.repeat(t, sides), np.full(n * sides, k)])); bump = noise(m.v, 22, k) * .12 + noise(m.v, 60, k + 3) * .06; m.v = m.v + m.n * (np.repeat(r, sides) * bump)[:, None]; m.normals(); m.col = V((.8 + .5 * noise(m.v, 14, k))[:, None] * np.ones((1, 3))); return m
if __name__ == '__main__':
    f, lips = body(); m = solid(f, (-.68, -1.45, -.62), (.68, -.12, .62), .0085, 26000); m.normals(); u, l = (solid(lid(s), (-1.4,) * 3, (1.4,) * 3, .035, 1400) for s in (1, -1)); u.normals(); l.normals(); m, u, l = unwrap([m, u, l], scale=[1, .1, .1])
    def lids(s): g = lid(s); return lambda P: g(P) - .012 * ridge(P * V([.5, 1, 1]), 6, 2, 3)
    def lc(P, N, ao, th): n = fbm(P, 3, 2, 4); C = V([.42, .24, .25])[None] * (1 + n * .8)[:, None] * (.4 + .6 * ao)[:, None]; return C, .38 + n * .1
    bake('deep', [m, u, l], [(lambda P: f(P) - fine(P), skin_), (lids(1), lc), (lids(-1), lc)], 1536, .10, soft=.0012)
    for q in (m, u, l): q.col = np.ones_like(q.v)
    # Needle teeth between closed lips, never quite covered.
    rng = np.random.default_rng(3); ts = []
    for i in range(3, 30): p = lips[i] + V([rng.normal(0, .003), .018, rng.uniform(-.006, .012)]); s = rng.choice([1, -1]); h = rng.uniform(.028, .055); q = strand([p - V([0, .02, s * .012]), p + V([0, h * .5, s * .004]), p + V([rng.normal(0, .006), h, s * .018])], [.0075, .0055, .0006], 7); q.col = V(np.repeat(np.array([.35, .6, .8]), 7)[:, None] * V([1, .9, .66])); ts.append(q)
    from crew_heads import facing_out
    t = facing_out(merge(ts)); t.uv = V(t.v[:, :2] / .3)
    def eyeball(): a = lathe([(math.sin(q), math.cos(q)) for q in np.linspace(.0001, math.pi * .75, 20)], 40, R=rot(math.pi / 2)); a.normals(); a.uv = a.v[:, :2] * V([1 / .74, 1 / .74]); a.col = np.ones_like(a.v); a.col[(np.hypot(a.v[:, 0], a.v[:, 1]) < .74) & (a.v[:, 2] > 0), 0] = 0; return facing_out(a)
    fe = feelers(); write('crew-deep', [('body', 'skin deep', m), ('lidUp', 'skin deep', u), ('lidLow', 'skin deep', l), ('teeth', 'bone', t), ('ball', 'eye', eyeball()), ('feelers', 'skin deep', fe)])
    look([m, t, fe], os.environ.get('LOOK', '/tmp/deep.png'), ((0, .9), (.6, .5), (0, 1.4)), textures=['deep', None, None])
