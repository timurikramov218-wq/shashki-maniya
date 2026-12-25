# Слои живого асфальта (js/roadtex.js): python3 -I tools/roadtex.py ПАПКА_С_ИСХОДНИКАМИ textures
# Исходники CC0: ambientCG Asphalt031, AsphaltDamageSet001/002, ManholeCover001/009/010, Grate002; Poly Haven aerial_asphalt_01
import sys, glob, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
src, out = sys.argv[1], sys.argv[2]; N = 1024
op = lambda p: Image.open(glob.glob(f'{src}/{p}')[0])
def blur(a, r):   # размытие с заворотом краёв — плитка остаётся бесшовной
    n = a.shape[0]; f = np.fft.fftfreq(n)[:, None] ** 2 + np.fft.fftfreq(a.shape[1])[None] ** 2
    return np.real(np.fft.ifft2(np.fft.fft2(a) * np.exp(-2 * (math.pi * r) ** 2 * f)))
gray = lambda im, n: np.asarray(im.convert('L').resize((n, n), Image.LANCZOS), dtype=float)
save = lambda a, n, **k: Image.fromarray(np.clip(a, 0, 255).astype('uint8')).save(f'{out}/{n}.webp', method=6, **k)
# 1. зерно: щебень и битум, средняя яркость ровно 128
g = gray(op('Asphalt031*/*Color.jpg'), N); g -= blur(g, 60); save(128 + g / g.std() * 33, 'road_g', quality=78)
# 2. большой снимок сверху (30 м): следы шин, трещины, пятна
a = gray(op('ph/aerial_asphalt_01_d.jpg'), N); a -= blur(a, 150); save(128 + a / a.std() * 30, 'road_a', quality=80)
# 3. рисунок в осях дороги, 16 × 16 м (x — вдоль): R — тонкие трещины, G — трещины, залитые битумом, B — следы торможения
random.seed(77); K = 2; S = N * K; L = [Image.new('L', (S, S), 0) for _ in range(3)]; D = [ImageDraw.Draw(i) for i in L]
def line(d, pts, w, v):
    for ox in (-S, 0, S):
        for oy in (-S, 0, S):
            q = [(x + ox, y + oy) for x, y in pts]
            for i in range(len(q) - 1): d.line([q[i], q[i + 1]], fill=v, width=max(1, round(w * random.uniform(0.6, 1.4))))
def walk(x, y, ang, n, step, wob, pull=0.12):
    P = [(x, y)]; b = ang
    for _ in range(n): b += random.gauss(0, wob) - (b - ang) * pull; x += math.cos(b) * step; y += math.sin(b) * step; P.append((x, y))
    return P
R = lambda: random.random() * S
for i in range(15):   # продольные и поперечные, с ветками
    al = random.choice([0, 0, math.pi, math.pi / 2, random.uniform(0, 6.28)]); P = walk(R(), R(), al, random.randint(40, 150), 9, 0.36, 0.2); line(D[0], P, 3, 235)
    for _ in range(random.randint(2, 6)): p = random.choice(P); line(D[0], walk(*p, al + random.choice([-1, 1]) * random.uniform(0.5, 1.3), random.randint(8, 34), 8, 0.4, 0.2), 2, 190)
net = np.zeros((N, N)); yy, xx = np.mgrid[0:N, 0:N].astype(float)
for i in range(6):    # «сетка» — крокодиловая кожа: границы ячеек, к краям пятна пропадает
    cx, cy, r = random.random() * N, random.random() * N, random.uniform(50, 95); dx = (xx - cx + N / 2) % N - N / 2 + 3 * np.sin(yy * 0.19 + i) + 2 * np.sin(yy * 0.43); dy = (yy - cy + N / 2) % N - N / 2 + 3 * np.sin(xx * 0.17 + i) + 2 * np.sin(xx * 0.4)
    m = (np.abs(dx) < r * 1.5) & (np.abs(dy) < r); px, py = dx[m], dy[m]; P = np.array([(random.uniform(-1.6, 1.6) * r, random.uniform(-1.1, 1.1) * r) for _ in range(int(r * r / 55))])
    d = np.sort((px[:, None] - P[:, 0]) ** 2 + (py[:, None] - P[:, 1]) ** 2, axis=1)[:, :2] ** 0.5; e = d[:, 1] - d[:, 0]; k = np.clip(1.25 - np.hypot(px / 1.5, py) / r * 1.25, 0, 1); net[m] = np.maximum(net[m], np.clip(1.9 - e, 0, 1) * np.clip(k * 2.5, 0, 1) * 190)
for i in range(7):    # битумные швы: ровная рука рабочего, лента 5–8 см
    al = random.choice([0, 0, math.pi / 2, random.uniform(0, 6.28)]); line(D[1], walk(R(), R(), al, random.randint(60, 210), 7, 0.16, 0.16), random.uniform(5, 7), 245)
for i in range(8):    # торможение: пара полос, нарастает и обрывается
    y, x, n, v = R(), R(), random.randint(50, 130), random.uniform(70, 170); dr = random.uniform(-0.03, 0.03)
    for o in (0, random.uniform(178, 200)):
        for k in range(n):
            t = k / n; w = 22; line(D[2], [(x + k * 9, y + o + k * 9 * dr), (x + k * 9 + 11, y + o + (k + 1) * 9 * dr)], w * 0.8, int(v * min(1, t * 2.2) * (1 if t < 0.94 else 0.5)))
L = [np.asarray(i.resize((N, N), Image.LANCZOS), dtype=float) for i in L]
L[0] = np.maximum(L[0], net); L[2] = blur(L[2], 1.6) * np.clip(1 + (g / g.std()) * 0.35, 0, 1.6)   # резина ложится на вершины щебня
save(np.stack([L[0], blur(L[1], 0.6), L[2]], -1), 'road_c', lossless=True)
# 4. предметы 256 × 256: люк, люк, люк с бетоном, решётка | четыре выбоины | две полосы облупившегося верха (1024 × 256)
A = Image.new('RGBA', (N, N), (60, 60, 60, 0))
def put(name, box, at, size, sat, gain, circ=None, pad=6):
    c = op(name + '*/*Color.jpg').convert('RGB'); w = c.size[0]; o = glob.glob(f'{src}/{name}*/*Opacity.jpg'); m = Image.open(o[0]).convert('L') if o else Image.new('L', c.size, 255)
    if circ: m = Image.new('L', c.size, 0); ImageDraw.Draw(m).ellipse([w * (circ[0] - circ[2]), w * (circ[1] - circ[2]), w * (circ[0] + circ[2]), w * (circ[1] + circ[2])], fill=255)
    b = [int(v * w) for v in box]; W, H = size[0] - pad * 2, size[1] - pad * 2; c = np.asarray(c.crop(b).resize((W, H), Image.LANCZOS), dtype=float); m = m.crop(b).resize((W, H), Image.LANCZOS).filter(ImageFilter.GaussianBlur(0.7))
    l = c.mean(-1, keepdims=True); c = np.clip((l + (c - l) * sat) * gain, 0, 255).astype('uint8'); q = Image.fromarray(c).convert('RGBA'); q.putalpha(m)
    bg = Image.new('RGBA', size, tuple(int(v) for v in c.reshape(-1, 3).mean(0)) + (0,)); bg.paste(q, (pad, pad)); A.paste(bg, at)
Q = (256, 256)
put('ManholeCover001', (0.02, 0.015, 0.99, 0.985), (0, 0), Q, 0.6, 0.8); put('ManholeCover009', (0.055, 0.045, 0.925, 0.915), (256, 0), Q, 0.45, 0.62, (0.49, 0.48, 0.432)); put('ManholeCover010', (0.16, 0.115, 0.875, 0.83), (512, 0), Q, 0.4, 0.72, (0.517, 0.472, 0.355)); put('Grate002', (0.03, 0.18, 0.97, 0.82), (768, 0), Q, 0.4, 0.8)
for i, b in enumerate([(0.05, 0.05, 0.46, 0.46), (0.53, 0.0, 0.97, 0.44), (0.04, 0.52, 0.5, 0.98), (0.57, 0.59, 0.93, 0.95)]): put('AsphaltDamageSet002', b, (i * 256, 256), Q, 0.25, 0.8)
put('AsphaltDamageSet001', (0, 0, 1, 0.255), (0, 512), (1024, 256), 0.5, 0.78); put('AsphaltDamageSet001', (0, 0.51, 1, 0.71), (0, 768), (1024, 256), 0.5, 0.78)
A.save(f'{out}/road_k.webp', quality=82, method=6, alpha_quality=80, exact=True)
