"""Reads the CC0 MakeHuman data (base body, shape targets, hair, eyes) that people.py builds from.

The data is not in the repository. It is the npm package `ara3d-data` 
(CC0, see its assets/LICENSE.txt); say where its `assets` folder is with PEOPLE_DATA=<folder>.
A pack is gzip over "MHP1", the length of a JSON header, the header, and plain little-endian arrays.
"""
import gzip, json, os, struct
import numpy as np

DATA = os.environ.get('PEOPLE_DATA', '')

def pack(path):
    b = gzip.decompress(open(os.path.join(DATA, path + '.pack'), 'rb').read()); assert b[:4] == b'MHP1'
    n = struct.unpack('<I', b[4:8])[0]; head = json.loads(b[8:8 + n].decode()); at = 8 + n; out = {}
    kind = {'Uint8Array': 'u1', 'Int8Array': 'i1', 'Uint16Array': '<u2', 'Int16Array': '<i2', 'Uint32Array': '<u4', 'Int32Array': '<i4', 'Float32Array': '<f4'}
    for a in head['arrays']: out[a['name']] = np.frombuffer(b, kind[a['type']], a['length'], at + a['offset'])
    return head['meta'], out

_base = _targets = None
def base():
    """The body in its own pose and measure (decimetres, y up, facing +z), with its faces and bones."""
    global _base
    if _base is None:
        m, a = pack('base'); f = a['faceVerts'].reshape(-1, 4).astype(int); t = a['faceUVs'].reshape(-1, 4).astype(int)
        _base = dict(meta=m, co=a['positions'].reshape(-1, 3).astype(float), faces=f, tex=t, uv=a['uvs'].reshape(-1, 2).astype(float), off=a['wOff'], bone=a['wBone'], val=a['wVal'], regions=a['regions'])
    return _base
def target(name):
    """(points, how far each moves) of one shape."""
    global _targets
    if _targets is None: _targets = pack('targets')
    m, a = _targets; at, n, s = m['targets'][name]; i = np.cumsum(a['idx'][at:at + n].astype(np.int64))
    d = np.stack([(a[k + 'lo'][at:at + n].astype(np.uint16) | (a[k + 'hi'][at:at + n].astype(np.uint16) << 8)).astype(np.int64).cumsum().astype(np.uint16).astype(np.int16) for k in 'xyz'], 1)
    return i, d * s
def names(): target('neck/neck-double-incr'); return list(_targets[0]['targets'])
def body(female=0.0, age=0.0, muscle=0.5, weight=0.5, height=0.5, ideal=0.6, race=(1, 0, 0), cup=0.45, **more):
    """Mixes the shapes the way the program they come from does. age 0 is young and 1 old; weight, muscle and height have their middle at 0.5; race is caucasian, african, asian."""
    co = base()['co'].copy()
    def add(n, w):
        if w > 1e-4: i, d = target(n); co[i] += d * w
    sex = [('male', 1 - female), ('female', female)]; ages = [('young', 1 - age), ('old', age)]
    three = lambda x, n: [(f'min{n}', max(0, 1 - 2 * x)), (f'average{n}', 1 - abs(2 * x - 1)), (f'max{n}', max(0, 2 * x - 1))]
    for s, a in sex:
        for g, b in ages:
            for r, c in zip(('caucasian', 'african', 'asian'), race): add(f'macrodetails/{r}-{s}-{g}', a * b * c)
            for m, c in three(muscle, 'muscle'):
                for w, d in three(weight, 'weight'):
                    k = a * b * c * d
                    add(f'macrodetails/universal-{s}-{g}-{m}-{w}', k)
                    add(f'macrodetails/height/{s}-{g}-{m}-{w}-{"max" if height > 0.5 else "min"}height', k * abs(2 * height - 1))
                    add(f'macrodetails/proportions/{s}-{g}-{m}-{w}-{"ideal" if ideal > 0.5 else "uncommon"}proportions', k * abs(2 * ideal - 1))
                    if s == 'female': add(f'breast/female-{g}-{m}-{w}-{"max" if cup > 0.5 else "min"}cup-averagefirmness', k * abs(2 * cup - 1)) if f'breast/female-{g}-{m}-{w}-mincup-averagefirmness' in _targets[0]['targets'] else None
    for n, w in more.get('shape', {}).items():
        # "nose/nose-hump": above nothing is more, below is less; sides go together.
        group, _, t = n.partition('/')
        for s in (('l-', 'r-') if group in ('eyes', 'cheek', 'ears', 'armslegs') and not t.startswith(('upperlegs', 'lowerlegs')) else ('',)):
            for up, down in (('incr', 'decr'), ('up', 'down'), ('forward', 'backward'), ('out', 'in'), ('convex', 'concave'), ('uncompress', 'compress')):
                q = f'{group}/{s}{t}-{up if w > 0 else down}'
                if q in _targets[0]['targets']: add(q, abs(w)); break
            else:
                assert f'{group}/{s}{t}' in _targets[0]['targets'], n; add(f'{group}/{s}{t}', abs(w))
    return co
def joint(co, name): return co[base()['meta']['joints'][name]].mean(0)
def proxy(path):
    """Hair, eyes and lashes: where they are on any body, and their faces."""
    m, a = pack('proxies/' + path); r = a['refs'].reshape(-1, 3).astype(int); w = a['weights'].reshape(-1, 3); o = a['offsets'].reshape(-1, 3)
    def on(co):
        s = np.array([abs(co[int(i), k] - co[int(j), k]) / d for k, (i, j, d) in enumerate(m['scale'])]) if m.get('scale') else np.ones(3)
        return (co[r] * w[..., None]).sum(1) + o * s
    size = a['faceSizes']; at = 0; faces, tex = [], []
    for n in size:
        n = int(n); f = a['faceVerts'][at:at + n]; t = a['faceUVs'][at:at + n]; at += n
        if n == 4 and f[3] == f[0]: f, t = f[:3], t[:3]
        faces.append([int(x) for x in f]); tex.append([int(x) for x in t])
    return dict(on=on, faces=faces, tex=tex, uv=a['uvs'].reshape(-1, 2), meta=m)
