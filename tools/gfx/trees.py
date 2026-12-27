"""Trees, shrubs, grass and stones, and the picture their leaves are cut from (public/gfx/tex/foliage.webp).

    python tools/gfx/trees.py [picture] [shapes]

The picture has four quarters, seen with v up: needles (left below), leaves (right below), blossom (left above), and four small ones (right above): grass, weed, twigs, one leaf.
Leaf cards are nodes "leaves_<tree>" with the material "leaves"; the game gives them their own material and lights them as one round crown.
"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from townkit import *
from PIL import Image, ImageDraw
from scipy.ndimage import uniform_filter
TEX = os.path.join(ROOT, 'public', 'gfx', 'tex')
CELL = {'needles': (0, 0, 0.5), 'leaves': (0.5, 0, 0.5), 'blossom': (0, 0.5, 0.5), 'grass': (0.5, 0.5, 0.25), 'weed': (0.75, 0.5, 0.25), 'twigs': (0.5, 0.75, 0.25), 'leaf': (0.75, 0.75, 0.25)}

def picture():
    N = 2048; out = Image.new('RGBA', (N, N)); r = np.random.default_rng(1)
    def cell(name, draw, over=2):
        x, y, s = CELL[name]; px = int(s * N); im = Image.new('RGBA', (px * over, px * over)); d = ImageDraw.Draw(im); draw(d, px * over); im = im.resize((px, px), Image.LANCZOS)
        a = np.asarray(im).astype(np.float32); al = a[..., 3:] / 255
        # The colour runs on under what is cut away, or edges would turn dark.
        col, w = a[..., :3] * al, al.copy()
        for k in (3, 9, 27, 81):
            bl = uniform_filter(np.dstack([col, w]), (2 * k + 1, 2 * k + 1, 1)); m = w[..., 0] < 0.02; q = np.maximum(bl[..., 3:], 1e-4); fill = bl[..., :3] / q; put = m & (bl[..., 3] > 0.003); col[put] = fill[put]; w[put] = 1
        rgb = np.where(al > 0.02, a[..., :3], np.where(w > 0, col, a[..., :3][al[..., 0] > 0.5].mean(0))); im = Image.fromarray(np.dstack([rgb, a[..., 3]]).clip(0, 255).astype(np.uint8)); out.paste(im, (int(x * N), int((1 - y - s) * N)))
    C = lambda c, k: tuple(int(max(0, min(255, v * k))) for v in c)
    def needles(d, S):
        def twig(x, y, a, long, w, depth):
            n = int(long / (S * 0.0036)); dx, dy = math.sin(a), -math.cos(a); d.line([(x, y), (x + dx * long, y + dy * long)], fill=(74, 54, 38, 255), width=max(3, int(w)))
            if depth:
                m = 15
                for i in range(1, m):
                    t = i / m; k = (1 - t) ** 0.75 * (0.55 + 0.45 * min(1, t * 5))
                    for s in (-1, 1): twig(x + dx * long * (t + s * 0.012), y + dy * long * (t + s * 0.012), a + s * (0.95 - 0.25 * t) + r.normal() * 0.06, S * 0.40 * k * (0.85 + r.random() * 0.3), w * 0.5, depth - 1)
            for i in range(n):
                t = i / n; px, py = x + dx * long * t, y + dy * long * t; l = S * 0.026 * (0.75 + r.random() * 0.5) * (1 - 0.35 * t)
                for s in (-1, 1): b = a + s * (0.75 + r.normal() * 0.16); c = C([(52, 78, 52), (62, 92, 60), (44, 66, 48), (78, 106, 66)][int(r.integers(4))], 0.72 + 0.55 * r.random() + 0.3 * t * depth); d.line([(px, py), (px + math.sin(b) * l, py - math.cos(b) * l)], fill=c + (255,), width=max(3, S // 420))
        twig(S / 2, S * 0.995, 0, S * 0.93, S * 0.012, 1)
    def one(d, x, y, a, l, c, wide=0.36, vein=True, lobes=0):
        """A leaf: two halves, one in shade."""
        ux, uy = math.sin(a), -math.cos(a); vx, vy = -uy, ux
        for s, k in ((-1, 0.8), (1, 1.08)):
            q = [(x, y)]
            for i in range(1, 12): t = i / 12; w = wide * l * math.sin(math.pi * t ** 0.8) * (1 + lobes * (0.5 * math.cos(t * 21))) * s; bend = 0.06 * l * math.sin(t * 3); q.append((x + ux * l * t + vx * (w + bend), y + uy * l * t + vy * (w + bend)))
            q.append((x + ux * l, y + uy * l)); d.polygon(q, fill=C(c, k) + (255,))
        if vein: d.line([(x, y), (x + ux * l * 0.95, y + uy * l * 0.95)], fill=C(c, 1.35) + (255,), width=max(2, int(l * 0.025)))
    def spray(d, S, colours, n, size, wide=0.36, blossom=False):
        tips = []
        for i in range(17):
            a = (i / 17) * TAU_ + r.normal() * 0.2; l = S * (0.2 + 0.2 * r.random()); x, y = S / 2, S / 2; pts = [(x, y)]
            for k in range(5): x += math.sin(a) * l / 5; y -= math.cos(a) * l / 5; a += r.normal() * 0.22; pts.append((x, y)); tips.append((x, y, a, k / 5))
            d.line(pts, fill=(70, 52, 38, 255), width=S // 230)
        order = sorted((r.random(), i) for i in range(n))
        for z, i in order:
            x, y, a, k = tips[int(r.integers(len(tips)))]; x += r.normal() * S * 0.028; y += r.normal() * S * 0.028; c = colours[int(r.integers(len(colours)))]; c = C(c, 0.5 + 0.65 * z)
            if blossom and r.random() < 0.86:
                p = S * 0.0185 * (0.8 + 0.5 * r.random()); t = r.random() * 6
                for q in range(5): b = t + q * TAU_ / 5; e = p * 0.72; X, Y = x + math.cos(b) * p * 0.75, y + math.sin(b) * p * 0.75; d.ellipse([X - e, Y - e, X + e, Y + e], fill=C(c, 0.9 + 0.2 * (q % 2)) + (255,))
                d.ellipse([x - p * 0.3, y - p * 0.3, x + p * 0.3, y + p * 0.3], fill=C((190, 120, 90), 0.6 + 0.5 * z) + (255,))
            else: one(d, x, y, a + r.normal() * 0.9, S * size * (0.7 + 0.6 * r.random()), c if not blossom else C((96, 118, 60), 0.6 + z * 0.6), wide)
    def grass(d, S):
        for i in range(46):
            x = S * (0.5 + r.normal() * 0.1); a = (x / S - 0.5) * 2.2 + r.normal() * 0.18; l = S * (0.5 + 0.45 * r.random()); c = C([(96, 112, 58), (82, 104, 52), (120, 120, 66)][i % 3], 0.6 + 0.6 * i / 46); w = S * 0.012; L, R = [], []; px, py = x, S
            for k in range(9): t = k / 8; L.append((px - w * (1 - t), py)); R.append((px + w * (1 - t), py)); px += math.sin(a) * l / 8; py -= math.cos(a) * l / 8; a += 0.1 * np.sign(a) * t
            d.polygon(L + R[::-1], fill=c + (255,))
    def weed(d, S):
        for i in range(26): a = r.normal() * 0.75; one(d, S * (0.5 + r.normal() * 0.04), S * 0.995, a, S * (0.35 + 0.5 * r.random() * math.cos(min(1.3, abs(a)))), C([(78, 100, 54), (92, 110, 60), (70, 92, 58)][i % 3], 0.55 + 0.6 * i / 26), 0.13, lobes=0.16)
    def twigs(d, S):
        def go(x, y, a, l, w, n):
            for k in range(4): q = (x + math.sin(a) * l / 4, y - math.cos(a) * l / 4); d.line([(x, y), q], fill=C((78, 62, 48), 0.8 + 0.4 * r.random()) + (255,), width=max(2, int(w))); x, y = q; a += r.normal() * 0.13; n and k and go(x, y, a + (1 if k % 2 else -1) * (0.45 + 0.3 * r.random()), l * 0.6, w * 0.62, n - 1)
        go(S / 2, S, 0, S * 0.9, S * 0.016, 3)
    G = [(96, 116, 62), (84, 106, 58), (110, 126, 70), (74, 96, 56)]
    cell('needles', needles); cell('leaves', lambda d, S: spray(d, S, G, 520, 0.075)); cell('blossom', lambda d, S: spray(d, S, [(232, 190, 200), (240, 208, 214), (220, 168, 184), (245, 226, 226)], 640, 0.05, blossom=True)); cell('grass', grass, 4); cell('weed', weed, 4); cell('twigs', twigs, 4)
    def leaf(d, S): d.rectangle([0, 0, S, S], fill=(0, 0, 0, 0)); one(d, S * 0.5, S * 0.97, 0, S * 0.94, (150, 150, 150), 0.33, lobes=0.12)
    cell('leaf', leaf, 4); os.makedirs(TEX, exist_ok=True); out.save(os.path.join(TEX, 'foliage.webp'), quality=90, method=6, exact=True); print('foliage', out.size)
TAU_ = 2 * math.pi

class Tree(Yard):
    def __init__(self, seed): super().__init__(seed); self.cards = []
    def limb(self, pts, rad, colour, n=8, mat='bark'):
        """A round, tapering branch through points."""
        p = np.asarray(pts, float); m = len(p); d = np.gradient(p, axis=0); g = np.zeros((m, n + 1, 3)); uv = np.zeros((m, n + 1, 2)); s = np.cross(d[0], (0.31, 0.2, 0.93)); s = unit(s); run = 0; turn = self.rng.random() * 5; col = np.zeros((m, n + 1, 3)); per = max(1, round(TAU_ * max(rad) / 1.2 * 1.2)) * 1.2 / 1.2
        for i in range(m):
            t = unit(d[i]); s = unit(s - t * (s @ t)); b = np.cross(t, s); run += np.linalg.norm(p[i] - p[i - 1]) if i else 0
            for j in range(n + 1): a = TAU_ * j / n; k = rad[i] * (1 + 0.07 * math.sin(a * 3 + run * 2 + turn)); g[i, j] = p[i] + (s * math.cos(a) + b * math.sin(a)) * k; uv[i, j] = (j / n * max(1, round(TAU_ * rad[0] / 0.6)) * 0.6, run); col[i, j] = colour
        self.sheet(mat, g, col, True, uv)
    def card(self, base, up, side, long, wide, cell, bend=0.0, seg=1, shade=1.0, tint=(1, 1, 1)):
        """A leaf picture on a strip that bends over. `base` is the middle of its lower edge."""
        x, y, s = CELL[cell]; b, u, w = np.asarray(base, float), unit(up), unit(side); w = unit(w - u * (w @ u)); n = np.cross(w, u); v, uv, c = [], [], []; p = b.copy(); a = 0; e = 0.004
        for i in range(seg + 1):
            t = i / seg; v += [p - w * wide / 2, p + w * wide / 2]; uv += [(x + e, y + e + (s - 2 * e) * t), (x + s - e, y + e + (s - 2 * e) * t)]; c += [np.array(tint) * shade * (0.62 + 0.38 * t if cell in ('needles', 'grass', 'weed') else 1)] * 2; a += bend / seg; p = p + (u * math.cos(a) + n * math.sin(a)) * long / seg
        self.cards.append((v, uv, c, seg))
    def done(self, name):
        o = self.made(name) if self.m else []
        if self.cards:
            v, f, uv, c = [], [], [], []
            for a, b, k, seg in self.cards: n = len(v); v += a; uv += b; c += k; f += [[n + i * 2, n + i * 2 + 1, n + i * 2 + 3, n + i * 2 + 2] for i in range(seg)]
            me = bpy.data.meshes.new('leaves_' + name); me.from_pydata([(q[0], -q[2], q[1]) for q in v], [], f); l = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', l); me.uv_layers.new(name='UVMap').data.foreach_set('uv', np.array(uv, np.float32)[l].ravel()); ca = me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER'); ca.data.foreach_set('color', np.concatenate([np.array(c, np.float32), np.ones((len(c), 1), np.float32)], 1)[l].ravel()); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
            q = bpy.data.objects.new('leaves_' + name, me); bpy.context.collection.objects.link(q); me.materials.append(material('leaves'))
        print(name, triangles(name), triangles('leaves_' + name)); return o

def fir(i, few=False):
    """A spruce of one metre high in the making, scaled in the game: six metres here."""
    t = Tree(40 + i); r = t.rng; H = 6.0; lean = r.normal(size=2) * 0.05; at = lambda y: np.array([lean[0] * (y / H) ** 2 * H * 0.4, y, lean[1] * (y / H) ** 2 * H * 0.4]); bark = paint('bark', '#3b3027'); t.limb([at(H * k / 9 - 0.1) for k in range(10)], [0.17 * (1 - k / 9.3) ** 0.9 + (0.07 if not k else 0) + 0.006 for k in range(10)], bark, 6 if few else 10)
    y, a = 0.62, 0.0; rows = 13 if few else 27; reach = [1.42, 1.28, 1.6][i]
    for k in range(rows):
        f = k / rows; y = 0.62 + (H - 0.75) * f ** 0.93; n = (5 if few else 8) if f < 0.75 else 5; long = reach * (1 - f) ** 0.82 * (0.86 + 0.14 * math.sin(k * 2.3)) + 0.16
        for j in range(n):
            a = TAU_ * (j + k * 0.38) / n + r.normal() * 0.16; l = long * (0.72 + r.random() * 0.42); d = np.array([math.cos(a), 0.10 + 0.75 * f ** 2 + r.normal() * 0.06, math.sin(a)]); s = np.cross(d, (0, 1, 0)); roll = r.normal() * 0.35; s = s * math.cos(roll) + np.array([0, 1, 0]) * math.sin(roll); b = at(y + r.normal() * 0.05); tone = 0.62 + 0.3 * f + r.random() * 0.25
            if r.random() < 0.04: continue
            t.card(b, d, -s, l, l * 0.98, 'needles', 0.5 * (1 - f) + 0.12, 2 if few else 3, tone, (1 + r.normal() * 0.05, 1, 1 + r.normal() * 0.05))
            if not few: q = s * 0.35 + np.array([0, 1, 0]) * 0.8 * (1 if j % 2 else -1); t.card(b, d - np.array([0, 0.12, 0]), q, l * 0.86, l * 0.6, 'needles', 0.32 * (1 - f), 2, tone * 0.8)
    for q in range(3): t.card(at(H - 0.5), (r.normal() * 0.05, 1, r.normal() * 0.05), (math.cos(q * 2.1), 0, math.sin(q * 2.1)), 0.75, 0.36, 'needles', 0.03, 1, 1.1)
    # Dead twigs below, where no light comes.
    for q in range(0 if few else 9): a = r.random() * 6.3; y = 0.35 + r.random() * 0.7; d = np.array([math.cos(a), -0.12, math.sin(a)]); t.limb([at(y), at(y) + d * 0.25, at(y) + d * 0.5 + np.array([0, 0.06, 0])], [0.012, 0.008, 0.003], bark * 0.8, 4)
    t.done(f'fir{i}' + ('@low' if few else ''))
def broad(i, few=False):
    """A broad tree, five metres high. Its branches fork until they are twigs, and the leaves sit at the ends."""
    t = Tree(60 + i); r = t.rng; H = 5.0; bark = paint('bark', ['#4a3f33', '#3d352c', '#54473a'][i]); ends = []
    def grow(p, d, long, rad, depth):
        seg = 5 if depth > 2 else 3; pts, rads = [p], [rad]; q = np.array(p, float); d = unit(d)
        for k in range(seg): d = unit(d + r.normal(size=3) * (0.09 if depth > 3 else 0.17) + np.array([0, 0.05 if depth < 4 else 0.02, 0])); q = q + d * long / seg; pts.append(q.copy()); rads.append(rad * (1 - 0.42 * (k + 1) / seg) if depth else rad * (1 - 0.85 * (k + 1) / seg))
        if not (few and depth < 2): t.limb(pts, rads, bark * (0.9 + r.random() * 0.2), {5: 14, 4: 10, 3: 7, 2: 5}.get(depth, 4) if not few else 5)
        if depth <= 2: ends.extend([(pts[k], unit(pts[k] - pts[k - 1]), depth) for k in range(1, seg + 1)] if depth < 2 else [(pts[-1], d, depth)])
        if not depth: return
        n = {5: 5, 4: 4, 3: 3, 2: 3, 1: 2}[depth]; s0 = r.random() * 6
        for k in range(n):
            w = k == 0 and depth < 5; a = s0 + TAU_ * k / n + r.normal() * 0.25; side = unit(np.cross(d, (0.3, 0.1, 0.9))); up = np.cross(d, side); sp = (0.25 if w else 0.62 + 0.25 * r.random()) + (0.12 if depth == 5 else 0); nd = d * math.cos(sp) + (side * math.cos(a) + up * math.sin(a)) * math.sin(sp); j = len(pts) - 1 if w or k % 2 else max(1, len(pts) - 2); grow(pts[j], nd, long * (0.60 + 0.16 * r.random()) * (0.82 if depth == 5 else 1), rads[j] * (0.78 if w else 0.62), depth - 1)
    grow(np.array([0, -0.1, 0.0]), (r.normal() * 0.06, 1, r.normal() * 0.06), H * 0.36, 0.17, 5)
    # A broad foot, where the roots go in.
    for k in range(5): a = TAU_ * k / 5 + r.normal() * 0.2; d = np.array([math.cos(a), 0, math.sin(a)]); t.limb([(0, 0.42, 0), d * 0.13 + np.array([0, 0.18, 0]), d * 0.28 + np.array([0, 0.02, 0]), d * 0.46 + np.array([0, -0.08, 0])], [0.05, 0.075, 0.055, 0.02], bark, 6)
    for k, (p, d, depth) in enumerate(ends):
        if few and k % 4: continue
        if depth == 0 and k % 2 and not few: continue
        l = (0.95 if few else 0.52) * (0.75 + 0.5 * r.random()); u = unit(d * 0.5 + r.normal(size=3) * 0.6 + np.array([0, 0.25, 0])); s = r.normal(size=3); t.card(p - u * l * 0.5, u, s, l, l, 'leaves', r.normal() * 0.35, 1 if few else 2, 0.8 + r.random() * 0.35)
    t.done(f'broad{i}' + ('@low' if few else ''))
def small():
    for i in range(3):  # shrubs
        t = Tree(80 + i); r = t.rng; W, Hh = [(0.75, 0.8), (0.55, 1.05), (0.95, 0.6)][i]
        for k in range(9): a = r.random() * 6.3; e = np.array([math.cos(a) * W * 0.6, Hh * (0.5 + 0.4 * r.random()), math.sin(a) * W * 0.6]); t.limb([(0, 0, 0), e * np.array([0.4, 0.55, 0.4]), e], [0.018, 0.011, 0.004], paint('bark', '#3f352b'), 4)
        for k in range(75): d = unit(r.normal(size=3) * np.array([1, 0.9, 1]) + np.array([0, 0.45, 0])); p = d * np.array([W * 0.62, Hh * 0.55, W * 0.62]) * (0.55 + 0.45 * r.random()) + np.array([0, Hh * 0.42, 0]); l = 0.4 * (0.7 + r.random() * 0.6); t.card(p - np.array([0, l / 2, 0]), unit(d + r.normal(size=3) * 0.5 + np.array([0, 0.6, 0])), r.normal(size=3), l, l, 'leaves', 0.3, 1, 0.55 + 0.45 * p[1] / Hh + r.random() * 0.15)
        t.done(f'shrub{i}')
    for i in range(3):  # tufts of grass: blades with real thickness of shape near the camera
        t = Tree(90 + i); r = t.rng; x, y, s = CELL['leaf']; u0, v0 = x + s * 0.44, y + s * 0.3
        for k in range(30):
            a = r.random() * 6.3; o = np.array([math.cos(a), 0, math.sin(a)]) * r.random() * 0.055; out = np.array([math.cos(a), 0, math.sin(a)]); l = 0.13 + 0.17 * r.random(); b = 0.25 + r.random() * 0.9; w = 0.0045 + r.random() * 0.003; side = np.cross(out, (0, 1, 0)); p = o.copy(); q = 0.12; v, uv, c = [], [], []; hue = np.array([1.0, 1.0, 1.0]) * (0.55 + 0.6 * r.random())
            for m in range(4): z = m / 3; ww = w * (1 - z * 0.92); v += [p - side * ww, p + side * ww]; uv += [(u0, v0 + 0.03 * z), (u0 + 0.01, v0 + 0.03 * z)]; c += [hue * (0.45 + 0.75 * z)] * 2; p = p + (out * math.sin(q) + np.array([0, 1, 0]) * math.cos(q)) * l / 3; q += b * 0.55
            t.cards.append((v, uv, c, 3))
        t.done(f'tuft{i}')
    for i in range(2):
        t = Tree(95 + i); r = t.rng
        for k in range(5): a = TAU_ * k / 5 + r.normal() * 0.3; t.card((math.cos(a) * 0.02, -0.01, math.sin(a) * 0.02), (math.cos(a) * 0.45, 1, math.sin(a) * 0.45), (-math.sin(a), 0, math.cos(a)), 0.34, 0.34, 'weed' if i else 'grass', -0.6, 2, 0.75 + 0.3 * r.random())
        t.done(['reed', 'weed'][i])
    x, y, s = CELL['leaf']; L, D = (x + s * 0.66, y + s * 0.5), (x + s * 0.4, y + s * 0.5)
    for i in range(3):  # a flower for the boxes: the head is white and gets its colour in the game
        t = Tree(120 + i); r = t.rng; top = np.array([0.01, 0.13, 0.015]); n = [5, 8, 6][i]
        for k in range(n):
            a = TAU_ * k / n; o = np.array([math.cos(a), 0, math.sin(a)]); q = np.array([-o[2], 0, o[0]]); e = [0.034, 0.03, 0.026][i]; w = [0.017, 0.009, 0.013][i]; lift = [0.35, 0.15, 1.3][i]; v = [top, top + o * e * 0.6 - q * w + np.array([0, e * lift * 0.5, 0]), top + o * e * 0.6 + q * w + np.array([0, e * lift * 0.5, 0]), top + o * e + np.array([0, e * lift, 0])]; t.cards.append(([v[0], v[0], v[1], v[2], v[3], v[3]], [L] * 6, [np.array([2.2, 2.2, 2.2]) * z for z in (0.5, 0.5, 0.9, 0.9, 1.05, 1.05)], 2))
        t.done(f'flower{i}')
    for i in range(2):  # greens: many small leaves on stalks, upright or hanging down
        t = Tree(130 + i); r = t.rng; x, y, s = CELL['leaf']
        for k in range(46 if i else 40):
            a = r.random() * 6.3; o = np.array([math.cos(a), 0, math.sin(a)]); z = r.random(); p = o * 0.07 * r.random() + np.array([0, 0.12 * z, 0]) if not i else np.array([r.normal() * 0.03, -0.3 * z ** 1.4, 0.012 + 0.03 * r.random()]); l = 0.035 + 0.025 * r.random(); d = unit(o * 0.8 + np.array([0, 0.5 if not i else -0.7, 0.35 * i])); t.card(p, d, np.cross(d, r.normal(size=3)), l, l * 0.8, 'leaf', 0.5, 1, 0.5 + 0.7 * r.random(), (0.62, 0.95, 0.42))
        t.done(['green', 'trail'][i])
    # A pumpkin with its ribs and stalk, and corn bound for the harvest.
    N, M = 60, 14; g = np.zeros((M + 1, N + 1, 3)); c = np.zeros((M + 1, N + 1, 3)); base = paint('wax', '#b05a1c')
    for i in range(M + 1):
        for j in range(N + 1): b = math.pi * (i / M); a = -TAU_ * j / N; rib = abs(math.sin(a * 5)) ** 0.6; k = 0.86 + 0.16 * rib; rr = math.sin(b) ** 0.85 * k; g[i, j] = (math.cos(a) * rr, 0.72 - 0.72 * math.cos(b) * (1 - 0.32 * math.exp(-(rr / 0.35) ** 2)), math.sin(a) * rr); c[i, j] = base * (0.45 + 0.6 * rib) * (0.7 + 0.4 * i / M)
    y_ = Tree(140); y_.sheet('wax', g, c, True); y_.limb([(0, 1.0, 0), (0.02, 1.2, 0.01), (0.1, 1.38, 0.04), (0.2, 1.44, 0.06)], [0.17, 0.09, 0.075, 0.09], paint('bark', '#5a5a34'), 6); y_.made('pumpkin'); y_ = Tree(141); r = y_.rng
    for k in range(120):
        a = k * 2.4; q = 0.085 * math.sqrt((k + 1) / 120); d = np.array([math.cos(a), 0, math.sin(a)]); f = lambda h: d * (q * (0.55 + 2.4 * (h - 0.5) ** 2 * (1.35 if h > 0.5 else 1.0))) + np.array([0, h, 0]); h = 0.95 + r.random() * 0.16; col = paint('straw', ['#a88a48', '#967a3e', '#b99a56'][k % 3], 0.7 + 0.5 * r.random()); y_.limb([f(0.0), f(0.3), f(0.5), f(0.75), f(h)], [0.0045] * 5, col, 3, 'straw'); e = f(h); u = unit(d * 0.5 + np.array([0, 1, 0]) + r.normal(size=3) * 0.12); y_.limb([e, e + u * 0.035, e + u * 0.075, e + u * 0.115], [0.004, 0.011, 0.01, 0.002], col * 1.1, 5, 'straw')
    y_.limb([(math.cos(a) * 0.05, 0.5 + 0.004 * a, math.sin(a) * 0.05) for a in np.linspace(0, 19, 40)], [0.007] * 40, paint('linen', '#6e2a22'), 5, 'linen'); y_.made('sheaf')
    t = Tree(99); t.card((0, 0, -0.5), (0, 0, 1), (-1, 0, 0), 1, 1, 'leaf', 0.5, 2); t.done('leaf')
    for i in range(4):  # field stones
        o = ball(f'stone{i}', [(0.2, 0.13, 0.16), (0.14, 0.11, 0.17), (0.3, 0.19, 0.24), (0.1, 0.07, 0.09)][i], (0, 0.04, 0), mat='rock', detail=3); jitter(o, 0.05, 4, i, 2); jitter(o, 0.012, 16, i, 2); shade(o, 50); uv_box(o); tint(o, tuple(paint('rock', '#6a645a'))); tint(o, lambda p: (0.6 + min(0.5, p[1] * 3),) * 3)
def shapes():
    start()
    for i in range(3): fir(i); fir(i, True); broad(i); broad(i, True)
    small(); save('trees')
if __name__ == '__main__':
    for k in sys.argv[1:] or ['picture', 'shapes']: globals()[k]()
