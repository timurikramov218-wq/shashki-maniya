# Вывески башен: настоящие логотипы и названия банков и гостиницы → контуры для игры (js/tc/brands.js).
# Запуск: python3 -I tools/tashkent/brands.py <папка с картинками логотипов и шрифтом> . Знаки принадлежат их владельцам.
import sys, re, math
import numpy as np
from PIL import Image, ImageFont, ImageDraw, ImageFilter
D = sys.argv[1] + '/'
# маска 0..1 → контуры с точностью до долей пикселя
def loops(M, t=0.5):
    M = np.pad(M.astype(float), 2); H, W = M.shape; S = {}
    for y, x in zip(*np.where((lambda s: (s > 0) & (s < 4))((M[:-1, :-1] > t).astype(int) + (M[1:, :-1] > t) + (M[:-1, 1:] > t) + (M[1:, 1:] > t)))):
        v = [M[y, x], M[y, x + 1], M[y + 1, x + 1], M[y + 1, x]]; I = [q > t for q in v]; e = [(0, y, x), (1, y, x + 1), (0, y + 1, x), (1, y, x)]
        g = lambda i: {0: lambda: (x + (t - v[0]) / (v[1] - v[0]), y), 1: lambda: (x + 1, y + (t - v[1]) / (v[2] - v[1])), 2: lambda: (x + (t - v[3]) / (v[2] - v[3]), y + 1), 3: lambda: (x, y + (t - v[0]) / (v[3] - v[0]))}[i]()
        out = [i for i in range(4) if I[i] and not I[(i + 1) % 4]]; inn = [i for i in range(4) if not I[i] and I[(i + 1) % 4]]
        for i in out:                                                       # из ребра «внутри→снаружи» в предыдущее «снаружи→внутри»
            j = next(k % 4 for k in (i + 3, i + 2, i + 1) if k % 4 in inn); S[e[j]] = (e[i], g(j))
    R = []
    while S:
        k = next(iter(S)); L = []
        while k in S: k, p = S.pop(k); L.append(p)
        if len(L) > 8: R.append(L)
    return R
def slim(L, tol):
    def run(a, b, o):
        p, q = L[a], L[b % len(L)]; l = math.hypot(q[0] - p[0], q[1] - p[1]) or 1e-9; m, k = tol, -1
        for i in range(a + 1, b):
            v = L[i]; d = math.hypot(v[0] - p[0], v[1] - p[1]) if l < 1e-6 else abs((v[0] - p[0]) * (q[1] - p[1]) - (v[1] - p[1]) * (q[0] - p[0])) / l
            if d > m: m, k = d, i
        if k < 0: o.append(p)
        else: run(a, k, o); run(k, b, o)
    f = max(range(len(L)), key=lambda i: math.hypot(L[i][0] - L[0][0], L[i][1] - L[0][1])); o = []; run(0, f, o); run(f, len(L), o); return o
area = lambda R: sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(R, R[1:] + R[:1])) / 2
def inside(R, p):
    r = False
    for a, b in zip(R, R[1:] + R[:1]):
        if (a[1] > p[1]) != (b[1] > p[1]) and p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]: r = not r
    return r
# маска → фигуры: высота h, левый край x0, низ y0; отдаёт список [контур, дырки…] и правый край
def shapes(M, h, x0=0, y0=0, box=None, blur=0):
    if blur: M = np.asarray(Image.fromarray((np.pad(M, 4) * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(blur))) / 255; box = box and tuple(v + 4 for v in box)
    ys, xs = np.where(M > 0.5); X0, X1, Y0, Y1 = box or (xs.min(), xs.max() + 1, ys.min(), ys.max() + 1); k = h / (Y1 - Y0); tol = 0.35
    L = [[((x - 2 + 0.5 - X0) * k + x0, (Y1 - (y - 2 + 0.5)) * k + y0) for x, y in slim(l, tol)] for l in loops(M)]; L = [l for l in L if abs(area(l)) > 4e-4 * h * h]
    big = max(L, key=lambda l: abs(area(l))); sg = 1 if area(big) > 0 else -1; O = [l if sg > 0 else l[::-1] for l in L if area(l) * sg > 0]; Hs = [l if sg > 0 else l[::-1] for l in L if area(l) * sg < 0]
    return [[o] + [q for q in Hs if inside(o, q[0])] for o in sorted(O, key=lambda o: min(p[0] for p in o))], (X1 - X0) * k + x0
def text(s, font, sp=0.0, px=500):
    f = ImageFont.truetype(D + font, px); W = int(f.getlength(s) + px * (1 + sp * len(s))); im = Image.new('L', (W, px * 2)); g = ImageDraw.Draw(im); x = px // 4
    for i, c in enumerate(s): g.text((x, px * 1.5), c, 255, font=f, anchor='ls'); x += f.getlength(s[i:i + 2]) - f.getlength(s[i + 1:i + 2]) + sp * px
    return np.asarray(im) / 255
rgb = lambda f: np.asarray(Image.open(D + f).convert('RGB')).astype(float)
def near(A, c, bg): c, bg = np.array(c, float), np.array(bg, float); d = c - bg; return np.clip(((A - bg) @ d) / (d @ d), 0, 1) * (np.linalg.norm(A - bg - np.clip(((A - bg) @ d) / (d @ d), 0, 1)[..., None] * d, axis=-1) < 60)
out = {}
def brand(n, G):   # G: [(цвет, фигуры)…]; середина — в нуле
    P = [p for _, S in G for s in S for r in s for p in r]; a, b = min(p[0] for p in P), max(p[0] for p in P); out[n] = [(c, s, (a + b) / 2) for c, S in G for s in S], b - a
# Асакабанк: квадрат из шести частей, под ним название
SQ = [[(0, 1), (0, .31), (.69, 1)], [(.79, 1), (.055, .265), (.2, .265), (.935, 1)], [(1, .96), (.769, .729), (.769, 0), (1, 0)], [(.72, .66), (.325, .265), (.72, .265)], [(0, .224), (0, .05), (.174, .224)], [(.285, .224), (.061, 0), (.72, 0), (.72, .224)]]
T, r = shapes(text('ASAKABANK', 'mont700.woff', .02), .24, 0, -.36); w = r; brand('ASAKA', [(0xe3101c, [[[(x + w / 2 - .5, y) for x, y in q]] for q in SQ]), (0xffffff, T)])
# SQB: кольцо из трёх частей и буквы
A = rgb('q1.jpg'); W = (255, 255, 255); K = [(0xc6cbd3, (198, 203, 211)), (0x0b4a86, (0, 60, 97)), (0xe0262b, (214, 34, 34))]; Ms = [(near(A, c, W) > .5) * near(A, c, W) for _, c in K]
Ms[0] = Ms[0] * (np.abs(A - np.array(K[0][1])).max(-1) < 34); al = np.maximum.reduce(Ms); ys, xs = np.where(al > .5); bx = (xs.min(), xs.max() + 1, ys.min(), ys.max() + 1); E = [(c, shapes(m, 1, 0, 0, bx, 1.6)[0]) for (c, _), m in zip(K, Ms)]
T, r = shapes(text('SQB', 'mont800.woff', .02), .56, 1.16, .2); brand('SQB', E + [(0x1d55c4, T)])
# Алокабанк: знак и название из логотипа банка
AL = [[(0, 1), (0, .6), (.5, .86), (1, .6), (1, 1)], [(0, 0), (1, 0), (1, .47), (.5, .73), (0, .47)]]
T1, r = shapes(np.asarray(Image.open(D + 'al1.png').convert('L')) / 255, .8 * 246 / 198, 1.4, .1 - .8 * 48 / 198); brand('ALOQA', [(0x1a99ff, [[q] for q in AL]), (0xffffff, T1)])
B = Image.open(D + 'bomi.png').convert('LA'); brand('BOMI', [(0x20242a, shapes(np.asarray(B.split()[1]) / 255, 1, blur=2)[0])])
brand('HILTON', [(0xffffff, shapes(1 - np.asarray(Image.open(D + 'h1.jpg').convert('L')) / 255, 1)[0])])
f = lambda v: re.sub(r'^(-?)0\.', r'\1.', f'{v:.3f}').rstrip('0').rstrip('.') if abs(v) >= .0005 else '0'
J = lambda r, m: '[' + ','.join(f(p[0] - m) + ',' + f(p[1]) for p in r) + ']'
s = '// Настоящие логотипы и названия на башнях: контуры собраны tools/tashkent/brands.py. Товарные знаки принадлежат их владельцам.\nconst P = a => { const r = []; for (let i = 0; i < a.length; i += 2) r.push([a[i], a[i + 1]]); return r; }, B = (w, L) => Object.assign(L.map(([c, r, ...hs]) => ({ c, r: P(r), hs: hs.map(P) })), { w });\n// w — ширина при высоте 1\n'
for n, (S, w) in out.items(): s += f'export const {n} = B({f(w)}, [' + ', '.join(f'[0x{c:06x}, ' + ', '.join(J(r, m) for r in q) + ']' for c, q, m in S) + ']);\n'; print(n, round(w, 2), len(S), sum(len(r) for _, q, _ in S for r in q))
open('js/tc/brands.js', 'w').write(s)
