"""The town outside the shop: surfaces, twelve houses, the rival's shop, walls and fences, what stands far behind, and the cobbles.

    python tools/gfx/town.py [surfaces] [houses] [rival] [walls] [far] [street]      (all of it without a word)
"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from townkit import *
from scipy.spatial import cKDTree, Voronoi
TAU = 2 * math.pi
OAK, DARK, GREY = '#2e2017', '#1d1510', '#4a4036'

# ---------------------------------------------------------------- surfaces
def surfaces():
    import materials as M
    N = 1024
    def cells(seeds, stretch=(1, 1), warp=0.012, seed=1):
        """Distance to the edge of the stone each point lies in, and which stone that is, on a repeating square of 1."""
        yy, xx = np.meshgrid((np.arange(N) + 0.5) / N, (np.arange(N) + 0.5) / N, indexing='ij'); xx = (xx + (M.noise(seed, 9, 4) - 0.5) * warp) % 1; yy = (yy + (M.noise(seed + 1, 9, 4) - 0.5) * warp) % 1
        s = np.array(stretch, float); t = cKDTree(np.mod(seeds, 1) * s % s, boxsize=s); d, i = t.query(np.stack([xx.ravel() % 1, yy.ravel() % 1], 1) * s % s, k=2); p = np.mod(seeds, 1) * s
        w = p[i[:, 1]] - p[i[:, 0]]; w -= np.round(w / s) * s; return ((d[:, 1] ** 2 - d[:, 0] ** 2) / (2 * np.linalg.norm(w, axis=1) + 1e-9)).reshape(N, N), i[:, 0].reshape(N, N)
    def rows(n, k, seed, jit=0.25):
        r = np.random.default_rng(seed); out = []
        for i in range(n):
            m = k + int(r.integers(-1, 2)); out += [((j + (i % 2) * 0.5 + r.normal() * jit * 0.5) / m, (i + 0.5 + r.normal() * jit * 0.3) / n) for j in range(m)]
        return np.array(out)
    def stones(name, seeds, stretch, metres, edge, bump, tones, joint, seed, rough):
        e, i = cells(seeds, stretch, seed=seed); r = np.random.default_rng(seed); k = np.clip(e / edge, 0, 1); k = k * k * (3 - 2 * k); fine = M.noise(seed + 5, 30, 5); big = M.noise(seed + 6, 5, 4); each = r.random(len(seeds))[i]; lean = r.normal(size=(len(seeds), 2))[i]
        h = k * (0.75 + 0.25 * each) + fine * 0.16 * k + (1 - k) * M.noise(seed + 7, 20, 4) * 0.12
        t = np.array(tones)[(r.integers(len(tones), size=len(seeds)))[i]]; c = t * (0.72 + 0.4 * each + 0.35 * (fine - 0.5) + 0.25 * (big - 0.5))[..., None]; c = c * k[..., None] + np.array(joint) * (0.7 + 0.6 * fine[..., None]) * (1 - k[..., None])
        M.save(name, np.clip(c, 0, 1), M.relief(h, bump), np.clip(rough + 0.15 * (1 - k) + 0.2 * (fine - 0.5), 0.2, 1), metres, ao=0.45 + 0.55 * k, height=h)
    stones('cobbles', rows(17, 15, 3), (1, 1), 3.0, 0.014, 9, [(0.43, 0.41, 0.39), (0.37, 0.36, 0.36), (0.47, 0.43, 0.37), (0.33, 0.33, 0.35)], (0.19, 0.15, 0.11), 11, 0.62)
    stones('rubble', rows(13, 8, 5, 0.3), (1, 1), 3.0, 0.012, 9, [(0.47, 0.44, 0.39), (0.4, 0.38, 0.36), (0.52, 0.46, 0.37), (0.36, 0.35, 0.35)], (0.27, 0.24, 0.2), 31, 0.8)
    # Tiles in rows, the lower edge of each over the row below.
    r = np.random.default_rng(9); yy, xx = np.meshgrid(np.arange(N) / N, np.arange(N) / N, indexing='ij'); R, C = 10, 12; row = (yy * R).astype(int); fx = xx * C + (row % 2) * 0.5; col = fx.astype(int) % C; u, v = fx % 1, (yy * R) % 1; each = r.random((R, C)); e = each[row, col]
    side = np.clip(np.minimum(u, 1 - u) / 0.05, 0, 1); lip = np.clip(v / 0.05, 0, 1); f = M.noise(41, 24, 5); h = (0.35 + 0.65 * (v)) * 0.8 * side + e * 0.12 + f * 0.05; k = side * lip
    M.save('tiles', np.clip(np.array([0.42, 0.40, 0.39]) * (0.6 + 0.6 * e + 0.4 * (f - 0.5))[..., None] * (0.35 + 0.65 * k[..., None]), 0, 1), M.relief(h, 8), np.clip(0.75 + 0.2 * (f - 0.5), 0, 1), 2.4, ao=0.5 + 0.5 * k, height=h)

# ---------------------------------------------------------------- parts of houses
class House(Yard):
    def __init__(self, seed, low=False): super().__init__(seed); self.low, self.panes, self.lamps = low, [], []; self.wood = OAK; self.snow = None if low else Yard(seed)
    def P(self, a, b):
        a, b = np.array([a[0], 0, a[1]], float), np.array([b[0], 0, b[1]], float); ax = unit(b - a); out = np.cross(ax, (0, 1, 0)); return (lambda x, y, o=0.0: a + ax * x + np.array([0, y, 0]) + out * o), ax, out, float(np.linalg.norm(b - a))
    def infill(self, a, b, y0, y1, colour, holes=(), mat='whitewash', top=None, sub=0.4):
        """Plaster between the timbers, uneven, clear of holes. `top(x)` cuts it off lower, for gables."""
        P, ax, out, long = self.P(a, b); r = self.rng; ph = r.random(4) * 9; c = paint(mat, colour)
        br = lambda lo, hi, hs: sorted({round(v, 4) for v in [lo, hi, *[h for h in hs if lo < h < hi]]})
        def fill(ks):
            o = []
            for p, q in zip(ks, ks[1:]): n = 1 if self.low else max(1, round((q - p) / sub)); o += [p + (q - p) * i / n for i in range(n)]
            return np.array(o + [ks[-1]])
        xs, ys = fill(br(0, long, [v for h in holes for v in h[:2]])), fill(br(y0, y1, [v for h in holes for v in h[2:]])); n = len(xs)
        bulge = lambda x, y: 0 if self.low else 0.013 * (math.sin(x * 2.3 + ph[0]) + math.sin(y * 3.1 + ph[1] + x))
        cut = lambda x, y: min(y, max(y0, top(x))) if top else y
        pts = [P(x, cut(x, y), bulge(x, y)) for y in ys for x in xs]; col = [c * (0.92 + 0.16 * math.sin(x * 1.7 + ph[2]) * math.sin(y * 1.3 + ph[3])) * (0.72 + 0.28 * min(1, (y - y0) / 0.6 + 0.25)) * (0.86 if y > y1 - 0.25 else 1) for y in ys for x in xs]
        f = [[i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j] for i in range(len(ys) - 1) for j in range(n - 1) if not any(h[0] - 1e-3 < xs[j] and xs[j + 1] < h[1] + 1e-3 and h[2] - 1e-3 < ys[i] and ys[i + 1] < h[3] + 1e-3 for h in holes)]
        self.put(mat, pts, f, [(x, y) for y in ys for x in xs], np.array(col), True)
    def timber(self, p, q, w, out, deep=0.09, bend=0.012, c=None, k=1.0):
        self.beam(p, q, w, deep, paint('oak', c or self.wood, k), out=out, bend=0 if self.low else bend, back=False, ends=not self.low, seg=1 if self.low else None)
    def frame(self, a, b, y0, y1, colour, holes=(), pattern='studs', out_=0.0, posts=0.95, infill='whitewash'):
        """A timbered wall. Posts stand beside every hole, braces lean in what is left."""
        P, ax, out, long = self.P(a, b); r = self.rng; self.infill(a, b, y0, y1, colour, holes, infill); T = lambda x0, q0, x1, q1, w=0.13, k=1.0: self.timber(P(x0, q0, 0.0), P(x1, q1, 0.0), w, out, k=k)
        T(0, y0 + 0.08, long, y0 + 0.08, 0.17); T(0, y1 - 0.08, long, y1 - 0.08, 0.17)
        xs = {0.075, long - 0.075}
        for h in holes: xs |= {h[0] - 0.06, h[1] + 0.06}
        xs = sorted(xs); keep = [xs[0]]
        for x in xs[1:]:
            if x - keep[-1] > 0.14: keep.append(x)
        xs = []
        for p, q in zip(keep, keep[1:]):
            hole = any(h[0] - 0.02 < (p + q) / 2 < h[1] + 0.02 for h in holes); n = 1 if hole else max(1, round((q - p) / posts)); xs += [(p + (q - p) * i / n, p + (q - p) * (i + 1) / n, hole) for i in range(n)]
        for p, q, hole in xs: T(p, y0 + 0.1, p, y1 - 0.1, 0.15 if p == xs[0][0] else 0.12)
        T(xs[-1][1], y0 + 0.1, xs[-1][1], y1 - 0.1, 0.15); mid = (y0 + y1) / 2
        for i, (p, q, hole) in enumerate(xs):
            if hole:
                for h in holes:
                    if h[0] - 0.05 < (p + q) / 2 < h[1] + 0.05:
                        if h[2] > y0 + 0.4: T(p, h[2] - 0.07, q, h[2] - 0.07, 0.11); (h[2] - y0 > 0.7 and pattern != 'plain') and T((p + q) / 2, y0 + 0.15, (p + q) / 2, h[2] - 0.12, 0.09)
                        if h[3] < y1 - 0.35: T(p, h[3] + 0.07, q, h[3] + 0.07, 0.11)
                continue
            w = q - p; l, u = y0 + 0.14, y1 - 0.14
            if w < 0.3 or pattern == 'plain': continue
            if pattern == 'cross': T(p + 0.05, l, q - 0.05, u, 0.1); T(p + 0.05, u, q - 0.05, l, 0.1, 0.9)
            elif pattern == 'brace': T(*((p + 0.05, l, q - 0.05, u) if (i % 2) else (p + 0.05, u, q - 0.05, l)), 0.11); 
            elif pattern == 'arch':
                T(p, mid, q, mid, 0.1); up_ = i % 2
                for s in (0, 1): x0, x1 = (p + 0.05, p + w * 0.55) if s else (q - 0.05, q - w * 0.55); T(x0, l + 0.05, x1, mid, 0.09); T(x0, u - 0.05, x1, mid, 0.09)
            elif pattern == 'fish':
                for k in range(5): z0 = l + (u - l) * k / 5; T(p + 0.05, z0, (p + q) / 2, z0 + (u - l) / 5, 0.07); T(q - 0.05, z0, (p + q) / 2, z0 + (u - l) / 5, 0.07)
                T((p + q) / 2, l, (p + q) / 2, u, 0.09)
            else: T(p, mid + r.normal() * 0.05, q, mid + r.normal() * 0.05, 0.1)
    def window(self, a, b, hole, deep=0.13, bars=1, shutters=False, colour='#31483d', sill=True, lit=None):
        """Frame, sill and a pane set back in a hole. The glass itself is drawn by the game."""
        P, ax, out, long = self.P(a, b); x0, x1, y0, y1 = hole; c = paint('whitewash', '#4a4238'); r = self.rng
        for p, q, s, t in (((x0, y0), (x1, y0), 0, 0),((x1, y0), (x1, y1), 0, 0), ((x1, y1), (x0, y1), 0, 0), ((x0, y1), (x0, y0), 0, 0)): self.quad('whitewash', P(*p, 0.02), P(*q, 0.02), P(*q, -deep), P(*p, -deep), c * 0.7)
        g = [P(x0, y0, -deep + 0.03), P(x1, y0, -deep + 0.03), P(x1, y1, -deep + 0.03), P(x0, y1, -deep + 0.03)]; self.panes.append((g, r.random() if lit is None else lit, x1 - x0, y1 - y0))
        if self.low: return
        T = lambda p, q, w, d=0.06, o=-deep + 0.05: self.beam(P(*p, o), P(*q, o), w, d, paint('oak', self.wood, 1.25), out=out, ends=False, seg=1)
        for p, q in (((x0 + 0.03, y0), (x0 + 0.03, y1)), ((x1 - 0.03, y0), (x1 - 0.03, y1)), ((x0, y0 + 0.03), (x1, y0 + 0.03)), ((x0, y1 - 0.03), (x1, y1 - 0.03))): T(p, q, 0.065)
        for i in range(bars): x = x0 + (x1 - x0) * (i + 1) / (bars + 1); T((x, y0), (x, y1), 0.05)
        if y1 - y0 > 0.95: T((x0, y0 + (y1 - y0) * 0.66), (x1, y0 + (y1 - y0) * 0.66), 0.045)
        if sill: self.beam(P(x0 - 0.09, y0 - 0.02, 0.05), P(x1 + 0.09, y0 - 0.02, 0.05), 0.2, 0.055, paint('oak', self.wood, 1.35), out=(0, 1, 0), seg=1)
        if shutters:
            w = (x1 - x0) / 2
            for s in (-1, 1):
                x = x0 - 0.05 if s < 0 else x1 + 0.05; turn = r.random() * 0.35 + 0.06; d = ax * s * math.cos(turn) + out * math.sin(turn); n = np.cross(d, (0, 1, 0)); n = n if n @ out > 0 else -n; col = paint('siding', colour, 0.85 + r.random() * 0.3); base = P(x, 0, 0.055)
                k = max(2, round(w / 0.14))
                for i in range(k): m = base + d * w * (i + 0.5) / k; self.beam(m + np.array([0, y0 + 0.01, 0]), m + np.array([0, y1 - 0.01, 0]), w / k - 0.006, 0.026, col * (0.9 + r.random() * 0.2), out=n, mat='greywood', seg=1)
                for q in (0.2, 0.8): y = y0 + (y1 - y0) * q; self.beam(base + d * 0.02 + n * 0.02 + np.array([0, y, 0]), base + d * (w - 0.03) + n * 0.02 + np.array([0, y, 0]), 0.045, 0.014, paint('iron', '#2a2a2c'), out=n, mat='iron', seg=1)
    def door(self, a, b, hole, colour='#4a2f1c', deep=0.16, steps=1, lamp=False, arch=False):
        P, ax, out, long = self.P(a, b); x0, x1, y0, y1 = hole; r = self.rng; w = x1 - x0; k = 6; c = paint('oak', colour)
        for p, q in (((x1, y0), (x1, y1)), ((x1, y1), (x0, y1)), ((x0, y1), (x0, y0))): self.quad('whitewash', P(*p, 0.02), P(*q, 0.02), P(*q, -deep), P(*p, -deep), paint('whitewash', '#3a332b'))
        if self.low: self.quad('oak', P(x0, y0, -deep + 0.04), P(x1, y0, -deep + 0.04), P(x1, y1, -deep + 0.04), P(x0, y1, -deep + 0.04), c, 1); return
        for i in range(k): x = x0 + w * (i + 0.5) / k; self.beam(P(x, y0 + 0.02, -deep + 0.04), P(x, y1, -deep + 0.04), w / k - 0.006, 0.05, c * (0.8 + r.random() * 0.4), out=out, seg=2, ends=False)
        for q in (0.17, 0.5, 0.83): y = y0 + (y1 - y0) * q; self.beam(P(x0 + 0.03, y, -deep + 0.075), P(x1 - w * 0.22, y, -deep + 0.075), 0.055, 0.016, paint('iron', '#26262a'), out=out, mat='iron', seg=1, taper=0.5)
        self.tube_ring(P(x1 - 0.16, y0 + (y1 - y0) * 0.52, -deep + 0.09), out, 0.05, 0.011)
        for p, q in (((x0 - 0.07, y0), (x0 - 0.07, y1 + 0.14)), ((x1 + 0.07, y0), (x1 + 0.07, y1 + 0.14))): self.beam(P(*p, 0.03), P(*q, 0.03), 0.17, 0.14, paint('oak', self.wood, 1.2), out=out, bend=0.01)
        self.beam(P(x0 - 0.24, y1 + 0.1, 0.05), P(x1 + 0.24, y1 + 0.1, 0.05), 0.2, 0.2, paint('oak', self.wood, 1.2), out=out, bend=0.015)
        for s in range(steps): h = (steps - s) * 0.13; self.stone(P((x0 + x1) / 2 + r.normal() * 0.03, h / 2 - 0.03, 0.12 + s * 0.2), (w + 0.35 + s * 0.12, h, 0.34), paint('rock', '#6a6256'), right=ax, round_=0.12, rough=0.03)
        if lamp: self.lantern(P(x1 + 0.42, y1 - 0.12, 0.36), P(x1 + 0.42, y1 + 0.16, 0.0), out)
    def tube_ring(self, c, out, rad, t):
        u = unit(np.cross(out, (0.3, 1, 0.1))); v = np.cross(out, u); n, m = 12, 6; g = [[np.asarray(c) + (u * math.cos(p) + v * math.sin(p)) * (rad + t * math.cos(q)) + np.asarray(out) * t * math.sin(q) for q in np.linspace(0, TAU, m + 1)] for p in np.linspace(0, TAU, n + 1)]; self.sheet('iron', g, paint('iron', '#303034'))
    def lantern(self, at, hook, out):
        """A small iron lantern on an arm. The game lights what is near it."""
        at, hook = np.asarray(at, float), np.asarray(hook, float); I = paint('iron', '#232326'); arm = at + np.array([0, 0.3, 0]); self.beam(hook + np.array([0, 0.16, 0]), arm + np.asarray(out) * 0.05, 0.022, 0.022, I, out=(0, 1, 0), mat='iron', seg=2); self.beam(hook - np.array([0, 0.12, 0]), (arm + hook) / 2 + np.array([0, 0.07, 0]), 0.018, 0.018, I, out=(0, 1, 0), mat='iron', seg=2)
        for y, w in ((-0.13, 0.17), (0.12, 0.17)): self.board(at + np.array([0, y, 0]), (w, 0.02, w), I, 'iron')
        for x, z in ((-1, -1), (1, -1), (1, 1), (-1, 1)): self.beam(at + np.array([x * 0.07, -0.13, z * 0.07]), at + np.array([x * 0.07, 0.12, z * 0.07]), 0.014, 0.014, I, mat='iron', seg=1)
        top = at + np.array([0, 0.24, 0]); q = [at + np.array([x * 0.1, 0.13, z * 0.1]) for x, z in ((-1, -1), (-1, 1), (1, 1), (1, -1))]
        for i in range(4): self.put('iron', [q[i], q[(i + 1) % 4], top], [[0, 1, 2]], [(0, 0), (0.1, 0), (0.05, 0.1)], I)
        self.beam(top, arm, 0.012, 0.012, I, mat='iron', seg=1); self.stone(at - np.array([0, 0.03, 0]), (0.075, 0.13, 0.075), paint('wax', '#ffbe6a'), 'wax glow=7', back=True); self.lamps.append(at)
    def stack(self, c, w, d, y0, y1, colour='#6b6258', pots=2):
        """A chimney of small stones with a corbelled top. Smoke leaves from its middle."""
        x, z = c; h = y1 - y0; q = [(x - w / 2, z - d / 2), (x + w / 2, z - d / 2), (x + w / 2, z + d / 2), (x - w / 2, z + d / 2)]
        if self.low:
            for i in range(4): a, b = q[(i + 1) % 4], q[i]; self.quad('rubble', (a[0], y0, a[1]), (b[0], y0, b[1]), (b[0], y1, b[1]), (a[0], y1, a[1]), paint('rubble', colour))
            return
        c_ = paint('rock', colour)
        for i in range(4): a, b = q[(i + 1) % 4], q[i]; self.wall(a, b, h - 0.2, 0.05, c_, y0, (0.24, 0.11), fine=False, gap=0.012)
        for k, (g, t) in enumerate(((0.07, 0.09), (0.12, 0.09))):
            y = y1 - 0.2 + k * 0.095
            for i in range(4): a, b = np.array(q[(i + 1) % 4]), np.array(q[i]); u = unit(b - a); self.wall(a - u * g, b + u * g, t, g + 0.05, c_ * 0.95, y, (0.3, 0.12), fine=False, gap=0.01)
        self.board((x, y1 - 0.01, z), (w + 0.1, 0.03, d + 0.1), paint('concrete', '#3a342e'), 'concrete')
        for i in range(pots):
            px = x + (i - (pots - 1) / 2) * w * 0.5; g = np.array([[(px + math.cos(p) * r_, y1 + y, z + math.sin(p) * r_) for p in np.linspace(TAU, 0, 13)] for r_, y in ((0.085, 0), (0.07, 0.2), (0.075, 0.27), (0.09, 0.3), (0.062, 0.31), (0.055, 0.1))]); self.sheet('clay', g, paint('clay', '#7d4a33', 0.7 + 0.5 * self.rng.random()))
    def sign(self, at, out, shape, colour='#6a4a2a'):
        """A board on an iron arm, cut in the shape of the trade. It hangs across the street."""
        at = np.asarray(at, float); o = np.asarray(out, float); I = paint('iron', '#26262a'); self.beam(at, at + o * 0.85, 0.03, 0.03, I, out=(0, 1, 0), mat='iron', seg=3); self.beam(at + np.array([0, 0.35, 0]), at + o * 0.6, 0.02, 0.02, I, out=(0, 1, 0), mat='iron', seg=2)
        side = np.cross((0, 1, 0), o); m = at + o * 0.5 - np.array([0, 0.36, 0]); pts = np.array(shape, float); n = len(pts); c = paint('oak', colour)
        for s in (-1, 1): p = np.array([m + o * x + np.array([0, y, 0]) + side * 0.02 * s for x, y in pts]); self.put('oak', p, [list(range(n)) if s > 0 else list(range(n))[::-1]], pts, c)
        for i in range(n):
            a, b = pts[i], pts[(i + 1) % n]; self.quad('oak', *(m + o * x + np.array([0, y, 0]) + side * t for (x, y), t in ((a, -0.02), (b, -0.02), (b, 0.02), (a, 0.02))), c * 1.5)
        for x in (-0.18, 0.18): self.beam(m + o * x + np.array([0, 0.15, 0]), m + o * x + np.array([0, 0.36, 0]), 0.012, 0.012, I, mat='iron', seg=1)
    def made(self, name):
        out = super().made(name)
        if self.panes:
            v, uv, c = [], [], []
            for g, k, w, h in self.panes: v += [p for p in g]; uv += [(0, 0), (w, 0), (w, h), (0, h)]; c += [(k, w / 4, h / 4, 1)] * 4
            me = bpy.data.meshes.new('panes_' + name); me.from_pydata([(p[0], -p[2], p[1]) for p in v], [], [list(range(i, i + 4)) for i in range(0, len(v), 4)]); l = me.uv_layers.new(name='UVMap'); l.data.foreach_set('uv', np.array(uv, np.float32).ravel()); a = me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER'); a.data.foreach_set('color', np.array(c, np.float32).ravel()); o = bpy.data.objects.new('panes_' + name, me); bpy.context.collection.objects.link(o); me.materials.append(material('pane'))
        if self.snow is not None and self.snow.m: self.snow.made('snow_' + name)
        for i, p in enumerate(self.lamps):
            e = 0.01; me = bpy.data.meshes.new('lamp'); me.from_pydata([(p[0] - e, -p[2], p[1]), (p[0] + e, -p[2], p[1]), (p[0], -p[2], p[1] + e)], [], [[0, 1, 2]]); o = bpy.data.objects.new(f'lamp{i}_{name}', me); bpy.context.collection.objects.link(o); me.materials.append(material('lamp'))
        return out

def slopes(h, x0, x1, z0, z1, eave, pitch, kind, colours, over=(0.35, 0.3), way='x', sag=0.07, holes=(), tile=(0.2, 0.19), ridge='#5d3a2c', back=True):
    """A roof over a rectangle: its ridge runs along x or along z. Returns the height of the ridge."""
    s, c = math.sin(pitch), math.cos(pitch); o, g = over; low = h.low
    if way == 'x':
        m = (z0 + z1) / 2; long = ((z1 - z0) / 2 + o) / c; y = eave - o * math.tan(pitch); w = x1 - x0 + 2 * g; top = y + long * s
        h.roof((x1 + g, y, z0 - o), (-1, 0, 0), (0, s, c), w, long, colours, kind, sag, tile, holes=holes, low=low)
        h.roof((x0 - g, y, z1 + o), (1, 0, 0), (0, s, -c), w, long, colours, kind, sag, tile, low=low or not back)
        if not low and kind == 'thatch': h.ridge((x0 - g, top + 0.27 * c - 0.1, m), (x1 + g, top + 0.27 * c - 0.1, m), paint('straw', colours[0], 0.8), 0.34, 'straw', sag=sag, step=0.55)
        elif not low: h.ridge((x0 - g, top + 0.02, m), (x1 + g, top + 0.02, m), paint('clay', ridge), 0.11, sag=sag)
        if not low:
            for x in (x0 - g + 0.03, x1 + g - 0.03):
                for zz, d in ((z0 - o, c), (z1 + o, -c)): h.beam((x, y - 0.1, zz), (x, top - 0.1, m), 0.17, 0.05, paint('oak', h.wood, 1.1), out=(-1 if x < (x0 + x1) / 2 else 1, 0, 0), bend=0.012)
    else:
        m = (x0 + x1) / 2; long = ((x1 - x0) / 2 + o) / c; y = eave - o * math.tan(pitch); w = z1 - z0 + 2 * g; top = y + long * s
        h.roof((x0 - o, y, z0 - g), (0, 0, 1), (c, s, 0), w, long, colours, kind, sag, tile, holes=holes, low=low)
        h.roof((x1 + o, y, z1 + g), (0, 0, -1), (-c, s, 0), w, long, colours, kind, sag, tile, holes=(), low=low)
        if not low:
            h.ridge((m, top + 0.02, z0 - g), (m, top + 0.02, z1 + g), paint('clay', ridge), 0.11, sag=sag)
            for z, d in ((z0 - g + 0.03, -1), (z1 + g - 0.03, 1)):
                for xx in (x0 - o, x1 + o): h.beam((xx, y - 0.1, z), (m, top - 0.1, z), 0.19, 0.05, paint('oak', h.wood, 1.1), out=(0, 0, d), bend=0.015)
    return top
def gable(h, a, b, y0, pitch, colour, pattern='studs', win=None, lit=None):
    """The three-cornered wall under a roof."""
    P, ax, out, long = h.P(a, b); tan = math.tan(pitch); top = lambda x: y0 + min(x, long - x) * tan; peak = top(long / 2); holes = [win] if win else []
    h.infill(a, b, y0, peak, colour, holes, top=top, sub=0.35)
    if h.low: return peak
    T = lambda x0, q0, x1, q1, w=0.12: h.timber(P(x0, q0), P(x1, q1), w, out)
    T(0, y0 + 0.07, long, y0 + 0.07, 0.16); T(0.05, y0, long / 2, peak - 0.05, 0.15); T(long - 0.05, y0, long / 2, peak - 0.05, 0.15)
    y = y0 + (peak - y0) * 0.55; k = (y - y0) / tan; T(k, y, long - k, y, 0.11)
    if win: x0, x1, g0, g1 = win; T(x0 - 0.06, y0, x0 - 0.06, min(g1 + 0.1, top(x0))); T(x1 + 0.06, y0, x1 + 0.06, min(g1 + 0.1, top(x0))); T(x0 - 0.1, g0 - 0.06, x1 + 0.1, g0 - 0.06, 0.1); T(x0 - 0.1, g1 + 0.06, x1 + 0.1, g1 + 0.06, 0.1); h.window(a, b, win, bars=1, lit=lit)
    else: T(long / 2, y0, long / 2, peak - 0.1)
    for x in (long * 0.22, long * 0.78): T(x, y0 + 0.1, x, top(x) - 0.06, 0.1)
    if pattern in ('cross', 'brace', 'arch'): T(long * 0.24, y0 + 0.1, long * 0.36, min(y, top(long * 0.36)), 0.09); T(long * 0.76, y0 + 0.1, long * 0.64, min(y, top(long * 0.36)), 0.09)
    return peak
def dormer(h, x, y, z, w, high, pitch, main, kind, colours, colour, lit=None):
    """A little gabled window in a front slope whose foot at (x, y, z) lies on the roof."""
    tan = math.tan(main); y1 = y + high; a, b = (x + w / 2, z), (x - w / 2, z); h.frame(a, b, y - 0.15, y1, colour, [(0.17, w - 0.17, y + 0.14, y1 - 0.13)], 'plain'); h.window(a, b, (0.17, w - 0.17, y + 0.14, y1 - 0.13), lit=lit, sill=not h.low)
    d = high / tan; c = paint('whitewash', colour, 0.7)
    for s in (-1, 1): p = [(x + s * w / 2, y - 0.2, z), (x + s * w / 2, y1, z), (x + s * w / 2, y1, z + d + 0.2)]; h.put('whitewash', p, [[0, 1, 2] if s < 0 else [0, 2, 1]], [(q[2], q[1]) for q in p], c)
    peak = gable(h, a, b, y1, pitch, colour) if not h.low else y1 + w / 2 * math.tan(pitch); deep = (peak + 0.1 - y) / tan
    if h.low: h.infill(a, b, y1, peak, colour, top=lambda q: y1 + min(q, w - q) * math.tan(pitch))
    slopes(h, x - w / 2, x + w / 2, z, z + deep, y1, pitch, kind if kind != 'thatch' else 'shingle', colours if kind != 'thatch' else ['#4a4136', '#3c352d'], (0.16, 0.14), 'z', 0.01, tile=(0.15, 0.15))

BOOT = [(-0.2, 0.15), (-0.2, -0.05), (-0.26, -0.2), (0.24, -0.2), (0.26, -0.11), (0.04, -0.03), (0.02, 0.15)]
LOAF = [(-0.28 + 0.56 * t, -0.13 + 0.25 * math.sin(math.pi * t) ** 0.5) for t in np.linspace(1, 0, 11)] + [(-0.28, -0.16), (0.28, -0.16)]; LOAF = LOAF[::-1]
MUG = [(-0.2, 0.15), (-0.18, -0.19), (0.12, -0.19), (0.13, -0.12), (0.25, -0.1), (0.27, 0.07), (0.14, 0.09), (0.14, 0.15)]
SHIELD = [(-0.22, 0.17), (-0.21, -0.02), (-0.12, -0.17), (0, -0.26), (0.12, -0.17), (0.21, -0.02), (0.22, 0.17)]
SLATE, RUST, SHAKE, HAY = ['#2c2f35', '#363a3f', '#25272d', '#3b3936'], ['#6e3c29', '#7d4932', '#5b3023', '#684338'], ['#5b5146', '#4b4339', '#6a5e50'], ['#7d6a45']
# w: wide, deep; g: height below and what it is made of; up: heights of the floors above; jet: how far each floor stands out; way: 'x' shows the slope, 'z' the gable.
SPECS = [
    dict(w=5.3, deep=5.0, g=2.6, base='stone', up=[2.3], jet=0.36, way='z', pitch=0.86, kind='slate', roof=SLATE, wall='#8d7f68', pattern='arch', door=0.24, wins=3, wood=OAK, shutters='#3d5148', sign=None),
    dict(w=5.5, deep=5.2, g=2.55, base='timber', up=[], jet=0.0, way='x', pitch=0.92, kind='thatch', roof=HAY, wall='#9a8c74', pattern='brace', door=0.7, wins=2, wood=GREY, shutters=None, dormers=[0.0], lamp=True),
    dict(w=5.6, deep=4.8, g=2.7, base='stone', up=[2.2], jet=0.34, way='x', pitch=0.8, kind='clay', roof=RUST, wall='#7f6a4c', pattern='cross', door=0.5, wins=3, wood=DARK, shutters='#5a3a2a', dormers=[-1.3, 1.3]),
    dict(w=4.7, deep=5.4, g=2.55, base='timber', up=[2.15, 1.95], jet=0.26, way='z', pitch=0.95, kind='shingle', roof=SHAKE, wall='#8f7d60', pattern='studs', door=0.75, wins=2, wood=OAK, shutters='#46513a', sign=MUG, lamp=True),
    dict(w=5.8, deep=5.0, g=2.65, base='stone', up=[2.25], jet=0.3, way='x', pitch=0.84, kind='slate', roof=SLATE, wall='#97876c', pattern='fish', door=0.28, wins=4, wood=DARK, shutters=None, dormers=[0.4], cross=1.35),
    dict(w=5.0, deep=5.1, g=2.8, base='allstone', up=[2.1], jet=0.0, way='x', pitch=0.78, kind='clay', roof=RUST, wall='#7a7060', pattern='plain', door=0.62, wins=2, wood=OAK, shutters='#6b2f26', sign=SHIELD, lamp=True),
    dict(w=5.4, deep=5.2, g=2.6, base='brick', up=[2.25], jet=0.38, way='z', pitch=0.82, kind='clay', roof=RUST, wall='#a0917a', pattern='brace', door=0.5, wins=3, wood=DARK, shutters='#33485a'),
    dict(w=5.2, deep=4.8, g=2.5, base='timber', up=[2.1], jet=0.3, way='x', pitch=0.9, kind='shingle', roof=SHAKE, wall='#82694a', pattern='arch', door=0.22, wins=3, wood=GREY, shutters=None, dormers=[-0.9], sign=LOAF, lamp=True),
    dict(w=4.6, deep=5.4, g=2.7, base='stone', up=[2.2, 1.9], jet=0.24, way='z', pitch=0.9, kind='slate', roof=SLATE, wall='#8a7b66', pattern='cross', door=0.3, wins=2, wood=OAK, shutters='#4e4334'),
    dict(w=5.7, deep=5.2, g=2.55, base='allstone', up=[], jet=0.0, way='x', pitch=0.95, kind='thatch', roof=['#6f6044'], wall='#6d6557', pattern='plain', door=0.45, wins=2, wood=OAK, shutters='#3a4a36', dormers=[-1.2, 1.25]),
    dict(w=5.3, deep=5.0, g=2.65, base='timber', up=[2.2], jet=0.34, way='z', pitch=0.8, kind='shingle', roof=SHAKE, wall='#94835f', pattern='fish', door=0.7, wins=3, wood=DARK, shutters='#5b2d2a', sign=BOOT, lamp=True),
    dict(w=5.6, deep=5.0, g=2.7, base='brick', up=[2.3], jet=0.3, way='x', pitch=0.86, kind='slate', roof=SLATE, wall='#887860', pattern='studs', door=0.35, wins=3, wood=OAK, shutters='#40403c', cross=-1.2),
]
def house(i, low=False):
    s = SPECS[i]; h = House(100 + i, low); h.wood = s['wood']; w, deep, g, r = s['w'], s['deep'], s['g'], h.rng; X = w / 2; stone = s['base'] in ('stone', 'allstone'); col = paint('rock', ['#6c655a', '#5f5b55', '#756a58'][i % 3])
    front, left, right, rear = ((X, 0), (-X, 0)), ((-X, 0), (-X, deep)), ((X, deep), (X, 0)), ((-X, deep), (X, deep))
    # Below: a door and a window or two, clear of each other.
    dw = 1.0; dx = 0.45 + s['door'] * (w - 0.9 - dw); y0 = 0.12; door = (dx, dx + dw, y0, y0 + 1.95); holes = [door]
    for a, b in ((0.35, dx - 0.4), (dx + dw + (0.75 if s.get('lamp') else 0.4), w - 0.35)):
        if b - a > 0.8: n = 1 if b - a < 2.7 else 2; ww = min(1.35, (b - a) / n - 0.3); holes += [((a + (b - a) * (k + 0.5) / n) - ww / 2, (a + (b - a) * (k + 0.5) / n) + ww / 2, 0.95, 1.95) for k in range(n)]
    size = (0.4, 0.21)
    def stones(a, b, y, high, hs=(), fine=True):
        P, ax, out, long = h.P(a, b)
        if low:
            xs = sorted({0, long, *[v for q in hs for v in q[:2]]}); ys = sorted({y, y + high, *[min(max(v, y), y + high) for q in hs for v in q[2:]]})
            for p, q in zip(xs, xs[1:]):
                for u, v in zip(ys, ys[1:]):
                    if v - u > 1e-3 and not any(t[0] < (p + q) / 2 < t[1] and t[2] < (u + v) / 2 < t[3] for t in hs): h.quad('rubble', P(p, u, 0.05), P(q, u, 0.05), P(q, v, 0.05), P(p, v, 0.05), paint('rubble', '#6a6358', 0.95))
        else: h.wall(a, b, high, 0.07, col, y, size, hs, fine=fine)
    if s['base'] == 'timber':
        stones(*front, 0, 0.42, holes); h.frame(*front, 0.4, g, s['wall'], holes, s['pattern'])
        for q in (left, right): stones(*q, 0, 0.42, fine=False); h.frame(*q, 0.4, g, s['wall'], (), 'studs' if not low else 'plain', posts=1.3)
    elif s['base'] == 'brick':
        stones(*front, 0, 0.4, holes); h.infill(*front, 0.38, g, '#7d4a38', holes, 'brick')
        for q in (left, right): stones(*q, 0, 0.4, fine=False); h.infill(*q, 0.38, g, '#7d4a38', (), 'brick')
        for a in (0.12, w - 0.12): h.timber((X - a, 0.35, 0), (X - a, g, 0), 0.2, (0, 0, -1))
    else:
        stones(*front, 0, g, holes)
        for q in (left, right): stones(*q, 0, g, fine=False)
    h.door(*front, door, ['#4a2f1c', '#3b4a3c', '#553022', '#2f3e4a', '#5a4630'][i % 5], steps=1, lamp=bool(s.get('lamp')))
    for q in holes[1:]: h.window(*front, q, bars=2 if q[1] - q[0] > 1.1 else 1, shutters=bool(s['shutters']) and i % 2 == 0, colour=s['shutters'] or '#31483d')
    y, j = g, 0.0
    for n, up in enumerate(s['up']):
        if s['base'] != 'allstone':
            j += s['jet']; k = 9 if not low else 0
            for q in range(k): x = -X + 0.14 + (w - 0.28) * q / (k - 1); h.beam((x, y + 0.02, -j - 0.09 + r.normal() * 0.01), (x, y + 0.02, 0.1), 0.14, 0.15, paint('oak', h.wood, 0.95), out=(0, 1, 0), seg=1)
            h.quad('wood', (-X, y + 0.09, -j), (X, y + 0.09, -j), (X, y + 0.09, 0.05), (-X, y + 0.09, 0.05), paint('wood', '#1d1510'))
            if not low:
                for x in (-X + 0.12, X - 0.12): h.beam((x, y - 0.55, -j + s['jet'] - 0.03), (x, y - 0.02, -j + 0.03), 0.13, 0.13, paint('oak', h.wood), out=(0, -0.4, -1), bend=0.02)
            y += 0.1
        F, L, R = ((X, -j), (-X, -j)), ((-X, -j), (-X, deep)), ((X, deep), (X, -j)); k = s['wins'] if n == 0 else max(1, s['wins'] - 1); hs = []; ww = min(0.95, (w - 0.8) / k - 0.4)
        for q in range(k): x = 0.35 + (w - 0.7) * (q + 0.5) / k + r.normal() * 0.05; hs.append((x - ww / 2, x + ww / 2, y + 0.85, y + 0.85 + min(0.98, up - 1.1)))
        if s['base'] == 'allstone': stones(*F, y, up, hs); [stones(*q, y, up, fine=False) for q in (L, R)]
        else: h.frame(*F, y, y + up, s['wall'], hs, s['pattern']); [h.frame(*q, y - 0.1, y + up, s['wall'], (), 'studs' if not low else 'plain', posts=1.5) for q in (L, R)]
        for q in hs: h.window(*F, q, bars=1, shutters=bool(s['shutters']) and ww < 0.9 or s['shutters'] and k <= 2, colour=s['shutters'] or '#31483d')
        y += up
    top = None; pitch = s['pitch']; over = (0.42, 0.34) if s['kind'] == 'thatch' else (0.34, 0.26); h.quad('whitewash', *((x, q, deep) for x, q in ((-X, 0), (X, 0), (X, y), (-X, y))), paint('whitewash', '#4a4238'))
    gable_wall = (0.0, 0.0)
    if s['way'] == 'z':
        top = slopes(h, -X, X, -j, deep, y, pitch, s['kind'], s['roof'], over, 'z'); peak = y + X * math.tan(pitch); ww = 0.8; gable(h, (X, -j), (-X, -j), y, pitch, s['wall'], s['pattern'], (X - ww / 2, X + ww / 2, y + 0.45, y + 1.3)); h.low or gable(h, (-X, deep), (X, deep), y, pitch, s['wall'])
    else:
        c, t = math.cos(pitch), math.tan(pitch); o = over[0]; cuts = []
        for x in s.get('dormers', []): z = -j + 0.55; yy = y + 0.55 * t; cuts.append((X + over[1] - x - 0.5, X + over[1] - x + 0.5, (0.55 + o) / c - 0.05, (0.55 + o) / c + 1.3)); dormer(h, x, yy + (0.2 if s['kind'] == 'thatch' else 0), z, 1.15, 0.85, 0.8, pitch, s['kind'], s['roof'], s['wall'])
        if s.get('cross') is not None:
            x, q = s['cross'], 1.25; F = ((x + q, -j - 0.02), (x - q, -j - 0.02)); gable(h, *F, y, pitch * 1.02, s['wall'], s['pattern'], (q - 0.4, q + 0.4, y + 0.3, y + 1.1)); slopes(h, x - q, x + q, -j, deep * 0.45, y, pitch * 1.02, s['kind'], s['roof'], (0.2, 0.2), 'z', 0.02)
        top = slopes(h, -X, X, -j, deep, y, pitch, s['kind'], s['roof'], over, 'x', holes=cuts); m = (deep - j) / 2
        for sx, (a, b) in ((-1, ((-X, -j), (-X, deep))), (1, ((X, deep), (X, -j)))): gable(h, a, b, y, pitch, s['wall'] if s['base'] != 'allstone' else '#5f5a50')
    cx = X * (0.55 if i % 2 else -0.6); cz = (deep - j) / 2 + 0.75; h.stack((cx, cz), 0.62, 0.5, y + 0.6, top + 0.65 + (0.25 if s['kind'] == 'thatch' else 0), ['#6b6258', '#75503f', '#5f5a55'][i % 3], 1 + i % 2)
    if s.get('sign') and not low: h.sign((X - dx + 0.75 if dx > 1.4 else X - dx - dw - 0.7, 2.35, -0.05), (0, 0, -1), s['sign'], ['#7a5630', '#5a2f28', '#34506a'][i % 3])
    h.top = (cx, top + 1.0, cz); return h.made(f'house{i}' + ('@low' if low else '')), h
def houses():
    start(); tops = []
    for i in range(12):
        o, h = house(i); ao(o, 0.55, 14, 0.9); tops.append([round(float(v), 2) for v in h.top]); print('house', i, triangles(f'house{i}'), 'ridge', round(h.top[1] - 1, 2)); house(i, True); print('  low', triangles(f'house{i}@low'))
    print('chimneys', tops); save('town-houses')

if __name__ == '__main__':
    sys.modules["town"] = sys.modules["__main__"]; import town2
    want = sys.argv[1:] or ['surfaces', 'houses', 'rival', 'walls', 'far', 'street']
    for k in want: (globals().get(k) or getattr(town2, k))()
