# Лёгкие кустики для клумб: сплошная сетка без прозрачности, 6 видов × 2 уровня (<вид>_near, <вид>_far), одна картинка 512 и один материал.
# python flowers.py <папка veg от tools/flora: w/leaf_rgb.png, leaf_a.png, leaf_n.png, leaves.json> <куда>  →  flowers.glb, atlas.png;  сжать: node tools/modeler/pack.mjs flowers.glb flowers.min.glb 512
# Устройство куста: лепной купол с картой густой листвы (закрывает низ), на нём листья-ромбики и головки цветов настоящими треугольниками — они и дают рваный край.
# COLOR_0: R — что красит игра, G — затенение, B — качание на ветру. Перёд треугольника всегда смотрит наружу и вверх; нормали — от центра куста, а не от грани.
import sys, os, json, math, struct, io
import numpy as np
from PIL import Image
V, OUT = sys.argv[1], sys.argv[2]; S = 512; Image.MAX_IMAGE_PIXELS = None; G = np.random.default_rng(7)
lin = lambda v: np.where(v < 0.04045, v / 12.92, ((v + 0.055) / 1.055) ** 2.4); srg = lambda v: np.where(v < 0.0031308, v * 12.92, 1.055 * np.maximum(v, 1e-6) ** (1 / 2.4) - 0.055)

# ---------- картинка ----------
J = json.load(open(V + '/w/leaves.json')); C0 = 512; SH = {k: Image.open(f'{V}/w/leaf_{k}.png') for k in ('rgb', 'a', 'n')}
def cell(k, i=0):
    """Вырезанный лист или головка: линейный цвет, прозрачность, нормаль."""
    n = J['sets'][k][i]['i']; b = (n % J['g'] * C0, n // J['g'] * C0, (n % J['g'] + 1) * C0, (n // J['g'] + 1) * C0)
    return np.concatenate([lin(np.asarray(SH['rgb'].crop(b).convert('RGB'), np.float32) / 255), np.asarray(SH['a'].crop(b).convert('L'), np.float32)[..., None] / 255, np.asarray(SH['n'].crop(b).convert('RGB'), np.float32) / 127.5 - 1], -1)
def trim(c): y, x = np.nonzero(c[..., 3] > 0.3); return c[y.min():y.max() + 1, x.min():x.max() + 1]
def size(c, w, h):      # уменьшить с учётом прозрачности
    f = lambda v: np.asarray(Image.fromarray(v.astype(np.float32)).resize((w, h), Image.BOX if v.shape[0] > h * 1.5 else Image.BILINEAR)); a = np.clip(f(c[..., 3]), 0, 1); return np.stack([f(c[..., i] * c[..., 3]) / np.maximum(a, 1e-3) if i != 3 else a for i in range(7)], -1)
def gray(c, mean, k=1.0, warm=(1, 1, 1)):     # нейтральный светлый рисунок из цветного снимка: средняя яркость mean, k — контраст
    c = c.copy(); u = c[..., :3].max(-1); m = u[c[..., 3] > 0.5].mean(); c[..., :3] = np.clip(mean * (np.maximum(u, 1e-4) / m) ** k, 0, 1)[..., None] * np.array(warm); return c
def tone(c, rgb): c = c.copy(); m = c[c[..., 3] > 0.5][:, :3].mean(0); c[..., :3] = np.clip(c[..., :3] * np.array(rgb) / m, 0, 1); return c
def fill(c, bg=None, k=0.6):      # непрозрачно: дырки — соседним цветом потемнее (или своим фоном)
    a = c[..., 3:4].copy(); x = c[..., :3] * a; w = a.copy()
    if bg is None:
        o = c[..., :3].copy(); done = a[..., 0] > 0.5; X, W = o * done[..., None], done.astype(np.float32)
        for r in (1, 2, 3, 5, 9, 17, 33, 65):
            sm = lambda v: np.asarray(Image.fromarray(v.astype(np.float32)).resize((v.shape[1], v.shape[0]))) if r == 0 else box(v, r); ww = sm(W); q = ~done & (ww > 1e-3); o[q] = np.stack([sm(X[..., i]) for i in range(3)], -1)[q] / ww[q][:, None]; done |= q; X, W = o * done[..., None], done.astype(np.float32)
        bg = o * k
    return x + bg * (1 - a)
def box(v, r): p = np.pad(v.astype(np.float64), r + 1, mode='edge').cumsum(0).cumsum(1); k = 2 * r + 1; return ((p[k:, k:] - p[:-k, k:] - p[k:, :-k] + p[:-k, :-k]) / (k * k))[:v.shape[0], :v.shape[1]].astype(np.float32)
def spin(c, a, w):      # повернуть вырез на угол a и вписать в квадрат w
    h0, w0 = c.shape[:2]; d = math.hypot(h0, w0); ca, sa = math.cos(a), math.sin(a); y, x = np.mgrid[0:w, 0:w]; k = d / w; X = (x - w / 2 + 0.5) * k; Y = (y - w / 2 + 0.5) * k; u, v = ca * X + sa * Y + w0 / 2, -sa * X + ca * Y + h0 / 2; ok = (u >= 0) & (v >= 0) & (u < w0 - 1) & (v < h0 - 1); i, j = np.clip(u, 0, w0 - 1).astype(int), np.clip(v, 0, h0 - 1).astype(int); o = c[j, i].copy(); o[~ok] = 0
    nx, ny = o[..., 4].copy(), o[..., 5].copy(); o[..., 4], o[..., 5] = nx * ca + ny * sa, -nx * sa + ny * ca; return o
def carpet(L, n, w, px, ss=2, bg=(0.01, 0.02, 0.006), jit=0.2, deep=0.16):      # густая посадка сверху: слой за слоем, нижние темнее, у каждого листа мягкая тень
    W = w * ss; im = np.zeros((W, W, 3), np.float32) + np.array(bg); P = [G.permutation(n)]
    for i in range(n):
        t = i / (n - 1); c = L[G.integers(len(L))]; s = int(G.uniform(*px) * ss); q = spin(c, G.uniform(0, math.tau), max(4, s)); x, y = G.integers(W, size=2); iy, ix = (np.arange(s) + y) % W, (np.arange(s) + x) % W; g = np.ix_(iy, ix); a = q[..., 3]
        sh = box(np.roll(a, (ss, ss), (0, 1)), max(1, s // 12)); im[g] *= (1 - 0.55 * sh)[..., None]; tl = G.uniform(-0.35, 0.35, 2); lit = np.clip(0.8 + 0.5 * (q[..., 4] * 0.5 + q[..., 5] * 0.6) + tl[0], 0.45, 1.3); k = (deep + (1 - deep) * t ** 0.9) * G.uniform(1 - jit, 1 + jit); im[g] = im[g] * (1 - a[..., None]) + q[..., :3] * (lit * k)[..., None] * a[..., None]
    return im.reshape(w, ss, w, ss, 3).mean((1, 3))
A = np.zeros((S, S, 3), np.float32); R = {}
def put(name, im, x, y): h, w = im.shape[:2]; A[y:y + h, x:x + w] = im; R[name] = (x, y, w, h)

LAUR = [trim(cell('laurel', i)) for i in range(4)]; GRN = (0.07, 0.15, 0.028); green = [tone(c, GRN) for c in LAUR]; DARK = np.array([0.012, 0.024, 0.008])
BOX = [trim(cell('box', i)) for i in range(1, 6)]; TH = [trim(cell('thuja', i)) for i in range(3)]; EV = [gray(c, 0.66, 0.9) for c in BOX + LAUR]; JU = [gray(c, 0.62, 0.8) for c in TH]
put('green', carpet(green, 2000, 256, (16, 27)), 0, 0); put('ever', carpet(EV, 3400, 256, (13, 22), bg=(0.03, 0.03, 0.03), jit=0.28), 256, 0); put('jun', carpet(JU, 1200, 192, (20, 38), bg=(0.04, 0.04, 0.04), jit=0.32), 0, 256)
# головки: рисунок лепестков нейтральный, просветы между ними — тот же цвет, но темнее (венчик петунии сросшийся)
def head(c, mean, k, gap, w=80, bg=None, warm=(1, 1, 1)): c = size(c, w, w); y, x = np.mgrid[0:w, 0:w]; q = gray(c, mean, k, warm) if mean else c; return fill(q, bg, gap)
def eye(im, r, col, k=1.0): h, w = im.shape[:2]; y, x = np.mgrid[0:h, 0:w]; d = np.hypot(x - w / 2 + 0.5, y - h / 2 + 0.5) / (w / 2); m = (np.clip((r - d) / r * 2.2, 0, 1) * k)[..., None]; return im * (1 - m) + np.array(col) * m
PETH = [cell('f_pet', i) for i in range(2)]; AST = [cell('f_ast', i) for i in range(2)]; GAZ = cell('f_gaz'); SUN = cell('f_sun', 1)
TURN = {}
def turn(c):      # на какой угол повёрнуты лепестки: угол пятиугольника должен попасть на кончик лепестка
    y, x = np.nonzero(c[..., 3] > 0.5); d = np.hypot(x - C0 / 2, y - C0 / 2); q = d > d.max() * 0.7; a = np.arctan2(y[q] - C0 / 2, x[q] - C0 / 2); return math.atan2(np.sin(5 * a).sum(), np.cos(5 * a).sum()) / 5
for i, c in enumerate(PETH): put(f'pet{i}', eye(head(c, 0.86, 1.7, 0.45), 0.2, (0.8, 0.74, 0.4), 0.8), 192 + 80 * i, 256); TURN[f'pet{i}'] = turn(c)
put('ast', eye(head(AST[1], 0.9, 0.8, 0.34), 0.26, (0.85, 0.6, 0.12), 0.95), 352, 256); put('gaz', head(tone(GAZ, (0.62, 0.21, 0.012)), 0, 1, 1, bg=DARK), 432, 256); put('sun', head(tone(SUN, (0.6, 0.23, 0.015)), 0, 1, 1, bg=DARK), 192, 336)
for i, c in enumerate([green[0], green[2]]): put(f'leaf{i}', fill(size(c, 40, 80), None, 0.8), 272 + 40 * i, 336)
put('sprig', fill(gray(size(BOX[2], 40, 80), 0.78, 0.9), None, 0.3), 352, 336); put('twig', fill(gray(size(TH[0], 40, 80), 0.72, 0.8), None, 0.4), 392, 336)
def spike(w, h):      # колос сальвии: трубчатые цветки вразнобой, между ними тёмные чашечки
    ss = 3; W, H = w * ss, h * ss; im = np.zeros((H, W, 3), np.float32) + 0.13; f = gray(size(PETH[0], 64, 64), 0.88, 1.2); n = 62
    for r in G.permutation(n):
        s = int(G.uniform(11, 17) * ss); q = spin(f, G.uniform(0, 6.28), s); y, x = int(r / n * H - s / 2 + G.integers(-9, 10)), int(r * 0.382 * W) + G.integers(-6, 7); g = np.ix_((np.arange(s) + y).clip(0, H - 1), (np.arange(s) + x) % W); a = q[..., 3:4]; im[g] *= 1 - 0.6 * box(np.roll(a[..., 0], -ss, 0), ss)[..., None]; im[g] = im[g] * (1 - a) + q[..., :3] * G.uniform(0.6, 1.08) * a
    return np.clip(im.reshape(h, ss, w, ss, 3).mean((1, 3)), 0, 1)
put('spike', spike(48, 80), 432, 336)
def patch(L, n, w, px, bg):      # пучок цветов одним куском — для дальнего вида
    ss = 3; W = w * ss; im = np.zeros((W, W, 3), np.float32) + bg
    for i in range(n): c = L[i % len(L)]; s = int(G.uniform(*px) * ss); q = spin(size(c, 96, 96), G.uniform(0, 6.28), s); x, y = G.integers(W, size=2); g = np.ix_((np.arange(s) + y) % W, (np.arange(s) + x) % W); a = q[..., 3:4]; im[g] *= (1 - 0.5 * box(a[..., 0], ss * 2))[..., None]; im[g] = im[g] * (1 - a) + q[..., :3] * G.uniform(0.82, 1.08) * a
    return im.reshape(w, ss, w, ss, 3).mean((1, 3))
GP = np.array([0.1, 0.1, 0.1]); put('Ppet', patch([gray(c, 0.86, 1.6) for c in PETH], 60, 96, (24, 32), GP), 192, 416); put('Past', patch([gray(c, 0.9, 0.9) for c in AST], 80, 96, (20, 27), GP), 288, 416); put('Pgaz', patch([tone(GAZ, (0.62, 0.21, 0.012)), tone(SUN, (0.6, 0.23, 0.015)), tone(GAZ, (0.62, 0.21, 0.012))], 34, 96, (28, 36), DARK), 384, 416)
A[448:512, :192] = A[0:64, :192]; A[336:512, 480:] = A[0:176, 0:32]
os.makedirs(OUT, exist_ok=True); AT = Image.fromarray((np.clip(srg(np.clip(A, 0, 1)), 0, 1) * 255 + 0.5).astype(np.uint8)); AT.save(OUT + '/atlas.png')

# ---------- сетки ----------
nz = lambda v: v / max(1e-9, float(np.linalg.norm(v))); UP = np.array([0., 1, 0])
class Bush:
    """a, h — полуширина и высота купола; rnd — свой генератор, чтобы правка одного вида не двигала другие."""
    def __init__(s, a, h, seed): s.a, s.h, s.r = a, h, np.random.default_rng(seed); s.P, s.N, s.U, s.C, s.I = [], [], [], [], []
    def u(s, a, b): return s.r.uniform(a, b)
    def nrm(s, p, f=None, k=0.35): n = nz(np.array([p[0] / s.a, max(0, p[1]) / s.h * 0.75 + 0.35, p[2] / s.a])); return nz(n + (f * k if f is not None else 0))
    def v(s, p, uv, rgb, f=None, k=0.35): p = np.array(p, float); p[1] = max(p[1], 0); s.P.append(p); s.N.append(s.nrm(p, f, k)); s.U.append(uv); s.C.append((rgb[0], np.clip(rgb[1], 0, 1), np.clip(rgb[2], 0, 1))); return len(s.P) - 1
    def tri(s, a, b, c): s.I.append((a, b, c))
    def poly(s, ids, up): # веер; лицом к up
        a, b, c = (s.P[i] for i in ids[:3]); ids = ids if np.dot(np.cross(b - a, c - a), up) > 0 else ids[::-1]
        for i in range(1, len(ids) - 1): s.tri(ids[0], ids[i], ids[i + 1])
    def uv(s, t, x, y, m=1.5): X, Y, W, H = R[t]; return ((X + m + x * (W - 2 * m)) / S, (Y + m + y * (H - 2 * m)) / S)
    def wind(s, y): return (max(0, y) / s.h) ** 1.4
    def core(s, t, rings, red=0, ao=(0.3, 0.62), jag=0.08):
        """Купол: rings — [(радиус, высота, граней)], доли a и h; первая точка — макушка. Вид сверху на карту листвы t."""
        L = None; D = [0.]
        for (r0, y0, _), (r1, y1, _) in zip(rings, rings[1:]): D.append(D[-1] + math.hypot((r1 - r0) * s.a, (y1 - y0) * s.h))
        for k, (r, y, n) in enumerate(rings):
            row = []; e = 0.46 * (D[k] / D[-1] if len(D) < 4 else D[k] / D[-2] if k < len(D) - 1 else 1 - (D[-1] - D[-2]) / D[-2] * 0.8) / max(r, 1e-6)      # вблизи низ юбки складывается обратно к середине картинки: так рисунок вдвое чётче
            for i in range(n): q = (i + 0.5 * (k % 2)) / n * math.tau; j = 1 + (s.u(-jag, jag) if r else 0); x, z = math.cos(q) * r * j, math.sin(q) * r * j; yy = y * (1 + (s.u(-jag, jag) if y else 0)); row.append(s.v((x * s.a, yy * s.h, z * s.a), s.uv(t, 0.5 + math.cos(q) * r * e, 0.5 + math.sin(q) * r * e), (red, ao[0] + (ao[1] - ao[0]) * yy, s.wind(yy * s.h) * 0.8)))
            if L:
                if len(L) == 1: [s.tri(L[0], row[(i + 1) % n], row[i]) for i in range(n)]
                else:
                    for i in range(n): o = (k + 1) % 2; a, b = L[i], L[(i + 1) % n]; c, d = row[i], row[(i + 1) % n]; s.I += [(a, b, c), (b, d, c)] if o == 0 else [(a, b, d), (a, d, c)]
            L = row
    def dome(s, i, n, k=1.0, lo=0.0): y = max(0.0, 1 - (i + 0.5) / n * (1 - lo)) ** 0.82; r = math.sqrt(1 - y * y); t = i * 2.39996 + s.u(-0.35, 0.35); c, q = math.cos(t), math.sin(t); return np.array([c * r * s.a, y * s.h, q * r * s.a]) * k, nz(np.array([c * r / s.a, y / s.h, q * r / s.a]))
    def leaf(s, p, d, L, W, t, red=0, ao=(0.4, 0.95), fold=0.25, mid=0.45, one=False):
        """Лист-ромбик, сложенный по жилке: 2 треугольника (one — 1)."""
        d = nz(d); sd = np.cross(d, UP); sd = nz(sd) if np.linalg.norm(sd) > 0.05 else np.array([1., 0, 0]); q = s.u(-0.7, 0.7); f = np.cross(sd, d); f = f if f[1] > 0 else -f; sd2 = nz(sd * math.cos(q) + f * math.sin(q)); f2 = np.cross(sd2, d); f2 = f2 if f2[1] >= 0 else -f2; b = s.u(0.86, 1.12); hh = 0.62 + 0.38 * min(1, max(0, p[1]) / s.h); g = lambda q: q * b * hh
        if one: q0, q1 = p - sd2 * W * 0.55, p + sd2 * W * 0.55; tip = p + d * L - UP * L * 0.1; s.poly([s.v(q0, s.uv(t, 0.08, 0.75), (red, g(ao[0]), s.wind(q0[1])), f2), s.v(q1, s.uv(t, 0.92, 0.75), (red, g(ao[0]), s.wind(q1[1])), f2), s.v(tip, s.uv(t, 0.5, 0.03), (red, g(ao[1]), s.wind(tip[1])), f2)], f2); return
        tip = p + d * L - UP * L * 0.12; m = p + d * L * mid + f2 * W * fold; w = lambda q: s.wind(q[1]) ; A_ = s.v(p, s.uv(t, 0.5, 0.97), (red, g(ao[0]), w(p)), f2); T = s.v(tip, s.uv(t, 0.5, 0.03), (red, g(ao[1]), w(tip)), f2); lp, rp = m - sd2 * W / 2, m + sd2 * W / 2; e = 0.42; gm = (ao[0] + ao[1]) / 2 + 0.05
        l = s.v(lp, s.uv(t, 0.5 - e, 1 - mid), (red, g(gm), w(lp)), f2); 
        r = s.v(rp, s.uv(t, 0.5 + e, 1 - mid), (red, g(gm * 0.92), w(rp)), f2); s.poly([A_, l, T], f2); s.poly([A_, T, r], f2)
    def head(s, p, n, D, t, sides=5, red=1, ao=(0.8, 1.0), cup=0.0, R0=0.96, wob=(0.92, 1.06)):
        """Головка: многоугольник с целым цветком; cup — центр утоплен (тогда веер из центра)."""
        cx = TURN.get(t, 0) if sides > 3 else s.u(0, 6.28); n = nz(n); X = nz(np.cross(n, UP if abs(n[1]) < 0.95 else np.array([1., 0, 0]))); Y = np.cross(n, X); a0 = s.u(0, 6.28); b = s.u(0.84, 1.08); w = s.wind(p[1]); E = []
        for i in range(sides): q = i / sides * math.tau; e = X * math.cos(q + a0) + Y * math.sin(q + a0); k = s.u(*wob); E.append(s.v(p + e * D / 2 * k + n * (cup * D * 0.5), s.uv(t, 0.5 + math.cos(q + cx) * 0.5 * R0, 0.5 + math.sin(q + cx) * 0.5 * R0), (red, ao[1] * b * (0.9 + 0.1 * e[1]), w), n, 0.75))
        if cup: c = s.v(p, s.uv(t, 0.5, 0.5), (red, ao[0] * b, w), n, 0.75); [s.poly([c, E[i], E[(i + 1) % sides]], n) for i in range(sides)]
        else: s.poly(E, n)
    def spike(s, p, d, H, W, t, top=0.42, red=1, n=3):
        """Колос: трёхгранный столбик, кверху уже; макушка открыта (сантиметр, сверху видна та же краска). top=0 — просто пирамидка."""
        d = nz(d); X = nz(np.cross(d, np.array([0.3, 0, 1.]))); Y = np.cross(d, X); a0 = s.u(0, 6.28); b = s.u(0.8, 1.1); u0 = s.u(0, 0.3); E = []; F = []; Z = lambda i: X * math.cos(a0 + i / n * math.tau) + Y * math.sin(a0 + i / n * math.tau)
        for i in range(n + 1): e = Z(i % n); w = p + e * W / 2; E.append(s.v(w, s.uv(t, u0 + i / n * 0.7, 0.98), (red, 0.6 * b, s.wind(w[1])), e, 0.9)); w = p + d * H * (1 if i % n else 0.93) + e * W / 2 * top; F.append(s.v(w, s.uv(t, u0 + i / n * 0.7, 0.02), (red, b, s.wind(w[1])), e, 0.7))
        T = s.v(p + d * H, s.uv(t, 0.5, 0.02), (red, b, s.wind(p[1] + H)), d, 0.3) if not top else 0
        for i in range(n):
            o = Z(i + 0.5)
            if top: s.poly([E[i], E[i + 1], F[i + 1], F[i]], o)
            else: s.poly([E[i], E[i + 1], T], o)
    def blade(s, p, d, H, W, t, red=1):      # колос вдали — один треугольник
        d = nz(d); a = s.u(0, 6.28); e = np.array([math.cos(a), 0, math.sin(a)]); f = np.cross(e, d); u0 = s.u(0, 0.3); b = s.u(0.8, 1.1); q = p + d * H; s.poly([s.v(p - e * W / 2, s.uv(t, u0, 0.98), (red, 0.65 * b, s.wind(p[1])), e, 0), s.v(p + e * W / 2, s.uv(t, u0 + 0.6, 0.98), (red, 0.65 * b, s.wind(p[1])), e, 0), s.v(q, s.uv(t, u0 + 0.3, 0.02), (red, b, s.wind(q[1])), e, 0)], f)
    def leaves(s, n, L, W, T, k=(0.72, 0.95), lift=0.35, red=0, lo=0.0, way=(0.6, 0.45), **o):
        for i in range(n): p, m = s.dome(i, n, s.u(*k), lo); d = m + np.array([s.u(-way[0], way[0]), s.u(-0.45, 0.45) + 0.25 + lift * 0.4, s.u(-way[0], way[0])]) * np.array([1, way[1] / 0.45, 1]); l = s.u(*L); s.leaf(p, d, l, l * W * s.u(0.85, 1.15), T[i % len(T)], red, **o)
    def heads(s, n, D, T, up=1.05, sides=5, lo=0.0, tilt=0.4, **o):
        for i in range(n): p, m = s.dome(i + s.u(-0.3, 0.3), n, 1, lo); p = p * np.array([s.u(0.94, 1.05), up * s.u(0.94, 1.07), s.u(0.94, 1.05)]); s.head(p, m + np.array([s.u(-tilt, tilt), s.u(0.15, 0.8), s.u(-tilt, tilt)]), s.u(*D), T[i % len(T)], sides, **o)

N0 = [(0, 0.86, 1), (0.5, 0.74, 7), (0.89, 0.42, 7), (0.95, 0, 7)]; F0 = [(0, 0.9, 1), (0.63, 0.74, 5), (1, 0, 5)]
def petunia(far):
    b = Bush(0.265, 0.22, 11)
    if far: b.core('green', F0); b.heads(29, (0.126, 0.154), ['Ppet'], sides=3, lo=0.02, R0=0.8); b.leaves(4, (0.09, 0.11), 0.6, ['leaf0'], one=True, k=(0.85, 1))
    else: b.core('green', N0); b.leaves(28, (0.07, 0.095), 0.55, ['leaf0', 'leaf1'], k=(0.76, 0.92)); b.heads(54, (0.062, 0.084), ['pet0', 'pet1'], lo=0.02)
    return b
def daisy(far):
    b = Bush(0.27, 0.215, 12)
    if far: b.core('green', F0); b.heads(27, (0.128, 0.156), ['Pgaz'], up=1.14, sides=3, red=0, lo=0.04, R0=0.8); b.leaves(6, (0.09, 0.12), 0.42, ['leaf0'], one=True, k=(0.85, 1))
    else: b.core('green', N0); b.leaves(40, (0.08, 0.12), 0.32, ['leaf0', 'leaf1'], lift=0.2, k=(0.74, 0.91)); b.heads(35, (0.07, 0.092), ['gaz', 'sun', 'gaz'], up=1.16, sides=6, red=0, lo=0.05)
    return b
def aster(far):
    b = Bush(0.265, 0.235, 13)
    if far: b.core('green', F0); b.heads(29, (0.118, 0.142), ['Past'], sides=3, lo=0.02, R0=0.8); b.leaves(4, (0.09, 0.11), 0.5, ['leaf0'], one=True, k=(0.85, 1))
    else: b.core('green', N0); b.leaves(18, (0.065, 0.09), 0.42, ['leaf0', 'leaf1'], k=(0.76, 0.92)); b.heads(46, (0.066, 0.088), ['ast'], sides=6, lo=0.02)
    return b
def salvia(far):
    b = Bush(0.265, 0.27, 14); b.h = 0.15; b.core('green', F0 if far else [(0, 0.9, 1), (0.55, 0.78, 6), (0.92, 0.3, 6), (0.95, 0, 6)]); n = 27 if far else 26
    if far: b.leaves(6, (0.09, 0.12), 0.55, ['leaf0'], one=True)
    else: b.leaves(26, (0.075, 0.105), 0.5, ['leaf0', 'leaf1'], lift=0.1, k=(0.72, 0.9))
    b.h = 0.27
    for i in range(n): k = math.sqrt((i + 0.5) / n); t = i * 2.39996 + b.u(-0.3, 0.3); r = k * 0.235; p = np.array([math.cos(t) * r, 0.135 - 0.05 * k * k, math.sin(t) * r]); d = np.array([p[0] * 1.1 + b.u(-0.2, 0.2), 1, p[2] * 1.1 + b.u(-0.2, 0.2)]); L = b.u(0.09, 0.15); b.blade(p, d, L * 1.06, 0.066, 'spike') if far else b.spike(p, d, L, b.u(0.036, 0.048), 'spike', 0.36)
    return b
def evergreen(far):
    b = Bush(0.305, 0.285, 15)
    if far: b.core('ever', F0, 1, ao=(0.45, 0.95)); b.leaves(33, (0.075, 0.1), 0.72, ['sprig'], red=1, one=True, k=(0.84, 0.95), ao=(0.6, 1))
    else: b.core('ever', N0, 1, ao=(0.42, 0.88)); b.leaves(110, (0.05, 0.085), 0.56, ['sprig'], red=1, k=(0.78, 0.94), ao=(0.5, 1))
    return b
def juniper(far):
    b = Bush(0.315, 0.245, 16)
    if far: b.core('jun', F0, 1, ao=(0.45, 0.85)); b.leaves(33, (0.08, 0.11), 0.6, ['twig'], red=1, one=True, lift=-0.4, k=(0.84, 0.95), ao=(0.5, 1.05), way=(1.0, 0.45))
    else: b.core('jun', N0, 1, ao=(0.34, 0.7)); b.leaves(222, (0.05, 0.09), 0.42, ['twig'], red=1, one=True, lift=-0.4, k=(0.78, 0.96), ao=(0.35, 1.05), way=(1.0, 0.45))
    return b

# ---------- запись .glb ----------
B = bytearray(); GJ = {'asset': {'version': '2.0', 'generator': 'tools/models/flowers.py'}, 'scene': 0, 'scenes': [{'nodes': []}], 'nodes': [], 'meshes': [], 'accessors': [], 'bufferViews': [], 'buffers': [], 'materials': [{'name': 'flowers', 'doubleSided': True, 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0, 'roughnessFactor': 0.7}}], 'textures': [{'source': 0, 'sampler': 0}], 'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}], 'images': []}
def view(d, tg=None): 
    while len(B) % 4: B.append(0)
    GJ['bufferViews'].append({'buffer': 0, 'byteOffset': len(B), 'byteLength': len(d), **({'target': tg} if tg else {})}); B.extend(d); return len(GJ['bufferViews']) - 1
def acc(a, ct, ty, tg, mm=False): GJ['accessors'].append({'bufferView': view(a.tobytes(), tg), 'componentType': ct, 'count': len(a), 'type': ty, **({'min': a.min(0).tolist(), 'max': a.max(0).tolist()} if mm else {})}); return len(GJ['accessors']) - 1
for f in (petunia, daisy, aster, salvia, evergreen, juniper):
    for far in (0, 1):
        b = f(far); name = f.__name__ + ('_far' if far else '_near'); P = np.array(b.P, np.float32); use = sorted({i for t in b.I for i in t}); mp = {k: i for i, k in enumerate(use)}; I = np.array([[mp[i] for i in t] for t in b.I], np.uint16); P = P[use]; at = {'POSITION': acc(P, 5126, 'VEC3', 34962, True)}
        for k, v, ty in (('NORMAL', b.N, 'VEC3'), ('TEXCOORD_0', b.U, 'VEC2'), ('COLOR_0', b.C, 'VEC3')): at[k] = acc(np.array(v, np.float32)[use], 5126, ty, 34962)
        GJ['meshes'].append({'name': name, 'primitives': [{'attributes': at, 'indices': acc(I.reshape(-1), 5123, 'SCALAR', 34963), 'material': 0}]}); GJ['nodes'].append({'name': name, 'mesh': len(GJ['meshes']) - 1}); GJ['scenes'][0]['nodes'].append(len(GJ['nodes']) - 1); e = P.max(0) - P.min(0)
        print(f'{name:16} треугольников {len(I):4} вершин {len(P):4} размер {e[0]:.2f}×{e[2]:.2f}×{P[:, 1].max():.2f} м'); assert len(I) <= (48 if far else 260), name
q = io.BytesIO(); AT.save(q, 'PNG'); GJ['images'].append({'bufferView': view(q.getvalue()), 'mimeType': 'image/png', 'name': 'flowers'}); GJ['buffers'].append({'byteLength': len(B)}); j = json.dumps(GJ).encode(); j += b' ' * (-len(j) % 4); B += b'\0' * (-len(B) % 4)
open(OUT + '/flowers.glb', 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(B)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(B), b'BIN\0') + bytes(B))
