"""What the shop buys for itself, where it can be seen: public/gfx/models/furniture_bought.glb. Run with `python tools/gfx/furniture_bought.py [start of a node name…]`.
"loft", "feast", "vault" and "chute" are given where they stand in the building (src/sim/layout.ts); the rest stand about their own middle and are put in place by src/three/bought.ts."""
from furniture_parts import *

WEST, STORE, NORTH, STORE_EAST = -5.85, -4.15, -8.85, 0.85
WOOD, DEEP, LIGHT = '#5f4731', '#3f2d1e', '#765a3e'
GILT = '#a07a3a'

def loft():
    """Beds on a floor of their own, held by the wall."""
    x0, x1 = -5.8, -1.3; n = 4
    for i in range(n):
        cut = rnd(-4.2, -2.9); z = -4.89 + 0.74 * (i + 0.5) / n
        for a, b in ((x0, cut), (cut, x1)): board((b - a - 0.004, 0.034, 0.74 / n - 0.004), ((a + b) / 2, 2.218, z), dye=LIGHT, warp=0.003, var=0.16, chips=1.2)
    for z, h in ((-4.87, 0.15), (-4.2, 0.1)): board((4.5, h, 0.07), (-3.55, 2.2 - h / 2, z), dye=DEEP, b=0.012, warp=0.006, chips=1.4)
    for x in (-5.6, -4.1, -2.7, -1.45):
        board((0.08, 0.1, 0.74), (x, 2.145, -4.52), dye=DEEP, b=0.01); board((0.085, 0.55, 0.05), (x, 1.9, -4.18), dye=DEEP, b=0.01)
        t = np.linspace(0, 1, 8); pts = [(-4.2, 1.68), *[(-4.2 - 0.6 * k ** 1.5, 1.68 + 0.43 * k ** 0.75) for k in t[1:]], (-4.68, 2.11), *[(-4.2 - 0.45 * k ** 1.6, 1.82 + 0.28 * k ** 0.7) for k in t[::-1][1:]]]; plate([(z, y) for z, y in pts], 0.06, (x, 0, 0), (0, -PI / 2, 0), 'oak', DEEP, b=0.008)
        lathe([(0.013, 0), (0.012, 0.008), (0, 0.011)], (x, 2.12, -4.91), (-PI / 2, 0, 0), dye=LIGHT, n=8)
    for x in (-5.76, -4.65, -3.55, -2.45, -1.34): board((0.055, 0.36, 0.055), (x, 2.4, -4.875), dye=DEEP, b=0.008); lathe([(0.022, 0), (0.028, 0.012), (0.02, 0.03), (0, 0.04)], (x, 2.58, -4.875), dye=LIGHT, n=12, soft=2)
    board((4.45, 0.04, 0.06), (-3.55, 2.545, -4.875), dye=LIGHT, b=0.012, chips=1.4)
    for i in range(4):
        a = -5.76 + i * 1.105
        for k in range(1, 5): lathe([(0.011, 2.235), (0.016, 2.27), (0.01, 2.3), (0.017, 2.39), (0.01, 2.47), (0.015, 2.5), (0.011, 2.53)], (a + k * 0.221, 0, -4.875), dye=WOOD, n=10, soft=2)
    with at((-3.2, 2.567, -4.875)):  # a blanket hung out to air
        sheet(lambda u, v: ((u - 0.5) * 0.5 + 0.01 * np.sin(v * 9), 0.006 - 0.33 * np.abs(v - 0.42) ** 1.15 * 1.3 * (np.abs(v - 0.42) > 0.05), (v - 0.42) * 0.07 + np.sign(v - 0.42) * 0.028 * np.minimum(np.abs(v - 0.42) * 12, 1) + 0.012 * np.sin(u * 17 + v * 3) * np.abs(v - 0.42) * 2), 26, 24, 'wool', '#4f5a4c', 0.006, crease=70, col=lambda u, v: np.where((np.abs(v - 0.1) < 0.03) | (np.abs(v - 0.9) < 0.03), 0.45, 1.0))
    # The ladder, flat on the west wall.
    x = WEST + 0.055
    for z in (-4.95, -4.61): board((0.05, 2.42, 0.055), (x, 1.21, z), dye=LIGHT, b=0.01, warp=0.006, chips=1.6)
    for i in range(8): lathe([(0.017, -0.17), (0.0185, 0), (0.017, 0.17)], (x + rnd(-0.004, 0.004), 0.24 + i * 0.285, -4.78), (PI / 2, 0, 0), dye='#8a6d4c', n=12)

def feast():
    """A long table on the loft with supper on it, and banners on the wall below."""
    c = (-3.55, 0, -4.5)
    with at(c):
        for i in range(2): board((1.5, 0.026, 0.168), (0, 2.572, -0.085 + i * 0.17), dye=LIGHT, b=0.007, chips=1.3)
        for x in (-0.6, 0.6): board((0.05, 0.05, 0.3), (x, 2.258, 0), dye=DEEP); board((0.05, 0.26, 0.07), (x, 2.41, 0), dye=DEEP); board((0.05, 0.04, 0.3), (x, 2.545, 0), dye=DEEP)
        board((1.2, 0.05, 0.03), (0, 2.36, 0), dye=DEEP); y = 2.5855
        sheet(lambda u, v: ((u - 0.5) * 1.1, y + 0.0015 + 0 * u, 0.055 - v * 0.11), 12, 2, 'linen', '#7a3029', one=True)
        lathe([(0.05, 0), (0.1, 0.004), (0.125, 0.014), (0.122, 0.017), (0.09, 0.009), (0, 0.007)], (0.02, y, 0), mat='steel polish=0.3', dye='#77756f', n=28)  # roast fowl
        ball((0.075, 0.045, 0.055), (0.02, y + 0.052, 0), mat='crust wet=0.35', dye='#8a4e22', n=22, lump=0.12); [ball((0.032, 0.02, 0.018), (0.075, y + 0.045, s * 0.038), (0, -s * 0.3, 0.2), 'crust wet=0.35', '#8a4e22', n=12) for s in (-1, 1)]; [tube([(0.1, y + 0.05, s * 0.046), (0.135, y + 0.064, s * 0.05)], [0.006, 0.008], 'bone', '#c8b894', n=6) for s in (-1, 1)]
        ball((0.075, 0.04, 0.05), (-0.36, y + 0.034, 0.03), mat='crust', dye='#9a6a34', n=20, lump=0.08); [board((0.05, 0.004, 0.008), (-0.4 + i * 0.03, y + 0.071 - abs(i - 1) * 0.006, 0.03), (0, 0.9, 0), mat='crust', dye='#c79a5c', b=0.001) for i in range(3)]
        plate([(0.07, 0), (0.06, 0.036), (-0.02, 0.06), (-0.06, 0.03), (-0.06, -0.03), (-0.02, -0.06), (0.06, -0.036)], 0.045, (0.36, y + 0.0225, -0.02), (-PI / 2, 0, 0.0), 'wax wet=0.2', '#b88f3c', b=0.005)
        for i, (x, z) in enumerate(((-0.58, -0.06), (-0.2, 0.08), (0.22, -0.085), (0.6, 0.06), (-0.17, -0.09), (0.52, -0.08))): mug((x, y, z), rnd(0, 6), i % 3 == 1)
        for x in (-0.68, 0.68): lathe([(0.02, 0), (0.04, 0.003), (0.055, 0.02), (0.05, 0.02), (0.036, 0.008), (0, 0.007)], (x, y, -0.03), mat='oak', dye='#6d5138', n=20, soft=2)
        candle((0.17, y, 0.085), 0.09, 0.013); candle((-0.52, y, 0.06), 0.06, 0.014)
    for i, x in enumerate((-5.2, -3.55, -1.9)): banner((x, 2.13, -4.2), ('#5c2220', '#27453a', '#5c2220')[i])
def mug(p, turn, brass=False):
    with at(p, (0, turn, 0)):
        if brass: lathe([(0, 0), (0.034, 0), (0.036, 0.006), (0.03, 0.02), (0.032, 0.07), (0.037, 0.086), (0.034, 0.086), (0.029, 0.07), (0.027, 0.02), (0, 0.016)], mat=BRASS, dye=BRASSC, n=22, soft=2, crease=50)
        else: lathe([(0, 0), (0.04, 0), (0.041, 0.04), (0.036, 0.095), (0.032, 0.095), (0.034, 0.08), (0, 0.078)], mat='oak', dye='#6d5138', n=22); [hoop(0.0415 - k * 0.002, 0.003, (0, y, 0), mat=IRON, dye=IRONC, n=6, around=22, squash=(0.6, 1.4)) for k, y in enumerate((0.018, 0.074))]; ball((0.031, 0.012, 0.031), (0, 0.083, 0), mat='wool', dye='#c9bda0', n=14, lump=0.4, freq=8)
        tube([(0.034, 0.075, 0), (0.06, 0.07, 0), (0.063, 0.035, 0), (0.037, 0.02, 0)], 0.006, BRASS if brass else 'oak', BRASSC if brass else '#6d5138', n=8)
def banner(p, dye):
    """Hangs on a gilt pole and looks to -z: a goblin's face, ears and grin."""
    with at(p, (0, PI, 0)):
        lathe([(0, -0.35), (0.012, -0.345), (0.02, -0.33), (0.01, -0.315), (0.011, -0.3), (0.011, 0.3), (0.01, 0.315), (0.02, 0.33), (0.012, 0.345), (0, 0.35)], (0, 0, 0.012), (0, 0, PI / 2), BRASS, BRASSC, n=14, soft=1)
        for s in (-1, 1): tube([(s * 0.24, 0.0, 0.012), (s * 0.2, 0.05, -0.02), (s * 0.24, 0.02, -0.04)], 0.004, 'straw', '#8a7448', n=5)
        wave = lambda u, v: 0.018 + 0.012 * np.sin(u * 15 + 1) * (0.25 + v) + 0.006 * np.sin(u * 31 + v * 4); low_ = lambda u: 0.44 + 0.13 * (1 - np.abs(((u * 2) % 1) * 2 - 1))
        sheet(lambda u, v: ((u - 0.5) * 0.54, 0.012 - v * low_(u), wave(u, v)), 44, 22, 'velvet', dye, 0.003, crease=80, col=lambda u, v: np.where((np.minimum(u, 1 - u) < 0.045) | (v > 0.93), 1.0, 0.86))
        for a, b in ((0.03, 0.045), (0.955, 0.97)): sheet(lambda u, v: ((a + (b - a) * u - 0.5) * 0.54, 0.01 - v * low_(a + 0 * u), wave(a + 0 * u, v) + 0.003), 1, 20, 'velvet', '#a88a4a', one=True)
        if not low():
            for i in range(27): u = (i + 0.5) / 27; b = 0.012 - low_(np.array(u)); tube([((u - 0.5) * 0.54, b + 0.004, wave(u, 1.0)), ((u - 0.5) * 0.54 + rnd(-0.003, 0.003), b - 0.03, wave(u, 1.0) + 0.002)], [0.004, 0.0055], 'velvet', '#a88a4a', n=5, soft=0)
        def shape(pts, lift=0.0045): q = np.array(pts, float); plate(q, 0.003, (0, 0, 0.018 + lift + 0.008), mat='velvet', dye='#b0924e', b=0.001)
        with at((0, -0.215, 0.0)):
            shape([(math.cos(a) * 0.088, math.sin(a) * 0.084 - 0.01 * (math.sin(a) < -0.3)) for a in np.linspace(0, 2 * PI, 25)[:-1]])
            for s in (-1, 1): shape([(s * 0.078, 0.034), (s * 0.13, 0.066), (s * 0.2, 0.074), (s * 0.15, 0.022), (s * 0.08, -0.014)], 0.003)
            with at((0, 0, 0.0295)):
                for s in (-1, 1): plate([(s * 0.018, 0.012), (s * 0.052, 0.034), (s * 0.055, 0.014), (s * 0.036, 0.003)], 0.002, mat='velvet', dye='#241612', b=0.0005)
                plate([(-0.055, -0.022), (-0.03, -0.036), (0, -0.041), (0.03, -0.036), (0.055, -0.022), (0.036, -0.055), (0, -0.066), (-0.036, -0.055)], 0.002, mat='velvet', dye='#241612', b=0.0005); [plate([(x - 0.007, -0.034), (x + 0.007, -0.034), (x, -0.052)], 0.0022, (0, 0, 0.001), mat='velvet', dye='#d0c4a0', b=0.0004) for x in (-0.024, 0.024)]

def vault():
    """Dressed piers, arches under the ceiling, a grille over the rack, and an iron door that stands open against the wall."""
    P = ('#665f54', '#5a5349', '#736b5e')
    def pier(x, z, w, d):
        for i in range(8): stone((w + (0.03 if i % 2 else 0), 0.362, d + (0 if i % 2 else 0.03)), (x, 0.185 + i * 0.368, z), dye=pick(*P), rough=0.035, round_=0.1, step=0.12)
        stone((w + 0.1, 0.07, d + 0.1), (x, 2.965, z), dye=P[2], rough=0.02); stone((w + 0.05, 0.06, d + 0.05), (x, 3.03, z), dye=P[0], rough=0.02); stone((w + 0.07, 0.12, d + 0.07), (x, 0.06, z), dye=P[1], rough=0.03)
        for y in (0.75, 2.24): board((w + 0.045, 0.05, d + 0.045), (x, y, z), mat=IRON, dye=IRONC, b=0.004, warp=0.001); [rivet((x + sx * (w / 2 + 0.024), y, z + k * d * 0.3), (0, sx * PI / 2, 0), 0.01) for sx in (-1, 1) for k in (-1, 1)]; [rivet((x + k * w * 0.3, y, z + sz * (d / 2 + 0.024)), (0, 0 if sz > 0 else PI, 0), 0.01) for sz in (-1, 1) for k in (-1, 1)]
    for a in ((-5.72, NORTH + 0.13, 0.26, 0.26), (-1.16, NORTH + 0.1, 0.24, 0.2), (0.72, NORTH + 0.13, 0.26, 0.26), (-1.16, STORE - 0.08, 0.2, 0.16), (0.72, STORE - 0.13, 0.26, 0.26), (-5.72, STORE - 0.13, 0.26, 0.26)): pier(*a)
    for x in (-5.72, -1.16, 0.72):
        n = 17
        for i in range(n):
            t = PI * (i + 0.5) / n; c, s = math.cos(t), math.sin(t); y, z = 2.99 + s * 0.24, -6.5 - c * 2.2; dy, dz = 0.24 * c, 2.2 * s; L = math.hypot(dy, dz) * PI / n; tilt = math.atan2(dy, dz)
            key = i == n // 2; stone((0.28 if key else 0.24, 0.24 if key else 0.19, L - 0.008), (x, y - (0.015 if key else 0), z), (-tilt, 0, 0), dye=P[2] if key else pick(*P), rough=0.035)
    # The grille over the rack.
    K = dict(mat=IRON, dye=IRONC)
    for y in (1.2, 1.9, 2.6): board((4.2, 0.045, 0.014), (-3.44, y, NORTH + 0.02), b=0.004, warp=0.001, **K)
    for i in range(15):
        x = -5.35 + i * 0.2725; tube([(x, 1.05, NORTH + 0.03), (x, 2.7, NORTH + 0.03)], 0.012, n=8, soft=0, **K)
        plate([(0, 0.13), (-0.026, 0.05), (-0.008, 0), (0.008, 0), (0.026, 0.05)], 0.01, (x, 2.69, NORTH + 0.03), b=0.004, **K)
        for y in (1.2, 1.9, 2.6): board((0.036, 0.036, 0.034), (x, y, NORTH + 0.028), (0, 0, PI / 4), b=0.006, warp=0, **K)
    # Iron round the door to the yard.
    E = STORE_EAST
    for z in (-7.3, -5.7): board((0.045, 2.3, 0.13), (E - 0.03, 1.15, z), b=0.006, warp=0.002, **K); [rivet((E - 0.054, 0.12 + k * 0.23, z + s * 0.035), (0, -PI / 2, 0), 0.013) for k in range(10) for s in (-1, 1)]
    board((0.045, 0.13, 1.73), (E - 0.03, 2.36, -6.5), b=0.006, warp=0.002, **K); [rivet((E - 0.054, 2.36, -7.2 + k * 0.2), (0, -PI / 2, 0), 0.013) for k in range(8)]
    for y in (0.4, 1.9): lathe([(0.02, -0.08), (0.032, -0.08), (0.032, 0.08), (0.02, 0.08), (0.02, 0.1), (0, 0.11)], (E - 0.075, y, -5.62), n=16, **K)
    # The door itself, folded back along the wall and looking to -x.
    with at((E - 0.075, 0.03, -4.93), (0, -PI / 2, 0)):
        w, h = 1.3, 2.2
        for i in range(4): board((w / 4 - 0.003, h, 0.05), (-w / 2 + w / 4 * (i + 0.5), h / 2, 0), dye='#33261b', b=0.006, chips=1.2)
        for s in (-1, 1): board((0.13, h, 0.012), (s * (w / 2 - 0.065), h / 2, 0.03), b=0.004, warp=0.001, **K)
        for y in (0.075, 0.76, 1.44, h - 0.075): board((w, 0.14, 0.013), (0, y, 0.032), b=0.004, warp=0.001, **K)
        for i in range(7):
            for y in (0.075, 0.76, 1.44, h - 0.075): rivet((-w / 2 + 0.065 + i * (w - 0.13) / 6, y, 0.0385), size=0.018)
        for s in (-1, 1): [rivet((s * (w / 2 - 0.065), y, 0.036), size=0.018) for y in (0.3, 0.53, 0.98, 1.21, 1.66, 1.9)]
        for a in (PI / 4, -PI / 4): board((0.05, 0.62, 0.009), (0, 1.1, 0.029), (0, 0, a), b=0.003, warp=0, **K)
        # A wheel that draws the bolts.
        with at((0, 1.1, 0.036), (PI / 2, 0, 0)):
            lathe([(0.17, 0), (0.17, 0.012), (0.155, 0.022), (0.13, 0.026), (0.06, 0.03), (0.055, 0.05), (0.035, 0.055), (0.03, 0.09), (0, 0.092)], mat=BRASS, dye=BRASSC, n=44, light=0.5)
            hoop(0.135, 0.0125, (0, 0.085, 0), mat='steel polish=0.5', dye='#7c7f83', n=10, around=40); lathe([(0.03, 0.065), (0.036, 0.075), (0.036, 0.098), (0.02, 0.11), (0, 0.113)], mat=BRASS, dye=BRASSC, n=22)
            for i in range(5): a = i * 2 * PI / 5; tube([(math.cos(a) * 0.03, 0.085, math.sin(a) * 0.03), (math.cos(a) * 0.09, 0.087, math.sin(a) * 0.09), (math.cos(a) * 0.175, 0.085, math.sin(a) * 0.175)], [0.01, 0.008, 0.011], 'steel polish=0.5', '#7c7f83', n=8)
            for i in range(10): a = i * PI / 5; rivet((math.cos(a) * 0.15, 0.022, math.sin(a) * 0.15), (-PI / 2, 0, 0), 0.009)
        for y in (0.42, 1.1, 1.78): tube([(-0.3, y, 0.055), (-w / 2 - 0.05, y, 0.055)], 0.022, 'steel polish=0.5', '#7c7f83', n=14, soft=0); [board((0.05, 0.075, 0.05), (x, y, 0.05), b=0.008, warp=0, **K) for x in (-0.36, -0.54)]
        for y in (0.42, 1.78): beam((-0.32, y, 0.055), (-0.1, 1.1 + (y - 1.1) * 0.2, 0.06), 0.022, 0.012, mat='steel polish=0.4', dye='#6c6f73', b=0.004, aged=0)

def chute():
    """A hopper by the wall and a slide down to the edge of the hatch."""
    x, z = 0.62, -8.35
    for dx, dz in ((-0.17, -0.31), (0.17, -0.31), (-0.17, 0.17), (0.17, 0.17)): board((0.052, 1.18, 0.052), (x + dx, 0.59, z + dz), dye=DEEP, b=0.008, chips=1.4)
    for y in (0.22, 0.98): [board((0.36, 0.05, 0.03), (x, y, z + dz), dye=DEEP) for dz in (-0.31, 0.17)]; [board((0.03, 0.05, 0.46), (x + dx, y, z - 0.07), dye=DEEP) for dx in (-0.17, 0.17)]
    with at((x, 0, z - 0.07)):  # sides leaning out
        for s in (-1, 1): [board((0.5, 0.115, 0.022), (0, 1.17 + i * 0.118, s * (0.24 + i * 0.03)), (s * 0.25, 0, 0), dye=WOOD, var=0.18, chips=1.3) for i in range(3)]; [board((0.022, 0.115, 0.56 + i * 0.05), (s * (0.17 + i * 0.03), 1.17 + i * 0.118, 0), (0, 0, -s * 0.25), dye=WOOD, var=0.18, chips=1.3) for i in range(3)]
        for s in (-1, 1): board((0.54, 0.035, 0.045), (0, 1.47, s * 0.325), dye=LIGHT, b=0.008); board((0.045, 0.035, 0.68), (s * 0.255, 1.47, 0), dye=LIGHT, b=0.008); board((0.44, 0.03, 0.012), (0, 1.2, s * 0.268), mat=IRON, dye=IRONC, b=0.003)
        board((0.4, 0.02, 0.52), (0, 1.2, 0), mat='plain', dye='#0d0907', aged=0)
        for dx, dz, c, m in ((0.0, 0.05, '#7a2a20', 'plain wet=0.3'), (-0.1, 0.13, '#8a6236', 'crust'), (0.09, 0.15, '#6f7a3a', 'plain wet=0.3'), (0.05, -0.1, '#7a2a20', 'plain wet=0.3'), (-0.08, -0.05, '#9a5a26', 'plain wet=0.3'), (0.1, -0.02, '#8a6236', 'crust'), (-0.04, -0.17, '#6f7a3a', 'plain wet=0.3')): ball(rnd(0.058, 0.072), (dx, 1.4 + rnd(-0.02, 0.03), dz), (rnd(0, 6), 0, 0), m, c, n=18, lump=0.08)
        for dx in (-0.12, 0.02, 0.13): tube([(dx, 1.38, 0.0), (dx + 0.03, 1.5, 0.05), (dx + 0.1, 1.56, 0.12)], [0.006, 0.004, 0.002], 'plain', '#5a6a3a', n=5)
    with at((x - 0.25, 0.73, z + 0.05), (0, 0, 1.05)):
        for i in range(3): board((0.94, 0.02, 0.098), (0, 0, -0.1 + i * 0.1), mat='oak polish=0.4', dye=LIGHT, chips=1.2)
        for s in (-1, 1): board((0.96, 0.12, 0.026), (0, 0.045, s * 0.155), dye=WOOD, b=0.007, chips=1.4); board((0.96, 0.014, 0.032), (0, 0.108, s * 0.155), mat=IRON, dye=IRONC, b=0.004)
        for k in (-0.3, 0.3): board((0.05, 0.03, 0.33), (k, -0.025, 0), dye=DEEP)

def abacus():
    """Beads on wires in a frame; it stands across the counter, its wires along z."""
    for s in (-1, 1): board((0.034, 0.3, 0.034), (0, 0.165, s * 0.185), mat='walnut', dye='#5a3d2a', b=0.007); board((0.17, 0.026, 0.045), (0, 0.013, s * 0.185), mat='walnut', dye='#4a3121', b=0.008); lathe([(0.014, 0), (0.02, 0.008), (0.014, 0.024), (0, 0.03)], (0, 0.324, s * 0.185), mat=BRASS, dye=BRASSC, n=14, soft=2)
    for y, w in ((0.034, 0.046), (0.305, 0.05)): board((w, 0.034, 0.4), (0, y, 0), mat='walnut', dye='#4a3121', b=0.008)
    board((0.026, 0.014, 0.34), (0, 0.222, 0), mat='walnut', dye='#5a3d2a', b=0.004)
    C = ('#6f2a20', '#96702c', '#2f574a', '#a89a7c', '#3a3450')
    for r, y in enumerate((0.07, 0.105, 0.14, 0.175, 0.257)):
        tube([(0, y, -0.172), (0, y, 0.172)], 0.0022, 'steel polish=0.5', '#7c7f83', n=6, soft=0); n = 3 if r == 4 else 9; gap = rnd(0.06, 0.1); k = S.rng.randint(1, n - 1)
        for i in range(n): lathe([(0.004, -0.0135), (0.012, -0.0125), (0.0175, -0.004), (0.0175, 0.004), (0.012, 0.0125), (0.004, 0.0135)], (0, y, -0.155 + i * 0.0275 + (gap if i >= k else 0)), (PI / 2, 0, 0), 'ceramic wet=0.55', C[r], n=18, soft=2, crease=60, var=0.15)

def plinth():
    """A low stone for a golem, 0.94 by 0.86 and 0.08 high, runes alight along its edge and a ring on top."""
    for sx in (-1, 1):
        for sz in (-1, 1): stone((0.466, 0.046, 0.426), (sx * 0.236, 0.022, sz * 0.216), dye=pick('#5f584d', '#665f54', '#575046'), rough=0.05, step=0.08, round_=0.2)
    c = 0.1; w, d = 0.42, 0.38; plate([(-w + c, -d), (w - c, -d), (w, -d + c), (w, d - c), (w - c, d), (-w + c, d), (-w, d - c), (-w, -d + c)], 0.036, (0, 0.0615, 0), (-PI / 2, 0, 0), 'rock', '#6f675b', b=0.008, light=0.4)
    G = dict(mat='plain glow=1.6', dye='#d9822b'); y = 0.0802
    for R, t in ((0.3, 0.007), (0.225, 0.0045)): sheet(lambda u, v: (np.cos(-u * 2 * PI) * (R + (v - 0.5) * t * 2), 0 * u + y, np.sin(-u * 2 * PI) * (R + (v - 0.5) * t * 2)), 56, 1, one=True, var=0, **G)
    RUNES = (((0, -1, 0, 1), (0, 1, 1, 0.4), (0, 0.2, 1, -0.4)), ((-0.6, -1, -0.6, 1), (-0.6, 1, 0.6, 0), (0.6, 0, -0.6, -1)), ((0, -1, 0, 1), (-0.8, 0.3, 0.8, 0.9)), ((-0.7, -1, 0.7, 1), (-0.7, 1, 0.7, -1)), ((-0.6, -1, -0.6, 1), (0.6, -1, 0.6, 1), (-0.6, 0.4, 0.6, -0.4)), ((0, -1, 0, 1), (0, 0, 0.8, 0.9), (0, 0, -0.8, 0.9)), ((-0.5, -1, 0.1, 1), (0.1, 1, 0.7, -1)), ((0, -1, 0, 1), (0, 1, 0.8, 0.5), (0.8, 0.5, 0, 0), (0, 0, 0.8, -1)))
    def rune(q, s): [plate([(a - (d_ - b) * k, b + (c_ - a) * k), (c_ - (d_ - b) * k, d_ + (c_ - a) * k), (c_ + (d_ - b) * k, d_ - (c_ - a) * k), (a + (d_ - b) * k, b - (c_ - a) * k)], 0.0012, b=0, var=0, **G) for a, b, c_, d_ in [[x * s for x in l] for l in q] for k in (0.0016 / math.hypot(c_ - a, d_ - b),)]
    for i in range(16):
        a = i / 16 * 2 * PI
        with at((math.cos(a) * 0.262, y, math.sin(a) * 0.262), (-PI / 2, 0, 0)):
            with at((0, 0, 0), (0, 0, -a - PI / 2)): rune(RUNES[i % 8], 0.022)
    for side in range(4):
        L, D = (w, d) if side % 2 == 0 else (d, w)
        with at((0, 0.061, 0), (0, side * PI / 2, 0)): _edge(rune, RUNES, L, D, side)
    for sx in (-1, 1):
        for sz in (-1, 1): board((0.075, 0.006, 0.02), (sx * 0.375, 0.0805, sz * 0.335), (0, sx * sz * PI / 4, 0), mat=IRON, dye=IRONC, b=0.002, warp=0)
def _edge(rune, RUNES, L, D, side):
    for i in range(7):
        with at((-L * 0.62 + i * L * 1.24 / 6, 0, D + 0.0006)): rune(RUNES[(i * 3 + side) % 8], 0.0115)

def bell():
    """The overseer's bell on the wall at -x, its rope at hand height."""
    W = dict(mat='walnut', dye='#4a3323')
    plate([(-0.13, -0.27), (0.13, -0.27), (0.17, -0.2), (0.17, 0.2), (0.13, 0.27), (0, 0.32), (-0.13, 0.27), (-0.17, 0.2), (-0.17, -0.2)], 0.035, (0.018, 2.08, 0), (0, PI / 2, 0), b=0.008, **W); plate([(-0.1, -0.21), (0.1, -0.21), (0.12, -0.16), (0.12, 0.17), (0, 0.25), (-0.12, 0.17), (-0.12, -0.16)], 0.012, (0.04, 2.08, 0), (0, PI / 2, 0), mat='walnut', dye='#5c402c', b=0.004)
    [rivet((0.047, y, z), (0, PI / 2, 0), 0.012, BRASS, BRASSC) for y in (1.9, 2.24) for z in (-0.085, 0.085)]
    K = dict(mat=IRON, dye=IRONC); board((0.012, 0.3, 0.05), (0.05, 2.13, 0), b=0.003, warp=0, **K)
    tube([(0.05, 2.25, 0), (0.14, 2.262, 0), (0.22, 2.262, 0), (0.262, 2.25, 0), (0.27, 2.225, 0), (0.253, 2.21, 0)], [0.013, 0.012, 0.011, 0.01, 0.008, 0.006], n=10, **K); t = np.linspace(-1.2, 4.6, 26); tube([(0.05, 2.04, 0)] + [(0.115 + 0.055 * math.cos(-q) * (1 - (q + 1.2) / 9), 2.155 + 0.055 * math.sin(q) * (1 - (q + 1.2) / 9), 0) for q in t], 0.0065, n=7, soft=1, **K)
    with at((0.17, 1.93, 0)):
        lathe([(0.0, 0.248), (0.022, 0.25), (0.05, 0.243), (0.068, 0.225), (0.077, 0.19), (0.083, 0.13), (0.096, 0.075), (0.118, 0.03), (0.139, 0.004), (0.14, -0.004), (0.133, -0.005), (0.118, 0.014), (0.09, 0.07), (0.075, 0.13), (0.066, 0.2), (0, 0.232)], mat='brass polish=0.7', dye='#a8803a', n=56, soft=3, crease=50, light=0.5)
        for y, r in ((0.2, 0.0765), (0.06, 0.1025), (0.045, 0.1105)): hoop(r, 0.0028, (0, y, 0), mat=BRASS, dye='#b88f48', n=6, around=48)
        hoop(0.02, 0.0065, (0, 0.272, 0), (PI / 2, 0, 0), BRASS, BRASSC, n=8, around=20); tube([(0, 0.22, 0), (0.003, 0.0, 0)], 0.004, n=6, soft=0, **K); ball((0.024, 0.028, 0.024), (0.003, -0.015, 0), n=16, **K)
        rope([(0.003, -0.04, 0), (0.006, -0.16, 0.003), (0.0, -0.3, -0.002), (0.002, -0.42, 0)], 0.0085, '#8f7a52'); lathe([(0, -0.44), (0.014, -0.435), (0.019, -0.415), (0.012, -0.395), (0.008, -0.385)], mat='velvet', dye='#5f2020', n=14, soft=2); [tube([(0.002 + math.cos(a) * 0.009, -0.43, math.sin(a) * 0.009), (0.002 + math.cos(a) * 0.018, -0.5 + rnd(0, 0.01), math.sin(a) * 0.018)], 0.003, 'velvet', '#5f2020', n=4, soft=0) for a in np.arange(0 if low() else 12) * 0.5236]

def cabinet(w):
    """A glazed case on the wall behind it (z 0), looking to +z. Goods stand at 1.33 and 1.76."""
    def make():
        A, B = '#4a2c1e', '#38201a'; M = 'wood'
        sheet(lambda u, v: ((u - 0.5) * w, 1.32 + v * 0.87, 0.022 + 0.004 * np.sin(u * w * 70)), max(8, int(w * 50)), 4, 'velvet', '#1f2f48', one=True, crease=80); board((w, 0.9, 0.012), (0, 1.755, 0.008), mat=M, dye=B, aged=0)
        for y in (1.3125, 1.7525): board((w, 0.028 if y > 1.5 else 0.035, 0.19), (0, y - (0.0065 if y > 1.5 else 0), 0.105), mat=M, dye=A, b=0.004, warp=0); sheet(lambda u, v: ((u - 0.5) * (w - 0.03), 0 * u + (1.3308 if y < 1.5 else 1.7605), 0.185 - 0.16 * v), 4, 2, 'velvet', '#2a3d5c', one=True)
        for s in (-1, 1):
            board((0.035, 0.94, 0.2), (s * w / 2, 1.75, 0.1), mat=M, dye=A, b=0.006); column(s * w / 2, 0.198)
        board((w + 0.02, 0.035, 0.2), (0, 2.2, 0.1), mat=M, dye=A)
        for W_, h, D, y in ((w + 0.08, 0.026, 0.235, 2.23), (w + 0.13, 0.022, 0.26, 2.254), (w + 0.17, 0.032, 0.285, 2.281)): board((W_, h, D), (0, y, D / 2), mat=M, dye=A, b=0.01, warp=0.001)
        for W_, h, D, y in ((w + 0.08, 0.03, 0.235, 1.28), (w + 0.03, 0.028, 0.21, 1.251)): board((W_, h, D), (0, y, D / 2), mat=M, dye=B, b=0.01, warp=0.001)
        for s in (-1, 1): plate([(0, 0), (0.17, 0), (0.15, -0.03), (0.07, -0.045), (0.035, -0.1), (0.025, -0.16), (0, -0.18)], 0.04, (s * (w / 2 - 0.09), 1.238, 0.0), (0, -PI / 2, 0), M, A, b=0.007)
        t = np.linspace(-1, 1, 25 if not low() else 7); plate([(-0.3, 2.295), *[(x * 0.3, 2.3 + 0.1 * math.cos(x * PI / 2) ** 0.8 + 0.018 * math.cos(x * PI * 2.5)) for x in t[1:-1]], (0.3, 2.295)][::-1], 0.022, (0, 0, 0.24), mat=M, dye=A, b=0.005); star((0, 2.345, 0.254), (0, 0, 0), 0.036, 8, 'gold polish=0.3', GILT, 0.008)
        n = 2 if w < 1.3 else 3; dw = (w - 0.04) / n
        for i in range(n):  # doors: a frame, two bars, wavy glass
            c = -w / 2 + 0.02 + dw * (i + 0.5)
            with at((c, 1.755, 0.2)):
                for s in (-1, 1): board((0.028, 0.85, 0.018), (s * (dw / 2 - 0.0155), 0, 0), mat=M, dye=A, b=0.005, warp=0); board((dw - 0.06, 0.028, 0.018), (0, s * 0.411, 0), mat=M, dye=A, b=0.005, warp=0); board((0.0055, 0.8, 0.007), (s * (dw / 2 - 0.032), 0, 0.009), mat='gold polish=0.3', dye=GILT, b=0.002, warp=0); board((dw - 0.066, 0.0055, 0.007), (0, s * 0.3945, 0.009), mat='gold polish=0.3', dye=GILT, b=0.002, warp=0)
                pane(dw - 0.056, 0.8, (0, 0, 0), dye='#c4d6da'); arch_bars(dw)
            if i: lathe([(0.007, 0), (0.005, 0.006), (0.01, 0.014), (0.007, 0.02), (0, 0.021)], (c - dw / 2 + 0.018, 1.7, 0.208), (PI / 2, 0, 0), BRASS, BRASSC, n=12)
    def column(x, z): lathe([(0.018, 1.3), (0.018, 1.33), (0.011, 1.345), (0.014, 1.37), (0.0115, 1.75), (0.014, 2.12), (0.011, 2.145), (0.018, 2.16), (0.018, 2.19)], (x, 0, z), mat='wood', dye='#4a2c1e', n=16, light=0.6)
    def arch_bars(dw):
        for s in (-1, 1): tube([(s * (dw / 2 - 0.034), 0.19, 0), (s * dw * 0.27, 0.33, 0), (0, 0.392, 0)], 0.0042, 'wood', '#4a2c1e', n=6)
        tube([(0, -0.395, 0), (0, 0.392, 0)], 0.0036, 'wood', '#4a2c1e', n=6, soft=0)
    return make

def sign():
    """Hangs from an arm at the wall behind it, 0.71 away, and shows a ledger and coins to both sides; 0 is a little under its middle."""
    K = dict(mat=IRON, dye=IRONC); w0 = -0.71
    board((0.1, 0.62, 0.02), (0, 0.56, w0 + 0.01), b=0.005, warp=0.001, **K); [rivet((0, y, w0 + 0.02), size=0.014) for y in (0.31, 0.4, 0.72, 0.81)]
    tube([(0, 0.5, w0), (0, 0.505, -0.2), (0, 0.5, 0.5), (0, 0.5, 0.68)], 0.017, n=12, **K); lathe([(0.017, 0), (0.026, 0.008), (0.014, 0.022), (0.03, 0.05), (0.012, 0.085), (0, 0.1)], (0, 0.5, 0.68), (PI / 2, 0, 0), n=16, soft=2, **K)
    tube([(0, 0.86, w0 + 0.01), (0, 0.82, -0.5), (0, 0.68, -0.18), (0, 0.55, 0.14), (0, 0.515, 0.34)], [0.014, 0.012, 0.011, 0.01, 0.007], n=10, **K); q = np.linspace(0, 7.2, 34); tube([(0, 0.635 + 0.075 * math.sin(a) * (1 - a / 8.6), -0.5 + 0.075 * math.cos(a) * (1 - a / 8.6)) for a in q], [0.009 - 0.004 * i / 33 for i in range(34)], n=8, soft=0, **K); tube([(0, 0.572 + 0.035 * math.sin(a) * (1 - a / 8), -0.24 + 0.035 * math.cos(a) * (1 - a / 8)) for a in q[:28]], 0.0055, n=7, soft=0, **K)
    for d in (-0.24, 0.24): [hoop(0.017, 0.0042, (0, y, d), (PI / 2, 0, r), n=6, around=16, **K) for y, r in ((0.478, 0), (0.45, PI / 2), (0.424, 0))]; board((0.03, 0.05, 0.05), (0, 0.392, d), b=0.004, warp=0, **K)
    for d in (-0.6, 0.6): tube([(0, 0.5, d), (0, 0.44, d), (0.012, 0.41, d), (0, 0.395, d), (-0.012, 0.408, d)], 0.0055, n=7, **K)
    t = np.linspace(0, 1, 17 if not low() else 7); top = [(-0.34 + 0.68 * u, 0.3 + 0.075 * math.sin(PI * u)) for u in t]; edge = [(-0.34, -0.22), (-0.28, -0.29), (0.28, -0.29), (0.34, -0.22)]
    with at((0, 0, 0), (0, PI / 2, 0)):
        plate(edge + top[::-1], 0.05, mat='oak', dye='#3d1c1b', b=0.007, light=0.8)
        loop = [(x, y, 0) for x, y in edge + top[::-1]]
        for s in (-1, 1):
            with at((0, 0, s * 0.028), (0, 0 if s > 0 else PI, 0)):
                tube([(x * 0.965, y * 0.965 + 0.002, 0) for x, y, _ in loop], 0.0135, 'gold', '#8a6830', n=8, soft=0, closed=True)
                book_relief()
def book_relief():
    F = 'plain'
    for k in (-1, 1):
        sheet(lambda u, v: (k * 0.215 * (u if k > 0 else 1 - u), 0.03 + v * 0.215 + 0.02 * (u if k > 0 else 1 - u) * 0.4, 0.012 + 0.03 * np.sin(PI * (u if k > 0 else 1 - u) ** 0.7)), 12, 6, F, '#b8a47c', one=True, col=lambda u, v: 1 - 0.3 * np.clip(fbm(np.stack([u * 5, v * 5, 0 * u], 1)), 0, 1))
        for i in range(6): a, b = 0.05 if i else 0.09, rnd(0.8, 0.92); sheet(lambda u, v: (k * 0.215 * (a + (b - a) * (u if k > 0 else 1 - u)), 0.215 - i * 0.03 + v * 0.0085 + 0.008 * (a + (b - a) * (u if k > 0 else 1 - u)), 0.0145 + 0.03 * np.sin(PI * (a + (b - a) * (u if k > 0 else 1 - u)) ** 0.7)), 8, 1, F, '#4a3a28' if i else '#6b2018', one=True)
        board((0.225, 0.23, 0.012), (k * 0.113, 0.135, 0.004), mat='leather', dye='#5a3a1c', b=0.004)
    tube([(0, 0.025, 0.014), (0, 0.25, 0.014)], 0.011, 'leather', '#5a3a1c', n=10, soft=0)
    for d, y in ((-0.13, -0.13), (0, -0.155), (0.13, -0.13)): lathe([(0.062, 0), (0.062, 0.012), (0.055, 0.017), (0.05, 0.013), (0.02, 0.013), (0.014, 0.019), (0, 0.02)], (d, y, 0), (PI / 2, 0, 0), 'gold', '#8a6830', n=32)

def wheel(r, p, dish=0.03):
    """Felloes, spokes and an iron tyre, turning about x."""
    with at(p, (0, 0, PI / 2)):
        hoop(r - 0.045, 0.042, mat='oak', dye='#4a3423', n=8, around=48, squash=(1, 0.75)); lathe([(r - 0.012, -0.028), (r, -0.026), (r, 0.026), (r - 0.012, 0.028)], mat='steel', dye='#565453', n=56, crease=30)
        lathe([(0.0, -0.1), (0.045, -0.1), (0.05, -0.085), (0.062, -0.075), (0.062, -0.05), (0.082, -0.035), (0.085, 0.035), (0.062, 0.05), (0.062, 0.075), (0.045, 0.1), (0.035, 0.112), (0, 0.115)], mat='oak', dye='#3f2d1e', n=26, light=0.4); [hoop(0.064, 0.007, (0, y, 0), mat=IRON, dye=IRONC, n=6, around=26) for y in (-0.062, 0.062)]
        n = 12 if r > 0.45 else 10
        for i in range(n): a = i / n * 2 * PI; c, s = math.cos(a), math.sin(a); tube([(c * 0.07, -dish, s * 0.07), (c * r * 0.5, -dish * 0.5, s * r * 0.5), (c * (r - 0.06), 0, s * (r - 0.06))], [0.022, 0.0165, 0.02], 'oak', LIGHT, n=8, soft=2, squash=(1.0, 0.8))
def coach():
    """A stage coach, its shafts down, looking to +z."""
    R, D = '#4a1c1c', '#361415'
    # The body: sides swelling out and drawn in below.
    def swell(V): y = V[:, 1]; V[:, 0] *= 1 + 0.09 * np.cos(np.clip(y / 0.56, -1, 1) * PI / 2 * 0.95) - 0.12 * np.clip(-y - 0.15, 0, 1); V[:, 2] *= 1 - 0.16 * np.clip(-y - 0.05, 0, 1); return V
    board((1.24, 1.1, 1.92), (0, 1.36, 0), mat='oak polish=0.3', dye=R, b=0.03, step=0.09, bend=swell, chips=0.4, light=0.6, grain=2, aged=0.4)
    board((1.4, 0.07, 2.16), (0, 1.94, 0), mat='leather', dye='#241c18', b=0.03, step=0.1, bend=lambda V: np.stack([V[:, 0], V[:, 1] + 0.055 * (1 - (V[:, 0] / 0.7) ** 2) * (V[:, 1] > 0), V[:, 2]], 1)); [board((0.035, 0.035, 2.18), (s * 0.7, 1.925, 0), mat='gold', dye=GILT, b=0.01, warp=0) for s in (-1, 1)]; [board((1.42, 0.035, 0.035), (0, 1.925, s * 1.08), mat='gold', dye=GILT, b=0.01, warp=0) for s in (-1, 1)]
    for s in (-1, 1):
        with at((s * 0.665, 1.36, 0), (0, s * PI / 2, 0)):
            for x, w in ((-0.66, 0.48), (0, 0.5), (0.66, 0.48)):  # windows with curtains and a lamp behind
                board((w, 0.42, 0.012), (x, 0.24, 0.005), mat='plain', dye='#0f0a08', aged=0); board((w - 0.06, 0.36, 0.006), (x, 0.24, 0.01), mat='plain glow=0.55', dye='#8a4f1e', b=0, aged=0)
                for k in (-1, 1): sheet(lambda u, v: (x + k * ((w / 2 - 0.03) - (1 - u if k > 0 else u) * (w * 0.34) * (1 - 0.65 * np.sin(PI * v) ** 0.7 * (v > 0.12))), 0.42 - v * 0.36, 0.02 + 0.006 * np.sin(u * 28)), 16, 10, 'velvet', '#5a2020', 0.001, crease=80)
                pane(w - 0.05, 0.37, (x, 0.24, 0.032), dye='#d8d0b8'); [board((w + 0.01, 0.028, 0.03), (x, 0.24 + q * 0.2, 0.028), mat='gold', dye=GILT, b=0.008, warp=0) for q in (-1, 1)]; [board((0.028, 0.4, 0.03), (x + q * w / 2, 0.24, 0.028), mat='gold', dye=GILT, b=0.008, warp=0) for q in (-1, 1)]
            for x in (-0.31, 0.31): board((0.016, 1.02, 0.014), (x, -0.0, 0.03), dye='#1d1010', aged=0)
            plate([(-0.27, -0.44), (0.27, -0.44), (0.27, -0.03), (-0.27, -0.03)], 0.016, (0, 0, 0.034), mat='oak polish=0.3', dye=D, b=0.006); [plate([(x - 0.21, -0.3), (x + 0.21, -0.3), (x + 0.21, -0.05), (x - 0.21, -0.05)], 0.012, (0, 0, 0.034), mat='oak polish=0.3', dye=D, b=0.005) for x in (-0.66, 0.66)]
            star((0, -0.23, 0.046), (0, 0, 0), 0.085, 8, 'gold', GILT, 0.008); lathe([(0.012, 0), (0.01, 0.014), (0.02, 0.022), (0.02, 0.03), (0, 0.034)], (0.24, 0.0, 0.03), (PI / 2, 0, 0), BRASS, BRASSC, n=14)
            board((0.42, 0.02, 0.16), (0, -0.7, 0.05), mat=IRON, dye=IRONC, b=0.005, warp=0); [tube([(x, -0.7, 0.03), (x, -0.55, 0.0), (x, -0.47, -0.04)], 0.009, IRON, IRONC, n=7) for x in (-0.17, 0.17)]
        for y in (0.94,): board((0.03, 0.04, 1.8), (s * 0.63, y, 0), mat='gold', dye=GILT, b=0.01, warp=0)
    # Underneath: perch, axles, springs.
    board((0.12, 0.1, 2.1), (0, 0.62, 0.05), dye=DEEP, b=0.012)
    for z, r in ((-0.72, 0.5), (0.85, 0.4)):
        board((1.42, 0.075, 0.09), (0, r + 0.03, z), dye=DEEP, b=0.012); [wheel(r, (s * 0.76, r + 0.03, z)) for s in (-1, 1)]
        for s in (-1, 1):
            for k in range(4): L = 0.36 - k * 0.075; tube([(s * 0.48, r + 0.24 - k * 0.014, z - L), (s * 0.48, r + 0.085 + (3 - k) * 0.012, z), (s * 0.48, r + 0.24 - k * 0.014, z + L)], 0.009, 'steel', '#4a4846', n=8, squash=(2.6, 0.7))
            tube([(s * 0.48, r + 0.24, z - 0.36), (s * 0.48, 0.86, z - 0.34)], 0.012, 'leather', '#2c1c12', n=8, soft=0, squash=(2, 0.6)); tube([(s * 0.48, r + 0.24, z + 0.36), (s * 0.48, 0.86, z + 0.3)], 0.012, 'leather', '#2c1c12', n=8, soft=0, squash=(2, 0.6))
    # The driver's box.
    board((1.1, 0.05, 0.46), (0, 1.3, 1.3), dye=WOOD, b=0.012); board((1.04, 0.1, 0.42), (0, 1.365, 1.3), mat='leather', dye='#3a2418', b=0.04, step=0.06, light=0.2); board((1.1, 0.3, 0.04), (0, 1.56, 1.08), (-0.12, 0, 0), dye=WOOD, b=0.01); board((1.12, 0.05, 0.4), (0, 0.86, 1.38), dye=WOOD, b=0.012); board((1.12, 0.26, 0.035), (0, 0.98, 1.6), (0.35, 0, 0), dye=WOOD, b=0.01)
    for s in (-1, 1): plate([(1.06, 0.84), (1.58, 0.84), (1.56, 1.02), (1.5, 1.3), (1.5, 1.46), (1.4, 1.54), (1.12, 1.62), (1.06, 1.6)], 0.035, (s * 0.55, 0, 0), (0, -PI / 2, 0), 'oak polish=0.3', R, b=0.008)
    tube([(0.5, 1.5, 1.42), (0.52, 1.9, 1.5), (0.56, 2.35, 1.72)], [0.011, 0.008, 0.004], 'oak', '#5f4731', n=7); tube([(0.56, 2.35, 1.72), (0.6, 2.36, 1.9), (0.62, 2.2, 1.98), (0.61, 2.02, 1.99)], 0.003, 'leather', '#2c1c12', n=5)
    # A bracket for the lamp at (0.78, 1.78, 1.12).
    tube([(0.6, 1.5, 1.08), (0.7, 1.52, 1.1), (0.78, 1.56, 1.12), (0.78, 1.63, 1.12)], 0.011, IRON, IRONC, n=8)
    # Luggage under a rope, behind a rail.
    y = 2.0
    for s in (-1, 1): tube([(s * 0.6, y + 0.13, -0.98), (s * 0.6, y + 0.14, 0.0), (s * 0.6, y + 0.13, 0.9)], 0.009, BRASS, BRASSC, n=8); [tube([(s * 0.6, y - 0.03, z), (s * 0.6, y + 0.135, z)], 0.008, BRASS, BRASSC, n=6, soft=0) for z in (-0.95, -0.35, 0.3, 0.88)]
    trunk((0.12, y + 0.01, -0.55), 0.8, 0.34, 0.5, 0.05, '#5a3d28'); trunk((-0.22, y + 0.02, 0.2), 0.56, 0.24, 0.42, -0.15, '#38463c'); lathe([(0, 0), (0.15, 0), (0.155, 0.17), (0.16, 0.175), (0.16, 0.2), (0.15, 0.21), (0, 0.215)], (0.32, y + 0.03, 0.25), mat='leather', dye='#4a3a2c', n=30); sack((0.05, y + 0.02, 0.62), 0.15, 0.4, '#6d6048')
    rope([(-0.6, y + 0.13, -0.8), (-0.29, y + 0.36, -0.7), (0.12, y + 0.365, -0.55), (0.53, y + 0.35, -0.42), (0.6, y + 0.13, -0.25)], 0.008); rope([(-0.6, y + 0.13, -0.3), (-0.3, y + 0.36, -0.45), (0.12, y + 0.366, -0.6), (0.53, y + 0.36, -0.72), (0.6, y + 0.13, -0.85)], 0.008)
    for x in (-0.36, 0.36): tube([(x, 0.62, 1.18), (x, 0.56, 1.6), (x, 0.3, 2.3), (x, 0.09, 2.95), (x, 0.045, 3.1)], [0.034, 0.032, 0.028, 0.026, 0.022], 'oak', LIGHT, n=10); hoop(0.03, 0.006, (x, 0.35, 2.2), (0, 0, 0), IRON, IRONC, n=6, around=16)
    board((0.82, 0.05, 0.06), (0, 0.55, 1.62), dye=DEEP, b=0.01)
def trunk(p, w, h, d, turn, dye):
    with at(p, (0, turn, 0)):
        board((w, h * 0.72, d), (0, h * 0.36, 0), mat='leather', dye=dye, b=0.014, light=0.8); board((w + 0.012, h * 0.27, d + 0.012), (0, h * 0.862, 0), mat='leather', dye=dye, b=0.035, light=0.8)
        for x in (-0.33, 0.33): board((0.04, h + 0.012, d + 0.022), (x * w, h / 2 + 0.003, 0), mat='leather', dye='#241710', b=0.008); [board((0.05, 0.045, 0.012), (x * w, h * 0.6, s * (d / 2 + 0.012)), mat=BRASS, dye=BRASSC, b=0.003, warp=0) for s in (-1, 1)]
        for sx in (-1, 1): [board((0.05, 0.05, 0.05), (sx * (w / 2 - 0.018), 0.022, sz * (d / 2 - 0.018)), mat=BRASS, dye=BRASSC, b=0.01, warp=0) for sz in (-1, 1)]

def signpost():
    """Tells where the coach goes; its board looks to +x."""
    board((0.12, 3.0, 0.12), (0, 1.5, 0), dye='#43301f', b=0.016, warp=0.02, chips=2, dirt=0.5); lathe([(0.085, 0), (0.09, 0.02), (0.05, 0.05), (0.055, 0.075), (0.03, 0.12), (0, 0.15)], (0, 3.0, 0), mat=IRON, dye=IRONC, n=4 if low() else 20, soft=1)
    for i in range(4): a = i * PI / 2 + 0.5; stone((0.2, 0.14, 0.16), (math.cos(a) * 0.14, 0.04, math.sin(a) * 0.14), (0, -a, 0), dye='#5f584d')
    for z in (-0.25, 0.25): board((0.04, 0.04, 0.05), (0.07, 2.78, z), mat=IRON, dye=IRONC, b=0.005)
    beam((0, 2.8, -0.5), (0, 2.8, 0.5), 0.06, dye='#43301f', b=0.01); [beam((0, 2.45, s * 0.03), (0, 2.78, s * 0.36), 0.045, dye='#43301f', b=0.008) for s in (-1, 1)]
    with at((0.085, 2.5, 0), (0, PI / 2, 0)):
        for i in range(3): board((1.0, 0.163, 0.034), (0, -0.166 + i * 0.166, 0), dye='#33261c', chips=1.8, warp=0.005, var=0.12)
        for y in (-0.255, 0.255): board((1.06, 0.035, 0.05), (0, y, 0.004), mat='gold', dye='#8a6830', b=0.01, warp=0.002)
        for x in (-0.515, 0.515): board((0.035, 0.54, 0.05), (x, 0, 0.004), mat='gold', dye='#8a6830', b=0.01, warp=0.002)
        with at((0, 0, 0.03), (PI / 2, 0, 0)):
            hoop(0.17, 0.018, mat='gold', dye='#8f6c32', n=8, around=44); lathe([(0.04, 0), (0.042, 0.018), (0.02, 0.028), (0, 0.03)], mat='gold', dye='#8f6c32', n=22); [tube([(math.cos(a) * 0.03, 0, math.sin(a) * 0.03), (math.cos(a) * 0.165, 0, math.sin(a) * 0.165)], 0.0105, 'gold', '#8f6c32', n=7, soft=0) for a in np.arange(8) * PI / 4]
        for s in (-1, 1): plate([(s * 0.26, 0.05), (s * 0.4, 0), (s * 0.26, -0.05), (s * 0.29, 0)], 0.012, (0, 0, 0.022), mat='gold', dye='#8f6c32', b=0.003)

def soapbox():
    """0.62 by 0.5, its top at 0.465."""
    for s in (-1, 1): [board((0.62, 0.128, 0.022), (rnd(-0.005, 0.005), 0.09 + i * 0.134, s * 0.245), (0, 0, rnd(-0.008, 0.008)), dye=pick(WOOD, LIGHT), chips=2, warp=0.004) for i in range(3)]; [board((0.022, 0.128, 0.46), (s * 0.297, 0.09 + i * 0.134, 0), dye=pick(WOOD, LIGHT), chips=2, warp=0.004) for i in range(3)]
    for x in (-0.26, 0.26): [board((0.05, 0.4, 0.05), (x, 0.21, z), dye=DEEP) for z in (-0.21, 0.21)]; [nail((x, 0.09 + i * 0.134 + k * 0.03, 0.2565), size=0.008) for i in range(3) for k in (-1, 1)]
    for i in range(4): board((0.68, 0.03, 0.137), (rnd(-0.008, 0.008), 0.45, -0.21 + i * 0.14), dye=LIGHT, chips=2, warp=0.003, var=0.18, dirt=0.5)
    board((0.5, 0.4, 0.38), (0, 0.22, 0), mat='plain', dye='#0c0806', aged=0)
def handbell():
    """Held by its handle, about 0.02 below 0; the mouth is down."""
    lathe([(0.0085, -0.085), (0.0115, -0.07), (0.009, -0.055), (0.0145, -0.02), (0.0135, 0.015), (0.0085, 0.03), (0.0125, 0.042), (0, 0.052)], mat='walnut', dye='#5a3a26', n=18, soft=3); lathe([(0.012, -0.095), (0.013, -0.082), (0.009, -0.078)], mat=BRASS, dye=BRASSC, n=16)
    lathe([(0, -0.092), (0.02, -0.093), (0.035, -0.102), (0.042, -0.125), (0.047, -0.155), (0.057, -0.18), (0.071, -0.196), (0.072, -0.2), (0.067, -0.2), (0.052, -0.18), (0.041, -0.15), (0.034, -0.11), (0, -0.1)][::-1], mat='brass polish=0.7', dye='#a8803a', n=40, soft=3, crease=50); tube([(0, -0.1, 0), (0.004, -0.185, 0)], 0.003, IRON, IRONC, n=5, soft=0); ball(0.013, (0.004, -0.193, 0), mat=IRON, dye=IRONC, n=12)
def charter():
    """A gilt frame with glass for a sheet of 0.62 by 0.8 at z 0.02."""
    board((0.72, 0.9, 0.016), (0, 0, 0), mat='walnut', dye='#2c1c12', aged=0)
    for off, inner, dep, c, m in ((0.355, 0, 0.03, GILT, 'gold polish=0.35'), (0.385, 1, 0.05, '#8f6c32', 'gold'), (0.41, 2, 0.032, '#3a2418', 'walnut')):
        w = (0.02, 0.034, 0.022)[inner]; H = off + 0.09
        for s in (-1, 1): board((2 * off + w, w, dep), (0, s * H, 0.012), mat=m, dye=c, b=0.008, warp=0, aged=0.3); board((w, 2 * H - w, dep), (s * off, 0, 0.012), mat=m, dye=c, b=0.008, warp=0, aged=0.3)
    for sx in (-1, 1):  # leaves at the corners
        for sy in (-1, 1):
            with at((sx * 0.385, sy * 0.475, 0.04), (0, 0, math.atan2(sy, sx) - PI / 2)):
                for a in (-0.95, -0.5, 0, 0.5, 0.95): plate([(0, 0), (0.014, 0.03), (0.01, 0.058), (0, 0.072), (-0.01, 0.058), (-0.014, 0.03)], 0.009, (0, -0.022, 0.003 * (a == 0)), (0, 0, a), 'gold polish=0.3', GILT, b=0.003)
                ball((0.013, 0.013, 0.008), (0, -0.018, 0.007), mat='gold polish=0.4', dye=GILT, n=12)
    pane(0.69, 0.87, (0, 0, 0.032), dye='#d8e2e0')
    tube([(-0.2, 0.5, 0), (0, 0.66, -0.012), (0.2, 0.5, 0)], 0.003, 'straw', '#8a7448', n=5, soft=1); ball(0.012, (0, 0.655, -0.005), mat=BRASS, dye=BRASSC, n=12)
def over_door(painted):
    """The board over the door, 2.2 by 0.45, its face at 0."""
    def make():
        for i in range(3): board((2.2 + rnd(-0.03, 0.02) * (not painted), 0.147, 0.04), (0, -0.15 + i * 0.15, -0.0235), mat='oak', dye='#33181a' if painted else pick('#5c4632', '#523d2b', '#664d36'), chips=0.6 if painted else 2.4, warp=0.001 if painted else 0.003, var=0.05 if painted else 0.15)
        for x in (-0.85, 0.85): board((0.07, 0.5, 0.03), (x, 0, -0.058), dye=DEEP)
        if painted:
            for y in (-0.24, 0.24): board((2.3, 0.045, 0.06), (0, y, -0.008), mat='gold', dye='#8a6830', b=0.012, warp=0.001); board((2.24, 0.012, 0.05), (0, y * 0.89, 0), mat='walnut', dye='#2c1c12', b=0.003, warp=0)
            for x in (-1.13, 1.13): board((0.045, 0.52, 0.06), (x, 0, -0.008), mat='gold', dye='#8a6830', b=0.012, warp=0.001)
            for sx in (-1, 1):
                for sy in (-1, 1): board((0.075, 0.075, 0.07), (sx * 1.13, sy * 0.24, -0.006), mat='gold', dye='#99753a', b=0.014, warp=0); star((sx * 1.13, sy * 0.24, 0.033), (0, 0, 0), 0.026, 4, 'gold polish=0.3', GILT, 0.008)
            for s in (-1, 1): q = np.linspace(0, 5.6, 26); tube([(s * (0.06 + 0.055 * a), 0.262 + 0.03 * math.sin(a * 1.1), 0) for a in q], [0.014 - 0.008 * i / 25 for i in range(26)], 'gold', '#8a6830', n=8, soft=0)
            ball((0.05, 0.05, 0.022), (0, 0.29, 0), mat='gold', dye=GILT, n=20)
        else:
            for x in (-0.85, 0.85): [nail((x + rnd(-0.01, 0.01), -0.15 + i * 0.15 + s * 0.035, -0.003), size=0.011) for i in range(3) for s in (-1, 1)]
    return make

ALL = dict(loft=(loft, dict(floor=False, wall=STORE, reach=0.3)), feast=(feast, dict(floor=False, reach=0.12)), vault=(vault, dict(reach=0.25)), chute=(chute, dict(grime=0.4)), abacus=(abacus, dict(reach=0.08)), plinth=(plinth, dict(strength=0.5)), bell=(bell, dict(floor=False, reach=0.12)),
    cabinet0=(cabinet(1.0), dict(floor=False, wall=-0.001)), cabinet1=(cabinet(1.1), dict(floor=False, wall=-0.001)), cabinet2=(cabinet(1.5), dict(floor=False, wall=-0.001)), sign=(sign, dict(floor=False, reach=0.12)), coach=(coach, dict(grime=0.5, reach=0.35)), signpost=(signpost, dict(grime=0.4)), soapbox=(soapbox, dict(grime=0.4)), handbell=(handbell, dict(floor=False, reach=0.05)),
    charter=(charter, dict(floor=False, wall=-0.02, reach=0.08)), over_door_bare=(over_door(False), dict(floor=False, reach=0.1)), over_door_painted=(over_door(True), dict(floor=False, reach=0.1)))
for name, (fn, k) in ALL.items(): both(name, fn, **k)
write('furniture_bought')
