# Знаки ресторанов Mirabad Avenue: картинки логотипов → контуры для игры (js/tc/mlogos.js). Знаки принадлежат их владельцам.
# Запуск: python3 -I tools/tashkent/mlogo.py <папка с картинками>
import sys, os
import numpy as np
from PIL import Image
D = sys.argv[1] + '/'; src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'brands.py')).read(); exec(src[:src.index('out = {}')])
def gray(f, crop=None, up=2):
    im = Image.open(D + f).convert('L'); W, H = im.size
    if crop: im = im.crop(tuple(int(v * (W if i % 2 == 0 else H)) for i, v in enumerate(crop)))
    if up > 1: im = im.resize((im.width * up, im.height * up), Image.LANCZOS)
    return 1 - np.asarray(im) / 255
def norm(M, t0=.12, t1=.88): return np.clip((M - t0) / (t1 - t0), 0, 1)
O = []
def put(n, note, G):   # G: [(цвет, фигуры)…]; высота 1, середина — в нуле
    P = [p for _, S in G for s in S for r in s for p in r]; a, b = min(p[0] for p in P), max(p[0] for p in P); m = (a + b) / 2; f = lambda v: ('%.3f' % v).replace('0.', '.', 1) if abs(v) < 1 else '%.3f' % v
    pts = sum(len(r) for _, S in G for s in S for r in s); O.append('// ' + note + '\nexport const ' + n + ' = B(' + '%.3f' % (b - a) + ', [' + ', '.join('[0x%06x, ' % c + ', '.join('[' + ','.join(f(p[0] - m) + ',' + f(p[1]) for p in r) + ']' for r in s) + ']' for c, S in G for s in S) + ']);'); print(n, 'ширина %.2f' % (b - a), 'точек', pts)
def one(n, note, f, crop=None, c=0xffffff, t=(.12, .88), up=2): M = norm(gray(f, crop, up), *t); S, _ = shapes(M, 1, 0, 0); put(n, note, [(c, S)]); return M
M = norm(gray('sorrento/10.jpg', (0, .33, 1, .585))); M[int(M.shape[0] * .9):, int(M.shape[1] * .42):] = 0; M[:int(M.shape[0] * .1), :int(M.shape[1] * .72)] = np.where(np.arange(int(M.shape[1] * .72)) < 0, 1, M[:int(M.shape[0] * .1), :int(M.shape[1] * .72)]); S, _ = shapes(M, 1); put('SORR', 'Сорренто', [(0xffffff, S)])
one('DEVA', 'Хорошая девочка', 'horosh/10.jpg', (.02, .28, .98, .68), t=(.25, .7), up=1)
one('BENB', 'Benedict: буква в круге', 'benedict/10.jpg', (.2, .08, .8, .58), t=(.05, .45))
one('BENT', 'Benedict: название', 'benedict/10.jpg', (0, .60, 1, .80), t=(.12, .8))
one('LAUR', "L'Aura", 'laura/03.jpg', (0, .20, 1, .64), t=(.12, .88))
one('MICH', 'Michèle: арка и название', 'michele/10.jpg', None, t=(.15, .6), up=3)
one('GLAM', 'Glamour Avenue', 'glamour/10.jpg', (0, .28, 1, .74))
one('PODI', 'Podium', 'podium/10.jpg', (.1, .28, .92, .72))
# ТКХ: на картинке буквы под новогодним украшением — обвожу те же линии пером
im = Image.new('L', (1140, 1000), 0); g = ImageDraw.Draw(im)
def pen(L, w=88):
    g.line(L, fill=255, width=w, joint='curve')
    for x, y in L: g.ellipse([x - w / 2, y - w / 2, x + w / 2, y + w / 2], fill=255)
pen([(50, 60), (330, 60)], 70); pen([(98, 60), (98, 950)]); pen([(262, 275), (262, 950)]); pen([(262, 690), (430, 690), (505, 600), (540, 520), (570, 120), (640, 45), (730, 45)]); pen([(400, 690), (510, 740), (540, 820), (540, 950)])
pen([(705, 262), (800, 330), (858, 430), (858, 740), (800, 850), (705, 950)]); pen([(1090, 262), (960, 330), (890, 430)]); pen([(890, 740), (950, 850), (1080, 950)])
S, _ = shapes(np.asarray(im) / 255, 1); put('TKH', 'Такахули (ТКХ)', [(0x14161a, S)])
open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../js/tc/mlogos.js'), 'w').write('// Знаки ресторанов и магазинов Mirabad Avenue: контуры собраны tools/tashkent/mlogo.py. Товарные знаки принадлежат их владельцам.\nconst P = a => { const r = []; for (let i = 0; i < a.length; i += 2) r.push([a[i], a[i + 1]]); return r; }, B = (w, L) => Object.assign(L.map(([c, r, ...hs]) => ({ c, r: P(r), hs: hs.map(P) })), { w });\n// w — ширина при высоте 1\n' + '\n'.join(O) + '\n')
# проверка глазами
import re
W0, k = 1500, 150; im = Image.new('RGB', (W0, k * 2 * 5 + 40), (40, 44, 50)); g = ImageDraw.Draw(im)
for i, l in enumerate([x for x in O]):
    s = l.split('B(', 1)[1]; w = float(s.split(',')[0]); x0, y1 = 375 + 750 * (i % 2), 40 + (i // 2) * 2 * k + 200; K = min(200, 700 / w)
    for m in re.finditer(r'\[0x([0-9a-f]{6}), ((?:\[[^\]]*\](?:, )?)+)\]', s):
        R = [list(map(float, q.split(','))) for q in re.findall(r'\[([^\]]*)\]', m[2])]
        for j, r in enumerate(R): g.polygon([(x0 + r[t] * K, y1 - r[t + 1] * K) for t in range(0, len(r), 2)], fill=(245, 240, 225) if j == 0 else (40, 44, 50))
im.save(D + '_logos.png')
