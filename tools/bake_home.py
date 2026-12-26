# Свет внутри белой виллы: небо через окна и лампы с отражениями, по вершинам. python3 bake_home.py <папка работы> [лучей]
# geo.bin + geo.json + tri.bin (сам дом) → bake.bin (4 байта на вершину: лампы r, g, b и небо; корень) + cull.bin (1 — треугольник виден)
import sys, json, time, numpy as np
from multiprocessing import Pool
from PIL import Image
W = sys.argv[1]; NR = int(sys.argv[2]) if len(sys.argv) > 2 else 256
J = json.load(open(W + '/geo.json')); B = open(W + '/geo.bin', 'rb').read(); T0 = time.time()
CUTS = J['plan']['cuts']; NOOCC = {'glass', 'pane', 'glow', 'neon', 'water', 'shade', 'lampglow', 'sheer', 'ph_modern_ceiling_lamp_01_glass', 'ph_modern_ceiling_globe'}
def lin(c): return ((c / 255.0) ** 2.2)
def mean(f): return lin(np.asarray(Image.open(f).convert('RGB').resize((64, 64)), float)).reshape(-1, 3).mean(0)
P, N, A, I, K, base = [], [], [], [], [], 0; PT = []
for p in J['parts']:
    v = np.frombuffer(B, 'f4', p['nv'] * 11, p['v']).reshape(-1, 11); i = np.frombuffer(B, 'u4', p['ni'], p['i']).reshape(-1, 3).astype(np.int64); k = p['k']
    if k in J['mt']: a = np.array([x ** 2.2 for x in J['mt'][k]['mean']])
    else:
        try: a = mean(f"{W}/tex/{k}_d.png")
        except Exception: a = np.array([.3, .3, .3]) if k in ('pic', 'screen') else np.ones(3)
    P.append(v[:, :3]); N.append(v[:, 3:6]); A.append(v[:, 8:11] * a); I.append(i + base); K.append(np.full(len(i), k in NOOCC)); PT.append((k, base, len(v), len(i))); base += len(v)
P, N, A, I, K = map(np.concatenate, (P, N, A, I, K)); P = P.astype('f8'); N = N.astype('f8')
H = np.fromfile(W + '/tri.bin', 'f4').reshape(-1, 3, 4); H = H[H[:, 0, 3] != 4][:, :, :3]
def split(T, bx):  # вырезать коробку из треугольников дома (мелкие дробятся, попавшие внутрь — убираются)
    x0, y0, z0, x1, y1, z1 = bx; lo, hi = np.array([x0, y0, z0]), np.array([x1, y1, z1])
    for _ in range(7):
        near = np.all(T.max(1) > lo, 1) & np.all(T.min(1) < hi, 1); inn = near & np.all((T >= lo) & (T <= hi), (1, 2)); big = near & ~inn; q = T[big]
        if not len(q): T = T[~inn]; break
        e = np.stack([np.linalg.norm(q[:, a] - q[:, (a + 1) % 3], axis=1) for a in range(3)], 1); j = e.argmax(1); r = np.arange(len(q)); a, b, c = q[r, j], q[r, (j + 1) % 3], q[r, (j + 2) % 3]; m = (a + b) / 2
        T = np.concatenate([T[~near], np.stack([a, m, c], 1), np.stack([m, b, c], 1)])
    c = T.mean(1); return T[~np.all((c > lo) & (c < hi), 1)]
for c in CUTS: H = split(H, c)
H = H.astype('f8'); occ = ~K; G = P[I]; SC = np.concatenate([G[occ], H]).astype('f4'); OID = np.concatenate([np.nonzero(occ)[0], np.full(len(H), -1)])
e1, e2 = G[:, 1] - G[:, 0], G[:, 2] - G[:, 0]; GN = np.cross(e1, e2); GN /= np.linalg.norm(GN, axis=1)[:, None] + 1e-12; C = G.mean(1); TA = A[I].mean(1); L = np.array(J['lamps'])
hn = np.cross(H[:, 1] - H[:, 0], H[:, 2] - H[:, 0]); SN = np.concatenate([GN[occ], hn / (np.linalg.norm(hn, axis=1)[:, None] + 1e-12)])
def basis(n): s = np.where(n[:, 2] >= 0, 1., -1.); a = -1 / (s + n[:, 2]); b = n[:, 0] * n[:, 1] * a; return np.stack([1 + s * n[:, 0] ** 2 * a, s * b, -s * n[:, 0]], 1), np.stack([b, s + n[:, 1] ** 2 * a, -n[:, 1]], 1)
def ham(n): i = np.arange(n); r = np.array([int(bin(k)[:1:-1].ljust(12, '0')[:12], 2) / 4096 for k in i]); u = (i + .5) / n; f = 2 * np.pi * r; s = np.sqrt(u); return np.stack([s * np.cos(f), s * np.sin(f), np.sqrt(1 - u)], 1)
SCN = MSH = None
def scene():
    global SCN, MSH
    if SCN is None:
        from embreex import rtcore_scene as rs; from embreex.mesh_construction import TriangleMesh
        SCN = rs.EmbreeScene(); MSH = TriangleMesh(SCN, SC)
    return SCN
def cast(o, d, far=None):
    r = scene().run(o.astype('f4'), d.astype('f4'), None if far is None else far.astype('f4'), output=1); return r['primID'], r['tfar']
def gather(a):  # среднее по полусфере: небо и отражённый свет
    p, n, E, nr = a; D = ham(nr); t, b = basis(n); m = len(p); d = (t[:, None] * D[None, :, :1] + b[:, None] * D[None, :, 1:2] + n[:, None] * D[None, :, 2:]).reshape(-1, 3); h, f = cast(np.repeat(p, nr, 0), d); miss = h < 0; sky = np.where(d[:, 1] > 0, .55 + .45 * d[:, 1], .28); out = np.zeros((len(h), 4)); out[miss, 3] = sky[miss]
    if E is not None: g = OID[h]; ok = (~miss) & (g >= 0); fr = (SN[h] * d).sum(1) < 0; ok &= fr; out[ok] = E[g[ok]]
    o = out.reshape(m, nr, 4).mean(1); return np.concatenate([o, (~miss & (f < .04)).reshape(m, nr).mean(1)[:, None]], 1)
def direct(a):  # лампы напрямую, с мягкой тенью
    p, n = a; R = np.zeros((len(p), 3)); rng = np.array([[0, 0, 0], [.8, 0, .4], [-.5, .3, .7], [-.3, -.3, -.8]])
    for l in L:
        d = l[:3] - p; r2 = (d * d).sum(1); I0 = l[3:6].max(); w = np.nonzero(r2 < I0 / .004)[0]
        if not len(w): continue
        dd = d[w]; r = np.sqrt(r2[w]) + 1e-6; u = dd / r[:, None]; c = (n[w] * u).sum(1); k = np.maximum(c, 0)
        if l[6]: q = np.clip((-(-u[:, 1]) - .55) / .35, 0, 1); k = k * (.06 + .94 * q * q * (3 - 2 * q))
        g = k > 1e-4; w = w[g]
        if not len(w): continue
        k = k[g]; r = r[g]; dd = dd[g]; vis = np.zeros(len(w))
        for s in range(4): e = dd + rng[s] * max(l[7], .02); q = np.linalg.norm(e, axis=1); h, f = cast(p[w], e / q[:, None], np.maximum(q - .05, .001)); vis += (h < 0) | (f > q - .05)
        R[w] += (k * vis / 4 / (r * r + max(l[7], .06) ** 2))[:, None] * l[3:6]
    return R
def par(f, items):
    with Pool(4) as q: return np.concatenate(q.map(f, items, chunksize=1))
def ch(n, s): return [slice(i, min(n, i + s)) for i in range(0, n, s)]
def hid(a):  # спрятан ли треугольник: все лучи упираются в упор
    p, n = a; D = ham(24); t, b = basis(n); d = (t[:, None] * D[None, :, :1] + b[:, None] * D[None, :, 1:2] + n[:, None] * D[None, :, 2:]).reshape(-1, 3); h, f = cast(np.repeat(p, 24, 0), d); m = h >= 0; fr = np.zeros(len(h), bool); fr[m] = (SN[h[m]] * d[m]).sum(1) < 0; see = ~m | (fr & (f > .03)); return see.reshape(-1, 24).sum(1)
def heal(O, bad, T):  # вершины, закрытые вплотную (за рамой, под мебелью), берут свет соседей; большие плоскости чуть сглаживаются
    key = np.concatenate([np.round(P * 400), np.round(N * 8)], 1).astype('i4'); _, w = np.unique(key, axis=0, return_inverse=True); w = w.ravel(); n = w.max() + 1; cnt = np.bincount(w, minlength=n); V = np.stack([np.bincount(w, O[:, c], n) for c in range(4)], 1) / cnt[:, None]; bd = np.bincount(w, bad, n) > cnt * .5
    e = np.unique(np.sort(w[np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]])], 1), axis=0); e = e[e[:, 0] != e[:, 1]]; e = np.concatenate([e, e[:, ::-1]]); ok = ~bd
    for _ in range(12):
        m = ok[e[:, 1]] & ~ok[e[:, 0]]; a, b = e[m].T; c = np.bincount(a, minlength=n); s = np.stack([np.bincount(a, V[b, q], n) for q in range(4)], 1); h = c > 0
        if not h.any(): break
        V[h] = s[h] / c[h][:, None]; ok |= h
    fl = np.zeros(n, bool)
    for k, b, nv, nt in PT:
        if k in ('paint', 'oak', 'marb', 'mark'): fl[w[b:b + nv]] = True
    for _ in range(2): c = np.bincount(e[:, 0], minlength=n); s = np.stack([np.bincount(e[:, 0], V[e[:, 1], q], n) for q in range(4)], 1); m = fl & (c > 2); V[m] = V[m] * .5 + .5 * s[m] / c[m][:, None]
    print('закрытых вершин', int(bd.sum()), 'из', n); return V[w]
if __name__ == '__main__':
    print('треугольников', len(I), 'дом', len(H), 'ламп', len(L), flush=True); see = np.zeros(len(I), int)
    for w in ([1/3, 1/3, 1/3], [.8, .1, .1], [.1, .8, .1], [.1, .1, .8]): q = (G * np.array(w)[None, :, None]).sum(1) + GN * .003; see += par(hid, [(q[s], GN[s]) for s in ch(len(q), 20000)])
    big = np.nonzero((np.linalg.norm(np.cross(e1, e2), axis=1) > .02) & (see <= 1))[0]; rg = np.random.default_rng(1)
    for _ in range(14): w = rg.dirichlet([1, 1, 1], len(big)); q = (G[big] * w[:, :, None]).sum(1) + GN[big] * .003; see[big] += par(hid, [(q[s], GN[big][s]) for s in ch(len(q), 20000)])
    keep = see > 0; le = np.linalg.norm(np.roll(G, 1, 1) - G, axis=2).max(1)   # стены, полы и потолки — целиком: узкая полоска сбоку от проёма иначе даёт щель
    for k, b, nv, nt in PT:
        if k in ('paint', 'oak', 'marb', 'mark'): m = (I[:, 0] >= b) & (I[:, 0] < b + nv); keep |= m & (le > .2)
    for k, b, nv, nt in PT:
        if any(x in k for x in ('leaves', 'orbifolia', 'plant')) or k in ('pane', 'sheer', 'shade'): m = (I[:, 0] >= b) & (I[:, 0] < b + nv); keep[m] = True
    keep.astype('u1').tofile(W + '/cull.bin'); print('видно', keep.sum(), round(time.time() - T0), 'с', flush=True)
    # точки треугольников: прямой свет и два отражения
    q = C + GN * .004; TI = np.nonzero(keep & occ)[0]; E = np.zeros((len(I), 4)); S = [TI[s] for s in ch(len(TI), 9000)]; D0 = par(direct, [(q[s], GN[s]) for s in S]); print('лампы', round(time.time() - T0), 'с', flush=True)
    G0 = par(gather, [(q[s], GN[s], None, 96) for s in S]); base_ = np.concatenate([D0, G0[:, 3:4]], 1); a4 = np.concatenate([TA, TA.mean(1, keepdims=True)], 1); a4 = np.minimum(a4, .82); E[TI] = base_ * a4[TI]
    for _ in range(3): g = par(gather, [(q[s], GN[s], E, 72) for s in S]); E = np.zeros_like(E); g[:, 3] = np.maximum(g[:, 3], 0); E[TI] = (np.concatenate([D0 + g[:, :3], g[:, 3:4]], 1)) * a4[TI]
    print('отражения', round(time.time() - T0), 'с', flush=True)
    # вершины: чуть сдвинуть внутрь своего треугольника, чтобы углы не чернели
    ce = np.zeros_like(P); ct = np.zeros(len(P)); KI = I[keep]
    for j in range(3): np.add.at(ce, KI[:, j], C[keep]); np.add.at(ct, KI[:, j], 1)
    U = np.nonzero(ct)[0]; v = ce[U] / ct[U][:, None] - P[U]; v -= N[U] * (v * N[U]).sum(1)[:, None]; ln = np.linalg.norm(v, axis=1) + 1e-9; pv = P[U] + v / ln[:, None] * np.minimum(ln * .32, .07)[:, None] + N[U] * .005; nv = N[U] / (np.linalg.norm(N[U], axis=1)[:, None] + 1e-9)
    S = ch(len(U), 6000); R = par(direct, [(pv[s], nv[s]) for s in S]); g = par(gather, [(pv[s], nv[s], E, NR) for s in S]); O = np.zeros((len(P), 4)); O[U] = np.concatenate([R + g[:, :3], g[:, 3:4]], 1); bad = np.zeros(len(P), bool); bad[U] = g[:, 4] > .55; O = heal(O, bad, KI); np.save(W + '/bake.npy', O.astype('f4')); mx = 4.0
    print('вершины', len(U), round(time.time() - T0), 'с; средн.', O[U].mean(0).round(3), '99%', np.percentile(O[U], 99, 0).round(2)); q = np.sqrt(np.clip(O / np.array([mx, mx, mx, 1]), 0, 1)); (q * 255 + .5).astype('u1').tofile(W + '/bake.bin')
