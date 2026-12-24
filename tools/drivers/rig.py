# Водители: сажаем людей за руль. Сканы Dennis (1-3D.com, CC BY 4.0) и Navy Minimalist Gentleman (restore50, CC BY 4.0) сняты стоя, руки срослись с пиджаком,
# скелета нет. Поэтому голова и пиджак берутся со скана, а рукава, кисти и ноги — от человека со скелетом (Microsoft Rocketbox, MIT), перекрашенные под скан.
# Третий водитель — Business_Male_02 из Rocketbox целиком.   python3 -I rig.py <папка: dennis.glb navy.glb bm02.json bm03.json> <текстуры Rocketbox> <куда>
import sys, json, struct, io, os
D, TX, OUT = sys.argv[1:4]; sys.path.insert(0, os.environ.get('PYLIB') or D + '/../pylib')
import numpy as np
from PIL import Image, ImageFilter, ImageDraw
v3 = lambda *a: np.array(a, float); nz = lambda v: v / (np.linalg.norm(v) + 1e-12)
def rot(ax, a): ax = nz(ax); K = np.array([[0, -ax[2], ax[1]], [ax[2], 0, -ax[0]], [-ax[1], ax[0], 0]]); return np.eye(3) + np.sin(a) * K + (1 - np.cos(a)) * K @ K
def between(a, b): a, b = nz(a), nz(b); c = np.cross(a, b); s = np.linalg.norm(c); return np.eye(3) if s < 1e-8 else rot(c, np.arctan2(s, a @ b))
# ---------- руль в «обычной» посадке: центр, наклон, радиус обода; глаза — над и позади руля ----------
TILT, RIM = 0.34, 0.168; WX, WU, WN = v3(1, 0, 0), v3(0, np.cos(TILT), np.sin(TILT)), v3(0, np.sin(TILT), -np.cos(TILT))
PHI, BETA, TH, ALONG, LIFT = 1.08, 0.58, 0.12, 0.066, 0.026; CUFF = 0.012; THUMB = (('', (0.8, 0.1, -0.6)), ('1', (0.95, -0.1, -0.2)), ('2', (1, -0.15, 0.05)))
def base(f):   # человек Rocketbox: посадка, согнутые пальцы, руки на руле
    o = json.load(open(f)); m = o['mesh'][0]; N = [b['n'].replace('Bip01_', '') for b in o['bones']]; ix = {n: i for i, n in enumerate(N)}; mt = lambda a: np.array(a).reshape(-1, 4, 4).transpose(0, 2, 1)
    W0 = mt([b['w'] for b in o['bones']]); IB = mt([b['ib'] for b in o['bones']]); par = [b['p'] for b in o['bones']]; J0 = W0[:, :3, 3] / 100
    p = np.c_[np.array(m['p']).reshape(-1, 3), np.ones(len(m['p']) // 3)] @ mt([m['bind']])[0].T; n = np.array(m['n']).reshape(-1, 3) @ mt([m['bind']])[0][:3, :3].T; j = np.array(m['j']).reshape(-1, 4); w = np.array(m['w']).reshape(-1, 4); M = W0 @ IB
    P = np.einsum('ni,nijk,nk->nj', w, M[j], p)[:, :3] / 100; Nn = np.einsum('ni,nijk,nk->nj', w, M[j][:, :, :3, :3], n); Nn /= np.linalg.norm(Nn, axis=1, keepdims=True) + 1e-9
    mat = np.zeros(len(P), int)
    for g in m['groups']: mat[g['start']:g['start'] + g['count']] = g['materialIndex']
    PA = {'Spine': 'Pelvis', 'Spine1': 'Spine', 'Spine2': 'Spine1', 'Neck': 'Spine2', 'Head': 'Neck'}
    for s in 'LR': PA.update({s + '_Clavicle': 'Neck', s + '_UpperArm': s + '_Clavicle', s + '_Forearm': s + '_UpperArm', s + '_Hand': s + '_Forearm', s + '_Thigh': 'Pelvis', s + '_Calf': s + '_Thigh', s + '_Foot': s + '_Calf', s + '_Toe0': s + '_Foot'}); PA.update({f'{s}_Finger{k}{t}': (s + '_Hand' if t == '' else f'{s}_Finger{k}' + ('' if t == '1' else '1')) for k in range(5) for t in ('', '1', '2')})
    for h in 'LR':   # манжета и рукав не мнутся в запястье: всё, что до сустава кисти, держится предплечья
        e, c = J0[ix[h + '_Forearm']], J0[ix[h + '_Hand']]; t = (P - c) @ nz(c - e); k = (j == ix[h + '_Hand']) & (t < CUFF)[:, None]; j = np.where(k, ix[h + '_Forearm'], j)
    R = {}; T = {}   # мировой поворот кости и новое место сустава
    def go(b): 
        if b in T: return
        q = PA.get(b)
        if q is None: T[b] = J0[ix[b]] if b == 'Pelvis' else J0[ix.get('Head')]; R.setdefault(b, np.eye(3)); return
        go(q); T[b] = T[q] + R[q] @ (J0[ix[b]] - J0[ix[q]]); R.setdefault(b, R[q])
    # ноги: бёдра вперёд, голени вниз-вперёд
    for s, k in (('L', 1), ('R', -1)):
        R[s + '_Thigh'] = rot(v3(0, 1, 0), k * 0.12) @ rot(v3(1, 0, 0), -1.62); R[s + '_Calf'] = rot(v3(0, 1, 0), k * 0.06) @ rot(v3(1, 0, 0), -0.72); R[s + '_Foot'] = R[s + '_Toe0'] = rot(v3(1, 0, 0), -0.5)
    eye = J0[ix['LEye']] * v3(0, 1, 1); C = eye + v3(0, -0.29, 0.42)   # руль относительно глаз
    for s, k in (('L', 1), ('R', -1)):
        R[s + '_Clavicle'] = rot(v3(0, 1, 0), -k * 0.16); go(s + '_UpperArm'); S = T[s + '_UpperArm']; q = lambda n: J0[ix[s + '_' + n]]; a, b = np.linalg.norm(q('Forearm') - q('UpperArm')), np.linalg.norm(q('Hand') - q('Forearm'))
        # кисть: d — к пальцам, l — от мизинца к указательному, m — из ладони наружу
        d0 = nz(q('Finger2') - q('Hand')); l0 = q('Finger1') - q('Finger4'); l0 = nz(l0 - d0 * (l0 @ d0)); m0 = np.cross(d0, l0); tip = q('Finger22') - q('Finger2'); m0 = m0 * np.sign((tip - d0 * (tip @ d0)) @ m0)
        # ладонь лежит на ободе снаружи и чуть со стороны водителя (PHI — угол по сечению обода), пальцы уходят за него: водитель видит тыльную сторону
        rad = WX * k * np.cos(TH) + WU * np.sin(TH); tan = -WX * k * np.sin(TH) + WU * np.cos(TH); G = C + rad * RIM; near = WN
        m1 = -(near * np.cos(PHI) + rad * np.sin(PHI)); e1 = rad * np.cos(PHI) - near * np.sin(PHI); d1 = nz(e1 * np.cos(BETA) + tan * np.sin(BETA)); l1 = nz(tan * np.cos(BETA) - e1 * np.sin(BETA))
        if m1 @ rad > 0: raise SystemExit('ладонь наружу')
        H = np.c_[d1, l1, m1] @ np.c_[d0, l0, m0].T; hand = G - d1 * ALONG - m1 * LIFT; v = hand - S; L = min(np.linalg.norm(v), a + b - 0.004); u = nz(v); ca = (a * a + L * L - b * b) / (2 * a * L); pole = v3(k * 0.62, -1, -0.1); pole = nz(pole - u * (pole @ u)); E = S + u * a * ca + pole * a * np.sqrt(max(0, 1 - ca * ca))
        ua = between(q('Forearm') - q('UpperArm'), E - S); fa = between(ua @ (q('Hand') - q('Forearm')), hand - E) @ ua; ax = nz(hand - E); Q = H @ fa.T; tw = 2 * np.arctan2((v3(Q[2, 1] - Q[1, 2], Q[0, 2] - Q[2, 0], Q[1, 0] - Q[0, 1]) / 2) @ ax, 1 + np.trace(Q)) if np.trace(Q) > -0.9 else np.pi; tw = np.arctan2(np.sin(tw), np.cos(tw)); print(s, 'вынос руки %.2f из %.2f' % (np.linalg.norm(v), a + b), 'скрутка кисти %.0f°' % np.degrees(tw), 'излом %.0f°' % np.degrees(np.arccos(ax @ d1)))
        R[s + '_UpperArm'] = rot(nz(E - S), tw * 0.22) @ ua; R[s + '_Forearm'] = rot(ax, tw * 0.62) @ fa; R[s + '_Hand'] = H; T[s + '_Forearm'] = E; T[s + '_Hand'] = hand
        off = lambda x: np.hypot(np.hypot((x - C) @ WX, (x - C) @ WU) - RIM, (x - C) @ WN)   # до середины обода
        ax = np.cross(d1, m1); n0 = lambda f, t: f'{s}_Finger{f}{t}'
        def wrap(f, seg, D0, gap, A, g0, mx):   # фаланга за фалангой: сгибаем, пока не ляжет на обод
            pt = T[s + '_Hand'] + H @ (J0[ix[n0(f, '')]] - q('Hand')); g = g0
            for t, nx in seg:
                L = np.linalg.norm(J0[ix[n0(f, nx)]] - J0[ix[n0(f, t)]]) if nx else 0.022; u = np.linspace(0.35, 1, 6)[:, None]; best = g
                for x in np.arange(g, g + mx, 0.02):
                    if min(off(y) for y in pt + u * L * (rot(A, x) @ D0)) < gap: break
                    best = x
                g = best; R[n0(f, t)] = rot(A, g) @ H; pt = pt + L * (rot(A, g) @ D0)
            return pt
        for f in range(1, 5): wrap(f, (('', '1'), ('1', '2'), ('2', '')), nz(H @ (q(f'Finger{f}1') - q(f'Finger{f}'))), 0.0175 + (0.0085 if f < 4 else 0.0075), ax, -0.25, 1.75)
        # большой палец лежит вдоль обода со стороны водителя
        for t, c3 in THUMB: R[n0(0, t)] = between(H @ nz(q('Finger02') - q('Finger0')), nz(tan * c3[0] + near * c3[1] + rad * c3[2])) @ H
    for n in N: 
        if n in PA or n == 'Pelvis': go(n)
    for i, n in enumerate(N): 
        if n not in T: T[n] = T['Head'] + R['Head'] @ (J0[i] - J0[ix['Head']]); R[n] = R['Head']
    RR = np.array([R[n] for n in N]); TT = np.array([T[n] for n in N]); q = np.einsum('ni,nijk,nik->nj', w, RR[j], P[:, None] - J0[j]) + np.einsum('ni,nij->nj', w, TT[j]); nn = np.einsum('ni,nijk,nk->nj', w, RR[j], Nn); nn /= np.linalg.norm(nn, axis=1, keepdims=True) + 1e-9
    # кости игры: 0 таз, 1 корпус, 2 голова, 3–5 левая рука, 6–8 правая, 9–10 левая нога, 11–12 правая
    def gb(n):
        if n == 'Pelvis': return [(0, 1)]
        for s, b in (('L', 9), ('R', 11)):
            if n == s + '_Thigh': return [(b, 1)]
            if n in (s + '_Calf', s + '_Foot', s + '_Toe0'): return [(b + 1, 1)]
        if n == 'Spine': return [(0, 0.6), (1, 0.4)]
        if n in ('Spine1', 'Spine2') or 'Clavicle' in n: return [(1, 1)]
        if n == 'Neck': return [(1, 0.45), (2, 0.55)]
        for s, b in (('L', 3), ('R', 6)):
            if n == s + '_UpperArm': return [(b, 1)]
            if n == s + '_Forearm': return [(b + 1, 1)]
            if n == s + '_Hand' or n.startswith(s + '_Finger'): return [(b + 2, 1)]
        return [(2, 1)]
    WW = np.zeros((len(P), 13)); GB = [gb(n) for n in N]
    for c in range(4):
        for i, l in enumerate(GB):
            k = j[:, c] == i
            for g, f in l: WW[k, g] += w[k, c] * f
    JT = [T['Pelvis'], T['Spine'], T['Neck'], T['L_UpperArm'], T['L_Forearm'], T['L_Hand'], T['R_UpperArm'], T['R_Forearm'], T['R_Hand'], T['L_Thigh'], T['L_Calf'], T['R_Thigh'], T['R_Calf']]
    uv = np.array(m['uv']).reshape(-1, 2); uv = np.c_[uv[:, 0], 1 - uv[:, 1]]; return dict(foot=[T['L_Foot'].tolist(), T['R_Foot'].tolist()], P=q, N=nn, uv=uv, mat=mat, N0=Nn, W=WW, J=JT, eye=eye, C=C, P0=P, arm=np.array([['Arm' in n or 'Forearm' in n or 'Hand' in n or 'Finger' in n for n in N]])[0][j[np.arange(len(j)), w.argmax(1)]])
# ---------- скан ----------
def scan(f):
    b = open(f, 'rb').read(); L = struct.unpack('<I', b[12:16])[0]; J = json.loads(b[20:20 + L]); B = b[28 + L:]; out = []
    def acc(i): r = raw(i); return r / {5121: 255., 5123: 65535.}[J['accessors'][i]['componentType']] if J['accessors'][i].get('normalized') else r
    def raw(i): a = J['accessors'][i]; v = J['bufferViews'][a['bufferView']]; n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]; t = {5126: '<f4', 5125: '<u4', 5123: '<u2'}[a['componentType']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); s = v.get('byteStride'); z = np.dtype(t).itemsize * n; return np.frombuffer(B, t, a['count'] * n, o).reshape(-1, n) if not s or s == z else np.array([np.frombuffer(B, t, n, o + s * k) for k in range(a['count'])])
    def walk(i, M):
        n = J['nodes'][i]; m = np.array(n['matrix']).reshape(4, 4).T if 'matrix' in n else np.eye(4)
        if 'matrix' not in n:
            if 'rotation' in n: x, y, z, w = n['rotation']; m[:3, :3] = [[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]
            if 'scale' in n: m[:3, :3] = m[:3, :3] * np.array(n['scale'])
            if 'translation' in n: m[:3, 3] = n['translation']
        M = M @ m
        if 'mesh' in n:
            for p in J['meshes'][n['mesh']]['primitives']:
                P = acc(p['attributes']['POSITION']) @ M[:3, :3].T + M[:3, 3]; N = acc(p['attributes']['NORMAL']) @ np.linalg.inv(M[:3, :3]); N = N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-9); uv = acc(p['attributes']['TEXCOORD_0']).astype(float); mt = J['materials'][p['material']]; t = mt['pbrMetallicRoughness']['baseColorTexture']; tr = t.get('extensions', {}).get('KHR_texture_transform')
                if tr: s = tr.get('scale', [1, 1]); o = tr.get('offset', [0, 0]); uv = uv * s + o; print('текстура сдвинута', tr)
                im = J['images'][J['textures'][t['index']]['source']]; v = J['bufferViews'][im['bufferView']]; o = v.get('byteOffset', 0); I = Image.open(io.BytesIO(B[o:o + v['byteLength']])).convert('RGB'); out.append(dict(P=P, N=N, uv=uv % 1.0000001, I=acc(p['indices']).reshape(-1, 3).astype(int), im=I)); print(f[-10:], len(P), I.size, mt.get('name'))
        for c in n.get('children', []): walk(c, M)
    for r in J['scenes'][J.get('scene', 0)]['nodes']: walk(r, np.eye(4))
    lo = min(o['P'][:, 1].min() for o in out); hi = max(o['P'][:, 1].max() for o in out); k = 1.81 / (hi - lo); A = np.concatenate([o['P'] for o in out]); cx, cz = [(A[:, q].min() + A[:, q].max()) / 2 for q in (0, 2)]
    for o in out: o['P'] = (o['P'] - [cx, lo, cz]) * k
    return out
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def sample(o, k): im = np.asarray(o['im'], float); h, w = im.shape[:2]; return im[np.clip((o['uv'][k, 1] * h).astype(int), 0, h - 1), np.clip((o['uv'][k, 0] * w).astype(int), 0, w - 1)]
def keep_tex(o, size, cl=None):   # на картинке остаётся только то, что видно; светлые точки по швам чёрного пиджака закрашиваются
    im = o['im'].resize((size, size), Image.LANCZOS); M = Image.new('L', (size, size)); d = ImageDraw.Draw(M)
    for t in o['uv'][o['I']] * size: d.polygon([tuple(x) for x in t], fill=255)
    M = np.asarray(M.filter(ImageFilter.MaxFilter(3))) > 0; a = np.asarray(im).astype(float)
    if cl is not None:
        c = o['P'][o['I']].mean(1); f = o['I'][(c[:, 1] < 1.47) & ((np.abs(c[:, 0]) > 0.075) | (c[:, 2] < -0.02))]; Z = Image.new('L', (size, size)); d = ImageDraw.Draw(Z)
        for t in o['uv'][f] * size: d.polygon([tuple(x) for x in t], fill=255)
        Z = (np.asarray(Z.filter(ImageFilter.MaxFilter(7))) > 0) & (a.sum(2) > cl.sum() + 45); a[Z] = cl
    # пустоты — цветом ближайших кусочков, чтобы вдали швы не белели
    L = [(a * M[..., None], M.astype(float))]
    while L[-1][1].shape[0] > 2: q, w = L[-1]; L.append((q[::2, ::2] + q[1::2, ::2] + q[::2, 1::2] + q[1::2, 1::2], w[::2, ::2] + w[1::2, ::2] + w[::2, 1::2] + w[1::2, 1::2])); L[-1] = (L[-1][0] / np.maximum(1, L[-1][1])[..., None], np.minimum(1, L[-1][1])) if L[-1][1].shape[0] % 2 == 0 else L[-1]
    u = L[-1][0] / np.maximum(1e-6, L[-1][1])[..., None]
    for q, w in L[-2::-1]: u = np.repeat(np.repeat(u, 2, 0), 2, 1); u = q + u * (1 - w[..., None])
    return Image.fromarray(np.clip(u, 0, 255).astype('uint8'))
def write(name, parts, B): json.dump(dict(parts=[dict(p=np.round(q['P'], 5).ravel().tolist(), n=np.round(q['N'], 4).ravel().tolist(), uv=np.round(q['uv'], 6).ravel().tolist(), w=np.round(q['W'], 4).ravel().tolist(), i=q['I'].ravel().tolist(), tex=q['tex'], alpha=q.get('alpha', 0), t=q.get('t', 0)) for q in parts], joints=[list(map(float, x)) for x in B['J']], eye=B['eye'].tolist(), wheel=B['C'].tolist(), foot=B['foot'], tilt=TILT, rim=RIM), open(f'{OUT}/{name}.json', 'w')); print(name, [len(q['I']) for q in parts])
def weld(B, k): t = np.where(k)[0]; I = (t[:, None] * 3 + np.arange(3)); return dict(P=B['P'], N=B['N'], uv=B['uv'], W=B['W'], I=I)
SEW = {}
def sew(P, N, used, B):   # края скана ложатся на пиджак тела: сбоку у проймы и снизу у пояса
    from scipy.spatial import cKDTree
    if 'k' not in B:
        T = np.arange(len(B['P'])).reshape(-1, 3); T = T[(B['mat'][T[:, 0]] == 0) & (np.abs(B['P0'][T][..., 0]) < 0.24).all(1) & (B['P0'][T][..., 1] > 0.9).all(1) & (B['P0'][T][..., 1] < 1.56).all(1)]; g = np.random.default_rng(1); A = np.linalg.norm(np.cross(B['P0'][T[:, 1]] - B['P0'][T[:, 0]], B['P0'][T[:, 2]] - B['P0'][T[:, 0]]), axis=1); q = T[g.choice(len(T), 90000, p=A / A.sum())]; b = g.dirichlet([1, 1, 1], len(q)); mix = lambda X: np.einsum('ij,ijk->ik', b, X[q]); B['k'] = [(cKDTree(mix(B['P0'])[m]), mix(B['P'])[m], mix(B['W'])[m], mix(B['N'])[m]) for m in [mix(B['N0'])[:, 2] < 0, mix(B['N0'])[:, 2] >= 0]]
    p = P[used]; x = np.abs(p[:, 0]); t = np.maximum(smooth(0.1, 0.165, x) * smooth(1.6, 1.5, p[:, 1]), np.where(N[used][:, 2] < 0, smooth(1.24, 1.08, p[:, 1]), smooth(1.12, 1.03, p[:, 1]))); W = np.zeros((len(p), 13)); Q = p.copy()
    for s, (K, S1, SW, SN) in enumerate(B['k']):
        m = np.where((N[used][:, 2] >= 0) == bool(s))[0]; d, i = K.query(p[m], 8); w = 1 / (d + 0.004) ** 2; w = (w / w.sum(1, keepdims=True))[..., None]; Q[m] = (S1[i] * w).sum(1) + (SN[i] * w).sum(1) * (0.004 - 0.012 * smooth(0.15, 0.178, x[m]))[:, None]; W[m] = (SW[i] * w).sum(1)
    P[used] = p * (1 - t[:, None]) + Q * t[:, None]; SEW['t'] = t[:, None]; SEW['W'] = W
CFG = dict(dennis=dict(yaw=0, head=8, dx=0, dz=0, shirt=1), navy=dict(yaw=None, head=0, dx=0, dz=0))
def man(name, B, body):
    c = CFG[name]; O = scan(f'{D}/{name}.glb'); A = np.concatenate([o['P'] for o in O]); k = np.abs(A[:, 1] - 1.42) < 0.012; q = A[k][:, [0, 2]]; q = q - q.mean(0); u = np.linalg.eigh(q.T @ q)[1][:, 1]; u = u * np.sign(u[0]); yaw = np.arctan2(u[1], u[0]); print(name, 'плечи повёрнуты на %.0f°' % np.degrees(yaw)); Y = rot(v3(0, 1, 0), yaw)
    for o in O: o['P'] = o['P'] @ Y.T; o['N'] = o['N'] @ Y.T
    A = np.concatenate([o['P'] for o in O]); s = A[np.abs(A[:, 1] - 1.36) < 0.012]; b = B['P0'][(np.abs(B['P0'][:, 1] - 1.36) < 0.03) & (np.abs(B['P0'][:, 0]) < 0.17)]; off = v3(-(s[:, 0].min() + s[:, 0].max()) / 2, 0, (b[:, 2].min() + b[:, 2].max()) / 2 - (s[:, 2].min() + s[:, 2].max()) / 2); print('сдвиг', off, 'глубина скана %.2f, тела %.2f' % (np.ptp(s[:, 2]), np.ptp(b[:, 2])))
    face = []; parts = []; nk = B['J'][2]
    for o in O: o['P'] = o['P'] + off
    # цвета: ткань пиджака и кожа
    P = np.concatenate([o['P'] for o in O]); C = np.concatenate([sample(o, np.arange(len(o['P']))) for o in O]); cl = np.median(C[(P[:, 1] > 1.2) & (P[:, 1] < 1.42) & (P[:, 2] < off[2] - 0.05)], 0); lum = C.sum(1); sk = np.median(C[(P[:, 1] > 1.58) & (P[:, 1] < 1.66) & (C[:, 0] > C[:, 2] * 1.25) & (lum > 250)], 0); print('ткань', cl, 'кожа', sk)
    A = np.concatenate([o['P'] for o in O]); h = A[(A[:, 1] > 1.6) & (A[:, 1] < 1.72)]; hc = h[:, [0, 2]].mean(0); hy = np.radians(c['head']) - (yaw if c['yaw'] is None else 0) * 0.55; print('голова', hc, 'поворот %.0f°' % np.degrees(hy)); HR = rot(v3(0, 1, 0), hy); piv = v3(hc[0], 0, hc[1] - 0.02)
    for o in O:
        P, N = o['P'], o['N']; wh = smooth(1.5, 1.585, P[:, 1] - 0.18 * np.maximum(0, -(P[:, 2] - piv[2]) - 0.0)); Q = (P - piv) @ HR.T + piv; P = P * (1 - wh[:, None]) + Q * wh[:, None]; N2 = N @ HR.T; N = N * (1 - wh[:, None]) + N2 * wh[:, None]
        xc = 0.178 + 0.03 * smooth(1.36, 1.28, P[:, 1]) * 0 + 0.03 * smooth(1.40, 1.47, P[:, 1]); k = (P[:, 1] > 1.0 + 0.09 * (np.abs(P[:, 0]) > 0.1)) & (np.abs(P[:, 0]) < xc);  f = o['I'][k[o['I']].all(1)]
        if not len(f): continue
        used, inv = np.unique(f, return_inverse=True); sew(P, N, used, B); W = np.zeros((len(used), 13)); t = wh[used]; W[:, 2] = t; lo = smooth(1.2, 1.0, P[used, 1]) * 0.55; W[:, 0] = lo * (1 - t); W[:, 1] = (1 - lo) * (1 - t); W = W * (1 - SEW['t']) + SEW['W'] * SEW['t']; g = dict(P=P[used], N=N[used], uv=o['uv'][used], W=W, I=inv.reshape(-1, 3), im=o['im']); g['tex'] = f'{name}_{len(parts)}.png'; keep_tex(g, 2048, cl if name == 'navy' else None).save(f'{OUT}/{g["tex"]}'); g['t'] = 9000; parts.append(g)
    T = np.asarray(Image.open(f'{TX}/Business_Male_03/Textures/m020_body_color.tga').convert('RGB').resize((1024, 1024), Image.LANCZOS), float); H, Wd = T.shape[:2]; l = T.mean(2); sat = T.max(2) - T.min(2); yy = np.arange(H)[:, None] / H * np.ones((1, Wd)); skin = (T[..., 0] > T[..., 2] * 1.3) & (l > 70) & (yy > 0.8); xx = np.arange(Wd)[None] / Wd * np.ones((H, 1)); fab = ~skin & ((l < 75) | ((xx > 0.3) & (xx < 0.7) & (yy > 0.6) & (yy < 0.86))); l = np.where(fab, np.minimum(l, 70), l); R = T.copy(); fm = np.median(l[fab & (l > 14)]); R[fab] = cl * np.clip((l[fab] / fm)[:, None], 0.35, 1.9) ** 0.8; sm = np.median(T[skin], 0); R[skin] = T[skin] * (sk / sm * 0.97 + 0.03); Image.fromarray(np.clip(R, 0, 255).astype('uint8')).save(f'{OUT}/{name}_b.png')
    tri = np.arange(len(B['P'])).reshape(-1, 3); X = np.abs(B['P0'][tri]); y = B['P0'][tri][..., 1]; m = B['mat'][tri[:, 0]]; arm = B['arm'][tri].any(1); k = (m == 0) & ~((~arm) & (X[..., 0] < 0.1).all(1) & (y > 1.03).all(1)) & ~((X[..., 0] < 0.1).any(1) & (X[..., 0] < 0.15).all(1) & (y > 1.35).all(1)); q = weld(B, k); q['tex'] = f'{name}_b.png'; core = smooth(0.2, 0.15, np.abs(B['P0'][:, 0])) * smooth(0.95, 1.05, B['P0'][:, 1]); q['P'] = B['P'] - B['N'] * (0.008 * core * ~B['arm'])[:, None]; parts.append(q); write(name, parts, B)
if __name__ == '__main__':
    b2, b3 = base(D + '/bm02.json'), base(D + '/bm03.json')
    tx = lambda n, s: Image.open(f'{TX}/Business_Male_02/Textures/m008_{n}_color.tga').convert('RGBA' if n == 'opacity' else 'RGB').resize((s, s), Image.LANCZOS)
    P = []; 
    for i, (n, s) in enumerate((('body', 1024), ('head', 1024), ('opacity', 512))): tx(n, s).save(f'{OUT}/blue_{i}.png'); k = b2['mat'][::3] == i; q = weld(b2, k); q['tex'] = f'blue_{i}.png'; q['alpha'] = int(i == 2); P.append(q)
    write('blue', P, b2); man('dennis', b3, None); man('navy', b3, None)
