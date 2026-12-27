"""Goods for sale, first half: potions, food, herbs, vials and curios. Makes wares.glb; `wares.py bread,healing` makes only those, into shots/wares.glb, to look at.

Each item stands on y = 0, faces +z and is as large as a hand to a forearm. Shapes are grids of points (`skin`) in the game's axes, coloured point by point.
"""
import sys
from contextlib import contextmanager
from kit import *
pi, tau = math.pi, 2 * math.pi

# ---- numbers and colours
def H(h): return np.array(linear(h))
def C(c): return H(c) if isinstance(c, str) else np.asarray(c, float)
def clamp(x, a=0.0, b=1.0): return np.clip(x, a, b)
def step(a, b, x): t = clamp((np.asarray(x, float) - a) / (b - a)); return t * t * (3 - 2 * t)
def mix(a, b, k): a, b, k = C(a), C(b), clamp(np.asarray(k, float))[..., None]; return a + (b - a) * k
def _hash(i, j, k, s):
    n = (i * 374761393 + j * 668265263 + k * 1274126177 + s * 974711) & 0xffffffff; n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff
    return ((n ^ (n >> 16)) & 0xffffff) / 0xffffff
def N(p, scale, seed=0, octaves=3):
    """Smooth noise from -1 to 1 at points (..., 3)."""
    p = np.asarray(p, float) * scale; out = 0.0; amp = 1.0; all_ = 0.0
    for o in range(octaves):
        q = p * 2 ** o + 17.3 * o; i = np.floor(q).astype(np.int64); f = q - i; f = f * f * (3 - 2 * f); v = 0
        for a in (0, 1):
            for b in (0, 1):
                for c in (0, 1): v = v + _hash(i[..., 0] + a, i[..., 1] + b, i[..., 2] + c, seed + o) * abs(1 - a - f[..., 0]) * abs(1 - b - f[..., 1]) * abs(1 - c - f[..., 2])
        out = out + (v * 2 - 1) * amp; all_ += amp; amp *= 0.5
    return out / all_
def smooth(points, n=4):
    """A curve through points; a point given twice stays a corner."""
    p = [np.array(q, float) for q in points]; out = []
    for i in range(len(p) - 1):
        a, b = p[i], p[i + 1]
        if np.allclose(a, b): continue
        before = p[i - 1] if i and not np.allclose(p[i - 1], a) else a * 2 - b if i == 0 else a - (b - a); after = p[i + 2] if i + 2 < len(p) and not np.allclose(p[i + 2], b) else b + (b - a)
        for t in np.linspace(0, 1, n, endpoint=False): out.append(0.5 * (2 * a + (b - before) * t + (2 * before - 5 * a + 4 * b - after) * t * t + (3 * a - before - 3 * b + after) * t ** 3))
    return np.array(out + [p[-1]])

# ---- where things go
HERE = [np.eye(4)]
def spun(rot):
    a, b, c = rot; X = np.array([[1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)]]); Y = np.array([[math.cos(b), 0, math.sin(b)], [0, 1, 0], [-math.sin(b), 0, math.cos(b)]]); Z = np.array([[math.cos(c), -math.sin(c), 0], [math.sin(c), math.cos(c), 0], [0, 0, 1]])
    return X @ Y @ Z
@contextmanager
def put(at=(0, 0, 0), rot=(0, 0, 0), size=1.0):
    """Everything made inside is moved, turned and sized."""
    m = np.eye(4); m[:3, :3] = spun(rot) * size; m[:3, 3] = at; HERE.append(HERE[-1] @ m)
    try: yield
    finally: HERE.pop()
def placed(p): m = HERE[-1]; return np.asarray(p, float) @ m[:3, :3].T + m[:3, 3]

BITS = []
WHITE = np.ones(3)
def mesh(P, faces, mat, col='#ffffff', uv=None, angle=45, weld=True, outward=True):
    """P (n, 3), faces as lists, `col` a colour or one for each point; `uv` for each corner in metres."""
    kind = mat.split(' ')[0]; f = os.path.join(MATS, kind + '.json'); mean = np.array(json.load(open(f))['mean']) if os.path.exists(f) else WHITE
    me = bpy.data.meshes.new('bit'); Q = placed(P); me.from_pydata([(p[0], -p[2], p[1]) for p in Q], [], faces); me.update(); me.materials.append(material(mat))
    c = C(col); c = np.broadcast_to(c, (len(P), 3)) / mean
    if c.max() > 1.35 and "glow" not in mat: print('  too bright for', mat, np.round(c.max(0), 2))
    at = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', at)
    a = me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER'); a.data.foreach_set('color', np.concatenate([clamp(c), np.ones((len(P), 1))], 1)[at].astype(np.float32).ravel())
    if uv is not None: u = me.uv_layers.new(name='UVMap'); u.data.foreach_set('uv', (np.asarray(uv, np.float32) / metres(mat)).ravel())
    bm = bmesh.new(); bm.from_mesh(me)
    if weld: bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-6); bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-7)
    if outward: bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('bit', me); bpy.context.collection.objects.link(o); shade(o, angle)
    if uv is None: uv_box(o)
    BITS.append(o); return o
def paint(col, P, U, V_):
    return col(P, U, V_).reshape(-1, 3) if callable(col) else col.reshape(-1, 3) if isinstance(col, np.ndarray) and col.ndim == 3 else col
def skin(P, mat, col='#ffffff', wrap=True, ends=(True, True), k=2.0, angle=45, outward=True):
    """A net of points (rows, around, 3) as a surface. `wrap` closes it round, `ends` closes the first and last row. `col` may be a function of points, share round and share along. `k` is how much finer than life the surface pattern is."""
    P = np.asarray(P, float); n, m = P.shape[:2]; U, V_ = np.meshgrid(np.arange(m) / (m if wrap else m - 1), np.arange(n) / (n - 1)); cols = m if wrap else m - 1
    girth = max(np.linalg.norm(np.roll(P, -1, 1) - P, axis=2)[:, :cols].sum(1)); long = np.linalg.norm(np.diff(P, axis=0), axis=2).mean(1); along = np.concatenate([[0], np.cumsum(long)]) * k
    if wrap: r = metres(mat); girth = max(1, round(girth * k / r)) * r
    else: girth *= k
    faces, uv = [], []; shift = random.Random(len(BITS)).random()
    for j in range(n - 1):
        for i in range(cols): q = (i + 1) % m; faces.append((j * m + i, j * m + q, (j + 1) * m + q, (j + 1) * m + i)); a, b = i / cols * girth + shift, (i + 1) / cols * girth + shift; uv += [(a, along[j]), (b, along[j]), (b, along[j + 1]), (a, along[j + 1])]
    if wrap:
        for on, j in zip(ends, (0, n - 1)):
            if on and np.linalg.norm(P[j] - P[j].mean(0), axis=1).max() > 1e-5:
                ring = [j * m + i for i in range(m)]; faces.append(ring[::-1] if j == 0 else ring); d = P[j] - P[j].mean(0); w = np.argsort(d.std(0))[1:]; uv += [(d[i % m][w[0]] * k, d[i % m][w[1]] * k) for i in (range(m - 1, -1, -1) if j == 0 else range(m))]
    return mesh(P.reshape(-1, 3), faces, mat, paint(col, P, U, V_), uv, angle, outward=outward)
def sheet(P, thick, mat, col='#ffffff', k=2.0, angle=60, back=None, thin_edge=False):
    """A thin leaf, cloth or board from a net of points (rows, across, 3), with a back a little behind its front."""
    P = np.asarray(P, float); n, m = P.shape[:2]; a, b = np.gradient(P, axis=1), np.gradient(P, axis=0); nn = np.cross(a, b); nn /= np.linalg.norm(nn, axis=2, keepdims=True) + 1e-12
    t = np.full((n, m), thick / 2)
    if thin_edge: t[0] = t[-1] = 0; t[:, 0] = t[:, -1] = 0
    F, B = P + nn * t[..., None], P - nn * t[..., None]; U, V_ = np.meshgrid(np.arange(m) / (m - 1), np.arange(n) / (n - 1)); c1 = paint(col, P, U, V_); c1 = np.broadcast_to(C(c1), (n * m, 3)); c2 = c1 * 0.8 if back is None else np.broadcast_to(C(paint(back, P, U, V_)), (n * m, 3))
    faces, uv = [], []; w = np.linalg.norm(a, axis=2).mean() * k; h = np.linalg.norm(b, axis=2).mean() * k; s = n * m
    for j in range(n - 1):
        for i in range(m - 1):
            q = [(j, i), (j, i + 1), (j + 1, i + 1), (j + 1, i)]; faces.append([y * m + x for y, x in q]); uv += [(x * w, y * h) for y, x in q]; faces.append([s + y * m + x for y, x in q[::-1]]); uv += [(x * w, y * h) for y, x in q[::-1]]
    if not thin_edge:
        rim = [(0, i) for i in range(m)] + [(j, m - 1) for j in range(1, n)] + [(n - 1, i) for i in range(m - 2, -1, -1)] + [(j, 0) for j in range(n - 2, 0, -1)]
        for (y, x), (v, u) in zip(rim, rim[1:] + rim[:1]): faces.append([y * m + x, s + y * m + x, s + v * m + u, v * m + u]); uv += [(x * w, y * h), (x * w, y * h + thick), (u * w, v * h + thick), (u * w, v * h)]
    return mesh(np.concatenate([F, B]).reshape(-1, 3), faces, mat, np.concatenate([c1, c2]), uv, angle)
def ringed(prof, around=32, section=None, arc=None):
    """Points of a turned shape from (radius, height) pairs. The first is at the front and x = right. `section(angle, height)` bends the circle."""
    prof = np.asarray(prof, float); a = pi / 2 - np.arange(around) * tau / around if arc is None else np.linspace(arc[0], arc[1], around)
    A, Y = np.meshgrid(a, prof[:, 1]); R = np.repeat(prof[:, :1], around, 1)
    if section: R = R * section(A, Y)
    return np.stack([np.cos(A) * R, Y, np.sin(A) * R], -1)
def lathe_(prof, mat, col='#ffffff', around=32, section=None, ends=(True, True), k=2.0, angle=45, rot=None): 
    P = ringed(prof, around, section)
    if rot is not None: P = P @ spun(rot).T
    return skin(P, mat, col, True, ends, k, angle)
def sweep(path, r, mat, col='#ffffff', sides=8, n=4, closed=False, flat=1.0, wave=None, k=2.0, up=(0.03, 1, 0.02), angle=60):
    """A rod or cord through points. `r` may be one number or one for each point given."""
    p = [np.array(q, float) for q in path]; rs = np.full(len(p), r, float) if np.isscalar(r) else np.array(r, float)
    if closed: p4 = np.array([[*q, w] for q, w in zip(p, rs)]); L = len(p); S = smooth([p4[(i - 1) % L] for i in range(L + 3)], n)[n:-n][:-1] if L > 2 else p4
    else: S = smooth([np.array([*q, w]) for q, w in zip(p, rs)], n)
    c, rad = S[:, :3], S[:, 3]; T = (np.roll(c, -1, 0) - np.roll(c, 1, 0)) if closed else np.gradient(c, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-12
    side = np.cross(T[0], up); side = side if np.linalg.norm(side) > 0.1 else np.cross(T[0], (1, 0.1, 0)); side /= np.linalg.norm(side); rows = []
    for i in range(len(c)):
        side = side - T[i] * side.dot(T[i]); side /= np.linalg.norm(side); b = np.cross(T[i], side); a = np.arange(sides) * tau / sides; w = rad[i] * (wave(a, i / len(c)) if wave else 1)
        rows.append(c[i] + (np.cos(a) * w)[:, None] * side + (np.sin(a) * w * flat)[:, None] * b)
    if closed: rows.append(rows[0]) if not wave else rows.append(rows[0])
    return skin(np.array(rows), mat, col, True, (not closed, not closed), k, angle)
def lump(at, size, mat, col='#ffffff', rows=7, around=10, rot=(0, 0, 0), bumps=0.0, seed=0, k=2.0):
    """A small rounded thing."""
    t = np.linspace(0, pi, rows); P = ringed(np.stack([np.sin(t), -np.cos(t)], 1), around)
    if bumps: P = P * (1 + N(P, 1.7, seed)[..., None] * bumps)
    with put(at, rot): return skin(P * np.array(size), mat, col, k=k, angle=80)
def block(size, at=(0, 0, 0), rot=(0, 0, 0), mat='walnut', col=None, bevel_=0.0015, k=3.0, rough_=0.0, seed=0):
    """A small board or bar with rounded edges, grain along its longest side."""
    x, y, z = (s / 2 for s in size); b = min(bevel_, min(size) * 0.45); s = np.array([[-1, -1], [1, -1], [1, 1], [-1, 1]]); order = int(np.argmax(size)); dims = [size[order], *[size[i] for i in range(3) if i != order]]; rows = []
    a, u, w = (d / 2 for d in dims)
    for e, inset in [(-a, b), (-a + b * 0.3, b * 0.3), (-a + b, 0), (a - b, 0), (a - b * 0.3, b * 0.3), (a, b)]:
        ring = []
        for (i, j) in s:
            one, two = (u * i - i * inset, w * j - j * (b + inset * 0.6)), (u * i - i * (b + inset * 0.6), w * j - j * inset); ring += [one, two] if i * j > 0 else [two, one]
        rows.append([(e, *q) for q in ring])
    P = np.array(rows); back = {0: [0, 1, 2], 1: [1, 0, 2], 2: [1, 2, 0]}[order]; P = P[..., back]
    if rough_: P = P + np.stack([N(P, 40, seed + i) for i in range(3)], -1) * rough_
    me = {'walnut': '#7a4f2c', 'oak': '#8a6238'}
    with put(at, rot): return skin(P, mat, col or me.get(mat, '#ffffff'), k=k, angle=30)
def flat(shape, M, mat, col, off=0.0, thick=0.0, fine=0.009, angle=30):
    """A cut-out of (u, v) in metres laid on a surface: M(u, v, off) gives points. With thickness it stands off the surface."""
    s = np.asarray(shape, float); 
    if ((np.roll(s, -1, 0)[:, 0] - s[:, 0]) * (np.roll(s, -1, 0)[:, 1] + s[:, 1])).sum() > 0: s = s[::-1]
    bm = bmesh.new(); vs = [bm.verts.new((*p, 0)) for p in s]; bm.faces.new(vs); bm.normal_update(); bmesh.ops.triangulate(bm, faces=bm.faces)
    for _ in range(3):
        long = [e for e in bm.edges if e.calc_length() > fine]
        if not long: break
        bmesh.ops.subdivide_edges(bm, edges=long, cuts=1); bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.verts.index_update(); q = np.array([v.co[:2] for v in bm.verts]); faces = [[v.index for v in f.verts] for f in bm.faces]
    if thick:
        rim = [[v.index for v in e.verts] if e.link_loops[0].vert == e.verts[0] else [v.index for v in reversed(e.verts)] for e in bm.edges if len(e.link_faces) == 1]; n = len(q); mid = q.mean(0); inner = q + (mid - q) * min(0.12, thick / (np.linalg.norm(q - mid, axis=1).max() + 1e-9))
        P = np.concatenate([M(q[:, 0], q[:, 1], off), M(inner[:, 0], inner[:, 1], off + thick)]); faces = [[i + n for i in f] for f in faces] + [[a, b, b + n, a + n] for a, b in rim]; q = np.concatenate([q, inner])
    else: P = M(q[:, 0], q[:, 1], off)
    bm.free(); c = col(q[:, 0], q[:, 1]) if callable(col) else col
    return mesh(P, faces, mat, c, [q[i] * 2 for f in faces for i in f], angle, weld=False, outward=False)
def stroke(points, w, M, mat='ceramic', col='#2a1c12', off=0.0005, closed=False):
    """A brush line of width `w` (or one for each point) on a surface."""
    p = np.asarray(points, float); w = np.broadcast_to(np.asarray(w, float), (len(p),))
    if closed: p = np.concatenate([p, p[:1]]); w = np.append(w, w[0])
    t = np.gradient(p, axis=0)
    if closed: t[0] = t[-1] = p[1] - p[-2]
    t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-12; n = np.stack([-t[:, 1], t[:, 0]], 1) * w[:, None] / 2; L, R = p + n, p - n; m = len(p); q = np.concatenate([L, R])
    return mesh(M(q[:, 0], q[:, 1], off), [[i, i + m, i + m + 1, i + 1] for i in range(m - 1)], mat, col, None, 30, weld=False, outward=False)
def wall(z=0.0): return lambda u, v, off=0.0: np.stack([np.asarray(u, float), np.asarray(v, float), np.full(np.shape(u), z + off)], -1)
def disc(n=24, r=1.0, at=(0, 0)): a = np.arange(n) * tau / n; return np.stack([np.cos(a) * r + at[0], np.sin(a) * r + at[1]], 1)

# ---- parts that many goods share
GLASS, CORK, PAPER, STRING, INK = '#cfe3df', '#b98f5e', '#dcc898', '#c9b27c', '#2a1c12'
class Turned:
    """The outside of something turned, to lay drawings on. `on(angle, height, off)` is a point of it."""
    def __init__(s, prof, section=None): s.prof, s.section = np.asarray(prof, float), section
    def radius(s, y): return float(np.interp(y, s.prof[:, 1], s.prof[:, 0]))
    def on(s, a, y, off=0.0):
        a, y = np.broadcast_arrays(np.asarray(a, float), np.asarray(y, float)); r = np.interp(y, s.prof[:, 1], s.prof[:, 0]); r = (r * s.section(a, y) if s.section else r) + off
        return np.stack([np.cos(a) * r, y, np.sin(a) * r], -1)
    def front(s, y0, a0=pi / 2):
        """Lays flat drawings on the glass about a height."""
        r = s.radius(y0); return lambda u, v, off=0.0: s.on(a0 - np.asarray(u, float) / r, y0 + np.asarray(v, float), off)
class Bottle(Turned):
    """Thin glass with an open neck and something in it up to `full`."""
    def __init__(s, shape, full=None, liquid='#b3202c', top=None, tint=GLASS, glow=0.3, around=36, section=None, wall_=0.0017, foot=0.004, n=3, fine=1.0, swirl=0.35):
        around = round(around * 0.78); s.prof = smooth(shape, n); s.section = section; g = s.prof; r, y = g[-1]; lip = [(r + 0.0016, y + 0.0003), (r + 0.0026, y + 0.0014), (r + 0.0022, y + 0.003), (r + 0.0003, y + 0.0036), (r - 0.0014, y + 0.0028), (r - 0.002, y + 0.0005), (r - 0.0018, y - 0.007)]
        up = [(0.0001, g[0][1] + 0.0022), (g[0][0] * 0.6, g[0][1] + 0.0016)]; mat = 'glass'
        s.top = y + 0.0036; s.neck = r
        # Thick glass takes more of its own colour: at the foot, the shoulders and the lip.
        thick = lambda P, U, V_: mix(tint, C(tint) * 0.45, np.maximum(step(0.012, 0.0, P[..., 1] - g[0][1]) * 0.8, step(y - 0.004, y + 0.002, P[..., 1]) * 0.35))
        skin(ringed(up + list(g) + lip, around, section), mat, thick, ends=(False, False), angle=50)
        if full is None: return
        hs = g[:, 1]; out = []
        for h in np.concatenate([[g[0][1] + foot, g[0][1] + foot + 0.0015], np.linspace(g[0][1] + foot + 0.004, full, max(6, int(13 * fine)))]): out.append((max(0.001, s.radius(h) - wall_ - (0.004 if h < g[0][1] + foot + 0.001 else 0.0014 if h < g[0][1] + foot + 0.002 else 0)), h))
        e = out[-1][0]; out += [(e, full + 0.0009), (e - 0.0016, full + 0.0001), (e * 0.55, full - 0.0002), (0.0001, full - 0.0002)]
        deep, light = C(liquid), mix(liquid, top or '#ffffff', 0.62 if top else 0.25); low = g[0][1]
        def wet(P, U, V_):
            h = clamp((P[..., 1] - low) / (full - low)); w = N(P * np.array([1, 0.6, 1]), 38, 3, 3) * swirl
            c = mix(deep * 0.55, deep, h * 2.2 + w); c = mix(c, light, step(0.35, 1.05, h + w * 0.7) * 0.8); return np.where((P[..., 1] > full - 0.0012)[..., None], mix(light, '#ffffff', np.full(h.shape, 0.08)), c)
        skin(ringed(out, max(20, int(around * 0.9)), section), f'ceramic wet=1 glow={glow}', wet, angle=40); s.full = full
def cork(y, r, h=0.024, wax=None, sink=0.009, seed=0):
    """A stopper pushed into a neck of radius `r` that ends at `y`."""
    col = lambda P, U, V_: mix(CORK, '#6b4526', step(0.12, 0.5, N(P, 260, seed, 2)) * 0.8) * (0.92 + 0.16 * N(P, 60, seed)[..., None])
    lathe_([(r * 0.8, y - sink), (r * 0.88, y - sink + 0.001), (r * 0.98, y), (r * 1.1, y + h - sink - 0.002), (r * 1.04, y + h - sink - 0.0004), (r * 0.6, y + h - sink), (0.0001, y + h - sink + 0.0002)], 'clay', col, 20, section=lambda a, q: 1 + 0.02 * np.sin(a * 3 + seed) + 0.012 * np.sin(a * 7), k=9)
def dipped(y0, y1, r, col, runs, seed=0, top=0.5, around=28):
    """Sealing wax over a stopper, run down in tears. `r` gives the radius it lies on at a height."""
    a = pi / 2 - np.arange(around) * tau / around; low = np.zeros(around)
    for at, long in runs: low = np.maximum(low, long * np.exp(-(((a - at + pi) % tau - pi) / 0.24) ** 2))
    rows = []
    for t in np.linspace(0, 1, 9): y = (y0 - low) + (y1 - y0 + low) * t; R = np.array([r(q) for q in y]) + 0.0016 + 0.0012 * np.exp(-((t - 0.06) / 0.12) ** 2) * (0.6 + low / (low.max() + 1e-6)); rows.append(np.stack([np.cos(a) * R, y, np.sin(a) * R], -1))
    e = r(y1) + 0.0014; under = np.stack([np.cos(a) * (np.array([r(q) for q in y0 - low]) - 0.0004), y0 - low - 0.0003, np.sin(a) * (np.array([r(q) for q in y0 - low]) - 0.0004)], -1)
    for f, d in [(0.9, 0.0014), (0.55, 0.002), (0.0, 0.0022 - 0.0008 * top)]: rows.append(np.stack([np.cos(a) * e * f, np.full(around, y1 + d), np.sin(a) * e * f], -1))
    P = np.array([under] + rows); P = P * (1 + 0.012 * N(P, 120, seed)[..., None] * np.array([1, 0, 1]))
    skin(P, 'wax wet=0.55', lambda P, U, V_: mix(C(col) * 0.62, col, V_ * 1.6 + 0.2 + N(P, 90, seed) * 0.3), ends=(False, False), k=1, angle=70)
def bound(y, r, turns=3, t=0.0011, col=STRING, section=None, bow=True, a0=pi / 2, tails=0.022, mat='linen'):
    """Cord wound round a neck, with a knot and two loose ends in front."""
    path = [(math.cos(a0 - i * tau / 14) * (r + t * 0.75) * (section(a0 - i * tau / 14) if section else 1), y + (i / 14) * t * 1.75, math.sin(a0 - i * tau / 14) * (r + t * 0.75) * (section(a0 - i * tau / 14) if section else 1)) for i in range(14 * turns + 1)]
    sweep(path, t, mat, lambda P, U, V_: mix(C(col) * 0.7, col, 0.6 + 0.5 * np.sin((V_ * len(path) * 2.6 + U) * tau)), 6, 1, k=0.6)
    if not bow: return
    h = y + turns * t * 0.8; f = (r + t) * (section(a0) if section else 1); X, Z = np.array([math.sin(a0), 0, -math.cos(a0)]), np.array([math.cos(a0), 0, math.sin(a0)])
    at = lambda u, v, w: tuple(X * u + Z * (f + w) + np.array([0, h + v, 0]))
    lump(at(0, 0, t), (t * 2.1, t * 1.9, t * 1.7), mat, col, 6, 8)
    for i in (-1, 1): sweep([at(0, 0, t), at(i * tails * 0.3, t, t * 1.6), at(i * tails * 0.55, -tails * 0.35, t * 1.3), at(i * tails * 0.62, -tails * (0.85 + i * 0.12), t * 0.9)], [t * 0.9, t * 0.9, t * 0.9, t * 1.15], mat, col, 5, 3, k=0.6)
def label(M, w, h, mat='paper', col=PAPER, seed=1, across=10, up=7, curl=0.002, off=0.0004, stain='#7d5a2e'):
    """Hand-torn paper glued to a bottle: its corners have come off a little."""
    u, v = np.meshgrid(np.linspace(-1, 1, across), np.linspace(-1, 1, up)); e = np.random.RandomState(seed); q = np.stack([u, v, u * 0], -1)
    U, V_ = u * w / 2 * (1 + 0.03 * N(q, 4, seed)), v * h / 2 * (1 + 0.035 * N(q, 5, seed + 3)); lift = off + 0.0005 + curl * np.abs(u * v) ** 5 * (0.5 + 0.5 * N(q, 2, seed + 7))
    P = M(U, V_, lift); edge = np.maximum(np.abs(u), np.abs(v)); c = mix(col, stain, step(0.6, 1.1, edge + 0.35 * N(q, 3.1, seed + 9)) * 0.8 + 0.12 * N(q, 1.6, seed))
    sheet(P, 0.0006, mat, c, k=1.5)
def leaf(base, way, up, long, wide, col='#5f8a3f', vein='#a5bd74', bend=0.5, fold=0.35, mat='ceramic wet=0.15 glow=0.06', nu=5, nv=7, tip=1.0, seed=0, wavy=0.0):
    """One leaf from its stalk: folded along the middle, bending over towards the tip."""
    w = np.array(way, float); w /= np.linalg.norm(w); n = np.array(up, float); n -= w * n.dot(w); n /= np.linalg.norm(n) + 1e-9; s = np.cross(w, n); t = np.linspace(0, 1, nv); half = wide / 2 * (np.sin(pi * t ** 0.85) ** 0.75 * (1 - 0.25 * t * tip)); half[0] = wide * 0.03; half[-1] = 0.0001; x = np.linspace(-1, 1, nu); P = np.zeros((nv, nu, 3))
    for j in range(nv):
        a = bend * t[j]; c = np.array(base) + w * long * (math.sin(a) / bend if bend else t[j]) + n * -long * ((1 - math.cos(a)) / bend if bend else 0); nn = n * math.cos(a) + w * math.sin(a)
        for i in range(nu): P[j, i] = c + s * x[i] * half[j] + nn * (abs(x[i]) * half[j] * fold + wavy * math.sin(t[j] * 19 + i * 2 + seed) * abs(x[i]))
    k = 0.82 + 0.3 * random.Random(seed).random()
    sheet(P, 0.0007, mat, lambda P, U, V_: mix(mix(C(col) * 0.62 * k, C(col) * k, V_ * 1.3 + 0.1), vein, np.exp(-((U - 0.5) / 0.09) ** 2) * 0.75 * (1 - V_ * 0.6)), thin_edge=True, k=1)
def seal(M, r, col='#8e1f22', off=0.0004, seed=0, mark='star', thick=0.0026):
    """Pressed sealing wax: a squeezed-out rim round a stamped middle."""
    a = np.arange(26) * tau / 26; e = 1 + 0.10 * np.sin(a * 3 + seed) + 0.05 * np.sin(a * 5 + seed * 2); rows = []
    for f, h in [(1.0, 0), (1.02, 0.45), (0.94, 0.95), (0.8, 1.0), (0.72, 0.6), (0.68, 0.5), (0.35, 0.5), (0.001, 0.5)]: k = e if f > 0.75 else 1; rows.append(M(np.cos(a) * r * f * k, np.sin(a) * r * f * k, off + h * thick))
    skin(np.array(rows), 'wax wet=0.6', lambda P, U, V_: mix(col, C(col) * 0.6, np.exp(-((V_ - 0.62) / 0.12) ** 2)), ends=(False, False), k=1, angle=50)
    if mark == 'star': b = np.arange(10) * tau / 10 + pi / 2; q = np.where(np.arange(10) % 2, 0.2, 0.52) * r; flat(np.stack([np.cos(b) * q, np.sin(b) * q], 1), M, 'wax wet=0.6', col, off + thick * 0.45, thick * 0.35)
def rounded(n=5.0): return lambda a: 1 / (np.abs(np.cos(a)) ** n + np.abs(np.sin(a)) ** n) ** (1 / n)
def blended(sec, y0, y1): return lambda a, y: 1 + (sec(a) - 1) * (1 - step(y0, y1, y))
def hexed(a): q = (np.asarray(a) - pi / 2 + pi / 6) % (pi / 3) - pi / 6; return np.minimum(1 / np.cos(q), 1.115)
def ringband(y, r, w, t, mat, col, around=40, section=None, k=2.0):
    """A hoop: `w` high, `t` thick, lying on radius `r`."""
    b = min(w, t) * 0.3; lathe_([(r - 0.0004, y - w / 2), (r + t - b, y - w / 2), (r + t, y - w / 2 + b), (r + t, y + w / 2 - b), (r + t - b, y + w / 2), (r - 0.0004, y + w / 2)], mat, col, around, section, (False, False), k)
def bead(at, r, mat, col, n=5, m=8, squash=1.0, rot=(0, 0, 0)): lump(at, (r, r * squash, r), mat, col, n, m, rot)
def tag(M, w, h, seed=3):
    s = [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h * 0.3), (w * 0.2, h / 2), (-w * 0.2, h / 2), (-w / 2, h * 0.3)]; flat(s, M, 'paper', lambda u, v: mix(PAPER, '#8a6a3a', step(0.7, 1.1, np.maximum(np.abs(u) / w * 2, np.abs(v) / h * 2)) * 0.7 + N(np.stack([u, v, u * 0], -1), 90, seed) * 0.12), 0, 0.0009)
STEEL, IRON, GOLD, BRASS = '#b4bcc4', '#4a4744', '#ffc85e', '#d9a24a'

ITEMS = {}
def item(size=900):
    """`size` is about how many triangles the rough version may keep."""
    return lambda f: ITEMS.setdefault(f.__name__, (f, size)) and f

# ---- potions
@item()
def salve():
    p = smooth([(0.0001, 0.001), (0.036, 0.001), (0.036, 0.001), (0.038, 0), (0.041, 0.0015), (0.041, 0.0015), (0.0505, 0.011), (0.0555, 0.028), (0.053, 0.044), (0.0465, 0.053), (0.0452, 0.0555), (0.0445, 0.058), (0.043, 0.06), (0.03, 0.062), (0.0001, 0.063)], 4); t = Turned(p[p[:, 1] < 0.053])
    def glaze(P, U, V_):
        a = U * tau; edge = 0.0135 + 0.0035 * np.sin(a * 5 + 1) * np.sin(a * 2); y = P[..., 1]; n = N(P, 45, 2); g = mix('#2f5a6c', '#5f97a8', step(0.01, 0.05, y) + n * 0.55); g = mix(g, '#a9c4bd', step(0.35, 0.8, N(P, 170, 5, 2)) * 0.5)
        return mix(mix('#a58a68', '#7f6447', n * 0.6 + 0.4), mix('#24414e', g, step(0, 0.006, y - edge)), step(-0.002, 0.0015, y - edge))
    skin(ringed(p, 48) * (1 + 0.01 * N(ringed(p, 48), 26, 4)[..., None]), 'ceramic wet=0.75', glaze)
    # Cloth over the top, tied down, its hem in folds.
    a = pi / 2 - np.arange(72) * tau / 72; rows = []
    for r, y, w in [(0.0001, 0.071, 0), (0.014, 0.0708, 0), (0.028, 0.0695, 0.0003), (0.041, 0.066, 0.0008), (0.0478, 0.0615, 0.0008), (0.0476, 0.0575, 0.0004), (0.0482, 0.0555, 0.0008), (0.0535, 0.051, 0.0025), (0.0585, 0.0455, 0.004), (0.0592, 0.0405, 0.0048)]:
        f = np.sin(a * 13 + 0.8 * np.sin(a * 3)); rows.append(np.stack([np.cos(a) * (r + w * f), y + w * 0.5 * np.sin(a * 5 + 1), np.sin(a) * (r + w * f)], -1))
    P = np.array(rows); under = P[::-1][:4].copy(); under[..., [0, 2]] *= 0.985; under[0, :, 1] -= 0.0002
    skin(np.concatenate([P, under]), 'linen', lambda P, U, V_: mix('#b6c396', '#e0e6c4', 0.45 + 0.4 * np.sin((pi / 2 - U * tau) * 13 + 0.8 * np.sin((pi / 2 - U * tau) * 3)) + 0.4 * N(P, 60, 1)), ends=(False, False), k=2.5, angle=70)
    bound(0.0548, 0.0484, 3, 0.0011)
    M = t.front(0.03); flat(smooth([(0, 0.016), (0.0055, 0.0065), (0.009, -0.001), (0.0068, -0.0092), (0, -0.012), (-0.0068, -0.0092), (-0.009, -0.001), (-0.0055, 0.0065), (0, 0.016)], 4)[:-1], M, 'ceramic wet=0.75', '#dce8cf', 0.0011, 0.0004); stroke([(0, -0.0085), (0.0006, -0.002), (0, 0.008)], [0.0014, 0.001, 0.0004], M, col='#6f9a5c', off=0.0017)
    for i in (-1, 1): stroke([(0, -0.004), (i * 0.0028, -0.001), (i * 0.0042, 0.003)], [0.001, 0.0012, 0.0003], M, col='#6f9a5c', off=0.0017)
    for i, q in enumerate([0.5, 2.3, 4.2, 5.4]): leaf((math.cos(q) * 0.001, 0.0718, math.sin(q) * 0.001), (math.cos(q), 0.75, math.sin(q)), (0, 1, 0), 0.021 + i % 2 * 0.004, 0.0125, '#6f9f4f', bend=0.8, seed=i, fold=0.25)
    for i in range(3): bead((0.003 * math.cos(i * 2.1), 0.0745, 0.003 * math.sin(i * 2.1)), 0.0021, 'ceramic wet=0.3', '#e6dfb8', 5, 6)
@item()
def antidote():
    sec = blended(rounded(5), 0.074, 0.094); b = Bottle([(0.031, 0.0012), (0.0322, 0), (0.0335, 0.0015), (0.034, 0.006), (0.034, 0.04), (0.034, 0.07), (0.0325, 0.079), (0.024, 0.0885), (0.0165, 0.0945), (0.0155, 0.1), (0.0155, 0.111)], 0.071, '#1f8a78', '#7fe0c4', '#bfe0d2', 0.3, 40, lambda a, y: sec(a, y)); cork(b.top, 0.0155, 0.024, seed=1)
    bound(0.0972, 0.0157, 3)
    M = lambda u, v, off=0.0: np.stack([np.asarray(u, float), 0.039 + np.asarray(v, float), np.full(np.shape(u), 0.0342 + off)], -1); label(M, 0.045, 0.039, seed=4)
    leafy = [(0, 0.0125), (0.0045, 0.0075), (0.0068, 0.001), (0.005, -0.0045), (0, -0.008), (-0.005, -0.0045), (-0.0068, 0.001), (-0.0045, 0.0075)]; flat([(x, y + 0.001) for x, y in leafy], M, 'ceramic', lambda u, v: mix('#1f6a3c', '#4c9a55', 0.5 + u * 90), 0.0013); stroke([(0, -0.012), (0.0004, -0.004), (0, 0.011)], [0.0012, 0.0009, 0.0004], M, col='#174a2a', off=0.0017)
    for i in (-1, 1):
        for v in (-0.004, 0.001, 0.006): stroke([(0, v), (i * 0.0035, v + 0.0035)], [0.0006, 0.0003], M, col='#174a2a', off=0.0017)
        stroke([(i * 0.0185, 0.0155), (i * 0.0185, -0.0155)], 0.0006, M, col='#8a5a30', off=0.0014); stroke([(-0.0185, i * 0.0155), (0.0185, i * 0.0155)], 0.0006, M, col='#8a5a30', off=0.0014)
@item()
def tonic():
    q = [(0.024, 0.001), (0.0262, 0), (0.028, 0.0015)]; 
    for i in range(6): q += [(0.0312, 0.006 + i * 0.0142), (0.0272, 0.0131 + i * 0.0142)]
    q += [(0.0297, 0.092), (0.027, 0.101), (0.0185, 0.1125), (0.0125, 0.1205), (0.0118, 0.128), (0.0118, 0.142)]; b = Bottle(q, 0.0915, '#c97a14', '#ffd069', '#e6dcb4', 0.32, 36, n=3); cork(b.top, 0.0118, 0.022, seed=2)
    bound(0.122, 0.0124, 3, bow=False); sweep([(0.012, 0.1235, 0.006), (0.021, 0.119, 0.014), (0.026, 0.107, 0.0215), (0.0265, 0.1015, 0.0235)], 0.0008, 'linen', STRING, 5)
    with put((0.0245, 0.086, 0.0285), (-0.06, 0.55, 0.12)):
        M = wall(); tag(M, 0.02, 0.031); lathe_([(0.0012, 0.0008), (0.0024, 0.0008), (0.0026, 0.0014), (0.0022, 0.0018), (0.0012, 0.0018)], 'brass', BRASS, 12, ends=(False, False), rot=(pi / 2, 0, 0))
        BITS[-1].data.transform(Matrix.Translation(V(HERE[-1][:3, :3] @ np.array([0, 0.0118, -0.0008])))); flat(disc(14, 0.0042, (0, -0.001)), M, 'ceramic', '#c9761a', 0.0011)
        for i in range(8): z = i * tau / 8; stroke([(math.cos(z) * 0.0052, math.sin(z) * 0.0052 - 0.001), (math.cos(z) * (0.0078 - i % 2 * 0.0012), math.sin(z) * (0.0078 - i % 2 * 0.0012) - 0.001)], [0.0013, 0.0004], M, col='#c9761a', off=0.0011)
        stroke([(-0.006, -0.0115), (0.001, -0.0108), (0.006, -0.0117)], 0.0008, M, off=0.0011)
@item()
def healing():
    b = Bottle([(0.022, 0.0016), (0.028, 0), (0.0315, 0.0012), (0.045, 0.012), (0.0545, 0.03), (0.0568, 0.046), (0.0545, 0.062), (0.045, 0.079), (0.031, 0.0915), (0.0195, 0.0985), (0.0155, 0.105), (0.0148, 0.114), (0.0148, 0.131)], 0.071, '#a01420', '#ff5a4c', '#e2d8d2', 0.34, 44); cork(b.top, 0.0148, 0.026, seed=3)
    ringband(0.1065, 0.0153, 0.0055, 0.0018, 'gold', GOLD, 32); bound(0.1105, 0.0152, 2, 0.001, '#b7463c', mat='wool')
    M = b.front(0.046); w = lambda u, v: mix('#fbf2e4', '#d9c3a8', step(0.2, 0.8, N(np.stack([u, v, u * 0], -1), 140, 3))); s, l = 0.0046, 0.0158
    flat([(-s, l), (s, l), (s, s), (l, s), (l, -s), (s, -s), (s, -l), (-s, -l), (-s, -s), (-l, -s), (-l, s), (-s, s)], M, 'ceramic wet=0.6', w, 0.0003, 0.0011, 0.006)
    stroke(disc(36, 0.0215), 0.0011, M, 'gold', GOLD, 0.0007, True)
    dipped(0.137, 0.155, lambda y: 0.0175, '#8e1c22', [(1.2, 0.011), (2.6, 0.004), (4.4, 0.012), (0.1, 0.006)], 2)
@item()
def night_eye():
    b = Bottle([(0.031, 0.001), (0.0345, 0), (0.0372, 0.0018), (0.0385, 0.006), (0.039, 0.03), (0.038, 0.048), (0.0335, 0.0575), (0.022, 0.0645), (0.0145, 0.0675), (0.0138, 0.072), (0.0138, 0.076)], 0.055, '#3a2074', '#8d63e0', '#c7bfe0', 0.34, 40)
    lathe_([(0.0128, 0.073), (0.0172, 0.0775), (0.0176, 0.0795), (0.0162, 0.082), (0.0172, 0.0845), (0.0162, 0.087), (0.0172, 0.0895), (0.016, 0.0925), (0.0122, 0.0945), (0.0095, 0.0955), (0.0095, 0.0955)], 'iron polish=0.6', '#3a3836', 28)
    lathe_(smooth([(0.0092, 0.0945), (0.0105, 0.099), (0.0128, 0.107), (0.0118, 0.117), (0.0075, 0.126), (0.003, 0.1305), (0.0001, 0.1315)]), 'wax wet=0.75', lambda P, U, V_: mix('#4d1418', '#8a2c2c', V_ + N(P, 70, 1) * 0.5), 24)
    M = b.front(0.031); t = np.linspace(0, pi, 13); lid = np.concatenate([np.stack([-np.cos(t) * 0.0215, np.sin(t) ** 0.9 * 0.0122], 1), np.stack([np.cos(t) * 0.0215, -np.sin(t) ** 0.9 * 0.0105], 1)[1:-1]])
    flat(lid * 1.12, M, 'gold', '#c9963a', 0.0003, 0.0009, 0.007); flat(lid, M, 'bone', '#efe4c4', 0.0008, 0.0008, 0.007); flat(disc(20, 0.0102), M, 'ceramic wet=1 glow=0.7', lambda u, v: mix('#b9f060', '#2f8a34', np.hypot(u, v) / 0.0105 + 0.25 * np.sin(np.arctan2(v, u) * 11)), 0.0017, 0.0005, 0.0045); flat([(0, 0.0088), (0.0017, 0.003), (0.0019, 0), (0.0017, -0.003), (0, -0.0088), (-0.0017, -0.003), (-0.0019, 0), (-0.0017, 0.003)], M, 'ceramic wet=1', '#0d0a0c', 0.0023, 0.0003)
    flat(disc(8, 0.0016, (0.0035, 0.004)), M, 'ceramic wet=1 glow=0.6', '#fbfff0', 0.0027)
    for i in range(7): z = pi * (0.17 + i * 0.11); stroke([(math.cos(z) * 0.0235, math.sin(z) * 0.0145), (math.cos(z) * 0.0275, math.sin(z) * (0.0185 + 0.002 * (i % 2)))], [0.0013, 0.0004], M, 'gold', '#c9963a', 0.0006)
@item()
def fire_oil():
    b = Bottle([(0.046, 0.001), (0.0525, 0), (0.0555, 0.0018), (0.0562, 0.0065), (0.052, 0.018), (0.0445, 0.037), (0.0355, 0.059), (0.0262, 0.0805), (0.0185, 0.0965), (0.0158, 0.104), (0.0155, 0.116)], 0.063, '#c23a08', '#ffb630', '#e8d6b8', 0.62, 44)
    # A rag for a stopper, scorched at its end.
    a = np.arange(26) * tau / 26; rows = []
    for t in np.linspace(0, 1, 15): r = 0.0125 + 0.004 * math.exp(-((t - 0.32) / 0.12) ** 2) - 0.0075 * t ** 1.6; f = 1 + 0.2 * np.sin(a * 5 + t * 4) * (0.3 + t) + 0.08 * np.sin(a * 9 + 2); c = np.array([0.013 * t ** 1.5, 0.108 + 0.051 * t - 0.004 * t ** 4, 0.005 * math.sin(t * 3)]); rows.append(np.stack([c[0] + np.cos(a) * r * f, c[1] + 0.002 * np.sin(a * 2 + 1) * t, c[2] + np.sin(a) * r * f], -1))
    skin(np.array(rows), 'linen', lambda P, U, V_: mix(mix('#a89a74', '#ded2ac', 0.5 + 0.45 * np.sin(U * tau * 5 + V_ * 4)), '#241a14', step(0.62, 0.98, V_ + N(P, 150, 2) * 0.22)), k=2.5, angle=70)
    bound(0.104, 0.016, 4, 0.0011, '#7a5a38')
    M = b.front(0.032); fl = lambda s: smooth([(0, 0.019 * s), (0.0045 * s, 0.0085 * s), (0.0088 * s, 0.001 * s), (0.0092 * s, -0.007 * s), (0.0045 * s, -0.0135 * s), (-0.0045 * s, -0.0135 * s), (-0.0096 * s, -0.0065 * s), (-0.0078 * s, 0.002 * s), (-0.004 * s, 0.0045 * s), (-0.0028 * s, 0.0105 * s), (0, 0.019 * s)], 3)[:-1]
    flat(disc(30, 0.0215), M, 'iron polish=0.4', '#3a3633', 0.0003, 0.0009, 0.008); stroke(disc(30, 0.0198), 0.0011, M, 'brass', BRASS, 0.0014, True); flat(fl(1), M, 'ceramic glow=0.9', lambda u, v: mix('#ff9a2a', '#c9360c', step(-0.012, 0.014, v)), 0.0013, 0.0007, 0.006); flat(fl(0.5) + [0, -0.0055], M, 'ceramic glow=1.4', '#ffe48a', 0.0022, 0.0003)
@item(1100)
def swiftness():
    b = Bottle([(0.0185, 0.0014), (0.0238, 0), (0.0262, 0.0018), (0.0262, 0.0045), (0.0205, 0.0125), (0.0193, 0.019), (0.0232, 0.033), (0.0292, 0.0535), (0.0326, 0.0745), (0.0322, 0.09), (0.0275, 0.108), (0.0185, 0.1255), (0.0122, 0.137), (0.0108, 0.146), (0.0108, 0.1605)], 0.101, '#0f6cb4', '#7fe4ff', '#c4e0ea', 0.42, 40)
    lathe_(smooth([(0.0085, 0.156), (0.0102, 0.1615), (0.0102, 0.1645), (0.0102, 0.1645), (0.0145, 0.1655), (0.0148, 0.168), (0.0112, 0.17), (0.0084, 0.1735), (0.0092, 0.1775), (0.0092, 0.1775), (0.0072, 0.183), (0.0036, 0.19), (0.0001, 0.196)], 3), 'gold polish=0.4', GOLD, 26)
    # A silver thread climbs round it.
    path = [tuple(b.on(0.4 + i * 0.42, 0.021 + i * 0.0032, 0.0006)) for i in range(28)]; sweep(path, [0.0006 + 0.0009 * math.sin(pi * i / 27) for i in range(28)], 'silver glow=0.25', '#e2f2f8', 5, 2)
    ringband(0.0905, 0.0322, 0.0045, 0.0012, 'gold polish=0.4', GOLD, 40); ringband(0.0165, 0.0196, 0.005, 0.0016, 'gold polish=0.4', GOLD, 32); ringband(0.1405, 0.0113, 0.004, 0.0014, 'gold polish=0.4', GOLD, 28)
    for s in (-1, 1): wing(s, (s * 0.0325, 0.0895, 0.002), 0.042, 5, 'gold polish=0.4 glow=0.12', GOLD)
def wing(s, root, long, n, mat, col, lift=0.95, tone='#c98a2c'):
    """Feathers of metal in two layers, from a shoulder: `s` is the side."""
    x, y, z = root
    for layer, (count, size, dz) in enumerate([(n, 1.0, -0.0012), (n - 1, 0.6, 0.0014)]):
        for k in range(count):
            a = lift - k * 0.27 - layer * 0.08; L = long * size * (1 - 0.1 * k); w = long * 0.21 * (1 - layer * 0.12); t = np.linspace(0, 1, 7); half = w / 2 * np.array([0.5, 0.8, 0.97, 1, 0.9, 0.62, 0.05]); P = np.zeros((7, 3, 3)); base = np.array([x + s * 0.002, y - k * long * 0.105, z + dz - k * 0.0005])
            for j in range(7):
                b = a + 0.55 * t[j] ** 2; c = base + np.array([s * math.cos(a + 0.28 * t[j]), math.sin(a + 0.28 * t[j]), 0]) * L * t[j]; nn = np.array([-s * math.sin(b), math.cos(b), 0])
                for i in range(3): P[j, i] = c + nn * half[j] * (i - 1) * -s + np.array([0, 0, 0.0012 * (i == 1) + 0.003 * t[j] ** 2])
            sheet(P, 0.0011, mat, lambda P, U, V_: mix(col, tone, step(0.35, 0.0, np.abs(U - 0.5)) * 0.35 + (1 - V_) * 0.45), angle=35)
    bead((x, y + 0.001, z + 0.002), long * 0.115, mat, col, 7, 10, 1.25)
@item()
def iron_skin():
    b = Bottle([(0.041, 0.0012), (0.044, 0), (0.0455, 0.002), (0.0455, 0.04), (0.0455, 0.074), (0.043, 0.082), (0.032, 0.0915), (0.0205, 0.096), (0.0185, 0.1), (0.0185, 0.1055)], 0.079, '#22364c', '#6f93b0', '#c2d2da', 0.16, 48, blended(hexed, 0.08, 0.097))
    sec = lambda a, y=0: hexed(a); L = 'iron polish=0.35'
    for y, h in ((0.012, 0.011), (0.0685, 0.0095)): ringband(y, 0.0458, h, 0.0028, L, '#5a5754', 48, sec)
    for i in range(6):
        a = pi / 6 + i * pi / 3; x, z = math.cos(a) * 0.0532, math.sin(a) * 0.0532; outer = 0.0458 * hexed(np.array(a))
        with put((math.cos(a) * (outer + 0.0014), 0.0402, math.sin(a) * (outer + 0.0014)), (0, pi / 2 - a, 0)): block((0.0078, 0.0605, 0.0036), mat=L, col='#4f4c4a', bevel_=0.0009)
        for y in (0.012, 0.0685): c = pi / 3 * i + pi / 2; bead((math.cos(c) * 0.0488, y, math.sin(c) * 0.0488), 0.0026, 'steel', '#8d959b', 5, 8)
    lathe_([(0.0165, 0.101), (0.0222, 0.1035), (0.0232, 0.106), (0.0232, 0.1165), (0.0215, 0.119), (0.014, 0.1215), (0.0075, 0.1255), (0.0068, 0.128), (0.0001, 0.129)], L, '#5a5754', 48, lambda a, y: 1 + (hexed(a) - 1) * (y < 0.1202))
    sweep([(math.cos(i * tau / 16) * 0.0095, 0.1365 + math.sin(i * tau / 16) * 0.0095, 0) for i in range(16)], 0.0022, L, '#5a5754', 8, 1, True)
    M = wall(0.0462); s = [(-0.0145, 0.016), (0, 0.0185), (0.0145, 0.016), (0.0142, 0.002), (0.0105, -0.009), (0, -0.0185), (-0.0105, -0.009), (-0.0142, 0.002)]; N_ = lambda u, v, off=0.0: M(u, np.asarray(v) + 0.0405, off - np.asarray(u) ** 2 * 6)
    flat(np.array(s), N_, 'iron polish=0.5', '#4a4846', 0.0002, 0.002, 0.007); flat(np.array(s) * 0.82, N_, 'steel polish=0.5', '#a9b2ba', 0.0018, 0.0012, 0.006)
    stroke([(0, 0.012), (0, -0.012)], [0.002, 0.0012], N_, 'silver polish=0.6', '#dfe6ec', 0.0033); stroke([(-0.0095, 0.004), (0.0095, 0.004)], [0.0016, 0.0016], N_, 'silver polish=0.6', '#dfe6ec', 0.0033)
@item(1200)
def elixir():
    G = 'gold polish=0.5 glow=0.12'
    lathe_(smooth([(0.0001, 0.001), (0.036, 0.001), (0.036, 0.001), (0.0405, 0), (0.0425, 0.0022), (0.0415, 0.005), (0.036, 0.0065), (0.036, 0.0065), (0.0275, 0.0085), (0.0135, 0.0135), (0.0098, 0.0185), (0.0135, 0.0218), (0.0138, 0.0232), (0.0098, 0.026), (0.0122, 0.0295), (0.0225, 0.0338), (0.0305, 0.0398), (0.0305, 0.0398), (0.0298, 0.0405), (0.01, 0.0345), (0.0001, 0.034)], 3), G, GOLD, 40)
    with put((0, 0.0325, 0)):
        b = Bottle([(0.013, 0.0022), (0.0205, 0.0012), (0.0335, 0.0078), (0.0455, 0.0235), (0.0492, 0.0405), (0.0452, 0.0575), (0.0335, 0.0735), (0.0205, 0.084), (0.0145, 0.0915), (0.0132, 0.101), (0.0132, 0.1105)], 0.057, '#86148a', '#ff86ee', '#e8d2e8', 0.5, 44)
        for i in range(3):
            a = i * tau / 3 + pi / 2; at = lambda q, y, o=0.0012: tuple(b.on(a + q, y, o))
            sweep([at(0, 0.0095), at(0, 0.024), at(0, 0.041), at(0, 0.057), at(0, 0.069), at(0.0, 0.0755, 0.004), at(0, 0.0725, 0.0085), at(0, 0.0675, 0.0075)], [0.0034, 0.0026, 0.0021, 0.0019, 0.0016, 0.0014, 0.0013, 0.002], G, GOLD, 7, 3)
            for s in (-1, 1): sweep([at(0, 0.021), at(s * 0.17, 0.0315), at(s * 0.36, 0.0405), at(s * 0.46, 0.0335), at(s * 0.36, 0.0285), at(s * 0.29, 0.0335)], [0.0017, 0.0015, 0.0013, 0.0011, 0.001, 0.0014], G, GOLD, 5, 3)
            lump(at(0, 0.0405, 0.0024), (0.0036, 0.0046, 0.0036), 'ceramic wet=1 glow=0.6', '#ff9df0', 6, 8, (0, pi / 2 - a, 0))
        ringband(0.0925, 0.0147, 0.0062, 0.0021, G, GOLD, 32); r = random.Random(4)
        for i in range(16): a = r.uniform(0, tau); q = r.uniform(0.2, 0.86) * 0.036; bead((math.cos(a) * q, 0.0572 + r.uniform(0, 0.0008), math.sin(a) * q), r.uniform(0.0009, 0.0021), 'ceramic wet=1 glow=0.9', '#ffd6fa', 4, 6)
        lathe_([(0.0115, 0.108), (0.0118, 0.1145), (0.0165, 0.1155), (0.0168, 0.1178), (0.0118, 0.1195), (0.0068, 0.1205), (0.0068, 0.1215)], G, GOLD, 28)
        # Cut crystal: flat faces, so its edges stay hard.
        with put((0, 0.1195, 0), (0, 0.3, 0)): skin(ringed([(0.0058, 0), (0.0125, 0.0095), (0.0128, 0.0135), (0.0082, 0.026), (0.0001, 0.0375)], 8), 'ceramic wet=1 glow=0.45', lambda P, U, V_: mix('#f3a6ea', '#fff2fd', V_ * 0.8 + 0.35 * np.sin(U * tau * 4)), angle=8)
@item(1200)
def phoenix():
    G = 'gold polish=0.5 glow=0.12'
    lathe_(smooth([(0.0001, 0.001), (0.031, 0.001), (0.031, 0.001), (0.0345, 0), (0.0362, 0.002), (0.035, 0.0048), (0.0295, 0.0062), (0.0295, 0.0062), (0.0185, 0.0098), (0.0135, 0.0142), (0.0185, 0.0178), (0.0235, 0.022), (0.0235, 0.022), (0.021, 0.0222), (0.0001, 0.018)], 3), G, GOLD, 40)
    b = Bottle([(0.012, 0.0172), (0.0205, 0.0175), (0.0305, 0.0245), (0.0412, 0.0395), (0.0442, 0.0535), (0.0412, 0.0695), (0.0322, 0.0875), (0.0212, 0.1055), (0.0142, 0.1185), (0.0122, 0.1245)], 0.0925, '#d23a04', '#ffc840', '#f0dcb8', 0.55, 44)
    lathe_([(0.0112, 0.1225), (0.0152, 0.1245), (0.0158, 0.128), (0.0135, 0.1305), (0.0148, 0.133), (0.0125, 0.1355), (0.0075, 0.1365), (0.0001, 0.1365)], G, GOLD, 28)
    for s in (-1, 1): wing(s, (s * 0.0415, 0.0475, 0.004), 0.043, 5, G, GOLD, 1.2)
    # Tongues of gold fire hold it from below.
    for i in range(7):
        a = i * tau / 7 + pi / 2; M = b.front(0.02, a); h = [0.046, 0.032][i % 2] if i else 0.05; c = [(0, h), (0.0032, h * 0.66), (0.0052, h * 0.38), (0.0088, h * 0.3), (0.0082, h * 0.12), (0.006, 0), (-0.006, 0), (-0.0085, h * 0.16), (-0.0062, h * 0.34), (-0.0028, h * 0.52), (-0.0034, h * 0.74), (0, h)]
        flat(smooth(c, 2)[:-1], M, G, lambda u, v, h=h: mix('#c98a2c', '#ffd470', v / h), 0.0003, 0.0014, 0.006)
    # The stopper is a flame of glass, lit from within.
    for i, (s, c, d) in enumerate([(1, '#ff7a1e', '#ffd257'), (0.62, '#ffc04a', '#ffdf80')]):
        a = np.arange(20) * tau / 20; rows = []
        for t in np.linspace(0, 1, 13): r = 0.0118 * s * (math.sin(pi * min(1, t * 0.94 + 0.06) ** 0.62) ** 0.85) + 0.0001; rows.append(np.stack([np.cos(a - t * 2.2) * r * (1 + 0.24 * np.sin(a * 3)) + 0.004 * s * math.sin(t * 4.6) * t, np.full(20, 0.136 + 0.046 * s * t), np.sin(a - t * 2.2) * r * (1 + 0.24 * np.sin(a * 3))], -1))
        if i == 0: skin(np.array(rows), 'glass', lambda P, U, V_: mix(c, d, V_), angle=60)
        else: skin(np.array(rows), 'ceramic wet=1 glow=0.9', lambda P, U, V_: mix('#ff6a10', d, V_ * 1.3), angle=60)

# ---- food
def loaf(L=0.096, R=0.045, cuts=4, rows=60, around=40, seed=0, lift=0.0):
    """A long loaf from a stone floor: flat below, its crust torn open along the cuts."""
    t = np.linspace(0.0, 1, rows); x = -np.cos(t * pi) ; x = np.sign(x) * np.abs(x) ** 0.86; a = np.arange(around) * tau / around; T, A = np.meshgrid(x, a, indexing='ij'); f = np.sqrt(np.maximum(0, 1 - np.abs(T) ** 2.35)); X = T * L; Yn, Zn = np.sin(A), np.cos(A); Y = np.where(Yn > 0, Yn * R * 0.98, Yn * R * 0.62) * f ** 0.92; Z = np.sign(Zn) * np.abs(Zn) ** 0.88 * R * 0.93 * f; P = np.stack([X, Y, Z], -1); top = step(0.05, 0.4, Yn)
    lean_, gap = 0.55, 2 * L * 0.78 / cuts; d = np.full(X.shape, 9.0)
    for i in range(cuts): c = (i - (cuts - 1) / 2) * gap; q = (X - c - Z * lean_ + 0.004 * np.sin(Z * 90 + i)) / (gap * 0.33); w = np.sqrt(np.maximum(0.0, 1 - (Z / (R * 0.86)) ** 2)); d = np.where(np.abs(q) < np.abs(d), q / np.maximum(w, 0.05), d)
    d = np.where(top > 0, d, 9.0); open_ = np.exp(-np.abs(d) ** 3 * 1.6) * top; ear = np.exp(-((d + 1.25) / 0.3) ** 2) * top; swell = np.exp(-((np.abs(d) - 1.5) / 0.6) ** 2) * top
    nn = P / (np.linalg.norm(P, axis=2, keepdims=True) + 1e-9); rough_ = N(P, 55, seed) * R * 0.035 + N(P, 210, seed + 5, 2) * R * 0.012
    P = P + nn * (R * (-0.085 * open_ + 0.05 * ear + 0.02 * swell) + rough_ + open_ * N(P, 330, seed + 8, 2) * R * 0.05)[..., None]; P[..., 1] += -P[..., 1].min() + lift
    top_ = clamp(Yn * 0.5 + 0.5); bake = clamp(0.15 + top_ * 0.55 + 0.35 * np.abs(T) ** 4 + N(P, 32, seed + 2) * 0.55); c = mix('#c07a30', '#5e2a0c', bake); c = mix(c, '#3a1806', ear * 0.85 + step(0.9, 1.0, np.abs(T)) * 0.3); c = mix(c, mix('#f0d49a', '#d9ab66', 0.4 + N(P, 260, seed + 4, 2)), clamp(open_ * 1.8 - 0.25)); flour = step(0.05, 0.55, N(P, 24, seed + 11) + 0.5 * N(P, 300, seed + 3, 2)) * top * (1 - open_); c = mix(c, '#ead9b8', flour * 0.3); c = mix(c, '#8a5a2c', step(0.0, -0.5, Yn) * 0.6)
    skin(P, 'ceramic', c, k=1.5, angle=80)
@item(1000)
def bread(): loaf(cuts=4)
def apple(at, r, turn, red='#a01a1a', side='#d8a03a', tilt=(0, 0), leafy=True, seed=0, around=28):
    p = smooth([(0.0001, 0.17), (0.2, 0.08), (0.42, 0.0), (0.72, 0.16), (0.96, 0.62), (0.99, 1.02), (0.86, 1.42), (0.58, 1.66), (0.32, 1.66), (0.14, 1.5), (0.0001, 1.38)], 3)
    with put(at, (tilt[0], turn, tilt[1]), r):
        P = ringed(p, around); a = np.arctan2(P[..., 2], P[..., 0]); low = 1 - step(0, 0.7, P[..., 1]); hi = step(1.25, 1.7, P[..., 1]); P[..., 1] += low * 0.055 * np.cos(a * 5) * step(0.1, 0.5, np.hypot(P[..., 0], P[..., 2])); w = 1 + 0.028 * np.cos(a * 5 + 0.4) * hi + 0.03 * np.cos(a * 2 + seed); P[..., 0] *= w; P[..., 2] *= w
        def peel(P, U, V_):
            a = U * tau; streak = N(np.stack([np.cos(a) * 3, P[..., 1] * 0.35, np.sin(a) * 3], -1), 2.6, seed, 2); k = clamp(0.62 + 0.42 * np.sin(a + seed) + streak * 0.75 + (P[..., 1] - 0.9) * 0.15); c = mix(side, red, k); c = mix(c, '#5c0f14', step(0.75, 1.1, k) * 0.45); deep = np.hypot(P[..., 0], P[..., 2]); return mix(c, '#7a7a30', step(0.34, 0.1, deep) * 0.8)
        skin(P, 'ceramic wet=0.55', peel, k=0.4, angle=80)
        sweep([(0, 1.36, 0), (0.02, 1.62, 0.01), (0.09, 1.86, 0.03), (0.17, 1.98, 0.02)], [0.045, 0.035, 0.04, 0.062], 'walnut', '#5a3a20', 6, 3)
        if leafy: leaf((0.06, 1.78, 0.03), (0.9, 0.35, 0.4), (0, 1, 0), 0.95, 0.46, '#5c8a34', bend=0.9, seed=seed, nv=6)
@item(1200)
def apples():
    apple((-0.043, 0, 0.014), 0.0415, 0.4, seed=1); apple((0.043, 0, 0.019), 0.0415, 2.2, '#a8241c', '#dcb04c', seed=2, leafy=False); apple((0.002, 0, -0.049), 0.0395, 1, '#7d9430', '#b9b850', seed=3, leafy=False); apple((0.001, 0.0595, -0.003), 0.0405, 3.4, '#98181a', '#d99c34', (0.18, 0.1), seed=5)
def cheese_part(R, h, a0, a1, rows, around, seed=0, rind='#cf8f2c'):
    """A wheel, or a slice of one, between two angles, with holes in its cut faces."""
    p = smooth([(0.0001, 0), (R * 0.5, 0), (R * 0.93, 0.0005), (R * 0.985, h * 0.1), (R, h * 0.35), (R, h * 0.65), (R * 0.985, h * 0.9), (R * 0.93, h * 0.9995), (R * 0.5, h), (0.0001, h)], rows); P = ringed(p, around, arc=(a0, a1)); P = P * (1 + np.stack([N(P, 45, seed + i) for i in range(3)], -1) * [0.008, 0.012, 0.008])
    skin(P, 'wax wet=0.2', lambda P, U, V_: mix(mix(rind, '#e0b050', 0.4 + N(P, 40, seed) * 0.9), '#8f5a1c', step(0.15, 0.6, N(P, 95, seed + 2)) * 0.6 + step(0.004, 0, np.minimum(P[..., 1], h - P[..., 1])) * step(R * 0.85, R, np.hypot(P[..., 0], P[..., 2])) * 0.4), wrap=False, k=1, outward=False)
    r = random.Random(seed); X = np.linspace(0, 1, 30); Y = np.linspace(0.0, 1, 15); holes = [(r.uniform(0.12, 0.88), r.uniform(0.18, 0.82), r.uniform(0.004, 0.0095)) for _ in range(9)]
    for a, s in ((a0, 1), (a1, -1)):
        u, v = np.meshgrid(X, Y); e = np.interp(v * h, p[:, 1][p[:, 0] > R * 0.92], p[:, 0][p[:, 0] > R * 0.92]); q = u * e; dent = np.zeros(u.shape)
        for x, y, k in holes: dent = np.maximum(dent, np.sqrt(np.maximum(0, 1 - ((q - x * R) ** 2 + (v * h - y * h) ** 2) / k ** 2)) * k * 0.9)
        dent *= step(0, 0.08, np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v))); n = np.array([math.sin(a), 0, -math.cos(a)]) * s; F = np.stack([np.cos(a) * q, v * h, np.sin(a) * q], -1) - n * dent[..., None]
        skin(F if s > 0 else F[:, ::-1], 'wax wet=0.25', lambda P, U, V_: mix(mix(mix('#f6d880', '#fbe6a0', N(P, 60, seed) + 0.5), '#c88e34', (dent if s > 0 else dent[:, ::-1]) / 0.006), '#b5792a', step(0.955, 1, U if s > 0 else 1 - U) * 0.8), wrap=False, k=1, angle=80, outward=False)
def face_out(first, middle):
    """Turns pieces made since `first` so that they look away from a point."""
    m = Vector(V(HERE[-1][:3, :3] @ np.array(middle) + HERE[-1][:3, 3]))
    for o in BITS[first:]:
        bad = sum((f.center - m).dot(f.normal) * f.area for f in o.data.polygons)
        if bad < 0: o.data.flip_normals()
@item(1100)
def cheese():
    with put((0, 0, -0.012)):
        n = len(BITS); cheese_part(0.089, 0.057, 1.6, 1.6 + tau - 0.82, 2, 60, 3); fix_wedge(n, 1.19)
    with put((-0.034, 0.0565, -0.006), (0, 0.42, 0)): 
        n = len(BITS); cheese_part(0.076, 0.044, -0.36, 0.36, 2, 14, 8); fix_slice(n)
def fix_wedge(n, a):
    # Outer skin looks out from the middle; each cut face looks into the gap.
    o, f, g = BITS[n:n + 3]; m = HERE[-1][:3, 3]; mid = Vector(V(m + [0, 0.028, 0])); gap = Vector(V(m + np.array([math.cos(a) * 0.05, 0.028, math.sin(a) * 0.05])))
    if sum((q.center - mid).dot(q.normal) * q.area for q in o.data.polygons) < 0: o.data.flip_normals()
    for x in (f, g):
        if sum((gap - q.center).dot(q.normal) * q.area for q in x.data.polygons) < 0: x.data.flip_normals()
def fix_slice(n): face_out(n, (0.045, 0.025, 0))
def fish(L=0.178, col=('#a5672c', '#5e3012', '#26120a'), seed=0):
    """Smoked whole, nose at +z, lying on its belly a little on one side."""
    t = np.linspace(0, 1, 34); hi = np.interp(t, [0, 0.03, 0.1, 0.22, 0.4, 0.6, 0.78, 0.9, 1], [0.002, 0.0075, 0.0145, 0.0215, 0.0245, 0.02, 0.0118, 0.0068, 0.0062]); wd = np.interp(t, [0, 0.03, 0.1, 0.22, 0.4, 0.6, 0.78, 0.9, 1], [0.002, 0.0055, 0.0105, 0.0148, 0.0158, 0.0122, 0.0066, 0.0034, 0.0022]); a = np.arange(26) * tau / 26; z = L / 2 - t * L
    P = np.stack([np.cos(a) * wd[:, None] * (1 - 0.18 * np.sin(a)), np.sin(a) * hi[:, None], np.repeat(z[:, None], 26, 1)], -1); gill = np.exp(-((t[:, None] - 0.215 - 0.03 * (1 - np.sin(a) ** 2)) / 0.012) ** 2) * (np.abs(np.cos(a)) > 0.25); P[..., 0] *= 1 - 0.09 * gill; mouth = np.exp(-((np.sin(a) + 0.12) / 0.12) ** 2) * (t[:, None] < 0.07); P[..., :2] *= (1 - 0.35 * mouth)[..., None]
    wrinkle = N(P * [1, 1, 0.4], 160, seed, 2); P[..., 0] += wrinkle * 0.0007 * np.sign(np.cos(a))
    def smoke(P, U, V_):
        y = P[..., 1] / hi[:, None]; c = mix(col[0], col[1], clamp(0.42 + y * 0.6 + N(P, 65, seed) * 0.6)); c = mix(c, col[2], step(0.55, 1, y) * 0.75 + gill * 0.7 + mouth * 0.9); return mix(c, '#b98548', step(-0.2, -0.9, y) * 0.5)
    skin(P, 'scales wet=0.55', lambda P, U, V_: smoke(P, U, V_), k=2.6, angle=80)
    for s in (-1, 1): 
        lump((s * 0.0098, 0.0045, L / 2 - 0.0175), (0.0016, 0.0042, 0.0042), 'ceramic wet=1', '#d8c890', 6, 10); lump((s * 0.0112, 0.0045, L / 2 - 0.0175), (0.0012, 0.0024, 0.0024), 'ceramic wet=1', '#120b08', 5, 8)
        fin([(s * 0.0125, -0.006, L * 0.24), (s * 0.0205, -0.0095, L * 0.13)], 0.012, (0, -0.6, -0.6), col)
    fin([(0, 0.0225, L * 0.13), (0, 0.0365, L * 0.06), (0, 0.0305, -L * 0.03), (0, 0.0195, -L * 0.1)], 0.0, None, col, [(0, 0.021, L * 0.14), (0, 0.022, L * 0.06), (0, 0.019, -L * 0.03), (0, 0.0155, -L * 0.1)])
    fin([(0, -0.0205, L * 0.0), (0, -0.0225, -L * 0.1), (0, -0.0165, -L * 0.19)], 0, None, col, [(0, -0.0165, L * 0.03), (0, -0.0125, -L * 0.1), (0, -0.0085, -L * 0.18)])
    fin([(0, 0.0055, -L * 0.485), (0, 0.022, -L * 0.6), (0, 0.027, -L * 0.665), (0, 0.0095, -L * 0.61), (0, 0, -L * 0.575), (0, -0.0095, -L * 0.61), (0, -0.027, -L * 0.665), (0, -0.022, -L * 0.6), (0, -0.0055, -L * 0.485)], 0, None, col, [(0, 0.005 - i * 0.00125, -L * 0.475) for i in range(9)])
def fin(edge, drop, way, col, root=None):
    """A thin web with rays, from a root line to an edge line."""
    e = np.array(edge, float); r = np.array(root, float) if root else e + 0; 
    if root is None: r = np.array([e[0], e[0] * 0.5 + e[1] * 0.5]); w = np.array(way) / np.linalg.norm(way); e = np.stack([r[0] + w * 0.03 + [0, 0, 0], r[1] + w * 0.022])
    e, r = smooth(e, 3), smooth(r, 3); P = np.array([r + (e - r) * t for t in (0, 0.5, 1)]); P[1:, ::2] += np.array([0.0007, 0, 0]); sheet(P, 0.0011, 'plain wet=0.3', lambda P, U, V_: mix(col[1], col[2], 0.45 + 0.4 * V_ + 0.3 * (np.arange(P.shape[1]) % 2)), thin_edge=False)
@item(1200)
def smoked_fish():
    with put((0, 0, 0), (0, pi / 2 + 0.3, 0)):
        o = [(-0.062, -0.104), (0.062, -0.106), (0.066, -0.098), (0.0665, 0.07), (0.058, 0.085), (0.026, 0.091), (0.019, 0.108), (0.008, 0.116), (-0.008, 0.116), (-0.019, 0.108), (-0.026, 0.091), (-0.058, 0.085), (-0.0655, 0.07), (-0.067, -0.098)]; a = np.array(o); T = lambda u, v, off=0.0: np.stack([np.asarray(u, float), 0.0 + np.full(np.shape(u), off) + N(np.stack([u, v, np.asarray(u) * 0], -1), 14, 2) * 0.0008, -np.asarray(v, float)], -1)
        flat(a, T, 'greywood', lambda u, v: np.minimum(mix('#a47a4a', '#7d5630', 0.5 + N(np.stack([u * 5, v, u * 0], -1), 22, 3) * 0.9), [0.34, 0.27, 0.21]), 0.0, 0.011, 0.022, 25); under(a, T)
        for i, s in enumerate((-1, 1)):
            with put((s * 0.029 + 0.002, 0.0265, s * 0.006 + 0.006), (0, s * 0.09 + (pi if i else 0) * 0, 0.42 * s + (0.1 if i else 0))): fish(0.172 - i * 0.008, seed=i * 3 + 1)
        sweep([(0.045, 0.0105, -0.062), (0.0325, 0.04, -0.06), (0.004, 0.032, -0.0575), (-0.026, 0.0405, -0.06), (-0.047, 0.0105, -0.063)], 0.0013, 'linen', STRING, 6, 5, k=0.6); lump((0.004, 0.0335, -0.0575), (0.0032, 0.0028, 0.003), 'linen', STRING, 6, 8)
        for s, l in ((-1, 0.016), (1, 0.021)): sweep([(0.004, 0.0345, -0.0575), (0.004 + s * 0.008, 0.038, -0.052), (0.004 + s * l, 0.034, -0.046)], 0.001, 'linen', STRING, 5, 3, k=0.6)
def under(a, T): flat(a, lambda u, v, off=0.0: T(u, v, 0)[..., :] * [1, 0, 1] + [0, 0.0002, 0], 'greywood', '#5a4026', 0, 0, 0.2); BITS[-1].data.flip_normals()
@item(1100)
def salted_beef():
    with put((-0.012, 0.049, 0), (0, 0.12, -0.13)):
        t = np.linspace(0, 1, 34); x = -0.074 + t * 0.176; R = np.interp(t, [0, 0.12, 0.3, 0.5, 0.7, 0.85, 0.95, 1], [0.0425, 0.049, 0.0505, 0.043, 0.0285, 0.0185, 0.0142, 0.0115]); R = np.convolve(np.pad(R, 2, 'edge'), [0.1, 0.2, 0.4, 0.2, 0.1], 'valid'); a = np.arange(40) * tau / 40; P = np.stack([np.repeat(x[:, None], 40, 1), np.sin(a) * R[:, None] * 0.98, np.cos(a) * R[:, None] * 0.94], -1); dent = np.zeros(P.shape[:2])
        ties = [-0.045, -0.012, 0.022, 0.056]
        for q in ties: dent += np.exp(-((P[..., 0] - q - 0.004 * np.sin(a * 2 + q * 90)) / 0.0045) ** 2)
        n = N(P, 30, 4); P[..., 1:] *= (1 + n * 0.07 - 0.055 * dent + 0.02 * N(P, 110, 7))[..., None]; fat = step(0.0, 0.5, np.sin(a + 0.4) + N(P, 26, 9) * 0.9)
        def meat(P, U, V_): c = mix('#8a3222', '#4c1712', 0.5 + N(P * [0.35, 1, 1], 85, 3) * 1.1); c = mix(c, '#c98a5c', fat * 0.55 * (1 - V_ * 0.5)); c = mix(c, '#3a110c', dent * 0.45); return c
        skin(P, 'ceramic wet=0.35', meat, ends=(False, True), angle=80)
        # The cut: lean meat round the bone, a rind of fat outside.
        g = np.linspace(0, 1, 13); edge = P[0]; mid = np.array([-0.074, 0.004, 0.0]); F = np.array([mid + (edge - mid) * q + np.array([-0.0045 * math.sqrt(max(0, 1 - q ** 4)), 0, 0]) for q in g])
        def cut_(P, U, V_): w = N(P * [0, 1, 1.7], 75, 5); c = mix('#a83c30', '#7d2420', 0.5 + w); c = mix(c, '#e8c3a0', np.exp(-(w / 0.045) ** 2) * 0.65); c = mix(c, '#ecd6b2', step(0.8, 0.87, V_ + N(P, 60, 2) * 0.06)); c = mix(c, '#8a4a2c', step(0.965, 1, V_)); return np.where((V_ < 0.21)[..., None], C('#efe6cd'), np.where((V_ < 0.12)[..., None], C('#b5523c'), c))
        skin(F, 'ceramic wet=0.55', cut_, ends=(False, False), angle=80); lathe_([(0.0052, 0), (0.0088, 0.0), (0.0094, 0.0012), (0.0094, 0.004)], 'bone', '#efe4c8', 18, ends=(False, False), rot=(0, 0, -pi / 2)); BITS[-1].data.transform(Matrix.Translation(V(HERE[-1][:3, :3] @ np.array([-0.0815, 0.004, 0]))))
        lathe_smooth = smooth([(0.0082, 0), (0.0078, 0.018), (0.0074, 0.034), (0.0088, 0.042)], 3); lathe_(lathe_smooth, 'bone', '#efe4cc', 16, rot=(0, 0, -pi / 2)); BITS[-1].data.transform(Matrix.Translation(V(HERE[-1][:3, :3] @ np.array([0.097, 0, 0]))))
        for i in (-1, 1): lump((0.1375, i * 0.0068, i * 0.001), (0.0098, 0.0096, 0.0092), 'bone', '#f0e6ce', 9, 12, bumps=0.12, seed=i)
        for q in ties: r = float(np.interp(q, x, R)); sweep([(q + 0.004 * math.sin(z * 2 + q * 90), math.sin(z) * r * 0.975, math.cos(z) * r * 0.945) for z in np.arange(20) * tau / 20], 0.0015, 'linen', STRING, 6, 1, True, k=0.6)
        sweep([(-0.079, 0.036, 0.018), *[(q, math.sin(1.0) * float(np.interp(q, x, R)) + 0.0005, math.cos(1.0) * float(np.interp(q, x, R)) * 0.97) for q in np.linspace(-0.066, 0.06, 9)]], 0.0014, 'linen', STRING, 6, 2, k=0.6)
@item(1100)
def honey():
    p = smooth([(0.0001, 0.001), (0.035, 0.001), (0.035, 0.001), (0.0378, 0), (0.0405, 0.002), (0.0525, 0.018), (0.0572, 0.04), (0.0535, 0.062), (0.0445, 0.077), (0.0395, 0.0825), (0.0395, 0.0825), (0.0432, 0.0862), (0.0442, 0.0905), (0.0412, 0.0932), (0.0372, 0.0912), (0.0355, 0.086), (0.0352, 0.078)], 4); t = Turned(p[(np.arange(len(p)) < 41)]); P = ringed(p, 40)
    skin(P * (1 + 0.012 * N(P * [1, 3, 1], 22, 2)[..., None] * [1, 0, 1]), 'ceramic wet=0.6', lambda P, U, V_: mix(mix(mix('#96582a', '#c98a4a', 0.5 + N(P * [1, 3, 1], 30, 1) * 0.9), '#5f3416', step(0.022, 0.004, P[..., 1]) * 0.6), '#7a4520', 0.35 * (np.sin(P[..., 1] * 1500) > 0.75) * (P[..., 1] < 0.08)), ends=(True, False))
    H_, D = '#d9780a', '#a3560a'; wet = 'ceramic wet=1 glow=0.3'
    lathe_([(0.0375, 0.0885), (0.036, 0.0892), (0.02, 0.0888), (0.0001, 0.0892)], wet, lambda P, U, V_: mix('#f79c20', '#c46a0a', V_ + N(P, 60, 1) * 0.4), 36, ends=(False, False))
    # Honey over the rim, thin above and gathered in drops below.
    a = pi / 2 - np.arange(84) * tau / 84; long = 0.0035 + 0.0015 * np.sin(a * 5); drop = np.zeros(84)
    for q, l in [(1.95, 0.041), (1.1, 0.026), (2.75, 0.03), (0.35, 0.047), (4.0, 0.035), (5.2, 0.022)]: e = np.exp(-(((a - q + pi) % tau - pi) / 0.125) ** 4); long = np.maximum(long, l * e); drop = np.maximum(drop, e)
    outer = p[24:]; k = int(np.argmax(p[:, 1])); path = p[:k + 1][::-1]; dist = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]); rows = []
    rows.append(np.stack([np.cos(a) * 0.0365, np.full(84, 0.0892), np.sin(a) * 0.0365], -1))
    for s in np.linspace(0, 1, 10): d = long * s; r, y = np.interp(d, dist, path[:, 0]), np.interp(d, dist, path[:, 1]); off = 0.0009 + drop * (0.0012 + 0.0034 * np.exp(-((s - 0.86) / 0.13) ** 2)) * (1 if s < 1 else 0) - (0.0013 if s == 1 else 0); rows.append(np.stack([np.cos(a) * (r + off), y + 0.0011 * (1 - s), np.sin(a) * (r + off)], -1))
    skin(np.array(rows), wet, lambda P, U, V_: mix(H_, '#ffa829', 0.2 + 0.5 * V_ + N(P, 80, 1) * 0.4), ends=(False, False), angle=80)
    with put((-0.004, 0.071, -0.004), (0.2, 0, -0.42)):
        lathe_(smooth([(0.0028, 0), (0.0036, 0.02), (0.003, 0.05), (0.0036, 0.066)], 3), 'greywood', '#a8885c', 12, k=4); q = [(0.0036, 0.066)]
        for i in range(5): e = 0.0135 - abs(i - 2) * 0.0017; y = 0.0695 + i * 0.0066; q += [(0.0055, y), (0.0055, y), (e, y + 0.0009), (e + 0.0004, y + 0.0022), (e, y + 0.0036), (0.0055, y + 0.0045), (0.0055, y + 0.0045)]
        lathe_(smooth(q + [(0.004, 0.103), (0.0001, 0.104)], 2), 'greywood', lambda P, U, V_: np.minimum(mix('#a8885c', '#e0951c', step(0.2, 0.6, N(P, 90, 2) + 0.25)), [0.42, 0.33, 0.24]), 18, k=4, angle=50)
    M = t.front(0.037); label(M, 0.037, 0.03, seed=7); hexa = lambda x, y, r: [(x + math.cos(pi / 6 + i * pi / 3) * r, y + math.sin(pi / 6 + i * pi / 3) * r) for i in range(6)]
    for x, y in [(0, 0), (0.0093, 0), (-0.0093, 0), (0.00465, 0.00805), (-0.00465, 0.00805), (0.00465, -0.00805), (-0.00465, -0.00805)]: flat(hexa(x, y, 0.0045), M, 'ceramic wet=0.3', '#d98a1a' if (x, y) != (0, 0) else '#8a4a10', 0.0014, 0.0003)
@item(1100)
def ale():
    n = 16; around = 96; p = smooth([(0.0575, 0.0), (0.06, 0.0006), (0.0605, 0.002), (0.0685, 0.032), (0.0738, 0.062), (0.0745, 0.08), (0.0738, 0.098), (0.0685, 0.128), (0.0605, 0.158), (0.06, 0.1594), (0.0575, 0.16)], 2); t = Turned(p)
    def crack(U): return np.exp(-((((U * n) % 1) - 0.5) / 0.055) ** 2)
    P = ringed(p, around); U = np.arange(around) / around; P[..., [0, 2]] *= (1 - 0.018 * crack(U))[None, :, None]; tone = np.random.RandomState(3).uniform(-0.35, 0.35, n)
    skin(P, 'greywood', lambda P, U, V_: np.minimum(mix(mix('#9a6434', '#5f3a1c', clamp(0.45 + tone[(U * n).astype(int) % n] + N(P * [1, 0.15, 1], 120, 2) * 0.6)), '#1c100a', crack(U) * 0.85 + step(0.03, 0, P[..., 1]) * 0.35), [0.33, 0.26, 0.2]), ends=(False, False), k=2.5)
    for y, s in ((0.0, -1), (0.16, 1)):
        i = 0.008; ring_ = [(0.0575, y), (0.0545, y - s * 0.0006), (0.0535, y - s * i)]; skin(ringed(ring_ if s < 0 else ring_[::-1], 48), 'greywood', '#7a4e2a', ends=(False, False), k=2.5)
        for q in range(5): x0, x1 = -0.0535 + q * 0.0214, -0.0535 + (q + 1) * 0.0214 - 0.0006; xs = np.linspace(x0, x1, 5); z = np.sqrt(np.maximum(0, 0.0537 ** 2 - xs ** 2)); flat([*zip(xs, -z), *zip(xs[::-1], z[::-1])] if 0 < q < 4 else [*zip(xs, -z), *[c for c in zip(xs[::-1], z[::-1]) if c[1] > 1e-5]], lambda u, v, off=0.0, s=s, y=y: np.stack([np.asarray(u, float), np.full(np.shape(u), y - s * (i - off)), -s * np.asarray(v, float)], -1), 'greywood', ['#8a5a30', '#9a6636', '#80522a', '#946032', '#885630'][q], 0, 0.0008, 0.03)
    for y, h in ((0.013, 0.0115), (0.0475, 0.0085), (0.1125, 0.0085), (0.147, 0.0115)):
        r = [t.radius(y - h / 2), t.radius(y + h / 2)]; lathe_([(r[0] - 0.0006, y - h / 2), (r[0] + 0.0014, y - h / 2 + 0.0003), (r[1] + 0.0014, y + h / 2 - 0.0003), (r[1] - 0.0006, y + h / 2)], 'iron polish=0.3', '#4a4643', 48, ends=(False, False), k=1)
        for i in (-1, 1): bead(tuple(t.on(pi / 2 + 1.1 + i * 0.05, y, 0.0014)), 0.0021, 'iron polish=0.3', '#5a5552', 4, 7)
    M = t.front(0.082); label(M, 0.041, 0.043, seed=5); flat([(-0.0085, -0.0105), (0.0045, -0.0105), (0.0052, 0.006), (-0.0092, 0.006)], M, 'gold', '#d59a30', 0.0014, 0.0004, 0.006); stroke(smooth([(0.005, 0.003), (0.0105, 0.0022), (0.0105, -0.006), (0.0048, -0.0072)], 4), 0.0021, M, 'gold', '#b57e24', 0.0015)
    for x, y, r in [(-0.0068, 0.0072, 0.0034), (-0.0018, 0.0088, 0.0042), (0.0032, 0.0072, 0.0032)]: flat(disc(12, r, (x, y)), M, 'ceramic', '#fbf4e2', 0.0019, 0.0004)
    for x in (-0.005, -0.0018, 0.0014): stroke([(x, 0.002), (x, -0.0085)], 0.0007, M, col='#8a5a18', off=0.002)
    # The tap.
    with put((0, 0.0305, 0.0665), (pi / 2, 0, 0)): lathe_(smooth([(0.0098, 0), (0.0098, 0.003), (0.0098, 0.003), (0.0066, 0.0045), (0.0062, 0.013), (0.0082, 0.016), (0.0082, 0.023), (0.0082, 0.023), (0.0058, 0.0255), (0.0048, 0.034), (0.006, 0.036), (0.0055, 0.0385), (0.0025, 0.0385), (0.0025, 0.03)], 2), 'greywood', '#a07a4a', 18, ends=(False, False), k=4)
    lathe_(smooth([(0.0035, 0.0225), (0.0044, 0.036), (0.0036, 0.0465), (0.005, 0.0485)], 2), 'walnut', '#6a4224', 12); 
    for o in BITS[-1:]: o.data.transform(Matrix.Translation(V((0, 0, 0.086))))
    lump((0, 0.053, 0.086), (0.0115, 0.0046, 0.0036), 'walnut', '#6a4224', 7, 10)
@item(1200)
def trail_rations():
    sec = rounded(4.5); around = 72; a = pi / 2 - np.arange(around) * tau / around; rows = []
    for t in np.linspace(0, 1, 17):
        r = np.interp(t, [0, 0.04, 0.12, 0.35, 0.6, 0.8, 1], [0.93, 0.985, 1.0, 1.015, 0.98, 1.0, 1.13]); fold = (0.5 + t * 2.4) * 0.012 * np.sin(a * 11 + 1.5 * np.sin(a * 2)) + 0.012 * np.sin(a * 5 + t * 6); y = np.interp(t, [0, 0.12, 0.6, 0.8, 1], [0, 0.007, 0.042, 0.053, 0.0575]) + 0.0065 * t ** 3 * np.sin(a * 4 + 0.7) + 0.003 * t ** 3 * np.sin(a * 9); R = r * (1 + fold) * sec(a); rows.append(np.stack([np.cos(a) * R * 0.072, y, np.sin(a) * R * 0.048], -1))
    P = np.array(rows); inn = P[::-1][:6].copy(); mid = np.array([0, 0, 0]); inn[..., [0, 2]] *= 0.965; inn[0, :, 1] -= 0.0004; low = inn[-1].copy(); low[:, 1] = 0.036; end = low * [0.5, 1, 0.5]
    skin(np.concatenate([P, inn, [low, end]]), 'linen wet=0.12', lambda P, U, V_: mix(mix('#7d6c3e', '#b09c64', 0.55 + 0.35 * np.sin((pi / 2 - U * tau) * 11 + 1.5 * np.sin((pi / 2 - U * tau) * 2)) + N(P, 45, 3) * 0.6), '#54472a', step(0.42, 0.9, N(P, 28, 8)) * 0.6 + step(0.012, 0, P[..., 1]) * 0.5), k=2.0, angle=70)
    for i in range(3):   # Hard biscuits, pricked before baking.
        with put((-0.037 + i * 0.0135, 0.0655 + i * 0.001, -0.001 - i * 0.002), (0.05 * i, 0.12 * (i - 1), pi / 2 - 0.27)):
            q = ringed(smooth([(0.0001, 0), (0.024, 0), (0.0285, 0.0018), (0.0295, 0.0052), (0.0282, 0.0088), (0.024, 0.0106), (0.0001, 0.0106)], 3), 30); q *= (1 + 0.02 * N(q, 50, i)[..., None]); skin(q, 'bone', lambda P, U, V_, i=i: mix(mix('#d2a261', '#9c6428', 0.35 + N(P, 70, i) * 0.8 + step(0.022, 0.03, np.hypot(P[..., 0], P[..., 2])) * 0.55), '#6f4018', 0.15), angle=60)
            for d in range(7): z = d * tau / 6; bead(((math.cos(z) * 0.0135 if d < 6 else 0), 0.0104, (math.sin(z) * 0.0135 if d < 6 else 0)), 0.0016, 'ceramic', '#5a3414', 3, 6, 0.4); bead(((math.cos(z) * 0.0135 if d < 6 else 0), 0.0002, (math.sin(z) * 0.0135 if d < 6 else 0)), 0.0016, 'ceramic', '#5a3414', 3, 6, 0.4)
    for i in range(4):   # Dried meat.
        with put((0.019 + i * 0.011, 0.066 - (i % 2) * 0.003, 0.014 - i * 0.0085), (0.12 * (i - 1), 0.35 * (i - 1.5), -0.24 - i * 0.09)):
            y = np.linspace(-0.034, 0.034, 12); w = np.linspace(-1, 1, 5); q = np.array([[(0.0078 * u * (1 + 0.16 * math.sin(v * 210 + i)) + 0.0035 * math.sin(v * 75 + i * 2), v, 0.0022 * math.sin(u * 2.4 + v * 90 + i)) for u in w] for v in y]); sheet(q, 0.0036, 'ceramic wet=0.45', lambda P, U, V_, i=i: mix(mix('#6a2416', '#3c120c', 0.5 + N(P * [1, 0.2, 1], 260, i) * 1.2), '#b06a48', step(0.5, 0.8, N(P * [1, 0.3, 1], 190, i + 4)) * 0.6), angle=50)
    for i, (x, z, c, r) in enumerate([(0.03, 0.031, '#7a2434', 0.0108), (0.012, 0.0335, '#55284e', 0.0102), (0.047, 0.0275, '#8a5a1e', 0.0098), (-0.006, 0.0325, '#7a2434', 0.0088)]): lump((x, 0.0545, z), (r, r * 0.82, r), 'ceramic wet=0.5', c, 9, 12, (0.3 * i, i, 0), 0.32, i)
    with put((0, 0, 0)):   # A strap round it all, with a buckle.
        w = np.linspace(-0.0055, 0.0055, 3)
        for x0 in (-0.0,):
            prof = np.array([(0.0135, 0.0)] + [(0, 0)]) ; ang = np.linspace(0, tau, 49)[:-1]; R = lambda q: 1.035 * sec(q); ring_ = np.stack([np.cos(ang) * R(ang) * 0.0725, np.full(48, 0.024), np.sin(ang) * R(ang) * 0.049], -1); q = np.stack([ring_ * [1, 0, 1] * k + [0, 0.024 + h, 0] for h, k in [(-0.0062, 1.0), (-0.0062, 1.022), (-0.0045, 1.032), (0.0045, 1.032), (0.0062, 1.022), (0.0062, 1.0)]]); skin(q, 'leather', '#5b371e', ends=(False, False), k=2)
    with put((0.004, 0.024, 0.0525)):
        sweep([(-0.0085, -0.0085, 0), (0.0085, -0.0085, 0), (0.0085, 0.0085, 0), (-0.0085, 0.0085, 0)], 0.0015, 'brass', BRASS, 7, 4, True); sweep([(-0.0078, 0, 0.0004), (0, 0, 0.0014), (0.0088, 0, 0.001)], [0.0011, 0.0011, 0.0008], 'brass', BRASS, 6, 3); block((0.026, 0.0108, 0.0028), (0.0185, 0, 0.0002), (0, 0.08, 0), 'leather', '#6a4226', 0.0008); 
        for i in range(3): bead((0.0135 + i * 0.0055, 0, 0.0014 - i * 0.0004), 0.0009, 'ceramic', '#1c110a', 4, 6)
@item(1000)
def spiced_wine():
    b = Bottle([(0.03, 0.004), (0.0355, 0.0003), (0.0378, 0.0012), (0.039, 0.0045), (0.0392, 0.03), (0.0392, 0.086), (0.0372, 0.099), (0.0295, 0.114), (0.0185, 0.1265), (0.0143, 0.136), (0.0135, 0.148), (0.0135, 0.178)], 0.13, '#3a0b18', '#6a1526', '#6f7a4c', 0.08, 40, wall_=0.0012, fine=1.3)
    ringband(0.1745, 0.0136, 0.0042, 0.0016, 'glass', '#6f7a4c', 28); dipped(0.163, 0.1865, lambda y: 0.0158 if y > 0.1715 else 0.0138, '#a3242e', [(1.0, 0.02), (1.75, 0.009), (2.7, 0.024), (4.1, 0.013), (5.5, 0.021)], 1)
    M = b.front(0.0565); label(M, 0.058, 0.046, seed=9, across=14)
    for y in (0.0165, -0.0165): stroke([(-0.0235, y), (-0.008, y + 0.0004), (0.0235, y)], 0.0012, M, col='#8c2f2b', off=0.0013)
    v = [(math.cos(i * pi / 8 + pi / 2) * (0.0105 if i % 2 == 0 else 0.0038), math.sin(i * pi / 8 + pi / 2) * (0.0105 if i % 2 == 0 else 0.0038) + 0.002) for i in range(16)]; flat(v, M, 'ceramic', '#b06a22', 0.0013); flat(disc(10, 0.0022, (0, 0.002)), M, 'ceramic', '#7a2424', 0.0016); stroke(smooth([(-0.014, -0.0112), (-0.006, -0.0098), (0.004, -0.0118), (0.014, -0.0104)], 4), 0.001, M, off=0.0013)
    # Cinnamon and a star of anise beside it, under the string.
    with put((0.0555, 0.0068, 0.026), (0, 0.16, 0)):
        for i, x in enumerate((-0.0068, 0.0068)):
            z = np.linspace(-0.029, 0.029 - i * 0.005, 6); q = np.linspace(0.35, tau * 1.32, 20); r = 0.0064 - 0.0032 * q / q[-1]; sheet(np.stack([np.stack([x + np.cos(q + i) * r * (1 + 0.05 * math.sin(c * 200)), np.sin(q + i) * r, np.full(20, c)], -1) for c in z]), 0.0009, 'walnut', lambda P, U, V_, i=i: np.minimum(mix(['#8f5228', '#7d4420'][i], '#4a2510', 0.4 + N(P * [1, 1, 0.2], 200, i)), 0.2), k=4)
        sweep([(math.cos(j * tau / 14) * 0.0142, math.sin(j * tau / 14) * 0.0072, 0.002 + 0.0014 * math.sin(j)) for j in range(14)], 0.0011, 'linen', STRING, 5, 2, True, k=0.6)
        for i in range(8): 
            with put((0.0, 0.0095, 0.002), (0.1, i * tau / 8, 0)): lump((0, 0.0004, 0.006), (0.0019, 0.0016, 0.0053), 'walnut', '#5c3014', 5, 7); bead((0, 0.0016, 0.0068), 0.0012, 'ceramic wet=0.9', '#8a4a18', 4, 6)
@item(2200)
def feast_basket():
    up, n = 20, 40; R = lambda t: 0.0575 + 0.0265 * t ** 0.8; H0 = 0.068
    # Willow woven over and under its ribs.
    for j in range(9):
        t = j / 8; y = 0.0045 + t * (H0 - 0.009); a = np.arange(n) * tau / n; w = np.cos(a * up / 2 + j * pi) * 0.0026; tone = ['#9c7440', '#85602f', '#b08950', '#8f6a3a'][(j * 3) % 4]
        sweep([(math.cos(q) * (R(t) + e), y, math.sin(q) * (R(t) + e)) for q, e in zip(a, w)], 0.0041, 'straw', lambda P, U, V_, tone=tone: mix(tone, C(tone) * 0.55, 0.3 + N(P, 70, 1) + 0.4 * np.sin(U * tau)), 5, 1, True, k=0.8)
    for i in range(up): a = i * tau / up; sweep([(math.cos(a) * (R(t) + 0.0004), t * H0, math.sin(a) * (R(t) + 0.0004)) for t in (0, 0.35, 0.7, 1.0)], 0.0025, 'straw', '#a8824a', 4, 1, k=0.8)
    skin(ringed([(0.0001, 0.003), (0.056, 0.003), (0.0575, 0.006), (0.075, 0.05), (0.08, 0.062)], 24), 'straw', '#3a2814', ends=(False, False), k=1)
    for q in (0, 1):   # A braided rim and handle.
        sweep([(math.cos(i * tau / 48) * (0.0855 + 0.002 * math.cos(i * tau / 4 + q * pi)), H0 + 0.0035 + 0.0026 * math.sin(i * tau / 4 + q * pi), math.sin(i * tau / 48) * (0.0855 + 0.002 * math.cos(i * tau / 4 + q * pi))) for i in range(48)], 0.0036, 'straw', ['#a47c46', '#c09a5c'][q], 5, 1, True, k=0.8)
        arc = np.linspace(-0.12, pi + 0.12, 26); sweep([(math.cos(b) * 0.0875 + 0.0022 * math.cos(i * 1.5 + q * pi) * math.cos(b), 0.071 + math.sin(b) * 0.113 + 0.0022 * math.cos(i * 1.5 + q * pi) * math.sin(b), 0.0024 * math.sin(i * 1.5 + q * pi)) for i, b in enumerate(arc)], 0.0036, 'straw', ['#8f6a3a', '#b08950'][q], 6, 1, k=0.8)
    # A red cloth with a pale stripe, lapping over the rim.
    a = pi / 2 - np.arange(80) * tau / 80; rows = []
    for t in [0, 0.2, 0.4, 0.55, 0.66, 0.74, 0.8, 0.84, 0.875, 0.89, 0.91, 0.925, 0.96, 1]: r = np.interp(t, [0, 0.55, 0.72, 0.82, 1], [0.0, 0.066, 0.0835, 0.0915, 0.0945]); y = np.interp(t, [0, 0.5, 0.7, 0.8, 1], [0.075, 0.0765, 0.0845, 0.083, 0.0605]) + (0.004 * np.sin(a * 6 + t * 5) * min(1, t * 1.6)) + (t > 0.9) * 0.006 * np.sin(a * 4); rows.append(np.stack([np.cos(a) * (r + 0.0022 * t ** 2 * np.sin(a * 14)), y, np.sin(a) * (r + 0.0022 * t ** 2 * np.sin(a * 14))], -1))
    P = np.array(rows); lap = P[-1:] * [0.975, 1, 0.975]
    def check(P, U, V_): j = np.round(V_ * (len(P) - 1)); return mix(mix('#8e2422', '#6c1818', 0.5 + N(P, 40, 2)), '#e6d6b8', np.isin(j, (9, 11)) * 0.9)
    skin(np.concatenate([P, lap]), 'linen', check, ends=(False, False), k=2, angle=70)
    with put((-0.022, 0.0715, -0.03), (0.0, 0.42, 0.2)): loaf(0.05, 0.0245, 3, 30, 22, 3)
    apple((0.044, 0.0735, 0.026), 0.0235, 0.5, seed=1, around=18); apple((0.012, 0.0735, 0.0475), 0.0215, 2.1, '#a8241c', '#dcb04c', seed=2, around=16, leafy=False)
    with put((-0.068, 0.0765, 0.026), (0, 0.35, 0.05)): k = len(BITS); cheese_part(0.054, 0.029, -0.32, 0.32, 1, 7, 4); face_out(k, (0.03, 0.0145, 0))
    r = random.Random(2)
    for i in range(17): t = i / 16; q = r.uniform(0, tau); w = 0.0135 * (1 - t * 0.55); lump((0.05 + math.cos(q) * w, 0.081 + (1 - abs(t - 0.45)) * 0.0165 * r.uniform(0.6, 1), -0.03 + math.sin(q) * w + 0.012 * t), (0.0072, 0.0078, 0.0072), 'ceramic wet=0.6', ['#4a2058', '#5e2f6c', '#3c1a4a'][i % 3], 6, 8)
    sweep([(0.05, 0.093, -0.028), (0.046, 0.104, -0.032), (0.038, 0.107, -0.04)], 0.0015, 'walnut', '#5c4424', 5, 2)
    with put((-0.002, 0.079, -0.028), (-0.32, 0, -0.34)): 
        lathe_(smooth([(0.021, -0.012), (0.0205, 0.012), (0.0125, 0.031), (0.0085, 0.04), (0.0085, 0.052)], 3), 'ceramic wet=1', lambda P, U, V_: mix('#2a0d14', '#4a3a20', 0.2 + 0.2 * V_), 20); dipped(0.052, 0.0705, lambda y: 0.0092, '#a3242e', [(1.6, 0.008), (3.4, 0.005)], 3, around=18)

# ---- herbs and vials
@item(1300)
def herbs():
    r = random.Random(7)
    for i in range(9):
        a = i * 2.4; o = 0.0035 + (i % 3) * 0.0035; h = 0.125 + (i * 5 % 7) * 0.0062; out = 0.013 + (i % 4) * 0.0105; d = np.array([math.cos(a), 0, math.sin(a)]); foot = -d * (0.007 + 0.009 * r.random()); at = lambda t: foot * (1 - t / 0.36) * (t < 0.36) + d * (o * min(1, t / 0.36) + out * max(0, (t - 0.36) / 0.64) ** 1.5) + np.array([0, 0.0012 + h * t, 0]); green = ['#5f9444', '#7dac54', '#547f42'][i % 3]
        sweep([tuple(at(t)) for t in (0, 0.2, 0.36, 0.55, 0.78, 1)], [0.0019, 0.0018, 0.0017, 0.0015, 0.0012, 0.0008], 'ceramic wet=0.1', '#6d8a45', 5, 2)
        for j in range(4):
            t = 0.52 + j * 0.135 + r.uniform(-0.02, 0.02); c = at(min(t, 1)); size = 1 - 0.13 * j
            for s in (0, 1): b = a + j * 1.57 + s * pi + r.uniform(-0.3, 0.3); w = np.array([math.cos(b), 0.55 + 0.25 * j / 3, math.sin(b)]); leaf(c, w, (0, 1, 0), 0.037 * size, 0.0215 * size, green, bend=r.uniform(0.5, 1.1), seed=i * 9 + j * 2 + s, nu=5, nv=5, fold=0.4)
        if i % 2 == 0:
            for j in range(7): t = j / 6; q = j * 2.4; c = at(1) + np.array([math.cos(q) * 0.0034 * (1.1 - t), 0.002 + t * 0.0175, math.sin(q) * 0.0034 * (1.1 - t)]); lump(tuple(c), (0.0026, 0.0031, 0.0026), 'ceramic', ['#a688d8', '#8a68c4', '#c9b4ea'][j % 3], 4, 6)
    bound(0.0455, 0.0098, 4, 0.0015, tails=0.03)
@item(1000)
def glass():
    # Three clean vials in a rack.
    for y, d, c in ((0.007, 0.052, '#7a4f2c'), (0.0625, 0.05, '#93663a')):
        if y < 0.05: block((0.152, 0.0115, d), (0, y, 0), mat='oak', col=c, bevel_=0.0018)
        else:   # The upper board is pierced: strips round three round holes.
            hole = [disc(20, 0.0168, ((i - 1) * 0.045, 0)) for i in range(3)]; o = outline('bit', [(-0.0755, -0.025), (0.0755, -0.025), (0.0755, 0.025), (-0.0755, 0.025)], 0.0095, (0, y, 0), (-pi / 2, 0, 0), 'oak', 0.0012, hole); bake_place(o); dye(o, c); uv_box(o); BITS.append(o)
    for s in (-1, 1): block((0.0105, 0.0775, 0.05), (s * 0.0758, 0.0388, 0), mat='oak', col='#7a4f2c', bevel_=0.0018); 
    for s in (-1, 1):
        for y in (0.007, 0.0625):
            for z in (-0.014, 0.014): lump((s * 0.0812, y, z), (0.0011, 0.0021, 0.0021), 'walnut', '#4a2f1a', 4, 7)
    for i in range(3):
        with put(((i - 1) * 0.045, 0.0128, 0), (0, i, (i - 1) * 0.02)):
            p = smooth([(0.0001, 0), (0.0075, 0.0009), (0.0132, 0.0058), (0.0152, 0.014), (0.0154, 0.05), (0.0154, 0.079), (0.0143, 0.0865), (0.0126, 0.091), (0.0126, 0.0955)], 4); q = [(0.0151, 0.0968), (0.0168, 0.0982), (0.0166, 0.1), (0.0146, 0.1008), (0.0122, 0.0998), (0.0112, 0.097), (0.0112, 0.088)]
            skin(ringed(np.concatenate([p, q]), 28), 'glass', lambda P, U, V_: mix('#cfe8e6', '#7fb8b4', step(0.008, 0, P[..., 1]) * 0.8 + step(0.094, 0.099, P[..., 1]) * 0.35), ends=(False, False), angle=55)

# ---- curios
def tilted(t): return put((0, 0.003, 0), (t, 0, 0))
def prop(y, z, long, w=0.012, mat='walnut', col='#5f3c22'):
    """A strut behind something that leans back."""
    block((w, long, 0.006), (0, y, z), (0.32, 0, 0), mat, col, 0.0014)
@item(1000)
def lucky_coin():
    with tilted(-0.22), put((0, 0.0595, 0), (pi / 2, 0, 0)):
        edge = lambda a, y: 1 + 0.008 * np.sin(a * 90) * (np.abs(y) < 0.0035); p = smooth([(0.0001, -0.0036), (0.048, -0.0036), (0.0505, -0.0052), (0.0565, -0.0052), (0.0588, -0.0032), (0.0588, 0.0032), (0.0588, 0.0032), (0.0565, 0.0052), (0.0505, 0.0052), (0.048, 0.0032), (0.036, 0.003), (0.025, 0.0029), (0.015, 0.0028), (0.007, 0.0028), (0.0001, 0.0028)], 2); P = ringed(p, 180 if False else 96, lambda a, y: 1 + 0.01 * (np.round(a / tau * 96) % 2) * (np.abs(y) < 0.0034)); P[..., 1] += N(P, 60, 2) * 0.0004
        skin(P, 'gold polish=0.35', lambda P, U, V_: mix(mix('#ffc85e', '#a8701f', step(0.25, 0.7, N(P, 70, 3)) * 0.45), '#7a4c14', step(0.047, 0.0495, np.hypot(P[..., 0], P[..., 2])) * step(0.0525, 0.05, np.hypot(P[..., 0], P[..., 2])) * 0.7), k=1)
        T = lambda u, v, off=0.0: np.stack([np.asarray(u, float), 0.0029 + np.asarray(off, float) + 0 * np.asarray(u), -np.asarray(v, float)], -1)
        for i in range(4):   # Clover leaves, each two rounded lobes with a crease.
            q = pi / 4 + i * pi / 2; t = np.linspace(0, tau, 23)[:-1]; heart = np.stack([0.0162 * np.sin(t) ** 3 * 0.92, 0.0128 * np.cos(t) - 0.0048 * np.cos(2 * t) - 0.0018 * np.cos(3 * t)], 1) * 0.92 + [0, 0.0165]; rows = []
            for f, h in [(1, 0), (0.97, 0.0014), (0.8, 0.0026), (0.45, 0.003), (0.0, 0.0024)]: g = (heart - [0, 0.0145]) * f + [0, 0.0145]; h = h - 0.0012 * np.exp(-(g[:, 0] / 0.0016) ** 2) * (h > 0); rows.append(T(g[:, 0] * math.cos(q - pi / 2) - g[:, 1] * math.sin(q - pi / 2), g[:, 0] * math.sin(q - pi / 2) + g[:, 1] * math.cos(q - pi / 2) + 0.003, h - 0.0001))
            skin(np.array(rows), 'gold polish=0.6', lambda P, U, V_: mix('#a8701f', '#f5c65c', V_ * 1.4), ends=(False, False), k=1, angle=70)
        sweep([tuple(T(np.array(u), np.array(v), 0.0004)) for u, v in [(0, 0.003), (0.0035, -0.013), (0.012, -0.027), (0.0165, -0.031)]], [0.0016, 0.0021, 0.0024, 0.0032], 'gold polish=0.6', '#f0bf55', 7, 4)
        for i in range(32): a = i * tau / 32; bead(tuple(T(np.array(math.cos(a) * 0.0437), np.array(math.sin(a) * 0.0437), 0.0002)), 0.0017 if i % 2 else 0.0011, 'gold polish=0.6', '#f0bf55', 4, 6)
    # A little stand of bent iron holds it up.
    for s in (-1, 1): sweep([(s * 0.034, 0.018, 0.0225), (s * 0.034, 0.0075, 0.021), (s * 0.034, 0.0022, 0.008), (s * 0.026, 0.0022, -0.028), (s * 0.012, 0.03, -0.0215), (0, 0.062, -0.0225)], [0.0026, 0.0024, 0.0022, 0.0022, 0.002, 0.0018], 'iron polish=0.3', '#4a4643', 7, 4)
@item(1100)
def old_map():
    # One sheet that has never lost its curl: rolled at both sides, propped on the wooden case it came in.
    W, D = 0.158, 0.146
    def M(u, v, off=0.0): 
        u, v = np.broadcast_arrays(np.asarray(u, float), np.asarray(v, float)); y = 0.0015 + u * u * 1.35 + 0.0016 * np.sin(v * 34 + 1) + 0.0008 * np.sin(u * 60 + v * 25); return np.stack([u, y + off, -v], -1)
    with put((0, 0.0345, 0.004), (0.46, 0, 0)):
        v = np.linspace(-1, 1, 22); e = 0.0022 * N(np.stack([v * 0, v * 9, v * 0], -1), 1, 3) ; u = np.linspace(-1, 1, 19); rows = []
        for j, q in enumerate(v):
            row = [];
            for s in (-1, 1):
                a = np.linspace(0, tau * 1.45, 21)[1:]; r = 0.0118 - 0.0036 * a / a[-1]; b = M(s * W / 2, q * D / 2)[..., :]; c = b + np.array([0, 0.0118, 0]); roll = np.stack([c[0] + s * np.sin(a) * r, c[1] - np.cos(a) * r, np.full(20, c[2])], -1); row.append(roll)
            flat_ = M(u * W / 2, q * D / 2 + 0.0024 * N(np.stack([u * 5, u * 0 + (1 if q > 0 else 9), u * 0], -1), 1, 5) * (abs(q) == 1)); rows.append(np.concatenate([row[0][::-1], flat_, row[1]]))
        P = np.array(rows); n0 = 20
        def old(P, U, V_): e = np.maximum(np.abs(V_ * 2 - 1), clamp(np.abs(P[..., 0]) / (W / 2)) * 0.9); w = N(P, 24, 2); c = mix('#d9bd80', '#c0995a', 0.5 + w); return mix(c, '#6f4a22', step(0.72, 1.08, e + 0.3 * N(P, 60, 5)) * 0.75 + step(0.5, 0.75, N(P, 38, 9)) * 0.35)
        sheet(P[:, ::-1] if False else P, 0.0009, 'paper', old, k=1.5, angle=70)
        ink = '#4a3018'; red = '#a01c1c'
        def pen(p, w, col=ink, c=False): stroke(p, w, M, col=col, off=0.0009, closed=c)
        for i in range(7): x, y = -0.052 + i * 0.0142, -0.036 + i * 0.0092 + 0.0085 * math.sin(i * 1.5); dx, dy = 0.0043, 0.0028 + 0.0038 * math.cos(i * 1.5); pen([(x - dx, y - dy), (x + dx, y + dy)], 0.0022, red)
        for s in (-1, 1): pen([(0.045, 0.034 - s * 0.0088) if False else (0.045 - 0.0088, 0.036 - s * 0.0088), (0.045, 0.036), (0.045 + 0.0088, 0.036 + s * 0.0088)], [0.0016, 0.0036, 0.0018], red)
        for i, (x, y, k) in enumerate([(-0.052, 0.034, 1), (-0.038, 0.042, 1.2), (-0.024, 0.036, 0.9), (-0.033, 0.026, 0.7)]):
            pen([(x - 0.0075 * k, y - 0.006 * k), (x - 0.002 * k, y + 0.005 * k), (x + 0.0004, y + 0.0065 * k), (x + 0.0075 * k, y - 0.006 * k)], [0.0006, 0.0013, 0.0013, 0.0014])
            for j in range(3): pen([(x + (0.0012 + j * 0.0016) * k, y + (0.0035 - j * 0.0028) * k), (x + (0.0022 + j * 0.0016) * k, y - (0.0015 + j * 0.0016) * k)], 0.0005)
        coast = smooth([(0.066, -0.002), (0.052, 0.004), (0.044, -0.006), (0.034, -0.012), (0.036, -0.024), (0.024, -0.032), (0.026, -0.046), (0.014, -0.058), (0.016, -0.069)], 4); pen(coast, 0.0013); pen(coast + [0.0032, -0.0022], 0.0006, '#4f6f78')
        for i, (x, y) in enumerate([(0.05, -0.02), (0.058, -0.034), (0.043, -0.042), (0.055, -0.054), (0.036, -0.058)]): pen(smooth([(x - 0.006, y), (x - 0.003, y + 0.0018), (x, y), (x + 0.003, y + 0.0018), (x + 0.006, y)], 3), 0.0009, '#4f6f78')
        c = np.array([-0.05, -0.052]); 
        for i in range(8): a = i * pi / 4; l = 0.0135 if i % 2 == 0 else 0.0078; p = np.array([math.cos(a), math.sin(a)]); q = np.array([-p[1], p[0]]); flat([tuple(c + p * l), tuple(c + q * 0.0021 + p * 0.0015), tuple(c - q * 0.0021 + p * 0.0015)], M, 'ceramic', ink if i % 4 else red, 0.001, 0, 0.02)
        pen(disc(24, 0.0098, c), 0.0006, c=True)
        for x, y in [(0.004, 0.044), (0.012, 0.05), (0.013, 0.04), (0.022, 0.047), (-0.02, -0.006), (-0.012, 0.0), (-0.024, 0.004)]: flat([(x - 0.0028, y - 0.002), (x + 0.0028, y - 0.002), (x, y + 0.0055)], M, 'ceramic', '#56683a', 0.0009, 0, 0.02); pen([(x, y - 0.0018), (x, y - 0.0046)], 0.0009)
    with put((0, 0.022, -0.046), (0, 0, pi / 2)):   # The case.
        lathe_(smooth([(0.0001, -0.075), (0.0165, -0.075), (0.0165, -0.075), (0.0185, -0.073), (0.0185, 0.046), (0.0185, 0.046), (0.0205, 0.0465), (0.021, 0.072), (0.019, 0.0755), (0.0001, 0.0765)], 2), 'leather', '#6b4325', 28, k=2)
        for y, r in ((-0.066, 0.0186), (0.04, 0.0186), (0.0505, 0.021), (0.0675, 0.0211)): ringband(y, r, 0.0045, 0.0009, 'brass', BRASS, 28)
@item(1500)
def music_box():
    W, D, B = 0.142, 0.1, 'walnut polish=0.5'; wood, dark = '#6b2f22', '#451a14'
    for s in (-1, 1): block((W, 0.052, 0.007), (0, 0.036, s * (D / 2 - 0.0035)), mat=B, col=wood, bevel_=0.0014); block((0.007, 0.052, D - 0.013), (s * (W / 2 - 0.0035), 0.036, 0), mat=B, col=wood, bevel_=0.001)
    block((W + 0.007, 0.006, D + 0.007), (0, 0.0105, 0), mat=B, col=dark, bevel_=0.0022); block((W - 0.012, 0.004, D - 0.012), (0, 0.0565, 0), mat='velvet', col='#4a1428', bevel_=0.001)
    for s in (-1, 1):
        for z in (-1, 1): lump((s * 0.062, 0.0052, z * 0.041), (0.0072, 0.0054, 0.0072), 'brass', BRASS, 8, 12); [block((0.0135, 0.0535, 0.0012), (s * (W / 2 - 0.0062), 0.036, z * (D / 2 + 0.0004)), mat='brass', col=BRASS, bevel_=0.0004), block((0.0012, 0.0535, 0.0135), (s * (W / 2 + 0.0004), 0.036, z * (D / 2 - 0.0062)), mat='brass', col=BRASS, bevel_=0.0004)]
        bead((s * (W / 2 - 0.0062), 0.0545, D / 2 + 0.0008), 0.0016, 'brass', '#e0b050', 4, 7); bead((s * (W / 2 - 0.0062), 0.0175, D / 2 + 0.0008), 0.0016, 'brass', '#e0b050', 4, 7)
    F = wall(D / 2 + 0.0002); Fy = lambda u, v, off=0.0: F(u, np.asarray(v) + 0.036, off)
    for s in (-1, 1): pts = smooth([(s * 0.012, 0), (s * 0.02, 0.0095), (s * 0.034, 0.009), (s * 0.038, 0), (s * 0.031, -0.0055), (s * 0.026, 0.0005), (s * 0.0305, 0.0035)], 4); stroke(pts, np.linspace(0.0022, 0.0009, len(pts)), Fy, 'gold', GOLD, 0.0004); stroke(smooth([(s * 0.034, -0.0045), (s * 0.044, -0.0125), (s * 0.052, -0.0085)], 4), np.linspace(0.0016, 0.0007, 9), Fy, 'gold', GOLD, 0.0004)
    flat([(0, 0.0125), (0.0095, 0), (0, -0.0125), (-0.0095, 0)], Fy, 'gold polish=0.4', GOLD, 0.0, 0.0018); flat(disc(10, 0.0022, (0, 0.0015)), Fy, 'ceramic', '#140b08', 0.0019); stroke([(0, 0.001), (0, -0.0045)], [0.0014, 0.0022], Fy, col='#140b08', off=0.0019)
    with put((0, 0.0628, -D / 2 + 0.001), (-0.3, 0, 0)):   # The lid, with its looking glass.
        for s in (-1, 1): block((W, 0.0095, 0.012), (0, 0.0055 if s < 0 else 0.0945, 0), mat=B, col=wood, bevel_=0.0016); block((0.0095, 0.08, 0.012), (s * (W / 2 - 0.0048), 0.05, 0), mat=B, col=wood, bevel_=0.0012); lump((s * 0.045, 0.0, 0.0015), (0.0085, 0.0032, 0.0032), 'brass', BRASS, 6, 9)
        block((W - 0.004, 0.092, 0.004), (0, 0.05, -0.0035), mat=B, col=dark, bevel_=0.001); block((W - 0.02, 0.081, 0.0015), (0, 0.05, 0.0012), mat='ceramic wet=1', col=lambda P, U, V_: mix('#33424c', '#a9bfca', 0.5 + N(P, 14, 4) + V_ * 0.3), bevel_=0.0003)
        for s in (-1, 1): block((W - 0.017, 0.0016, 0.002), (0, 0.05 + s * 0.0398, 0.0022), mat='gold', col=GOLD, bevel_=0.0005); block((0.0016, 0.081, 0.002), (s * (W / 2 - 0.0095), 0.05, 0.0022), mat='gold', col=GOLD, bevel_=0.0005)
    # Works: a drum with pins, and the comb it plucks.
    with put((-0.031, 0.0695, 0.006), (0, 0, pi / 2)):
        lathe_([(0.0025, -0.0275), (0.0105, -0.0275), (0.0115, -0.0265), (0.0115, 0.0265), (0.0105, 0.0275), (0.0025, 0.0275)], 'brass polish=0.4', BRASS, 26); lathe_([(0.0025, -0.0325), (0.0025, 0.0325)], 'steel', STEEL, 8); r = random.Random(5)
        for i in range(34): a = r.uniform(0, tau); bead((math.cos(a) * 0.0116, -0.0245 + (i % 17) * 0.00305, math.sin(a) * 0.0116), 0.001, 'silver', '#dfe6ec', 3, 5)
    for s in (-1, 1): block((0.0032, 0.015, 0.011), (-0.031 + s * 0.031, 0.0645, 0.006), mat='brass', col='#a87830', bevel_=0.0006)
    block((0.054, 0.0025, 0.008), (-0.031, 0.0635, 0.031), mat='brass', col=BRASS, bevel_=0.0005)
    for i in range(13): block((0.003, 0.0011, 0.0135 - i * 0.0003), (-0.0562 + i * 0.0042, 0.0657, 0.0235), (-0.12, 0, 0), 'silver polish=0.5', STEEL, 0.0002)
    # The dancer.
    with put((0.034, 0.0585, 0.008), (0, 0.3, 0)):
        lathe_(smooth([(0.0165, 0), (0.017, 0.0022), (0.0155, 0.004), (0.0125, 0.0045), (0.012, 0.0072), (0.0001, 0.0076)], 2), 'gold polish=0.4', GOLD, 24); skin_, pink = '#eccdb0', '#e89ab8'; S = 'ceramic wet=0.6'
        sweep([(0, 0.007, 0), (0.0002, 0.018, 0), (0, 0.032, 0)], [0.0008, 0.0016, 0.0024], S, skin_, 7, 3); sweep([(0.0002, 0.031, 0), (0.008, 0.0265, -0.004), (0.001, 0.02, -0.0022)], [0.0022, 0.0018, 0.0009], S, skin_, 6, 3)
        for j, (rr, y, d) in enumerate([(0.0185, 0.0295, 0.0008), (0.0165, 0.0315, -0.0004), (0.0135, 0.0335, -0.001)]):
            a = np.arange(42) * tau / 42; q = np.array([np.stack([np.cos(a) * rr * t, y + d * t + 0.0013 * np.sin(a * 10 + j) * t ** 2 + dy, np.sin(a) * rr * t], -1) for t, dy in ((0.12, 0.0006), (0.55, 0.0005), (1, 0.0002), (1, -0.0002), (0.55, -0.0005), (0.12, -0.0008))]); skin(q, S, lambda P, U, V_, j=j: mix(pink, '#fbe3ea', 0.3 * j + 0.4 * np.sin(U * tau * 10 + j)), ends=(False, False), angle=80)
        lathe_(smooth([(0.0036, 0.033), (0.0028, 0.038), (0.0041, 0.0435), (0.0036, 0.0465), (0.0014, 0.0485), (0.0012, 0.0515)], 3), S, lambda P, U, V_: mix(pink, skin_, step(0.0452, 0.0462, P[..., 1])), 14, lambda a, y: 1 - 0.22 * np.sin(a) ** 2); lump((0, 0.0545, 0.0004), (0.0034, 0.0042, 0.0037), S, skin_, 9, 12); lump((0, 0.0554, -0.001), (0.0037, 0.0041, 0.0037), S, '#4a2a18', 8, 12); bead((0, 0.0595, -0.0022), 0.0019, S, '#4a2a18', 5, 8)
        for s in (-1, 1): sweep([(s * 0.0036, 0.0458, 0), (s * 0.0105, 0.0515, 0.001), (s * 0.0098, 0.0605, 0.0015), (s * 0.0022, 0.0668, 0.0015)], [0.0012, 0.0011, 0.0009, 0.0006], S, skin_, 6, 4)
    lathe_([(0.0056, 0.0), (0.0056, 0.002), (0.0028, 0.0025), (0.0028, 0.022)], 'brass', BRASS, 12, rot=(0, 0, -pi / 2)); BITS[-1].data.transform(Matrix.Translation(V((W / 2, 0.036, 0)))); sweep([(W / 2 + 0.0205, 0.036, 0), (W / 2 + 0.0215, 0.047, 0.0), (W / 2 + 0.0215, 0.0605, 0)], [0.0026, 0.002, 0.0022], 'brass', BRASS, 7, 3); lathe_(smooth([(0.0028, 0), (0.0052, 0.003), (0.0058, 0.0085), (0.004, 0.0135), (0.0001, 0.0148)], 2), B, dark, 14); BITS[-1].data.transform(Matrix.Translation(V((W / 2 + 0.0215, 0.06, 0))))
@item(1200)
def carved_idol():
    n = len(BITS); S = 'whitewash'
    def b(size, at, rot=(0, 0, 0), p=0.35): 
        t = np.linspace(-1, 1, 11); a = np.arange(24) * tau / 24; f = lambda x: np.sign(x) * np.abs(x) ** p; h = np.sin(t * pi / 2); w = np.cos(t * pi / 2); P = np.array([np.stack([f(np.cos(a)) * f(q + 1e-9), np.full(24, f(k)), f(np.sin(a)) * f(q + 1e-9)], -1) for k, q in zip(h, w)]) * np.array(size) / 2
        with put(at, rot): skin(P, S)
    b((0.108, 0.013, 0.1), (0, 0.0068, 0)); b((0.092, 0.017, 0.084), (0, 0.0195, 0)); b((0.084, 0.098, 0.068), (0, 0.073, -0.002), p=0.72); b((0.086, 0.074, 0.064), (0, 0.15, 0), p=0.42); b((0.092, 0.013, 0.07), (0, 0.1845, 0.001), p=0.4)
    b((0.074, 0.0135, 0.016), (0, 0.175, 0.031), (0.15, 0, 0), 0.5); b((0.0165, 0.034, 0.02), (0, 0.153, 0.036), (-0.2, 0, 0), 0.55); b((0.025, 0.011, 0.014), (0, 0.1405, 0.0385), p=0.6); b((0.064, 0.0095, 0.012), (0, 0.137, 0.0315), p=0.5); b((0.06, 0.0105, 0.013), (0, 0.1165, 0.0315), p=0.5)
    for s in (-1, 1):
        b((0.0095, 0.026, 0.012), (s * 0.0285, 0.127, 0.0305), p=0.5); b((0.013, 0.036, 0.024), (s * 0.0465, 0.152, -0.002), (0, 0, -s * 0.12), 0.55); b((0.011, 0.015, 0.02), (s * 0.05, 0.13, -0.001), p=0.6); b((0.034, 0.032, 0.05), (s * 0.0285, 0.0395, 0.018), p=0.6); b((0.028, 0.012, 0.032), (s * 0.029, 0.031, 0.036), p=0.5)
        b((0.021, 0.046, 0.026), (s * 0.0455, 0.0935, 0.004), (0, 0, s * 0.16), 0.6); b((0.019, 0.017, 0.043), (s * 0.041, 0.071, 0.0215), (0, -s * 0.42, 0), 0.6); b((0.019, 0.021, 0.013), (s * 0.0225, 0.0725, 0.0385), p=0.55)
    for i in range(3): b((0.0215, 0.028 + (i == 1) * 0.013, 0.022), ((i - 1) * 0.0265, 0.2 + (i == 1) * 0.0055, 0), (0, 0, -(i - 1) * 0.16), 0.5)
    # One stone: the blocks are melted together, then weathered.
    o = join('bit', BITS[n:]); del BITS[n:]; modify(o, 'REMESH', mode='VOXEL', voxel_size=0.0014); bm = bmesh.new(); bm.from_mesh(o.data)
    for _ in range(1): bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.to_mesh(o.data); bm.free(); p = points(o); q = p[:, [0, 2, 1]] * [1, 1, -1]; nn = np.empty(len(p) * 3, np.float32); o.data.vertices.foreach_get('normal', nn); d = N(q, 90, 3) * 0.0011 - step(0.35, 0.7, N(q, 48, 9)) * 0.0016; cut = np.zeros(len(q)); front = q[:, 2] > 0.02
    for y in (0.0555, 0.0615): cut += np.exp(-((q[:, 1] - y - 0.002 * np.abs(np.sin(q[:, 0] * 160))) / 0.0011) ** 2) * (np.abs(q[:, 0]) > 0.0) * (q[:, 2] < 0.0)
    for y in (0.0165,): cut += np.exp(-((q[:, 1] - y) / 0.0008) ** 2)
    cut += np.exp(-((np.abs((q[:, 1] * 95) % 1 - 0.5)) / 0.12) ** 2) * (q[:, 1] > 0.19) * 0.9; p += nn.reshape(-1, 3) * (d - cut * 0.0013)[:, None]; move_points(o, p); modify(o, 'DECIMATE', ratio=min(1, 7600 / max(1, sum(len(f.vertices) - 2 for f in o.data.polygons))))
    p = points(o); q = p[:, [0, 2, 1]] * [1, 1, -1]; o.data.materials.clear(); o.data.materials.append(material(S)); c = mix('#a3967a', '#75694f', 0.5 + N(q, 40, 1) * 1.1); c = mix(c, '#4f5a34', step(0.15, 0.6, N(q, 26, 6) + step(0.08, 0, q[:, 1]) * 0.25) * 0.3); top_ = (q[:, 1] > 0.1925); c = mix(c, '#8a4630', (top_ & (np.abs(q[:, 0]) < 0.0135)) * 0.75); c = mix(c, '#3a3024', (q[:, 1] < 0.0135) * 0.5); at = np.empty(len(o.data.loops), np.int32); o.data.loops.foreach_get('vertex_index', at)
    for l in list(o.data.color_attributes): o.data.color_attributes.remove(l)
    for l in list(o.data.uv_layers): o.data.uv_layers.remove(l)
    mean = np.array(json.load(open(os.path.join(MATS, S + '.json')))['mean']); _c = o.data.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER'); _c.data.foreach_set('color', np.concatenate([clamp(c / mean), np.ones((len(q), 1))], 1)[at].astype(np.float32).ravel()); shade(o, 55); uv_box(o); [setattr(u, 'uv', (u.uv[0] * 5, u.uv[1] * 5)) for u in o.data.uv_layers['UVMap'].data]; BITS.append(o)
    for s in (-1, 1): lump((s * 0.0205, 0.1615, 0.0315), (0.0108, 0.0085, 0.0052), 'ceramic wet=1 glow=0.9', lambda P, U, V_: mix('#ffa028', '#b8480a', step(0.0, 1.0, np.abs(P[..., 0]))), 9, 14)
    for i in range(6): block((0.0072, 0.0098 - (i % 2) * 0.0015, 0.0068), ((i - 2.5) * 0.0088, 0.1295, 0.0318), (0, 0, (i % 3 - 1) * 0.06), 'bone', '#e2d3aa', 0.0016)
    ringpts = [(math.cos(a) * 0.0135, 0.0915 + math.sin(a) * 0.0135, 0.0335) for a in np.arange(18) * tau / 18]; sweep(ringpts, 0.0022, 'gold', '#c9943a', 7, 1, True)
    with put((0, 0.0915, 0.0325), (pi / 2, 0, 0)): skin(ringed([(0.0118, -0.001), (0.0122, 0.0022), (0.0092, 0.0062), (0.0001, 0.0066)], 10), 'ceramic wet=1 glow=0.55', lambda P, U, V_: mix('#1f8a66', '#7ff0c8', 0.4 + 0.5 * np.sin(U * tau * 5) * (V_ < 0.9)), angle=8)
@item(1200)
def spyglass():
    for i in range(3):   # Three turned legs under a brass ball.
        a = i * tau / 3 + pi / 6; d = np.array([math.cos(a), 0, math.sin(a)]); path = [d * (0.0445 * (1 - t) ** 1.0 + 0.0055) + [0, 0.0035 + 0.081 * t, 0] for t in (0, 0.12, 0.3, 0.55, 0.8, 1)]; sweep(path, [0.0036, 0.0046, 0.0036, 0.0048, 0.0036, 0.0042], 'walnut polish=0.4', '#6b4326', 10, 4); lump(tuple(d * 0.0505 + [0, 0.0034, 0]), (0.0052, 0.0034, 0.0052), 'brass', BRASS, 7, 10)
        p = path[3]; sweep([tuple(p), tuple(p * [0.5, 1, 0.5]), (0, p[1], 0)], 0.0013, 'brass', BRASS, 6, 1)
    lathe_(smooth([(0.0001, 0.08), (0.0095, 0.0805), (0.0118, 0.0845), (0.0118, 0.0885), (0.0072, 0.0915), (0.0062, 0.0945), (0.0098, 0.0975)], 3), 'brass polish=0.4', BRASS, 20)
    with put((0, 0.1225, 0), (1.2, 0, 0)):
        G = 'gold polish=0.4'; ringband(0.0, 0.0225, 0.0125, 0.0022, G, BRASS, 36)
        lathe_(smooth([(0.0215, 0.005), (0.0228, 0.02), (0.0245, 0.05), (0.0256, 0.078)], 3), 'leather polish=0.3', lambda P, U, V_: np.minimum(mix('#5e2c1c', '#3a180f', 0.4 + N(P, 60, 1)), 0.2), 36, ends=(False, False), k=2.5); lathe_(smooth([(0.0212, 0.0055), (0.0208, -0.02), (0.0205, -0.0265)], 3), 'leather polish=0.3', '#5e2c1c', 36, ends=(False, False), k=2.5)
        # Stitches along the seam below.
        for i in range(12): y = -0.021 + i * 0.0085; block((0.0042, 0.0009, 0.0009), (0, y, float(np.interp(y, [-0.0265, 0.0055, 0.078], [0.0205, 0.0214, 0.0256])) + 0.0002), (0, 0, 0.45), 'bone', '#cdb583', 0.0003)
        lathe_(smooth([(0.0252, 0.076), (0.0272, 0.0772), (0.028, 0.08), (0.027, 0.0825), (0.027, 0.0825), (0.0268, 0.0925), (0.0288, 0.0945), (0.0288, 0.098), (0.0268, 0.0995), (0.0248, 0.0988), (0.0238, 0.0945), (0.0238, 0.0905)], 2), G, BRASS, 40, ends=(False, False)); lathe_([(0.0242, 0.0915), (0.02, 0.0932), (0.012, 0.0946), (0.0001, 0.0952)], 'ceramic wet=1 glow=0.18', lambda P, U, V_: mix('#27506a', '#a8dcee', V_ * 0.6 + 0.35 * np.sin(U * tau + 1)), 36, ends=(False, False))
        lathe_(smooth([(0.0192, -0.026), (0.0222, -0.0268), (0.0228, -0.0295), (0.0218, -0.0325), (0.0178, -0.0338), (0.0178, -0.0338), (0.0172, -0.062), (0.0172, -0.062), (0.0192, -0.0628), (0.0195, -0.066), (0.0182, -0.069), (0.0142, -0.07), (0.0142, -0.07), (0.0137, -0.0945), (0.0137, -0.0945), (0.0165, -0.0955), (0.0188, -0.0985), (0.0192, -0.103), (0.0172, -0.1055), (0.0095, -0.1035), (0.0085, -0.0985), (0.0001, -0.0982)], 2), G, lambda P, U, V_: mix(mix(BRASS, '#e6b85a', step(0.2, 0.7, N(P * [1, 0.2, 1], 160, 2))), '#5a3c14', step(0.35, 0.75, N(P, 75, 4)) * 0.6 + (P[..., 1] < -0.0978) * (np.hypot(P[..., 0], P[..., 2]) < 0.009) * 0.9), 36, ends=(False, False))
        for y, r in ((-0.0295, 0.0228), (-0.066, 0.0195), (0.0962, 0.0288)):
            for i in range(24): a = i * tau / 24; lump((math.cos(a) * r, y, math.sin(a) * r), (0.0009, 0.0016, 0.0012), G, '#dcae52', 3, 5, (0, -a, 0))
@item(1000)
def star_chart():
    with tilted(-0.17):
        W, H1 = 0.168, 0.152
        def M(u, v, off=0.0): u, v = np.broadcast_arrays(np.asarray(u, float), np.asarray(v, float)); k = 1 - (v / (H1 / 2)) ** 2; return np.stack([u * (1 - 0.018 * k), 0.0985 + v, 0.0008 + off + k * (0.0022 * np.sin(u * 38 + 1) + 0.0012 * np.sin(u * 85 + v * 40))], -1)
        u, v = np.meshgrid(np.linspace(-W / 2, W / 2, 29), np.linspace(-H1 / 2 - 0.004, H1 / 2 + 0.004, 15)); sheet(M(u, v), 0.0014, 'linen', lambda P, U, V_: mix(mix('#141d4a', '#22306e', 0.4 + N(P, 26, 2)), '#4a3a86', step(0.1, 0.6, N(P, 18, 7)) * 0.55), k=2, back='#5a4a34')
        gold = 'gold glow=0.3'; line = lambda p, w, off=0.0011, c=False, col='#d8a848', m=gold: stroke(p, w, M, m, col, off, c)
        for s in (-1, 1): line([(s * 0.0795, y) for y in np.linspace(-0.069, 0.069, 9)], 0.0013); line([(x, s * 0.069) for x in np.linspace(-0.0795, 0.0795, 13)], 0.0013); line([(s * 0.0765, y) for y in np.linspace(-0.066, 0.066, 9)], 0.0005); line([(x, s * 0.066) for x in np.linspace(-0.0765, 0.0765, 13)], 0.0005)
        line(disc(56, 0.0615), 0.0011, c=True); line(disc(48, 0.0565), 0.0005, c=True); line(disc(40, 0.0395), 0.0008, c=True)
        for i in range(36): a = i * tau / 36; line([(math.cos(a) * 0.0565, math.sin(a) * 0.0565), (math.cos(a) * (0.0615 if i % 3 else 0.0535), math.sin(a) * (0.0615 if i % 3 else 0.0535))], 0.0006)
        for i in range(6): a = i * tau / 6 + 0.2; line([(math.cos(a) * 0.012, math.sin(a) * 0.012), (math.cos(a) * 0.0565, math.sin(a) * 0.0565)], 0.0003)
        star = lambda x, y, r, n=4, k=0.32, c='#fff0b0', g=1.0: flat([(x + math.cos(pi / 2 + i * pi / n) * r * (1 if i % 2 == 0 else k), y + math.sin(pi / 2 + i * pi / n) * r * (1 if i % 2 == 0 else k)) for i in range(2 * n)], M, f'ceramic glow={g}', c, 0.0016, 0.0004, 0.02)
        at = [(-0.056, -0.038), (-0.034, -0.012), (-0.006, -0.02), (0.02, 0.004), (0.014, 0.038), (0.05, 0.046), (0.056, 0.012)]; 
        for i, (p, q) in enumerate(zip(at, at[1:])): line([p, q], 0.0009, 0.0014, col='#f0d48a', m='ceramic glow=0.6')
        for i, (x, y) in enumerate(at): star(x, y, 0.0088 if i % 3 == 0 else 0.0062, 4 if i % 2 else 5, 0.36)
        t = np.linspace(-1.2, 1.2, 11); moon = [(-0.042 - math.cos(b) * 0.0165, 0.04 + math.sin(b) * 0.0165) for b in t] + [(-0.0375 - math.cos(b) * 0.0108, 0.04 + math.sin(b) * 0.0148) for b in t[::-1]]; flat(moon, M, 'ceramic glow=0.7', '#f8ecc0', 0.0014, 0.0006, 0.008); r = random.Random(3)
        for i in range(22): x, y = r.uniform(-0.073, 0.073), r.uniform(-0.062, 0.062); star(x, y, r.uniform(0.0012, 0.0024), 4, 0.4, '#dfe8ff', 0.9)
        for s in (-1, 1):
            y = 0.0985 + s * 0.0815; pole = smooth([(0.0001, -0.1015), (0.0045, -0.1005), (0.0072, -0.0965), (0.0045, -0.0925), (0.0055, -0.0905), (0.0072, -0.0885), (0.0072, 0.0885), (0.0055, 0.0905), (0.0045, 0.0925), (0.0072, 0.0965), (0.0045, 0.1005), (0.0001, 0.1015)], 2)
            with put((0, y, 0.0005), (0, 0, pi / 2)): lathe_(pole, 'walnut polish=0.4', lambda P, U, V_: mix('#6b4326', '#4a2c18', N(P * [1, 0.2, 1], 90, 1) + 0.4), 18)
            for e in (-1, 1):
                with put((e * 0.0905, y, 0.0005), (0, 0, pi / 2)): ringband(0, 0.0056, 0.0035, 0.0016, 'gold polish=0.4', GOLD, 18)
        sweep([(-0.078, 0.187, 0.002), (-0.04, 0.2, -0.002), (0, 0.206, -0.004), (0.04, 0.2, -0.002), (0.078, 0.187, 0.002)], 0.0013, 'gold', '#b98a3a', 6, 4)
        sweep([(0.0905, 0.018, 0.007), (0.0915, 0.011, 0.012), (0.0908, 0.004, 0.0135)], [0.001, 0.001, 0.001], 'gold', GOLD, 5, 2)
    prop(0.08, -0.056, 0.155)
@item(1300)
def dragon_scale():
    def plate(w, h, thick, at, tilt, seed, cols, nu, nv, turn=0.0):
        u, v = np.meshgrid(np.linspace(-1, 1, nu), np.linspace(0, 1, nv)); half = w * np.interp(v, [0, 0.06, 0.2, 0.42, 0.62, 0.78, 0.9, 0.97, 1], [0.03, 0.17, 0.48, 0.84, 1, 0.96, 0.76, 0.46, 0.06]); chip = 1 - 0.035 * step(0.3, 0.7, N(np.stack([u * 0 + np.sign(u), v * 14, u * 0], -1), 1, seed)); x = u * half * chip; y = v * h; r = np.hypot(x / w, (v - 0.06) * 1.05)
        rings = np.sin(r * 50 + N(np.stack([x, y, x * 0], -1), 20, seed) * 0.8); keel = np.exp(-(u * half / w / 0.09) ** 2) * step(0.02, 0.2, v) * step(1.0, 0.7, v); z = thick * (1 - np.abs(u) ** 3 * 0.9) * (0.35 + 0.65 * step(0, 0.2, v)) - (x / w) ** 2 * w * 0.24 + np.maximum(rings, -0.3) * 0.0008 * step(0.1, 0.3, v) + keel * 0.0055 + 0.0005 * np.sin(np.arctan2(x, y + 0.02) * 70) * step(0.12, 0.35, v); F = np.stack([x, y, z], -1)
        a, b, c, d = cols
        def scale_(P, U, V_): c_ = mix(a, b, step(0.05, 0.45, v)); c_ = mix(c_, c, step(0.4, 0.95, v)); c_ = mix(c_, d, step(0.2, 1, -rings) * 0.45); return mix(c_, '#a84a2c', keel * 0.3 + step(0.9, 1, np.abs(u)) * 0.5)
        with put(at, (tilt, 0, turn)): sheet(F, thick * 0.9, 'ceramic wet=0.55', scale_, k=2, angle=65, thin_edge=True)
        return F
    with tilted(-0.2):
        main = ('#96280f', '#7c1614', '#3c0a14', '#1f060c'); F = plate(0.077, 0.19, 0.012, (0, 0.004, 0), 0, 1, main, 33, 40)
        plate(0.077 * 0.8, 0.19 * 0.79, 0.009, (0, 0.003, 0.0098), 0, 3, ('#b0320e', '#8a1a14', '#4a0c16', '#26070e'), 25, 30); F = plate(0.077 * 0.6, 0.19 * 0.59, 0.008, (0, 0.002, 0.0185), 0, 4, ('#d8481a', '#a82414', '#6a1218', '#360a12'), 21, 26); nu, nv, tall = 21, 26, 0.19 * 0.59
        # Fire still runs in the cracks.
        us, vs = np.linspace(-1, 1, 33), np.linspace(0, 1, 40)
        def M(u, v, off=0.0):
            u, v = np.asarray(u, float), np.asarray(v, float); t = clamp(v / tall) * (nv - 1); j = clamp(np.floor(t).astype(int), 0, nv - 2).astype(int); f = t - j; h = np.maximum(1e-4, F[j, -1, 0] * (1 - f) + F[j + 1, -1, 0] * f); q = clamp((u / h + 1) * (nu - 1) / 2, 0, nu - 1.001); i = q.astype(int); g = q - i; P = (F[j, i] * (1 - g)[..., None] + F[j, i + 1] * g[..., None]) * (1 - f)[..., None] + (F[j + 1, i] * (1 - g)[..., None] + F[j + 1, i + 1] * g[..., None]) * f[..., None]; return P + np.array([0, 0.002, 0.0185 + 0.0046]) + np.asarray(off)[..., None] * np.array([0, 0, 1.0])
        r = random.Random(8); hot = lambda p, w: stroke(smooth(p, 5), np.interp(np.linspace(0, 1, 5 * (len(p) - 1) + 1), [0, 0.15, 1], [w * 0.7, w, 0.0003]), M, 'ceramic glow=1.6', '#ff6a14', 0.0002)
        hot([(0.0, 0.008), (0.002, 0.03), (-0.002, 0.052), (0.0015, 0.074), (0, 0.1)], 0.0034)
        for s in (-1, 1):
            for y, l in ((0.03, 0.02), (0.048, 0.03), (0.068, 0.027)): hot([(s * 0.001, y), (s * l * 0.35, y + 0.008), (s * l * 0.65, y + 0.0125), (s * l, y + 0.021)], 0.0021); hot([(s * l * 0.5, y + 0.0105), (s * l * 0.62, y + 0.002), (s * l * 0.95, y + 0.0045)], 0.0012)
    # Held by three claws of black iron.
    L = 'iron polish=0.4'
    for s in (-1, 1): sweep([(s * 0.046, 0.05, 0.0145), (s * 0.044, 0.036, 0.0235), (s * 0.034, 0.0125, 0.021), (s * 0.027, 0.003, 0.004), (s * 0.03, 0.003, -0.044)], [0.0011, 0.0026, 0.0032, 0.0032, 0.0036], L, '#46423f', 8, 5)
    sweep([(0, 0.112, -0.0245), (0, 0.095, -0.0315), (0, 0.045, -0.0405), (0, 0.004, -0.044)], [0.0016, 0.003, 0.0032, 0.0032], L, '#46423f', 8, 4); sweep([(-0.033, 0.0032, -0.044), (0, 0.0032, -0.0455), (0.033, 0.0032, -0.044)], 0.0034, L, '#46423f', 8, 4); sweep([(-0.03, 0.0032, 0.004), (0, 0.0028, 0.0055), (0.03, 0.0032, 0.004)], 0.003, L, '#46423f', 8, 4)

# ---- finish
def make(name):
    """One item: solid parts in one node, glass in another, both shaded in their corners, and a rough copy of each."""
    f, light = ITEMS[name]; BITS.clear(); f(); clear = [o for o in BITS if o.data.materials[0].name.startswith('glass')]; solid = [o for o in BITS if o not in clear]; bpy.context.view_layer.update()
    a = join(name, solid); ao([a], 0.03, 24, 0.68); n = triangles(name); low = rough(a, min(0.5, light / n)); parts = [n]
    if clear: g = join(name + '/glass', clear); m = triangles(name) - n; parts.append(m); rough(g, min(0.6, 330 / m))
    p = points(a); print(f'{name:14} {parts} low {triangles(name + "@low")}  x {p[:, 0].min():.3f} {p[:, 0].max():.3f}  y {p[:, 2].min():.4f} {p[:, 2].max():.3f}  z {-p[:, 1].max():.3f} {-p[:, 1].min():.3f}')
if __name__ == '__main__':
    only = [n for n in sys.argv[1].split(',') if n] if len(sys.argv) > 1 else None; start()
    for n in only or ITEMS: make(n)
    if only: import kit; kit.OUT = os.path.join(ROOT, 'shots')
    save('wares')
