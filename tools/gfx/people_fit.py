"""Puts MakeHuman bodies on the game's bones: straight limbs, arms down, eyes and mouth on small bones of their own. Also writes the model file."""
import json, math, os, struct
import numpy as np
from scipy.spatial import cKDTree
import people_mh as mh

BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'jaw', 'lids', 'gaze', 'browL', 'browR', 'cornerL', 'cornerR', 'cape', 'upperL', 'foreL', 'handL', 'fingersL', 'upperR', 'foreR', 'handR', 'fingersR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR', 'eyeL', 'eyeR', 'skirt', 'locks']
B = {n: i for i, n in enumerate(BONES)}
SKIN = 13380  # points of the body itself; the rest are helpers for clothes and joints
ANKLE = 0.09

def ramp(a, b, x): t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def unit(v): return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)
def between(a, b):
    """The smallest turn from one direction to another."""
    a, b = unit(np.asarray(a, float)), unit(np.asarray(b, float)); c = np.cross(a, b); d = float(a @ b); k = np.array([[0, -c[2], c[1]], [c[2], 0, -c[0]], [-c[1], c[0], 0]])
    return np.eye(3) + k + k @ k / (1 + d)
def about(axis, angle):
    x, y, z = unit(np.asarray(axis, float)); c, s = math.cos(angle), math.sin(angle); k = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]]); return np.eye(3) + s * k + (1 - c) * k @ k
def part(R, t):
    """Some of a turn."""
    a = math.acos(max(-1, min(1, (np.trace(R) - 1) / 2)))
    if a < 1e-6: return np.eye(3)
    return about([R[2, 1] - R[1, 2], R[0, 2] - R[2, 0], R[1, 0] - R[0, 1]], a * t)

_w = None
def pulls():
    """Points by bones of the source, dense."""
    global _w
    if _w is None:
        b = mh.base(); n = len(b['co']); _w = np.zeros((n, len(b['meta']['bones']))); rows = np.repeat(np.arange(n), np.diff(b['off'])); np.add.at(_w, (rows, b['bone']), b['val']); _w /= np.maximum(_w.sum(1, keepdims=True), 1e-9)
    return _w
NAMES = lambda: [x['name'] for x in mh.base()['meta']['bones']]

def pose(co, scale, feet=0.10, curl=1.0):
    """Metres, limbs hanging straight, soles on the floor. Returns the points and where the joints are."""
    J = lambda n, e='head': mh.joint(co, f'{n}____{e}'); names = NAMES(); par = {x['name']: x['parent'] for x in mh.base()['meta']['bones']}
    R = {n: np.eye(3) for n in names}; T = {n: np.zeros(3) for n in names}; joints = {}
    for s, i in (('L', 1), ('R', -1)):
        sh, el, wr = J(f'upperarm01.{s}'), J(f'lowerarm01.{s}'), J(f'wrist.{s}'); down = np.array([0, -1.0, 0])
        U = between(el - sh, down); f = U @ (wr - el); U = about([0, 1, 0], -math.atan2(f[0], f[2])) @ U
        # Undo that turn high up, where the shoulder is.
        F = between(U @ (wr - el), down) @ U; k = F @ (J(f'finger2-1.{s}') - J(f'finger5-1.{s}')); turn = -math.atan2(k[0], k[2]); H0 = about([0, 1, 0], turn) @ F
        mid = H0 @ (J(f'finger3-1.{s}') - wr); H = between(mid, down) @ H0
        el2 = sh + down * np.linalg.norm(el - sh); wr2 = el2 + down * np.linalg.norm(wr - el)
        S = between(el - sh, down)
        def put(n, r, a, b): R[n] = r; T[n] = b - r @ a
        put(f'shoulder01.{s}', part(S, 0.22), sh, sh); put(f'upperarm01.{s}', part(U @ S.T, 0.5) @ S, sh, sh); put(f'upperarm02.{s}', U, sh, sh)
        put(f'lowerarm01.{s}', about([0, 1, 0], turn * 0.3) @ F, el, el2); put(f'lowerarm02.{s}', about([0, 1, 0], turn * 0.7) @ F, el, el2)
        for n in names:
            if n == f'wrist.{s}' or (n.startswith('metacarpal') and n.endswith(s)): put(n, H, wr, wr2)
        for d in range(1, 6):
            r, a2 = H, None
            for q in range(1, 4):
                n = f'finger{d}-{q}.{s}'; a = J(n); at = r @ a + (T[f'finger{d}-{q-1}.{s}'] if q > 1 else T[f'wrist.{s}'])
                bend = ([0.16, 0.3, 0.26], [0.1, 0.14, 0.2])[d == 1][q - 1] * curl * (1 + 0.13 * (d - 2) if d > 1 else 1)
                axis = np.array([0, 0, 1.0]) if d > 1 else unit(np.array([0.5 * i, 0, 1.0]))
                r = about(axis, -i * bend) @ r; put(n, r, a, at)
        hip, kn, an = J(f'upperleg01.{s}'), J(f'lowerleg01.{s}'), J(f'foot.{s}'); toe = J(f'toe2-1.{s}')
        L1 = between(kn - hip, down); L2 = between(an - kn, down); kn2 = hip + down * np.linalg.norm(kn - hip); an2 = kn2 + down * np.linalg.norm(an - kn)
        for q in (1, 2): put(f'upperleg0{q}.{s}', L1, hip, hip); put(f'lowerleg0{q}.{s}', L2, kn, kn2)
        yaw = about([0, 1, 0], i * feet - math.atan2((toe - an)[0], (toe - an)[2]))
        for n in names:
            if n == f'foot.{s}' or (n.startswith('toe') and n.endswith(s)): put(n, yaw, an, an2)
        joints[s] = dict(sh=sh, el=el2, wr=wr2, hip=hip, kn=kn2, an=an2, kn3=R[f'finger3-1.{s}'] @ J(f'finger3-1.{s}') + T[f'finger3-1.{s}'])
    w = pulls(); A = np.stack([R[n] for n in names]); C = np.stack([T[n] for n in names])
    out = np.einsum('vb,bij,vj->vi', w, A, co) + w @ C
    joints.update(neck=J('neck01'), head=J('head'), eyeL=J('eye.L'), eyeR=J('eye.R'), jaw=J('jaw'))
    # The middle of shoulders and hips stands over the origin.
    low = out[:SKIN, 1].min(); mid = (joints['L']['sh'][2] + joints['L']['hip'][2]) / 2; shift = np.array([0, -low, -mid])
    move = lambda p: (p + shift) * scale
    fix = lambda v: {k: fix(q) for k, q in v.items()} if isinstance(v, dict) else move(v)
    return move(out), fix(joints)

def frame(j):
    a, b = j['L'], j['R']; r = lambda x: round(float(x), 4); sh = (a['sh'] - b['sh'])[0] / 2; hip = (a['hip'] - b['hip'])[0] / 2; hy = a['hip'][1]
    return dict(hipX=r(hip), hipY=r(hy), thigh=r(hy - a['kn'][1]), shin=r(a['kn'][1] - ANKLE), ankle=ANKLE, spineY=r(hy + 0.13), chestY=r(hy + 0.27), shX=r(sh), shY=r(a['sh'][1]), upper=r(a['sh'][1] - a['el'][1]), fore=r(a['el'][1] - a['wr'][1]), neckY=r(j['neck'][1]), headY=r(j['head'][1]), faceY=r(j['eyeL'][1] - 0.02))

def limbs(co, f):
    """Weights for the body's points (metres, posed) on the bones above the neck and below, without the face."""
    w = pulls(); n = NAMES(); out = np.zeros((len(w), len(BONES))); y = co[:, 1]
    def sum_(*starts): return w[:, [i for i, x in enumerate(n) if x.startswith(starts)]].sum(1)
    trunk = sum_('root', 'pelvis', 'spine', 'breast', 'clavicle', 'shoulder01'); hip = 1 - ramp(f['spineY'] - 0.09, f['spineY'] + 0.05, y); chest = ramp(f['chestY'] - 0.07, f['chestY'] + 0.07, y)
    out[:, B['hips']] = trunk * hip; out[:, B['spine']] = trunk * np.clip(1 - hip - chest, 0, 1); out[:, B['chest']] = trunk * chest
    for s in 'LR':
        k = lambda *x: w[:, [i for i, q in enumerate(n) if q.endswith('.' + s) and q.startswith(x)]].sum(1)
        out[:, B['upper' + s]] += k('upperarm'); out[:, B['fore' + s]] += k('lowerarm')
        four = k('finger2', 'finger3', 'finger4', 'finger5'); tip = ramp(0.0, 0.05, f['shY'] - f['upper'] - f['fore'] - 0.06 - y)
        out[:, B['hand' + s]] += k('wrist', 'metacarpal', 'finger1') + four * (1 - tip); out[:, B['fingers' + s]] += four * tip
        out[:, B['thigh' + s]] += k('upperleg'); out[:, B['shin' + s]] += k('lowerleg'); out[:, B['foot' + s]] += k('foot', 'toe')
    neck = sum_('neck01', 'neck02') + 0.5 * sum_('neck03'); out[:, B['neck']] += neck; out[:, B['head']] += np.clip(1 - out.sum(1), 0, 1)
    return out / out.sum(1, keepdims=True)

def face(co, w, j, f, scale):
    """Gives part of the head's hold on each point to the small bones, as much as the source's own expressions move it."""
    out = w.copy(); e = lambda name: (lambda i, d: (lambda a: (a.__setitem__(i, d * scale), a)[1])(np.zeros((len(co), 3))))(*mh.target('expression/units/caucasian/' + name))
    eye = (j['eyeL'] + j['eyeR']) / 2; f = dict(f); r = lambda x: round(float(x), 4)
    def take(b, k): k = np.clip(k, 0, 1) * out[:, B['head']]; out[:, B[b]] += k; out[:, B['head']] -= k
    # Jaw: a turn about a pivot near the ears that opens the mouth like the source does.
    pivot = np.array([0, eye[1] - 0.03, 0.01]); d = e('mouth-open'); arm = co - pivot; way = np.stack([0 * arm[:, 0], -arm[:, 2], arm[:, 1]], 1); full = (way * d).sum(1) / np.maximum((way ** 2).sum(1), 1e-6)
    top = np.quantile(full[:SKIN][full[:SKIN] > 0.02], 0.9) if (full > 0.02).any() else 1; jaw = ramp(0.06, 0.95, full / top); take('jaw', jaw)
    # Lids: a turn about the line through both eyes.
    lid = np.zeros(len(co))
    for s in ('left', 'right'):
        d = e(f'eye-{s}-closure'); a = co - eye; ang = 0.95
        go = np.stack([a[:, 0], a[:, 1] * math.cos(ang) - a[:, 2] * math.sin(ang), a[:, 1] * math.sin(ang) + a[:, 2] * math.cos(ang)], 1) - a
        lid += np.clip((go * d).sum(1) / np.maximum((go ** 2).sum(1), 1e-7), -0.4, 1) * (np.linalg.norm(d, axis=1) > 2e-5)
    out_l = np.clip(lid, 0, 1); take('lids', out_l)
    mouth = co[:SKIN]; lip = e('mouth-corner-puller')
    for s, side, i in (('left', 'L', 1), ('right', 'R', -1)):
        d = e(f'eyebrows-{s}-up') + 0.5 * e(f'eyebrows-{s}-down') * -1; k = np.clip(d[:, 1], 0, None); take('brow' + side, (k / k.max()) ** 0.8 * (co[:, 1] > eye[1] + 0.008))
        k = np.clip(lip @ unit(np.array([i * 0.35, 0.9, -0.2])), 0, None) * ramp(-0.004, 0.012, i * co[:, 0]); take('corner' + side, k / k.max())
    at = int(np.argmax(np.linalg.norm(lip[:SKIN], axis=1) * (co[:SKIN, 0] > 0))); brow = int(np.argmax(e('eyebrows-left-up')[:SKIN, 1]))
    f['face'] = dict(eyeX=r(j['eyeL'][0]), eyeY=r(eye[1]), eyeZ=r(eye[2]), mouthY=r(co[at, 1]), mouthZ=r(co[at, 2]), browY=r(co[brow, 1]))
    return out, f

def spread(src, w, at, k=8):
    """Weights (or anything) for new points from the nearest old ones."""
    d, i = cKDTree(src).query(at, k); u = 1 / (d ** 2 + 1e-7); return (w[i] * (u / u.sum(1, keepdims=True))[..., None]).sum(1)
def four(w):
    i = np.argsort(-w, 1)[:, :4]; v = np.take_along_axis(w, i, 1); v = v / v.sum(1, keepdims=True); i = np.where(v > 1e-4, i, 0); return i.astype(np.uint8), v

class Glb:
    """Writes shapes the way src/three/gfx.ts reads them. Points on bones go by the order of BONES."""
    def __init__(self): self.nodes, self.mats, self.meshes, self.acc, self.views, self.bin, self.tris = [], [], {}, [], [], bytearray(), {}
    def _put(self, a, kind, comp, norm=False):
        while len(self.bin) % 4: self.bin.append(0)
        raw = np.ascontiguousarray(a).tobytes(); self.views.append(dict(buffer=0, byteOffset=len(self.bin), byteLength=len(raw))); self.bin += raw
        x = dict(bufferView=len(self.views) - 1, componentType=comp, count=len(a), type=kind)
        if norm: x['normalized'] = True
        self.acc.append(x); return len(self.acc) - 1
    def add(self, node, mat, pos, nor, uv, tris, w=None, col=None):
        """A piece of a node. `uv` has v upward, as in Blender."""
        if not len(tris): return
        used, inv = np.unique(np.asarray(tris).ravel(), return_inverse=True); tris = inv.reshape(-1, 3); pick = lambda a: None if a is None else np.asarray(a)[used]
        pos, nor, uv, w, col = map(pick, (pos, nor, uv, w, col)); n = len(pos); near = lambda a, top, kind: np.round(np.clip(a, -1, 1) * top).astype(kind)
        at = dict(POSITION=self._put(np.asarray(pos, '<f4'), 'VEC3', 5126), NORMAL=self._put(near(unit(np.asarray(nor, float)), 32767, '<i2'), 'VEC3', 5122, True))
        t = np.asarray(uv, float).copy(); t[:, 1] = 1 - t[:, 1]
        at['TEXCOORD_0'] = self._put(near(t, 65535, '<u2'), 'VEC2', 5123, True) if t.min() >= 0 and t.max() <= 1 else self._put(np.asarray(t, '<f4'), 'VEC2', 5126)
        if col is None: col = np.ones((n, 3))
        # Vertex colour may go above one, up to two: halved here and doubled again when read.
        at['COLOR_0'] = self._put(np.concatenate([np.clip(np.asarray(col) * 127.5, 0, 255), np.full((n, 1), 255)], 1).round().astype('u1'), 'VEC4', 5121, True)
        if w is not None: i, v = four(np.asarray(w)); at['JOINTS_0'] = self._put(i, 'VEC4', 5121); at['WEIGHTS_0'] = self._put(near(v, 65535, '<u2'), 'VEC4', 5123, True)
        idx = self._put(tris.astype('<u2' if n < 65536 else '<u4').ravel(), 'SCALAR', 5123 if n < 65536 else 5125)
        if mat not in self.mats: self.mats.append(mat)
        self.meshes.setdefault(node, []).append(dict(attributes=at, indices=idx, material=self.mats.index(mat))); self.tris[node] = self.tris.get(node, 0) + len(tris)
    def save(self, path):
        nodes = [dict(name=b) for b in BONES]; meshes = []
        for n, prims in self.meshes.items(): nodes.append(dict(name=n, mesh=len(meshes), skin=0)); meshes.append(dict(primitives=prims))
        g = dict(asset=dict(version='2.0'), scene=0, scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes, meshes=meshes, materials=[dict(name=m) for m in self.mats], skins=[dict(joints=list(range(len(BONES))))], accessors=self.acc, bufferViews=self.views, buffers=[dict(byteLength=len(self.bin))])
        for a in g['accessors']:
            if a['type'] == 'VEC3' and a['componentType'] == 5126: b = self.views[a['bufferView']]; q = np.frombuffer(bytes(self.bin[b['byteOffset']:b['byteOffset'] + b['byteLength']]), '<f4').reshape(-1, 3); a['min'], a['max'] = q.min(0).tolist(), q.max(0).tolist()
        j = json.dumps(g, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); b = bytes(self.bin) + b'\0' * (-len(self.bin) % 4)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, 'wb') as f: f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(b)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(b), b'BIN\0') + b)
        print(os.path.basename(path), round(os.path.getsize(path) / 1e6, 1), 'MB', len(meshes), 'nodes', sum(self.tris.values()), 'triangles')
