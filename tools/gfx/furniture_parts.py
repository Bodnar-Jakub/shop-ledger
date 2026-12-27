"""Small things that several pieces of furniture share: hinges, books, candles, sacks, jars, swords. See joinery.py."""
from joinery import *

OAK, DARK, PALE = '#5f452e', '#3b2919', '#7d5f42'
IRON, BRASS, GOLD = 'steel polish=0.1', 'brass polish=0.5', 'gold polish=0.4'
IRONC, BRASSC = '#525154', '#9c7638'

def planks(n, across, along, thick, p=(0, 0, 0), r=(0, 0, 0), mat='oak', dye=OAK, gap=0.004, uneven=0.0, var=0.16, flat=False, **k):
    """n boards side by side along x, each of its own width; they run along y."""
    w = np.array([rnd(0.75, 1.25) for _ in range(n)]); w = w / w.sum() * across; x = -across / 2
    with at(p, r):
        for i in range(n):
            up = rnd(-uneven, uneven); board((w[i] - gap, along + up, thick * (1 if flat else rnd(0.88, 1.0))), (x + w[i] / 2, up / 2, 0 if flat else rnd(-0.001, 0.001)), mat=mat, dye=dye, var=var, **k); x += w[i]
def arch(x0, x1, top, h, z, thick, mat, dye, pointed=True, foot=0.03, **k):
    """The filled corners over an arched opening."""
    if low(): n = 6
    else: n = 18
    w = x1 - x0; pts = [(x0, top), (x0, top - h)]
    for i in range(n + 1):
        t = i / n; y = 1 - abs(2 * t - 1) ** (1.7 if pointed else 2.6)
        if pointed: y = 0.82 * math.sqrt(max(0, y)) + 0.18 * (1 - abs(2 * t - 1)) ** 2
        else: y = max(0, y) ** 0.5
        pts.append((x0 + foot + (w - 2 * foot) * t, top - h + y * (h - 0.022)))
    plate(pts + [(x1, top - h), (x1, top)], thick, (0, 0, z), mat=mat, dye=dye, b=0.004, **k)
def strap(x0, x1, y, z, h=0.035, thick=0.005, studs=3, tip=True):
    """A forged strap lying on a face that looks to +z."""
    pts = [(x0, y - h / 2), (x1 - (h if tip else 0), y - h / 2 * 0.8)] + ([(x1 - h * 0.6, y - h * 0.75), (x1, y), (x1 - h * 0.6, y + h * 0.75)] if tip else []) + [(x1 - (h if tip else 0), y + h / 2 * 0.8), (x0, y + h / 2)]
    if x1 < x0: pts = [(x0, y - h / 2), (x1 + h, y - h / 2 * 0.8), (x1 + h * 0.6, y - h * 0.75), (x1, y), (x1 + h * 0.6, y + h * 0.75), (x1 + h, y + h / 2 * 0.8), (x0, y + h / 2)]
    plate(pts, thick, (0, 0, z + thick / 2), mat=IRON, dye=IRONC, b=0.0015)
    for i in range(studs): rivet((x0 + (x1 - x0) * (i + 0.5) / (studs + 0.6), y, z + thick), size=0.007)
def corner(x, y, z, s=0.09, w=0.028, sx=1, sy=1):
    """An iron angle on a joint."""
    plate([(x, y), (x + sx * s, y), (x + sx * s, y + sy * w), (x + sx * w, y + sy * w), (x + sx * w, y + sy * s), (x, y + sy * s)], 0.005, (0, 0, z + 0.0025), mat=IRON, dye=IRONC, b=0.0015)
    for a, b in ((0.8, w / s / 2), (w / s / 2, 0.8), (w / s / 2, w / s / 2)): rivet((x + sx * s * a, y + sy * s * b, z + 0.005), size=0.006)
def candle(p, h=0.1, r=0.016, dish=True, lit=True):
    with at(p):
        if dish:
            lathe([(0, 0), (0.05, 0), (0.056, 0.004), (0.06, 0.013), (0.057, 0.013), (0.05, 0.006), (0.022, 0.006), (0.02, 0.022), (0.024, 0.026), (0.018, 0.026), (0, 0.02)], mat=BRASS, dye=BRASSC, n=24)
            if not low(): hoop(0.016, 0.003, (0.072, 0.012, 0), (PI / 2, 0, 0), BRASS, BRASSC, n=6, around=14)
        y = 0.018 if dish else 0
        lathe([(r * 1.25, y), (r * 1.05, y + 0.012), (r, y + h * 0.5), (r * 0.96, y + h * 0.96), (r * 0.8, y + h), (r * 0.5, y + h - 0.004), (0, y + h - 0.005)], mat='wax wet=0.25 glow=0.12' if lit else 'wax wet=0.2', dye='#d8c49a', n=16, soft=0, rough=0.0012)
        for i in range(0 if low() else 4):
            a = rnd(0, 6.28); l = rnd(0.3, 0.8) * h; tube([(math.cos(a) * r * 0.95, y + h, math.sin(a) * r * 0.95), (math.cos(a) * r * 1.02, y + h - l * 0.5, math.sin(a) * r * 1.02), (math.cos(a) * r * 1.04, y + h - l, math.sin(a) * r * 1.04)], [0.0015, 0.0025, 0.0045], 'wax wet=0.25', '#dccaa2', n=6, soft=3)
        tube([(0, y + h - 0.006, 0), (0.001, y + h + 0.006, 0), (0.003, y + h + 0.011, 0)], 0.0011, 'plain', '#15100c', n=5, soft=1)
        if lit: flame((0.001, y + h + 0.002, 0), 0.055)
def book(size, p, r=(0, 0, 0), dye='#5a2620', bands=3, clasp=False, mat='leather'):
    """Lying flat: x across from the spine at -x, y thick, z tall."""
    x, y, z = size; c = 0.004
    with at(p, r):
        for s in (0, 1): board((x, c, z), (0, c / 2 + s * (y - c), 0), mat=mat, dye=dye, b=0.0015, warp=0.001, var=0.0, step=0.06, light=0.8, chips=0.3)
        a = np.linspace(PI / 2, 3 * PI / 2, 8); tube([(-x / 2 + 0.003, y / 2, -z / 2), (-x / 2 + 0.003, y / 2, z / 2)], y / 2, mat, dye, n=14, soft=0, squash=(0.35, 1), var=0)
        board((x - 0.012, y - 2 * c, z - 0.012), (-0.002, y / 2, 0), mat='paper', dye='#c9b489', b=0.0008, warp=0, var=0.05, dirt=0.4)
        if not low():
            for i in range(5): board((x - 0.011, 0.0005, z - 0.011), (-0.002, c + (y - 2 * c) * (i + 0.7) / 5.4, 0), mat='paper', dye='#7d6a48', b=0, warp=0, chips=0)
            for i in range(bands): board((0.008, y + 0.002, 0.006), (-x / 2 - y * 0.12 + 0.003, y / 2, (i - (bands - 1) / 2) * z * 0.27), mat=mat, dye=dye, b=0.002, warp=0, light=1.0)
        if clasp: board((0.02, y + 0.004, 0.014), (x / 2 - 0.004, y / 2, 0), mat=BRASS, dye=BRASSC, b=0.002, warp=0)
def books(x, y, z, n, h=0.17, d=0.12, lean=True):
    """A row standing up, spines to +z, starting at x. Gives back where it ends."""
    for i in range(n):
        w = rnd(0.022, 0.045); hh = h * rnd(0.78, 1.05); tilt = -0.16 if lean and i == n - 1 else rnd(-0.01, 0.01)
        with at((x + w / 2 + (0.018 if lean and i == n - 1 else 0), y, z), (0, 0, tilt)): book((d * rnd(0.85, 1), w, hh), (w / 2, hh / 2, 0), (0, PI / 2, PI / 2), pick('#5a2620', '#2f3d33', '#3a2c4a', '#6b4a25', '#26333f', '#4a3a2a', '#73402a'))
        x += w + 0.002
    return x
def jar(p, h=0.16, r=0.05, dye='#7d6a55', lid='cloth', mat='ceramic wet=0.45'):
    with at(p, (0, rnd(0, 6), 0)):
        band = pick('#8a7a62', '#5c4a38', '#41555a')
        lathe([(0, 0), (r * 0.72, 0), (r * 0.78, 0.004), (r, h * 0.35), (r * 1.02, h * 0.6), (r * 0.78, h * 0.86), (r * 0.7, h * 0.92), (r * 0.78, h * 0.97), (r * 0.76, h), (r * 0.6, h)], mat=mat, dye=dye, n=26, soft=3, crease=60, rough=0.001, col=lambda x, y, z: (0.72, 0.62, 0.5) if y < h * 0.28 else (1, 1, 1))
        if lid == 'cloth':
            sheet(lambda u, v: (np.cos(u * 2 * PI) * r * (0.05 + v * (0.86 + 0.16 * (v > 0.75) * np.cos(u * 18 * PI))), h + 0.004 - np.where(v > 0.72, (v - 0.72) * h * 0.55, 0) + 0.004 * (1 - v), -np.sin(u * 2 * PI) * r * (0.05 + v * (0.86 + 0.16 * (v > 0.75) * np.cos(u * 18 * PI)))), 40, 7, 'linen', '#a8987a', 0.0012, one=True)
            hoop(r * 0.86, 0.003, (0, h * 0.9, 0), mat='straw', dye='#8a7448', n=6, around=20)
        elif lid: lathe([(0, h - 0.004), (r * 0.62, h - 0.004), (r * 0.66, h + 0.012), (r * 0.6, h + 0.016), (0, h + 0.018)], mat='oak', dye='#8a6a45', n=18)
def bottle(p, h=0.16, r=0.04, liquid='#6b1f2a', full=0.6, form='round', stop=True):
    """Blown glass with something in it."""
    with at(p):
        body = {'round': [(0, 0), (r * 0.5, 0), (r * 0.9, h * 0.1), (r, h * 0.27), (r * 0.85, h * 0.45), (r * 0.36, h * 0.6), (r * 0.27, h * 0.7), (r * 0.27, h * 0.92), (r * 0.38, h * 0.96), (r * 0.36, h)], 'tall': [(0, 0), (r * 0.85, 0), (r * 0.95, h * 0.03), (r * 0.95, h * 0.55), (r * 0.8, h * 0.66), (r * 0.32, h * 0.76), (r * 0.3, h * 0.93), (r * 0.42, h * 0.96), (r * 0.4, h)], 'cone': [(0, 0), (r * 0.9, 0), (r, h * 0.04), (r * 0.95, h * 0.1), (r * 0.3, h * 0.66), (r * 0.26, h * 0.92), (r * 0.36, h * 0.96), (r * 0.34, h)]}[form]
        q = spline(body, 4); lathe(q, mat='glass', dye='#d8e6dc', n=26, crease=80, var=0.05)
        top = h * full * 0.75; inner = [(max(0, a - 0.003), max(0.003, y)) for a, y in q if y < top]; a = np.interp(top, q[:, 1], q[:, 0]) - 0.003; lathe(inner + [(a, top), (0, top)], mat='plain wet=0.8 glow=0.25', dye=liquid, n=22, crease=50, var=0)
        if stop: lathe([(0, h * 0.9), (r * 0.24, h * 0.9), (r * 0.3, h * 1.07), (r * 0.26, h * 1.1), (0, h * 1.1)], mat='oak', dye='#9a7a50', n=12)
def sack(p, size=0.2, turn=0.0, dye='#75684f', tied=True, h=1.0, open_=None):
    """Coarse cloth, slumped under its load, stitched down one side and tied; or `open_` with a heap of that surface and colour in it."""
    s = size; k = rnd(0, 50); lean = rnd(-0.12, 0.12), rnd(-0.1, 0.1)
    prof = [(0, 0), (0.8, 0.0), (1.04, 0.09), (1.1, 0.32), (1.0, 0.7), (0.84, 1.0), (0.5, 1.24), (0.19, 1.36), (0.15, 1.42), (0.26, 1.52), (0.38, 1.66), (0.4, 1.7)] if tied else [(0, 0), (0.8, 0), (1.04, 0.1), (1.08, 0.4), (0.97, 0.8), (0.92, 1.0), (1.02, 1.05), (1.06, 0.98), (1.04, 0.86)]
    def form(V):
        a = np.arctan2(V[:, 2], V[:, 0]); y = V[:, 1] / (s * h); c, d = np.cos(a), np.sin(a); neck = np.clip((y - 0.75) / 0.6, 0, 1); q = np.stack([c * 1.3, y * 1.5, d * 1.3], 1) + k
        f = 1 + 0.1 * np.cos(a * 2 + k) * (1 - neck) + 0.13 * fbm(q, 2) * (1 - neck * 0.7) + 0.05 * np.abs(fbm(q * 2.6 + 9)) + (neck * (0.2 * np.abs(np.cos(a * 6.5 + k + y)) - 0.1) if tied else 0.02 * np.cos(a * 15))
        crease = np.exp(-((y - 0.28 - 0.1 * np.cos(a * 3 + k)) / 0.05) ** 2) * 0.05 + np.exp(-((y - 0.62 - 0.12 * np.cos(a * 2 + k * 2)) / 0.06) ** 2) * 0.045; f = f - crease * np.clip(1.2 * noise(q * 1.4 + 4) + 0.5, 0, 1)
        return np.stack([V[:, 0] * f + lean[0] * s * y ** 2, V[:, 1] * (1 + 0.05 * np.cos(a + k)), V[:, 2] * f + lean[1] * s * y ** 2], 1)
    def soil(x, y, z): t = y / (s * h); return (0.66 + 0.4 * min(1, t * 1.6)) * (0.72 if tied and 1.34 < t < 1.44 else 1)
    with at(p, (0, turn, 0)):
        lathe([(a * s, y * s * h) for a, y in prof], mat='linen', dye=dye, n=52, soft=5, crease=80, shape=form, both=not low() and tied, var=0.14, col=soil)
        if tied: x, z = lean[0] * s * 1.96, lean[1] * s * 1.96; [hoop(0.185 * s, 0.04 * s, (x, q * s * h, z), (t, 0, 0.08), mat='straw', dye='#6d5836', n=8, around=20) for q, t in ((1.4, 0), (1.365, 0.14))]; tube([(x + 0.18 * s, 1.38 * s * h, z), (x + 0.3 * s, 1.25 * s * h, z + 0.05 * s), (x + 0.42 * s, 1.02 * s * h, z + 0.09 * s)], 0.03 * s, 'straw', '#6d5836', n=6, soft=4)
        elif open_: ball((0.95 * s, 0.24 * s, 0.95 * s), (0, 0.88 * s * h, 0), mat=open_[0], dye=open_[1], n=30, lump=0.35, freq=12)
def basket(p, r=0.17, h=0.17, turn=0.0, dye='#75603f', handle=False):
    """Woven willow."""
    with at(p, (0, turn, 0)):
        rows, m = (12, 26) if not low() else (3, 8); lathe([(0, 0.006), (r * 0.8, 0.006), (r * 0.82, 0.02)], mat='straw', dye='#5f4726', n=20, both=False)
        for j in range(rows):
            y = 0.012 + (h - 0.02) * j / (rows - 1); rr = r * (0.8 + 0.2 * (y / h) ** 0.7); n = m * 4 if not low() else 12; a = np.arange(n) / n * 2 * PI; w = 0.0055 * np.cos(a * m / 2 + j * PI)
            tube(np.stack([np.cos(a) * (rr + w), 0 * a + y, np.sin(a) * (rr + w)], 1), h / rows * 0.62, 'straw', dye, n=5, soft=0, closed=True, var=0.22, squash=(0.6, 1))
        for i in range(m if not low() else 0): a = i / m * 2 * PI; tube([(math.cos(a) * r * 0.8, 0, math.sin(a) * r * 0.8), (math.cos(a) * r * 0.93, h * 0.5, math.sin(a) * r * 0.93), (math.cos(a) * r, h, math.sin(a) * r)], 0.0045, 'straw', '#5c472b', n=5, soft=2)
        for k in (0, PI / 8): n = 60; a = np.arange(n) / n * 2 * PI; tube(np.stack([np.cos(a) * (r + 0.006 * np.cos(a * 15 + k * 8)), h + 0.005 * np.sin(a * 15 + k * 8), np.sin(a) * (r + 0.006 * np.cos(a * 15 + k * 8))], 1), 0.007, 'straw', dye, n=6, soft=0, closed=True)
        if handle:
            for k in (0, 1): t = np.linspace(0, PI, 24); tube(np.stack([np.cos(t) * r, h + np.sin(t) * r * 0.95, 0.007 * np.cos(t * 16 + k * PI)], 1), 0.007, 'straw', dye, n=6, soft=0)
def rope(pts, r=0.008, dye='#8f7a52', lay=60):
    """Two strands twisted together."""
    q = spline(pts, 12); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]); n = max(3, int(L[-1] / (r * 1.6))) if not low() else max(3, int(L[-1] / 0.08)); s = np.linspace(0, L[-1], n); P = np.stack([np.interp(s, L, q[:, i]) for i in range(3)], 1)
    if low(): tube(P, r, 'straw', dye, n=5, soft=0); return
    t = _n(np.gradient(P, axis=0)); u = _n(np.cross(t, [0.31, 0.2, 0.93])); w = np.cross(t, u)
    for k in (0, PI): a = s / (r * 6) * 2 * PI + k; tube(P + (u * np.cos(a)[:, None] + w * np.sin(a)[:, None]) * r * 0.5, r * 0.62, 'straw', dye, n=6, soft=0, var=0.05)
def _n(a): return a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-9)
def coil(p, R=0.13, r=0.012, turns=5, dye='#8f7a52'):
    t = np.linspace(0, turns * 2 * PI, turns * 16); rope(np.stack([p[0] + np.cos(t) * (R + 0.006 * np.sin(t * 0.37)), p[1] + r + t / (2 * PI) * r * 1.25, p[2] + np.sin(t) * (R + 0.006 * np.cos(t * 0.41))], 1), r, dye)
def sword(L=0.72, w=0.045, grip='#3a2016'):
    """Point up, the guard at 0."""
    prof = [(-w / 2, 0), (-w * 0.44, L * 0.75), (-w * 0.3, L * 0.93), (0, L), (w * 0.3, L * 0.93), (w * 0.44, L * 0.75), (w / 2, 0)]
    n = len(prof); V = [(x, y, 0) for x, y in prof] + [(0, 0, 0.005), (0, L * 0.93, 0.004), (0, 0, -0.005), (0, L * 0.93, -0.004)]; F = []
    for f, (a, b) in ((1, (n, n + 1)), (-1, (n + 2, n + 3))):
        q = [(0, a, b), (0, b, 1), (1, b, 2), (2, b, 3), (3, b, 4), (4, b, 5), (5, b, a), (5, a, 6)]; F += [t[::-1] if f > 0 else t for t in q]
    emit(np.array(V), np.array(F), 'steel polish=0.7', '#a9b0b6', crease=12, col=1 + 0.1 * noise(np.array(V) * 9))
    for s in (1, -1): board((w * 0.22, L * 0.6, 0.002), (0, L * 0.31, s * 0.0045), mat='steel polish=0.4', dye='#6a7076', b=0.0007, warp=0, chips=0)
    tube([(-0.1, 0.012, 0), (-0.06, -0.004, 0), (0, -0.008, 0), (0.06, -0.004, 0), (0.1, 0.012, 0)], [0.011, 0.008, 0.01, 0.008, 0.011], BRASS, BRASSC, n=10); lathe([(0.012, -0.13), (0.0145, -0.09), (0.0135, -0.05), (0.012, -0.012)], mat='leather', dye=grip, n=12, soft=3)
    if not low():
        for i in range(8): hoop(0.0142, 0.0016, (0, -0.022 - i * 0.0135, 0), (0.15, 0, 0), BRASS, BRASSC, n=5, around=12)
    ball((0.023, 0.021, 0.014), (0, -0.147, 0), mat=BRASS, dye=BRASSC, n=16)
def straw_bed(w, d, y, h, n=150, dye='#b08f4c', p=(0, 0), seedy=1.0):
    """Loose straw: a rough mat with stalks sticking out."""
    sheet(lambda u, v: (p[0] + (u - 0.5) * w, y + h * (0.55 + 0.45 * fbm(np.stack([u * 7, v * 7, 0 * u + 3], 1))) * (1 - 0.8 * np.maximum(abs(2 * u - 1), abs(2 * v - 1)) ** 6), p[1] - (v - 0.5) * d), 22, 22, 'straw', dye, one=True, crease=60)
    for i in range(0 if low() else n):
        x, z, a = p[0] + rnd(-0.47, 0.47) * w, p[1] + rnd(-0.47, 0.47) * d, rnd(0, 6.28); l = rnd(0.04, 0.12); k = rnd(-0.1, 0.35); c = [x, y + h * rnd(0.6, 0.95), z]; e = [x + math.cos(a) * l, c[1] + k * l, z + math.sin(a) * l]
        if abs(e[0] - p[0]) > w * 0.49 or abs(e[2] - p[1]) > d * 0.49: continue
        tube([c, [(c[0] + e[0]) / 2, (c[1] + e[1]) / 2 + 0.006, (c[2] + e[2]) / 2], e], 0.0017, 'straw', pick('#c9a860', '#a8874a', '#d6bb7a'), n=3, soft=1, var=0.2)
def cloth_flat(w, d, y, drop, p=(0, 0), dye='#7a2e2a', mat='wool', fold=0.012, sides=(1, 1, 1, 1), thick=0.006, seed=None, n=30, col=None):
    """A blanket over something flat, hanging down `drop` at the sides that are on (left, right, back, front)."""
    k = rnd(0, 50); W, D = w + drop * (sides[0] + sides[1]), d + drop * (sides[2] + sides[3])
    def f(u, v):
        a, b = u * W - drop * sides[0], v * D - drop * sides[2]; ox, oz = np.maximum(-a, 0) + np.maximum(a - w, 0), np.maximum(-b, 0) + np.maximum(b - d, 0); o = np.minimum(np.hypot(ox, oz), drop * 1.15); wave = fbm(np.stack([a * 9, b * 9, 0 * a + k], 1)); r = fold * (1 + 3 * o / max(drop, 0.01))
        x = np.clip(a, 0, w) + np.sign(a - w / 2) * np.where(ox > 0, 0.008 + wave * r * 0.5 + 0.01, 0); z = np.clip(b, 0, d) + np.sign(b - d / 2) * np.where(oz > 0, 0.008 + wave * r * 0.5 + 0.01, 0); return p[0] + x - w / 2, y + thick + fold * 0.7 * (wave + 0.3) * (o == 0) - o, p[1] - (z - d / 2) * -1
    sheet(lambda u, v: (lambda q: q)(f(v, u)), n, n, mat, dye, thick, crease=80, col=col)
def leaf(p, r, L=0.06, w=0.02, dye='#4a5a30', curl=0.3, mat='plain'):
    with at(p, r): sheet(lambda u, v: ((v - 0.5) * w * np.sin(PI * np.clip(u * 0.94 + 0.04, 0, 1)) ** 0.8, u * L * np.cos(curl * u), u * L * np.sin(curl * u) + abs(v - 0.5) * w * 0.5), 5, 2, mat, dye, 0.0008, var=0.25)
def star(p, r, size=0.03, n=5, mat=BRASS, dye=BRASSC, thick=0.005): plate([(math.sin(i * PI / n) * size * (1 if i % 2 == 0 else 0.42), math.cos(i * PI / n) * size * (1 if i % 2 == 0 else 0.42)) for i in range(2 * n)], thick, p, r, mat, dye, b=0.0015)
def pane(w, h, p, r=(0, 0, 0), dye='#cfe0dc'):
    """A flat pane of old glass."""
    k = rnd(0, 50)
    with at(p, r): sheet(lambda u, v: ((u - 0.5) * w, (v - 0.5) * h, 0.0025 * fbm(np.stack([u * 3, v * 3, 0 * u + k], 1))), 6, 6, 'glass', dye, one=True, var=0.02)
def ore(p, size=0.1, dye='#54504a', mat='rock'):
    ball((size, size * 0.8, size * 0.9), p, (rnd(0, 6), rnd(0, 6), 0), mat, dye, n=14, lump=0.7, freq=3.2)
