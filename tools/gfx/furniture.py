"""Furniture and fixtures: counter, crates, barrels, racks, beds, lamps, the notice board, herbs, forge, anvil and workbench.
public/gfx/models/furniture.glb. Run with `python tools/gfx/furniture.py [start of a node name…]`; shelves are in furniture_stands.py, things the shop buys in furniture_bought.py."""
from furniture_parts import *

def fielded(w, h, p, r=(0, 0, 0), dye=OAK, mat='oak', thick=0.02):
    """A raised panel: a sunk edge and a field that stands out."""
    with at(p, r):
        board((w, h, thick * 0.5), (0, 0, -thick * 0.4), mat=mat, dye=dye, b=0.002, warp=0.001)
        board((w - 0.07, h - 0.07, thick), (0, 0, 0), mat=mat, dye=dye, b=0.016, warp=0.001, light=0.5)
def written(place, lines, words, wide, dye='#2a1c12', head=True, height=0.0045):
    """Handwriting on a page. place(u, v) gives points on it, u along the line and v down the page."""
    if low(): lines, words = lines // 2, 2
    for i in range(lines):
        v = 0.12 + 0.8 * i / max(1, lines - 1); u = 0.09 + rnd(0, 0.02); end = 0.9 if i % 5 != 4 else rnd(0.35, 0.7)
        while u < end:
            l = min(rnd(0.05, 0.17) * 6 / words, end - u + 0.01); red = head and i == 0; h = height * (1.6 if red else 1); a, b = u, u + l
            sheet(lambda s, t: place(a + (b - a) * s, v + (t - 0.5 + 0.35 * np.sin(s * 9 + a * 60)) * h / wide), 5, 1, 'plain', '#6b2018' if red else dye, 0, var=0.3); u += l + rnd(0.012, 0.022)
def knob(p, r=(0, 0, 0), s=0.018): lathe([(s * 0.5, 0), (s * 0.45, s * 0.6), (s * 0.9, s), (s, s * 1.35), (s * 0.7, s * 1.75), (0, s * 1.85)], p, (r[0] + PI / 2, r[1], r[2]), BRASS, BRASSC, n=16, soft=2)

def balance():
    """Scales: a turned post on a walnut foot, a beam with pans on chains."""
    board((0.2, 0.028, 0.34), (0, 0.014, 0), mat='walnut', dye='#4c3222', b=0.009); board((0.15, 0.014, 0.29), (0, 0.035, 0), mat='walnut', dye='#5b3d29', b=0.005)
    lathe([(0.03, 0.042), (0.034, 0.05), (0.016, 0.062), (0.011, 0.085), (0.02, 0.105), (0.024, 0.118), (0.013, 0.135), (0.0085, 0.17), (0.0075, 0.28), (0.0115, 0.292), (0.008, 0.305), (0.013, 0.32), (0.016, 0.332), (0.012, 0.345), (0.005, 0.355), (0.0075, 0.365), (0, 0.374)], mat=BRASS, dye=BRASSC, n=26, soft=3)
    tilt = 0.09
    with at((0, 0.335, 0), (tilt, 0, 0)):
        tube([(0, -0.012, -0.2), (0, 0.004, -0.13), (0, 0.007, -0.04), (0, 0.007, 0.04), (0, 0.004, 0.13), (0, -0.012, 0.2)], [0.0035, 0.005, 0.0075, 0.0075, 0.005, 0.0035], BRASS, BRASSC, n=10); plate([(-0.003, 0), (0.003, 0), (0, -0.09)], 0.003, (0.013, 0, 0), (0, PI / 2, 0), 'steel polish=0.5', '#8d949a')
        for s in (-1, 1): hoop(0.007, 0.002, (0, -0.017, s * 0.2), (0, 0, PI / 2), BRASS, BRASSC, n=6, around=14)
    for s in (-1, 1):
        y0 = 0.335 - 0.022 - s * math.sin(tilt) * 0.2 ; bot = y0 - 0.19; z = s * 0.2
        for k in range(3):
            a = k * 2.094 + 0.5; e = (math.cos(a) * 0.066, bot + 0.018, z + math.sin(a) * 0.066)
            if low(): tube([(0, y0, z), e], 0.0014, BRASS, BRASSC, n=4, soft=0); continue
            for i in range(22):  # chain
                t = (i + 0.5) / 22; c = [e[0] * t, y0 + (e[1] - y0) * t, z + (e[2] - z) * t]; hoop(0.0042, 0.0011, c, (PI / 2, a, 0) if i % 2 else (0.35, 0, PI / 2), BRASS, BRASSC, n=4, around=8)
        lathe([(0, 0), (0.03, 0.001), (0.055, 0.007), (0.071, 0.019), (0.0735, 0.0195), (0.0725, 0.0225), (0.069, 0.021), (0.053, 0.0095), (0.03, 0.004), (0, 0.003)], (0, bot, z), mat=BRASS, dye='#b0884a', n=36, soft=2)
        if s > 0:
            for i, (dx, dz) in enumerate(((0.012, 0.01), (-0.018, 0.004), (0.0, -0.02), (0.003, 0.001))): coin((dx, bot + 0.006 + (0.005 if i == 3 else 0), z + dz), (rnd(-0.1, 0.1), 0, rnd(-0.1, 0.1)), 0.019)
        else: lathe([(0.017, 0), (0.019, 0.003), (0.018, 0.026), (0.009, 0.031), (0.006, 0.036), (0.0095, 0.043), (0, 0.047)], (0, bot + 0.004, z), mat=BRASS, dye='#8c6a33', n=18)
    for i in range(4): s = 0.016 - i * 0.0026; lathe([(s, 0), (s * 1.08, 0.003), (s, s * 1.5), (s * 0.5, s * 1.75), (s * 0.35, s * 2), (s * 0.55, s * 2.4), (0, s * 2.6)], (0.14, 0.0, -0.09 + i * 0.043), mat=BRASS, dye='#8c6a33', n=16)
def ledger():
    """Open on its sloping desk, read from the +x side; written over with accounts."""
    with at((0, 0, 0), (0, PI / 2, 0)):  # from here on, x runs along the counter and the reader stands at +z
        for s in (-1, 1): plate([(-0.17, 0), (0.17, 0), (0.17, 0.018), (-0.17, 0.066)], 0.016, (s * 0.2, 0, 0), (0, -PI / 2, 0), 'walnut', '#4a3121', b=0.003)
        with at((0, 0.042, 0), (0.14, 0, 0)):
            board((0.47, 0.012, 0.36), (0, 0.004, 0), mat='walnut', dye='#56392a', b=0.004); board((0.44, 0.016, 0.012), (0, 0.016, 0.172), mat='walnut', dye='#56392a', b=0.004)
            for s in (-1, 1): board((0.218, 0.005, 0.312), (s * 0.111, 0.0135, 0), mat='leather', dye='#4c1d1a', b=0.0015, light=0.9)
            def page(s):
                f = lambda u: 0.018 + 0.03 * np.sin(np.clip(u, 0, 1) ** 0.55 * PI) ** 1.0 * (1 - 0.35 * u) * (1.0 if s < 0 else 0.8)
                return lambda u, v: (s * (0.003 + 0.203 * u), f(u) + 0.0015 * np.sin(v * 5 + u * 3), -0.146 + 0.292 * v)
            for s in (-1, 1):
                g = page(s)
                for k in range(1 if low() else 6):  # a block of leaves, each a little short of the last
                    sheet(lambda u, v: (lambda q: (q[0] * (1 + 0.012 * k), (q[1] - 0.014) * (1 - k * 0.15) + 0.0145, q[2]))(g(u, 1 - v) if s > 0 else g(u, v)), 14, 4, 'paper', '#c9b88f' if k == 0 else '#a59068', one=True, col=lambda u, v: 1 - 0.35 * np.exp(-u * 14) - 0.12 * (v < 0.02))
                up = lambda u, v, g=g: (lambda q: (q[0], q[1] + 0.0009, q[2]))(g(u, v))
                written((lambda u, v: up(u, v)) if s > 0 else (lambda u, v: up(1 - u, v)), 15, 7, 0.292)
                for c in (0.72, 0.84): a = c if s > 0 else 1 - c; sheet(lambda u, v: up(a + (u - 0.5) * 0.004, 0.07 + v * 0.88), 1, 12, 'plain', '#7a3a2c', thick=0.0002)
            tube([(0.03, 0.046, -0.15), (0.032, 0.047, 0), (0.028, 0.044, 0.15), (0.03, 0.012, 0.185), (0.036, -0.02, 0.2)], 0.0045, 'velvet', '#6b1f22', n=6, squash=(1, 0.2))
def quill(L=0.24, dye='#cfc6b0'):
    """Point at 0, leaning along +y."""
    tube([(0, 0, 0), (0.001, L * 0.3, 0), (0.008, L * 0.7, 0), (0.024, L, 0)], [0.0008, 0.0022, 0.0016, 0.0006], 'bone', '#cfc09a', n=6)
    for s in (-1, 1): sheet(lambda u, v: (0.001 + 0.023 * ((u * 0.72 + 0.28) ** 2.4) + s * v * 0.021 * np.sin(PI * np.clip(u * 0.96 + 0.05, 0, 1)) ** 0.5 * (0.9 + 0.1 * np.sin(u * 60)), L * (0.28 + 0.72 * u) + v * 0.016 * (1 - u), 0.004 * v * np.sin(u * 7)), 26, 4, 'fur', dye, 0.0006, crease=80)

def counter():
    B, F, T, P = '#5a4129', '#46321f', '#6f5438', '#523a25'
    ends = (-1.545, -0.775, 0.0, 0.775, 1.545)
    board((0.66, 0.8, 3.02), (0, 0.5, 0), dye='#2e2115', b=0.004, aged=0)
    for z in ends:
        for x in (-0.352, 0.352): board((0.076, 0.86, 0.085), (x, 0.5, z), dye=F, b=0.007, chips=1.0)
    for z in ends[1:-1]: column_(-0.386, z, 0.17, 0.9)
    for s in (-1, 1): board((0.76, 0.86, 0.04), (0, 0.5, s * 1.57), dye=F, b=0.006) ; fielded(0.56, 0.58, (0, 0.52, s * 1.585), (0, 0 if s > 0 else PI, 0), B)
    for x in (-0.352, 0.352):
        for y, h in ((0.88, 0.1), (0.17, 0.12)): board((0.07, h, 3.1), (x, y, 0), dye=F, b=0.007)
    for i in range(4):
        z = (ends[i] + ends[i + 1]) / 2
        # Customers see panels; behind are drawers and little doors.
        fielded(0.66, 0.6, (-0.368, 0.525, z), (0, -PI / 2, 0), P)
        with at((0.366, 0, z), (0, PI / 2, 0)):
            board((0.66, 0.15, 0.022), (0, 0.74, 0.004), dye=B, b=0.006); knob((0, 0.74, 0.015))
            if i in (1, 2): board((0.66, 0.4, 0.004), (0, 0.44, -0.02), dye='#1a120b', aged=0); [board((0.66, 0.022, 0.03), (0, y, 0.0), dye=T) for y in (0.65, 0.24)]
            if i in (0, 3):
                for s in (-1, 1): fielded(0.32, 0.38, (s * 0.165, 0.44, 0.0), dye=B); knob((s * 0.03, 0.46, 0.012), s=0.012); [strap(s * 0.32, s * 0.2, y, 0.01, 0.022, 0.003, 2) for y in (0.32, 0.56)]
            else:
                x = -0.31
                while x < 0.28: w = rnd(0.025, 0.045); board((rnd(0.05, 0.08), rnd(0.2, 0.3), w), (x + w / 2, 0.38, -0.004), (0, PI / 2, rnd(-0.02, 0.02)), mat='leather', dye=pick('#4f2a20', '#2d3a30', '#54402a', '#33283c'), b=0.006, light=0.8); x += w + 0.004
    board((0.8, 0.1, 3.18), (0, 0.055, 0), dye='#35261a', b=0.014, chips=1.4, dirt=0.6); board((0.78, 0.03, 3.16), (0, 0.118, 0), dye=F, b=0.012)
    for w, h, y in ((0.79, 0.03, 0.935), (0.84, 0.028, 0.961)): board((w, h, 3.1 + w * 0.12), (0, y, 0), dye=F, b=0.012)
    # The top: three wide boards between cross pieces, hollowed and polished by years of elbows.
    zs = 3.32; seam = [(-0.47, -0.17), (-0.166, 0.142), (0.146, 0.47)]
    for k, (a, b) in enumerate(seam):
        with toned(rnd(0.94, 1.08)): board((b - a, 0.07, zs - 0.3), ((a + b) / 2, 1.01, 0), mat='oak polish=0.45', dye=T, b=0.012, warp=0.0012, chips=1.0, step=0.06, light=0.5, dirt=0.55, var=0.06)
    for s in (-1, 1):
        board((0.945, 0.071, 0.147), (0, 1.01, s * 1.5855), mat='oak polish=0.35', dye='#664b32', b=0.014, chips=1.4, step=0.07); [lathe([(0.011, 0), (0.0105, 0.002), (0, 0.003)], (x, 1.0445, s * 1.55), dye='#3f2b1a', n=10) for x in (-0.32, -0.07, 0.07, 0.3)]
    for x, z, r in ((-0.1, 0.42, 0.045), (0.3, 0.71, 0.03), (-0.28, -0.6, 0.05)):  # rings left by cups and ink
        if not low(): sheet(lambda u, v: (x + np.cos(-u * 2 * PI) * (r + (v - 0.5) * 0.005), 0 * u + 1.0462, z + np.sin(-u * 2 * PI) * (r + (v - 0.5) * 0.005)), 40, 1, 'oak', '#2c1c10', one=True)
    y = 1.046
    with at((0.06, y, -0.9)): balance()
    with at((0.12, y, 0.98)): ledger()
    with at((0.3, y, 0.61)):  # ink, sand and a quill
        board((0.1, 0.014, 0.2), (0, 0.007, 0), mat='walnut', dye='#4a3121', b=0.004)
        lathe([(0.0, 0), (0.026, 0), (0.031, 0.006), (0.031, 0.026), (0.022, 0.038), (0.0125, 0.042), (0.0125, 0.05), (0.017, 0.054), (0.016, 0.057), (0.0095, 0.055), (0.009, 0.045), (0, 0.044)], (0, 0.014, 0.05), mat='ceramic wet=0.7', dye='#23303a', n=26, soft=2, crease=50); lathe([(0, 0), (0.0088, 0)], (0, 0.064, 0.05), mat='plain wet=1', dye='#07070a', n=14)
        lathe([(0.0, 0), (0.02, 0), (0.024, 0.02), (0.019, 0.04), (0.023, 0.05), (0.02, 0.052), (0, 0.047)], (0, 0.014, -0.05), mat=BRASS, dye=BRASSC, n=24, soft=2)
        with at((0.002, 0.052, 0.052), (0.32, 0.5, -0.42)): quill()
    for x, z, n in ((0.25, -0.47, 6), (0.185, -0.41, 3), (0.3, -0.385, 2)):
        for i in range(n): coin((x + rnd(-0.002, 0.002), y + 0.0024 + i * 0.0046, z + rnd(-0.002, 0.002)), (0, rnd(0, 6), 0), 0.0215)
    for x, z in ((0.13, -0.47), (0.21, -0.345), (0.34, -0.46), (0.235, -0.55)): coin((x, y + 0.0025, z), (0, rnd(0, 6), 0), 0.0215, mat=pick('gold polish=0.5', 'silver polish=0.5'), dye=pick('#c08a30', '#a9a296'))
    # A purse, half open.
    with at((0.33, y, -0.62), (0, 0.6, 0)): sack((0, 0, 0), 0.046, 0.3, '#5a3a22', True)
    candle((0.24, y, -1.36), 0.12, 0.017); candle((0.3, y, 0.36), 0.075, 0.019)
    # Slips on a spike.
    with at((0.34, y, 0.21)):
        lathe([(0.03, 0), (0.032, 0.006), (0.02, 0.012), (0, 0.014)], mat=IRON, dye=IRONC, n=18); tube([(0, 0.01, 0), (0, 0.13, 0)], 0.0014, IRON, IRONC, n=5, soft=0)
        for i in range(6): _slip(i)
def _slip(i):
    k, t = rnd(0.2, 1), rnd(0, 3)
    with at((0, 0.018 + i * 0.007, 0), (0, t, 0)): sheet(lambda u, v: ((u - 0.5) * 0.09, 0.012 * (2 * u - 1) ** 2 * k, (0.5 - v) * 0.055), 6, 3, 'paper', pick('#c4b288', '#a8946a', '#d0c09a'), 0.0006)
def column_(x, z, a, b):
    """A flat fluted strip between panels."""
    board((0.022, b - a, 0.07), (x, (a + b) / 2, z), dye='#5a4129', b=0.006)
    for k in (-1, 0, 1): board((0.008, (b - a) * 0.78, 0.01), (x - 0.0115, (a + b) / 2, z + k * 0.018), dye='#694d33', b=0.0035, aged=0)
    for y in (a + 0.04, b - 0.04): board((0.032, 0.04, 0.08), (x, y, z), dye='#5a4129', b=0.007)

def crate():
    B, F, T = '#6d5338', '#4d3925', '#7c6042'
    for i in range(4): board((0.55, 0.02, 0.13), (0, 0.045, -0.2025 + i * 0.135), dye=F, warp=0.002)
    for z in (-0.18, 0.18): board((0.58, 0.035, 0.05), (0, 0.0175, z), dye=F)
    for x in (-1, 1):
        for z in (-1, 1): board((0.045, 0.37, 0.045), (x * 0.255, 0.215, z * 0.255), dye=F, b=0.006)
    for k in range(4):
        with at((0, 0, 0), (0, k * PI / 2, 0)):
            for i in range(3):
                w = 0.6 if k % 2 == 0 else 0.556; board((w, 0.105, 0.018), (rnd(-0.004, 0.004), 0.095 + i * 0.122, 0.287), (0, 0, rnd(-0.006, 0.006)), dye=pick(B, T, B), warp=0.004, chips=1.8, light=0.5)
                for x in (-1, 1): [nail((x * (0.255 + rnd(-0.008, 0.008)), 0.095 + i * 0.122 + s * 0.028, 0.296), size=0.007) for s in (-1, 1)]
            if k % 2: rope([(-0.09, 0.345, 0.29), (-0.085, 0.33, 0.315), (0, 0.29, 0.335), (0.085, 0.33, 0.315), (0.09, 0.345, 0.29)], 0.009)
    straw_bed(0.54, 0.54, 0.05, 0.18, 130)

def staves(R=0.3, H=0.77, n=17, dye='#5c432c', hoops=((0.055, 0.022), (0.2, 0.026), (0.565, 0.026), (0.712, 0.022)), belly=1.16, lid=0.035, bung=True, open_=False):
    """A barrel as a cooper makes it."""
    r0 = R / belly; per = 5 if not low() else 1; m = n * per; tones = [rnd(0.78, 1.2) for _ in range(n)]; prof = lambda t: r0 + (R - r0) * (1 - (2 * t - 1) ** 2)
    ys = np.linspace(0, 1, 15 if not low() else 5); V, C = [], []
    for t in ys:
        for i in range(m): a = i / m * 2 * PI; groove = 0.007 if (i % per == 0 and not low()) else 0; r = prof(t) - groove; V.append((math.cos(a) * r, t * H, math.sin(a) * r)); C.append(tones[i // per] * (0.42 if groove else 1))
    V = np.array(V); k = len(ys); j, i = np.meshgrid(np.arange(k - 1), np.arange(m), indexing='ij'); j, i = j.ravel(), i.ravel(); e = (i + 1) % m; F = np.stack([j * m + i, (j + 1) * m + i, (j + 1) * m + e, j * m + e], 1); a = np.arctan2(V[:, 2], V[:, 0]); C = np.array(C) * (1 - 0.3 * np.clip(fbm(np.stack([a * 14, V[:, 1] * 2.2, 0 * a], 1)), 0, 1) - 0.25 * np.clip(fbm(V * 5), 0, 1))
    uv = np.stack([np.stack([i / m * 2, ys[j] * H], 1), np.stack([i / m * 2, ys[j + 1] * H], 1), np.stack([(i + 1) / m * 2, ys[j + 1] * H], 1), np.stack([(i + 1) / m * 2, ys[j] * H], 1)], 1); emit(V, F, 'oak', dye, uv=uv, col=C, crease=50, var=0)
    # The rims, cut thin, and the ends set in.
    for y0, s in ((H, -1), (0, 1)): lathe([(r0, y0), (r0 - 0.012, y0 + s * 0.002), (r0 - 0.02, y0 + s * (0.2 if open_ and s < 0 else lid))][::1 if s < 0 else -1], mat='oak', dye='#6e5238', n=m if not low() else 14, crease=30)
    if not open_:
        y = H - lid; w = (r0 - 0.018) * 2; cuts = np.linspace(-w / 2, w / 2, 6)
        for q in range(5):
            a, b = cuts[q] + 0.0012, cuts[q + 1] - 0.0012; N = 5 if not low() else 2; zs = [math.sqrt(max(1e-6, (w / 2) ** 2 - x ** 2)) for x in np.linspace(a, b, N)]; xs = np.linspace(a, b, N)
            plate([(x, -z) for x, z in zip(xs, zs)] + [(x, z) for x, z in zip(xs[::-1], zs[::-1])], 0.016, (0, y, 0), (-PI / 2, 0, 0), 'oak', '#5f452d', b=0.003, var=0.16)
    for y, w in hoops:
        t0, t1 = (y - w) / H, (y + w) / H; lathe([(prof(max(t0, 0)) + 0.001, max(0, y - w)), (prof(max(t0, 0)) + 0.0045, max(0, y - w)), (prof(min(t1, 1)) + 0.0045, min(H, y + w)), (prof(min(t1, 1)) + 0.001, min(H, y + w))], mat=IRON, dye='#565455', n=48, crease=30, light=0.3); q = y * 9; rr = prof(y / H) + 0.0045; [rivet((math.cos(q + d) * rr, y + z, math.sin(q + d) * rr), (0, PI / 2 - q - d, 0), 0.0075) for d, z in ((0, 0.008), (0.06, -0.008))]
    if bung: lathe([(0.022, 0), (0.02, 0.014), (0.014, 0.018), (0, 0.018)], (0, H * 0.5, R - 0.004), (PI / 2, 0, 0), dye='#86684a', n=14)
def barrel(): staves(0.303)

def closed_box(w, h, d, p, turn=0.0, dye='#6d5338', bands=False):
    with at(p, (0, turn, 0)):
        n = max(2, round(h / 0.11))
        for s in (0, 1, 2, 3):
            with at((0, 0, 0), (0, s * PI / 2, 0)):
                L, D = (w, d) if s % 2 == 0 else (d - 0.03, w)
                for i in range(n): board((L, h / n - 0.003, 0.014), (0, h * (i + 0.5) / n, D / 2 - 0.007), dye=dye, warp=0.002, var=0.16, aged=0, step=0.3)
                if s % 2 == 0: [board((0.04, h, 0.012), (x * (L / 2 - 0.05), h / 2, D / 2 + 0.006), dye='#4d3925', aged=0, step=0.3) for x in (-1, 1)]
        m = max(2, round(d / 0.12)); [board((w + 0.012, 0.016, d / m - 0.003), (0, h + 0.008, -d / 2 + d * (i + 0.5) / m), dye=dye, warp=0.002, var=0.16, aged=0, step=0.3) for i in range(m)]
        for x in (-1, 1): board((0.04, 0.012, d), (x * (w / 2 - 0.05), h + 0.021, 0), dye='#4d3925', aged=0, step=0.3)
def bolt(p, L=0.55, r=0.055, dye='#4a5a58', turn=0.0):
    """Cloth rolled on a stick."""
    with at(p, (0, turn, PI / 2)):
        t = np.linspace(0, 1, 40 if not low() else 12); a = t * 2 * PI
        def f(u, v): k = v * 5 * PI; rr = r * (0.35 + 0.65 * v); return np.cos(k) * rr, (u - 0.5) * L, np.sin(k) * rr
        sheet(f, 2, 60, 'wool', dye, 0.002, crease=80); lathe([(0, -L * 0.54), (0.012, -L * 0.54), (0.012, L * 0.54), (0, L * 0.54)], dye='#8a6f4e', n=10)
def folded(p, w=0.36, d=0.3, n=3, dyes=('#6a3a32', '#5a6050', '#8a7a5c')):
    y = 0
    for i in range(n):
        h = rnd(0.035, 0.05); board((w * rnd(0.94, 1.02), h, d * rnd(0.94, 1.02)), (p[0] + rnd(-0.01, 0.01), p[1] + y + h / 2, p[2]), (0, rnd(-0.05, 0.05), 0), mat='wool', dye=dyes[i % len(dyes)], b=0.016, warp=0.012, chips=0, step=0.05, light=0.1); y += h
def shelving(ys, high, stock):
    F, B = '#4c3826', '#5f4731'
    for x in (-1.95, 0, 1.95):
        for z in (-0.335, 0.335): board((0.085, high, 0.085), (x, high / 2, z), dye=F, b=0.012, warp=0.008, chips=1.4)
        for y in ys: board((0.05, 0.07, 0.64), (x + (0.0 if x else 0), y - 0.062, 0), dye=F)
        for y in ys:
            for s in (-1, 1): lathe([(0.011, 0), (0.01, 0.008), (0, 0.011)], (x, y - 0.06, s * 0.378), (s * PI / 2, 0, 0), dye='#80623f', n=8)
    for y in ys:
        for i in range(4): board((4, 0.032, 0.187), (0, y - 0.016 + 0.025, -0.2865 + i * 0.191), dye=B, warp=0.004, var=0.18, chips=1.2)
        for z in (-0.35, 0.35): board((3.9, 0.06, 0.03), (0, y - 0.04, z), dye=F)
    if high > 1.5: beam((-1.95, 0.4, -0.36), (0, 2.2, -0.36), 0.05, 0.02, dye=F); beam((1.95, 0.4, -0.36), (0, 2.2, -0.36), 0.05, 0.02, dye=F)
    stock([y + 0.025 for y in ys])
def rack():
    def stock(y):
        a, b, c, d = y
        closed_box(0.5, 0.36, 0.52, (-1.55, a, 0.02), 0.06); closed_box(0.4, 0.28, 0.46, (-0.98, a, 0), -0.1, '#5c4a38'); sack((-0.5, a, 0.02), 0.16, 0.3); sack((-0.24, a, -0.06), 0.13, 1.3, '#6f6147')
        with at((0.42, a + 0.21, 0.02), (PI / 2, 0, 0)): _keg()
        [board((0.08, 0.05, 0.5), (0.42 + s * 0.15, a + 0.025, 0.02), dye='#3b2919') for s in (-1, 1)]
        closed_box(0.62, 0.42, 0.54, (1.38, a, 0.01), 0.04, '#654d36')
        closed_box(0.42, 0.26, 0.44, (-1.6, b, 0.03), -0.05); closed_box(0.34, 0.2, 0.36, (-1.58, b + 0.29, 0.0), 0.2, '#5c4a38'); basket((-1.12, b, 0.04), 0.18, 0.18); sack((-0.72, b, 0), 0.15, 0.8); folded((-0.3, b, 0.03), 0.38, 0.4, 5)
        for i in range(5): jar((0.25 + i * 0.145, b, 0.12 + rnd(-0.03, 0.03)), rnd(0.16, 0.23), rnd(0.052, 0.064), pick('#75654f', '#5a6560', '#8a7a60', '#6a4a38'), pick('cloth', 'cloth', 'wood'))
        for i in range(4): jar((0.3 + i * 0.16, b, -0.14), rnd(0.2, 0.3), 0.065, pick('#75654f', '#5a6560', '#6a4a38'), 'cloth')
        closed_box(0.55, 0.34, 0.5, (1.5, b, 0), 0.03)
        coil((-1.65, c, 0.05), 0.15, 0.014, 6); basket((-1.2, c, 0.02), 0.2, 0.15); sack((-0.72, c, 0.0), 0.16, 2.2, '#7a694a'); sack((-0.36, c, 0.03), 0.14, 0.2)
        for i, (x, yy, q) in enumerate(((0.62, 0.058, '#4a5a58'), (0.62, 0.058, '#6a3a32'), (0.62, 0.155, '#75684a'))): bolt((x, c + yy, (-0.12, 0.06, -0.03)[i]), 0.6, 0.056, q, rnd(-0.03, 0.03))
        books(1.15, c, 0.05, 7, 0.24, 0.17); sack((1.68, c, 0.02), 0.15, 1.0, '#6f6147')
        closed_box(0.6, 0.3, 0.5, (-1.35, d, 0), 0.08); basket((-0.6, d, 0.02), 0.2, 0.2, handle=False); closed_box(0.45, 0.24, 0.46, (1.3, d, 0), -0.12, '#5c4a38'); folded((0.4, d, 0), 0.42, 0.4, 3, ('#75684a', '#4a5a58', '#6a3a32'))
    shelving((0.3, 0.98, 1.66, 2.3), 2.36, stock)
def _keg():
    with at((0, -0.27, 0)): staves(0.2, 0.54, 13, '#5c432c', ((0.045, 0.016), (0.16, 0.018), (0.38, 0.018), (0.495, 0.016)), bung=False)
def low_rack():
    def stock(y):
        a, b = y
        closed_box(0.5, 0.36, 0.52, (-1.4, a, 0.02), 0.06); closed_box(0.55, 0.4, 0.52, (0.6, a, 0), -0.06, '#5c4a38'); coil((1.4, a, 0.05), 0.15, 0.014, 4)
        closed_box(0.4, 0.28, 0.46, (-1.1, b, 0.02), 0.1); sack((1.3, b, 0), 0.17, 0.5); basket((0.4, b, 0.05), 0.18, 0.16)
    shelving((0.3, 0.98), 1.04, stock)

def bed():
    """A straw mattress on the floor, with a blanket and a pillow. The head is at -x."""
    straw_bed(0.82, 0.66, 0.0, 0.035, 90)
    def soft(V): k = np.clip(1 - np.abs(V[:, 0] / 0.375) ** 6, 0, 1) * np.clip(1 - np.abs(V[:, 2] / 0.3) ** 6, 0, 1); V[:, 1] += np.where(V[:, 1] > 0, 0.03 * k + 0.018 * fbm(V * 9), 0); return V
    board((0.75, 0.11, 0.6), (0, 0.075, 0), mat='linen', dye='#8a7a5a', b=0.03, step=0.035, bend=soft, chips=0, light=0.1, dirt=0.5)
    cloth_flat(0.5, 0.62, 0.168, 0.095, (0.125, 0), '#4d4260', sides=(0, 1, 1, 1), fold=0.02); board((0.07, 0.022, 0.62), (-0.12, 0.185, 0), mat='wool', dye='#675a78', b=0.01, warp=0.008, chips=0, step=0.05)
    pillow((-0.27, 0.175, 0))
def pillow(p, w=0.17, d=0.36, h=0.055, dye='#a89c80', turn=0.0):
    def puff(V): a, b = np.clip(np.abs(V[:, 0]) / (w / 2), 0, 1), np.clip(np.abs(V[:, 2]) / (d / 2), 0, 1); V[:, 1] *= (1 - a ** 3.5) ** 0.6 * (1 - b ** 4) ** 0.6 + 0.08; V[:, 1] += 0.008 * fbm(V * 14); return V
    board((w, h * 2, d), p, (0, turn, 0.12), mat='linen', dye=dye, b=0.004, step=0.02, bend=puff, chips=0, light=0, dirt=0.3)
def cot():
    """A small framed bed; the head is at -x."""
    F, T = '#4c3524', '#694c33'
    for x, h in ((-0.4, 0.56), (0.4, 0.36)):
        for z in (-0.3, 0.3): board((0.05, h, 0.05), (x, h / 2, z), dye=F, b=0.008); lathe([(0.02, 0), (0.027, 0.012), (0.022, 0.03), (0, 0.04)], (x, h, z), dye=T, n=14, soft=2)
        pts = [(-0.28, 0.12), (0.28, 0.12), (0.28, h - 0.1), (0.2, h - 0.07), (0.1, h - 0.02), (0, h - 0.005), (-0.1, h - 0.02), (-0.2, h - 0.07), (-0.28, h - 0.1)]; plate(pts, 0.026, (x, 0, 0), (0, PI / 2, 0), 'oak', T, b=0.006)
        star((x + (0.014 if x < 0 else 0.014), h - 0.13, 0), (0, PI / 2, 0), 0.035, 5, 'oak', '#8a6a48', 0.008)
    for z in (-0.305, 0.305): board((0.78, 0.09, 0.028), (0, 0.15, z), dye=T, b=0.007)
    for i in range(6): board((0.09, 0.016, 0.58), (-0.32 + i * 0.128, 0.165, 0), dye=F)
    def soft(V): V[:, 1] += np.where(V[:, 1] > 0, 0.02 * np.clip(1 - np.abs(V[:, 2] / 0.28) ** 4, 0, 1) + 0.008 * fbm(V * 11), 0); return V
    board((0.74, 0.085, 0.56), (0, 0.215, 0), mat='linen', dye='#8f8264', b=0.025, step=0.035, bend=soft, chips=0, light=0.1)
    cloth_flat(0.5, 0.585, 0.283, 0.12, (0.12, 0), '#5a2a28', sides=(0, 0, 1, 1), fold=0.016); board((0.08, 0.024, 0.6), (-0.115, 0.302, 0), mat='wool', dye='#857a5f', b=0.011, warp=0.008, chips=0, step=0.05); pillow((-0.27, 0.3, 0), 0.18, 0.42)

def lantern():
    """Iron and glass, its flame at 0, a ring to hang it by at the top."""
    K = dict(mat=IRON, dye='#38373a'); R = 0.082
    lathe([(0, -0.155), (0.03, -0.155), (0.036, -0.15), (0.1, -0.142), (0.112, -0.136), (0.112, -0.126), (0.098, -0.12), (0, -0.12)], n=32, crease=30, light=0.4, **K)
    for i in range(6):
        a = i * PI / 3; x, z = math.cos(a) * R, math.sin(a) * R; tube([(x, -0.125, z), (x, 0.115, z)], 0.0055, n=8, soft=0, **K); [ball(0.0085, (x, y, z), n=8, **K) for y in (-0.12, 0.112)]
        b = a + PI / 3; q = (math.cos(b) * R, math.sin(b) * R); [tube([(x, y, z), (q[0], y, q[1])], 0.0028, n=6, soft=0, **K) for y in (-0.02,)]
        pane(R * 0.98, 0.235, ((x + q[0]) / 2, -0.005, (z + q[1]) / 2), (0, PI / 2 - (a + b) / 2, 0), '#e8dcc0')
    lathe([(0.1, 0.108), (0.118, 0.112), (0.12, 0.12), (0.108, 0.126), (0.08, 0.15), (0.05, 0.185), (0.036, 0.192), (0.036, 0.2)], n=6 if low() else 36, crease=30, light=0.4, both=True, **K)
    for i in range(6): a = i * PI / 3 + 0.5; tube([(math.cos(a) * 0.11, 0.128, math.sin(a) * 0.11), (math.cos(a) * 0.082, 0.152, math.sin(a) * 0.082), (math.cos(a) * 0.045, 0.194, math.sin(a) * 0.045)], 0.0035, n=6, soft=3, **K)
    for i in range(5): a = i * 2 * PI / 5; tube([(math.cos(a) * 0.03, 0.198, math.sin(a) * 0.03), (math.cos(a) * 0.03, 0.216, math.sin(a) * 0.03)], 0.004, n=5, soft=0, **K)
    lathe([(0.04, 0.214), (0.044, 0.218), (0.034, 0.228), (0.012, 0.24), (0, 0.242)], n=24, soft=2, **K); hoop(0.022, 0.0036, (0, 0.262, 0), (PI / 2, 0, 0), n=7, around=20, **K)
    candle((0, -0.12, 0), 0.05, 0.027, dish=False, lit=False); lathe([(0.03, -0.12), (0.046, -0.119), (0.05, -0.112), (0.046, -0.112)], mat=BRASS, dye=BRASSC, n=20)
def lamppost():
    K = dict(mat='iron polish=0.2', dye='#3c3b3d'); S_ = dict(mat=IRON, dye='#38373a')
    stone((0.36, 0.12, 0.36), (0, 0.05, 0), dye='#6c665c'); lathe([(0.12, 0.1), (0.125, 0.13), (0.1, 0.15), (0.085, 0.2), (0.098, 0.23), (0.07, 0.26), (0.052, 0.34), (0.048, 0.9), (0.056, 0.915), (0.056, 0.945), (0.046, 0.96), (0.04, 2.45), (0.05, 2.465), (0.052, 2.49), (0.038, 2.51), (0.036, 2.66), (0.048, 2.67), (0.03, 2.7), (0.022, 2.74), (0.034, 2.77), (0.014, 2.8), (0, 2.86)], n=28, crease=45, light=0.35, **S_)
    for i in range(8): a = i * PI / 4; tube([(math.cos(a) * 0.05, 0.96, math.sin(a) * 0.05), (math.cos(a) * 0.043, 2.44, math.sin(a) * 0.043)], 0.007, n=5, soft=0, **S_)
    tube([(0.03, 2.6, 0), (0.16, 2.63, 0), (0.3, 2.655, 0), (0.4, 2.66, 0), (0.455, 2.64, 0), (0.46, 2.61, 0), (0.44, 2.6, 0)], [0.017, 0.015, 0.014, 0.013, 0.011, 0.009, 0.007], n=10, **S_); tube([(0.03, 2.38, 0), (0.1, 2.4, 0), (0.17, 2.48, 0), (0.24, 2.6, 0), (0.29, 2.635, 0)], [0.012, 0.011, 0.01, 0.009, 0.008], n=8, **S_)
    t = np.linspace(0, 5.5, 20); tube([(0.13 + 0.045 * math.cos(q) * (1 - q / 7), 2.535 + 0.045 * math.sin(q) * (1 - q / 7), 0) for q in t], 0.006, n=6, soft=0, **S_); tube([(0.4, 2.655, 0), (0.4, 2.52, 0)], 0.007, n=8, soft=0, **S_)

def boarded():
    """A doorway nailed shut; what lies behind is dark."""
    planks(5, 1.24, 2.12, 0.03, (0, 1.06, 0.0), dye='#2c2017', warp=0.006, gap=0.012)
    for y in (0.35, 1.75): board((1.2, 0.14, 0.03), (0, y, 0.025), dye='#3a2a1c')
    for i, (y, a) in enumerate(((0.42, -0.1), (0.98, 0.12), (1.42, -0.06), (1.83, 0.17))):
        with at((rnd(-0.02, 0.02), y, 0.072 + 0.014 * (i % 2)), (0, 0, a)):
            board((1.52, rnd(0.15, 0.2), 0.032), dye=pick('#6a5038', '#5c4632', '#705a40'), warp=0.012, chips=2.2, b=0.008, light=0.5); [nail((s * (0.66 + rnd(-0.03, 0.03)), k, 0.0165), size=0.012) for s in (-1, 1) for k in (-0.045, 0.04)]
    with at((0.0, 1.17, 0.125), (0, 0, -0.03)):  # a warning on a scrap of wood
        board((0.34, 0.2, 0.016), dye='#7d6448', chips=2.5, warp=0.004); nail((0, 0.08, 0.009), size=0.01)
        for s in (-1, 1): beam((-0.06, -0.055 * s, 0.0095), (0.06, 0.055 * s, 0.0095), 0.014, 0.003, mat='plain', dye='#5a1a14', b=0, aged=0)
def notice():
    F, B = '#44301f', '#5d452f'
    planks(9, 1.5, 0.96, 0.03, (0, 1.6, 0), dye=B, warp=0.004, gap=0.003)
    for y, w in ((2.1, 1.7), (1.1, 1.62)): board((w, 0.085, 0.085), (0, y, 0.0), dye=F, b=0.012, chips=1.2)
    for x in (-0.775, 0.775):
        board((0.085, 1.12, 0.08), (x, 1.6, 0), dye=F, b=0.012); lathe([(0.03, 0), (0.034, 0.012), (0.018, 0.026), (0.03, 0.05), (0, 0.074)], (x, 2.14, 0), dye=F, n=16, soft=2)
        [corner(x, y, 0.0425, 0.1, 0.026, -int(math.copysign(1, x)), s) for y, s in ((1.06, 1), (2.14, -1))]
    for s in (-1, 1): board((0.93, 0.022, 0.2), (s * 0.44, 2.235, 0.03), (0, 0, -s * 0.16), dye='#4f3a27', chips=1.6)
    plate([(-0.62, 2.14), (0.62, 2.14), (0, 2.28)], 0.03, (0, 0, 0), mat='oak', dye=B, b=0.004)
    for x, y in ((-0.66, 1.98), (0.69, 1.3), (0.02, 1.2), (-0.3, 1.99), (0.5, 1.98)): nail((x, y, 0.016), size=0.007)
    sheet(lambda u, v: (0.62 + (u - 0.5) * 0.05, 1.27 + (v - 0.5) * 0.05 + 0.01 * u, 0.018 + 0.012 * (1 - v) ** 2), 4, 4, 'paper', '#a08a60', 0.0008)
def paper(i):
    def make():
        x, y, t = -0.48 + (i % 3) * 0.48 + rnd(-0.02, 0.02), 1.82 - (i // 3) * 0.44, ((i * 37) % 7 - 3) * 0.035; w, h = rnd(0.27, 0.32), rnd(0.33, 0.38); curl = [rnd(0.01, 0.045) for _ in range(2)]
        with at((x, y, 0.018), (0, 0, t)):
            def f(u, v): e = 0.0025 * fbm(np.stack([u * 9, v * 9, 0 * u + i], 1)); a, b = np.clip(1 - v * 3.2, 0, 1), np.clip(1 - (1 - u) * 2.2, 0, 1); return (u - 0.5) * w, (v - 0.5) * h - 0.0, 0.004 + curl[0] * a ** 2 * (0.4 + b) + e * 0.8 + curl[1] * np.clip(1 - u * 3.5, 0, 1) ** 2 * a
            sheet(f, 16, 18, 'paper', ('#c2ad7e', '#b39c6c', '#cdbd95', '#bba678')[i % 4], 0.0012, col=lambda u, v: 1 - 0.28 * np.clip(fbm(np.stack([u * 4, v * 4, 0 * u + i * 3], 1)), 0, 1) - 0.25 * (np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v)) < 0.03))
            up = lambda u, v: (lambda q: (q[0], q[1], q[2] + 0.0012))(f(u, 1 - v)); written(up, 9 if i % 2 else 7, 5, h, height=0.008)
            if i % 2 == 0: ball((0.02, 0.02, 0.006), (w * 0.28, -h * 0.34, 0.012), mat='wax wet=0.5', dye='#6e1a18', n=16, lump=0.25)
            lathe([(0.004, 0), (0.012, 0.002), (0.013, 0.006), (0.008, 0.01), (0, 0.011)], (0, h * 0.42, 0.005), (PI / 2, 0, 0), IRON if i % 3 else BRASS, IRONC if i % 3 else BRASSC, n=12)
    return make
def hatch():
    """The trapdoor, lying shut: hinges at -z, a ring near +z. Something has been at its underside."""
    B, F = '#4d3826', '#392818'
    w = 1.3 / 7
    for i in range(7): board((w - 0.004, 0.042, 1.1), (-0.65 + w * (i + 0.5), 0.034, 0), dye=B, warp=0.004, var=0.2, chips=1.6, b=0.007, dirt=0.5)
    for z in (-0.32, 0.32):
        with at((0, 0.056, z), (-PI / 2, 0, 0)): strap(-0.62, 0.62, 0, 0, 0.06, 0.008, studs=9, tip=False)
        board((1.2, 0.03, 0.09), (0, 0.0, z), dye=F, b=0.006)
    for x in (-0.42, 0.42):
        with at((x, 0.055, 0), (-PI / 2, 0, 0)): plate([(-0.04, 0.55), (0.04, 0.55), (0.028, 0.2), (0.05, 0.16), (0, 0.08), (-0.05, 0.16), (-0.028, 0.2)], 0.007, (0, 0, 0.004), mat=IRON, dye='#434244'); [rivet((0, y, 0.009), size=0.011) for y in (0.5, 0.36, 0.17)]
        tube([(x - 0.06, 0.05, -0.548), (x + 0.06, 0.05, -0.548)], 0.016, IRON, '#434244', n=10, soft=0)
    with at((0, 0.056, 0.4)): plate([(math.cos(a) * 0.055, math.sin(a) * 0.055) for a in np.linspace(0, 2 * PI, 9)[:-1]], 0.008, (0, 0.004, 0), (-PI / 2, 0, 0), IRON, '#434244'); tube([(-0.02, 0, 0), (-0.018, 0.028, 0), (0, 0.036, 0), (0.018, 0.028, 0), (0.02, 0, 0)], 0.007, IRON, '#434244', n=8); hoop(0.07, 0.0105, (0, 0.022, 0.062), (0.16, 0, 0), IRON, '#525154', n=10, around=36)
    if not low():
        for x0, z0 in ((-0.25, -0.05), (0.2, 0.1), (0.05, -0.12)):
            for k in range(4): x = x0 + k * 0.035; sheet(lambda u, v: (x + 0.05 * u + (v - 0.5) * 0.009 * np.sin(PI * u), 0 * u + 0.0115, z0 + 0.2 * u), 10, 1, 'oak', '#9a7c58', one=True, var=0.1)
def pit():
    """The shaft under the hatch, 1.3 by 1.1 and dark further down; an iron ladder that something has bent."""
    W, D = 0.65, 0.55
    y = 0.0
    for k in range(5 if not low() else 3):
        h = rnd(0.2, 0.26) if not low() else 0.4; y -= h; dark = (0.95, 0.6, 0.32, 0.16, 0.07)[k] if not low() else (0.9, 0.4, 0.1)[k]
        with toned(dark):
            for side, (L, off) in enumerate(((W, D), (D, W), (W, D), (D, W))):
                with at((0, y + h / 2, 0), (0, side * PI / 2, 0)):
                    x = -L
                    while x < L - 0.02:
                        w = min(rnd(0.22, 0.42), L - x);  w = L - x if L - x - w < 0.12 else w; stone((w - 0.012, h - 0.012, 0.14), (x + w / 2, 0, -off - 0.05 + rnd(-0.01, 0.012)), dye=pick('#4d463c', '#433d35', '#565043'), rough=0.07); x += w
    with toned(0.03): board((W * 2, 0.02, D * 2), (0, -1.5, 0), mat='dirt', aged=0)
    with toned(0.1):
        for s in range(4):
            with at((0, -0.75, 0), (0, s * PI / 2, 0)): board((1.32, 1.5, 0.02), (0, 0, -(D if s % 2 == 0 else W) - 0.14), mat='dirt', aged=0)
    for i in range(4): yy = -0.2 - i * 0.26; b = 0.05 if i == 1 else 0.0; tube([(-W + 0.0, yy, 0.1), (-W + 0.09, yy, 0.1), (-W + 0.1 + b, yy - b, 0.25), (-W + 0.09, yy, 0.42), (-W + 0.0, yy, 0.42)], 0.011, 'rusty', '#3a2f2a' if i < 2 else '#1c1613', n=8)
def rim():
    F = '#3b2b1d'
    for s in (-1, 1): board((1.56, 0.05, 0.12), (0, 0.012, s * 0.605), dye=F, b=0.012, chips=1.6); board((0.12, 0.05, 1.1), (s * 0.705, 0.012, 0), dye=F, b=0.012, chips=1.6); [nail((s * 0.7, 0.037, z), (-PI / 2, 0, 0), 0.012) for z in (-0.5, 0, 0.5)]

def chest():
    B, F = '#54402c', '#3b2a1b'
    for i in range(3): board((0.88, 0.138, 0.53), (0, 0.075 + i * 0.14, 0), dye=B, warp=0.003, var=0.16, b=0.008, chips=1.2)
    board((0.94, 0.05, 0.59), (0, 0.025, 0), dye=F, b=0.012)
    n = 9
    for i in range(n): a = PI * (i + 0.5) / n; board((0.88, 0.02, 0.099), (0, 0.44 + math.sin(a) * 0.262, math.cos(a) * 0.262), (PI / 2 - a, 0, 0), dye=B, var=0.2, b=0.005)
    for s in (-1, 1): plate([(math.cos(a) * 0.262, 0.44 + math.sin(a) * 0.262) for a in np.linspace(0, PI, 18)], 0.02, (s * 0.43, 0, 0), (0, PI / 2, 0), 'oak', B, b=0.004)
    for x in (-0.36, 0, 0.36):
        for z, r in ((0.266, 0), (-0.266, PI)): plate([(-0.03, 0.05), (0.03, 0.05), (0.03, 0.425), (-0.03, 0.425)], 0.006, (x, 0, z + math.copysign(0.002, z)), mat=IRON, dye=IRONC)
        t = np.linspace(0, PI, 26); V = np.concatenate([np.stack([np.full(26, x + d), 0.44 + np.sin(t) * R, np.cos(t) * R], 1) for d, R in ((-0.03, 0.272), (-0.03, 0.279), (0.03, 0.279), (0.03, 0.272))]); F_ = [[k * 26 + i, k * 26 + i + 1, (k + 1) * 26 + i + 1, (k + 1) * 26 + i] for k in range(3) for i in range(25)]; emit(V, np.array(F_)[:, ::-1], IRON, IRONC, crease=30)
        for a in np.linspace(0.2, PI - 0.2, 7): rivet((x, 0.44 + math.sin(a) * 0.279, math.cos(a) * 0.279), (-a, 0, 0), 0.011)
        for y in (0.12, 0.25, 0.37): rivet((x, y, 0.272), size=0.011)
    plate([(-0.06, 0.32), (0.06, 0.32), (0.07, 0.44), (0, 0.475), (-0.07, 0.44)], 0.012, (0, 0, 0.28), mat=BRASS, dye=BRASSC, b=0.003); plate([(-0.006, 0.36), (0.006, 0.36), (0.004, 0.385), (0.01, 0.4), (0, 0.41), (-0.01, 0.4), (-0.004, 0.385)], 0.003, (0, 0, 0.287), mat='plain', dye='#0c0907'); board((0.05, 0.09, 0.014), (0, 0.455, 0.29), mat=IRON, dye=IRONC)
    for s in (-1, 1): tube([(s * 0.445, 0.3, -0.07), (s * 0.475, 0.29, -0.07), (s * 0.5, 0.23, -0.03), (s * 0.5, 0.23, 0.03), (s * 0.475, 0.29, 0.07), (s * 0.445, 0.3, 0.07)], 0.009, IRON, IRONC, n=8)

def drying():
    """Bunches hung on a stick under a beam, tops at 0: leaves, lavender, sage, ears of corn and peppers."""
    tube([(-0.76, -0.075, 0.004), (-0.3, -0.083, -0.006), (0.2, -0.078, 0.006), (0.77, -0.086, 0)], [0.011, 0.013, 0.012, 0.009], 'bark', '#6a5a44', n=8, rough=0.002)
    for x in (-0.62, 0.62): rope([(x, 0.0, 0.0), (x + 0.005, -0.04, 0.012), (x, -0.095, 0.0), (x - 0.005, -0.04, -0.012), (x, 0.0, 0.0)], 0.0035)
    for i, x in enumerate((-0.6, -0.37, -0.13, 0.11, 0.35, 0.59)):
        kind = ('sage', 'lavender', 'corn', 'leaf', 'pepper', 'fern')[i]; top = -0.15 - rnd(0, 0.03)
        tube([(x, -0.08, 0.013), (x + 0.004, -0.115, 0.004), (x, top, 0)], 0.0022, 'straw', '#a08a5c', n=5, soft=2)
        for k in range(3): hoop(0.013 - 0.001 * abs(k - 1), 0.0028, (x, top - 0.004 - k * 0.005, 0), (rnd(-0.1, 0.1), 0, rnd(-0.1, 0.1)), 'straw', '#a08a5c', n=5, around=12)
        n = {'sage': 9, 'lavender': 26, 'corn': 20, 'leaf': 10, 'pepper': 13, 'fern': 9}[kind]
        if low(): n = 5
        for s in range(n):
            a = s * 2.4; out = math.sqrt((s + 0.5) / n); spread = {'sage': 0.085, 'lavender': 0.055, 'corn': 0.07, 'leaf': 0.095, 'pepper': 0.055, 'fern': 0.09}[kind] * out; L = {'sage': 0.24, 'lavender': 0.27, 'corn': 0.3, 'leaf': 0.27, 'pepper': 0.13, 'fern': 0.3}[kind] * rnd(0.8, 1.05); d = np.array([math.cos(a), 0, math.sin(a)]); foot = np.array([x, top, 0]) + d * 0.008; tip = np.array([x, top - L, 0]) + d * spread; mid = (foot + tip) / 2 + d * spread * 0.18
            stem = {'corn': '#a8894a', 'lavender': '#5f6448', 'pepper': '#5a5a34'}.get(kind, '#575a38'); tube([foot + [0, 0.035, 0] + d * 0.006, foot, mid, tip], [0.0016, 0.0016, 0.0013, 0.0009], 'straw', stem, n=4, soft=2, var=0.2)
            if low(): ball((0.02, L * 0.33, 0.012), mid * 0.4 + tip * 0.6, mat='plain', dye={'sage': '#5d6650', 'lavender': '#5a4d6a', 'corn': '#a8894a', 'leaf': '#48552e', 'pepper': '#7a2418', 'fern': '#4c5a34'}[kind], n=6); continue
            along = lambda t: foot * (1 - t) ** 2 + 2 * mid * t * (1 - t) + tip * t * t
            if kind in ('sage', 'leaf', 'fern'):
                m = {'sage': 9, 'leaf': 9, 'fern': 14}[kind]
                for q in range(m):
                    t = 0.18 + 0.82 * q / (m - 1); p = along(t); b = a + (q % 2) * PI + rnd(-0.5, 0.5); size = {'sage': (0.05, 0.02), 'leaf': (0.058, 0.032), 'fern': (0.04 * (1.25 - t * 0.7), 0.011)}[kind]; _hang(p, b, rnd(0.35, 0.9), size[0] * rnd(0.8, 1.2), size[1] * rnd(0.8, 1.2), {'sage': pick('#5f6a56', '#6b7460', '#545f4a'), 'leaf': pick('#44522c', '#525c30', '#6a6236'), 'fern': pick('#4a5a32', '#3f4d2c')}[kind])
            elif kind == 'lavender':
                for q in range(9): p = along(0.6 + 0.4 * q / 8); ball((0.0052, 0.0062, 0.0052), p + np.array([math.cos(q * 2.4), 0, math.sin(q * 2.4)]) * 0.003, mat='plain', dye=pick('#5b4a72', '#6a5a84', '#4c3f60'), n=6, var=0.25)
            elif kind == 'corn':
                for q in range(13): p = along(0.7 + 0.3 * q / 12); b = q * PI + a; ball((0.0042, 0.0085, 0.0036), p + np.array([math.cos(b), 0, math.sin(b)]) * 0.0045, (0.35 * math.sin(b), 0, -0.35 * math.cos(b)), 'straw', pick('#b8955a', '#a8824a', '#c4a468'), n=6)
                [tube([along(0.95), along(1.0) + np.array([rnd(-0.02, 0.02), -0.05, rnd(-0.02, 0.02)])], 0.0005, 'straw', '#c4a468', n=3, soft=0) for _ in range(4)]
            else:
                p = tip; tube([p, p + [0.004, -0.028, 0.003], p + d * 0.01 + [0, -0.062, 0], p + d * 0.02 + [0, -0.088, 0]], [0.0085, 0.0095, 0.006, 0.0006], 'plain wet=0.6', pick('#7a2016', '#8a2c18', '#651a14'), n=10, soft=5); ball((0.008, 0.005, 0.008), p, mat='plain', dye='#4a5228', n=8)
def _hang(p, b, out, L, w, dye):
    """A dry leaf hanging from p, standing off its stem towards b."""
    c, s = math.cos(b), math.sin(b); k = rnd(0.2, 0.9)
    def f(u, v): x = (v - 0.5) * w * np.sin(PI * np.clip(u * 0.94 + 0.04, 0, 1)) ** 0.8; o = u * L * math.sin(out) + np.abs(v - 0.5) * w * 0.7 - 0.25 * k * L * u * u; y = -u * L * math.cos(out) - 0.1 * L * u * u; return p[0] + o * c - x * s, p[1] + y, p[2] + o * s + x * c
    sheet(f, 5, 2, 'plain', dye, 0.0007, var=0.25)

# ---- the workshop
def forge():
    pal = S1, S2, S3 = '#5b544c', '#4d4740', '#686055'
    def wall_(x0, x1, y0, y1, z0, z1, rows, skip=None, size=0.3, soot=0.0):
        """Courses of dressed stone filling a box, its corners shared from course to course."""
        h = (y1 - y0) / rows
        for r in range(rows):
            y = y0 + h * (r + 0.5); x = x0; first = rnd(0.5, 0.8) if r % 2 else 1.0
            while x < x1 - 0.01:
                w = size * rnd(0.75, 1.25) * first; first = 1.0; w = x1 - x if x1 - x - w < size * 0.45 else w
                if not (skip and skip(x + w / 2, y)): 
                    with toned(1 - soot * rnd(0.4, 1)): stone((w - 0.008, h - 0.008, z1 - z0 + rnd(-0.012, 0.012)), (x + w / 2, y, (z0 + z1) / 2), dye=pick(*pal), rough=0.05)
                x += w
    X0, X1 = -0.85, 0.58
    # The hearth: a hollow box with a mouth for ash.
    mouth = lambda x, y: abs(x + 0.13) < 0.3 and y < 0.5
    wall_(X0, X1, 0, 0.72, 0.24, 0.5, 4, mouth)
    board((X1 - X0 - 0.04, 0.7, 0.72), ((X0 + X1) / 2, 0.35, -0.14), mat='rock', dye='#2b2622', aged=0); board((0.66, 0.4, 0.02), (-0.13, 0.2, 0.225), mat='plain', dye='#0d0a08', aged=0)
    for s in (-1, 1): board((0.02, 0.72, 0.72), ((X0 + X1) / 2 + s * (X1 - X0) / 2 - s * 0.012, 0.36, -0.13), mat='rock', dye=S2, aged=0) ; wall_side(s, X0, X1, pal)
    ball((0.3, 0.07, 0.12), (-0.13, 0.02, 0.32), mat='concrete', dye='#5a554e', n=20, lump=0.3); [ore((-0.13 + rnd(-0.22, 0.22), 0.06, 0.36 + rnd(-0.06, 0.06)), rnd(0.02, 0.035), '#2a2624') for _ in range(9)]
    for i in range(5): a = (i - 2) * 0.27; stone((0.15, 0.17, 0.27), (-0.13 + math.sin(a) * 0.52, 0.02 + math.cos(a) * 0.53, 0.375), (0, 0, -a), dye=pick(*pal), rough=0.05)
    # The rim round the fire.
    for x, w in ((-0.66, 0.38), (-0.3, 0.33), (0.05, 0.36), (0.41, 0.34)): stone((w - 0.008, 0.16, 0.2), (x, 0.8, 0.39), dye=pick(*pal), rough=0.06)
    for x in (X0 + 0.09, X1 - 0.09): stone((0.18, 0.17, 0.42), (x, 0.8, 0.08), dye=pick(*pal), rough=0.06); stone((0.18, 0.16, 0.38), (x, 0.8, -0.31), dye=pick(*pal), rough=0.06)
    board((1.15, 0.04, 0.78), (-0.135, 0.81, -0.1), mat='dirt', dye='#1d1815', aged=0)
    if not low(): [ore((-0.135 + rnd(-0.52, 0.52), 0.85 + rnd(0, 0.03), rnd(-0.4, 0.27)), rnd(0.025, 0.05), pick('#1c1a19', '#26221f', '#17130f')) for _ in range(70)]
    # Behind: a fire wall black with soot, cheeks, corbels and the hood.
    with toned(0.42): wall_(X0, X1, 0.88, 1.75, -0.5, -0.38, 5)
    for x in (X0 + 0.1, X1 - 0.1):
        for k in range(3): stone((0.2, 0.27, 0.36), (x, 1.02 + k * 0.27, -0.3), dye=pick(*pal), rough=0.05)
        stone((0.22, 0.14, 0.56), (x, 1.69, -0.2), dye=S3, rough=0.05)
    board((X1 - X0 + 0.12, 0.17, 0.17), ((X0 + X1) / 2, 1.83, 0.03), dye='#33251a', b=0.018, warp=0.008, chips=2, dirt=0.6)
    rows = 9; y = 1.9
    for r in range(rows):  # courses drawing in towards the flue
        t = r / (rows - 1); k = max(0, 1 - t * 1.9); half = 0.36 + 0.36 * k ** 1.2; deep = 0.36 + 0.2 * k; h = 1.5 / rows; cx = (X0 + X1) / 2
        for face in range(3):
            L = half * 2 if face == 0 else deep; x = -L / 2; first = 0.55 if r % 2 else 1
            while x < L / 2 - 0.01:
                w = 0.26 * rnd(0.8, 1.2) * first; first = 1; w = L / 2 - x if L / 2 - x - w < 0.12 else w
                with toned((0.62, 0.8, 0.95, 1, 1, 1, 1, 1, 1)[r]):
                    if face == 0: stone((w - 0.007, h - 0.007, 0.12), (cx + x + w / 2, y + h / 2, -0.5 + deep - 0.06), dye=pick(*pal), rough=0.05)
                    else: stone((0.12, h - 0.007, w - 0.007), (cx + (face * 2 - 3) * (half - 0.06), y + h / 2, -0.5 + deep / 2 + x + w / 2), dye=pick(*pal), rough=0.05)
                x += w
        y += h
    with toned(0.2): board((1.3, 0.02, 0.5), ((X0 + X1) / 2, 1.92, -0.22), mat='rock', aged=0)
    # A rail with tongs, hammer and poker.
    tube([(X0 + 0.05, 1.78, 0.135), (X1 - 0.05, 1.78, 0.135)], 0.009, IRON, IRONC, n=8, soft=0)
    for x in (X0 + 0.1, X1 - 0.1): tube([(x, 1.8, 0.1), (x, 1.78, 0.135)], 0.008, IRON, IRONC, n=6, soft=0)
    with at((-0.62, 1.77, 0.15)): tongs(0.46)
    with at((0.3, 1.76, 0.155)): tube([(0, 0.02, -0.01), (0.012, 0.01, 0), (0, 0, 0.004), (0, -0.1, 0), (0, -0.5, 0), (0.05, -0.54, 0)], [0.006, 0.006, 0.006, 0.006, 0.006, 0.004], IRON, IRONC, n=8)
    with at((-0.45, 1.77, 0.15)): lathe([(0.011, -0.34), (0.014, -0.25), (0.01, -0.12), (0.0115, 0.0)], dye='#7a5c3c', n=10, soft=2); board((0.11, 0.045, 0.045), (0, -0.345, 0), mat=IRON, dye='#5a5a5c', b=0.007)
    # Bellows on a frame beside it, the nozzle through the cheek.
    for z in (-0.2, 0.32): board((0.06, 1.15, 0.06), (0.8, 0.575, z), dye='#46321f', b=0.01)
    for y in (0.4, 1.1): board((0.055, 0.06, 0.56), (0.8, y, 0.06), dye='#46321f', b=0.008)
    board((0.24, 0.05, 0.06), (0.7, 0.4, -0.2), dye='#46321f'); board((0.24, 0.05, 0.06), (0.7, 0.4, 0.32), dye='#46321f')
    bellows((0.72, 0.62, 0.42))
    tube([(0.8, 1.08, 0.35), (0.8, 1.35, 0.4), (0.78, 1.52, 0.43)], [0.013, 0.012, 0.014], 'oak', '#7a5c3c', n=8); rope([(0.8, 1.1, 0.38), (0.77, 0.95, 0.42), (0.73, 0.76, 0.41)], 0.005)
    for x, z, h in ((-0.32, -0.12, 0.2), (-0.13, -0.05, 0.26), (0.08, -0.13, 0.22), (-0.02, 0.05, 0.14), (-0.22, 0.04, 0.15)): flame((x, 0.93, z), h)
def wall_side(s, X0, X1, pal):
    """Stones down one flank of the hearth."""
    x = X0 + 0.06 if s < 0 else X1 - 0.06
    for r in range(4):
        z = -0.5
        while z < 0.23: w = min(rnd(0.22, 0.36), 0.24 - z); w = 0.24 - z if 0.24 - z - w < 0.1 else w; stone((0.12, 0.172, w - 0.008), (x, 0.18 * (r + 0.5), z + w / 2), dye=pick(*pal), rough=0.05); z += w
def tongs(L=0.46):
    for s in (-1, 1): tube([(s * 0.03, 0.0, 0.004 * s), (s * 0.026, -L * 0.5, 0.004 * s), (0, -L * 0.72, 0.004 * s), (-s * 0.028, -L * 0.82, 0.004 * s), (-s * 0.024, -L * 0.94, 0), (-s * 0.004, -L, 0)], [0.006, 0.0065, 0.009, 0.0075, 0.0065, 0.005], IRON, '#525154', n=7)
    ball((0.011, 0.011, 0.014), (0, -L * 0.72, 0), mat=IRON, dye=IRONC, n=10)
def bellows(p):
    """Pear-shaped, half open; the nozzle points to -z."""
    def pear(t): return 0.125 * math.sin(PI * min(1, 0.08 + t * 0.84)) ** 0.7 * (1 - 0.5 * t)
    N = 20 if not low() else 7; ts = np.linspace(0, 1, N); L = 0.52
    with at(p, (-0.12, 0, 0)):
        for y, tilt in ((-0.0, 0.0), (0.02, 0.32)):
            with at((0, y, 0)):
                sh = [(pear(t), -t * L) for t in ts] + [(-pear(t), -t * L) for t in ts[::-1]]
                _pear(sh, tilt)
        # Folded leather between the boards.
        rings = 7; pts = [(pear(t) * 0.97, -t * L) for t in ts] + [(-pear(t) * 0.97, -t * L) for t in ts[::-1]]; q = np.array(pts); m = len(q); V, F = [], []
        for r in range(rings):
            u = r / (rings - 1); k = 1.0 if r % 2 == 0 else 0.88
            for x, z in q: V.append((x * k, 0.008 + u * (0.012 + 0.32 * (L + z)), z * (1 if r % 2 == 0 else 0.985)))
        for r in range(rings - 1):
            for i in range(m): e = (i + 1) % m; F.append((r * m + i, r * m + e, (r + 1) * m + e, (r + 1) * m + i))
        F = np.array(F); V = np.array(V); emit(V, F, 'leather', '#4a2c1a', crease=30, col=np.where(np.arange(len(V)) // m % 2 == 0, 1.15, 0.6)); emit(V, F[:, ::-1], 'leather', '#4a2c1a', crease=30, var=0)
        lathe([(0.03, 0), (0.028, 0.05), (0.018, 0.07), (0.013, 0.2)], (0, 0.012, -L + 0.02), (-PI / 2, 0, 0), BRASS, BRASSC, n=16)
        [tube([(s * 0.02, -0.002, -0.01), (s * 0.024, -0.004, 0.06), (0, -0.004, 0.1)], 0.009, 'oak', '#5c432c', n=8) for s in (-1, 1)]
def _pear(sh, tilt):
    with at((0, 0, -0.52), (-tilt, 0, 0)):
        with at((0, 0, 0.52), (PI / 2, 0, 0)): plate([(x, y) for x, y in sh], 0.018, (0, 0, 0), mat='oak', dye='#65492f', b=0.004); [rivet((x * 0.93, y, -0.009), (PI, 0, 0), 0.007, BRASS, BRASSC) for x, y in sh[1:-1:3]]
def coals():
    """The heart of the fire: these colours are light, not paint."""
    for i in range(46 if not low() else 14):
        x = -0.13 + rnd(-0.42, 0.42); z = -0.06 + rnd(-0.22, 0.24); far = math.hypot((x + 0.13) / 0.46, (z + 0.06) / 0.28); heat = max(0.05, 1.1 - far * rnd(0.7, 1.2)); s = rnd(0.045, 0.08); y = 0.885 + 0.055 * max(0, 1 - far) + rnd(-0.01, 0.02)
        def glow_(V, heat=heat): k = np.clip(heat * (0.75 + 0.9 * fbm(V * 22 + i)) - np.clip(V[:, 1] / s, 0, 1) * 0.22, 0.0, 1.25)[:, None]; return np.clip(np.array([1.5, 0.12, 0.01]) * np.clip(k * 1.7, 0, 1) + np.array([1.6, 0.75, 0.06]) * np.clip(k * 2 - 0.9, 0, 1) + np.array([0.6, 1.0, 0.5]) * np.clip(k * 2.6 - 2.0, 0, 1) + 0.006, 0, 4)
        ball((s, s * 0.8, s * 0.9), (x, y, z), (rnd(0, 6), rnd(0, 6), 0), 'plain', None, n=12, lump=0.75, freq=3.4, col=glow_, var=0)
def anvil():
    # The stump: bark, rings on top, an iron band.
    def lumpy(V): a = np.arctan2(V[:, 2], V[:, 0]); f = 1 + 0.05 * np.cos(3 * a + 1) + 0.035 * np.cos(7 * a) + 0.1 * np.clip(1 - V[:, 1] / 0.1, 0, 1) * np.cos(5 * a + 0.6) ** 2; return V * np.stack([f, 0 * f + 1, f], 1)
    lathe([(0.225, 0), (0.215, 0.05), (0.205, 0.15), (0.2, 0.3), (0.203, 0.44), (0.195, 0.462)], mat='bark', dye='#4c3c2c', n=56, shape=lumpy, rough=0.012, soft=3, crease=80)
    lathe([(0.197, 0.458), (0.188, 0.472), (0.15, 0.474), (0.1, 0.474), (0.05, 0.474), (0, 0.474)], mat='oak', dye='#7a5f42', n=56, shape=lumpy, crease=60, col=lambda x, y, z: 0.78 + 0.3 * abs(math.sin(math.hypot(x * 1.1, z) * 170)))
    lathe([(0.212, 0.36), (0.216, 0.36), (0.216, 0.4), (0.212, 0.4)], mat=IRON, dye='#454345', n=48, shape=lambda V: lumpy(V) * [1.01, 1, 1.01], crease=30); [rivet((math.cos(a) * 0.226, 0.38, math.sin(a) * 0.226), (0, PI / 2 - a, 0), 0.012) for a in np.arange(6) * 1.047 + 0.3]
    M = dict(mat='steel polish=0.1', dye='#454549')
    def waist(V): t = np.clip((V[:, 1] + 0.09) / 0.18, 0, 1); k = 1 - 0.42 * np.sin(PI * np.clip(t * 0.9 + 0.08, 0, 1)) ** 1.2; V[:, 0] *= k; V[:, 2] *= 1 - 0.3 * np.sin(PI * np.clip(t * 0.9 + 0.08, 0, 1)); return V
    board((0.34, 0.185, 0.23), (0.0, 0.565, 0), b=0.014, step=0.03, bend=waist, chips=0.6, **M); board((0.36, 0.035, 0.25), (0, 0.492, 0), b=0.01, **M)
    board((0.43, 0.085, 0.14), (0.045, 0.693, 0), b=0.007, warp=0.001, chips=1.6, step=0.05, **M); board((0.36, 0.024, 0.142), (0.08, 0.745, 0), mat='steel polish=0.75', dye='#7e8388', b=0.005, warp=0.0008, chips=1.2, step=0.03)
    board((0.075, 0.06, 0.12), (-0.135, 0.7, 0), b=0.007, **M); lathe([(0.052, 0), (0.054, 0.03), (0.047, 0.1), (0.032, 0.17), (0.014, 0.225), (0.0, 0.238)], (-0.165, 0.712, 0), (0, 0, PI / 2), 'steel polish=0.6', '#6c7074', n=26, soft=4, shape=lambda V: np.stack([V[:, 0] * 0.92 + np.clip(V[:, 1], 0, 1) ** 2 * 0.55, V[:, 1], V[:, 2]], 1))
    [board((0.02, 0.002, 0.02), (0.215, 0.758, 0.03), mat='plain', dye='#060505', aged=0, b=0)]
    for s in (-1, 1): tube([(s * 0.12, 0.5, 0.125), (s * 0.12, 0.525, 0.128), (s * 0.12, 0.47, 0.145)], 0.007, IRON, IRONC, n=6)
    with at((0.1, 0.758, 0.03), (0, 0.6, 0)):  # a hammer laid down
        board((0.05, 0.046, 0.12), (-0.0, 0.023, 0), mat='steel polish=0.4', dye='#56585b', b=0.009, chips=1); tube([(-0.02, 0.026, 0), (0.12, 0.024, 0), (0.27, 0.018, 0.0)], [0.0105, 0.012, 0.014], 'oak', '#836445', n=10)
    with at((-0.04, 0.762, -0.03), (0, 0.35, 0)):  # and work still warm
        board((0.16, 0.014, 0.022), (0, 0.004, 0), mat='iron', dye='#454345', b=0.004); board((0.08, 0.0145, 0.0225), (-0.05, 0.0045, 0), mat='plain glow=2.2', dye='#a83412', b=0.004, aged=0)
def bench():
    """Its back is at -z. The kettle stands at x 0.55, its brew at height 1.27."""
    B, F = '#5f4730', '#46321f'
    for i, w in enumerate((0.21, 0.27, 0.262)): board((2.4, 0.075, w - 0.004), (0, 0.9225, -0.371 + (0.105, 0.345, 0.611)[i]), dye='#6a5038', b=0.009, warp=0.0025, chips=2, step=0.08, dirt=0.6, var=0.1)
    for x in (-1.1, 1.1):
        for z in (-0.29, 0.29): board((0.095, 0.885, 0.095), (x, 0.4425, z), dye=F, b=0.012, warp=0.005, chips=1.6)
        board((0.05, 0.1, 0.5), (x, 0.82, 0), dye=F); board((0.05, 0.08, 0.5), (x, 0.22, 0), dye=F)
    board((2.1, 0.1, 0.04), (0, 0.825, 0.3), dye=F, b=0.007); board((2.1, 0.1, 0.04), (0, 0.825, -0.3), dye=F)
    for x in (-0.55, 0.15): board((0.44, 0.085, 0.02), (x, 0.826, 0.325), dye=B, b=0.006); tube([(x - 0.05, 0.835, 0.335), (x - 0.045, 0.822, 0.36), (x + 0.045, 0.822, 0.36), (x + 0.05, 0.835, 0.335)], 0.005, IRON, IRONC, n=7)
    for i in range(3): board((2.12, 0.028, 0.18), (0, 0.29, -0.19 + i * 0.19), dye=B, warp=0.004)
    y = 0.304
    closed_box(0.42, 0.26, 0.4, (-0.78, y, 0.0), 0.06); sack((-0.33, y, 0.05), 0.13, 0.4); basket((0.08, y, 0.06), 0.16, 0.16); [jar((0.45 + i * 0.15, y, 0.12 - (i % 2) * 0.1), rnd(0.2, 0.28), 0.062, pick('#75654f', '#5a6560', '#6a4a38')) for i in range(4)]; bolt((0.6, y + 0.05, -0.17), 0.5, 0.045)
    # The shelf over it, on brackets.
    board((2.34, 0.034, 0.24), (0, 1.603, -0.245), dye=B, b=0.008, chips=1.4); board((2.34, 0.07, 0.02), (0, 1.655, -0.358), dye=F)
    for x in (-0.98, 0, 0.98): plate([(0, 0), (0.2, 0), (0.17, -0.035), (0.09, -0.06), (0.045, -0.12), (0.03, -0.22), (0, -0.24)], 0.034, (x, 1.586, -0.37), (0, -PI / 2, 0), 'oak', F, b=0.006)
    y = 1.621; z = -0.24
    for i, (x, h, r, c, f, k) in enumerate(((-0.95, 0.17, 0.05, '#7a2030', 0.7, 'round'), (-0.8, 0.22, 0.04, '#2f7566', 0.8, 'tall'), (-0.68, 0.15, 0.048, '#5d7d3c', 0.55, 'cone'), (-0.2, 0.19, 0.052, '#5a4590', 0.75, 'round'), (-0.06, 0.14, 0.036, '#8f6a20', 0.6, 'tall'), (0.03, 0.16, 0.042, '#7a2030', 0.4, 'cone'))): bottle((x, y, z + (i % 2) * 0.04), h, r, c, f, k)
    jar((-0.52, y, z), 0.19, 0.058, '#75654f'); jar((-0.37, y, z + 0.02), 0.15, 0.05, '#5a6560'); x = books(0.18, y, z, 6, 0.2, 0.14); jar((0.62, y, z), 0.21, 0.06, '#6a4a38'); jar((0.76, y, z + 0.03), 0.14, 0.048, '#8a7a60', 'wood'); coil((0.97, y, z), 0.08, 0.008, 4)
    # Bundles hanging under the shelf.
    for x in (-0.55, -0.42, 0.28):
        if low(): break
        tube([(x, 1.59, -0.2), (x, 1.53, -0.2)], 0.0018, 'straw', '#a08a5c', n=4, soft=0)
        for s in range(9): a = s * 2.4; e = np.array([x + math.cos(a) * 0.03, 1.36 + rnd(0, 0.03), -0.2 + math.sin(a) * 0.03]); tube([(x, 1.535, -0.2), e], 0.001, 'straw', '#5f6448', n=3, soft=0); [_hang(np.array([x, 1.535, -0.2]) * (1 - t) + e * t, a + q * 2, 0.5, 0.035, 0.014, pick('#5f6a56', '#525c30', '#6a6236')) for q, t in enumerate((0.35, 0.55, 0.75, 0.95))]
    y = 0.9605
    # The kettle on its ring of iron feet.
    K = dict(mat='steel', dye='#38383b')
    with at((0.55, 0, 0.02)):
        lathe([(0, 1.0), (0.09, 1.002), (0.17, 1.03), (0.226, 1.09), (0.24, 1.15), (0.228, 1.215), (0.207, 1.255), (0.212, 1.275), (0.232, 1.292), (0.238, 1.302), (0.23, 1.307), (0.212, 1.295), (0.198, 1.262), (0.2, 1.24)], n=48, soft=3, crease=60, rough=0.0015, **K); lathe([(0.2275, 1.2), (0.2325, 1.205), (0.231, 1.215), (0.224, 1.218)], n=48, **K)
        for i in range(3): a = i * 2.094 + 0.5; tube([(math.cos(a) * 0.17, 1.04, math.sin(a) * 0.17), (math.cos(a) * 0.2, 1.0, math.sin(a) * 0.2), (math.cos(a) * 0.19, y, math.sin(a) * 0.19)], [0.022, 0.017, 0.013], n=10, **K)
        for s in (-1, 1): hoop(0.035, 0.007, (s * 0.243, 1.235, 0), (PI / 2, 0, 0), n=8, around=20, **K)
        tube([(0.06, 1.26, 0.04), (0.12, 1.36, 0.08), (0.2, 1.5, 0.13)], [0.011, 0.01, 0.012], 'oak', '#80623f', n=8)
    # A still: burner, flask, arm and receiver.
    with at((-0.42, y, 0.0)):
        for i in range(3): a = i * 2.094 + 0.2; tube([(math.cos(a) * 0.085, 0, math.sin(a) * 0.085), (math.cos(a) * 0.06, 0.11, math.sin(a) * 0.06)], 0.005, IRON, IRONC, n=6, soft=0)
        hoop(0.062, 0.005, (0, 0.11, 0), mat=IRON, dye=IRONC); lathe([(0, 0), (0.03, 0), (0.036, 0.01), (0.03, 0.03), (0.012, 0.038), (0.01, 0.046), (0, 0.046)], mat=BRASS, dye=BRASSC, n=20, soft=2); flame((0, 0.044, 0), 0.06)
        bottle((0, 0.112, 0), 0.21, 0.078, '#3d7a4c', 0.55, stop=False); tube([(0, 0.31, 0), (0.0, 0.345, 0), (0.05, 0.372, 0.01), (0.16, 0.32, 0.03), (0.25, 0.19, 0.05)], [0.02, 0.025, 0.018, 0.009, 0.006], 'copper polish=0.5', '#94573a', n=16, soft=8); bottle((0.255, 0, 0.055), 0.17, 0.05, '#7d8a30', 0.35, 'cone', stop=False)
    # Mortar, recipe, candle, knife, vials.
    with at((0.12, y, 0.19)):
        lathe([(0.04, 0), (0.045, 0.006), (0.032, 0.02), (0.034, 0.03), (0.056, 0.06), (0.064, 0.095), (0.069, 0.1), (0.066, 0.104), (0.057, 0.098), (0.045, 0.062), (0.02, 0.045), (0, 0.042)], mat='marble', dye='#8d877a', n=32, soft=3, crease=60); ball((0.044, 0.01, 0.044), (0, 0.058, 0), mat='dirt', dye='#5a6a3a', n=14, lump=0.4); tube([(-0.012, 0.055, 0), (0.03, 0.12, 0.012), (0.066, 0.175, 0.024)], [0.017, 0.01, 0.0125], 'marble', '#8d877a', n=12)
    with at((-0.86, y + 0.001, 0.13), (0, 0.22, 0)):
        f = lambda u, v: ((u - 0.5) * 0.3, 0.002 + 0.02 * np.clip(u - 0.8, 0, 1) ** 1.5 * 6 * (0.4 + v) + 0.0015 * np.sin(u * 7 + v * 5), (0.5 - v) * 0.36); sheet(f, 14, 10, 'paper', '#bda87a', 0.0008, col=lambda u, v: 1 - 0.4 * np.clip(fbm(np.stack([u * 4, v * 4, 0 * u], 1)), 0, 1)); written(lambda u, v: (lambda q: (q[0], q[1] + 0.001, q[2]))(f(u, 1 - v)), 10, 5, 0.36, height=0.007)
    candle((-1.05, y, -0.12), 0.09, 0.02); book((0.17, 0.045, 0.23), (-0.72, y, -0.2), (0, 0.15, 0), '#2d3a30', clasp=True); book((0.16, 0.035, 0.21), (-0.725, y + 0.045, -0.195), (0, -0.2, 0), '#5a2620')
    with at((-0.12, y, 0.24), (0, 0.5, 0)): board((0.13, 0.003, 0.022), (0.05, 0.006, 0), mat='steel polish=0.6', dye='#8d949a', b=0.001, aged=0); tube([(-0.015, 0.009, 0), (-0.06, 0.01, 0), (-0.1, 0.009, 0)], [0.008, 0.0105, 0.009], 'oak', '#4a2f20', n=10)
    with at((0.98, y, -0.12)):  # vials in a stand
        for h in (0.02, 0.085): board((0.24, 0.012, 0.07), (0, h, 0), dye='#7d5f42', b=0.003)
        for s in (-1, 1): board((0.014, 0.1, 0.07), (s * 0.115, 0.05, 0), dye='#7d5f42', b=0.003)
        for i in range(5): bottle((-0.08 + i * 0.04, 0.026, 0), 0.125, 0.0145, ('#7a2030', '#2f7566', '#8f6a20', '#5a4590', '#5d7d3c')[i], (0.7, 0.5, 0.8, 0.35, 0.6)[i], 'tall')
    for x, z in ((0.93, 0.18), (1.0, 0.13), (0.9, 0.09)): ball((0.024, 0.02, 0.022), (x, y + 0.016, z), mat='skin', dye='#8a5a3a', n=14, lump=0.2)
    # A screw vice at the end.
    with at((-1.02, 0.86, 0.38)): board((0.2, 0.17, 0.045), (0, 0, 0.0), dye=F, b=0.008); board((0.2, 0.17, 0.045), (0, 0, 0.09), dye='#6a5038', b=0.012, chips=1.5); tube([(0, -0.02, -0.01), (0, -0.02, 0.15)], 0.017, 'oak', '#80623f', n=14, soft=0); ball((0.03, 0.03, 0.022), (0, -0.02, 0.15), mat='oak', dye='#6a5038', n=16); tube([(-0.07, -0.06, 0.15), (0.07, 0.02, 0.15)], 0.008, IRON, IRONC, n=8, soft=0)
def brew():
    """The brew, giving off its own light: foam at the rim and bubbles."""
    c = np.array([0.55, 1.258, 0.02])
    def col(u, v): r = v; f = fbm(np.stack([np.cos(u * 6.283) * r * 3.2 + 9, np.sin(u * 6.283) * r * 3.2, 0 * u], 1), 3); g = np.clip(0.55 + f * 0.9 + 0.5 * np.clip(r - 0.82, 0, 1) * 5, 0.12, 1.6)[:, None]; return g * np.array([0.13, 0.62, 0.2]) + np.clip(g - 0.95, 0, 1) * np.array([0.7, 0.75, 0.5])
    sheet(lambda u, v: (c[0] + np.cos(-u * 2 * PI) * 0.203 * v, c[1] + 0.006 * np.clip(v - 0.85, 0, 1) * 6 + 0.003 * np.sin(u * 19) * v, c[2] + np.sin(-u * 2 * PI) * 0.203 * v), 40, 10, 'plain', None, one=True, col=col, var=0)
    for _ in range(18 if not low() else 0): a, r, s = rnd(0, 6.28), rnd(0.02, 0.18), rnd(0.005, 0.014); ball((s, s * 0.8, s), c + [math.cos(a) * r, 0.001, math.sin(a) * r], mat='plain', n=10, var=0, col=lambda V: np.outer(0.5 + 0.7 * np.clip(V[:, 1] / s, 0, 1), [0.3, 0.95, 0.4]))

ALL = dict(counter=(counter, dict(grime=0.5, reach=0.18)), crate=(crate, dict(grime=0.25)), barrel=(barrel, dict(grime=0.45)), rack=(rack, dict(wall=-0.4, grime=0.4, reach=0.3)), low_rack=(low_rack, dict(wall=-0.4, grime=0.4, reach=0.3)), bed=(bed, {}), cot=(cot, dict(grime=0.3)),
    lantern=(lantern, dict(floor=False, reach=0.1)), lamppost=(lamppost, dict(grime=0.4)), boarded=(boarded, dict(wall=-0.02, floor=False)), notice=(notice, dict(floor=False, wall=-0.045)), hatch=(hatch, dict(floor=False)), pit=(pit, dict(floor=False, reach=0.4)), rim=(rim, {}), chest=(chest, dict(grime=0.4)),
    drying=(drying, dict(floor=False, reach=0.1, strength=0.7)), forge=(forge, dict(wall=-0.5, reach=0.4, grime=0.4)), coals=(coals, dict(floor=False, strength=0)), anvil=(anvil, dict(grime=0.4)), bench=(bench, dict(wall=-0.375, grime=0.4)), brew=(brew, dict(floor=False, strength=0)), **{f'paper{i}': (paper(i), dict(floor=False, strength=0.5)) for i in range(6)})
if __name__ == '__main__':
    for name, (fn, k) in ALL.items(): both(name, fn, **k)
    write('furniture')
