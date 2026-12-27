"""Clothes of the people: cut on the first body of each sex, draped by Blender's cloth, then stretched over the others.

    PEOPLE_DATA=<ara3d-data>/assets python tools/gfx/people_wear.py            everything
    PEOPLE_DATA=... python tools/gfx/people_wear.py m tunic short              only these, for a look (written to people-wear.glb all the same)

What was draped is kept in PEOPLE_CACHE, if that is set, and used again as long as its recipe stays the same.
"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import people as P, people_mh as mh, people_fit as F, hashlib, inspect, pickle, bmesh
from people_fit import B, SKIN, BONES, ramp, unit
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter, map_coordinates
OUT = 20 * math.pi / 180   # arms are held off the body while cloth falls
CACHE = os.environ.get('PEOPLE_CACHE')
ARMS = [B[x + y] for x in ('upper', 'fore', 'hand', 'fingers') for y in 'LR']

# --- the body to dress ---------------------------------------------------
_stand = {}
def stand(name):
    """A body: points, quads, weights, its measures, and the same points with arms held out."""
    if name in _stand: return _stand[name]
    q, j, f, w = P.body(name); q, w = q[:SKIN], w[:SKIN]; fc = mh.base()['faces']; fc = fc[(fc < SKIN).all(1)]; s = dict(q=q, f=f, w=w, faces=fc, arm=w[:, ARMS].sum(1), sh=np.array([f['shX'], f['shY'], j['L']['sh'][2]]), side=np.sign(q[:, 0]))
    s['out'] = raise_(s, q, s['arm']); soft(s); _stand[name] = s; return s
def soft(s):
    """Cloth is made for a plainer shape than bare skin: one that spans every hollow of the chest and falls straight from its fullest part."""
    f, q, fc = s['f'], s['out'], s['faces']; y = q[:, 1]; k = ramp(f['hipY'] - 0.2, f['hipY'] - 0.05, y) * ramp(f['shY'] + 0.015, f['shY'] - 0.075, y) * ramp(0.3, 0.08, s['arm']); k = k * (0.45 + 0.55 * ramp(-0.03, 0.05, q[:, 2]))
    body = q[s['arm'] < 0.2]; n, h = 96, 0.01; a = np.arange(n) / n * 2 * math.pi; way = np.stack([np.sin(a), np.cos(a)], 1); ys = np.arange(f['hipY'] - 0.24, f['shY'] + 0.03, h); R = []
    for v in ys: far = (body[np.abs(body[:, 1] - v) < 0.012][:, [0, 2]] @ way.T).max(0); c = way @ way.T; R.append(np.where(c > 0.2, far[None] / np.maximum(c, 0.2), 9).min(1))
    # Downwards it comes in by no more than a third of the way it falls; then everything is evened out.
    R = np.array(R)
    for r in range(len(R) - 2, -1, -1): R[r] = np.maximum(R[r], R[r + 1] - h * 0.3)
    R = gaussian_filter(R, (4.0, 5.0), mode=('nearest', 'wrap')); at = np.stack([(y - ys[0]) / h, np.arctan2(q[:, 0], q[:, 2]) / (2 * math.pi) * n]); r = map_coordinates(np.concatenate([R, R, R], 1), at + [[0], [n]], order=1, mode='nearest')
    p = q.copy(); d = np.linalg.norm(q[:, [0, 2]], axis=1); p[:, [0, 2]] *= (1 + (r / np.maximum(d, 0.03) - 1) * k * (d > 0.03))[:, None]; near = Cloth(q, fc, [], []).near()
    for _ in range(10): p = p + (near @ p - p) * 0.5 * k[:, None]
    s['plain'] = s['q'] + p - q; s['out'] = p
def _turn(s, side): sh = s['sh'] * [side, 1, 1]; return F.about([0, 0, 1], side * OUT), sh
def raise_(s, p, arm):
    out = p.copy()
    for side in (1, -1): R, sh = _turn(s, side); m = p[:, 0] * side > 0; out[m] += arm[m, None] * ((p[m] - sh) @ R.T + sh - p[m])
    return out
def lower_(s, p, arm, side):
    """Undoes `raise_`, exactly for points that move with the arm as much as `arm` says."""
    out = p.copy()
    for i in (1, -1):
        R, sh = _turn(s, i); m = np.where(side == i)[0]; A = np.eye(3) * (1 - arm[m, None, None]) + R * arm[m, None, None]; out[m] = np.linalg.solve(A, (p[m] - arm[m, None] * (sh - R @ sh))[..., None])[..., 0]
    return out

# --- pieces of cloth -----------------------------------------------------
class Cloth:
    """Points, faces of three or four corners, a picture spot for each corner (metres), and what each face is made of."""
    def __init__(s, V, faces, uv, mat, W=None, arm=None, side=None, src=None): s.V, s.faces, s.uv, s.mat, s.W, s.arm, s.side, s.src = np.asarray(V, float), [tuple(map(int, f)) for f in faces], uv, list(mat), W, arm, side, src
    def nor(s):
        out = np.zeros_like(s.V)
        for n in (3, 4):
            f = np.array([x for x in s.faces if len(x) == n])
            if len(f): c = np.cross(s.V[f[:, 1]] - s.V[f[:, 0]], s.V[f[:, 2]] - s.V[f[:, 0]]) if n == 3 else np.cross(s.V[f[:, 2]] - s.V[f[:, 0]], s.V[f[:, 3]] - s.V[f[:, 1]]); [np.add.at(out, f[:, i], c) for i in range(n)]
        return unit(out)
    def rings(s):
        """Edges with one face, as ordered loops, and the way the face goes."""
        once = {}
        for f in s.faces:
            for i in range(len(f)): a, b = f[i], f[(i + 1) % len(f)]; once.pop((b, a), None) if (b, a) in once else once.__setitem__((a, b), 1)
        nxt = {}; [nxt.setdefault(a, b) for a, b in once]; out = []
        while nxt:
            a = next(iter(nxt)); l = [a]; b = nxt.pop(a)
            while b in nxt: l.append(b); b = nxt.pop(b)
            out.append((l, b == a))
        return out
    def near(s): 
        """Neighbours of each point, for smoothing."""
        from scipy.sparse import coo_matrix
        e = np.array([(f[i], f[(i + 1) % len(f)]) for f in s.faces for i in range(len(f))]); n = len(s.V); m = coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (n, n)).tocsr(); m.data[:] = 1; return m.multiply(1 / np.maximum(np.asarray(m.sum(1)), 1)).tocsr()
    def smooth(s, times, by=0.5, hold=None):
        m = s.near(); k = by if hold is None else (by * (1 - np.asarray(hold)))[:, None]
        for _ in range(times): s.V = s.V + (m @ s.V - s.V) * k
        return s

def part(V, faces, uvs, mat, arm, at, way, which, stuff):
    """Makes everything past a plane, or as near to the neckline as `at` says, another stuff, with a clean line between. V may carry more numbers after the first three."""
    V = V.copy()
    if which == 'neck': l = max(Cloth(V[:, :3], faces, uvs, mat).rings(), key=lambda r: V[r[0], 1].mean() if len(r[0]) > 20 else -9)[0]; h = at - cKDTree(V[l, :3]).query(V[:, :3])[0]; h = np.where(np.abs(h) < 0.0008, 0, h)
    else: at, way = np.array(at, float), unit(np.array(way, float)); mine = arm > 0.5 if which == 'arm' else arm <= 0.5; m = np.ones((len(V), 3)); m[:, 0] = np.where(V[:, 0] < 0, -1, 1) if which == 'arm' else 1; h = np.where(mine, ((V[:, :3] * m - at) * way).sum(1), -1.0); on = np.abs(h) < 0.0025; V[on, :3] -= h[on, None] * way * m[on]; h[on] = 0
    V = list(V); h = list(h); new = {}; F_, U_, M_ = [], [], []
    for f, u, k in zip(faces, uvs, mat):
        hs = [h[v] for v in f]
        if max(hs) <= 0 or min(hs) < -0.9: F_.append(f); U_.append(u); M_.append(k); continue
        if min(hs) >= 0: F_.append(f); U_.append(u); M_.append(stuff); continue
        for sign, k2 in ((1, stuff), (-1, k)):
            q, t = [], []
            for i in range(len(f)):
                a, b_ = f[i], f[(i + 1) % len(f)]; ha, hb = h[a] * sign, h[b_] * sign
                if ha >= 0: q.append(a); t.append(u[i])
                if ha * hb < 0:
                    e = (min(a, b_), max(a, b_)); x = ha / (ha - hb)
                    if e not in new: new[e] = len(V); V.append(V[a] * (1 - x) + V[b_] * x); h.append(0.0)
                    q.append(new[e]); t.append(tuple(np.array(u[i]) * (1 - x) + np.array(u[(i + 1) % len(f)]) * x))
            if len(q) == 4: F_.append(q); U_.append(t); M_.append(k2)
            elif len(q) >= 3: [(F_.append([q[0], q[i], q[i + 1]]), U_.append([t[0], t[i], t[i + 1]]), M_.append(k2)) for i in range(1, len(q) - 1)]
    return np.array(V), F_, U_, M_
def cut(name, keep, planes, bands=(), lift=0.012, smooth=6, fine=1):
    """Cloth along a body: the faces of `keep`, made finer, cut by planes (point, way out, which) and with bands of another stuff along some of them."""
    s = stand(name); fc = s['faces'][keep(s)]; used, inv = np.unique(fc.ravel(), return_inverse=True); fc = inv.reshape(-1, 4); co = s['out'][used]
    tex = mh.base(); allf = tex['faces']; t = tex['tex'][(allf < SKIN).all(1)][keep(s)]; uv = tex['uv'][t] * 2.1
    me = bpy.data.meshes.new('t'); me.from_pydata([tuple(p) for p in co], [], [tuple(map(int, x)) for x in fc]); o = bpy.data.objects.new('t', me); bpy.context.collection.objects.link(o); u = me.uv_layers.new(name='UVMap'); u.data.foreach_set('uv', uv.reshape(-1, 2).astype('f4').ravel())
    if fine: modify(o, 'SUBSURF', levels=fine, render_levels=fine)
    tree = cKDTree(s['out'])
    # What a plane cuts is told by how much a spot goes with the arm.
    b = bmesh.new(); b.from_mesh(o.data); bpy.data.objects.remove(o)
    def armed(p): d, i = tree.query(p, 3); return float((s['arm'][i]).mean())
    def geom(which, side):
        if which == 'all': return list(b.verts) + list(b.edges) + list(b.faces)
        fs = [f for f in b.faces if (lambda c: (armed(c) > 0.5) == (which == 'arm') and (which != 'arm' or c.x * side > 0))(f.calc_center_median())]; es = dict.fromkeys(e for f in fs for e in f.edges); vs = dict.fromkeys(v for f in fs for v in f.verts); return list(vs) + list(es) + fs
    for at, way, which in planes:
        for side in ((1, -1) if which == 'arm' else (1,)):
            a, w = Vector(at), Vector(way)
            if which == 'arm': a.x *= side; w.x *= side
            bmesh.ops.bisect_plane(b, geom=geom(which, side), dist=0.004, plane_co=a, plane_no=w, clear_outer=True)
    bmesh.ops.remove_doubles(b, verts=list(b.verts), dist=0.0035); bmesh.ops.triangulate(b, faces=[f for f in b.faces if len(f.verts) > 4]); b.verts.index_update(); l = b.loops.layers.uv[0]
    V = np.array([v.co for v in b.verts]); faces = [[v.index for v in f.verts] for f in b.faces]; uvs = [[tuple(x[l].uv) for x in f.loops] for f in b.faces]; mat = [0] * len(faces); b.free()
    c = Cloth(V, faces, uvs, mat).smooth(smooth); X = np.c_[c.V + c.nor() * lift, V]
    for band in bands: X, faces, uvs, mat = part(X, faces, uvs, mat, s['arm'][tree.query(X[:, 3:], 3)[1]].mean(1), *band)
    d, i = tree.query(X[:, 3:], 4); k = 1 / (d ** 2 + 1e-8); k /= k.sum(1, keepdims=True); W = (s['w'][i] * k[..., None]).sum(1); return Cloth(X[:, :3], faces, uvs, mat, W, W[:, ARMS].sum(1), np.where(X[:, 0] > 0, 1, -1), (i, k))

def around(name, y0, y1, ease, cols=128, step=0.022, flare=0.0, at=None, pleats=0, seed=1, open_=0.0):
    """A skirt from the waist down: it follows the widest part above each spot, and stands off more towards the hem."""
    s = stand(name); body = s['q'][s['arm'] < 0.3]; rows = max(3, int((y0 - y1) / step) + 1); ys = np.linspace(y0, y1, rows); a = np.linspace(open_, 2 * math.pi - open_, cols + (1 if open_ else 0), endpoint=bool(open_)); cz = -0.005; V = np.zeros((rows, len(a), 3)); far = np.zeros(len(a)); rng = np.random.default_rng(seed)
    hold = []
    for r, y in enumerate(ys):
        m = body[np.abs(body[:, 1] - y) < 0.02] - [0, 0, cz]; way = np.stack([np.sin(a), np.cos(a)], 1); reach = (m[:, [0, 2]] @ way.T).max(0) if len(m) else far
        far = np.maximum(far * 0.999, reach); wide = far + ease(y) + flare * (y0 - y) ** 0.9; hold.append(wide)
    hold = np.array(hold)
    for r, y in enumerate(ys):
        k = hold[r] + pleats * min(1, (y0 - y) / 0.25) * (np.cos(a * 11 + 2.6 * np.sin(a * 2 + seed)) + 0.5 * np.cos(a * 17 + 3 * np.sin(a * 3))) * 0.42 - 0.014 * (r == 0); V[r] = np.stack([np.sin(a) * k, np.full(len(a), y), cz + np.cos(a) * k], 1)
    n = len(a); ring = n if not open_ else n - 1; idx = lambda r, c: r * n + c % n; faces, uv = [], []; mid = hold.mean(1)
    for r in range(rows - 1):
        for c in range(ring): faces.append((idx(r, c), idx(r + 1, c), idx(r + 1, c + 1), idx(r, c + 1))); x = [c / n * 2 * math.pi * mid[-1] * 0.8, (c + 1) / n * 2 * math.pi * mid[-1] * 0.8]; uv.append([(x[0], -ys[0] + ys[r]), (x[0], ys[r + 1] - ys[0]), (x[1], ys[r + 1] - ys[0]), (x[1], ys[r] - ys[0])])
    c = Cloth(V.reshape(-1, 3), faces, uv, [0] * len(faces)); c.grid = (rows, n); return c

def drape(c, pin, against, frames=45, grow=0.0, mass=0.25, stiff=12, bend=0.4, gap=0.003, gravity=1.0, seed=0, damp=3, press=0.0):
    """Lets cloth fall over things."""
    key = hashlib.sha1(pickle.dumps((c.V.round(5), c.faces, np.asarray(pin).round(3), [a[0].round(5) for a in against], frames, grow, mass, stiff, bend, gap, gravity, damp, press))).hexdigest()[:20]; file = CACHE and os.path.join(CACHE, key + '.npy')
    if file and os.path.exists(file): c.V = np.load(file); return c
    sc = bpy.context.scene; sc.gravity = (0, -9.81 * gravity, 0); sc.frame_start = 1; sc.frame_end = frames; made = []
    lo, hi = c.V.min(0) - [0.12, 0.3 if grow < 0.01 else 0.08, 0.12], c.V.max(0) + [0.12, 0.05, 0.12]
    for V, fa in against:
        # Only what the cloth can touch, to be quick.
        fa = np.array([tuple(f) if len(f) == 4 else (*f, -1) for f in fa]); mid = V[fa[:, :3]].mean(1); fa = [tuple(x for x in f if x >= 0) for f in fa[((mid > lo) & (mid < hi)).all(1)]]
        me = bpy.data.meshes.new('b'); me.from_pydata([tuple(p) for p in V], [], [tuple(map(int, f)) for f in fa]); o = bpy.data.objects.new('b', me); sc.collection.objects.link(o); o.modifiers.new('c', 'COLLISION'); o.collision.thickness_outer = gap; o.collision.thickness_inner = 0.05; o.collision.cloth_friction = 6; o.collision.use_culling = True; made.append(o)
    me = bpy.data.meshes.new('c'); me.from_pydata([tuple(p) for p in c.V], [], c.faces); o = bpy.data.objects.new('c', me); sc.collection.objects.link(o); made.append(o); g = o.vertex_groups.new(name='pin')
    for i, w in enumerate(pin):
        if w > 0: g.add([i], float(w), 'REPLACE')
    m = o.modifiers.new('cloth', 'CLOTH'); t = m.settings; t.quality = 5; t.mass = mass; t.tension_stiffness = t.compression_stiffness = stiff; t.shear_stiffness = stiff * 0.5; t.bending_stiffness = bend; t.tension_damping = t.compression_damping = t.shear_damping = damp; t.bending_damping = 0.5; t.air_damping = 2; t.vertex_group_mass = 'pin'; t.shrink_min = -grow
    if press: t.use_pressure = True; t.uniform_pressure_force = press
    m.collision_settings.distance_min = gap; m.collision_settings.collision_quality = 2; m.collision_settings.use_self_collision = False; m.point_cache.frame_end = frames
    for f in range(1, frames + 1): sc.frame_set(f)
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); a = np.empty(len(c.V) * 3, 'f4'); e.data.vertices.foreach_get('co', a); a = a.reshape(-1, 3).astype(float)
    for x in made: bpy.data.objects.remove(x)
    if not np.isfinite(a).all() or np.abs(a - c.V).max() > 0.6: print('  cloth flew off', np.abs(a - c.V).max())
    c.V = a
    if file: os.makedirs(CACHE, exist_ok=True); np.save(file, a)
    return c
def hold(c, V, faces, gap):
    """Keeps cloth at least so far outside a shape."""
    t = P.tree(V, faces); gap = np.broadcast_to(gap, len(c.V))
    for i, p in enumerate(c.V):
        at, n, _, d = t.find_nearest(Vector(p))
        if at is None: continue
        h = (Vector(p) - at).dot(n)
        if h < gap[i] and d < 0.06: c.V[i] = np.array(p) + np.array(n) * (gap[i] - h)
    return c
def even(l, V, waves=5, n=0):
    """A closed edge without its wobbles: only the longest waves of it are kept."""
    p = V[l]; at = np.r_[0, np.cumsum(np.linalg.norm(np.roll(p, -1, 0) - p, axis=1))]; at, whole = at[:-1] / at[-1], at[-1]; m = 256; t = np.arange(m) / m; q = np.stack([np.interp(t, np.r_[at, 1], np.r_[p[:, i], p[0, i]]) for i in range(3)], 1); z = np.fft.rfft(q, axis=0); z[waves + 1:] = 0; q = np.fft.irfft(z, m, axis=0); to = at if not n else np.arange(n) / n
    return np.stack([np.interp(to, np.r_[t, 1], np.r_[q[:, i], q[0, i]]) for i in range(3)], 1)
def hems(c, use, waves=5):
    """Edges evened out, and the cloth beside them taken along."""
    m = c.near(); move_ = np.zeros_like(c.V); on = np.zeros(len(c.V), bool)
    for l, closed in c.rings():
        if closed and len(l) > 12 and use(c.V[l]): move_[l] = even(l, c.V, waves) - c.V[l]; on[l] = True
    if not on.any(): return c
    d = move_.copy()
    for _ in range(14): d = np.where(on[:, None], move_, (m @ d) * 0.94)
    c.V = c.V + d; return c
def rolled_hem(c, use, thick=0.0042, flat=1.35):
    """A round hem sewn over the edges."""
    out = []; nor = c.nor(); of = {}
    for f, k in zip(c.faces, c.mat): [of.setdefault(v, k) for v in f]
    for l, closed in c.rings():
        if not closed or len(l) < 13 or not use(c.V[l]): continue
        p = c.V[l]; long = np.linalg.norm(np.roll(p, -1, 0) - p, axis=1).sum(); n = int(np.clip(long / 0.0115, 24, 72)); q = even(l, c.V, 7, n); near = cKDTree(p).query(q)[1]; src = np.array(l)[near]; o = nor[src]
        for _ in range(4): o = unit(o + np.roll(o, 1, 0) + np.roll(o, -1, 0))
        t = unit(np.roll(q, -1, 0) - np.roll(q, 1, 0)); o = unit(o - t * (o * t).sum(1, keepdims=True)); s = np.cross(t, o); b = np.arange(7) / 6 * 2 * math.pi; h = outward(sheet([q - o * 0.0012 + (o * math.sin(x) + s * math.cos(x) * flat) * thick for x in b], True, of[l[0]])); i = np.tile(src, 7); h.W, h.arm, h.side, h.src = c.W[i], c.arm[i], c.side[i], (c.src[0][i], c.src[1][i]); h.hem = np.ones(len(h.V)); out.append(h)
    return out
def rim(c, inn=0.006, deep=0.02, stuff=None, only=None):
    """Turns the edges in, so that cloth has a thickness."""
    nor = c.nor(); V, faces, uv, mat = [c.V], list(c.faces), list(c.uv), list(c.mat); n = len(c.V); more = {k: [getattr(c, k)] for k in ('W', 'arm', 'side') if getattr(c, k) is not None}; src = [[c.src[0]], [c.src[1]]] if c.src else None; m = c.near(); inner = unit(m @ c.V - c.V); of = {}
    for f, k in zip(c.faces, c.mat):
        for v in f: of.setdefault(v, k)
    for l, closed in c.rings():
        if len(l) < 4 or (only and not only(c.V[l])): continue
        l = np.array(l); p = c.V[l]; q = inner[l]
        if closed:
            for _ in range(3): q = unit(q + np.roll(q, 1, 0) + np.roll(q, -1, 0))
        a = p - nor[l] * inn * 0.5 - q * inn * 0.35; b = p - nor[l] * inn + q * inn * 0.5; d = b + q * deep - nor[l] * 0.001; k = len(l); long = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; idx = [l, n + np.arange(k), n + k + np.arange(k), n + 2 * k + np.arange(k)]; V += [a, b, d]
        for r in range(3):
            for i in range(k if closed else k - 1): j = (i + 1) % k; faces.append((int(idx[r][j]), int(idx[r][i]), int(idx[r + 1][i]), int(idx[r + 1][j]))); x0 = long[i]; x1 = long[i + 1] if i + 1 < k else x0 + 0.01; uv.append([(x1, r * inn), (x0, r * inn), (x0, (r + 1) * inn), (x1, (r + 1) * inn)]); mat.append(of[int(l[i])] if stuff is None else stuff)
        for key in more: more[key] += [getattr(c, key)[l]] * 3
        if src: src[0] += [c.src[0][l]] * 3; src[1] += [c.src[1][l]] * 3
        n += 3 * k
    grid = getattr(c, 'grid', None); out = Cloth(np.concatenate(V), faces, uv, mat, *(np.concatenate(more[k]) if k in more else None for k in ('W', 'arm', 'side')), (np.concatenate(src[0]), np.concatenate(src[1])) if src else None); out.grid = grid; return out
def twice(c):
    """The same cloth seen from behind as well."""
    n = len(c.V); nor = c.nor(); V = np.concatenate([c.V, c.V - nor * 0.003]); d = lambda x: None if x is None else np.concatenate([x, x])
    return Cloth(V, c.faces + [tuple(v + n for v in f[::-1]) for f in c.faces], c.uv + [u[::-1] for u in c.uv], c.mat * 2, d(c.W), d(c.arm), d(c.side), (d(c.src[0]), d(c.src[1])) if c.src else None)
def both_(*cs):
    """Several pieces as one."""
    V, faces, uv, mat, n = [], [], [], [], 0
    for c in cs: V.append(c.V); faces += [tuple(v + n for v in f) for f in c.faces]; uv += c.uv; mat += c.mat; n += len(c.V)
    out = Cloth(np.concatenate(V), faces, uv, mat, *(np.concatenate([getattr(c, k) for c in cs]) if all(getattr(c, k) is not None for c in cs) else None for k in ('W', 'arm', 'side'))); out.hem = np.concatenate([getattr(c, 'hem', np.zeros(len(c.V))) for c in cs]); return out

# --- shapes made straight away --------------------------------------------
def sheet(rings, closed=True, mat=0, turn=False):
    """Rows of points, joined. Seen from outside when rows go down and columns go from the front to the left."""
    R = np.asarray(rings, float); r, n = R.shape[:2]; ring = n if closed else n - 1; idx = lambda a, b: a * n + b % n; faces, uv = [], []
    w = np.linalg.norm(np.diff(np.concatenate([R, R[:, :1]], 1), axis=1), axis=2).max(0); u = np.r_[0, np.cumsum(w)]; h = np.linalg.norm(np.diff(R, axis=0), axis=2).max(1) if r > 1 else np.zeros(0); v = np.r_[0, np.cumsum(h)]
    for a in range(r - 1):
        for b in range(ring): f = [(idx(a, b), u[b], v[a]), (idx(a + 1, b), u[b], v[a + 1]), (idx(a + 1, b + 1), u[b + 1], v[a + 1]), (idx(a, b + 1), u[b + 1], v[a])]; f = f[::-1] if turn else f; faces.append(tuple(x[0] for x in f)); uv.append([(x[1], -x[2]) for x in f])
    c = Cloth(R.reshape(-1, 3), faces, uv, [mat] * len(faces)); c.grid = (r, n); return c
def outward(c):
    v = 0
    for f in c.faces: a = c.V[f[0]]; v += sum(a @ np.cross(c.V[f[i]], c.V[f[i + 1]]) for i in range(1, len(f) - 1))
    if v < 0: c.faces = [f[::-1] for f in c.faces]; c.uv = [u[::-1] for u in c.uv]
    return c
def pipe(path, rad, around=8, mat=0, flat=(1, 1), up=(0, 1, 0)):
    """A rod or strap along a path. `flat` makes it a band: how wide along `up` and how thick."""
    p = np.asarray(path, float); n = len(p); t = unit(np.gradient(p, axis=0)); rad = np.broadcast_to(rad, n); rings = []
    for i in range(n):
        s = unit(np.cross(t[i], np.asarray(up if np.ndim(up) == 1 else up[i], float))); 
        if np.linalg.norm(s) < 0.5: s = np.array([1.0, 0, 0])
        w = np.cross(s, t[i]); a = np.arange(around) / around * 2 * math.pi; sq = lambda x: np.sign(x) * np.abs(x) ** (0.6 if flat != (1, 1) else 1); rings.append(p[i] + rad[i] * (np.outer(sq(np.cos(a)), w) * flat[0] + np.outer(sq(np.sin(a)), s) * flat[1]))
    rings = [np.repeat(p[:1], around, 0)] + rings + [np.repeat(p[-1:], around, 0)]; return outward(sheet(rings, True, mat))
def ball_(at, r, mat=0, n=10, turn=None):
    r = np.broadcast_to(r, 3); a = np.arange(n) / n * 2 * math.pi; R = [np.stack([np.sin(a) * math.sin(t), np.full(n, math.cos(t)), np.cos(a) * math.sin(t)], 1) * r for t in np.linspace(0.02, math.pi - 0.02, max(4, n // 2 + 1))]; R = np.array(R)
    return sheet((R if turn is None else R @ np.asarray(turn).T) + np.asarray(at), True, mat)
def plate(shape, thick, mat=0, bend=None):
    """A flat outline (x, y) with some thickness, facing +z."""
    s = np.asarray(shape, float); c = s.mean(0); r = lambda k, z: np.c_[c + (s - c) * k, np.full(len(s), z)]; o = outward(sheet([r(0.0, thick / 2 + 0.001), r(0.9, thick / 2), r(1, thick / 5), r(1, -thick / 5), r(0.9, -thick / 2), r(0, -thick / 2 - 0.001)], True, mat))
    if bend: o.V = bend(o.V)
    return o
def move(c, at=(0, 0, 0), R=None): c.V = (c.V if R is None else c.V @ np.asarray(R).T) + np.asarray(at); return c
def stuff(c, m): c.mat = [m] * len(c.mat); return c
def mirror(c): V = c.V * [-1, 1, 1]; o = Cloth(V, [f[::-1] for f in c.faces], [u[::-1] for u in c.uv], c.mat); return o

# --- what moves with what ------------------------------------------------
def only(c, *bones):
    """The whole piece on a few bones: ('hips', .5), or with a number for each point."""
    c.W = np.zeros((len(c.V), len(BONES)))
    for b, k in bones: c.W[:, B[b]] += k
    c.W /= np.maximum(c.W.sum(1, keepdims=True), 1e-9); return c
def swing(s, c, legs, below=0.0):
    """How a skirt goes with the legs."""
    f = s['f']; y, x = c.V[:, 1], c.V[:, 0]; d = ramp(f['hipY'] + 0.05, f['hipY'] - 0.28, y); up = ramp(f['spineY'] - 0.05, f['spineY'] + 0.07, y); l = ramp(-0.08, 0.08, x); k = d * legs; return only(c, ('spine', up), ('thighL', (1 - up) * k * l), ('thighR', (1 - up) * k * (1 - l)), ('skirt', (1 - up) * d * (1 - legs)), ('hips', (1 - up) * (1 - d)))
def follow(s, c, k=6, neck=0.25, src='q'):
    """Weights of the body underneath."""
    d, i = cKDTree(s[src]).query(c.V, k); u = 1 / (d ** 2 + 1e-7); c.W = (s['w'][i] * (u / u.sum(1, keepdims=True))[..., None]).sum(1); return calm(c, neck)
def calm(c, neck=0.25):
    """Clothes do not turn along with the head."""
    for b, k in (('neck', neck), ('head', 0)): x = c.W[:, B[b]] * (1 - k); c.W[:, B[b]] -= x; c.W[:, B['chest']] += x
    return c

# --- the wardrobe: each gives (Cloth, stuffs) for the first body of a sex ----
WOOL, TRIM, HOSE, BELT, BOOT, OVER, CLOAK, HAT = range(1, 9)
def dyed(mat, n): return f'{mat} dye={n}'
_kept = {}
def kept(fn):
    def g(sex, *a):
        k = (fn.__name__, sex, *a)
        if k not in _kept: _kept[k] = fn(sex, *a)
        return _kept[k]
    return g
def axis(s): d = np.array([math.sin(OUT), -math.cos(OUT), 0]); return d, s['sh'] + d * (s['f']['upper'] + s['f']['fore'])
def waist(sex): f = stand(sex + '0')['f']; return f['spineY'] - (0.02 if sex == 'm' else -0.045)
@kept
def upper(sex, kind):
    s = stand(sex + '0'); f = s['f']; d, wr = axis(s); w = waist(sex); y = s['q'][s['faces']][:, :, 1]; n = f['neckY']; el = s['sh'] + d * f['upper']
    neck = ((0, n + 0.004, 0.0), (0, 1, 0.36)) if sex == 'm' else ((0, n - 0.006, 0.0), (0, 1, 0.62)); end = {'tunic': wr - d * 0.004, 'rolled': el + d * 0.045, 'wide': wr + d * 0.0, 'vest': s['sh'] + [0.02, 0.0, 0]}[kind]; way = d if kind != 'vest' else unit(np.array([1, 0.12, 0])); low = w - 0.014
    arm = s['arm'][s['faces']].mean(1); keep = lambda _: ((y.max(1) > low - 0.06) & (y.min(1) < n + 0.08) & (arm < 0.5)) | ((arm >= 0.5) & (y.min(1) > 0.85))
    band = {'tunic': 0.035, 'rolled': 0.0, 'wide': 0.05, 'vest': 0.012}[kind]; at = np.array(neck[0]); up = unit(np.array(neck[1]))
    bands = [(0.022 if kind != 'vest' else 0.014, None, 'neck', 1)] + ([(tuple(end - way * band), tuple(way), 'arm', 1)] if band else [])
    lift = {'tunic': 0.011, 'rolled': 0.013, 'wide': 0.015, 'vest': 0.026}[kind] * (1 if sex == 'm' else 0.85)
    c = cut(sex + '0', keep, [(neck[0], neck[1], 'body'), ((0, low, 0), (0, -1, 0), 'body'), (tuple(end), tuple(way), 'arm')], bands, lift, 8 if kind != 'vest' else 14); high = (c.V - at) @ up; along = ((c.V - s['sh'] * [1, 1, 1]) * np.c_[c.side, np.ones(len(c.V)), np.ones(len(c.V))] * 1.0)
    P_ = c.V * np.c_[c.side, np.ones((len(c.V), 2))]; t = (P_ - s['sh']) @ d; off = P_ - s['sh'] - np.outer(t, d); arm = ramp(0.4, 0.8, c.arm)
    if kind == 'wide': k = 1 + arm * ramp(0.02, f['upper'] + f['fore'], t) ** 1.4 * 2.3; new = s['sh'] + np.outer(t + arm * ramp(0.1, 0.5, t) * 0.02, d) + off * k[:, None]; c.V = new * np.c_[c.side, np.ones((len(c.V), 2))]
    if kind == 'tunic': k = 1 + arm * 0.24 * ramp(0.1, 0.22, t) * ramp(f['upper'] + f['fore'] - 0.03, f['upper'] + 0.05, t); new = s['sh'] + np.outer(t, d) + off * k[:, None]; c.V = new * np.c_[c.side, np.ones((len(c.V), 2))]
    if kind == 'rolled': k = 1 + arm * 0.26 * ramp(0.1, 0.24, t); new = s['sh'] + np.outer(t, d) + off * k[:, None]; c.V = new * np.c_[c.side, np.ones((len(c.V), 2))]
    edge = ramp(-0.022, -0.008, high) * (c.arm < 0.35); hem = ramp(0.045, 0.012, c.V[:, 1] - low) * (c.arm < 0.3); cuff = 0.96 * ramp(end @ d - s['sh'] @ d - 0.035, end @ d - s['sh'] @ d - 0.02, t) * arm if kind != 'wide' and kind != 'vest' else 0; yoke = 0.5 * ramp(f['shY'] - 0.03, f['shY'] + 0.05, c.V[:, 1]) * (c.arm < 0.4)
    if kind == 'vest': drape(c, np.maximum.reduce([edge, hem, yoke, 0.97 * ramp(-0.05, -0.02, (P_ - end) @ way)]), [(s['out'], s['faces']), upper(sex, 'tunic')[2]], 30, 0.0, stiff=30, bend=3, gap=0.005)
    else: drape(c, np.clip(np.maximum.reduce([edge, hem * np.ones(len(c.V)), cuff * np.ones(len(c.V)), yoke]), 0, 1), [(s['out'], s['faces'])], 40 if kind != 'wide' else 50, 0.05 if sex == 'm' else 0.03, gap=0.004)
    # A clean line at the neck and the sleeves; the lower edge goes under the belt.
    ends = lambda p: p[:, 1].mean() > low + 0.05
    for _ in range(2):
        hold(c, s['out'], s['faces'], 0.004 + 0.004 * ramp(0.5, 0.9, c.arm)); hold(c, *upper(sex, 'tunic')[2], 0.002 + 0.0055 * ramp(low + 0.02, low + 0.06, c.V[:, 1])) if kind == 'vest' else None; hems(c, ends)
    # The shirt fills the belt, and hangs over it a little.
    k_ = skirt_(sex, *LENGTH[sex]).V; k_ = k_[(k_[:, 1] < w) & (k_[:, 1] > w - 0.045)]; th = np.arange(72) / 72 * 2 * math.pi; way_ = np.stack([np.sin(th), np.cos(th)], 1); far = gaussian_filter((k_[:, [0, 2]] @ way_.T).max(0), 2, mode='wrap') + (0.006 if kind == 'vest' else 0.001)
    r_ = np.linalg.norm(c.V[:, [0, 2]], axis=1); y_ = c.V[:, 1] - low; want = np.interp(np.arctan2(c.V[:, 0], c.V[:, 2]) % (2 * math.pi), np.r_[th, 2 * math.pi], np.r_[far, far[0]]) + 0.007 * np.exp(-((y_ - 0.055) / 0.018) ** 2) - r_; go_ = ramp(0.13, 0.045, y_) * (c.arm < 0.3); c.V[:, [0, 2]] *= (1 + np.maximum(0, want) * go_ / r_)[:, None]
    solid = (c.V.copy(), list(c.faces)); sewn = rolled_hem(c, ends) if kind != 'rolled' else []
    c = rim(c, 0.009, 0.014 if kind != 'wide' else 0.11, only=ends); calm(c); [calm(x) for x in sewn]
    parts = [c] + sewn
    if kind == 'rolled':
        for side in (1, -1):
            # The sleeve rolled up into a thick, uneven ring.
            a = np.arange(28) / 28 * 2 * math.pi; u, v = np.array([math.cos(OUT), math.sin(OUT), 0]), np.array([0, 0, 1.0]); R = []; now = c.V * np.c_[c.side, np.ones((len(c.V), 2))]; tt = (now - s['sh']) @ d; m = (np.abs(tt - (end - s['sh']) @ d + 0.006) < 0.014) & (c.arm > 0.5); cc = now[m] - s['sh'] - np.outer(tt[m], d); mid_ = cc.mean(0); r0 = np.linalg.norm(cc - mid_, axis=1).mean()
            for b in np.linspace(0, 2 * math.pi, 11)[:-1]: tw = 0.0025 * np.sin(a * 5 + b * 2) + 0.002 * np.sin(a * 11 + 1); r = r0 + 0.006 + (0.0105 + tw) * np.cos(b) ; h = 0.002 + (0.026 + 2 * tw) * np.sin(b); R.append(end + mid_ + np.outer(np.cos(a) * r, u) + np.outer(np.sin(a) * r, v) + np.outer(np.ones(28) * h, d))
            q = outward(sheet(R + [R[0]], True, 0)); q = q if side > 0 else mirror(q); q.W = np.zeros((len(q.V), len(BONES))); q.W[:, B['fore' + 'LR'[side < 0]]] = 0.6; q.W[:, B['upper' + 'LR'[side < 0]]] = 0.4; q.arm = np.ones(len(q.V)); q.side = np.full(len(q.V), side); q.hem = np.ones(len(q.V)); parts.append(q)
    c = both_(*parts); return c, None, solid
def top(sex, kind, mats): c, _, _ = upper(sex, kind); o = Cloth(c.V.copy(), c.faces, c.uv, c.mat, c.W.copy(), c.arm, c.side); o.hem = c.hem; return o, mats
@kept
def skirt_(sex, hem, flare, ease, pleats, band):
    s = stand(sex + '0'); w = waist(sex); legs = s['faces'][s['arm'][s['faces']].max(1) < 0.05]; c = around(sex + '0', w + 0.015, hem, lambda y: ease, 144 if hem < 0.3 else 128, 0.024 if hem < 0.3 else 0.021, flare, pleats=pleats); pin = np.zeros(len(c.V)); pin[:c.grid[1] * 2] = 1
    drape(c, pin, [(s['q'], legs)], 55 if hem < 0.3 else 45, 0.0, bend=0.25); c.V[:, 1] = np.maximum(c.V[:, 1], 0.012); hold(c, s['q'], legs, 0.006); n = c.grid[1]; c.mat = [1 if i // n >= c.grid[0] - 1 - band else 0 for i in range(len(c.faces))]; return c
def skirt(sex, hem, flare=0.16, ease=0.012, pleats=0.02, band=2, legs=0.88):
    c = skirt_(sex, hem, flare, ease, pleats, band); solid = c; c = rim(c, 0.005, 0.02, only=lambda p: p[:, 1].mean() < waist(sex) - 0.1); swing(stand(sex + '0'), c, legs); return c, [dyed('wool', WOOL), dyed('wool', TRIM)]
def solids(sex, long=False, over=False):
    """Everything a cloak or an apron lies on."""
    s = stand(sex + '0'); k = skirt_(sex, *((0.03, 0.2, 0.014, 0.03, 2) if long else LENGTH[sex])); return [(s['out'], s['faces']), upper(sex, 'vest' if over else 'tunic')[2], (k.V, k.faces)]
LENGTH = {'m': (0.55, 0.115, 0.012, 0.016, 2), 'f': (0.6, 0.15, 0.012, 0.018, 2)}
def girth(sex, y, n=64, extra=0.0, long=False):
    """How far clothes reach at a height, all around."""
    flat = upper_flat(sex); P_ = np.concatenate([flat[0][flat[1] < 0.2]] + [a[0] for a in solids(sex, long)[2:]]); a = np.arange(n) / n * 2 * math.pi; way = np.stack([np.sin(a), np.cos(a)], 1); m = P_[(np.abs(P_[:, 1] - y) < 0.016) & (np.abs(P_[:, 0]) < (0.33 if y < waist(sex) - 0.05 else 0.24 if y < waist(sex) + 0.08 else 0.2))]; r = (m[:, [0, 2]] @ way.T).max(0)
    # Support in every direction, turned back into a distance.
    pts = []; 
    for i in range(n): c_ = np.clip(way @ way[i], 1e-3, None); ok = way @ way[i] > 0.2; pts.append((r[ok] / c_[ok]).min())
    k = np.array(pts); k = (np.roll(k, 1) + k * 2 + np.roll(k, -1)) / 4; return np.stack([np.sin(a) * (k + extra), np.full(n, y), np.cos(a) * (k + extra)], 1), a
def belt(sex):
    y = waist(sex) - 0.002; g, a = girth(sex, y, 72, 0.0045); out = unit(g * [1, 0, 1]); h = 0.019; tilt = np.stack([0 * a, -0.008 * np.cos(a), 0 * a], 1); g = g + tilt
    prof = [(-0.016, h - 0.002), (0.002, h), (0.0035, h - 0.003), (0.0035, 0), (0.0035, -h + 0.003), (0.002, -h), (-0.008, -h)]; c = sheet([g + out * p[0] + [0, p[1], 0] for p in prof], True, 0); f = g[0] + [0.0, 0, 0.004]
    # Buckle, the end of the belt pulled through it and hanging down.
    fr = [f + [x * 0.026, yy * 0.026, 0.003] for x, yy in ((-1, -1), (-1, 1), (1, 1), (1, -1), (-1, -1))]; b = [pipe([fr[i], (fr[i] + fr[i + 1]) / 2, fr[i + 1]], 0.0035, 8, 1) for i in range(4)] + [pipe([f + [-0.024, 0, 0.004], f + [0.024, 0, 0.006]], 0.0025, 6, 1)]
    t = [f + [0.03, 0.0, 0.004], f + [0.045, -0.012, 0.009], f + [0.05, -0.04, 0.009], f + [0.052, -0.09, 0.011], f + [0.054, -0.15, 0.015], f + [0.054, -0.19, 0.02]]; e = pipe(t, 0.013, 8, 0, (0.15, 1.0), up=(0, 0, 1)); c = both_(c, *b, e); s = stand(sex + '0'); l = ramp(-0.02, -0.12, c.V[:, 1] - y); only(c, ('spine', 0.45 * (1 - l)), ('hips', 0.55 * (1 - l)), ('thighL', l * 0.6), ('hips', l * 0.4)); return c, [f'leather dye={BELT} polish=.25', 'brass polish=.5']
def pouch(sex):
    y = waist(sex) - 0.05; g, a = girth(sex, waist(sex) - 0.005, 72, 0.0); i = 13; p = g[i]; o = unit(p * [1, 0, 1]); R = np.stack([np.cross([0, 1, 0], o), [0, 1, 0], o], 1); c = ball_((0, 0, 0), (0.052, 0.06, 0.03), 0, 18); c.V[:, 1] -= 0.012 * (1 - (c.V[:, 0] / 0.052) ** 2) * (c.V[:, 1] < 0); c.V[:, 0] *= 1 + 0.18 * (c.V[:, 1] < 0)
    flap = plate([(math.cos(x) * 0.055, 0.02 + math.sin(x) * (0.032 if math.sin(x) > 0 else 0.045)) for x in np.linspace(0, 2 * math.pi, 25)[:-1]], 0.006, 0, lambda V: V * [1, 1, 1] + np.c_[0 * V[:, 0], 0 * V[:, 0], 0.031 - 3.5 * V[:, 0] ** 2 - 6 * np.maximum(0, V[:, 1] - 0.02) ** 2]); st = [pipe([(x, 0.03, 0.02), (x, 0.06, 0.008), (x, 0.075, -0.005), (x, 0.05, -0.02)], 0.008, 6, 0, (0.2, 1), (0, 0, 1)) for x in (-0.025, 0.025)]; k = ball_((0, -0.018, 0.033), (0.006, 0.006, 0.004), 1, 8)
    c = both_(c, flap, *st, k); move(c, p + o * 0.036 + [0, -0.062, 0], R); return only(c, ('hips', 0.65), ('thighL', 0.35)), [f'leather dye={BELT} polish=.2', 'brass polish=.5']
def legs(sex):
    s = stand(sex + '0'); y = s['q'][s['faces']][:, :, 1]; hip = s['f']['hipY']; keep = lambda s: (s['arm'][s['faces']].max(1) < 0.05) & (y.min(1) < hip - 0.03) & (y.max(1) > 0.06); c = cut(sex + '0', keep, [((0, hip - 0.2, 0), (0, 1, 0), 'all'), ((0, 0.085, 0), (0, -1, 0), 'all')], (), 0.006, 5); s2 = c.V[:, 1]; pin = np.maximum(ramp(hip - 0.25, hip - 0.21, s2), ramp(0.11, 0.095, s2)); drape(c, pin, [(s['q'], s['faces'])], 30, 0.018, bend=0.6, gap=0.003); hold(c, s['q'], s['faces'], 0.004); return calm(c), [dyed('wool', HOSE)]
def boots(sex, high):
    s = stand(sex + '0'); q, w = s['q'], s['w']; k = (w[:, B['footL']] + w[:, B['shinL']]) > 0.5; p = q[k]; an = np.array([s['f']['hipX'], 0, p[np.abs(p[:, 1] - 0.09) < 0.02][:, 2].mean()]); Y = F.about([0, 1, 0], 0.1); loc = (p - an) @ Y; ft = loc[loc[:, 1] < 0.07]; toe, heel = ft[:, 2].max() + 0.018, ft[:, 2].min() - 0.006; ball = np.abs(ft[(ft[:, 2] > toe * 0.55) & (ft[:, 2] < toe * 0.75), 0]).max() + 0.006; n = 36; a = np.arange(n) / n * 2 * math.pi; ca, sa = np.cos(a), np.sin(a)
    # The line of the sole.
    front = ca > 0; z = np.where(front, np.abs(ca) ** 0.85 * toe, -np.abs(ca) ** 0.8 * -heel * 1.0); zz = z / toe; half = np.where(z > 0, ball * (0.74 + 0.26 * np.sin(np.clip(zz / 0.62, 0, 1) * math.pi / 2)), ball * 0.72); x = np.sign(sa) * np.abs(sa) ** 0.62 * half - 0.006 * np.clip(zz, 0, 1) ** 2; sole = np.stack([x, 0 * x, z], 1); R = []; M_ = []
    def shaft(y): m = p[np.abs(loc[:, 1] - y) < 0.02]; m = loc[np.abs(loc[:, 1] - y) < 0.02]; c = np.array([(m[:, 0].min() + m[:, 0].max()) / 2, (m[:, 2].min() + m[:, 2].max()) / 2]); way = np.stack([sa, ca], 1); r = ((m[:, [0, 2]] - c) @ way.T).max(0); return c, r
    ys = np.linspace(high, 0.125, max(3, int((high - 0.125) / 0.02))); 
    for y in ys: c_, r = shaft(y); r = r + (0.019 if high > 0.15 else 0.011) + 0.003 * ramp(high - 0.1, high, y) + 0.0022 * np.sin(y * 190 + 1.5 * np.sin(a) + a) * ramp(high, high - 0.05, y) * (1 if high > 0.15 else 0.3); R.append(np.stack([c_[0] + sa * r, np.full(n, y) + 0.004 * np.sin(2 * a), c_[1] + ca * r], 1))
    top_ = R[-1]; cf = np.clip(ca, 0, 1) ** 1.3
    for kf, yf, ks, yy in ((0.1, 0.108, 0.12, 0.105), (0.27, 0.092, 0.35, 0.085), (0.47, 0.076, 0.6, 0.066), (0.67, 0.062, 0.8, 0.049), (0.85, 0.049, 0.92, 0.035), (0.965, 0.036, 0.99, 0.024), (1.0, 0.023, 1.02, 0.014)): k_ = kf * cf + ks * (1 - cf); R.append(np.stack([top_[:, 0] * (1 - k_) + sole[:, 0] * k_, yf * cf + yy * (1 - cf) + 0.0015 * np.sin(yf * 260 + a * 2) * (kf < 0.6), top_[:, 2] * (1 - k_) + sole[:, 2] * k_], 1))
    nrows = len(R); wide = sole * [1.07, 1, 1.03]; R += [wide + [0, 0.013, 0], wide + [0, 0.011, 0], wide * [1.0, 1, 1.0] + [0, 0.001, 0], wide * [0.94, 1, 0.97], wide * [0.02, 1, 0.02]]; c = sheet(R, True); c.mat = [0 if i // n < nrows - 1 else 1 for i in range(len(c.faces))]
    if high > 0.2: # A folded cuff and a strap around the ankle.
        g = R[0]; mid = g.mean(0); o = unit((g - mid) * [1, 0, 1]); cuff = sheet([g + o * -0.006 + [0, -0.03, 0], g + o * -0.004 + [0, 0.004, 0], g + o * 0.002 + [0, 0.008, 0], g + o * 0.007 + [0, 0.002, 0], g + o * 0.0085 + [0, -0.02, 0], g + o * 0.010 + [0, -0.052, 0] + np.outer(np.sin(a * 5) * 0.003, [0, 1, 0]), g + o * 0.005 + [0, -0.054, 0]], True, 0); c = both_(c, cuff); st = R[int(len(ys)) - 1]; m2 = st.mean(0); o = unit((st - m2) * [1, 0, 1]); band = sheet([st + o * e + [0, h - 0.006 * 0, 0] for e, h in ((-0.002, 0.012), (0.0035, 0.011), (0.0045, 0), (0.0035, -0.011), (-0.002, -0.012))], True, 1); c = both_(c, band, ball_(st[n // 4] + o[n // 4] * 0.005, (0.005, 0.012, 0.012), 2, 8))
    else: g = R[0]; mid = g.mean(0); o = unit((g - mid) * [1, 0, 1]); c = both_(c, sheet([g + o * e + [0, h, 0] for e, h in ((-0.008, -0.02), (-0.006, 0.002), (0.0, 0.005), (0.004, 0.001), (0.003, -0.006))], True, 1))
    y = c.V[:, 1]; move(c, an, Y); f = ramp(0.14, 0.075, y); c = both_(only(c, ('footL', f), ('shinL', 1 - f)), (lambda m: only(m, ('footR', f), ('shinR', 1 - f)))(mirror(c))); return c, [f'leather dye={BOOT} polish=.2', 'leather', 'brass polish=.4']
def apron(sex, bib):
    """A linen apron: the panel in front, tied at the back."""
    s = stand(sex + '0'); y0 = waist(sex); top_ = s['f']['shY'] - (0.09 if sex == 'm' else 0.11) if bib else y0 + 0.012; low = 0.5 if sex == 'm' else 0.42; al = solids(sex, sex == 'f'); T = [P.tree(a[0], a[1]) for a in al]; rows = int((top_ - low) / 0.02); cols = 41; R = np.zeros((rows, cols, 3)); ys = np.linspace(top_, low, rows)
    G = {round(float(y), 4): girth(sex, max(y, low, 0.58 if sex == 'm' else 0), 96, 0, sex == 'f') for y in ys}; run = np.zeros(96)
    for r, y in enumerate(ys):
        g, a = G[round(float(y), 4)]; rad = np.linalg.norm(g[:, [0, 2]], axis=1); run = np.maximum(run * (0.0 if y > y0 else 1), rad); half = 0.62 + 0.5 * ramp(top_ - 0.03, y0 + 0.05, y) if bib and y > y0 + 0.02 else 1.32 - 0.12 * ramp(y0, low, y); th = np.linspace(-half, half, cols); k = np.interp(th % (2 * math.pi), np.r_[a, 2 * math.pi], np.r_[run, run[0]]) + 0.007 + 0.02 * ramp(y0, low, y); R[r] = np.stack([np.sin(th) * k, np.full(cols, y), np.cos(th) * k], 1)
    c = sheet(R[:, :], False); c.grid = (rows, cols); y = c.V[:, 1]; pin = np.zeros(len(c.V)); row = np.arange(len(c.V)) // cols; col = np.arange(len(c.V)) % cols; near = np.argmin(np.abs(ys - y0)); pin[np.abs(row - near) <= 0] = 1
    if bib: pin[(row == 0)] = 1
    drape(c, pin, al, 40, 0.02, bend=0.35, gap=0.006); hem = c.V.reshape(rows, cols, 3); c.mat = [0] * len(c.faces); c = rim(c, 0.003, 0.012); parts = [c]
    g, a = girth(sex, y0, 72, 0.008, sex == 'f'); b = sheet([g + unit(g * [1, 0, 1]) * e + [0, h, 0] for e, h in ((-0.022, 0.012), (0.0, 0.0125), (0.002, 0), (0.001, -0.013), (-0.006, -0.014))], True, 1); parts.append(b); bk = g[36] + [0, 0, -0.008]
    # A bow at the back: two loops, two ends and the knot.
    for i in (1, -1):
        t = np.linspace(0, 1, 13); lp = np.stack([i * (0.012 + 0.06 * np.sin(t * math.pi) ** 0.8), 0.022 * np.sin(t * 2 * math.pi) - 0.012 * np.sin(t * math.pi), -0.006 - 0.012 * np.sin(t * math.pi)], 1) + bk; parts.append(pipe(lp, 0.011, 8, 1, (1.0, 0.16), up=(0.0, 0.25, -1)))
        e = np.stack([i * (0.008 + 0.028 * t + 0.008 * np.sin(t * 5)), -0.01 - 0.25 * t * (1 if i > 0 else 0.84), -0.008 - 0.012 * np.sin(t * 4)], 1) + bk; parts.append(pipe(e, 0.0115, 8, 1, (1, 0.14), up=(1, 0, 0.15)))
    parts.append(ball_(bk + [0, 0, -0.004], (0.015, 0.014, 0.011), 1, 10)); c = both_(*parts)
    y = c.V[:, 1]; swing(s, c, 0.8); u = follow(s, Cloth(np.where(c.V[:, 1:2] > 0, c.V, c.V), c.faces, c.uv, c.mat), 10).W; u[:, ARMS] = 0; u /= np.maximum(u.sum(1, keepdims=True), 1e-9); k = ramp(y0 - 0.02, y0 + 0.05, y)[:, None]; c.W = c.W * (1 - k) + u * k; tail = (c.V[:, 2] < bk[2] + 0.006) & (np.abs(c.V[:, 0]) < 0.09) & (y < y0 + 0.03); d = ramp(y0, y0 - 0.2, y); c.W[tail] = 0; c.W[tail, B['hips']] = 1 - d[tail] * 0.7; c.W[tail, B['skirt']] = d[tail] * 0.7
    if bib: # Straps over the shoulders, crossing behind.
        trs = [P.tree(lower_(s, *upper_flat(sex, k)), upper(sex, k)[2][1]) for k in ('tunic', 'rolled')]; out = []
        for i in (1, -1):
            # Seen from the middle of the chest: up the front, over the shoulder and down the back.
            a0 = hem[0, cols - 3 if i > 0 else 2]; mid = np.array([s['f']['chestY'] + 0.06, 0.0]); t0 = math.atan2(a0[2] - mid[1], a0[1] - mid[0]); t1 = -(math.pi - math.atan2(0.085, mid[0] - y0 + 0.05)); pts = []
            for t in np.linspace(0, 1, 44):
                th = t0 + (t1 - t0) * t; x = np.interp(th, [t1, -1.0, 0.0, t0], [-i * 0.085, i * 0.045, i * 0.088, a0[0]]); dirn = np.array([0, math.cos(th), math.sin(th)]); org = np.array([x, mid[0], mid[1]])
                hs = [np.array(h[0]) for h in (tr.ray_cast(Vector(org + dirn * 0.45), Vector(-dirn), 0.45) for tr in trs) if h[0] is not None]; pts.append((max(hs, key=lambda h: h @ dirn) + dirn * 0.008, dirn) if hs else None)
            pts = [x for x in pts if x is not None]; path = np.array([x[0] for x in pts]); 
            for _ in range(3): path[1:-1] = (path[:-2] + 2 * path[1:-1] + path[2:]) / 4
            nn = np.array([x[1] for x in pts]); tg = unit(np.gradient(path, axis=0)); side = np.cross(tg, nn); out.append(pipe(path, 0.013, 8, 1, (1, 0.16), up=side))
        st = both_(*out); follow(s, st, 10);  st.W /= st.W.sum(1, keepdims=True); c = both_(c, st)
    return c, [dyed('linen', OVER), dyed('linen', OVER)]
@kept
def upper_flat(sex, kind='tunic'):
    """The draped top without its turned edges, and how it goes with the arms."""
    c, _, sol = upper(sex, kind); n = len(sol[0]); return sol[0], c.arm[:n], c.side[:n]
def cloak(sex, long):
    """Hangs from the shoulders down the back, open in front."""
    s = stand(sex + '0'); f = s['f']; al = solids(sex, True); al[1] = upper(sex, 'vest')[2]; al.append(upper(sex, 'tunic')[2]); n = 81; y0 = f['neckY'] - (0.02 if sex == 'm' else 0.03); low = 0.2 if long else 0.75; wide = 1.62; th = math.pi + np.linspace(-wide, wide, n); R = []; ln = f['shY'] + 0.05 - low; rows = int(ln / 0.03) + 8
    for r in range(rows):
        t = r / (rows - 1); d = t * (ln + 0.13)
        # First out over the shoulders, then down.
        out = np.minimum(d, 0.125) / 0.125; drop = max(0, d - 0.125); sx, sz = 0.085 + 0.125 * math.sin(out * math.pi / 2) + 0.05 * ramp(0, 0.5, drop) , 0.075 + 0.055 * math.sin(out * math.pi / 2) + 0.06 * ramp(0, 0.6, drop); y = y0 - 0.055 * (1 - math.cos(out * math.pi / 2)) - drop
        fold = 0.014 * ramp(0.05, 0.4, drop) * np.cos(th * 11 + 1.5 * np.sin(th * 2)); R.append(np.stack([np.sin(th) * (sx + fold), np.full(n, y) - 0.03 * np.clip(np.cos(th), 0, 1) * out, np.cos(th) * (sz + fold) - 0.012], 1))
    c = sheet(R, False); row = np.arange(len(c.V)) // n; pin = np.where(row == 0, 1.0, 0.85 * np.clip(1 - row / 11, 0, 1) ** 1.6); drape(c, pin, al, 60, 0.0, bend=0.5, gap=0.008, mass=0.35); c.V[:, 1] = np.maximum(c.V[:, 1], 0.05); col = np.arange(len(c.V)) % n; fc = np.arange(len(c.faces)); c.mat = [1 if (i % (n - 1)) in (0, n - 2) or i // (n - 1) == rows - 2 else 0 for i in fc]
    neck = c.V.reshape(rows, n, 3)[0]; c = twice(c); y = c.V[:, 1]; k = ramp(f['shY'] + 0.0, f['shY'] - 0.16, y); follow(s, c, 24, 0.4, 'out'); c.W[:, ARMS] *= 0.5; c.W[:, B['spine']] = c.W[:, B['hips']] = 0; c.W[:, B['chest']] += 0.2; c.W /= c.W.sum(1, keepdims=True); c.W *= (1 - k)[:, None]; c.W[:, B['cape']] += k
    # A cord across the chest with two round brooches.
    a, b = neck[2], neck[-3]; a, b = a + [0, -0.02, 0.01], b + [0, -0.02, 0.01]; t = np.linspace(0, 1, 12); tr = P.tree(*upper(sex, 'vest')[2]); path = np.outer(1 - t, a) + np.outer(t, b) + np.outer(np.sin(t * math.pi), [0, -0.035, 0.02]); q = []
    for p in path: h = tr.ray_cast(Vector((p[0], p[1], 0.5)), Vector((0, 0, -1)), 0.6); q.append([p[0], p[1], max(p[2], h[0][2] + 0.006 if h[0] is not None else p[2])])
    x = both_(pipe(q, 0.0035, 6, 2), *(ball_(np.array(e) + [0, 0, 0.004], (0.016, 0.016, 0.006), 2, 12) for e in (q[0], q[-1]))); only(x, ('chest', 1)); return both_(armed(c), armed(x)), [dyed('wool', CLOAK), dyed('wool', CLOAK), 'brass polish=.5']
@kept
def cape_(sex):
    """The short cape that comes with a hood."""
    s = stand(sex + '0'); f = s['f']; al = [(s['out'], s['faces']), upper(sex, 'tunic')[2], upper(sex, 'vest')[2]]; n = 112; a = np.arange(n) / n * 2 * math.pi; R = []; y0 = f['neckY'] + 0.012; ln = 0.27; rows = 14
    for r in range(rows): d = r / (rows - 1) * ln; o = min(d, 0.15) / 0.15; drop = max(0, d - 0.15); m = math.sin(o * math.pi / 2); fold = 0.008 * o * np.cos(a * 9 + np.sin(a * 2) * 2); R.append(np.stack([np.sin(a) * (0.074 + 0.165 * m + 0.07 * drop + fold), np.full(n, y0 + 0.01 - 0.07 * (1 - math.cos(o * math.pi / 2)) - drop), np.cos(a) * (0.074 + 0.075 * m + 0.15 * drop + fold) + 0.004], 1))
    c = sheet(R, True); row = np.arange(len(c.V)) // n; drape(c, (row == 0) * 1.0 + (row == 1) * 0.6, al, 45, 0.0, bend=0.6, gap=0.007, mass=0.35); c.mat = [1 if i // n == rows - 2 else 0 for i in range(len(c.faces))]; return c
def shoulders(s, c, arms=0.7):
    follow(s, c, 24, 0.35, 'out'); c.W[:, ARMS] *= arms; c.W[:, B['chest']] += 0.05; c.W /= c.W.sum(1, keepdims=True); return armed(c)
def armed(c): c.arm = c.W[:, ARMS].sum(1); c.side = np.where(c.V[:, 0] > 0, 1, -1); return c
@kept
def skull(sex):
    """The largest head of that sex, as a distance in every direction from the middle of the head."""
    s = stand(sex + '0'); mid = np.array([0, s['f']['headY'] + 0.09, 0.03]); tr = [P.tree(P.face(n)[0][:SKIN], s['faces'][(P.face(n)[0][s['faces']][:, :, 1] > s['f']['neckY'] - 0.02).all(1)]) for n in P.FACES if n[0] == sex]
    def far(way):
        way = unit(np.asarray(way, float)); r = np.zeros(way.shape[:-1])
        for i in np.ndindex(r.shape):
            d = []
            for t in tr: h = t.ray_cast(Vector(mid + way[i] * 0.45), Vector(-way[i]), 0.45); d.append(0.45 - h[3] if h[0] is not None else 0)
            r[i] = max(d)
        return r
    return mid, far
def dome(sex, line, lift, rows=14, n=48, top_=0.0, turn=0.0):
    """A cap following the skull down to a line, given as an angle below the crown for each way around."""
    mid, far = skull(sex); a = np.arange(n) / n * 2 * math.pi; e = np.array([line(x) for x in a]); R = []
    ways = np.array([[[math.sin(x) * math.sin(k * t), math.cos(k * t), math.cos(x) * math.sin(k * t)] for x, k in zip(a, e)] for t in np.linspace(0.03, 1, rows)]); r = far(ways)
    for _ in range(2): r = (np.roll(r, 1, 1) + 2 * r + np.roll(r, -1, 1)) / 4
    for _ in range(2): r[1:-1] = (r[:-2] + 2 * r[1:-1] + r[2:]) / 4
    return mid, ways, r + lift
def head_only(c): return only(c, ('head', 1))
def hood(sex, up):
    s = stand(sex + '0'); f = s['f']; c = cape_(sex); c = Cloth(c.V.copy(), c.faces, c.uv, c.mat); c = rim(c, 0.004, 0.015, only=lambda p: p[:, 1].mean() < f['neckY'] - 0.06); shoulders(s, c)
    if up:
        mid, far = skull(sex); n = 41; psi = np.linspace(-2.2, 2.2, n); rows = 15; R = []
        for r in range(rows):
            t = r / (rows - 1); z = 0.098 - 0.235 * t; shut = math.sqrt(max(0, 1 - ramp(0.45, 1.0, t) ** 1.5 * 0.985)) if t < 1 else 0.05; ring = []
            for p in psi:
                w = np.array([math.sin(p), math.cos(p), 0]); 
                # As wide as the head just here, with room for hair.
                d = 0
                for back in np.linspace(-0.5, 0.5, 5): v = unit(w + np.array([0, 0, (z - mid[2]) / 0.1 * 1.0 + back * 0.0])); d = max(d, float(far(v)) * math.hypot(v[0], v[1]))
                low = ramp(1.25, 2.0, abs(p)); d = max(d, 0.088) * (1 - low) + (0.082 + 0.02 * t) * low; side = 0.010 + 0.011 * math.cos(p) + 0.004 * math.sin(p * 7 + t * 5) * ramp(0, 0.4, t); q = w * (d + side) * (shut * (1 - low * 0.6) + low * 0.6); q[1] -= low * 0.095; ring.append([q[0], mid[1] + q[1] + 0.012 * (1 - t) * math.cos(p), z + 0.016 * math.cos(p) * (1 - t) - 0.03 * low * (1 - t)])
            R.append(ring)
        h = sheet(np.transpose(R, (0, 1, 2)), False); h = h if ((h.nor() * (h.V - mid)).sum() > 0) else sheet(R, False, 0, True); h.mat = [1 if i // (n - 1) == 0 else 0 for i in range(len(h.faces))]; h.smooth(2, 0.4, hold=(np.arange(len(h.V)) < n) * 1.0); h = twice(h); a = np.linspace(-2.5, 2.5, 45) + math.pi; tube_ = sheet([np.stack([np.sin(a) * r * 1.02, np.full(45, y) + 0.006 * np.cos(a), np.cos(a) * r * 1.12 + zz], 1) + np.outer(0.0025 * np.sin(a * 9 + y * 60), [1, 0, 1]) for y, r, zz in ((f['neckY'] + 0.11, 0.077, 0.014), (f['neckY'] + 0.075, 0.08, 0.008), (f['neckY'] + 0.045, 0.084, 0.004), (f['neckY'] + 0.015, 0.088, 0.0), (f['neckY'] - 0.02, 0.098, -0.002))], False); h = both_(h, twice(tube_)); hw = ramp(f['neckY'] + 0.0, f['neckY'] + 0.07, h.V[:, 1]); only(h, ('head', 0.0 + hw), ('neck', (1 - hw) * 0.7), ('chest', (1 - hw) * 0.3)); c = both_(c, armed(h))
    else:
        # Lying in thick folds around the neck and down the back.
        n = 56; a = np.arange(n) / n * 2 * math.pi; back = np.clip(-np.cos(a), 0, 1) ** 1.4; parts = []; ny = f['neckY']; prof = []
        for t in np.linspace(0, 1, 15):
            q = t * math.pi * 1.35 - 0.5; big = 0.017 + 0.033 * back + 0.0035 * np.sin(a * 6 + 1) + 0.0025 * np.sin(a * 13 + t * 5); r = 0.083 + 0.012 * back; rr = r + big * np.cos(math.pi - q) + big; prof.append(np.stack([np.sin(a) * rr * 1.03, ny + 0.012 - 0.045 * back + 0.02 * np.cos(a) * -0.2 + big * np.sin(q) * (1.0 + 0.35 * back) + 0.022 * back * (1 - t), np.cos(a) * rr * (1 + 0.1 * back) + 0.006 - 0.012 * back], 1))
        h = sheet(prof, True); h = h if (h.nor() * (h.V - [0, ny - 0.02, 0])).sum() > 0 else sheet(prof, True, 0, True); sag = plate([(-0.055, 0.05), (0.0, 0.06), (0.055, 0.05), (0.045, -0.02), (0.02, -0.085), (0.0, -0.11), (-0.02, -0.085), (-0.045, -0.02)], 0.03); sag.V = sag.V @ F.about([1, 0, 0], 0.12).T * [1.15, 1, 1.2]; tr = P.tree(cape_(sex).V, cape_(sex).faces); hit = tr.ray_cast(Vector((0, ny - 0.11, -0.6)), Vector((0, 0, 1)), 0.7); sag.V += [0, ny - 0.075, (hit[0][2] if hit[0] is not None else -0.13) - 0.012]; c = both_(c, *(shoulders(s, x) for x in (h, sag)))
    return c, [dyed('wool', CLOAK), dyed('wool', CLOAK)]
def collar(sex):
    """Broad fur along the neck and down the front."""
    s = stand(sex + '0'); f = s['f']; tr = [P.tree(*upper(sex, 'tunic')[2]), P.tree(*upper(sex, 'vest')[2])]; path = []; rng = np.random.default_rng(3)
    for t in np.linspace(-1, 1, 61):
        a = abs(t); i = 1 if t > 0 else -1
        if a < 0.52: v = a / 0.52; th = math.pi * (1 - v * 0.78); p = np.array([math.sin(th) * i * 0.115, f['neckY'] - 0.03 - 0.0 * v, math.cos(th) * 0.095]); d = unit(np.array([math.sin(th) * i * 0.5, 1.0, math.cos(th) * 0.4]))
        else: v = (a - 0.52) / 0.48; p = np.array([i * (0.073 * (1 - v) + 0.045 * v), (f['neckY'] - 0.045) * (1 - v) + (f['shY'] - 0.2) * v, 0.06]); d = unit(np.array([0, 0.9 * (1 - ramp(0, 0.5, v)), 1.0]))
        hits = [t_.ray_cast(Vector(p + d * 0.35), Vector(-d), 0.5) for t_ in tr]; hs = [np.array(h[0]) for h in hits if h[0] is not None]; q = max(hs, key=lambda h: h @ d) if hs else p; path.append((q + d * 0.006, d))
    path_, dn = np.array([x[0] for x in path]), np.array([x[1] for x in path])
    for _ in range(4): path_[1:-1] = (path_[:-2] + 2 * path_[1:-1] + path_[2:]) / 4
    t = np.abs(np.linspace(-1, 1, 61)); tg = unit(np.gradient(path_, axis=0)); c = pipe(path_, 0.045 - 0.012 * t, 14, 0, (1, 0.42), up=np.cross(tg, dn)); c.V += c.nor() * (rng.normal(0, 0.0022, len(c.V))[:, None]); shoulders(s, c, 0.2); return c, ['fur dye=%d' % OVER]
def armour(sex, full):
    """Breastplate, tassets, shoulders, arm and shin guards."""
    s = stand(sex + '0'); f = s['f']; n = f['neckY']; w = waist(sex); y = s['q'][s['faces']][:, :, 1]; arm = s['arm'][s['faces']].mean(1); at = (0, n - 0.055, 0.0); up = (0, 1, 0.3 if sex == 'm' else 0.4); side = unit(np.array([1, 0.25, 0])); c = cut(sex + '0', lambda _: (y.max(1) > w - 0.07) & (y.min(1) < n + 0.03), [(at, up, 'body'), ((0, w - 0.03, 0), (0, -1, 0), 'body'), (tuple(s['sh'] + [-0.018, 0, 0]), tuple(side), 'arm')], [(0.018, None, 'neck', 1), (tuple(s['sh'] + [-0.03, 0, 0]), tuple(side), 'arm', 1), ((0, w - 0.012, 0), (0, -1, 0), 'body', 1)], 0.027, 40)
    bad = lambda: hold(c, *upper(sex, 'tunic')[2], 0.007); bad(); c.smooth(5, 0.4); bad(); c.smooth(2, 0.3); brim = lambda p: p[:, 1].mean() > w + 0.05; hems(c, brim, 7); sewn = rolled_hem(c, brim, 0.005, 1.1)
    # A ridge down the middle.
    k = np.clip(1 - np.abs(c.V[:, 0]) / 0.03, 0, 1) * (c.V[:, 2] > 0.04) * ramp(n - 0.06, n - 0.14, c.V[:, 1]); c.V[:, 2] += k * 0.006; c.V += c.nor() * 0.003 * np.array([0.0] * len(c.V))[:, None]; c = rim(c, 0.006, 0.02); ch = ramp(f['chestY'] - 0.09, f['chestY'] - 0.02, c.V[:, 1]); only(c, ('chest', ch), ('spine', 1 - ch)); parts = [c] + [only(x, ('chest', 1)) for x in sewn]
    for r in range(3): # Overlapping rings below the waist.
        y0 = w - 0.012 - r * 0.042; g, a = girth(sex, y0 - 0.02, 72, 0.012 + r * 0.004); o = unit(g * [1, 0, 1]); g[:, 1] = 0; prof = [(0.0, y0), (0.004, y0 - 0.004), (0.009, y0 - 0.03), (0.013, y0 - 0.05), (0.011, y0 - 0.053), (0.002, y0 - 0.05)]; q = sheet([g + o * e + [0, h, 0] for e, h in prof], True, 0); q.mat = [1 if 2 * 72 <= i < 4 * 72 and i >= 3 * 72 else 0 for i in range(len(q.faces))]; parts.append(only(q, ('hips', 0.75 + 0.25 * (r == 0)), ('thighL', 0.25 * (r > 0) * ramp(-0.08, 0.08, q.V[:, 0])), ('thighR', 0.25 * (r > 0) * ramp(0.08, -0.08, q.V[:, 0]))))
    d, wr = axis(s); u, v = np.array([math.cos(OUT), math.sin(OUT), 0]), np.array([0, 0, 1.0]); sh = s['sh']
    for i in (1, -1):
        arm_ = []; L = 'LR'[i < 0]
        for r in range(4 if full else 3): # Shoulder plates, one under the other.
            c0 = sh + [0.0, 0.004, 0] + d * (0.012 + r * 0.032); rad = 0.088 - r * 0.006; a = np.linspace(-2.15, 2.15, 27); R = []
            for e in np.linspace(0, 1, 7): h = -0.055 * (r == 0) * (1 - e) ** 1.2 + (e if r == 0 else e) * 0.04; k = rad * (math.sin(min(1, 0.3 + e * 0.7) * math.pi / 2) if r == 0 else 0.955 + 0.045 * e) ; R.append(c0 + d * h + np.outer(np.cos(a) * k, u) + np.outer(np.sin(a) * k * 0.95, v))
            q = sheet(R, False); q = q if (q.nor() * (q.V - c0)).sum() > 0 else sheet(R, False, 0, True); q.mat = [1 if j // 26 == 5 else 0 for j in range(len(q.faces))]; q = rim(q, 0.004, 0.012); only(q, ('upper' + L, 0.55 + 0.13 * r), ('chest', 0.45 - 0.13 * r)); arm_.append(q)
        up_, fo = f['upper'], f['fore']
        def guard(a0, a1, r0, r1, bone, k=0.0):
            a = np.arange(28) / 28 * 2 * math.pi; R = []; 
            for e, o in ((0, 0.004), (0.02, 0.007), (0.08, 0.004), (0.5, 0.004), (0.92, 0.004), (0.98, 0.007), (1, 0.004), (1, -0.004)): t = a0 + (a1 - a0) * e; r = r0 + (r1 - r0) * e + o; R.append(sh + d * t + np.outer(np.cos(a) * r, u) + np.outer(np.sin(a) * r, v) + d * 0)
            q = sheet(R, True); q = q if (q.nor() * (q.V - sh - np.outer((q.V - sh) @ d, d))).sum() > 0 else sheet(R, True, 0, True); q.mat = [1 if j // 28 in (0, 1, 4, 5) else 0 for j in range(len(q.faces))]; return only(q, (bone + L, 1))
        k = 1 if sex == 'm' else 0.86; arm_.append(guard(up_ + 0.055, up_ + fo - 0.02, 0.065 * k, 0.047 * k, 'fore')); e = ball_(sh + d * up_ - v * 0.018, np.array([0.05, 0.05, 0.045]) * k, 0, 16); arm_.append(only(e, ('fore' + L, 0.5), ('upper' + L, 0.5)))
        for q in arm_: q.arm = np.ones(len(q.V)); q.side = np.full(len(q.V), i)
        parts += [q if i > 0 else flip(q) for q in arm_]
        if full or True:
            q0 = s['q'][(s['w'][:, B['shin' + L]] > 0.3)]; ys = np.linspace(f['hipY'] - f['thigh'] - 0.045, 0.13, 9); a = np.linspace(-1.75, 1.75, 23); R = []
            for j, y_ in enumerate(ys): m = q0[np.argsort(np.abs(q0[:, 1] - y_))[:24]]; cc = np.array([(m[:, 0].min() + m[:, 0].max()) / 2, (m[:, 2].min() + m[:, 2].max()) / 2]); way = np.stack([np.sin(a), np.cos(a)], 1); r = ((m[:, [0, 2]] - cc) @ way.T).max(0) + 0.021 + 0.003 * (j in (0, 8)); R.append(np.stack([cc[0] + np.sin(a) * r, np.full(23, y_), cc[1] + np.cos(a) * r], 1))
            q = sheet(R, False); q.mat = [1 if j // 22 in (0, 7) else 0 for j in range(len(q.faces))]; q = rim(q, 0.004, 0.012); ky = f['hipY'] - f['thigh']; m = s['q'][np.abs(s['q'][:, 1] - ky) < 0.03]; m = m[m[:, 0] * i > 0]; kn = ball_((m[:, 0].mean(), ky - 0.005, m[:, 2].max() - 0.02), (0.052, 0.058, 0.045), 0, 16); parts += [only(q, ('shin' + L, 1)), only(kn, ('shin' + L, 0.5), ('thigh' + L, 0.5))]
    for c in parts:
        if c.arm is None: c.arm = np.zeros(len(c.V)); c.side = np.where(c.V[:, 0] > 0, 1, -1)
        if c.W is None: raise ValueError('no weights')
    return both_(*parts), ['steel polish=.35', 'brass polish=.5' if full else 'steel polish=.6']
@kept
def plates_(sex): c, _ = armour(sex, True); keep = [f for f in c.faces if abs(c.V[f[0]][0]) < 0.17 and c.V[f[0]][1] > 0.9]; return c.V, keep
def flip(q): q.V = q.V * [-1, 1, 1]; q.faces = [f[::-1] for f in q.faces]; q.uv = [x[::-1] for x in q.uv]; return q

# --- hats ----------------------------------------------------------------
def line(front, back, side=None): f, b = math.radians(front), math.radians(back); return lambda x: (f + b) / 2 + (f - b) / 2 * math.cos(x) + (0 if side is None else math.radians(side) * math.sin(x) ** 2)
def edge(mid, ways, r, k=-1): return mid + ways[k] * r[k][:, None]
def flatcap(sex, feather=False):
    mid, w, r = dome(sex, line(68, 100), 0.007, 8); e = edge(mid, w, r); o = unit((e - mid) * [1, 0, 1]); n = len(e); a = np.arange(n) / n * 2 * math.pi; R = []; top_ = mid + [0, r[0][0] + 0.012, -0.02]; tilt = np.array([0.012, 0, -0.022]); slump = 0.018 * np.sin(a) + 0.014 * np.cos(a * 1 + math.pi)
    for k, h, g in ((0.02, 0.012, 0), (0.3, 0.013, 0.1), (0.6, 0.008, 0.4), (0.82, -0.006, 0.8), (0.95, -0.026, 1), (0.99, -0.045, 1), (0.93, -0.062, 0.8)): wide = 0.128 + 0.01 * np.sin(a * 3 + 1) + 0.004 * np.sin(a * 8); R.append(np.stack([top_[0] + np.sin(a) * wide * k, np.full(n, top_[1] + h) + slump * g * 0.6 + 0.004 * g * np.sin(a * 5 + k * 6), top_[2] + np.cos(a) * wide * 1.12 * k], 1) + tilt * g)
    R += [e + o * 0.007 + [0, 0.024, 0], e + o * 0.004 + [0, 0.02, 0]]; c = sheet(R, True); b = sheet([e + o * x + [0, h, 0] for x, h in ((-0.004, 0.009), (0.004, 0.009), (0.0055, 0.004), (0.004, -0.006), (-0.003, -0.007))], True, 1); parts = [c, b]
    if feather: at = e[9] + o[9] * 0.012 + [0, 0.02, 0]; parts += [plume(at, (0.25, 0.75, -0.95), 0.27, 3), ball_(at, (0.013, 0.013, 0.006), 2, 10, F.between([0, 0, 1], o[9]))]
    return head_only(both_(*parts)), [dyed('velvet' if feather else 'wool', HAT), dyed('velvet' if feather else 'wool', TRIM), 'brass polish=.5', 'linen']
def plume(at, way, long, mat, n=22):
    way = unit(np.array(way, float)); side = unit(np.cross(way, [0, 1, 0.3])); parts = []; t = np.linspace(0, 1, n); path = at + np.outer(t * long, way) + np.outer(-0.35 * long * t ** 2.2, [0, 1, 0]); up = unit(np.cross(side, way)); wide = 0.024 * np.sin(np.clip(t * 1.1 + 0.12, 0, 1) * math.pi) ** 0.6 + 0.002; saw = 1 + 0.16 * ((np.arange(n) % 2) * 2 - 1); R = [np.stack([path[i] + up * wide[i] * saw[i] - way * wide[i] * 0.9 * (1 if i > 1 else 0), path[i] + side * 0.0035, path[i] - up * wide[i] * saw[i] * 0.7 - way * wide[i] * 0.8 * (1 if i > 1 else 0), path[i] - side * 0.0035]) for i in range(n)]; return outward(sheet(R, True, mat))
def coif(sex): mid, w, r = dome(sex, line(56, 112, 22), 0.009, 14, 56); R = [mid + w[i] * (r[i] + 0.0015 * np.sin(np.arange(56) * 1.7 + i))[:, None] for i in range(14)]; e = R[-1]; c = rim(sheet(R, True), 0.004, 0.015, only=lambda p: len(p) > 20 and p[:, 1].mean() < mid[1] + 0.08); return head_only(c), ['linen dye=%d' % HAT]
def brimmed(sex, straw):
    mid, w, r = dome(sex, line(70, 97), 0.011, 12); n = 48; a = np.arange(n) / n * 2 * math.pi; high = (0.022 if straw else 0.035) * np.linspace(1, 0, 12) ** 0.5; R = [mid + w[i] * r[i][:, None] + [0, high[i], 0] for i in range(12)]; e = edge(mid, w, r); o = unit((e - mid) * [1, 0, 1]); wave = 0.012 * np.sin(a * 2 + 0.6) + 0.006 * np.sin(a * 3); B_ = []
    for d in (0.004, 0.03, 0.06, 0.09, 0.115, 0.124): B_.append(e + o * d + np.outer(-0.2 * d + wave * d / 0.12 + (0.0 if straw else 0.35 * d * np.abs(np.sin(a)) ** 2), [0, 1, 0]))
    under = [p - [0, 0.005, 0] for p in B_[::-1]] + [e - [0, 0.005, 0], e - o * 0.004 + [0, 0.02, 0]]; c = sheet(R + B_ + under, True); band = sheet([e + o * x + [0, h, 0] + (R[-3] - e) * [1, 0, 1] * (h / 0.03) * 0.5 for x, h in ((0.002, 0.03), (0.007, 0.029), (0.008, 0.016), (0.0065, 0.003), (0.002, 0.002))], True, 1); return head_only(both_(c, band)), (['straw', dyed('wool', TRIM)] if straw else [dyed('wool', HAT), f'leather dye={BELT} polish=.2'])
def magehat(sex):
    mid, w, r = dome(sex, line(68, 98), 0.010, 8); e = edge(mid, w, r); o = unit((e - mid) * [1, 0, 1]); n = 48; a = np.arange(n) / n * 2 * math.pi; c0 = e.mean(0); R = [] 
    for t in np.linspace(0, 1, 26)[::-1]: # A tall point, tired and folded over a little.
        h = 0.44 * t; k = (1 - t) ** 0.85 * (1 - 0.12 * math.sin(t * 9)) + 0.02; crease = 0.012 * math.sin(t * 24) * ramp(0.05, 0.3, t) * ramp(1, 0.75, t); bend = np.array([0.035 * ramp(0.35, 1, t), -0.09 * ramp(0.6, 1, t), -0.20 * ramp(0.25, 1, t) ** 1.5]); q = (e - c0) * [k, k, k]; R.append(c0 + q + o * (crease * (0.6 + 0.4 * np.cos(a - 1)))[:, None] + [0, h, 0] + bend + np.outer(0.003 * np.sin(a * 5 + t * 14), [1, 0, 0]))
    wave = 0.02 * np.sin(a * 2 + 0.4) + 0.008 * np.sin(a * 5); B_ = [e + o * d + np.outer(-0.18 * d + wave * d / 0.13, [0, 1, 0]) for d in (0.005, 0.035, 0.07, 0.105, 0.13, 0.142)]; under = [p - [0, 0.005, 0] for p in B_[::-1]] + [e - o * 0.004 + [0, 0.02, 0]]; c = sheet(R + B_ + under, True); c.mat = [1 if i // n in (30, 31) else 0 for i in range(len(c.faces))]
    band = sheet([e * [1, 0, 1] + [0, 1, 0] * e + o * x + [0, h, 0] - (e - c0) * [1, 0, 1] * (h / 0.44) * 0.9 for x, h in ((0.0, 0.05), (0.007, 0.049), (0.008, 0.027), (0.008, 0.006), (0.0, 0.004))], True, 1); at = e[0] + o[0] * 0.01 + [0, 0.027, -0.004]; fr = [at + np.array([x * 0.024, y * 0.022, 0.0]) for x, y in ((-1, -1), (-1, 1), (1, 1), (1, -1), (-1, -1))]; return head_only(both_(c, band, *(pipe([fr[i], (fr[i] + fr[i + 1]) / 2, fr[i + 1]], 0.003, 6, 2) for i in range(4)))), [dyed('wool', HAT), dyed('velvet', TRIM), 'brass polish=.5']
def circlet(sex): mid, w, r = dome(sex, line(68, 88), 0.007, 6, 64); e = edge(mid, w, r); o = unit((e - mid) * [1, 0, 1]); a = np.arange(64) / 64 * 2 * math.pi; h = 0.007 + 0.013 * np.clip(np.cos(a), 0, 1) ** 8; c = sheet([e + o * x + np.outer(h * k, [0, 1, 0]) for x, k in ((-0.002, 1), (0.002, 1), (0.0035, 0), (0.002, -1), (-0.002, -1))], True); g = ball_(e[0] + o[0] * 0.004, (0.006, 0.008, 0.004), 1, 10); return head_only(both_(c, g)), ['gold polish=.5', 'plain dye=%d polish=.9' % TRIM]
def kerchief(sex):
    mid, w, r = dome(sex, line(55, 108, 8), 0.010, 14, 56); a = np.arange(56) / 56 * 2 * math.pi; R = [mid + w[i] * (r[i] + 0.0022 * np.sin(a * 9 + i * 0.8) * np.clip(-np.cos(a) + 0.4, 0, 1))[:, None] for i in range(14)]; c = rim(sheet(R, True), 0.004, 0.015, only=lambda p: len(p) > 20 and p[:, 1].mean() < mid[1] + 0.08); b = R[-1][28]; parts = [c, ball_(b + [0, 0.0, -0.008], (0.017, 0.014, 0.012), 0, 10)]
    for i in (1, -1): t = np.linspace(0, 1, 10); p = b + np.stack([i * (0.01 + 0.035 * t), -0.11 * t - 0.01, -0.012 - 0.02 * np.sin(t * 3)], 1); parts.append(pipe(p, 0.012 + 0.012 * t, 8, 0, (1, 0.16), up=(1, 0, 0.2)))
    return head_only(both_(*parts)), ['linen dye=%d' % HAT]
@kept
def veil_(sex):
    s = stand(sex + '0'); mid, w, r = dome(sex, lambda x: math.radians(56 + 38 * min(1, abs(math.atan2(math.sin(x), math.cos(x))) / 1.7)), 0.009, 10, 72); f = s['f']; head = []; a = np.arange(72) / 72 * 2 * math.pi; R = [mid + w[i] * r[i][:, None] for i in range(10)]; e = R[-1]; c = np.arange(10, 63); rows = 15; H = [x for x in R]
    top_ = sheet(R, True); g = []
    for k in range(rows): d = k / (rows - 1); q = e[c]; o = unit((q - mid) * [1, 0, 1]); g.append(q + o * (-0.002 + 0.074 * d + 0.006 * np.cos(a[c] * 14)[:, None] * d) + [0, -0.30 * d, 0] - [0, 0, 0.02 * d])
    m, far = skull(sex); hs = sheet([m + ww * (rr - 0.004)[:, None] for ww, rr in (lambda d: zip(d[1], d[2]))(dome(sex, lambda x: 2.5, 0.0, 10, 32))], True); k = sheet(g, False); pin = (np.arange(len(k.V)) < len(c)) * 1.0; drape(k, pin, [(hs.V, hs.faces), (s['out'], s['faces']), upper(sex, 'tunic')[2]], 40, 0.0, bend=0.25, mass=0.18, gap=0.006); return top_, k, e, mid
def veil(sex):
    f = stand(sex + '0')['f']; a, k, e, mid = veil_(sex); a = rim(Cloth(a.V.copy(), a.faces, a.uv, a.mat), 0.003, 0.012, only=lambda p: len(p) > 20 and p[:, 1].mean() < mid[1] + 0.06); k = twice(Cloth(k.V.copy(), k.faces, k.uv, k.mat)); y = k.V[:, 1]; t = ramp(f['neckY'] + 0.07, f['neckY'] - 0.09, y); only(k, ('head', 1 - t), ('locks', t * 0.5), ('chest', t * 0.5)); o = unit((e - mid) * [1, 0, 1]); up = [mid + (e - mid) * [0.99, 0.0, 0.99] + [0, 0, 0]]; head_only(a); return both_(a, k), ['linen dye=%d' % HAT]
def helmet(sex, fine):
    mid, w, r = dome(sex, line(69, 104, 6), 0.014, 14, 56); a = np.arange(56) / 56 * 2 * math.pi; ridge = np.exp(-(np.sin(a) / 0.09) ** 2); R = [mid + w[i] * (r[i] + ridge * 0.007 * ramp(0, 3, i))[:, None] + [0, 0.012 * (1 - i / 13) ** 0.5, 0] for i in range(14)]; e = R[-1]; o = unit((e - mid) * [1, 0, 1]); c = sheet(R + [e + o * -0.004, e + o * -0.006 + [0, 0.03, 0]], True); b = sheet([e + o * x + [0, h, 0] for x, h in ((0.0, 0.026), (0.005, 0.025), (0.006, 0.012), (0.005, -0.001), (0.0, -0.003))], True, 1); parts = [c, b]
    for i in range(0, 56, 7): parts.append(ball_(e[i] + o[i] * 0.006 + [0, 0.012, 0], 0.0045, 1, 6))
    nose = plate([(-0.011, 0.02), (0.011, 0.02), (0.0085, -0.03), (0.0125, -0.052), (0, -0.06), (-0.0125, -0.052), (-0.0085, -0.03)], 0.006, 1); parts.append(move(nose, e[0] + [0, 0.0, 0.009])) if not fine else None
    if fine: # Cheek plates and a neck guard, and a low crest.
        for i in (1, -1): q = plate([(0, 0.012), (0.045, 0.012), (0.046, -0.03), (0.035, -0.075), (0.012, -0.095), (-0.002, -0.06)], 0.004, 0); R3 = F.about([0, 1, 0], math.pi / 2 + 0.12); q.V = q.V @ R3.T; q = q if i > 0 else flip(q); j = 11 if i > 0 else 45; parts.append(move(q, e[j] + o[j] * 0.0 + [0, 0.006, 0.02]))
        back = np.arange(18, 39); g = [e[back] + o[back] * (0.002 + 0.035 * t ** 1.3) + [0, -0.05 * t, 0] for t in np.linspace(0, 1, 6)]; parts.append(rim(sheet(g, False), 0.004, 0.01)); t = np.linspace(0.12, 1, 24); arc = [mid + np.array([0, math.cos(k), math.sin(k)]) * 0 + edge(mid, w, r, 0).mean(0) * 0 for k in t]; prof = np.array([(R[i][0] if i >= 0 else R[-i][28]) for i in list(range(11, 0, -1)) + list(range(-1, -11, -1))]); parts.append(pipe(prof + [0, 0.006, 0], 0.009, 8, 1, (0.5, 1.2)))
    return head_only(both_(*parts)), ['steel polish=.4', 'brass polish=.5' if fine else 'steel polish=.6']

# --- things carried ------------------------------------------------------
def strap(sex, way, wide=0.016, tilt=0.95, kind='vest', mat=0, over=()):
    """A band from one shoulder to the other hip, lying on the clothes."""
    s = stand(sex + '0'); f = s['f']; c = np.array([0, f['chestY'] + 0.03, 0.005]); e1 = np.array([way * math.cos(tilt), math.sin(tilt), 0]); tr = [P.tree(*upper(sex, k)[2]) for k in ('tunic', kind)] + [P.tree(*o) for o in over]; pts, up = [], []
    for a in np.linspace(0, 2 * math.pi, 65)[:-1]:
        d = e1 * math.cos(a) + np.array([0, 0, 1.0]) * math.sin(a); hs = [h[0] for h in (t.ray_cast(Vector(c + d * 0.42), Vector(-d), 0.4) for t in tr) if h[0] is not None]; rr = max(((np.array(h) - c) @ d for h in hs), default=0.15); pts.append(c + d * (min(rr, 0.27) + 0.005)); up.append(np.cross(d, [0, 0, 0]) if False else d)
    p = np.array(pts); u = np.array(up)
    for _ in range(4): p = (np.roll(p, 1, 0) + 2 * p + np.roll(p, -1, 0)) / 4
    t = unit(np.roll(p, -1, 0) - np.roll(p, 1, 0)); side = unit(np.cross(t, u)); n = 8; a = np.arange(n) / n * 2 * math.pi; sq = lambda x: np.sign(x) * np.abs(x) ** 0.6; R = [p + side * (sq(math.cos(b)) * wide) + u * (sq(math.sin(b)) * 0.0028) for b in a]; q = outward(sheet(R + [R[0]], True, mat)); follow(s, q, 12, 0, 'out'); q.W[:, ARMS] *= 0.2; q.W /= q.W.sum(1, keepdims=True); return q, p
def blade(long, wide, hilt, guard, grip=0.011):
    """A sword along -y, its guard at the origin: in its sheath. Stuffs: 0 leather, 1 steel, 2 brass."""
    pr = lambda w, t, y: np.array([[math.copysign(abs(math.cos(b)) ** 0.8, math.cos(b)) * w, y, math.copysign(abs(math.sin(b)) ** 1.0, math.sin(b)) * t] for b in np.arange(12) / 12 * 2 * math.pi])
    sheath = outward(sheet([pr(0.001, 0.001, -0.012), pr(wide * 1.15, 0.011, -0.012), pr(wide * 1.1, 0.0105, -long * 0.5), pr(wide * 0.9, 0.0095, -long * 0.94), pr(wide * 0.45, 0.008, -long), pr(0.001, 0.001, -long - 0.004)])); chape = outward(sheet([pr(0.001, 0.001, -long * 0.88), pr(wide * 1.0, 0.0115, -long * 0.88), pr(wide * 0.96, 0.011, -long * 0.94), pr(wide * 0.5, 0.009, -long - 0.004), pr(0.001, 0.001, -long - 0.01)], True, 2)); throat = outward(sheet([pr(0.001, 0.001, -0.008), pr(wide * 1.25, 0.0125, -0.008), pr(wide * 1.22, 0.012, -0.06), pr(0.001, 0.001, -0.06)], True, 2))
    g = pipe([(-guard, 0.012, 0), (-guard * 0.55, 0.003, 0), (0, 0.0, 0), (guard * 0.55, 0.003, 0), (guard, 0.012, 0)], [0.008, 0.0065, 0.0085, 0.0065, 0.008], 8, 1); y = np.linspace(0.006, hilt, 16); h = pipe(np.c_[0 * y, y, 0 * y], grip * (1 + 0.08 * (np.arange(16) % 2)), 8, 3, up=(0, 0, 1)); k = ball_((0, hilt + 0.014, 0), (0.021, 0.02, 0.013), 1, 12); return both_(sheath, chape, throat, g, h, k)
SWORD = [f'leather dye={BELT} polish=.3', 'steel polish=.5', 'brass polish=.5', 'leather polish=.2']
def at_hip(sex, side, long=True, more=0.03):
    g, a = girth(sex, waist(sex) - 0.03, 72, 0.0); i = int(72 * 0.25); p = g[i] * [side, 1, 1]; return p + [side * more, 0, 0]
def sword(sex): c = blade(0.74, 0.024, 0.13, 0.085); R = F.about([1, 0, 0], 0.52) @ F.about([0, 1, 0], math.pi / 2); move(c, at_hip(sex, 1) + [0.004, -0.025, 0.05], F.about([0, 0, 1], 0.08) @ R); return only(c, ('hips', 0.7), ('thighL', 0.3)), SWORD
def daggers(sex):
    out = []
    for i in (1, -1): c = blade(0.24, 0.018, 0.1, 0.04, 0.0095); move(c, at_hip(sex, i, more=0.012) + [0, -0.03, 0.085], F.about([1, 0, 0], 0.35) @ F.about([0, 0, 1], i * 0.12) @ F.about([0, 1, 0], i * 1.1)); out.append(only(c, ('hips', 0.8), ('thigh' + 'LR'[i < 0], 0.2)))
    return both_(*out), SWORD
def greatsword(sex):
    c = blade(1.02, 0.033, 0.24, 0.13, 0.013); s = stand(sex + '0'); f = s['f']; steel = plates_(sex); b, p = strap(sex, -1, over=[steel, (cloak(sex, True)[0].V, cloak(sex, True)[0].faces)]); V = np.concatenate([upper(sex, 'vest')[2][0], steel[0]]); z = V[(np.abs(V[:, 0]) < 0.17) & (V[:, 1] > f['chestY'] - 0.1)][:, 2].min() - 0.012; move(c, (-0.15, f['shY'] + 0.07, z - 0.035), F.about([0, 0, 1], 0.50) @ F.about([1, 0, 0], -0.02)); return both_(armed(only(c, ('chest', 0.9), ('spine', 0.1))), armed(b)), SWORD
def quiver(sex):
    s = stand(sex + '0'); f = s['f']; b, p = strap(sex, -1); V, fa = upper(sex, 'vest')[2]; z = V[(np.abs(V[:, 0]) < 0.17) & (V[:, 1] > f['chestY'] - 0.1)][:, 2].min(); n = 20; a = np.arange(n) / n * 2 * math.pi; ring = lambda r, y: np.stack([np.sin(a) * r, np.full(n, y), np.cos(a) * r * 0.75], 1); c = outward(sheet([ring(0.034, 0.0), ring(0.046, 0.0), ring(0.049, -0.006), ring(0.048, -0.04), ring(0.044, -0.044), ring(0.042, -0.3), ring(0.036, -0.46), ring(0.03, -0.48), ring(0.001, -0.485)], True)); c.mat = [1 if i // n in (1, 2) else 0 for i in range(len(c.faces))]; parts = [c]; rng = np.random.default_rng(5)
    for i in range(9): # Arrows with feathers.
        r, t = 0.027 * math.sqrt(rng.random()), rng.random() * 6.28; o = np.array([math.sin(t) * r, 0, math.cos(t) * r * 0.7]); h = 0.13 + rng.random() * 0.04; tip = o * 1.5 + [0, h, 0]; parts.append(pipe([o - [0, 0.1, 0], tip * [1, 0.5, 1], tip], 0.0032, 5, 2))
        for k in range(3): w = rng.random() + k * 2.09; d = np.array([math.sin(w), 0, math.cos(w)]); q0 = tip - [0, 0.075, 0]; pl = [q0, q0 + d * 0.011 + [0, 0.014, 0], q0 + d * 0.012 + [0, 0.062, 0], q0 + [0, 0.068, 0]]; m = Cloth(np.array(pl + pl), [(0, 1, 2, 3), (7, 6, 5, 4)], [[(0, 0), (0.01, 0), (0.01, 0.06), (0, 0.06)]] * 2, [3, 3]); parts.append(m)
    c = move(both_(*parts), (-0.115, f['shY'] + 0.035, z - 0.05), F.about([0, 0, 1], 0.42)); t = np.linspace(-1, 1, 40); bow = np.stack([0.0 * t, t * 0.62, -0.10 * np.cos(t * math.pi / 2 * 1.02) + 0.045 * np.abs(t) ** 6], 1); r = 0.0125 * (1 - 0.55 * np.abs(t) ** 1.5); w_ = pipe(bow, r, 8, 4, up=(1, 0, 0)); g = pipe(bow[17:23], 0.0155, 8, 0, up=(1, 0, 0)); st = pipe([bow[0], (bow[0] + bow[-1]) / 2, bow[-1]], 0.0014, 4, 3)
    x = move(both_(w_, g, st), (0.045, f['chestY'] + 0.02, z - 0.035), F.about([0, 0, 1], -0.5) @ F.about([0, 1, 0], math.pi * 0.42)); return both_(armed(only(c, ('chest', 0.9), ('spine', 0.1))), armed(only(x, ('chest', 0.85), ('spine', 0.15))), armed(b)), [f'leather dye={BELT} polish=.2', 'leather polish=.3', 'wood', 'linen', 'oak polish=.3']
def hammer(sex): h = [(0, 0.03, 0), (0, -0.06, 0), (0, -0.15, 0), (0, -0.27, 0)]; c = both_(pipe(h, [0.0105, 0.01, 0.0115, 0.013], 10, 0, up=(0, 0, 1)), pipe([(0, 0.02, -0.055), (0, 0.02, -0.02), (0, 0.02, 0.02), (0, 0.02, 0.05)], [0.012, 0.018, 0.019, 0.022], 12, 1), pipe([(-0.004, -0.018, -0.02), (0.013, -0.02, 0), (-0.004, -0.018, 0.02), (-0.02, -0.02, 0), (-0.004, -0.018, -0.02)], 0.005, 6, 2)); move(c, at_hip(sex, -1, more=0.024) + [0, -0.03, 0.02], F.about([1, 0, 0], 0.1)); return only(c, ('hips', 0.65), ('thighR', 0.35)), ['oak polish=.2', 'steel polish=.3', f'leather dye={BELT}']
def tome(sex):
    bx = lambda w, h, d, m: outward(sheet([[(x * w * k, y * h * k, z) for x, y in ((-1, -1), (-1, 1), (1, 1), (1, -1))] for k, z in ((0.0, -d), (0.98, -d), (1, -d * 0.7), (1, d * 0.7), (0.98, d), (0, d))], True, m)); c = both_(move(bx(0.052, 0.072, 0.0035, 0), (0, 0, 0.017)), move(bx(0.052, 0.072, 0.0035, 0), (0, 0, -0.017)), move(bx(0.048, 0.068, 0.0145, 1), (0.002, 0, 0)), move(bx(0.004, 0.072, 0.019, 0), (-0.05, 0, 0)), *(move(bx(0.009, 0.009, 0.0015, 2), (x * 0.042, y * 0.062, 0.0205)) for x in (1, -1) for y in (1, -1)), ball_((0, 0, 0.02), (0.012, 0.016, 0.004), 2, 10), pipe([(-0.02, 0.066, 0.01), (-0.02, 0.1, 0.006), (-0.02, 0.13, -0.012)], 0.008, 6, 3, (1, 0.2), (1, 0, 0)), pipe([(0.02, 0.066, 0.01), (0.02, 0.1, 0.006), (0.02, 0.13, -0.012)], 0.008, 6, 3, (1, 0.2), (1, 0, 0)))
    g, a = girth(sex, waist(sex) - 0.02, 72, 0.0, True); p = g[11]; o = unit(p * [1, 0, 1]); R = np.stack([np.cross([0, 1, 0], o), [0, 1, 0], o], 1); move(c, p + o * 0.035 + [0, -0.12, 0], R); return only(c, ('hips', 0.6), ('skirt', 0.4)), ['leather dye=%d polish=.3' % TRIM, 'paper', 'brass polish=.5', f'leather dye={BELT}']
def chain(sex, fine):
    """An ornament on the chest."""
    s = stand(sex + '0'); f = s['f']; tr = [P.tree(*upper(sex, k)[2]) for k in ('tunic', 'vest')]; parts = []; w, drop = (0.105, 0.2) if fine else (0.075, 0.25); pts = []
    for a in np.linspace(-1, 1, 46 if fine else 60): x = w * math.sin(a * math.pi / 2) * (1 if abs(a) < 0.62 else 1); y = f['neckY'] - 0.012 - (drop + 0.04) * (1 - abs(a) ** 2.0) ; hs = [h[0][2] for h in (t.ray_cast(Vector((x, y, 0.5)), Vector((0, 0, -1)), 0.7) for t in tr) if h[0] is not None]; pts.append((x, y, max(hs, default=0.05) + 0.005))
    if fine: parts += [ball_(p, (0.008, 0.008, 0.0045), 0, 8) for p in pts]
    else: parts.append(pipe(pts, 0.0022, 5, 0))
    m = np.array(pts[len(pts) // 2]); parts += [ball_(m + [0, -0.02, 0.003], (0.02, 0.023, 0.005), 0, 14), ball_(m + [0, -0.02, 0.008], (0.01, 0.012, 0.004), 1, 10)]; c = both_(*parts); return armed(only(c, ('chest', 1))), ['gold polish=.5', 'plain dye=%d polish=.9' % TRIM]
def scarf(sex):
    s = stand(sex + '0'); f = s['f']; n = 56; a = np.arange(n) / n * 2 * math.pi; parts = []; rng = np.random.default_rng(2)
    for j, (h, big, r0) in enumerate(((0.012, 0.023, 0.078), (-0.018, 0.027, 0.088), (0.0, 0.02, 0.1))): prof = [np.stack([np.sin(a) * (r0 + big * (1 + np.cos(q)) + 0.003 * np.sin(a * 7 + j * 2 + q)), f['neckY'] + h + 0.014 * np.sin(a + j * 2.1) + 0.012 * np.cos(a) * -1 + (big * 0.9 + 0.003 * np.sin(a * 5 + q * 2)) * np.sin(q), np.cos(a) * (r0 + 0.006 + big * (1 + np.cos(q)) * 0.95) + 0.008], 1) for q in np.linspace(math.pi, -math.pi, 11)]; parts.append(outward(sheet(prof, True)))
    tr = [P.tree(*upper(sex, k)[2]) for k in ('tunic', 'vest')]; t = np.linspace(0, 1, 14); p = []
    for k in t: x, y = 0.05 + 0.02 * k, f['neckY'] - 0.03 - 0.26 * k; hs = [h[0][2] for h in (q.ray_cast(Vector((x, y, 0.5)), Vector((0, 0, -1)), 0.7) for q in tr) if h[0] is not None]; p.append((x, y, max(hs, default=0.09) + 0.014))
    parts.append(pipe(p, 0.036 + 0.006 * t, 14, 0, (1, 0.2), up=(1, 0, 0.2))); c = both_(*parts); return shoulders(s, c, 0.3), [dyed('wool', CLOAK)]
def backpack(sex):
    s = stand(sex + '0'); f = s['f']; V = np.concatenate([upper(sex, k)[2][0] for k in ('tunic', 'vest')]); z = V[(np.abs(V[:, 0]) < 0.12) & (V[:, 1] > f['chestY'] - 0.12) & (V[:, 1] < f['shY'])][:, 2].min(); n = 40; a = np.arange(n) / n * 2 * math.pi; sq = lambda x, p: np.sign(x) * np.abs(x) ** p; ring = lambda k, y, d=1.0: np.stack([sq(np.sin(a), 0.6) * 0.135 * k, np.full(n, y) + 0.004 * np.sin(a * 3 + y * 40), sq(np.cos(a), 0.6) * 0.075 * k * d], 1); c = outward(sheet([ring(0.02, 0.2), ring(0.7, 0.2), ring(0.92, 0.185), ring(1.0, 0.12), ring(1.05, 0.0), ring(1.1, -0.12), ring(1.02, -0.18), ring(0.7, -0.2), ring(0.02, -0.2)], True))
    flap = outward(sheet([ring(0.02, 0.215), ring(0.75, 0.215), ring(1.0, 0.195), ring(1.09, 0.13), ring(1.13, 0.06), ring(1.06, 0.056), ring(0.9, 0.1)], True)); roll = pipe([(x, 0.262, 0.0) for x in np.linspace(-0.19, 0.19, 12)], [0.044, 0.05, 0.051, 0.045, 0.05, 0.052, 0.052, 0.05, 0.045, 0.051, 0.05, 0.044], 14, 1, up=(0, 1, 0)); st = [pipe([(x, 0.21, 0.0), (x, 0.31, 0.03), (x, 0.32, -0.03), (x, 0.24, -0.075), (x, 0.1, -0.092), (x, -0.05, -0.088)], 0.011, 8, 2, (1, 0.25), (1, 0, 0)) for x in (-0.07, 0.07)]; c = both_(c, flap, roll, *st); move(c, (0, f['chestY'] + 0.02, z - 0.08)); parts = [armed(only(c, ('chest', 0.75), ('spine', 0.25)))]
    for i in (1, -1): b, p = strap(sex, i, 0.014, 1.25, mat=2); parts.append(armed(b))
    return both_(*parts), ['leather dye=%d polish=.1' % BELT, dyed('wool', CLOAK), 'leather polish=.2']

# --- all of it -----------------------------------------------------------
HARD = {'armour', 'plates', 'sword', 'greatsword', 'daggers', 'quiver', 'hammer', 'tome', 'belt', 'boots', 'shoes', 'helmet', 'helm', 'chain', 'amulet', 'circlet', 'pouch', 'backpack'}
def pieces(sex):
    m = sex == 'm'; T = lambda k, band=TRIM, mat='wool', main=WOOL: lambda s: top(s, k, [dyed(mat, main), dyed(mat, band)]); short = LENGTH[sex]
    return {
        'tunic': (T('tunic'), 7600), 'rolled': (T('rolled', TRIM, 'linen'), 7200), 'wide': (T('wide'), 8200), 'vest': (lambda s: top(s, 'vest', [dyed('wool', OVER), dyed('leather', BELT)]), 5000),
        'short': (lambda s: skirt(s, *short), 3800), 'mid': (lambda s: skirt(s, 0.33, 0.135, 0.013, 0.02, 2, 0.75), 4600), 'long': (lambda s: skirt(s, 0.03, 0.2, 0.014, 0.03, 2, 0.5), 5600),
        'belt': (belt, 1200), 'pouch': (pouch, 900), 'legs': (legs, 2800), 'boots': (lambda s: boots(s, 0.36), 2700), 'shoes': (lambda s: boots(s, 0.125), 1800), 'apron': (lambda s: apron(s, True), 3800), 'halfapron': (lambda s: apron(s, False), 3000),
        'cloak': (lambda s: cloak(s, True), 6000), 'halfcloak': (lambda s: cloak(s, False), 4200), 'hood': (lambda s: hood(s, False), 3800), 'hoodup': (lambda s: hood(s, True), 4600), 'fur': (collar, 1600), 'plates': (lambda s: armour(s, False), 7600), 'armour': (lambda s: armour(s, True), 8600),
        'flatcap': (flatcap, 1400), 'feathercap': (lambda s: flatcap(s, True), 1600), 'coif': (coif, 1600), 'straw': (lambda s: brimmed(s, True), 2200), 'felt': (lambda s: brimmed(s, False), 2200), 'magehat': (magehat, 2400), 'circlet': (circlet, 700), 'helmet': (lambda s: helmet(s, False), 2400), 'helm': (lambda s: helmet(s, True), 3000), **({} if m else {'kerchief': (kerchief, 1800), 'veil': (veil, 2600)}),
        'sword': (sword, 1000), 'daggers': (daggers, 1400), 'greatsword': (greatsword, 1300), 'quiver': (quiver, 2200), 'hammer': (hammer, 500), 'tome': (tome, 600), 'chain': (lambda s: chain(s, True), 1500), 'amulet': (lambda s: chain(s, False), 900), 'scarf': (scarf, 2200), 'backpack': (backpack, 2200),
    }
RIGID = {'sword', 'daggers', 'hammer', 'tome', 'pouch', 'shoes', 'boots'}
def shifts(sex, c, name):
    """How far each point moves for the other bodies."""
    s = stand(sex + '0'); out = {}; skirts = name in ('short', 'mid', 'long', 'halfapron', 'apron'); at = c.V.copy(); far = {}
    if c.src is None:
        body = np.where((s['arm'] < 0.3) if c.arm is None or name in ('cloak', 'halfcloak') else np.ones(len(s['arm']), bool))[0]
        if name not in ('boots', 'shoes'): at[:, 1] = np.where(s['arm'].max() > 2, 0, np.maximum(at[:, 1], s['f']['hipY'] - 0.02)) if name != 'legs' and name != 'armour' and name != 'plates' else at[:, 1]
        d, i = cKDTree(s['out'][body]).query(at, 20); k = 1 / (d ** 2 + 2e-4); k /= k.sum(1, keepdims=True); i = body[i]
    else: i, k = c.src
    for b in '12':
        t = stand(sex + b); d = ((t['plain'] - s['plain'])[i] * k[..., None]).sum(1); out[b] = np.repeat(d.mean(0)[None], len(d), 0) * [0 if name in ('pouch', 'tome') else 1, 0, 1] if name in RIGID and name not in ('boots', 'shoes', 'daggers', 'sword', 'hammer') else d
        if name in ('daggers', 'sword', 'hammer'): m = c.V[:, 0] > 0; out[b] = np.where(m[:, None], d[m].mean(0) if m.any() else 0, d[~m].mean(0) if (~m).any() else 0) * [1, 0, 1]
    return out
def corner_normals(V, faces, angle):
    fn = []; at = {}
    for j, f in enumerate(faces): a, b = V[f[2]] - V[f[0]], V[f[3 if len(f) == 4 else 1]] - V[f[1 if len(f) == 4 else 0]]; n = np.cross(a, b) if len(f) == 4 else np.cross(V[f[1]] - V[f[0]], V[f[2]] - V[f[0]]); fn.append(n); [at.setdefault(v, []).append(j) for v in f]
    fn = np.array(fn); un = unit(fn); c = math.cos(angle); return [[unit(sum(fn[k] for k in at[v] if un[k] @ un[j] >= c or k == j)) for v in f] for j, f in enumerate(faces)]
def finish_(g, sex, name, c, mats, target):
    s = stand(sex + '0'); W = c.W; head = W[:, B['head']].min() > 0.99; V = lower_(s, c.V, c.arm, c.side) if c.arm is not None else c.V.copy(); d = {} if head else shifts(sex, c, name); hard = name in HARD
    full = Cloth(V, c.faces, c.uv, c.mat); nor = full.nor(); near = full.near(); hollow = ((near @ V - V) * nor).sum(1) / 0.02; 
    for _ in range(2): hollow = near @ hollow
    own = P.tree(c.V, c.faces); body = P.tree(s['out'], s['faces']); n0 = Cloth(c.V, c.faces, c.uv, c.mat).nor(); op = P.shadow(c.V, n0, [own] + ([] if head else [body]), 0.07, 20, 0.002); shade_ = (0.42 + 0.58 * op) * np.clip(1 - np.clip(hollow, -0.25, 1) * (1.5 if not hard else 0.4), 0.5, 1.18)
    # Fewer triangles, then everything else read back from the full shape.
    me = bpy.data.meshes.new('t'); me.from_pydata([tuple(p) for p in c.V], [], c.faces); o = bpy.data.objects.new('t', me); bpy.context.collection.objects.link(o); u = me.uv_layers.new(name='UVMap'); u.data.foreach_set('uv', np.array([x for f in c.uv for x in f], 'f4').ravel()); 
    for m in mats: me.materials.append(bpy.data.materials.new('m'))
    keep = o.vertex_groups.new(name='keep'); of = {}
    for f, k in zip(c.faces, c.mat): [of.setdefault(v, set()).add(k) for v in f]
    sewn = getattr(c, 'hem', np.zeros(len(c.V))); line_ = [v for v, k in of.items() if len(k) > 1 or sewn[v] > 0]; keep.add(line_, 1.0, 'REPLACE') if line_ and not hard else None
    me.polygons.foreach_set('material_index', c.mat); me.update(); have = sum(len(f) - 2 for f in c.faces)
    for low in (False, True):
        want = target * (0.42 if low else 1); now = sum(len(p.vertices) - 2 for p in o.data.polygons)
        if now > want * 1.05: modify(o, 'DECIMATE', ratio=want / now, **(dict(vertex_group='keep', invert_vertex_group=True, vertex_group_factor=8.0) if not hard else {}))
        m = o.data; m.calc_loop_triangles(); co = P_(m.vertices, 'co', 3); lt = np.array([t.loops[:] for t in m.loop_triangles]); lm = np.array([t.material_index for t in m.loop_triangles]); vi = np.empty(len(m.loops), 'i4'); m.loops.foreach_get('vertex_index', vi); uv = P_(m.uv_layers[0].data, 'uv', 2); T = vi[lt]
        rn = np.zeros_like(co); fn = np.cross(co[T[:, 1]] - co[T[:, 0]], co[T[:, 2]] - co[T[:, 0]]); [np.add.at(rn, T[:, i], fn) for i in range(3)]; rn = unit(rn); dd, ii = cKDTree(c.V).query(co, 8); best = np.argmin(dd - 0.012 * np.einsum('ijk,ik->ij', n0[ii], rn), 1); pick = ii[np.arange(len(co)), best]
        # Told apart with the arms held out, where sleeve and side do not touch; then the arms go down.
        if c.arm is not None: co = lower_(s, co, c.arm[pick], c.side[pick])
        N = np.zeros((len(lt), 3, 3))
        if hard: N = np.array(corner_normals(co, [tuple(t) for t in T], 0.75))
        else: N = nor[pick][T]
        for b in ([''] if head else ['0', '1', '2']):
            p = co + (d[b][pick] if b in ('1', '2') else 0); node = f'{sex}{b}/{name}' + ('@low' if low else '')
            for k, mat in enumerate(mats):
                q = lm == k
                if not q.any(): continue
                key = np.round(np.concatenate([T[q].reshape(-1, 1), uv[lt[q]].reshape(-1, 2) * 2000, N[q].reshape(-1, 3) * 50], 1)).astype(int); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); v = T[q].ravel()[first]
                g.add(node, mat, p[v], N[q].reshape(-1, 3)[first], uv[lt[q]].reshape(-1, 2)[first] / metres(mat.split(' ')[0]), inv.reshape(-1, 3), W[pick][v], np.repeat(np.minimum(shade_[pick][v], 1.2)[:, None], 3, 1))
    bpy.data.objects.remove(o); return V
def P_(data, what, n): a = np.empty(len(data) * n, 'f4'); data.foreach_get(what, a); return a.reshape(-1, n).astype(float)
if __name__ == '__main__':
    import time; args = [a for a in sys.argv[1:] if not a.startswith('-')]; start(); g = F.Glb(); shown = []
    for sex in 'mf':
        if args and sex not in args and any(a in 'mf' for a in args): continue
        for name, (make, target) in pieces(sex).items():
            if [a for a in args if a not in 'mf'] and name not in args: continue
            t = time.time(); c, mats = make(sex); V = finish_(g, sex, name, c, mats, target); shown.append((sex, name, V, c.faces, c.mat)); print(sex, name, sum(len(f) - 2 for f in c.faces), '->', g.tris.get(f'{sex}0/{name}', g.tris.get(f'{sex}/{name}')), round(time.time() - t, 1), 's', flush=True)
    if os.environ.get('PEOPLE_SHOW'): pickle.dump(shown, open(os.environ['PEOPLE_SHOW'], 'wb'))
    g.save(os.environ.get('PEOPLE_OUT') or os.path.join(ROOT, 'public', 'gfx', 'models', 'people-wear.glb'))
