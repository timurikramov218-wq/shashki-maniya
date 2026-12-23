# python3 heads.py <папка veg> — головки цветов восьмым рядом в лист вырезанных листьев (w/leaf_*.png, leaves.json)
import sys, json
from PIL import Image
V = sys.argv[1]; J = json.load(open(V + '/w/leaves.json')); g, C = J['g'], 512
PICK = [int(a) for a in sys.argv[2].split(',')]; NAMES = sys.argv[3].split(',')
I = {k: Image.open(f'{V}/w/leaf_{k}.png') for k in ('rgb', 'a', 'n')}
for k, m in I.items():
    s = Image.new(m.mode, (g * C, 8 * C), (128, 128, 255) if k == 'n' else 0); s.paste(m.crop((0, 0, g * C, 7 * C)), (0, 0)); I[k] = s
for n in list(J['sets']): 
    if n.startswith('f_'): del J['sets'][n]
lin = lambda v: v / 12.92 if v < .04045 else ((v + .055) / 1.055) ** 2.4
for i, (h, n) in enumerate(zip(PICK, NAMES)):
    c = Image.frombytes('RGBA', (C, C), open(f'{V}/heads/h{h}_c.rgba', 'rb').read()); q = Image.frombytes('RGBA', (C, C), open(f'{V}/heads/h{h}_n.rgba', 'rb').read()); a = c.getchannel('A')
    s = c.convert('RGB').resize((1, 1), Image.BOX); px = list(zip(c.convert('RGB').resize((64, 64)).getdata(), a.resize((64, 64)).getdata())); px = [p for p, w in px if w > 200]; m = [sum(lin(p[k] / 255) for p in px) / len(px) for k in range(3)]
    # под прозрачностью — цвет лепестков, чтобы не было тёмной каймы
    base = Image.new('RGB', (C, C), tuple(int(sum(p[k] for p in px) / len(px)) for k in range(3))); base.paste(c.convert('RGB'), (0, 0), a); nb = Image.new('RGB', (C, C), (128, 128, 255)); nb.paste(q.convert('RGB'), (0, 0), a)
    I['rgb'].paste(base, (i * C, 7 * C)); I['a'].paste(a if I['a'].mode == 'L' else a.convert(I['a'].mode), (i * C, 7 * C)); I['n'].paste(nb, (i * C, 7 * C)); J['sets'].setdefault('f_' + n, []).append({'i': 7 * g + i, 'bx': .5, 'by': 1, 'w': 1, 'h': 1, 'm': [round(v, 4) for v in m]})
J['rows'] = 8
for k, m in I.items(): m.save(f'{V}/w/leaf_{k}.png')
json.dump(J, open(V + '/w/leaves.json', 'w')); print({k: len(v) for k, v in J['sets'].items()})
