"""Sculpting with distance fields, for living things and stone: shapes are functions from points to distance, melted together, cut and
covered in wrinkles; then turned into triangles, thinned out, laid flat and baked. Used by crew_*.py. The game's axes throughout: x right, y up, z to the front, in metres.

Needs `pip install bpy numba scikit-image scipy xatlas embreex trimesh`.
"""
import json, math, os, struct
import numpy as np
os.environ.setdefault('NUMBA_NUM_THREADS', '3')
from numba import njit, prange

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
MODELS = os.path.join(ROOT, 'public', 'gfx', 'models')
CREW = os.path.join(ROOT, 'public', 'gfx', 'crew')
MATS = os.path.join(ROOT, 'public', 'gfx', 'mat')
f32 = np.float32
A = lambda *v: np.array(v, f32)
V = lambda v: np.asarray(v, f32)

# ---- noise
@njit(parallel=True, fastmath=True, cache=True)
def _noise(P, s, ox, oy, oz):
    out = np.empty(len(P), np.float32)
    for n in prange(len(P)):
        x = P[n, 0] * s + ox + 1000.; y = P[n, 1] * s + oy + 1000.; z = P[n, 2] * s + oz + 1000.
        i = int(x); j = int(y); k = int(z); u = x - i; v = y - j; w = z - k; t = 0.0
        uu = u * u * u * (u * (u * 6 - 15) + 10); vv = v * v * v * (v * (v * 6 - 15) + 10); ww = w * w * w * (w * (w * 6 - 15) + 10)
        for a in range(2):
            for b in range(2):
                for c in range(2):
                    h = ((i + a) * 374761393 + (j + b) * 668265263 + (k + c) * 1274126177) & 0xffffffff
                    h = ((h ^ (h >> 13)) * 1274126177) & 0xffffffff; h = (h ^ (h >> 16)) & 15
                    dx = u - a; dy = v - b; dz = w - c
                    p = dx if h < 8 else dy; q = dy if h < 4 else (dx if h == 12 or h == 14 else dz)
                    g = (p if h & 1 == 0 else -p) + (q if h & 2 == 0 else -q)
                    t += g * (uu if a else 1 - uu) * (vv if b else 1 - vv) * (ww if c else 1 - ww)
        out[n] = t
    return out
def noise(P, scale, seed=0): return _noise(V(P), scale, seed * 17.13, seed * 9.71, seed * 23.57)
def fbm(P, scale, seed=0, octaves=4, gain=0.5):
    t, a = 0, 1.0
    for o in range(octaves): t = t + noise(P, scale * 2 ** o, seed + o * 3.1) * a; a *= gain
    return t
def ridge(P, scale, seed=0, octaves=3):
    """0 to 1, with sharp crests like creases or cracks."""
    t, a, s = 0, 0.6, 0
    for o in range(octaves): t = t + (1 - np.abs(noise(P, scale * 2 ** o, seed + o * 5.3)) * 2.2).clip(0) * a; s += a; a *= 0.5
    return t / s
@njit(parallel=True, fastmath=True, cache=True)
def _cells(P, s, seed):
    out = np.empty((len(P), 3), np.float32)
    for n in prange(len(P)):
        x = P[n, 0] * s + 1000.; y = P[n, 1] * s + 1000.; z = P[n, 2] * s + 1000.
        i = int(x); j = int(y); k = int(z); a = 9.; b = 9.; id_ = 0.
        for di in range(-1, 2):
            for dj in range(-1, 2):
                for dk in range(-1, 2):
                    h = ((i + di) * 374761393 + (j + dj) * 668265263 + (k + dk) * 1274126177 + seed * 7919) & 0xffffffff
                    h = ((h ^ (h >> 13)) * 1274126177) & 0xffffffff; h ^= h >> 16
                    qx = i + di + (h & 1023) / 1023. - x; qy = j + dj + ((h >> 10) & 1023) / 1023. - y; qz = k + dk + ((h >> 20) & 1023) / 1023. - z
                    d = qx * qx + qy * qy + qz * qz
                    if d < a: b = a; a = d; id_ = (h & 4095) / 4095.
                    elif d < b: b = d
        out[n, 0] = math.sqrt(a); out[n, 1] = math.sqrt(b); out[n, 2] = id_
    return out
def cells(P, scale, seed=0):
    """Distance to the nearest and the next grain, in grains, and a number from 0 to 1 for each grain."""
    c = _cells(V(P), scale, seed); return c[:, 0], c[:, 1], c[:, 2]

def ramp(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def bell(x, w): return np.exp(-(x / w) ** 2)
def mix(a, b, t): return a + (b - a) * t
def near(P, c, r): return np.exp(-((P - V(c)) ** 2).sum(1) / (r * r))

# ---- shapes: each gives a function of points (n, 3) -> (n,)
def rot(x=0, y=0, z=0):
    cx, sx, cy, sy, cz, sz = math.cos(x), math.sin(x), math.cos(y), math.sin(y), math.cos(z), math.sin(z)
    return (np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]]) @ np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])).astype(f32)
def local(P, c, R=None): q = P - V(c); return q if R is None else q @ R
@njit(parallel=True, fastmath=True, cache=True)
def _ell(q, a, b, c):
    out = np.empty(len(q), np.float32)
    for n in prange(len(q)):
        x = q[n, 0] / a; y = q[n, 1] / b; z = q[n, 2] / c; k = math.sqrt(x * x + y * y + z * z); m = math.sqrt((x / a) ** 2 + (y / b) ** 2 + (z / c) ** 2)
        out[n] = k * (k - 1) / max(m, 1e-6) if m > 1e-6 else -min(a, b, c)
    return out
def ell(c, r, R=None):
    r = (r,) * 3 if np.isscalar(r) else r
    return lambda P: _ell(V(local(P, c, R)), *map(float, r))
@njit(parallel=True, fastmath=True, cache=True)
def _chain(P, a, r):
    out = np.empty(len(P), np.float32)
    for n in prange(len(P)):
        best = 1e9
        for i in range(len(a) - 1):
            bx = a[i + 1, 0] - a[i, 0]; by = a[i + 1, 1] - a[i, 1]; bz = a[i + 1, 2] - a[i, 2]; px = P[n, 0] - a[i, 0]; py = P[n, 1] - a[i, 1]; pz = P[n, 2] - a[i, 2]
            t = (px * bx + py * by + pz * bz) / max(bx * bx + by * by + bz * bz, 1e-12); t = min(1., max(0., t))
            d = math.sqrt((px - bx * t) ** 2 + (py - by * t) ** 2 + (pz - bz * t) ** 2) - (r[i] + (r[i + 1] - r[i]) * t)
            if d < best: best = d
        out[n] = best
    return out
def curve(points, radii=None, n=6):
    """A smooth line through points, `n` pieces to each stretch."""
    p = np.array(points, float); r = np.broadcast_to(np.array(0.01 if radii is None else radii, float), len(p)); q = np.column_stack([p, r]); q = np.vstack([2 * q[0] - q[1], q, 2 * q[-1] - q[-2]]); out = []
    for i in range(1, len(q) - 2):
        for t in np.arange(n) / n:
            a, b, c, d = q[i - 1:i + 3]; out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    out.append(q[-2]); out = np.array(out, f32); return out[:, :3], np.maximum(out[:, 3], 1e-4)
def chain(points, radii, n=6, straight=False):
    a, r = (V(points), V(np.broadcast_to(V(radii), len(points)))) if straight else curve(points, radii, n)
    a, r = np.ascontiguousarray(a), np.ascontiguousarray(r); return lambda P: _chain(V(P), a, r)
def cap(a, b, ra, rb=None): return chain([a, b], [ra, ra if rb is None else rb], straight=True)
def slab(c, half, r=0.0, R=None):
    h = V(half) - r
    def f(P): q = np.abs(local(P, c, R)) - h; return np.sqrt((np.maximum(q, 0) ** 2).sum(1)) + np.minimum(q.max(1), 0) - r
    return f
def ring(c, big, small, R=None, flat=1.0):
    """Lying flat, its hole upward."""
    def f(P): q = local(P, c, R); return np.hypot(np.hypot(q[:, 0], q[:, 2]) - big, q[:, 1] / flat) * min(1, flat) - small
    return f
def drum(c, r, half, soft=0.0, R=None, r1=None):
    """A round block, upright; r1 is its radius at the top."""
    def f(P):
        q = local(P, c, R); rr = r if r1 is None else mix(r, r1, (q[:, 1] / half + 1) / 2); a = np.hypot(q[:, 0], q[:, 2]) - rr + soft; b = np.abs(q[:, 1]) - half + soft
        return np.hypot(np.maximum(a, 0), np.maximum(b, 0)) + np.minimum(np.maximum(a, b), 0) - soft
    return f
def plane(n, d):
    """Inside is where n·p < d."""
    n = V(n) / np.linalg.norm(n); return lambda P: P @ n - d

def smin(a, b, k):
    if k <= 0: return np.minimum(a, b)
    h = np.maximum(k - np.abs(a - b), 0) / k; return np.minimum(a, b) - h * h * h * k / 6
def melt(k, *fs):
    def f(P):
        d = fs[0](P)
        for g in fs[1:]: d = smin(d, g(P), k)
        return d
    return f
def union(*fs): return melt(0, *fs)
def cut(a, b, k=0.0): return lambda P: -smin(-a(P), b(P), k)
def both(a, b, k=0.0): return lambda P: -smin(-a(P), -b(P), k)
def push(f, g): """Raises the surface by g(P) metres."""; return lambda P: f(P) - g(P)
def shell(f, out, thick): """A layer over a shape, from `out` outward."""; return lambda P: np.abs(f(P) - out - thick / 2) - thick / 2
def mirror(f): return lambda P: f(np.column_stack([np.abs(P[:, 0]), P[:, 1:]]))
def moved(f, c, R=None): return lambda P: f(V(local(P, c, R)))

def grad(f, P, e=0.0006):
    k = V([[1, -1, -1], [-1, -1, 1], [-1, 1, -1], [1, 1, 1]]); g = sum(d[None] * f(P + d * e)[:, None] for d in k); return g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9)
def settle(f, P, steps=3, e=0.0006):
    """Moves points onto the surface."""
    P = V(P)
    for _ in range(steps): P = P - grad(f, P, e) * np.clip(f(P), -0.01, 0.01)[:, None]
    return P
def drop(f, at, way, far=0.6):
    """Where a line from `at` first meets the surface: for warts, lips, buttons."""
    P, w = np.atleast_2d(V(at)).copy(), V(way) / np.linalg.norm(way); gone = np.zeros(len(P), f32)
    for _ in range(90):
        d = f(P) * 0.7; gone += d; P = P + w * d[:, None]
        if np.abs(d).max() < 1e-5 or gone.max() > far: break
    return P

# ---- triangles
class Mesh:
    def __init__(s, v, f): s.v, s.f = V(v), np.asarray(f, np.int32); s.n = s.uv = s.col = s.j = s.w = None
    def normals(s):
        n = np.zeros_like(s.v); a, b, c = (s.v[s.f[:, i]] for i in range(3)); k = np.cross(b - a, c - a)
        for i in range(3): np.add.at(n, s.f[:, i], k)
        s.n = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12); return s
def grow(f, lo, hi, res, block=12):
    """Triangles of a distance field. Only looks closely near the surface."""
    from skimage.measure import marching_cubes
    lo, hi = V(lo), V(hi); n = np.ceil((hi - lo) / res / block).astype(int); full = n * block + 1; vol = np.full(full, 1.0, f32)
    c = np.stack(np.meshgrid(*[np.arange(k) for k in n], indexing='ij'), -1).reshape(-1, 3); mid = lo + (c + 0.5) * block * res; d = f(V(mid)); reach = block * res * 0.95
    fill = np.repeat(np.repeat(np.repeat((np.sign(d) * reach).reshape(n), block, 0), block, 1), block, 2); vol[:-1, :-1, :-1] = fill; vol[-1] = vol[-2]; vol[:, -1] = vol[:, -2]; vol[:, :, -1] = vol[:, :, -2]
    o = np.stack(np.meshgrid(*[np.arange(block + 1)] * 3, indexing='ij'), -1).reshape(-1, 3); todo = c[np.abs(d) < reach * 1.45]
    for s in range(0, len(todo), 400):
        t = todo[s:s + 400]; ijk = (t[:, None] * block + o[None]).reshape(-1, 3); val = f(V(lo + ijk * res)); vol[ijk[:, 0], ijk[:, 1], ijk[:, 2]] = val
    v, t, _, _ = marching_cubes(vol, 0.0); v = lo + v * res; return Mesh(v, t[:, ::-1])
def facing(m, f):
    """Makes sure that triangles look outward."""
    a, b, c = (m.v[m.f[:, i]] for i in range(3)); n = np.cross(b - a, c - a); g = grad(f, (a + b + c) / 3, 0.001)
    if (n * g).sum() < 0: m.f = m.f[:, ::-1].copy()
    return m
def largest(m, least=0.02):
    """Drops crumbs."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    e = np.vstack([m.f[:, [0, 1]], m.f[:, [1, 2]]]); k, lab = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (len(m.v),) * 2)); size = np.bincount(lab, minlength=k); ok = size[lab] >= size.max() * least
    f = m.f[ok[m.f].all(1)]; idx = np.cumsum(ok) - 1; return Mesh(m.v[ok], idx[f])
_bpy = None
def thin(m, target):
    """Fewer triangles, most of them where the shape bends."""
    global _bpy
    import bpy
    if _bpy is None: bpy.ops.wm.read_factory_settings(use_empty=True); _bpy = bpy
    if len(m.f) <= target: return m
    me = bpy.data.meshes.new('t'); me.vertices.add(len(m.v)); me.vertices.foreach_set('co', m.v.ravel()); me.loops.add(len(m.f) * 3); me.loops.foreach_set('vertex_index', m.f.ravel()); me.polygons.add(len(m.f)); me.polygons.foreach_set('loop_start', np.arange(0, len(m.f) * 3, 3)); me.update(calc_edges=True); me.validate()
    o = bpy.data.objects.new('t', me); bpy.context.collection.objects.link(o); mod = o.modifiers.new('d', 'DECIMATE'); mod.ratio = target / len(m.f)
    bpy.context.view_layer.update(); r = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); r.calc_loop_triangles()
    v = np.empty(len(r.vertices) * 3, f32); r.vertices.foreach_get('co', v); t = np.empty(len(r.loop_triangles) * 3, np.int32); r.loop_triangles.foreach_get('vertices', t)
    out = Mesh(v.reshape(-1, 3).copy(), t.reshape(-1, 3).copy()); bpy.data.objects.remove(o); bpy.data.meshes.remove(me); return out
def solid(f, lo, hi, res, tris, fine=None, crumbs=0.02):
    """Sculpture to a finished mesh with normals of the field itself."""
    m = largest(facing(grow(f, lo, hi, res), f), crumbs); m.v = settle(f, m.v, 1, res * 0.5); m = thin(m, tris); m.v = settle(f, m.v, 1, res * 0.5); m.n = grad(f, m.v, fine or res * 0.6); return m
def merge(ms):
    out = Mesh(np.vstack([m.v for m in ms]), np.vstack([m.f + o for m, o in zip(ms, np.cumsum([0] + [len(m.v) for m in ms]))]))
    for k in ('n', 'uv', 'col', 'j', 'w'):
        if all(getattr(m, k) is not None for m in ms): setattr(out, k, np.concatenate([getattr(m, k) for m in ms]))
    return out
def copy(m, **k):
    o = Mesh(m.v.copy(), m.f.copy())
    for a in ('n', 'uv', 'col', 'j', 'w'): x = getattr(m, a); setattr(o, a, None if x is None else x.copy())
    for a, b in k.items(): setattr(o, a, b)
    return o
def flipped(m):
    """The other hand."""
    o = copy(m); o.v[:, 0] *= -1; o.f = o.f[:, ::-1].copy()
    if o.n is not None: o.n[:, 0] *= -1
    return o
def lathe(points, around=24, c=(0, 0, 0), R=None):
    p = V(points); a = np.arange(around) / around * 2 * np.pi; v = np.stack([p[:, 0, None] * np.cos(a), np.repeat(p[:, 1, None], around, 1), p[:, 0, None] * np.sin(a)], -1).reshape(-1, 3); f = []
    for j in range(len(p) - 1):
        for i in range(around): k = (i + 1) % around; q = [j * around + i, (j + 1) * around + i, (j + 1) * around + k, j * around + k]; f += [q[:3], [q[0], q[2], q[3]]]
    m = Mesh(v if R is None else v @ np.asarray(R).T, f); m.v += V(c); return m.normals()
def strand(points, radii, sides=3):
    """A tapering lock of hair, a claw, a thread."""
    p, r = V(points), np.broadcast_to(V(radii), len(points)); t = np.gradient(p, axis=0); t /= np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-9); up = V([0, 0, 1]) if abs(t[0, 2]) < 0.8 else V([1, 0, 0]); u = np.cross(t, up); u /= np.maximum(np.linalg.norm(u, axis=1, keepdims=True), 1e-9); w = np.cross(t, u); a = np.arange(sides) / sides * 2 * np.pi
    n = (u[:, None] * np.cos(a)[None, :, None] + w[:, None] * np.sin(a)[None, :, None]); v = p[:, None] + n * r[:, None, None]; f = []
    for j in range(len(p) - 1):
        for i in range(sides): k = (i + 1) % sides; q = [j * sides + i, j * sides + k, (j + 1) * sides + k, (j + 1) * sides + i]; f += [q[:3], [q[0], q[2], q[3]]]
    m = Mesh(v.reshape(-1, 3), f); m.n = V(n.reshape(-1, 3)); return m

# ---- surfaces
def metres(name):
    f = os.path.join(MATS, name.split(' ')[0] + '.json'); return json.load(open(f))['metres'] if os.path.exists(f) else 1.0
def linear(h):
    h = h.lstrip('#'); return V([((x / 12.92) if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4) for x in (int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))])
def boxed(m, name, scale=1.0, turn=False):
    """Lays a surface on in metres, seen from whichever side each triangle faces. Splits points along the seams."""
    size = m.v.max(0) - m.v.min(0); long = int(size.argmax()); a, b, c = (m.v[m.f[:, i]] for i in range(3)); n = np.abs(np.cross(b - a, c - a)); side = n.argmax(1); ms = metres(name) * scale
    keys = m.f * 3 + side[:, None]; uniq, inv = np.unique(keys, return_inverse=True); at, sd = uniq // 3, uniq % 3; o = Mesh(m.v[at], inv.reshape(-1, 3)); uv = np.empty((len(at), 2), f32)
    for s, (u, v) in enumerate([(2, 1), (0, 2), (0, 1)]):
        if (u == long) != turn and long in (u, v): u, v = v, u
        k = sd == s; uv[k] = np.column_stack([o.v[k, u], o.v[k, v]]) / ms
    o.uv = uv
    for k in ('n', 'col', 'j', 'w'):
        x = getattr(m, k)
        if x is not None: setattr(o, k, x[at])
    return o
def shade(ms, reach=0.12, rays=48, strength=0.85, others=()):
    """Shade where things meet, into the colours of the points; every mesh here casts, and `others` too."""
    import trimesh
    from trimesh.ray.ray_pyembree import RayMeshIntersector
    al = list(ms) + list(others); all_ = merge([Mesh(m.v, m.f) for m in al]); ray = RayMeshIntersector(trimesh.Trimesh(all_.v, all_.f, process=False), scale_to_box=False); i = np.arange(rays); z = 1 - (i + 0.5) / rays; a = i * 2.39996; r = np.sqrt(1 - z * z); D = np.column_stack([np.cos(a) * r, np.sin(a) * r, z])
    for m in ms:
        n = m.n; u = np.cross(n, np.where(np.abs(n[:, :1]) < 0.7, V([[1, 0, 0]]), V([[0, 1, 0]]))); u /= np.maximum(np.linalg.norm(u, axis=1, keepdims=True), 1e-9); w = np.cross(n, u); dark = np.zeros(len(n)); o = m.v + n * 0.0012
        for d in D:
            way = u * d[0] + w * d[1] + n * d[2]; loc, k, _ = ray.intersects_location(o, way, multiple_hits=False); far = np.linalg.norm(loc - o[k], axis=1); hit = far < reach; np.add.at(dark, k[hit], (1 - far[hit] / reach) * d[2])
        s = (1 - strength * np.minimum(1, dark / (rays * 0.5) * 1.15)).astype(f32)[:, None]; m.col = s * np.ones((1, 3), f32) if m.col is None else m.col * s
    return ms
def paint(m, rgb): """Multiplies the colour: three numbers, or a function of the points."""; k = rgb(m.v) if callable(rgb) else V(rgb)[None]; k = k[:, None] if k.ndim == 1 else k; m.col = (np.ones_like(m.v) if m.col is None else m.col) * V(k); return m

# ---- bones
BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'jaw', 'lids', 'gaze', 'browL', 'browR', 'cornerL', 'cornerR', 'cape', 'upperL', 'foreL', 'handL', 'fingersL', 'upperR', 'foreR', 'handR', 'fingersR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR']
def bind(m, pulls, names=BONES):
    """pulls: {bone: weight for each point}, or one name for a hard thing."""
    n = len(m.v)
    if isinstance(pulls, str): m.j = np.zeros((n, 4), np.uint8); m.j[:, 0] = names.index(pulls); m.w = np.zeros((n, 4), f32); m.w[:, 0] = 1; return m
    ks = list(pulls); W = np.column_stack([np.broadcast_to(pulls[k], n) for k in ks]).clip(0); 
    if W.shape[1] < 4: W = np.pad(W, ((0, 0), (0, 4 - W.shape[1]))); ks += [ks[0]] * (4 - len(ks))
    top = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, top, 1); w[w < 0.002] = 0; m.w = V(w / np.maximum(w.sum(1, keepdims=True), 1e-9)); m.j = np.array([names.index(k) for k in ks], np.uint8)[top]; m.j[m.w == 0] = 0; return m

# ---- one picture for one body: colour, relief, and rough / shade / thickness
def unwrap(ms, labels=None, margin=0.003, scale=None):
    """Lays several meshes flat in one square. labels: for each mesh a function (P, N of the triangles) -> whole numbers; cuts run where they change. Without one the cuts follow the shape. `scale`: how large each mesh is laid out."""
    global _bpy
    import bpy
    if _bpy is None: bpy.ops.wm.read_factory_settings(use_empty=True); _bpy = bpy
    obs = []
    for i, m in enumerate(ms):
        me = bpy.data.meshes.new('u'); me.vertices.add(len(m.v)); me.vertices.foreach_set('co', (m.v * (scale[i] if scale else 1)).ravel()); me.loops.add(len(m.f) * 3); me.loops.foreach_set('vertex_index', m.f.ravel()); me.polygons.add(len(m.f)); me.polygons.foreach_set('loop_start', np.arange(0, len(m.f) * 3, 3)); me.update(calc_edges=True); me.uv_layers.new(name='UVMap'); o = bpy.data.objects.new('u', me); bpy.context.collection.objects.link(o); obs.append(o)
        a, b, c = (m.v[m.f[:, k]] for k in range(3)); n = np.cross(b - a, c - a); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12); lab = labels[i]((a + b + c) / 3, V(n)) if labels and labels[i] else None
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
        if lab is not None:
            e = np.sort(np.vstack([m.f[:, [0, 1]], m.f[:, [1, 2]], m.f[:, [2, 0]]]), 1); L = np.tile(lab, 3); key = e[:, 0].astype(np.int64) * len(m.v) + e[:, 1]; order = np.argsort(key, kind='stable'); k2, l2 = key[order], L[order]; same = (k2[1:] == k2[:-1]) & (l2[1:] != l2[:-1]); cuts = set(k2[1:][same].tolist()); ev = np.empty(len(me.edges) * 2, np.int32); me.edges.foreach_get('vertices', ev); ev = np.sort(ev.reshape(-1, 2), 1); ek = ev[:, 0].astype(np.int64) * len(m.v) + ev[:, 1]; me.edges.foreach_set('use_seam', [int(q) in cuts for q in ek])
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
        if lab is None: bpy.ops.uv.smart_project(angle_limit=math.radians(72), island_margin=0.0)
        else: bpy.ops.uv.unwrap(method='ANGLE_BASED', fill_holes=True, margin=0.0)
        bpy.ops.object.mode_set(mode='OBJECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(rotate=True, margin=margin, margin_method='FRACTION'); bpy.ops.object.mode_set(mode='OBJECT'); out = []
    for m, o in zip(ms, obs):
        uv = np.empty(len(m.f) * 6, f32); o.data.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); uv[:, 1] = 1 - uv[:, 1]; vi = m.f.ravel(); q = np.round(uv * 1e5).astype(np.int64); _, first, inv = np.unique(np.column_stack([vi, q]), axis=0, return_index=True, return_inverse=True); at = vi[first]; r = Mesh(m.v[at], inv.reshape(-1, 3)); r.uv = uv[first]
        for k in ('n', 'col', 'j', 'w'):
            x = getattr(m, k)
            if x is not None: setattr(r, k, x[at])
        out.append(r); me = o.data; bpy.data.objects.remove(o); bpy.data.meshes.remove(me)
    return out
@njit(cache=True)
def _raster(uv, f, size, tri, bar):
    for t in range(len(f)):
        a = uv[f[t, 0]] * size - 0.5; b = uv[f[t, 1]] * size - 0.5; c = uv[f[t, 2]] * size - 0.5; area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        if abs(area) < 1e-9: continue
        for y in range(max(0, int(min(a[1], b[1], c[1])) - 1), min(size, int(max(a[1], b[1], c[1])) + 3)):
            for x in range(max(0, int(min(a[0], b[0], c[0])) - 1), min(size, int(max(a[0], b[0], c[0])) + 3)):
                u = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / area; v = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / area
                if u >= -1e-4 and v >= -1e-4 and u + v <= 1.0001: tri[y, x] = t; bar[y, x, 0] = 1 - u - v; bar[y, x, 1] = u; bar[y, x, 2] = v
def bake(name, ms, fields, size=1024, reach=0.05, quality=90, folder=CREW, soft=0.0006):
    """fields: one (distance, colour(P, N, shade, thin) -> (rgb linear, roughness)) for each mesh. Writes <name>.c, .n and .r.webp; r is roughness, shade, thinness."""
    from PIL import Image
    from scipy.ndimage import distance_transform_edt
    C, N, R, have = np.zeros((size, size, 3), f32), np.zeros((size, size, 3), f32), np.ones((size, size, 3), f32), np.zeros((size, size), bool)
    for m, (f, colour) in zip(ms, fields):
        tri = np.full((size, size), -1, np.int32); bar = np.zeros((size, size, 3), f32); _raster(m.uv.astype(np.float64), m.f, size, tri, bar); ok = tri >= 0; t = m.f[tri[ok]]; b = bar[ok]
        p = sum(m.v[t[:, i]] * b[:, i, None] for i in range(3)); n = sum(m.n[t[:, i]] * b[:, i, None] for i in range(3)); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
        # The same frame that the renderer works out from the picture's own directions, v up.
        e1, e2 = m.v[t[:, 1]] - m.v[t[:, 0]], m.v[t[:, 2]] - m.v[t[:, 0]]; uv = m.uv * V([1, -1]); d1, d2 = uv[t[:, 1]] - uv[t[:, 0]], uv[t[:, 2]] - uv[t[:, 0]]
        q1, q0 = np.cross(e2, n), np.cross(n, e1); T = q1 * d1[:, :1] + q0 * d2[:, :1]; B = q1 * d1[:, 1:] + q0 * d2[:, 1:]; k = np.sqrt(np.maximum((T * T).sum(1), (B * B).sum(1)))[:, None]; T, B = T / np.maximum(k, 1e-12), B / np.maximum(k, 1e-12)
        P = settle(f, p, 3, soft); P = np.where((np.linalg.norm(P - p, axis=1) > 0.012)[:, None], p, P); h = grad(f, P, soft); h = np.where(((h * n).sum(1) < 0.1)[:, None], n, h)
        M = np.stack([T, B, n], -1) + np.eye(3, dtype=f32)[None] * 1e-6; x = np.linalg.solve(M, h[:, :, None])[:, :, 0]; x /= np.maximum(np.linalg.norm(x, axis=1, keepdims=True), 1e-9)
        dark = np.zeros(len(P), f32); w = 0
        for s in (0.04, 0.1, 0.22, 0.45, 0.8, 1.0): st = s * reach; dark += np.clip((st - f(P + h * st)) / st, 0, 1.0) * (1.25 - s); w += 1.25 - s
        ao = np.clip(1 - 1.15 * dark / w, 0.05, 1); thick = np.zeros(len(P), f32)
        for s in (0.004, 0.008, 0.014, 0.022): thick += np.clip(-f(P - h * s) / s, 0, 1) / 4
        rgb, rough = colour(P, h, ao, 1 - thick); C[ok] = np.clip(rgb, 0, 1); N[ok] = x * 0.5 + 0.5; R[ok] = np.column_stack([np.broadcast_to(rough, len(P)), ao, 1 - thick]).clip(0, 1); have |= ok
    i = distance_transform_edt(~have, return_distances=False, return_indices=True); C, N, R = (x[i[0], i[1]] for x in (C, N, R)); C = np.where(C <= 0.0031308, C * 12.92, 1.055 * np.maximum(C, 1e-6) ** (1 / 2.4) - 0.055); os.makedirs(folder, exist_ok=True)
    for x, e, q in ((C, 'c', quality), (N, 'n', 94), (R, 'r', 88)): Image.fromarray((np.clip(x, 0, 1) * 255 + 0.5).astype(np.uint8)).save(os.path.join(folder, f'{name}.{e}.webp'), quality=q, method=5)
    print(f'{name}: {have.mean():.0%} of {size} used', flush=True)

# ---- the file
def write(name, parts):
    """parts: (node, material, Mesh). `skinIndex` counts whatever `bind` was given."""
    blob, views, acc, nodes, meshes, mats = bytearray(), [], [], [], [], []
    def put(a, kind, comp, norm=False, target=None):
        while len(blob) % 4: blob.append(0)
        a = np.ascontiguousarray(a); pad = (-a.strides[0]) % 4 if a.ndim > 1 else 0; step = a.strides[0] + pad if a.ndim > 1 else None
        if pad: a = np.pad(a, ((0, 0), (0, pad // a.itemsize)))
        views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': a.nbytes, **({'byteStride': step} if pad else {}), **({'target': target} if target else {})}); blob.extend(a.tobytes()); d = {'bufferView': len(views) - 1, 'componentType': comp, 'count': len(a), 'type': kind}
        if norm: d['normalized'] = True
        acc.append(d); return len(acc) - 1
    for node, mat, m in parts:
        if m.n is None: m.normals()
        if mat == 'eye': m = copy(m, f=m.f[:, ::-1].copy(), n=-m.n, uv2=getattr(m, 'uv2', None))  # Eyes are turned from the front backwards, which leaves them inside out.
        at = {'POSITION': put(V(m.v), 'VEC3', 5126), 'NORMAL': put(np.round(m.n * 32767).astype(np.int16), 'VEC3', 5122, True)}; acc[at['POSITION']].update(min=m.v.min(0).tolist(), max=m.v.max(0).tolist())
        if m.uv is not None: at['TEXCOORD_0'] = put(V(m.uv), 'VEC2', 5126)
        if getattr(m, 'uv2', None) is not None: at['TEXCOORD_1'] = put(V(m.uv2), 'VEC2', 5126)
        if m.col is not None: at['COLOR_0'] = put(np.round(m.col * 65535).clip(0, 65535).astype(np.uint16), 'VEC3', 5123, True) if m.col.max() <= 1 else put(V(m.col), 'VEC3', 5126)
        if m.j is not None: at['JOINTS_0'] = put(m.j.astype(np.uint8), 'VEC4', 5121); q = np.round(m.w * 255).astype(np.int64); q[np.arange(len(q)), q.argmax(1)] += 255 - q.sum(1); at['WEIGHTS_0'] = put(q.clip(0, 255).astype(np.uint8), 'VEC4', 5121, True)
        if mat not in mats: mats.append(mat)
        meshes.append({'primitives': [{'attributes': at, 'indices': put(m.f.ravel().astype(np.uint32), 'SCALAR', 5125) if len(m.v) > 65535 else put(m.f.ravel().astype(np.uint16), 'SCALAR', 5123), 'material': mats.index(mat)}]}); nodes.append({'name': node, 'mesh': len(meshes) - 1})
    while len(blob) % 4: blob.append(0)
    g = {'asset': {'version': '2.0'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': meshes, 'materials': [{'name': m} for m in mats], 'accessors': acc, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]}
    j = json.dumps(g).encode(); j += b' ' * (-len(j) % 4); os.makedirs(MODELS, exist_ok=True)
    with open(os.path.join(MODELS, name + '.glb'), 'wb') as o: o.write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(blob)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(blob), 0x004E4942) + blob)
    print(f'{name}.glb {len(blob) / 1e6:.1f} MB, {sum(len(m.f) for _, _, m in parts)} triangles, {len(parts)} parts')

def look(ms, path, views=((.5, .15), (1.57, 0), (3.5, .2)), at=None, size=None, px=520, textures=None):
    """A quick picture to model by: every mesh, from several sides (turn, height), with shadows of one lamp. textures: a baked name for each mesh, or None."""
    from PIL import Image
    import trimesh
    from trimesh.ray.ray_pyembree import RayMeshIntersector
    a = merge([Mesh(m.v, m.f) for m in ms]); own = np.concatenate([np.full(len(m.f), i) for i, m in enumerate(ms)]); base = np.cumsum([0] + [len(m.f) for m in ms]); ray = RayMeshIntersector(trimesh.Trimesh(a.v, a.f, process=False), scale_to_box=False); lo, hi = a.v.min(0), a.v.max(0); at = (lo + hi) / 2 if at is None else V(at); size = np.linalg.norm(hi - lo) * .55 if size is None else size; rows = []
    pic = lambda n, e: np.asarray(Image.open(os.path.join(CREW, f'{n}.{e}.webp')), f32) / 255
    for turn, up in views:
        d = V([math.sin(turn) * math.cos(up), math.sin(up), math.cos(turn) * math.cos(up)]); r = np.cross([0, 1, 0], d); r /= np.linalg.norm(r); u = np.cross(d, r); g = (np.arange(px) + .5) / px * 2 - 1; X, Y = np.meshgrid(g, -g); o = at + d * size * 4 + (X.ravel()[:, None] * r + Y.ravel()[:, None] * u) * size; loc, k, tri = ray.intersects_location(o, np.tile(-d, (len(o), 1)), multiple_hits=False); C = np.full((px * px, 3), .22, f32)
        for i, m in enumerate(ms):
            s = own[tri] == i
            if not s.any(): continue
            t = m.f[tri[s] - base[i]]; p = loc[s]; b = trimesh.triangles.points_to_barycentric(m.v[t], p); n = (m.n[t] * b[:, :, None]).sum(1); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9); c = np.full((len(p), 3), .6, f32) if m.col is None else (m.col[t] * b[:, :, None]).sum(1)
            if textures and textures[i]:
                uv = (m.uv[t] * b[:, :, None]).sum(1); im = pic(textures[i], 'c'); q = (uv * im.shape[0]).astype(int).clip(0, im.shape[0] - 1); c = c * im[q[:, 1], q[:, 0]] ** 2.2 * V([.45, .55, .25]) * 1.6; x = pic(textures[i], 'n')[q[:, 1], q[:, 0]] * 2 - 1
                e1, e2 = m.v[t[:, 1]] - m.v[t[:, 0]], m.v[t[:, 2]] - m.v[t[:, 0]]; w = m.uv * V([1, -1]); d1, d2 = w[t[:, 1]] - w[t[:, 0]], w[t[:, 2]] - w[t[:, 0]]; q1, q0 = np.cross(e2, n), np.cross(n, e1); T = q1 * d1[:, :1] + q0 * d2[:, :1]; B = q1 * d1[:, 1:] + q0 * d2[:, 1:]; l = np.sqrt(np.maximum((T * T).sum(1), (B * B).sum(1)))[:, None] + 1e-20; n = T / l * x[:, :1] + B / l * x[:, 1:2] + n * x[:, 2:]; n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
            L = d * .6 + r * -.55 + u * .65; L /= np.linalg.norm(L); lit = np.maximum(0, n @ L); sh = ray.intersects_any(p + n * .002, np.tile(L, (len(p), 1))); lit = np.where(sh, lit * .12, lit); h = L + d; h /= np.linalg.norm(h); C[k[s]] = np.clip(c, 0, 1) * (lit[:, None] * V([1.5, 1.35, 1.1]) + .30 + .18 * (n @ u)[:, None]) + (np.maximum(0, n @ h) ** 40 * .12 * ~sh)[:, None]
        rows.append(np.clip(C, 0, 1).reshape(px, px, 3) ** (1 / 2.2))
    Image.fromarray((np.hstack(rows) * 255).astype(np.uint8)).save(path)
