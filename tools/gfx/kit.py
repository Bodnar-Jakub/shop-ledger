"""Modelling helpers for Blender as a Python module (pip install bpy). Every model in public/gfx/models is made by a script in tools/gfx that uses this.

    from kit import *
    start()
    top = slab('counter', (2.4, 0.06, 0.8), at=(0, 0.95, 0), mat='oak', bevel=0.008)
    leg = lathe('counter/leg', [(0.03, 0), (0.045, 0.1), (0.03, 0.9)], mat='walnut')
    finish()
    save('furniture')

Everything here is given the GAME's way: x right, y up, z towards the viewer, in metres. (Blender is z up; `V` and `save` convert.)
Node names: "crate" and "crate/lid" together are `model('file', 'crate')` in the game. Add "crate@low" for a rough version if one is wanted (`rough`).
Material names: a surface from public/gfx/mat, with options: "oak", "steel polish=0.5" (0 to 1), "ceramic wet=0.6", "wax glow=2", or "glass".
Vertex colour (attribute "Color") multiplies the surface: use `tint`, `ao`, `wear`. White leaves it as it is.
"""
import math, os, random
import bpy, bmesh
import numpy as np
from mathutils import Matrix, Vector, Euler, noise as mnoise
from mathutils.bvhtree import BVHTree
import json

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
OUT = os.path.join(ROOT, 'public', 'gfx', 'models')
MATS = os.path.join(ROOT, 'public', 'gfx', 'mat')

def V(p): return Vector((p[0], -p[2], p[1]))
_TO = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))  # game -> blender
def turned(rot):
    """Game euler angles in radians (x, y, z) as a Blender matrix."""
    return _TO @ Euler(rot, 'XYZ').to_matrix().to_4x4() @ _TO.inverted()

def start():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def metres(mat):
    f = os.path.join(MATS, mat.split(' ')[0] + '.json')
    return json.load(open(f))['metres'] if os.path.exists(f) else 1.0

def material(name):
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name); m.use_nodes = True
    base = os.path.join(MATS, name.split(' ')[0]); n = m.node_tree; b = n.nodes.get('Principled BSDF')
    if os.path.exists(base + '.c.webp'):  # so that `preview` looks like the game
        c = n.nodes.new('ShaderNodeTexImage'); c.image = bpy.data.images.load(base + '.c.webp', check_existing=True)
        v = n.nodes.new('ShaderNodeVertexColor'); v.layer_name = 'Color'; mix = n.nodes.new('ShaderNodeMixRGB'); mix.blend_type = 'MULTIPLY'; mix.inputs[0].default_value = 1
        n.links.new(c.outputs[0], mix.inputs[1]); n.links.new(v.outputs[0], mix.inputs[2]); n.links.new(mix.outputs[0], b.inputs['Base Color'])
        d = n.nodes.new('ShaderNodeTexImage'); d.image = bpy.data.images.load(base + '.d.webp', check_existing=True); d.image.colorspace_settings.name = 'Non-Color'
        s = n.nodes.new('ShaderNodeSeparateColor'); n.links.new(d.outputs[0], s.inputs[0]); n.links.new(s.outputs[2], b.inputs['Roughness'])
        q = n.nodes.new('ShaderNodeCombineColor'); q.inputs[2].default_value = 1; n.links.new(s.outputs[0], q.inputs[0]); n.links.new(s.outputs[1], q.inputs[1])
        nm = n.nodes.new('ShaderNodeNormalMap'); n.links.new(q.outputs[0], nm.inputs[1]); n.links.new(nm.outputs[0], b.inputs['Normal'])
        e = n.nodes.new('ShaderNodeTexImage'); e.image = bpy.data.images.load(base + '.m.webp', check_existing=True); e.image.colorspace_settings.name = 'Non-Color'
        t = n.nodes.new('ShaderNodeSeparateColor'); n.links.new(e.outputs[0], t.inputs[0]); n.links.new(t.outputs[2], b.inputs['Metallic'])
    elif name == 'glass':
        b.inputs['Transmission Weight'].default_value = 1; b.inputs['Roughness'].default_value = 0.05
    return m

def _own(name, me, mat, at=(0, 0, 0), rot=(0, 0, 0)):
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    if mat and not me.materials: me.materials.append(material(mat))
    o.matrix_world = Matrix.Translation(V(at)) @ turned(rot)
    return o

def from_mesh(name, verts, faces, mat, at=(0, 0, 0), rot=(0, 0, 0), smooth=True):
    """Points in game axes."""
    me = bpy.data.meshes.new(name); me.from_pydata([V(v) for v in verts], [], faces); me.validate(); me.update()
    o = _own(name, me, mat, at, rot)
    if smooth: shade(o)
    return o

def shade(o, angle=40):
    """Smooth, but sharp where faces meet at more than `angle` degrees."""
    me = o.data; me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    bm = bmesh.new(); bm.from_mesh(me)
    for e in bm.edges: e.smooth = not (len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(angle))
    bm.to_mesh(me); bm.free(); return o

def modify(o, kind, **k):
    """Adds a Blender modifier and applies it at once."""
    m = o.modifiers.new('m', kind)
    for a, b in k.items(): setattr(m, a, b)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    old = o.data; o.modifiers.clear(); o.data = me
    if old.users == 0: bpy.data.meshes.remove(old)
    return o

def bevel(o, width=0.006, segments=2, angle=35): 
    modify(o, 'BEVEL', width=width, segments=segments, limit_method='ANGLE', angle_limit=math.radians(angle), harden_normals=False); return shade(o, 50)
def subdivide(o, levels=1, simple=False): return modify(o, 'SUBSURF', levels=levels, render_levels=levels, subdivision_type='SIMPLE' if simple else 'CATMULL_CLARK')
def rough(o, ratio=0.35):
    """A lighter copy called "<node>@low" of a finished object, for low graphics."""
    c = o.copy(); c.data = o.data.copy(); head, _, rest = o.name.partition('/'); c.name = head + '@low' + ('/' + rest if rest else ''); bpy.context.collection.objects.link(c)
    return modify(c, 'DECIMATE', ratio=ratio)

def slab(name, size, at=(0, 0, 0), rot=(0, 0, 0), mat='oak', bevel_=None, bevel=0.005, cuts=0, segments=2, warp=0.0, seed=0):
    """A box about its middle, with worn, rounded edges. `cuts` > 0 divides it along its longest side; `warp` in metres bends it like real timber."""
    x, y, z = (s / 2 for s in size); bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts: v.co = Vector((v.co.x * size[0], v.co.y * size[2], v.co.z * size[1]))
    if cuts:
        axis = max(range(3), key=lambda i: (size[0], size[2], size[1])[i])
        along = [e for e in bm.edges if abs((e.verts[0].co - e.verts[1].co)[axis]) > 1e-6]
        bmesh.ops.subdivide_edges(bm, edges=along, cuts=cuts, use_grid_fill=True)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = _own(name, me, mat, at, rot); w = min(bevel, min(size) * 0.3)
    globals()['bevel'](o, w, segments)
    if warp: jitter(o, warp, scale=1.6 / max(size), seed=seed)
    return o

def lathe(name, profile, at=(0, 0, 0), rot=(0, 0, 0), mat='oak', around=32, smooth=40, caps=True):
    """Turned from (radius, height) pairs, bottom to top."""
    verts, faces = [], []
    for r, y in profile: verts += [(math.cos(a) * r, y, math.sin(a) * r) for a in (2 * math.pi * i / around for i in range(around))]
    for j in range(len(profile) - 1):
        for i in range(around): a, b = j * around + i, j * around + (i + 1) % around; faces.append((a, a + around, b + around, b))
    if caps: faces += [tuple(range(around)), tuple(reversed(range((len(profile) - 1) * around, len(profile) * around)))]
    o = from_mesh(name, verts, faces, mat, at, rot, smooth=False)
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free()
    shade(o, smooth); uv_around(o); return o

def tube(name, points, radius, at=(0, 0, 0), rot=(0, 0, 0), mat='iron', around=12, closed=False, steps=6):
    """A round bar, rope or branch through points; `radius` is one number or one for each point."""
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.resolution_u = steps; cu.bevel_depth = 1; cu.bevel_resolution = max(1, around // 4 - 1); cu.use_fill_caps = True
    s = cu.splines.new('NURBS' if len(points) > 2 else 'POLY'); s.points.add(len(points) - 1)
    for i, p in enumerate(points): s.points[i].co = (*V(p), 1); s.points[i].radius = radius[i] if hasattr(radius, '__len__') else radius
    s.use_endpoint_u = not closed; s.use_cyclic_u = closed; s.order_u = min(4, len(points))
    tmp = bpy.data.objects.new(name, cu); bpy.context.collection.objects.link(tmp); bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(tmp)
    o = _own(name, me, mat, at, rot); return shade(o, 50)

def outline(name, shape, thick, at=(0, 0, 0), rot=(0, 0, 0), mat='steel', bevel=0.002, holes=()):
    """A flat shape in x and y, given thickness in z, with bevelled edges."""
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'; cu.extrude = max(1e-4, thick / 2 - bevel); cu.bevel_depth = bevel; cu.bevel_resolution = 1; cu.offset = -bevel
    for loop in (shape, *holes):
        s = cu.splines.new('POLY'); s.points.add(len(loop) - 1); s.use_cyclic_u = True
        for i, (x, y) in enumerate(loop): s.points[i].co = (x, y, 0, 1)
    tmp = bpy.data.objects.new(name, cu); bpy.context.collection.objects.link(tmp); bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(tmp)
    me.transform(Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1))))
    return shade(_own(name, me, mat, at, rot), 35)

def ball(name, size, at=(0, 0, 0), rot=(0, 0, 0), mat='plain', detail=3):
    """An ellipsoid of even triangles, good to sculpt with `jitter`."""
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=detail, radius=1)
    for v in bm.verts: v.co = Vector((v.co.x * size[0], v.co.y * size[2], v.co.z * size[1]))
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); return shade(_own(name, me, mat, at, rot), 80)

def blend(name, balls, mat='plain', res=0.01, at=(0, 0, 0), rot=(0, 0, 0)):
    """Soft organic shapes: (x, y, z, radius) or (x, y, z, rx, ry, rz) melted into one skin."""
    mb = bpy.data.metaballs.new(name); mb.resolution = res; mb.render_resolution = res; mb.threshold = 0.3
    for b in balls:
        e = mb.elements.new(type='ELLIPSOID'); e.co = V(b[:3]); r = b[3:] if len(b) == 6 else (b[3],) * 3; m = max(r); e.radius = m * 1.55; e.size_x, e.size_y, e.size_z = r[0] / m, r[2] / m, r[1] / m
    tmp = bpy.data.objects.new(name, mb); bpy.context.collection.objects.link(tmp); bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(tmp)
    return shade(_own(name, me, mat, at, rot), 80)

def points(o): a = np.empty(len(o.data.vertices) * 3, np.float32); o.data.vertices.foreach_get('co', a); return a.reshape(-1, 3)
def move_points(o, a): o.data.vertices.foreach_set('co', np.asarray(a, np.float32).ravel()); o.data.update(); return o
def sculpt(o, fn):
    """Moves every point: fn((x, y, z)) -> (x, y, z), in the object's own game axes."""
    for v in o.data.vertices: c = v.co; v.co = V(fn((c.x, c.z, -c.y)))
    o.data.update(); return o
def jitter(o, amount, scale=6.0, seed=0, octaves=3, along_normals=False):
    """Uneven, as made by hand: smooth noise of `amount` metres. Coinciding points move together."""
    off = Vector((seed * 7.31, seed * 3.17, seed * 5.71))
    for v in o.data.vertices:
        p = v.co * scale + off
        if along_normals: v.co += v.normal * mnoise.fractal(p, 1.0, 2.0, octaves) * amount
        else: v.co += Vector((mnoise.fractal(p, 1.0, 2.0, octaves), mnoise.fractal(p + Vector((31, 0, 0)), 1.0, 2.0, octaves), mnoise.fractal(p + Vector((0, 57, 0)), 1.0, 2.0, octaves))) * amount
    o.data.update(); return o

def uv_box(o, turn=False):
    """Lays the surface on in metres from whichever side each face looks at, grain (v) along the longest side. `turn` swaps the way of the grain."""
    me = o.data; uv = me.uv_layers.get('UVMap') or me.uv_layers.new(name='UVMap'); co = points(o); size = co.max(0) - co.min(0); long = int(size.argmax()); shift = random.Random(o.name).random
    a, b = shift(), shift(); ms = [metres(m.name) if m else 1 for m in me.materials] or [1]
    for f in me.polygons:
        n = [abs(x) for x in f.normal]; k = n.index(max(n)); axes = [(1, 2), (0, 2), (0, 1)][k]; u, v = axes
        if (u == long) != turn and long in axes: u, v = v, u
        m = ms[min(f.material_index, len(ms) - 1)]
        for l in f.loop_indices: p = me.vertices[me.loops[l].vertex_index].co; uv.data[l].uv = (p[u] / m + a, p[v] / m + b)
    return o
def uv_around(o, axis=2, repeat=None):
    """Wraps the surface round the upright axis, v along it."""
    me = o.data; uv = me.uv_layers.get('UVMap') or me.uv_layers.new(name='UVMap'); m = metres(me.materials[0].name) if me.materials else 1; co = points(o); r = float(np.hypot(co[:, 0], co[:, 1]).max()); n = repeat or max(1, round(2 * math.pi * r / m))
    for f in me.polygons:
        flat = abs(f.normal.z) > 0.85; us = []
        for l in f.loop_indices:
            p = me.vertices[me.loops[l].vertex_index].co
            if flat: uv.data[l].uv = (p.x / m, p.y / m); continue
            us.append((l, math.atan2(p.y, p.x) / (2 * math.pi), p.z / m))
        if us:
            top = max(u for _, u, _ in us)
            for l, u, v in us: uv.data[l].uv = ((u + 1 if top - u > 0.5 else u) * n, v)
    return o

def _color(o):
    me = o.data; c = me.color_attributes.get('Color')
    if not c: c = me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER'); c.data.foreach_set('color', np.ones(len(me.loops) * 4, np.float32))
    return c
def _mul(o, k):
    """k: one value or three for each corner."""
    c = _color(o); a = np.empty(len(o.data.loops) * 4, np.float32); c.data.foreach_get('color', a); a = a.reshape(-1, 4); a[:, :3] *= k if k.ndim == 2 else k[:, None]; c.data.foreach_set('color', a.ravel())
def linear(hex_):
    h = hex_.lstrip('#'); return [((x / 12.92) if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4) for x in (int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))]
def dye(o, hex_):
    """Makes the surface look this colour on average, keeping its pattern."""
    f = os.path.join(MATS, o.data.materials[0].name.split(' ')[0] + '.json'); mean = json.load(open(f))['mean'] if os.path.exists(f) else (1, 1, 1)
    c = linear(hex_); _mul(o, np.tile(np.array([c[i] / mean[i] for i in range(3)], np.float32), (len(o.data.loops), 1))); return o
def tint(o, rgb):
    """Multiplies the colour: (0.8, 0.75, 0.7), or a function of the point in game axes that gives one."""
    me = o.data
    if callable(rgb): k = np.array([rgb((c.x, c.z, -c.y)) for c in (me.vertices[l.vertex_index].co for l in me.loops)], np.float32)
    else: k = np.tile(np.array(rgb, np.float32), (len(me.loops), 1))
    _mul(o, k); return o
def ao(objects=None, reach=0.25, rays=48, strength=0.85):
    """Shade where things meet, baked into vertex colour with every given object casting. Dense enough meshes only: it lives in the points."""
    objects = objects or [o for o in bpy.context.scene.objects if o.type == 'MESH']; vs, fs, n = [], [], 0
    for o in objects:
        m = o.matrix_world; vs += [m @ v.co for v in o.data.vertices]; fs += [[i + n for i in p.vertices] for p in o.data.polygons]; n = len(vs)
    tree = BVHTree.FromPolygons(vs, fs); rng = random.Random(5); dirs = []
    for i in range(rays): z = (i + 0.5) / rays; a = i * 2.39996; r = math.sqrt(1 - z * z); dirs.append(Vector((math.cos(a) * r, math.sin(a) * r, z)))
    for o in objects:
        m, r3 = o.matrix_world, o.matrix_world.to_3x3(); me = o.data; seen = {}; out = np.ones(len(me.loops), np.float32); normals = me.corner_normals
        for l in me.loops:
            nn = normals[l.index].vector; key = (l.vertex_index, round(nn.x, 1), round(nn.y, 1), round(nn.z, 1))
            if key not in seen:
                w = (r3 @ nn).normalized(); q = Vector((0, 0, 1)).rotation_difference(w); p = m @ me.vertices[l.vertex_index].co + w * 0.0015; dark = 0.0
                for d in dirs:
                    hit = tree.ray_cast(p, q @ d, reach)
                    if hit[0] is not None: dark += (1 - hit[3] / reach) * d.z
                seen[key] = 1 - strength * min(1, dark / (rays * 0.5) * 1.15)
            out[l.index] = seen[key]
        _mul(o, out)
def wear(o, light=0.25, dirt=0.35, seed=0):
    """Paler on edges that hands and feet rub, darker and dirtier in patches. Needs bevels to have something to rub."""
    me = o.data; bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table(); sharp = []
    for v in bm.verts:
        try: s = sum(e.calc_face_angle_signed(0) for e in v.link_edges) / max(1, len(v.link_edges))
        except Exception: s = 0
        sharp.append(max(0, min(1, s * 1.6)))
    bm.free(); off = Vector((seed * 3.3, 1.7, seed * 1.9))
    k = [1 + light * sharp[v.index] * (0.5 + 0.9 * abs(mnoise.noise(v.co * 14 + off))) - dirt * max(0, mnoise.fractal(v.co * 4 + off, 1.0, 2.0, 3)) for v in me.vertices]
    _mul(o, np.array([k[l.vertex_index] for l in me.loops], np.float32)); return o

def join(name, objects):
    """One object (one node) from several, keeping every material."""
    for o in objects: _color(o); (o.data.uv_layers or [uv_box(o)])
    for o in bpy.context.scene.objects: o.select_set(o in objects)
    bpy.context.view_layer.objects.active = objects[0]; bpy.ops.object.join(); o = bpy.context.view_layer.objects.active; o.name = name; return o
def bake_place(o): o.data.transform(o.matrix_world); o.matrix_world = Matrix.Identity(4); return o
def dup(o, name, at=(0, 0, 0), rot=(0, 0, 0)):
    c = o.copy(); c.data = o.data.copy(); c.name = name; bpy.context.collection.objects.link(c); c.matrix_world = Matrix.Translation(V(at)) @ turned(rot) @ o.matrix_world; return c
def load_glb(path):
    """Brings in another model, such as a Poly Haven scan, and returns its meshes."""
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=path); return [o for o in bpy.data.objects if o not in before and o.type == 'MESH']

def finish(ao_=True, reach=0.25, rays=32, each=True):
    """Lays surfaces on whatever has none yet and shades the corners. With `each`, things of different nodes do not shade one another."""
    all_ = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    for o in all_:
        if not o.data.uv_layers: uv_box(o)
        _color(o)
    if not ao_: return
    groups = {}
    for o in all_:
        if any(m and m.name.startswith('glass') for m in o.data.materials): continue
        groups.setdefault(o.name.split('/')[0] if each else '', []).append(o)
    for g in groups.values(): ao(g, reach, rays)
def triangles(node=None): return sum(len(p.vertices) - 2 for o in bpy.context.scene.objects if o.type == 'MESH' and (node is None or o.name.split('/')[0] == node) for p in o.data.polygons)
def fit_colours(o):
    """A file holds vertex colour up to 1 only. Brighter ones are divided, and the surface's name says by how much ("leather gain=4"), which `model` in the game multiplies back."""
    me = o.data; c = me.color_attributes.get('Color')
    if not c or c.domain != 'CORNER': return
    a = np.empty(len(me.loops) * 4, np.float32); c.data.foreach_get('color', a); a = np.maximum(a.reshape(-1, 4), 0); slot = np.zeros(len(me.loops), int)
    for f in me.polygons: slot[f.loop_start:f.loop_start + f.loop_total] = f.material_index
    for i, m in enumerate(me.materials):
        mine = slot == i
        if not m or not mine.any() or m.name.startswith('glass') or ' gain=' in m.name: continue
        top = float(np.percentile(a[mine, :3].max(1), 99.8))
        if top > 1.001: gain = 2 ** math.ceil(math.log2(top)); a[mine, :3] /= gain; me.materials[i] = material(f'{m.name} gain={gain}')
    c.data.foreach_set('color', a.ravel())
def save(name):
    for o in bpy.context.scene.objects:
        if o.type == 'MESH': fit_colours(o)
    os.makedirs(OUT, exist_ok=True); path = os.path.join(OUT, name + '.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_image_format='NONE', export_yup=True, export_apply=True, export_vertex_color='NAME', export_vertex_color_name='Color', export_all_vertex_colors=False, export_animations=False, export_skins=True, export_morph=False, export_tangents=False, export_extras=False)
    print(f'{name}.glb {os.path.getsize(path) / 1e6:.1f} MB, {triangles()} triangles')
def preview(path, at=(0, 0.5, 0), frm=(1.2, 1.1, 1.8), size=(900, 700), samples=24, lens=50):
    """A quick Cycles picture on the processor, to look at while modelling."""
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = samples; s.cycles.use_denoising = True; s.render.resolution_x, s.render.resolution_y = size; s.render.filepath = path; s.render.threads_mode = 'FIXED'; s.render.threads = 2
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); cam.data.lens = lens; cam.data.clip_start = 0.01; s.collection.objects.link(cam); cam.location = V(frm); cam.rotation_euler = (V(at) - V(frm)).to_track_quat('-Z', 'Y').to_euler(); s.camera = cam
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.5, 0.48, 0.45, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.5
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'AREA')); far = (V(frm) - V(at)).length; sun.data.energy = 60 * far * far; sun.data.size = far * 0.6; sun.location = V(at) + Vector((-far, -far * 0.7, far * 1.2)); sun.rotation_euler = (V(at) - sun.location).to_track_quat('-Z', 'Y').to_euler(); s.collection.objects.link(sun)
    bpy.ops.render.render(write_still=True)
    for o in (cam, sun): bpy.data.objects.remove(o)
