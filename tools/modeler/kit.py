# Набор для 3D-агента (Blender). Подключать: sys.path.insert(0, 'tools/modeler'); from kit import *
# Метры, Z вверх, перед модели смотрит в -Y (в игре это +Z), низ стоит на 0, центр в начале координат.
import bpy, bmesh, math, os, subprocess
from mathutils import Matrix, Vector
from PIL import Image, ImageDraw

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.context.scene.unit_settings.system = 'METRIC'

def pbr(name, tex=None, color=(1, 1, 1), rough=0.6, metal=0.0, normal=1.0, coat=0.0, emit=None, emit_k=1.0, alpha=1.0):
    """Материал. tex — папка от tex.py (color/normal/rough/metal). color — оттенок поверх снимка (линейный RGB)."""
    m = bpy.data.materials.new(name); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; b = next(n for n in N if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; b.inputs['Coat Weight'].default_value = coat; b.inputs['Alpha'].default_value = alpha
    if emit: b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = emit_k
    def img(f, data):
        p = os.path.join(tex, f + '.jpg') if tex else ''
        if not os.path.exists(p): return None
        t = N.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(os.path.abspath(p), check_existing=True); t.image.colorspace_settings.name = 'Non-Color' if data else 'sRGB'; return t
    if (t := img('color', False)):
        if tuple(color) != (1, 1, 1):
            x = N.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; L.new(t.outputs[0], x.inputs[6]); x.inputs[7].default_value = (*color, 1); L.new(x.outputs[2], b.inputs['Base Color'])
        else: L.new(t.outputs[0], b.inputs['Base Color'])
    if (t := img('rough', True)): L.new(t.outputs[0], b.inputs['Roughness'])
    if (t := img('metal', True)): L.new(t.outputs[0], b.inputs['Metallic'])
    if (t := img('normal', True)): n = N.new('ShaderNodeNormalMap'); n.inputs['Strength'].default_value = normal; L.new(t.outputs[0], n.inputs['Color']); L.new(n.outputs[0], b.inputs['Normal'])
    return m

def add(name, verts, faces, mat, smooth=False):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update(); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    if mat: me.materials.append(mat)
    if smooth: me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    return o

def box(name, size, at, mat, rot=(0, 0, 0)):
    x, y, z = (s / 2 for s in size); o = add(name, [(-x, -y, -z), (x, -y, -z), (x, y, -z), (-x, y, -z), (-x, -y, z), (x, -y, z), (x, y, z), (-x, y, z)], [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], mat); o.location = at; o.rotation_euler = rot; return o

def lathe(name, profile, at, mat, seg=48):
    """Тело вращения вокруг Z: profile — [(радиус, высота), ...] снизу вверх."""
    V = [(r * math.cos(i / seg * math.tau), r * math.sin(i / seg * math.tau), z) for r, z in profile for i in range(seg)]; F = [(k * seg + i, k * seg + (i + 1) % seg, (k + 1) * seg + (i + 1) % seg, (k + 1) * seg + i) for k in range(len(profile) - 1) for i in range(seg)]
    if profile[0][0] > 1e-6: F.append(tuple(range(seg))[::-1])
    if profile[-1][0] > 1e-6: F.append(tuple(range((len(profile) - 1) * seg, len(profile) * seg)))
    o = add(name, V, F, mat, True); o.location = at; clean(o); return o

def tube(name, pts, r, mat, seg=6, cyclic=False):
    """Труба или провод по точкам."""
    c = bpy.data.curves.new(name, 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = seg; s = c.splines.new('POLY'); s.points.add(len(pts) - 1); s.use_cyclic_u = cyclic; c.use_fill_caps = True
    for p, q in zip(s.points, pts): p.co = (*q, 1)
    o = bpy.data.objects.new(name, c); bpy.context.collection.objects.link(o); c.materials.append(mat); return to_mesh(o, True)

def label(name, text, size, depth, at, mat, rot=(math.pi / 2, 0, 0), font=None):
    """Объёмные буквы (кириллица есть в /usr/share/fonts/**/DejaVuSans-Bold.ttf)."""
    c = bpy.data.curves.new(name, 'FONT'); c.body = text; c.size = size; c.extrude = depth / 2; c.bevel_depth = size * 0.012; c.bevel_resolution = 1; c.align_x = c.align_y = 'CENTER'; c.resolution_u = 4
    if font: c.font = bpy.data.fonts.load(font)
    o = bpy.data.objects.new(name, c); bpy.context.collection.objects.link(o); c.materials.append(mat); o.location = at; o.rotation_euler = rot; return to_mesh(o)

def to_mesh(o, smooth=False):
    bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); n = bpy.data.objects.new(o.name, me); n.matrix_world = o.matrix_world; bpy.context.collection.objects.link(n); bpy.data.objects.remove(o)
    if smooth: me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    return n

def clean(o, d=1e-5):
    b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.remove_doubles(b, verts=b.verts, dist=d); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(o.data); b.free()

def bevel(o, w=0.004, seg=2, angle=35):
    """Фаска на рёбрах + правильные нормали: без неё предмет выглядит игрушечным."""
    b = o.modifiers.new('b', 'BEVEL'); b.width = w; b.segments = seg; b.limit_method = 'ANGLE'; b.angle_limit = math.radians(angle); b.harden_normals = True; o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons)); return apply(o)

def apply(o):
    bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear(); o.data = me; return o

def uv_box(o, m=1.0):
    """Развёртка кубом в метрах: m — сколько метров занимает одна картинка."""
    me = o.data; uv = (me.uv_layers.active or me.uv_layers.new()).data; M = o.matrix_world; bpy.context.view_layer.update(); M = o.matrix_world; R = M.to_3x3()
    for p in me.polygons:
        n = R @ p.normal; k = max(range(3), key=lambda i: abs(n[i]))
        for l in p.loop_indices: v = M @ me.vertices[me.loops[l].vertex_index].co; uv[l].uv = ((v.y if k == 0 else v.x) / m, (v.y if k == 2 else v.z) / m)

def finish(name):
    """Слить всё в одну сетку (одна часть на материал). Подвижные детали сюда не отдавать: пометь o['keep'] = 1."""
    L = [o for o in bpy.context.scene.objects if o.type == 'MESH' and not o.get('keep')]; bpy.context.view_layer.update()
    for o in L:
        if not o.data.uv_layers: uv_box(o)
        o.data.uv_layers.active.name = 'UVMap'
        o.data.transform(o.matrix_world); o.matrix_world = Matrix.Identity(4)
    for o in bpy.context.scene.objects: o.select_set(o in L)
    bpy.context.view_layer.objects.active = L[0]; bpy.ops.object.join(); L[0].name = name; return L[0]

def check(max_tris=60000):
    """Отчёт: размеры, треугольники, материалы; список проблем пуст — модель годится."""
    dg = bpy.context.evaluated_depsgraph_get(); T = 0; mats = set(); lo, hi, bad = [1e9] * 3, [-1e9] * 3, []; bpy.context.view_layer.update()
    for o in (o for o in bpy.context.scene.objects if o.type == 'MESH'):
        me = o.evaluated_get(dg).to_mesh(); me.calc_loop_triangles(); T += len(me.loop_triangles); mats |= {m.name for m in o.data.materials if m}
        if not o.data.uv_layers: bad.append(f'{o.name}: нет развёртки')
        if not o.data.materials: bad.append(f'{o.name}: нет материала')
        z = sum(p.area < 1e-10 for p in me.polygons)
        if z > len(me.polygons) * 0.02: bad.append(f'{o.name}: вырожденных граней {z}')
        for v in me.vertices:
            w = o.matrix_world @ v.co
            for i in range(3): lo[i] = min(lo[i], w[i]); hi[i] = max(hi[i], w[i])
    if T > max_tris: bad.append(f'треугольников {T} > {max_tris}')
    if len(mats) > 8: bad.append(f'материалов {len(mats)} > 8')
    if abs(lo[2]) > 0.02: bad.append(f'низ не на земле: {lo[2]:.3f} м')
    r = {'размер_м': [round(b - a, 3) for a, b in zip(lo, hi)], 'треугольников': T, 'материалов': len(mats), 'проблемы': bad}; print(r); return r

def export(path):
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True); bpy.ops.export_scene.gltf(filepath=os.path.abspath(path), export_format='GLB', export_apply=True, export_yup=True, export_image_format='AUTO', export_tangents=False, export_cameras=False, export_lights=False); print(path, round(os.path.getsize(path) / 1e6, 2), 'МБ')

def shots(out, glb=None, size=720, samples=40, views=((-35, 12), (35, 12), (145, 14), (-60, 40)), close=None):
    """Лист снимков при дневном солнце. glb — снять готовый файл (как он уйдёт в игру). close=[((x,y,z), расстояние, азимут, высота), ...] — крупные планы."""
    if glb:
        t = os.path.abspath(out) + '.open.glb'; subprocess.run(['node', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'pack.mjs'), '--open', glb, t], check=True, capture_output=True); reset(); bpy.ops.import_scene.gltf(filepath=t); os.remove(t)
    S = bpy.context.scene; bpy.context.view_layer.update(); P = [o.matrix_world @ Vector(c) for o in S.objects if o.type == 'MESH' for c in o.bound_box]; lo = Vector([min(p[i] for p in P) for i in range(3)]); hi = Vector([max(p[i] for p in P) for i in range(3)]); C = (lo + hi) / 2; R = (hi - lo).length / 2
    S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = samples; S.cycles.use_denoising = True; S.render.resolution_x = S.render.resolution_y = size; S.view_settings.view_transform = 'AgX'
    g = add('_земля', [(-60, -60, lo.z), (60, -60, lo.z), (60, 60, lo.z), (-60, 60, lo.z)], [(0, 1, 2, 3)], pbr('_земля', color=(0.16, 0.16, 0.155), rough=0.9))
    w = S.world or bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (0.5, 0.65, 0.9, 1); bg.inputs[1].default_value = 0.9
    s = bpy.data.objects.new('_солнце', bpy.data.lights.new('_солнце', 'SUN')); s.data.energy = 4; s.data.angle = 0.01; s.data.color = (1, 0.93, 0.82); s.rotation_euler = (math.radians(48), 0, math.radians(-38)); S.collection.objects.link(s)
    cam = bpy.data.objects.new('_камера', bpy.data.cameras.new('_камера')); cam.data.lens = 60; S.collection.objects.link(cam); S.camera = cam; I = []
    for i, (t, d, az, el) in enumerate([(C, R * 2.9, a, e) for a, e in views] + [(Vector(t), d, a, e) for t, d, a, e in (close or [])]):
        a, e = math.radians(az), math.radians(el); cam.location = t + Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) * d; cam.location.z = max(cam.location.z, lo.z + 0.05); cam.rotation_euler = (t - cam.location).to_track_quat('-Z', 'Y').to_euler(); f = f'{os.path.abspath(out)}.{i}.png'; S.render.filepath = f; bpy.ops.render.render(write_still=True); I.append(Image.open(f).convert('RGB')); os.remove(f)
    n = 2 if len(I) < 5 else 3; sheet = Image.new('RGB', (size * n, size * -(-len(I) // n)))
    for i, im in enumerate(I): sheet.paste(im, (i % n * size, i // n * size))
    sheet.save(out)
    for o in (g, s, cam): bpy.data.objects.remove(o)
    print('снимки:', out)
