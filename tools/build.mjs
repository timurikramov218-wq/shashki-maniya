import zlib from 'zlib';
// Сборка в один HTML-файл: модули склеиваются esbuild, three.js — с CDN, модели (если есть) — внутрь base64.
// Запуск: npm i && node tools/build.mjs dist/shashki-mania.html
import { build } from 'esbuild';
import fs from 'fs';
import path from 'path';
const out = process.argv[2] || 'dist/shashki-mania.html';
// крупные модели не встраиваются (лимит размера страницы) — грузятся рядом лежащим файлом models/<имя>.glb
const EXTERNAL = ['amkit.glb', 'dukit.glb', 'home.glb', 'home2.glb', 'drivers.glb', 'mechanic.glb', 'vantage.glb', 'cayenne.glb', 'rover.glb', 'rrs.glb', 'defender.glb', 'dbx.glb', 'urus.glb', 'sterrato.glb', 'm4csl.glb', 'puro.glb', 'npc.glb', 'trackkit.glb', 'boats.glb', 'pfkit.glb', 'trees.glb', 'savanna.glb', 'nature.glb', 'buildings.glb', 'props.glb', 'npc2.glb', 'people.glb', 'bmw.glb', 'porsche.glb', 'maybach.glb', 'g63.glb', 'b850.glb', 'ghost.glb', 'wraith.glb', 'escalade.glb', 'e63.glb', 'brabus.glb', 'bentayga.glb', 'batur.glb', 'sf90.glb', 'f812.glb', 'dragkit.glb', 'gle.glb', 'm6.glb', 'm5.glb', 'm5cs.glb', 'x7.glb', 'palm.glb', 'flora.glb', ...fs.readdirSync('models').filter(f => /^(eng|[wr])_.*\.glb$/.test(f))];   // все модели — отдельными файлами, HTML открывается быстро
const res = await build({ entryPoints: ['js/main.js'], bundle: true, format: 'esm', write: false, external: ['three', 'three/addons/*'], minify: true, target: 'es2020' });
const js = res.outputFiles[0].text;
// для сайта: тот же бандл в js/app.js с версией в адресе — Safari не берёт старый код из кэша после обновления
{ const v = (await import('crypto')).createHash('md5').update(js).digest('hex').slice(0, 8);
  fs.writeFileSync('js/app.js', js);
  const crypto = await import('crypto'), md = f => crypto.createHash('md5').update(fs.readFileSync(f)).digest('hex').slice(0, 8);
  // отпечатки моделей и текстур: адрес меняется только вместе с файлом, поэтому sw.js хранит их на устройстве
  const H = {}; for (const [d, x] of [['models', '.glb'], ['textures', '.webp'], ['maps', '.json']]) for (const f of fs.readdirSync(d).sort()) if (f.endsWith(x)) H[d + '/' + f] = md(d + '/' + f);
  if (fs.existsSync('modes')) for (const f of fs.readdirSync('modes').sort()) H['modes/' + f] = md('modes/' + f);
  const PRE = ['three.module.js', ...['postprocessing/EffectComposer', 'postprocessing/MaskPass', 'postprocessing/Pass', 'postprocessing/RenderPass', 'postprocessing/ShaderPass', 'postprocessing/OutputPass', 'postprocessing/UnrealBloomPass', 'shaders/CopyShader', 'shaders/LuminosityHighPassShader', 'shaders/OutputShader', 'objects/Reflector', 'environments/RoomEnvironment', 'utils/BufferGeometryUtils', 'loaders/GLTFLoader', 'libs/meshopt_decoder.module'].map(f => 'addons/' + f + '.js')];
  const vend = crypto.createHash('md5').update(PRE.map(f => md('vendor/' + f)).join()).digest('hex').slice(0, 8);
  fs.writeFileSync('sw.js', fs.readFileSync('tools/sw.src.js', 'utf8').replace('__VENDOR__', vend));
  const ih = fs.readFileSync('index.html', 'utf8').replace(/<script type="module" src="js\/(main|app)\.js[^"]*"><\/script>/, `<script type="module" src="js/app.js?v=${v}"></script>`)
    .replace(/<link rel="stylesheet" href="style\.css[^"]*">/, `<link rel="stylesheet" href="style.css?v=${md('style.css')}">`)
    .replace(/src="splash\.jpg[^"]*"/, `src="splash.jpg?v=${md('splash.jpg')}"`)
    .replace(/<!--pre-->[\s\S]*?<!--\/pre-->/, `<!--pre-->\n${PRE.map(f => `<link rel="modulepreload" href="./vendor/${f}">`).join('\n')}\n<link rel="modulepreload" href="js/app.js?v=${v}">\n<script>window.__H=${JSON.stringify(H)}</script>\n<!--/pre-->`);
  fs.writeFileSync('index.html', ih); }
let html = fs.readFileSync('index.html', 'utf8').replace(/<!--pre-->[\s\S]*?<!--\/pre-->\n?/, '');
const css = fs.readFileSync('style.css', 'utf8');
if (fs.existsSync('splash.jpg')) html = html.replace(/src="splash\.jpg[^"]*"/, 'src="data:image/jpeg;base64,' + fs.readFileSync('splash.jpg').toString('base64') + '"');
html = html.replace(/<link rel="stylesheet" href="style\.css[^"]*">/, () => `<style>${css}</style>`);
html = html.replace('{ "imports": { "three": "./vendor/three.module.js", "three/addons/": "./vendor/addons/" } }',
  '{ "imports": { "three": "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js", "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/" } }');
const models = fs.existsSync('models') ? fs.readdirSync('models').filter(f => f.endsWith('.glb') && !EXTERNAL.includes(f)) : [];
const data = Object.fromEntries(models.map(f => [path.basename(f, '.glb'), fs.readFileSync(path.join('models', f)).toString('base64')]));
const texs = fs.existsSync('textures') ? fs.readdirSync('textures').filter(f => f.endsWith('.webp')) : [];
const tdata = Object.fromEntries(texs.map(f => [path.basename(f, '.webp'), fs.readFileSync(path.join('textures', f)).toString('base64')]));
const sdata = fs.existsSync('sounds') ? Object.fromEntries(fs.readdirSync('sounds').filter(f => f.endsWith('.wav')).map(f => [path.basename(f, '.wav'), fs.readFileSync(path.join('sounds', f)).toString('base64')])) : {};
// внешние модели — рядом со страницей как base64-текст (такой тип файла раздаётся везде)
const ext = {};
for (const f of EXTERNAL) if (fs.existsSync(path.join('models', f))) { const n = path.basename(f, '.glb'); fs.mkdirSync(path.join(path.dirname(out), 'models'), { recursive: true }); fs.writeFileSync(path.join(path.dirname(out), 'models', n + '.txt'), zlib.gzipSync(fs.readFileSync(path.join('models', f)), { level: 9 }).toString('base64')); ext[n] = 'models/' + n + '.txt'; }
{ const d = path.join(path.dirname(out), 'models'); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, 'mycity.txt'), fs.readFileSync('maps/my-city.json').toString('base64')); ext.mycity = 'models/mycity.txt'; if (fs.existsSync('maps/tashkent.json')) { fs.writeFileSync(path.join(d, 'tashkent.txt'), fs.readFileSync('maps/tashkent.json').toString('base64')); ext.tashkent = 'models/tashkent.txt'; fs.writeFileSync(path.join(d, 'mirabad.txt'), fs.readFileSync('maps/mirabad.json').toString('base64')); ext.mirabad = 'models/mirabad.txt'; fs.writeFileSync(path.join(d, 'portofino.txt'), fs.readFileSync('maps/portofino.json').toString('base64')); ext.portofino = 'models/portofino.txt'; fs.writeFileSync(path.join(d, 'dubai.txt'), fs.readFileSync('maps/dubai.json').toString('base64')); ext.dubai = 'models/dubai.txt'; fs.writeFileSync(path.join(d, 'amirsoy.txt'), fs.readFileSync('maps/amirsoy.json').toString('base64')); ext.amirsoy = 'models/amirsoy.txt'; } }   // город игрока
html = html.replace(/<script type="module" src="js\/app\.js[^"]*"><\/script>/, () => `<script>window.__EXT=${JSON.stringify(ext)};window.__MODELS=${JSON.stringify(data)};window.__TEX=${JSON.stringify(tdata)};window.__SND=${JSON.stringify(sdata)};</script>\n<script type="module">${js}</script>`);
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, html);
console.log(out, (fs.statSync(out).size / 1024 / 1024).toFixed(2) + ' MB', 'models:', models.length, 'textures:', texs.length);
