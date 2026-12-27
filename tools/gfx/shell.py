"""The player's own building: floors, walls, ceilings, windows, facade, roof, yard and fences, and the rug.

    python tools/gfx/shell.py        writes shell.glb, and shell_low.glb with the same nodes for low graphics

Every board, stone and shingle is laid on its own. Sizes come from src/sim/layout.ts and must be changed here when they change there.
Points are the game's: x right, y up, z towards the street, in metres.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *

LOW = False
HEIGHT, FRONT, EAST = 3.4, 7, 9
DOORS = dict(front=(-2.8, -1.2), store=(-1, 0.4), yard=(5.9, 7.3), side=(-7.2, -5.8), work=(-7.1, -5.7))
FRONT_WINDOWS, EAST_WINDOWS = (1.2, 4, 6.8), (0.9, 4.4)
HATCH = (-0.95, 0.35, -8.65, -7.55)
LAMPS = [(-2.6, 0.6), (5.3, 0.9), (2.2, 4.3), (-2.4, -6.4), (-8.4, -5.9)]
rng = np.random.default_rng(41)
X, Y, Z = np.eye(3)
norm = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
rand = lambda a, b: float(rng.uniform(a, b))
pick = lambda *a: a[int(rng.integers(len(a)))]

# ---- noise -------------------------------------------------------------------------------------------------
_table = np.random.default_rng(3).random(1 << 16).astype(np.float32)
def _cell(i): return _table[(i[..., 0] * 7919 + i[..., 1] * 104729 + i[..., 2] * 1299709) & 0xffff]
def noise(p, scale=1.0, seed=0, octaves=3):
    """Smooth noise from about -1 to 1 at points in metres."""
    p = np.asarray(p, float) * scale + seed * 13.37; out, amp, total = 0, 1.0, 0
    for _ in range(octaves):
        i = np.floor(p).astype(np.int64); f = p - i; f = f * f * (3 - 2 * f); v = 0
        for c in range(8):
            o = np.array([c & 1, c >> 1 & 1, c >> 2]); v = v + _cell(i + o) * np.prod(np.where(o, f, 1 - f), -1)
        out = out + (v * 2 - 1) * amp; total += amp; amp *= 0.5; p = p * 2.03 + 5.1
    return out / total * 1.5
def step(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

# ---- light and dirt that gather in a room -------------------------------------------------------------------
def dirt(P, N, room):
    """What years of feet, smoke and damp have done, and shade where walls, floor and ceiling meet."""
    k = np.ones(P.shape[:-1] + (3,)); x, y, z = P[..., 0], P[..., 1], P[..., 2]
    if room is None: return k
    low = np.exp(-np.maximum(y, 0) / 0.3) * np.clip(1 - np.abs(N[..., 1]), 0, 1); n = noise(P, 2.2, 5)
    k *= 1 - (low * (0.42 + 0.3 * n))[..., None] * np.array([0.85, 1, 1.12])
    if len(room) == 4:
        x0, x1, z0, z1 = room
        for d, a in ((x - x0, 0), (x1 - x, 0), (y, 1), (HEIGHT - y, 1), (z - z0, 2), (z1 - z, 2)): k *= (1 - 0.5 * np.exp(-np.maximum(d, 0) / 0.2) * np.clip(1 - np.abs(N[..., a]) * 1.2, 0, 1))[..., None]
        for lx, lz in LAMPS: k *= 1 - (0.62 * np.exp(-((x - lx) ** 2 + (z - lz) ** 2) / 0.42) * step(2.6, 3.3, y))[..., None]
        fx, fz = -10.8, -8.6; k *= 1 - (0.6 * np.exp(-((x - fx) ** 2 + (z - fz) ** 2) / 1.3) * step(0.6, 1.8, y))[..., None]
    else: k *= 1 - (step(2.7, 3.4, y) * step(3.7, 3.4, y) * 0.35)[..., None]
    return np.maximum(k, 0.05)

# ---- pieces -----------------------------------------------------------------------------------------------
class Node:
    """Gathers grids of points by material and hands them to Blender as one object."""
    def __init__(s, name, room=None): s.name, s.room, s.parts, s.count = name, room, {}, 0
    def grid(s, mat, P, uv, colour, out=None, keep=None, ring=False, normals=None):
        """A sheet of points P[rows, columns, 3]. `out`: the way it faces, or a point it faces away from when `ring`."""
        P = np.asarray(P, float); m, n = P.shape[:2]
        if normals is None:
            du = np.gradient(P, axis=1); dv = np.gradient(P, axis=0)
            if ring: du[:, 0] = du[:, -1] = (P[:, 1] - P[:, -2]) / 2
            N = norm(np.cross(du, dv))
        else: N = normals
        look = (P - P.mean(1, keepdims=True)) if ring else np.asarray(out, float); flip = np.sum(N * look) < 0
        if normals is not None: flip = np.sum(np.cross(P[0, 1] - P[0, 0], P[1, 0] - P[0, 0]) * N[0, 0]) < 0
        elif flip: N = -N
        i = np.arange((m - 1) * (n - 1)).reshape(m - 1, n - 1); r, c = np.divmod(i.ravel(), n - 1); a = r * n + c; F = np.stack([a, a + 1, a + n + 1, a + n], 1)
        if keep is not None: F = F[keep.ravel()]
        if flip: F = F[:, ::-1]
        C = np.broadcast_to(np.asarray(colour, float), P.shape) * dirt(P, N, s.room)
        s.add(mat, P.reshape(-1, 3), N.reshape(-1, 3), np.asarray(uv, float).reshape(-1, 2), C.reshape(-1, 3), F)
    def add(s, mat, P, N, uv, C, F):
        q = s.parts.setdefault(mat, dict(n=0, P=[], N=[], uv=[], C=[], F=[])); q['P'].append(P); q['N'].append(N); q['uv'].append(uv); q['C'].append(C); q['F'].append(F + q['n']); q['n'] += len(P)
    def done(s):
        P, N, UV, C, F, M, at = [], [], [], [], [], [], 0; me = bpy.data.meshes.new(s.name)
        for k, (mat, q) in enumerate(s.parts.items()):
            me.materials.append(material(mat)); f = np.concatenate(q['F']); P += q['P']; N += q['N']; UV += q['uv']; C += q['C']; F.append(f + at); M.append(np.full(len(f), k)); at += q['n']
        P, N, UV, C, F, M = (np.concatenate(a) for a in (P, N, UV, C, F, M)); turn = lambda a: np.stack([a[:, 0], -a[:, 2], a[:, 1]], 1)
        me.vertices.add(len(P)); me.vertices.foreach_set('co', turn(P).astype(np.float32).ravel()); real = np.ones(F.shape, bool); real[:, 3] = F[:, 3] != F[:, 2]; loops = F[real]; size = real.sum(1)  # a corner given twice makes a triangle
        me.loops.add(len(loops)); me.loops.foreach_set('vertex_index', loops.astype(np.int32)); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', (np.cumsum(size) - size).astype(np.int32)); me.polygons.foreach_set('material_index', M.astype(np.int32)); me.polygons.foreach_set('use_smooth', np.ones(len(F), bool))
        me.uv_layers.new(name='UVMap').data.foreach_set('uv', UV[loops].astype(np.float32).ravel())
        me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', np.hstack([np.clip(C, 0, 1), np.ones((len(C), 1))]).astype(np.float32).ravel())
        me.update(); me.normals_split_custom_set_from_vertices(turn(N).astype(np.float32))
        o = bpy.data.objects.new(s.name, me); bpy.context.collection.objects.link(o); s.parts = {}; print(f'  {s.name}: {int((size - 2).sum())} triangles', flush=True); return o

def boards(u, v, k, length, mirror, metres=1.0):
    """Lays plank k of the timber picture on a face: u from 0 to 1 across it, v in metres along it."""
    return np.stack([(k + 0.03 + 0.94 * (1 - u if mirror else u)) / 8, v / length], -1)

def plank(node, O, A, B, N, L, W, T, tint=(1, 1, 1), mat='timber', r=0.006, rough=0.002, crack=None, wear=0.35, ends=True, bow=0.0, cup=0.0, step_=0.16, across=3, arch=0.0, lift=None, worn=None, shape=None):
    """A board seen from one side: from O, along A for L, across B for W, standing out along N by T. Its edges and ends run back down to O's plane."""
    O, A, B, N = (np.asarray(q, float) for q in (O, A, B, N)); r = min(r, W * 0.3, T * 0.8); seed = rand(0, 90); cr = crack if crack is not None else (rand(0, 1) < 0.4)
    if LOW: q, d, cr = np.array([0, 0, 1, 1]) * W, np.array([-T, 0, 0, -T]), False
    else:
        mid = list(np.linspace(r, W - r, across + 2)[1:-1]); c0 = rand(0.25, 0.75) * W
        if cr: mid = sorted([m for m in mid if abs(m - c0) > 0.012] + [c0 - 0.005, c0, c0 + 0.005])
        q = np.array([0, 0, 0.3 * r, r, *mid, W - r, W - 0.3 * r, W, W]); d = np.array([-T, -r, -0.3 * r, *[0] * (len(mid) + 2), -0.3 * r, -r, -T])
    if LOW: s = np.linspace(0, L, 5 if arch else 2); e = np.zeros(len(s)); s = np.concatenate([[0], s, [L]]) if ends else s; e = np.concatenate([[1], e, [1]]) if ends else e
    else:
        inner = np.linspace(r, L - r, max(2, int(L / step_) + 1)); s, e = (np.concatenate([[0, 0], inner, [L, L]]), np.concatenate([[1, r / T], np.zeros(len(inner)), [r / T, 1]])) if ends else (np.linspace(0, L, max(2, int(L / step_) + 1)), 0)
        if not ends: e = np.zeros(len(s))
    S, Q = np.meshgrid(s, q, indexing='ij'); H = np.minimum(d[None], -T * e[:, None]); u, t = Q / W, S / L
    P = O + S[..., None] * A + (Q + bow * np.sin(np.pi * t) + arch * 4 * t * (1 - t))[..., None] * B; top = H > -T * 0.95
    n1 = 0 if LOW else noise(P + seed, 3.0, 1, 2); H = H + top * (rough * n1 + cup * (np.abs(2 * u - 1) ** 2 - 0.4))
    shade = np.ones(P.shape[:2]) * rand(0.86, 1.12)
    if not LOW:
        wane = noise(P + seed, 5, 2, 2); side = (Q < r * 0.9) | (Q > W - r * 0.9); P = P + ((np.where(u < 0.5, 1, -1) * side * (0.35 + 0.65 * wane) * min(0.004, W * 0.03)))[..., None] * B
        if cr:
            a, b = sorted((rand(-0.1, 0.8), rand(0.2, 1.1))); deep = step(a, a + 0.12, t) * step(b, b - 0.12, t) * (np.abs(Q - c0) < 0.001) * top; H = H - deep * min(0.009, T * 0.5); shade = shade * (1 - 0.72 * deep)
        edge = ((np.abs(Q - r) < 1e-6) | (np.abs(Q - W + r) < 1e-6)) & (H > -r * 1.5); shade = shade * (1 + wear * edge * (0.5 + 0.7 * np.clip(noise(P + seed, 9, 3, 2), 0, 1)))
        shade = shade * (1 + 0.16 * noise(P * (1, 1, 1) + seed, 1.7, 4, 3))
    shade = np.where(H < -T * 0.6, shade * 0.3, shade)
    if lift is not None: H = H + lift(P)
    P = P + (H + T)[..., None] * N
    if shape is not None: P = shape(P)
    c = np.asarray(tint, float) * shade[..., None]
    if worn is not None: c = c * worn(P)
    m = metres(mat); k = int(rng.integers(8)); wide = max(1.0, min(2.1, W / 0.125)); off = rand(0, 1)
    uv = boards(u, S + off, k, wide, rng.random() < 0.5) if mat == 'timber' else np.stack([Q / m + off, S / m + rand(0, 1)], -1)
    node.grid(mat, P, uv, c, out=N)

def timber(node, a, b, w, h, tint=(1, 1, 1), up=Y, r=0.018, rough=0.006, sag=0.0, skip=(), ends=True, cracks=2, step_=0.16, shape=None, point=0.0, wear=0.4):
    """A squared, hewn log from a to b: w across, h along `up`. Faces: 0 below, 1 right, 2 above, 3 left."""
    a, b, up = (np.asarray(q, float) for q in (a, b, up)); L = np.linalg.norm(b - a); t = (b - a) / L; s = norm(np.cross(t, up)); u = np.cross(s, t); seed = rand(0, 90); hw, hh = w / 2, h / 2; r = min(r, w * 0.3, h * 0.3)
    faces = [((-hw, -hh), (1, 0), w), ((hw, -hh), (0, 1), h), ((hw, hh), (-1, 0), w), ((-hw, hh), (0, -1), h)]; ring, kind, spans = [], [], []; split = rng.permutation([f for f in range(4) if f not in skip])[:0 if LOW else cracks]
    for f, (c, d, long) in enumerate(faces):
        q = [r, long / 2, long - r] if not LOW else []; c0 = rand(0.3, 0.7) * long
        if f in split: q = sorted([x for x in q if abs(x - c0) > 0.012] + [c0 - 0.005, c0, c0 + 0.005])
        start = len(ring); c, d = np.array(c), np.array(d); inn = -(c + d * long / 2); inn = inn / np.linalg.norm(inn); pull = np.array([d[0], d[1]]) * 0.3 * r + inn * 0.3 * r if not LOW else 0
        ring.append(c + pull); kind.append((f, 0, 1)); 
        for x in q: ring.append(c + d * x); kind.append((f, 2 if abs(x - c0) < 1e-9 and f in split else 0, 1 if x in (r, long - r) else 0))
        spans.append((start, long))
    ring = np.array(ring + [ring[0]]); kind = np.array(kind + [kind[0]]); M = (4 if sag else 2) if LOW else max(3, int(L / step_) + 1); v = np.linspace(0, L, M); V_, _ = np.meshgrid(v, ring[:, 0], indexing='ij'); q = v / L
    mid = a + v[:, None] * t + (np.sin(np.pi * q) * -sag)[:, None] * Y
    if not LOW: mid = mid + s * (np.sin(q * np.pi * rand(1, 2.4) + seed) * rough * 1.3)[:, None]
    P = mid[:, None] + ring[None, :, :1] * s + ring[None, :, 1:] * u; axis = mid[:, None]; shade = np.ones(P.shape[:2]) * rand(0.88, 1.1)
    if not LOW:
        way = norm(P - axis); P = P + way * (noise(P + seed, 4.5, 1, 2) * rough + noise(P + seed, 1.1, 6, 1) * rough * 0.8 - kind[None, :, 2] * np.clip(noise(P + seed, 2.0, 8, 2), 0, 1) * r * 0.9)[..., None]
        shade = shade * (1 + 0.18 * noise(P + seed, 1.5, 4, 3)) * (1 + wear * kind[None, :, 2] * (0.3 + 0.8 * np.clip(noise(P + seed, 7, 3, 2), 0, 1)))
        for f in split:
            i = np.nonzero((kind[:, 0] == f) & (kind[:, 1] == 2))[0]; x, y = sorted((rand(-0.1, 0.7), rand(0.3, 1.1))); deep = step(x, x + 0.1, q) * step(y, y - 0.1, q)
            P[:, i] -= way[:, i] * (deep * min(0.016, r))[:, None, None]; shade[:, i] *= (1 - 0.75 * deep)[:, None]
    if shape is not None: P = shape(P)
    P[:, -1] = P[:, 0]; du = np.gradient(P, axis=1); du[:, 0] = du[:, -1] = (P[:, 1] - P[:, -2]) / 2; N = norm(np.cross(du, np.gradient(P, axis=0))); N = N * np.sign(np.sum(N * (P - P.mean(1, keepdims=True))))
    c = np.asarray(tint, float) * shade[..., None]
    for f, (start, long) in enumerate(spans):
        if f in skip: continue
        end = spans[f + 1][0] if f < 3 else len(ring) - 1; i = slice(start, end + 1); across = np.linspace(0, 1, end + 1 - start) if LOW else np.linalg.norm(ring[i] - ring[start], axis=1) / np.linalg.norm(ring[end] - ring[start])
        uv = boards(np.broadcast_to(across, (M, end + 1 - start)), V_[:, i] + rand(0, 1), int(rng.integers(8)), max(1.0, min(2.2, long / 0.125)), rng.random() < 0.5); nn = N[:, i]
        if LOW: nn = np.broadcast_to(faces[f][1][1] * s - faces[f][1][0] * u, nn.shape) * (1)
        node.grid('timber', P[:, i], uv, c[:, i], normals=nn)
    if ends:
        for i, way in ((0, -t), (-1, t)):
            c0 = P[i].mean(0) + way * point; R = np.stack([P[i], c0 + (P[i] - c0) * 0.5 + way * 0.0, np.broadcast_to(c0, P[i].shape)]); k = c[i][None] * np.array([0.75, 0.6, 0.5])[:, None, None]
            uv = np.stack([0.02 + 0.08 * ((R - c0) @ s / w + 0.5), (R - c0) @ u + 0.3], -1); node.grid('timber', R, uv, k, normals=np.broadcast_to(way, R.shape) if not point else None, out=way)

def peg(node, O, N, r=0.012, high=0.006, tint=(0.75, 0.7, 0.65), mat='timber'):
    if LOW: return
    O, N = np.asarray(O, float), np.asarray(N, float); a = norm(np.cross(N, [0.31, 0.9, 0.23])); b = np.cross(N, a); k = np.linspace(0, 2 * np.pi, 6 if r < 0.007 else 9); c = np.cos(k)[:, None] * a + np.sin(k)[:, None] * b
    P = np.stack([O + c * r - N * 0.002, O + c * r * 0.5 + N * high, np.broadcast_to(O + N * high, c.shape)] if r < 0.007 else [O + c * r - N * 0.004, O + c * r + N * high * 0.7, O + c * r * 0.6 + N * high, np.broadcast_to(O + N * high, c.shape)]); node.grid(mat, P, np.stack([0.05 + (P - O) @ a * 1.5, (P - O) @ b], -1), tint, out=N)

_fine, _low = np.array([-1, -0.9, -0.68, -0.25, 0.25, 0.68, 0.9, 1]), np.array([-1, -0.72, 0.72, 1])
def stone(node, O, A, B, N, corners, bulge, depth, tint, mat='rock', fine=None, rough=0.006, soft=0.3, flat=0.32, shape=None):
    """One stone set in a wall or floor: four corners in the plane of A and B, standing `bulge` out along N and going `depth` back."""
    s = _low if LOW else (_fine if fine is None else fine); U, W_ = np.meshgrid(s, s); u, w = U * np.sqrt(1 - soft * W_ ** 2 / 2), W_ * np.sqrt(1 - soft * U ** 2 / 2); a, b = (u + 1) / 2, (w + 1) / 2; c = np.asarray(corners, float); seed = rand(0, 90)
    q = c[0] * ((1 - a) * (1 - b))[..., None] + c[1] * (a * (1 - b))[..., None] + c[2] * (a * b)[..., None] + c[3] * ((1 - a) * b)[..., None]; P = O + q[..., :1] * A + q[..., 1:] * B
    rim = np.clip((1 - U ** 6) * (1 - W_ ** 6), 0, 1) ** flat; size = min(np.ptp(c[:, 0]), np.ptp(c[:, 1])); H = -depth + (depth + bulge) * rim
    if not LOW:
        H = H + rim * (rough * noise(P + seed, 6, 1, 3) + (U * rand(-1, 1) + W_ * rand(-1, 1)) * rough * 0.8); e = np.maximum(np.abs(U), np.abs(W_)) > 0.5
        P = P + (e * noise(P + seed, 7, 2, 2) * size * 0.05)[..., None] * A + (e * noise(P + seed, 7, 3, 2) * size * 0.05)[..., None] * B
    P = P + H[..., None] * N
    if shape is not None: P = shape(P)
    m = metres(mat); uv = np.stack([q[..., 0], q[..., 1]], -1) / m; uv = (uv[..., ::-1] if rng.random() < 0.5 else uv) + rng.random(2)
    k = (0.42 + 0.58 * rim ** 1.5) * (1 if LOW else 1 + 0.12 * noise(P + seed, 5, 4, 2)); node.grid(mat, P, uv, np.asarray(tint) * k[..., None], out=N)

GREYS = [(0.95, 1.08, 1.3), (0.8, 0.95, 1.18), (1.0, 1.05, 1.15), (0.72, 0.82, 0.98), (0.95, 0.95, 0.98), (0.85, 0.98, 1.2)]
def rubble(node, O, A, N, L, H, holes=(), base=0.0, bulge=0.02, high=(0.15, 0.27), long=(0.2, 0.5), light=0.8, B=Y, mortar=(0.5, 0.46, 0.42), moss=0.0, shape=None, joint=0.007, back=True, gable=None):
    """A wall of rough stones in uneven courses: O at its foot, along A, facing N. Holes are (a0, a1, b0, b1)."""
    O, A, B, N = (np.asarray(q, float) for q in (O, A, B, N)); edges = sorted({0.0, H, *(h[3] for h in holes if h[3] < H), *(h[2] for h in holes if h[2] > 0)}); rows = []
    if LOW: high, long = tuple(x * 2 for x in high), tuple(x * 2 for x in long)
    for lo, hi in zip(edges, edges[1:]):
        n = max(1, round((hi - lo) / (sum(high) / 2))); w = rng.uniform(high[0], high[1], n); w = np.cumsum(w / w.sum() * (hi - lo)); rows += list(zip([lo, *(lo + w[:-1])], lo + w))
    j = joint / 2
    for lo, hi in rows:
        free = [(0, L)] if gable is None else [gable(hi)]
        for h in holes:
            if h[2] < hi - 1e-6 and h[3] > lo + 1e-6: free = [q for x, y in free for q in ((x, min(y, h[0])), (max(x, h[1]), y)) if q[1] - q[0] > 0.03]
        for x, y in free:
            n = max(1, round((y - x) / (sum(long) / 2))); w = rng.uniform(long[0], long[1], n); w = np.cumsum(w / w.sum() * (y - x)); cuts = [x, *(x + w)]; lean = rng.uniform(-0.03, 0.03, len(cuts)); lean[0] = lean[-1] = 0
            for i in range(len(cuts) - 1):
                parts = [(lo, hi)] if LOW or hi - lo < 0.2 or rng.random() > 0.22 else [(lo, (lo + hi) / 2 + rand(-0.02, 0.02)), ((lo + hi) / 2 + 0.0, hi)]
                for p0, p1 in parts:
                    a0, a1, w0, w1 = cuts[i] + j, cuts[i + 1] - j, lean[i], lean[i + 1]; t = lambda: rand(-0.008, 0.008)
                    c = [(a0 - w0 + abs(t()), p0 + j + t()), (a1 - w1 - abs(t()), p0 + j + t()), (a1 + w1 - abs(t()), p1 - j + t()), (a0 + w0 + abs(t()), p1 - j + t())]; green = moss * step(0.9, 0.0, p0 + base) + moss * 0.25
                    mat = 'moss' if rng.random() < green else 'rock'; tone = np.array(pick(*GREYS)) * light * rand(0.72, 1.12) * (1.0 if mat == 'rock' else 1.1)
                    stone(node, O, A, B, N, c, bulge * rand(0.5, 1.5), 0.03, tone, mat, shape=shape)
    if back: skin(node, 'lime', O, A, N, L, H, holes, 0.45 if LOW else 0.12, lambda P, a, b: -0.008 + (0 if LOW else 0.009 * noise(P, 5, 3, 2)), np.array(mortar) * light * 0.62, B=B, shape=shape, gable=gable)

def skin(node, mat, O, A, N, L, H, holes, res, deep, tint, B=Y, near=(), patches=(), shape=None, gable=None):
    """An uneven sheet with holes. `deep(P, a, b)` is how far each point stands out; round `near` (a0, a1, b0, b1) it is darker; `patches` (a, b, ra, rb) have fallen out."""
    O, A, B, N = (np.asarray(q, float) for q in (O, A, B, N))
    def lines(L, cut): 
        q = sorted({0.0, L, *(min(max(c, 0), L) for c in cut)}); return np.array(sorted({round(float(x), 5) for lo, hi in zip(q, q[1:]) if hi - lo > 1e-6 for x in np.linspace(lo, hi, max(1, int(np.ceil((hi - lo) / res))) + 1)}))
    la, lb = lines(L, [q for h in holes for q in h[:2]]), lines(H, [q for h in holes for q in h[2:]]); a, b = np.meshgrid(la, lb); keep = np.ones((len(lb) - 1, len(la) - 1), bool); ma, mb = (a[1:, 1:] + a[:-1, :-1]) / 2, (b[1:, 1:] + b[:-1, :-1]) / 2
    for h in holes: keep &= ~((ma > h[0]) & (ma < h[1]) & (mb > h[2]) & (mb < h[3]))
    if gable is not None: e = np.array([gable(y) for y in lb]); a = np.clip(a, e[:, :1], np.maximum(e[:, 1:], e[:, :1]))
    P0 = O + a[..., None] * A + b[..., None] * B; hole = np.zeros(a.shape); rim = np.zeros(a.shape)
    for pa, pb, ra, rb in patches:
        if LOW: break
        da, db = (a - pa) / ra, (b - pb) / rb; d = np.hypot(da, db); way = np.arctan2(db, da); R = 1 + 0.6 * noise(np.stack([np.cos(way) * 1.1, np.sin(way) * 1.1, np.full(a.shape, pa)], -1), 1.6, 7, 4); q = d / R; cell = res / min(ra, rb)
        inside = q < 1; snap = np.abs(q - 1) < cell * 0.62; new = np.where(snap, np.where(inside, 0.985, 1.01) / np.maximum(q, 1e-3), 1); P0 = P0 + ((new - 1) * (a - pa))[..., None] * A + ((new - 1) * (b - pb))[..., None] * B
        hole = np.maximum(hole, inside); rim = np.maximum(rim, np.exp(-np.maximum(q - 1, 0) * min(ra, rb) / 0.035) * ~inside)
    k = np.ones(a.shape)
    for h in near:
        d = np.hypot(np.maximum(np.maximum(h[0] - a, a - h[1]), 0), np.maximum(np.maximum(h[2] - b, b - h[3]), 0)); k *= 1 - 0.42 * np.exp(-d / 0.05)
    H_ = deep(P0, a, b) + rim * 0.004 - hole * 0.03; P = P0 + np.asarray(H_)[..., None] * N
    if shape is not None: P = shape(P)
    c = np.asarray(tint(P) if callable(tint) else np.broadcast_to(np.asarray(tint, float), P.shape)) * k[..., None] * (1 - 0.72 * hole)[..., None] * (1 + 0.2 * rim)[..., None]; m = metres(mat)
    node.grid(mat, P, np.stack([a, b], -1) / m + rng.random(2), c, out=N, keep=keep)

# ---- the building ------------------------------------------------------------------------------------------
# Timber is given as what it looks like: these multiply a pale old plank.
FLOORING, FRAME, CEILING, PANEL, OUT_FRAME = (0.46, 0.41, 0.36), (0.42, 0.35, 0.29), (0.5, 0.42, 0.34), (0.5, 0.4, 0.31), (0.3, 0.26, 0.23)
tone = lambda c, spread=0.12: np.array(c) * rand(1 - spread, 1 + spread) * np.array([1, rand(0.97, 1.03), rand(0.94, 1.04)])

PATHS = [[(-2, 7), (-2, 4.4), (1.5, 2.2), (4.15, 1.2)], [(4.15, 0.2), (4.15, 3.8)], [(5.95, -0.6), (5.95, 2.8), (6.6, -4)], [(-2, 4.4), (-0.6, 0), (-0.3, -4)], [(-4.35, -1.2), (-4.3, 2.4), (-2, 4.4)], [(-3, -2.4), (3.1, -2.4), (6.6, -4)]]
def trodden(P):
    """1 where most feet go, 0 where nobody walks."""
    q = P[..., [0, 2]]; best = np.full(q.shape[:-1], 9.0)
    for path in PATHS:
        for a, b in zip(path, path[1:]): a, b = np.array(a, float), np.array(b, float); t = np.clip((q - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1); best = np.minimum(best, np.linalg.norm(q - a - t[..., None] * (b - a), axis=-1))
    return np.exp(-(best / 0.62) ** 2) * (1 if LOW else np.clip(0.85 + 0.35 * noise(P, 1.6, 9), 0, 1.2))

def lay_boards(node, x0, x1, z0, z1, wide, long, y, T, tint, along='z', down=False, nails=True, worn=False):
    """Boards side by side with their ends staggered."""
    A, B = (Z, X) if along == 'z' else (X, Z); a0, a1, b0, b1 = (z0, z1, x0, x1) if along == 'z' else (x0, x1, z0, z1); N = -Y if down else Y; b = b0
    if LOW: wide, long = (wide[0] * 1.6, wide[1] * 1.6), (long[0] * 1.6, long[1] * 1.6)
    feet = (lambda P: (1 + trodden(P)[..., None] * np.array([0.55, 0.58, 0.64])) * (1 - 0.22 * (1 - trodden(P))[..., None])) if worn else None; dip = (lambda P: -0.004 * trodden(P)) if worn and not LOW else None
    while b < b1 - 0.02:
        w = rand(*wide); w = b1 - b if b1 - b - w < wide[0] * 0.6 else w; a = a0 - rand(0, long[0] * 0.8)
        while a < a1 - 0.02:
            l = rand(*long); p, q = max(a, a0), min(a + l, a1)
            if q - p > 0.12:
                lift = rand(-0.003, 0.003); O = A * (p + 0.002) + B * (b + 0.002) + Y * (y + (T if down else -T) + (-lift if down else lift)); c = tone(tint, 0.2)
                plank(node, O, A, B, N, q - p - rand(0.003, 0.007), w - rand(0.004, 0.009), T, c, r=0.0045, rough=0.0018, cup=rand(-0.002, 0.003), worn=feet, lift=dip, wear=0.3, step_=0.2 if worn else 0.5, across=3 if worn else 1)
                if nails and not LOW:
                    for e in (p + 0.05, q - 0.055, *([(p + q) / 2] if q - p > 1.8 else [])):
                        for d in (0.22, 0.78): O2 = A * (e + rand(-0.01, 0.01)) + B * (b + w * d + rand(-0.008, 0.008)) + Y * (y + lift + 0.0002); O2[1] -= 0.004 * float(trodden(O2[None])[0]) if worn else 0; peg(node, O2, N, 0.0055, 0.0016, (0.6, 0.55, 0.5), 'iron')
            a += l
        b += w

def panels(node, O, A, N, L, y0=0.13, y1=0.9):
    """Framed panelling: posts and rails with a raised field between them."""
    if L < 0.1: return
    n = max(1, round(L / 0.62)); w = L / n; s = 0.085; hi = y1 - y0
    for i in range(n + 1):
        a = min(max(i * w - s / 2, 0), L - s); c = tone(PANEL); plank(node, O + A * a + Y * y0, Y, A, N, hi, s, 0.026, c, r=0.006, rough=0.0012, ends=False, across=1, step_=0.25)
    for lo, hh in ((y0, 0.06), (y1 - 0.08, 0.08)): 
        for i in range(n): plank(node, O + A * (i * w + s / 2) + Y * lo, A, Y, N, w - s, hh, 0.024, tone(PANEL), r=0.006, rough=0.0012, ends=False, across=1, step_=0.3)
    for i in range(n):
        a0, a1, b0, b1 = i * w + s / 2 - 0.004, (i + 1) * w - s / 2 + 0.004, y0 + 0.055, y1 - 0.075; q = np.array([0, 0.5, 1]) if LOW else np.array([0, 0.045, 0.052, 0.5]); h = np.array([0.006, 0.02, 0.006]) if LOW else np.array([0.004, 0.0165, 0.02, 0.02])
        la, lb = (np.concatenate([lo + q[:-1], hi_ - q[::-1]]) if not LOW else lo + q * (hi_ - lo) for lo, hi_ in ((a0, a1), (b0, b1)))
        if not LOW: la[3 - 0], lb[3 - 0] = (a0 + a1) / 2, (b0 + b1) / 2
        ha = np.concatenate([h[:-1], h[::-1]]) if not LOW else h; a, b = np.meshgrid(la, lb); H = np.minimum(*np.meshgrid(ha, ha)); P = O + a[..., None] * A + b[..., None] * Y + H[..., None] * N
        k = int(rng.integers(7)); u = (a - a0) / (a1 - a0); node.grid('timber', P, np.stack([(k + 0.03 + u * 1.94) / 8, b / 1.6 + rand(0, 1)], -1), tone(np.array(PANEL) * 0.9)[None, None] * (0.6 + 0.4 * (H > 0.01))[..., None], out=N)
        for q_ in (y0 + 0.03, y1 - 0.04): peg(node, O + A * (i * w + s * 0.25) + Y * q_ + N * 0.025, N, 0.006, 0.002)

def brace(node, O, A, N, a0, b0, a1, b1, T, tint, W=0.13, arch=0.07):
    """A bent brace in the plane of a wall, from (a0, b0) to (a1, b1)."""
    d = np.array([a1 - a0, b1 - b0]); L = np.hypot(*d); d = d / L; t = d[0] * A + d[1] * Y; s = -d[1] * A + d[0] * Y; plank(node, O + A * a0 + Y * b0 - s * W / 2, t, s, N, L, W, T, tint, r=0.012, rough=0.004, arch=arch, step_=0.09, crack=True)

def window(node, x, plane, N, light, tilt=0.03, w=0.6, h=1.02, mid=0.32, y=1.95):
    """Two casements of leaded panes, seen from the side N looks to. Each pane sits a little askew, so each mirrors something else."""
    A = norm(np.cross(Y, N)); C = np.asarray(plane(x), float) + Y * y; dx, dy = (0.15, 0.225) if not LOW else (0.3, 0.45)
    def clip(poly):
        for ax, lim, sg in ((0, w / 2, 1), (0, -w / 2, -1), (1, h / 2, 1), (1, -h / 2, -1)):
            out = []
            for p, q in zip(poly, poly[1:] + poly[:1]):
                a, b = (lim - p[ax]) * sg, (lim - q[ax]) * sg
                if a >= 0: out.append(p)
                if a * b < 0: t = a / (a - b); out.append(tuple(p[i] + t * (q[i] - p[i]) for i in (0, 1)))
            poly = out
            if len(poly) < 3: return []
        return poly
    for side in (-1, 1):
        O = C + A * side * mid; n = int(w / dx) + 2; m = int(h / dy) + 2
        for i in range(-n, n + 1):
            for j in range(-m, m + 1):
                if (i + j) % 2: continue
                cx, cy = i * dx / 2, j * dy / 2; poly = clip([(cx - dx / 2, cy), (cx, cy - dy / 2), (cx + dx / 2, cy), (cx, cy + dy / 2)])
                if len(poly) < 3: continue
                nn = norm(N + A * rng.normal(0, tilt) + Y * rng.normal(0, tilt)); q = np.array(poly); mid_ = q.mean(0); P = O + q[:, :1] * A + q[:, 1:] * Y; P0 = O + mid_[0] * A + mid_[1] * Y; at = (side * mid + q[:, 0], q[:, 1]); c = np.array([light(side * mid + a, b) for a, b in q]) * rand(0.62, 1.2)
                fan = np.array([[0, k, k + 1, k + 1] for k in range(1, len(q) - 1)])
                if np.sum(np.cross(P[1] - P[0], P[2] - P[0]) * N) < 0: fan = fan[:, [0, 2, 1, 1]]
                node.poly('plain wet=0.6 glow=1', P, np.tile(nn, (len(q), 1)), q / 0.5 + rng.random(2), c, fan)
        # Lead between them, and iron bars tied across.
        if LOW: continue
        for sg in (-1, 1):
            for k in range(-12, 13):
                c0 = k * dx; d = np.array([dx / 2, sg * dy / 2]); d = d / np.hypot(*d); p = np.array([c0, 0.0]); lo, hi = -9, 9
                for ax, lim in ((0, w / 2), (1, h / 2)): t = sorted(((-lim - p[ax]) / d[ax], (lim - p[ax]) / d[ax])); lo, hi = max(lo, t[0]), min(hi, t[1])
                if hi - lo < 0.02: continue
                strip(node, O + (p[0] + d[0] * lo) * A + (p[1] + d[1] * lo) * Y, O + (p[0] + d[0] * hi) * A + (p[1] + d[1] * hi) * Y, N, 0.0055, 0.005, (0.55, 0.56, 0.6), 'iron')
        for b in (-0.17, 0.17): strip(node, O + A * -w / 2 + Y * b + N * 0.006, O + A * w / 2 + Y * b + N * 0.006, N, 0.006, 0.008, (0.5, 0.48, 0.46), 'iron')
def _poly(s, mat, P, N, uv, C, F): s.add(mat, P, N, uv, np.clip(C, 0, 1), F)
Node.poly = _poly
def strip(node, a, b, N, r, high, tint, mat):
    """A thin raised bar on a flat thing."""
    t = norm(b - a); s = np.cross(N, t); q = np.array([(-1, -0.1), (-0.7, 0.7), (0, 1), (0.7, 0.7), (1, -0.1)]); P = np.stack([p + q[:, :1] * r * s + q[:, 1:] * high * N for p in (a, b)]); node.grid(mat, P, np.stack([np.broadcast_to(q[:, 0] * 0.02, (2, 5)), np.stack([np.zeros(5), np.full(5, np.linalg.norm(b - a))]) / 0.4], -1), tint, out=N)

def wall_inside(name, room, O, A, N, L, holes, posts, braces=(), patches=(), laths=True):
    """Plaster over panelling between timbers. Holes and posts are given along the wall."""
    n = Node(name, room); O, A, N = (np.asarray(q, float) for q in (O, A, N)); T, t = 0.036, 0.0
    marks = [(p - 0.085, p + 0.085, 0.97, 3.2) for p in posts] + [(0, L, 3.18, 3.4), (0, L, 0.9, 0.97)] + [(h[0] - 0.12, h[1] + 0.12, h[2] - 0.1, h[3] + 0.1) for h in holes]
    lime = lambda P: np.array([0.74, 0.7, 0.66]) * (1 + (0 if LOW else 0.2 * noise(P, 0.7, 11, 3))[..., None] if not LOW else 1) * np.ones(P.shape)
    skin(n, 'lime', O + Y * 0.93, A, N, L, 2.3, [(h[0], h[1], h[2] - 0.93, h[3] - 0.93) for h in holes], 0.6 if LOW else 0.055, lambda P, a, b: 0.0 if LOW else 0.008 * noise(P, 1.3, 3, 3) - 0.002, lime, near=[(m[0], m[1], m[2] - 0.93, m[3] - 0.93) for m in marks], patches=[(p[0], p[1] - 0.93, p[2], p[3]) for p in patches])
    for a, b, ra, rb in ([] if LOW else patches):
        if laths:
            y = b - rb * 1.3
            while y < b + rb * 1.3: plank(n, O + A * (a - ra * 1.35) + Y * y - N * 0.028, A, Y, N, ra * 2.7, rand(0.026, 0.036), 0.017, tone((0.62, 0.53, 0.42), 0.2), r=0.003, bow=rand(-0.006, 0.006), across=1); y += rand(0.043, 0.052)
        else: rubble(n, O + A * (a - ra * 1.4) + Y * (b - rb * 1.4) - N * 0.022, A, N, ra * 2.8, rb * 2.8, bulge=0.01, high=(0.1, 0.17), long=(0.14, 0.32), light=0.85)
    low = [(h[0] - 0.1, h[1] + 0.1) for h in holes if h[2] < 0.1]; cuts = [0, *(q for h in sorted(low) for q in h), L]
    for a, b in zip(cuts[::2], cuts[1::2]):
        l = b - a
        if l < 0.05: continue
        panels(n, O + A * a, A, N, l); plank(n, O + A * a, A, Y, N, l, 0.14, 0.036, tone(FRAME), r=0.012, rough=0.002, crack=True); plank(n, O + A * a + Y * 0.89, A, Y, N, l, 0.075, 0.045, tone(FRAME), r=0.014, rough=0.0015, wear=0.7)
    for p in posts:
        plank(n, O + A * (p - 0.085) + Y * 0.965, Y, A, N, 2.25, 0.17, T, tone(FRAME), r=0.013, rough=0.004, crack=True, ends=False)
        for q in (3.27, 3.34): peg(n, O + A * (p + rand(-0.05, 0.05)) + Y * q + N * 0.046, N)
    for p, side, *rest in braces: r = rest[0] if rest else 0.62; brace(n, O, A, N, p + side * 0.07, 3.19 - r, p + side * (r + 0.05), 3.22, T - 0.006, tone(FRAME), W=0.12, arch=-0.06 * side)
    plank(n, O + Y * 3.19, A, Y, N, L, 0.22, 0.05, tone(FRAME), r=0.016, rough=0.005, crack=True, ends=False)
    n.done()

def door_frame(node, mid, along, w0, w1, tint=FRAME, deep=0.4, sill=True):
    """Posts, a cambered lintel pegged onto them and a hollowed step."""
    A = X if along == 'x' else Z; C = Z if along == 'x' else X; at = lambda a, y, c=0: A * a + Y * y + C * (mid + c)
    for a, s in ((w0 - 0.03, 1), (w1 + 0.03, -1)): timber(node, at(a, 0), at(a, 2.29), 0.17, deep, tone(tint), up=C, r=0.022, rough=0.006, ends=False)
    bend = lambda P: P + Y * (0.05 * np.clip(1 - ((P @ A - (w0 + w1) / 2) / ((w1 - w0) / 2 + 0.2)) ** 2, 0, 1))[..., None]
    timber(node, at(w0 - 0.24, 2.35), at(w1 + 0.24, 2.35), deep + 0.03, 0.22, tone(tint), r=0.024, rough=0.007, shape=bend, cracks=3)
    for a in (w0 - 0.06, w0 + 0.0, w1 - 0.0, w1 + 0.06):
        for s in (-1, 1): peg(node, at(a, 2.33 + rand(-0.03, 0.04), s * (deep / 2 + 0.014)), C * s, 0.013, 0.008)
    if sill: 
        hollow = lambda P: -0.012 * np.exp(-((P @ A - (w0 + w1) / 2) / 0.36) ** 2)
        plank(node, at(w0 + 0.03, -0.03, -deep / 2 + 0.02), A, C, Y, w1 - w0 - 0.06, deep - 0.04, 0.05, tone(np.array(tint) * 1.7), r=0.02, rough=0.003, lift=hollow, crack=True, worn=lambda P: 1 + 0.5 * np.exp(-((P @ A - (w0 + w1) / 2) / 0.36) ** 2)[..., None], across=6, step_=0.08)

def leaf(node, O, A, N, w, h, tint=FRAME):
    """A door of battens standing open against a wall: hinge at O, reaching along A, its inner side towards N."""
    O, A, N = (np.asarray(q, float) for q in (O, A, N)); a = 0.0
    while a < w - 0.03:
        d = rand(0.17, 0.24); d = w - a if w - a - d < 0.1 else d; plank(node, O + A * a + Y * rand(0.02, 0.03), Y, A, N, h - rand(0.03, 0.045), d - 0.004, 0.034, tone(tint, 0.15), r=0.006, rough=0.002, crack=True, ends=True); a += d
    for y in (0.32, 1.05, h - 0.4):
        plank(node, O + A * 0.04 + Y * (y - 0.07) + N * 0.034, A, Y, N, w - 0.08, 0.14, 0.028, tone(np.array(tint) * 1.1), r=0.008, rough=0.002)
        if LOW: continue
        for q in np.arange(0.1, w - 0.05, 0.16): peg(node, O + A * q + Y * (y + rand(-0.03, 0.03)) + N * 0.062, N, 0.009, 0.004, (0.8, 0.76, 0.72), 'iron')
    for y in (0.32, h - 0.4):
        for s in ((0, 1),): plank(node, O + A * -0.02 + Y * (y - 0.022) + N * 0.061, A, Y, N, w * 0.72, 0.044, 0.006, (0.75, 0.7, 0.66), mat='iron', r=0.002, rough=0.0006, crack=False)
    if not LOW: k = np.linspace(0, 2 * np.pi, 21); q = np.linspace(0, 2 * np.pi, 7); C = O + A * (w - 0.12) + Y * 1.12 + N * 0.05; way = np.cos(k)[:, None] * A + np.sin(k)[:, None] * Y; P = C + way[:, None] * (0.055 + 0.007 * np.cos(q))[None, :, None] + N * (0.007 * np.sin(q))[None, :, None]; node.grid('iron', P, np.stack(np.meshgrid(q / 6, k / 2), -1), (0.9, 0.85, 0.8), ring=False, out=N, normals=norm(way[:, None] * np.cos(q)[None, :, None] + N * np.sin(q)[None, :, None]))

SHOP, STORE, WORK = (-5.85, 8.85, -3.85, 6.85), (-5.85, 0.85, -8.85, -4.15), (-11.85, -6.15, -8.85, -4.15)
def opening(c, y0=1.36, y1=2.54): return (c - 0.7, c + 0.7, y0, y1)

def shop():
    n = Node('shop-floor', SHOP); lay_boards(n, -5.9, 8.9, -3.9, 6.9, (0.17, 0.27), (1.7, 3.3), 0.0, 0.016, FLOORING, worn=True)
    n.grid('plain', [[(-6, -0.0155, -4), (9, -0.0155, -4)], [(-6, -0.0155, 7), (9, -0.0155, 7)]], np.zeros((2, 2, 2)), (0.012, 0.01, 0.008), out=Y); n.done()
    f = lambda x: 8.85 - x  # along the front wall, seen from inside
    wall_inside('shop-walls/front', SHOP, (8.85, 0, 6.85), -X, -Z, 14.7, [(f(-1.18), f(-2.82), 0, 2.34)] + [opening(f(x)) for x in FRONT_WINDOWS], [f(x) for x in (8.2, 5.4, 2.6, 0.02, -3.35, -5.45)], [(f(2.6), -1, 0.5), (f(5.4), 1, 0.5), (f(0.02), 1), (f(-3.35), 1), (f(-5.45), -1)], [(f(-0.62), 2.72, 0.36, 0.2)])
    g = lambda x: x + 5.85
    wall_inside('shop-walls/back', SHOP, (-5.85, 0, -3.85), X, Z, 14.7, [(g(-1.02), g(0.42), 0, 2.34), (g(5.88), g(7.32), 0, 2.34)], [g(x) for x in (-4.5, -1.55, 0.95, 4.42, 7.95)], [(g(-4.5), 1), (g(-1.55), -1), (g(0.95), 1), (g(4.42), -1), (g(7.95), 1, 0.5)], [(g(8.35), 1.6, 0.26, 0.42)])
    h = lambda z: 6.85 - z
    wall_inside('shop-walls/west', SHOP, (-5.85, 0, 6.85), -Z, X, 10.7, [], [h(z) for z in (5.6, 3.95, 0.6, -2.75)], [(h(3.95), 1), (h(0.6), -1), (h(0.6), 1), (h(-2.75), -1), (h(5.6), -1)], [(h(4.75), 1.75, 0.5, 0.55), (h(1.9), 2.72, 0.75, 0.26)], laths=False)
    k = lambda z: z + 3.85
    wall_inside('shop-walls/east', SHOP, (8.85, 0, -3.85), Z, -X, 10.7, [opening(k(z)) for z in EAST_WINDOWS], [k(z) for z in (-2.85, -0.35, 2.65, 5.75)], [(k(-2.85), 1), (k(-0.35), -1), (k(2.65), 1, 0.5), (k(2.65), -1, 0.5)], [(k(3.05), 1.5, 0.24, 0.34)])
    c = Node('shop-ceiling', SHOP); lay_boards(c, -5.95, 8.95, -3.95, 6.95, (0.2, 0.3), (2.0, 3.6), HEIGHT, 0.02, CEILING, along='z', down=True, nails=False)
    c.grid('plain', [[(-6, 3.418, -4), (9, 3.418, -4)], [(-6, 3.418, 7), (9, 3.418, 7)]], np.zeros((2, 2, 2)), (0.012, 0.01, 0.008), out=-Y); xs = [-5.95, -4.2, -1.4, 1.4, 4.2, 7, 8.95]
    for a, b in zip(xs, xs[1:]):
        for z in np.arange(-3.55, 6.8, 0.46): timber(c, (a, 3.352, z + rand(-0.03, 0.03)), (b, 3.352, z + rand(-0.03, 0.03)), 0.075, 0.1, tone(CEILING), skip=(2,), ends=False, r=0.008, rough=0.004, cracks=1 if rng.random() < 0.3 else 0, step_=0.35)
    c.done(); b = Node('shop-beams', SHOP)
    for x in xs[1:-1]: timber(b, (x, 3.285, -3.95), (x, 3.285, 6.95), 0.22, 0.23, tone(FRAME), skip=(2,), ends=False, r=0.026, rough=0.008, sag=0.008, cracks=3)
    for z in (-1.6, 3.6):
        timber(b, (-5.95, 3.09, z), (8.95, 3.09, z), 0.27, 0.23, tone(FRAME), ends=False, r=0.032, rough=0.01, sag=0.012, cracks=3)
        for x in xs[1:-1]:
            for s in (-1, 1): peg(b, (x + 0.05 * s, 3.1, z + s * 0.139), Z * s, 0.015, 0.012)
        for x, s in ((-5.85, 1), (8.85, -1)): timber(b, (x, 2.66, z), (x + s * 0.33, 3.0, z), 0.13, 0.12, tone(FRAME), ends=False, r=0.014, rough=0.004, step_=0.06, shape=lambda P, x=x, s=s: P + (0.05 * np.sin(np.clip((P[..., 0] - x) * s / 0.33, 0, 1) * np.pi))[..., None] * np.array([s * 0.7, -0.7, 0]) * -1); timber(b, (x + s * 0.0, 2.35, z), (x + s * 0.0, 3.0, z), 0.2, 0.09, tone(FRAME), up=X, ends=True, r=0.016)
    for x, z in ((-5.85, -3.85), (8.85, -3.85), (-5.85, 6.85), (8.85, 6.85)): timber(b, (x, 0, z), (x, 3.4, z), 0.2, 0.2, tone(FRAME), up=Z, ends=False, r=0.024, rough=0.006)
    b.done()

def cellar(name, room, x0, x1, holes, floor):
    """The rooms behind: rough stone, beams along x."""
    xa, xb, za, zb = room; w = Node(name + '-walls', room); H = HEIGHT
    kw = dict(bulge=0.02, light=0.86, high=(0.14, 0.28), long=(0.2, 0.52))
    rubble(w, (xa, 0, za), X, Z, xb - xa, H, [], **kw); rubble(w, (xb, 0, zb), -X, -Z, xb - xa, H, [(xb - h[1] - 0.02, xb - h[0] + 0.02, 0, 2.34) for h in holes.get('south', [])], **kw)
    rubble(w, (xa, 0, zb), -Z, X, zb - za, H, [(zb - h[1] - 0.02, zb - h[0] + 0.02, 0, 2.34) for h in holes.get('west', [])], **kw); rubble(w, (xb, 0, za), Z, -X, zb - za, H, [(h[0] - za - 0.02, h[1] - za + 0.02, 0, 2.34) for h in holes.get('east', [])], **kw); w.done()
    f = Node(name + '-floor', room); floor(f); f.grid('plain', [[(x0, -0.0125, -9), (x1, -0.0125, -9)], [(x0, -0.0125, -8.65), (x1, -0.0125, -8.65)]], np.zeros((2, 2, 2)), (0.05, 0.042, 0.034), out=Y)
    for q in ([(x0, x1, -7.55, -4)] + ([(x0, HATCH[0], -8.65, -7.55), (HATCH[1], x1, -8.65, -7.55)] if name == 'store' else [(x0, x1, -8.65, -7.55)])): f.grid('plain', [[(q[0], -0.0125, q[2]), (q[1], -0.0125, q[2])], [(q[0], -0.0125, q[3]), (q[1], -0.0125, q[3])]], np.zeros((2, 2, 2)), (0.05, 0.042, 0.034), out=Y)
    f.done(); c = Node(name + '-ceiling', room); dark = np.array(CEILING) * 0.85; lay_boards(c, x0 + 0.05, x1 - 0.05, -8.95, -4.05, (0.2, 0.32), (1.8, 3), HEIGHT, 0.02, dark, along='x', down=True, nails=False)
    c.grid('plain', [[(x0, 3.418, -9), (x1, 3.418, -9)], [(x0, 3.418, -4), (x1, 3.418, -4)]], np.zeros((2, 2, 2)), (0.012, 0.01, 0.008), out=-Y); zs = [-8.95, -7.5, -5.5, -4.05]
    for a, b in zip(zs, zs[1:]):
        for x in np.arange(x0 + 0.4, x1 - 0.2, 0.5): timber(c, (x + rand(-0.03, 0.03), 3.35, a), (x + rand(-0.03, 0.03), 3.35, b), 0.09, 0.105, tone(dark), skip=(2,), ends=False, r=0.01, rough=0.005, cracks=1 if rng.random() < 0.3 else 0, step_=0.35)
    c.done(); b = Node(name + '-beams', room)
    for z in zs[1:-1]:
        timber(b, (x0 + 0.05, 3.275, z), (x1 - 0.05, 3.275, z), 0.23, 0.25, tone(np.array(FRAME) * 0.9), ends=False, r=0.034, rough=0.012, sag=0.014, cracks=3)
        for x, s in ((xa, 1), (xb, -1)): stone(b, np.array([x, 3.05, z]), Z, Y, X * s, [(-0.17, -0.09), (0.17, -0.09), (0.2, 0.1), (-0.2, 0.1)], 0.16, 0.03, np.array(GREYS[2]) * 0.8, rough=0.01, flat=0.3)
    b.done()

def flags(node, r, size, tint=0.95, gap=0.012):
    """Worn stone slabs: a rectangle cut again and again, never quite straight."""
    stack, out = [r], []
    while stack:
        x0, x1, z0, z1 = stack.pop(); w, d = x1 - x0, z1 - z0; lim = size * rand(0.8, 1.35)
        if max(w, d) <= lim or (max(w, d) < size * 0.55): out.append((x0, x1, z0, z1)); continue
        c = rand(0.38, 0.62)
        if w > d: m = x0 + w * c; stack += [(x0, m, z0, z1), (m, x1, z0, z1)]
        else: m = z0 + d * c; stack += [(x0, x1, z0, m), (x0, x1, m, z1)]
    for x0, x1, z0, z1 in out:
        g = gap / 2; j = lambda: rand(0, 0.014); c = [(x0 + g + j(), z0 + g + j()), (x1 - g - j(), z0 + g + j()), (x1 - g - j(), z1 - g - j()), (x0 + g + j(), z1 - g - j())]
        stone(node, np.zeros(3), X, Z, Y, c, rand(0.0, 0.009), 0.016, np.array(pick(*GREYS)) * tint * rand(0.75, 1.1), rough=0.0045, soft=0.2, flat=0.22)

def store_floor(f):
    a, b, c, d = HATCH; e = 0.13
    for r in ((-5.95, 0.95, -8.95, c - e), (-5.95, a - e, c - e, d + e), (b + e, 0.95, c - e, d + e), (-5.95, 0.95, d + e, -4.05)):
        if r[1] - r[0] > 0.05 and r[3] - r[2] > 0.05: flags(f, r, 0.62)
    # A frame of old beams let into the stones round the hatch.
    for z, s in ((c - e, 1), (d, 1)): plank(f, (a - e, -0.03, z), X, Z, Y, b - a + 2 * e, e, 0.042, tone(FRAME), r=0.01, rough=0.002, crack=True)
    for x in (a - e, b): plank(f, (x, -0.03, c), Z, X, Y, d - c, e, 0.04, tone(FRAME), r=0.01, rough=0.002, crack=True)

def cobbles(node, r, size, light=0.9, skip=None, base=0.0, high=0.012):
    x0, x1, z0, z1 = r; row, z = 0, z0; size = size * (2.2 if LOW else 1); s = np.array([-1, -0.86, -0.45, 0.45, 0.86, 1])
    while z < z1 - 0.03:
        d = size * rand(0.8, 1.15); d = z1 - z if z1 - z - d < size * 0.4 else d; x = x0
        while x < x1 - 0.02:
            w = size * rand(0.8, 1.6); w = x1 - x if x1 - x - w < size * 0.45 else w; j = lambda: rand(0.002, 0.014)
            if skip is None or not skip(x + w / 2, z + d / 2): stone(node, np.array([0, base, 0]), X, Z, Y, [(x + j(), z + j()), (x + w - j(), z + j()), (x + w - j(), z + d - j()), (x + j(), z + d - j())], rand(0.0, high), 0.02, np.array(pick(*GREYS)) * light * rand(0.65, 1.12), fine=s, rough=0.004, soft=0.6, flat=0.5)
            x += w
        z += d

def yard():
    """Trodden earth with ruts, stones worked up out of it, a damp hollow, and stepping stones between the doors."""
    n = Node('yard', None); res = 0.6 if LOW else 0.07; puddle = lambda P: np.exp(-np.maximum(((P[..., 0] - 5.3) / 0.75) ** 2 + ((P[..., 2] + 7.5) / 0.42) ** 2 + 0.25 * noise(P, 2, 6, 2), 0) ** 1.5) if not LOW else 0
    def deep(P, a, b): return 0.012 if LOW else 0.018 + 0.016 * noise(P, 1.1, 3, 3) + 0.011 * noise(P, 6, 5, 2) - 0.02 * sum(np.exp(-((P[..., 0] - x - 0.25 * np.sin(P[..., 2] * 1.1)) / 0.09) ** 2) for x in (5.9, 7.1)) - 0.012 * puddle(P) + 0.03 * np.exp(-np.minimum(np.minimum(a, 8.0 - a), np.minimum(b, 6 - b)) / 0.14)
    def tint(P): return np.array([0.5, 0.5, 0.5]) * (np.ones(P.shape) if LOW else (0.95 + 0.3 * noise(P, 0.9, 8, 3))[..., None] * (1 - 0.6 * puddle(P))[..., None])
    skin(n, 'dirt', (1, 0, -4), X, Y, 8, 6, [], res, deep, tint, B=-Z)
    for path in ([(1.45, -6.5), (2.2, -6.35), (2.95, -6.1), (3.7, -5.75), (4.45, -5.4), (5.2, -5.1), (5.9, -4.75), (6.55, -4.5)],):
        for x, z in path: w, d = rand(0.24, 0.33), rand(0.2, 0.27); x += rand(-0.05, 0.05); stone(n, np.array([0, 0.02, 0]), X, Z, Y, [(x - w, z - d * rand(0.6, 1)), (x + w * rand(0.6, 1), z - d), (x + w, z + d * rand(0.6, 1)), (x - w * rand(0.6, 1), z + d)], 0.024, 0.03, np.array(pick(*GREYS)) * 0.8, rough=0.006, soft=0.6, flat=0.25)
    for i in range(20 if LOW else 170):
        e = rng.random() < 0.6; x, z = (rand(1.2, 8.8), rand(-9.8, -4.2)) if not e else pick((rand(1.2, 1.5), rand(-9.8, -4.3)), (rand(8.4, 8.8), rand(-9.8, -4.3)), (rand(1.2, 8.8), rand(-9.8, -9.4))); w = rand(0.012, 0.05); t = lambda: rand(0.6, 1) * w
        stone(n, np.array([0, 0.012, 0]), X, Z, Y, [(x - t(), z - t()), (x + t(), z - t()), (x + t(), z + t()), (x - t(), z + t())], w * 0.7, 0.01, np.array(pick(*GREYS)) * rand(0.6, 1), fine=np.array([-1, -0.7, 0, 0.7, 1]), soft=0.9, flat=0.6, rough=0.002)
    n.done()

# ---- outside ----------------------------------------------------------------------------------------------
PITCH = np.tan(np.radians(43)); WARM, COLD = (1.0, 0.5, 0.17), (0.09, 0.13, 0.22)
def facade(name, O, A, N, L, holes, posts, braces, rails=(), H=3.62, footing=0.62, res=0.075):
    """Stone foot, timber frame, plaster between."""
    n = Node(name, 'out'); O, A, N = (np.asarray(q, float) for q in (O, A, N)); gaps = [h for h in holes if h[2] < 0.1]
    rubble(n, O, A, N, L, footing, [(h[0], h[1], 0, footing + 1) for h in gaps], bulge=0.035, high=(0.13, 0.22), long=(0.2, 0.5), light=0.75, moss=0.22)
    marks = [(p - w / 2, p + w / 2, footing, H) for p, w in posts] + [(a, b, y, y + h) for a, b, y, h in rails] + [(0, L, footing, footing + 0.17), (0, L, H - 0.22, H)] + [(h[0] - 0.12, h[1] + 0.12, h[2] - 0.1, h[3] + 0.1) for h in holes]
    def limed(P): return np.array([0.6, 0.57, 0.53]) * (np.ones(P.shape) if LOW else (1 + 0.24 * noise(P * (1, 0.45, 1), 1.6, 12, 4) - 0.3 * np.clip(noise(P * (1, 0.12, 1), 5, 14, 2), 0, 1) * step(2.0, 3.6, P[..., 1]))[..., None])
    skin(n, 'lime', O + Y * footing, A, N, L, H - footing, [(h[0], h[1], h[2] - footing, h[3] - footing) for h in holes], 0.6 if LOW else res, lambda P, a, b: 0.0 if LOW else 0.01 * noise(P, 1.2, 3, 3), limed, near=[(m[0], m[1], m[2] - footing, m[3] - footing) for m in marks])
    T = 0.042; cuts = [0, *(q for h in sorted(gaps) for q in (h[0] - 0.06, h[1] + 0.06)), L]
    for a, b in zip(cuts[::2], cuts[1::2]): plank(n, O + A * a + Y * footing, A, Y, N, b - a, 0.17, 0.055, tone(OUT_FRAME), r=0.018, rough=0.006, crack=True, wear=0.8)
    plank(n, O + Y * (H - 0.22), A, Y, N, L, 0.22, 0.055, tone(OUT_FRAME), r=0.018, rough=0.006, crack=True, ends=False)
    for p, w in posts:
        plank(n, O + A * (p - w / 2) + Y * (footing + 0.16), Y, A, N, H - footing - 0.36, w, T, tone(OUT_FRAME), r=0.016, rough=0.006, crack=True, ends=False, wear=0.7)
        for y in (footing + 0.09, H - 0.11):
            for s in (-0.25, 0.25): peg(n, O + A * (p + s * w) + Y * (y + rand(-0.03, 0.03)) + N * 0.053, N, 0.014, 0.012)
    for a, b, y, h in rails: plank(n, O + A * a + Y * y, A, Y, N, b - a, h, T - 0.004, tone(OUT_FRAME), r=0.014, rough=0.005, crack=True, ends=False, wear=0.7)
    for a0, b0, a1, b1, arch in braces: brace(n, O, A, N, a0, b0, a1, b1, T - 0.008, tone(OUT_FRAME), W=0.15, arch=arch)
    return n

def frames():
    n = Node('doors', 'out')
    for mid, along, key in ((7, 'x', 'front'), (-4, 'x', 'store'), (-4, 'x', 'yard'), (1, 'z', 'side'), (-6, 'z', 'work')): door_frame(n, mid, along, *DOORS[key], tint=FRAME if key != 'side' else OUT_FRAME)
    leaf(n, (-1.14, 0, 6.835), X, -Z, 1.5, 2.22); leaf(n, (5.84, 0, -4.16), -X, -Z, 1.34, 2.22, OUT_FRAME)
    # Window frames through the whole thickness of the wall, with a deep sill.
    spots = [((x, 0, 7), X, Z) for x in FRONT_WINDOWS] + [((9, 0, z), Z, X) for z in EAST_WINDOWS]
    for C, A, D in spots:
        C = np.array(C, float); at = lambda a, y, d=0: C + A * a + Y * y + D * d
        for s in (-1, 1): timber(n, at(s * 0.71, 1.36), at(s * 0.71, 2.56), 0.13, 0.4, tone(FRAME), up=D, r=0.014, rough=0.004, ends=False)
        timber(n, at(-0.86, 2.58), at(0.86, 2.58), 0.42, 0.14, tone(FRAME), r=0.016, rough=0.004); timber(n, at(-0.88, 1.335), at(0.88, 1.335), 0.47, 0.075, tone(np.array(FRAME) * 1.35), r=0.016, rough=0.003)
        timber(n, at(0, 1.36), at(0, 2.52), 0.05, 0.09, tone(FRAME), up=D, r=0.01, rough=0.002, ends=False)
        for s in (-1, 1):
            for a, y0, y1 in ((s * 0.32 - 0.3, 1.38, 2.51), (s * 0.32 + 0.3, 1.38, 2.51)): timber(n, at(a, y0), at(a, y1), 0.04, 0.05, tone(PANEL), up=D, r=0.007, rough=0.001, ends=False, cracks=0)
            for y in (1.415, 2.48): timber(n, at(s * 0.32 - 0.3, y), at(s * 0.32 + 0.3, y), 0.05, 0.075, tone(PANEL), r=0.007, rough=0.001, ends=False, cracks=0)
            if not LOW:
                for d in (-1, 1): plank(n, at(s * 0.05, 1.93, d * 0.024), Y, A * s, D * d, 0.1, 0.018, 0.008, (0.9, 0.86, 0.8), mat='iron', r=0.002, crack=False); 
    n.done(); w = Node('windows', None)
    def cold(a, b): k = 0.62 + 0.5 * step(-0.5, 0.5, b) + 0.22 * a; return np.array(COLD) * k
    def warm(a, b): k = 0.25 + 0.75 * np.exp(-((a - 0.12) ** 2 / 0.34 + (b + 0.05) ** 2 / 0.3)); return np.array(WARM) * np.array([k, k ** 1.25, k ** 1.6])
    for x in FRONT_WINDOWS: window(w, x, lambda q: (q, 0, 6.994), -Z, cold); window(w, x, lambda q: (q, 0, 7.006), Z, warm)
    for z in EAST_WINDOWS: window(w, z, lambda q: (8.994, 0, q), -X, cold); window(w, z, lambda q: (9.006, 0, q), X, warm)
    window(w, 4, lambda q: (q, 0, 6.245), Z, warm, w=0.36, h=0.62, mid=0.2, y=5.25); window(w, 1.5, lambda q: (9.17, 0, q), X, warm, w=0.3, h=0.6, mid=0.165, y=5.6); w.done()

def outside():
    f = facade('front', (-6.15, 0, 7.15), X, Z, 15.3, [(3.33, 4.97, 0, 2.34)] + [opening(x + 6.15) for x in FRONT_WINDOWS], [(0.13, 0.26), (1.55, 0.18), (3.1, 0.2), (5.2, 0.2), (6.35, 0.16), (8.75, 0.18), (11.55, 0.18), (13.95, 0.18), (15.17, 0.26)], [(0.22, 0.8, 1.42, 2.72, 0.1), (3.0, 0.8, 1.68, 2.72, -0.1), (5.3, 1.72, 6.27, 2.72, -0.08), (14.05, 2.72, 15.05, 0.85, 0.1)],
        [(0.25, 3.0, 2.72, 0.13), (5.28, 15.05, 2.72, 0.13), (6.42, 8.67, 1.14, 0.12), (8.83, 11.47, 1.14, 0.12), (11.63, 13.87, 1.14, 0.12)]); f.done()
    s = lambda z: 7.15 - z
    e = facade('sides/east', (9.15, 0, 7.15), -Z, X, 11.3, [opening(s(z)) for z in EAST_WINDOWS], [(0.13, 0.26), (s(5.5), 0.17), (s(3.3), 0.17), (s(2.0), 0.17), (s(-0.2), 0.17), (s(-2.2), 0.18), (11.17, 0.26)], [(s(-0.3), 0.85, s(-2.1), 2.72, 0.12), (s(-4.0), 0.85, s(-2.3), 2.72, -0.12), (0.24, 0.85, s(5.6), 2.72, 0.1), (s(3.2), 1.3, s(2.1), 2.72, 0.05)], [(0.24, 11.05, 2.72, 0.13)]); e.done()
    y = facade('sides/yard', (9.15, 0, -4.15), -X, -Z, 8, [(9.15 - 7.32, 9.15 - 5.88, 0, 2.34)], [(0.13, 0.26), (1.55, 0.2), (3.55, 0.2), (5.1, 0.17), (6.6, 0.17), (7.88, 0.24)], [(0.24, 0.85, 1.45, 2.72, 0.1), (5.18, 0.85, 6.5, 2.72, 0.1), (3.65, 2.72, 5.0, 0.85, 0.1)], [(0.24, 1.45, 2.72, 0.13), (3.65, 7.8, 2.72, 0.13)]); y.done()
    w = facade('sides/west', (-6.15, 0, -3.85), Z, -X, 11, [], [(0.13, 0.26), (2.2, 0.18), (4.4, 0.18), (6.6, 0.18), (8.8, 0.18), (10.87, 0.26)], [(0.24, 0.85, 2.1, 2.72, 0.12), (8.9, 2.72, 10.75, 0.85, 0.12)], [(0.24, 10.75, 2.72, 0.13)], res=0.14); w.done()
    b = Node('sides/annex', 'out'); kw = dict(bulge=0.03, light=0.78, moss=0.12); rubble(b, (1.15, 0, -4.15), -Z, X, 5, 3.62, [(-4.15 + 5.78, -4.15 + 7.22, 0, 2.34)], **kw)
    big = dict(kw, high=(0.24, 0.4), long=(0.4, 0.9)); rubble(b, (1.15, 0, -9.15), -X, -Z, 13.3, 3.62, **big); rubble(b, (-12.15, 0, -9.15), Z, -X, 5.3, 3.62, **big); rubble(b, (-12.15, 0, -3.85), X, Z, 6, 3.62, **big); b.done()

def roofs():
    n = Node('roof', None); WALL = 3.85
    sag = lambda x, x0, x1, k: -0.11 * np.sin(np.pi * np.clip((x - x0) / (x1 - x0), 0, 1)) * k + 0.018 * noise(np.stack([x, x * 0 + k, x * 0], -1), 1.1, 5, 2)
    def slope(x0, x1, ridge, half, s, over=0.45, stop=None, detail=1.0, y0=WALL, axis=None, sagging=1.0, cut=None):
        """One side of a roof, from the eave up. `axis` swaps x and z for a gable across."""
        run = half + (over if stop is None else stop); long = run / np.cos(np.radians(43)); bigger = (2.4 if LOW else 1) * detail; rows = int(long / (0.25 * bigger)); hgt = long / rows; per = 0.21 * bigger; top = y0 + half * PITCH
        def put(a, d, lift):  # along the ridge, down the slope, off it
            c, q = np.cos(np.radians(43)), np.sin(np.radians(43)); k = np.clip(d / long, 0, 1); y = top - d * q + lift * c + (0 if axis else sagging * sag(a, x0, x1, 1 - k * 0.6)); z = s * (d * c + lift * q); return np.stack([a, y, ridge + z], -1) if not axis else np.stack([ridge + z, y, a], -1)
        q = np.linspace(x0, x1, 3 if LOW else 40); P = np.stack([put(q, np.full(len(q), d), np.full(len(q), -0.03)) for d in (0, long / 2, long - 0.03)]); n.grid('timber', P, np.zeros(P.shape[:2] + (2,)), (0.04, 0.034, 0.03), out=put(np.array([0.0]), np.array([0.0]), np.array([1.0]))[0] - put(np.array([0.0]), np.array([0.0]), np.array([0.0]))[0])
        us, ds, hs = (np.array([0, 0, 1, 1]), np.array([0, 1, 1]), np.array([0.2, 1, 0])) if LOW else (np.array([0, 0, 0.5, 1, 1]), np.array([0, 0.55, 1, 1]), np.array([0.15, 0.7, 1, 0])); drop = np.array([1, 0, 0, 1]) if LOW else np.array([1, 0, -0.12, 0, 1])
        out = norm(put(np.array([0.0]), np.array([0.0]), np.array([1.0])) - put(np.array([0.0]), np.array([0.0]), np.array([0.0])))[0]
        for r in range(rows):
            a = x0 - rand(0, per)
            while a < x1:
                w = per * rand(0.65, 1.35); p, e = max(a, x0 + rand(-0.02, 0.01)), min(a + w, x1 + rand(-0.01, 0.02)); a += w
                if e - p < 0.03 or (cut and cut((p + e) / 2, r * hgt)): continue
                T = rand(0.013, 0.022); d0, d1 = r * hgt - 0.02, (r + 1) * hgt + rand(-0.014, 0.02); D, U = np.meshgrid(ds, us, indexing='ij'); H = hs[:, None] * (T + 0.012) - np.minimum(drop, 1)[None] * T * 0.9 + (0 if LOW else rand(0, 0.006) * ds[:, None]); skew = rand(-0.012, 0.012)
                P = put(p + 0.003 + U * (e - p - 0.006) + D * skew, d0 + D * (d1 - d0), H); mid = put(np.array([(p + e) / 2]), np.array([d0]), np.array([0.0])); g = 0 if LOW else float(noise(mid, 0.55, 21, 3)[0]) + 0.35 * (r / rows - 0.5)
                mat = 'moss' if g > 0.42 and rng.random() < 0.6 else 'timber'; c = np.array([0.33, 0.33, 0.35]) * rand(0.55, 1.15) * (0.75 + 0.25 * ds[:, None, None]) if mat == 'timber' else np.array([0.42, 0.5, 0.42]) * rand(0.7, 1.1); off = rng.random(2); k = int(rng.integers(8))
                uv = boards(U, D * (d1 - d0) + off[0], k, 1.2, False) if mat == 'timber' else np.stack([U * (e - p), D * hgt], -1) / 2 + off; n.grid(mat, P, uv, c, out=out)
        return put, long
    def ridge_caps(x0, x1, z, y, across=False, sagging=1.0):
        a = x0
        while a < x1:
            l = 0.42 * (2.5 if LOW else 1); k = np.linspace(-1.0, 1.0, 4 if LOW else 9); q = np.array([a, a + l * 0.5, min(a + l * 1.06, x1 + 0.02)]); w = 0.15 + np.array([0, 0.004, 0.012]); A, K = np.meshgrid(q, k, indexing='ij'); W = np.broadcast_to(w[:, None], A.shape); c, s = K * W, 0.10 * (1 - np.abs(K) ** 1.7) - 0.06 + (W - 0.15); dip = 0 if across else sagging * sag(A, x0, x1, 1)
            P = np.stack([z + c, y + s + dip, A], -1) if across else np.stack([A, y + s + dip, z + c], -1); n.grid('clay', P, np.stack([K * 0.1, A / 2], -1) + rng.random(2), np.array([0.26, 0.2, 0.18]) * rand(0.7, 1.1), out=Y); a += l
    slope(-6.5, 9.5, 1.5, 5.65, 1); slope(-6.5, 9.5, 1.5, 5.65, -1, detail=1.25, cut=lambda x, d: x < 1.3 and d * np.cos(np.radians(43)) > 5.6); ridge_caps(-6.5, 9.5, 1.5, WALL + 5.65 * PITCH + 0.05)
    slope(-12.5, 1.5, -6.5, 2.65, 1, detail=1.15); slope(-12.5, 1.5, -6.5, 2.65, -1, detail=1.25); ridge_caps(-12.5, 1.5, -6.5, WALL + 2.65 * PITCH + 0.05)
    # The dormer: somebody lives up there.
    top = 5.72 + 0.72 * PITCH
    for s in (-1, 1): slope(4.25, 6.55, 4, 0.72, s, over=0.2, y0=5.72, axis=True)
    ridge_caps(4.25, 6.6, 4, top + 0.05, True); n.done()
    g = Node('gables', None); face = np.array([4, 0, 6.2]); tri = lambda b: (max(0, (b - 1.12) / PITCH), 1.44 - max(0, (b - 1.12) / PITCH))
    skin(g, 'lime', (3.28, 4.6, 6.2), X, Z, 1.44, 1.78, [(0.32, 1.12, 0.3, 1.0)], 0.4 if LOW else 0.08, lambda P, a, b: 0.0 if LOW else 0.006 * noise(P, 2, 3), (0.55, 0.52, 0.48), gable=tri)
    for x in (3.34, 4.66): timber(g, (x, 4.45, 6.2), (x, 5.75, 6.2), 0.13, 0.1, tone(OUT_FRAME), up=Z, ends=False)
    for y in (4.72, 5.67): timber(g, (3.3, y, 6.21), (4.7, y, 6.21), 0.1, 0.1 if y < 5 else 0.12, tone(OUT_FRAME))
    for x in (3.57, 4.43): timber(g, (x, 4.75, 6.22), (x, 5.65, 6.22), 0.08, 0.09, tone(OUT_FRAME), up=Z, ends=False)
    timber(g, (4, 4.9, 6.24), (4, 5.6, 6.24), 0.04, 0.05, tone(OUT_FRAME), up=Z, ends=False)
    for s in (-1, 1):
        timber(g, (4 + s * 0.95, 5.72 - 0.23 * PITCH + 0.0, 6.5), (4, top - 0.02, 6.5), 0.05, 0.16, tone(OUT_FRAME), ends=False); q = 3.28 if s < 0 else 4.72
        for i in range(7): y = 4.5 + i * 0.19; z0 = 7.15 - (y - WALL) / PITCH - 0.25; plank(g, (q, y, z0), Z, Y, X * s, 6.2 - z0, 0.2, 0.02, tone((0.36, 0.33, 0.31)), across=1) if 6.2 - z0 > 0.1 else None
    # Gable ends of lapped boards, with a barge board along the slope.
    for x, s, z, half in ((9.15, 1, 1.5, 5.65), (-6.15, -1, 1.5, 5.65), (1.15, 1, -6.5, 2.65), (-12.15, -1, -6.5, 2.65)):
        y, h = 3.6, 0.2 * (2 if LOW else 1)
        while y < WALL + half * PITCH - 0.12:
            r = min(half + 0.1, (WALL + half * PITCH - y) / PITCH + 0.02); cuts = [-r, r] if r < 1.6 else [-r, rand(-r * 0.4, r * 0.4), r]
            for a, b in zip(cuts, cuts[1:]):
                lean = norm(np.array([-s * 0.1, 1.0, 0])); out = norm(np.array([s, 0.1, 0])); plank(g, np.array([x, y, z + a]), Z, lean, out, b - a - 0.004, h + 0.035, 0.022, tone((0.4, 0.37, 0.35), 0.2), r=0.004, rough=0.003, across=1, step_=0.6)
            y += h
        for d in (-1, 1): e = half + 0.45; timber(g, (x + s * 0.33, WALL + half * PITCH - e * PITCH - 0.07, z + d * e), (x + s * 0.33, WALL + half * PITCH - 0.05, z), 0.05, 0.24, tone(OUT_FRAME), ends=True, r=0.01, step_=0.4)
    x = 9.2
    for y in (5.24, 5.96): timber(g, (x, y, 1.12), (x, y, 1.88), 0.1, 0.09, tone(OUT_FRAME))
    for z in (1.14, 1.5, 1.86): timber(g, (x, 5.24, z), (x, 5.96, z), 0.05 if z == 1.5 else 0.09, 0.09, tone(OUT_FRAME), up=X, ends=False)
    # Rafter feet under the eaves, a hollowed log to catch the rain, and a chain down to the barrel.
    slope_y = lambda z: WALL - (z - 7.15) * PITCH
    for x in np.arange(-6.2, 9.3, 0.62 if not LOW else 2.4): timber(g, (x, slope_y(6.9) - 0.13, 6.9), (x, slope_y(7.56) - 0.13, 7.56), 0.085, 0.12, tone(OUT_FRAME), r=0.008, rough=0.003, cracks=0, step_=0.3)
    for x in np.arange(1.7, 9.3, 0.62 if not LOW else 2.4): timber(g, (x, slope_y(6.9) - 0.13, -3.9), (x, slope_y(7.56) - 0.13, -4.56), 0.085, 0.12, tone(OUT_FRAME), r=0.008, rough=0.003, cracks=0, step_=0.3)
    k = np.linspace(np.pi, 2 * np.pi, 5 if LOW else 11); r = np.concatenate([np.full(len(k), 0.075), np.full(len(k), 0.058)]); k = np.concatenate([k, k[::-1]]); q = np.linspace(-7.12, 9.5, 4 if LOW else 70); Q, K = np.meshgrid(q, k, indexing='ij'); drop = 3.40 + (Q + 7.12) * 0.004 + 0.008 * np.sin(Q * 2.1)
    n1 = 0 if LOW else 0.004 * noise(np.stack([Q, K, K], -1), 3, 2, 2); P = np.stack([Q, drop + np.sin(K) * (r + n1), 7.69 + np.cos(K) * (r + n1)], -1); g.grid('timber', P, np.stack([(2.1 + 0.9 * np.abs(np.broadcast_to(np.linspace(0, 1, len(k)), Q.shape))) / 8, Q / 1.5], -1), np.array([0.34, 0.31, 0.29]) * (0.45 + 0.55 * (np.arange(len(k)) < len(k) // 2))[None, :, None], out=np.where((np.arange(len(k)) < len(k) // 2)[None, :, None], np.stack([0 * Q, np.sin(K), np.cos(K)], -1), -np.stack([0 * Q, np.sin(K), np.cos(K)], -1)))
    if not LOW:
        for x in np.arange(-6.0, 9.4, 1.24): t = np.linspace(np.pi * 0.98, 2.02 * np.pi, 9); P = np.stack([np.stack([np.full(9, x + d), 3.405 + np.sin(t) * 0.083, 7.69 + np.cos(t) * 0.083], -1) for d in (-0.014, 0.014)]); g.grid('iron', P, np.zeros((2, 9, 2)) + P[..., [2, 1]], (0.7, 0.66, 0.62), out=np.stack([0 * t, np.sin(t), np.cos(t)], -1)[None])
        y = 3.33; i = 0
        while y > 0.86:
            t = np.linspace(0, 2 * np.pi, 11); c = np.linspace(0, 2 * np.pi, 6); w = X if i % 2 else Z; way = np.cos(t)[:, None] * w * 0.6 + np.sin(t)[:, None] * Y; P = np.array([-7.08, y, 7.68]) + way[:, None] * 0.03 + (np.cos(c)[None, :, None] * norm(way)[:, None] + np.sin(c)[None, :, None] * np.cross(w, Y)) * 0.0055; g.grid('iron', P, P[..., [0, 1]], (0.8, 0.75, 0.7), normals=np.cos(c)[None, :, None] * norm(way)[:, None] + np.sin(c)[None, :, None] * np.cross(w, Y)); y -= 0.046; i += 1
    g.done(); c = Node('chimneys', None)
    for x, z, y0, y1, w, d in ((7.3, 0.7, 7.6, 10.6, 0.9, 0.7), (-10.8, -8.45, 3.5, 6.7, 0.95, 0.8)):
        kw = dict(high=(0.13, 0.22), long=(0.2, 0.42), light=0.72, bulge=0.025, mortar=(0.4, 0.37, 0.34))
        for O, A, N, L in (((x - w / 2, y0, z + d / 2), X, Z, w), ((x + w / 2, y0, z + d / 2), -Z, X, d), ((x + w / 2, y0, z - d / 2), -X, -Z, w), ((x - w / 2, y0, z - d / 2), Z, -X, d)): rubble(c, O, A, N, L, y1 - y0, **kw)
        for a in (-1, 0, 1): stone(c, np.array([x + a * w * 0.36, y1 - 0.01, z]), X, Z, Y, [(-w * 0.2, -d * 0.62), (w * 0.2, -d * 0.62), (w * 0.2, d * 0.62), (-w * 0.2, d * 0.62)], 0.09, 0.06, np.array(GREYS[1]) * 0.7, flat=0.2, soft=0.15)
        t = np.linspace(0, 2 * np.pi, 9 if LOW else 21); pts = np.array([(0.15, 0), (0.17, 0.1), (0.14, 0.2), (0.125, 0.42), (0.15, 0.46), (0.15, 0.5), (0.11, 0.5), (0.1, 0.2)]); P = np.stack([np.stack([x + np.cos(t) * r, np.full(len(t), y1 + 0.06 + h), z + np.sin(t) * r], -1) for r, h in pts]); c.grid('clay', P, np.stack([np.broadcast_to(t / 6, P.shape[:2]), np.broadcast_to(pts[:, 1:], P.shape[:2])], -1), np.array([0.4, 0.27, 0.22]) * np.array([1, 1, 1, 0.8, 0.6, 0.4, 0.15, 0.05])[:, None, None], ring=True)
    c.done()

def fence(node, x0, z0, x1, z1):
    a, b = np.array([x0, 0, z0], float), np.array([x1, 0, z1], float); L = np.linalg.norm(b - a); A = (b - a) / L; C = np.cross(A, Y); n = max(1, round(L / 1.8)); q = 0.0; grey = (0.42, 0.39, 0.37)
    while q < L - 0.03:
        w = rand(0.13, 0.21) * (2 if LOW else 1); w = min(w, L - q); h = rand(1.42, 1.5); lean = A * rand(-0.012, 0.012); o = a + A * (q + w / 2) + C * rand(-0.006, 0.006); timber(node, o - Y * 0.03, o + Y * h + lean, w - rand(0.004, 0.016), 0.026, tone(grey, 0.25), up=C, r=0.004, rough=0.004, cracks=1, step_=0.22); q += w
    for y in (0.35, 1.18):
        for s in (-1, 1): timber(node, a + Y * y + C * s * 0.042, b + Y * y + C * s * 0.042, 0.05, 0.1, tone(grey), r=0.01, rough=0.006, step_=0.25)
    for s in (-1, 1): O = a + Y * 1.505; up = norm(Y + C * s * 0.18); out = norm(C * s - Y * 0.18); plank(node, O, A, out, up, L, 0.13, 0.03, tone(grey), r=0.006, rough=0.004, crack=True, step_=0.3)
    for i in range(n + 1): o = a + A * L * i / n; timber(node, o - Y * 0.04, o + Y * rand(1.62, 1.68), 0.16, 0.16, tone(np.array(grey) * 0.85), up=C, r=0.016, rough=0.007, point=0.07, step_=0.2)

def fences():
    f = Node('yard-fence', None)
    for q in ((1.05, -10, 9, -10), (9, -10, 9, -4.16), (1, -10, 1, -9.16), (-9, 7, -6.16, 7)): fence(f, *q)
    f.done()
    def wall(name, x0, z0, x1, z1):
        n = Node(name, None); a, b = np.array([x0, 0, z0], float), np.array([x1, 0, z1], float); L = np.linalg.norm(b - a); A = (b - a) / L; C = np.cross(A, Y); kw = dict(high=(0.1, 0.19), long=(0.16, 0.44), light=0.85, bulge=0.014, moss=0.3, joint=0.008, mortar=(0.16, 0.15, 0.14))
        rubble(n, a - C * 0.135, A, -C, L, 0.46, **kw); rubble(n, b + C * 0.135, -A, C, L, 0.46, **kw); rubble(n, a + C * 0.135, -C, -A, 0.27, 0.46, **kw); rubble(n, b - C * 0.135, C, A, 0.27, 0.46, **kw); q = 0.0
        while q < L - 0.02:
            w = rand(0.3, 0.62) * (2 if LOW else 1); w = L - q if L - q - w < 0.2 else w; j = lambda: rand(0, 0.02); t = np.array(pick(*GREYS)) * rand(0.75, 1.05); mat = 'moss' if rng.random() < 0.28 else 'rock'; c = [(q + j(), -0.18 + j()), (q + w - j(), -0.18 + j()), (q + w - j(), 0.18 - j()), (q + j(), 0.18 - j())]
            stone(n, a + Y * 0.515, A, C, Y, c, 0.055 + rand(-0.008, 0.008), 0.055, t, mat, soft=0.22, flat=0.24, rough=0.008); q += w
        n.done()
    for i, (x0, x1) in enumerate(((-9.13, 0.5), (0.5, 10), (10, 20), (20, 29.63))): wall(f'low-wall/{"abcd"[i]}', x0, 11.5, x1, 11.5)
    wall('low-wall/w', -9, 7.16, -9, 11.36)

# ---- the rug ----------------------------------------------------------------------------------------------
def rug():
    """Woven by hand, knot by knot: every cell of the grid is one colour."""
    n = Node('rug', None); nx, nz = (80, 54) if LOW else (180, 122); L, W = 3.7, 2.6; i, j = np.meshgrid(np.arange(nx), np.arange(nz)); s = 80 / nx if LOW else 1; gx, gz = (i + 0.5) / nx * 180, (j + 0.5) / nz * 122
    ex, ez = np.minimum(gx, 180 - gx), np.minimum(gz, 122 - gz); edge = np.minimum(ex, ez); along = np.where(ex < ez, gz, gx) ; far = np.where(ex < ez, 122, 180)
    MADDER, INDIGO, CREAM, OCHRE, BROWN, RUST = (np.array(c) for c in ((0.085, 0.016, 0.014), (0.014, 0.02, 0.034), (0.24, 0.19, 0.125), (0.16, 0.085, 0.025), (0.045, 0.026, 0.018), (0.13, 0.04, 0.02)))
    C = np.empty((nz, nx, 3)); C[:] = MADDER; put = lambda m, c: C.__setitem__(m, c)
    put(edge < 26, INDIGO); put(edge < 3, BROWN); put((edge >= 3) & (edge < 5), OCHRE); band = (edge >= 5) & (edge < 9); put(band, MADDER); put(band & (np.floor((along - far / 2) / 3) % 2 == 0), CREAM)
    put((edge >= 9) & (edge < 10.5), BROWN); put((edge >= 23.5) & (edge < 25), OCHRE); put((edge >= 25) & (edge < 27), BROWN)
    mid = np.abs(((along - far / 2) % 16) - 8); v = np.abs(edge - 17); st = np.floor(v / 1.5) * 1.5; motif = (edge >= 10.5) & (edge < 23.5); put(motif & (mid + st < 7), RUST); put(motif & (mid + st < 5), CREAM); put(motif & (mid + st < 2.6), MADDER)
    field = edge >= 27; cx, cz = np.abs(gx - 90), np.abs(gz - 61)
    for x0, k in ((0, 1.0), (43, 0.62), (-43, 0.62)):
        d = np.abs(gx - 90 - x0) * 0.82 + np.floor(cz / 2) * 2; R = 33 * k
        for lim, c in ((R, BROWN), (R - 2, OCHRE), (R - 4.5, INDIGO), (R - 11, RUST), (R - 13, CREAM), (R - 15, MADDER), (R - 21, OCHRE), (R - 24, INDIGO)): put(field & (d < lim) & (lim > 1), c)
        hook = field & (d >= R - 9.5) & (d < R - 6.5) & (np.floor((np.abs(gx - 90 - x0) - cz) / 3) % 2 == 0); put(hook, CREAM)
    small = field & (np.abs((gx - 90) % 21.5 - 10.75) + np.abs(cz - 26) < 4.2) & (cx > 14); put(small, OCHRE); put(small & (np.abs((gx - 90) % 21.5 - 10.75) + np.abs(cz - 26) < 2.2), INDIGO)
    x, z = np.linspace(-L / 2, L / 2, nx + 1), np.linspace(-W / 2, W / 2, nz + 1); GX, GZ = np.meshgrid(x, z); P = np.stack([GX, 0 * GX, GZ], -1); rim = np.exp(-np.minimum(L / 2 - np.abs(GX), W / 2 - np.abs(GZ)) / 0.22)
    lift = 0.013 + (0.006 * np.clip(noise(P, 1.3, 3, 2), 0, 2) + rim * 0.014 * np.clip(noise(P, 2.1, 7, 2) + 0.15, 0, 2)); lift += 0.03 * np.exp(-(((GX - 1.72) ** 2 + (GZ + 1.18) ** 2) / 0.03)) + 0.012 * np.exp(-((GX * 0.5 + GZ - 1.02) / 0.055) ** 2) * np.exp(-((GX + 0.9) / 0.5) ** 2)
    P[..., 0] += 0.02 * noise(P, 0.8, 5, 2); P[..., 2] += 0.022 * noise(P + 9, 0.7, 6, 2); P[..., 1] = lift
    if not LOW: P[1:-1:2, :, 1] += 0.0011; P[:, 1:-1:2, 1] += 0.0007
    N = norm(np.cross(np.gradient(P, axis=0), np.gradient(P, axis=1))); N *= np.sign(N[..., 1:2]); worn = 1 + 0.55 * trodden(P[:-1, :-1] + np.array([-0.9, 0, 1.6]))[..., None] * np.array([1, 1.05, 1.1]) if not LOW else 1; abrash = 1 + 0.16 * noise(np.stack([0 * gz, gz / 30, 0 * gz], -1), 1.5, 3, 2)[..., None] + 0.2 * (np.random.default_rng(5).random((nz, nx, 1)) - 0.5)
    C = C * worn * abrash; q = [(0, 0), (0, 1), (1, 1), (1, 0)]; idx = lambda a: np.stack([a[r:nz + r, c:nx + c] for r, c in q], 2).reshape(-1, a.shape[-1]); F = np.arange(nx * nz * 4).reshape(-1, 4)[:, ::-1]; uv = np.stack([GX, GZ], -1) / 0.5; n.add('wool', idx(P), idx(N), idx(uv), np.repeat(C.reshape(-1, 3), 4, 0) * 2, F)
    # Its edge has a thickness, and the warp hangs out at both ends.
    border = np.concatenate([P[0, :-1], P[:-1, -1], P[-1, :0:-1], P[::-1, 0]]); n.grid('wool', np.stack([border, border * np.array([1.002, 0, 1.002])]), np.stack([np.tile(np.arange(len(border)) * 0.05, (2, 1)), np.array([[0], [0.02]]) + np.zeros((2, len(border)))], -1), BROWN * 2, out=(border - border.mean(0)) * (1, 0, 1))
    if not LOW:
        for s in (-1, 1):
            for z0 in np.arange(-W / 2 + 0.01, W / 2, 0.021):
                row = int(np.clip((z0 + W / 2) / W * nz, 0, nz)); o = P[row, -1 if s > 0 else 0]; l = rand(0.07, 0.12); w = rand(-0.03, 0.03); t = np.linspace(0, 1, 5); mid_ = np.stack([o[0] + s * t * l, np.maximum(0.004, o[1] * (1 - t * 1.6)) + 0.004 * np.sin(t * 3), o[2] + w * t ** 1.5], -1); k = np.array([-1, -0.5, 0.5, 1]); rr = 0.0045 * (1 + 0.6 * t); Q = mid_[:, None] + k[None, :, None] * rr[:, None, None] * Z + (np.array([0, 1, 1, 0])[None, :] * rr[:, None] * 0.8)[..., None] * Y; n.grid('wool', Q, np.stack([np.broadcast_to(k * 0.05, (5, 4)), np.broadcast_to(t[:, None] * 0.3, (5, 4))], -1), np.array([0.62, 0.52, 0.36]) * rand(0.7, 1.15), out=Y)
    n.done()

# ---- what stops the light ----------------------------------------------------------------------------------
def blocker():
    """Plain boxes inside walls, ceilings and roof. They are never seen, only cast the shadows, so no light leaks past a crooked stone."""
    n = Node('blocker', None)
    def box(x0, x1, y0, y1, z0, z1):
        for a, b, c, lo, hi in ((X, Y, Z, z0, z1), (Y, Z, X, x0, x1), (Z, X, Y, y0, y1)):
            r = {0: (x0, x1), 1: (y0, y1), 2: (z0, z1)}; i, j = int(a.argmax()), int(b.argmax())
            for d, s in ((lo, -1), (hi, 1)): n.grid('plain', [[c * d + a * u + b * v for u in r[i]] for v in r[j]], np.zeros((2, 2, 2)), (0, 0, 0), out=c * s)
    t = 0.09
    def wall(axis, at, a, b, holes=()):
        put = lambda p, q, lo, hi: box(p, q, lo, hi, at - t, at + t) if axis == 'x' else box(at - t, at + t, lo, hi, p, q); e = a
        for p, q, lo, hi in sorted(holes):
            put(e, p, -0.05, 3.55); 
            if lo > 0: put(p, q, -0.05, lo)
            put(p, q, hi, 3.55); e = q
        put(e, b, -0.05, 3.55)
    D = lambda k: (DOORS[k][0], DOORS[k][1], 0, 2.3); wide = lambda c: [(c - 0.62, c - 0.03, 1.42, 2.48), (c + 0.03, c + 0.62, 1.42, 2.48)]
    wall('x', 7, -6.1, 9.1, [D('front')] + [w for x in FRONT_WINDOWS for w in wide(x)]); wall('z', 9, -4.1, 7.1, [w for z in EAST_WINDOWS for w in wide(z)]); wall('z', -6, -9.1, 7.1, [D('work')]); wall('x', -4, -12.1, 9.1, [D('store'), D('yard')]); wall('x', -9, -12.1, 1.1); wall('z', 1, -9.1, -4, [D('side')]); wall('z', -12, -9.1, -3.9)
    box(-6.1, 9.1, 3.45, 3.6, -4.1, 7.1); box(-12.1, 1.1, 3.45, 3.6, -9.1, -3.9)
    for x0, x1, z0, z1, h in ((1.05, 9, -10.03, -9.97, 1.5), (8.97, 9.03, -10, -4.1, 1.5), (0.97, 1.03, -10, -9.1, 1.5), (-9, -6.1, 6.97, 7.03, 1.5), (-9.08, 29.58, 11.42, 11.58, 0.54), (-9.08, -8.92, 7.1, 11.5, 0.54), (6.95, 7.65, 0.45, 0.95, 10.6), (-11.2, -10.4, -8.75, -8.15, 6.7)): box(x0, x1, 7 if h > 8 else 3.6 if h > 5 else -0.05, h, z0, z1)
    for x0, x1, z, half in ((-6.4, 9.4, 1.5, 5.65), (-12.4, 1.4, -6.5, 2.65)):
        top = 3.85 + half * PITCH - 0.14; e = half + 0.36; y = top - e * PITCH
        for s in (-1, 1):
            n.grid('plain', [[(x0, top, z), (x1, top, z)], [(x0, y, z + s * e), (x1, y, z + s * e)]], np.zeros((2, 2, 2)), (0, 0, 0), out=(0, 1, s)); n.grid('plain', [[(x0, top - 0.12, z), (x1, top - 0.12, z)], [(x0, y - 0.12, z + s * e), (x1, y - 0.12, z + s * e)]], np.zeros((2, 2, 2)), (0, 0, 0), out=(0, -1, -s))
    n.done()

def make(low):
    global LOW, rng
    LOW = low; start(); shop()
    cellar('store', STORE, -6, 1, dict(south=[DOORS['store']], west=[DOORS['work']], east=[DOORS['side']]), store_floor)
    cellar('work', WORK, -12, -6, dict(east=[DOORS['work']]), lambda f: cobbles(f, (-11.95, -6.05, -8.95, -4.05), 0.17))
    yard(); frames(); outside(); roofs(); fences(); rug(); blocker(); save('shell_low' if low else 'shell')

if __name__ == '__main__':
    for low in (True, False):
        if not sys.argv[1:] or ('low' in sys.argv) == low: make(low)
