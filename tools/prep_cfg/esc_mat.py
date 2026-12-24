# Cadillac Escalade 2021 (Ddiaz Design): материалы раскладываются по смыслу — по именам деталей; запаска под днищем не нужна.
# python3 -I esc_mat.py in.glb out.glb
import json, re, struct, sys
import numpy as np
b = open(sys.argv[1], 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; J = json.loads(b[20:20 + n]); rest = b[20 + n:]
RULE = [(r'wheel_combined', 'tyre'), (r'wheel_Paint_Black', 'rimb'), (r'wheel1', 'rim'), (r'spare_rim', 'drop'), (r'window_glass|glass_windows', 'window'), (r'steel_cast|brakes_swb', 'caliper'), (r'rotors', 'disc'),
    (r'running_headlight|facia_lamps', 'drl'), (r'high_beams|headlights_etched|light_etchings_common|rear_etchings', 'etch'), (r'tail_lamp_long', 'tail'), (r'chml', 'red'), (r'chrome_badges', 'badge'), (r'defroster', 'defr'),
    (r'amber_lights|turn_signals', 'amber'), (r'reflectorGlass', 'comb_r'), (r'combined_mesh', 'comb'), (r'clear_plastic', 'lens'), (r'led_handles|door_led', 'led'), (r'Emirrors|E:mirrors', 'mirror'), (r'headlight_metals', 'lampin'),
    (r'int_common.*SILVER|int_rear.*SILVER', 'chrome_i'), (r'SILVER_CHROME', 'chrome'), (r'chassis', 'under'), (r'lic_plate', 'plast'), (r'int_common.*BLACK_GLL', 'gblack_i'), (r'black_gloss|painted_gloss', 'gblack'), (r'BLACK_GLL', 'plast'), (r'Glass_surr', 'gblack'), (r'Rubber', 'rubber'),
    (r'wood', 'wood'), (r'Speaker', 'speaker'), (r'OLED', 'scr_oled'), (r'MAIN_MENU', 'scr_menu'), (r'front_hvac', 'scr_hvac'), (r'REAR_HVAC', 'scr_rear'), (r'EScreens|E:Screens', 'scr_seat'), (r'Paint_Body', 'paint'),
    (r'Graphics_Blue', 'g_blue'), (r'Graphics_Grey', 'g_grey'), (r'Graphics_Red', 'g_red'), (r'Graphics_Yellow', 'g_yel'), (r'int_rear.*Misc_Interior|E:Misc_Interior', 'int')]
TEX = {'etch', 'tail', 'badge', 'defr', 'comb', 'comb_r', 'wood', 'scr_oled', 'scr_menu', 'scr_hvac', 'scr_rear', 'scr_seat', 'drl'}
mats, ID = [], {}
for nd in J['nodes']:
    if 'mesh' not in nd: continue
    for p in J['meshes'][nd['mesh']]['primitives']:
        s = J['materials'][p['material']]; nm = nd['name'] + '|' + s['name']; k = next((k for r, k in RULE if re.search(r, nm)), None)
        if not k: raise SystemExit('нет правила: ' + nm)
        if k not in ID:
            m = {'name': k, 'doubleSided': True, 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': round(0.3 + 0.01 * len(mats), 2)}}
            t = s.get('pbrMetallicRoughness', {}).get('baseColorTexture')
            if k in TEX and t: m['pbrMetallicRoughness']['baseColorTexture'] = {'index': t['index']}; m['alphaMode'] = 'BLEND' if k in ('etch', 'tail', 'badge', 'defr', 'drl') else 'OPAQUE'
            if k == 'comb': m['normalTexture'] = {'index': s['normalTexture']['index']}
            ID[k] = len(mats); mats.append(m)
        p['material'] = ID[k]
# салон в файле — одна чёрная сетка: делим её на связные детали и по месту узнаём кресла, потолок, двери и пол (координаты — метры, как в игре)
BIN = bytearray(rest[8:])
def acc(i):
    a = J['accessors'][i]; v = J['bufferViews'][a['bufferView']]; T = {5126: np.float32, 5125: np.uint32, 5123: np.uint16}[a['componentType']]; w = {'SCALAR': 1, 'VEC3': 3}[a['type']] * np.dtype(T).itemsize; st = v.get('byteStride') or w
    r = np.frombuffer(BIN, np.uint8, st * (a['count'] - 1) + w, v.get('byteOffset', 0) + a.get('byteOffset', 0)); return np.lib.stride_tricks.as_strided(r, (a['count'], w), (st, 1)).copy().view(T)
def mtx(d):
    if 'matrix' in d: return np.array(d['matrix'], float).reshape(4, 4).T
    x, y, z, w = d.get('rotation', [0, 0, 0, 1]); m = np.eye(4); m[:3, :3] = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]) * np.array(d.get('scale', [1, 1, 1])); m[:3, 3] = d.get('translation', [0, 0, 0]); return m
W = {}
def walk(i, P):
    W[i] = P @ mtx(J['nodes'][i]); [walk(k, W[i]) for k in J['nodes'][i].get('children', [])]
for r in J['scenes'][0]['nodes']: walk(r, np.eye(4))
def verts(i, p): v = acc(p['attributes']['POSITION']); return (np.c_[v, np.ones(len(v))] @ W[i].T)[:, :3]
A = np.vstack([verts(i, p) for i, nd in enumerate(J['nodes']) if 'mesh' in nd for p in J['meshes'][nd['mesh']]['primitives']]); lo, hi = A.min(0), A.max(0); C = (lo + hi) / 2; C[1] = lo[1]; SC = 5.382 / (hi[2] - lo[2])
def part(a, b):   # углы детали → из чего она
    x, y, z = (a + b) / 2; w = b - a; ax = abs(x)
    if 0.2 < x < 0.7 and a[1] > 1.12 and b[1] < 1.56 and 0.5 < z < 0.75: return 'int'   # руль
    if a[1] > 1.62 and (w[0] > 0.6 or w[2] > 0.6): return 'int_roof'
    if b[1] < 0.9 or a[1] < 0.7 and w[0] > 1: return 'int_floor'
    if 0.17 < ax < 0.78 and w[0] < 0.62 and (-0.3 < z < 0.62 and b[2] < 0.62 or -1.15 < z < -0.3 or -2 < z < -1.18) and a[1] > 0.84 and a[1] + 1.2 * (z < -1.18) > 0: return 'int_seat'
    if ax > 0.76 and 1.2 < y < 1.42 and -1.1 < z < 1: return 'int_door'
    return 'int'
cnt = {}
for i, nd in enumerate(J['nodes']):
    if 'mesh' not in nd: continue
    out = []
    for p in J['meshes'][nd['mesh']]['primitives']:
        if mats[p['material']]['name'] != 'int': out.append(p); continue
        v = (verts(i, p) - C) * SC; t = acc(p['indices']).reshape(-1, 3).astype(np.uint32); inv = np.unique(np.round(v, 4), axis=0, return_inverse=True)[1].ravel(); q = inv[t]; lab = np.arange(inv.max() + 1)
        while True:
            L = lab.copy(); np.minimum.at(L, q.ravel(), np.repeat(lab[q].min(1), 3)); L = L[L]
            if (L == lab).all(): break
            lab = L
        l = lab[q[:, 0]]; G = {}
        for u in np.unique(l): s = t[l == u]; w = v[s.ravel()]; G.setdefault(part(w.min(0), w.max(0)), []).append(s)
        for k, s in G.items():
            s = np.vstack(s); cnt[k] = cnt.get(k, 0) + len(s)
            if k not in ID: ID[k] = len(mats); mats.append({'name': k, 'doubleSided': True, 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': round(0.3 + 0.01 * len(mats), 2)}})
            BIN += b'\0' * (-len(BIN) % 4); J['bufferViews'].append({'buffer': 0, 'byteOffset': len(BIN), 'byteLength': s.size * 4}); J['accessors'].append({'bufferView': len(J['bufferViews']) - 1, 'componentType': 5125, 'count': int(s.size), 'type': 'SCALAR'}); BIN += s.tobytes(); out.append({**p, 'indices': len(J['accessors']) - 1, 'material': ID[k]})
    J['meshes'][nd['mesh']]['primitives'] = out
print(cnt); BIN += b'\0' * (-len(BIN) % 4); J['buffers'][0]['byteLength'] = len(BIN); rest = struct.pack('<I', len(BIN)) + b'BIN\0' + bytes(BIN)
J['materials'] = mats; J['extensionsUsed'] = []; J.pop('extensionsRequired', None)
j = json.dumps(J).encode(); j += b' ' * (-len(j) % 4)
open(sys.argv[2], 'wb').write(b[:8] + struct.pack('<I', 20 + len(j) + len(rest)) + struct.pack('<I', len(j)) + b'JSON' + j + rest); print([m['name'] for m in mats])
