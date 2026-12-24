# Rolls-Royce Ghost и Wraith: раскладываем детали по смыслу и сливаем похожие материалы; двигатель и подвеску, которых не видно, убираем.
# python3 -I rr_mat.py ghost|wraith scene.gltf out.gltf   (out — в той же папке, рядом с scene.bin)
import json, os, re, sys
import numpy as np
KIND, SRC, OUT = sys.argv[1:4]; J = json.load(open(SRC)); D = os.path.dirname(SRC); par = {}
for i, n in enumerate(J['nodes']):
    for c in n.get('children', []): par[c] = i
BUF = [np.memmap(os.path.join(D, b['uri']), dtype=np.uint8, mode='r') for b in J['buffers']]
def color(p):   # главный цвет вершин детали (у Wraith цвет лежит именно там)
    if 'COLOR_0' not in p['attributes']: return 1.0, False
    a = J['accessors'][p['attributes']['COLOR_0']]; v = J['bufferViews'][a['bufferView']]; t = {5121: np.uint8, 5123: np.uint16, 5126: np.float32}[a['componentType']]; n = 4 if a['type'] == 'VEC4' else 3; w = np.dtype(t).itemsize * n
    st = v.get('byteStride') or w; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); b = np.asarray(BUF[v.get('buffer', 0)][o:o + st * (a['count'] - 1) + w])
    c = np.lib.stride_tricks.as_strided(b, shape=(a['count'], w), strides=(st, 1)).copy().view(t).astype(float) / {np.uint8: 255, np.uint16: 65535}.get(t, 1)
    m = np.median(c[:, :3], axis=0); return float(m.mean()), bool(m[0] > 0.15 and m[1] < 0.05)
GHOST = [(r'@rrghost_(engine|engbaycrap|strutbrace|spring|strut|swaybar|subframe|lowerarm|upperarm|hub|halfshaft|tierod|radsupport|exhaust_)', 'drop'), (r'@rrghost_(headlightglass|taillightglass)', None),
    (r'^rrghost_paint$', 'paint'), (r'^rrghost_paint_b$', 'paint2'), (r'^rrghost_main_b\.001$', 'plast'), (r'^etk_wheel_05a$@rrghost_wheel_c\.004', 'logo'), (r'^rrghost_main_b$', 'rim'), (r'^etk_wheel_05a$', 'rimc'), (r'^rrghost_main(_c)?$', 'gblack'), (r'^Scene_-_Root', 'tyre'),
    (r'^amdb11_caliper', 'caliper'), (r'^amdb11_(brake|misc_chrome)', 'disc'), (r'^amdb11_badging', 'drop'), (r'^amdb11_misc', 'under'), (r'^rrghost$|_alcantara$|_radiator$', 'under'),
    (r'^rrghost_glass_b$', 'redlens'), (r'^rrghost_glass$@(headlight|bumper|dash|seats)', 'lens'), (r'^rrghost_glass$|glasswindows', 'window'), (r'^rrghost_lights$|_signal_|_reverselight$|_off$', 'lampin'),
    (r'_runninglight(_b)?$|_headlight$', 'drl'), (r'_taillight(_b)?$', 'red'), (r'_wood$', 'wood'), (r'_leatherblue$', 'leather_a'), (r'_leatherlight$', 'leather_b'), (r'_leatherdark$|_perforated$|_belt$', 'leather_d'), (r'_carpet1?$', 'carpet'),
    (r'_stitching$', 'stitch'), (r'_speaker(_black)?$|_common_black', 'plast'), (r'_screen$', 'screen'), (r'_interior$|_interior_alpha_2$|material_54|_goodwood$', 'chrome'), (r'_rrlogo_alpha|_interior_alpha$|_detail$|_badges$|_rrgreen$', 'drop'),
    (r'_rrlogo|_rolls_royce_logo$', 'badge'), (r'^mirror$', 'mirror'), (r'.', 'drop')]
ENGINE = r'^(paint_embossed|metal_(embossed|cast\.|clearcoat|rough_|rgh$)|paint\.00|paintedmetal_metalic|steel$|blkplastic|plastic_clearcoat|grille_001|titanium|fabric_008$|rubber_ridges|leather_embossed_alpha|carpaint\.00)|^W(37|35|34|32|28)$'
WRAITH = [(ENGINE, 'drop'), (r'^W1$|^carpaint_secondary', 'paint'), (r'@tyre_', 'tyre'), (r'@rim_.*chrome', 'rim'), (r'@rim_', 'rimb'), (r'@ROL_caliper', 'caliper'), (r'^(metal_satin_dark|metal_rgh_dirty|aluminum_machined|rotor_edge)|^W(94|23)$', 'disc'),
    (r'^W64$|^glass\.025$', 'window'), (r'^glass\.018$', 'redlens'), (r'^glass\.01[567]$|^W72$|^gls_ch1', 'red'), (r'^glass\.009$', 'drl'), (r'^W10$', 'screen'), (r'^glass\.023$|^glass\.027$', 'gblack'), (r'^glass|^W6[13]$', 'lens'),
    (r'^W11$', 'symb'), (r'^W13$', 'emb'), (r'^W24$', 'emblem'), (r'^stitch', 'stitch'), (r'^wood', 'wood'), (r'^(undercarriage|steel_tarnished|bumperframe_radiator|backfacing)', 'under'), (r'^(carpet|fabric)', 'carpet'),
    (r'^leather_lgl$', 'leather_a'), (r'^leather_textured_embossed$|^W77$', 'leather_b'), (r'^(leather|seat_belt|speaker_001)', 'leather_d'), (r'^W(3|25|18|76|79|31|30|53)$|^(chrome|metal|speaker_metal)', '?m'), (r'^bumperframe_steel|^rubbertrim|^grilleplastic|^painted_metal', 'plast'), (r'^W1[569]$', '?p'), (r'.', 'plast')]
RULE = [r for r in (GHOST if KIND == 'ghost' else WRAITH) if r[1]]; mats, ID, TEX = [], {}, {'symb', 'emb', 'emblem', 'stitch', 'wood'}; left = {}
def mid(k, src):
    if k not in ID:
        m = {'name': k, 'doubleSided': True, 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': round(0.3 + 0.01 * len(mats), 2)}}
        t = src.get('pbrMetallicRoughness', {}).get('baseColorTexture')
        if k in TEX and t: m['pbrMetallicRoughness']['baseColorTexture'] = {'index': t['index']}; m['alphaMode'] = src.get('alphaMode', 'OPAQUE')
        ID[k] = len(mats); mats.append(m)
    return ID[k]
for i, n in enumerate(J['nodes']):
    if 'mesh' not in n: continue
    keep = []; nn = J['nodes'][par[i]].get('name', '') if n.get('name', '').startswith('Object_') else n.get('name', '')
    for p in J['meshes'][n['mesh']]['primitives']:
        s = J['materials'][p['material']]; nm = re.sub(r'^Wraith_shared_', 'W', s['name'].split('__')[0]); k = None
        if KIND == 'ghost': nm = s['name']
        for r, v in RULE:
            a, _, b = r.partition('@')
            if (not a or re.search(a, nm)) and (not b or re.search(b, nn)): k = v; break
        c, red = color(p) if KIND == 'wraith' else (1, False)
        if k == '?m': k = 'chrome' if c > 0.25 else 'gblack'
        if k == '?p': k = 'belt' if red else 'plast' if c < 0.2 else 'plast_g'
        if KIND == 'wraith' and i in (531, 942, 585, 930, 933): k = 'drop'   # мотор и всё под капотом
        if KIND == 'wraith' and i in (756, 837, 765, 822, 789, 849, 843, 783, 591, 990, 996): k = 'drop'   # второй слой того же стекла давал пятна; козырьки закрывали обзор
        if KIND == 'wraith' and i in (222, 225, 297, 318, 321): k = 'chrome_i'   # хром центральной панели матовый: ночью отражал фонари и слепил
        if KIND == 'wraith' and i in (312, 999): k = 'lens'   # стекло над приборами и на потолке
        if KIND == 'ghost' and k == 'leather_a' and 'steer' in nn: k = 'leather_d'   # руль чёрный
        if KIND == 'ghost' and k == 'paint2' and nn.startswith('rrghost_body'): k = 'line'   # тонкая полоса вдоль борта
        if k == 'drop': continue
        left[k] = left.get(k, 0) + J['accessors'][p['indices']]['count'] // 3
        p['material'] = mid(k, s); p['attributes'] = {a: v for a, v in p['attributes'].items() if a in ('POSITION', 'NORMAL', 'TEXCOORD_0')}; keep.append(p)
    if keep: J['meshes'][n['mesh']]['primitives'] = keep
    else: del n['mesh']
if KIND == 'ghost':   # руль в исходнике справа — отражаем машину, чтобы он был слева
    # буквы RR после отражения читались бы наоборот — их отражаем ещё раз вокруг своей середины
    def M4(n):
        if 'matrix' in n: return np.array(n['matrix'], float).reshape(4, 4).T
        x, y, z, w = n.get('rotation', [0, 0, 0, 1]); R = np.array([[1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w)], [2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w)], [2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)]]); M = np.eye(4); M[:3, :3] = R * np.array(n.get('scale', [1, 1, 1])); M[:3, 3] = n.get('translation', [0, 0, 0]); return M
    extra = []
    for i, n in enumerate(list(J['nodes'])):
        if 'mesh' not in n or not ('rrghost_wheel_c' in (J['nodes'][par[i]].get('name', '') if i in par else '') or mats[J['meshes'][n['mesh']]['primitives'][0]['material']]['name'] == 'badge'): continue
        W, q = np.eye(4), i
        while q is not None: W = M4(J['nodes'][q]) @ W; q = par.get(q)
        a = J['accessors'][J['meshes'][n['mesh']]['primitives'][0]['attributes']['POSITION']]; lo, hi = np.array(a['min']), np.array(a['max'])
        C = np.array([W @ [*np.where([b & 1, b & 2, b & 4], hi, lo), 1] for b in range(8)])[:, :3]; c, s = (C.min(0) + C.max(0)) / 2, C.max(0) - C.min(0); ax = 0 if 0.02 < s[0] and s[2] < 0.5 else 2; F = np.eye(4); F[ax, ax] = -1; F[ax, 3] = 2 * c[ax]
        extra.append(len(J['nodes'])); J['nodes'].append({'name': 'badge', 'mesh': n.pop('mesh'), 'matrix': [float(v) for v in (F @ W).T.ravel()]})
    J['scenes'][0]['nodes'] += extra; J['nodes'].append({'name': 'mirror', 'scale': [-1, 1, 1], 'children': J['scenes'][0]['nodes']}); J['scenes'][0]['nodes'] = [len(J['nodes']) - 1]
J['materials'] = mats; print(sum(left.values()), left); json.dump(J, open(OUT, 'w'))
