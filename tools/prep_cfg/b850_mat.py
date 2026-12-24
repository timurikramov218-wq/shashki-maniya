# Brabus 850 (W223): у исходника почти всё покрашено одним материалом — раздаём детали по смыслу и сливаем похожие материалы.
# python3 -I b850_mat.py scene.gltf out.gltf
import json, re, sys
J = json.load(open(sys.argv[1])); par = {}
for i, n in enumerate(J['nodes']):
    for c in n.get('children', []): par[c] = i
SETS = {
    'paint': [8, 46, 49, 92, 98, 104, 129, 131, 190, 193, 196, 199, 236, 248, 268], 'tyre': [340, 348, 356, 364], 'plast': [267, 269],
    'rim': [335, 343, 351, 359],
    'under': [277, 281, 285, 287, 289, 291, 293, 295, 297, 299, 301, 303, 307, 309, 313, 315, 317, 319, 322, 324, 326, 328],
    'drop': [103, 270, 271, 272, 102, 262, 11, 263], 'leather_d': [52, 63, 72, 140, 150, 157, 167, 201, 213]}
of = {i: k for k, l in SETS.items() for i in l}
RULE = [(r'^glass_int$|^speakers_(6|10|12)$|^Black_trunk$', 'drop'), (r'^glass$', 'lens'), (r'^glass_', 'window'), (r'^bumper_|^brabus_black$|^gps_|^exhaust', 'gblack'),
        (r'^rearlight_running_6$|^interior_chrome|^plastics_d$|^pedals_tex', 'chrome'), (r'^taillight_red$|^rearlight_running_glass$|^brakelights$|^drl_', 'red'), (r'^Bumper_red$|^seatbelt_red$', 'reflect'),
        (r'^speakers_1$', 'leather_g'), (r'^speakers_0$', 'stitch'), (r'^speakers_(3|5|8|13)$|^SeatBelt$|^leather_|^pedal', 'leather_d'), (r'^highbeam$|^headlight_running_blue$', 'lampin'),
        (r'^rim_black|misc_chrome', 'rim'), (r'brake', 'disc'), (r'caliper', 'caliper'), (r'^speakers$|^speakers_11$', 'screen'), (r'^speakers_7$', 'dash'), (r'^speakers_9$', 'badge'), (r'^speakers_2$', 'carbon'), (r'^speakers_4$', 'grille')]
mats, ID, TEX = [], {}, {'screen', 'dash', 'badge', 'carbon', 'grille'}
def mid(k, src):
    if k not in ID:
        m = {'name': k, 'doubleSided': True, 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': round(0.3 + 0.01 * len(mats), 2)}}   # разные числа — чтобы упаковщик не склеил материалы
        if k in TEX: m['pbrMetallicRoughness']['baseColorTexture'] = {'index': src['pbrMetallicRoughness']['baseColorTexture']['index']}
        ID[k] = len(mats); mats.append(m)
    return ID[k]
for i, n in enumerate(J['nodes']):
    if 'mesh' not in n: continue
    nm = int(J['nodes'][par[i]]['name'].split('_')[1])
    for p in J['meshes'][n['mesh']]['primitives']:
        src = J['materials'][p['material']]; s = src['name'].replace('TwiXeR_W223_', '')
        k = of.get(nm) or next((v for r, v in RULE if re.search(r, s)), s)
        if k.startswith('TwiXeR'): print('без места', nm)
        p['material'] = mid(k, src)
        p['attributes'] = {a: v for a, v in p['attributes'].items() if a in ('POSITION', 'NORMAL', 'TEXCOORD_0')}
J['materials'] = mats; print(sorted(ID)); json.dump(J, open(sys.argv[2], 'w'))
