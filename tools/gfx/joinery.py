"""Fast joinery on top of kit.py, for furniture made of hundreds of pieces: every plank, stave and nail is laid straight into arrays, with rounded edges,
true normals, grain, wear and corner shade, and written as one GLB. Same axes, material names and node names as kit.py.

    from joinery import *
    with node('stool'):
        board((0.4, 0.04, 0.3), (0, 0.45, 0), mat='oak', dye='#704a29')
        with at((0.1, 0, 0.1)): lathe([(0.02, 0), (0.03, 0.2), (0.02, 0.45)], mat='oak')
    write('furniture')

`node` runs nothing twice: use `both(name, fn)` to build a full version and a light one ("name@low", with LOW set, sharp edges and fewer sides).
"""
import json, math, os, struct, random, sys
from contextlib import contextmanager
import numpy as np
import bpy  # noqa: F401  (gives mathutils its place)
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import tessellate_polygon
from kit import OUT, metres, linear, MATS

PI = math.pi
class S: low = False; rng = random.Random(1); prims = []; flames = []; stack = [np.eye(4)]; nodes = {}; tone = np.ones(3)
def low(): return S.low
def rnd(a=0.0, b=1.0): return S.rng.uniform(a, b)
def pick(*a): return S.rng.choice(a)

# ---- places
def matrix(p=(0, 0, 0), r=(0, 0, 0), s=1.0):
    """The same way round as in three.js: x, then y, then z."""
    a, b, c = r; X = np.array([[1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)]]); Y = np.array([[math.cos(b), 0, math.sin(b)], [0, 1, 0], [-math.sin(b), 0, math.cos(b)]]); Z = np.array([[math.cos(c), -math.sin(c), 0], [math.sin(c), math.cos(c), 0], [0, 0, 1]])
    m = np.eye(4); m[:3, :3] = X @ Y @ Z @ np.diag(np.broadcast_to(np.asarray(s, float), 3)); m[:3, 3] = p; return m
@contextmanager
def at(p=(0, 0, 0), r=(0, 0, 0), s=1.0):
    S.stack.append(S.stack[-1] @ matrix(p, r, s))
    try: yield
    finally: S.stack.pop()
@contextmanager
def toned(k):
    """Everything inside is darker or lighter by this much."""
    was = S.tone; S.tone = was * np.asarray(k, float)
    try: yield
    finally: S.tone = was

# ---- noise
def _hash(i): n = (i[..., 0] * 374761393 + i[..., 1] * 668265263 + i[..., 2] * 2147483647) & 0xffffffff; n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff; return ((n ^ (n >> 16)) & 0xffff) / 65535.0
def noise(p):
    """Smooth, from -1 to 1."""
    p = np.asarray(p, float); i = np.floor(p).astype(np.int64); f = p - i; f = f * f * (3 - 2 * f); out = 0.0
    for x in (0, 1):
        for y in (0, 1):
            for z in (0, 1): out = out + _hash(i + np.array([x, y, z])) * (f[..., 0] if x else 1 - f[..., 0]) * (f[..., 1] if y else 1 - f[..., 1]) * (f[..., 2] if z else 1 - f[..., 2])
    return out * 2 - 1
def fbm(p, n=3): p = np.asarray(p, float); return sum(noise(p * 2 ** k + k * 17.3) * 0.5 ** k for k in range(n)) / (2 - 0.5 ** (n - 1))
def noise3(p, n=2): return np.stack([fbm(p + o, n) for o in (0.0, 31.7, 77.1)], -1)

# ---- laying pieces down
_mean = {}
def paint(mat, dye, var=0.0):
    k = np.ones(3)
    if dye:
        n = mat.split(' ')[0]
        if n not in _mean: f = os.path.join(MATS, n + '.json'); _mean[n] = json.load(open(f))['mean'] if os.path.exists(f) else (1, 1, 1)
        k = np.array(linear(dye)) / np.array(_mean[n])
    if var: k = k * (1 + rnd(-var, var)) * np.array([1 + rnd(-var, var) * 0.15, 1, 1 - rnd(-var, var) * 0.25])
    return k * S.tone
def _norm(a): return a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-12)
def smooth_normals(V, T, crease=40):
    """One normal for each corner of each triangle: smooth, but sharp where faces meet at more than `crease` degrees."""
    a = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); f = _norm(a)
    if crease >= 180:
        s = np.zeros_like(V)
        for k in range(3): np.add.at(s, T[:, k], a)
        return _norm(s)[T]
    m = len(T); vert = T.ravel(); face = np.repeat(np.arange(m), 3); order = np.argsort(vert, kind='stable'); count = np.bincount(vert, minlength=len(V)); start = np.concatenate([[0], np.cumsum(count)[:-1]]); K = count.max()
    pad = np.full((len(V), K), -1); slot = np.arange(len(vert)) - start[vert[order]]; pad[vert[order], slot] = face[order]
    near = pad[vert]; ok = near >= 0; fn = f[near]; fits = ok & (np.einsum('ikj,ij->ik', fn, f[face]) > math.cos(math.radians(crease)))
    return _norm(np.einsum('ik,ikj->ij', fits.astype(float), a[near])).reshape(m, 3, 3)
def emit(V, F, mat='oak', dye=None, N=None, uv=None, col=None, crease=40, var=0.1, grain=None):
    """V: points. F: triangles or quads. N and uv: one for each corner, or worked out. col: brightness or colour of each point."""
    V = np.asarray(V, float); F = np.asarray(F, int)
    if F.shape[1] == 4:
        T = np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]])
        if N is not None and N.ndim == 3: N = np.concatenate([N[:, [0, 1, 2]], N[:, [0, 2, 3]]])
        if uv is not None: uv = np.concatenate([uv[:, [0, 1, 2]], uv[:, [0, 2, 3]]])
    else: T = F
    area = np.linalg.norm(np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]), axis=1); good = area > 1e-10
    T = T[good]
    if N is not None and N.ndim == 3: N = N[good]
    if uv is not None: uv = uv[good]
    if not len(T): return
    if N is None: N = smooth_normals(V, T, crease)
    elif N.ndim == 2: N = N[T]
    if uv is None:
        m = metres(mat) if mat != 'glass' else 1; size = V.max(0) - V.min(0); long = int(size.argmax()) if grain is None else grain
        k = np.abs(np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])).argmax(1); axes = np.array([(2, 1), (0, 2), (0, 1)])[k]; swap = axes[:, 0] == long; axes[swap] = axes[swap][:, ::-1]
        P = V[T]; uv = np.stack([np.take_along_axis(P[..., :], axes[:, None, i:i + 1].repeat(3, 1), 2)[..., 0] for i in (0, 1)], -1) / m + np.array([rnd(), rnd()])
    C = np.ones((len(V), 3)) if col is None else (np.asarray(col, float)[:, None] * np.ones(3) if np.ndim(col) == 1 else np.asarray(col, float))
    M = S.stack[-1]; R = M[:3, :3]; W = V @ R.T + M[:3, 3]; Q = _norm(N @ np.linalg.inv(R))
    if np.linalg.det(R) < 0: T = T[:, ::-1]; Q = Q[:, ::-1]; uv = uv[:, ::-1]
    S.prims.append([mat, W[T], Q, uv, C[T] * paint(mat, dye, var)])
def flame(p, size=0.07):
    """A live flame: the game draws it (models.ts, `burning`)."""
    M = S.stack[-1]; S.flames.append(((M @ np.array([*p, 1]))[:3], size * np.linalg.norm(M[:3, 1])))

# ---- timber
WOODS = ('oak', 'walnut', 'wood', 'greywood')
def _axis(h, b, cuts): inner = list(np.linspace(-h + b, h - b, cuts + 2)); return np.array(([-h] if b else []) + inner + ([h] if b else []))
def _lattice(size, b, cuts):
    h = np.asarray(size, float) / 2; ax = [_axis(h[i], b, cuts[i]) for i in range(3)]; idx, faces, off = [], [], 0
    for a in range(3):
        u, v = (a + 1) % 3, (a + 2) % 3; nu, nv = len(ax[u]), len(ax[v])
        for side in (0, len(ax[a]) - 1):
            U, W = np.meshgrid(np.arange(nu), np.arange(nv), indexing='ij'); g = np.empty((nu, nv, 3), int); g[..., a] = side; g[..., u] = U; g[..., v] = W; idx.append(g.reshape(-1, 3))
            i = (np.arange(nu - 1)[:, None] * nv + np.arange(nv - 1)).ravel() + off; q = np.stack([i, i + nv, i + nv + 1, i + 1], 1); faces.append(q if side else q[:, ::-1]); off += nu * nv
    idx = np.concatenate(idx); faces = np.concatenate(faces); uniq, back = np.unique(idx, axis=0, return_inverse=True)
    P = np.stack([ax[i][uniq[:, i]] for i in range(3)], 1); return P, back.ravel()[faces], h
def board(size, p=(0, 0, 0), r=(0, 0, 0), mat='oak', dye=None, b=0.006, warp=0.003, var=0.12, step=0.16, chips=0.5, light=0.35, dirt=0.3, taper=None, bend=None, grain=None, ends=0.72, aged=1.0):
    """A piece of timber (or a bar, or a block) about its middle. `warp`: metres of unevenness. `chips`: how knocked about its edges are. `taper`: (x, z) scale at the top. `bend(V)` reshapes it."""
    size = np.asarray(size, float); b = 0.0 if S.low else min(b, size.min() * 0.32)
    if S.low: step *= 3
    timber = mat.split(' ')[0] in WOODS and not S.low; across = 0.045 if timber and aged else step; most = int(size.argmax()) if grain is None else grain
    cuts = [0 if s < (step if i == most else across) * 1.3 else min(40 if i == most else 12, int(s / (step if i == most else across))) for i, s in enumerate(size)]; P, F, h = _lattice(size, b, cuts); seed = rnd(0, 90)
    inner = np.clip(P, -(h - b), h - b); d = P - inner; n = np.linalg.norm(d, axis=1, keepdims=True); edge = (np.abs(d) > 1e-9).sum(1) >= 2 if b else np.zeros(len(P), bool)
    V = inner + np.where(n > 0, d / np.maximum(n, 1e-9), 0) * b if b else P.copy(); Nv = np.where(n > 0, d / np.maximum(n, 1e-9), 0)
    where = V * 3.1 + seed; long = int(size.argmax()) if grain is None else grain
    if warp: V = V + noise3(where * (0.5 / max(0.3, size.max() * 0.5))) * warp
    if chips and b and size.min() > 0.012: bite = np.clip(noise(V * 11 + seed) - 0.35, 0, 1) * chips * min(b * 1.6, 0.012); V = V - np.where(edge[:, None], Nv, 0) * bite[:, None]
    col = 1 - dirt * np.clip(fbm(where * 1.2), 0, 1) + (light * (0.35 + 0.9 * np.abs(noise(V * 9 + seed))) * edge)
    if timber and aged:  # streaks along the grain, and a knot or two
        q = V * 34 + seed; q[:, long] = V[:, long] * 1.7 + seed; streak = fbm(q, 2); col = col * (1 - aged * (0.34 * np.clip(streak, 0, 1) - 0.2 * np.clip(-streak, 0, 1)))
        if size[long] > 0.6:
            for _ in range(S.rng.choice((0, 1, 1, 2))): c = np.array([rnd(-0.8, 0.8) * x for x in h]); e = (V - c) / 0.03; e[:, long] /= 1.8; e[:, int(size.argmin())] = 0; col = col * (1 - 0.5 * aged * np.exp(-(e ** 2).sum(1)))
    end = np.abs(P[:, long]) > h[long] - 1e-9 if b else np.zeros(len(P), bool); col = np.where(end & ~edge, col * ends, col)
    if taper is not None: k = (V[:, 1:2] / size[1] + 0.5); V = V * np.concatenate([1 + (taper[0] - 1) * k, np.ones_like(k), 1 + (taper[1] - 1) * k], 1)
    if bend is not None: V = bend(V)
    N = None
    if b and bend is None and taper is None: N = Nv
    with at(p, r): emit(V, F, mat, dye, N=N, col=col, crease=28 if S.low else 50, var=var, grain=long)
def beam(a, b_, w, d=None, **k):
    """Timber from one point to another, w wide and d deep."""
    a, b_ = np.asarray(a, float), np.asarray(b_, float); v = b_ - a; L = np.linalg.norm(v); y = v / L; ref = np.array([0, 0, 1.0]) if abs(y[2]) < 0.9 else np.array([1.0, 0, 0]); x = _norm(np.cross(y, ref)); z = np.cross(x, y)
    m = np.eye(4); m[:3, :3] = np.stack([x, y, z], 1); m[:3, 3] = (a + b_) / 2; S.stack.append(S.stack[-1] @ m)
    try: board((w, L, d or w), **k)
    finally: S.stack.pop()
def stone(size, p=(0, 0, 0), r=(0, 0, 0), mat='rock', dye='#6e675c', rough=0.05, var=0.14, round_=0.16, step=None, light=0.25):
    """A stone dressed by hand: corners knocked off, faces a little hollow or swollen."""
    size = np.asarray(size, float); lo = size.min(); b = lo * round_ if not S.low else 0; cuts = [max(1, min(7, int(s / (step or lo * 0.45)))) for s in size] if not S.low else [0, 0, 0]
    P, F, h = _lattice(size, b, cuts); seed = rnd(0, 90); inner = np.clip(P, -(h - b), h - b); d = P - inner; n = np.linalg.norm(d, axis=1, keepdims=True); V = inner + np.where(n > 0, d / np.maximum(n, 1e-9), 0) * b if b else P.copy()
    edge = (np.abs(d) > 1e-9).sum(1) >= 2 if b else np.zeros(len(P), bool); k = 1 if S.low else 1.0
    V = V + noise3(V / lo * 0.9 + seed, 3) * lo * rough * 1.4 * k; col = 1 - 0.28 * np.clip(fbm(V / lo * 0.8 + seed), -0.5, 1) + light * edge * np.abs(noise(V / lo * 3 + seed))
    with at(p, r): emit(V, F, mat, dye, col=col, crease=30 if S.low else 55, var=var)

# ---- turned, bent and flat things
def spline(pts, n=6):
    """A smooth line through points."""
    p = np.asarray(pts, float)
    if S.low: n = max(1, n // 3)
    if len(p) < 3 or n < 2: return p
    q = np.concatenate([[2 * p[0] - p[1]], p, [2 * p[-1] - p[-2]]]); t = np.linspace(0, 1, n, endpoint=False)[:, None]; out = []
    for i in range(1, len(q) - 2): a, b, c, d = q[i - 1:i + 3]; out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3))
    return np.concatenate(out + [p[-1:]])
def lathe(profile, p=(0, 0, 0), r=(0, 0, 0), mat='oak', dye=None, n=28, soft=0, crease=38, var=0.1, shape=None, col=None, rough=0.0, light=0.0, both=False):
    """Turned from (radius, height) pairs from the bottom up. `soft` > 0 rounds the line through them. `shape(V)` reshapes the points. Glass and open bowls: `both` sides."""
    if S.low: n = max(6, int(n * 0.4))
    q = spline(profile, soft) if soft else np.asarray(profile, float); q = np.maximum(q, [0, -1e9]); k = len(q); a = np.arange(n) / n * 2 * PI
    V = np.stack([np.cos(a)[None] * q[:, :1], np.repeat(q[:, 1:2], n, 1), np.sin(a)[None] * q[:, :1]], -1).reshape(-1, 3); j, i = np.meshgrid(np.arange(k - 1), np.arange(n), indexing='ij'); j, i = j.ravel(), i.ravel(); e = (i + 1) % n
    F = np.stack([j * n + i, (j + 1) * n + i, (j + 1) * n + e, j * n + e], 1); m = metres(mat) if mat != 'glass' else 1; R = max(q[:, 0].max(), 1e-3); rep = max(1, round(2 * PI * R / m)); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]) / m; o, w = rnd(), rnd()
    uv = np.stack([np.stack([i / n * rep, L[j]], 1), np.stack([i / n * rep, L[j + 1]], 1), np.stack([(i + 1) / n * rep, L[j + 1]], 1), np.stack([(i + 1) / n * rep, L[j]], 1)], 1) + np.array([o, w])
    seed = rnd(0, 90)
    if rough: V = V + noise3(V * 9 + seed) * rough
    if shape: V = shape(V)
    c = np.ones(len(V)) if col is None else np.asarray([col(*x) for x in V]); c = (c.T * (1 + 0.16 * fbm(V * 7 + seed))).T
    if light: turn = np.zeros(k); t = _norm(np.diff(q, axis=0)); turn[1:-1] = np.clip(t[:-1, 0] * t[1:, 1] - t[:-1, 1] * t[1:, 0], 0, 1); c = (c.T * (1 + light * np.repeat(turn, n))).T
    # Poles: each ring point at the middle is its own, so join them for smooth caps.
    T = np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]]); U = np.concatenate([uv[:, [0, 1, 2]], uv[:, [0, 2, 3]]]); N = weld_normals(V, T, crease)
    with at(p, r):
        emit(V, T, mat, dye, N=N, uv=U, col=c, var=var)
        if both: emit(V, T[:, ::-1], mat, dye, N=-N[:, ::-1], uv=U[:, ::-1], col=c, var=0)
def weld_normals(V, T, crease):
    _, back = np.unique(np.round(V, 6), axis=0, return_inverse=True); back = back.ravel(); W = np.zeros((back.max() + 1, 3)); W[back] = V; return smooth_normals(W, back[T], crease)
def tube(pts, r=0.01, mat='iron', dye=None, n=10, soft=6, closed=False, var=0.08, squash=None, col=None, rough=0.0):
    """A bar, rope or branch. r: one number, or one for each point. squash: (across, up) for flat straps."""
    pts = np.asarray(pts, float); r = np.broadcast_to(np.asarray(r, float), len(pts)) if np.ndim(r) == 0 else np.asarray(r, float)
    if S.low: n = max(4, n // 2)
    full = np.concatenate([pts, r[:, None]], 1)
    if closed: full = np.concatenate([full, full[:1]])
    q = spline(full, soft) if soft else full; P, R = q[:, :3], np.maximum(q[:, 3], 1e-5); k = len(P); t = _norm(np.gradient(P, axis=0))
    if closed: t[0] = t[-1] = _norm(P[1] - P[-2])
    ref = np.array([0, 1.0, 0]) if abs(t[0][1]) < 0.9 else np.array([1.0, 0, 0]); u = _norm(np.cross(t[0], ref)); us = [u]
    for i in range(1, k): u = _norm(us[-1] - t[i] * np.dot(us[-1], t[i])); us.append(u)
    U = np.array(us); W = np.cross(t, U)
    if closed:
        turn = math.atan2(np.dot(np.cross(U[-1], U[0]), t[0]), np.dot(U[-1], U[0])); g = np.linspace(0, turn, k)[:, None]; U = U * np.cos(g) + np.cross(t, U) * np.sin(g); W = np.cross(t, U)
    a = np.arange(n) / n * 2 * PI; sx, sy = squash or (1, 1); V = (P[:, None] + (U[:, None] * np.cos(a)[None, :, None] * sx + W[:, None] * np.sin(a)[None, :, None] * sy) * R[:, None, None]).reshape(-1, 3)
    if rough: V = V + noise3(V * 30 + rnd(0, 50)) * rough
    j, i = np.meshgrid(np.arange(k - 1), np.arange(n), indexing='ij'); j, i = j.ravel(), i.ravel(); e = (i + 1) % n; F = np.stack([j * n + i, j * n + e, (j + 1) * n + e, (j + 1) * n + i], 1)
    m = metres(mat) if mat != 'glass' else 1; rep = max(0.25, round(2 * PI * R.max() / m * 4) / 4); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]) / m; o = rnd()
    uv = np.stack([np.stack([i / n * rep, L[j]], 1), np.stack([(i + 1) / n * rep, L[j]], 1), np.stack([(i + 1) / n * rep, L[j + 1]], 1), np.stack([i / n * rep, L[j + 1]], 1)], 1) + o
    c = None if col is None else np.repeat(np.interp(np.linspace(0, 1, k), np.linspace(0, 1, len(col)), col), n)
    T = np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]]); emit(V, T, mat, dye, N=weld_normals(V, T, 60), uv=np.concatenate([uv[:, [0, 1, 2]], uv[:, [0, 2, 3]]]), col=c, var=var)
    if not closed:
        for end, s in ((0, -1), (k - 1, 1)):
            if R[end] < 2e-4: continue
            ring_ = V[end * n:end * n + n]; C = np.concatenate([ring_, [P[end] + t[end] * s * R[end] * 0.35]]); f = np.array([[x, (x + 1) % n, n] if s > 0 else [(x + 1) % n, x, n] for x in range(n)]); emit(C, f, mat, dye, col=None if c is None else np.full(n + 1, c[end * n]), crease=70, var=0)
def hoop(R, r, p=(0, 0, 0), rot=(0, 0, 0), mat='iron', dye=None, n=8, around=32, squash=None, arc=None):
    """A ring lying flat (about y). `arc`: (from, to) for a part of one."""
    if S.low: around = max(8, around // 3)
    a, b = arc or (0, 2 * PI); t = np.linspace(a, b, around + (1 if arc else 0), endpoint=bool(arc))
    with at(p, rot): tube(np.stack([np.cos(t) * R, 0 * t, np.sin(t) * R], 1), r, mat, dye, n=n, soft=0, closed=not arc, squash=squash)
def plate(pts, thick, p=(0, 0, 0), r=(0, 0, 0), mat='iron', dye=None, b=0.002, var=0.08, holes=(), light=0.3, dome=0.0):
    """A flat shape in x and y (counter-clockwise), `thick` in z about its middle, with worn edges."""
    q = np.asarray(pts, float)
    if ((q[:, 0] * np.roll(q[:, 1], -1) - np.roll(q[:, 0], -1) * q[:, 1]).sum()) < 0: q = q[::-1]
    n = len(q); b = 0 if S.low else min(b, thick * 0.45); d1 = _norm(q - np.roll(q, 1, 0)); d2 = _norm(np.roll(q, -1, 0) - q); n1 = np.stack([d1[:, 1], -d1[:, 0]], 1); n2 = np.stack([d2[:, 1], -d2[:, 0]], 1); mit = n1 + n2; mit = mit / np.maximum((mit * n1).sum(1, keepdims=True), 0.35)
    inn = q - mit * b; h = thick / 2; rings = [(inn, h), (q, h - b), (q, -h + b), (inn, -h)] if b else [(q, h), (q, -h)]
    V = np.concatenate([np.concatenate([x, np.full((n, 1), z)], 1) for x, z in rings]); i = np.arange(n); e = (i + 1) % n; F = [np.stack([k * n + i, (k + 1) * n + i, (k + 1) * n + e, k * n + e], 1) for k in range(len(rings) - 1)]; F = np.concatenate(F); T = np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]])
    cap = np.array(tessellate_polygon([[Vector((*x, 0)) for x in rings[0][0]]])); f = rings[0][0]; g, w = f[cap[:, 1]] - f[cap[:, 0]], f[cap[:, 2]] - f[cap[:, 0]]; ar = g[:, 0] * w[:, 1] - g[:, 1] * w[:, 0]; cap = np.where(ar[:, None] < 0, cap[:, ::-1], cap)
    T = np.concatenate([T, cap, cap[:, ::-1] + (len(rings) - 1) * n]); c = np.ones(len(V))
    if b: c[n:3 * n] += light
    c *= 1 + 0.2 * fbm(V * 12 + rnd(0, 50))
    if dome: V[:, 2] += dome * (1 - np.clip(((V[:, 0] - V[:, 0].mean()) / np.ptp(V[:, 0]) * 2) ** 2 + ((V[:, 1] - V[:, 1].mean()) / np.ptp(V[:, 1]) * 2) ** 2, 0, 1))
    with at(p, r): emit(V, T, mat, dye, col=c, crease=30, var=var)
def sheet(fn, nu, nv, mat='linen', dye=None, thick=0.002, var=0.06, col=None, one=False, scale=None, crease=180):
    """Cloth, paper or a leaf: fn(u, v) gives x, y, z for u and v from 0 to 1. Seen from both sides."""
    if S.low: nu, nv = max(1, nu // 3), max(1, nv // 3)
    u, v = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1), indexing='ij'); u, v = u.ravel(), v.ravel(); V = np.stack([np.broadcast_to(np.asarray(x, float), u.shape) for x in fn(u, v)], 1)
    i, j = np.meshgrid(np.arange(nu), np.arange(nv), indexing='ij'); a = (i * (nv + 1) + j).ravel(); F = np.stack([a, a + nv + 1, a + nv + 2, a + 1], 1); T = np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]])
    G = V.reshape(nu + 1, nv + 1, 3); m = metres(mat) if mat != 'glass' else 1; lu = np.linalg.norm(np.diff(G, axis=0), axis=2).sum(0).mean() / m; lv = np.linalg.norm(np.diff(G, axis=1), axis=2).sum(1).mean() / m
    if scale: lu, lv = lu * scale, lv * scale
    U = (np.stack([u * lu, v * lv], 1) + rnd())[T]; N = smooth_normals(V, T, crease); c = np.ones(len(V)) if col is None else np.asarray(col(u, v), float)
    emit(V, T, mat, dye, N=N, uv=U, col=c, var=var)
    if not one:
        Nv = np.zeros_like(V); np.add.at(Nv, T.ravel(), N.reshape(-1, 3)); B = V - _norm(Nv) * thick; emit(B, T[:, ::-1], mat, dye, N=-N[:, ::-1], uv=U[:, ::-1], col=c * 0.92, var=0)
        rim = np.concatenate([a_ for a_ in (np.arange(nv + 1), np.arange(1, nu + 1) * (nv + 1) + nv, (nu * (nv + 1) + np.arange(nv))[::-1], (np.arange(1, nu) * (nv + 1))[::-1])]); k = len(rim)
        if thick > 0.0015 and not S.low: R = np.concatenate([V[rim], B[rim]]); q = np.arange(k); e = (q + 1) % k; emit(R, np.stack([q, e, e + k, q + k], 1), mat, dye, col=np.concatenate([c[rim], c[rim]]), crease=60, var=0)
def ball(size, p=(0, 0, 0), r=(0, 0, 0), mat='plain', dye=None, n=20, lump=0.0, freq=3.0, var=0.1, shape=None, col=None, light=0.0):
    """An ellipsoid; `lump` makes it uneven by that part of its size."""
    if S.low: n = max(6, n // 3)
    size = np.broadcast_to(np.asarray(size, float), 3); k = max(3, n // 2); a = np.arange(n) / n * 2 * PI; b = np.linspace(-PI / 2, PI / 2, k + 1); V = np.stack([np.cos(b)[:, None] * np.cos(a), np.repeat(np.sin(b)[:, None], n, 1), np.cos(b)[:, None] * np.sin(a)], -1).reshape(-1, 3); seed = rnd(0, 90); f = fbm(V * freq * 0.5 + seed)
    j, i = np.meshgrid(np.arange(k), np.arange(n), indexing='ij'); j, i = j.ravel(), i.ravel(); e = (i + 1) % n; F = np.stack([j * n + i, (j + 1) * n + i, (j + 1) * n + e, j * n + e], 1); V = V * (1 + lump * f)[:, None] * size
    if shape: V = shape(V)
    T = np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]]); m = metres(mat) if mat != 'glass' else 1; rep = max(1, round(2 * PI * size.max() / m)); c = 1 + 0.22 * f if col is None else np.asarray(col(V), float)
    U = np.stack([np.stack([x, y], 1) for x, y in ((i / n * rep, j / k * size[1] * PI / m), (i / n * rep, (j + 1) / k * size[1] * PI / m), ((i + 1) / n * rep, (j + 1) / k * size[1] * PI / m), ((i + 1) / n * rep, j / k * size[1] * PI / m))], 1) + seed
    with at(p, r): emit(V, T, mat, dye, N=weld_normals(V, T, 80), uv=np.concatenate([U[:, [0, 1, 2]], U[:, [0, 2, 3]]]), col=c, var=var)
def nail(p, r=(0, 0, 0), size=0.009, mat='iron', dye='#4a4a4c'):
    """A forged nail head looking along +z before it is turned. Left out of light versions."""
    if S.low: return
    n = 6; a = np.arange(n) / n * 2 * PI + rnd(0, 1); V = np.concatenate([np.stack([np.cos(a) * size, np.sin(a) * size, 0 * a], 1), np.stack([np.cos(a) * size * 0.75, np.sin(a) * size * 0.75, 0 * a + size * 0.4], 1), [[0, 0, size * 0.65]]]); i = np.arange(n); e = (i + 1) % n
    F = np.concatenate([np.stack([i, e, e + n], 1), np.stack([i, e + n, i + n], 1), np.stack([i + n, e + n, 0 * i + 2 * n], 1)])
    with at(p, r): emit(V, F, mat, dye, crease=30, var=0.2)
def rivet(p, r=(0, 0, 0), size=0.012, mat='iron polish=0.4', dye='#5a5a5c'):
    if S.low: return
    ball((size, size, size * 0.6), p, r, mat, dye, n=8, var=0.15)
def coin(p, r=(0, 0, 0), size=0.022, mat='gold polish=0.5', dye='#c08a30', thick=0.004): lathe([(0, -thick / 2), (size * 0.93, -thick / 2), (size, -thick * 0.3), (size, thick * 0.3), (size * 0.93, thick / 2), (size * 0.82, thick / 2), (size * 0.78, thick * 0.3), (size * 0.4, thick * 0.3), (size * 0.3, thick * 0.55), (0, thick * 0.6)] if not S.low else [(0, -thick / 2), (size, -thick / 2), (size, thick / 2), (0, thick / 2)], p, r, mat, dye, n=18, var=0.2)

# ---- a finished node
def _shade(prims, reach, rays, strength, walls):
    solid = [x for x in prims if not x[0].startswith('glass')]
    if not solid: return
    P = np.concatenate([x[1] for x in solid]).reshape(-1, 3); T = np.arange(len(P)).reshape(-1, 3)
    if walls: W = np.asarray(walls, float).reshape(-1, 3); T = np.concatenate([T, np.arange(len(W)).reshape(-1, 3) + len(P)]); allp = np.concatenate([P, W])
    else: allp = P
    tree = BVHTree.FromPolygons(allp.tolist(), T.tolist()); N = np.concatenate([x[2] for x in solid]).reshape(-1, 3)
    key = np.concatenate([np.round(P * 500), np.round(N * 5)], 1).astype(np.int32); _, first, back = np.unique(key, axis=0, return_index=True, return_inverse=True); back = back.ravel()
    dirs = np.array([(math.cos(i * 2.39996) * math.sqrt(1 - ((i + 0.5) / rays) ** 2), math.sin(i * 2.39996) * math.sqrt(1 - ((i + 0.5) / rays) ** 2), (i + 0.5) / rays) for i in range(rays)]); out = np.empty(len(first))
    n = N[first]; ref = np.where(np.abs(n[:, 1:2]) < 0.9, [[0, 1.0, 0]], [[1.0, 0, 0]]); u = _norm(np.cross(n, ref)); v = np.cross(n, u); start = P[first] + n * 0.002; cast = tree.ray_cast
    for i in range(len(first)):
        D = dirs[:, :1] * u[i] + dirs[:, 1:2] * v[i] + dirs[:, 2:] * n[i]; s = Vector(start[i]); dark = 0.0
        for k in range(rays):
            hit = cast(s, D[k], reach)[3]
            if hit is not None: dark += (1 - hit / reach) * dirs[k, 2]
        out[i] = 1 - strength * min(1.0, dark / (rays * 0.5) * 1.2)
    a = out[back].reshape(-1, 3); k = 0
    for x in solid: m = len(x[1]); x[4] = x[4] * a[k:k + m, :, None]; k += m
FLOOR = [[-9, 0, -9], [-9, 0, 9], [9, 0, 9], [-9, 0, -9], [9, 0, 9], [9, 0, -9]]
def back(z): return [[-9, -9, z], [9, -9, z], [9, 9, z], [-9, -9, z], [9, 9, z], [-9, 9, z]]
ONLY = [a for a in sys.argv[1:] if not a.startswith('-')]
@contextmanager
def node(name, floor=True, wall=None, reach=0.22, rays=28, strength=0.8, grime=0.0):
    """Collects what is laid inside. `floor` and `wall` (its z) cast shade on it too; `grime` darkens the foot."""
    import time; t = time.time(); S.prims, S.flames, S.stack, S.tone = [], [], [np.eye(4)], np.ones(3); S.rng = random.Random(name.replace('@low', '')); yield
    if grime:
        for x in S.prims: x[4] = x[4] * (1 - grime * np.clip(1 - x[1][..., 1] / 0.16, 0, 1) ** 1.5 * (0.6 + 0.6 * np.abs(noise(x[1] * 7))))[..., None]
    _shade(S.prims, reach, 10 if S.low else rays, strength, (FLOOR if floor else []) + (back(wall) if wall is not None else []))
    S.nodes[name] = (S.prims, S.flames); print(f'{name}: {sum(len(x[1]) for x in S.prims)} triangles, {time.time() - t:.1f} s', flush=True)
def both(name, fn, **k):
    if ONLY and not any(name.startswith(x) for x in ONLY): return
    for S.low in (False, True):
        with node(name + ('@low' if S.low else ''), **k): fn()
    S.low = False
def write(file):
    """One GLB as gfx.ts reads it. When only some nodes were made, the others are kept as they are in the file."""
    path = os.path.join(OUT, file + '.glb'); os.makedirs(OUT, exist_ok=True); blob, views, acc, meshes, nodes, mats = bytearray(), [], [], [], [], []
    def add(a, kind, comp, target, norm=False, stride=0):
        while len(blob) % 4: blob.append(0)
        views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': a.nbytes, 'target': target, **({'byteStride': stride} if stride else {})}); blob.extend(a.tobytes()); x = {'bufferView': len(views) - 1, 'componentType': comp, 'count': len(a), 'type': kind, **({'normalized': True} if norm else {})}
        if kind == 'VEC3' and comp == 5126 and target == 34962 and not norm: x['min'], x['max'] = a.min(0).tolist(), a.max(0).tolist()
        acc.append(x); return len(acc) - 1
    total = 0; made = dict(S.nodes); old = {}
    if ONLY and os.path.exists(path): old = {k: v for k, v in _read(path).items() if k not in made}
    for name, (prims, flames) in sorted({**old, **made}.items()):
        by, out = {}, []
        for x in prims: by.setdefault(x[0], []).append(x)
        for mat, all_ in by.items():
            row = np.concatenate([np.concatenate([x[k] for x in all_]).reshape(-1, w) for k, w in ((1, 3), (2, 3), (3, 2), (4, 3))], 1).astype(np.float32); total += len(row) // 3
            _, first, inv = np.unique(np.round(row, 4), axis=0, return_index=True, return_inverse=True); q = row[first]
            if mat not in mats: mats.append(mat)
            nrm = np.zeros((len(q), 4), np.int16); nrm[:, :3] = np.round(np.clip(q[:, 3:6], -1, 1) * 32767); uv = q[:, 6:8].copy(); uv[:, 1] = 1 - uv[:, 1]
            out.append({'attributes': {'POSITION': add(np.ascontiguousarray(q[:, :3]), 'VEC3', 5126, 34962), 'NORMAL': add(nrm, 'VEC3', 5122, 34962, True, 8), 'TEXCOORD_0': add(uv, 'VEC2', 5126, 34962), 'COLOR_0': add(np.ascontiguousarray(q[:, 8:11]), 'VEC3', 5126, 34962)}, 'indices': add(inv.ravel().astype(np.uint32), 'SCALAR', 5125, 34963), 'material': mats.index(mat)})
        if flames:
            if 'flame' not in mats: mats.append('flame')
            f = np.array([[p, p + [0, h, 0], p] for p, h in flames], np.float32).reshape(-1, 3); out.append({'attributes': {'POSITION': add(f, 'VEC3', 5126, 34962)}, 'material': mats.index('flame')})
        meshes.append({'primitives': out}); nodes.append({'name': name, 'mesh': len(meshes) - 1})
    while len(blob) % 4: blob.append(0)
    js = json.dumps({'asset': {'version': '2.0'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': meshes, 'materials': [{'name': m} for m in mats], 'accessors': acc, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]}, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
    with open(path, 'wb') as f: f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(blob))); f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js); f.write(struct.pack('<II', len(blob), 0x004E4942)); f.write(blob)
    print(f'{file}.glb {os.path.getsize(path) / 1e6:.1f} MB, {total} triangles, {len(nodes)} nodes'); S.nodes = {}
def _read(path):
    d = open(path, 'rb').read(); n = struct.unpack_from('<I', d, 12)[0]; g = json.loads(d[20:20 + n]); b = 28 + n; out = {}
    def get(i):
        a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; o = b + v['byteOffset']
        if a['componentType'] == 5122: return np.frombuffer(d, np.int16, a['count'] * 4, o).reshape(-1, 4)[:, :3] / 32767.0
        w = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]; return np.frombuffer(d, np.uint32 if a['componentType'] == 5125 else np.float32, a['count'] * w, o).reshape(-1, w)
    for x in g['nodes']:
        prims, flames = [], []
        for p in g['meshes'][x['mesh']]['primitives']:
            mat = g['materials'][p['material']]['name']; A = p['attributes']; P = get(A['POSITION'])
            if mat == 'flame': flames += [(q[0].astype(float), float(q[1][1] - q[0][1])) for q in P.reshape(-1, 3, 3)]; continue
            i = get(p['indices']).ravel(); uv = get(A['TEXCOORD_0']).copy(); uv[:, 1] = 1 - uv[:, 1]; prims.append([mat, *(np.asarray(k, float)[i].reshape(-1, 3, k.shape[1]) for k in (P, get(A['NORMAL']), uv, get(A['COLOR_0'])))])
        out[x['name']] = (prims, flames)
    return out
