"""Makes the shared surfaces in public/gfx/mat from CC0 scans (see public/licenses/ASSETS.md).

  python tools/gfx/materials.py <folder with the downloaded packs> [name ...]

Each surface is three pictures: <name>.c.webp colour; <name>.d.webp relief x, relief y (OpenGL, +y up) and roughness;
<name>.m.webp shade in the corners (AO), height and metal. <name>.json says how many metres one repeat covers.
The game lays them all in one texture array, so a model can mix as many as it likes in one draw.
Other tools may write surfaces of their own with `save`.
"""
import json, os, sys
import numpy as np
from PIL import Image

HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'gfx', 'mat')
SIZE = 1024

def load(path, size=SIZE, grey=False):
    im = Image.open(path).convert('L' if grey else 'RGB').resize((size, size), Image.LANCZOS)
    return np.asarray(im, np.float32) / 255

def noise(seed, cells, octaves=5, gain=0.5, stretch=(1, 1), size=SIZE):
    """Repeating value noise from 0 to 1."""
    rng, out, amp, total = np.random.default_rng(seed), np.zeros((size, size), np.float32), 1.0, 0.0
    for o in range(octaves):
        cy, cx = max(1, int(cells * stretch[0] * 2 ** o)), max(1, int(cells * stretch[1] * 2 ** o))
        if max(cx, cy) > size: break
        g = rng.random((cy, cx), np.float32)
        y, x = np.arange(size) * cy / size, np.arange(size) * cx / size
        y0, x0 = y.astype(int), x.astype(int); fy, fx = y - y0, x - x0
        fy, fx = (fy * fy * (3 - 2 * fy))[:, None], (fx * fx * (3 - 2 * fx))[None]
        a, b = g[y0][:, x0], g[y0][:, (x0 + 1) % cx]; c, d = g[(y0 + 1) % cy][:, x0], g[(y0 + 1) % cy][:, (x0 + 1) % cx]
        out += amp * ((a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy); total += amp; amp *= gain
    out /= total
    return (out - out.min()) / (out.max() - out.min())

def relief(height, strength):
    """A normal map from a repeating height map."""
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * strength
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * strength
    n = np.dstack([-dx, dy, np.ones_like(dx)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    return n * 0.5 + 0.5

def tone(c, saturation=1.0, light=1.0, tint=(1, 1, 1)):
    g = c @ np.array([0.3, 0.6, 0.1], np.float32)
    return np.clip((g[..., None] + (c - g[..., None]) * saturation) * light * np.array(tint, np.float32), 0, 1)

def save(name, colour, normal, rough, metres, ao=None, height=None, metal=0.0, folder=HERE, quality=92):
    os.makedirs(folder, exist_ok=True)
    full = lambda v, d: np.broadcast_to(np.float32(d if v is None else v), colour.shape[:2])
    put = lambda a, end, q: Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).save(os.path.join(folder, f'{name}.{end}.webp'), quality=q, method=6)
    put(colour, 'c', quality)
    put(np.dstack([normal[..., 0], normal[..., 1], full(rough, 0.8)]), 'd', 95)
    put(np.dstack([full(ao, 1), full(height, 0.5), full(metal, 0)]), 'm', 90)
    lin = np.where(colour <= 0.04045, colour / 12.92, ((colour + 0.055) / 1.055) ** 2.4)
    json.dump({'metres': metres, 'mean': [round(float(x), 4) for x in lin.mean((0, 1))]}, open(os.path.join(folder, f'{name}.json'), 'w'))
    print(name)

def main(root, only):
    P, E = os.path.join(root, 'polyhaven'), os.path.join(root, 'aframe-enviropacks', 'asset')
    want = lambda n: not only or n in only
    def ph(name, src, metres, turn=False, **k):
        """A finish from Poly Haven, one metre to a picture."""
        if not want(name): return
        base = os.path.join(P, src + '.' + src.replace('.', '_').replace('-', '_'))
        arm = load(base + '.arm.png')
        c, n = tone(load(base + '.color.png'), **k), load(base + '.normal.png')
        if turn: c, arm, n = np.rot90(c), np.rot90(arm), np.rot90(n); n = np.dstack([1 - n[..., 1], n[..., 0], n[..., 2]])
        save(name, c, n, arm[..., 1], metres, ao=arm[..., 0])
    def env(name, folder, colour, normal, rough, metres, ao=None, height=None, metal=0.0, turn=False, **k):
        if not want(name): return
        f = lambda n, g=False: load(os.path.join(E, folder, n), grey=g)
        c, n, r = tone(f(colour), **k), f(normal), f(rough, True)
        a, h = f(ao, True) if ao else None, f(height, True) if height else None
        if turn:  # grain along the picture's height
            c, r = np.rot90(c), np.rot90(r); n = np.rot90(n); n = np.dstack([1 - n[..., 1], n[..., 0], n[..., 2]])
            a, h = (None if x is None else np.rot90(x) for x in (a, h))
        save(name, c, n, r, metres, ao=a, height=h, metal=metal)
    # Every wood has its grain along v, the picture's height.
    ph('oak', 'wall.oak', 1.0, light=0.62, saturation=1.25, tint=(1.05, 0.9, 0.72))
    ph('walnut', 'wall.walnut', 1.0, light=0.8, tint=(1.05, 0.95, 0.85))
    ph('greywood', 'timber.grey-oak', 1.0, light=0.75, turn=True)
    env('wood', 'Wood027_2K-JPG', 'Wood027_2K_Color.jpg', 'Wood027_2K_Normal.jpg', 'Wood027_2K_Roughness.jpg', 1.0, turn=True)
    env('floorboards', 'WoodFloor041_2K-JPG', 'WoodFloor041_2K_Color.jpg', 'WoodFloor041_2K_Normal.jpg', 'WoodFloor041_2K_Roughness.jpg', 2.0, ao='WoodFloor041_2K_AmbientOcclusion.jpg')
    env('siding', 'brown_planks_04_2k_jpg', 'brown_planks_04_diff_2k.jpg', 'brown_planks_04_nor_2k.jpg', 'brown_planks_04_rough_2k.jpg', 1.6, ao='brown_planks_04_ao_2k.jpg')
    for n, folder, base, m, ao in [('bark', 'bark_brown_02_2k_jpg', 'bark_brown_02', 1.2, 'ao'), ('rock', 'rock_05_2k_jpg', 'rock_05', 2.0, 'ao'), ('moss', 'mossy_rock_2k_jpg', 'mossy_rock', 2.0, 'ao')]:
        env(n, folder, f'{base}_diff_2k.jpg', f'{base}_nor_2k.jpg', f'{base}_rough_2k.jpg', m, ao=f'{base}_{ao}_2k.jpg', height=f'{base}_disp_2k.jpg')
    env('dirt', 'forrest_ground_03_2k_jpg', 'forrest_ground_03_diff_2k.jpg', 'forrest_ground_03_nor_2k.jpg', 'forrest_ground_03_rough_2k.jpg', 2.0, ao='forrest_ground_03_AO_2k.jpg')
    env('grass', 'aerial_grass_rock_2k_jpg', 'aerial_grass_rock_diff_2k.jpg', 'aerial_grass_rock_nor_2k.jpg', 'aerial_grass_rock_rough_2k.jpg', 4.0, ao='aerial_grass_rock_ao_2k.jpg')
    env('clay', 'sandstone_cracks_2k_jpg', 'sandstone_cracks_diff_2k.jpg', 'sandstone_cracks_nor_2k.jpg', 'sandstone_cracks_rough_2k.jpg', 2.0, ao='sandstone_cracks_AO_2k.jpg')
    env('snow', 'Snow003_2K-JPG', 'Snow003_2K_Color.jpg', 'Snow003_2K_Normal.jpg', 'Snow003_2K_Roughness.jpg', 2.0, height='Snow003_2K_Displacement.jpg')
    ph('leather', 'fabric.leather', 0.5); ph('tartan', 'fabric.boucle', 0.4)
    ph('hide', 'fabric.leather', 0.5, saturation=0, light=3.2)  # leather without its colour, to dye
    # Cloth comes undyed: tint it with vertex colour.
    ph('linen', 'fabric.linen', 0.3, saturation=0, light=1.35, tint=(1, 0.96, 0.88)); ph('velvet', 'fabric.velvet', 0.4, saturation=0, light=2.2); ph('wool', 'floor.carpet-wool', 0.5, saturation=0, light=1.6)
    ph('plaster', 'wall.plaster-clay', 1.5); ph('whitewash', 'wall.plaster-white', 1.5); ph('brick', 'wall.brick-red', 1.5); ph('oldbrick', 'wall.brick-white', 1.5); ph('concrete', 'wall.concrete', 1.5); ph('marble', 'wall.stone', 1.0); ph('flagstone', 'floor.stone', 1.5)
    env('cloth', 'Fabric026_2K-JPG', 'Fabric026_2K_Color.jpg', 'Fabric026_2K_Normal.jpg', 'Fabric026_2K_Roughness.jpg', 0.4, saturation=0, light=1.8)
    # Eight old planks side by side, each an eighth of the picture wide and running round from top to bottom: lay one plank on each face of a timber.
    if want('timber'):
        f = lambda n, g=False: load(os.path.join(E, 'WoodFloor041_2K-JPG', f'WoodFloor041_2K_{n}.jpg'), 2048, g)
        maps = [f('Color'), f('Normal'), f('Roughness', True)[..., None], f('AmbientOcclusion', True)[..., None]]; out = [np.zeros((SIZE, SIZE, m.shape[2]), np.float32) for m in maps]
        N, F = 904, 104; fade = np.clip(np.arange(N) / F, 0, 1)[:, None, None]; fade = fade * fade * (3 - 2 * fade); at = np.linspace(0, N, SIZE, endpoint=False); lo = at.astype(int); part = (at - lo)[:, None, None]
        for k, (strip, top) in enumerate([(0, 112), (1, 51), (2, 234), (4, 292), (6, 568), (7, 498), (9, 622), (11, 100)]):
            for m, o in zip(maps, out):
                q = np.roll(m[:, strip * 128:strip * 128 + 128], -top, 0)[8:8 + N + F].copy(); q[:, :3], q[:, -3:] = q[:, 3:4], q[:, -4:-3]
                # Its start fades in over what would come after its end, so it can run on without a joint.
                q = q[:N] * fade + np.concatenate([q[N:], q[F:N]]) * (1 - fade); o[:, k * 128:k * 128 + 128] = q[lo] * (1 - part) + q[(lo + 1) % N] * part
        c = out[0]; grey = c.mean(2, keepdims=True)
        for k in range(8): b = np.s_[:, k * 128:k * 128 + 128]; c[b] *= 0.44 / grey[b].mean()
        save('timber', tone(c, saturation=0.95), out[1], np.clip(out[2][..., 0] * 1.05, 0, 1), 1.0, ao=out[3][..., 0])
    # Lime plaster laid on by hand: trowel marks, stains and hair cracks.
    if want('lime'):
        base = os.path.join(P, 'wall.plaster-white.wall_plaster_white'); c, n, arm = load(base + '.color.png'), load(base + '.normal.png'), load(base + '.arm.png')
        rng = np.random.default_rng(9); pts = rng.random((26, 2)); pts = np.concatenate([pts + (i, j) for i in (-1, 0, 1) for j in (-1, 0, 1)]); g = np.stack(np.meshgrid(np.arange(SIZE), np.arange(SIZE)), -1) / SIZE
        g = g + (np.dstack([noise(31, 4, 5, 0.45), noise(32, 4, 5, 0.45)]) - 0.5) * 0.24; a = np.full((SIZE, SIZE), 9.0); b = a.copy()
        for q in pts: d = np.hypot(g[..., 0] - q[0], g[..., 1] - q[1]); b = np.where(d < a, a, np.minimum(b, d)); a = np.minimum(a, d)
        crack = np.clip(1 - (b - a) / 0.0035, 0, 1) * np.clip((noise(33, 3, 3) - 0.5) * 5, 0, 1); trowel, stain = noise(34, 5, 4, 0.5, (1.6, 0.6)), noise(35, 2, 6, 0.6)
        h = trowel * 1.0 + noise(37, 30, 3) * 0.12 - crack * 0.16; lum = c.mean(2, keepdims=True); lum = lum / lum.mean()
        c = np.array([0.74, 0.69, 0.6]) * (0.75 + 0.25 * lum) * (0.84 + 0.3 * stain[..., None] ** 1.3) * (1 - 0.45 * crack[..., None])
        save('lime', np.clip(c * np.array([1, 0.985, 0.96]) ** ((1 - stain[..., None]) * 4), 0, 1), np.clip(relief(h, 7) + (n - 0.5) * 0.9 * np.array([1, 1, 0]), 0, 1), np.clip(0.8 + (stain - 0.5) * 0.15, 0, 1), 2.4, ao=1 - 0.6 * crack, height=h / h.max())
    # Metals: scanned brushing, with hammer marks, wear and tarnish worked out here.
    brush, brushN = load(os.path.join(E, 'Metal009_2K-JPG', 'Metal009_2K_Roughness.jpg'), grey=True), load(os.path.join(E, 'Metal009_2K-JPG', 'Metal009_2K_Normal.jpg'))
    smudge, fine, blotch = noise(3, 4, 6), noise(4, 40, 4), noise(5, 9, 5)
    def metal(name, rgb, rough, dents=0.0, tarnish=0.0, dark=(0.1, 0.08, 0.06), rust=0.0, metres=0.4, scratch=1.0):
        if not want(name): return
        t = np.clip((blotch * 0.6 + fine * 0.4 - 0.62 + tarnish * 0.5) * 3, 0, 1)[..., None] * min(1, tarnish * 1.6)
        c = np.array(rgb, np.float32) * (0.9 + 0.2 * smudge[..., None]); c = c * (1 - t) + np.array(dark, np.float32) * t
        r = np.clip(np.clip((noise(8, 7, 6) - 0.66 + rust * 0.3) * 5, 0, 1) * (rust > 0), 0, 1)
        c = c * (1 - r[..., None]) + np.array([0.33, 0.15, 0.06]) * (0.6 + 0.8 * fine[..., None]) * r[..., None]
        h = noise(6, 22, 2) * dents + fine * 0.12 * (t[..., 0] + r)
        n = relief(h, 9); n = np.clip(n + (brushN - 0.5) * 0.7 * scratch, 0, 1)
        save(name, np.clip(c, 0, 1), n, np.clip(rough + (smudge - 0.5) * 0.28 + (brush - brush.mean()) * 0.5 * scratch + t[..., 0] * 0.25 + r * 0.5, 0.05, 1), metres, height=h, metal=1 - np.maximum(t[..., 0] * 0.6, r))
    metal('steel', (0.66, 0.67, 0.69), 0.3); metal('silver', (0.86, 0.84, 0.8), 0.2, dents=0.1, tarnish=0.1); metal('iron', (0.3, 0.29, 0.285), 0.5, dents=0.7, tarnish=0.25, dark=(0.12, 0.11, 0.1), rust=0.01)
    metal('rusty', (0.3, 0.27, 0.25), 0.6, dents=0.6, tarnish=0.4, rust=0.75); metal('gold', (0.95, 0.72, 0.32), 0.22, dents=0.12, tarnish=0.05, dark=(0.5, 0.32, 0.1)); metal('brass', (0.78, 0.58, 0.28), 0.32, dents=0.2, tarnish=0.16, dark=(0.42, 0.29, 0.12)); metal('copper', (0.8, 0.45, 0.3), 0.32, dents=0.5, tarnish=0.18, dark=(0.4, 0.2, 0.13))
    # Plain things. `plain` is the quiet default; tint it with vertex colour.
    def made(name, rgb, rough, bump, metres, spread=0.1, h=None, ao=None):
        if not want(name): return
        h = noise(12, 12, 6) if h is None else h
        save(name, np.clip(np.array(rgb, np.float32) * (1 - spread + 2 * spread * h[..., None]), 0, 1), relief(h, bump), np.clip(rough + (fine - 0.5) * 0.15, 0.03, 1), metres, height=h, ao=ao)
    made('plain', (0.8, 0.8, 0.8), 0.75, 1.5, 0.5, 0.08); made('ceramic', (0.86, 0.84, 0.8), 0.28, 1.0, 0.4, 0.05); made('wax', (0.92, 0.86, 0.72), 0.42, 1.2, 0.3, 0.06)
    made('paper', (0.84, 0.75, 0.57), 0.88, 2.2, 0.4, 0.14, noise(21, 5, 8, 0.62)); made('bone', (0.85, 0.79, 0.66), 0.5, 2.0, 0.3, 0.12, noise(22, 6, 6, 0.55, (1, 5)))
    made('straw', (0.72, 0.58, 0.3), 0.85, 6.0, 0.5, 0.4, noise(23, 5, 5, 0.75, (1, 14)))
    made('crust', (0.68, 0.42, 0.18), 0.7, 5.0, 0.3, 0.35, noise(24, 9, 7, 0.6)); made('skin', (0.8, 0.58, 0.46), 0.5, 1.6, 0.25, 0.07, noise(25, 40, 4, 0.7))
    made('scales', (0.6, 0.6, 0.6), 0.42, 9.0, 0.3, 0.25)
    # Fur and hair: long strands along v.
    made('fur', (0.6, 0.6, 0.6), 0.7, 7.0, 0.3, 0.45, noise(26, 3, 6, 0.8, (1, 24)))
    if want('mail'):  # Riveted rings, each through its four neighbours, in rows that lean one way and then the other.
        n = 16; pitch = SIZE / n; y, x = np.mgrid[0:SIZE, 0:SIZE].astype(np.float32) / pitch; h = np.full((SIZE, SIZE), -1.0, np.float32)
        for row in range(-2, 2 * n + 2):
            cy, side = row * 0.5 + 0.25, 1 if row % 2 else -1; dy = (y - cy) * 1.12
            near = np.abs(dy) < 0.75
            for step in (-1, 0, 1):
                dx = (x - row % 2 * 0.5 + 0.5) % 1 - 0.5 + step; d = np.hypot(dx, dy); wire = 0.0132 - (d - 0.52) ** 2
                z = np.sqrt(np.maximum(wire, 0)) + side * dx * 0.42 - 0.1 * dy
                h = np.where(near & (wire > 0), np.maximum(h, z), h)
        solid = h > -0.9; deep = np.where(solid, h, -0.4); up = (deep - deep.min()) / (deep.max() - deep.min())
        grey = np.where(solid, 0.4 + 0.36 * up, 0.05)[..., None] * np.array((0.98, 1.0, 1.03), np.float32) * (0.85 + 0.3 * smudge[..., None])
        save('mail', np.clip(grey, 0, 1), relief(deep * pitch, 0.42), np.where(solid, 0.34 + (blotch - 0.5) * 0.2, 0.95), 0.12, ao=np.where(solid, 0.45 + 0.55 * up, 0.12), height=up, metal=np.where(solid, 1.0, 0.0))

if __name__ == '__main__': main(sys.argv[1], sys.argv[2:])
