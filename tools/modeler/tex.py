# Материалы со снимков (CC0) с ambientCG: python tex.py Wood067 Metal032 --res 1K --out папка   |   python tex.py --find "painted metal"
import argparse, io, json, os, sys, urllib.parse, urllib.request, zipfile
ap = argparse.ArgumentParser(); ap.add_argument('ids', nargs='*'); ap.add_argument('--find'); ap.add_argument('--res', default='1K'); ap.add_argument('--out', default='tex'); a = ap.parse_args()
def get(u): return urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'game-asset-fetch/1.0'}), timeout=60).read()
if a.find:
    for x in json.loads(get('https://ambientcg.com/api/v2/full_json?type=Material&limit=20&sort=Popular&q=' + urllib.parse.quote(a.find))).get('foundAssets', []): print(x['assetId'])
KEEP = {'Color': 'color', 'NormalGL': 'normal', 'Roughness': 'rough', 'Metalness': 'metal', 'AmbientOcclusion': 'ao', 'Displacement': 'height', 'Opacity': 'alpha'}
for i in a.ids:
    if not i.isalnum(): sys.exit('плохое имя: ' + i)
    z = zipfile.ZipFile(io.BytesIO(get(f'https://ambientcg.com/get?file={i}_{a.res}-JPG.zip'))); d = os.path.join(a.out, i); os.makedirs(d, exist_ok=True)
    for n in z.namelist():
        k = os.path.splitext(os.path.basename(n))[0].split('_')[-1]
        if k in KEEP and n.lower().endswith('.jpg'): open(os.path.join(d, KEEP[k] + '.jpg'), 'wb').write(z.read(n))
    print(i, sorted(os.listdir(d)))
