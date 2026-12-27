"""Many small pieces laid by the thousand: roof tiles, wall stones, timbers. Everything is gathered in plain arrays, so a whole house takes a second.
Used by town.py and trees.py, on top of kit.py. Game axes throughout."""
import json, math, os
import numpy as np
from kit import *

def mean_of(mat):
    f = os.path.join(MATS, mat.split(' ')[0] + '.json')
    return np.array(json.load(open(f))['mean'] if os.path.exists(f) else (1, 1, 1))
_means = {}
def paint(mat, hex_, k=1.0):
    """The vertex colour that makes a surface look like this on average."""
    if mat not in _means: _means[mat] = mean_of(mat)
    return np.array(linear(hex_)) / _means[mat] * k
unit = lambda v: np.asarray(v, float) / (np.linalg.norm(v) or 1)

class Yard:
    """Collects pieces of one node by material."""
    def __init__(self, seed=0): self.m = {}; self.rng = np.random.default_rng(seed); self.snow = None
    def put(self, mat, verts, faces, uvs, colour, smooth=False):
        """Points, faces as lists of point numbers, and a uv in metres for each point. One colour, or one for each point."""
        d = self.m.setdefault((mat, smooth), dict(v=[], f=[], uv=[], c=[], n=0)); verts = np.asarray(verts, float); n = d['n']
        d['v'].append(verts); d['uv'].append(np.asarray(uvs, float) / metres(mat)); c = np.asarray(colour, float); d['c'].append(np.broadcast_to(c, (len(verts), 3)) if c.ndim == 1 else c)
        d['f'] += [[i + n for i in f] for f in faces]; d['n'] += len(verts)
    def quad(self, mat, a, b, c, d, colour, long=0):
        """A flat piece, corners counted anticlockwise seen from its front."""
        p = np.array([a, b, c, d], float); u = unit(p[1] - p[0]); w = p - p[0]; n = unit(np.cross(p[1] - p[0], p[3] - p[0])); t = np.cross(n, u); s = self.rng.random(2) * 3
        uv = np.stack([w @ u, w @ t], 1); uv = uv[:, ::-1] if long else uv
        self.put(mat, p, [[0, 1, 2, 3]], uv + s, colour)
    def sheet(self, mat, grid, colour, smooth=True, uv=None, close=False):
        """Rows of points (rows, columns, 3); faces look towards (along columns) x (along rows)."""
        g = np.asarray(grid, float); r, c = g.shape[:2]; f = [[i * c + j, i * c + j + 1, (i + 1) * c + j + 1, (i + 1) * c + j] for i in range(r - 1) for j in range(c - 1)]
        if uv is None:
            a = np.concatenate([np.zeros((r, 1)), np.cumsum(np.linalg.norm(np.diff(g, axis=1), axis=2), 1)], 1); b = np.concatenate([np.zeros((1, c)), np.cumsum(np.linalg.norm(np.diff(g, axis=0), axis=2), 0)], 0); uv = np.stack([a, b], 2) + self.rng.random(2) * 3
        col = np.asarray(colour, float); self.put(mat, g.reshape(-1, 3), f, np.asarray(uv).reshape(-1, 2), col.reshape(-1, 3) if col.ndim == 3 else col, smooth)
    def beam(self, a, b, wide, deep, colour, out=(0, 0, -1), mat='oak', bend=0.0, seg=None, cham=0.18, ends=True, back=True, taper=1.0):
        """A squared timber from a to b with its edges cut, slightly bent and uneven. `out` is where its broad face looks."""
        a, b = np.asarray(a, float), np.asarray(b, float); ax = b - a; long = np.linalg.norm(ax); ax /= long; o = np.asarray(out, float); o = unit(o - ax * (o @ ax)); s = np.cross(ax, o); seg = seg or max(1, min(6, round(long / 0.55)))
        w, d = wide / 2, deep / 2; q = cham * min(w, d) * 2 * 0.5; ring = np.array([(-w, -d + q), (-w, d - q), (-w + q, d), (w - q, d), (w, d - q), (w, -d + q), (w - q, -d), (-w + q, -d)])
        r = self.rng; ph = r.random(4) * 9; pts, uv, col = [], [], []; per = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(np.vstack([ring, ring[:1]]), axis=0), axis=1))]); off = r.random(2) * 4; tone = 1 + (r.random() - 0.5) * 0.24
        for i in range(seg + 1):
            t = i / seg; mid = a + ax * long * t + s * math.sin(t * 3.1 + ph[0]) * bend + o * math.sin(t * 4.3 + ph[1]) * bend * 0.4; k = 1 + 0.05 * math.sin(t * long * 3 + ph[2]) * (bend > 0); k *= 1 + (taper - 1) * t
            for j in range(9):
                x, y = ring[j % 8] * k; pts.append(mid + s * x + o * y); uv.append((per[j] + off[0], long * t + off[1])); col.append(np.asarray(colour) * tone * (1.16 if j % 8 in (2, 3) else 1) * (0.9 + 0.2 * math.sin(t * long * 2.3 + ph[3] + j)))
        f = [[i * 9 + j, i * 9 + j + 1, (i + 1) * 9 + j + 1, (i + 1) * 9 + j] for i in range(seg) for j in range(8) if back or j not in (6,)]
        self.put(mat, pts, f, uv, np.array(col))
        if ends:
            for i, flip in ((0, 1), (seg, 0)):
                p = np.array(pts[i * 9:i * 9 + 8]); face = list(range(8)); self.put(mat, p, [face[::-1] if flip else face], ring + off, np.asarray(colour) * tone * 0.75)
    def stone(self, c, size, colour, mat='rock', right=(1, 0, 0), up=(0, 1, 0), round_=0.22, rough=0.05, back=False, fine=True):
        """A stone cut by hand. Its back is left open: it sits in a wall."""
        r = self.rng; x, y = unit(right), unit(up); z = np.cross(x, y); hx, hy, hz = np.asarray(size) / 2; n = 3 if fine else 2; t = np.linspace(-1, 1, n)
        nudge = r.normal(size=(3, 3, 3, 3)) * rough * min(size) ; tone = 1 + (r.random() - 0.5) * 0.4; warm = 1 + (r.random(3) - 0.5) * 0.08; off = r.random(2) * 5
        def at(u, v, w):
            p = np.array([u, v, w], float); edge = np.sort(np.abs(p))[::-1]; k = round_ * (edge[1] > 0.5) * (0.55 if edge[2] < 0.5 else 1.0); q = p * (1 - k * 0.5 * (np.abs(p) > 0.5)); i = [int(round(a)) + 1 for a in p]
            q = q * np.array([hx, hy, hz]) + nudge[i[0], i[1], i[2]] * (0.4 if edge[1] < 0.5 else 1); return np.asarray(c) + x * q[0] + y * q[1] + z * q[2]
        for ax, sg in ((2, 1), (0, 1), (0, -1), (1, 1), (1, -1)) + (((2, -1),) if back else ()):
            p, uv = [], []
            for b in t:
                for a in t:
                    q = [0, 0, 0]; q[ax] = sg; i, j = [(1, 2), (2, 0), (0, 1)][ax]; q[i], q[j] = (a * sg, b); p.append(at(*q)); uv.append((a * (hx, hy, hz)[i] + off[0], b * (hx, hy, hz)[j] + off[1]))
            f = [[i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j] for i in range(n - 1) for j in range(n - 1)]
            self.put(mat, p, f, uv, np.asarray(colour) * tone * warm, True)
    def wall(self, a, b, high, deep, colour, y0=0.0, size=(0.36, 0.2), holes=(), mat='rock', gap=0.014, quoin=0.0, rough=0.05, mortar='#5a5046', fine=True, vary=0.45):
        """Courses of stones along the ground from a to b (x, z), looking to the right of that way, clear of holes (from, to, bottom, top) in metres along it."""
        a, b = np.array([a[0], 0, a[1]], float), np.array([b[0], 0, b[1]], float); ax = b - a; long = np.linalg.norm(ax); ax /= long; out = np.cross(ax, (0, 1, 0)); r = self.rng; y = y0; row = 0
        while y < y0 + high - 0.03:
            h = min(size[1] * (0.75 + r.random() * 0.5), y0 + high - y); h = h if y0 + high - y - h > 0.07 else y0 + high - y; x = 0.0; row += 1
            spans = [(0.0, long)]
            for h0, h1, g0, g1 in holes:
                if y + h * 0.6 > g0 and y + h * 0.4 < g1: spans = [s for p, q in spans for s in ((p, min(q, h0)), (max(p, h1), q)) if s[1] - s[0] > 0.04]
            for p, q in spans:
                x = p
                while x < q - 0.01:
                    w = size[0] * (1 - vary + r.random() * vary * 2); w = min(w, q - x); w = w if q - x - w > size[0] * 0.35 else q - x
                    d = deep * (0.85 + r.random() * 0.3); self.stone(a + ax * (x + w / 2) + np.array([0, y + h / 2, 0]) + out * (deep / 2 - (deep - d) / 2 * 0), (w - gap, h - gap, d), colour, mat, right=ax, rough=rough, fine=fine); x += w
            y += h
        # What holds them together, a little behind.
        xs = sorted({0.0, long, *[v for h in holes for v in h[:2]]}); ys = sorted({y0, y0 + high, *[min(max(v, y0), y0 + high) for h in holes for v in h[2:]]})
        for x0, x1 in zip(xs, xs[1:]):
            for q0, q1 in zip(ys, ys[1:]):
                if any(h[0] < (x0 + x1) / 2 < h[1] and h[2] < (q0 + q1) / 2 < h[3] for h in holes) or q1 - q0 < 1e-3: continue
                o = out * deep * 0.68; P = lambda x, y: a + ax * x + np.array([0, y, 0]) + o; self.quad('concrete', P(x0, q0), P(x1, q0), P(x1, q1), P(x0, q1), paint('concrete', mortar))
    def roof(self, eave, along, up, wide, long, colours, kind='slate', sag=0.05, tile=(0.2, 0.2), waver=0.012, holes=(), moss=0.25, low=False, edge=None):
        """One slope: `eave` is its lower corner, `along` runs along the eaves and `up` to the ridge; its outside is along x up. Tiles one by one, or thatch.
        `edge(v)` gives from and to along the eaves for a height v, for hips and gables."""
        e, x, y = np.asarray(eave, float), unit(along), unit(up); n = np.cross(x, y); r = self.rng; ph = r.random(3) * 7
        dip = lambda u, v: -sag * math.sin(math.pi * min(1, max(0, u / wide))) * (0.35 + 0.65 * v / long) + waver * math.sin(u * 2.1 + ph[0]) * math.sin(v * 2.7 + ph[1])
        P = lambda u, v, h=0.0: e + x * u + y * v + n * (dip(u, v) + h)
        if self.snow is not None: self.blanket(P, wide, long, 0.3 if kind == 'thatch' else 0.03, holes, ph)
        if kind == 'thatch':
            nu, nv = (6, 4) if low else (max(8, int(wide / 0.16)), max(8, int(long / 0.12))); g = np.zeros((nv + 1, nu + 1, 3)); col = np.zeros((nv + 1, nu + 1, 3)); base = paint('straw', colours[0])
            for i in range(nv + 1):
                for j in range(nu + 1):
                    v, u = long * i / nv, wide * j / nu; step = 0.0 if low else 0.035 * ((v * 1.35) % 1.0) ; g[i, j] = P(u, v, 0.27 * min(1, (0.25 + v * 3)) - step + (0 if low else r.normal() * 0.012)); col[i, j] = base * (0.72 + 0.5 * r.random()) * (0.85 + 0.15 * math.sin(u * 3 + v)) 
            uv = np.stack(np.meshgrid(np.linspace(0, wide, nu + 1), np.linspace(0, long, nv + 1)), 2); self.sheet('straw', g, col, True, uv)
            # The cut edge under the eaves, and straws that stick out of it.
            edge_ = np.array([[P(u, 0.03, -0.02), P(u, 0, 0.27 * 0.25)] for u in np.linspace(0, wide, nu + 1)]); self.sheet('straw', edge_.transpose(1, 0, 2), base * 0.45, False)
            for s, u in ((-1, 0), (1, wide)):
                q = np.array([[P(u, v, -0.03) for v in np.linspace(0, long, nv + 1)], [P(u, v, 0.27 * min(1, 0.25 + v * 3)) for v in np.linspace(0, long, nv + 1)]]); self.sheet('straw', q if s > 0 else q[::-1], base * 0.55, False)
            if not low:
                for _ in range(int(wide * 60)):
                    u = r.random() * wide; q = P(u, 0.05, 0.03 + r.random() * 0.05); w = x * 0.006; d = -y * (0.08 + r.random() * 0.12) + n * (-0.05 + r.normal() * 0.02) + x * r.normal() * 0.02; self.put('straw', [q - w, q + w, q + d], [[0, 1, 2]], [(0, 0), (0.01, 0), (0, 0.1)], base * (0.5 + r.random() * 0.8))
            return
        mat = {'slate': 'rock', 'clay': 'clay', 'shingle': 'greywood'}[kind]; tw, step = tile; over = 1.55
        if low:
            nu, nv = 5, 3; g = np.array([[P(wide * j / nu, long * i / nv, 0.02) for j in range(nu + 1)] for i in range(nv + 1)]); uv = np.stack(np.meshgrid(np.linspace(0, wide, nu + 1), np.linspace(0, long, nv + 1)), 2)
            self.sheet('tiles', g, paint('tiles', colours[0]), True, uv); return
        rows = int(math.ceil(long / step)); tones = [paint(mat, c) for c in colours]; green = paint(mat, '#4a5236')
        for i in range(rows):
            v = i * step; lo, hi = edge(v + step / 2) if edge else (0, wide); u = lo - (tw / 2 if i % 2 else 0) - r.random() * 0.02
            while u < hi:
                w = tw * (0.86 + r.random() * 0.26); u0, u1 = max(u, lo), min(u + w, hi); u += w
                if u1 - u0 < 0.03 or any(h[0] < (u0 + u1) / 2 < h[1] and h[2] < v + step / 2 < h[3] for h in holes): continue
                turn = r.normal() * 0.022; lift = 0.02 + abs(r.normal()) * 0.008 + (r.random() < 0.03) * 0.03; drop = r.normal() * 0.012 - (r.random() < 0.02) * 0.09; ln = min(step * over, long - v + 0.03); th = 0.017 if kind != 'shingle' else 0.022; g = 0.005
                c = tones[int(r.integers(len(tones)))] * (0.62 + r.random() * 0.62); m = moss * max(0, math.sin(u * 1.3 + ph[2]) * math.sin(v * 1.9 + ph[0]) + 0.25 * r.random()); c = c * (1 - m) + green * m
                pts = []
                for h, (qu, qv) in [(h, q) for h in (0, 1) for q in ((u0 + g, v + drop), (u1 - g, v + drop), (u1 - g, v + ln), (u0 + g, v + ln))]:
                    k = (qv - v) / ln; mu = (u0 + u1) / 2; qq = (mu + (qu - mu) + turn * (qv - v), qv); pts.append(P(qq[0], qq[1], lift * (1 - k) + 0.004 * k + th * h - (0.012 if kind == 'clay' and h == 0 else 0)))
                o = r.random(2) * 3; self.put(mat, pts, [[4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [3, 0, 4, 7]], [(a + o[0], b + o[1]) for h in (0, 1) for a, b in ((0, 0 - h * th), (w, 0 - h * th), (w, ln), (0, ln))], np.array([c * 0.6] * 4 + [c * 1.05, c * 1.05, c * 0.8, c * 0.8]))
        # The boards beneath, so nothing shows through.
        g = np.array([[P(wide * j / 6, long * i / 4, -0.03) for j in range(7)] for i in range(5)]); self.sheet('wood', g, paint('wood', '#1c140e'), False)
    def blanket(self, P, wide, long, base, holes, ph):
        """Snow that has settled on a slope: thick, soft at its edges, hanging a little over the eaves."""
        r = self.rng; nu, nv = max(4, int(wide / 0.24)), max(4, int(long / 0.26)); us = [0.0, 0.02, 0.09] + list(np.linspace(0.2, wide - 0.2, nu)) + [wide - 0.09, wide - 0.02, wide]; vs = [-0.05, -0.04, 0.03] + list(np.linspace(0.14, long, nv)); a, b, c = r.random(3) * 9
        rim = lambda q: 1 if q >= 0.16 else (max(0, q) / 0.16) ** 0.4
        def at(u, v, j, i):
            edge = 0.10 * math.sin(u * 2.7 + a) * math.sin(u * 1.1 + b) + 0.03 * math.sin(u * 7 + c); k = 1 - min(1, max(0, v) / 0.9); q = v + edge * k + (0.03 if i == 1 else 0); h = [0.0, 0.075, 0.12][i] if i < 3 else 0.13; h *= rim(min(u, wide - u) + 0.0) * (0.82 + 0.3 * math.sin(u * 1.9 + v * 1.3 + a) * math.sin(v * 2.2 + b)); return P(u, q, base + h - (0.06 if i == 0 or j in (0, len(us) - 1) else 0))
        g = np.array([[at(u, v, j, i) for j, u in enumerate(us)] for i, v in enumerate(vs)]); n = len(us); f = []
        for i in range(len(vs) - 1):
            for j in range(n - 1):
                if any(h[0] - 0.12 < (us[j] + us[j + 1]) / 2 < h[1] + 0.12 and h[2] - 0.2 < (vs[i] + vs[i + 1]) / 2 < h[3] + 0.4 for h in holes): continue
                f.append([i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j])
        self.snow.put('snow', g.reshape(-1, 3), f, [(u, v) for v in vs for u in us], (0.62, 0.66, 0.74), True)
    def ridge(self, a, b, colour, r_=0.1, mat='clay', step=0.3, sag=0.05, waver=0.012):
        """Half-round tiles over the top."""
        a, b = np.asarray(a, float), np.asarray(b, float); ax = unit(b - a); long = np.linalg.norm(b - a); s = np.cross(ax, (0, 1, 0)); n = max(1, int(long / step)); r = self.rng
        for i in range(n):
            t0, t1 = i / n, (i + 1.15) / n; k = 1 + r.normal() * 0.05; ring = [(math.cos(q) * r_ * k, math.sin(q) * r_ * k * 0.85) for q in np.linspace(-0.25, math.pi + 0.25, 8)]; c = np.asarray(colour) * (0.7 + r.random() * 0.5); tilt = 0.012
            drop = lambda t: -sag * math.sin(math.pi * min(1, t)); g = np.array([[a + ax * long * t + s * -x + np.array([0, y + drop(t) + (tilt if e else 0), 0]) for x, y in ring] for e, t in ((0, t0), (1, t1))]); self.sheet(mat, g, c, True)
            self.put(mat, g[0], [list(range(8))[::-1]], [(x, y) for x, y in ring], c * 0.6)
    def board(self, c, size, colour, mat='oak', right=(1, 0, 0), up=(0, 1, 0)):
        """A plank by its middle: wide, high, thick, looking along right x up."""
        x, y = unit(right), unit(up); c = np.asarray(c, float); w, h, d = size
        long, w_ = (y * h / 2, w) if h >= w else (x * w / 2, h); self.beam(c - long, c + long, w_, d, colour, out=np.cross(x, y), mat=mat, cham=0.25, seg=1)
    def made(self, name):
        """Turns everything gathered into objects of one node."""
        out = []
        for i, ((mat, smooth), d) in enumerate(self.m.items()):
            v = np.concatenate(d['v']); me = bpy.data.meshes.new(name); me.from_pydata(np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1).tolist(), [], d['f'])
            loops = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', loops); uv = np.concatenate(d['uv'])[loops]; lay_ = me.uv_layers.new(name='UVMap'); lay_.data.foreach_set('uv', uv.astype(np.float32).ravel())
            c = np.concatenate(d['c'])[loops]; ca = me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER'); ca.data.foreach_set('color', np.concatenate([c, np.ones((len(c), 1))], 1).astype(np.float32).ravel())
            me.polygons.foreach_set('use_smooth', [smooth] * len(me.polygons)); o = bpy.data.objects.new(f'{name}/{i}' if i else name, me); bpy.context.collection.objects.link(o); me.materials.append(material(mat)); me.update()
            if smooth: shade(o, 62)
            out.append(o)
        return out
