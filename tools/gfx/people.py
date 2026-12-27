"""Heads, hands, eyes, hair and beards of the people, and their pictures. Clothes are in people_wear.py.

    PEOPLE_DATA=<ara3d-data>/assets python tools/gfx/people.py          everything
    PEOPLE_DATA=... python tools/gfx/people.py shapes                    without the pictures
"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import people_mh as mh, people_fit as F
from people_fit import B, SKIN, BONES, ramp, unit
from PIL import Image, ImageDraw, ImageFilter
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter
PICS = os.path.join(ROOT, 'public', 'gfx', 'people'); FIT = os.path.join(ROOT, 'src', 'three', 'people-fit.json'); TEX = os.path.join(mh.DATA, 'textures')
TALL = {'m': 0.101, 'f': 0.1045}

# How each body is built. Clothes are made for the first of each and stretched over the others.
SHAPES = {
    'm0': dict(muscle=0.55, weight=0.5), 'm1': dict(muscle=0.95, weight=0.62, shape={'torso/torso-vshape': 0.25}), 'm2': dict(muscle=0.22, weight=0.98, age=0.25, shape={'stomach/stomach-pregnant': 0.3, 'stomach/stomach-tone': -0.4}),
    'f0': dict(female=1, muscle=0.45, weight=0.46, cup=0.42), 'f1': dict(female=1, muscle=0.6, weight=0.66, cup=0.5, shape={'hip/hip-scale-horiz': 0.15}), 'f2': dict(female=1, muscle=0.2, weight=0.97, age=0.25, cup=0.6, shape={'stomach/stomach-pregnant': 0.2, 'stomach/stomach-tone': -0.3}),
}
C, A, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)
def mix(a, b, t): return tuple(x * (1 - t) + y * t for x, y in zip(a, b))
# Every face: how it differs, which skin pictures suit it, its brows, the hair and beards made for it.
FACES = {
    'm00': (dict(age=0.22, weight=0.62, muscle=0.6, race=mix(C, Z, 0.1), shape={'head/head-square': 0.35, 'cheek/cheek-volume': 0.25, 'nose/nose-volume': 0.25, 'eyes/eye-scale': 0.25, 'mouth/mouth-laugh-lines': 0.3, 'mouth/mouth-angles': 0.5, 'chin/chin-width': 0.25}), [1], 9, ['short02', 'short01'], ['full']),
    'm01': (dict(age=0.0, weight=0.45, muscle=0.5, shape={'head/head-oval': 0.5, 'nose/nose-scale-vert': 0.2, 'nose/nose-hump': 0.35, 'chin/chin-prominent': 0.3, 'mouth/mouth-angles': 0.3, 'ears/ear-wing': 0.3}), [0, 12], 1, ['short02', 'long01', 'bangs', 'short04'], ['short', 'goatee']),
    'm02': (dict(age=0.35, weight=0.95, muscle=0.35, shape={'head/head-round': 0.7, 'head/head-fat': 0.7, 'neck/neck-double': 0.5, 'nose/nose-scale-horiz': 0.4, 'nose/nose-point-width': 0.4, 'eyes/eye-bag': 0.3, 'mouth/mouth-angles': 0.5, 'cheek/cheek-volume': 0.5}), [1], 8, ['short01', 'bald', 'short02'], ['full', 'moustache']),
    'm03': (dict(age=0.85, weight=0.4, muscle=0.35, shape={'head/head-rectangular': 0.5, 'nose/nose-scale-depth': 0.4, 'nose/nose-hump': 0.5, 'nose/nose-scale-vert': 0.35, 'ears/ear-scale': 0.5, 'cheek/cheek-volume': -0.4, 'mouth/mouth-angles': 0.3, 'eyes/eye-bag': 0.5}), [2], 9, ['bald', 'short04', 'cul01'], ['long', 'full']),
    'm04': (dict(age=0.12, weight=0.55, muscle=0.85, race=A, shape={'head/head-square': 0.3, 'cheek/cheek-bones': 0.3, 'nose/nose-scale-horiz': 0.15, 'mouth/mouth-angles': 0.35, 'chin/chin-bones': 0.3}), [6], 4, ['cul02', 'afro01', 'bald'], ['short', 'goatee']),
    'm05': (dict(age=0.2, weight=0.55, muscle=0.5, race=mix(Z, C, 0.15), shape={'head/head-diamond': 0.4, 'cheek/cheek-bones': 0.5, 'nose/nose-scale-vert': -0.1, 'eyes/eye-corner2': 0.2, 'mouth/mouth-angles': 0.3}), [9], 4, ['short04', 'cul01', 'short01'], ['goatee', 'moustache']),
    'm06': (dict(age=0.5, weight=0.55, muscle=0.7, race=mix(C, A, 0.35), shape={'head/head-triangular': 0.35, 'nose/nose-greek': 0.5, 'nose/nose-curve': 0.4, 'forehead/forehead-temple': 0.3, 'chin/chin-height': 0.3, 'eyebrows/eyebrows-trans': -0.3, 'mouth/mouth-angles': 0.25}), [1, 11], 3, ['cul01', 'short04', 'long01'], ['full', 'short']),
    'm07': (dict(age=0.05, weight=0.5, muscle=0.55, race=mix(C, A, 0.55), shape={'head/head-oval': 0.3, 'nose/nose-base': 0.3, 'eyes/eye-scale': 0.3, 'mouth/mouth-lowerlip-volume': 0.3, 'mouth/mouth-angles': 0.4}), [11, 6], 2, ['cul02', 'short02', 'bangs'], ['short', 'moustache']),
    'm08': (dict(age=0.95, weight=0.75, muscle=0.35, race=mix(C, A, 0.1), shape={'head/head-round': 0.4, 'nose/nose-volume': 0.6, 'nose/nose-scale-horiz': 0.4, 'nose/nose-point-width': 0.5, 'ears/ear-lobe': 0.6, 'mouth/mouth-angles': 0.5, 'cheek/cheek-inner': 0.3}), [2, 8], 9, ['bald', 'short01', 'long01'], ['long', 'moustache']),
    'm09': (dict(age=0.3, weight=0.4, muscle=0.6, shape={'head/head-rectangular': 0.4, 'cheek/cheek-bones': 0.4, 'cheek/cheek-volume': -0.35, 'nose/nose-curve': 0.6, 'nose/nose-scale-vert': 0.25, 'eyes/eye-height2': -0.25, 'chin/chin-cleft': 0.5, 'mouth/mouth-scale-horiz': 0.3, 'mouth/mouth-angles': 0.1}), [12, 1], 3, ['short04', 'cul01', 'short01'], ['goatee', 'full']),
    'f00': (dict(age=0.0, shape={'head/head-oval': 0.4, 'nose/nose-base': 0.3, 'eyes/eye-scale': 0.2, 'mouth/mouth-angles': 0.5}), [3, 13], 1, ['long01', 'braid01', 'ponytail01', 'bun'], []),
    'f01': (dict(age=0.05, race=mix(C, A, 0.12), shape={'head/head-round': 0.45, 'cheek/cheek-volume': 0.4, 'nose/nose-scale-vert': -0.25, 'nose/nose-point': 0.3, 'mouth/mouth-angles': 0.6, 'chin/chin-height': -0.2, 'eyes/eye-scale': 0.3}), [13, 3], 5, ['bob', 'french', 'cul01', 'bun'], []),
    'f02': (dict(age=0.4, weight=0.8, shape={'head/head-square': 0.35, 'head/head-fat': 0.35, 'nose/nose-volume': 0.3, 'mouth/mouth-laugh-lines': 0.3, 'mouth/mouth-angles': 0.5, 'chin/chin-width': 0.3, 'neck/neck-double': 0.3}), [4], 1, ['bun', 'ponytail01', 'bob'], []),
    'f03': (dict(age=0.88, weight=0.5, shape={'head/head-oval': 0.2, 'nose/nose-hump': 0.4, 'nose/nose-scale-depth': 0.3, 'ears/ear-scale': 0.3, 'mouth/mouth-angles': 0.45, 'eyes/eye-bag': 0.2}), [5], 10, ['bun', 'cul01', 'bob'], []),
    'f04': (dict(age=0.05, race=A, shape={'head/head-oval': 0.4, 'cheek/cheek-bones': 0.3, 'nose/nose-scale-horiz': -0.15, 'mouth/mouth-angles': 0.45, 'eyes/eye-scale': 0.2}), [7], 1, ['afro01', 'braid01', 'bun', 'double'], []),
    'f05': (dict(age=0.05, race=mix(Z, C, 0.2), shape={'head/head-heart' if False else 'head/head-invertedtriangular': 0.25, 'cheek/cheek-bones': 0.3, 'nose/nose-scale-vert': -0.1, 'mouth/mouth-angles': 0.45, 'eyes/eye-scale': 0.15}), [10], 7, ['cul01', 'bun', 'long01', 'double'], []),
    'f06': (dict(age=0.3, race=mix(C, A, 0.35), shape={'head/head-diamond': 0.3, 'nose/nose-greek': 0.4, 'nose/nose-curve': 0.3, 'mouth/mouth-lowerlip-volume': 0.3, 'eyebrows/eyebrows-angle': 0.3, 'mouth/mouth-angles': 0.3}), [4, 11], 2, ['cul01', 'double', 'ponytail01', 'french'], []),
    'f07': (dict(age=0.5, weight=0.42, shape={'head/head-rectangular': 0.35, 'nose/nose-scale-vert': 0.3, 'cheek/cheek-bones': 0.4, 'chin/chin-prominent': 0.25, 'mouth/mouth-scale-horiz': 0.2, 'mouth/mouth-angles': 0.3, 'forehead/forehead-scale-vert': 0.2}), [4, 5], 4, ['french', 'long01', 'bun'], []),
    'f08': (dict(age=0.6, weight=0.7, race=mix(A, C, 0.25), shape={'head/head-round': 0.4, 'nose/nose-point-width': 0.2, 'cheek/cheek-volume': 0.3, 'mouth/mouth-laugh-lines': 0.2, 'mouth/mouth-angles': 0.5}), [7], 10, ['bun', 'afro01', 'french'], []),
    'f09': (dict(age=0.0, muscle=0.6, race=mix(C, Z, 0.3), shape={'head/head-triangular': 0.25, 'nose/nose-curve': -0.3, 'nose/nose-width2': 0.2, 'mouth/mouth-upperlip-volume': 0.3, 'eyes/eye-corner2': 0.2, 'mouth/mouth-angles': 0.4, 'cheek/cheek-bones': 0.2}), [3, 10], 3, ['ponytail01', 'braid01', 'long01', 'bob'], []),
}
# In this order in the pictures: SKINS are layers of people/skin, LOCKS layers of people/hair.
SKINS = ['young_caucasian_male', 'middleage_caucasian_male', 'old_caucasian_male', 'young_caucasian_female', 'middleage_caucasian_female', 'old_caucasian_female', 'young_african_male', 'middleage_african_female', 'old_asian_male', 'middleage_asian_male', 'young_asian_female', None, 'young_caucasian_male2', 'young_caucasian_female2']
LOCKS = {'short01': 'short01', 'short02': 'short02', 'short04': 'short04', 'cul02': 'culturalibre_hair_02', 'bangs': 'toigo_blunt_bob_with_bangs', 'long01': 'long01', 'cul01': 'culturalibre_hair_01', 'afro01': 'afro01', 'ponytail01': 'ponytail01', 'braid01': 'braid01', 'double': 'elvs_double_mh_braid', 'french': 'elvs_french_braid_variation', 'bun': 'rehmanpolanski_hair_bun_brown', 'bob': 'toigo_curled_under_bob', 'fuzz': None}
UNDER = {'m': ['short02', 'long01'], 'f': ['long01', 'bun']}
W, H = 768, 2304
# Where the parts of a source picture (of 2048) go in ours: x, y, width, height there; x, y, scale here.
RECTS = {'head': (1306, 366, 734, 1386, 12, 6, 1), 'chest': (240, 46, 1080, 670, 6, 1400, 0.69), 'hand': (1160, 1640, 412, 392, 6, 1880, 1), 'arm': (1324, 256, 224, 226, 430, 1880, 0.9), 'mouth': (1544, 1762, 356, 268, 430, 2100, 0.7)}
ISLE = {0: 'head', 1: 'mouth', 2: 'chest', 7: 'hand'}

def recipe(p, sex):
    q = dict(p); s = dict(q.get('shape', {})); q['shape'] = s
    if sex == 'f': q['female'] = 1; q.setdefault('muscle', 0.45)
    return q
_isles = None
def isles():
    global _isles
    if _isles is None:
        from scipy.sparse import coo_matrix
        from scipy.sparse.csgraph import connected_components
        t = mh.base()['tex']; n = len(mh.base()['uv']); _, lab = connected_components(coo_matrix((np.ones(t.size), (t.ravel(), np.roll(t, -1, 1).ravel())), (n, n))); _isles = lab[t[:, 0]]
    return _isles
def normals(q, faces):
    out = np.zeros_like(q); a, b, c, d = (q[faces[:, i]] for i in range(4)); n = np.cross(c - a, d - b)
    for i in range(4): np.add.at(out, faces[:, i], n)
    return unit(out)
def tris(faces): return np.concatenate([faces[:, [0, 1, 2]], faces[:, [0, 2, 3]]])
def shadow(pos, nor, trees, reach=0.05, rays=40, lift=0.001):
    """How open each point is, 0 to 1, among the given shapes."""
    d = []; out = np.ones(len(pos))
    for i in range(rays): z = (i + 0.5) / rays; a = i * 2.39996; r = math.sqrt(1 - z * z); d.append(Vector((math.cos(a) * r, math.sin(a) * r, z)))
    for i in range(len(pos)):
        n = Vector(nor[i]); q = Vector((0, 0, 1)).rotation_difference(n); p = Vector(pos[i]) + n * lift; s = 0.0
        for v in d:
            w = q @ v; near = 9
            for t in trees:
                h = t.ray_cast(p, w, reach)
                if h[0] is not None: near = min(near, h[3])
            if near < reach: s += (1 - near / reach) * v.z
        out[i] = 1 - min(1, s / (rays * 0.5))
    return out
def tree(q, faces): return BVHTree.FromPolygons([tuple(v) for v in q], [tuple(map(int, f)) for f in faces])
def corners(faces, tex):
    """Points split where the picture is cut: which body point, which picture point, and triangles over them."""
    pairs, inv = np.unique(np.stack([faces.ravel(), tex.ravel()], 1), axis=0, return_inverse=True); return pairs[:, 0], pairs[:, 1], tris(inv.reshape(-1, 4))
def place(uv, isle, arm):
    """Source picture spots to ours."""
    k = np.where(arm & (isle == 2), 'arm', np.vectorize(ISLE.get)(isle)); x, y = uv[:, 0] * 2048, (1 - uv[:, 1]) * 2048; r = np.array([RECTS[i] for i in k], float)
    return np.stack([(r[:, 4] + (x - r[:, 0]) * r[:, 6]) / W, 1 - (r[:, 5] + (y - r[:, 1]) * r[:, 6]) / H], 1)

_bodies = {}
def body(name):
    """One of SHAPES in its place on the bones, with the neck and the joints' heights of the first of its sex."""
    if name in _bodies: return _bodies[name]
    s = name[0]; co = mh.body(**SHAPES[name]); q, j = F.pose(co, TALL[s])
    if name[1] != '0':
        q0, j0, f0, w0 = body(s + '0'); a, b = j['L'], j0['L']; arm = w0[:, [B[x + y] for x in ('upper', 'fore', 'hand', 'fingers') for y in 'LR']].sum(1)
        up = lambda y, k: np.interp(y, *zip(*sorted(zip([0] + [p[1] for p in k(j)] + [3], [0] + [p[1] for p in k(j0)] + [3]))))
        trunk = up(q[:, 1], lambda j: [j['L']['an'], j['L']['kn'], j['L']['hip'], j['L']['sh'], j['neck'], j['head']]); limb = up(q[:, 1], lambda j: [j['L']['kn3'], j['L']['wr'], j['L']['el'], j['L']['sh']])
        q[:, 1] = trunk * (1 - arm) + limb * arm; t = ramp(f0['shY'] + 0.02, f0['neckY'] + 0.0, q0[:, 1]) * (1 - arm); q = q * (1 - t[:, None]) + q0 * t[:, None]
        f = dict(f0, shX=F.frame(j)['shX'], hipX=F.frame(j)['hipX']); w = w0
    else: f = F.frame(j); w = F.limbs(q, f)
    _bodies[name] = (q, j, f, w); return _bodies[name]
_faces = {}
def face(name):
    """A head on the neck of the first body of its sex."""
    if name in _faces: return _faces[name]
    s = name[0]; q0, j0, f0, w0 = body(s + '0'); co = mh.body(**recipe(FACES[name][0], s)); q, j = F.pose(co, TALL[s]); move = j0['head'] - j['head']; q = q + move; e = {k: (j[k] + move if k in ('eyeL', 'eyeR', 'head') else v) for k, v in j.items()}
    t = ramp(f0['neckY'] - 0.035, f0['neckY'] + 0.045, q0[:, 1])[:, None]; q = q0 * (1 - t) + q * t; w, f = F.face(q, w0, e, f0, TALL[s])
    # Back to where the hair was made for: the points before posing, moved the way the head was.
    raw = co * TALL[s]; raw = raw + (q - raw)[F_HEAD()].mean(0); _faces[name] = (q, e, f, w, raw / TALL[s]); return _faces[name]
_crown = None
def F_HEAD():
    global _crown
    if _crown is None: w = F.pulls(); i = [k for k, n in enumerate(F.NAMES()) if n == 'head'][0]; _crown = np.where(w[:SKIN, i] > 0.98)[0]
    return _crown
def headfaces(sex):
    """Which faces of the body are the head, neck and what a neckline may show."""
    q, _, f, w = body(sex + '0'); fc = mh.base()['faces']; p = q[fc]; up = w[:, [B['upperL'], B['upperR']]].sum(1)[fc]; il = isles()
    low = f['neckY'] - (0.15 if sex == 'f' else 0.16)
    return (p[:, :, 1] > low).all(1) & (np.abs(p[:, :, 0]) < 0.18).all(1) & (up < 0.45).all(1) & np.isin(il, (0, 1, 2))
def lipmask():
    m = np.zeros(len(mh.base()['co']))
    for n in ('mouth/mouth-lowerlip-volume-incr', 'mouth/mouth-upperlip-volume-incr'): i, d = mh.target(n); k = np.linalg.norm(d, axis=1); m[i] = np.maximum(m[i], ramp(0.25, 0.7, k / k.max()))
    return m
def beardmask(q, f, lips=None):
    """Where a beard grows, on the head of the first man, whose points every other head shares."""
    k = f['face']; m, e, z, y, x = k['mouthY'], k['eyeY'], q[:, 2], q[:, 1], np.abs(q[:, 0]); chin = m - 0.045; back = ramp(k['mouthZ'] - 0.03, k['mouthZ'] - 0.115, z)
    line = m + 0.004 + back * (e - 0.012 - m); low = chin - 0.026 + back * (m - 0.012 - chin + 0.026)
    side = ramp(0.0035, -0.0035, y - line) * ramp(-0.006, 0.006, y - low) * ramp(k['mouthZ'] - 0.132, k['mouthZ'] - 0.118, z)
    lip = ramp(0.038, 0.028, x) * ramp(m + 0.02, m + 0.0165, y) * ramp(m - 0.005, m + 0.004, y) * (z > k['mouthZ'] - 0.03)
    # Bare beside the lower lip, but for a tuft in the middle.
    bare = np.exp(-(((x - 0.016) / 0.008) ** 2) - ((y - m + 0.011) / 0.007) ** 2)
    out = np.maximum(side * (1 - bare), lip) * (1 - (lipmask() if lips is None else lips))
    if lips is None: out[SKIN:] = 0
    return out

def eyeballs(e, f):
    """Two balls with a bulge for the cornea, each on its own bone, and a row of teeth behind the lips."""
    P, N, UV, TR, WT, CO = [], [], [], [], [], []; r = 0.0121; n0 = 0
    for s, b in (('eyeL', 'eyeL'), ('eyeR', 'eyeR')):
        rows, cols = 15, 28; c = e[s]
        for i in range(rows):
            th = (i / (rows - 1)) ** 0.9 * 1.75
            for k in range(cols):
                a = 2 * math.pi * k / cols; bulge = 0.0009 * max(0, 1 - (th / 0.52) ** 2) ** 0.8 if th < 0.52 else 0; d = np.array([math.sin(th) * math.cos(a), math.sin(th) * math.sin(a), math.cos(th)])
                P.append(c + d * (r + bulge)); N.append(d); t = min(th / 1.15, 1) * 0.47; UV.append((0.5 + math.cos(a) * t, 0.5 + math.sin(a) * t)); w = np.zeros(len(BONES)); w[B[b]] = 1; WT.append(w)
                dim = 1 - 0.5 * float(ramp(0.25, 0.75, d[1])) - 0.22 * float(ramp(0.45, 0.95, abs(d[0]))); CO.append((dim, dim, dim))
        for i in range(rows - 1):
            for k in range(cols): a, b2 = n0 + i * cols + k, n0 + i * cols + (k + 1) % cols; TR += [(a, a + cols, b2 + cols), (a, b2 + cols, b2)]
        n0 += rows * cols
    m = f['face']
    for up, y0, y1, bone in ((1, 0.0095, -0.0015, 'head'), (0, -0.0095, -0.003, 'jaw')):
        cols = 25
        for i, y in enumerate((y0, y1)):
            for k in range(cols):
                t = (k / (cols - 1) - 0.5) * 2; x = 0.021 * t; z = m['mouthZ'] - 0.0135 - (0 if up else 0.002) - 0.017 * t * t; tooth = 1 - 0.3 * (abs(math.sin((k + 0.0) * math.pi / 2)) < 0.5) * 0.6; d = (1 - 0.65 * abs(t) ** 1.5) * tooth * (0.52 if up else 0.4); P.append((x, m['mouthY'] + y, z)); N.append((t * 0.6, 0, 1)); UV.append((0.06, 0.06)); CO.append((d, d * 0.93, d * 0.8)); w = np.zeros(len(BONES)); w[B[bone]] = 1; WT.append(w)
        for k in range(cols - 1): a = n0 + k; q = [(a, a + 1, a + cols + 1), (a, a + cols + 1, a + cols)]; TR += q if y1 > y0 else [(x[0], x[2], x[1]) for x in q]
        n0 += 2 * cols
    return np.array(P), unit(np.array(N, float)), np.array(UV), np.array(TR), np.array(WT), np.array(CO)

def cards(path, layer_uv=None):
    r = mh.proxy(path); f = [x if len(x) == 4 else x + x[2:] for x in r['faces']]; t = [x if len(x) == 4 else x + x[2:] for x in r['tex']]; return r['on'], np.array(f), np.array(t), r['uv']
def open_edges(q, faces): return None
def hairnormals(q, faces, centre):
    """Normals of the cards bent towards those of the whole head of hair, which hides that they are cards."""
    n = normals(q, faces); out = unit(q - centre); flip = np.sign((n * out).sum(1, keepdims=True)); flip[flip == 0] = 1; return unit(n * flip * 0.65 + out * 0.5)
def fuzzuv(uv, i):
    """Brows 1 to 12 and lashes (0) share one picture, a grid of 4 by 4; the lower rows are beard strands."""
    return np.stack([(uv[:, 0] + i % 4) / 4, 1 - (1 - uv[:, 1] + i // 4) / 8 if False else 1 - ((1 - uv[:, 1]) * 0.5 + (i // 4) * 0.5) / 2 * 1.0], 1)

BROWS = [1, 2, 3, 4, 5, 7, 8, 9, 10, 12]
def cell(i): return (i % 4) * 256, (i // 4) * 170  # brows and lashes at the top of the fuzz picture, 256 by 170 each
def strand_card(k):
    """One lock of beard in the picture, lower half: eight tapering locks."""
    return (k % 8) / 8, 0.5, 1 / 8, 0.36  # x, y (from the top), width, height
FUR = (0, 0.87, 1, 0.13)

def trimmed(kind, x, y, z, mouth, z0):
    """Which part of a full beard a smaller one keeps, with soft, round edges."""
    lip = ramp(mouth - 0.008, mouth + 0.003, y) * ramp(0.046, 0.026, x)
    if kind == 'moustache': return lip
    return np.maximum(lip, ramp(1.2, 0.7, np.hypot(x / 0.031, (y - mouth + 0.026) / 0.036))) * ramp(z0 - 0.07, z0 - 0.045, z)
def beard(name, kind, q, e, f, nor, mask, rng):
    """Locks of hair lying down over the face, on a thin mat that hides the skin."""
    fc = mh.base()['faces']; m = f['face']; mouth, z0 = m['mouthY'], m['mouthZ']; chin = mouth - 0.045; k = mask.copy(); x, y, z = np.abs(q[:, 0]), q[:, 1], q[:, 2]
    if kind == 'moustache': k *= trimmed(kind, x, y, z, mouth, z0)
    if kind == 'goatee': k *= trimmed(kind, x, y, z, mouth, z0)
    P, N, UV, TR, WT = [], [], [], [], []; n0 = 0
    face_w = _faces[name][3]; long = dict(full=0.034, short=0.0105, moustache=0.017, goatee=0.026, long=0.085)[kind]; thick = dict(full=0.006, short=0.0016, moustache=0.004, goatee=0.004, long=0.007)[kind]
    # The mat: the skin itself, lifted, thinning out where the beard ends.
    # Cut finer than the skin, so that its edge follows the line of the beard.
    for n1, use in ((1, (k[fc] > 0.75).all(1)), (3, (k[fc] > 0.02).any(1) & (k[fc] <= 0.75).any(1))):
      mf = fc[use & (fc < SKIN).all(1)]
      if not len(mf): continue
      g1 = [(i / n1, j / n1) for i in range(n1 + 1) for j in range(n1 + 1)]; W4 = np.array([[(1 - u) * (1 - v), u * (1 - v), u * v, (1 - u) * v] for u, v in g1])
      fine = lambda a: np.einsum('gc,fc...->fg...', W4, a[mf]).reshape(-1, *a.shape[1:]); q1 = _faces['m01'][0]; kk = beardmask(fine(q1), _faces['m01'][2], fine(lipmask()))
      if kind == 'moustache': kk *= trimmed(kind, fine(x), fine(y), fine(z), mouth, z0)
      if kind == 'goatee': kk *= trimmed(kind, fine(x), fine(y), fine(z), mouth, z0)
      p, nn = fine(q), unit(fine(nor)); lift = 0.35 * thick * ramp(0.1, 0.9, kk); p = p + nn * (0.0006 + lift[:, None]); u = np.arctan2(p[:, 0], p[:, 2] - 0.03) * 1.1 + 0.5
      v = FUR[1] + FUR[3] * np.maximum(0.06 + 0.42 * np.clip((mouth + 0.02 - p[:, 1]) / 0.1, 0, 1), 0.99 - 0.9 * ramp(0.02, 0.75, kk))
      st = [(f0 * len(g1) + i * (n1 + 1) + j) for f0 in range(len(mf)) for i in range(n1) for j in range(n1)]; st = np.array(st); quad = np.stack([st, st + n1 + 1, st + n1 + 2, st + 1], 1); quad = quad[(kk[quad] > 0.03).any(1)]
      P.append(p); N.append(nn); UV.append(np.stack([u * 2, 1 - v], 1)); TR.append(tris(quad) + n0); WT.append(fine(face_w)); n0 += len(p)
    # Locks, thickest where they start low so that the upper ones lie over them.
    fk = k[fc].mean(1) * (fc < SKIN).all(1); a, b, c, d = (q[fc[:, i]] for i in range(4)); area = np.linalg.norm(np.cross(c - a, d - b), axis=1) * fk ** 1.5; count = dict(full=330, short=420, moustache=90, goatee=110, long=380)[kind]; pick = rng.choice(len(fc), count, p=area / area.sum()); pick = pick[np.argsort(q[fc[pick]].mean(1)[:, 1])]
    kd = cKDTree(q[:SKIN]); segs = 4 if kind != 'short' else 2
    for g in pick:
        t = rng.dirichlet(np.ones(4)); root = (q[fc[g]] * t[:, None]).sum(0); n = unit((nor[fc[g]] * t[:, None]).sum(0)); w = (face_w[fc[g]] * t[:, None]).sum(0); dens = float((k[fc[g]] * t).sum()); up = root[1] > mouth + 0.002 and abs(root[0]) < 0.045 and root[2] > z0 - 0.035
        low = float(ramp(mouth - 0.01, chin, root[1])) * float(ramp(z0 - 0.09, z0 - 0.02, root[2])); L = long * (0.45 + 0.55 * low) * rng.uniform(0.75, 1.2) * (0.4 + 0.6 * dens); wide = rng.uniform(0.008, 0.013) * (0.7 if kind == 'short' else 1.15 if kind == 'long' else 1)
        if up: L = min(L, 0.02) * (0.6 + 12 * min(0.05, abs(root[0]))); down = unit(np.array([np.sign(root[0]) * (0.75 + 8 * abs(root[0])), -0.62 - 4 * abs(root[0]), 0.0])); wide *= 0.8
        else: down = unit(np.array([-root[0] * 2.2 * low, -1, -0.1 + 0.3 * low]))
        pts, at = [], root + n * (thick * 0.4 * dens); dirn = unit(down - n * (down @ n) + n * (0.5 if kind != 'short' else 0.35)); step = L / segs
        for s in range(segs + 1):
            pts.append(at.copy()); at = at + dirn * step; _, near = kd.query(at); away = (at - q[near]) @ nor[near]
            if away < 0.002 + thick * 0.5: at = at + nor[near] * (0.002 + thick * 0.5 - away)
            dirn = unit(dirn + down * 0.55 + rng.normal(0, 0.07, 3))
        side = unit(np.cross(n, down)); cx, cy, cw, ch = strand_card(int(rng.integers(8))); flip = rng.random() < 0.5
        for s, p in enumerate(pts):
            h = wide * (1 - 0.25 * s / segs)
            for i in (0, 1): P.append((p + side * h * (i - 0.5))[None]); N.append(unit(n + side * (i - 0.5) * 0.9 + np.array([0, 0.15 * s / segs, 0]))[None]); UV.append(np.array([[cx + cw * (0.06 + 0.88 * (i if flip else 1 - i)), 1 - (cy + ch * (0.02 + 0.96 * s / segs))]])); ww = w.copy(); WT.append(ww[None])
        for s in range(segs): o = n0 + s * 2; TR.append(np.array([(o, o + 1, o + 3), (o, o + 3, o + 2)]))
        n0 += 2 * (segs + 1)
    P = np.concatenate(P); shade_ = 0.62 + 0.38 * ramp(-0.05, 0.0, P[:, 1] - (mouth - 0.03)) if kind != 'moustache' else np.ones(len(P)); return P, unit(np.concatenate(N)), np.concatenate(UV), np.concatenate(TR), np.concatenate(WT), np.repeat(shade_[:, None], 3, 1)

def lighter(node, mat, g, P, N, UV, TR, WT, CO, ratio, end='@low'):
    """A rough copy for low graphics."""
    me = bpy.data.meshes.new('t'); me.from_pydata([tuple(p) for p in P], [], [tuple(map(int, t)) for t in TR]); o = bpy.data.objects.new('t', me); bpy.context.collection.objects.link(o); u = me.uv_layers.new(name='UVMap'); u.data.foreach_set('uv', UV[TR.ravel()].astype('f4').ravel())
    modify(o, 'DECIMATE', ratio=ratio); me = o.data; me.calc_loop_triangles(); co = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); lt = np.array([t.loops for t in me.loop_triangles]); vi = np.empty(len(me.loops), 'i4'); me.loops.foreach_get('vertex_index', vi); uv = np.empty(len(me.loops) * 2, 'f4'); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    _, near = cKDTree(P).query(co); key = np.round(np.concatenate([vi[:, None], uv * 4096], 1)).astype(int); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); v = vi[first]; g.add(node + end, mat, co[v], N[near][v], uv[first], inv.ravel()[lt], WT[near][v], CO[near][v]); bpy.data.objects.remove(o)

def shapes():
    start(); g = F.Glb(); fit = dict(bodies={}, faces={}, skins=len(SKINS), locks=len(LOCKS)); base = mh.base(); fc, tx, uv, il = base['faces'], base['tex'], base['uv'], isles(); mask = None; layers = list(LOCKS)
    for n in SHAPES: _, _, f, _ = body(n); fit['bodies'][n] = dict(f, face=None)
    for name, (_, skins, brow, hair, beards) in FACES.items():
        s = name[0]; q, e, f, w, raw = face(name); nor = normals(q, fc)
        if s == 'm' and mask is None: mask = beardmask(face('m01')[0], face('m01')[2])
        m = headfaces(s); vi, ti, tr = corners(fc[m], tx[m]); isle = il[m]; where = np.zeros(len(uv), int); where[tx[m].ravel()] = np.repeat(isle, 4)
        eP, eN, eU, eT, eW, eC = eyeballs(e, f); trees = [tree(q[:SKIN], fc[(il != 3) & (il != 6)]), tree(eP, eT)]; op = shadow(q[vi], nor[vi], trees); op = np.where(where[ti] == 1, op * 0.35, op)
        # What clothes cover lies a little deeper, so that it never shows through them.
        n0 = f['neckY']; q = q - nor * (0.016 * ramp(n0 - 0.06, n0 - 0.105, q[:, 1]) * (np.arange(len(q)) < SKIN))[:, None]
        lips = lipmask()[vi]; col = np.stack([0.35 + 0.65 * op ** 1.1, lips, (mask[vi] if s == 'm' else 0 * lips)], 1)
        U = place(uv[ti], where[ti], np.zeros(len(ti), bool)); g.add(f'head/{name}', 'skin', q[vi], nor[vi], U, tr, w[vi], col); lighter(f'head/{name}', 'skin', g, q[vi], nor[vi], U, tr, w[vi], col, 0.3)
        g.add(f'eyes/{name}', 'eye', eP, eN, eU, eT, eW, eC)
        # Brows and lashes.
        parts = []
        for path, slot in ((f'eyebrows_eyebrow{BROWS[brow - 1] if brow <= len(BROWS) else 1:03d}', brow), ('eyelashes_eyelashes02', 0)):
            on, hf, ht, huv = cards(path); p = on(raw) * TALL[s]; vv, tt, ttr = corners(hf, ht); kd = cKDTree(q[:SKIN]); _, near = kd.query(p, 1)
            if slot: p = p + nor[near] * 0.0004
            cx, cy = cell(slot); u = huv[tt]; U = np.stack([(cx + 2 + u[:, 0] * 252) / 1024, 1 - (cy + 1 + (1 - u[:, 1]) * 168) / 1024], 1); parts.append((p[vv], nor[near][vv], U, ttr, F.spread(q[:SKIN], w[:SKIN], p, 4)[vv], np.ones((len(vv), 3)) * (1.25 if slot else (0.5 if s == 'm' else 0.3))))
        off = 0; allp = [[] for _ in range(6)]
        for p in parts:
            for i in range(6): allp[i].append(p[i] + off if i == 3 else p[i])
            off += len(p[0])
        g.add(f'fuzz/{name}', 'hair fuzz', *(np.concatenate(x) for x in allp))
        skull = cKDTree(q[:SKIN]); centre = (e['eyeL'] + e['eyeR']) / 2 + [0, 0.02, -0.085]; k = f['face']
        def style(h, hat):
            on, hf, ht, huv = cards('hair_' + LOCKS[h]); p = on(raw) * TALL[s]; d, near = skull.query(p); away = ((p - q[near]) * nor[near]).sum(1)
            # Never through the skin; and pressed flat where a hat sits.
            p = p + nor[near] * np.clip(0.0022 - away, 0, 0.012)[:, None]
            if hat: line = k['eyeY'] + 0.022 + (p[:, 2] < 0) * -0.012; t = ramp(-0.012, 0.012, p[:, 1] - line); away = ((p - q[near]) * nor[near]).sum(1); p = p - nor[near] * (np.maximum(0, away - 0.0045) * t)[:, None]
            n = hairnormals(p, hf, centre); vv, tt, ttr = corners(hf, ht); drop = ramp(f['neckY'] + 0.06, f['neckY'] - 0.06, p[:, 1]); wt = np.zeros((len(p), len(BONES))); wt[:, B['head']] = 1 - drop * 0.75; wt[:, B['locks']] = drop * 0.75
            opn = 0.45 + 0.55 * ramp(0.0, 0.022, away); node = f'hair/{name}/{h}' + ('/hat' if hat else ''); a = (p[vv], n[vv], huv[tt], ttr, wt[vv], np.repeat(opn[vv][:, None], 3, 1)); g.add(node, 'hair ' + h, *a); lighter(node, 'hair ' + h, g, *a, 0.35)
        for h in hair:
            if h != 'bald': style(h, False)
        for h in UNDER[s]: style(h, True)
        for b in beards: a = beard(name, b, q, e, f, nor, mask, np.random.default_rng(len(name) + ord(name[2]) * 7 + len(b))); lighter(f'beard/{name}/{b}', 'hair fuzz', g, *a, 0.85 if b in ('goatee', 'moustache') else 0.5, ''); lighter(f'beard/{name}/{b}', 'hair fuzz', g, *a, 0.22)
        fit['faces'][name] = dict(face=f['face'], skins=skins, hair=hair, beards=beards); print(name, g.tris[f'head/{name}'], {k: v for k, v in g.tris.items() if name in k and 'low' not in k and 'head' not in k})
    for s in SHAPES:
        q, _, f, w = body(s); nor = normals(q, fc); arm = w[:, [B[k] for k in ('foreL', 'handL', 'fingersL')]].sum(1) + 0.75 * w[:, B['upperL']] * (q[:, 1] < f['shY'] - f['upper'] + 0.05); m = (arm[fc] > 0.6).all(1) & (q[fc][:, :, 0] > 0).all(1); vi, ti, tr = corners(fc[m], tx[m]); where = np.zeros(len(uv), int); where[tx[m].ravel()] = np.repeat(il[m], 4)
        U = place(uv[ti], where[ti], np.ones(len(ti), bool)); op = shadow(q[vi], nor[vi], [tree(q[:SKIN], fc[m])], 0.03, 24); col = np.stack([0.4 + 0.6 * op, 0 * op, 0 * op], 1); wl = w[vi]; wr = wl.copy()
        for a in ('upper', 'fore', 'hand', 'fingers'): wr[:, B[a + 'R']] = wl[:, B[a + 'L']]; wr[:, B[a + 'L']] = 0
        n = len(vi); a = (np.concatenate([q[vi], q[vi] * [-1, 1, 1]]), np.concatenate([nor[vi], nor[vi] * [-1, 1, 1]]), np.concatenate([U, U]), np.concatenate([tr, tr[:, ::-1] + n]), np.concatenate([wl, wr]), np.concatenate([col, col])); g.add(f'hands/{s}', 'skin', *a); lighter(f'hands/{s}', 'skin', g, *a, 0.3)
    g.save(os.path.join(OUT, 'people.glb')); fit['locks'] = layers; json.dump(fit, open(FIT, 'w'), indent=1); open(FIT, 'a').write('\n')

def pictures():
    os.makedirs(PICS, exist_ok=True); src = lambda n: Image.open(os.path.join(TEX, f'skin_{n}.jpg')).convert('RGB')
    for i, n in enumerate(SKINS):
        # One is mixed from two, for a brown skin between.
        im = np.asarray(src(n), float) if n else np.asarray(src('young_asian_male'), float) * 0.45 + np.asarray(src('young_african_male'), float) * 0.55
        out = np.zeros((H, W, 3)); out[:] = im[1000:1010, 1000:1010].mean((0, 1))
        for x, y, w, h, tx, ty, k in RECTS.values(): c = Image.fromarray(im[y:y + h, x:x + w].clip(0, 255).astype('u1')).resize((round(w * k), round(h * k)), Image.LANCZOS); out[ty:ty + c.height, tx:tx + c.width] = np.asarray(c)
        lum = out @ [0.3, 0.5, 0.2]; fine = lum - gaussian_filter(lum, 5); mid = gaussian_filter(lum, 5) - gaussian_filter(lum, 22); relief = np.clip(128 + fine * 3.2 + mid * 1.1, 0, 255)
        # Even out blotches a little and lift the darkest shade out of the photographs, since the game shades by itself.
        wide = np.stack([gaussian_filter(out[..., c], 60) for c in range(3)], -1); flat = out * 0.86 + 0.14 * (out - gaussian_filter(out, (6, 6, 0)) + wide)
        Image.fromarray(flat.clip(0, 255).astype('u1')).save(os.path.join(PICS, f'skin{i}.webp'), quality=88, method=5); Image.fromarray(relief.astype('u1')).save(os.path.join(PICS, f'pore{i}.webp'), quality=80, method=5)
    def pair(lum, alpha, name): Image.fromarray(np.concatenate([lum, alpha]).clip(0, 255).astype('u1')).save(os.path.join(PICS, name), quality=88, method=5)
    for i, (n, path) in enumerate(LOCKS.items()):
        if path:
            im = Image.open(os.path.join(TEX, f'hair_{path}.png')).convert('RGBA').resize((1024, 1024), Image.LANCZOS); a = np.asarray(im, float); al = a[..., 3]; lum = a[..., :3] @ [0.3, 0.55, 0.15]; k = al > 128; logo = (np.indices(lum.shape)[0] > 990) | (np.indices(lum.shape)[0] < 26); lum = np.where(k, lum, 0); ref = np.percentile(lum[k & ~logo], [4, 50, 97])
            # The same range for every style, so hair colours mean the same on all of them.
            v = np.clip((lum - ref[0]) / (ref[2] - ref[0]), 0, 1); med = np.clip((ref[1] - ref[0]) / (ref[2] - ref[0]), 0.08, 0.92); v = v ** (math.log(0.5) / math.log(med)); v = 60 + 165 * v
            m1 = gaussian_filter(k.astype(float), 40) + 1e-3; broad = gaussian_filter(np.where(k, v, 0.0), 40) / m1; v = np.clip(140 + (v - broad) * 0.95 + (broad - 140) * 0.22, 45, 235); w = gaussian_filter(k.astype(float), 9) + 1e-3; fill = gaussian_filter(np.where(k, v, 0), 9) / w; v = np.where(k, v, np.where(w > 0.02, fill, 140)); pair(v, al, f'hair{i}.webp')
        else:
            L, S = 2048, 2; img = Image.new('L', (L, L), 0); lu = Image.new('L', (L, L), 120); da, dl = ImageDraw.Draw(img), ImageDraw.Draw(lu); rng = np.random.default_rng(4)
            def hair(pts, wide, shade): p = [tuple(x) for x in pts]; da.line(p, 255, wide, joint='curve'); dl.line(p, int(shade), wide + 3, joint='curve')
            for c in range(8):
                x, y, w, h = (v * L for v in strand_card(c))
                for _ in range(130):
                    u = rng.uniform(0.08, 0.92); end = 0.5 + (u - 0.5) * rng.uniform(0.15, 0.7); long = h * rng.uniform(0.5, 0.97) * (1 - 0.5 * abs(u - 0.5)); t = np.linspace(0, 1, 14); bend = rng.normal(0, 0.05); hair(np.stack([x + w * (u + (end - u) * t ** 1.6 + bend * np.sin(t * 3.1 + rng.uniform(0, 6)) * t), y + 6 + long * t], 1), int(rng.choice([2, 3, 3, 4])), rng.uniform(55, 215))
            x, y, w, h = (v * L for v in FUR)
            for _ in range(15000):
                # Dense at the top and thin at the bottom.
                v = rng.uniform() ** 1.9; a = rng.normal(0, 0.35); l = rng.uniform(22, 52); px, py = rng.uniform(0, L), y + 4 + v * (h - 8); t = np.linspace(0, 1, 5)
                for o in (0, -L, L): hair(np.stack([px + o + math.sin(a) * l * t, np.clip(py + math.cos(a) * l * t, y + 2, L - 2)], 1), int(rng.choice([2, 3, 4])), rng.uniform(55, 200))
            al = np.asarray(img.resize((1024, 1024), Image.LANCZOS), float).copy(); v = np.asarray(lu.resize((1024, 1024), Image.LANCZOS), float).copy(); al[:512] = 0; v[:512] = 120
            for slot in range(len(BROWS) + 1):
                p = 'eyelashes_eyelashes02' if slot == 0 else f'eyebrows_eyebrow{BROWS[slot - 1]:03d}'; a = np.asarray(Image.open(os.path.join(TEX, p + '.png')).convert('RGBA').resize((252, 168), Image.LANCZOS), float)[..., 3]; cx, cy = cell(slot); al[cy + 1:cy + 169, cx + 2:cx + 254] = np.clip(a * (1.0 if slot == 0 else 1.45), 0, 255)
            pair(v, al, f'hair{i}.webp')
    # Irises beside each other, four by two, on their whites.
    sheet_ = Image.new('RGB', (1024, 512))
    for i, n in enumerate(['brown', 'darkbrown', 'blue', 'grey', 'green', 'brownlight', 'deepblue', 'bluegreen']):
        a = Image.open(os.path.join(TEX, f'eyes_{n}.png')).convert('RGB'); a = a.resize((1024, 1024), Image.LANCZOS) if a.size[0] != 1024 else a; r = 310; c = a.crop((724 - r, 307 - r, 724 + r, 307 + r)).resize((256, 256), Image.LANCZOS); p = np.asarray(c, float); yy, xx = np.mgrid[0:256, 0:256] - 127.5; d = np.hypot(xx, yy) / 128; white = p[(d > 0.6) & (d < 0.75)].mean(0); t = ramp(0.5, 0.95, d)[..., None]; p = p * (1 - t) + (white * [1.0, 0.9, 0.86]) * t
        # Quieter colours: these are lit by lamps, not by a studio.
        iris = ramp(0.44, 0.38, d)[..., None]; grey = p.mean(-1, keepdims=True); p = p + iris * (grey - p) * 0.35; sheet_.paste(Image.fromarray(p.clip(0, 255).astype('u1')), ((i % 4) * 256, (i // 4) * 256))
    sheet_.save(os.path.join(PICS, 'eyes.webp'), quality=92)
    print('pictures', round(sum(os.path.getsize(os.path.join(PICS, f)) for f in os.listdir(PICS)) / 1e6, 1), 'MB')
if __name__ == '__main__':
    if 'shapes' not in sys.argv: pictures()
    if 'pictures' not in sys.argv: shapes()
