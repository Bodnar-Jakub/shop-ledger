"""Weapons, armour, craft materials and jewellery: arms.glb. Every item is one node named after its id, with "<id>@low" beside it.

  python tools/gfx/arms.py            all of them
  python tools/gfx/arms.py dagger,cap only these, into arms-try.glb, to look at while modelling

An item is a list of pieces in the game's axes, standing on y = 0 and facing +z. Pieces marked `fine` (rivets, stitches, thread) are left out of the low version.
"""
import sys
from kit import *
from kit import _color, _mul, _TO

def clamp(x, a=0.0, b=1.0): return max(a, min(b, x))
def lerp(a, b, t): return a + (b - a) * t
def ease(t): t = clamp(t); return t * t * (3 - 2 * t)
def along(table, t):
    """Reads a value from [(t, value), ...], straight between the points."""
    for (a, x), (b, y) in zip(table, table[1:]):
        if t <= b: return lerp(x, y, clamp((t - a) / (b - a)) if b > a else 1)
    return table[-1][1]
sin, cos, pi, hypot = math.sin, math.cos, math.pi, math.hypot
A = lambda *p: np.array(p, float)
noise3 = lambda x, y, z, s=0: mnoise.fractal(Vector((x + s * 7.3, y - s * 3.1, z + s * 1.7)), 1.0, 2.0, 3)

PARTS = []
def quiet(hex_, mat):
    """Browns a little greyer, and metal lighter, as it mostly shows what it reflects."""
    c = [int(hex_[i:i + 2], 16) for i in (1, 3, 5)]; g = sum(c) / 3
    if mat.startswith(('hide', 'oak')): c = [lerp(x, g, 0.2) * 0.97 for x in c]
    if mat.startswith('steel'): c = [x * 1.17 for x in c]
    return '#' + ''.join(f'{int(clamp(x, 0, 255)):02x}' for x in c)
def add(o, hex_=None, fine=False, keep=None, whole=False):
    """Counts a finished piece towards the item. `keep`: how much of it the low version keeps, if not the usual. `whole`: too thin to be simplified."""
    bake_place(o)
    if hex_: dye(o, quiet(hex_, o.data.materials[0].name))
    o['fine'] = fine; o['keep'] = max(keep or 0.0, 0.7 if whole else 0); o['whole'] = whole; PARTS.append(o); return o
def place(objects, at=(0, 0, 0), rot=(0, 0, 0), scale=1.0):
    m = Matrix.Translation(V(at)) @ turned(rot) @ Matrix.Diagonal((*(scale if hasattr(scale, '__len__') else (scale,) * 3), 1))
    for o in objects: o.data.transform(m)
    return objects
class Group:
    """with Group(at, rot): everything added inside is moved together."""
    def __init__(self, at=(0, 0, 0), rot=(0, 0, 0), scale=1.0): self.to = (at, rot, scale)
    def __enter__(self): self.n = len(PARTS); return self
    def __exit__(self, *a): place(PARTS[self.n:], *self.to)

def skin(P, mat, wrap=False, caps=False, dens=1.0, angle=40, col=None, grain=False, repeat=None, inside=False):
    """A skin over a grid of points P[row][column]. Surface laid on along the rows and columns in metres; `col(row, column)` tints whole faces, `dens` packs the surface tighter."""
    P = np.asarray(P, float); nv, nu = P.shape[:2]; m = metres(mat); cols = nu if wrap else nu - 1; dens *= 1.8 if mat.startswith('hide') else 1
    du = np.linalg.norm(np.roll(P, -1, 1) - P, axis=2)[:, :cols].max(0); dv = np.linalg.norm(P[1:] - P[:-1], axis=2).max(1)
    U = np.concatenate([[0], np.cumsum(du)]) * dens / m; W = np.concatenate([[0], np.cumsum(dv)]) * dens / m
    if repeat: U *= repeat / U[-1]
    r = random.Random(len(PARTS) * 7 + nu); a, b = r.random(), r.random()
    faces, uvs, tints = [], [], []
    for j in range(nv - 1):
        for i in range(cols):
            k = (i + 1) % nu; faces.append((j * nu + i, (j + 1) * nu + i, (j + 1) * nu + k, j * nu + k))
            q = [(U[i], W[j]), (U[i], W[j + 1]), (U[i + 1], W[j + 1]), (U[i + 1], W[j])]; uvs.append([c[::-1] for c in q] if grain else q); tints.append(col(j, i) if col else 1.0)
    if caps:
        for j, turn in ((0, 1), (nv - 1, -1)):
            f = tuple(j * nu + i for i in range(nu))[::turn]; faces.append(f); c = P[j].mean(0); uvs.append([((P[q // nu][q % nu] - c)[0] * dens / m, ((P[q // nu][q % nu] - c)[2] + (P[q // nu][q % nu] - c)[1]) * dens / m) for q in f]); tints.append(col(j, 0) if col else 1.0)
    me = bpy.data.meshes.new('p'); me.from_pydata([V(p) for p in P.reshape(-1, 3)], [], faces); me.update()
    uv = me.uv_layers.new(name='UVMap'); uv.data.foreach_set('uv', np.array([(x + a, y + b) for f in uvs for x, y in f], np.float32).ravel())
    o = bpy.data.objects.new('p', me); bpy.context.collection.objects.link(o); me.materials.append(material(mat))
    if col:
        k = [np.atleast_1d(np.asarray(t, float)) for f, t in zip(faces, tints) for _ in f]; _mul(o, np.array([np.resize(q, 3) for q in k], np.float32))
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-6); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if inside: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free(); return shade(o, angle)

def sheet(P, thick, mat, out=1, rim=True, **k):
    """A skin with real thickness, so its edges show."""
    o = skin(P, mat, **k); modify(o, 'SOLIDIFY', thickness=thick, offset=-out, use_rim=rim, use_even_offset=False); me = o.data; uv = me.uv_layers['UVMap'].data; m = metres(mat)
    for f in me.polygons:  # the cut edge gets surface of its own instead of a smear
        q = [uv[l].uv for l in f.loop_indices]; flat = abs(sum(q[i][0] * q[i - 1][1] - q[i - 1][0] * q[i][1] for i in range(len(q)))) / 2 * m * m
        if flat < f.area * 0.02:
            a = [abs(x) for x in f.normal]; k_ = a.index(max(a)); u, v = [(1, 2), (0, 2), (0, 1)][k_]
            for l in f.loop_indices: c = me.vertices[me.loops[l].vertex_index].co; uv[l].uv = (c[u] / m * 2, c[v] / m * 2)
    return shade(o, k.get('angle', 40))

def curve(points, steps=4, closed=False):
    """Points along a smooth line through the given ones, any number of values each."""
    p = [np.asarray(q, float) for q in points]; n = len(p); out = []
    if n == 2 and not closed: return [lerp(p[0], p[1], t / steps) for t in range(steps + 1)]
    at = (lambda i: p[i % n]) if closed else (lambda i: p[i] if 0 <= i < n else (2 * p[0] - p[1] if i < 0 else 2 * p[-1] - p[-2]))
    for i in range(n if closed else n - 1):
        a, b, c, d = at(i - 1), at(i), at(i + 1), at(i + 2)
        for s in range(steps): t = s / steps; out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    if not closed: out.append(p[-1])
    return out
def section(kind, n):
    if kind == 'box': c = 0.3; return [(1, -1 + c), (1, 1 - c), (1 - c, 1), (-1 + c, 1), (-1, 1 - c), (-1, -1 + c), (-1 + c, -1), (1 - c, -1)]
    if kind == 'flat': return [(1, -0.4), (1, 0.4), (0.9, 1), (-0.9, 1), (-1, 0.4), (-1, -0.4), (-0.9, -1), (0.9, -1)]
    if kind == 'rope': return [(cos(a) * (0.82 + 0.18 * abs(cos(a * 1.5))), sin(a) * (0.82 + 0.18 * abs(cos(a * 1.5)))) for a in (2 * pi * i / 12 for i in range(12))]
    return [(cos(a), sin(a)) for a in (2 * pi * i / n for i in range(n))]
def sweep(points, a, b=None, mat='iron', kind='round', n=8, steps=4, up=(0, 0, 1), closed=False, ends='round', twist=0.0, dens=1.0, angle=45, col=None):
    """A bar, strap, rope or limb along a smooth line. `a` and `b` are its half sizes across and towards `up`; one number, or one for each point."""
    k = len(points); wide = lambda q: list(q) if hasattr(q, '__len__') else [q] * k
    A_, B_ = wide(a), wide(b if b is not None else a); line = curve([(*p, x, y) for p, x, y in zip(points, A_, B_)], steps, closed)
    c = np.array([q[:3] for q in line]); size = np.array([q[3:] for q in line]); m = len(c); sec = section(kind, n); rows = []
    for i in range(m):
        t = c[(i + 1) % m] - c[i - 1] if closed else c[min(i + 1, m - 1)] - c[max(i - 1, 0)]; t = t / (np.linalg.norm(t) or 1)
        u = np.asarray(up(c[i]) if callable(up) else up, float); u = u - t * (u @ t); l = np.linalg.norm(u)
        if l < 1e-3: u = np.cross(t, (0.3, 0.9, 0.1)); l = np.linalg.norm(u)
        u /= l; s = np.cross(u, t); w = twist * i; ring = []
        for x, y in sec: x, y = x * cos(w) - y * sin(w), x * sin(w) + y * cos(w); ring.append(c[i] + s * x * max(size[i][0], 1e-5) + u * y * max(size[i][1], 1e-5))
        rows.append((ring, t, size[i]))
    P = [r[0] for r in rows]
    if closed: P.append(P[0])
    elif ends == 'round':
        def end(r, sign): ring, t, s = r; mid = np.mean(ring, 0); d = min(s) * 0.55; return [[mid + (q - mid) * 0.72 + t * sign * d * 0.75 for q in ring], [mid + (q - mid) * 0.05 + t * sign * d for q in ring]]
        x, y = end(rows[0], -1), end(rows[-1], 1); P = [x[1], x[0], *P, *y]
    return skin(P, mat, wrap=True, caps=not closed and ends != 'open', dens=dens, angle=angle, col=col)
def turn(profile, mat, around=20, angle=35, caps=True, dens=1.0, flat=1.0, col=None, start=0.0):
    """Turned from (radius, height), bottom to top; `flat` squeezes it front to back."""
    return skin([[(cos(a) * r, y, sin(a) * r * flat) for a in (start - 2 * pi * i / around for i in range(around))] for r, y in profile], mat, wrap=True, caps=caps, angle=angle, dens=dens, col=col)
def move(o, at=(0, 0, 0), rot=(0, 0, 0), scale=1.0): bake_place(o); return place([o], at, rot, scale)[0]
def facing(n):
    """Euler angles that turn +y to a direction."""
    n = np.asarray(n, float); n = n / np.linalg.norm(n); return (math.acos(clamp(n[1], -1, 1)), math.atan2(n[0], n[2]), 0.0)
def towards(o, at, n):
    """Moves a piece modelled upright to a spot, with its top along `n`."""
    tilt, spin, _ = facing(n); bake_place(o); o.data.transform(Matrix.Translation(V(at)) @ turned((0, spin, 0)) @ turned((tilt, 0, 0))); return o
def rivet(at, n, r=0.0035, mat='steel polish=0.5', hex_='#aeb6bc', high=0.6, around=8): return add(towards(turn([(r, 0), (r * 0.92, r * high * 0.5), (r * 0.55, r * high * 0.92), (r * 0.02, r * high)], mat, around, caps=False, angle=60), at, n), hex_, fine=True)
def stitches(points, normals, hex_='#d8c49a', long=0.0036, gap=0.0024, r=0.0006, mat='linen'):
    """A seam sewn along a line of points, lying on a surface with these normals."""
    p = np.asarray(points, float); q = np.asarray(normals if hasattr(normals[0], '__len__') else [normals] * len(p), float); s = np.concatenate([[0], np.cumsum(np.linalg.norm(p[1:] - p[:-1], axis=1))]); at = 0.0; P, F = [], []
    get = lambda a, x: np.array([np.interp(x, s, a[:, k]) for k in range(3)])
    while at + long < s[-1]:
        a, b, u = get(p, at), get(p, at + long), get(q, at + long / 2); t = b - a; l = np.linalg.norm(t) or 1; t /= l; u = u / (np.linalg.norm(u) or 1); v = np.cross(t, u); k = len(P)
        P += [a - u * r, *[lerp(a, b, f) + v * r * x + u * r * y for f in (0.22, 0.78) for x, y in ((-1, -0.2), (0, 1.1), (1, -0.2))], b - u * r]
        F += [(k, k + 2, k + 1), (k, k + 3, k + 2), (k + 1, k + 2, k + 5, k + 4), (k + 2, k + 3, k + 6, k + 5), (k + 4, k + 5, k + 7), (k + 5, k + 6, k + 7)]; at += long + gap
    o = from_mesh('p', [tuple(x) for x in P], F, mat); return add(o, hex_, fine=True)
def buckle(at, rot, w, h, hex_='#b98836', r=0.0014, mat='gold', tongue=True):
    with Group(at, rot):
        x, y = w / 2, h / 2; c = min(x, y) * 0.35
        add(sweep([(x, -y + c, 0), (x, y - c, 0), (x - c, y, 0), (-x + c, y, 0), (-x, y - c, 0), (-x, -y + c, 0), (-x + c, -y, 0), (x - c, -y, 0)], r, r, mat, n=6, steps=2, closed=True), hex_)
        if tongue: add(sweep([(-x, 0, r * 0.6), (0, 0, r * 1.7), (x + r, 0, r * 0.9)], r * 0.6, r * 0.6, mat, n=5, steps=2), hex_, fine=True)
def lump(r, seed, mat, n=16, squash=0.85, cut=0.06, dens=1.0):
    """A broken piece of stone: the hull of a few points, with its edges knocked off."""
    rng = random.Random(seed); bm = bmesh.new()
    for i in range(n): z = 1 - 2 * (i + 0.5) / n; a = i * 2.4 + rng.random() * 1.1; q = math.sqrt(1 - z * z); k = r * rng.uniform(0.72, 1.08); bm.verts.new(V((cos(a) * q * k, z * k * squash, sin(a) * q * k)))
    bmesh.ops.convex_hull(bm, input=bm.verts); bmesh.ops.dissolve_limit(bm, angle_limit=0.3, verts=bm.verts, edges=bm.edges); me = bpy.data.meshes.new('p'); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('p', me); bpy.context.collection.objects.link(o); me.materials.append(material(mat)); bevel(o, r * cut, 1, 12); shade(o, 14); uv_box(o); return scale_uv(o, dens)
def scale_uv(o, k):
    if k != 1:
        uv = o.data.uv_layers['UVMap'].data; a = np.empty(len(uv) * 2, np.float32); uv.foreach_get('uv', a); uv.foreach_set('uv', a * k)
    return o
def dirty(o, light=0.2, dirt=0.3, seed=0): return wear(o, light, dirt, seed)
def low_dirt(o, y0, y1, k=0.6): return tint(o, lambda p: (lerp(k, 1.05, ease((p[1] - y0) / (y1 - y0))),) * 3)

# ---- weapons ----
def blade(levels, thick, mat, hex_, fuller=(0, 0), depth=0.0, groove=0.26, edge=0.62, ridge=0.0, shine=1.3, dark=0.62, seed=1):
    """Forged blade: `levels` are (height, half width) up to the point. Bevelled edges with a real corner where they meet the flat, and a fuller between two heights."""
    rows, top, w0 = [], levels[-1][0], max(w for _, w in levels); n = 34; y0 = levels[0][0]; heights = [lerp(y0, top, 1 - (1 - i / n) ** 1.25) for i in range(n + 1)]
    for y in heights:
        w = along(levels, y); w *= 1 + 0.018 * noise3(0, y * 90, 0, seed) if y < top - 0.004 else 1; t = thick * clamp(w / w0 * 1.15, 0.03, 1) * lerp(1, 0.72, (y - y0) / (top - y0)); w = max(w, 0.0002)
        g = depth * ease((y - fuller[0]) / 0.012) * ease((fuller[1] - y) / 0.03) if depth else 0
        half = [(w, 0.0002), (w * edge, t * (1 - ridge)), (w * groove, t * (1 - ridge * groove / edge)), (w * groove * 0.6, t - g * 0.85), (0, t - g if g else t)]; side = half + [(-x, z) for x, z in half[-2::-1]]
        rows.append([(x, y, z) for x, z in side] + [(-x, y, -z) for x, z in side])
    def col(j, i): k = i % 9; y = heights[min(j, n)]; return shine if k in (0, 7) else lerp(1, dark, ease((y - fuller[0]) / 0.012) * ease((fuller[1] - y) / 0.03)) if k in (3, 4) and depth else 1.0
    return add(skin(rows, mat, wrap=True, caps=True, angle=13, dens=1.5, col=col), hex_, keep=0.3)
def grip(y0, y1, r, hex_, turns=9, bump=0.0011, flat=0.78, mat='hide polish=0.3', swell=0.12, taper=0.1, around=12, core=0.45, lean=1):
    """Leather cord or strip wound round a grip that swells a little in the middle."""
    per = 5; nv = turns * per; rows = []
    for j in range(nv + 1):
        t = j / nv; ring = []
        for i in range(around):
            u = i / around; f = (t * turns + lean * u) % 1; q = r * (1 + swell * sin(pi * t) - taper * t) + bump * math.sqrt(max(0, 1 - (2 * f - 1) ** 2)); ring.append((cos(-2 * pi * u) * q, lerp(y0, y1, t), sin(-2 * pi * u) * q * flat))
        rows.append(ring)
    return add(skin(rows, mat, wrap=True, caps=True, dens=2.5, angle=60, col=lambda j, i: lerp(core, 1.12, math.sqrt(max(0, 1 - (2 * ((min(j, nv - 1) / nv * turns + lean * i / around + 0.1) % 1) - 1) ** 2)))), hex_, keep=0.18)
def coil(y, r, wire, n, hex_, mat='gold', flat=0.78): return [add(move(turn([(r + wire * cos(a), wire * sin(a)) for a in (2 * pi * k / 6 for k in range(7))], mat, 14, caps=False, angle=80, flat=flat), (0, y + i * wire * 1.8, 0)), hex_, fine=True) for i in range(n)]
def shaft(h, r, hex_='#7a4f2c', bow=0.0015, mat='oak', butt=True, seed=0):
    """Riven ash or oak, never quite straight, with an iron shoe."""
    k = 9; pts = [(bow * sin(i / (k - 1) * pi) + 0.0005 * sin(i * 2.1 + seed), lerp(0.012 if butt else 0, h, i / (k - 1)), 0.0006 * cos(i * 1.7 + seed)) for i in range(k)]; rr = [r * (1 + 0.035 * sin(i * 2.3 + seed)) * lerp(1, 0.9, i / (k - 1)) for i in range(k)]
    o = add(sweep(pts, rr, [x * 0.9 for x in rr], mat, n=12, steps=3, ends='flat', dens=1.6), hex_, keep=0.35)
    tint(o, lambda p: (0.82 + 0.3 * abs(noise3(p[0] * 60, p[1] * 8, p[2] * 60, seed)) + 0.22 * math.exp(-((p[1] - h * 0.42) / (h * 0.14)) ** 2),) * 3)
    if butt: add(turn([(0.002, 0), (r * 0.7, 0.002), (r * 1.18, 0.009), (r * 1.22, 0.026), (r * 1.1, 0.0275), (r, 0.0275)], IRON, 14), '#6d7479')
    return o
def wedge(xs, top, bot, thick, mat, hex_, at=(0, 0, 0), rot=(0, 0, 0), bow=None, n=8, nv=7, bright=(0.8, 1), shine=1.5, keep=0.4, dens=1.5):
    """A flat forged part running from x at 0 to x at 1 (tables of u), as thick as `thick`, such as an axe from its eye to its edge. `bow` rounds the far edge."""
    rows, us = [], sorted(set([i / n for i in range(n + 1)] + [bright[0]]))
    for u in us:
        x, a, b, t = along(xs, u), along(bot, u), along(top, u), along(thick, u); w = along(bow, u) if bow else 0
        vs = [i / (nv - 1) for i in range(nv)]; pt = lambda v, s: (x - w * (2 * v - 1) ** 2, lerp(a, b, v), s * t * (1 - 0.35 * abs(2 * v - 1) ** 6))
        rows.append([pt(v, 1) for v in vs] + [pt(v, -1) for v in vs[::-1]])
    return add(move(skin(rows, mat, wrap=True, caps=True, angle=24, dens=dens, col=lambda j, i: shine if us[min(j, len(us) - 1)] >= bright[0] - 1e-6 else 1.0), at, rot), hex_, keep=keep)
def gem(at, r, mat, hex_, n=(0, 0, 1), cut=8, flat=1.0, fine=False):
    """A cut stone: table, crown, girdle and pavilion, all flat facets."""
    rows = [(0.03, -0.75), (0.62, -0.32), (1, 0), (1, 0.08), (0.78, 0.36), (0.52, 0.48), (0.01, 0.48)]; o = skin([[(cos(a) * r * k, y * r, sin(a) * r * k * flat) for a in (-2 * pi * (i + 0.5 * (j in (1, 4))) / cut for i in range(cut))] for j, (k, y) in enumerate(rows)], mat, wrap=True, angle=1, col=lambda j, i: (0.55, 0.62, 0.75)[(i + j) % 3] + 0.5 * ((i * 5 + j * 3) % 4) / 4)
    return add(towards(o, at, n), hex_, fine=fine)

ITEMS = {}
def item(fn): ITEMS[fn.__name__.rstrip('_')] = fn; return fn
IRON, STEEL, GOLD, SILK = 'steel polish=0.15', 'steel polish=0.6', 'gold polish=0.2', 'velvet polish=1'

@item
def dagger():
    add(turn([(0.004, 0), (0.0095, 0.0015), (0.0135, 0.008), (0.0135, 0.014), (0.0095, 0.02), (0.0072, 0.0235)], IRON, 16, flat=0.72), '#7d858b'); add(move(turn([(0.0035, 0), (0.003, 0.002), (0.001, 0.0028)], IRON, 8), (0, 0.001, 0), (pi, 0, 0)), '#7d858b', fine=True)
    grip(0.022, 0.082, 0.0096, '#5b3a24', turns=10); coil(0.024, 0.0093, 0.001, 2, '#c49a54'); coil(0.0785, 0.0093, 0.001, 2, '#c49a54')
    add(sweep([(-0.038, 0.1, 0), (-0.03, 0.0935, 0), (-0.012, 0.0885, 0), (0, 0.0875, 0), (0.012, 0.0885, 0), (0.03, 0.0935, 0), (0.038, 0.1, 0)], [0.0052, 0.0042, 0.0048, 0.0066, 0.0048, 0.0042, 0.0052], [0.0042, 0.0042, 0.0056, 0.0085, 0.0056, 0.0042, 0.0042], IRON, kind='box', steps=3), '#828b92')
    for i in (-1, 1): add(sweep([(i * 0.036, 0.0985, 0), (i * 0.041, 0.103, 0), (i * 0.0385, 0.1075, 0)], [0.0042, 0.0056, 0.0022], None, IRON, n=12, steps=4), '#828b92')
    blade([(0.0885, 0.0155), (0.097, 0.0165), (0.13, 0.0192), (0.17, 0.0172), (0.215, 0.0118), (0.245, 0.0062), (0.262, 0.0002)], 0.0038, STEEL, '#b9c2c9', (0.09, 0.175), 0.0019, ridge=0.25)
@item
def iron_sword():
    add(turn([(0.004, -0.0068), (0.0135, -0.0068), (0.0172, -0.004), (0.0172, 0.004), (0.0135, 0.0068), (0.004, 0.0068)], IRON, 22), '#737b81'); move(PARTS[-1], (0, 0.0155, 0), (pi / 2, 0, 0))
    for s in (-1, 1): add(move(turn([(0.0092, 0), (0.0088, 0.0012), (0.006, 0.0006), (0.001, 0.0006)], IRON, 14, caps=False), (0, 0.0155, s * 0.0066), (s * pi / 2, 0, 0)), '#9aa1a6', fine=True)
    grip(0.03, 0.09, 0.0098, '#7a4d2c', turns=11)
    add(sweep([(-0.053, 0.0985, 0), (-0.03, 0.0972, 0), (0, 0.0965, 0), (0.03, 0.0972, 0), (0.053, 0.0985, 0)], [0.0078, 0.0062, 0.0074, 0.0062, 0.0078], [0.0066, 0.0066, 0.0098, 0.0066, 0.0066], IRON, kind='box', steps=3, ends='flat'), '#6f777d')
    for o in PARTS[-1:]: jitter(o, 0.0009, 60, 3)
    blade([(0.098, 0.0195), (0.2, 0.0188), (0.3, 0.0168), (0.352, 0.0142), (0.375, 0.009), (0.39, 0.0002)], 0.0042, 'steel polish=0.35', '#939ca3', (0.1, 0.3), 0.0024, groove=0.3, seed=4, dark=0.55)
    tint(PARTS[-1], lambda p: (0.84 + 0.3 * abs(noise3(p[0] * 70, p[1] * 26, p[2] * 50, 2)),) * 3)
@item
def steel_sword():
    # Pommel with lobes, bound in gold; claret grip; quillons that end in curls.
    add(turn([(0.003, 0), (0.008, 0.001), (0.0145, 0.007), (0.0165, 0.0145), (0.0145, 0.022), (0.009, 0.0275), (0.0085, 0.031)], GOLD, 24, flat=0.7, col=lambda j, i: 1.05 if i % 4 else 0.62), '#d9a441')
    for s in (-1, 1): gem((0, 0.0148, s * 0.0108), 0.0055, 'plain wet=1 glow=0.12', '#a8202f', (0, 0, s), fine=True)
    grip(0.031, 0.092, 0.0098, '#6b262b', turns=13, bump=0.001); coil(0.032, 0.0095, 0.0011, 2, '#e0b050'); coil(0.0605, 0.0112, 0.0009, 2, '#e0b050'); coil(0.0885, 0.009, 0.0011, 2, '#e0b050')
    add(sweep([(-0.066, 0.112, 0), (-0.052, 0.1045, 0), (-0.03, 0.0985, 0), (0, 0.097, 0), (0.03, 0.0985, 0), (0.052, 0.1045, 0), (0.066, 0.112, 0)], [0.0038, 0.0036, 0.0044, 0.0072, 0.0044, 0.0036, 0.0038], [0.0045, 0.0045, 0.0056, 0.0095, 0.0056, 0.0045, 0.0045], GOLD, kind='box', steps=4), '#d9a441')
    for i in (-1, 1):
        add(sweep([(i * 0.064, 0.1105, 0), (i * 0.0715, 0.1165, 0), (i * 0.0705, 0.1245, 0), (i * 0.0635, 0.124, 0), (i * 0.0645, 0.118, 0)], [0.0042, 0.0038, 0.0033, 0.0028, 0.0024], None, GOLD, n=8, steps=4), '#d9a441')
        for x in (0.02, 0.034): add(sweep([(i * x, 0.0945 + x * 0.04, 0.0052), (i * x, 0.0985 + x * 0.05, 0.0068), (i * x, 0.1025 + x * 0.05, 0.0052)], 0.0012, 0.0012, GOLD, n=6, steps=2), '#f0c871', fine=True)
    add(turn([(0.0085, 0), (0.0085, 0.0022), (0.0066, 0.0032), (0.006, 0.002)], GOLD, 16, caps=False), '#e0b050'); move(PARTS[-1], (0, 0.0972, 0.009), (pi / 2, 0, 0)); gem((0, 0.0972, 0.0112), 0.0064, 'plain wet=1 glow=0.15', '#b3283a')
    blade([(0.098, 0.0205), (0.2, 0.0196), (0.32, 0.0172), (0.385, 0.0142), (0.41, 0.009), (0.425, 0.0002)], 0.0042, 'steel polish=0.9', '#ccd4da', (0.1, 0.345), 0.0025, groove=0.24, dark=0.6)
    add(outline('p', [(-0.0125, 0.0985), (0.0125, 0.0985), (0.0115, 0.112), (0.004, 0.1135), (0, 0.121), (-0.004, 0.1135), (-0.0115, 0.112)], 0.0098, mat=GOLD, bevel=0.0008), '#d9a441')
@item
def runeblade():
    glow = 'plain wet=0.8 glow=1.6'
    gem((0, 0.0165, 0), 0.0165, 'plain wet=1 glow=0.55', '#6fc4f4', (0, 1, 0), cut=6, flat=0.8)
    for i in range(4):
        a = i * pi / 2 + pi / 4; add(sweep([(cos(a) * 0.009, 0.004, sin(a) * 0.008), (cos(a) * 0.0165, 0.015, sin(a) * 0.0135), (cos(a) * 0.011, 0.028, sin(a) * 0.0095), (cos(a) * 0.006, 0.032, sin(a) * 0.005)], [0.0009, 0.0021, 0.0025, 0.003], None, IRON, n=6, steps=3, up=(cos(a), 0, sin(a))), '#454d66')
    grip(0.031, 0.0915, 0.0102, '#33264f', turns=12, core=0.35); coil(0.031, 0.01, 0.0011, 2, '#8d7bc4', 'silver'); coil(0.0605, 0.0116, 0.0009, 1, '#a998d8', 'silver'); coil(0.088, 0.0094, 0.0011, 2, '#8d7bc4', 'silver')
    # A guard like folded wings: three feathers to a side.
    for i in (-1, 1):
        for k, (x, y, w) in enumerate([(0.075, 0.137, 0.0068), (0.064, 0.121, 0.0062), (0.05, 0.1075, 0.0056)]):
            add(sweep([(0, 0.0965 - k * 0.001, 0), (i * x * 0.45, 0.0935 + k * 0.001, 0), (i * x * 0.82, lerp(0.095, y, 0.42), 0), (i * x, y, 0)], [w * 0.9, w, w * 0.85, 0.0004], [0.0072 - k * 0.001, 0.0062 - k * 0.0012, 0.0044 - k * 0.0006, 0.0006], 'steel polish=0.5', kind='box', steps=5), ['#3b465f', '#303a52', '#273045'][k])
    add(turn([(0.0125, 0), (0.0128, 0.003), (0.0098, 0.0048), (0.0088, 0.002)], 'silver', 18, caps=False), '#aeb6cf'); move(PARTS[-1], (0, 0.0985, 0.0072), (pi / 2, 0, 0)); gem((0, 0.0985, 0.0105), 0.0092, 'plain wet=1 glow=0.9', '#6fc4f4')
    blade([(0.097, 0.0215), (0.112, 0.022), (0.125, 0.0195), (0.2, 0.0232), (0.31, 0.0252), (0.385, 0.0222), (0.425, 0.0135), (0.45, 0.0002)], 0.0046, 'steel polish=0.8', '#5d779f', (0.102, 0.385), 0.0021, groove=0.34, dark=0.45, shine=1.75)
    # Runes cut into the groove and lit from within, on both faces.
    marks = [[(0, -1, 0, 1), (0, 1, 1, 0.35), (0, 0.25, 1, -0.4)], [(-0.8, -1, -0.8, 1), (0.8, -1, 0.8, 1), (-0.8, 0.5, 0.8, -0.5)], [(0, -1, 0, 1), (0, 1, 1, 0.3), (0, 1, -1, 0.3)], [(-0.7, -1, -0.7, 1), (-0.7, 0.9, 0.8, 0), (0.8, 0, -0.7, -0.9)], [(0, -1, 0, 1), (-0.9, 0.5, 0.9, -0.5)], [(-0.7, 1, 0.7, 0), (0.7, 0, -0.7, -1)]]
    for s in (-1, 1):
        for k, m in enumerate(marks):
            y = 0.139 + k * 0.0405
            for a, b, c, d in m: add(sweep([(s * a * 0.0052, y + b * 0.0115, s * 0.0033), (s * c * 0.0052, y + d * 0.0115, s * 0.0033)], 0.00095, 0.0007, glow, kind='box', steps=1, ends='flat'), '#86d6ff', keep=1)
def bow(h, belly, hex_, wrap, tip, laminate=None, r=0.0088, seed=0):
    half = [(-0.91, 0.5), (-0.99, 0.41), (-0.9, 0.31), (-0.6, 0.2), (-0.13, 0.105), (0.22, 0.045), (0.42, 0.0)]; line = [(x * belly, y * h, 0) for x, y in half]
    pts = line[::-1] + [(x, h - y, z) for x, y, z in line[1:]]; w = [0.0034, 0.0052, 0.0072, 0.0086, 0.0094, 0.0088, 0.0082]; w = [x * r / 0.0088 for x in w]; t = [x * 0.72 for x in w[:5]] + [w[5] * 1.05, w[6] * 1.35]
    o = add(sweep(pts, t + t[::-1][1:], w + w[::-1][1:], 'oak polish=0.5', kind='round', n=12, steps=4, dens=1.6), hex_, keep=0.3); tint(o, lambda p: (0.78 + 0.5 * abs(p[1] / h - 0.5) + 0.3 * abs(noise3(p[0] * 40, p[1] * 14, p[2] * 40, seed)),) * 3)
    limb = curve(pts, 12)
    def on(y): i = min(range(len(limb)), key=lambda i: abs(limb[i][1] - y)); t = limb[min(i + 1, len(limb) - 1)] - limb[max(i - 1, 0)]; return limb[i], math.atan2(-t[0], t[1]) + (pi if t[1] < 0 else 0)
    if laminate: add(sweep([(x - q * 0.93, y, z) for (x, y, z), q in zip(pts, t + t[::-1][1:])], [0.0011] * 13, [x * 0.72 for x in w + w[::-1][1:]], 'bone', kind='flat', steps=4), laminate, keep=0.3)
    with Group((-belly * 0.925, h * 0.5 - h * 0.075, 0)): grip(0, h * 0.15, r * 1.12, wrap, turns=10, flat=0.88, taper=0, bump=0.0009)
    for s in (-1, 1):
        for d in (0.09, 0.2, 0.3):
            c, a = on(h * (0.5 + s * d)); q = lerp(0.0108, 0.0062, (d - 0.09) / 0.21) * r / 0.0088; w_ = 0.0025 if d == 0.09 else 0.0042
            add(move(turn([(q * 0.8, -w_), (q * 0.86, -w_), (q * 0.9, 0), (q * 0.86, w_), (q * 0.8, w_)], GOLD if d == 0.09 else 'hide polish=0.3', 16, caps=False, angle=80, flat=1.32), tuple(c), (0, 0, a)), tip if d == 0.09 else wrap, fine=d != 0.09)
        y = h * 0.5 + s * h * 0.5
        add(sweep([(belly * 0.22, y - s * h * 0.045, 0), (belly * 0.42, y - s * 0.002, 0), (belly * 0.52, y + s * 0.004, 0), (belly * 0.5, y + s * 0.0062, 0)], [0.0042, 0.0046, 0.004, 0.0018], None, 'bone polish=0.5', n=10, steps=4), tip if tip.startswith('#b') else '#e2d4b0')
        add(sweep([(belly * 0.3, y - s * 0.012, 0.0045), (belly * 0.385, y - s * 0.0075, 0), (belly * 0.3, y - s * 0.012, -0.0045)], 0.001, 0.001, 'linen', n=5, steps=3), '#d8c9a0', fine=True)
    add(sweep([(belly * 0.385, 0.007, 0), (belly * 0.375, h * 0.5, 0), (belly * 0.385, h - 0.007, 0)], 0.00095, 0.00095, 'linen', n=6, steps=4), '#e8dcb8', keep=0.6); add(sweep([(belly * 0.3755, h * 0.45, 0), (belly * 0.375, h * 0.56, 0)], 0.0016, 0.0016, 'linen', n=6, steps=2), '#7a2f28', fine=True)
@item
def short_bow(): bow(0.312, 0.08, '#8a5a33', '#6e4426', '#b98836')
@item
def longbow():
    bow(0.45, 0.086, '#663a24', '#6e2a28', '#d9a441', laminate='#d9c08a', r=0.0092, seed=3)
    # Its quiver leans beside it, with three arrows.
    with Group((0.071, 0.0, -0.012), (0, 0.3, -0.1)):
        rows = [[(cos(-a) * r * (1 + 0.02 * sin(a * 3 + y * 60)), y, sin(-a) * r * 0.82) for a in (2 * pi * i / 24 for i in range(24))] for r, y in [(0.0135, 0.002), (0.0168, 0.0045), (0.0172, 0.03), (0.019, 0.07), (0.0215, 0.115), (0.0225, 0.147)]]
        add(sheet(rows, 0.0016, 'hide polish=0.2', wrap=True, dens=2), '#8a5a34'); add(turn([(0.0005, 0.0026), (0.0165, 0.0026), (0.0165, 0.0042), (0.0005, 0.0045)], 'hide', 20, flat=0.82, caps=False), '#4a3020')
        for y, r in ((0.143, 0.0232), (0.012, 0.0177)): add(turn([(r - 0.001, y - 0.005), (r + 0.0012, y - 0.0045), (r + 0.0012, y + 0.0045), (r - 0.001, y + 0.005)], GOLD, 24, flat=0.83, caps=False), '#d9a441')
        add(sweep([(0.0225, 0.125, 0), (0.031, 0.105, 0.002), (0.0285, 0.06, 0.004), (0.0185, 0.035, 0)], 0.0042, 0.0011, 'hide', kind='flat', steps=5, up=(1, 0, 0)), '#5b3a24')
        a = pi / 2; stitches([(sin(0.35) * r, y, cos(0.35) * r * 0.82 + 0.0002) for y, r in ((0.02, 0.0176), (0.07, 0.0194), (0.135, 0.0224))], (0.2, 0, 1))
        for i in range(4):
            x, z = [(-0.009, 0.004), (0.002, -0.007), (0.009, 0.004), (-0.001, 0.007)][i]; tx, tz = x * 2.2, z * 1.6; tall = 0.196 + (i * 7 % 4) * 0.006; dirv = A(tx - x, tall - 0.03, tz - z); at = lambda y: A(x, 0.03, z) + dirv * ((y - 0.03) / (tall - 0.03))
            add(sweep([tuple(at(0.03)), tuple(at(tall))], 0.0015, 0.0015, 'oak', n=6, steps=2, ends='flat'), '#c39a62'); add(sweep([tuple(at(tall - 0.003)), tuple(at(tall + 0.003))], 0.0021, 0.0021, 'bone', n=6, steps=1), '#e2d4b0', fine=True)
            for k in range(3):
                b = k * 2.094 + i; d = A(cos(b), 0, sin(b)); rows = [[tuple(at(tall - q) + d * w + A(0, up, 0)) for w, up in ((0.001, 0), (0.0045 * f, 0.003 * f), (0.0085 * f, 0.0055 * f))] for q, f in ((0.045, 0.08), (0.04, 0.6), (0.026, 0.95), (0.014, 1), (0.008, 0.9))]
                add(sheet(rows, 0.0007, 'cloth', out=0, angle=60), ['#b8433a', '#e6dcc0', '#b8433a', '#7a2f28'][i] if k else '#efe6cf', keep=1)
@item
def spear():
    shaft(0.392, 0.0098, '#83562f', seed=2)
    add(turn([(0.0128, 0.352), (0.0136, 0.355), (0.0128, 0.359), (0.0118, 0.366), (0.0092, 0.392), (0.0078, 0.404), (0.0062, 0.41)], IRON, 14), '#80888e')
    blade([(0.398, 0.0062), (0.405, 0.0085), (0.42, 0.0195), (0.432, 0.0222), (0.45, 0.0195), (0.475, 0.0118), (0.494, 0.005), (0.504, 0.0002)], 0.0056, STEEL, '#bcc4ca', ridge=0.7, edge=0.7, groove=0.3)
    for s in (-1, 1):
        rivet((s * 0.0122, 0.363, 0), (s, 0, 0), 0.0022)
        add(sweep([(s * 0.01, 0.372, 0), (s * 0.0195, 0.376, 0), (s * 0.026, 0.386, 0)], [0.0042, 0.003, 0.0008], [0.0028, 0.0022, 0.0008], IRON, kind='box', steps=3), '#80888e')
    for i in range(5): add(sweep([(cos(a) * 0.0108, 0.3275 + i * 0.0042 + a * 0.0003, sin(a) * 0.0102) for a in (2 * pi * k / 10 for k in range(10))], 0.0021, 0.0021, 'linen', kind='round', n=6, steps=1, closed=True), '#96392c', keep=0.4)
    rng = random.Random(4)
    for i in range(16):
        a = i * 2.4; r = 0.0125; l = rng.uniform(0.024, 0.044); f = rng.uniform(0.004, 0.012); add(sweep([(cos(a) * r, 0.329, sin(a) * r), (cos(a) * (r + f), 0.329 - l * 0.45, sin(a) * (r + f)), (cos(a + 0.3) * (r + f * 0.7), 0.329 - l, sin(a + 0.3) * (r + f * 0.7))], [0.0014, 0.0024, 0.0008], None, 'fur', n=5, steps=3), ['#a5402f', '#8c3226', '#6e2720'][i % 3], keep=0.5)
    with Group((0.0006, 0, 0)): grip(0.15, 0.205, 0.0102, '#5b3a24', turns=9, swell=0, taper=0.03, flat=0.92, bump=0.0009)
@item
def halberd():
    shaft(0.402, 0.0096, '#5f3f27', seed=5, bow=0.001)
    blade([(0.397, 0.0085), (0.408, 0.0118), (0.425, 0.0105), (0.47, 0.0068), (0.51, 0.0002)], 0.0064, STEEL, '#b9c2c9', ridge=0.75, edge=0.72)
    add(skin([[(x * w, y, z * w * 0.92) for x, z in section('box', 8)] for y, w in ((0.322, 0.0118), (0.326, 0.0132), (0.332, 0.0125), (0.386, 0.0122), (0.392, 0.0132), (0.398, 0.0118), (0.404, 0.0075))], IRON, wrap=True, caps=True, angle=25), '#6d7479')
    wedge([(0, 0.006), (0.35, 0.034), (1, 0.094)], [(0, 0.374), (0.3, 0.379), (0.62, 0.394), (1, 0.418)], [(0, 0.345), (0.3, 0.341), (0.62, 0.322), (1, 0.297)], [(0, 0.0058), (0.5, 0.004), (0.8, 0.0031), (1, 0.0003)], STEEL, '#a3adb5', bow=[(0, 0), (0.5, 0.001), (1, 0.017)], n=10, nv=11)
    wedge([(0, -0.006), (0.5, -0.036), (1, -0.068)], [(0, 0.375), (0.3, 0.372), (0.6, 0.366), (1, 0.337)], [(0, 0.35), (0.3, 0.356), (0.6, 0.354), (1, 0.3355)], [(0, 0.0056), (0.6, 0.0036), (1, 0.0004)], STEEL, '#a3adb5', nv=5)
    # Pierced as a smith's mark, and the long straps nailed down the shaft.
    for s in (-1, 1):
        for k in range(3): a = k * 2.094 + pi / 2; add(towards(turn([(0.0038, 0), (0.0036, 0.0005), (0.0005, 0.0005)], IRON, 10, caps=False), (0.047 + cos(a) * 0.0048, 0.358 + sin(a) * 0.0048, s * 0.0045), (0, 0, s)), '#16181a', fine=True)
        add(sweep([(0, 0.33, s * 0.0106), (0, 0.29, s * 0.0099), (0, 0.246, s * 0.0097), (0, 0.24, s * 0.0092)], [0.0042, 0.0036, 0.003, 0.0014], 0.0013, IRON, kind='box', steps=3), '#7a8288', keep=0.5)
        for y in (0.255, 0.283, 0.311): rivet((0, y, s * 0.0108), (0, 0, s), 0.0021)
        rivet((0, 0.36, s * 0.0113), (0, 0, s), 0.0042, high=0.8)
    grip(0.12, 0.175, 0.0102, '#4a3020', turns=8, swell=0, taper=0.02, flat=0.92, bump=0.0009)
@item
def war_axe():
    shaft(0.32, 0.0112, '#7a4f2c', seed=7); grip(0.045, 0.13, 0.0118, '#7d4f2e', turns=12, flat=0.88, taper=0.03)
    add(skin([[(x * w * 1.25, y, z * w) for x, z in section('box', 8)] for y, w in ((0.252, 0.0125), (0.256, 0.0148), (0.264, 0.0142), (0.306, 0.0142), (0.314, 0.0148), (0.318, 0.0125))], IRON, wrap=True, caps=True, angle=25), '#6d7479')
    for s in (-1, 1):
        wedge([(0, 0.01), (0.3, 0.032), (0.65, 0.062), (1, 0.098)], [(0, 0.303), (0.3, 0.303), (0.65, 0.32), (1, 0.352)], [(0, 0.267), (0.3, 0.267), (0.65, 0.25), (1, 0.218)], [(0, 0.0098), (0.3, 0.0062), (0.78, 0.0042), (0.85, 0.0036), (1, 0.0003)], STEEL, '#8f99a1', rot=(0, pi if s < 0 else 0, 0), bow=[(0, 0), (0.6, 0.002), (1, 0.022)], n=11, nv=13, bright=(0.84, 1), shine=1.6)
        # Inlaid lines that follow the curve, and a rivet through the eye.
        for f in (-1, 1):
            for q in (0.0, 0.007): add(sweep([(s * (0.068 - q - 0.01 * v * v), 0.285 + v * (0.036 - q), f * 0.00475) for v in (-1, -0.5, 0, 0.5, 1)], 0.0007, 0.0006, GOLD, n=5, steps=3), '#c2913f', fine=True)
            for v in (-1, 1): add(sweep([(s * 0.024, 0.285 + v * 0.003, f * 0.0078), (s * 0.036, 0.285 + v * 0.01, f * 0.0066), (s * 0.046, 0.285 + v * 0.006, f * 0.0059), (s * 0.04, 0.285, f * 0.0063)], 0.0008, 0.0006, GOLD, n=5, steps=4), '#c2913f', fine=True)
    for f in (-1, 1): rivet((0, 0.285, f * 0.0142), (0, 0, f), 0.0052, high=0.7, around=12)
    add(turn([(0.0105, 0.316), (0.0115, 0.3195), (0.0075, 0.326), (0.0052, 0.34), (0.0003, 0.356)], IRON, 8, angle=20), '#858d93')
@item
def mace():
    shaft(0.24, 0.0112, '#4f3421', seed=9); grip(0.03, 0.105, 0.0116, '#64272b', turns=12, flat=0.92, taper=0.02); coil(0.108, 0.0118, 0.0014, 2, '#b98836', flat=0.92)
    add(turn([(0.0115, 0.196), (0.0138, 0.199), (0.0125, 0.204), (0.0118, 0.232), (0.0155, 0.238), (0.0168, 0.243), (0.0155, 0.248), (0.0118, 0.252), (0.0145, 0.262), (0.0165, 0.29), (0.0145, 0.318), (0.0112, 0.327), (0.0142, 0.331), (0.0128, 0.337), (0.0062, 0.344), (0.0048, 0.352), (0.0062, 0.356), (0.0045, 0.361), (0.0003, 0.364)], IRON, 20), '#5d656b')
    for i in range(8):
        wedge([(0, 0.01), (1, 0.05)], [(0, 0.329), (0.3, 0.322), (0.55, 0.309), (1, 0.2935)], [(0, 0.25), (0.3, 0.257), (0.55, 0.268), (1, 0.287)], [(0, 0.0036), (0.55, 0.0032), (0.62, 0.0052), (0.8, 0.0044), (1, 0.0009)], STEEL, '#a9b2b9', rot=(0, i * pi / 4 + 0.2, 0), n=8, nv=7, bright=(0.79, 1), shine=1.35)
        a = -(i * pi / 4 + 0.2 + pi / 8); rivet((cos(a) * 0.0165, 0.29, sin(a) * 0.0165), (cos(a), 0, sin(a)), 0.0026, GOLD, '#c2913f')

# ---- armour ----
class Torso:
    """An empty garment standing up: front and back curve in to meet along the shoulders, leaving a hole for the neck and two for the arms.
    `wide`, `deep`: tables of height -> half size. Neck and armhole are cut by how high each column goes."""
    def __init__(self, wide, deep, top, neck=0.4, scoop=(0.03, 0.012), arm=0.7, pit=0.115, bulge=None, y0=0.0, power=2.3, n=72):
        self.__dict__.update(wide=wide, deep=deep, top=top, neck=neck, scoop=scoop, arm=arm, pit=pit, bulge=bulge, y0=y0, power=power, n=n)
    def ridge(self, s): return self.top - 0.013 * ease((s - self.neck * 0.6) / (1 - self.neck * 0.6)) * 1.5
    def height(self, a):
        s, front = abs(cos(a)) ** 0.9, sin(a) > 0; h = self.ridge(s)
        if s < self.neck: return h - self.scoop[0 if front else 1] * (1 - (s / self.neck) ** 2.4)
        return h if s < self.arm else lerp(self.pit, h, (1 - ease((s - self.arm) / (1 - self.arm))) ** 1.6)
    def at(self, a, y, out=0.0):
        p = 2 / self.power; c, s = cos(a), sin(a); x = math.copysign(abs(c) ** p, c); z = math.copysign(abs(s) ** p, s); h = self.ridge(min(abs(c) ** 0.9, self.arm)); close = math.sqrt(max(0.0, 1 - clamp((y - (h - 0.045)) / 0.045) ** 2.2)); w, d = along(self.wide, y) + out, along(self.deep, y) * lerp(0.0, 1, close) + out + 0.0012
        q = [x * w, y, z * d]
        if self.bulge: q[2] += self.bulge(x, y, z)
        return q
    def rows(self, m=30, y1=None, y0=None, out=0.0, wave=None):
        g = []
        for j in range(m + 1):
            r = []
            for i in range(self.n):
                a = -2 * pi * i / self.n + pi / 2; hi = min(self.height(a), y1) if y1 else self.height(a); lo = self.y0 if y0 is None else y0; y = lerp(lo, hi, j / m); q = self.at(a, y, out)
                if wave: k = wave(a, y); q = [q[0] * k, q[1], q[2] * k]
                r.append(q)
            g.append(r)
        return np.array(g)
    def band(self, y, h, thick, out=0.0012, dip=None):
        """A belt round the body."""
        g = []
        for f, o in ((0, 0), (0, thick), (0.12, thick * 1.25), (0.88, thick * 1.25), (1, thick), (1, 0)): g.append([self.at(-2 * pi * i / 48 + pi / 2, y + h * (f - 0.5) + (dip(-2 * pi * i / 48 + pi / 2) if dip else 0), out + o) for i in range(48)])
        return g
    def edge(self, a0, a1, out=0.0, n=24): return [self.at(lerp(a0, a1, i / n), self.height(lerp(a0, a1, i / n)), out) for i in range(n + 1)]
def strap_end(at, rot, w=0.0075, l=0.03, hex_='#4a3020', thick=0.0014):
    with Group(at, rot):
        add(outline('p', [(-w, 0), (w, 0), (w, -l), (w * 0.6, -l - w * 0.7), (0, -l - w), (-w * 0.6, -l - w * 0.7), (-w, -l)], thick, mat='hide polish=0.3', bevel=0.0004), hex_)
        for i in range(2): add(move(turn([(0.0011, 0), (0.0003, 0.0002)], 'gold', 7, caps=False), (0, -l * (0.45 + i * 0.35), thick / 2), (pi / 2, 0, 0)), '#2a1a10', fine=True)
def crease(o, amount, scale, seed=0): return jitter(o, amount, scale, seed, 3, True)
LEATHER = 'hide polish=0.35'

def lame(s, cx, cy, tilt, R, first=0, n=20):
    """One plate of a shoulder guard, curved round and down over the arm."""
    g = []
    for b in [lerp(0.02, 1.0, j / 6) for j in range(7)][first:]:
        g.append([(cx + s * (sin(b * 1.35) * cos(a) * R * 0.82 * cos(tilt) + cos(b * 1.35) * R * 0.72 * sin(tilt) * 0.55), cy + cos(b * 1.35) * R * 0.72 * cos(tilt) - sin(b * 1.35) * cos(a) * R * 0.82 * sin(tilt), sin(b * 1.35) * sin(a) * R * 1.1) for a in (lerp(-1.62, 1.62, i / n) for i in range(n + 1))])
    return g
@item
def cap():
    # Six gores sewn together over a felt lining, with a turned-up band and flaps for the ears.
    def dome(a, t, out=0.0):
        k = (a * 6 / (2 * pi)) % 1; puff = 0.0032 * sin(pi * k) ** 0.7 * sin(pi * min(1, t * 1.15)) ** 0.5; b = t * pi / 2; r = 0.0755 * cos(b) ** 0.86 + puff + out; return (cos(a) * r, 0.024 + (0.076 + out) * sin(b), sin(a) * r * 1.12)
    n = 60; rows = [[dome(-2 * pi * i / n, j / 10 * 0.985) for i in range(n)] for j in range(11)]
    o = add(sheet(rows, 0.0022, LEATHER, wrap=True, dens=1.8, angle=50, col=lambda j, i: 0.66 if i % 10 in (0, 9) else 1.0), '#8a5a34', whole=True); crease(o, 0.0022, 30, 2); low_dirt(o, 0.02, 0.09, 0.72)
    for k in range(6):
        a = -2 * pi * k / 6; seam = [dome(a, t / 14, 0.0012) for t in range(1, 14)]; add(sweep(seam, 0.0013, 0.0009, LEATHER, n=6, steps=1), '#5e3b20', keep=0.4)
        for s in (-1, 1): stitches([dome(a + s * 0.055 / max(0.25, cos(t / 14 * pi / 2)), t / 14, 0.0012) for t in range(1, 11)], [A(cos(a), 0.7 * t / 10 + 0.1, sin(a)) for t in range(1, 11)], '#cfae7a', long=0.0042, gap=0.003, r=0.0005)
    band = lambda a, y, o: (cos(a) * (0.0785 + o), y, sin(a) * (0.0785 + o) * 1.12); wob = lambda a: 0.0016 * sin(a * 3 + 1) + 0.0009 * sin(a * 7)
    o = add(skin([[band(-2 * pi * i / 56, y + wob(-2 * pi * i / 56) * (y > 0.02), o) for i in range(56)] for y, o in ((0.0, -0.004), (0.0002, 0.0012), (0.004, 0.0034), (0.022, 0.0046), (0.0305, 0.0042), (0.032, 0.0022), (0.0305, 0.0002), (0.02, -0.0015))], LEATHER, wrap=True, dens=1.8), '#5b3a24')
    for y in (0.006, 0.0265): stitches([band(-2 * pi * i / 56, y + wob(-2 * pi * i / 56) * (y > 0.02), 0.0042) for i in range(57)], [(cos(-2 * pi * i / 56), 0, sin(-2 * pi * i / 56)) for i in range(57)], '#cfae7a')
    for i in range(10): a = pi / 2 + (i - 4.5) * 0.29; rivet(band(a, 0.016, 0.0036), (cos(a), 0, sin(a) * 0.9), 0.0036, 'gold', '#c0903c')
    o = add(sheet([[dome(-2 * pi * i / 32, j / 6 * 0.98, -0.0035) for i in range(32)] for j in range(7)], 0.001, 'wool', wrap=True, out=-1), '#8b7a5c', whole=True)
    add(turn([(0.0085, 0.0985), (0.0098, 0.1015), (0.0085, 0.1055), (0.0045, 0.1085), (0.0005, 0.1092)], LEATHER, 18), '#5b3a24'); add(turn([(0.0115, 0.0985), (0.0118, 0.0998), (0.0098, 0.1012)], LEATHER, 18, caps=False), '#6e4426', fine=True)
    for s in (-1, 1):
        rows = [[(s * (0.0825 + 0.0035 * sin(pi * t) + 0.0022 * (1 - (2 * u - 1) ** 2) + out), 0.034 - 0.031 * t, 0.004 + (u - 0.5) * 0.054 * (1 - 0.45 * t ** 2.2)) for u in [i / 10 for i in range(11)]] for t in [j / 9 for j in range(10)] for out in (0,)]
        o = add(sheet(rows, 0.002, LEATHER, out=0, dens=1.8), '#7a4d2a'); stitches([(s * (0.0845 + 0.0035 * sin(pi * t)), 0.034 - 0.031 * t, 0.004 + (u - 0.5) * 0.054 * (1 - 0.45 * t ** 2.2)) for u, t in [(0.09, 0.1), (0.1, 0.5), (0.14, 0.86), (0.5, 0.9), (0.86, 0.86), (0.9, 0.5), (0.91, 0.1)]], (s, 0, 0), '#cfae7a')
@item
def gloves():
    for i, hex_ in ((-1, '#a06f43'), (1, '#936239')):
        first = len(PARTS)
        # The hand in one skin: palm, thumb and fingers melted together, then the seams laid on it.
        skinned = [sweep([(0, 0.045, 0), (0, 0.055, 0), (0.0005, 0.072, 0), (0, 0.09, 0), (0, 0.099, 0)], [0.023, 0.0235, 0.0295, 0.031, 0.0285], [0.0145, 0.0135, 0.0138, 0.0118, 0.0088], 'hide', n=20)]
        tips = [0.133, 0.1465, 0.143, 0.127][::1 if i < 0 else -1]
        for k in range(4):
            x = (k - 1.5) * 0.0152; f = (k - 1.5) * 0.0022; bend = 0.004 + 0.003 * ((k * 3 + (i > 0)) % 3); y = tips[k]; m = lerp(0.09, y, 0.55)
            skinned.append(sweep([(x * 0.95, 0.082, 0), (x + f, 0.1, 0.0008), (x + f * 2, m, 0.001 + bend * 0.3), (x + f * 2.6, y - 0.006, bend), (x + f * 2.8, y, bend * 1.15)], [0.0076, 0.0078, 0.0074, 0.0068, 0.0052], [0.0085, 0.0082, 0.0076, 0.0068, 0.005], 'hide', n=12))
        t = -i; skinned.append(sweep([(t * 0.014, 0.058, 0.002), (t * 0.026, 0.07, 0.004), (t * 0.0375, 0.086, 0.008), (t * 0.0425, 0.1, 0.012), (t * 0.0435, 0.105, 0.0135)], [0.012, 0.0112, 0.0086, 0.0074, 0.005], [0.0125, 0.0112, 0.0088, 0.0074, 0.005], 'hide', n=12))
        h = join('hand', skinned); modify(h, 'REMESH', mode='VOXEL', voxel_size=0.0016); modify(h, 'SMOOTH', factor=0.6, iterations=4); crease(h, 0.0011, 60, i + 3); modify(h, 'DECIMATE', ratio=0.16); shade(h, 80)
        while h.data.uv_layers: h.data.uv_layers.remove(h.data.uv_layers[0])
        uv_box(h); scale_uv(h, 4); h.data.color_attributes.remove(h.data.color_attributes['Color']) if 'Color' in h.data.color_attributes else None
        tint(h, lambda p: (0.86 + 0.25 * noise3(p[0] * 40, p[1] * 40, p[2] * 40, i),) * 3); add(h, hex_, keep=0.28)
        cuff = [(0.0385, 0.0), (0.0392, 0.004), (0.0365, 0.018), (0.0318, 0.034), (0.0262, 0.047), (0.0255, 0.051), (0.0268, 0.056)]
        ring = lambda r, y, o=0.0: [((cos(a) * (r + o) * (1 + 0.012 * sin(a * 3 + i))), y + 0.0012 * sin(a * 2 + 1), sin(a) * (r + o) * 0.62) for a in (-2 * pi * q / 32 for q in range(32))]
        o = add(sheet([ring(r, y) for r, y in cuff], 0.0022, 'hide polish=0.2', wrap=True, dens=2), ['#8a5a34', '', '#7f5230'][i + 1]); crease(o, 0.0018, 35, i + 6)
        # Fleece shows at the wrist.
        o = add(skin([ring(r, y) for r, y in ((0.0365, 0.0008), (0.0405, 0.0004), (0.0425, 0.0045), (0.0418, 0.01), (0.0375, 0.0125))], 'wool', wrap=True, dens=2), '#e6dabd'); jitter(o, 0.0026, 260, i + 2, 2, True)
        for y, r in ((0.0165, 0.0374), (0.0385, 0.0305)): q = ring(r, y, 0.0004); stitches([*q, q[0]], [(x, 0, z * 2) for x, _, z in [*q, q[0]]], '#dcc592')
        o = add(skin([ring(0.0258 + d, y) for y, d in ((0.0455, 0), (0.046, 0.0018), (0.0525, 0.0018), (0.053, 0))], LEATHER, wrap=True, dens=2), '#4a3020'); buckle((i * 0.004, 0.0495, 0.0178), (0, 0, 0), 0.0105, 0.0105, '#c0903c', 0.0011)
        for k in range(3): x = (k - 1) * 0.0125; stitches([(x * 0.8, 0.068, 0.0142), (x * 0.92, 0.08, 0.0139), (x, 0.0925, 0.0118)], (0, 0, 1), '#4a3020', long=0.003, gap=0.0014, r=0.0008)
        place(PARTS[first:], (i * 0.043, 0.002, i * 0.008), (-0.12, -i * 0.25, -i * 0.08))
@item
def buckler():
    with Group((0, 0.004, 0), (-0.17, 0, 0)):
        R, cy = 0.0965, 0.102; dish = lambda x, y: 0.011 - 1.15 * (x * x + y * y)
        shades = ['#80552f', '#6d4627', '#8a5e38', '#694324', '#7c522d', '#75492a']; edges = [-0.0965, -0.0655, -0.031, 0.003, 0.0345, 0.064, 0.0965]
        for i in range(6):
            a, b = edges[i] + 0.0005, edges[i + 1] - 0.0005; rng = random.Random(i); g = []
            for j in range(15):
                r = []
                for k in range(6): x = lerp(a, b, k / 5); h = math.sqrt(max(1e-6, R * R - x * x)); y = lerp(-h, h, j / 14); r.append((x, cy + y, dish(x, y) - (0.0011 if k in (0, 5) else 0) + 0.0005 * noise3(x * 90, y * 18, i)))
                g.append(r)
            o = add(sheet(g, 0.007, 'oak', angle=50, dens=2.2), shades[i], keep=0.25); tint(o, lambda p: (0.85 + 0.4 * abs(noise3(p[0] * 120, p[1] * 9, i)) - 0.25 * clamp((hypot(p[0], p[1] - cy) - 0.07) / 0.03),) * 3)
        n = 56; rim = [(0.0905, 0.0062), (0.0915, 0.0078), (0.0965, 0.0068), (0.1025, 0.003), (0.1045, -0.0015), (0.1035, -0.0068), (0.0985, -0.0088), (0.0915, -0.0075)]
        o = add(skin([[(cos(a) * r, cy + sin(a) * r, z) for a in (2 * pi * i / n for i in range(n))] for r, z in rim], IRON, wrap=True, dens=1.5), '#737b81'); jitter(o, 0.0011, 45, 4)
        for i in range(12): a = i * pi / 6 + 0.13; rivet((cos(a) * 0.0965, cy + sin(a) * 0.0965, 0.0066), (cos(a) * 0.25, sin(a) * 0.25, 1), 0.0038)
        boss = [(0.0385, 0.0098), (0.0388, 0.0112), (0.0335, 0.0122), (0.0305, 0.0128), (0.0285, 0.0165), (0.0258, 0.0228), (0.0205, 0.0288), (0.0135, 0.0325), (0.0075, 0.0338), (0.0068, 0.0355), (0.0042, 0.0385), (0.0004, 0.0392)]
        o = add(skin([[(cos(a) * r, cy + sin(a) * r, z) for a in (2 * pi * i / 32 for i in range(32))] for r, z in boss], 'steel polish=0.5', wrap=True, dens=1.5), '#a9b1b8'); jitter(o, 0.0007, 70, 1)
        for i in range(6): a = i * pi / 3 + 0.4; rivet((cos(a) * 0.0345, cy + sin(a) * 0.0345, 0.0116), (0, 0, 1), 0.0027, hex_='#8b939a')
        # Cuts it took, and the grip behind.
        for x, y, l, t in ((0.052, 0.045, 0.026, 0.7), (-0.058, -0.02, 0.018, -0.5), (0.03, -0.062, 0.02, 0.3), (-0.035, 0.066, 0.014, 1.1)):
            d = (cos(t) * l / 2, sin(t) * l / 2); add(sweep([(x + d[0] * f, cy + y + d[1] * f, dish(x + d[0] * f, y + d[1] * f) + 0.0001) for f in (-1, 0, 1)], [0.0002, 0.0011, 0.0002], [0.0002, 0.0006, 0.0002], 'oak', n=6, steps=3), '#c79c66', fine=True)
        add(sweep([(0, cy - 0.055, -0.002), (0, cy - 0.04, -0.006), (0, cy, -0.0175), (0, cy + 0.04, -0.006), (0, cy + 0.055, -0.002)], 0.007, 0.0028, LEATHER, kind='box', steps=4), '#4a3020')
def heater(w, h, n=11):
    """Half outline of a kite shield from the point up: (half width, height)."""
    return [(w * along([(0, 0.0), (0.06, 0.12), (0.2, 0.42), (0.4, 0.74), (0.6, 0.925), (0.78, 0.995), (0.9, 1.0), (1, 0.97)], t), h * t) for t in (i / n for i in range(n + 1))]
@item
def kite_shield():
    with Group((0, 0.004, 0), (-0.17, 0, 0)):
        bend = lambda x, y, z=0: z - x * x * 3.4 + 0.004 * sin(pi * clamp(y / 0.24)); top = lambda x, w: 0.012 * (1 - (x / w) ** 2)
        def field(w, h, y0, z, nx=14, n=20): return [[(x, y0 + y + top(x, w) * ease(j / n * 1.6 - 0.6), bend(x, y0 + y, z)) for x in (lerp(-hw, hw, i / nx) for i in range(nx + 1))] for j, (hw, y) in enumerate(heater(w, h, n))]
        back = add(sheet(field(0.087, 0.232, 0.0, 0.0), 0.0085, 'oak', dens=1.6), '#6d4627', keep=0.25)
        # Painted hide over the boards: worn through at the edges, crazed all over.
        o = add(sheet(field(0.0795, 0.215, 0.009, 0.0016), 0.002, 'hide polish=0.35', dens=1.5), '#92322d', keep=0.35); crease(o, 0.0008, 60, 2); tint(o, lambda p: (0.85 + 0.35 * noise3(p[0] * 26, p[1] * 26, 0, 3) + 0.12 * clamp((p[1] - 0.05) / 0.15),) * 3)
        half = heater(0.0868, 0.232, 16); path = [(-x, y + top(x, 0.087) * ease(y / 0.232 * 1.6 - 0.6)) for x, y in half[::-1]] + [(x, y + top(x, 0.087) * ease(y / 0.232 * 1.6 - 0.6)) for x, y in half[1:]] ; w = path[-1][0]; path += [(lerp(w, -w, t / 8), 0.232 + top(lerp(w, -w, t / 8), 0.087)) for t in range(1, 8)]
        out = lambda c: (c[0], (c[1] - 0.13) * 0.8, 0.0001)
        o = add(sweep([(x, y, bend(x, y, -0.0035)) for x, y in path], 0.0066, 0.0036, 'steel polish=0.5', kind='box', steps=1, closed=True, up=out), '#8f989f'); jitter(o, 0.0007, 60, 2)
        # Gold cross, each arm its own strip, laid over the curve and nailed.
        up = lambda c: (c[0] * 6.8, 0, 1); z = 0.0034
        add(sweep([(0, y, bend(0, y, z)) for y in (0.018, 0.06, 0.11, 0.17, 0.226)], [0.0055, 0.0098, 0.0104, 0.0104, 0.0112], 0.0017, GOLD, kind='flat', steps=5, up=(0, 0, 1)), '#d09a3e'); add(sweep([(x, 0.155, bend(x, 0.155, z + 0.0004)) for x in (-0.077, -0.04, 0, 0.04, 0.077)], [0.0112, 0.0102, 0.0102, 0.0102, 0.0112], 0.0017, GOLD, kind='flat', steps=5, up=up), '#d09a3e')
        for s in (-1, 1):
            add(sweep([(s * 0.0083, y, bend(0, y, z + 0.0016)) for y in (0.05, 0.1, 0.143)], 0.0007, 0.0006, GOLD, n=5, steps=3), '#f0cd7c', fine=True); add(sweep([(s * 0.0083, y, bend(0, y, z + 0.0016)) for y in (0.168, 0.2, 0.222)], 0.0007, 0.0006, GOLD, n=5, steps=3), '#f0cd7c', fine=True)
            for q in (0.1467, 0.1633): add(sweep([(s * x, q, bend(x, q, z + 0.002)) for x in (0.013, 0.04, 0.072)], 0.0006, 0.0006, GOLD, n=5, steps=3), '#f0cd7c', fine=True)
        o = add(move(turn([(0.0285, 0), (0.029, 0.0015), (0.0255, 0.0032), (0.0235, 0.004), (0.0205, 0.009), (0.0142, 0.0138), (0.007, 0.0155), (0.0058, 0.0178), (0.0004, 0.0195)], 'steel polish=0.6', 28), (0, 0.155, bend(0, 0.155, z + 0.0006)), (pi / 2, 0, 0)), '#b4bcc3')
        for i in range(8): a = i * pi / 4 + pi / 8; rivet((cos(a) * 0.0262, 0.155 + sin(a) * 0.0262, bend(0, 0.155, z + 0.0032)), (0, 0, 1), 0.0017, 'gold', '#c0903c')
        for i, (x, y) in enumerate(path):
            if i % 4 == 2: c = 0.945; rivet((x * c, lerp(0.13, y, 0.975), bend(x * c, y, 0.0004)), (x * 6, 0, 1), 0.0028)
        for x, y, l, t in ((0.045, 0.195, 0.032, 0.9), (-0.038, 0.09, 0.022, -0.8), (0.03, 0.075, 0.016, 0.4), (-0.055, 0.2, 0.012, 0.2)):
            d = (cos(t) * l / 2, sin(t) * l / 2); add(sweep([(x + d[0] * f, y + d[1] * f, bend(x + d[0] * f, y + d[1] * f, 0.00185)) for f in (-1, 0, 1)], [0.0002, 0.0012, 0.0002], [0.0002, 0.0005, 0.0002], 'oak', n=6, steps=3), '#b98a5c', fine=True)
        for y in (0.1, 0.17): add(sweep([(-0.045, y, -0.016), (-0.03, y, -0.022), (0, y, -0.028), (0.03, y, -0.022), (0.045, y, -0.016)], 0.0075, 0.0016, LEATHER, kind='flat', steps=3), '#4a3020')
@item
def leather_vest():
    T = Torso([(0, 0.0805), (0.03, 0.0745), (0.062, 0.0685), (0.1, 0.0755), (0.14, 0.0815), (0.17, 0.081), (0.2, 0.077)], [(0, 0.0465), (0.03, 0.0445), (0.062, 0.042), (0.1, 0.0475), (0.14, 0.0475), (0.2, 0.043)], 0.199, neck=0.44, scoop=(0.034, 0.012), arm=0.76, pit=0.125, n=80)
    folds = lambda a, y: 1 + 0.016 * sin(a * 9 + 1) * clamp((0.05 - y) / 0.05) + 0.012 * sin(a * 5 + y * 90) * math.exp(-((y - 0.075) / 0.018) ** 2)
    o = add(sheet(T.rows(30, wave=folds), 0.0026, LEATHER, wrap=True, dens=1.8, angle=60), '#8a5a34', keep=0.2); crease(o, 0.002, 28, 5); low_dirt(o, -0.02, 0.12, 0.75)
    edge = T.edge(0, 2 * pi, 0.0002, 110); add(sweep(edge[:-1], 0.0024, 0.0024, LEATHER, n=8, steps=1, closed=True, dens=2), '#5b3a24', keep=0.3)
    # Split down the front and laced over a dark tongue.
    front = lambda x, y, o=0.0: T.at(math.acos(clamp(math.copysign(abs(x / along(T.wide, y)) ** (T.power / 2), x), -1, 1)), y, o)
    ys = [0.086 + i * 0.0135 for i in range(6)]
    add(sweep([front(0, y, 0.0006) for y in (0.074, 0.1, 0.13, 0.162)], [0.0036, 0.0048, 0.0052, 0.007], 0.0008, 'hide', kind='flat', steps=4), '#2a1a10', keep=0.5)
    for s in (-1, 1):
        add(sweep([front(s * x, y, 0.001) for x, y in ((0.0085, 0.074), (0.0098, 0.1), (0.0105, 0.13), (0.0135, 0.163))], 0.0042, 0.0011, LEATHER, kind='flat', steps=5), '#6e4426'); stitches([front(s * x, y, 0.0024) for x, y in ((0.0112, 0.076), (0.0126, 0.1), (0.0133, 0.13), (0.0165, 0.16))], (0, 0, 1))
        for y in ys: add(towards(turn([(0.0022, 0), (0.0021, 0.0008), (0.0011, 0.0006), (0.0009, 0)], 'gold', 10, caps=False), front(s * 0.0078, y, 0.0022), (0, 0, 1)), '#c0903c', fine=True)
        for i in range(5): add(sweep([front(-s * 0.0078, ys[i], 0.0026), front(0, (ys[i] + ys[i + 1]) / 2, 0.0042 + s * 0.0006), front(s * 0.0078, ys[i + 1], 0.0026)], 0.0011, 0.0009, 'linen', n=6, steps=3), '#d9c79c', keep=0.45)
        add(sweep([front(s * 0.0078, ys[-1], 0.0026), front(s * 0.004, 0.147, 0.0058), front(s * 0.0095, 0.135, 0.005), front(s * 0.0085, 0.124, 0.0052)], 0.0011, 0.0011, 'linen', n=6, steps=4), '#d9c79c', fine=True)
        # Shoulder caps of two layers, and a pocket on each hip.
        for k, hexa in enumerate(('#a8764a', '#6e4426', '#5b3a24')):
            g = lame(s, s * (0.0665 + k * 0.0075), 0.1655 - k * 0.0115, 0.45 + k * 0.2, 0.0395 - k * 0.0015, 2 if k else 0, 16); add(sheet(g, 0.0022, LEATHER, dens=2, angle=60), hexa, keep=0.35); e = [lerp(A(*p), A(*q), 0.22) for p, q in zip(g[-1], g[-2])]; stitches([p + A(s * 0.0004, 0.0002, 0) for p in e], [(s, 0.5, p[2] * 25) for p in e], '#d8c49a')
        c = s * 0.043; add(sheet([[front(c + s * 0 + u * 0.0165, y, 0.0028 + 0.0016 * (1 - u * u)) for u in (-1, -0.8, 0, 0.8, 1)] for y in (0.013, 0.015, 0.03, 0.043, 0.0445)], 0.0018, LEATHER, dens=2), '#7a4d2a'); add(sheet([[front(c + u * 0.0175, y - 0.004 * (1 - u * u) * (y < 0.04), 0.0048) for u in (-1, -0.5, 0, 0.5, 1)] for y in (0.0355, 0.042, 0.0475)], 0.0016, LEATHER, dens=2), '#a8764a')
        rivet(front(c, 0.0355, 0.0056), (0, 0, 1), 0.0026, 'gold', '#c0903c'); stitches([front(c + u * 0.0152, y, 0.0036) for u, y in ((-1, 0.034), (-0.97, 0.017), (0, 0.0155), (0.97, 0.017), (1, 0.034))], (0, 0, 1))
    add(skin(T.band(0.062, 0.0165, 0.0026, 0.0018), LEATHER, wrap=True, dens=2), '#4a3020')
    for y in (0.0565, 0.0675): q = [T.at(-2 * pi * i / 48, y, 0.0052) for i in range(49)]; stitches(q, [(x, 0, z * 2.4) for x, _, z in q], '#a98a5c')
    buckle(front(0.004, 0.062, 0.0062), (0, 0, 0), 0.0215, 0.0205, '#b98836', 0.0019); x, y, z = front(0.03, 0.062, 0.0062); strap_end((x, y, z + 0.0004), (0.06, 0.28, 1.45), 0.0062, 0.02, '#4a3020')
    add(skin(T.rows(8, out=-0.004 - 0.001)[:, ::2], 'linen', wrap=True, inside=True, angle=80), '#6b5a42', whole=True)
@item
def chainmail():
    T = Torso([(0, 0.0845), (0.03, 0.0785), (0.06, 0.0715), (0.1, 0.0755), (0.14, 0.081), (0.17, 0.0805), (0.2, 0.078)], [(0, 0.0515), (0.03, 0.0475), (0.06, 0.0445), (0.1, 0.048), (0.15, 0.047), (0.2, 0.044)], 0.194, neck=0.5, scoop=(0.022, 0.01), arm=0.84, pit=0.135, n=72, y0=0.0045)
    sag = lambda a, y: 1 + 0.03 * sin(a * 7 + 0.6) * clamp((0.062 - y) / 0.06) + 0.012 * sin(a * 11 + y * 60) * clamp((0.12 - y) / 0.05)
    M = 'mail polish=0.35'
    add(sheet(T.rows(24, wave=sag), 0.003, M, wrap=True, angle=70, repeat=5), '#8d969d', keep=0.18); low_dirt(PARTS[-1], -0.03, 0.12, 0.7)
    # Loose rings along the hems.
    def hem(points, r=0.0034, w=0.0008):
        for p in points: add(towards(turn([(r + w * cos(b), w * sin(b)) for b in (2 * pi * k / 4 for k in range(5))], STEEL, 9, caps=False, angle=90), p, (p[0], 0.25, p[2] * 2)), '#a7b0b7', fine=True)
    ring = [(x * k, 0.0042, z * k) for a in (2 * pi * i / 66 for i in range(66)) for k in (sag(a, 0.0045) * 1.0,) for x, _, z in (T.at(a, 0.0045, 0.0008),)]; hem(ring)
    for s in (-1, 1):
        axis = A(s * 0.88, -0.47, 0); axis /= np.linalg.norm(axis); up = A(-axis[1] * s * s, axis[0], 0) if s > 0 else A(axis[1], -axis[0], 0); at = A(s * 0.057, 0.158, 0)
        def cuff(t, a, o=0.0): r = lerp(0.0325, 0.0285, t) * (1 + 0.03 * sin(a * 5 + t * 6)) + o; r *= lerp(0.72, 1, ease(t * 4)); return tuple(at + axis * t * 0.062 + up * cos(a) * r * 1.02 + A(0, 0, 1) * sin(a) * r)
        add(sheet([[cuff(j / 9, -2 * pi * i / 32 * s) for i in range(32)] for j in range(10)], 0.0028, M, wrap=True, angle=70, repeat=2), '#8d969d', keep=0.2); low_dirt(PARTS[-1], 0.09, 0.17, 0.75)
        o = add(sheet([[cuff(t, -2 * pi * i / 32 * s, d) for i in range(32)] for t, d in ((0.93, 0.0006), (0.94, 0.0022), (1.03, 0.0022), (1.04, 0.0006))], 0.001, GOLD, wrap=True), '#b98836')
        for i in range(9): a = 2 * pi * i / 9 + 0.3; n = up * cos(a) + A(0, 0, 1) * sin(a); rivet(tuple(A(*cuff(0.985, a, 0.0026))), tuple(n), 0.0019, 'gold', '#e0b050')
    # Leather at the neck, tied, and a belt with its buckle.
    edge = T.edge(0, 2 * pi, 0.0, 120); neck = [p for p in edge if abs(p[0]) < 0.0405]
    for side in (1, -1):
        q = sorted([p for p in neck if p[2] * side >= -1e-6 and abs(p[0]) < 0.0395], key=lambda p: p[0]); add(sweep([(x, y + 0.001, z + side * 0.0004) for x, y, z in q], 0.0046, 0.0022, LEATHER, kind='flat', steps=1, up=lambda c: (c[0] * 3, 0.55, side), dens=2), '#8a5a34'); stitches([(x, y + 0.0022, z + side * 0.0028) for x, y, z in q[1:-1]], (0, 0.5, side), '#d8c49a')
    add(skin(T.band(0.06, 0.0145, 0.0028, 0.0016), LEATHER, wrap=True, dens=2), '#7d4f2e'); q = [T.at(-2 * pi * i / 48, 0.0552, 0.005) for i in range(49)]; stitches(q, [(x, 0, z * 2.4) for x, _, z in q], '#d8c49a')
    z = T.at(pi / 2, 0.06, 0.0056)[2]; buckle((0, 0.06, z), (0, 0, 0), 0.021, 0.0195, '#c0903c', 0.0018); strap_end((0.0205, 0.0605, z - 0.0008), (0.02, 0.2, 0.62), 0.0056, 0.028, '#7d4f2e')
    for i in range(5): a = pi / 2 + [-1.15, -0.8, 0.62, 0.95, 1.28][i]; p = T.at(a, 0.06, 0.0052); rivet(p, (p[0], 0, p[2] * 2.4), 0.0023, 'gold', '#c0903c')
    add(skin(T.rows(8, out=-0.0045 - 0.001)[:, ::2], 'linen', wrap=True, inside=True, angle=80), '#4a4238', whole=True)
@item
def plate():
    keel = lambda x, y, z: 0.0075 * math.exp(-(x / 0.16) ** 2 / 0.6) * clamp((y - 0.045) / 0.05) * clamp((0.19 - y) / 0.05) * (z > 0.3)
    T = Torso([(0.045, 0.0665), (0.062, 0.0675), (0.1, 0.0785), (0.14, 0.084), (0.165, 0.083), (0.205, 0.074)], [(0.045, 0.0435), (0.062, 0.044), (0.1, 0.0535), (0.135, 0.0545), (0.165, 0.05), (0.205, 0.044)], 0.2, neck=0.46, scoop=(0.03, 0.012), arm=0.76, pit=0.128, bulge=keel, y0=0.05, n=80)
    S = 'steel polish=0.85'
    o = add(sheet(T.rows(26), 0.0022, S, wrap=True, dens=1.5, angle=50), '#b3bcc4', keep=0.22)
    edge = T.edge(0, 2 * pi, 0.0006, 120); add(sweep(edge[:-1], 0.0023, 0.0023, GOLD, n=8, steps=1, closed=True), '#d09a3e', keep=0.3)
    front = lambda x, y, o=0.0: T.at(math.acos(clamp(math.copysign(abs(x / along(T.wide, y)) ** (T.power / 2), x), -1, 1)), y, o)
    # Flutes and a gilt border fan out from the waist.
    for s in (-1, 1):
        for x0, x1, y1, r, h in ((0.011, 0.018, 0.15, 0.0011, '#c4ccd2'), (0.02, 0.036, 0.143, 0.0011, '#c4ccd2'), (0.029, 0.054, 0.132, 0.0011, '#c4ccd2')): add(sweep([front(s * lerp(x0, x1, t ** 1.3), lerp(0.072, y1, t), 0.0006) for t in (0, 0.25, 0.5, 0.75, 1)], [0.0004, r, r, r, 0.0003], None, S, n=6, steps=3), h, keep=0.4)
        add(sweep([front(s * x, y, 0.0008) for x, y in ((0.0, 0.1535), (0.02, 0.1575), (0.043, 0.152), (0.0605, 0.1335), (0.069, 0.112))], 0.0015, 0.0011, GOLD, n=6, steps=5), '#d9a441', keep=0.4)
    add(sweep([front(0, y, 0.0004) for y in (0.066, 0.09, 0.12, 0.149)], [0.0012, 0.0016, 0.0016, 0.001], 0.0012, S, n=6, steps=5), '#ccd4da', keep=0.4)
    # A flower boss at the breast.
    x, y, z = front(0, 0.1535, 0.0006)
    for i in range(6): a = i * pi / 3; add(sweep([(x + cos(a) * 0.002, y + sin(a) * 0.002, z + 0.0014), (x + cos(a) * 0.0055, y + sin(a) * 0.0055, z + 0.0018), (x + cos(a) * 0.0088, y + sin(a) * 0.0088, z + 0.0006)], [0.0014, 0.0026, 0.0006], 0.001, GOLD, n=6, steps=3), '#e0b050', fine=True)
    rivet((x, y, z + 0.001), (0, 0, 1), 0.0032, 'gold', '#d9a441')
    # Skirt of overlapping lames, belted at the waist.
    for k in range(4):
        g = []
        for y, r in ((0.0, 0.0), (0.0008, 0.0014), (0.009, 0.0006), (0.0185, -0.0012)):
            y += 0.0445 - k * 0.0142; w = along([(0, 0.0905), (0.06, 0.0675)], y) + r; d = along([(0, 0.0575), (0.06, 0.044)], y) + r; g.append([(math.copysign(abs(cos(a)) ** 0.88, cos(a)) * w, y + 0.0024 * cos(a * 2) * -1 * (y < 0.05), math.copysign(abs(sin(a)) ** 0.88, sin(a)) * d) for a in (-2 * pi * i / 56 for i in range(56))])
        g = np.array(g); g[..., 1] = np.maximum(g[..., 1] - 0.0024 * 0, 0.0); add(sheet(g, 0.0016, S, wrap=True, dens=1.5), ['#a7b0b8', '#b3bcc4', '#a7b0b8', '#b3bcc4'][k], keep=0.3)
        add(skin([[(x * f, yy + d, z * f) for x, yy, z in g[1]] for d, f in ((-0.001, 1.002), (-0.0004, 1.022), (0.0012, 1.022), (0.0016, 1.0))], GOLD, wrap=True), '#c9943a', keep=0.35)
        for s in (-1, 1):
            for b in (0.55, 0.95): p = A(s * cos(b) ** 0.88 * along([(0, 0.0905), (0.06, 0.0675)], 0.0525 - k * 0.0142), 0.0525 - k * 0.0142, sin(b) ** 0.88 * along([(0, 0.0575), (0.06, 0.044)], 0.0525 - k * 0.0142)); rivet(tuple(p), (p[0], 0, p[2] * 2.3), 0.002, 'gold', '#d9a441')
    add(skin(T.band(0.06, 0.0115, 0.0022, 0.001), LEATHER, wrap=True, dens=2), '#6e2f2a'); z = T.at(pi / 2, 0.06, 0.0045)[2]; buckle((0, 0.06, z), (0, 0, 0), 0.017, 0.0165, '#d9a441', 0.0016)
    # Standing collar, then pauldrons of four lames that slide over one another.
    g = [[(cos(a) * r * 1.04, y + 0.006 * -sin(a) * (y > 0.19), sin(a) * r * 0.9 + 0.0) for a in (-2 * pi * i / 40 for i in range(40))] for r, y in ((0.0475, 0.177), (0.0435, 0.188), (0.0385, 0.199), (0.0365, 0.2095))]
    add(sheet(g, 0.0018, S, wrap=True, dens=1.5), '#b3bcc4'); add(sweep(g[-1], 0.0021, 0.0021, GOLD, n=8, steps=1, closed=True), '#d9a441', keep=0.35); add(sweep(g[0], 0.0016, 0.0016, GOLD, n=6, steps=1, closed=True), '#d9a441', fine=True)
    for s in (-1, 1):
        for k in range(4):
            cx, cy = s * (0.066 + k * 0.0088), 0.17 - k * 0.0118; tilt = 0.42 + k * 0.17; R = 0.0405 - k * 0.0018
            g = lame(s, cx, cy, tilt, R, 2 if k else 0)
            add(sheet(g, 0.0018, S, dens=1.5, angle=55), '#b9c2c9' if k % 2 == 0 else '#a7b0b8', keep=0.3); add(sweep(g[-1], 0.0017, 0.0017, GOLD, n=6, steps=1), '#d09a3e', keep=0.35)
            for i in (3, 17): p, q = A(*g[-2][i]), A(*g[-1][i]); rivet(tuple(lerp(p, q, 0.3) + A(s * 0.0003, 0.001, 0.0009 * (1 if i > 10 else -1))), (s, 0.6, 0.8 if i > 10 else -0.8), 0.002, 'gold', '#d9a441')
        rivet((s * 0.0722, 0.1955, 0), (s * 0.4, 1, 0), 0.005, 'gold', '#d9a441', around=12)
        x, y, z = front(s * 0.045, 0.179, 0.002); add(sweep([front(s * 0.049, 0.186, 0.0014), front(s * 0.047, 0.17, 0.0016), front(s * 0.046, 0.157, 0.0014)], 0.0048, 0.0012, LEATHER, kind='flat', steps=3), '#6e2f2a'); buckle(front(s * 0.0465, 0.167, 0.0034), (0.1, s * 0.3, 0), 0.0135, 0.0095, '#d9a441', 0.0012)
    add(skin(T.rows(8, out=-0.004 - 0.001)[:, ::2], 'hide', wrap=True, inside=True, angle=80), '#4a3020', whole=True)
@item
def boots():
    for i in (-1, 1):
        first = len(PARTS); hex_ = '#6b4326' if i < 0 else '#66402a'
        def foot(t, y, out=0.0, n=40):
            """One slice at height y: heel round behind, toe long in front, narrowing up into the leg."""
            # (height, back, front, half width at ball, half width at heel)
            tab = [(0.0, -0.036, 0.068, 0.0245, 0.0205), (0.012, -0.0372, 0.0695, 0.0255, 0.0212), (0.024, -0.036, 0.066, 0.025, 0.0212), (0.033, -0.034, 0.056, 0.0238, 0.0205), (0.041, -0.0325, 0.0415, 0.0215, 0.0195), (0.05, -0.0305, 0.0275, 0.0202, 0.0194), (0.062, -0.0302, 0.0185, 0.02, 0.02), (0.08, -0.0325, 0.0165, 0.0212, 0.0216), (0.1, -0.036, 0.0165, 0.0232, 0.0238), (0.12, -0.0375, 0.0185, 0.0246, 0.025), (0.146, -0.0378, 0.0205, 0.0252, 0.0254)]
            b, f, w1, w0 = (along([(r[0], r[k]) for r in tab], y) for k in (1, 2, 3, 4)); mid, half = (b + f) / 2, (f - b) / 2; ring = []
            for q in range(n):
                a = -2 * pi * q / n + pi / 2; z = sin(a); x = cos(a); w = lerp(w0, w1, (z + 1) / 2); ring.append((math.copysign(abs(x) ** 0.86, x) * (w + out) + i * 0.004 * z * abs(z) * (half / 0.05 - 0.55), y, mid + math.copysign(abs(z) ** 0.92, z) * (half + out)))
            return ring
        ys = [0.0115, 0.014, 0.019, 0.025, 0.03, 0.0345, 0.0385, 0.043, 0.0475, 0.052, 0.0565, 0.062, 0.068, 0.074, 0.08, 0.087, 0.095, 0.104, 0.114, 0.124, 0.134, 0.1405]
        def crumple(p):
            x, y, z = p; k = 0.0019 * sin(y * 330 + z * 40) * math.exp(-((y - 0.06) / 0.016) ** 2) + 0.0014 * sin(y * 210 + x * 50) * math.exp(-((y - 0.095) / 0.022) ** 2); r = hypot(x, z + 0.008) or 1; toe = 0.0018 * sin(z * 420) * clamp((z - 0.018) / 0.01) * clamp((0.045 - z) / 0.01) * clamp((y - 0.022) / 0.01); return (x * (1 + k / r), y - toe, z + (z + 0.008) * k / r)
        o = add(sheet([foot(0, y) for y in ys], 0.0024, LEATHER, wrap=True, dens=1.8, angle=70), hex_, keep=0.22); sculpt(o, crumple); crease(o, 0.0016, 40, i + 4); tint(o, lambda p: (lerp(0.62, 1.05, ease(p[1] / 0.05)) + 0.3 * clamp((p[2] - 0.045) / 0.02) * clamp((p[1] - 0.02) / 0.01) + 0.2 * noise3(p[0] * 40, p[1] * 40, p[2] * 40, i),) * 3)
        # Sole, stacked heel and the sewn welt between them.
        add(skin([[(x, y, z) for x, _, z in foot(0, 0.012, d)] for y, d in ((0.0042, 0.0012), (0.0048, 0.0026), (0.0085, 0.003), (0.0092, 0.0022))], 'hide', wrap=True, caps=True, dens=2), '#33241a'); add(skin([[(x, y, z) for x, _, z in foot(0, 0.012, d)] for y, d in ((0.0092, 0.003), (0.0098, 0.0036), (0.0118, 0.0036), (0.0128, 0.002), (0.013, -0.001))], 'hide', wrap=True, dens=2), '#8a6540')
        q = [(x, 0.0126, z) for x, _, z in foot(0, 0.012, 0.0026)]; stitches([*q, q[0]], (0, 1, 0), '#e0cc9c', long=0.0032, gap=0.0022)
        heel = lambda d, y: [(clamp(x, -0.0208 - d, 0.0208 + d), y, min(z, -0.0125 + (z + 0.0125) * 0.02)) for x, _, z in foot(0, 0.012, d)]
        add(skin([heel(0.0008, 0.0), heel(0.0022, 0.0006), heel(0.0024, 0.0044)], 'hide', wrap=True, caps=True, dens=2), '#241812')
        # Toe cap, tongue seams, straps and a turned-down top.
        cap_ = [[foot(0, y, 0.0011)[q % 40] for q in range(-9, 10)] for y in (0.013, 0.017, 0.022, 0.0265)]; add(sheet(cap_, 0.0012, LEATHER, dens=2, angle=70), '#54331d'); stitches([(x * 1.01, y + 0.001, z + 0.0006) for x, y, z in cap_[-1]], (0, 0.8, 0.6))
        def strap_(y0, y1, w, hexa):
            c = foot(0, y0, 0.0026); pts = [(x, y0 + (y1 - y0) * clamp((z + 0.03) / 0.06), z) for x, _, z in c]; pts = [(foot(0, y, 0.0024)[k][0], y, foot(0, y, 0.0024)[k][2]) for k, (x, y, z) in enumerate(pts)]
            add(sweep(pts[::2], w, 0.0013, LEATHER, kind='flat', steps=2, closed=True, up=lambda p: (p[0], 0, p[2] + 0.008), dens=2), hexa); k = 40 - 5 if i > 0 else 5; x, y, z = pts[k]; f = (x, 0, z + 0.008); buckle((x * 1.05, y, z + 0.0014), (0, math.atan2(f[0], f[2]), 0), 0.0125, w * 2.5, '#c0903c', 0.0013)
        strap_(0.09, 0.0885, 0.0044, '#4a3020'); strap_(0.047, 0.0535, 0.004, '#4a3020')
        c = lambda y, d: foot(0, y, d); g = [c(0.139, 0.001), [(x, 0.1455, z) for x, _, z in c(0.146, 0.0018)], [(x, 0.147, z) for x, _, z in c(0.146, 0.0036)], [(x, 0.1445, z) for x, _, z in c(0.146, 0.0058)], [(x, 0.134 + 0.0012 * sin(k * 0.8), z) for k, (x, _, z) in enumerate(c(0.134, 0.0062))], [(x, 0.1235 + 0.0014 * sin(k * 0.8), z) for k, (x, _, z) in enumerate(c(0.1235, 0.0056))]]
        o = add(sheet(g, 0.0018, 'hide', wrap=True, dens=2, angle=70, out=0), '#a8764a'); crease(o, 0.0016, 45, i + 9); q = [(x, 0.127, z) for x, _, z in c(0.127, 0.0072)]; stitches([*q, q[0]], [(x, 0, z + 0.008) for x, _, z in [*q, q[0]]], '#e0cc9c')
        add(skin([c(y, -0.0036) for y in (0.108, 0.125, 0.143)], 'wool', wrap=True, inside=True, dens=2), '#5b4a38', keep=0.4); add(skin([c(0.11, -0.003), c(0.11, -0.02)], 'hide', wrap=True, caps=True), '#1d130c', keep=0.5)
        place(PARTS[first:], (i * 0.0385, 0, i * 0.006 - 0.002), (0, i * 0.12, 0))
@item
def steel_helm():
    S = 'steel polish=0.85'; cy = 0.084
    def dome(a, t, o=0.0): b = t * pi / 2; point = 0.004 * t ** 6; r = (0.0762 + o) * cos(b) ** 0.9; return (cos(a) * r, cy + (0.0865 + o) * sin(b) ** 1.02 + point, sin(a) * r * 1.13)
    # Four plates under a cross of riveted bands.
    n = 64; o = add(sheet([[dome(-2 * pi * i / n, j / 16 * 0.985) for i in range(n)] for j in range(17)], 0.0022, S, wrap=True, dens=1.5, angle=60), '#b9c2c9', keep=0.2); jitter(o, 0.0008, 40, 3)
    for k in range(4):
        a = k * pi / 2; w = lambda t: 0.0085 * (1 - 0.35 * t); g = []
        for j in range(15):
            t = j / 14 * 0.96; r = max(0.012, 0.0762 * cos(t * pi / 2)); g.append([dome(a + u * w(t) / r, t, 0.0008 + 0.0015 * (1 - u * u)) for u in (-1, -0.85, -0.4, 0, 0.4, 0.85, 1)])
        add(sheet(g, 0.0014, S, dens=1.5, angle=30), '#98a2aa', keep=0.35)
        for t in (0.13, 0.3, 0.47, 0.64):
            for s in (-1, 1): rivet(dome(a + s * 0.62 * w(t) / (0.0762 * cos(t * pi / 2)), t, 0.0016), A(cos(a) * cos(t * 1.57), sin(t * 1.57), sin(a) * cos(t * 1.57)), 0.0019, 'gold', '#d9a441')
    add(turn([(0.0125, 0.1715), (0.0132, 0.1732), (0.0095, 0.1758), (0.0055, 0.177), (0.0042, 0.1788), (0.0003, 0.1802)], GOLD, 18), '#d9a441')
    band = lambda a, y, o: (cos(a) * (0.0772 + o), y, sin(a) * (0.0772 + o) * 1.13)
    add(skin([[band(-2 * pi * i / 64, cy + y, o) for i in range(64)] for y, o in ((-0.0075, -0.003), (-0.0082, 0.0008), (-0.007, 0.0032), (-0.005, 0.0032), (-0.0042, 0.0022), (0.0042, 0.0022), (0.005, 0.0032), (0.007, 0.0032), (0.0082, 0.0012), (0.0078, -0.001))], GOLD, wrap=True), '#d09a3e', keep=0.35)
    for i in range(20): a = 2 * pi * i / 20 + 0.157; rivet(band(a, cy, 0.0022), (cos(a), 0, sin(a) * 0.9), 0.0024, hex_='#c4ccd2')
    # Nose guard.
    z = 0.0772 * 1.13 + 0.0022; add(sweep([(0, 0.092, z + 0.0008), (0, 0.08, z + 0.003), (0, 0.055, z + 0.006), (0, 0.036, z + 0.0055), (0, 0.032, z + 0.005)], [0.0075, 0.0062, 0.0066, 0.0098, 0.0055], [0.0018, 0.0022, 0.0026, 0.0026, 0.0016], GOLD, kind='flat', steps=5), '#d9a441'); add(sweep([(0, 0.088, z + 0.0034), (0, 0.055, z + 0.009), (0, 0.04, z + 0.0082)], [0.0008, 0.0014, 0.0005], 0.0011, GOLD, n=6, steps=4), '#f0cd7c', fine=True)
    # Brows over the eyes, hinged cheek plates and three lames down the neck.
    for s in (-1, 1):
        add(sweep([band(pi / 2 - s * b, cy - 0.0085 - d, 0.001) for b, d in ((0.09, 0.0), (0.25, 0.0035), (0.45, 0.004), (0.66, 0.0008))], [0.0022, 0.003, 0.0028, 0.001], 0.0022, GOLD, n=8, steps=4, up=lambda c: (c[0], 0, c[2])), '#d09a3e')
        g = []
        for y in (lerp(cy - 0.0085, 0.006, j / 9) for j in range(10)):
            t = (cy - 0.0085 - y) / 0.07; f = along([(0, 0.72), (0.3, 0.66), (0.55, 0.52), (0.8, 0.46), (1, 0.62)], t); b = along([(0, 1.62), (0.6, 1.62), (1, 1.3)], t); g.append([band(pi / 2 - s * lerp(f, b, u / 9), y, 0.0004 - 0.011 * t ** 2 + 0.0032 * sin(pi * u / 9) * sin(pi * min(1, t * 1.1))) for u in range(10)])
        add(sheet(g, 0.0018, S, dens=1.5, angle=50), '#a4aeb6', keep=0.35); g = np.array(g); ed = [*map(tuple, g[:, 0]), *map(tuple, g[-1, 1:]), *map(tuple, g[::-1, -1][1:])]; add(sweep(ed, 0.0017, 0.0017, GOLD, n=6, steps=1), '#c9943a', keep=0.35)
        for q in ((2, 5), (5, 4), (5, 6)): p = g[q]; rivet(tuple(p + A(p[0], 0, p[2]) / np.linalg.norm(p) * 0.0012), (p[0], 0, p[2] * 0.8), 0.0024, 'gold', '#d9a441')
        a = pi / 2 - s * 1.17
        for d in (-0.07, 0.07): add(sweep([band(a + d, cy - 0.004, 0.003), band(a + d, cy - 0.013, 0.0032), band(a + d, cy - 0.02, 0.0018)], 0.0024, 0.0009, GOLD, kind='flat', steps=3, up=lambda c: (c[0], 0, c[2])), '#d9a441', fine=True)
    for k in range(3):
        g = [[band(-pi / 2 + lerp(-1.42, 1.42, i / 24), cy - 0.0045 - k * 0.0205 + y, o + 0.0015 * k + 0.004 * k * k * 0.5) for i in range(25)] for y, o in ((0.0, -0.0012), (-0.012, 0.001), (-0.0215, 0.0038), (-0.0235, 0.0052))]
        add(sheet(g, 0.0017, S, dens=1.5, angle=50), ['#a4aeb6', '#98a2aa', '#a4aeb6'][k], keep=0.35)
        if k == 2: add(sweep(g[-1], 0.0019, 0.0019, GOLD, n=6, steps=1), '#c9943a', keep=0.35)
        for i in (2, 22): p = A(*g[1][i]); rivet(tuple(p * A(1.012, 1, 1.012)), (p[0], 0, p[2]), 0.0022, 'gold', '#d9a441')
    # Quilted leather inside.
    add(sheet([[dome(-2 * pi * i / 36, j / 8 * 0.97, -0.0042 - 0.0018 * abs(sin(i * pi / 4))) for i in range(36)] for j in range(0, 9)], 0.0012, 'hide', wrap=True, out=-1), '#5b3a24', keep=0.35)
    add(sheet([[band(-pi / 2 + lerp(-1.4, 1.4, i / 18), y, -0.005) for i in range(19)] for y in (0.084, 0.06, 0.036, 0.022)], 0.0014, 'hide', out=0), '#4a3020', keep=0.4)
@item
def wardcloak():
    glow = 'plain wet=0.6 glow=1.3'
    wide = [(0, 0.0935), (0.03, 0.089), (0.1, 0.0755), (0.15, 0.0655), (0.175, 0.061), (0.19, 0.053), (0.202, 0.036)]; gap = lambda y: lerp(0.3, 0.05, ease(y / 0.17))
    def cloak(u, y, o=0.0):
        a = pi / 2 + gap(y) + u * (2 * pi - 2 * gap(y)); r = along(wide, y) + o; k = clamp(1 - y / 0.185); f = (sin(a * 9 + 0.7 * sin(a * 2)) * 0.5 + 0.32 * sin(a * 14 + 1.4)) * k ** 0.75; r *= 1 + 0.2 * f; x = cos(a) * r; z = sin(a) * r * 0.72
        return (x, y + 0.0012 * (1 + sin(a * 9)) * (y < 0.01), z)
    n = 100; ys = [0.0004, 0.004, 0.012, 0.024, 0.04, 0.06, 0.08, 0.1, 0.12, 0.14, 0.158, 0.172, 0.183, 0.192, 0.2]
    o = add(sheet([[cloak(i / n, y) for i in range(n + 1)] for y in ys], 0.0022, 'velvet', dens=1.5, angle=80), '#2d3f82', keep=0.2)
    def sheen(p): r = hypot(p[0], p[2] / 0.72); return (lerp(0.42, 1.3, clamp((r / along(wide, clamp(p[1], 0, 0.2)) - 0.84) / 0.32)) * lerp(0.8, 1.15, p[1] / 0.2),) * 3
    tint(o, sheen); add(skin([[cloak(i / 50, y, -0.0042) for i in range(51)] for y in ys[::2]], 'velvet polish=0.4', inside=True, angle=80), '#6d7fae', whole=True)
    # Woven gold border round the hem and up the front, between two cords.
    edgeline = lambda y, o: [cloak(i / 80, y, o) for i in range(81)]
    add(sheet([edgeline(y, 0.0019) for y in (0.0035, 0.0095, 0.0155)], 0.0009, 'linen polish=0.7', angle=80, col=lambda j, i: 1.15 if (i + j) % 2 else 0.72), '#b98f42', whole=True)
    for y in (0.0032, 0.0158, 0.0425): add(sweep(edgeline(y, 0.0031), 0.001, 0.001, GOLD, n=4, steps=1, angle=90), '#d9a441', whole=True)
    for u in (0, 1): add(sweep([cloak(u, y, 0.0016) for y in ys[1:13]], 0.0031, 0.0013, 'linen polish=0.7', kind='flat', steps=3, up=lambda c: (0, 0, 1)), '#b98f42', keep=0.4); add(sweep([cloak(u, y, 0.0028) for y in ys[1:13]], 0.0009, 0.0009, GOLD, n=5, steps=2), '#d9a441', fine=True)
    # Wards: ring, stem and arms, sewn in thread that shines.
    for k in range(11):
        u = 0.045 + k * 0.091; c = A(*cloak(u, 0.029, 0.0022)); d = A(*cloak(u + 0.004, 0.029, 0.0022)) - A(*cloak(u - 0.004, 0.029, 0.0022)); d /= np.linalg.norm(d); up = A(*cloak(u, 0.037, 0.0022)) - A(*cloak(u, 0.021, 0.0022)); up /= np.linalg.norm(up); nrm = np.cross(d, up); nrm *= np.sign(nrm @ A(c[0], 0, c[2])); at = lambda x, y: tuple(c + d * x + up * y + nrm * 0.0009)
        add(sweep([at(cos(a) * 0.0062, sin(a) * 0.0062) for a in (2 * pi * i / 10 for i in range(10))], 0.0008, 0.0006, glow, n=5, steps=1, closed=True), '#8fdcff', keep=0.6)
        for q in ([(0, -0.0088), (0, 0.0088)], [(-0.0038, 0.0025), (0, -0.001), (0.0038, 0.0025)], [(-0.003, -0.0045), (0.003, -0.0045)])[:3 if k % 2 else 2]: add(sweep([at(*p) for p in q], 0.0008, 0.0006, glow, n=5, steps=1), '#8fdcff', keep=0.6)
    # Hood up, with nobody in it.
    rows = []
    for j in range(13):
        t = j / 12; w = along([(0, 0.044), (0.25, 0.0455), (0.6, 0.0445), (1, 0.039)], t); row = []
        for i in range(21):
            a = lerp(-0.42 * pi, 1.42 * pi, i / 20) ; z = lerp(-0.052, 0.03, t); back = math.sqrt(max(0, 1 - (1 - t) ** 2.4)); y = 0.2195 + sin(a) * w * 0.98 * back + 0.004 * t; peak = 0.005 * max(0, sin(a)) ** 6 * back; row.append((cos(a) * w * 0.93 * back * (1 - 0.12 * max(0, sin(a))), min(0.2635, max(0.188, y + peak)), z + 0.004 * sin(a) * t))
        rows.append(row)
    o = add(sheet(rows, 0.0026, 'velvet', dens=1.5, angle=80, out=0), '#2a3a78', whole=True); crease(o, 0.0028, 28, 6)
    add(sweep(rows[-1], 0.0028, 0.0022, 'linen polish=0.7', n=8, steps=1, up=(0, 0, 1)), '#b98f42', keep=0.4)
    o = add(ball('p', (0.0385, 0.036, 0.034), (0, 0.222, -0.012), detail=2, mat='velvet'), '#07080f', whole=True)
    # Fleece collar.
    core = [(cos(a) * 0.0475, 0.1975 + 0.006 * -sin(a) - 0.004 * (sin(a) > 0.9), sin(a) * 0.04 - 0.002) for a in (pi / 2 + 0.16 + (2 * pi - 0.32) * i / 14 for i in range(15))]
    o = add(sweep(core, [0.0095] + [0.014] * 13 + [0.0095], [0.0085] + [0.0122] * 13 + [0.0085], 'wool', n=16, steps=4, up=(0, 1, 0), dens=2, angle=80), '#d6c8a2', whole=True); jitter(o, 0.0042, 210, 5, 2, True)
    # The clasp: a moonstone between two chains.
    z = 0.0535; add(move(turn([(0.0145, 0), (0.0152, 0.0016), (0.0138, 0.0038), (0.0112, 0.0046), (0.0102, 0.0026)], GOLD, 28), (0, 0.1905, z), (pi / 2 - 0.15, 0, 0)), '#d9a441'); add(move(ball('p', (0.0104, 0.0104, 0.0062), detail=3, mat='plain wet=1 glow=0.7'), (0, 0.1912, z + 0.0036), (-0.15, 0, 0)), '#8fdcff', keep=0.4)
    for i in range(12): a = 2 * pi * i / 12; rivet((cos(a) * 0.0128, 0.1908 + sin(a) * 0.0128, z + 0.0042), (0, 0.15, 1), 0.0011, 'gold', '#f0cd7c', around=6)
    for s in (-1, 1):
        for k in range(2): add(sweep([(s * lerp(0.0135, 0.041, t), 0.1885 - k * 0.004 - (0.009 + k * 0.007) * sin(pi * t) + 0.003 * t, z + 0.0032 - 0.011 * t * t) for t in (0, 0.25, 0.5, 0.75, 1)], 0.0014, 0.0014, GOLD, kind='rope', steps=7, twist=0.9, angle=60), '#d9a441', keep=0.4)

# ---- craft materials ----
def cord(points, r, hex_='#cdb688', closed=False, steps=4, keep=None, fine=False, mat='linen'):
    """Rope laid from three strands."""
    return add(sweep(points, r, r, mat, kind='rope', steps=steps, closed=closed, twist=0.55, dens=1.5, angle=60, up=(0.1, 1, 0.2)), hex_, keep=keep, fine=fine)
@item
def herbs():
    rng = random.Random(11); greens = ['#4c7038', '#64874a', '#3f6236', '#587c44', '#7b9658']
    def leaf(base, d, l, w, hex_, droop=0.5):
        d = A(*d) / np.linalg.norm(d); side = np.cross(d, A(0, 1, 0)); side = side / (np.linalg.norm(side) or 1); up = np.cross(side, d); rows = []
        for t, k in ((0, 0.12), (0.18, 0.62), (0.42, 1.0), (0.7, 0.78), (0.9, 0.32), (1, 0.02)):
            c = A(*base) + d * l * t - A(0, 1, 0) * l * droop * t * t * 0.6; rows.append([c + side * w * k * x + up * w * k * z for x, z in ((-1, 0.35), (-0.5, 0.1), (0, -0.12), (0.5, 0.1), (1, 0.35), (0.5, 0.02), (0, -0.2), (-0.5, 0.02))])
        shade_ = rng.uniform(0.75, 1.2); add(skin(rows, 'cloth polish=0.4', wrap=True, angle=35, dens=2, col=lambda j, i: shade_ * (0.72 if i in (1, 2, 5, 6) and j < 4 else 1.05)), hex_, keep=0.3)
    for s in range(13):
        a = s * 2.4; o = 0.004 + 0.0011 * s; f = rng.uniform(0.026, 0.05) * (0.45 + s / 16); h = rng.uniform(0.135, 0.178); foot_ = A(cos(a + 2.6) * o * 1.6, 0.001 + rng.uniform(0, 0.006), sin(a + 2.6) * o * 1.6); tie = A(cos(a) * o * 0.62, 0.056, sin(a) * o * 0.62); tip = A(cos(a) * f, h, sin(a) * f)
        pts = [foot_, tie, lerp(tie, tip, 0.5) + A(0, 0.008, 0), tip]; add(sweep([tuple(p) for p in pts], [0.0021, 0.0018, 0.0015, 0.0007], None, 'straw', n=6, steps=4, dens=2), ['#6d7f42', '#7d8a4c', '#5f7440'][s % 3], keep=0.4)
        for k in range(5):
            t = 0.3 + k * 0.15; p = lerp(tie, tip, t) + A(0, 0.008 * math.sin(pi * t), 0); b = a + k * 2.5 + rng.uniform(-0.4, 0.4); leaf(p, (cos(b) * 0.8, 0.75, sin(b) * 0.8), rng.uniform(0.03, 0.044) * (1.1 - t * 0.4), rng.uniform(0.0068, 0.0098), greens[(s + k) % 5], rng.uniform(0.2, 0.7))
        if s % 2 == 0:  # lavender heads
            for k in range(9): b = k * 2.4; r = 0.0044 * (1 - k / 12); add(move(ball('p', (0.0026, 0.0032, 0.0026), detail=1, mat='cloth'), tuple(tip + A(cos(b) * r, k * 0.0021 - 0.002, sin(b) * r))), ['#9a7fc4', '#8266ae', '#b7a2d8'][k % 3], keep=0.4)
    for i in range(4): cord([(cos(a) * 0.0125, 0.05 + i * 0.0042 + 0.0006 * sin(a * 2 + i), sin(a) * 0.0125) for a in (2 * pi * k / 10 for k in range(10))], 0.0022, '#cdb688', closed=True, steps=2, keep=0.3)
    for s in (-1, 1): cord([(0, 0.0575, 0.0135), (s * 0.012, 0.0655, 0.018), (s * 0.021, 0.0625, 0.02), (s * 0.017, 0.054, 0.02), (s * 0.002, 0.0565, 0.0165)], 0.0014, '#cdb688', keep=0.35); cord([(0, 0.0565, 0.016), (s * 0.007, 0.043, 0.0205), (s * 0.0115, 0.03, 0.019)], 0.0014, '#cdb688', keep=0.35)
@item
def glass():
    # Three vials, blown by hand, in a pegged rack.
    for y, d, hexa in ((0.0075, 0.0525, '#7a4f2c'), (0.0635, 0.048, '#a87b4d')):
        o = add(slab('p', (0.136, 0.0105, d), at=(0, y, 0), mat='oak', bevel=0.0014, cuts=6, warp=0.0012, seed=int(y * 100)), hexa, keep=0.4); scale_uv(uv_box(o), 2)
    for s in (-1, 1):
        o = add(outline('p', [(-0.026, 0), (0.026, 0), (0.026, 0.055), (0.021, 0.071), (0.012, 0.0785), (-0.012, 0.0785), (-0.021, 0.071), (-0.026, 0.055)], 0.0105, mat='oak', bevel=0.0012), '#7a4f2c'); move(o, (s * 0.0735, 0, 0), (0, pi / 2, 0)); scale_uv(uv_box(o), 2)
        for y in (0.0075, 0.0635):
            for z in (-0.012, 0.012): add(turn([(0.0028, 0), (0.0026, 0.0012), (0.0002, 0.0016)], 'oak', 8, caps=False), '#c39a62', fine=True); move(PARTS[-1], (s * 0.0787, y, z), (0, 0, -s * pi / 2))
    for i in range(3):
        x = (i - 1) * 0.0445; h = [0, 0.004, -0.002][i]; t = [0.03, -0.02, 0.045][i]
        with Group((x, 0.0128, 0), (0, 0, t * 0.5)):
            add(turn([(0.0148, 0.0578), (0.0205, 0.0578), (0.0205, 0.0592), (0.0165, 0.0596), (0.0148, 0.059)], 'oak', 20, caps=False), '#5b3a22', fine=True); place([PARTS[-1]], (0, -0.0022, 0))
            prof = [(0.0004, 0.0), (0.006, 0.0002), (0.0115, 0.0025), (0.0148, 0.009), (0.0152, 0.02), (0.0149, 0.07), (0.0136, 0.0785 + h), (0.0112, 0.0835 + h), (0.0108, 0.0895 + h)]; o = turn(prof, 'glass', 24, caps=False, angle=60); add(tint(o, (0.62, 0.86, 0.85)), keep=0.4)
            # The thick foot, the drawn lip and the light that runs down the wall are solid, so the vial shows wherever clear glass does not.
            add(turn([(0.0004, 0.0016), (0.007, 0.0018), (0.0118, 0.004), (0.0138, 0.0095), (0.0105, 0.0068), (0.0004, 0.0058)], 'ceramic wet=1', 20), '#9cc4c2', keep=0.4); add(turn([(0.0102, 0.0885 + h), (0.0128, 0.0888 + h), (0.0144, 0.0908 + h), (0.0128, 0.093 + h), (0.0102, 0.0932 + h)], 'ceramic wet=1', 24, angle=70), '#bcdcd9', keep=0.4)
            for a, w, y0, y1 in ((1.05, 0.0011, 0.014, 0.07), (0.72, 0.0006, 0.022, 0.06), (2.3, 0.0007, 0.02, 0.066), (-1.2, 0.0009, 0.016, 0.068)): add(sweep([(cos(a) * 0.0153, lerp(y0, y1, q), sin(a) * 0.0153) for q in (0, 0.5, 1)], [w * 0.4, w, w * 0.4], 0.0003, 'ceramic wet=1 glow=0.12', n=6, steps=3, up=(cos(a), 0, sin(a))), '#e4f4f2', keep=0.6)
            add(turn([(0.0088, 0.085 + h), (0.0106, 0.0925 + h), (0.0114, 0.0995 + h), (0.0104, 0.1012 + h), (0.0003, 0.1016 + h)], 'crust', 16), '#a87c4e', keep=0.4); jitter(PARTS[-1], 0.0007, 120, i)
@item
def twine():
    c = A(0, 0.0475, 0); R = 0.046; o = add(move(ball('p', (0.0445, 0.0435, 0.0445), detail=3, mat='linen'), tuple(c)), '#7d6640', keep=0.2)
    rng = random.Random(2); tones = ['#cdb27a', '#c0a46c', '#d6be8a', '#b99c62']
    for b in range(8):
        axis = [A(0.15, 1, 0.1), A(1, 0.35, 0.2), A(0.2, 0.3, 1), A(0.8, -0.6, 0.3), A(-0.5, 0.75, 0.75), A(0.7, 0.2, -0.85), A(-0.9, 0.55, -0.1), A(0.25, 0.96, 0.35)][b]; axis /= np.linalg.norm(axis); u = np.cross(axis, A(0.3, 0.2, 0.9)); u /= np.linalg.norm(u); v = np.cross(axis, u); lift = b * 0.00055; n = 7 if b < 7 else 8; pts = []; per = 14
        for i in range(n * per):
            a = 2 * pi * i / per; d = (i / (n * per) - 0.5) * n * 0.0044; r = math.sqrt(R * R - d * d) + lift; pts.append(tuple(c + axis * d + (u * cos(a) + v * sin(a)) * r))
        pts = [(x, max(y, 0.0024), z) for x, y, z in pts]; o = add(sweep(pts, 0.0024, 0.0024, 'linen', n=6, steps=1, dens=2, angle=80, up=lambda q, c=c: A(*q) - c), tones[b % 4], keep=0.35); tint(o, lambda p, b=b: (0.88 + 0.25 * noise3(p[0] * 90, p[1] * 90, p[2] * 90, b),) * 3)
    cord([(0.043, 0.03, 0.017), (0.0535, 0.012, 0.026), (0.062, 0.0026, 0.036), (0.057, 0.0024, 0.058), (0.034, 0.0024, 0.066), (0.012, 0.0024, 0.06), (-0.006, 0.0024, 0.064), (-0.02, 0.0024, 0.077)], 0.0023, '#cdb27a', keep=0.35)
    for i in range(5): a = i * 1.25; add(sweep([(-0.02, 0.0024, 0.077), (-0.024 - 0.002 * cos(a), 0.0026 + 0.001 * sin(a), 0.0815 + 0.0014 * cos(a)), (-0.027 + 0.003 * cos(a), 0.0016 + 0.0009 * i, 0.0845 + 0.001 * sin(a))], [0.0011, 0.0008, 0.0003], None, 'linen', n=4, steps=2), '#d6be8a', fine=True)
@item
def oak():
    def plank(at, rot, w, h, l, hex_, seed):
        rng = random.Random(seed); lean_ = rng.uniform(-0.0016, 0.0016); rows = []; m = 14
        for j in range(m + 1):
            t = j / m; z = (t - 0.5) * l; ww = w / 2 * (1 + 0.025 * noise3(seed, t * 5, 0)); yy = 0.0014 * sin(pi * t * 1.3 + seed); xx = lean_ * sin(pi * t) * 1.5
            prof = [(-1, -0.8), (-0.93, -1), (-0.45, -1), (0, -0.98), (0.45, -1), (0.93, -1), (1, -0.8), (1, 0.8), (0.93, 1), (0.6, 0.97), (0.3, 1), (0, 0.96), (-0.3, 0.99), (-0.6, 0.97), (-0.93, 1), (-1, 0.8)]
            rows.append([(xx + x * ww, yy + y * h / 2 + 0.0005 * noise3(x * 5 + seed, y * 3, t * 9), z) for x, y in prof])
        o = add(move(skin(rows, 'oak', wrap=True, angle=30, dens=1.8), at, rot), hex_, keep=0.3)
        tint(o, lambda p: (0.82 + 0.45 * abs(noise3(p[0] * 90, p[1] * 50, p[2] * 7, seed)),) * 3)
        for s, ring in ((-1, rows[0]), (1, rows[-1])):  # end grain: rings round a heart that lies outside the board
            cx, cy = rng.uniform(-0.5, 0.5) * w, -h * rng.uniform(1.2, 2.2); g = [[(ring[0][0] + (x + 1) / 2 * (ring[7][0] - ring[0][0]) * 0.985 + 0.0003, lerp(-h * 0.485, h * 0.485, y) + np.mean([q[1] for q in ring]), ring[0][2] + s * 0.0004) for x in (lerp(-1, 1, k / 22) for k in range(23))] for y in (0, 0.25, 0.5, 0.75, 1)]
            o = add(skin(g, 'oak', angle=60), '#c69a62', whole=True); o.data.flip_normals() if o.data.polygons[0].normal.y * -s < 0 else None; tint(o, lambda p: (0.74 + 0.4 * (0.5 + 0.5 * sin(hypot(p[0] - cx, p[1] - cy) * 1050)),) * 3); place([o], at, rot)
        for k in range(2):  # a knot, a split
            x, z = rng.uniform(-0.3, 0.3) * w, rng.uniform(-0.38, 0.38) * l; add(move(turn([(0.0052, 0), (0.0046, 0.0006), (0.0024, 0.0007), (0.0003, 0.0002)], 'oak', 12, caps=False, flat=1.7, col=lambda j, i: (0.6, 1.0, 0.5)[j]), (0, 0, 0)), '#6e4a28', fine=True); place([PARTS[-1]], (x, h / 2 - 0.0002 + 0.0014 * sin(pi * (z / l + 0.5) * 1.3 + seed), z)); place([PARTS[-1]], at, rot)
    shades = ['#a5743f', '#94683a', '#b07f49', '#9c6d3b', '#ab7a45']
    for i in range(3): plank(((i - 1) * 0.0605, 0.0118, [0.002, -0.003, 0.001][i]), (0, (i - 1) * 0.012, 0), [0.057, 0.059, 0.056][i], [0.0205, 0.0215, 0.02][i], [0.226, 0.232, 0.222][i], shades[i], i + 1)
    for i in range(2): plank(((i - 0.5) * 0.0625, 0.0338, 0.005 - i * 0.004), (0, [0.03, -0.02][i], 0.006 * (i * 2 - 1)), [0.0585, 0.056][i], [0.0205, 0.021][i], [0.224, 0.23][i], shades[3 + i], i + 6)
    for s in (-1, 1):
        z = s * 0.062; cord([(-0.0915, 0.0035, z), (-0.0935, 0.0125, z + 0.001), (-0.0905, 0.0238, z), (-0.066, 0.0445, z - 0.001), (-0.05, 0.0472, z), (0, 0.0468, z + 0.0015), (0.05, 0.0472, z), (0.066, 0.0445, z + 0.001), (0.0895, 0.0238, z), (0.0925, 0.0125, z), (0.0905, 0.0035, z)], 0.0028, '#cdb688', keep=0.3)
        cord([(0.004, 0.0505, z), (0.012, 0.0535, z + 0.006), (0.0195, 0.0505, z + 0.011), (0.013, 0.0488, z + 0.012), (0.004, 0.051, z + 0.002), (-0.006, 0.0495, z - 0.007), (-0.014, 0.0482, z - 0.013)], 0.0024, '#cdb688', keep=0.3)
@item
def leather():
    # Hides folded in three, edges uneven as the beast was, with one rolled and tied on top.
    def hide(y, w, d, hex_, seed, th=0.0042):
        pts = [(-w / 2 + 0.006, y + th * 0.5), (0, y + th * 0.5), (w / 2 - 0.006, y + th * 0.55), (w / 2, y + th * 1.05), (w / 2 - 0.006, y + th * 1.55), (0, y + th * 1.6), (-w / 2 + 0.008, y + th * 1.6), (-w / 2 + 0.001, y + th * 2.1), (-w / 2 + 0.008, y + th * 2.6), (0, y + th * 2.62), (w * 0.34, y + th * 2.6), (w * 0.42, y + th * 2.55)]; line = curve(pts, 4); g = []
        for i, (x, yy) in enumerate(line): dd = d / 2 * (1 + 0.05 * noise3(i * 0.21, seed, 0) + 0.02 * noise3(i * 0.7, seed, 4)); g.append([(x + 0.0035 * noise3(k * 0.5, seed, 9) * (i > len(line) - 3), yy + 0.0011 * noise3(x * 30, k * 0.3, seed), lerp(-dd, dd, k / 8)) for k in range(9)])
        o = add(sheet(g, th * 0.62, 'hide polish=0.2', out=0, angle=65, dens=2), hex_, keep=0.3); tint(o, lambda p: (0.9 + 0.3 * noise3(p[0] * 22, p[1] * 60, p[2] * 22, seed),) * 3)
    hide(0.0004, 0.156, 0.128, '#5b3a24', 1); hide(0.0126, 0.15, 0.122, '#a8764a', 2); hide(0.0248, 0.152, 0.118, '#8a5a34', 3)
    cy, turns, m = 0.0685, 4.6, 104; g = []
    for i in range(m + 1):
        t = i / m; a = t * turns * 2 * pi - pi * 0.55; r = lerp(0.0085, 0.0292, t ** 0.92); g.append([(lerp(-1, 1, k / 8) * (0.073 + 0.0028 * noise3(a * 0.5, 0, 3) + 0.0012 * t), cy + sin(a) * r * 0.97 + 0.0007 * noise3(k * 0.8, a, 1), cos(a) * r) for k in range(9)])
    o = add(sheet(g, 0.0032, 'hide polish=0.2', angle=65, dens=2, out=0), '#a8764a', keep=0.25); tint(o, lambda p: (0.88 + 0.3 * noise3(p[0] * 20, p[1] * 40, p[2] * 40, 7) + (0.18 if abs(p[0]) > 0.071 else 0),) * 3)
    for s in (-1, 1):
        x = s * 0.039; add(sweep([(x, cy + 0.0308 * sin(a), 0.0308 * cos(a)) for a in (2 * pi * i / 14 for i in range(14))], 0.0048, 0.0013, LEATHER, kind='flat', steps=2, closed=True, up=lambda c: (0, c[1] - cy, c[2]), dens=2), '#4a3020', keep=0.4); a = 0.7; buckle((x, cy + sin(a) * 0.0325, cos(a) * 0.0325), (-a, 0, 0), 0.0135, 0.0125, '#c0903c', 0.0013)
def bar(hex_, mat, at, rot, seed, mark, l=0.168):
    """Cast in an open mould: sides that slope, a top that sank as it cooled."""
    rng = random.Random(seed); rows = []; prof = [(0.0325, 0.0, 1.0, 0), (0.0338, 0.0022, 1.0, 0), (0.0268, 0.0325, 0.93, 0), (0.0252, 0.0352, 0.915, 0), (0.0232, 0.0357, 0.9, 0), (0.0205, 0.0346, 0.87, 0), (0.012, 0.0336, 0.72, 0), (0.003, 0.0334, 0.3, 0)]; n = 40
    for w, y, k, _ in prof:
        ring = []
        X, Z = w, l / 2 * k; q = min(0.0045, X * 0.4, Z * 0.4)
        for sx, sz, a0 in ((1, 1, pi / 2), (1, -1, 0), (-1, -1, -pi / 2), (-1, 1, -pi)):
            arc = [(sx * (X - q) + q * cos(a0 - b), sz * (Z - q) + q * sin(a0 - b)) for b in (0, pi / 6, pi / 3, pi / 2)]; side = 6 if sx * sz > 0 else 3
            nx, nz = {(1, 1): (X, -Z + q), (1, -1): (-X + q, -Z), (-1, -1): (-X, Z - q), (-1, 1): (X - q, Z)}[(sx, sz)]
            ring += [(x, y, z) for x, z in arc] + [(lerp(arc[-1][0], nx, t / side), y, lerp(arc[-1][1], nz, t / side)) for t in range(1, side)]
        rows.append(ring)
    with Group(at, rot):
        o = add(skin(rows, mat, wrap=True, caps=True, angle=32, dens=1.4), hex_, keep=0.4); crease(o, 0.0011 if 'polish=0.9' not in mat else 0.0005, 70, seed); tint(o, lambda p: (0.86 + 0.32 * noise3(p[0] * 40, p[1] * 40, p[2] * 40, seed) + 0.16 * clamp((p[1] - 0.032) / 0.004),) * 3); shade(o, 40)
        mark()
def crown_mark(hex_, mat):
    """The smelter's stamp: a raised oval with a hammer in it."""
    o = add(skin([[(cos(a) * r, y, sin(a) * r * 1.75) for a in (-2 * pi * i / 24 for i in range(24))] for r, y in ((0.0132, 0.0325), (0.0128, 0.0352), (0.0118, 0.0354), (0.0112, 0.0342), (0.0004, 0.0341))], mat, wrap=True, angle=35), hex_, keep=0.4); tint(o, (0.72, 0.72, 0.72))
    add(sweep([(0, 0.0344, -0.0125), (0, 0.0344, 0.0135)], 0.0013, 0.0009, mat, kind='box', steps=1, up=(0, 1, 0)), hex_, fine=True); add(sweep([(-0.0062, 0.0346, -0.0095), (0.0062, 0.0346, -0.0095)], 0.0036, 0.0012, mat, kind='box', steps=1, up=(0, 1, 0)), hex_, fine=True)
@item
def iron():
    for i, (at, turn_) in enumerate([((-0.0385, 0.0002, 0), 0.0), ((0.0385, 0.0002, 0.004), -0.03), ((0.0015, 0.0361, 0.001), 0.12)]): bar(['#6d767d', '#666e75', '#747d84'][i], 'steel', at, (0, turn_, 0), i + 1, lambda: crown_mark('#5d666d', 'steel'))
@item
def steel():
    for i, (at, turn_) in enumerate([((-0.0385, 0.0002, 0), 0.02), ((0.0385, 0.0002, 0.003), 0.0), ((0.0, 0.0361, 0.002), -0.13)]): bar(['#c3ccd3', '#b8c2ca', '#ccd4da'][i], 'steel polish=0.9', at, (0, turn_, 0), i + 11, lambda: crown_mark('#9fb0bd', 'steel polish=0.6'))
    for s in (-1, 1): add(sweep([(x, 0.0009 + (0.0008 if abs(x) < 0.07 else 0), s * 0.051) for x in (-0.0765, -0.0715, 0, 0.0715, 0.0765)], 0.0062, 0.0009, 'linen polish=0.3', kind='flat', steps=2, up=(0, 1, 0)), '#4f7397')
    # Two blue bands hold the stack, as the better metal is sold.
    for z in (-0.047, 0.05): add(sweep([(x, y, z) for x, y in ((-0.0755, 0.0008), (-0.071, 0.017), (-0.067, 0.0345), (-0.049, 0.054), (-0.03, 0.0726), (0, 0.0735), (0.03, 0.0726), (0.049, 0.054), (0.067, 0.0345), (0.071, 0.017), (0.0755, 0.0008))], 0.0048, 0.0008, 'linen polish=0.3', kind='flat', steps=2, up=lambda c: (c[0], c[1] - 0.02, 0), dens=2), '#4f7397', keep=0.4)
@item
def coal():
    # A round basket of split willow, heaped.
    n = 64; prof = [(0.056, 0.003), (0.063, 0.007), (0.0665, 0.0115), (0.069, 0.016), (0.071, 0.0205), (0.0725, 0.025), (0.0735, 0.0295), (0.0738, 0.034)]
    for j, (r, y) in enumerate(prof): add(sweep([(cos(a) * (r + 0.0019 * (1 if (i + j) % 2 else -1)), y + 0.0003 * sin(i), sin(a) * (r + 0.0019 * (1 if (i + j) % 2 else -1))) for i, a in ((i, 2 * pi * i / 28) for i in range(28))], 0.0019, 0.0028, 'straw', n=6, steps=1, closed=True, up=(0, 1, 0), dens=2), ['#8d7a55', '#7d6a48', '#97845c'][j % 3], keep=0.35)
    for i in range(28): a = 2 * pi * i / 28; add(sweep([(cos(a) * (r - 0.0004), y, sin(a) * (r - 0.0004)) for r, y in ((0.054, 0.001), (0.0668, 0.0115), (0.0725, 0.025), (0.0738, 0.0385))], 0.0021, 0.0016, 'straw', n=5, steps=2, up=(cos(a), 0, sin(a)), dens=2), '#6d5c3e', fine=True)
    for q in range(2): add(sweep([(cos(a) * (0.0738 + 0.0018 * cos(i * 1.57 + q * pi)), 0.0392 + 0.0016 * sin(i * 1.57 + q * pi), sin(a) * (0.0738 + 0.0018 * cos(i * 1.57 + q * pi))) for i, a in ((i, 2 * pi * i / 56) for i in range(56))], 0.0024, 0.0024, 'straw', n=6, steps=1, closed=True, up=(0, 1, 0), dens=2), '#97845c', keep=0.35)
    add(turn([(0.0005, 0.0012), (0.058, 0.0012), (0.067, 0.014), (0.07, 0.029), (0.0005, 0.031)], 'dirt', 24), '#17171a', keep=0.5)
    rng = random.Random(5); places = [(0, 0.054, 0, 0.029)] + [(cos(k * 1.256 + 0.3) * 0.034, 0.045, sin(k * 1.256 + 0.3) * 0.034, 0.0235) for k in range(5)] + [(cos(k * 0.698) * 0.0535, 0.037, sin(k * 0.698) * 0.0535, 0.0155) for k in range(9)] + [(0.013, 0.076, 0.006, 0.0195), (-0.017, 0.072, -0.008, 0.0185), (0.004, 0.07, -0.02, 0.017), (-0.008, 0.069, 0.021, 0.0165)]
    for k, (x, y, z, r) in enumerate(places):
        o = lump(r, k + 40, 'ceramic wet=0.55', n=20 if r > 0.018 else 15, cut=0.05, dens=3); fr = random.Random(k); tone_ = [fr.uniform(0.6, 1.9) for _ in range(400)]; me = o.data; _mul(o, np.array([tone_[p.index % 400] if p.area > 1e-5 else 1.6 for p in me.polygons for _ in p.loop_indices], np.float32)); add(move(o, (x, y, z), (k * 1.3, k * 2.1, k * 0.7)), '#1d1e22' if k % 3 else '#24262c', keep=0.5)
    for k in range(3): x, z = [(0.0685, 0.05), (-0.071, 0.032), (0.058, 0.0595)][k]; add(move(lump([0.0068, 0.0052, 0.0042][k], k + 70, 'ceramic wet=0.55', n=10), (x, [0.0052, 0.004, 0.0033][k], z)), '#1d1e22', fine=True)
@item
def silk():
    def bolt(at, rot, hex_, seed, loose=False, l=0.146):
        with Group(at, rot):
            o = add(turn([(0.0072, -0.0895), (0.0092, -0.0885), (0.0094, -0.082), (0.0085, -0.08), (0.0085, 0.08), (0.0094, 0.082), (0.0092, 0.0885), (0.0072, 0.0895)], 'oak', 16), '#b78a55', keep=0.4); move(o, (0, 0, 0), (pi / 2, 0, 0))
            turns, m, g = 5.2, 126, []
            for i in range(m + 1):
                t = i / m; a = t * turns * 2 * pi + seed; r = lerp(0.0096, 0.0302, t); g.append([(cos(a) * r * (1 + 0.012 * sin(a * 2 + seed)), sin(a) * r, lerp(-1, 1, k / 4) * (l / 2 + 0.0014 * noise3(a * 0.4, seed, 0) + 0.0008 * noise3(a * 2, seed, 5))) for k in range(5)])
            o = add(sheet(g, 0.0021, SILK, out=0, angle=70, dens=1.6), hex_, keep=0.18)
            tint(o, lambda p: (0.9 + 0.22 * noise3(p[0] * 30, p[1] * 30, p[2] * 9, seed) + (0.45 if abs(p[2]) > l / 2 - 0.003 else 0),) * 3)
            for s in (-1, 1):  # selvedge in gold thread, woven flowers between
                q = [(cos(a) * 0.0316, sin(a) * 0.0313, s * (l / 2 - 0.0085)) for a in (2 * pi * i / 24 for i in range(24))]; add(sweep(q, 0.0014, 0.0004, 'gold', kind='flat', steps=1, closed=True, up=lambda c: (c[0], c[1], 0)), '#d8b45e', keep=0.4)
            P, F = [], []
            for k in range(30):
                a = k * 2.4 + seed; z = (k / 29 - 0.5) * (l - 0.034); n_ = A(cos(a), sin(a), 0); c = n_ * 0.0327 + A(0, 0, z); tang = A(-sin(a), cos(a), 0)
                for b in range(5):
                    ang = b * 0.4 * pi + k; d, e = tang * cos(ang) + A(0, 0, sin(ang)), tang * -sin(ang) + A(0, 0, cos(ang)); q = len(P); P += [tuple(c + d * 0.0006), tuple(c + d * 0.0026 - e * 0.0012 + n_ * 0.0003), tuple(c + d * 0.005), tuple(c + d * 0.0026 + e * 0.0012 + n_ * 0.0003)]; F.append((q, q + 1, q + 2, q + 3))
            add(from_mesh('p', P, F, 'gold'), '#e6cf92', fine=True)
    bolt((-0.0415, 0.0312, 0.002), (0, 0.02, 0), '#8f3f73', 1); bolt((0.0415, 0.0312, -0.002), (0, -0.03, 0), '#3b6394', 2.6); bolt((0, 0.0815, 0.001), (0, 0.05, 0), '#cba450', 4.2)
    # The top bolt runs loose and falls over the blue one in folds.
    g = []; path = [(0.021, 0.1045), (0.0325, 0.0925), (0.0405, 0.074), (0.0585, 0.0655), (0.0705, 0.054), (0.0755, 0.036), (0.0775, 0.017), (0.0835, 0.0045)]; line = curve(path, 4)
    for i, (x, y) in enumerate(line): t = i / (len(line) - 1); f = ease((t - 0.25) / 0.6); g.append([(x + f * 0.0034 * sin(k * 1.15 + 0.4) + 0.0016 * f, y + 0.001 * f * cos(k * 1.15) + 0.004 * t * t * (k / 24 - 0.5), lerp(-0.0655, 0.0655, k / 24) * (1 - 0.1 * f) + 0.003 * f * sin(k * 0.5) + 0.004) for k in range(25)])
    o = add(sheet(g, 0.0013, SILK, out=0, angle=80, dens=1.6), '#cba450', keep=0.25); tint(o, lambda p: (1.0 + 0.3 * sin((p[2] + 0.0655) / 0.131 * 24 * 1.15 + 0.4) * clamp((0.085 - p[1]) / 0.03),) * 3)
    e = [tuple(p) for p in g[-2]]; add(sweep(e, 0.0011, 0.0011, 'gold', n=5, steps=1), '#d8b45e', fine=True)
@item
def moonstone():
    def crystal(at, rot, r, h, seed, top='#b4c6f2', low='#29479c'):
        rng = random.Random(seed); rad = [r * rng.uniform(0.82, 1.14) for _ in range(6)]; tipx, tipz = rng.uniform(-0.3, 0.3) * r, rng.uniform(-0.3, 0.3) * r; sh = [h * rng.uniform(0.68, 0.82) for _ in range(6)]; ang = [-2 * pi * (i + rng.uniform(-0.12, 0.12)) / 6 for i in range(6)]; rows = []
        for t in (0, 0.25, 0.5, 0.75, 1): rows.append([(cos(a) * q * lerp(0.86, 1, min(1, t * 2)) * lerp(1, 0.9, t), s * t, sin(a) * q * lerp(0.86, 1, min(1, t * 2)) * lerp(1, 0.9, t)) for a, q, s in zip(ang, rad, sh)])
        for f in (0.5, 0.93): rows.append([(lerp(p[0], tipx, f), lerp(p[1], h, f), lerp(p[2], tipz, f)) for p in rows[4]])
        rows.append([(tipx + 0.0004 * cos(a), h * 0.995, tipz + 0.0004 * sin(a)) for a in ang]); lo, hi = np.array(linear(low)), np.array(linear(top)); fv = [rng.uniform(0.72, 1.2) for _ in range(6)]
        o = skin(rows, 'plain wet=0.85 glow=0.14', wrap=True, caps=True, angle=6); bevel(o, r * 0.045, 1, 20); shade(o, 9); mean = np.array(json.load(open(os.path.join(MATS, 'plain.json')))['mean'])
        def hue(p):
            t = clamp(p[1] / h); k = fv[int(((-math.atan2(p[2], p[0]) / (2 * pi)) % 1) * 6) % 6]; veil = 1 + 0.35 * max(0, noise3(p[0] * 60, p[1] * 90, p[2] * 60, seed)); return tuple((lo + (hi - lo) * t ** 0.8) / mean * k * veil)
        tint(o, hue); add(move(o, at, rot), keep=0.6); return o
    for k, (x, z, h, r, tx, tz) in enumerate([(0, 0, 0.119, 0.0205, 0.03, 0.02), (0.03, 0.008, 0.084, 0.0158, 0.12, -0.5), (-0.029, 0.009, 0.09, 0.0165, 0.1, 0.42), (0.009, 0.029, 0.062, 0.0128, 0.6, -0.12), (-0.013, -0.027, 0.075, 0.014, -0.5, 0.2), (0.027, -0.022, 0.056, 0.0108, -0.5, -0.45), (-0.029, 0.031, 0.036, 0.0078, 0.62, 0.62), (0.036, 0.029, 0.034, 0.007, 0.65, -0.65), (-0.045, -0.012, 0.038, 0.0082, -0.2, 0.85), (0.013, 0.041, 0.027, 0.0058, 0.95, -0.2)]): crystal((x, 0.0165, z), (tx, 0, tz), r, h, k + 3)
    def bed(p): x, y, z = p; return (x, max(0.0003, 0.013 + y * 0.72 + 0.004 * noise3(x * 45, y * 45, z * 45, 3)), z)
    o = ball('p', (0.056, 0.026, 0.051), detail=4, mat='rock'); jitter(o, 0.015, 34, 6, 4, True); sculpt(o, bed); modify(o, 'DECIMATE', ratio=0.3); shade(o, 28); uv_box(o); scale_uv(o, 3); add(o, '#5a5f69', keep=0.4); low_dirt(o, 0, 0.03, 0.6)
    rng = random.Random(8)
    for k in range(30): a = rng.random() * 2 * pi; r = rng.uniform(0.022, 0.049); s = rng.uniform(0.0022, 0.0042); y = 0.0165 + 0.0155 * math.sqrt(max(0, 1 - (r / 0.055) ** 2)); add(move(turn([(s * 0.8, -0.002), (s, s * 1.4), (0.0002, s * 2.6)], 'plain wet=1 glow=0.12', 6, angle=5, col=lambda j, i, k=k: 0.7 + 0.12 * ((i * 5 + k) % 5)), (cos(a) * r, y, sin(a) * r), (sin(a) * r * 14, 0, -cos(a) * r * 14)), ['#8fa8e0', '#b9caf4', '#6f8bd0'][k % 3], fine=True)

# ---- jewellery ----
@item
def silver_ring():
    # An open box of tooled leather with a velvet cushion.
    wine = '#5f2230'
    def tray(w, d, y0, y1, r=0.007, dome=0.0):
        def ring(k, y, inset=0.0): return [(math.copysign(max(0, abs(x)), x), y, z) for x, z in ((sx * (w / 2 - inset - r) + r * cos(a), sz * (d / 2 - inset - r) + r * sin(a)) for sx, sz, a0 in ((1, 1, 0), (-1, 1, pi / 2), (-1, -1, pi), (1, -1, 1.5 * pi)) for a in (a0 + pi / 2 * i / 5 for i in range(6)))]
        return ring
    R = tray(0.1, 0.085, 0, 0.036)
    add(skin([R(0, 0.0004, 0.0022), R(0, 0.0004, 0.0008), R(0, 0.0022, 0), R(0, 0.0345, 0), R(0, 0.036, 0.0008), R(0, 0.036, 0.0052), R(0, 0.028, 0.006)], LEATHER, wrap=True, caps=True, dens=2.2, angle=35), wine)
    for y in (0.0055, 0.0325): add(sweep(R(0, y, -0.0002), 0.0007, 0.0007, GOLD, n=6, steps=1, closed=True, up=(0, 1, 0)), '#d9a441', keep=0.4)
    q = R(0, 0.0355, -0.0004); add(sweep(q, 0.0019, 0.0013, GOLD, kind='box', steps=1, closed=True, up=(0, 1, 0)), '#d09a3e', keep=0.4)
    g = []
    for j in range(17):
        z = lerp(-0.0365, 0.0365, j / 16); row = []
        for i in range(21): x = lerp(-0.044, 0.044, i / 20); e = min(1, (1 - abs(x) / 0.044) * 5) * min(1, (1 - abs(z) / 0.0365) * 4); row.append((x, 0.0345 + 0.0078 * math.sqrt(max(0, e)) - 0.0052 * math.exp(-((z - 0.004) / 0.0055) ** 2) * math.exp(-(x / 0.034) ** 6) + 0.0005 * noise3(x * 60, z * 60, 0), z))
        g.append(row)
    o = add(skin(g, 'velvet', dens=2, angle=80), '#d8cbb0', keep=0.35); tint(o, lambda p: (lerp(0.55, 1.05, clamp((p[1] - 0.034) / 0.008)),) * 3)
    with Group((0, 0.0375, -0.0405), (-0.32, 0, 0)):
        with Group((0, 0.0425, -0.0115), (pi / 2, 0, 0)):
            add(skin([R(0, -0.0118, 0.012), R(0, -0.0112, 0.006), R(0, -0.0085, 0.0014), R(0, -0.005, 0), R(0, 0.0085, 0), R(0, 0.0096, 0.0008), R(0, 0.0096, 0.0048), R(0, 0.002, 0.0056)], LEATHER, wrap=True, caps=True, dens=2.2, angle=35), wine); add(sweep(R(0, 0.0088, -0.0004), 0.0016, 0.0012, GOLD, kind='box', steps=1, closed=True, up=(0, 1, 0)), '#d09a3e', keep=0.4)
            g = [[(x, 0.004 + 0.0035 * math.sqrt(max(0, min(1, (1 - abs(x) / 0.0445) * 5) * min(1, (1 - abs(z) / 0.037) * 5))) - 0.0014 * max(0, cos(x * 210) * cos(z * 210)) , z) for x in (lerp(-0.0445, 0.0445, i / 24) for i in range(25))] for z in (lerp(-0.037, 0.037, j / 20) for j in range(21))]
            add(skin(g, SILK, dens=1.8, angle=80), '#ddd0b4', keep=0.3)
            for i in range(3):
                for j in range(3): rivet(((i - 1) * 0.0299, 0.0062, (j - 1) * 0.0299 * 0.75), (0, 1, 0), 0.0012, 'gold', '#d9a441', around=6)
    for s in (-1, 1): add(sweep([(s * 0.03 - 0.006, 0.0375, -0.0445), (s * 0.03 + 0.006, 0.0375, -0.0445)], 0.0025, 0.0025, GOLD, n=10, steps=1), '#c9943a')
    add(outline('p', [(-0.006, 0.0375), (0.006, 0.0375), (0.0052, 0.03), (0, 0.0255), (-0.0052, 0.03)], 0.0022, at=(0, 0, 0.0445), mat=GOLD, bevel=0.0006), '#d9a441'); rivet((0, 0.0325, 0.0456), (0, 0, 1), 0.0021, 'gold', '#f0cd7c')
    # The ring: a band that swells towards the stone, two shoulders of small stones, and six claws.
    with Group((0, 0.0665, 0.004), (0, 0.25, 0)):
        S = 'silver polish=0.9'; g = []
        for i in range(56):
            a = -pi / 2 + 2 * pi * i / 56; up_ = clamp((sin(a) + 0.2) / 1.2); w = lerp(0.0034, 0.0052, up_ ** 2); t = lerp(0.0021, 0.0028, up_ ** 2); g.append([(cos(a) * (0.0262 + x * t), sin(a) * (0.0262 + x * t), z * w) for x, z in ((-0.6, -0.8), (-1, 0), (-0.6, 0.8), (0.1, 1), (0.8, 0.62), (1, 0), (0.8, -0.62), (0.1, -1))])
        g.append(g[0]); add(skin(g, S, wrap=True, angle=50), '#d3dae0', keep=0.5)
        for s in (-1, 1):
            for k in range(3): a = pi / 2 - s * (0.36 + k * 0.17); gem((cos(a) * 0.0288, sin(a) * 0.0288, 0), 0.0024 - k * 0.0003, 'plain wet=1 glow=0.35', '#d5ecff', (cos(a), sin(a), 0), fine=k > 0)
        add(turn([(0.0035, 0.0262), (0.0048, 0.029), (0.0085, 0.0345), (0.0098, 0.0355), (0.0092, 0.0362), (0.006, 0.0335)], S, 24), '#d3dae0', keep=0.5)
        gem((0, 0.0392, 0), 0.0118, 'plain wet=1 glow=0.45', '#6fb8ee', (0, 1, 0), cut=12)
        for k in range(6): a = k * pi / 3 + 0.26; add(sweep([(cos(a) * 0.0075, 0.031, sin(a) * 0.0075), (cos(a) * 0.0114, 0.0372, sin(a) * 0.0114), (cos(a) * 0.012, 0.0408, sin(a) * 0.012), (cos(a) * 0.0098, 0.0432, sin(a) * 0.0098)], [0.0012, 0.0011, 0.0011, 0.0009], None, S, n=6, steps=2), '#dfe5ea', keep=0.6)

MOST = dict(wardcloak=12000, plate=12000, chainmail=11000, runeblade=9000, silk=11000, steel_helm=10000, leather_vest=9500, boots=9000, cap=8000, jade_mask=12000, crown_shard=12000)
@item
def jade_mask():
    # Carved from one stone, inlaid with gold, crowned with plumes of gold and coral.
    with Group((0, 0.002, 0), (-0.17, 0, 0)):
        J = 'ceramic wet=0.85'; bump = lambda x, y, cx, cy, sx, sy: math.exp(-((x - cx) / sx) ** 2 - ((y - cy) / sy) ** 2)
        wide = [(0.004, 0.012), (0.012, 0.024), (0.03, 0.039), (0.055, 0.052), (0.08, 0.061), (0.105, 0.0665), (0.13, 0.0675), (0.155, 0.061), (0.175, 0.047), (0.187, 0.031), (0.192, 0.017)]
        def eye(x, y): X = abs(x) - 0.029; return hypot(X / 0.0185, (y - 0.1165 - X * 0.22) / (0.0088 * math.sqrt(max(0.05, 1 - (X / 0.021) ** 2))))
        mouth = lambda x, y: hypot(x / 0.0225, (y - 0.0625 - x * x * 9) / 0.0052)
        hole = lambda x, y: max(1 - ease((eye(x, y) - 0.72) / 0.35), 1 - ease((mouth(x, y) - 0.65) / 0.45))
        def face(x, y):
            a = abs(x); u = clamp(a / along(wide, y)); t = (y - 0.098) / 0.096; z = 0.034 * math.sqrt(max(0, 1 - u ** 2.3)) * max(0, 1 - t * t) ** 0.3
            nose = ease((0.142 - y) / 0.05) * ease((y - 0.0815) / 0.008); z += 0.0155 * nose * math.exp(-(x / (0.0062 + 0.0045 * ease((0.108 - y) / 0.02))) ** 2) + 0.0035 * bump(a, y, 0.0105, 0.0895, 0.0042, 0.005)
            z += 0.0058 * math.exp(-((y - 0.1385 + (a - 0.027) ** 2 * 7) / 0.0058) ** 2) * ease((0.06 - a) / 0.02) * ease((a - 0.002) / 0.008) - 0.0062 * bump(a, y, 0.029, 0.119, 0.021, 0.0135) + 0.0065 * bump(a, y, 0.038, 0.091, 0.016, 0.014)
            z += 0.0062 * bump(x, y, 0, 0.0715 + x * x * 4, 0.021, 0.0042) + 0.0068 * bump(x, y, 0, 0.0538 + x * x * 12, 0.018, 0.0046) + 0.0058 * bump(x, y, 0, 0.026, 0.017, 0.012)
            return z - 0.0125 * hole(x, y)
        nx, ny = 46, 58; g = [[(u * along(wide, y), y, face(u * along(wide, y), y)) for u in (sin(lerp(-1, 1, i / nx) * pi / 2 * 0.99) * 0.35 + lerp(-1, 1, i / nx) * 0.65 for i in range(nx + 1))] for y in (lerp(0.005, 0.191, j / ny) for j in range(ny + 1))]
        o = add(skin(g, J, angle=80, dens=1.5), '#4f9f78', whole=True)
        if sum(f.normal.y for f in o.data.polygons) > 0: o.data.flip_normals()
        tint(o, lambda p: tuple(k * lerp(1, 0.03, hole(p[0], p[1]) if p[2] > 0.004 else 0) for k in (lambda v: (0.8 + 0.7 * v, 0.88 + 0.3 * v, 0.84 + 0.42 * v))(abs(noise3(p[0] * 24 + p[1] * 9, p[1] * 17, p[2] * 24, 2)) * 1.4)))
        edge = [*g[0], *[r[-1] for r in g[1:]], *g[-1][-2::-1], *[r[0] for r in g[-2:0:-1]]]; back = add(skin([[(x * 0.97, lerp(0.098, y, 0.985), -0.0135) for x, y, z in edge], [(x, y, -0.0105) for x, y, z in edge], [(x, y, z) for x, y, z in edge]], J, wrap=True, caps=False, dens=1.5), '#3f8263', keep=0.3)
        inner = add(skin([[(x * f, lerp(0.098, y, f), -0.0135 + d) for x, y, z in edge] for f, d in ((0.97, 0), (0.6, 0.006), (0.02, 0.008))], J, wrap=True, dens=1.5), '#2c5f48', keep=0.25)
        if sum(f.normal.y * f.area for f in inner.data.polygons) < 0: inner.data.flip_normals()
        on = lambda x, y, d=0.0006: (x, y, face(x, y) + d)
        for s in (-1, 1):
            add(sweep([on(s * x, y) for x, y in ((0.0065, 0.1365), (0.018, 0.1425), (0.032, 0.1435), (0.046, 0.139), (0.056, 0.13))], [0.0012, 0.0021, 0.0022, 0.0019, 0.0007], 0.0016, GOLD, n=6, steps=4), '#d9a441', keep=0.5)
            add(sweep([on(s * x, y) for x, y in ((0.021, 0.0995), (0.034, 0.0985), (0.0455, 0.091), (0.046, 0.079), (0.037, 0.0735), (0.0305, 0.0795), (0.0345, 0.087), (0.039, 0.0845))], [0.0006, 0.0014, 0.0015, 0.0014, 0.0013, 0.0012, 0.001, 0.0008], 0.0011, GOLD, n=6, steps=4), '#d9a441', keep=0.5)
            for k in range(3): rivet(on(s * (0.0095 + k * 0.0062), 0.0405 - k * -0.0026 + 0.001 * k * k, 0), (s * 0.3, -0.3, 1), 0.0017, 'gold', '#e0b050')
            # Ear spools with gold rings through them.
            add(towards(turn([(0.0125, 0), (0.0132, 0.003), (0.0122, 0.0065), (0.0085, 0.0072), (0.0078, 0.0045), (0.0004, 0.0042)], J, 20, caps=False), (s * 0.0655, 0.103, -0.004), (s * 0.55, 0, 1)), '#3f9670', keep=0.4); rivet((s * 0.0675, 0.103, 0.0002), (s * 0.55, 0, 1), 0.0034, 'gold', '#d9a441')
            add(move(turn([(0.0112 + 0.0021 * cos(b), 0.0021 * sin(b)) for b in (2 * pi * k / 7 for k in range(8))], GOLD, 20, caps=False, angle=90), (s * 0.0695, 0.0805, 0.0015), (pi / 2 - 0.1, 0, s * 0.35)), '#d9a441', keep=0.4)
        add(sweep([on(x, 0.0705 + x * x * 5, 0.0002) for x in (-0.021, -0.01, 0, 0.01, 0.021)], [0.0003, 0.001, 0.0013, 0.001, 0.0003], 0.0008, GOLD, n=5, steps=3), '#d9a441', fine=True)
        add(sweep([on(x, 0.1625 - x * x * 2.2, 0.0005) for x in (-0.052, -0.03, 0, 0.03, 0.052)], 0.0042, 0.0019, GOLD, kind='box', steps=5, up=(0, 0.25, 1)), '#d09a3e', keep=0.5)
        for k in range(9): x = (k - 4) * 0.0112; (gem if k % 2 == 0 and k != 4 else lambda *a, **q: None)(on(x, 0.1625 - x * x * 2.2, 0.0026), 0.0027, 'plain wet=1 glow=0.1', '#b0394a', (x * 8, 0.2, 1), fine=True)
        add(towards(turn([(0.0108, 0), (0.011, 0.002), (0.0092, 0.0038), (0.0084, 0.0022)], GOLD, 20, caps=False), on(0, 0.1622, 0.001), (0, 0.25, 1)), '#e0b050'); gem(on(0, 0.163, 0.0045), 0.0082, 'plain wet=1 glow=0.3', '#e2584c', (0, 0.25, 1))
        for k in range(7):
            a = (k - 3) * 0.27; l = 0.036 - abs(k - 3) * 0.0036; d = A(sin(a), cos(a), 0); b = A(sin(a) * 0.052, 0.112 + cos(a) * 0.0665, 0.001 - 0.002 * (k % 2)); gold_ = k % 2 == 1
            add(sweep([tuple(b + d * l * t + A(0, 0, -0.004 * t * t)) for t in (0, 0.3, 0.7, 1)], [0.0058, 0.0084, 0.0078, 0.0012], [0.0022, 0.0019, 0.0014, 0.0006], GOLD if gold_ else 'plain wet=0.7', kind='flat', steps=4), '#d9a441' if gold_ else '#a83340', keep=0.45)
            add(sweep([tuple(b + d * l * t + A(0, 0, 0.0021 - 0.0044 * t * t)) for t in (0.05, 0.5, 0.9)], [0.0009, 0.0008, 0.0003], 0.0007, GOLD, n=5, steps=3), '#f0cd7c' if gold_ else '#d9a441', fine=True)
@item
def crown_shard():
    # Half a crown, torn at both ends, on its cushion.
    def pillow(a, b, k=1.0):
        c, s = cos(a), sin(a); q = 0.42; pinch = 1 - 0.07 * (1 - abs(sin(2 * a))) ; x = math.copysign(abs(c) ** q, c) * 0.081 * pinch; z = math.copysign(abs(s) ** q, s) * 0.061 * pinch; r = cos(b) ** 0.45; h = 0.0175 * math.copysign(abs(sin(b)) ** 0.85, b)
        dent = 0.0045 * math.exp(-((hypot(x * r, (z * r + 0.012) * 1.1) - 0.05) / 0.016) ** 2) if b > 0 else 0; return (x * r, 0.0182 + h * (1.12 if b > 0 else 1) - dent + 0.0009 * sin(a * 7 + 1) * cos(b) , z * r)
    o = add(skin([[pillow(-2 * pi * i / 48, lerp(-1.5, 1.5, j / 16)) for i in range(48)] for j in range(17)], 'velvet polish=0.4', wrap=True, caps=True, angle=80, dens=1.6), '#5a2148', keep=0.3); tint(o, lambda p: (lerp(0.7, 1.12, ease(p[1] / 0.036)) + 0.25 * noise3(p[0] * 26, p[1] * 26, p[2] * 26, 4),) * 3)
    seam = [pillow(-2 * pi * i / 48, 0.0) for i in range(48)]; add(sweep([(x * 1.004, y, z * 1.004) for x, y, z in seam], 0.002, 0.002, 'gold', kind='rope', steps=1, closed=True, twist=0.8, angle=60, up=(0, 1, 0)), '#c9943a', keep=0.35)
    for sx in (-1, 1):
        for sz in (-1, 1):
            at = A(sx * 0.0785, 0.0165, sz * 0.0605); add(ball('p', (0.0052, 0.0052, 0.0052), tuple(at), detail=2, mat='gold'), '#d9a441', keep=0.4); d = A(sx * 0.5, -1, sz * 0.4) / 1.19
            for k in range(6): a = k * 1.047; f = A(cos(a), 0, sin(a)) * 0.003; add(sweep([tuple(at + d * 0.003 + f * 0.4), tuple(at + d * 0.008 + f), tuple(at + d * 0.0125 + f * 1.15)], [0.0009, 0.0012, 0.0006], None, 'linen polish=0.6', n=5, steps=2), '#c9943a', fine=True)
    with Group((0, 0.0335, -0.022), (0.1, 0, 0.07)):
        torn = lambda y, s: s * (1.9 + 0.055 * sin(y * 900 + s) + 0.05 * sin(y * 2300 + 2 * s) - 0.05 * (s > 0) * (y > 0.014)); R = 0.0625; at = lambda a, y, o=0.0: (sin(a) * (R + o), y, cos(a) * (R + o)); G = 'gold polish=0.3'
        ys = [0.0, 0.0035, 0.007, 0.0105, 0.014, 0.0175, 0.021, 0.0245, 0.028]; o = add(sheet([[at(lerp(torn(y, -1), torn(y, 1), i / 56), y, 0.0004 * noise3(i * 0.3, y * 200, 1)) for i in range(57)] for y in ys], 0.0022, G, angle=50, dens=1.5), '#d9a441', keep=0.4); tint(o, lambda p: (0.86 + 0.3 * noise3(p[0] * 40, p[1] * 40, p[2] * 40, 9) - 0.18 * ease((abs(math.atan2(p[0], p[2])) - 1.72) / 0.15),) * 3)
        for y in (0.0018, 0.0262): add(sweep([at(lerp(-1.86, 1.86, i / 40), y, 0.001) for i in range(41)], 0.0021, 0.0021, G, kind='rope', steps=2, twist=0.9, angle=60, up=(0, 1, 0)), '#e8c06a', keep=0.35)
        tall = {0: 0.064, 1: 0.036, 2: 0.05}
        for k in range(-2, 3):
            a = k * 0.78; h = tall[abs(k)]; b = 0.0275
            leaf = [(-0.0165, 0), (-0.012, 0.004), (-0.0068, h * 0.3), (-0.0062, h * 0.46), (-0.0125, h * 0.52), (-0.0142, h * 0.63), (-0.0095, h * 0.69), (-0.0056, h * 0.62), (-0.0062, h * 0.8), (0, h)]; pts = [(x, y) for x, y in leaf] + [(-x, y) for x, y in leaf[-2::-1]]
            o = outline('p', pts, 0.0034, mat=G, bevel=0.0009); sculpt(o, lambda p: (p[0], p[1], p[2] - p[0] ** 2 * 7)); add(move(o, at(a, b), (0, a, 0)), '#d9a441')
            P = lambda x, y, z=0.0024: tuple(A(*at(a, b + y)) + A(cos(a), 0, -sin(a)) * x + A(sin(a), 0, cos(a)) * z)
            add(sweep([P(0, 0.003), P(0, h * 0.4), P(0, h * 0.88)], [0.0014, 0.0012, 0.0005], 0.001, G, n=6, steps=3), '#f0cd7c', fine=True)
            for s in (-1, 1): add(sweep([P(s * 0.001, h * 0.36), P(s * 0.0055, h * 0.5), P(s * 0.0105, h * 0.6)], [0.0004, 0.0011, 0.0005], 0.0008, G, n=5, steps=3), '#f0cd7c', fine=True)
            n = (sin(a), 0, cos(a)); r = 0.0056 if k % 2 else 0.0072; add(ball('p', (r, r, r), tuple(A(*at(a, b + h + r * 0.7))), detail=2, mat='ceramic wet=0.9' if k % 2 else G), '#efe4d2' if k % 2 else '#e8c06a', keep=0.5); add(move(turn([(0.0024, 0), (0.0042, 0.0014), (0.0034, 0.003)], G, 12), at(a, b + h - 0.0022)), '#d9a441', fine=True)
            q = 0.0088 if k % 2 == 0 else 0.0066; add(towards(turn([(q * 1.28, 0), (q * 1.3, 0.0016), (q * 1.08, 0.0034), (q * 1.0, 0.0018)], G, 20, caps=False), at(a, 0.0142, 0.0008), n), '#e8c06a'); gem(at(a, 0.0142, 0.004), q, 'plain wet=1 glow=0.3', {-2: '#3f7fd8', -1: '#a82a3c', 0: '#b32f40', 1: '#3f7fd8', 2: '#3fa566'}[k], n)
            for c in range(4): t = c * pi / 2 + pi / 4; add(sweep([at(a + cos(t) * q * 1.12 / R, 0.0142 + sin(t) * q * 1.12, 0.003), at(a + cos(t) * q * 0.72 / R, 0.0142 + sin(t) * q * 0.72, 0.0066)], [0.0009, 0.0006], None, G, n=5, steps=1), '#f0cd7c', fine=True)
        for k in range(-2, 2):  # pearls between the stones
            for y in (0.0098, 0.0186): a = (k + 0.5) * 0.78; add(ball('p', (0.0026, 0.0026, 0.0026), at(a, y, 0.0022), detail=1 if y > 0.01 else 2, mat='ceramic wet=0.9'), '#efe4d2', fine=True)

def make(only=None):
    start(); tell = []
    for name, fn in ITEMS.items():
        if only and name not in only: continue
        PARTS.clear(); random.seed(1); fn()
        for o in PARTS:
            if not o.data.uv_layers: uv_box(o)
            _color(o)
        lows = []
        clear = lambda o: o.data.materials[0].name.startswith('glass'); solid = [o for o in PARTS if not clear(o)]
        ao(solid, 0.045, 32, 0.8)
        for o in PARTS:
            if o['fine']: continue
            c = o.copy(); c.data = o.data.copy(); bpy.context.collection.objects.link(c); r = o['keep'] or 0.45; lows.append(modify(c, 'DECIMATE', ratio=max(r, min(1, 14 / max(1, len(c.data.polygons)))) * 0.8))
        count = lambda o: sum(len(p.vertices) - 2 for p in o.data.polygons)
        for size, least in ((500, 0.25), (90, 0.5)):  # large skins are thinned first: they were dense for the shading's sake
            over = sum(map(count, PARTS)) - MOST.get(name, 8000); big = [o for o in PARTS if count(o) > size and not (o['fine'] and size > 100) and not o['whole']]
            if over > 0 and big:
                share = max(least, 1 - over / sum(map(count, big)))
                for o in big: modify(o, 'DECIMATE', ratio=share)
        for size in (300, 40):  # the low one stays near two thousand
            over = sum(map(count, lows)) - 2000; big = [o for o in lows if count(o) > size]
            if over > 0 and big:
                for o in big: modify(o, 'DECIMATE', ratio=max(0.3, 1 - over / sum(map(count, big))))
        for o in (*PARTS, *lows): o.data.validate()
        o = join(name, list(PARTS)); p = points(o); l = join(name + '@low', lows)
        tell.append(f"{name} {triangles(name)} low {triangles(name + '@low')} | x {p[:, 0].min():.3f} {p[:, 0].max():.3f} y {p[:, 2].min():.3f} {p[:, 2].max():.3f} z {-p[:, 1].max():.3f} {-p[:, 1].min():.3f}"); print(tell[-1], flush=True)
    save('arms-try' if only else 'arms'); return tell
if __name__ == '__main__': make(sys.argv[1].split(',') if len(sys.argv) > 1 else None)
