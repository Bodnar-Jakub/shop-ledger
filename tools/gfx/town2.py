"""The rest of the town: the rival's shop, walls and fences, what stands far behind, and the cobbled street. Run through town.py. Places are the game's own (src/sim/layout.ts)."""
from town import *

FRONT, EAST = 7, 9
def boards(h, x0, x1, z0, z1, y, colour, wide=0.19, down=False, mat='floorboards'):
    """A floor or a ceiling of planks along z."""
    n = max(1, round((x1 - x0) / wide)); w = (x1 - x0) / n
    for i in range(n):
        x = x0 + w * (i + 0.5); cut = z0 + (z1 - z0) * h.rng.random()
        for a, b in ((z0, cut), (cut, z1)):
            if b - a > 0.05: h.beam((x, y, a + 0.002), (x, y, b - 0.002), w - 0.006, 0.03, paint('oak', colour, 0.75 + h.rng.random() * 0.5), out=(0, -1 if down else 1, 0), cham=0.3, back=False, seg=3)
def rival_(low):
    h = House(71, low); h.wood = '#2a1d15'; L, R, B, F = 15, 23, 2.6, 7; X0, X1, Z0, Z1 = L - 0.13, R + 0.13, B - 0.13, F + 0.08; wall = '#8c7c62'; stone = paint('rock', '#625c54')
    def rubble(a, b, y, high, fine=True, hs=()):
        if low: P, *_ , long = h.P(a, b); h.quad('rubble', P(0, y, 0.06), P(long, y, 0.06), P(long, y + high, 0.06), P(0, y + high, 0.06), paint('rubble', '#625c54'))
        else: h.wall(a, b, high, 0.07, stone, y, (0.38, 0.2), hs, fine=fine)
    H = 3.4
    # Three sides of stone below and timber above.
    for a, b in (((X0, Z0), (X0, Z1)), ((X1, Z1), (X1, Z0)), ((X1, Z0), (X0, Z0))):
        rubble(a, b, 0, 1.0); h.frame(a, b, 0.98, H + 0.1, wall, (), 'brace', posts=1.1)
    for a, b in ((L - 0.1, 16.8), (21.6, R + 0.1)): rubble((a, Z1 - 0.005), (b, Z1 - 0.005), 0, 0.82); h.infill((a, Z1 - 0.03), (b, Z1 - 0.03), 0.8, H, wall); h.timber((a, 0.88, Z1 - 0.02), (b, 0.88, Z1 - 0.02), 0.14, (0, 0, 1), 0.08)
    for x, w in ((L - 0.02, 0.24), (16.8, 0.26), (21.6, 0.26), (R + 0.02, 0.24)): h.beam((x, 0.02, F), (x, H, F), w, 0.3, paint('oak', h.wood, 1.2), out=(0, 0, 1), bend=0.012 * (not low), seg=5)
    # The open front: a heavy lintel on brackets, and boards behind the sign.
    h.beam((16.6, 2.66, F), (21.8, 2.66, F), 0.24, 0.32, paint('oak', h.wood, 1.25), out=(0, 0, 1), bend=0.0); h.quad('siding', (16.8, 2.75, F + 0.12), (21.6, 2.75, F + 0.12), (21.6, H + 0.22, F + 0.12), (16.8, H + 0.22, F + 0.12), paint('siding', '#3a2c20')); h.quad('siding', (21.6, 2.75, F - 0.1), (16.8, 2.75, F - 0.1), (16.8, H + 0.22, F - 0.1), (21.6, H + 0.22, F - 0.1), paint('siding', '#3a2c20'))
    for x, d in ((16.93, 1), (21.47, -1)): h.beam((x, 2.1, F), (x + d * 0.42, 2.56, F), 0.13, 0.14, paint('oak', h.wood, 1.2), out=(0, 0, 1), bend=0.03 * (not low))
    # Inside.
    if low: h.quad('floorboards', (L, 0.004, F), (R, 0.004, F), (R, 0.004, B), (L, 0.004, B), paint('floorboards', '#4a3524')); h.quad('floorboards', (L, H, B), (R, H, B), (R, H, F), (L, H, F), paint('floorboards', '#33251a'))
    else: boards(h, L, R, B, F, -0.013, '#4a3422'); boards(h, L, R, B, F, H + 0.02, '#33261b', 0.24, True)
    for x in (16.6, 18.1, 20.3, 21.9): h.beam((x, H - 0.1, B), (x, H - 0.1, F), 0.2, 0.22, paint('oak', h.wood, 1.2), out=(0, -1, 0), bend=0.012 * (not low))
    for a, b in (((L + 0.15, F), (L + 0.15, B)), ((R - 0.15, B), (R - 0.15, F)), ((L, B + 0.15), (R, B + 0.15)), ((16.8, F - 0.13), (L, F - 0.13)), ((R, F - 0.13), (21.6, F - 0.13))):
        h.infill(a, b, 0.9, H, '#8a7a5e'); P, ax, out, long = h.P(a, b); n = 1 if low else round(long / 0.2)
        for i in range(n): w = long / n; h.beam(P(w * (i + 0.5), 0.0, 0.005), P(w * (i + 0.5), 0.92, 0.005), w - 0.005, 0.03, paint('oak', '#3d2a1b', 0.8 + h.rng.random() * 0.4), out=out, back=False, seg=1)
        h.timber(P(0, 0.95), P(long, 0.95), 0.09, out, 0.1); h.timber(P(0, 0.07), P(long, 0.07), 0.13, out, 0.08); h.timber(P(0, H - 0.22), P(long, H - 0.22), 0.12, out, 0.07)
    # The counter: a plank top worn by elbows on panelled boards.
    c0, c1, z = 16.95, 21.45, F - 0.1
    for q in range(1 if low else 3): d = 0.82 if low else 0.273; h.beam((c0 - 0.03, 0.995, z - 0.41 + d * (q + 0.5)), (c1 + 0.03, 0.995, z - 0.41 + d * (q + 0.5)), d - 0.005, 0.07, paint('oak', '#7a5636', 0.9 + 0.2 * h.rng.random()), out=(0, 1, 0), cham=0.12, seg=8)
    for s in (-1, 1):
        n = 1 if low else 22; w = (c1 - c0) / n
        for i in range(n): x = c0 + w * (i + 0.5); h.beam((x, 0.03, z + s * 0.31), (x, 0.96, z + s * 0.31), w - 0.006, 0.04, paint('oak', '#4b3220', 0.75 + h.rng.random() * 0.5), out=(0, 0, s), back=False, seg=2)
        for y, w in ((0.09, 0.16), (0.9, 0.1)): h.beam((c0, y, z + s * 0.335), (c1, y, z + s * 0.335), w, 0.05, paint('oak', h.wood, 1.35), out=(0, 0, s), seg=4)
        for x in (c0 + 0.07, 18.4, 20.0, c1 - 0.07): h.beam((x, 0.05, z + s * 0.34), (x, 0.92, z + s * 0.34), 0.11, 0.05, paint('oak', h.wood, 1.3), out=(0, 0, s), seg=1)
    # A floor above, leaning out over the street, with its own gable.
    J, T = F + 0.62, 5.62; y = H + 0.1; col = '#93836a'
    for i in range(0 if low else 17): x = X0 + 0.1 + (X1 - X0 - 0.2) * i / 16; h.beam((x, y + 0.02, J + 0.07), (x, y + 0.02, F), 0.15, 0.15, paint('oak', h.wood, 1.1), out=(0, 1, 0), seg=1)
    h.quad('wood', (X0, y + 0.1, F), (X1, y + 0.1, F), (X1, y + 0.1, J), (X0, y + 0.1, J), paint('wood', '#1d1510'))
    for x in (X0 + 0.1, 16.8, 21.6, X1 - 0.1): h.beam((x, y - 0.62, F + 0.12), (x, y - 0.03, J - 0.08), 0.14, 0.14, paint('oak', h.wood, 1.15), out=(0, -0.4, 1), bend=0.02 * (not low))
    y += 0.1; long = X1 - X0; hs = [(x - 0.47, x + 0.47, y + 0.78, y + 1.72) for x in (1.15, 2.95, 5.31, 7.11)]; f = ((X0, J), (X1, J)); h.frame(*f, y, T, col, hs, 'arch', posts=0.8)
    for q in hs: h.window(*f, q, shutters=True, colour='#33463c')
    for q in (((X1, J), (X1, Z0)), ((X0, Z0), (X0, J))): h.frame(*q, y - 0.1, T, col, (), 'cross', posts=1.2)
    h.quad('whitewash', (X1, H, Z0), (X0, H, Z0), (X0, T, Z0), (X1, T, Z0), paint('whitewash', '#5a5040'))
    pitch = 0.74; g = 1.5; m = (L + R) / 2; gf = ((m - g, J + 0.02), (m + g, J + 0.02)); gable(h, *gf, T, 0.88, col, 'brace', (g - 0.42, g + 0.42, T + 0.35, T + 1.2))
    slopes(h, m - g, m + g, Z0 + 2.5, J, T, 0.88, 'slate', SLATE, (0.22, 0.22), 'z', 0.02)
    top = slopes(h, X0, X1, Z0, J, T, pitch, 'slate', SLATE, (0.36, 0.3), 'x', 0.09)
    for a, b in (((X1, J), (X1, Z0)), ((X0, Z0), (X0, J))): gable(h, a, b, T, pitch, col, 'brace')
    h.stack((21.7, 4.3), 0.75, 0.6, T + 0.7, top + 0.7, '#6b6258', 2); h.lamps.clear()
    o = h.made('rival' + ('@low' if low else '')); print('rival', low, 'ridge', round(top, 2)); return o
def rival():
    start(); ao(rival_(False), 0.6, 16, 0.85); rival_(True); print(triangles('rival'), triangles('rival@low')); save('town-rival')

def pale(h, a, b, high, out_, gates=()):
    """Split pales on two rails, with a post now and then. No two are the same height."""
    P, ax, out, long = h.P(a, b); r = h.rng; x = 0.0; low = h.low; up = np.array([0, 1.0, 0])
    while x < long - 0.02:
        w = min((0.5 if low else 0.13) * (0.75 + r.random() * 0.5), long - x); mid = x + w / 2; x += w; gate = any(p < mid < q for p, q in gates); t = high * (0.95 + r.random() * 0.09) - (0.04 if gate else 0) - (0.1 if r.random() < 0.06 else 0); lean = r.normal() * 0.012; c = paint('greywood', ['#4c4034', '#574a3b', '#41372d', '#5f5243'][int(r.integers(4))], 0.7 + r.random() * 0.4)
        p, q = P(mid, 0.02, r.normal() * 0.008), P(mid + lean, t, r.normal() * 0.012); h.beam(p, q, w - (0 if low else 0.012), 0.035, c, out=out, mat='greywood', bend=0.008 * (not low), seg=1 if low else 3, cham=0.5)
        if not low: s = 0.045; h.put('greywood', [q - ax * (w / 2 - 0.012), q + ax * (w / 2 - 0.012), q + ax * (r.random() - 0.5) * w * 0.4 + up * s * (0.6 + r.random())], [[0, 1, 2]], [(0, 0), (0.1, 0), (0.05, 0.05)], c * 0.9); h.put('greywood', [q - ax * (w / 2 - 0.012), q + ax * (w / 2 - 0.012), q + up * s], [[1, 0, 2]], [(0, 0), (0.1, 0), (0.05, 0.05)], c * 0.9)
    for y in (0.32, 1.12):
        for s in (-1, 1): h.beam(P(0, y, s * 0.045), P(long, y + r.normal() * 0.02, s * 0.045), 0.1, 0.05, paint('greywood', '#4a3e32'), out=out * s, mat='greywood', bend=0.012 * (not low))
    n = max(1, round(long / 1.9))
    for i in range(n + 1):
        x = long * i / n; q = P(x, high + 0.13, r.normal() * 0.01); h.beam(P(x, 0, 0), q, 0.15, 0.15, paint('greywood', '#463a2f'), out=out, mat='greywood', bend=0.014 * (not low), cham=0.3); h.put('greywood', [q + ax * i_ * 0.075 + out * k * 0.075 for i_, k in ((-1, 1), (1, 1), (1, -1), (-1, -1))] + [q + up * 0.07], [[0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4]], [(0, 0), (0.1, 0), (0.1, 0.1), (0, 0.1), (0.05, 0.05)], paint('greywood', '#5f5243'))
    for p, q in gates:
        for y in (0.3, 1.15):
            for s in (-1, 1): h.beam(P(p, y, s * 0.075), P(p + (q - p) * 0.8, y, s * 0.075), 0.06, 0.014, paint('iron', '#262629'), out=out * s, mat='iron', seg=1, taper=0.5)
        h.tube_ring(P(q - 0.14, 0.85, 0.09), out, 0.06, 0.011); h.tube_ring(P(q - 0.14, 0.85, -0.09), -out, 0.06, 0.011)
def dry(h, a, b, high, thick=0.3, size=(0.3, 0.15), cap=0.09, over=0.05):
    """A wall of field stones laid without mortar, seen from both sides, with flat stones on top."""
    P, ax, out, long = h.P(a, b); t = thick / 2 - 0.075; A, B = np.array([a[0], a[1]]), np.array([b[0], b[1]]); o = np.array([out[0], out[2]]); c = paint('rock', '#69635a'); r = h.rng
    if h.low:
        for s in (-1, 1): p, q = (a, b) if s > 0 else (b, a); Q, *_ = h.P(p, q); h.quad('rubble', Q(0, 0, thick / 2), Q(long, 0, thick / 2), Q(long, high, thick / 2), Q(0, high, thick / 2), paint('rubble', '#69635a'))
        h.beam(P(0, high + cap / 2), P(long, high + cap / 2), thick + 2 * over, cap, c, out=(0, 1, 0), mat='rock', seg=1); return
    h.wall(tuple(A + o * t), tuple(B + o * t), high, 0.075, c, 0, size, rough=0.09); h.wall(tuple(B - o * t), tuple(A - o * t), high, 0.075, c, 0, size, rough=0.09)
    x = 0.0
    while x < long - 0.02:
        w = min(0.3 + r.random() * 0.35, long - x); w = w if long - x - w > 0.15 else long - x; h.stone(P(x + w / 2, high + cap / 2 + r.normal() * 0.006, r.normal() * 0.012), (w - 0.012, cap * (0.85 + r.random() * 0.3), thick + 2 * over + r.normal() * 0.025), c * 1.06, right=ax, round_=0.3, rough=0.12, back=True); x += w
def walls_(low):
    def node(name, seed, f): h = House(seed, low); f(h); o = h.made(name + ('@low' if low else '')); low or ao(o, 0.4, 14, 0.85); print(name, low, triangles(o[0].name.split('/')[0]))
    node('street', 5, lambda h: dry(h, (-9.15, FRONT + 4.5), (29.65, FRONT + 4.5), 0.5, 0.35, cap=0.105, over=0.055))
    node('west', 6, lambda h: (pale(h, (-9, FRONT), (-9, FRONT + 4.35), 1.5, 1), pale(h, (-9.15, FRONT), (-6.15, FRONT), 1.5, 1)))
    node('yard', 7, lambda h: (pale(h, (1, -10), (9.1, -10), 1.5, 1), pale(h, (9, -10.1), (9, -4.05), 1.5, 1, [(4.2, 5.6)]), pale(h, (1, -10.1), (1, -9.15), 1.5, 1)))
    node('market', 8, lambda h: (pale(h, (EAST + 0.15, 5), (14.85, 5), 1.5, 1), pale(h, (23.15, 5), (29.5, 5), 1.5, 1), dry(h, (29.5, 4.85), (29.5, 11.35), 1.5, size=(0.36, 0.2))))
    def post(h):
        I = paint('iron', '#2a2a2d'); h.stone((0, 0.1, 0), (0.42, 0.24, 0.42), paint('rock', '#5f5a52'), round_=0.2, back=True); h.beam((0, 0.2, 0), (0, 2.86, 0), 0.13, 0.13, paint('oak', '#3a2a1c'), bend=0.012 * (not low), cham=0.35); h.board((0, 0.32, 0), (0.17, 0.05, 0.17), I, 'iron'); h.board((0, 2.55, 0), (0.17, 0.04, 0.17), I, 'iron')
        h.beam((-0.12, 2.68, 0), (0.46, 2.68, 0), 0.08, 0.08, paint('oak', '#3a2a1c'), out=(0, 1, 0)); h.beam((0.03, 2.3, 0), (0.3, 2.64, 0), 0.06, 0.06, paint('oak', '#3a2a1c'), bend=0.02 * (not low)); h.beam((0.4, 2.54, 0), (0.4, 2.66, 0), 0.014, 0.014, I, mat='iron', seg=1); q = np.array([0, 2.86, 0])
        h.put('oak', [q + np.array([x * 0.07, 0, z * 0.07]) for x, z in ((-1, 1), (1, 1), (1, -1), (-1, -1))] + [q + np.array([0, 0.09, 0])], [[0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4]], [(0, 0), (0.1, 0), (0.1, 0.1), (0, 0.1), (0.05, 0.05)], paint('oak', '#3a2a1c'))
    node('post', 9, post)
def walls(): start(); walls_(False); walls_(True); save('town-walls')

def ring_wall(h, c, rad, y0, y1, colour, n=20, crown=True, windows=(), mat='rubble'):
    """A round tower with its battlements."""
    x, z = c; g = np.array([[(x + math.cos(p) * r_, y, z + math.sin(p) * r_) for p in np.linspace(TAU, 0, n + 1)] for r_, y in ((rad * 1.12, y0), (rad, y0 + (y1 - y0) * 0.25), (rad * 0.97, y1 - 0.9), (rad * 1.14, y1 - 0.4), (rad * 1.14, y1))]); ys = [y0, y0 + (y1 - y0) * 0.25, y1 - 0.9, y1 - 0.4, y1]; h.sheet(mat, g, paint(mat, colour), True, np.array([[(TAU * rad * j / n, y) for j in range(n + 1)] for y in ys]))
    if crown:
        m = max(6, int(rad * 5) // 2 * 2)
        for i in range(m): p = TAU * i / m; d = np.array([math.cos(p), 0, math.sin(p)]); h.stone(np.array([x, y1 + 0.35, z]) + d * rad * 1.05, (TAU * rad / m * 0.6, 0.75, 0.35), paint('rock', colour, 0.9), right=np.cross((0, 1, 0), d), back=True, fine=False)
    for p, y, w, k in windows: d = np.array([math.cos(p), 0, math.sin(p)]); s = np.cross(d, (0, 1, 0)); q = np.array([x, y, z]) + d * (rad * 1.02 + 0.02); h.panes.append(([q - s * w / 2 * -1, q + s * w / 2 * -1, q + s * w / 2 * -1 + np.array([0, k, 0]), q - s * w / 2 * -1 + np.array([0, k, 0])], h.rng.random() * 0.45, w, k))
def cone_roof(h, c, rad, y, high, colour, n=20):
    x, z = c; g = np.array([[(x + math.cos(p) * r_, yy, z + math.sin(p) * r_) for p in np.linspace(TAU, 0, n + 1)] for r_, yy in ((rad, y), (rad * 0.62, y + high * 0.36), (rad * 0.3, y + high * 0.7), (0.02, y + high))]); h.sheet('tiles', g, paint('tiles', colour), True)
def crenels(h, a, b, y, thick, colour):
    P, ax, out, long = h.P(a, b); n = max(2, round(long / 1.5))
    for i in range(n): h.stone(P(long * (i + 0.5) / n, y + 0.4), (0.85, 0.8, thick), paint('rock', colour, 0.85 + 0.2 * h.rng.random()), right=ax, back=True, fine=False)
def slab_wall(h, a, b, y0, y1, colour, mat='rubble'): h.infill(a, b, y0, y1, colour, (), mat, sub=1.2)
def far():
    """What stands behind the houses, seen as shapes against the sky: a church, the keep on its hill, the town wall and its gate."""
    start(); S = '#5c5750'
    h = House(31); w = 4.2
    # The church: nave, tower and a tall spire, all in its own place; the front looks to -z.
    q = [(-w / 2, 0), (w / 2, 0), (w / 2, w), (-w / 2, w)]
    for i in range(4):
        a, b = q[(i + 1) % 4], q[i]; slab_wall(h, a, b, 0, 13, S); P, ax, out, long = h.P(a, b)
        for x in (0.05, w - 0.05): h.beam(P(x, 0, 0.1), P(x, 9.5, 0.1), 0.6, 0.5, paint('rubble', S), out=out, mat='rubble', seg=2)
        for y in (6.5, 12.9): h.beam(P(-0.1, y, 0.08), P(w + 0.1, y, 0.08), 0.28, 0.3, paint('rock', '#6b655b'), out=out, mat='rock', seg=2)
        for x in (1.35, 2.85): h.panes.append(([P(x - 0.3, 9.6, 0.03), P(x + 0.3, 9.6, 0.03), P(x + 0.3, 11.6, 0.03), P(x - 0.3, 11.6, 0.03)], 0.9, 0.6, 2.0)); h.beam(P(x - 0.38, 9.5, 0.04), P(x - 0.38, 11.7, 0.04), 0.14, 0.12, paint('rock', '#6b655b'), out=out, mat='rock', seg=1); h.beam(P(x + 0.38, 9.5, 0.04), P(x + 0.38, 11.7, 0.04), 0.14, 0.12, paint('rock', '#6b655b'), out=out, mat='rock', seg=1); h.beam(P(x - 0.42, 11.65, 0.04), P(x + 0.42, 11.65, 0.04), 0.14, 0.12, paint('rock', '#6b655b'), out=out, mat='rock', seg=1)
    e = [(-w / 2 - 0.25, 13.05, -0.25), (w / 2 + 0.25, 13.05, -0.25), (w / 2 + 0.25, 13.05, w + 0.25), (-w / 2 - 0.25, 13.05, w + 0.25)]; tip = np.array([0, 22.5, w / 2]); mid = [np.array(p) * np.array([0.72, 1, 1]) + np.array([0, 1.7, 0]) for p in e]; mid = [np.array([p[0], p[1], w / 2 + (p[2] - w / 2) * 0.72]) for p in mid]
    for i in range(4): a, b = np.array(e[(i + 1) % 4]), np.array(e[i]); c, d = mid[i], mid[(i + 1) % 4]; h.quad('tiles', a, b, c, d, paint('tiles', '#34373d')); h.put('tiles', [d, c, tip], [[0, 1, 2]], [(0, 0), (3, 0), (1.5, 8)], paint('tiles', '#34373d'))
    h.beam(tip - np.array([0, 0.3, 0]), tip + np.array([0, 1.3, 0]), 0.07, 0.07, paint('iron', '#2a2a2d'), mat='iron', seg=1); h.beam(tip + np.array([-0.35, 0.8, 0]), tip + np.array([0.35, 0.8, 0]), 0.07, 0.07, paint('iron', '#2a2a2d'), mat='iron', seg=1)
    for a, b in (((13, 0.4), (2, 0.4)), ((13, 6.4), (13, 0.4)), ((2, 6.4), (13, 6.4))): slab_wall(h, a, b, 0, 6.5, S)
    P, ax, out, long = h.P((13, 0.4), (2, 0.4))
    for x in (1.6, 4.1, 6.6, 9.1): h.panes.append(([P(x - 0.45, 2, 0.03), P(x + 0.45, 2, 0.03), P(x + 0.45, 5, 0.03), P(x - 0.45, 5, 0.03)], 0.1 + x * 0.03, 0.9, 3.0)); h.beam(P(x + 1.25, 0, 0.3), P(x + 1.25, 5.4, 0.1), 0.5, 0.7, paint('rubble', S), out=out, mat='rubble', seg=2)
    slopes(h, 2, 13, 0.4, 6.4, 6.4, 0.95, 'slate', SLATE, (0.35, 0.3), 'x', 0.08, tile=(0.3, 0.3)); gable(h, (13, 6.4), (13, 0.4), 6.4, 0.95, S); ao(h.made('church'), 1.2, 12, 0.7)
    # The keep.
    h = House(32); q = [(-5, -4), (5, -4), (5, 4), (-5, 4)]
    for i in range(4): a, b = q[(i + 1) % 4], q[i]; slab_wall(h, a, b, -4, 13, S); crenels(h, a, b, 13, 0.4, S)
    h.quad('concrete', (-5, 12.9, 4), (5, 12.9, 4), (5, 12.9, -4), (-5, 12.9, -4), paint('concrete', '#3a3632'))
    ring_wall(h, (-5, -4), 1.7, -4, 16, S, windows=[(-1.9, 9, 0.3, 1.1), (-1.2, 5, 0.3, 1.1)]); ring_wall(h, (5, -4), 1.7, -4, 15, S, windows=[(-1.5, 11, 0.3, 1.1)]); ring_wall(h, (5, 4), 1.7, -4, 15, S); ring_wall(h, (-2.4, 1), 2.4, 8, 21, S, windows=[(-1.7, 17, 0.4, 1.3), (-0.9, 14, 0.4, 1.3), (-2.4, 15, 0.4, 1.3)]); cone_roof(h, (-5, -4), 2.05, 16, 4.6, '#34373d'); cone_roof(h, (-2.4, 1), 2.9, 21.2, 6.5, '#34373d')
    P, *_ = h.P((5, -4), (-5, -4))
    for x, y in ((3.4, 8.2), (5, 8.2), (6.6, 8.2), (4.2, 4.2)): h.panes.append(([P(x - 0.35, y, 0.05), P(x + 0.35, y, 0.05), P(x + 0.35, y + 1.6, 0.05), P(x - 0.35, y + 1.6, 0.05)], h.rng.random() * 0.5, 0.7, 1.6))
    ao(h.made('keep'), 1.5, 12, 0.7)
    # Twelve metres of town wall with a buttress, a tower, and the gate with its two towers.
    h = House(33)
    for a, b in (((6, -0.7), (-6, -0.7)), ((-6, 0.7), (6, 0.7))): slab_wall(h, a, b, -1, 6.4, S); crenels(h, a, b, 6.4, 0.35, S)
    h.quad('concrete', (-6, 6.3, 0.7), (6, 6.3, 0.7), (6, 6.3, -0.7), (-6, 6.3, -0.7), paint('concrete', '#3a3632')); h.beam((-6, 5.9, -0.75), (6, 5.9, -0.75), 0.22, 0.2, paint('rock', '#6b655b'), mat='rock', seg=3)
    for x in (-2, 2): h.beam((x, -1, -1), (x, 4.6, -0.7), 0.9, 0.9, paint('rubble', S), mat='rubble', seg=2)
    ao(h.made('wall'), 1.2, 12, 0.7)
    h = House(34); ring_wall(h, (0, 0), 2.3, -1, 9, S, windows=[(-1.6, 6, 0.3, 1), (0.1, 4.5, 0.3, 1)]); cone_roof(h, (0, 0), 2.85, 9.2, 4.4, '#3b3230'); ao(h.made('tower'), 1.2, 12, 0.7)
    h = House(35)
    for x in (-3.7, 3.7): ring_wall(h, (x, 0), 1.9, -1, 9.4, S, windows=[(-1.7, 6.2, 0.3, 1.0)]); cone_roof(h, (x, 0), 2.35, 9.6, 4, '#3b3230')
    for a, b in (((3.7, -1), (-3.7, -1)), ((-3.7, 1), (3.7, 1))):
        P, ax, out, long = h.P(a, b); n = 14; h.infill(a, b, 4.4, 7.6, S, (), 'rubble', sub=1.2); crenels(h, a, b, 7.6, 0.35, S)
        for i in range(n): p, r_ = math.pi * i / n, math.pi * (i + 1) / n; f = lambda t: P(3.7 + math.cos(t) * -1.9, 2.4 + math.sin(t) * 1.9); g = lambda t: P(3.7 + math.cos(t) * -1.9, 4.42); h.quad('rubble', f(p), f(r_), g(r_), g(p), paint('rubble', S)); m = (p + r_) / 2; h.stone(P(3.7 - math.cos(m) * 2.05, 2.4 + math.sin(m) * 2.05, 0.05), (0.4, 0.4, 0.3), paint('rock', '#6b655b'), right=ax * math.sin(m) + np.array([0, math.cos(m), 0]), up=np.array([0, math.sin(m), 0]) - ax * math.cos(m), fine=False)
    for i in range(9): x = -1.8 + i * 0.45; h.beam((x, -0.2, 0), (x, 4.3, 0), 0.09, 0.09, paint('oak', '#2a1d15'), seg=1)
    for y in (0.6, 1.4, 2.2, 3.0): h.beam((-1.9, y, 0.03), (1.9, y, 0.03), 0.09, 0.07, paint('oak', '#2a1d15'), seg=1)
    ao(h.made('gate'), 1.2, 12, 0.7); print(triangles()); save('town-far')

# ---------------------------------------------------------------- the street
WIDE = 12.0  # it repeats after so many metres
Z0, Z1 = 6.95, 15.3
def street():
    """One length of cobbles, each stone cut to its place: a worn way with puddles, a gutter down the middle, ruts in the lane, ragged edges."""
    start(); r = np.random.default_rng(4); seeds = []
    def rows(z0, z1, high, wide):
        n = round((z1 - z0) / high)
        for i in range(n):
            m = round(WIDE / wide * (0.93 + r.random() * 0.14)); seeds.extend([(((j + (i % 2) * 0.5 + r.normal() * 0.13) / m * WIDE) % WIDE, z0 + (i + 0.5 + r.normal() * 0.08) * (z1 - z0) / n, k) for j in range(m) for k in (0,)])
    rows(Z0 - 0.3, 9.02, 0.165, 0.2); rows(9.02, 9.34, 0.16, 0.34); rows(9.34, 11.4, 0.165, 0.2); rows(11.6, Z1 + 0.3, 0.145, 0.165)
    s = np.array([(a, b) for a, b, _ in seeds]); n = len(s); every = np.concatenate([s, s - (WIDE, 0), s + (WIDE, 0)]); v = Voronoi(every)
    wave = lambda x, z, k, seed: sum(math.sin(TAU * a * x / WIDE + z * b + seed * q) / (1 + i) for i, (a, b, q) in enumerate(((k, 1.7, 1.1), (k + 1, -2.3, 2.7), (k + 3, 3.9, 0.6)))) / 1.83
    puddles = [(2.1, 8.15, 0.75, 0.3), (7.4, 9.75, 0.95, 0.36), (10.3, 7.75, 0.55, 0.22), (4.6, 10.4, 0.5, 0.25), (3.2, 12.75, 0.9, 0.24), (9.0, 13.8, 1.0, 0.22), (6.1, 12.7, 0.6, 0.18), (11.6, 10.7, 0.5, 0.2)]
    def down(x, z):
        """How far the ground has sunk here."""
        d = 0.0125 * math.exp(-((z - 9.18 - 0.05 * wave(x, 0, 1, 3)) / 0.13) ** 2)
        for q in (12.73, 13.77): d += 0.0105 * math.exp(-((z - q - 0.06 * wave(x, 0, 1, q)) / 0.12) ** 2)
        for px, pz, a, b in puddles: dx = (x - px + WIDE / 2) % WIDE - WIDE / 2; k = (dx / a) ** 2 + ((z - pz) / b) ** 2 + 0.35 * wave(x, z, 3, px); d += 0.0165 * math.exp(-max(0, k) ** 1.5)
        return min(0.028, d + 0.0025 * (1 + wave(x, z, 2, 5)))
    def bare(x, z):
        """Over 0 the stones are gone or buried, and earth lies in their place."""
        e = max((7.3 - z) / 0.35, (z - 14.35) / 0.5, 1 - abs(z - 11.5) / 0.42); return e + 0.55 * wave(x, z, 4, 2) + 0.35 * wave(x * 1, z * 2.3, 9, 7)
    h = Yard(2); tones = [paint('rock', c) for c in ('#6a665f', '#5c5b5c', '#746c5f', '#535358', '#7d756a')]; lost = 0; made = 0
    for i in range(n):
        x, z = s[i]; b = bare(x, z)
        if z < Z0 or b > 0.55 + r.random() * 0.5 or r.random() < 0.006: lost += 1; continue
        reg = v.regions[v.point_region[i]]
        if -1 in reg or not reg: continue
        p = v.vertices[reg]; c = p.mean(0); a = np.arctan2(p[:, 1] - c[1], p[:, 0] - c[0]); p = p[np.argsort(-a)]; 
        # Corners cut once, then drawn in for the joint.
        p = np.concatenate([np.stack([p * 0.78 + np.roll(p, -1, 0) * 0.22, p * 0.22 + np.roll(p, -1, 0) * 0.78], 1).reshape(-1, 2)]); keep = [p[0]]
        for q in p[1:]:
            if np.linalg.norm(q - keep[-1]) > 0.018: keep.append(q)
        p = np.array(keep); m = len(p); rad = np.linalg.norm(p - c, axis=1).mean(); g = lambda k: c + (p - c) * k
        inset = 1 - 0.011 / rad; tilt = r.normal(size=2) * 0.035; up = 0.0045 + r.normal() * 0.0025 - max(0, b) * 0.012; f = lambda q, y: (q[0], -down(q[0], q[1]) + y + tilt @ (q - c), q[1])
        lay = [(inset, -0.03), (inset * 0.985, up - 0.011), (inset * 0.9, up - 0.0035), (inset * 0.62, up)]; pts = [f(q * (1) + r.normal(size=2) * 0.0012, y) for k, y in lay for q in g(k)] + [f(c, up + 0.001)]
        tone = tones[int(r.integers(len(tones)))] * (0.7 + r.random() * 0.55); col = np.concatenate([np.tile(tone * k, (m, 1)) for k in (0.25, 0.55, 0.95, 1.08)] + [tone[None] * 1.1])
        fc = [[j * m + e, j * m + (e + 1) % m, (j + 1) * m + (e + 1) % m, (j + 1) * m + e] for j in range(3) for e in range(m)] + [[3 * m + e, 3 * m + (e + 1) % m, 4 * m] for e in range(m)]
        o = r.random(2) * 5; h.put('rock', pts, fc, [(q[0] + o[0], q[2] + o[1]) for q in pts], col, True); made += 1
    print('stones', made, 'gone', lost)
    # Earth in the joints, and over the edges where the stones give out.
    nx, nz = 150, 104; g = np.zeros((nz + 1, nx + 1, 3)); col = np.zeros((nz + 1, nx + 1, 3)); base, mud, moss = paint('dirt', '#4a3c2e'), paint('dirt', '#2e261e'), paint('dirt', '#3a4026')
    for i in range(nz + 1):
        for j in range(nx + 1):
            x, z = WIDE * j / nx, Z1 + (Z0 - 0.05 - Z1) * i / nz; b = max(0, min(1, bare(x, z) - 0.1)); g[i, j] = (x, -down(x, z) - 0.0125 + 0.0135 * b + 0.002 * wave(x, z, 12, 4), z); k = max(0, wave(x, z, 5, 8)) * (1 - b); q = max(0, min(1, down(x, z) * 45)); col[i, j] = (base * (1 - k) + moss * k) * (1 - q) + mud * q
    h.sheet('dirt', g, col, True, g[:, :, [0, 2]])
    o = h.made('cobbles')
    # Standing water: only where the ground is low enough for it.
    w = Yard(3); st = 0.1; nx, nz = round(WIDE / st), round((14.6 - 7.2) / st)
    for i in range(nz):
        for j in range(nx):
            x, z = j * st, 7.2 + i * st
            if max(down(x + a * st, z + b * st) for a in (0, 1) for b in (0, 1)) > 0.006: w.put('ceramic', [(x, -0.0135, z), (x, -0.0135, z + st), (x + st, -0.0135, z + st), (x + st, -0.0135, z)], [[0, 1, 2, 3]], [(x, z), (x, z + st), (x + st, z + st), (x + st, z)], (1, 1, 1), True)
    w.made('water'); print(triangles('cobbles'), triangles('water')); save('town-street')
