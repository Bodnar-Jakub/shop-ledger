"""Things of the street, the yard and the market: python tools/gfx/street.py [node,node...]   (with names: only those, for a quick look)"""
import sys, os, colorsys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import kit

R = random.Random(11)
PI = math.pi
QUEUE = []
SHOPS = []       # every node made
only = set(sys.argv[1].split(',')) if len(sys.argv) > 1 else None
low = {}
N = ''
def u(a, b): return R.uniform(a, b)
def at_(name): return f'{N}/{name}'

def node(*names, light=0.3):
    """Marks a function that makes one node. Its parts are joined and get a lighter copy."""
    def deco(fn):
        for i, name in enumerate(names):
            if only and name not in only: continue
            QUEUE.append((name, fn, i, light))
        return fn
    return deco
def go(name, fn, i, light):
    global N, R
    N = name; R = random.Random(name); before = set(bpy.data.objects)
    fn(i) if fn.__code__.co_argcount else fn()
    made = [o for o in bpy.data.objects if o not in before and o.type == 'MESH']
    clear = [o for o in made if o.data.materials and o.data.materials[0].name.startswith('glass')]; rest = [o for o in made if o not in clear]
    for o in made:
        if not o.data.uv_layers: uv_box(o)
        o.data.uv_layers[0].name = 'UVMap'; kit._color(o); bake_place(o)
    all_ = []
    if rest: o = join(name, rest) if len(rest) > 1 else rest[0]; o.name = name; all_.append(o); ao([o], 0.22, 28, 0.9)
    if clear: g = join(name + '/glass', clear) if len(clear) > 1 else clear[0]; g.name = name + '/glass'; all_.append(g)
    n = sum(triangles_of(o) for o in all_)
    for o in all_: rough(o, light)
    print(f'{name}: {n} triangles', flush=True); SHOPS.append(name)
def triangles_of(o): return sum(len(p.vertices) - 2 for p in o.data.polygons)

start()

# ---- small makers ----
def tone(o, lo=0.75, hi=1.2, warm=0.05):
    k = u(lo, hi); return tint(o, (k * (1 + u(-warm, warm)), k, k * (1 - u(-warm, warm))))
def grime(o, height=0.3, dark=0.45):
    """Darker towards the ground. For things whose own upright is the world's."""
    m = o.matrix_world; 
    def f(p):
        y = (m @ V(p)).z; k = 1 - dark * max(0, 1 - y / height) ** 1.5; return (k, k * 0.98, k * 0.95)
    return tint(o, f)
def plank(size, at, rot=(0, 0, 0), mat='oak', b=0.006, warp=0.004, cuts=3, lo=0.8, hi=1.35, name='plank'):
    o = slab(at_(name), size, at, rot, mat, bevel=b, cuts=cuts, segments=1, warp=warp, seed=R.randrange(99)); uv_box(o); wear(o, 0.45, 0.4, R.randrange(50)); return tone(o, lo, hi)
def nail(p, r=0.007, axis=2, mat='iron'):
    s = [r, r, r]; s[axis] = r * 0.5; o = ball(at_('nail'), s, p, mat=mat, detail=1); return tint(o, (2.2, 2, 1.9))
def pole(p0, p1, r0, r1=None, mat='oak', bend=0.02, around=12, lo=0.8, hi=1.3, name='pole', n=5):
    r1 = r1 or r0; pts, rs = [], []
    for i in range(n): t = i / (n - 1); w = math.sin(PI * t) * bend; pts.append([p0[k] + (p1[k] - p0[k]) * t + u(-1, 1) * w for k in range(3)]); rs.append((r0 + (r1 - r0) * t) * u(0.95, 1.05))
    o = tube(at_(name), pts, rs, mat=mat, around=around, steps=3); uv_run(o, p0, p1); return tone(o, lo, hi)
def uv_run(o, p0, p1):
    """Grain along a line, the surface wrapped round it."""
    a, b = V(p0), V(p1); d = (b - a).normalized(); s = d.orthogonal().normalized(); q = d.cross(s); me = o.data; uv = me.uv_layers.get('UVMap') or me.uv_layers.new(name='UVMap'); m = metres(me.materials[0].name); mw = o.matrix_world
    rr = max(0.005, sum(((mw @ v.co - a) - d * (mw @ v.co - a).dot(d)).length for v in me.vertices) / len(me.vertices)); n = max(0.25, 2 * PI * rr / m); sh = u(0, 1)
    for f in me.polygons:
        us = []
        for l in f.loop_indices: p = mw @ me.vertices[me.loops[l].vertex_index].co - a; us.append((l, math.atan2(p.dot(q), p.dot(s)) / (2 * PI), p.dot(d) / m))
        top = max(x for _, x, _ in us)
        for l, x, y in us: uv.data[l].uv = ((x + 1 if top - x > 0.5 else x) * n + sh, y + sh)
def rope(pts, r=0.008, dark=0.55, around=8, steps=6, name='rope'):
    o = tube(at_(name), pts, r, mat='straw', around=around, steps=steps); uv_box(o); return tint(o, (dark * 1.05, dark, dark * 1.1))
def lashing(p, r, axis='y', turns=4, t=0.007, tilt=0.12):
    """Rope wound round a post."""
    pts = []
    for i in range(turns * 10 + 1): a = i / 10 * 2 * PI; k = (i / 10 - turns / 2) * t * 1.9; c, s = math.cos(a) * (r + t * 0.8), math.sin(a) * (r + t * 0.8); pts.append({'y': (p[0] + c, p[1] + k + c * tilt, p[2] + s), 'x': (p[0] + k + c * tilt, p[1] + c, p[2] + s), 'z': (p[0] + c, p[1] + s, p[2] + k + c * tilt)}[axis])
    return rope(pts, t, u(0.5, 0.75), 6, 2)
def bar(pts, r=0.008, mat='iron', around=8, bright=2.0, steps=5, name='bar'):
    o = tube(at_(name), pts, r, mat=mat, around=around, steps=steps); uv_box(o); return tint(o, (bright,) * 3)
def strap(size, at, rot=(0, 0, 0), mat='iron', bright=1.9):
    o = slab(at_('strap'), size, at, rot, mat, bevel=0.0025, cuts=2, segments=1); uv_box(o); wear(o, 0.5, 0.4, R.randrange(50)); return tint(o, (bright, bright * 0.95, bright * 0.92))
def hoop(r, h, at, rot=(0, 0, 0), t=0.004, mat='iron', bright=1.9, around=40, squash=1.0):
    o = lathe(at_('hoop'), [(r, -h / 2), (r + t, -h / 2 + t * 0.5), (r + t, h / 2 - t * 0.5), (r, h / 2)], at, rot, mat, around, caps=False); return tint(o, (bright,) * 3)
def grid(name, cols, rows, fn, mat, uvm=None, smooth=True, thick=0.0, wrap=False):
    """A sheet through fn(u, v) for u and v from 0 to 1, laid in metres by `uvm` = (wide, long)."""
    vs = [fn(c / cols, r / rows) for r in range(rows + 1) for c in range(cols + (0 if wrap else 1))]; w = cols if wrap else cols + 1; fs = []
    for r in range(rows):
        for c in range(cols): a, b = r * w + c, r * w + (c + 1) % w; fs.append((a, b, b + w, a + w))
    o = from_mesh(at_(name), vs, fs, mat, smooth=False); me = o.data; uv = me.uv_layers.new(name='UVMap'); m = metres(mat); wide, long = uvm or (1, 1)
    for f in me.polygons:
        r, c = divmod(f.index, cols)
        for l, (dc, dr) in zip(f.loop_indices, ((0, 0), (1, 0), (1, 1), (0, 1))): uv.data[l].uv = ((c + dc) / cols * wide / m, (r + dr) / rows * long / m)
    if smooth: shade(o, 70)
    o['cols'] = cols
    if thick: modify(o, 'SOLIDIFY', thickness=thick, offset=0)
    return shade(o, 70)
def paint(o, fn):
    """fn(middle of a face, its number) -> colour that multiplies."""
    me = o.data; k = np.ones((len(me.loops), 3), np.float32)
    for f in me.polygons:
        c = f.center; q = fn((c.x, c.z, -c.y), f.index)
        for l in f.loop_indices: k[l] = q
    kit._mul(o, k); return o
def stained(o, amount=0.35, scale=2.5, seed=0):
    off = Vector((seed * 3.1, 1, 7))
    def f(p): k = 1 - amount * max(0, mnoise.fractal(V(p) * scale + off, 1, 2, 4)) - 0.05 * mnoise.noise(V(p) * 30); return (k, k * 0.97, k * 0.92)
    return tint(o, f)
def mean(mat): return json.load(open(os.path.join(MATS, mat.split(' ')[0] + '.json')))['mean']
def as_(mat, hex_): c, m = linear(hex_), mean(mat); return tuple(c[i] / m[i] for i in range(3))

def disc(p, r, mat='oak', rot=(0, 0, 0), name='disc', y=0.004): return lathe(at_(name), [(r, 0), (r, y)], p, rot, mat, 24)
def log(p, long, r, axis='z', pale='#a88a5c', name='log', split=0, turn=0.0):
    """Firewood lying along an axis: round, or split into halves and quarters with pale faces."""
    n = 14; sec = []; arc = 2 * PI if not split else 2 * PI / split
    if split: sec = [(0.0, 0.0)] + [(math.cos(a) * r, math.sin(a) * r) for a in (arc * i / 8 for i in range(9))]; mid = (r * 0.42, r * 0.42 if split == 4 else r * 0.4); sec = [(x - (mid[0] if split == 4 else 0), y - mid[1]) for x, y in sec]
    else: sec = [(math.cos(2 * PI * i / n) * r, math.sin(2 * PI * i / n) * r) for i in range(n)]
    c, s = math.cos(turn), math.sin(turn); sec = [(x * c - y * s, x * s + y * c) for x, y in sec]; steps = 5; m = len(sec); sd = R.randrange(100); vs = []
    for j in range(steps + 1):
        t = (j / steps - 0.5) * long
        for i, (x, y) in enumerate(sec):
            k = 1 + 0.16 * mnoise.noise(Vector((x * 22, y * 22, t * 6 + sd))); a, b = x * k, y * k + 0.012 * math.sin(t * 5 + sd)
            vs.append((p[0] + a, p[1] + b, p[2] + t) if axis == 'z' else (p[0] + t, p[1] + b, p[2] + a) if axis == 'x' else (p[0] + a, p[1] + t, p[2] + b))
    side = [(j * m + i, j * m + (i + 1) % m, (j + 1) * m + (i + 1) % m, (j + 1) * m + i) for j in range(steps) for i in range(m)]
    cut = lambda f: split and (f % m in (0, m - 1)); flip = axis != 'z'
    def make(fs, mat, nm): o = from_mesh(at_(nm), vs, [tuple(reversed(f)) if flip else f for f in fs], mat); bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS'); bm.to_mesh(o.data); bm.free(); return shade(o, 45)
    bark = make([f for i, f in enumerate(side) if not cut(i)], 'bark', name); uv_box(bark); tone(bark, 0.9, 1.7, 0.1)
    raw = [f for i, f in enumerate(side) if cut(i)] + [tuple(reversed(range(m))), tuple(range(steps * m, steps * m + m))]
    pale_ = make(raw, 'wood', name + 'cut'); uv_box(pale_); k = u(0.55, 1.05); q = as_('wood', pale); tint(pale_, tuple(x * k for x in q)); return bark

def straws(n, fn, long=0.22, r=0.0028, pal=('#c9a95a', '#b3944a', '#8f7434', '#d8bd74')):
    """Loose straw: fn(i) -> (x, y, z, way, rise)."""
    vs, fs, ks = [], [], []
    for i in range(n):
        x, y, z, a, e = fn(i); L = long * u(0.5, 1.2); d = (math.cos(a) * math.cos(e), math.sin(e), math.sin(a) * math.cos(e)); s = (-math.sin(a), 0, math.cos(a)); up = (0, 1, 0); b0 = len(vs); bend = u(-0.06, 0.06) * L / 0.2
        for j in range(3):
            t = j / 2; c = [q + d[k] * L * t + s[k] * bend * math.sin(PI * t) - up[k] * 0.02 * t * t for k, q in enumerate((x, y, z))]
            for h in range(3): w = h * 2 * PI / 3; vs.append([c[k] + (s[k] * math.cos(w) + up[k] * math.sin(w)) * r for k in range(3)])
        for j in range(2):
            for h in range(3): fs.append((b0 + j * 3 + h, b0 + j * 3 + (h + 1) % 3, b0 + (j + 1) * 3 + (h + 1) % 3, b0 + (j + 1) * 3 + h)); ks.append(linear(R.choice(pal)) if h == 0 else ks[-1])
    o = from_mesh(at_('straws'), vs, fs, 'plain', smooth=False); bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free(); shade(o, 130); m = mean('plain')
    return paint(o, lambda c, i: tuple(ks[i][k] / m[k] for k in range(3)))
def hay(size, at, n=350, seed=0):
    """A heap of loose hay, `size` half its width, its height and half its depth."""
    def fn(a, v):
        w = a * 2 * PI; k = math.cos(v * PI / 2) ** 0.7 * (1 + 0.16 * mnoise.noise(Vector((math.cos(w) * 1.5, math.sin(w) * 1.5, seed)))); 
        return (at[0] + math.cos(w) * size[0] * k, at[1] + math.sin(v * PI / 2) * size[1] * (1 + 0.12 * mnoise.noise(Vector((math.cos(w) * 2, v * 2, seed + 5)))), at[2] + -math.sin(w) * size[2] * k)
    o = grid('hay', 36, 12, fn, 'straw', (2.4 * size[0] * 2.6, size[1] * 2.4), wrap=True); jitter(o, 0.035, 9, seed); shade(o, 80); tint(o, (0.62, 0.58, 0.5))
    def st(i): a, v = u(0, 2 * PI), u(0, 0.97); x, y, z = fn(a / 2 / PI, v); return (x - u(0, .06) * math.cos(a), y - 0.01, z + u(0, .06) * math.sin(a), u(0, 2 * PI), u(-0.5, 0.35))
    straws(n, st)
def strewn(rx, rz, n, y=0.004): return straws(n, lambda i: (R.gauss(0, rx / 2), y + u(0, 0.006), R.gauss(0, rz / 2), u(0, 2 * PI), 0), 0.17, 0.0022)

LIN = ['#8c7a58', '#7c6a4a', '#9a8a68', '#6f6046', '#857457']
def sack(at, high=0.5, r=0.18, seed=0, color=None, lean=0.0, turn=0.0, tied=True):
    c = color or R.choice(LIN); prof = [(0.02, 0), (0.72, 0.0), (0.95, 0.05), (1.04, 0.18), (1.03, 0.36), (0.93, 0.52), (0.74, 0.66), (0.48, 0.76), (0.27, 0.815), (0.2, 0.84), (0.27, 0.87), (0.42, 0.92), (0.5, 0.97), (0.44, 1.0), (0.3, 0.97), (0.1, 0.9)]
    def fn(a, v):
        i = v * (len(prof) - 1); j = min(int(i), len(prof) - 2); t = i - j; rr, y = prof[j][0] + (prof[j + 1][0] - prof[j][0]) * t, prof[j][1] + (prof[j + 1][1] - prof[j][1]) * t
        w = a * 2 * PI; neck = max(0, min(1, (y - 0.45) / 0.35)); fold = 1 + (0.05 + 0.17 * neck) * math.sin(w * 9 + seed + 2 * mnoise.noise(Vector((w, y * 3, seed)))) * neck + 0.09 * mnoise.noise(Vector((math.cos(w) * 1.6, math.sin(w) * 1.6, y * 3 + seed)))
        x, z = math.cos(w) * rr * r * fold, -math.sin(w) * rr * r * fold * 0.9; yy = y * high; x += lean * yy * 1.2 * (yy / high)
        return (at[0] + x * math.cos(turn) + z * math.sin(turn), at[1] + yy, at[2] - x * math.sin(turn) + z * math.cos(turn))
    o = grid('sack', 48, 34, fn, 'linen', (2 * PI * r, high * 1.4), wrap=True); shade(o, 80); dye(o, c); stained(o, 0.4, 5, seed); grime(o, at[1] + 0.16, 0.35) if at[1] < 0.1 else None
    ny = at[1] + high * 0.842; nx = lean * high * 0.842 ** 2 * 1.2; X, Z = at[0] + nx * math.cos(turn), at[2] - nx * math.sin(turn); rr = r * 0.2
    rope([(X + math.cos(k * 0.7) * (rr + 0.006), ny + (k - 10) * 0.0012, Z + math.sin(k * 0.7) * (rr + 0.006)) for k in range(21)] + [(X + rr + 0.03, ny - 0.04, Z + 0.03), (X + rr + 0.045, ny - 0.1, Z + 0.035)], 0.005, 0.6, 6, 3)
def open_sack(at, high, r, seed, color=None):
    """Rolled down at the rim. Returns how high to fill it."""
    c = color or R.choice(LIN); prof = [(0.02, 0), (0.75, 0), (0.98, 0.07), (1.05, 0.3), (1.02, 0.6), (1.0, 0.82), (1.02, 0.95), (1.09, 1.0), (1.15, 0.96), (1.15, 0.87), (1.1, 0.83)]; inner = [(0.98, 0.94), (0.92, 0.8), (0.9, 0.7)]
    def fn(a, v, prof=prof):
        i = v * (len(prof) - 1); j = min(int(i), len(prof) - 2); t = i - j; rr, y = prof[j][0] + (prof[j + 1][0] - prof[j][0]) * t, prof[j][1] + (prof[j + 1][1] - prof[j][1]) * t; w = a * 2 * PI
        k = 1 + 0.08 * mnoise.noise(Vector((math.cos(w) * 1.7, math.sin(w) * 1.7, y * 3 + seed))) + 0.02 * math.sin(w * 11 + seed + y * 3)
        return (at[0] + math.cos(w) * rr * r * k, at[1] + (y + 0.05 * mnoise.noise(Vector((math.cos(w), math.sin(w), seed + 9))) * y) * high, at[2] - math.sin(w) * rr * r * k)
    o = grid('sack', 44, 26, fn, 'linen', (2 * PI * r, high * 1.4), wrap=True); dye(o, c); stained(o, 0.4, 5, seed); grime(o, at[1] + 0.12, 0.35)
    return at[1] + high * 0.86

def weave(at, r0, r1, h, rows, color='#8a6a3a', stakes=22, t=0.0075, handle=False, flat=1.0, name='weave'):
    """A woven basket, narrower at the foot."""
    n = stakes * 4; base = linear(color); m = mean('straw')
    for j in range(rows):
        y = (j + 0.5) / rows; rr = r0 + (r1 - r0) * y ** 0.8; vs, fs = [], []; ph = (j % 2) * PI
        for i in range(n):
            a = 2 * PI * i / n; q = rr + math.cos(a * stakes / 2 + ph) * t * 0.75
            for k in range(5): w = k * 2 * PI / 5; rad = q + math.cos(w) * t; vs.append((at[0] + math.cos(a) * rad, at[1] + y * h + math.sin(w) * h / rows * 0.62, at[2] - math.sin(a) * rad * flat))
        for i in range(n):
            for k in range(5): a, b = i * 5 + k, ((i + 1) % n) * 5 + k; fs.append((a, b, ((i + 1) % n) * 5 + (k + 1) % 5, i * 5 + (k + 1) % 5))
        o = from_mesh(at_(name), vs, fs, 'straw', smooth=False); shade(o, 80); uv_box(o); k = u(0.65, 1.1); tint(o, tuple(base[c] / m[c] * k for c in range(3)))
    for q, y, thick in ((r1 + 0.003, h, t * 1.5), (r0, 0.008, t * 1.2)):
        for s in (0, PI): o = tube(at_('rim'), [(at[0] + math.cos(a) * (q + math.cos(a * 14 + s) * thick * 0.55), at[1] + y + math.sin(a * 14 + s) * thick * 0.55, at[2] - math.sin(a) * (q + math.cos(a * 14 + s) * thick * 0.55) * flat) for a in (2 * PI * i / 64 for i in range(64))], thick * 0.8, mat='straw', around=6, closed=True, steps=1); uv_box(o); tint(o, tuple(base[c] / m[c] * 0.8 for c in range(3)))
    d = lathe(at_('floor'), [(0.001, 0.012), (r0 * 0.98, 0.012), (r0 + (r1 - r0) * 0.5, h * 0.55)], at, mat='straw', around=24, caps=False); d.scale[1] = flat; tint(d, (0.16, 0.13, 0.1)); paint_two(d)
    if handle:
        for s in (0, PI): o = tube(at_('handle'), [(at[0] + math.cos(a) * (r1 + math.cos(a * 16 + s) * 0.006), at[1] + h - 0.03 + math.sin(a) * (r1 * 1.25 + math.cos(a * 16 + s) * 0.006), at[2] + math.sin(a * 16 + s) * 0.007) for a in (PI * i / 40 for i in range(41))], 0.0085, mat='straw', around=6, steps=1); uv_box(o); tint(o, tuple(base[c] / m[c] * 0.85 for c in range(3)))
def paint_two(o): modify(o, 'SOLIDIFY', thickness=0.002, offset=0); return o

# ---- things to eat ----
def place(o, p, rot=None, s=1.0):
    o.matrix_world = Matrix.Translation(V(p)) @ turned(rot or (0, 0, 0)) @ Matrix.Scale(s, 4); return o
SEEDS = {}
def pile(maker, n, r, at, dome=0.5, size=0.036, flat=1.0, spin=True, seed_=0):
    """n things in a rounded heap of radius r."""
    base = maker(); uvs(base); out = []
    for i in range(n):
        q = math.sqrt((i + 0.5) / n); a = i * 2.39996 + seed_; x, z = math.cos(a) * q * r, math.sin(a) * q * r * flat; y = dome * r * (1 - q * q) + u(-0.3, 0.2) * size
        o = base if i == 0 else base.copy()
        if i: o.data = base.data.copy(); bpy.context.collection.objects.link(o)
        out.append((o, (at[0] + x, at[1] + y, at[2] + z)))
    for o, p in out:
        place(o, p, (u(-0.6, 0.6), u(0, 6.3), u(-0.6, 0.6)) if spin else (0, u(0, 6.3), 0), u(0.88, 1.12)); k = u(0.72, 1.12); tint(o, (k, k * u(0.9, 1.1), k))
    return [o for o, _ in out]
def uvs(o):
    if not o.data.uv_layers: uv_box(o)
    return o
def melt(name, parts): o = join(at_(name), parts) if len(parts) > 1 else parts[0]; return o
def apple(c='#8f2a1e', d='#b08a34', r=0.036):
    o = lathe(at_('apple'), [(0.001, 0.12 * r), (0.35 * r, 0.02 * r), (0.72 * r, 0.22 * r), (0.93 * r, 0.6 * r), (r, 1.05 * r), (0.93 * r, 1.42 * r), (0.72 * r, 1.7 * r), (0.45 * r, 1.8 * r), (0.2 * r, 1.72 * r), (0.001, 1.56 * r)], mat='plain wet=0.35', around=16, caps=False, smooth=180); a, b = as_('plain', c), as_('plain', d)
    tint(o, lambda p: tuple(a[k] + (b[k] - a[k]) * max(0, min(1, 0.45 + 0.9 * mnoise.noise(V(p) * 28) + (0.35 if p[1] > 1.55 * r else 0))) for k in range(3)))
    s = tube(at_('stem'), [(0, 1.6 * r, 0), (0.003, 2.15 * r, 0.002)], 0.0016, mat='plain', around=4); uv_box(s); tint(s, as_('plain', '#3a2a18')); return melt('apple', [o, s])
def root(c='#b4602a', long=0.17, r=0.021, leaf='#3f5a2a'):
    o = lathe(at_('root'), [(0.001, 0), (r * 0.18, long * 0.08), (r * 0.55, long * 0.4), (r * 0.92, long * 0.8), (r, long * 0.93), (r * 0.6, long), (0.001, long * 0.99)], mat='plain', around=10, caps=False); jitter(o, 0.004, 14, R.randrange(9)); a = as_('plain', c); tint(o, lambda p: tuple(x * (0.8 + 0.25 * math.sin(p[1] * 260)) for x in a)); parts = [o]
    for i in range(6): w = i * 1.05; l = tube(at_('leaf'), [(0, long * 0.98, 0), (math.cos(w) * 0.012, long + 0.045, math.sin(w) * 0.012), (math.cos(w) * 0.05, long + 0.09 + 0.02 * (i % 2), math.sin(w) * 0.05)], [0.002, 0.005, 0.0015], mat='plain', around=4, steps=2); uv_box(l); tint(l, as_('plain', leaf)); parts.append(l)
    o = melt('root', parts); o.data.transform(Matrix.Translation((0, 0, -long * 0.5)) ); o.data.transform(Matrix.Rotation(PI / 2, 4, 'X')); return o
def potato(c='#8c6b40'):
    o = ball(at_('potato'), (0.042, 0.03, 0.033), mat='plain', detail=2); jitter(o, 0.014, 18, R.randrange(9)); uv_box(o); a = as_('plain', c); tint(o, lambda p: tuple(x * (0.85 + 0.4 * mnoise.noise(V(p) * 60)) for x in a)); return o
def onion(c='#a8682e'):
    r = 0.034; o = lathe(at_('onion'), [(0.001, 0), (r * 0.4, 0.004), (r * 0.9, r * 0.55), (r, r * 0.95), (r * 0.8, r * 1.4), (r * 0.35, r * 1.8), (r * 0.13, r * 2.3), (0.004, r * 2.9)], mat='plain wet=0.25', around=16, caps=False); a = as_('plain', c); tint(o, lambda p: tuple(x * (0.8 + 0.3 * abs(math.sin(math.atan2(p[2], p[0]) * 7))) for x in a)); return o
def egg():
    o = lathe(at_('egg'), [(0.021 * math.sin(PI * i / 10) * (1 + 0.12 * math.cos(PI * i / 10)), 0.029 * (1 - math.cos(PI * i / 10))) for i in range(11)], mat='plain', around=12, caps=False); return tint(o, as_('plain', R.choice(['#d9c3a0', '#c9a982', '#e2d6c2'])))
def cabbage(at=(0, 0, 0), r=0.1, c='#5f7a3c', d='#a9b878'):
    parts = []
    def ribs(a, v): return 0.05 * abs(math.sin(a * 3 + v * 3)) + 0.1 * mnoise.noise(Vector((math.cos(a) * 2.4, math.sin(a) * 2.4, v * 3)))
    o = ball(at_('heart'), (r * 0.8, r * 0.74, r * 0.8), (0, r * 0.78, 0), mat='plain', detail=3); sculpt(o, lambda p: tuple(q * (1 + ribs(math.atan2(p[2], p[0]), p[1] / r)) for q in p)); uv_box(o); h = as_('plain', d); tint(o, lambda p: tuple(x * (0.62 + 0.5 * max(0, p[1] / r) + 1.6 * abs(ribs(math.atan2(p[2], p[0]), p[1] / r))) for x in h)); parts.append(o)
    for i in range(8):
        a0 = i * 2.399; big = r * (0.86 + 0.02 * i); top_ = 1.25 - 0.16 * i
        def fn(x, v, a0=a0, big=big, top_=top_, i=i):
            s = (x - 0.5) * 2; e = -1.2 + v * (1.2 + top_) * (1 - 0.18 * s * s); w = a0 + s * 1.15; curl = max(0, v - 0.72) ** 1.5 * (0.35 + 0.09 * i); k = big * (1 + curl + 0.03 * math.sin(s * 8 + i) * v * abs(s) + 0.035 * math.exp(-(s * 9) ** 2) * (1 - v * 0.6) + 0.02 * mnoise.noise(Vector((s * 3, v * 4, i))))
            return (math.cos(w) * math.cos(e) * k, r * 0.78 + math.sin(e) * k * 0.93, math.sin(w) * math.cos(e) * k)
        g = grid('leaf', 14, 9, fn, 'plain', (0.2, 0.2), thick=0.0025); q, q2 = as_('plain', c), as_('plain', d)
        def col(p, f, q=q, q2=q2): row, cc = divmod(f, 14); x = (cc + 0.5) / 14 * 2 - 1; v = (row % 9 + 0.5) / 9; vein = max(math.exp(-(x * 7) ** 2), 0.6 * math.exp(-(((v * 5 - abs(x) * 2.5) % 1 - 0.5) * 7) ** 2) * (1 - abs(x))) if f < 126 else 0.2; m = min(0.75, vein * 0.55 + 0.25 * v ** 3); z = 0.62 + 0.4 * v; return tuple((q[k] * (1 - m) + q2[k] * m) * z for k in range(3))
        paint(g, col); parts.append(g)
    o = melt('cabbage', parts); return place(o, at, (u(-0.2, 0.2), u(0, 6), u(-0.2, 0.2)))
def loaf(long=0.24, r=0.055, cuts=3):
    o = ball(at_('loaf'), (long / 2, r * 0.82, r), mat='crust', detail=4)
    def f(p):
        x, y, z = p; e = x / (long / 2); k = (1 - abs(e) ** 5 * 0.25); y = max(y, -r * 0.45) * k
        if y > 0: y -= 0.012 * sum(math.exp(-(((x + z * 0.6) - (i - (cuts - 1) / 2) * long * 0.24) / 0.007) ** 2) for i in range(cuts)); y += 0.004 * mnoise.noise(Vector((x, y, z)) * 30)
        return (x, y, z * k)
    sculpt(o, f); shade(o, 60); uv_box(o); 
    def g(p): q = sum(math.exp(-(((p[0] + p[2] * 0.6) - (i - (cuts - 1) / 2) * long * 0.24) / 0.008) ** 2) for i in range(cuts)) if p[1] > 0 else 0; k = 0.9 + 0.8 * min(1, q) + 0.4 * max(0, p[1] / r); return (k, k * (1 + 0.35 * min(1, q)), k * (1 + 0.8 * min(1, q)))
    return tint(o, g)
def round_loaf(r=0.1): o = loaf(r * 2, r, 2); return o
def wheel_of(at, r=0.13, h=0.08, wedge=False, c='#b98b3a', rot=(0, 0, 0)):
    o = lathe(at_('cheese'), [(0.001, 0), (r * 0.94, 0), (r, h * 0.12), (r * 1.01, h * 0.5), (r, h * 0.88), (r * 0.94, h), (0.001, h)], mat='wax', around=36, caps=False); jitter(o, 0.006, 9, R.randrange(9)); dye(o, c); stained(o, 0.35, 12, 3); return place(o, at, rot)
def sausage_ring(at, n=5, c='#6d2e20'):
    """Links hung over a hook."""
    parts = []
    for i in range(n):
        for s in (-1, 1): y = -0.05 - i * 0.075; p = [(s * (0.018 + 0.004 * i), y + 0.036, 0), (s * (0.03 + 0.004 * i), y, 0.006), (s * (0.02 + 0.004 * i), y - 0.036, 0)]; o = tube(at_('link'), [(at[0] + a, at[1] + b, at[2] + d) for a, b, d in p], [0.007, 0.0165, 0.007], mat='plain wet=0.4', around=9, steps=5); uv_box(o); k = u(0.7, 1.15); tint(o, tuple(x * k for x in as_('plain', c)))
    rope([(at[0] - 0.018, at[1] - 0.02, at[2]), (at[0], at[1] + 0.004, at[2]), (at[0] + 0.018, at[1] - 0.02, at[2])], 0.003, 0.7, 5)
def onion_string(at, n=9, c='#a8682e'):
    b = []
    for i in range(n):
        a = i * 2.2; o = onion(c); place(o, (at[0] + math.cos(a) * 0.026, at[1] - 0.12 - i * 0.034, at[2] + math.sin(a) * 0.026), (0.6 * math.sin(a), a, 0.6 * math.cos(a)), u(0.8, 1.05)); k = u(0.75, 1.15); tint(o, (k, k, k)); b.append(o)
    rope([at, (at[0] + 0.004, at[1] - 0.1, at[2]), (at[0], at[1] - 0.12 - n * 0.034, at[2])], 0.006, 0.7, 6)
def herbs(at, c='#4d5f33', long=0.26, flowers=None):
    q = as_('plain', c); vs = 26
    for i in range(vs):
        a = i * 2.4; s = math.sqrt((i + 0.5) / vs) * 0.075; L = long * u(0.75, 1.05); o = tube(at_('stalk'), [(at[0] + math.cos(a) * 0.006, at[1] + 0.03, at[2] + math.sin(a) * 0.006), (at[0] + math.cos(a) * 0.012, at[1] - 0.03, at[2] + math.sin(a) * 0.012), (at[0] + math.cos(a) * s, at[1] - L * 0.6, at[2] + math.sin(a) * s), (at[0] + math.cos(a) * s * 1.25, at[1] - L, at[2] + math.sin(a) * s * 1.25)], [0.002, 0.002, 0.007, 0.012 if flowers else 0.004], mat='plain', around=4, steps=2); uv_box(o); k = u(0.6, 1.3); f = as_('plain', flowers) if flowers and i % 2 else q
        tint(o, lambda p, f=f, k=k: tuple((q[j] if p[1] > at[1] - long * 0.62 else f[j]) * k for j in range(3)))
    lashing((at[0], at[1] - 0.012, at[2]), 0.012, 'y', 3, 0.004)
def fish(at, long=0.24, rot=(0, 0, 0), c='#7f8a8c'):
    r = long * 0.13; o = ball(at_('fish'), (long / 2, r, r * 0.5), mat='scales wet=0.5', detail=3)
    def f(p): x, y, z = p; t = x / (long / 2); k = (1 - max(0, t) ** 3 * 0.35) * (1 - max(0, -t) ** 1.5 * 0.55); return (x, y * k, z * k)
    sculpt(o, f); uv_box(o); a = as_('scales', c); tint(o, lambda p: tuple(x * (1.15 - 0.7 * max(0, p[1] / r)) for x in a)); t = outline(at_('tail'), [(-long * 0.46, 0), (-long * 0.62, r * 0.95), (-long * 0.57, 0), (-long * 0.62, -r * 0.95)], 0.004, mat='scales wet=0.5', bevel=0.001); uv_box(t); tint(t, tuple(x * 0.6 for x in a)); return place(melt('fish', [o, t]), at, rot)

# ---- cooper, smith ----
def staves(at, r0, r1, h, n=14, mat='oak', belly=0.0, t=0.016, bright=1.4, name='stave', bottom=0.02):
    """A bucket or tub of separate staves."""
    for i in range(n):
        a0, a1 = 2 * PI * i / n + 0.012, 2 * PI * (i + 1) / n - 0.012; vs = []; rows = 5; k = u(0.85, 1.25); out = u(-0.0015, 0.0015); hh = h + u(-0.004, 0.004)
        for j in range(rows + 1):
            y = j / rows; r = r0 + (r1 - r0) * y + belly * math.sin(PI * y) + out
            for a, q in ((a0, r), ((a0 + a1) / 2, r + 0.002), (a1, r), (a1, r - t), ((a0 + a1) / 2, r - t), (a0, r - t)): vs.append((at[0] + math.cos(a) * q, at[1] + y * hh, at[2] - math.sin(a) * q))
        fs = [(j * 6 + c, j * 6 + (c + 1) % 6, (j + 1) * 6 + (c + 1) % 6, (j + 1) * 6 + c) for j in range(rows) for c in range(6)] + [tuple(reversed(range(6))), tuple(range(rows * 6, rows * 6 + 6))]
        o = from_mesh(at_(name), vs, fs, mat, smooth=False); bevel(o, 0.002, 1, 50); uv_run(o, at, (at[0], at[1] + 1, at[2])); tint(o, (bright * k, bright * k, bright * k)); wear(o, 0.3, 0.3, i)
    b = lathe(at_('bottom'), [(r0 - t * 0.6 + (r1 - r0) * bottom / h, 0), (r0 - t * 0.6 + (r1 - r0) * bottom / h, 0.012)], (at[0], at[1] + bottom, at[2]), mat=mat, around=24); tint(b, (bright * 0.8,) * 3)
def bucket_at(at, r=0.125, h=0.25, water=True, turn=0.0, up=False):
    staves(at, r * 0.8, r, h, 13); [hoop(r * (0.8 + 0.2 * k) + 0.001, 0.02, (at[0], at[1] + h * k, at[2]), t=0.003) for k in (0.16, 0.78)]
    if water: o = lathe(at_('water'), [(r * 0.93, 0), (0.001, 0)], (at[0], at[1] + h * 0.72, at[2]), mat='plain wet=1', around=24, caps=False); tint(o, as_('plain', '#18201f'))
    c, s = math.cos(turn), math.sin(turn)
    for k in (-1, 1): strap((0.022, 0.05, 0.006), (at[0] + c * (r + 0.002) * k, at[1] + h - 0.01, at[2] + s * (r + 0.002) * k), (0, -turn + PI / 2, 0))
    e = (0.35 if not up else 1.45); pts = [(math.cos(a) * r, math.sin(a) * r * 1.05) for a in (PI * i / 12 for i in range(13))]
    bar([(at[0] + c * x - s * -math.cos(e) * y, at[1] + h + 0.012 + math.sin(e) * y, at[2] + s * x + c * -math.cos(e) * y) for x, y in pts], 0.0045, around=6)

def wheel_parts(R_, spokes=10, w=0.055):
    """A cartwheel about the x axis, its middle at 0."""
    side = (0, 0, PI / 2)
    fel = lathe(at_('felloe'), [(R_ - 0.075, -w / 2), (R_ - 0.012, -w / 2), (R_ - 0.012, w / 2), (R_ - 0.075, w / 2), (R_ - 0.075, -w / 2)], rot=side, mat='oak', around=60, caps=False); bevel(fel, 0.006, 2, 50); jitter(fel, 0.004, 7, 2); uv_box(fel); wear(fel, 0.4, 0.4, 3); tint(fel, (1.35, 1.25, 1.2))
    for i in range(spokes // 2): a = 2 * PI * i / (spokes // 2) + PI / spokes; s = strap((w * 1.02, 0.064, 0.004), (0, math.sin(a) * (R_ - 0.043), math.cos(a) * (R_ - 0.043)), (-a, 0, 0), bright=1.2)
    tyre = lathe(at_('tyre'), [(R_ - 0.013, -w / 2 - 0.002), (R_, -w / 2), (R_ + 0.001, -w / 2 + 0.004), (R_ + 0.001, w / 2 - 0.004), (R_, w / 2), (R_ - 0.013, w / 2 + 0.002)], rot=side, mat='iron polish=0.2', around=72, caps=False); tint(tyre, (1.5, 1.4, 1.3))
    for i in range(12): a = i * PI / 6 + 0.2; nail((0, math.sin(a) * R_, math.cos(a) * R_), 0.009)
    nave = lathe(at_('nave'), [(0.028, -0.115), (0.046, -0.11), (0.052, -0.07), (0.075, -0.045), (0.08, 0), (0.075, 0.045), (0.052, 0.07), (0.046, 0.11), (0.028, 0.115)], rot=side, mat='oak', around=28); wear(nave, 0.4, 0.3, 1); tint(nave, (1.3, 1.2, 1.1))
    for x in (-0.096, -0.052, 0.052, 0.096): hoop(0.0505 if abs(x) > 0.08 else 0.072, 0.014, (x, 0, 0), side, 0.004, bright=2.2)
    for x in (-1, 1): o = lathe(at_('cap'), [(0.03, 0), (0.027, 0.02), (0.012, 0.028), (0.001, 0.029)], (x * 0.114, 0, 0), (0, 0, -x * PI / 2), 'iron', 16, caps=False); tint(o, (2.2,) * 3)
    for i in range(spokes):
        a = 2 * PI * i / spokes; L0, L1 = 0.06, R_ - 0.07; d = 0.012 * (1 if i % 2 else -1); pts = [(d, math.sin(a) * r, math.cos(a) * r) for r in (L0, L0 + 0.05, (L0 + L1) / 2, L1)]
        o = tube(at_('spoke'), pts, [0.021, 0.02, 0.0155, 0.018], mat='oak', around=10, steps=3); uv_run(o, pts[0], pts[-1]); k = u(1.05, 1.5); tint(o, (k, k * 0.95, k * 0.9))

@node('wheel')
def _():
    wheel_parts(0.56, 12)
@node('wheel_old')
def _(): wheel_parts(0.46, 10, 0.05)

def chain(p0, p1, sag=0.05, r=0.012, t=0.0032):
    L = math.dist(p0, p1) * 1.04; n = max(3, int(L / (r * 2.35)))
    for i in range(n):
        s = (i + 0.5) / n; c = [p0[k] + (p1[k] - p0[k]) * s for k in range(3)]; c[1] -= math.sin(PI * s) * sag; d = [p1[k] - p0[k] for k in range(3)]; d[1] -= math.cos(PI * s) * PI * sag; m = math.hypot(*d); d = [x / m for x in d]
        a = (-d[2], 0, d[0]); q = math.hypot(*a) or 1; a = [x / q for x in a] if q > 1e-3 else [1, 0, 0]; b = [d[1] * a[2] - d[2] * a[1], d[2] * a[0] - d[0] * a[2], d[0] * a[1] - d[1] * a[0]]; e = a if i % 2 else b
        o = tube(at_('chain'), [[c[k] + d[k] * math.cos(w) * r * 1.6 + e[k] * math.sin(w) * r * 0.85 for k in range(3)] for w in (2 * PI * j / 10 for j in range(10))], t, mat='iron', around=5, closed=True, steps=1); uv_box(o); tint(o, (2.2,) * 3)

def lamp_at(p, s=1.0, lit=True):
    """A hand lantern hanging from its ring at p: iron, glass and a candle."""
    x, y, z = p; Y = y - 0.3 * s
    def q(a, b, c): return (x + a * s, Y + b * s, z + c * s)
    for prof in ([(0.001, 0), (0.078, 0), (0.082, 0.008), (0.074, 0.018), (0.062, 0.022), (0.001, 0.022)], [(0.07, 0.185), (0.086, 0.19), (0.08, 0.2), (0.05, 0.225), (0.028, 0.24), (0.026, 0.262), (0.034, 0.266), (0.02, 0.278), (0.001, 0.28)]):
        o = lathe(at_('lamp'), [(a * s, b * s) for a, b in prof], (x, Y, z), mat='iron polish=0.3', around=20, caps=False); tint(o, (2.2, 2, 1.8))
    for i in range(4): a = PI / 4 + i * PI / 2; bar([q(math.cos(a) * 0.068, 0.018, math.sin(a) * 0.068), q(math.cos(a) * 0.068, 0.19, math.sin(a) * 0.068)], 0.0042 * s, around=6, bright=2.2)
    for h in (0.07, 0.135): hoop(0.067 * s, 0.006 * s, (x, Y + h * s, z), t=0.003 * s, around=20, bright=2.1)
    bar([q(math.cos(a) * 0.024, 0.29 + math.sin(a) * 0.022, 0) for a in (2 * PI * i / 12 for i in range(13))], 0.003 * s, around=5)
    c = lathe(at_('candle'), [(0.001, 0), (0.021 * s, 0), (0.02 * s, 0.062 * s), (0.013 * s, 0.066 * s), (0.001, 0.064 * s)], (x, Y + 0.022 * s, z), mat='wax' + (' glow=0.5' if lit else ''), around=14, caps=False); dye(c, '#d8b878')
    if lit: f = lathe(at_('flame'), [(0.001, 0), (0.008 * s, 0.01 * s), (0.0095 * s, 0.02 * s), (0.005 * s, 0.04 * s), (0.001, 0.056 * s)], (x, Y + 0.09 * s, z), mat='plain glow=14', around=10, caps=False); tint(f, as_('plain', '#ffb45a'))
    g = lathe(at_('glass'), [(0.062 * s, 0.022 * s), (0.064 * s, 0.1 * s), (0.062 * s, 0.186 * s)], (x, Y, z), mat='glass', around=20, caps=False); tint(g, (1, 0.86, 0.6))

@node('lamp')
def _(): lamp_at((0, 0.3, 0))

# ---- carts ----
def cart_bed(w, long, y, h, z0=0.0, stakes=4):
    n = 6
    for i in range(n): plank((w / n - 0.006, 0.028, long + u(-0.02, 0.02)), (-w / 2 + (i + 0.5) * w / n, y, z0), b=0.004, cuts=6)
    for z in (-0.38, 0, 0.38): plank((w + 0.03, 0.05, 0.06), (0, y - 0.04, z0 + z * long), b=0.006)
    for s in (-1, 1):
        plank((0.06, 0.07, long * 1.02), (s * (w / 2 - 0.09), y - 0.09, z0), b=0.008)
        for k in range(3): plank((0.022, h / 3 - 0.012, long), (s * w / 2, y + 0.03 + (k + 0.5) * h / 3, z0), (0, 0, s * -0.05), b=0.004, cuts=6)
        for i in range(stakes): z = z0 - long / 2 + 0.06 + i * (long - 0.12) / (stakes - 1); plank((0.03, h + 0.16, 0.045), (s * (w / 2 + 0.026), y + h / 2, z), (0, 0, s * -0.05), b=0.005); [nail((s * (w / 2 + 0.043), y + 0.06 + k * h / 3, z), 0.007, 0) for k in range(3)]
        strap((0.005, 0.03, long * 0.98), (s * (w / 2 + 0.043), y + h + 0.0, z0), (0, 0, s * -0.05))
    for s in (-1, 1):
        for k in range(3): plank((w - 0.03, h / 3 - 0.012, 0.022), (0, y + 0.03 + (k + 0.5) * h / 3, z0 + s * long / 2), b=0.004)
        for x in (-0.3, 0.3): plank((0.045, h + 0.02, 0.022), (x * w, y + 0.02 + h / 2, z0 + s * (long / 2 + 0.022)), b=0.004)
def barrel_at(at, r=0.2, h=0.6, lying=False, turn=0.0):
    before = set(bpy.data.objects); staves((0, 0, 0), r * 0.82, r * 0.82, h, 18, belly=r * 0.18, t=0.022, bright=1.25)
    for y in (0.05, 0.24, 0.76, 0.95): hoop(r * 0.82 + r * 0.18 * math.sin(PI * y) + 0.0015, 0.03, (0, h * y, 0), t=0.004, bright=2)
    lid = lathe(at_('lid'), [(r * 0.8, 0), (r * 0.8, 0.014)], (0, h - 0.035, 0), mat='oak', around=30); uv_box(lid); tint(lid, (1.3, 1.2, 1.1)); wear(lid, 0, 0.5, 4)
    bung = lathe(at_('bung'), [(0.02, 0), (0.017, 0.022)], (r * 0.985, h * 0.5, 0), (0, 0, -PI / 2), 'walnut', 12)
    m = Matrix.Translation(V(at)) @ turned((PI / 2 if lying else 0, turn, 0))
    for o in set(bpy.data.objects) - before: o.matrix_world = m @ o.matrix_world

@node('cart')
def _():
    Y = 0.71; cart_bed(0.84, 1.46, Y, 0.3)
    ax = pole((-0.56, 0.56, 0), (0.56, 0.56, 0), 0.026, mat='iron', bend=0, lo=1.8, hi=2); plank((0.86, 0.09, 0.1), (0, 0.6, 0), b=0.01)
    for s in (-1, 1):
        # Shafts: ash poles that bend in round the horse and end in iron.
        pts = [(s * 0.33, Y - 0.06, -0.5), (s * 0.33, Y - 0.05, 0.3), (s * 0.34, 0.76, 0.9), (s * 0.37, 0.85, 1.5), (s * 0.36, 0.9, 2.1), (s * 0.31, 0.9, 2.6), (s * 0.26, 0.86, 2.78)]
        o = tube(at_('shaft'), pts, [0.036, 0.036, 0.034, 0.03, 0.028, 0.025, 0.018], mat='oak', around=14, steps=6); uv_run(o, pts[0], pts[-1]); wear(o, 0.2, 0.3, 4); tint(o, (1.7, 1.55, 1.4))
        bar([(s * 0.285, 0.89, 2.68), (s * 0.26, 0.862, 2.79), (s * 0.25, 0.85, 2.81)], 0.021, around=12, bright=1.8)
        for z, y in ((1.35, 0.83), (1.95, 0.89), (2.35, 0.905)): x = s * (0.365 if z > 1.9 else 0.36); bar([(x + math.cos(a) * 0.02, y + 0.04 + math.sin(a) * 0.026, z) for a in (2 * PI * i / 10 for i in range(11))], 0.005, around=6)
        chain((s * 0.36, 0.86, 1.35), (s * 0.255, 1.02, 2.62), 0.05)  # to the ring on the pony's collar
        for z in (-0.5, 0.45): strap((0.05, 0.02, 0.05), (s * 0.33, Y - 0.015, z))
        # Springless: the bed rests on the axle through iron straps.
        strap((0.05, 0.13, 0.12), (s * 0.36, 0.62, 0)); 
    # What it carries, roped down.
    barrel_at((-0.14, Y + 0.02, -0.42), 0.19, 0.56)
    for x, z, h, r, c, l in ((0.23, -0.45, 0.44, 0.15, 0, 0.1), (0.24, 0.02, 0.46, 0.16, 1, 0.0), (-0.2, 0.02, 0.44, 0.17, 2, -0.15), (0.03, 0.38, 0.42, 0.16, 3, 0.1), (-0.25, 0.42, 0.4, 0.13, 4, 0)): sack((x, Y + 0.02, z), h, r, c * 3 + 1, LIN[c], l, c)
    for z in (-0.12, 0.3): rope([(-0.45, Y + 0.3, z), (-0.36, Y + 0.44, z), (-0.1, Y + 0.5, z + 0.02), (0.2, Y + 0.49, z), (0.38, Y + 0.42, z), (0.45, Y + 0.3, z)], 0.009, 0.7); lashing((0.45, Y + 0.3, z), 0.02, 'z', 3)
    straws(60, lambda i: (u(-0.4, 0.4), Y + 0.03, u(-0.72, 0.72), u(0, 6), u(0, 0.3)), 0.2)
    # A lantern on its hook, a bucket and spare rope below.
    bar([(0.4, Y + 0.05, 0.75), (0.4, Y + 0.6, 0.76), (0.4, Y + 0.74, 0.8), (0.4, Y + 0.76, 0.88), (0.4, Y + 0.72, 0.9)], 0.008); lamp_at((0.4, Y + 0.735, 0.9), 0.85)
    bucket_at((0.0, 0.24, -0.62), 0.1, 0.2, False, up=True); rope([(0, 0.53, -0.62), (0, 0.62, -0.6)], 0.006)
    coil((-0.45, Y + 0.12, -0.25), 0.085, axis='x')
def coil(at, r=0.12, turns=5, t=0.011, axis='y'):
    pts = []
    for i in range(turns * 14): a = i / 14 * 2 * PI; k = r * (1 + 0.05 * math.sin(i * 1.3)); y = (i / 14) * t * 0.9; q = (math.cos(a) * k, y, math.sin(a) * k); pts.append((at[0] + (q[1] if axis == 'x' else q[0]) * (-1 if axis == 'x' and at[0] < 0 else 1), at[1] + (q[0] if axis == 'x' else q[1]), at[2] + q[2]))
    rope(pts, t, 0.65, 7, 1)

@node('wagon')
def _():
    """A hay wagon standing by, along x, its near side towards -z."""
    before = set(bpy.data.objects); Y = 0.62; cart_bed(0.72, 2.1, Y, 0.3, stakes=5)
    for z in (-0.68, 0.68): pole((-0.44, 0.4, z), (0.44, 0.4, z), 0.024, mat='iron', bend=0, lo=1.8, hi=2); plank((0.7, 0.1, 0.1), (0, 0.45, z), b=0.01); plank((0.62, 0.08, 0.12), (0, 0.535, z), b=0.01)
    for s in (-1, 1):
        for z in (-1.02, 1.02): pole((s * 0.38, Y + 0.05, z), (s * 0.47, Y + 0.78, z * 1.04), 0.02, 0.016, bend=0.015)
        for k in (0.5, 0.72): pole((s * (0.37 + k * 0.12), Y + k, -1.08), (s * (0.37 + k * 0.12), Y + k + 0.02, 1.08), 0.016, bend=0.02)
    pole((0, 0.42, 0.75), (0.1, 0.05, 2.0), 0.035, 0.025, bend=0.02)
    hay((0.42, 0.72, 1.06), (0, Y + 0.12, 0), 900, 3)
    m = turned((0, PI / 2, 0))
    for o in set(bpy.data.objects) - before: o.matrix_world = m @ o.matrix_world
    straws(120, lambda i: (R.gauss(0, 0.8), 0.006 + u(0, .005), R.gauss(-0.2, 0.3), u(0, 6), 0), 0.17)
@node('handcart')
def _():
    """A barrow with two long handles, tipped forward to rest."""
    Y = 0.5; n = 5
    for i in range(n): plank((0.1, 0.024, 0.95), (-0.21 + i * 0.105, Y, 0), b=0.004, cuts=5)
    for s in (-1, 1):
        pole((s * 0.27, Y - 0.02, -0.52), (s * 0.24, Y + 0.02, 1.15), 0.024, 0.017, bend=0.012, lo=1.2, hi=1.5)
        for k in range(2): plank((0.02, 0.095, 0.95), (s * 0.275, Y + 0.075 + k * 0.105, 0), b=0.004)
        for z in (-0.4, 0, 0.4): plank((0.026, 0.27, 0.036), (s * 0.297, Y + 0.09, z), b=0.004)
        pole((s * 0.23, Y, 0.42), (s * 0.24, 0.0, 0.46), 0.02, bend=0.005)
    for z in (-0.47, 0.47): [plank((0.52, 0.095, 0.02), (0, Y + 0.075 + k * 0.105, z), b=0.004) for k in range(2 if z < 0 else 1)]
    pole((-0.4, 0.46, -0.06), (0.4, 0.46, -0.06), 0.02, mat='iron', bend=0, lo=1.8, hi=2)
    pile(potato, 46, 0.2, (0, Y + 0.12, -0.2), 0.5, 0.035); [cabbage((x, Y + 0.05, z), 0.095) for x, z in ((-0.13, 0.2), (0.1, 0.18), (0.0, 0.36), (-0.17, 0.37), (0.19, 0.34))]
@node('handcart_wheels')
def _():
    for s in (-1, 1):
        before = set(bpy.data.objects); wheel_parts(0.44, 8, 0.04)
        for o in set(bpy.data.objects) - before: o.matrix_world = Matrix.Translation(V((s * 0.36, 0.45, -0.06))) @ turned((s * 0.4, 0, 0)) @ o.matrix_world

# ---- the stalls ----
CLOTHS = ['#8a6426', '#742520', '#3f3a6b', '#1f5260', '#7a4420', '#542b5c', '#23463c']
PALE = '#c9b78e'
def canopy(w, z0, z1, y0, y1, c, stripes, sag, seed, bars=(0.16, 0.92), valance=0.17, sides=True):
    """Striped canvas over two bars, sagging between them, with a scalloped edge in front (at z0)."""
    cols = stripes * 6; rows = 22; A, B = as_('cloth', c), as_('cloth', PALE); n = lambda *q: mnoise.noise(Vector(q))
    def y_at(x, v):
        base = y0 + (y1 - y0) * v; a, b = bars; k = (v - a) / (b - a)
        if 0 < k < 1: d = math.sin(PI * k) * sag * (0.75 + 0.5 * math.sin(PI * x) + 0.35 * n(x * 3, v * 2, seed))
        else: d = (a - v if k <= 0 else v - b) ** 1.5 * 0.35 * (1 + 0.4 * math.sin(x * stripes * PI + seed))
        return base - d + 0.006 * math.sin(x * stripes * 2 * PI) * math.sin(PI * max(0, min(1, k))) + 0.012 * n(x * 9, v * 5, seed + 3) - (0.02 * (abs(x - 0.5) * 2) ** 12)
    def top(x, v): return ((x - 0.5) * w, y_at(x, v), z0 + (z1 - z0) * v)
    def dyed(o, cols_): return paint(o, lambda p, i: (A if int((p[0] / w + 0.5) * stripes) % 2 == 0 else B))
    o = grid('canvas', cols, rows, top, 'cloth', (w, z1 - z0)); dyed(o, cols); o = modify(o, 'SOLIDIFY', thickness=0.006, offset=0); stained(o, 0.5, 1.7, seed); shade(o, 70)
    # Rain and soot gather where it hangs lowest.
    tint(o, lambda p: (1 - 0.25 * max(0, n(p[0] * 5, p[2] * 0.7, seed)),) * 3)
    def edge(x, v):
        q = x * stripes; s = abs(math.sin(q * PI)) ** 0.6; long = valance * (0.62 + 0.38 * s); wave = 0.02 * math.sin(q * PI * 2 + seed) * v + 0.02 * n(x * 7, seed, 1) * v
        return ((x - 0.5) * w, y_at(x, 0) + 0.002 - v * long, z0 - 0.004 + wave)
    o = grid('valance', cols, 6, edge, 'cloth', (w, valance)); f = stripes * 6
    paint(o, lambda p, i: tuple(k * (0.42 if i // f == 5 else 1) for k in ((A if int((p[0] / w + 0.5) * stripes) % 2 == 0 else B) if i // f != 5 else B))); modify(o, 'SOLIDIFY', thickness=0.005, offset=0); stained(o, 0.45, 3, seed); shade(o, 70)
    if sides:
        for s in (0, 1):
            def flap(v, k, s=s): return ((s - 0.5) * w + (0.012 * math.sin(v * 17 + seed) * k) * (1 if s else -1), y_at(s, v) - k * 0.11 * (0.75 + 0.25 * abs(math.sin(v * 5 * PI))), z0 + (z1 - z0) * v)
            o = grid('flap', 40, 4, flap, 'cloth', (z1 - z0, 0.11), thick=0.005); tint(o, tuple(k * 0.85 for k in (A if (s == 0) or stripes % 2 else B))); stained(o, 0.4, 3, seed)
    return y_at

TOPY = 0.92
@node('stall0', 'stall1', 'stall2', 'stall3', 'stall4', 'stall5', light=0.28)
def _(i):
    """A trestle table under canvas, facing -z."""
    c = CLOTHS[i]; y0, y1 = 2.18, 2.54; z0, z1 = -0.6, 0.85; F, B = -0.38, 0.75; seed = i * 3.7 + 1
    top = lambda z: y0 + (y1 - y0) * (z - z0) / (z1 - z0)
    ya = canopy(2.5, z0, z1, y0 + 0.02, y1 + 0.02, c, 10 if i % 2 else 12, 0.075, seed)
    for s in (-1, 1):
        pole((s * 1.1 + u(-.01, .01), 0, F), (s * 1.1, top(F) + 0.05, F), 0.041, 0.032, bend=0.012, around=14, lo=1, hi=1.5, n=7); pole((s * 1.1 + u(-.01, .01), 0, B), (s * 1.1, top(B) + 0.05, B), 0.041, 0.032, bend=0.014, around=14, lo=1, hi=1.5, n=7)
        pole((s * 1.12, top(F) - 0.115, F - 0.06), (s * 1.12, top(B) - 0.115, B + 0.06), 0.02, bend=0.004)
        for z in (F, B): lashing((s * 1.105, top(z) - 0.06, z), 0.036, 'y', 6)
        # Guy ropes tie the corners to the poles.
        rope([(s * 1.22, ya(0.5 + s * 0.49, 0) - 0.02, z0 + 0.02), (s * 1.17, 1.95, (z0 + F) / 2), (s * 1.12, 1.72, F)], 0.006, 0.7); lashing((s * 1.1, 1.7, F), 0.036, 'y', 4, 0.006); rope([(s * 1.14, 1.7, F - 0.03), (s * 1.15, 1.6, F - 0.035), (s * 1.145, 1.5, F - 0.03)], 0.005, 0.7)
    for z in (F, B): pole((-1.24, top(z) - 0.022, z), (1.24, top(z) - 0.022, z), 0.026, 0.024, bend=0.01, n=7, lo=1, hi=1.4)
    # The table: five boards on a frame.
    for k in range(5): d = 0.86 / 5; plank((2.3 + u(-.03, .03), 0.034, d - 0.005), (u(-.01, .01), TOPY - 0.017, -0.43 + (k + 0.5) * d), b=0.005, cuts=10, warp=0.0025, lo=1.15, hi=1.7)
    for z in (-0.37, 0.37): plank((2.12, 0.075, 0.035), (0, TOPY - 0.075, z), b=0.006, cuts=6)
    for x in (-0.95, 0.95):
        plank((0.05, 0.075, 0.72), (x, TOPY - 0.075, 0), b=0.006)
        for s in (-1, 1): plank((0.055, 0.9, 0.06), (x, 0.44, s * 0.27), (s * -0.16, 0, 0), b=0.008)
        plank((0.035, 0.05, 0.6), (x, 0.3, 0), b=0.006)
    plank((1.95, 0.05, 0.035), (0, 0.3, 0.0), b=0.006, cuts=5)
    # Cloth over the front of the table, gathered in swags, leaving the wares below to be seen.
    A = as_('cloth', c); deep = 0.3 if i != 2 else 0.42; swag = 4
    def drape(x, v):
        q = x * swag; low = deep * (0.72 + 0.28 * abs(math.sin(q * PI))); fold = 0.014 * math.sin(x * 46 + 2 * math.sin(x * 9 + seed)) * v ** 0.6 + 0.01 * math.sin(x * 21 + seed) * v
        if v < 0.12: return ((x - 0.5) * 2.28, TOPY + 0.004, -0.33 - (v / 0.12) * 0.105)
        return ((x - 0.5) * 2.28, TOPY + 0.004 - (v - 0.12) / 0.88 * low, -0.441 - 0.008 + fold - 0.004)
    o = grid('drape', 120, 14, drape, 'cloth', (2.28, 0.42)); paint(o, lambda p, k: tuple(x * (1 if k // 120 != 12 else 1.0) for x in (A if k // 120 != 12 else as_('cloth', PALE)))); modify(o, 'SOLIDIFY', thickness=0.004, offset=1); stained(o, 0.4, 3, seed); shade(o, 70)
    # A rail with hooks under the canvas.
    ry = top(F) - 0.13; bar([(-1.08, ry, F + 0.02), (0, ry - 0.012, F + 0.02), (1.08, ry, F + 0.02)], 0.007)
    def hook(x): bar([(x, ry + 0.012, F + 0.008), (x, ry + 0.012, F + 0.03), (x, ry - 0.025, F + 0.034), (x, ry - 0.045, F + 0.02), (x, ry - 0.035, F + 0.006)], 0.003, around=5); return (x, ry - 0.045, F + 0.018)
    hung = [
        lambda: (herbs(hook(-0.98)), herbs(hook(-0.84), '#6b6a3a', 0.24, '#8a6fa0'), herbs(hook(0.86), '#55663a', 0.28), pan(hook(0.99), 0.075)),
        lambda: (pan(hook(-0.97), 0.095), pan(hook(-0.76), 0.075), ladle(hook(0.82)), pan(hook(0.97), 0.085)),
        lambda: (charm(hook(-0.98), 0), charm(hook(-0.88), 1), charm(hook(-0.76), 2), charm(hook(0.84), 3), charm(hook(0.98), 4)),
        lambda: (onion_string(hook(-0.96), 7), herbs(hook(-0.8)), pan(hook(0.96), 0.08)),
        lambda: (charm(hook(-0.95), 5), charm(hook(-0.82), 6), charm(hook(0.86), 7), charm(hook(0.98), 1)),
        lambda: (sausage_ring(hook(-0.98), 4), sausage_ring(hook(-0.86), 3), onion_string(hook(0.98), 8), herbs(hook(0.83))),
    ][i]; hung()
    # Stock below, and a few things by the ends of the table.
    y = 0.0
    if i in (0, 3): weave((-0.55, y, -0.08), 0.15, 0.2, 0.22, 9); pile(apple, 26, 0.16, (-0.55, 0.19, -0.08)); slats((0.15, y, -0.06), (0.46, 0.24, 0.36)); [cabbage((0.15 + a, 0.12, -0.06 + b), 0.085) for a, b in ((-0.11, -0.06), (0.1, -0.07), (0.0, 0.08))]; sack((0.68, y, 0.0), 0.44, 0.15, 5)
    if i in (1, 4): slats((-0.45, y, -0.05), (0.56, 0.3, 0.4), True); sack((0.2, y, -0.02), 0.42, 0.16, 8); weave((0.66, y, -0.06), 0.13, 0.17, 0.26, 10, '#6f5530'); coil((-0.45, 0.33, -0.05), 0.12)
    if i == 2: slats((0.4, y, -0.02), (0.5, 0.28, 0.4), True); jar((-0.5, 0, -0.03), 0.13, 0.36, '#5b4a38'); jar((-0.2, 0, 0.05), 0.1, 0.27, '#3f4a44')
    if i == 5: weave((-0.55, y, -0.08), 0.16, 0.21, 0.2, 8); pile(loaf, 9, 0.13, (-0.55, 0.19, -0.08), 0.4, 0.05); hi = open_sack((0.0, 0, -0.07), 0.36, 0.17, 3); pile(onion, 30, 0.15, (0, hi - 0.03, -0.07)); barrel_at((0.6, 0, -0.02), 0.17, 0.46)
    # At the back edge of the table, out of the way of what is for sale.
    back = 0.385
    if i % 2 == 0: candle((-1.03, TOPY, back - 0.02)); purse((1.02, TOPY, back - 0.04))
    else: lamp_stand((1.02, TOPY, back - 0.03)); ledger((-1.0, TOPY, back - 0.06))
def pan(p, r=0.085):
    o = lathe(at_('pan'), [(0.001, 0), (r * 0.82, 0), (r * 0.92, 0.006), (r, 0.032), (r * 1.03, 0.033), (r * 0.94, 0.012), (r * 0.8, 0.006), (0.001, 0.005)], (p[0], p[1] - 0.15 - r, p[2] + 0.014), (-PI / 2, 0, 0.1), 'copper polish=0.15', 32, caps=False, smooth=28); stained(o, 0.7, 14, 2); tint(o, (0.75, 0.75, 0.75)); bar([(p[0], p[1] - 0.15, p[2] - 0.012), (p[0], p[1] - 0.08, p[2] - 0.004), (p[0], p[1] - 0.012, p[2]), (p[0], p[1] + 0.004, p[2])], [0.008, 0.007, 0.005, 0.003], around=8)
def ladle(p): bar([p, (p[0], p[1] - 0.2, p[2])], 0.0045); o = lathe(at_('ladle'), [(0.001, 0), (0.028, 0.01), (0.038, 0.035), (0.036, 0.035), (0.026, 0.013), (0.001, 0.004)], (p[0], p[1] - 0.235, p[2] - 0.02), mat='iron', around=16, caps=False); tint(o, (2, 2, 2))
def charm(p, k):
    L = 0.09 + 0.03 * (k % 3); rope([p, (p[0], p[1] - L, p[2])], 0.0025, 0.7, 5); q = (p[0], p[1] - L, p[2])
    if k % 4 == 0: o = lathe(at_('bell'), [(0.026, 0), (0.021, 0.014), (0.017, 0.035), (0.006, 0.045), (0.001, 0.046)], (q[0], q[1] - 0.04, q[2]), mat='brass polish=0.4', around=18, caps=False); paint_two(o)
    elif k % 4 == 1:
        bar([(q[0] + math.cos(a) * 0.035, q[1] - 0.035 + math.sin(a) * 0.035, q[2]) for a in (2 * PI * i / 16 for i in range(17))], 0.003, 'wood', bright=4)
        for a in range(5): rope([(q[0] + math.cos(a * 1.257) * 0.035, q[1] - 0.035 + math.sin(a * 1.257) * 0.035, q[2]), (q[0] + math.cos(a * 1.257 + 2.5) * 0.035, q[1] - 0.035 + math.sin(a * 1.257 + 2.5) * 0.035, q[2])], 0.001, 0.8, 4)
        for s in (-0.02, 0, 0.02): f = ball(at_('feather'), (0.007, 0.034, 0.0015), (q[0] + s, q[1] - 0.105, q[2]), mat='plain', detail=2); uv_box(f); tint(f, as_('plain', R.choice(['#a59a86', '#6d6256', '#7a3a2a'])))
    elif k % 4 == 2: o = lathe(at_('tooth'), [(0.001, 0), (0.005, 0.02), (0.011, 0.05), (0.01, 0.06), (0.001, 0.062)], (q[0], q[1] - 0.06, q[2]), mat='bone', around=10, caps=False)
    else: [tint(uvs(ball(at_('bead'), (0.011 - 0.001 * j,) * 3, (q[0], q[1] - 0.012 - j * 0.02, q[2]), mat='ceramic wet=0.6', detail=2)), as_('ceramic', ['#2f5a62', '#8a5a2a', '#2f5a62', '#6a2a2a'][j])) for j in range(4)]
def jar(at, r, h, c, lid=True):
    o = lathe(at_('jar'), [(0.001, 0), (r * 0.62, 0), (r * 0.7, 0.01), (r * 0.95, h * 0.35), (r, h * 0.55), (r * 0.85, h * 0.8), (r * 0.58, h * 0.92), (r * 0.6, h * 0.96), (r * 0.68, h * 0.98), (r * 0.66, h), (r * 0.52, h * 0.985)], at, mat='ceramic wet=0.3', around=30, caps=False); a = as_('ceramic', c); b = as_('ceramic', '#8a5f3c'); tint(o, lambda p: a if p[1] > h * (0.42 + 0.06 * mnoise.noise(V(p) * 12)) else b); grime(o, 0.15, 0.3)
    if lid: d = lathe(at_('cork'), [(r * 0.53, 0), (r * 0.55, 0.012), (r * 0.5, 0.03), (0.001, 0.034)], (at[0], at[1] + h * 0.98, at[2]), mat='bark', around=20, caps=False); tint(d, (2.4, 2, 1.8))
def candle(at, lit=True):
    o = lathe(at_('dish'), [(0.001, 0), (0.04, 0), (0.056, 0.012), (0.053, 0.014), (0.036, 0.005), (0.016, 0.006), (0.016, 0.022), (0.001, 0.022)], at, mat='brass polish=0.3', around=24, caps=False); tint(o, (0.6, 0.6, 0.6)); c = lathe(at_('candle'), [(0.001, 0.0), (0.017, 0), (0.0165, 0.05), (0.015, 0.085), (0.011, 0.088), (0.001, 0.084)], (at[0], at[1] + 0.012, at[2]), mat='wax glow=0.25', around=16, caps=False); jitter(c, 0.004, 40, 2); dye(c, '#cdb07c')
    if lit: f = lathe(at_('flame'), [(0.001, 0), (0.007, 0.009), (0.008, 0.017), (0.004, 0.036), (0.001, 0.05)], (at[0], at[1] + 0.103, at[2]), mat='plain glow=14', around=10, caps=False); tint(f, as_('plain', '#ffb45a'))
def purse(at): o = blend(at_('purse'), [(at[0], at[1] + 0.04, at[2], 0.05), (at[0], at[1] + 0.09, at[2], 0.024)], 'leather', 0.012); uv_box(o); tint(o, (2.4, 2.1, 1.8)); [coins((at[0] - 0.1, at[1], at[2] - 0.03), 4), coins((at[0] - 0.15, at[1], at[2] + 0.01), 2)]
def coins(at, n): [tint(lathe(at_('coin'), [(0.0125, 0), (0.0135, 0.001), (0.0135, 0.002), (0.0125, 0.003), (0.009, 0.0024)], (at[0] + u(-.002, .002), at[1] + k * 0.003, at[2] + u(-.002, .002)), mat='gold polish=0.2', around=18), (0.6, 0.6, 0.6)) for k in range(n)]
def lamp_stand(at): lamp_at((at[0], at[1] + 0.3 * 0.8, at[2]), 0.8)
def ledger(at):
    o = slab(at_('book'), (0.15, 0.02, 0.2), (at[0], at[1] + 0.022, at[2]), (0, 0.3, 0), 'paper', bevel=0.003); [tint(slab(at_('cover'), (0.16, 0.006, 0.21), (at[0], at[1] + y, at[2]), (0, 0.3, 0), 'leather', bevel=0.002), (3, 2.2, 1.8)) for y in (0.006, 0.037)]
    f = tube(at_('quill'), [(at[0] + 0.02, at[1] + 0.043, at[2] - 0.05), (at[0], at[1] + 0.05, at[2] + 0.03), (at[0] - 0.05, at[1] + 0.07, at[2] + 0.1)], [0.0015, 0.005, 0.002], mat='plain', around=6); uv_box(f); tint(f, as_('plain', '#cfc6b4'))

def slats(at, size, lid=False, turn=0.0, bright=1.6, name='slat'):
    """An open crate of thin boards; its floor is a little above the ground."""
    before = set(bpy.data.objects); w, h, d = size; rows = max(2, round(h / 0.1))
    for s in (-1, 1):
        for k in range(rows):
            y = (k + 0.5) * h / rows; hh = h / rows - 0.018
            plank((w, hh, 0.012), (0, y, s * d / 2), b=0.002, warp=0.003, lo=bright * 0.8, hi=bright * 1.2); plank((0.012, hh, d - 0.015), (s * (w / 2 - 0.007), y, 0), b=0.002, warp=0.003, lo=bright * 0.8, hi=bright * 1.2)
            for x in (-1, 1): nail((x * (w / 2 - 0.02), y, s * (d / 2 + 0.006)), 0.0045)
        for x in (-1, 1): plank((0.028, h, 0.028), (x * (w / 2 - 0.028), h / 2, s * (d / 2 - 0.021)), b=0.003, lo=bright * 0.7, hi=bright)
    n = max(3, round(d / 0.11))
    for k in range(n): plank((w - 0.03, 0.01, d / n - 0.012), (0, 0.02, -d / 2 + (k + 0.5) * d / n), b=0.002, lo=bright * 0.6, hi=bright * 0.9)
    if lid: [plank((w + 0.01, 0.014, d / n - 0.006), (u(-.004, .004), h + 0.008, -d / 2 + (k + 0.5) * d / n), (0, u(-0.012, 0.012), 0), b=0.003, lo=bright * 0.8, hi=bright * 1.3) for k in range(n)]
    m = Matrix.Translation(V(at)) @ turned((0, turn, 0))
    for o in set(bpy.data.objects) - before: o.matrix_world = m @ o.matrix_world

@node('snowcap')
def _():
    """Snow lying on the canvas of a stall."""
    s, w = 0.075, 2.5
    def f(x, v):
        k = (v - 0.16) / 0.76; d = math.sin(PI * k) * s * (0.75 + 0.5 * math.sin(PI * x)) if 0 < k < 1 else 0; e = min(x, 1 - x, v, 1 - v); thick = 0.075 * min(1, e / 0.06) ** 0.5
        return ((x - 0.5) * (w + 0.03), 2.2 + 0.36 * v - d + 0.004 + thick * (1 + 0.4 * mnoise.noise(Vector((x * 6, v * 5, 1)))), -0.61 + 1.47 * v)
    o = grid('snow', 60, 30, f, 'snow', (w, 1.45)); tint(o, (0.85, 0.9, 1))

# ---- the rival's front ----
@node('awning')
def _():
    ya = canopy(4.8, 1.0, 0.02, 2.5, 2.92, CLOTHS[6], 16, 0.05, 4.2, bars=(0.06, 0.97), valance=0.2, sides=True)
    pole((-2.4, 2.5, 0.94), (2.4, 2.5, 0.94), 0.02, bend=0.006, n=7)
    for x in (-2.3, 0, 2.3): bar([(x, 2.12, 0.1), (x, 2.22, 0.3), (x, 2.42, 0.72), (x, 2.49, 0.93)], 0.011); bar([(x, 2.62, 0.09), (x, 2.56, 0.5), (x, 2.49, 0.93)], 0.009); strap((0.05, 0.62, 0.012), (x, 2.36, 0.09))
@node('shutters')
def _():
    n = 16; w = 4.8
    for i in range(n): plank((w / n - 0.006, 1.6 + u(-.012, .012), 0.034), (-w / 2 + (i + 0.5) * w / n, 1.8, 0), b=0.005, cuts=6, lo=0.9, hi=1.5)
    for s in (-1, 1):
        for y in (1.25, 2.35): plank((w / 2 - 0.05, 0.13, 0.03), (s * w / 4, y, 0.032), b=0.007, cuts=5, lo=0.8, hi=1.1); strap((0.9, 0.045, 0.007), (s * (w / 2 - 0.46), y, 0.051)); [nail((s * (w / 2 - 0.1 - k * 0.16), y, 0.056), 0.011) for k in range(6)]
        plank((1.75, 0.11, 0.028), (s * w / 4, 1.8, 0.032), (0, 0, s * 0.56), b=0.007, cuts=5, lo=0.8, hi=1.1)
    plank((1.3, 0.12, 0.05), (0, 1.75, 0.075), b=0.01, lo=0.7, hi=0.9)
    for s in (-1, 1): bar([(s * 0.45, 1.86, 0.03), (s * 0.45, 1.86, 0.115), (s * 0.45, 1.64, 0.115), (s * 0.45, 1.64, 0.03)], 0.011)
    o = slab(at_('lock'), (0.085, 0.1, 0.035), (0, 1.62, 0.09), mat='iron polish=0.3', bevel=0.012); tint(o, (2.4, 2.2, 2)); bar([(-0.026, 1.665, 0.09), (-0.026, 1.72, 0.105), (0, 1.75, 0.112), (0.026, 1.72, 0.105), (0.026, 1.665, 0.09)], 0.007)
def carved(w, h, t=0.05, deep=0.05, mat='walnut', bright=1.3):
    """A moulded frame round a board w by h, its face at z 0."""
    for s in (-1, 1):
        plank((w + 2 * t, t, deep), (0, s * (h / 2 + t / 2), 0.004), mat=mat, b=0.012, cuts=8, warp=0.002, lo=bright * 0.9, hi=bright * 1.1); plank((t, h + 0.002, deep), (s * (w / 2 + t / 2), 0, 0.004), mat=mat, b=0.012, warp=0.002, lo=bright * 0.9, hi=bright * 1.1)
        g = slab(at_('gilt'), (w, 0.009, 0.012), (0, s * (h / 2 - 0.004), 0.006), mat='gold', bevel=0.003); tint(g, (0.45, 0.42, 0.4)); g = slab(at_('gilt'), (0.009, h, 0.012), (s * (w / 2 - 0.004), 0, 0.006), mat='gold', bevel=0.003); tint(g, (0.45, 0.42, 0.4))
        for q in (-1, 1): o = lathe(at_('boss'), [(0.036, 0), (0.03, 0.01), (0.012, 0.016), (0.001, 0.018)], (s * (w / 2 + t / 2), q * (h / 2 + t / 2), 0.004 + deep / 2), (PI / 2, 0, 0), 'brass polish=0.2', 18, caps=False); tint(o, (0.6, 0.55, 0.5))
    plank((w, h, 0.03), (0, 0, -0.02), mat=mat, cuts=4, warp=0, lo=0.7, hi=0.75)
@node('signboard')
def _():
    carved(4.7, 0.62, 0.075, 0.07)
    # A coin above, with its edge bitten.
    o = lathe(at_('coin'), [(0.001, 0.016), (0.09, 0.014), (0.1, 0.02), (0.125, 0.02), (0.135, 0.01), (0.135, -0.01), (0.125, -0.02), (0.001, -0.016)], (0, 0.44, 0.0), (PI / 2, 0, 0), 'gold', 40, caps=False); sculpt(o, lambda p: (p[0] - max(0, p[0] - 0.06 - 0.4 * abs(p[2] + 0.05)) * 0.9, p[1], p[2])); tint(o, (0.5, 0.47, 0.42))
    for s in (-1, 1): bar([(s * 1.6, 0.33, 0), (s * 1.6, 0.5, -0.02), (s * 1.6, 0.52, -0.14)], 0.01); scroll((s * 0.42, 0.37, 0.0), 0.12, s)
def scroll(p, r, s=1): bar([(p[0] - s * r * 1.6 + 0, p[1], p[2])] + [(p[0] + s * math.cos(a) * r * (0.95 - a / 9), p[1] + r * 0.35 + math.sin(a) * r * (0.6 - a / 14), p[2]) for a in (k * 0.45 - 1.2 for k in range(15))], 0.008)
@node('priceframe')
def _():
    carved(1.0, 1.3, 0.055, 0.05, 'oak', 1.5); plank((1.0, 0.03, 0.06), (0, -0.67, 0.045), b=0.005); [tint(lathe(at_('chalk'), [(0.006, 0), (0.0065, 0.05 + 0.02 * k)], (0.1 + 0.09 * k, -0.648, 0.05), (0, 0.4 * k, PI / 2), 'plain', 8), as_('plain', ['#d8d4c8', '#d8b84a'][k])) for k in (0, 1)]; o = slab(at_('rag'), (0.12, 0.025, 0.045), (-0.25, -0.642, 0.05), (0, 0.3, 0), 'linen', bevel=0.01, cuts=4, warp=0.02); tint(o, (0.4, 0.38, 0.36))
@node('counterset')
def _():
    """On the ends of the rival's counter: scales, coins, a candle, cloths and small jars. The middle stays free."""
    x = -1.95; o = lathe(at_('foot'), [(0.001, 0), (0.075, 0), (0.07, 0.014), (0.02, 0.03), (0.011, 0.06), (0.015, 0.16), (0.009, 0.2), (0.009, 0.34), (0.016, 0.36), (0.001, 0.38)], (x, 0, 0), mat='brass polish=0.3', around=24, caps=False); tint(o, (0.75, 0.75, 0.75)); bar([(x - 0.17, 0.325, 0), (x, 0.35, 0), (x + 0.17, 0.345, 0)], 0.006, 'brass', bright=0.8)
    for s, y in ((-1, 0.1), (1, 0.12)):
        d = lathe(at_('dish'), [(0.001, 0), (0.05, 0.006), (0.072, 0.024), (0.07, 0.025), (0.048, 0.009), (0.001, 0.003)], (x + s * 0.17, y, 0), mat='brass polish=0.4', around=28, caps=False); tint(d, (0.8, 0.8, 0.8))
        for a in range(3): bar([(x + s * 0.17 + math.cos(a * 2.1) * 0.07, y + 0.024, math.sin(a * 2.1) * 0.07), (x + s * 0.17, y + 0.215, 0)], 0.0012, 'brass', 4, 1)
    coins((x - 0.17, 0.104, 0.0), 6); [coins((x + 0.32 + 0.032 * k, 0, 0.1 + 0.03 * (k % 2)), 3 + 3 * k) for k in range(4)]; candle((x - 0.32, 0, 0.12))
    x = 1.9
    for k, (c, w) in enumerate((('#5a2230', 0.36), ('#2f4a58', 0.34), ('#6d6238', 0.35))):
        f = slab(at_('cloth'), (w, 0.042, 0.24), (x + 0.02 * k, 0.022 + k * 0.043, 0.02), (0, 0.05 * k, 0), 'cloth', bevel=0.018, cuts=6, segments=3, warp=0.012); dye(f, c)
    jar((x - 0.36, 0, 0.02), 0.06, 0.15, '#33505a'); jar((x - 0.5, 0, 0.1), 0.05, 0.12, '#7a5a32'); jar((x - 0.46, 0, -0.08), 0.055, 0.17, '#5a2a26'); candle((x + 0.34, 0, 0.14))

# ---- by the walls ----
@node('bench')
def _():
    plank((1.5, 0.045, 0.3), (0, 0.45, 0), b=0.01, cuts=10, warp=0.006, lo=1.5, hi=1.6)
    for s in (-1, 1): plank((0.055, 0.43, 0.27), (s * 0.58, 0.215, 0), (0, 0, s * 0.07), b=0.008); plank((0.02, 0.05, 0.1), (s * 0.565, 0.478, 0), b=0.004, lo=1, hi=1.1)
    plank((1.14, 0.07, 0.03), (0, 0.25, 0), b=0.006, cuts=6); pole((-0.63, 0.25, 0), (-0.55, 0.25, 0), 0.012, bend=0)
def stack(rows, r, long, x0=0.0, z=0.0, y=0.0):
    for k, n in enumerate(rows):
        for i in range(n): s = R.choice((0, 0, 2, 2, 4)); log((x0 + (i - (n - 1) / 2) * r * 2.02 + u(-.006, .006), y + r + k * r * 1.72, z + u(-.02, .02)), long * u(0.93, 1.05), r * (u(0.86, 1.02) if not s else 1.05 if s == 2 else 1.3), split=s, turn=u(0, 6))
@node('woodpile')
def _():
    stack([5, 4, 5], 0.075, 0.4); [plank((0.04, 0.5, 0.04), (s * 0.41, 0.25, 0.1), (0, 0, -s * 0.05), b=0.005) for s in (-1, 1)]
@node('woodstack')
def _():
    """A long, high stack against a fence, with a sloping bark roof and an axe."""
    stack([11, 10, 11, 10, 11, 10], 0.068, 0.32); [pole((s * 0.8, 0, z), (s * 0.79, 0.95, z), 0.025, bend=0.01) for s in (-1, 1) for z in (-0.12, 0.12)]
    for k in range(5): plank((1.86, 0.018, 0.13), (0, 0.985 - k * 0.028, -0.2 + k * 0.105), (0.26, 0, u(-.01, .01)), mat='greywood', b=0.004, cuts=6, warp=0.01, lo=0.7, hi=1.1)
@node('block')
def _():
    """A chopping block with the axe left in it."""
    log((0, 0.17, 0), 0.34, 0.17, 'y', name='stump'); axe((0.03, 0.33, 0.0)); [log((x, 0.045, z), 0.28, 0.07, 'x' if k % 2 else 'z', split=4, turn=u(0, 6)) for k, (x, z) in enumerate(((0.27, 0.1), (-0.28, 0.02), (0.22, -0.12)))]; chips(40, 0.4)
def chips(n, r):
    for i in range(n): a, q = u(0, 6.3), u(0.17, r); o = slab(at_('chip'), (u(.02, .05), 0.004, u(.012, .022)), (math.cos(a) * q, 0.005, math.sin(a) * q * 0.7), (u(-.1, .1), u(0, 6), 0), 'wood', bevel=0.001, segments=1); uv_box(o); tint(o, tuple(x * u(0.6, 1.1) for x in as_('wood', '#b0935f')))
def axe(p, tilt=0.75):
    d = (0.0, math.sin(tilt), math.cos(tilt)); L = 0.62; pts = [(p[0], p[1] + 0.06 + d[1] * L * t + 0.012 * math.sin(t * 6), p[2] + d[2] * L * t) for t in (0, 0.25, 0.5, 0.75, 1)]; o = tube(at_('haft'), pts, [0.014, 0.0135, 0.0125, 0.013, 0.018], mat='oak', around=12, steps=4); uv_run(o, pts[0], pts[-1]); tint(o, (2.2, 2, 1.7))
    h = outline(at_('head'), [(-0.028, -0.035), (0.03, -0.028), (0.04, 0.015), (0.058, 0.08), (0.02, 0.094), (-0.06, 0.09), (-0.034, 0.015)], 0.03, (p[0], p[1] + 0.062, p[2] - 0.0), (0, PI / 2, 0), 'steel polish=0.2', 0.003); sculpt(h, lambda q: (q[0], q[1], q[2] * max(0.08, 1 - max(0, q[1] - 0.0) / 0.095))); h.matrix_world = Matrix.Translation(V((p[0], p[1] + 0.06, p[2] + 0.01))) @ turned((PI - 0.15, PI / 2, 0)); uv_box(h); stained(h, 0.6, 20, 1); tint(h, (0.75, 0.73, 0.7))
@node('trough0', 'trough1')
def _(i):
    """The flower box under a window. What grows in it is up to the season."""
    w, h, d = 1.4, 0.2, 0.22
    for s in (-1, 1): plank((w, h, 0.02), (0, 0, s * (d / 2 - 0.01)), b=0.005, cuts=8, warp=0.004); plank((0.02, h - 0.01, d - 0.04), (s * (w / 2 - 0.012), 0, 0), b=0.004)
    o = grid('soil', 50, 8, lambda x, v: ((x - 0.5) * (w - 0.05), 0.075 + 0.02 * mnoise.noise(Vector((x * 30, v * 5, i))), (0.5 - v) * (d - 0.045)), 'dirt', (w, d)); tint(o, (0.42, 0.38, 0.35))
    for x in (-0.5, 0.5): strap((0.03, h + 0.01, 0.006), (x, 0, d / 2 + 0.002)); bar([(x, -0.11, d / 2 - 0.01), (x, -0.13, 0.02), (x, -0.24, -d / 2 - 0.02)], 0.009); bar([(x, -0.108, d / 2 + 0.01), (x, -0.108, -d / 2 - 0.03)], 0.009)
    plank((w - 0.12, 0.03, 0.012), (0, -0.02, d / 2 + 0.003), b=0.003, lo=1.6, hi=1.8)
@node('sacks')
def _(): sack((-0.16, 0, 0.02), 0.5, 0.17, 1, LIN[0], 0.08); sack((0.2, 0, 0.0), 0.44, 0.165, 2, LIN[3], -0.1, 0.5)
@node('sackheap')
def _():
    for k, (x, y, z, l) in enumerate(((-0.36, 0, 0, 0.05), (0.0, 0, 0.02, 0), (0.36, 0, -0.02, -0.08))): sack((x, y, z), u(0.46, 0.54), 0.175, k * 5 + 2, LIN[k], l, k)
@node('apples')
def _(): slats((0, 0, 0), (0.44, 0.24, 0.34)); pile(apple, 44, 0.165, (0, 0.17, 0), 0.4, flat=0.72); [place(tint(apple(), (0.9, 0.9, 0.9)), (x, 0, z), (1.2, x * 9, 0)) for x, z in ((0.27, 0.1), (0.2, 0.21))]
@node('cabbages')
def _(): slats((0, 0, 0), (0.54, 0.24, 0.36), bright=1.3); [cabbage((x, y, z), u(0.078, 0.088)) for x, y, z in ((-0.17, 0.1, -0.085), (0.0, 0.1, -0.085), (0.17, 0.1, -0.08), (-0.165, 0.1, 0.085), (0.0, 0.1, 0.085), (0.17, 0.11, 0.085), (-0.08, 0.215, 0.0), (0.095, 0.21, 0.01))]
@node('roots')
def _():
    weave((0, 0, 0), 0.16, 0.21, 0.2, 9, '#7a5a32')
    for k in range(20): o = root(R.choice(['#b4602a', '#a85524', '#c07036'])); a = u(0, 6.3); q = u(0, 0.1); place(o, (math.cos(a) * q, 0.18 + 0.05 * (1 - q * 8) + u(0, .03), math.sin(a) * q), (u(-.3, .3), u(-0.6, 0.6) + (PI if k % 3 == 0 else 0), u(-.2, .2)), u(0.85, 1.15)); k_ = u(0.75, 1.1); tint(o, (k_,) * 3)
@node('potatoes')
def _(): hi = open_sack((0, 0, 0), 0.38, 0.18, 7, LIN[1]); pile(potato, 60, 0.165, (0, hi - 0.03, 0), 0.35)
@node('grain')
def _():
    hi = open_sack((0, 0, 0), 0.42, 0.17, 4, LIN[2]); o = lathe(at_('grain'), [(0.001, 0.05), (0.08, 0.035), (0.14, 0.008), (0.165, -0.02)], (0, hi, 0), mat='straw', around=40, caps=False); jitter(o, 0.012, 20, 1); tint(o, (0.95, 0.9, 0.85))
    s = lathe(at_('scoop'), [(0.001, 0), (0.03, 0.002), (0.04, 0.02), (0.04, 0.1), (0.037, 0.1), (0.036, 0.02)], (0.02, hi + 0.045, 0.02), (1.2, 0.5, 0), 'oak', 18, caps=False); tint(s, (2.4, 2.1, 1.8))
@node('onions')
def _(): weave((0, 0, 0), 0.14, 0.18, 0.17, 8, '#94733e', handle=True); pile(onion, 34, 0.145, (0, 0.14, 0), 0.4)
@node('eggs')
def _(): weave((0, 0, 0), 0.1, 0.135, 0.1, 6, '#a5854c'); straws(70, lambda i: (R.gauss(0, 0.05), 0.075, R.gauss(0, 0.05), u(0, 6), u(0, 0.5)), 0.1); pile(egg, 16, 0.085, (0, 0.075, 0), 0.25, 0.02)
@node('loaves')
def _():
    weave((0, 0, 0), 0.17, 0.22, 0.15, 7, '#9a7a44', flat=0.7); o = grid('cloth', 24, 24, lambda a, b: ((a - 0.5) * 0.46, 0.155 + 0.03 * math.sin(a * 20) * abs(a - 0.5) * 2 - (max(abs(a - 0.5), abs(b - 0.5)) > 0.44) * 0.04, (0.5 - b) * 0.36), 'linen', (0.46, 0.36), thick=0.003); tint(o, (0.7, 0.66, 0.6))
    for k in range(6): l = loaf(0.23, 0.05); place(l, ((k % 3 - 1) * 0.1 + (0.05 if k > 2 else 0) * 0, 0.185 + 0.06 * (k // 3), 0.0), (0, PI / 2 + u(-.25, .25), 0)); tint(l, (u(0.75, 1.15),) * 3)
@node('cheeses')
def _(): plank((0.5, 0.025, 0.3), (0, 0.013, 0), b=0.006, lo=1.6, hi=1.7); wheel_of((-0.08, 0.026, 0), 0.13, 0.08); wheel_of((-0.07, 0.107, 0.005), 0.12, 0.07, c='#c9a45a'); wheel_of((0.16, 0.026, 0.04), 0.075, 0.06, c='#8a2f22'); wheel_of((0.15, 0.087, 0.035), 0.07, 0.055, c='#d2b88a')
@node('fishes')
def _():
    slats((0, 0, 0), (0.5, 0.13, 0.32), bright=1.2); s = grid('ice', 20, 14, lambda a, b: ((a - 0.5) * 0.46, 0.1 + 0.012 * mnoise.noise(Vector((a * 9, b * 9, 1))), (0.5 - b) * 0.29), 'straw', (0.46, 0.29)); tint(s, (0.6, 0.6, 0.55))
    for k in range(7): fish(((k % 2) * 0.03 - 0.02, 0.118 + 0.02 * (k % 2), -0.115 + k * 0.038), u(0.3, 0.38), (PI / 2 - 0.25, 0.08 * (k % 3 - 1), 0), R.choice(['#7f8a8c', '#8a8674', '#6f7f88']))
@node('crates')
def _(): slats((-0.12, 0, 0), (0.6, 0.36, 0.38), True, 0.03, 1.2); slats((-0.05, 0.385, 0.01), (0.46, 0.28, 0.32), True, -0.12, 1.6); slats((0.43, 0, 0.03), (0.38, 0.26, 0.32), False, 0.1, 1.4); straws(60, lambda i: (0.43 + u(-.15, .15), 0.2 + u(0, .04), 0.03 + u(-.12, .12), u(0, 6), u(0, 0.7)), 0.14); [jar((0.35 + 0.15 * k, 0.12, 0.03), 0.06, 0.17, ['#3f5a50', '#7a5a32'][k]) for k in (0, 1)]
@node('cask')
def _(): barrel_at((0, 0, 0), 0.23, 0.72)
@node('kegs')
def _():
    for x in (-0.19, 0.19): barrel_at((x, 0.2, -0.22), 0.17, 0.42, True, 0)
    barrel_at((0, 0.49, -0.22), 0.17, 0.42, True, 0); [plank((0.86, 0.05, 0.07), (0, 0.028, z), b=0.006) for z in (-0.13, 0.13)]; [plank((0.05, 0.12, 0.3), (s * 0.39, 0.08, 0), (0, 0, s * 0.4), b=0.006) for s in (-1, 1)]
    t = lathe(at_('tap'), [(0.014, 0), (0.012, 0.04), (0.018, 0.045), (0.014, 0.07)], (0.19, 0.13, 0.2), (PI / 2, 0, 0), 'brass', 12); tint(t, (0.7,) * 3); tankard((0.19, 0, 0.27))
def tankard(at, k=1.0):
    staves(at, 0.045, 0.04, 0.115, 10, t=0.006, bright=2, bottom=0.008); [hoop(0.0445 - 0.004 * y, 0.01, (at[0], at[1] + 0.115 * y, at[2]), t=0.002, around=24, mat='brass', bright=0.6) for y in (0.15, 0.85)]; bar([(at[0] + 0.042, at[1] + 0.095, at[2]), (at[0] + 0.078, at[1] + 0.09, at[2]), (at[0] + 0.078, at[1] + 0.035, at[2]), (at[0] + 0.044, at[1] + 0.025, at[2])], 0.007, 'oak', bright=2)
@node('bucket')
def _(): bucket_at((0, 0, 0), turn=0.4)
@node('tub')
def _():
    staves((0, 0, 0), 0.24, 0.29, 0.3, 20, bright=1.5); [hoop(0.24 + 0.05 * k, 0.026, (0, 0.3 * k, 0), t=0.004) for k in (0.2, 0.8)]; o = lathe(at_('suds'), [(0.275, 0), (0.15, 0.004), (0.001, 0.0)], (0, 0.235, 0), mat='plain wet=0.9', around=40, caps=False); tint(o, as_('plain', '#5e6666'))
    b = plank((0.24, 0.5, 0.02), (0.08, 0.32, 0.03), (0.35, 0.1, 0), b=0.004, lo=1.7, hi=1.8); [plank((0.2, 0.012, 0.012), (0.08, 0.2 + k * 0.032, 0.0 + k * 0.0117), (0.35, 0.1, 0), b=0.003, cuts=0, warp=0, lo=1.6, hi=1.8) for k in range(10)]
    c = grid('wet', 20, 20, lambda a, v: (-0.12 + (a - 0.5) * 0.24 + 0.015 * math.sin(v * 9), 0.25 + 0.075 * math.sin(PI * min(1, v * 1.5)) - max(0, v - 0.45) * 0.42, 0.12 + v * 0.26 + 0.018 * math.sin(a * 22)), 'linen', (0.24, 0.4), thick=0.004); tint(c, (0.62, 0.62, 0.62))

# ---- tools leaning on a wall at z 0, their feet a little in front ----
def lean(z): return (0, 0, z)
def tool(x, kind, slope=0.17, roll=0.0, L=1.45):
    foot = (x, 0.0, L * math.sin(slope) + 0.02); topp = (x + roll, L * math.cos(slope), 0.03); d = [topp[k] - foot[k] for k in range(3)]; at = lambda t, a=0, b=0: (foot[0] + d[0] * t + a, foot[1] + d[1] * t + b * math.sin(slope), foot[2] + d[2] * t + b * math.cos(slope)); up = kind in ('fork', 'rake', 'shovel', 'hoe'); a, b = (0.0, 0.8) if up else (0.2, 1.0)
    pole(at(a), at(b), 0.0145, 0.013, bend=0.006, lo=1.8, hi=2.3)
    if kind == 'fork':
        for s in (-1, 0, 1): bar([at(0.78), at(0.82, s * 0.05, 0.01), at(0.88, s * 0.07, 0.02), at(1.0, s * 0.075, 0.03)], [0.007, 0.0065, 0.006, 0.0025])
    if kind == 'rake': plank((0.36, 0.03, 0.035), at(0.82), (-slope, 0, 0), b=0.005, lo=1.8, hi=2); [bar([at(0.82, -0.16 + k * 0.04), at(0.82, -0.16 + k * 0.04, 0.08)], [0.005, 0.003], 'oak', 6, 2) for k in range(9)]
    if kind == 'shovel': o = grid('blade', 12, 12, lambda q, v: at(0.79 + v * 0.2, (q - 0.5) * 0.21 * (1 - 0.5 * v ** 4) * (0.75 + 0.25 * min(1, v * 6)), 0.03 * (1 - (2 * q - 1) ** 2) - 0.01), 'iron polish=0.2', (0.2, 0.28), thick=0.004); tint(o, (2.4, 2.2, 2)); stained(o, 0.6, 9)
    if kind == 'hoe': bar([at(0.79), at(0.82, 0, 0.03), at(0.81, 0, 0.09)], 0.007); o = slab(at_('blade'), (0.15, 0.1, 0.005), at(0.785, 0, 0.1), (0.5, 0, 0), 'iron', bevel=0.002); tint(o, (2.2,) * 3)
    if kind == 'broom':
        lashing(at(0.22), 0.026, 'y', 5, 0.005); 
        for i in range(90): q = i * 2.4; r = math.sqrt((i + 0.5) / 90); o = None; pts = [at(0.26, math.cos(q) * 0.012 * r, math.sin(q) * 0.012 * r), at(0.2, math.cos(q) * 0.024 * r, math.sin(q) * 0.024 * r), at(0.0, math.cos(q) * 0.075 * r + u(-.01, .01), math.sin(q) * 0.055 * r)]; o = tube(at_('twig'), [(p[0], max(p[1], 0.004), p[2]) for p in pts], [0.0025, 0.0025, 0.0015], mat='straw', around=3, steps=1); uv_box(o); k = u(0.3, 0.75); tint(o, (k, k * 0.9, k * 0.8))
@node('tools')
def _(): tool(-0.35, 'fork', 0.16, 0.06, 1.5); tool(0.0, 'shovel', 0.18, -0.05, 1.35); tool(0.32, 'rake', 0.15, 0.08, 1.55)
@node('broom')
def _(): tool(0, 'broom', 0.18, 0.05, 1.35)
@node('hoe')
def _(): tool(-0.12, 'hoe', 0.17, 0.06, 1.4); tool(0.16, 'broom', 0.2, -0.05, 1.3)
@node('ladder')
def _():
    """Leaning on a wall at z 0."""
    L = 2.6; s_ = 0.13
    for s in (-1, 1): pole((s * 0.2, 0, L * s_ + 0.03), (s * 0.165, L * 0.99, 0.03), 0.024, 0.02, bend=0.008, lo=1.6, hi=1.8)
    for k in range(8): t = 0.09 + k * 0.117; x = 0.2 - 0.035 * t; y = L * 0.99 * t; z = L * s_ * (1 - t) + 0.03; pole((-x - 0.02, y, z), (x + 0.02, y, z), 0.0135, bend=0.003, lo=1.6, hi=2, around=8)
@node('hayheap')
def _(): hay((0.55, 0.42, 0.3), (0, -0.01, 0), 900, 1); strewn(0.9, 0.6, 160)
@node('haybale')
def _():
    """Hay pressed into a bundle and corded."""
    o = slab(at_('bale'), (0.78, 0.38, 0.36), (0, 0.19, 0), mat='straw', bevel=0.05, cuts=14, segments=3); o = subdivide(o, 1); jitter(o, 0.03, 9, 3); uv_box(o); tint(o, (0.6, 0.56, 0.48)); shade(o, 80)
    def st(i): f = R.randrange(3); return (u(-.36, .3), 0.385, u(-.17, .17), u(-.5, .5), u(-.05, .15)) if f == 0 else (u(-.36, .3), u(0.03, .36), R.choice((-1, 1)) * 0.183, u(-.4, .4), u(-.4, .4)) if f == 1 else (R.choice((-1, 1)) * u(.38, .4), u(.05, .35), u(-.16, .16), u(0, 6), u(-.7, .7))
    straws(620, st, 0.17); [rope([(x, 0.4 if 0 < a < PI else -0.0, 0) if 0 else (x + 0.004 * math.sin(a * 3), 0.19 + math.copysign(min(1, abs(math.sin(a)) * 1.35), math.sin(a)) * 0.205, math.copysign(min(1, abs(math.cos(a)) * 1.35), math.cos(a)) * 0.194) for a in (2 * PI * i / 28 for i in range(29))], 0.006, 0.75, 6, 2) for x in (-0.2, 0.2)]
@node('strewn')
def _(): strewn(1.2, 0.8, 260)
@node('basketstack')
def _():
    for k in range(3): weave((0.01 * k, k * 0.075, 0), 0.17, 0.22, 0.17, 8, ['#8a6a3a', '#7a5a30', '#9a7a48'][k])
@node('pots')
def _(): jar((-0.2, 0, 0), 0.13, 0.34, '#6f5a40'); jar((0.09, 0, 0.03), 0.1, 0.26, '#40544c', False); jar((0.02, 0, 0.2), 0.065, 0.15, '#7d4a2c', False); jar((0.28, 0, -0.03), 0.115, 0.42, '#8a5a3a')
@node('stool')
def _():
    o = lathe(at_('seat'), [(0.001, 0), (0.15, 0), (0.165, 0.01), (0.165, 0.03), (0.15, 0.04), (0.001, 0.034)], (0, 0.4, 0), mat='oak', around=36, caps=False); uv_box(o); wear(o, 0.3, 0.3); tint(o, (1.6, 1.5, 1.4)); [pole((math.cos(a) * 0.17, 0, math.sin(a) * 0.17), (math.cos(a) * 0.1, 0.41, math.sin(a) * 0.1), 0.017, 0.02, bend=0.003, lo=1.4, hi=1.8) for a in (0.3, 2.4, 4.5)]
@node('logseat')
def _():
    """A trunk to sit on, along x."""
    log((0, 0.16, 0), 1.15, 0.16, 'x', name='trunk'); [log((s * 0.4, 0.03, 0.02), 0.34, 0.045, 'z') for s in (-1, 1)]; [ (o := ball(at_('moss'), (0.12, 0.02, 0.07), (x, 0.31, z), mat='moss', detail=3), jitter(o, 0.03, 14, k), tint(o, (0.9, 1, 0.6))) for k, (x, z) in enumerate(((-0.4, -0.03), (0.44, 0.04)))]

# ---- round the fire ----
@node('brazier')
def _():
    """A fire basket of iron straps on three legs, its bowl full of ash and half burnt logs."""
    n = 14; r0, r1, y0, y1 = 0.2, 0.33, 0.36, 0.7
    for i in range(n): a = 2 * PI * i / n; c, s = math.cos(a), math.sin(a); bar([(c * 0.03, y0 - 0.005, s * 0.03), (c * r0, y0, s * r0), (c * (r0 + 0.07), y0 + 0.12, s * (r0 + 0.07)), (c * r1, y1, s * r1), (c * (r1 + 0.028), y1 + 0.055, s * (r1 + 0.028)), (c * (r1 + 0.05), y1 + 0.05, s * (r1 + 0.05))], [0.009, 0.0095, 0.009, 0.009, 0.007, 0.005], bright=1.5)
    for y, r, h in ((y0 + 0.02, 0.212, 0.028), (y0 + 0.17, 0.292, 0.024), (y1 - 0.01, 0.336, 0.036)): hoop(r, h, (0, y, 0), t=0.007, bright=1.6, around=56)
    p = lathe(at_('pan'), [(0.001, y0 + 0.004), (r0 * 0.97, y0 + 0.004), (0.255, y0 + 0.12), (0.27, y0 + 0.17), (0.262, y0 + 0.17), (0.24, y0 + 0.12), (0.001, y0 + 0.09)], mat='iron', around=40, caps=False); tint(p, (0.9, 0.85, 0.8))
    for i in range(3):
        a = 0.5 + i * 2.094; c, s = math.cos(a), math.sin(a); bar([(c * 0.31, 0.62, s * 0.31), (c * 0.27, 0.36, s * 0.27), (c * 0.25, 0.2, s * 0.25), (c * 0.33, 0.02, s * 0.33), (c * 0.39, 0.008, s * 0.39)], [0.015, 0.016, 0.016, 0.015, 0.011], around=10, bright=1.6)
    hoop(0.262, 0.02, (0, 0.17, 0), t=0.006, bright=1.5)
    ash = grid('ash', 40, 8, lambda a, v: (math.cos(a * 2 * PI) * 0.27 * (1 - v), 0.515 + 0.05 * v + 0.02 * mnoise.noise(Vector((math.cos(a * 6.28) * 4 * (1 - v), math.sin(a * 6.28) * 4 * (1 - v), 2))), -math.sin(a * 2 * PI) * 0.27 * (1 - v)), 'plaster', (1, 0.3), wrap=True); tint(ash, (1.1, 1.4, 1.9))
@node('embers')
def _():
    """Charred logs with fire in their cracks, and coals between them."""
    def burnt(o, hot, scale=26):
        me = o.data; me.materials.append(material('rock glow=9')); m = mean('bark')
        for f in me.polygons:
            c = f.center; k = mnoise.fractal(Vector(c) * scale, 1, 2, 3)
            if abs(k) < 0.05 * hot or (c.z < 0.6 and mnoise.noise(Vector(c) * 13) > 0.35 - 0.3 * hot): f.material_index = 1
        col = {0: (0.16, 0.14, 0.14), 1: (4.4, 1.05, 0.2)}
        k = np.ones((len(me.loops), 3), np.float32)
        for f in me.polygons:
            for l in f.loop_indices: k[l] = col[f.material_index]
        kit._mul(o, k)
    for i, (a, tilt, off, y) in enumerate(((0.2, 0.06, -0.07, 0.6), (0.35, -0.05, 0.08, 0.605), (1.8, 0.1, -0.05, 0.69), (1.6, -0.14, 0.09, 0.7), (0.9, 0.35, 0.0, 0.77))):
        d = (math.cos(a) * math.cos(tilt), math.sin(tilt), math.sin(a) * math.cos(tilt)); s = (-d[2], 0, d[0]); L = u(0.4, 0.5); c = (s[0] * off, y, s[2] * off); r = u(0.043, 0.056)
        up = (d[1] * s[2] - d[2] * s[1], d[2] * s[0] - d[0] * s[2], d[0] * s[1] - d[1] * s[0]); n1 = math.hypot(*s); s1 = [x / n1 for x in s]; n2 = math.hypot(*up); u1 = [x / n2 for x in up]
        def fn(a, v, d=d, s1=s1, u1=u1, c=c, L=L, r=r): w = a * 2 * PI; e = min(1, min(v, 1 - v) * 40) ** 0.5; return [c[k] + d[k] * L * (v - 0.5) + (s1[k] * math.cos(w) + u1[k] * math.sin(w)) * r * e for k in range(3)]
        o = grid('burning', 40, 64, fn, 'bark', (0.4, 0.5), wrap=True); jitter(o, 0.016, 14, i); burnt(o, 0.8); shade(o, 45)
    for i in range(46):
        a = i * 2.4; q = math.sqrt((i + 0.5) / 46) * 0.23; o = ball(at_('coal'), (u(.022, .036),) * 3, (math.cos(a) * q, 0.555 + 0.045 * (1 - q * 4) + u(0, .012), math.sin(a) * q), mat='rock glow=6' if i % 3 else 'rock', detail=2); jitter(o, 0.02, 22, i); uv_box(o); tint(o, (R.choice([1.8, 2.8, 4]), u(.3, .8), 0.08) if i % 3 else (0.3, 0.27, 0.27)); shade(o, 50)
@node('kettle')
def _():
    """An iron crane stuck beside the fire (at 0) that holds a pot over its edge. x and z are from the middle of the fire."""
    x, z = -0.62, 0.28; bar([(x, 0, z), (x, 0.7, z), (x + 0.005, 1.5, z)], 0.014, around=10, bright=1.7); [bar([(x, 0.03, z), (x + math.cos(a) * 0.12, 0.012, z + math.sin(a) * 0.12)], [0.012, 0.007], around=8) for a in (0.5, 2.6, 4.7)]
    bar([(x, 1.44, z), (x + 0.25, 1.47, z - 0.1), (x + 0.5, 1.455, z - 0.2), (x + 0.55, 1.47, z - 0.22)], 0.011, around=10, bright=1.7); bar([(x, 1.15, z), (x + 0.12, 1.3, z - 0.05), (x + 0.3, 1.455, z - 0.12)], 0.009, bright=1.7)
    px, pz = x + 0.47, z - 0.19; bar([(px, 1.475, pz), (px, 1.47, pz + 0.018), (px, 1.43, pz + 0.01), (px, 1.37, pz), (px, 1.34, pz + 0.012), (px, 1.32, pz)], 0.005)
    r = 0.13; Y = 1.02; o = lathe(at_('pot'), [(0.001, 0), (r * 0.6, 0.008), (r * 0.93, 0.05), (r, 0.1), (r * 0.92, 0.15), (r * 0.84, 0.17), (r * 0.98, 0.186), (r * 0.98, 0.192), (r * 0.8, 0.176), (r * 0.86, 0.15), (r * 0.9, 0.1), (0.001, 0.09)], (px, Y, pz), mat='iron', around=36, caps=False); tint(o, (1.3, 1.2, 1.15)); stained(o, 0.5, 12)
    st = lathe(at_('stew'), [(r * 0.87, 0), (0.001, 0.004)], (px, Y + 0.145, pz), mat='plain wet=0.8', around=30, caps=False); tint(st, as_('plain', '#5a341c')); [tint(uvs(ball(at_('bit'), (0.014, 0.008, 0.011), (px + math.cos(k * 2.4) * 0.08 * math.sqrt(k / 9), Y + 0.148, pz + math.sin(k * 2.4) * 0.08 * math.sqrt(k / 9)), mat='plain', detail=2)), as_('plain', ['#a8622a', '#8a8a4a', '#b09a6a'][k % 3])) for k in range(1, 9)]
    bar([(px + math.cos(a) * r * 0.97, Y + 0.17 + math.sin(a) * 0.145, pz) for a in (PI * i / 12 for i in range(13))], 0.0055, around=6); pole((px + 0.03, Y + 0.12, pz - 0.02), (px + 0.13, Y + 0.33, pz - 0.05), 0.007, 0.009, bend=0.002, lo=2, hi=2.2, around=8)
@node('supper')
def _():
    """On a log round by the fire: mugs, bread and a bowl."""
    log((0, 0.14, 0), 0.28, 0.17, 'y', name='stump'); tankard((-0.07, 0.285, 0.04)); tankard((0.08, 0.285, 0.08)); l = loaf(0.17, 0.045); place(l, (0.02, 0.32, -0.07), (0, 0.4, 0))
    o = lathe(at_('jug'), [(0.001, 0), (0.05, 0), (0.075, 0.05), (0.07, 0.1), (0.035, 0.15), (0.036, 0.185), (0.044, 0.195), (0.034, 0.19), (0.03, 0.15), (0.001, 0.14)], (0.24, 0, 0.06), mat='clay', around=28, caps=False); tint(o, (0.45, 0.42, 0.4)); bar([(0.275, 0.17, 0.06), (0.325, 0.16, 0.06), (0.33, 0.1, 0.06), (0.305, 0.07, 0.06)], 0.008, 'clay', bright=0.45)
@node('firelogs')
def _(): stack([5, 4, 3], 0.055, 0.34); axe((0.0, 0.0, 0.0)) if 0 else None

# ---- music ----
def strings(n, w0, w1, y0, y1, z0, z1): [bar([(w0 * (i / (n - 1) - 0.5), y0, z0), (w1 * (i / (n - 1) - 0.5), y1, z1)], 0.0007, 'bone', 4, 1.1) for i in range(n)]
@node('lute', light=0.35)
def _():
    """Facing +z, its neck up along y. The belly is made of ribs of two woods."""
    out = lambda t: 0.135 * math.sin(PI * min(1, t ** 0.72 * 0.93 + 0.02)) ** 0.8 * (1 - 0.35 * t) * 1.12 + 0.012 * t; L0, L1 = -0.165, 0.185
    def back(a, v): w = max(0.001, out(v)); q = PI * a; rib = 1 + 0.02 * abs(math.sin(q * 11 / 2 * 1.0)); return (math.cos(q) * w, L0 + (L1 - L0) * v, 0.05 - math.sin(q) * w * 0.98 * rib)
    o = grid('ribs', 44, 24, back, 'walnut', (0.4, 0.35)); paint(o, lambda p, i: (2.7, 2.2, 1.7) if (i % 44) // 4 % 2 else (1.4, 1.1, 0.9)); shade(o, 60)
    f = grid('face', 20, 30, lambda a, v: ((a - 0.5) * 2 * max(0.001, out(v)), L0 + (L1 - L0) * v, 0.0525), 'oak', (0.27, 0.35)); paint(f, lambda p, i: (4.2, 4.6, 4.6)); f.data.flip_normals() if f.data.polygons[300].normal.y > 0 else None; [bar([(s * out(k / 20), L0 + (L1 - L0) * k / 20, 0.053) for k in range(21)], 0.0022, 'walnut', 5, 0.8) for s in (-1, 1)]
    for r_, k in ((0.036, 0.35), (0.031, 1.6), (0.026, 0.3)): q = lathe(at_('rose'), [(0.001, 0), (r_, 0), (r_, 0.0006), (0.001, 0.0006)], (0, 0.045, 0.0533 + (0.036 - r_) * 0.02), (PI / 2, 0, 0), 'walnut', 30); tint(q, (k, k, k))
    for a in range(8): bar([(math.cos(a * PI / 4) * 0.004, 0.045 + math.sin(a * PI / 4) * 0.004, 0.0545), (math.cos(a * PI / 4 + 0.5) * 0.026, 0.045 + math.sin(a * PI / 4 + 0.5) * 0.026, 0.0545)], 0.0013, 'oak', 4, 2.4)
    n = slab(at_('neck'), (0.046, 0.36, 0.022), (0, 0.345, 0.043), mat='walnut', bevel=0.008, segments=3); uv_box(n); tint(n, (1.3, 1.1, 1)); b = slab(at_('board'), (0.044, 0.42, 0.004), (0, 0.315, 0.056), mat='wood', bevel=0.001); uv_box(b); tint(b, (1.6, 1.6, 1.8)); [bar([(-0.023, 0.2 + (1 - 0.944 ** k) * 0.62, 0.0585), (0.023, 0.2 + (1 - 0.944 ** k) * 0.62, 0.0585)], 0.0011, 'bone', 5, 0.9) for k in range(1, 9)]
    h = plank((0.044, 0.15, 0.018), (0, 0.565, 0.005), (-0.9, 0, 0), 'walnut', b=0.004, warp=0, lo=1.1, hi=1.2); 
    for k in range(4):
        for s in (-1, 1): y = 0.535 + k * 0.018; z = 0.033 - k * 0.0235; bar([(0, y, z), (s * 0.034, y, z)], 0.0032, 'wood', 6, 3); q = ball(at_('peg'), (0.008, 0.0045, 0.0085), (s * 0.04, y, z), mat='wood', detail=2); tint(q, (3, 3, 3))
    br = slab(at_('bridge'), (0.09, 0.012, 0.009), (0, -0.075, 0.058), mat='wood', bevel=0.003); tint(br, (2.5, 2.4, 2.4)); strings(7, 0.056, 0.034, -0.073, 0.525, 0.064, 0.0605)
@node('busker')
def _():
    """What lies at the player's feet: a cap with coins, a drum and a fiddle against the wall behind (at z 0.75)."""
    o = grid('cap', 40, 12, lambda a, v: (math.cos(a * 2 * PI) * (0.075 + 0.055 * min(1, v * 1.6)) * (1 + 0.06 * math.sin(a * 13)), 0.01 + 0.075 * max(0, v * 1.35 - 0.1) - 0.05 * max(0, v - 0.75), -math.sin(a * 2 * PI) * (0.07 + 0.045 * min(1, v * 1.6))), 'cloth', (0.7, 0.15), wrap=True, thick=0.006); dye(o, '#4a2a2c'); d = lathe(at_('in'), [(0.001, 0.012), (0.085, 0.012)], mat='cloth', around=24, caps=False); tint(d, (0.3, 0.25, 0.25)); d.scale[1] = 0.85
    for k in range(9): a = k * 2.4; c = tint(lathe(at_('coin'), [(0.0125, 0), (0.0135, 0.001), (0.0135, 0.002), (0.0125, 0.003), (0.001, 0.003)], (math.cos(a) * 0.045 * (k / 9) ** 0.5, 0.015 + 0.002 * k, math.sin(a) * 0.045 * (k / 9) ** 0.5), (u(-.3, .3), 0, u(-.3, .3)), 'gold' if k % 3 else 'copper', 14, caps=False), (0.7,) * 3)
    X, Z = -0.08, 0.42; staves((X, 0.0, Z), 0.125, 0.125, 0.22, 16, bright=2.2, t=0.008); [hoop(0.126, 0.022, (X, y, Z), t=0.005, mat='oak', bright=1.2) for y in (0.02, 0.2)]; s = lathe(at_('skin'), [(0.127, 0.21), (0.124, 0.222), (0.001, 0.22)], (X, 0, Z), mat='bone', around=36, caps=False); stained(s, 0.4, 14, 2); tint(s, (0.85, 0.8, 0.75))
    for i in range(12): a = 2 * PI * i / 12; b = a + PI / 12; bar([(X + math.cos(a) * 0.13, 0.19, Z + math.sin(a) * 0.13), (X + math.cos(b) * 0.13, 0.03, Z + math.sin(b) * 0.13), (X + math.cos(b) * 0.13, 0.03, Z + math.sin(b) * 0.13), (X + math.cos(a + PI / 6) * 0.13, 0.19, Z + math.sin(a + PI / 6) * 0.13)], 0.0025, 'straw', 5, 0.8, 1)
    [pole((X - 0.06, 0.228, Z + s * 0.03), (X + 0.16, 0.245, Z - s * 0.05), 0.005, 0.006, bend=0.001, lo=2.2, hi=2.4, around=8) for s in (-1, 1)]
    before = set(bpy.data.objects); w = lambda t: 0.075 + 0.024 * math.cos(t * 2 * PI) * (1 if t < 0.5 else 0.7) - 0.018 * math.exp(-((t - 0.52) / 0.09) ** 2); pts = [(w(k / 30) * math.sqrt(max(0, 1 - abs(2 * k / 30 - 1) ** 5)), 0.3 * k / 30) for k in range(31)]; body = outline(at_('fiddle'), pts + [(-x, y) for x, y in reversed(pts[1:-1])], 0.045, mat='walnut', bevel=0.007); uv_box(body); tint(body, (2.4, 1.5, 0.9))
    [bar([(s * 0.032, 0.1, 0.0236), (s * 0.026, 0.13, 0.0236), (s * 0.032, 0.16, 0.0236)], 0.0018, 'wood', 5, 0.3) for s in (-1, 1)]; plank((0.024, 0.17, 0.018), (0, 0.375, 0.012), mat='wood', b=0.003, warp=0, lo=2.2, hi=2.4); bar([(0, 0.455, 0.01), (0, 0.49, 0.0), (0, 0.505, -0.018), (0, 0.49, -0.024), (0, 0.482, -0.01)], 0.009, 'walnut', 8, 1.8); plank((0.036, 0.022, 0.004), (0, 0.125, 0.035), b=0.001, warp=0, cuts=0, lo=3, hi=3.2); strings(4, 0.024, 0.014, 0.06, 0.455, 0.028, 0.024); bar([(0.1, 0.0, 0.03), (0.12, 0.3, 0.035), (0.13, 0.62, 0.02)], 0.004, 'oak', 8, 2.2); bar([(0.108, 0.02, 0.03), (0.135, 0.61, 0.022)], 0.0022, 'bone', 5, 1)
    m = Matrix.Translation(V((0.2, 0.01, 0.56))) @ turned((0.27, PI, 0))
    for o in set(bpy.data.objects) - before: o.matrix_world = m @ o.matrix_world

# ---- the yard ----
@node('coop')
def _():
    """The hen house, its hole and ramp towards -z. Its roof lies just under where snow is put."""
    w, d = 0.78, 0.56
    for s in (-1, 1): [plank((w, 0.092, 0.018), (0, 0.27 + k * 0.095, s * d / 2), b=0.003, cuts=5, lo=1.0, hi=1.7) for k in range(5) if s > 0 or k > 3]; [plank((0.018, 0.092, d), (s * w / 2, 0.27 + k * 0.095, 0), b=0.003, lo=1.0, hi=1.7) for k in range(5)]; outl = outline(at_('gable'), [(-d / 2, 0), (d / 2, 0), (0, 0.19)], 0.018, (s * w / 2, 0.695, 0), (0, PI / 2, 0), 'oak', 0.002); uv_box(outl); tint(outl, (1.4, 1.3, 1.2))
    for k in range(4): h = 0.092; [plank((q, h, 0.018), (x, 0.27 + k * 0.095, -d / 2), b=0.003, lo=1, hi=1.7) for x, q in ((-0.19, 0.4), (0.33, 0.12))]
    for x in (-w / 2 + 0.02, 0.02, 0.27, w / 2 - 0.02): plank((0.035, 0.42, 0.025), (x, 0.44, -d / 2 - 0.012), b=0.004)
    dark = slab(at_('inside'), (w - 0.03, 0.44, 0.01), (0, 0.46, -0.1), mat='wood'); tint(dark, (0.5, 0.5, 0.5)); plank((w - 0.02, 0.02, d - 0.02), (0, 0.225, 0), b=0.003); straws(110, lambda i: (0.14 + u(-.13, .13), 0.245 + u(0, .03), -0.22 + u(-.1, .08), u(0, 6), u(-.1, .5)), 0.12)
    for x in (-1, 1): [pole((x * 0.35, 0, z), (x * 0.35, 0.72, z), 0.026, bend=0.006, lo=1, hi=1.4) for z in (-0.25, 0.25)]
    for s in (-1, 1):
        for r in range(4):
            for k in range(9): t = (r + 0.5) / 4; plank((0.098 + u(-.006, .004), 0.011, 0.155), (-0.43 + 0.052 + k * 0.095 + (r % 2) * 0.012, 0.815 + 0.13 - t * 0.272 + 0.004 * (k % 2), s * (0.005 + t * 0.37)), (s * 0.55, u(-.02, .02), 0), 'greywood', b=0.002, cuts=0, warp=0, lo=0.55, hi=1.15)
    plank((0.9, 0.03, 0.07), (0, 0.952, 0), mat='greywood', b=0.008, lo=0.7, hi=0.8)
    plank((0.2, 0.016, 0.52), (0.14, 0.105, -0.5), (-0.45, 0, 0), b=0.003, lo=1.4, hi=1.5); [plank((0.2, 0.014, 0.02), (0.14, 0.035 + k * 0.0415, -0.68 + k * 0.086), (-0.45, 0, 0), b=0.003, cuts=0, warp=0, lo=1.7, hi=1.9) for k in range(5)]
    dr = [plank((0.115, 0.3, 0.014), (0.02 - 0.06 - k * 0.0, 0.0, 0), b=0.002) for k in range(0)]; bar([(0.27, 0.55, -0.31), (0.3, 0.55, -0.315)], 0.006); plank((0.2, 0.31, 0.014), (0.375, 0.42, -0.36), (0, 1.0, 0), b=0.003, lo=1.4, hi=1.6); plank((0.05, 0.05, 0.3), (-0.2, 0.68, -0.33), b=0.004) if 0 else None
    weave((-0.24, 0, -0.42), 0.1, 0.13, 0.07, 5); straws(50, lambda i: (-0.24 + R.gauss(0, .05), 0.05, -0.42 + R.gauss(0, .05), u(0, 6), u(0, .5)), 0.09)
@node('feeder')
def _():
    """A trough for the hens with scattered corn."""
    [plank((0.6, 0.012, 0.09), (0, 0.055, s * 0.03), (s * 0.75, 0, 0), b=0.003, lo=1.3, hi=1.6) for s in (-1, 1)]; [plank((0.02, 0.1, 0.14), (s * 0.3, 0.05, 0), b=0.004, lo=1.1, hi=1.4) for s in (-1, 1)]; g = grid('feed', 40, 4, lambda a, v: ((a - 0.5) * 0.58, 0.052 + 0.01 * mnoise.noise(Vector((a * 30, v * 4, 1))), (0.5 - v) * 0.06), 'straw', (0.6, 0.06)); tint(g, (1.1, 1, 0.8))
    for i in range(90): o = ball(at_('corn'), (0.0055, 0.0035, 0.0045), (R.gauss(0, 0.3), 0.004, R.gauss(0, 0.2)), mat='plain', detail=1); tint(o, as_('plain', '#c99a3a'))
@node('well')
def _():
    """A round stone well under a small shingled roof."""
    r0, r1 = 0.34, 0.5; rows = 5
    for j in range(rows):
        n = 12; hh = 0.15
        for i in range(n):
            a0 = 2 * PI * (i + (j % 2) * 0.5) / n + u(0.01, 0.03); a1 = 2 * PI * (i + 1 + (j % 2) * 0.5) / n - u(0.01, 0.03); R1 = r1 + u(-.015, .02); y0 = j * hh + 0.006; y1 = (j + 1) * hh - 0.006 + u(-.004, .006); vs = []
            for a in (a0, (a0 + a1) / 2, a1):
                for q in (r0, R1): vs += [(math.cos(a) * q, y0, math.sin(a) * q), (math.cos(a) * q, y1, math.sin(a) * q)]
            fs = []
            for k in range(2): b = k * 4; fs += [(b, b + 4, b + 5, b + 1), (b + 2, b + 3, b + 7, b + 6), (b + 1, b + 5, b + 7, b + 3), (b, b + 2, b + 6, b + 4)]
            fs += [(0, 1, 3, 2), (8, 10, 11, 9)]; o = from_mesh(at_('stone'), vs, fs, 'rock', smooth=False); bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free(); bevel(o, 0.016, 2, 40); o = subdivide(o, 1, True); jitter(o, 0.022, 9, i + j * 13); shade(o, 50); uv_box(o); k = u(0.75, 1.4); tint(o, (k, k * 1.02, k * 1.05)); grime(o, 0.35, 0.45)
    mortar = lathe(at_('mortar'), [(r1 - 0.03, 0), (r1 - 0.03, 0.73), (r0 + 0.02, 0.73), (r0 + 0.02, 0)], mat='plaster', around=40, caps=False); tint(mortar, (0.8, 0.9, 1)); w = lathe(at_('water'), [(r0 + 0.03, 0.22), (0.001, 0.22)], mat='plain wet=1', around=30, caps=False); tint(w, as_('plain', '#0c1214'))
    for i in range(10): a = 2 * PI * i / 10; a1 = a + 2 * PI / 10 - 0.03; o = from_mesh(at_('cap'), [(math.cos(b) * q, y, math.sin(b) * q) for b in (a, (a + a1) / 2, a1) for q in (r0 - 0.03, r1 + 0.045) for y in (0.745, 0.815)], [(0, 1, 5, 4), (4, 5, 9, 8), (2, 6, 7, 3), (6, 10, 11, 7), (1, 3, 7, 5), (5, 7, 11, 9), (0, 4, 6, 2), (4, 8, 10, 6), (0, 2, 3, 1), (8, 9, 11, 10)], 'rock', smooth=False); bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free(); bevel(o, 0.014, 2, 40); o = subdivide(o, 1, True); jitter(o, 0.016, 8, i); shade(o, 50); uv_box(o); k = u(1.1, 1.6); tint(o, (k, k, k))
    for s in (-1, 1): plank((0.09, 1.95, 0.09), (s * 0.44, 0.98, 0), b=0.012, cuts=5, lo=1, hi=1.3); plank((0.06, 0.4, 0.05), (s * 0.44, 1.75, 0.15), (-0.7, 0, 0), b=0.008); plank((0.06, 0.4, 0.05), (s * 0.44, 1.75, -0.15), (0.7, 0, 0), b=0.008)
    d = lathe(at_('drum'), [(0.055, -0.34), (0.06, -0.33), (0.06, 0.33), (0.055, 0.34)], (0, 1.35, 0), (0, 0, PI / 2), 'oak', 20); tint(d, (1.4, 1.3, 1.2)); bar([(-0.5, 1.35, 0), (0.56, 1.35, 0), (0.575, 1.35, 0), (0.58, 1.3, 0.05), (0.585, 1.2, 0.14), (0.6, 1.19, 0.15), (0.72, 1.19, 0.15)], 0.013, around=10, steps=3)
    rope([(math.sin(k * 0.12) * 0.12, 1.35 + math.cos(k * 0.75) * 0.07, math.sin(k * 0.75) * 0.07) for k in range(90)], 0.009, 0.7, 6, 1); rope([(0.03, 1.33, 0.07), (0.03, 1.2, 0.07), (0.03, 1.13, 0.07)], 0.009, 0.7); bucket_at((0.03, 0.79, 0.07), 0.12, 0.23, up=True)
    for s in (-1, 1):
        for r in range(6):
            for k in range(11): t = (r + 0.5) / 6; plank((0.112 + u(-.008, .003), 0.013, 0.16), (-0.6 + 0.05 + k * 0.111 + (r % 2) * 0.03, 2.27 - t * 0.44 + 0.004 * (k % 2), s * (0.01 + t * 0.56)), (s * 0.55, u(-.03, .03), 0), 'greywood', b=0.002, cuts=0, warp=0, lo=0.5, hi=1.2)
    plank((1.3, 0.05, 0.05), (0, 2.23, 0), b=0.008); plank((1.28, 0.035, 0.09), (0, 2.3, 0), mat='greywood', b=0.01, lo=0.7, hi=0.8)

# ---- hung across ----
def garment(kind, x, y, c, seed):
    """Hanging from the line by pegs. y is the line there."""
    W, H = {'sheet': (0.8, 0.85), 'shirt': (0.46, 0.62), 'towel': (0.36, 0.5), 'trousers': (0.4, 0.78), 'apron': (0.42, 0.6)}[kind]; n = lambda *q: mnoise.noise(Vector((*q, seed)))
    def half(t):
        if kind == 'shirt': return 1.0
        return 1.0
    def fn(a, v):
        s = (a - 0.5) * 2; w = W / 2
        if kind == 'trousers': w *= 1 - 0.12 * math.sin(v * PI)
        if kind == 'apron': w *= 0.65 + 0.35 * min(1, v * 3)
        fold = (0.02 + 0.03 * v) * math.sin(s * 7 + seed + 1.3 * n(s * 2, v * 2)) + 0.02 * n(s * 5, v * 4)
        dip = 0.03 * (1 - (abs(s) * 1.25 - 0.25) ** 2) * max(0, 1 - v * 2) if kind != 'shirt' else 0.0
        return (x + s * w, y - 0.012 - v * H - dip + 0.02 * s * s * v, fold)
    parts = [grid('washed', 34, 36, fn, 'linen', (W, H), thick=0.004)]
    if kind == 'shirt':
        for s in (-1, 1): parts.append(grid('sleeve', 14, 22, lambda a, v, s=s: (x + s * (W / 2 - 0.02 + 0.13 * math.sin(v * 1.3) + (a - 0.5) * 0.13 * (1 - v * 0.25)), y - 0.02 - v * 0.44 + (a - 0.5) * s * -0.05, 0.02 * math.sin(a * 6 + v * 5 + seed) + 0.012), 'linen', (0.13, 0.44), thick=0.004))
        parts.append(tint(grid('neck', 14, 4, lambda a, v: (x + (a - 0.5) * 0.15, y - 0.012 - v * 0.05 * math.sin(PI * a) - 0.0, 0.016 + 0.01 * v), 'linen', (0.15, 0.05), thick=0.003), (0.35, 0.33, 0.3)))
    if kind == 'trousers':
        o = parts[0]; bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.delete(bm, geom=[f for f in bm.faces if abs(f.calc_center_median().x - x) < 0.035 * ((y - 0.012 - f.calc_center_median().z) / H) and y - f.calc_center_median().z > 0.3], context='FACES'); bm.to_mesh(o.data); bm.free(); shade(o, 70)
    for o in parts: dye(o, c); stained(o, 0.2, 4, seed)
    for s in (-1, 1): plank((0.013, 0.06, 0.016), (x + s * W * 0.4, y - 0.012, 0.0), b=0.002, cuts=0, warp=0, lo=2.4, hi=3)
@node('washing')
def _():
    """Clothes on a line 6.9 long, hung about its middle."""
    line = lambda x: -0.16 * (1 - (x / 3.45) ** 2); rope([(x, line(x), 0) for x in (-3.45 + k * 0.69 for k in range(11))], 0.007, 0.8)
    for k, (kind, x, c) in enumerate((('towel', -2.75, '#8c8a70'), ('shirt', -2.05, '#b3a78e'), ('shirt', -1.2, '#54707c'), ('sheet', -0.25, '#b5ab98'), ('trousers', 0.55, '#6a5238'), ('apron', 1.15, '#7e4238'), ('sheet', 1.95, '#a89d88'), ('towel', 2.75, '#6d7650'))): garment(kind, x, line(x), c, k * 2.3)
def flags(L, y0, y1, sag, n, colors, size=0.2, z=0.0):
    f = lambda t: y0 + (y1 - y0) * t - math.sin(PI * t) * sag; rope([((t - 0.5) * L, f(t), z) for t in (k / 14 for k in range(15))], 0.006, 0.75, 6, 4)
    for i in range(n):
        t = (i + 0.5) / n; X = (t - 0.5) * L; Y = f(t); w, h = size * u(0.9, 1.05), size * 1.45 * u(0.92, 1.05); sd = u(0, 50); blow = u(-0.05, 0.07); sl = (f(t + 0.01) - f(t - 0.01)) / (0.02 * L)
        def fn(a, v): s = (a - 0.5) * (1 - v * 0.96); return (X + s * w, Y - 0.004 + s * w * sl - v * h, z + blow * v ** 1.5 + 0.022 * math.sin(a * 6 + v * 4 + sd) * v ** 0.6)
        o = grid('flag', 6, 7, fn, 'cloth', (w, h), thick=0.003); dye(o, colors[i % len(colors)]); stained(o, 0.45, 4, sd); b = grid('hem', 6, 1, lambda a, v: (X + (a - 0.5) * w * 1.02, Y + 0.006 - v * 0.024 + (a - 0.5) * w * sl, z + 0.001 + (0.006 if v else 0)), 'cloth', (w, 0.02), thick=0.012); dye(b, '#9a8a66')
FLAGS = ['#742f2a', '#a8843c', '#2f4f5c', '#5a6638', '#5f4468', '#b3a27a']
@node('bunting')
def _(): flags(13.1, 3.4, 3.4, 0.5, 34, FLAGS)
@node('crossing')
def _(): flags(7.4, 3.45, 4.15, 0.62, 21, FLAGS[::-1], 0.19)

# ---- the night market ----
def paper(kind, at, c, lit):
    r, h = ((0.13, 0.115), (0.095, 0.16), (0.12, 0.085))[kind]; ribs = 11
    def fn(a, v):
        e = (v - 0.5) * PI * 0.88; k = math.cos(e) ** 0.75; rib = 1 + 0.028 * abs(math.sin(v * ribs * PI)) - 0.02; w = a * 2 * PI; return (at[0] + math.cos(w) * r * k * rib, at[1] + math.sin(e) / math.sin(PI * 0.44) * h, at[2] - math.sin(w) * r * k * rib)
    o = grid('paper', 28, 44, fn, 'paper' + (' glow=6.5' if lit else ''), (2 * PI * r, 2 * h), wrap=True); dye(o, c)  # lit paper is dark and glows, so that a lamp close by does not bleach it
    tint(o, lambda p: ((lambda e: (0.22 + 0.36 * e, 0.17 + 0.36 * e, 0.12 + 0.34 * e))(math.exp(-((p[1] - at[1] + h * 0.35) / (h * 0.75)) ** 2)))) if lit else tint(o, (0.8, 0.78, 0.75))
    return r, h
def lampline(L, lit):
    global R
    R = random.Random(L)
    f = lambda t: 3 - math.sin(PI * t) * 0.32
    for i in range(6):
        t = (i + 0.5) / 6; X = (t - 0.5) * L; Y = f(t) - 0.2; k = R.randrange(3); r, h = paper(k, (X, Y, 0), ['#d8924a', '#c9683a', '#d9b06a', '#b8553a', '#d8a45a'][R.randrange(5)], lit)
        if not lit:
            for s in (-1, 1): o = lathe(at_('ring'), [(r * 0.2, -0.006), (r * 0.27, -0.006), (r * 0.27, 0.006), (r * 0.2, 0.006)], (X, Y + s * (h + 0.0), 0), mat='wood', around=20); tint(o, (3, 2.5, 2))
            rope([(X, f(t), 0), (X, Y + h, 0)], 0.003, 0.6, 5); rope([(X, Y - h, 0), (X + 0.004, Y - h - 0.06, 0)], 0.003, 0.6, 5); q = lathe(at_('tassel'), [(0.004, 0.06), (0.011, 0.05), (0.013, 0.0), (0.001, 0.002)], (X + 0.004, Y - h - 0.12, 0), mat='wool', around=12, caps=False); dye(q, '#7a2a22')
    if not lit: rope([((t - 0.5) * L, f(t), 0) for t in (k / 16 for k in range(17))], 0.0065, 0.45, 6, 4)
@node('line', 'line_long')
def _(i): lampline((4.8, 5.9)[i], False)
@node('papers', 'papers_long')
def _(i): lampline((4.8, 5.9)[i], True)
@node('linepost')
def _(): pole((0, 0, 0), (0, 3.08, 0), 0.05, 0.034, bend=0.02, n=8, around=14); lashing((0, 2.98, 0), 0.038, 'y', 7); [plank((0.05, 0.42, 0.05), (math.cos(a) * 0.12, 0.17, math.sin(a) * 0.05), (0, 0, math.cos(a) * 0.55), b=0.006) for a in (0, PI)]
@node('candles')
def _():
    """Tallow candles of every height on a slate, for the edge of a table."""
    s = slab(at_('slate'), (0.2, 0.012, 0.13), (0, 0.006, 0), mat='rock', bevel=0.003); 
    for k, (x, z, h, r) in enumerate(((-0.055, 0, 0.12, 0.02), (0.0, 0.025, 0.075, 0.022), (0.05, -0.012, 0.15, 0.018), (0.02, -0.035, 0.05, 0.024))): c = lathe(at_('candle'), [(r * 1.5, 0), (r * 1.1, 0.006), (r, h * 0.6), (r * 0.93, h - 0.004), (r * 0.6, h - 0.002), (0.001, h - 0.006)], (x, 0.012, z), mat='wax glow=0.3', around=18, caps=False); jitter(c, 0.006, 40, k); dye(c, '#cdb07c'); f = lathe(at_('flame'), [(0.001, 0), (0.007, 0.009), (0.008, 0.017), (0.004, 0.036), (0.001, 0.05)], (x, 0.012 + h, z), mat='plain glow=14', around=10, caps=False); tint(f, as_('plain', '#ffb45a'))
@node('slate')
def _():
    """A framed slate that hangs from the edge of a table, facing -z. The game writes on it."""
    before = set(bpy.data.objects); w, h = 0.3, 0.2; o = slab(at_('stone'), (w, h, 0.008), (0, 0, 0), mat='rock', bevel=0.001); tint(o, (0.12, 0.17, 0.2)); [plank((w + 0.05, 0.026, 0.018), (0, s * (h / 2 + 0.008), 0), b=0.003, warp=0.001, lo=1.6, hi=2) for s in (-1, 1)]; [plank((0.026, h, 0.018), (s * (w / 2 + 0.008), 0, 0), b=0.003, warp=0.001, lo=1.6, hi=2) for s in (-1, 1)]; [rope([(s * 0.13, h / 2 + 0.01, 0.004), (s * 0.12, h / 2 + 0.1, 0.028), (s * 0.12, h / 2 + 0.145, 0.045)], 0.0035, 0.7, 5) for s in (-1, 1)]
    m = Matrix.Translation(V((0, h / 2 + 0.02, 0))) @ turned((0.22, 0, 0))
    for o in set(bpy.data.objects) - before: o.matrix_world = m @ o.matrix_world
@node('tote')
def _():
    """Shopping that someone carries home, about its middle."""
    slats((0, -0.12, 0), (0.37, 0.18, 0.27)); l = loaf(0.27, 0.048); place(l, (-0.06, 0.07, 0.03), (0.35, 0.5, 0.25)); l = loaf(0.25, 0.045); place(l, (0.02, 0.09, -0.03), (0.2, 0.9, 0.2)); cabbage((0.1, -0.03, 0.05), 0.075); [place(tint(apple(), (0.9,) * 3), (x, 0.03, z), (0.4, x * 20, 0)) for x, z in ((-0.12, -0.07), (-0.07, -0.09), (0.12, -0.07), (0.06, -0.08))]
@node('signpost')
def _():
    """A market board on two legs, painted with a pair of scales; faces +z."""
    [pole((s * 0.36, 0, 0), (s * 0.35, 1.5, 0), 0.032, 0.026, bend=0.006) for s in (-1, 1)]; plank((0.66, 0.5, 0.03), (0, 1.12, 0), b=0.006, lo=1.2, hi=1.3)

@node('wheel_lean')
def _():
    """A spare wheel against a wall at z 0."""
    before = set(bpy.data.objects); wheel_parts(0.4, 10, 0.045)
    for o in set(bpy.data.objects) - before: o.matrix_world = Matrix.Translation(V((0, 0.395, 0.17))) @ turned((-0.26, 0, 0)) @ turned((0, PI / 2, 0)) @ o.matrix_world

if __name__ == '__main__':
    for q in QUEUE: go(*q)
    if only and os.environ.get('LOOK'):
        for n in SHOPS:
            for o in bpy.data.objects:
                if o.type == 'MESH': o.hide_render = o.name.split('/')[0] != n
            g = [o for o in bpy.data.objects if o.name == n][0]; c = np.array([tuple(g.matrix_world @ Vector(b)) for b in g.bound_box]); a, b = c.min(0), c.max(0); m = (a + b) / 2; far = float(np.linalg.norm(b - a)); m = (m[0], m[2], -m[1])
            preview(os.path.join(os.environ['LOOK'], n + '.png'), m, (m[0] + far * 0.5, m[1] + far * 0.32, m[2] + far * (-1.0 if n.startswith(('stall', 'coop', 'slate', 'wagon')) else 1.0)), (640, 480), 8, 45)
    elif not only: save('street')
