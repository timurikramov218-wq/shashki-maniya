# Уличный кофе-киоск, корпус 3,0 x 2,2 x 2,9 м. Собрать заново:
#   ~/.cache/modeler/v/bin/python tools/models/kiosk_coffee.py --out <временная папка>   → kiosk.glb, kiosk.min.glb
#   ... --shots kiosk.png [--glb] [--size 720 --samples 48] [--only 0,3]  → лист снимков (--glb: с упакованного файла)
# Подвижное: узлы kiosk_canopy (козырёк: открыт rotation.x = -87°, закрыт 0), kiosk_strut_L/R_rod/_body (шток и цилиндр газлифта: закрыто rotation.x = +3,8°, цилиндр едет за петлёй на козырьке), kiosk_door (дверь: наружу rotation.y в игре > 0) — пустышки на оси петель.
import sys, os, math, random, argparse, subprocess
H = os.path.dirname(os.path.abspath(__file__)); MOD = os.path.join(H, '..', 'modeler'); sys.path.insert(0, MOD)
import numpy as np
from kit import *
from mathutils.bvhtree import BVHTree
from PIL import ImageFont, ImageFilter
ap = argparse.ArgumentParser(); ap.add_argument('--out', default='/tmp/kiosk'); ap.add_argument('--shots'); ap.add_argument('--glb', action='store_true'); ap.add_argument('--size', type=int, default=480); ap.add_argument('--samples', type=int, default=16); ap.add_argument('--only'); A = ap.parse_args()
OUT = os.path.abspath(A.out); TEX = os.path.join(OUT, 'tex'); PREP = os.path.join(OUT, 'prep'); R = random.Random(7); NP = np.random.default_rng(7)

# ---------- картинки ----------
def fetch():
    need = [i for i in ('Wood092', 'Metal027', 'Metal009', 'Tiles107') if not os.path.exists(f'{TEX}/{i}/color.jpg')]
    if need: subprocess.run([sys.executable, os.path.join(MOD, 'tex.py'), *need, '--res', '1K', '--out', TEX], check=True)

def lin(c): return tuple((x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4) for x in c)
def srgb(a): return np.where(a <= .0031308, a * 12.92, 1.055 * np.maximum(a, 1e-6) ** (1 / 2.4) - .055)
def noise(n, cells, seed):
    """Бесшовный мягкий шум 0..1."""
    g = np.random.default_rng(seed).random((cells, cells)); g = np.pad(g, ((1, 2), (1, 2)), 'wrap'); im = Image.fromarray((g * 255).astype('uint8')); k = n // cells
    return np.asarray(im.resize(((cells + 3) * k,) * 2, Image.BICUBIC), float)[k + k // 2:k + k // 2 + n, k + k // 2:k + k // 2 + n] / 255

def prep(name, src, size, gain=None, nsize=512, rough=None, turn=False):
    d = f'{PREP}/{name}'; os.makedirs(d, exist_ok=True); s = f'{TEX}/{src}'
    c = np.asarray(Image.open(f'{s}/color.jpg').convert('RGB').resize((size, size), Image.LANCZOS), float) / 255; c = np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
    if gain: c = gain(c)
    if turn: c = np.rot90(c)  # волокно/шлифовка вдоль V
    Image.fromarray((srgb(np.clip(c, 0, 1)) * 255).round().astype('uint8')).save(f'{d}/color.jpg', quality=96)
    n = np.asarray(Image.open(f'{s}/normal.jpg').convert('RGB').resize((nsize, nsize), Image.LANCZOS))
    if turn: n = np.rot90(n); n = np.stack([255 - n[..., 1], n[..., 0], n[..., 2]], -1)
    Image.fromarray(n).save(f'{d}/normal.jpg', quality=95)
    r = np.asarray(Image.open(f'{s}/rough.jpg').convert('L').resize((nsize, nsize), Image.LANCZOS), float) / 255
    if rough: r = rough(r)
    if turn: r = np.rot90(r)
    Image.fromarray((np.clip(r, 0, 1) * 255).astype('uint8')).save(f'{d}/rough.jpg', quality=95); return d

# Общая картинка мелочи: надписи, экраны, упаковка и «образцы» цвета. Имя → (x, y, ш, в) в пикселях 1024.
AT = {}; EM = {}; RO = {}
SW = dict(white=(.70, .69, .66), cream=(.66, .59, .47), black=(.022, .022, .024), rubber=(.035, .035, .037), kraft=(.40, .26, .145), grey=(.42, .43, .43), greyd=(.17, .175, .18), blue=(.03, .13, .42), red=(.34, .045, .03), green=(.05, .13, .075), brown=(.10, .045, .02), steelp=(.50, .51, .52), floor=(.10, .085, .07), in_white=(.70, .68, .64), in_black=(.03, .028, .027), in_kraft=(.42, .27, .15), in_grey=(.36, .35, .34), in_green=(.06, .14, .085), in_cab=(.075, .075, .078), in_ceil=(.62, .58, .52), in_choc=(.075, .03, .015))
def atlas():
    F = lambda s, w='Bold': ImageFont.truetype(f'/usr/share/fonts/opentype/inter/Inter-{w}.otf', s)
    col = Image.new('RGB', (1024, 1024), (40, 40, 40)); em = np.zeros((1024, 1024)); ro = np.full((1024, 1024), .5); D = ImageDraw.Draw(col)
    def reg(n, x, y, w, h, bg, e=0, r=.5): AT[n] = (x, y, w, h); D.rectangle((x, y, x + w - 1, y + h - 1), fill=bg); em[y:y + h, x:x + w] = e; ro[y:y + h, x:x + w] = r; return x, y, w, h
    def T(x, y, s, sz, f=(235, 228, 214), w='Bold', a='la'): D.text((x, y), s, font=F(sz, w), fill=f, anchor=a)
    def cup(cx, cy, s, body, lid, band):
        D.polygon([(cx - .30 * s, cy - .42 * s), (cx + .30 * s, cy - .42 * s), (cx + .21 * s, cy + .5 * s), (cx - .21 * s, cy + .5 * s)], fill=body); D.polygon([(cx - .28 * s, cy - .2 * s), (cx + .28 * s, cy - .2 * s), (cx + .235 * s, cy + .22 * s), (cx - .235 * s, cy + .22 * s)], fill=band)
        D.rounded_rectangle((cx - .34 * s, cy - .5 * s, cx + .34 * s, cy - .41 * s), .03 * s, fill=lid); D.rounded_rectangle((cx - .27 * s, cy - .6 * s, cx + .27 * s, cy - .49 * s), .04 * s, fill=lid); D.ellipse((cx - .07 * s, cy - .08 * s, cx + .07 * s, cy + .1 * s), fill=body)
    # меню над кофемашиной: три колонки
    x, y, w, h = reg('menu', 0, 0, 720, 280, (27, 28, 28), .55, .55); T(24, 16, 'МЕНЮ', 34, w='ExtraBold'); T(696, 34, 'цены в тыс. сум', 15, (190, 184, 172), 'Medium', 'ra'); D.line((24, 62, 696, 62), fill=(176, 126, 72), width=3)
    for i, (t, L) in enumerate((('КОФЕ', (('Эспрессо', '14'), ('Американо', '18'), ('Капучино', '24'), ('Латте', '26'), ('Раф', '30'))), ('НЕ КОФЕ', (('Какао', '24'), ('Чай чёрный', '12'), ('Чай зелёный', '12'), ('Матча', '32'), ('Лимонад', '22'))), ('К КОФЕ', (('Круассан', '18'), ('Маффин', '16'), ('Печенье', '10'), ('Сироп', '5'), ('Сливки', '6'))))):
        T(24 + i * 232, 74, t, 22, (206, 152, 92)); [(T(24 + i * 232, 106 + j * 32, a, 21, w='Medium'), T(226 + i * 232, 106 + j * 32, b, 21, w='SemiBold', a='ra')) for j, (a, b) in enumerate(L)]
    # афиша на простенке
    x, y, w, h = reg('poster', 720, 0, 304, 430, (212, 200, 178), 0, .45); T(872, 30, 'КОФЕ', 78, (38, 36, 34), 'Black', 'ma'); T(872, 116, 'С СОБОЙ', 41, (38, 36, 34), 'Black', 'ma'); cup(872, 285, 200, (238, 234, 226), (44, 42, 40), (150, 98, 54)); T(872, 396, 'ЗЕРНО СВЕЖЕЙ ОБЖАРКИ', 17, (96, 74, 52), a='ma')
    x, y, w, h = reg('hours', 0, 280, 180, 220, (30, 31, 32), 0, .4); D.rectangle((8, 288, 171, 491), outline=(214, 206, 190), width=2); T(90, 302, 'ОТКРЫТО', 26, a='ma'); T(90, 346, 'пн–пт', 17, w='Medium', a='ma'); T(90, 366, '7:30–21:00', 25, a='ma'); T(90, 410, 'сб–вс', 17, w='Medium', a='ma'); T(90, 430, '9:00–21:00', 25, a='ma')
    x, y, w, h = reg('pay', 180, 280, 120, 120, (222, 220, 214), 0, .4); [D.arc((194 - r + 20, 340 - r, 194 + r + 20, 340 + r), -45, 45, fill=(40, 42, 46), width=6) for r in (14, 28, 42)]; T(240, 378, 'КАРТА', 13, (40, 42, 46), a='ma')
    x, y, w, h = reg('cupw', 300, 280, 160, 120, (226, 220, 208), .22, .55); D.rectangle((300, 312, 459, 366), fill=(166, 116, 70)); [(D.ellipse((322 + i * 80, 322, 356 + i * 80, 356), fill=(48, 40, 34)), D.ellipse((331 + i * 80, 329, 347 + i * 80, 349), fill=(214, 180, 134))) for i in range(2)]
    x, y, w, h = reg('bag1', 460, 280, 120, 170, (38, 36, 35), .2, .5); D.rectangle((476, 330, 563, 410), fill=(214, 200, 172)); T(520, 340, 'ЗЕРНО', 20, (40, 34, 30), a='ma'); T(520, 366, 'тёмная\nобжарка', 14, (90, 66, 46), 'Medium', 'ma'); D.line((460, 296, 579, 296), fill=(70, 66, 62), width=2)
    x, y, w, h = reg('bag2', 580, 280, 120, 170, (150, 104, 62), .2, .6); D.rectangle((596, 330, 683, 410), fill=(236, 230, 218)); T(640, 340, 'ЗЕРНО', 20, (40, 34, 30), a='ma'); T(640, 366, 'светлая\nобжарка', 14, (120, 82, 50), 'Medium', 'ma'); D.line((580, 296, 699, 296), fill=(116, 78, 46), width=2)
    x, y, w, h = reg('pos', 180, 400, 120, 90, (26, 60, 74), .8, .15); T(240, 412, 'К оплате', 15, (210, 226, 232), 'Medium', 'ma'); T(240, 434, '24 000', 27, (240, 246, 248), a='ma'); D.rectangle((196, 470, 283, 484), fill=(66, 142, 92))
    x, y, w, h = reg('staff', 0, 500, 240, 60, (196, 196, 192), 0, .4); T(120, 516, 'СЛУЖЕБНЫЙ ВХОД', 21, (36, 38, 42), a='ma')
    x, y, w, h = reg('volt', 240, 500, 90, 90, (196, 160, 20), 0, .4); D.polygon([(285, 508), (322, 576), (248, 576)], outline=(20, 20, 20), width=5); D.polygon([(289, 524), (274, 552), (284, 552), (279, 571), (297, 543), (287, 543)], fill=(20, 20, 20))
    x, y, w, h = reg('meter', 330, 500, 120, 90, (58, 62, 62), 0, .12); D.rectangle((350, 516, 430, 544), fill=(150, 160, 140)); T(390, 518, '04718', 20, (30, 34, 30), 'Medium', 'ma'); [D.rectangle((346 + i * 23, 556, 362 + i * 23, 580), fill=(196, 196, 190)) for i in range(4)]
    x, y, w, h = reg('gauge', 450, 500, 64, 64, (210, 208, 200), .2, .2); D.ellipse((452, 502, 511, 561), outline=(30, 30, 30), width=3); [D.line((482 + 20 * math.cos(a), 532 + 20 * math.sin(a), 482 + 26 * math.cos(a), 532 + 26 * math.sin(a)), fill=(30, 30, 30), width=2) for a in [2.4 + i * .6 for i in range(8)]]; D.line((482, 532, 496, 516), fill=(160, 30, 20), width=3)
    x, y, w, h = reg('tag', 520, 500, 100, 50, (32, 32, 33), .2, .5); T(570, 512, '18 000', 22, a='ma')
    x, y, w, h = reg('btn', 620, 500, 100, 40, (18, 18, 19), .3, .3); [D.ellipse((630 + i * 18, 512, 642 + i * 18, 524), outline=(180, 200, 210), width=2) for i in range(5)]
    x, y, w, h = reg('plate', 720, 440, 200, 80, (150, 152, 152), 0, .35); T(732, 450, 'КИОСК ТОРГОВЫЙ', 17, (30, 30, 30)); [T(732, 474 + i * 14, s, 11, (40, 40, 40), 'Medium') for i, s in enumerate(('230 В   50 Гц   6,5 кВт   IP44', 'Масса 1450 кг     2024 г.', 'Зав. № 0317'))]
    def tex(n, x, y, w, h, a, b, cells, e, r):
        reg(n, x, y, w, h, (0, 0, 0), e, r); m = noise(256, cells, x + y)[:h, :w, None]; m = np.clip((m - .5) * 1.7 + .5, 0, 1); c = np.array(a) * (1 - m) + np.array(b) * m; col.paste(Image.fromarray((srgb(c) * 255).astype('uint8')), (x, y))
    tex('pastry', 0, 600, 128, 128, (.50, .24, .075), (.20, .062, .014), 16, .2, .45); tex('beans', 128, 600, 128, 128, (.022, .01, .006), (.12, .05, .024), 32, .12, .35)
    for i, (n, c) in enumerate(SW.items()): reg(n, 8 + (i % 14) * 70, 760 + i // 14 * 70, 66, 66, tuple(int(srgb(np.array(v)) * 255 + .5) for v in c), .34 if n[:3] == 'in_' else 0, {'black': .35, 'in_black': .3, 'in_white': .4, 'white': .45, 'rubber': .75, 'kraft': .8, 'in_kraft': .8, 'steelp': .4, 'floor': .6}.get(n, .5))
    d = f'{PREP}/print'; os.makedirs(d, exist_ok=True); col.save(f'{d}/color.jpg', quality=97, subsampling=0); Image.fromarray((ro * 255).astype('uint8')).resize((512, 512)).save(f'{d}/rough.jpg', quality=95)
    e = np.asarray(col, float) / 255; e = np.where(e <= .04045, e / 12.92, ((e + .055) / 1.055) ** 2.4) * em[..., None] * np.array([1, .86, .66]); Image.fromarray((srgb(e) * 255).astype('uint8')).resize((512, 512), Image.LANCZOS).save(f'{d}/emit.png')

def rect(n, i=2): x, y, w, h = AT[n]; return ((x + i) / 1024, 1 - (y + h - i) / 1024, (x + w - i) / 1024, 1 - (y + i) / 1024)
def sw(n): x, y, w, h = AT[n]; return ((x + w / 2) / 1024, 1 - (y + h / 2) / 1024)

# ---------- материалы ----------
def vcol(m):
    """Домножить цвет на краску вершин: оттенок доски, пыль, затенение в стыках."""
    N, L = m.node_tree.nodes, m.node_tree.links; b = next(n for n in N if n.type == 'BSDF_PRINCIPLED'); i = b.inputs['Base Color']; a = N.new('ShaderNodeVertexColor'); a.layer_name = 'Col'; x = N.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1
    if i.links: L.new(i.links[0].from_socket, x.inputs[6])
    else: x.inputs[6].default_value = i.default_value
    L.new(a.outputs[0], x.inputs[7]); L.new(x.outputs[2], i); return m
def glow(m, path, k):
    N, L = m.node_tree.nodes, m.node_tree.links; b = next(n for n in N if n.type == 'BSDF_PRINCIPLED'); t = N.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(path); L.new(t.outputs[0], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = k
def materials():
    n1 = noise(1024, 8, 3)[..., None]; n2 = noise(1024, 64, 4)[..., None]
    dark = prep('dark', 'Metal027', 1024, lambda c: (c / c.mean() * .5 + .5) * np.array([.082, .086, .090]) * (.80 + .28 * n1 + .16 * n2), 512, lambda r: .40 + (r - r.mean()) * 1.2 + .14 * (noise(512, 8, 5) - .5) + .10 * (noise(512, 32, 6) - .5))
    wood = prep('wood', 'Wood092', 1024, lambda c: ((q := c ** 1.15) * .56 + q.mean(2, keepdims=True) * .44) * np.array([.95, .87, .71]), 512, lambda r: .56 + (r - r.mean()) * .8)
    steel = prep('steel', 'Metal009', 512, lambda c: c / c.mean() * np.array([.56, .56, .555]), 512, lambda r: .30 + (r - r.mean()) * .7, True)
    tile = prep('tile', 'Tiles107', 512, lambda c: c * .66 * np.array([.47, .60, .52]), 512, lambda r: .16 + r * .55)
    Image.fromarray((srgb(np.clip((np.where((q := np.asarray(Image.open(f'{tile}/color.jpg'), float) / 255) <= .04045, q / 12.92, ((q + .055) / 1.055) ** 2.4)) * np.array([.33, .275, .215]), 0, 1)) * 255).astype('uint8')).resize((256, 256), Image.LANCZOS).save(f'{tile}/emit.png')
    M = dict(dark=pbr('краска', dark, normal=.6), wood=pbr('дерево', wood, normal=1.0), steel=pbr('сталь', steel, metal=1, normal=.35), glass=pbr('стекло', color=(.045, .06, .057), rough=.03, alpha=.15), print=pbr('мелочь', f'{PREP}/print'), light=pbr('свет', color=(.75, .66, .52), rough=.4, emit=(1, .70, .40), emit_k=3.2), tile=pbr('плитка', tile, normal=.8))
    glow(M['print'], f'{PREP}/print/emit.png', 1); glow(M['tile'], f'{tile}/emit.png', 1)
    for k in ('dark', 'wood', 'steel', 'print', 'tile'): vcol(M[k])
    return M

# ---------- сборщик сеток: фаска 1 ступень с нормалями граней — блик на кромке при 44 треугольниках на брусок ----------
Rx = lambda a: Matrix.Rotation(math.radians(a), 4, 'X'); Ry = lambda a: Matrix.Rotation(math.radians(a), 4, 'Y'); Rz = lambda a: Matrix.Rotation(math.radians(a), 4, 'Z'); Tr = lambda *v: Matrix.Translation(v)
class Part:
    def __init__(s, name, pivot=(0, 0, 0), rx=0): s.name, s.pivot, s.rx, s.D, s.M = name, Vector(pivot), rx, {}, Matrix.Identity(4)
    def put(s, m, V, N, UV, F, col=(1, 1, 1), M=None):
        d = s.D.setdefault(m, dict(V=[], N=[], U=[], C=[], F=[], n=0)); M = s.M @ M if M is not None else s.M; Q = np.array(M); V = np.asarray(V, float); N = np.asarray(N, float); V = V @ Q[:3, :3].T + Q[:3, 3]; N = N @ Q[:3, :3].T
        d['V'].append(V); d['N'].append(N); d['U'].append(np.asarray(UV, float)); c = np.asarray(col, float); d['C'].append(np.tile(c, (len(V), 1)) if c.ndim == 1 else c); d['F'] += [tuple(i + d['n'] for i in f) for f in F]; d['n'] += len(V)
P = None
def uvs(m, uv):  # для «мелочи» — точка образца; иначе метры
    return (sw(uv), True) if m == 'print' and isinstance(uv, str) else (None, False)

def cb(m, size, at, ch=.003, col=(1, 1, 1), uv=None, rot=None, div=None, skip='', grain=None, k=1.0, off=None, face=None):
    """Брусок с фаской. at — центр. div — шаг дополнительной сетки на больших гранях (для пыли и затенения), число или (по x, y, z)."""
    h = [q / 2 for q in size]; q_ = sorted(size); ch = 0 if q_[0] <= .0062 or q_[1] < .0145 or (m == 'print' and uv[:3] == 'in_' and q_[0] < .022) else min(ch, q_[0] * .4); g = max(range(3), key=lambda i: size[i]) if grain is None else grain; pt, one = uvs(m, uv); ou, ov = off or ((R.random(), R.random()) if m in ('wood', 'steel') else (0, 0)); dv = (div,) * 3 if not isinstance(div, tuple) else div
    a1, b1 = (g + 1) % 3, (g + 2) % 3; V, N, U, F, ix = [], [], [], [], {}
    def uvp(p, kx, sg):
        if one: return pt
        if kx == g: return (p[a1] / k + ou, p[b1] / k + ov)
        if kx == a1: u = p[b1] if sg > 0 else -p[b1] + 2 * h[a1] + 2 * h[b1]
        else: u = h[b1] + h[a1] - p[a1] if sg > 0 else -h[b1] - h[a1] + p[a1]
        return (u / k + ou, p[g] / k + ov)
    for kx in range(3):
        a, b = (kx + 1) % 3, (kx + 2) % 3
        for sg in (1, -1):
            hid = ('-' if sg < 0 else '+') + 'xyz'[kx] in skip; na = nb = 1
            if dv[0] and not hid and face in (None, kx): na, nb = max(1, round(size[a] / dv[a])), max(1, round(size[b] / dv[b]))
            b0 = len(V)
            for j in range(nb + 1):
                for i in range(na + 1):
                    p = [0, 0, 0]; p[kx] = sg * h[kx]; p[a] = (h[a] - ch) * (2 * i / na - 1); p[b] = (h[b] - ch) * (2 * j / nb - 1); n = [0, 0, 0]; n[kx] = sg; V.append(p); N.append(n); U.append(uvp(p, kx, sg))
            for i in (0, 1):
                for j in (0, 1): e = [0, 0, 0]; e[kx] = sg; e[a] = 2 * i - 1; e[b] = 2 * j - 1; ix[(kx, *e)] = b0 + j * nb * (na + 1) + i * na
            if not hid:
                for j in range(nb):
                    for i in range(na): q = b0 + j * (na + 1) + i; f = (q, q + 1, q + na + 2, q + na + 1); F.append(f if sg > 0 else f[::-1])
    if ch > 0:
        for kx in range(3):
            a, b = (kx + 1) % 3, (kx + 2) % 3
            for sa in (1, -1):
                for sb in (1, -1):
                    def I(ax, sk): e = [0, 0, 0]; e[kx] = sk; e[a] = sa; e[b] = sb; return ix[(ax, *e)]
                    f = (I(a, -1), I(a, 1), I(b, 1), I(b, -1)); F.append(f[::-1] if sa * sb > 0 else f)
                    if 1 and kx == 0:
                        for sk in (1, -1): f = (I(0, sk), I(1, sk), I(2, sk)); F.append(f if sa * sb * sk > 0 else f[::-1])
    M = Tr(*at) @ (rot if rot is not None else Matrix.Identity(4)); P.put(m, V, N, U, F, col, M)

def rings(prof, closed=False, ang=38):
    """Профиль → точки с нормалями, на острых переломах точка раздваивается."""
    prof = [p for i, p in enumerate(prof) if i == 0 or math.dist(p, prof[i - 1]) > 1e-6]; n = len(prof); S = []
    for i in range(n if closed else n - 1): (r0, z0), (r1, z1) = prof[i], prof[(i + 1) % n]; l = math.hypot(r1 - r0, z1 - z0) or 1; S.append(((z1 - z0) / l, -(r1 - r0) / l))
    out = []; seg = []
    for i in range(len(S)):
        a, b = prof[i], prof[(i + 1) % n]; pr = S[i - 1] if (i or closed) else None; nx = S[(i + 1) % len(S)] if (i < len(S) - 1 or closed) else None; c = math.cos(math.radians(ang))
        def mix(o): q = S[i]; ok = o and q[0] * o[0] + q[1] * o[1] > c; v = (q[0] + o[0], q[1] + o[1]) if ok else q; l = math.hypot(*v); return (v[0] / l, v[1] / l)
        seg.append(((a, mix(pr)), (b, mix(nx))))
    return seg
def lathe_(m, prof, at=(0, 0, 0), seg=20, rot=None, col=(1, 1, 1), uv=None, rc=None, arc=360, k=1.0):
    """Тело вращения: профиль снизу вверх снаружи. rc — прямоугольник общей картинки на боковину."""
    V, N, U, F = [], [], [], []; pt, one = uvs(m, uv); zs = [z for _, z in prof]; z0, z1 = min(zs), max(zs); full = arc == 360
    for (p0, n0), (p1, n1) in rings(prof):
        b = len(V)
        for (r, z), (nr, nz) in ((p0, n0), (p1, n1)):
            for i in range(seg + 1):
                t = math.radians(arc) * i / seg; c, s = math.cos(t), math.sin(t); V.append((r * c, r * s, z)); N.append((nr * c, nr * s, nz))
                U.append(pt if one else (rc[0] + (rc[2] - rc[0]) * i / seg, rc[1] + (rc[3] - rc[1]) * (z - z0) / (z1 - z0 or 1)) if rc else (t * max(p0[0], p1[0]) / k, (z if abs(z1 - z0) > 1e-4 else r) / k))
        w = seg + 1
        for i in range(seg):
            q = (b + i, b + i + 1, b + w + i + 1, b + w + i)
            if p0[0] < 1e-6: q = (q[0], q[2], q[3])
            elif p1[0] < 1e-6: q = q[:3]
            F.append(q)
    P.put(m, V, N, U, F, col, Tr(*at) @ (rot if rot is not None else Matrix.Identity(4)))
def aim(a, b): return (Vector(b) - Vector(a)).to_track_quat('Z', 'Y').to_matrix().to_4x4()
def cy(m, a, b, r, seg=12, ch=.001, col=(1, 1, 1), uv=None, caps=(1, 1)):
    L = (Vector(b) - Vector(a)).length; ch = min(ch, r * .5, L * .3); lathe_(m, ([(0, 0), (r - ch, 0)] if caps[0] else []) + [(r, ch if caps[0] else 0), (r, L - ch if caps[1] else L)] + ([(r - ch, L), (0, L)] if caps[1] else []), a, seg, aim(a, b), col, uv)
def ex(m, prof, L, at=(0, 0, 0), rot=None, col=(1, 1, 1), uv=None, ang=38, n=1, k=1.0, caps=True):
    """Выдавить замкнутый профиль (x, z против часовой, если смотреть с -Y) вдоль Y на длину L (центр)."""
    V, N, U, F = [], [], [], []; pt, one = uvs(m, uv); d = 0
    for (p0, n0), (p1, n1) in rings(prof, True, ang):
        l = math.hypot(p1[0] - p0[0], p1[1] - p0[1]); b = len(V)
        for j in range(n + 1): y = L * (j / n - .5); V += [(p0[0], y, p0[1]), (p1[0], y, p1[1])]; N += [(n0[0], 0, n0[1]), (n1[0], 0, n1[1])]; U += [pt, pt] if one else [(d / k, y / k), ((d + l) / k, y / k)]
        F += [(b + 2 * j, b + 2 * j + 2, b + 2 * j + 3, b + 2 * j + 1)[::-1] for j in range(n)]; d += l
    if caps:
        for y, s in ((-L / 2, -1), (L / 2, 1)): b = len(V); V += [(x, y, z) for x, z in prof]; N += [(0, s, 0)] * len(prof); U += [pt if one else (x / k, z / k) for x, z in prof]; f = tuple(range(b, b + len(prof))); F.append(f if s < 0 else f[::-1])
    P.put(m, V, N, U, F, col, Tr(*at) @ (rot if rot is not None else Matrix.Identity(4)))
def rnd(pts, r, n=4):
    """Скруглить углы ломаной."""
    pts = [Vector(p) for p in pts]; o = [pts[0]]
    for a, b, c in zip(pts, pts[1:], pts[2:]):
        q = min(r, (a - b).length * .49, (c - b).length * .49); s, e = b + (a - b).normalized() * q, b + (c - b).normalized() * q; o += [s.lerp(b, t).lerp(b.lerp(e, t), t) for t in [i / n for i in range(n + 1)]]
    return o + [pts[-1]]
def tu(m, pts, r, seg=8, col=(1, 1, 1), uv=None, bend=0, n=4, caps=True):
    pts = rnd(pts, bend, n) if bend else [Vector(p) for p in pts]; V, N, U, F = [], [], [], []; pt, one = uvs(m, uv); up = None; d = 0
    for i, p in enumerate(pts):
        t = ((pts[min(i + 1, len(pts) - 1)] - p).normalized() + (p - pts[max(i - 1, 0)]).normalized()).normalized(); up = (up - t * up.dot(t)).normalized() if up else t.orthogonal().normalized(); s = t.cross(up); d += (p - pts[i - 1]).length if i else 0
        for j in range(seg + 1): a = math.tau * j / seg; n_ = up * math.cos(a) + s * math.sin(a); V.append(p + n_ * r); N.append(n_); U.append(pt if one else (a * r, d))
    w = seg + 1; F += [(i * w + j, i * w + j + 1, (i + 1) * w + j + 1, (i + 1) * w + j) for i in range(len(pts) - 1) for j in range(seg)]
    if caps:
        for i, sg in ((0, -1), (len(pts) - 1, 1)): t = (pts[1] - pts[0] if i == 0 else pts[-1] - pts[-2]).normalized() * sg; b = len(V); V += V[i * w:i * w + seg]; N += [t] * seg; U += U[i * w:i * w + seg]; f = tuple(range(b, b + seg)); F.append(f if sg > 0 else f[::-1])
    P.put(m, [tuple(v) for v in V], [tuple(v) for v in N], U, F, col)
def card(n, w, h, at, rot=None, col=(1, 1, 1), m='print'):
    """Картинка (надпись, экран) лицом к -Y."""
    u0, v0, u1, v1 = rect(n); P.put(m, [(-w / 2, 0, -h / 2), (w / 2, 0, -h / 2), (w / 2, 0, h / 2), (-w / 2, 0, h / 2)], [(0, -1, 0)] * 4, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)], [(0, 1, 2, 3)], col, Tr(*at) @ (rot if rot is not None else Matrix.Identity(4)))
def screw(x, y, z, r=.005, m='steel', col=(.8, .8, .8)): lathe_(m, [(r, r * .2), (0, r * .55)], (x, y, z), 5, Rx(90), col)

def slat(w, t, z0, z1, x, y, col, tilt):
    """Рейка: лицо, две фаски, бока (торцы закрыты рамой); пояса внизу — под пыль."""
    c = .0035; h = z1 - z0; hw = w / 2; zs = [z0] + [q for q in (.42, .80) if z0 + .1 < q < z1 - .1] + [z1]; V, N, U, F = [], [], [], []; ou, ov = R.random(), R.random(); u = 0
    for (a, b), n in (((-hw, t), (-hw, c)), (-1, 0)), (((-hw, c), (-hw + c, 0)), None), (((-hw + c, 0), (hw - c, 0)), (0, -1)), (((hw - c, 0), (hw, c)), None), (((hw, c), (hw, t)), (1, 0)):
        l = math.dist(a, b); na, nb = (n, n) if n else (((-1, 0), (0, -1)) if a[0] < 0 else ((0, -1), (1, 0))); k = len(V)
        for z in zs: V += [(a[0], a[1], z), (b[0], b[1], z)]; N += [(*na, 0), (*nb, 0)]; U += [(u + ou, z + ov), (u + l + ou, z + ov)]
        F += [(k + 2 * j, k + 2 * j + 1, k + 2 * j + 3, k + 2 * j + 2) for j in range(len(zs) - 1)]; u += l
    P.put('wood', V, N, U, F, col, Tr(x, y, 0) @ Tr(0, 0, (z0 + z1) / 2) @ Ry(tilt) @ Tr(0, 0, -(z0 + z1) / 2))

def slats(s0, s1, z0, z1, scr=True, w=.041, gap=.013):
    """Вертикальные рейки на обрешётке; наружная плоскость y = 0."""
    n = round((s1 - s0 + gap) / (w + gap)); st = (s1 - s0 + gap) / n; hz = z1 - z0
    cb('dark', (s1 - s0, .006, hz), ((s0 + s1) / 2, .054, (z0 + z1) / 2), 0, (.35, .35, .35), skip='+y')
    B = [z0 + .09, z1 - .09] + ([(z0 + z1) / 2] if hz > 1.3 else [])
    for z in B: cb('dark', (s1 - s0, .022, .045), ((s0 + s1) / 2, .040, z), 0, (.45, .45, .45), skip='+y')
    for i in range(n):
        t = min(1, R.gauss(.70, .13)); g_ = R.uniform(.94, 1.06); c = (t * .98, t * g_, t * g_ * R.uniform(.92, 1.08)); x = s0 + w / 2 + i * st + R.uniform(-.001, .001); dy = R.uniform(-.001, .0015)
        slat(w + R.uniform(-.001, .001), .026, z0 + R.uniform(0, .002), z1 - R.uniform(0, .002), x, .001 + dy, c, R.uniform(-.10, .10))
        if scr: [screw(x + R.uniform(-.002, .002), dy + .0012, z + R.uniform(-.002, .002), .0042) for z in (B[1:2] if hz > 1.3 else B[:2])]

def cassette(s0, s1, z0, z1, y=0, t=.02, c=1.0, g=.004, scr=True, div=(.09, 1, .28)):
    """Лист-кассета с зазорами по кругу и саморезами."""
    k = c * R.uniform(.96, 1.04); cb('dark', (s1 - s0 - g, t, z1 - z0 - g), ((s0 + s1) / 2, y + t / 2, (z0 + z1) / 2), .0035, (k, k, k), div=div, skip='+y', off=(R.random(), R.random()), k=1.4, face=1)
    if scr:
        nz = max(2, round((z1 - z0) / .5) + 1)
        for x in (s0 + .025, s1 - .025):
            for i in range(nz): screw(x, y, z0 + .03 + (z1 - z0 - .06) * i / (nz - 1), .006, 'dark', (.75,) * 3)
D0 = .52  # чистая краска относительно «пыльной» картинки
WALL = dict(front=Tr(0, -1.1, 0), right=Tr(1.5, 0, 0) @ Rz(90), back=Tr(0, 1.1, 0) @ Rz(180), left=Tr(-1.5, 0, 0) @ Rz(-90))
OX0, OX1, OZ0, OZ1 = -1.36, .62, 1.06, 2.27  # проём выдачи

def shell():
    d = (D0,) * 3
    # рама-основание и опоры
    for y in (-1.045, 1.045): cb('dark', (2.94, .07, .12), (0, y, .135), .006, d, div=(.3, 9, 9))
    for x in (-1.445, 1.445): cb('dark', (.07, 2.02, .12), (x, 0, .135), .006, d, div=(9, .3, 9))
    cb('dark', (2.82, 2.02, .012), (0, 0, .19), 0, (.2,) * 3)
    for x in (-1.36, 0, 1.36):
        for y in (-1.0, 1.0): cb('steel', (.12, .12, .010), (x, y, .005), .002, (.6,) * 3); cy('steel', (x, y, .01), (x, y, .08), .011, 8, col=(.6,) * 3, caps=(0, 0)); lathe_('steel', [(.019, 0), (.019, .014), (.011, .014)], (x, y, .045), 6, None, (.6,) * 3)
    # стойки
    for x in (-1.462, 1.462):
        for y in (-1.062, 1.062): cb('dark', (.082, .082, 2.145), (x, y, 1.265), .006, d, div=(9, 9, .3))
    P.M = WALL['front']; cb('dark', (.075, .11, 2.13), (.660, .050, 1.265), .005, d, div=(9, 9, .3))
    cb('dark', (OX1 - OX0 + .06, .10, .05), ((OX0 + OX1) / 2, .055, 2.30), .004, d); cb('dark', (.065, .10, 1.24), (-1.392, .055, 1.68), .004, d, div=(9, 9, .3))
    slats(-1.418, .620, .205, .985); slats(.700, 1.418, .205, 2.318)
    P.M = WALL['left']  # s = -y: перёд справа
    slats(-1.018, -.02, .205, 2.318); slats(.02, 1.018, .205, .985); cb('dark', (.04, .06, 2.12), (0, .03, 1.265), .004, d, div=(9, 9, .3)); cb('dark', (1.02, .075, .05), (.52, .03, 1.01), .004, d); cb('dark', (1.02, .06, .04), (.52, .035, 2.30), .004, d)
    P.M = WALL['right']; slats(-1.018, -.055, .205, 2.318); cb('dark', (.05, .07, 2.12), (-.025, .035, 1.265), .004, d, div=(9, 9, .3))
    cassette(.965, 1.02, .20, 2.325, .004, c=D0, scr=False); cb('dark', (.09, .06, 2.14), (1.005, .058, 1.265), .003, d); cb('dark', (1.03, .06, .06), (.49, .058, 2.325), .003, d)
    P.M = WALL['back']
    for i in range(3):
        a = -1.42 + i * 2.84 / 3; cassette(a, a + 2.84 / 3, .20, 1.24, .004, c=D0, div=(.095, 1, .18)); cassette(a, a + 2.84 / 3, 1.24, 2.325, .004, c=D0, div=(.095, 1, .18))
    cb('dark', (2.84, .01, 2.12), (0, .035, 1.26), 0, (.15,) * 3)
    # фриз, парапет, отлив
    for w, L, zt in (('front', 3.0, 2.838), ('left', 2.2, 2.838), ('right', 2.2, 2.838), ('back', 3.0, 2.60)):
        P.M = WALL[w]; n = 3 if L > 2.5 else 2
        for i in range(n): a = -L / 2 + L * i / n; e0 = -.012 if i == 0 and L > 2.5 else 0; e1 = .012 if i == n - 1 and L > 2.5 else 0; cassette(a + e0, a + L / n + e1, 2.334, zt, -.012, .022, D0 * 1.04, scr=False, div=(.125, 1, .17))
        cb('dark', (L - .06, .005, zt - 2.325), (0, .0135, (zt + 2.320) / 2), 0, (.15,) * 3); cb('dark', (L - .12, .06, .012), (0, .031, 2.3265), 0, (.15,) * 3); cb('dark', (L + (.05 if L > 2.5 else 0), .022, .006), (0, -.014, 2.330), .002, d)
    P.M = Matrix.Identity(4)
    for x, sx in ((-1.475, -1), (1.475, 1)):  # крышки парапета с капельником
        cb('dark', (.125, 2.24, .012), (x, .012, 2.850), .003, (D0 * 1.1,) * 3, div=(9, .25, 9)); cb('dark', (.006, 2.24, .028), (x + sx * .0605, .012, 2.834), .002, d); cb('dark', (.006, 2.24, .028), (x - sx * .0605, .012, 2.834), .002, d); cb('dark', (.03, 2.10, .22), (x - sx * .03, .02, 2.73), .002, (D0 * .9,) * 3); cb('dark', (.126, .006, .25), (x, 1.119, 2.725), .002, d)
    cb('dark', (3.09, .125, .012), (0, -1.075, 2.853), .003, (D0 * 1.1,) * 3, div=(.25, 9, 9)); cb('dark', (3.09, .006, .028), (0, -1.1365, 2.836), .002, d); cb('dark', (2.86, .006, .028), (0, -1.0145, 2.836), .002, d); cb('dark', (2.9, .03, .22), (0, -1.045, 2.73), .002, (D0 * .9,) * 3)
    for x in (-.5, .5): cb('dark', (.05, .129, .014), (x, -1.075, 2.8535), .002, (D0 * 1.2,) * 3)
    # кровля: фальцевые картины с уклоном назад
    a = math.degrees(math.atan2(.105, 2.2)); Q = Tr(0, .055, 2.675) @ Rx(-a); P.M = Q; cb('dark', (2.86, 2.20, .012), (0, 0, 0), 0, (.72, .74, .76), div=(.24, .22, 9), skip='-z')
    for i in range(6): cb('dark', (.012, 2.19, .028), (-1.25 + i * .5, 0, .019), .002, (.74, .76, .78))
    P.M = Matrix.Identity(4)

def roof():
    d = (D0,) * 3; g = (.8,) * 3
    # крышный вентилятор на стакане
    x, y = -.62, .28; z = 2.67; cb('dark', (.36, .36, .10), (x, y, z + .04), .004, (.75,) * 3); lathe_('steel', [(.17, 0), (.17, .012), (.125, .02), (.125, .11), (.20, .125), (.215, .135), (.215, .16)], (x, y, z + .09), 24, None, g); lathe_('dark', [(.12, 0), (.12, .05)], (x, y, z + .245), 16, None, (.2,) * 3)
    for i in range(6): t = i * math.tau / 6; cb('steel', (.02, .006, .05), (x + .16 * math.cos(t), y + .16 * math.sin(t), z + .27), 0, g, rot=Rz(math.degrees(t)))
    lathe_('steel', [(.235, 0), (.24, .006), (.225, .035), (.15, .075), (.05, .092), (0, .094)], (x, y, z + .29), 24, None, g); lathe_('dark', [(0, 0), (.235, 0)][::-1], (x, y, z + .2905), 16, None, (.2,) * 3)
    # вытяжная труба с зонтом и стояк
    x, y = .75, .45; lathe_('dark', [(.13, 0), (.085, .05), (.066, .07)], (x, y, 2.652), 20, None, (.7,) * 3); cy('steel', (x, y, 2.66), (x, y, 2.98), .060, 20, col=g, caps=(0, 0)); lathe_('steel', [(.063, 0), (.066, .004), (.066, .02), (.063, .024)], (x, y, 2.80), 20, None, (.7,) * 3)
    for i in range(3): t = i * math.tau / 3; cb('steel', (.012, .003, .08), (x + .058 * math.cos(t), y + .058 * math.sin(t), 3.0), 0, g, rot=Rz(math.degrees(t)))
    lathe_('steel', [(.112, 0), (.112, .006), (0, .058)], (x, y, 3.035), 20, None, g); lathe_('steel', [(0, 0), (.112, 0)][::-1], (x, y, 3.035), 20, None, (.3,) * 3)
    tu('print', [(x + .35, y + .1, 2.64), (x + .35, y + .1, 2.80), (x + .43, y + .1, 2.80), (x + .43, y + .1, 2.76)], .014, 8, uv='rubber', bend=.035); lathe_('print', [(.045, 0), (.022, .03), (.016, .035)], (x + .35, y + .1, 2.65), 12, None, uv='rubber')
    # жёлоб, держатели, труба
    n = 8; o = [(.055 * math.cos(math.pi + math.pi * i / n), .055 * math.sin(math.pi + math.pi * i / n)) for i in range(n + 1)]; q = [(.052 * math.cos(-math.pi * i / n), .052 * math.sin(-math.pi * i / n)) for i in range(n + 1)]
    pr = o + [(.060, .004), (.057, .008)] + q[1:-1] + [(-.052, .0)]; ex('dark', pr, 2.96, (0, 1.180, 2.585), Rz(90), (D0 * 1.1,) * 3, n=3, ang=50)
    for sx in (-1, 1): lathe_('dark', [(0, 0), (.056, 0), (.056, .004), (0, .004)], (sx * 1.48, 1.180, 2.585), 8, Ry(90) @ Rz(-90), (D0 * 1.1,) * 3, arc=180) if 0 else ex('dark', o, .006, (sx * 1.480, 1.180, 2.585), Rz(90), (D0,) * 3, ang=50)
    for i in range(5): cb('dark', (.022, .125, .004), (-1.3 + i * .65, 1.178, 2.590), .001, d); cb('dark', (.022, .004, .06), (-1.3 + i * .65, 1.119, 2.565), .001, d)
    x = -1.28; c = (D0 * 1.1,) * 3; lathe_('dark', [(.034, 0), (.034, .05), (.055, .07)], (x, 1.18, 2.47), 14, None, c); tu('dark', [(x, 1.18, 2.50), (x, 1.18, 2.42), (x, 1.158, 2.34), (x, 1.158, .26), (x, 1.158, .20), (x, 1.24, .115)], .036, 12, c, bend=.05, n=3, caps=False)
    for z in (.45, 1.24, 2.05): lathe_('dark', [(.037, 0), (.042, 0), (.042, .022), (.037, .022)], (x, 1.158, z), 14, None, d); cb('dark', (.022, .05, .022), (x, 1.12, z + .011), .001, d); cb('steel', (.012, .02, .012), (x + .047, 1.158, z + .011), .001)
    for z in (1.02,): lathe_('dark', [(.037, 0), (.041, .002), (.041, .06), (.037, .062)], (x, 1.158, z), 12, None, d)

def counter():
    d = (D0,) * 3; P.M = WALL['front']
    for i, (a, b) in enumerate(((-.33, .145), (-.183, .145), (-.036, .10))):  # три доски столешницы
        t = (.92, .86, .98)[i]; cb('wood', (2.16, b - .003 if i < 2 else b, .036), (-.355, a + b / 2, 1.034), .005, (t, t * .97, t * .93), div=(.35, 9, 9), grain=0)
    for x in (-1.30, -.67, -.04, .59):
        cb('dark', (.05, .30, .006), (x, -.165, 1.013), .001, d); cb('dark', (.05, .006, .24), (x, -.003, .895), .001, d); ex('dark', [(-.01, 0), (-.285, 0), (-.285, -.02), (-.03, -.225), (-.01, -.225)][::-1], .006, (x, 0, 1.010), Rz(90) @ Matrix.Identity(4), d) if 0 else None
        P.put('dark', *gus(x, .003), d); [screw(x, -.007, z, .006) for z in (.80, .97)]
    P.M = Matrix.Identity(4)
    cb('steel', (1.98, .46, .03), (-.37, -.79, 1.040), .003, (.85,) * 3, grain=0, div=(.4, .24, 9)); cb('print', (1.98, .02, .82), (-.37, -.58, .61), .002, uv='in_cab')
    # на внутренней столешнице: терминал, витрина с выпечкой, стакан с палочками, салфетки
    q = Tr(.10, -.86, 1.056) @ Rz(12); P.M = q; cb('print', (.09, .15, .035), (0, 0, .02), .008, uv='in_black'); P.M = q @ Tr(0, 0, .075) @ Rx(-28); cb('print', (.085, .022, .15), (0, 0, 0), .006, uv='in_black'); card('pos', .072, .055, (0, -.0118, .034)); [cb('print', (.014, .006, .009), (-.021 + .021 * i, -.013, -.012 - .015 * j), .001, uv='in_grey') for i in range(3) for j in range(4)]
    P.M = Tr(-.98, -.80, 1.055)  # витрина
    cb('print', (.62, .32, .03), (0, 0, .015), .004, uv='in_black'); cb('wood', (.60, .30, .012), (0, 0, .036), .002, (.95,) * 3)
    for x in (-.30, .30): cb('glass', (.005, .30, .24), (x, 0, .15), 0); [cb('steel', (.008, .008, .25), (x, y, .155), .001) for y in (-.15, .15)]
    cb('glass', (.60, .005, .24), (0, -.15, .15), 0); cb('glass', (.60, .30, .006), (0, 0, .278), 0); cb('steel', (.61, .008, .008), (0, -.15, .280), .001); cb('steel', (.61, .008, .008), (0, .15, .280), .001); cb('light', (.56, .012, .006), (0, -.135, .271), .001); cb('glass', (.58, .24, .005), (0, .02, .165), 0)
    for i in range(4): croissant(-.23 + i * .15, -.045 + R.uniform(-.01, .01), .042, R.uniform(-25, 25)); muffin(-.21 + i * .14 + R.uniform(-.008, .008), .03, .168)
    for i in range(3): muffin(-.19 + i * .19, .07, .042)
    [card('tag', .06, .03, (x, -.128, .06), Rx(-14)) for x in (-.15, .12)]
    P.M = Tr(-.42, -.82, 1.055); lathe_('print', [(.036, 0), (.042, .11), (.039, .11), (.034, .01), (0, .01)], (0, 0, 0), 16, None, uv='in_green')
    for i in range(9): t = R.uniform(0, 6.28); cy('print', (.012 * math.cos(t), .012 * math.sin(t), .01), (.032 * math.cos(t), .032 * math.sin(t), .17 + R.uniform(-.01, .01)), .0026, 5, 0, uv='in_kraft')
    P.M = Tr(-.26, -.84, 1.055) @ Rz(-8); cb('print', (.13, .11, .008), (0, 0, .004), .002, uv='in_black'); cb('print', (.12, .10, .065), (0, 0, .043), .004, uv='in_white'); cb('print', (.03, .115, .012), (0, 0, .082), .003, uv='in_black')
    P.M = Tr(.36, -.92, 1.055); [cup_(x, y, 0, 1, True) for x, y in ((0, 0), (.095, .03))]
    P.M = Matrix.Identity(4)
def gus(x, t):
    pr = [(-.290, 1.010), (-.006, 1.010), (-.006, .785), (-.03, .785), (-.29, .985)]; V, N, U, F = [], [], [], []
    for s in (-1, 1): b = len(V); V += [(x + s * t, y, z) for y, z in pr]; N += [(s, 0, 0)] * 5; U += [(y, z) for y, z in pr]; f = tuple(range(b, b + 5)); F.append(f if s < 0 else f[::-1])
    for i in range(5):
        (y0, z0), (y1, z1) = pr[i], pr[(i + 1) % 5]; l = math.hypot(y1 - y0, z1 - z0); n = (0, -(z1 - z0) / l, (y1 - y0) / l); b = len(V); V += [(x - t, y0, z0), (x + t, y0, z0), (x + t, y1, z1), (x - t, y1, z1)]; N += [n] * 4; U += [(0, y0), (.006, y0), (.006, y1), (0, y1)]; F.append((b, b + 1, b + 2, b + 3))
    return V, N, U, F

def cup_(x, y, z, s=1, lid=False, g=14):
    lathe_('print', [(.027 * s, 0), (.029 * s, .002), (.040 * s, .105 * s)], (x, y, z), g, Rz(R.uniform(0, 360)), rc=rect('cupw'))
    if lid: lathe_('print', [(.042 * s, .103 * s), (.0425 * s, .112 * s), (.038 * s, .114 * s), (.036 * s, .124 * s), (.031 * s, .124 * s), (.030 * s, .119 * s), (0, .119 * s)], (x, y, z), g, uv='in_black')
    else: lathe_('print', [(.0415 * s, .104 * s), (.0415 * s, .108 * s), (.0385 * s, .107 * s), (.026 * s, .01), (0, .01)], (x, y, z), 14, uv='in_white')
def stack(x, y, z, n, s=1, uv='in_white'):
    """Стопка стаканчиков вверх дном."""
    pr = []; n = round(n * .72)
    for i in range(n): h = i * .0175; pr += [(.0418 * s, h + .001), (.0380 * s, h + .0065)]
    lathe_('print', pr + [(.028 * s, (n - 1) * .0175 + .105 * s), (0, (n - 1) * .0175 + .104 * s)], (x, y, z), 8, Rx(R.uniform(-.8, .8)) @ Ry(R.uniform(-.8, .8)), uv=uv)
def croissant(x, y, z, a):
    n = 11; V, N, U, F = [], [], [], []; u0, v0, u1, v1 = rect('pastry')
    for i in range(n):
        t = i / (n - 1) * 2 - 1; an = t * 1.15; c = Vector((.055 * math.sin(an), .035 * (1 - math.cos(an)), 0)); r = .004 + .023 * (1 - abs(t) ** 1.8) * (.90 + .16 * (i % 2)); tx = Vector((math.cos(an), math.sin(an), 0)); s = Vector((-tx.y, tx.x, 0))
        for j in range(7): q = math.tau * j / 6; nn = s * math.cos(q) + Vector((0, 0, 1)) * math.sin(q); p = c + nn * r * (1 if math.sin(q) > -.3 else .8); p.z += .021; V.append(tuple(p)); N.append(tuple(nn)); U.append((u0 + (u1 - u0) * (i / (n - 1)), v0 + (v1 - v0) * abs(j / 3 - 1)))
    F = [(i * 7 + j, i * 7 + j + 1, i * 7 + j + 8, i * 7 + j + 7)[::-1] for i in range(n - 1) for j in range(6)]; P.put('print', V, N, U, F, (1,) * 3, Tr(x, y, z) @ Rz(a))
def muffin(x, y, z): lathe_('print', [(.021, 0), (.029, .034)], (x, y, z), 9, uv='in_choc'); lathe_('print', [(.030, .032), (.035, .040), (.033, .052), (.021, .063), (0, .067)], (x, y, z), 9, Rz(R.uniform(0, 360)), rc=rect('pastry'))

def windows():
    d = (D0,) * 3; P.M = WALL['front']; y = .085
    def frame(a, b, z0, z1, y, w=.038, t=.034):
        cb('dark', (b - a, t, w), ((a + b) / 2, y, z0 + w / 2), .003, d); cb('dark', (b - a, t, w), ((a + b) / 2, y, z1 - w / 2), .003, d)
        for x in (a + w / 2, b - w / 2): cb('dark', (w, t, z1 - z0 - 2 * w), (x, y, (z0 + z1) / 2), .003, d)
        g = .006; W, Hh = b - a - 2 * w, z1 - z0 - 2 * w; cx, cz = (a + b) / 2, (z0 + z1) / 2
        for sz in (-1, 1): cb('print', (W, .016, g), (cx, y, cz + sz * (Hh / 2 - g / 2)), .001, uv='rubber'); cb('print', (g, .016, Hh - 2 * g), (cx + sz * (W / 2 - g / 2), y, cz), .001, uv='rubber')
        cb('glass', (W - .004, .006, Hh - .004), (cx, y, cz), 0)
    frame(-1.36, -.70, 1.055, 2.275, .075); frame(-.735, -.06, 1.055, 2.275, .112)  # левая створка глухая, правая сдвинута за неё, проём открыт
    cb('steel', (1.98, .085, .008), (-.37, .095, 1.055), .001, (.8,) * 3, grain=0); [cb('steel', (1.98, .004, .012), (-.37, .095 + q, 1.063), .001, grain=0) for q in (-.017, .02)]
    cb('steel', (.012, .012, .20), (-.082, .083, 1.55), .003); [cb('steel', (.012, .016, .012), (-.082, .092, 1.55 + q), .001) for q in (-.08, .08)]
    card('hours', .16, .1955, (-1.18, .0535, 1.93)); card('pay', .085, .085, (-1.18, .0535, 1.76))
    P.M = WALL['left']; frame(.022, 1.02, 1.03, 2.285, .045); cb('dark', (1.03, .05, .012), (.52, -.014, 1.030), .002, d, rot=Rx(6))
    P.M = Matrix.Identity(4)

def sign():
    P.M = WALL['front']; d = (D0,) * 3
    for z in (2.535, 2.665): cb('dark', (1.30, .014, .022), (0, -.036, z), .002, d); [cb('dark', (.022, .022, .022), (x, -.022, z), .001, d) for x in (-.58, 0, .58)]
    o = label('КОФЕ', 'КОФЕ', .355, .050, (0, 0, 0), None, (0, 0, 0), '/usr/share/fonts/opentype/inter/Inter-Bold.otf') if 0 else text('КОФЕ', .355, .046)
    V, N, F = o; Q = Tr(0, -.067, 2.600) @ Rx(90)
    for m, sel in (('light', lambda n: n[2] > .9), ('dark', lambda n: n[2] <= .9)):
        v, n, f = [], [], []
        for k, poly in enumerate(F):
            if sel(N[k]): b = len(v); v += [V[i] for i in poly]; n += [N[k]] * len(poly); f.append(tuple(range(b, b + len(poly))))
        P.put(m, v, n, [(p[0], p[1]) for p in v], f, (.42,) * 3, Q)
    P.M = Matrix.Identity(4)
def text(s, size, depth):
    m = bpy.data.materials.new('t'); o = label('t', s, size, depth, (0, 0, 0), m, (0, 0, 0), '/usr/share/fonts/opentype/inter/Inter-Bold.otf'); me = o.data; bb = [v.co for v in me.vertices]; cx = (min(v.x for v in bb) + max(v.x for v in bb)) / 2; cy_ = (min(v.y for v in bb) + max(v.y for v in bb)) / 2
    r = [(v.co.x - cx, v.co.y - cy_, v.co.z) for v in me.vertices], [tuple(p.normal) for p in me.polygons], [tuple(p.vertices) for p in me.polygons]; bpy.data.objects.remove(o); bpy.data.materials.remove(m); return r

def poster():
    P.M = WALL['front']; x, z = 1.06, 1.60; w, h = .50, .707; cb('dark', (w + .05, .024, h + .05), (x, -.014, z), .003, (D0,) * 3); card('poster', w, h, (x, -.0268, z)); f = .018
    for s in (-1, 1): cb('dark', (w + .05, .010, f), (x, -.030, z + s * (h / 2 + .016)), .002, (D0,) * 3); cb('dark', (f, .010, h + .014), (x + s * (w / 2 + .016), -.030, z), .002, (D0,) * 3)
    # светильник над афишей
    cb('dark', (.10, .012, .06), (x, -.006, 2.17), .003, (D0,) * 3); tu('dark', [(x, -.01, 2.18), (x, -.13, 2.18), (x, -.13, 2.14)], .008, 8, (D0,) * 3, bend=.03); lathe_('dark', [(.045, 0), (.05, .0), (.047, .05), (.016, .075), (0, .076)], (x, -.13, 2.075), 18, None, (D0,) * 3); lathe_('dark', [(.010, .05), (.045, 0)], (x, -.13, 2.075), 18, None, (.9,) * 3); lathe_('light', [(0, 0), (.022, .006), (.024, .03)], (x, -.13, 2.082), 12)
    P.M = Matrix.Identity(4)

def back():
    d = (D0,) * 3; P.M = WALL['back']  # s = -x
    # щит учёта
    x, z = .95, 1.50; cb('print', (.32, .15, .44), (x, -.075, z), .008, uv='grey', div=(.16, 9, .15)); cb('print', (.292, .014, .412), (x, -.156, z), .004, uv='grey', div=(.15, 9, .14)); card('meter', .13, .0975, (x, -.1665, z + .10)); cb('print', (.146, .006, .008), (x, -.165, z + .153), .001, uv='greyd'); cb('print', (.146, .006, .008), (x, -.165, z + .047), .001, uv='greyd'); [cb('print', (.008, .006, .114), (x + s * .069, -.165, z + .10), .001, uv='greyd') for s in (-1, 1)]
    card('volt', .075, .075, (x, -.1635, z - .09)); cy('steel', (x + .12, -.16, z - .02), (x + .12, -.172, z - .02), .011, 12); [cy('print', (x - .150, -.158, z + q - .025), (x - .150, -.158, z + q + .025), .007, 8, uv='greyd') for q in (-.13, .13)]
    cy('print', (x, -.07, z - .218), (x, -.07, z - .25), .024, 12, uv='greyd'); tu('print', [(x, -.07, z - .245), (x, -.07, 1.17), (x, -.026, 1.09), (x, -.026, .0)], .018, 10, uv='rubber', bend=.06, caps=False)
    [(cb('print', (.075, .006, .020), (x, -.005, q), .001, uv='greyd'), cb('print', (.045, .042, .020), (x, -.025, q), .006, uv='greyd'), screw(x - .03, -.008, q, .004), screw(x + .03, -.008, q, .004)) for q in (.94, .60, .28)]
    # ввод 230 В (синяя вилка-ввод) и двойная розетка с крышками
    x, z = .62, .82; cb('print', (.11, .07, .13), (x, -.035, z), .010, uv='grey'); P.M = WALL['back'] @ Tr(x, -.068, z - .01) @ Rx(62); lathe_('print', [(.041, 0), (.041, .02), (.036, .024), (.036, .05), (.039, .052), (.039, .06), (0, .06)], (0, 0, 0), 18, uv='blue'); cb('print', (.02, .012, .05), (0, -.040, .038), .003, uv='blue'); P.M = WALL['back']
    x = .40; cb('print', (.155, .055, .085), (x, -.0275, z), .008, uv='grey'); [(cb('print', (.066, .014, .072), (x + s * .036, -.060, z), .006, uv='steelp'), cb('print', (.03, .008, .008), (x + s * .036, -.066, z - .033), .002, uv='steelp'), cy('print', (x + s * .036 - .02, -.054, z + .038), (x + s * .036 + .02, -.054, z + .038), .005, 8, uv='greyd')) for s in (-1, 1)]
    tu('print', [(.40, -.012, z + .04), (.40, -.012, 1.02), (.80, -.012, 1.02), (.80, -.012, 1.29), (.86, -.05, 1.29)], .009, 6, n=3, uv='greyd', bend=.03); tu('print', [(.62, -.012, z + .06), (.62, -.012, .985), (.83, -.012, .985), (.83, -.012, 1.30)], .010, 6, n=3, uv='greyd', bend=.03)
    card('plate', .15, .06, (.40, -.0015, 1.50)); [screw(.40 + s * .067, -.001, 1.50 + q * .023, .003) for s in (-1, 1) for q in (-1, 1)]
    # вентрешётка с козырьком
    x, z = 0, 2.10; cb('dark', (.42, .024, .30), (x, -.008, z), .003, (.2,) * 3)
    for s in (-1, 1): cb('dark', (.42, .036, .024), (x, -.018, z + s * .138), .002, d); cb('dark', (.024, .036, .30), (x + s * .198, -.018, z), .002, d)
    for i in range(7): cb('dark', (.375, .045, .003), (x, -.026, z - .108 + i * .036), 0, d, rot=Rx(38))
    # наружный блок кондиционера на кронштейнах
    x, z = -.72, 1.62; W, Dp, Hh = .78, .28, .54; y = -.23
    cb('print', (W, Dp, Hh), (x, y, z), .012, uv='white', div=(.2, 9, .14)); f = y - Dp / 2; cx = x + .12
    lathe_('print', [(.262, 0), (.262, .010), (.250, .014), (.238, .010), (.232, .0)], (cx, f, z), 26, Rx(90), uv='white'); lathe_('print', [(0, 0), (.235, 0)][::-1], (cx, f - .001, z), 26, Rx(90), uv='black')
    for i in range(3):
        P.M = WALL['back'] @ Tr(cx, f - .003, z) @ Ry(i * 120 + 17); pts = [(.045, 0, -.03), (.20, 0, -.085), (.215, 0, .02), (.17, 0, .075), (.045, 0, .035)]; P.put('print', [(a, -.001 - .004 * (c < 0), c) for a, b, c in pts], [(0, -1, .12)] * 5, [sw('greyd')] * 5, [(0, 1, 2, 3, 4)]); P.M = WALL['back']
    cy('print', (cx, f, z), (cx, f - .012, z), .048, 16, uv='greyd')
    for r in (.095, .145, .195): tu('print', [(cx + r * math.cos(t), f - .016, z + r * math.sin(t)) for t in [i * math.tau / 20 for i in range(21)]], .0024, 3, uv='white', caps=False)
    for i in range(12): t = i * math.tau / 12; tu('print', [(cx + .035 * math.cos(t), f - .017, z + .035 * math.sin(t)), (cx + .243 * math.cos(t), f - .013, z + .243 * math.sin(t))], .0024, 3, uv='white', caps=False)
    cb('print', (.006, .003, Hh - .03), (x - .185, f - .001, z), 0, uv='grey'); [cb('print', (.10, .004, .006), (x - .29, f - .0015, z + .20 - i * .022), .001, uv='grey') for i in range(5)]
    cb('print', (.012, .10, .20), (x - W / 2 - .004, y + .02, z - .12), .004, uv='white')
    for s in (-1, 1): bx = x + s * .28; cb('steel', (.035, .36, .035), (bx, -.19, z - Hh / 2 - .035), .002, (.7,) * 3); cb('steel', (.035, .006, .30), (bx, -.004, z - Hh / 2 - .16), .001, (.7,) * 3); tu('steel', [(bx, -.32, z - Hh / 2 - .05), (bx, -.01, z - Hh / 2 - .28)], .010, 6, (.7,) * 3); [cb('print', (.05, .05, .018), (bx, y + q, z - Hh / 2 - .009), .003, uv='rubber') for q in (-.09, .10)]
    xx = x - W / 2 - .03
    for i, r in enumerate((.017, .013)): tu('print', [(x - W / 2, y + .02, z - .07 - i * .06), (xx - i * .02, y + .02, z - .07 - i * .06), (xx - i * .02, y + .02, z - .30 - i * .02), (xx - i * .02, -.03, z - .30 - i * .02), (xx - i * .02, .01, z - .30 - i * .02)], r, 6, n=3, uv='in_white' if 0 else 'white', bend=.04, caps=False)
    tu('print', [(x + .2, y, z - Hh / 2), (x + .2, y, z - Hh / 2 - .07), (x + .2, -.02, z - Hh / 2 - .12), (x + .2, -.02, .22), (x + .2, -.06, .17)], .008, 6, uv='grey', bend=.05, caps=False)
    P.M = Matrix.Identity(4)

def interior():
    w = (1,) * 3; P.M = Matrix.Identity(4)
    cb('print', (2.80, 2.0, .01), (0, 0, .205), 0, uv='floor'); cb('print', (2.84, 2.1, .02), (0, 0, 2.375), 0, uv='in_ceil', div=(.4, .4, 9))
    cb('tile', (2.80, .02, 2.16), (0, 1.01, 1.285), 0, w, div=(.47, 9, .43), k=.8, grain=2, off=(0, 0)); cb('tile', (.02, 1.02, 2.16), (-1.385, .50, 1.285), 0, w, div=(9, .34, .43), k=.8, grain=2, off=(0, 0)); cb('tile', (.02, 1.02, 2.16), (1.385, -.49, 1.285), 0, w, div=(9, .34, .43), k=.8, grain=2, off=(0, 0))
    cb('print', (.70, .02, 2.12), (1.04, -1.0, 1.265), 0, uv='in_ceil'); cb('print', (.02, .98, .82), (-1.385, -.52, .61), 0, uv='in_cab'); cb('print', (2.0, .02, .80), (-.37, -1.01, .61), 0, uv='in_cab')
    # тумбы и столешница у задней стены
    cb('steel', (2.60, .58, .035), (-.05, .71, .905), .004, (.85,) * 3, grain=0, div=(.4, .3, 9))
    for i in range(4): x = -1.02 + i * .65; cb('wood', (.64, .02, .66), (x, .445, .545), .003, (.85 + .1 * (i % 2),) * 3, grain=0); cb('steel', (.20, .012, .012), (x, .428, .83), .003, (.8,) * 3, grain=0)
    cb('print', (2.6, .5, .10), (-.05, .72, .26), 0, uv='in_black'); cb('print', (2.6, .02, .68), (-.05, .468, .55), 0, uv='in_cab')
    espresso(-.62, .70, .925); grinder(-.17, .74, .925); grinder(-.03, .76, .925, .92)
    # справа: стаканы, сиропы, питчеры
    P.M = Tr(0, 0, .923); stack(.18, .84, 0, 12); stack(.28, .85, 0, 9); stack(.38, .84, 0, 13, 1.08, 'in_kraft'); stack(.48, .85, 0, 8, 1.08, 'in_kraft')
    for i, u in enumerate(('in_choc', 'in_kraft', 'in_green', 'in_white')): x = .62 + i * .085; lathe_('print', [(.034, 0), (.036, .004), (.036, .19), (.014, .235), (.014, .27)], (x, .84, 0), 10, uv=u); lathe_('print', [(.017, .262), (.017, .285), (.006, .29), (.006, .32), (0, .322)], (x, .84, 0), 8, uv='in_black'); cb('print', (.010, .06, .010), (x, .815, .318), .002, uv='in_black')
    for x, s in ((.42, 1), (.54, .85)): lathe_('steel', [(.042 * s, 0), (.044 * s, .01), (.034 * s, .08 * s), (.037 * s, .105 * s), (.035 * s, .105 * s), (.032 * s, .08 * s), (0, .012)], (x, .60, 0), 16, None, (.95,) * 3); tu('steel', [(x + .034 * s, .60, .09 * s), (x + .075 * s, .60, .085 * s), (x + .07 * s, .60, .03 * s), (x + .042 * s, .60, .02 * s)], .004, 6, (.95,) * 3, bend=.015)
    # полки
    P.M = Matrix.Identity(4)
    for z in (1.42, 1.78):
        cb('wood', (1.18, .24, .028), (.66, .88, z), .004, (.95, .9, .84), grain=0); cb('light', (1.10, .012, .006), (.66, .80, z - .017), .001)
        for x in (.18, 1.14): cb('dark', (.02, .20, .006), (x, .90, z - .018), .001, (.4,) * 3); cb('dark', (.02, .006, .12), (x, .997, z - .07), .001, (.4,) * 3)
    P.M = Tr(0, 0, 1.434)
    for i in range(6): bag(.155 + i * .105, .88 + R.uniform(-.012, .012), 0, 'bag1' if i % 3 != 1 else 'bag2', R.uniform(-7, 7))
    for i in range(3): jar(.86 + i * .125, .88, 0)
    P.M = Tr(0, 0, 1.794); [stack(.15 + i * .098, .87 + R.uniform(-.006, .006), 0, n, 1.0 if i < 4 else 1.08, 'in_white' if i < 4 else 'in_kraft') for i, n in enumerate((14, 11, 14, 8, 12, 10, 13))]; [cup_(.88 + i * .1, .86, 0, 1.05, True, 9) for i in range(3)]; [cup_(.93 + i * .1, .93, 0, 1.05, True, 9) for i in range(2)]
    # меню
    P.M = Matrix.Identity(4); cb('print', (1.34, .03, .535), (-.63, .985, 1.90), .004, uv='in_black'); card('menu', 1.29, .50, (-.63, .9685, 1.90)); [cb('wood', (1.36, .038, .022), (-.63, .981, 1.90 + s * .27), .003, w, grain=0) for s in (-1, 1)]
    # подвесы
    for x in (-1.0, -.38, .24): 
        cy('print', (x, -.52, 2.365), (x, -.52, 2.34), .04, 9, uv='in_black'); tu('print', [(x, -.52, 2.345), (x, -.52, 2.17)], .003, 5, uv='in_black', caps=False)
        lathe_('dark', [(.112, 0), (.115, .001), (.112, .012), (.085, .06), (.035, .095), (.018, .12), (0, .121)], (x, -.52, 2.055), 18, None, (.42,) * 3); lathe_('print', [(.02, .092), (.083, .058), (.111, .0)], (x, -.52, 2.055), 18, uv='in_white'); lathe_('light', [(0, .012), (.022, .02), (.030, .042), (.022, .066), (.014, .08)], (x, -.52, 2.055), 8)
    cb('light', (2.2, .03, .012), (-.1, .30, 2.358), .002)
    # щиток и огнетушитель на правой стене
    cb('print', (.02, .16, .22), (1.366, -.42, 1.65), .004, uv='in_white'); lathe_('print', [(.05, 0), (.055, .006), (.055, .30), (.035, .345), (.016, .355), (.016, .38)], (1.30, -.62, .95), 14, uv='red'); cb('print', (.04, .10, .02), (1.30, -.64, 1.34), .003, uv='in_black')

def bag(x, y, z, n, a):
    q = Tr(x, y, z) @ Rz(a) @ Rx(R.uniform(-2, 2)); w, d, h = .088, .055, .205; pr = [(-d / 2, 0), (d / 2, 0), (d / 2 + .004, .05), (d / 2 - .006, .12), (.004, .175), (.003, h), (-.003, h), (-.004, .175), (-d / 2 + .006, .12), (-d / 2 - .004, .05)]
    ex('print', pr, w, (x, y, z), Rz(a) @ Rz(90), uv='in_black' if n == 'bag1' else 'in_kraft', ang=70); u0, v0, u1, v1 = rect(n); f = [(-d / 2 - .004, .01), (-d / 2 - .006, .05), (-d / 2 + .0045, .12), (-.006, .175)]; V, N, U = [], [], []
    for i, (yy, zz) in enumerate(f): t = zz / h * 1.0; V += [(-w / 2 + .002, yy, zz), (w / 2 - .002, yy, zz)]; N += [(0, -1, .1 * i)] * 2; U += [(u0, v0 + (v1 - v0) * t), (u1, v0 + (v1 - v0) * t)]
    P.put('print', V, N, U, [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(3)], (1,) * 3, Tr(x, y, z) @ Rz(a)); cb('steel', (w * .9, .010, .006), (x, y, z + h - .012), .001, (.8,) * 3, rot=Rz(a))
def jar(x, y, z): lathe_('glass', [(.046, 0), (.050, .005), (.050, .14), (.042, .155)], (x, y, z), 12); lathe_('print', [(.045, .005), (.046, .10), (.03, .106), (0, .109)], (x, y, z), 12, rc=rect('beans')); lathe_('wood', [(.044, .152), (.046, .155), (.046, .172), (.043, .175), (0, .175)], (x, y, z), 12, None, (.9,) * 3)

def espresso(x, y, z):
    """Двухгрупповая рожковая машина."""
    g = (.95,) * 3; P.M = Tr(x, y, z); [cy('print', (a, b, 0), (a, b, .035), .018, 6, uv='in_black') for a in (-.33, .33) for b in (-.20, .18)]
    cb('steel', (.74, .46, .075), (0, -.01, .072), .008, g, grain=0); cb('steel', (.70, .20, .012), (0, -.135, .113), .002, (.55,) * 3, grain=0); [cb('print', (.68, .006, .004), (0, -.215 + i * .02, .121), 0, uv='in_black') for i in range(9)]
    cb('steel', (.74, .25, .27), (0, .095, .245), .008, g, grain=0); cb('steel', (.66, .006, .16), (0, -.032, .20), .001, (.8,) * 3, grain=0)
    cb('print', (.75, .42, .115), (0, .0, .405), .016, uv='in_black'); cb('steel', (.755, .012, .022), (0, -.212, .362), .003, g, grain=0); cb('steel', (.76, .43, .010), (0, 0, .467), .004, g, grain=0)
    for sx in (-1, 1): cb('print', (.022, .45, .40), (sx * .378, -.01, .265), .008, uv='in_black'); cb('wood', (.008, .30, .05), (sx * .392, -.01, .38), .002)
    for q in (.50, .525): tu('steel', [(-.36, .20, q), (-.36, -.20, q), (.36, -.20, q), (.36, .20, q)], .004, 6, g, bend=.03)
    [cy('steel', (a, b, .47), (a, b, .527), .004, 6, col=g) for a, b in ((-.355, -.195), (.355, -.195), (0, -.20), (-.36, .19), (.36, .19))]
    for i in range(7):
        for j in range(3):
            if R.random() < .86: s = R.uniform(.92, 1.05); lathe_('print', [(.036 * s, 0), (.023 * s, .050), (.020 * s, .054), (0, .054)], (-.29 + i * .097 + R.uniform(-.006, .006), -.13 + j * .11 + R.uniform(-.006, .006), .472), 7, uv='in_white')
    for gx in (-.17, .17):
        lathe_('steel', [(.034, 0), (.040, .004), (.040, .035), (.030, .045), (.030, .075)], (gx, -.12, .275), 14, None, g); lathe_('steel', [(.028, 0), (.036, .004), (.037, .03)], (gx, -.12, .248), 18, None, (.85,) * 3); a = R.uniform(-14, 14); q = P.M; P.M = q @ Tr(gx, -.12, .262) @ Rz(a)
        tu('steel', [(0, -.03, 0), (0, -.075, -.002)], .007, 8, g); lathe_('print', [(.008, 0), (.012, .01), (.0135, .06), (.011, .10), (0, .108)], (0, -.07, -.002), 10, Rx(94), uv='in_black'); tu('steel', [(-.014, 0, -.012), (-.014, 0, -.032)], .006, 6, g); tu('steel', [(.014, 0, -.012), (.014, 0, -.032)], .006, 6, g); P.M = q
        card('btn', .13, .045, (gx, -.2135, .41))
    cup_(-.17, -.12, .122, .72); cup_(.185, -.13, .122, .72)
    for sx in (-1, 1): tu('steel', [(sx * .325, -.17, .37), (sx * .325, -.225, .33), (sx * .315, -.245, .16)], .0055, 8, g, bend=.03); lathe_('print', [(.014, 0), (.02, .004), (.02, .022), (.012, .028), (0, .028)], (sx * .325, -.208, .40), 12, Rx(90), uv='in_grey')
    lathe_('steel', [(.030, 0), (.030, .008), (.026, .010)], (0, -.210, .415), 18, Rx(90), g); card('gauge', .046, .046, (0, -.2175, .415)); P.M = Matrix.Identity(4)
def grinder(x, y, z, s=1.0):
    P.M = Tr(x, y, z) @ Matrix.Scale(s, 4) @ Rz(R.uniform(-5, 5)); b = 'in_black'
    cb('print', (.13, .22, .03), (0, -.02, .016), .008, uv=b); cb('print', (.115, .13, .27), (0, .025, .165), .018, uv=b); cb('steel', (.119, .134, .012), (0, .025, .262), .004); cb('print', (.075, .08, .055), (0, -.055, .235), .010, uv=b); lathe_('steel', [(.016, 0), (.020, .04)], (0, -.075, .175), 12); tu('steel', [(-.03, -.04, .13), (-.03, -.105, .13), (.03, -.105, .13), (.03, -.04, .13)], .004, 6, bend=.012); card('pos', .04, .03, (0, -.0955, .235))
    lathe_('print', [(.045, 0), (.048, .02), (.040, .025)], (0, .025, .298), 16, uv=b); lathe_('glass', [(.040, 0), (.074, .10), (.076, .16)], (0, .025, .318), 16); lathe_('print', [(.037, .003), (.066, .085), (.03, .094), (0, .097)], (0, .025, .318), 14, rc=rect('beans')); lathe_('print', [(.079, 0), (.079, .012), (.07, .016), (0, .017)], (0, .025, .477), 16, uv=b); P.M = Matrix.Identity(4)

# ---------- подвижные части ----------
HZ = 2.315; HY = -1.142; OPEN = -87.0
def canopy():
    d = (D0,) * 3; W = 2.02; L = 1.20; x = -.37; P.M = Matrix.Identity(4)  # закрытое положение: щит висит вниз от петли, наружу -Y
    cb('dark', (W, .004, L), (x, -.030, -.015 - L / 2), .0015, (D0 * 1.05,) * 3, div=(.2, 9, .2), k=1.4, grain=0)
    for s in (-1, 1): cb('dark', (.040, .052, L), (x + s * (W / 2 - .020), -.003, -.015 - L / 2), .004, d); cb('dark', (W - .08, .052, .040), (x, -.003, -.035 if s < 0 else -L + .005), .004, d)
    cb('dark', (.03, .03, L - .08), (x, -.012, -.015 - L / 2), .002, d)
    n = 9; z0, z1 = -.06, -L + .03; st = (z1 - z0) / n  # подшивка доской
    for i in range(n): t = R.uniform(.84, 1.02); cb('wood', (W - .085, .012, -st - .004), (x, .013 + R.uniform(-.0006, .0006), z0 + st * (i + .5)), .0025, (t, t * .97, t * .93), grain=0, div=(.5, 9, 9), skip='-y')
    for q in (-.36, -.86): cb('steel', (W - .24, .010, .022), (x, .021, q), .002, (.8,) * 3, grain=0); cb('light', (W - .27, .004, .014), (x, .0275, q), .001)
    cb('dark', (W + .01, .003, .035), (x, -.034, -L - .012), .001, d); cb('print', (W - .02, .012, .012), (x, .024, -L - .004), .003, uv='rubber')
    for q in (-.80, -.27, .27, .80): cb('steel', (.09, .004, .05), (x + q, .0245, -.045), .001, (.7,) * 3); cy('steel', (x + q - .045, 0, 0), (x + q + .045, 0, 0), .009, 10, col=(.7,) * 3); [screw(x + q + k, .0265, -.05, .004) if 0 else None for k in (-.03, .03)]
    for sx in (-1.335, .595): cb('dark', (.03, .004, .06), (sx, .024, -.35), .001, d); cy('steel', (sx - .012, .034, -.35), (sx + .012, .034, -.35), .007, 8)
    cb('steel', (.14, .02, .02), (x, .036, -L + .06), .005, (.8,) * 3, grain=0); [cb('steel', (.02, .022, .02), (x + s * .055, .026, -L + .06), .002, (.8,) * 3) for s in (-1, 1)]
def world_can(v): return Vector((0, HY, HZ)) + (Rx(OPEN) @ Vector(v))
def strut(sx, part):
    """Газлифт из двух узлов: шток качается на стойке, цилиндр — на козырьке; при закрытии шток уходит в цилиндр."""
    a = Vector((sx, -1.07, 1.40)); b = world_can((sx, .034, -.35)); L = (b - a).length; P.rx = math.degrees(math.atan2(-(b - a).y, (b - a).z)); P.pivot = a if part == 'rod' else b; P.M = Matrix.Identity(4); ball = [(0, -.010), (.006, -.009), (.010, -.003), (.010, .003), (.006, .009), (0, .010)]
    if part == 'rod': lathe_('steel', ball, (0, 0, 0), 10, None, (.7,) * 3); cb('steel', (.014, .0145, .03), (0, 0, .014), .003, (.5,) * 3); cy('steel', (0, 0, .02), (0, 0, L * .49), .0048, 8, caps=(0, 0))
    else: q = L * .535; lathe_('print', ball, (0, 0, 0), 10, uv='greyd'); cb('print', (.014, .0145, .03), (0, 0, -.014), .003, uv='black'); lathe_('print', [(.006, -q), (.0115, .002 - q), (.0125, .010 - q), (.0125, -.045), (.008, -.028), (.006, -.022)], (0, 0, 0), 14, uv='black')
def strut_mounts():
    P.M = Matrix.Identity(4); s = (.7,) * 3
    for sx, e in ((-1.335, -1), (.595, 1)): cb('steel', (.004, .05, .07), (sx + e * .0235, -1.07, 1.40), .001, s); cy('steel', (sx + e * .024, -1.07, 1.40), (sx, -1.07, 1.40), .006, 8, col=s)
def door():
    d = (D0 * 1.05,) * 3; P.M = Tr(*(-P.pivot)) @ WALL['right']  # s = y, петли у s=.955
    s0, s1, z0, z1 = .008, .957, .205, 2.315; t = .045; wx0, wx1, wz0, wz1 = .20, .46, 1.12, 2.02; y = -.006 + t / 2
    def pan(a, b, c, e, v=.24): cb('dark', (b - a, t, e - c), ((a + b) / 2, y, (c + e) / 2), 0, d, div=(.12, 9, v), k=1.4, off=(.3, .1), face=1)
    pan(s0, wx0, z0, z1); pan(wx1, s1, z0, z1); pan(wx0, wx1, z0, wz0, .13); pan(wx0, wx1, wz1, z1, .05)
    for s in (-1, 1): cx, cz = (wx0 + wx1) / 2, (wz0 + wz1) / 2; cb('dark', (wx1 - wx0 + .05, .010, .03), (cx, -.010, cz + s * ((wz1 - wz0) / 2 + .008)), .003, d); cb('dark', (.03, .010, wz1 - wz0 - .014), (cx + s * ((wx1 - wx0) / 2 + .008), -.010, cz), .003, d)
    cb('glass', (wx1 - wx0, .006, wz1 - wz0), ((wx0 + wx1) / 2, .012, (wz0 + wz1) / 2), 0)
    w = .016  # отбортовка полотна
    for a, b, c, e in ((s0, s1, z0, z0 + w), (s0, s1, z1 - w, z1), (s0, s0 + w, z0 + w, z1 - w), (s1 - w, s1, z0 + w, z1 - w)): cb('dark', (b - a, .010, e - c), ((a + b) / 2, -.008, (c + e) / 2), .003, d, div=(.3, 9, .3))
    cb('steel', (s1 - s0 - .05, .003, .20), ((s0 + s1) / 2, -.0075, .33), .001, (.72,) * 3, grain=0); [screw(s0 + .045 + i * .1435, -.009, q, .004) for i in range(7) for q in (.245, .415)]
    tu('steel', [(.095, -.006, .98), (.095, -.062, .98), (.095, -.062, 1.48), (.095, -.006, 1.48)], .013, 12, bend=.028); [lathe_('steel', [(.024, 0), (.024, .005), (.018, .008)], (.095, -.006, q), 16, Rx(90)) for q in (.98, 1.48)]
    for q in (.86,): lathe_('steel', [(.026, 0), (.026, .006), (.021, .010), (0, .010)], (.075, -.006, q), 18, Rx(90)); cb('print', (.003, .002, .012), (.075, -.017, q), 0, uv='black')
    for q in (.42, 1.26, 2.10): cy('dark', (s1 + .006, -.016, q - .055), (s1 + .006, -.016, q - .002), .0105, 8, col=d); cy('dark', (s1 + .006, -.016, q + .002), (s1 + .006, -.016, q + .055), .0105, 8, col=d); cb('dark', (.05, .004, .10), (s1 - .022, -.014, q), .001, d)
    card('staff', .26, .065, (.66, -.0075, 1.66)); 
    for i in range(6): cb('dark', (.30, .012, .010), (.70, -.012, .56 + i * .022), .002, d, rot=Rx(30))
    cb('dark', (.33, .004, .155), (.70, -.0085, .614), .001, (.2,) * 3)
def door_fixed():
    P.M = WALL['right']; cb('steel', (.95, .10, .014), (.482, .01, .195), .003, (.6,) * 3, grain=0); cb('dark', (.98, .06, .012), (.48, -.02, 2.332), .002, (D0,) * 3); cb('print', (.94, .008, .010), (.482, .043, 2.31), 0, uv='rubber'); [cb('print', (.010, .008, 2.10), (q, .043, 1.26), 0, uv='rubber') for q in (.006, .960)]; P.M = Matrix.Identity(4)

# ---------- сборка ----------
def shade(parts):
    """Запечь в цвет вершин затенение стыков, пыль у земли и подтёки."""
    VV, FF, n = [], [], 0
    for p in parts:
        Q = np.array(Tr(*p.pivot) @ Rx(p.rx)); p.W = Q
        for m, d in p.D.items():
            for k in 'VNUC': d[k] = np.concatenate(d[k])
            d['WV'] = d['V'] @ Q[:3, :3].T + Q[:3, 3]; d['WN'] = d['N'] @ Q[:3, :3].T; d['WN'] /= np.linalg.norm(d['WN'], axis=1, keepdims=True) + 1e-9
            if m != 'glass': VV.append(d['WV']); FF += [tuple(i + n for i in f) for f in d['F']]; n += len(d['V'])
    b = len(VV); VV = np.concatenate(VV); g = 6; VV2 = np.concatenate([VV, [(-g, -g, 0), (g, -g, 0), (g, g, 0), (-g, g, 0)]]); FF.append((len(VV), len(VV) + 1, len(VV) + 2, len(VV) + 3)); T = BVHTree.FromPolygons(VV2.tolist(), FF); S = 26; ga = math.pi * (3 - 5 ** .5); dirs = [(math.sqrt((i + .5) / S) * math.cos(i * ga), math.sqrt((i + .5) / S) * math.sin(i * ga), math.sqrt(1 - (i + .5) / S)) for i in range(S)]; mem = {}; DM = .45
    st = NP.random(400); st2 = NP.random(400)
    for p in parts:
        for m, d in p.D.items():
            if m in ('glass', 'light'): continue
            C = d['C']
            for i, (v, nn) in enumerate(zip(d['WV'], d['WN'])):
                key = (*np.round(v, 3), *np.round(nn, 1)); a = mem.get(key)
                if a is None:
                    n_ = Vector(nn); t = n_.orthogonal().normalized(); s = n_.cross(t); o = Vector(v) + n_ * .0025; h = 0
                    for x, y, z in dirs:
                        r = T.ray_cast(o, t * x + s * y + n_ * z, DM)
                        if r[0] is not None: h += 1 - r[3] / DM * .75
                    a = 1 - h / S; a = mem[key] = .85 if a < .30 and h > S * .74 else a  # точка спрятана под накладкой: не тянуть черноту на видимую часть листа
                C[i] *= .30 + .70 * min(1, a * 1.12)
                x, y, z = v; ins = abs(x) < 1.41 and -1.03 < y < 1.03 and .2 < z < 2.36
                if not ins and m in ('dark', 'wood', 'print', 'steel'):
                    q = max(0, 1 - z / .95) ** 1.7 * (.75 + .5 * st2[int((x * 7 + y * 7) * 10) % 400])
                    if m == 'dark':
                        C[i] = C[i] * (1 - q * .8) + np.array([1.0, .90, .76]) * q * .8 * min(1, a + .25)
                        if nn[2] > .8: C[i] = C[i] * np.array([1.12, 1.07, 1.0])
                        elif abs(nn[2]) < .2:
                            s_ = x if abs(nn[1]) > .5 else y; k = int(s_ * 13.3 + 200) % 400; top = 2.60 if z > 2.33 else 2.33
                            if st[k] > .62: C[i] *= 1 + (st[k] - .62) * 1.5 * math.exp(-(top - z) / (.25 + st2[k] * .9)) * np.array([1.05, 1.0, .9])
                            elif st[k] < .2: C[i] *= 1 - (.2 - st[k]) * 1.3 * math.exp(-(top - z) / .5)
                    elif m == 'wood': C[i] = C[i] * (1 - q * .55) + np.array([.42, .40, .38]) * q * .55
                    else: C[i] *= 1 - q * np.array([.35, .40, .48])
            np.clip(C, 0, 1, out=C)

def build(parts, M):
    for p in parts:
        V, N, U, C, F, I, n = [], [], [], [], [], [], 0; ms = list(p.D)
        for k, m in enumerate(ms): d = p.D[m]; V.append(d['V']); N.append(d['N']); U.append(d['U']); C.append(d['C']); F += [tuple(i + n for i in f) for f in d['F']]; I += [k] * len(d['F']); n += len(d['V'])
        V, N, U, C = map(np.concatenate, (V, N, U, C)); bad = 0
        for i, f in enumerate(F):
            a = V[list(f)]; g = np.cross(a[1] - a[0], a[2] - a[0]) if len(f) < 5 else sum(np.cross(a[q] - a[0], a[q + 1] - a[0]) for q in range(1, len(f) - 1))
            if len(f) == 4: g = np.cross(a[2] - a[0], a[3] - a[1])
            if g @ N[list(f)].sum(0) < 0: F[i] = f[::-1]; bad += 1
        print(p.name, 'перевёрнуто граней', bad, 'из', len(F)); me = bpy.data.meshes.new(p.name); me.from_pydata(V.tolist(), [], F); [me.materials.append(M[m]) for m in ms]; me.polygons.foreach_set('material_index', I); me.polygons.foreach_set('use_smooth', [True] * len(F))
        li = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', li); uv = me.uv_layers.new(name='UVMap'); uv.data.foreach_set('uv', U[li].ravel()); ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', np.c_[C, np.ones(len(C))].ravel()); me.color_attributes.active_color = ca
        me.normals_split_custom_set_from_vertices((N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-9)).tolist()); me.validate(); me.update()
        o = bpy.data.objects.new(p.name + ('' if p.name == 'kiosk' else '_mesh'), me); bpy.context.collection.objects.link(o)
        if p.name != 'kiosk': e = bpy.data.objects.new(p.name, None); bpy.context.collection.objects.link(e); e.location = p.pivot; e.rotation_euler = (math.radians(p.rx), 0, 0); o.parent = e; o['keep'] = 1

def model():
    global P
    reset(); fetch(); atlas(); M = materials(); parts = []
    for name, fns, pv, rx in (('kiosk', (shell, roof, counter, windows, sign, poster, back, interior, strut_mounts, door_fixed), (0, 0, 0), 0), ('kiosk_canopy', (canopy,), (0, HY, HZ), OPEN), *((f'kiosk_strut_{k}_{q}', (lambda x=x, q=q: strut(x, q),), (0, 0, 0), 0) for k, x in (('L', -1.335), ('R', .595)) for q in ('rod', 'body')), ('kiosk_door', (door,), (1.516, .963, 0), 0)):
        P = Part(name, pv, rx); parts.append(P)
        for f in fns: a = {m: len(d['F']) for m, d in P.D.items()}; f(); print(getattr(f, '__name__', '?'), 'трис', sum(sum(len(q) - 2 for q in d['F'][a.get(m, 0):]) for m, d in P.D.items()))
    shade(parts); build(parts, M)
    r = check(40000); g = f'{OUT}/kiosk.glb'; export(g); subprocess.run(['node', os.path.join(MOD, 'pack.mjs'), g, f'{OUT}/kiosk.min.glb', '1024'], check=True); return r

CTR = (0, -.25, 1.38)
VIEWS = [(CTR, 8.6, a, e) for a, e in ((-32, 4), (35, 8), (90, 8), (145, 14), (-90, 8), (-150, 24), (15, 42))]
CLOSE = [((-.45, -.6, 1.55), 3.4, -8, 3), ((-1.1, -1.2, 1.15), 2.6, -42, 12)]
if __name__ == '__main__':
    os.makedirs(PREP, exist_ok=True)
    if not A.shots or not A.glb: model()
    if A.shots:
        v = VIEWS + CLOSE + [((.9, 1.2, 1.4), 4.2, 160, 12), ((.9, -1.1, 1.6), 3.2, 20, 5), ((1.5, .5, 1.3), 4.2, 70, 6), ((0, -.3, 2.8), 3.6, -25, 40), ((-.4, -1.6, 2.1), 3.2, -40, -12), ((-1.3, 1.1, .8), 3, 200, 8), ((-.45, .55, 1.2), 2.0, 12, 7), ((-.9, -.8, 1.2), 1.7, -12, 10), ((1.5, 0, 2.4), 1.6, 80, 0), ((-1.5, 0, 2.4), 1.6, -80, 0)]
        v = [v[int(i)] for i in A.only.split(',')] if A.only else v[:9]
        shots(os.path.join(OUT, A.shots), f'{OUT}/kiosk.min.glb' if A.glb else None, A.size, A.samples, [], v)
