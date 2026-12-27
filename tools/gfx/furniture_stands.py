"""Shelves of every kind, each in the usual length and with a third column: public/gfx/models/furniture_stands.glb. Run with `python tools/gfx/furniture_stands.py [start of a node name…]`."""
from furniture_parts import *

BOARDS = (0.32, 0.98, 1.64)
def ways(wide): return (-1.165, -0.395, 0.395, 1.165) if wide else (-1.165, 0.0, 1.165)
def shelf_top(y, mat, dye, front=0.33, n=3, thick=0.034, slats=False, w=2.32, **k):
    """Boards lengthwise, their upper side exactly at y, where goods stand."""
    d = 0.66; g = 0.026 if slats else 0.004; n = 6 if slats else n
    for i in range(n): board((w, thick, d / n - g), (0, y - thick / 2, front - d * (i + 0.5) / n), mat=mat, dye=dye, warp=0.0016, var=0.13, **k)

def plain(wide):
    B, F, T, K = '#654a31', '#4c3624', '#7a5c40', '#3a2a1c'
    planks(9, 2.3, 2.2, 0.022, (0, 1.12, -0.325), dye=K, uneven=0.0, warp=0.004, var=0.22, gap=0.005)
    for y in (0.62, 1.3, 1.95): board((2.3, 0.05, 0.02), (0, y, -0.345), dye=K)
    X = ways(wide)
    for x in X:
        end = abs(x) > 1
        for z in (-0.285, 0.29): board((0.078 if end else 0.056, 2.22, 0.075), (x, 1.12, z), dye=F, b=0.012, warp=0.006)
        for y in BOARDS + (2.2,): board((0.045, 0.06, 0.52), (x, y - 0.066, 0.0), dye=F)
        if end:
            planks(3, 0.5, 2.1, 0.02, (x, 1.12, 0), (0, PI / 2, 0), dye=B, warp=0.003)
            for y in BOARDS: board((0.03, 0.04, 0.045), (x + math.copysign(0.045, x), y - 0.03, 0.2), dye=T, b=0.006)  # the tenon comes through
        else: beam((x, 0.36, -0.24), (x, 0.9, 0.24), 0.028, 0.03, dye=F); beam((x, 1.02, 0.24), (x, 1.56, -0.24), 0.028, 0.03, dye=F)
    for y in BOARDS:
        shelf_top(y, 'oak', B); board((2.3, 0.05, 0.022), (0, y - 0.026, 0.341), dye=T, b=0.007, chips=1.0)
        for x in X:
            if not low(): lathe([(0.009, 0), (0.0085, 0.006), (0, 0.009)], (x, y - 0.026, 0.351), (PI / 2, 0, 0), dye='#a87d4c', n=8); nail((x + 0.05 * (1 if x < 1 else -1), y - 0.022, 0.352), size=0.007)
    arch(-1.13, 1.13, 0.25, 0.17, 0.325, 0.024, 'oak', F, pointed=False, foot=0.09)
    for i, x in enumerate(X[:-1]): m = (x + X[i + 1]) / 2; board((0.05, 0.21, 0.05), (m, 0.105, -0.05), dye=F)
    for w, h, d, y, c in ((2.46, 0.035, 0.7, 2.222, F), (2.52, 0.03, 0.73, 2.253, T), (2.58, 0.045, 0.76, 2.29, B)): board((w, h, d), (0, y, 0.01), dye=c, b=0.012, chips=1.0, warp=0.004)
    planks(3, 0.7, 2.5, 0.02, (0, 2.305, 0.01), (PI / 2, 0, PI / 2), dye=B)

def arms(wide):
    B, F, K = '#443325', '#2f241b', '#3f1b19'
    X = ways(wide)
    for i in range(len(X) - 1):  # leather, stretched and studded
        a, b = X[i], X[i + 1]; w, m = b - a, (a + b) / 2
        for j, (lo, hi) in enumerate(((0.34, 0.95), (1.0, 1.61), (1.66, 2.2))):
            sheet(lambda u, v: (m + (u - 0.5) * w, lo + v * (hi - lo), -0.305 + 0.016 * np.abs(np.sin(u * 4 * PI + v * 2 * PI) * np.sin(u * 4 * PI - v * 2 * PI)) ** 0.5), 28, 16, 'leather', K, one=True, crease=80)
            if not low():
                for p in range(5):
                    for q in range(5):
                        if (p + q) % 2 == 0 and 0 < p < 4 and 0 < q < 4: rivet((m + (p / 4 - 0.5) * w, lo + q / 4 * (hi - lo), -0.3), size=0.009, mat=BRASS, dye=BRASSC)
    planks(6, 2.32, 2.2, 0.02, (0, 1.12, -0.335), dye=F)
    for x in X:
        end = abs(x) > 1; s = math.copysign(1, x)
        for z in (-0.285, 0.285): board((0.086 if end else 0.06, 2.24, 0.085), (x, 1.12, z), dye=F, b=0.008, warp=0.003)
        if end:
            planks(3, 0.5, 2.1, 0.024, (x, 1.12, 0), (0, PI / 2, 0), dye=B)
            with at((x + s * 0.0445, 0, 0), (0, s * PI / 2, 0)):
                for y in (0.45, 1.12, 1.85): strap(-0.32, 0.32, y, 0, 0.04, studs=5, tip=False)
        else: board((0.03, 2.1, 0.5), (x, 1.12, 0), dye=B)
        for y in BOARDS + (2.2,):
            if end: corner(x + s * 0.043, y - 0.07, 0.328, 0.11, 0.03, -s, 1 if y < 2 else -1)
            else: board((0.07, 0.09, 0.006), (x, y - 0.02, 0.33), mat=IRON, dye=IRONC, b=0.002, warp=0); [rivet((x + k * 0.022, y - 0.02 + j * 0.03, 0.334), size=0.006) for k in (-1, 1) for j in (-1, 1)]
    for y in BOARDS:
        shelf_top(y, 'oak', B); board((2.24, 0.05, 0.012), (0, y - 0.0265, 0.337), mat=IRON, dye='#4e4e52', b=0.004, warp=0.001, chips=1.0)
        for i in range(12): rivet((-1.02 + i * 0.1855, y - 0.0265, 0.343), size=0.0065)
    board((2.36, 0.2, 0.05), (0, 0.15, 0.3), dye=F); board((2.42, 0.06, 0.7), (0, 0.03, 0.0), dye=F, b=0.012)
    for w, h, d, y in ((2.44, 0.06, 0.7, 2.24), (2.56, 0.06, 0.76, 2.3)): board((w, h, d), (0, y, 0.01), dye=F, b=0.014)
    board((2.5, 0.03, 0.014), (0, 2.3, 0.395), mat=IRON, dye=IRONC, b=0.004, warp=0)
    for x in (-1.2, 1.2):  # spear points at the corners
        lathe([(0.03, 2.33), (0.034, 2.345), (0.016, 2.36), (0.013, 2.4), (0.024, 2.415), (0.011, 2.43), (0.0, 2.44)], (x, 0, 0.3), mat=IRON, dye=IRONC, n=14); plate([(0, 0.13), (-0.028, 0.045), (-0.008, 0), (0.008, 0), (0.028, 0.045)], 0.012, (x, 2.43, 0.3), mat='steel polish=0.6', dye='#8d949a', b=0.005)
    plate([(-0.4, 2.33), (0.4, 2.33), (0.3, 2.44), (0.16, 2.5), (0, 2.52), (-0.16, 2.5), (-0.3, 2.44)], 0.045, (0, 0, 0.23), mat='oak', dye=B, b=0.008)
    for s in (-1, 1):
        with at((s * 0.29, 2.41, 0.268 + (s + 1) * 0.007), (0, 0, s * 0.98)): sword(0.66)
    a = [(0.0, 0.052), (0.05, 0.047), (0.11, 0.034), (0.15, 0.016), (0.163, 0.006)]
    with at((0, 2.555, 0.285), (PI / 2, 0, 0)):
        quarter = lambda x, y, z: (1, 1, 1) if x * z > 0 else (2.6, 2.1, 1.35)
        lathe([(0, 0), (0.165, 0.0)] + a[::-1], mat='leather', dye='#5c1b1c', n=48, col=quarter, crease=50); hoop(0.163, 0.009, (0, 0.008, 0), mat=IRON, dye='#77787a', n=8, around=44, squash=(1, 1))
        lathe([(0.05, 0.044), (0.052, 0.05), (0.038, 0.058), (0.03, 0.078), (0.0, 0.086)], mat='steel polish=0.6', dye='#8d949a', n=24, soft=2)
        for i in range(14): t = i / 14 * 2 * PI; rivet((math.cos(t) * 0.15, 0.018, math.sin(t) * 0.15), (-PI / 2, 0, 0), size=0.008, mat=BRASS, dye=BRASSC)

def column(x, z, y0, y1, r=0.028, mat='oak', dye='#4d6052', twist=0, light=0.5):
    """A turned post with base, rings and cap; `twist` winds it like rope."""
    h = y1 - y0; p = [(r * 1.5, 0), (r * 1.5, 0.035), (r * 1.15, 0.045), (r * 1.4, 0.06), (r * 0.8, 0.078)]; mid = [(r * (0.86 + 0.24 * math.sin(PI * t) ** 0.8), 0.08 + (h - 0.16) * t) for t in np.linspace(0, 1, 40 if twist else 7)]; q = [(r * 0.8, h - 0.078), (r * 1.4, h - 0.06), (r * 1.15, h - 0.045), (r * 1.5, h - 0.035), (r * 1.5, h)]
    def wind(V):
        y = V[:, 1]; k = np.clip((y - 0.09) / 0.03, 0, 1) * np.clip((h - 0.09 - y) / 0.03, 0, 1); a = np.arctan2(V[:, 2], V[:, 0]); f = 1 + k * 0.17 * np.cos(2 * a - y / h * twist * 2 * PI); return V * np.stack([f, 0 * f + 1, f], 1)
    lathe(p + mid + q, (x, y0, z), mat=mat, dye=dye, n=24, shape=wind if twist and not low() else None, light=light, crease=35)

def potions(wide):
    B, F, K, G = '#445248', '#344139', '#262f2a', '#5f6e5c'
    X = ways(wide); worn = dict(light=1.1, chips=1.2, dirt=0.4)
    planks(10, 2.3, 2.2, 0.02, (0, 1.12, -0.33), dye=K, var=0.12)
    if not low():
        for i in range(26): star((rnd(-1.05, 1.05), pick(0.5, 0.75, 1.15, 1.4, 1.8, 2.05) + rnd(-0.08, 0.08), -0.317), (0, 0, rnd(0, 1)), rnd(0.012, 0.026), 5 if i % 3 else 4, 'gold', '#9c7a38', 0.003)
    for x in X:
        end = abs(x) > 1; s = math.copysign(1, x)
        board((0.07, 2.22, 0.05), (x, 1.12, -0.29), dye=F, **worn)
        for a, b in ((0.0, 0.27), (0.32, 0.93), (0.98, 1.59), (1.64, 2.2)):
            if a > 0: column(x, 0.292, a, b, 0.026 if end else 0.021, 'oak', G)
            else: board((0.085, b, 0.085), (x, b / 2, 0.285), dye=F, **worn)
        if end:
            board((0.026, 2.18, 0.5), (x, 1.12, -0.03), dye=B, **worn)
            for a, b in ((0.42, 0.86), (1.08, 1.52), (1.74, 2.1)): board((0.012, b - a, 0.34), (x + s * 0.017, (a + b) / 2, -0.03), dye=G, b=0.01, **worn)
        else: board((0.022, 2.18, 0.46), (x, 1.12, -0.05), dye=B, **worn)
    for y in BOARDS:
        shelf_top(y, 'oak', B, light=1.0); board((2.42, 0.052, 0.03), (0, y - 0.027, 0.345), dye=G, b=0.012, **worn); board((2.4, 0.016, 0.02), (0, y - 0.058, 0.338), dye=F, b=0.006, **worn)
        # A brass rail keeps bottles from walking off.
        tube([(-1.13, y + 0.052, 0.342), (0, y + 0.051, 0.342), (1.13, y + 0.052, 0.342)], 0.0042, BRASS, BRASSC, n=8, soft=2)
        for i in range(13): lathe([(0.007, 0), (0.0035, 0.008), (0.003, 0.03), (0.0055, 0.044), (0.006, 0.052), (0.004, 0.058), (0, 0.062)], (-1.128 + i * 0.188, y - 0.001, 0.342), mat=BRASS, dye=BRASSC, n=8)
    for top in (0.936, 1.596, 2.215):
        for i in range(len(X) - 1): arch(X[i] + 0.022, X[i + 1] - 0.022, top, 0.115 if wide else 0.135, 0.318, 0.018, 'oak', G, foot=0.02)
    board((2.4, 0.2, 0.04), (0, 0.14, 0.31), dye=F, **worn); board((2.46, 0.07, 0.7), (0, 0.035, 0.005), dye=F, b=0.014, **worn)
    for i in range(6): board((0.33, 0.1, 0.012), (-0.95 + i * 0.38, 0.15, 0.333), dye=G, b=0.009, **worn)
    for w, h, d, y, c in ((2.44, 0.04, 0.7, 2.235, G), (2.5, 0.03, 0.73, 2.268, F), (2.58, 0.045, 0.77, 2.303, B)): board((w, h, d), (0, y, 0.01), dye=c, b=0.013, **worn)
    # On top: a still, books, jars and a crescent.
    y = 2.326
    with at((0.05, y, 0.06)):
        for i in range(3): a = i * 2.09 + 0.5; tube([(math.cos(a) * 0.1, 0, math.sin(a) * 0.1), (math.cos(a) * 0.075, 0.08, math.sin(a) * 0.075)], 0.006, IRON, IRONC, n=6)
        hoop(0.08, 0.006, (0, 0.08, 0), mat=IRON, dye=IRONC); bottle((0, 0.082, 0), 0.3, 0.12, '#2f6b4c', 0.55, stop=False)
        tube([(0, 0.375, 0), (0.0, 0.42, 0), (0.08, 0.455, 0), (0.24, 0.38, 0), (0.38, 0.19, 0)], [0.026, 0.034, 0.026, 0.013, 0.008], 'copper polish=0.4', '#9a5a38', n=16, soft=8)
        bottle((0.39, 0, 0), 0.19, 0.055, '#5f7d3a', 0.35, stop=False)
    x = books(-1.0, y, 0.12, 6, 0.2, 0.14); jar((-0.55, y, 0.05), 0.19, 0.065, '#5d6d68'); jar((-0.38, y, 0.12), 0.12, 0.045, '#8a7a5f'); bottle((0.78, y, 0.12), 0.17, 0.045, '#6a3c7a', 0.7); bottle((0.9, y, 0.02), 0.22, 0.045, '#8a6a22', 0.5, 'tall'); jar((1.05, y, 0.1), 0.15, 0.055, '#4f5d70', 'wood')

def food(wide):
    B, F, T, K = '#7d6344', '#654d34', '#8f7452', '#55402b'
    X = ways(wide)
    planks(12, 2.3, 2.16, 0.016, (0, 1.12, -0.328), dye=K, gap=0.014, var=0.2)
    for y in (0.6, 1.28, 1.95): board((2.3, 0.045, 0.02), (0, y, -0.347), dye=F)
    for x in X:
        end = abs(x) > 1
        for z in (-0.29, 0.29): board((0.066 if end else 0.05, 2.24, 0.062), (x, 1.12, z), dye=F, b=0.014)
        if end:
            for i in range(9): board((0.014, 0.05, 0.54), (x, 0.42 + i * 0.205, 0), dye=T)
        else:
            for y in BOARDS: board((0.02, 0.12, 0.52), (x, y + 0.08, 0), dye=T)
        for y in BOARDS + (2.2,): board((0.036, 0.05, 0.54), (x, y - 0.062, 0), dye=F)
    for k, y in enumerate(BOARDS):
        shelf_top(y, 'oak', B, slats=True, thick=0.026); board((2.38, 0.045, 0.02), (0, y - 0.024, 0.338), dye=T, b=0.007)
        # Linen with a cut edge over the front.
        for i in range(len(X) - 1):
            a, b = X[i] + 0.04, X[i + 1] - 0.04; n = max(4, round((b - a) / 0.11)); c = ('#a89a7c', '#86453a')[(i + k) % 2]
            sheet(lambda u, v: (a + (b - a) * u, y + 0.0035 - np.where(v > 0.45, (v - 0.45) / 0.55 * (0.06 + 0.035 * np.abs(np.sin(u * n * PI)) ** 0.7), 0), 0.2 + 0.156 * np.minimum(v / 0.45, 1) + 0.004 * np.sin(u * 23)), n * 8, 8, 'linen', c, 0.002, crease=70)
    board((2.34, 0.16, 0.03), (0, 0.2, 0.3), dye=F); board((2.4, 0.05, 0.68), (0, 0.095, 0), dye=F)
    for x in X: board((0.08, 0.075, 0.6), (x, 0.037, 0), dye=K, b=0.012)
    board((2.48, 0.05, 0.72), (0, 2.265, 0), dye=T, b=0.012); board((2.4, 0.05, 0.05), (0, 2.6, -0.28), dye=F)
    for x in (-1.165, 0, 1.165): board((0.05, 0.36, 0.05), (x, 2.45, -0.28), dye=F); beam((x, 2.61, -0.28), (x, 2.37, 0.68), 0.035, 0.04, dye=F)
    board((2.42, 0.035, 0.035), (0, 2.38, 0.69), dye=F)
    # Striped cloth: hangs a little between its poles, with a scalloped edge.
    n = 11
    for i in range(n):
        a, b = -1.26 + i * 2.52 / n, -1.26 + (i + 1) * 2.52 / n; c = '#a4957a' if i % 2 else '#6f2c24'
        def f(u, v):
            x = a + (b - a) * u; sag = 0.035 * np.sin((x + 1.165) / 1.165 * PI) ** 2; t = np.minimum(v / 0.82, 1); e = np.maximum(v - 0.82, 0) / 0.18; return x, 2.64 - 0.25 * t - sag * np.sin(t * PI) - e * (0.075 + 0.05 * np.sin(u * PI)) , -0.3 + 1.03 * t + 0.012 * e + 0.01 * np.sin(x * 14 + 1) * e
        sheet(lambda u, v: f(u, v), 8, 22, 'linen', c, 0.003, crease=70, var=0.05)
    # Onions and garlic on strings.
    for x, kind in ((-1.235, 0), (1.235, 1)):
        rope([(x, 2.2, 0.31), (x, 1.9, 0.335), (x, 1.42, 0.34)], 0.006)
        for i in range(9 if not low() else 5):
            y = 2.05 - i * (0.075 if not low() else 0.14); a = i * 2.4; q = (x + math.cos(a) * 0.026, y, 0.34 + math.sin(a) * 0.022); c = ('#9a5a26', '#c9bda0')[kind]
            lathe([(0, -0.036), (0.02, -0.032), (0.034, -0.01), (0.03, 0.014), (0.012, 0.032), (0.005, 0.05), (0.003, 0.07)], q, (0.5 * math.sin(a), 0, -0.6 * math.cos(a)), 'wax wet=0.2' if kind else 'plain wet=0.35', c, n=14, soft=3, var=0.2, crease=80)

def bins(wide):
    B, F, T, K = '#5c5142', '#463d32', '#736650', '#342d25'
    X = ways(wide)
    planks(7, 2.32, 2.2, 0.026, (0, 1.12, -0.325), mat='oak', dye=K, warp=0.006, var=0.2, gap=0.007)
    for x in X:
        end = abs(x) > 1; s = math.copysign(1, x)
        for z in (-0.28, 0.27): board((0.095 if end else 0.062, 2.25, 0.09), (x, 1.12, z), mat='oak', dye=F, b=0.014, warp=0.009)
        planks(3, 0.48, 2.1, 0.026, (x, 1.12, 0), (0, PI / 2, 0), mat='oak', dye=B, warp=0.004)
    for y in BOARDS:
        shelf_top(y, 'oak', B, thick=0.045)
        for i in range(len(X) - 1):  # high fronts, leaning out, bound with iron
            a, b = X[i] + 0.012, X[i + 1] - 0.012; w = b - a; m = (a + b) / 2
            with at((m, y + 0.04, 0.342), (0.1, 0, 0)):
                board((w, 0.185, 0.026), dye=T, mat='oak', chips=1.6, b=0.008, warp=0.005); board((w + 0.004, 0.022, 0.034), (0, 0.088, 0), mat=IRON, dye='#525254', b=0.005, warp=0.001, chips=1.0)
                for s in (-1, 1): plate([(s * w / 2, -0.09), (s * (w / 2 - 0.04), -0.09), (s * (w / 2 - 0.04), 0.08), (s * w / 2, 0.08)], 0.005, (0, 0, 0.0155), mat=IRON, dye='#45413f'); [rivet((s * (w / 2 - 0.02), k, 0.018), size=0.007) for k in (-0.06, 0.0, 0.055)]
                for s in (-1, 1): tube([(s * 0.09, -0.012, 0.012), (s * 0.07, -0.03, 0.032), (0, -0.043, 0.036), (-s * 0.005, -0.043, 0.036)], 0.007, 'straw', '#8a7448', n=8, soft=5) if w > 0.9 else None
    board((2.42, 0.24, 0.05), (0, 0.13, 0.3), mat='oak', dye=F, b=0.012, warp=0.006); board((2.36, 0.1, 0.6), (0, 0.05, 0), mat='oak', dye=K)
    for i in range(4): board((2.6, 0.055, 0.19), (0, 2.275 + rnd(-0.004, 0.004), -0.27 + i * 0.19), mat='oak', dye=B, b=0.012, warp=0.008, var=0.2, chips=1.5)
    y = 2.3
    for x, z, s, c in ((-0.32, 0.05, 0.13, '#5d5650'), (-0.12, 0.14, 0.09, '#4a4540'), (-0.17, -0.06, 0.11, '#6b5a4c'), (-0.46, 0.17, 0.07, '#75685a')): ore((x, y + s * 0.62, z), s, c)
    sack((0.45, y, 0.02), 0.17, 0.4); sack((0.83, y, 0.05), 0.15, 1.4, '#665a45', tied=False, open_=('dirt', '#4a3a2a')); coil((-0.86, y, 0.04), 0.14, 0.013, 5)

def case(wide):
    B, F, K = '#45241b', '#331913', '#1d2940'
    X = ways(wide)
    for i in range(len(X) - 1):
        a, b = X[i], X[i + 1]
        for lo, hi in ((0.33, 0.95), (0.99, 1.61), (1.65, 2.2)):
            sheet(lambda u, v: (a + (b - a) * u, lo + (hi - lo) * v, -0.3 + 0.012 * np.sin(u * (b - a) * 60) * (0.4 + 0.6 * v)), 60, 6, 'velvet', K, one=True, crease=80)
    planks(5, 2.3, 2.2, 0.02, (0, 1.12, -0.335), mat='wood', dye=F)
    for x in X:
        end = abs(x) > 1; s = math.copysign(1, x); board((0.06, 2.22, 0.06), (x, 1.12, -0.285), mat='wood', dye=F)
        for a, b in ((0.32, 0.93), (0.98, 1.59), (1.64, 2.2)):
            column(x, 0.285, a, b, 0.027 if end else 0.02, 'wood', B, twist=2.5)
            for y in (a + 0.066, b - 0.066): hoop(0.03 if end else 0.022, 0.0045, (x, y, 0.285), mat=GOLD, dye='#a87b30', n=6, around=22)
        if end:
            for y in BOARDS + (2.2,): board((0.045, 0.05, 0.56), (x, y - 0.03, 0), mat='wood', dye=F)
            for a, b in ((0.32, 0.93), (0.98, 1.59), (1.64, 2.15)):
                pane(0.53, b - a, (x, (a + b) / 2, 0), (0, PI / 2, 0), '#c4d6da'); beam((x, a, 0), (x, b, 0), 0.01, 0.012, mat=BRASS, dye=BRASSC)
        else: pane(0.55, 2.0, (x, 1.25, 0), (0, PI / 2, 0), '#c4d6da')
    for y in BOARDS:
        shelf_top(y, 'wood', B, n=2, dirt=0.15)
        for i in range(len(X) - 1):  # velvet to stand on
            a, b = X[i] + 0.045, X[i + 1] - 0.045; sheet(lambda u, v: (a + (b - a) * u, 0 * u + y + 0.003, 0.3 - 0.58 * v), 6, 5, 'velvet', '#2b3d5e', one=True)
        board((2.42, 0.05, 0.024), (0, y - 0.027, 0.341), mat='wood', dye=B, b=0.01); board((2.4, 0.012, 0.012), (0, y - 0.018, 0.354), mat=GOLD, dye='#a87b30', b=0.004, warp=0); board((2.4, 0.007, 0.009), (0, y - 0.04, 0.353), mat=GOLD, dye='#a87b30', b=0.003, warp=0)
    board((2.38, 0.2, 0.05), (0, 0.16, 0.29), mat='wood', dye=F); board((2.48, 0.07, 0.72), (0, 0.035, 0.005), mat='wood', dye=B, b=0.018); board((2.42, 0.03, 0.68), (0, 0.085, 0.005), mat='wood', dye=F, b=0.01)
    k = len(X) - 1
    for i in range(k): m, w = (X[i] + X[i + 1]) / 2, X[i + 1] - X[i] - 0.12; board((w, 0.12, 0.014), (m, 0.185, 0.317), mat='wood', dye=B, b=0.011); [board((w - 0.05, 0.006, 0.006), (m, 0.185 + s * 0.04, 0.325), mat=GOLD, dye='#a87b30', b=0.002, warp=0) for s in (-1, 1)]
    for w, h, d, y, c in ((2.42, 0.035, 0.69, 2.215, B), (2.47, 0.03, 0.72, 2.247, F), (2.53, 0.025, 0.75, 2.273, B), (2.6, 0.05, 0.79, 2.31, B)): board((w, h, d), (0, y, 0.01), mat='wood', dye=c, b=0.014, warp=0.002)
    board((2.54, 0.012, 0.012), (0, 2.283, 0.388), mat=GOLD, dye='#a87b30', b=0.004, warp=0)
    if not low():
        for i in range(37): board((0.034, 0.024, 0.016), (-1.188 + i * 0.066, 2.247, 0.375), mat='wood', dye=B, b=0.004, warp=0)
    # A broken pediment with a glass globe in the gap.
    for s in (-1, 1):
        t = np.linspace(0, 1, 16 if not low() else 6); top = [(s * (0.62 - 0.5 * x), 2.36 + 0.17 * x ** 1.4 + 0.02) for x in t]; plate([(s * 0.62, 2.334), *top, (s * 0.12, 2.334)], 0.04, (0, 0, 0.25), mat='wood', dye=B, b=0.006); tube([(x, y + 0.004, 0.258) for x, y in top], 0.0125, 'wood', B, n=10, soft=1); tube([(x, y - 0.018, 0.274) for x, y in top], 0.004, GOLD, '#a87b30', n=6, soft=1)
        c = np.linspace(0, 4.2, 26); tube([(s * (0.12 + 0.03 - 0.03 * math.cos(q) * (1 - q / 6.5)), 2.55 + 0.03 * math.sin(q) * (1 - q / 6.5) - 0.0, 0.258) for q in c], 0.011, GOLD, '#a87b30', n=8, soft=0)
        for z in (0.3,): lathe([(0.036, 0), (0.036, 0.012), (0.016, 0.026), (0.034, 0.06), (0.04, 0.085), (0.024, 0.118), (0.01, 0.13), (0.015, 0.142), (0.006, 0.162), (0, 0.175)], (s * 1.2, 2.334, z), mat=GOLD, dye='#a87b30', n=24, soft=3)
    lathe([(0.06, 2.334), (0.06, 2.35), (0.025, 2.365), (0.02, 2.4), (0.045, 2.425), (0.05, 2.435), (0.04, 2.44)], (0, 0, 0.25), mat=GOLD, dye='#a87b30', n=24, soft=2); ball(0.062, (0, 2.485, 0.25), mat='ceramic wet=1', dye='#2c5566', n=28, var=0)

for kind, fn in (('plain', plain), ('arms', arms), ('potions', potions), ('food', food), ('bins', bins), ('case', case)):
    for wide in (False, True): both(kind + ('-wide' if wide else ''), lambda: fn(wide), wall=-0.36, reach=0.3, grime=0.45)
write('furniture_stands')
