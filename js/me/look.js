// Смотровая на верхней точке серпантина: бетонная терраса над обрывом — стоянка, стеклянное ограждение, подзорные трубы, скамейки, кофе.
// Начало координат — середина террасы, дорога со стороны +z. Отсюда можно начать поездку по городу.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PHOTO } from '../textures.js';
import { LIVE } from './anim.js';
import { roadPad } from '../roadtex.js';
import { once } from '../mem.js';

const HP = Math.PI / 2, F0 = 8.4, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
// дорога здесь переваливает через вершину: к краям террасы она уже ниже — въезд спускается к ней
const low = (x, z) => { const t = clamp((z - F0) / 2.6, 0, 1.4); return t <= 0 ? 0 : -Math.min(1.3, 0.0038 * (x + 2) ** 2) * t * (t < 1 ? t * (2 - t) : 1); };
// deck — терраса на опорах: землю под ней не поднимаем (только у дороги, глубже этой черты), край не сглаживаем
export const LOOK = { hw: 17, hd: 11, h: low, open: true, deck: 5, drop: 1, gate: { x: 0 }, doors: [], clear: [] };
// где стоят машины в начале: куда смотрят — на вантовый мост
const D = [0.93, -0.367]; export const BAYS = [0, 1, 2, 3].map(i => [7 + i * 1.18, -4.6 + i * 2.98, ...D]);

let AT = null; const REG = { totem: [0, 0, 300, 640], cafe: [310, 0, 714, 150], menu: [310, 160, 250, 330], map: [570, 160, 454, 330], p: [310, 500, 140, 140] };
function atlas() {
  if (AT) return AT; const c = document.createElement('canvas'); c.width = 1024; c.height = 640; const g = c.getContext('2d'), T = (s, x, y, px, col, al = 'center', w = 700) => { g.fillStyle = col; g.font = `${w} ${px}px "Helvetica Neue", Arial, sans-serif`; g.textAlign = al; g.textBaseline = 'middle'; g.fillText(s, x, y); };
  g.fillStyle = '#20262b'; g.fillRect(0, 0, 300, 640); g.strokeStyle = '#fff'; g.lineWidth = 11; g.lineJoin = 'round'; g.beginPath(); g.moveTo(45, 235); g.lineTo(120, 105); g.lineTo(158, 168); g.lineTo(190, 122); g.lineTo(255, 235); g.stroke(); T('СМОТРОВАЯ', 150, 320, 41, '#fff'); T('130', 150, 425, 128, '#fff', 'center', 300); T('метров над морем', 150, 510, 27, '#aeb8bf', 'center', 400); g.fillStyle = '#e0a03c'; g.fillRect(45, 565, 210, 6);
  g.fillStyle = '#20262b'; g.fillRect(310, 0, 714, 150); T('КОФЕ НА ВЕРШИНЕ', 667, 80, 66, '#f3e6cf', 'center', 600);
  g.fillStyle = '#191d20'; g.fillRect(310, 160, 250, 330); T('МЕНЮ', 435, 195, 34, '#f3e6cf'); [['Эспрессо', '18 000'], ['Капучино', '26 000'], ['Латте', '28 000'], ['Чай', '12 000'], ['Самса', '15 000'], ['Круассан', '22 000']].forEach(([a, b], i) => { T(a, 328, 248 + i * 40, 23, '#fff', 'left', 500); T(b, 544, 248 + i * 40, 23, '#e0a03c', 'right', 500); });
  // табличка с видом: горы, вантовый мост, башни
  { const G = g.createLinearGradient(0, 160, 0, 400); G.addColorStop(0, '#9cc4dd'); G.addColorStop(1, '#eef4f4'); g.fillStyle = G; g.fillRect(570, 160, 454, 330); g.save(); g.beginPath(); g.rect(570, 160, 454, 330); g.clip(); g.fillStyle = '#7f9a86'; g.beginPath(); g.moveTo(570, 400); g.lineTo(640, 270); g.lineTo(690, 330); g.lineTo(735, 285); g.lineTo(820, 400); g.fill(); g.fillStyle = '#5b98b8'; g.fillRect(570, 392, 454, 40); g.strokeStyle = '#3c4246'; g.lineWidth = 4; g.beginPath(); g.moveTo(690, 372); g.lineTo(900, 384); g.moveTo(790, 280); g.lineTo(790, 410); g.stroke(); g.lineWidth = 1; for (let i = -5; i < 6; i++) if (i) { g.beginPath(); g.moveTo(790, 285); g.lineTo(790 + i * 18, 378 + i); g.stroke(); } g.fillStyle = '#6f7d88'; for (const [x, h] of [[925, 60], [945, 92], [962, 70], [982, 48]]) g.fillRect(x, 392 - h, 13, h); g.restore(); g.fillStyle = '#20262b'; g.fillRect(570, 432, 454, 58); T('Вантовый мост', 790, 462, 22, '#fff', 'center', 500); T('Ташкент-Сити', 948, 462, 19, '#fff', 'center', 500); T('Горы', 640, 462, 22, '#fff', 'center', 500); }
  g.fillStyle = '#1b5fb4'; g.fillRect(310, 500, 140, 140); T('P', 380, 576, 112, '#fff');
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = AT = new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.1, roughness: 0.5 }); LIVE.push((q, n) => { m.emissiveIntensity = 0.1 + n * 0.8; }); return m;
}
const sign = (k, h, x, y, z, ry = 0, rx = 0) => { const [a, b, w, q] = REG[k], g = new THREE.PlaneGeometry(h * w / q, h), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, (a + 1 + u.getX(i) * (w - 2)) / 1024, 1 - (b + 1 + (1 - u.getY(i)) * (q - 2)) / 640); return g.rotateX(rx).rotateY(ry).translate(x, y, z); };
let PM = null; const glow = () => { if (PM) return PM; const c = document.createElement('canvas'); c.width = c.height = 64; const q = c.getContext('2d'), r = q.createRadialGradient(32, 32, 1, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(0.5, '#6a6a6a'); r.addColorStop(1, '#000'); q.fillStyle = r; q.fillRect(0, 0, 64, 64); const m = PM = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: 0xffd9a6, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }); LIVE.push((t, n) => { m.opacity = n * 0.34; m.visible = n > 0.02; }); return m; };

export function look({ Kit, mat, H }) {
  const STEEL = 0x3a4046, CON = 0xb7b3aa, STONE = 0x8f887c, WOOD = 0x9a6a3f, flat = (w, d, x, z, y, k, t = 0.5) => { const g = new THREE.BoxGeometry(w, t, d).translate(x, y - t / 2, z), u = g.attributes.uv, p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < u.count; i++) { const up = Math.abs(n.getY(i)) > 0.5, sx = Math.abs(n.getX(i)) > 0.5; u.setXY(i, (sx ? p.getZ(i) : p.getX(i)) / k, (up ? p.getZ(i) : p.getY(i)) / k); } return g; };
  const asph = () => { const m = mat('lookasph', {}); return m.userData.rp ? m : (m.userData.rp = 1, roadPad(m, 1.05)); }, tile = () => mat('looktile', { map: PHOTO.concrete_d || null, normalMap: PHOTO.concrete_n || null, color: 0xded8cb, roughness: 0.82 });
  return {
    MAKE: { look() {
      const K = new Kit(), A = [], T = [], G = [], S = [], P = [], L = []; K.B = []; const { hw, hd } = LOOK, line = (w, d, x, z, r = 0, c = 0xeceff1) => K.box(w, 0.012, d, x, 0.066, z, c, r);
      // полотно: посередине асфальт, вдоль обрыва — плиты
      const X1 = 12.9, Z0 = -7.9; A.push(flat(hw + X1, F0 - Z0, (X1 - hw) / 2, (F0 + Z0) / 2, 0.06, 5)); T.push(flat(hw * 2, hd + Z0, 0, (-hd + Z0) / 2, 0.075, 3), flat(hw - X1, F0 - Z0, (hw + X1) / 2, (F0 + Z0) / 2, 0.075, 3));
      for (let i = 1; i < 16; i++) K.box(0.03, 0.012, hd + Z0, -hw + i * 2.125, 0.077, (-hd + Z0) / 2, 0x9b9488); for (let i = 1; i < 8; i++) K.box(hw - X1, 0.012, 0.03, (hw + X1) / 2, 0.077, Z0 + i * 2.04, 0x9b9488);
      { const n = 34, m = 6, g = new THREE.PlaneGeometry(hw * 2, 4, n, m).rotateX(-HP).translate(0, 0, F0 + 2), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) { p.setY(i, 0.06 + low(p.getX(i), p.getZ(i)) - Math.max(0, p.getZ(i) - hd) * 0.12); u.setXY(i, p.getX(i) / 5, p.getZ(i) / 5); } g.computeVertexNormals(); A.push(g); }
      // места под углом — носом к мосту
      { const r = Math.atan2(D[0], D[1]), px = -D[1], pz = D[0]; for (let i = 0; i <= 4; i++) { const x = BAYS[0][0] + (i - 0.5) * 1.18, z = BAYS[0][1] + (i - 0.5) * 2.98; line(0.12, 5.2, x, z, r); } const [x, z] = BAYS[0]; void px; void pz; void x; void z; }
      // балки, перемычки и опоры в склон
      K.box(hw * 2 + 0.3, 0.75, 0.3, 0, -0.3, -hd - 0.02, CON); for (const q of [-1, 1]) K.box(0.3, 0.75, hd + F0, q * (hw + 0.02), -0.3, (F0 - hd) / 2, CON); for (const z of [-9.4, -3, 3.4]) K.box(hw * 2 - 0.4, 1.1, 0.7, 0, -0.95, z, 0xa39f96); for (const x of [-13, 0, 13]) { K.box(1.2, 1, 14.4, x, -1.4, -3, 0xa39f96); K.box(1.5, 42, 1.5, x, -22, -9.2, CON); K.box(1.3, 26, 1.3, x, -14, 0.4, CON); }
      // стеклянное ограждение с деревянным поручнем; под поручнем — светодиодная линия
      const rail = (ax, a, b, at) => { const l = b - a, n = Math.round(l / 2.1), put = (w, h, d, u, y, c, to = K) => { const [x, z] = ax ? [at, u] : [u, at], [ww, dd] = ax ? [d, w] : [w, d]; if (to === K) K.box(ww, h, dd, x, y, z, c); else to.push(new THREE.BoxGeometry(ww, h, dd).translate(x, y, z)); };
        put(l, 0.2, 0.26, (a + b) / 2, 0.16, 0xc9c4b8); put(l + 0.1, 0.06, 0.12, (a + b) / 2, 1.16, WOOD); put(l - 0.1, 0.02, 0.04, (a + b) / 2, 1.12, 0, G); for (let i = 0; i <= n; i++) { put(0.05, 0.92, 0.07, a + i * l / n, 0.68, STEEL); if (i < n) put(l / n - 0.14, 0.78, 0.016, a + (i + 0.5) * l / n, 0.69, 0, L); } };
      rail(0, -hw + 0.3, hw - 0.3, -hd + 0.3); rail(1, -hd + 0.3, F0 - 0.3, hw - 0.3); rail(1, -hd + 0.3, F0 - 0.3, -hw + 0.3);
      // каменные кашпо у дороги: между ними два въезда; посередине стоит дорожный фонарь
      const pot = (a, b, z = 9.5, d = 1.3) => { const w = b - a, x = (a + b) / 2; K.box(w, 2.6, d, x, -0.72, z, STONE); for (let i = 0; i < w / 0.62; i++) for (let k = 0; k < 2; k++) for (const q of [-1, 1]) K.box(0.5, 0.2, 0.05, a + 0.34 + i * 0.62 + (k ? 0.02 : 0), 0.18 + k * 0.26, z + q * d / 2, [0x9c9588, 0x857e72, 0xa49d90][(i * 7 + k * 3) % 3]); K.box(w + 0.1, 0.07, d + 0.1, x, 0.6, z, 0xc2bcb0); H.bed(K, x, z, w - 0.3, d - 0.35, 0.58, [0xf4f1ee, 0xe0405a, 0xb767d6], Math.round(a * 3)); for (let i = 0; i < w / 1.5; i++) H.bush(K, a + 0.7 + i * 1.5, 0.6, z - 0.15, 0.4, 0.62, H.GREEN[Math.abs(Math.round(a) + i) % 3], i + a); };
      pot(-16.9, -10.9); pot(-0.6, 0.35); pot(1.05, 2); pot(11.2, 16.9);
      for (const x of [-5.7, 6.6]) for (const q of [-1, 1]) { const g = new THREE.BoxGeometry(0.22, 0.01, 2.2).translate(x + q * 1.6, 0.075, 6.6); K.add(g, 0xeceff1); }
      // стойка с названием
      K.box(1.5, 3.3, 0.24, -12.6, 2.2, 9.5, 0x20262b); for (const q of [-1, 1]) S.push(sign('totem', 3.1, -12.6, 2.3, 9.5 + q * 0.13, q > 0 ? 0 : Math.PI)); K.cyl(0.04, 0.04, 2.5, 12.6, 0.5, 9.5, STEEL, 10); K.box(0.66, 0.66, 0.04, 12.6, 2.9, 9.5, 0x1b5fb4); S.push(sign('p', 0.62, 12.6, 2.9, 9.53));
      // подзорные трубы
      for (const [x, z, r] of [[14.9, -7.2, 0.9], [15.4, 1.6, 1.4], [3, -9.6, 0.15]]) { K.cyl(0.22, 0.2, 0.05, x, 0.075, z, STEEL, 16); K.cyl(0.055, 0.05, 1.18, x, 0.1, z, 0x2f6a78, 12); K.box(0.2, 0.2, 0.2, x, 1.32, z, 0x2f6a78, -r); const c = Math.sin(r), s = -Math.cos(r); for (const q of [-0.07, 0.07]) K.rod(0.065, x - c * 0.24 - s * q, 1.42, z - s * 0.24 + c * q, x + c * 0.34 - s * q, 1.47, z + s * 0.34 + c * q, 0x3b8191, 12); }
      // скамейки лицом к обрыву
      const bench = (x, z, r) => { const c = Math.cos(r), s = Math.sin(r), B = (w, h, d, u, y, v, k, rx = 0) => K.box(w, h, d, x + u * c + v * s, y, z - u * s + v * c, k, r, rx); for (let i = 0; i < 4; i++) B(1.9, 0.045, 0.1, 0, 0.5, -0.18 + i * 0.12, WOOD); for (let i = 0; i < 3; i++) B(1.9, 0.1, 0.04, 0, 0.66 + i * 0.13, 0.26 + i * 0.03, WOOD); for (const u of [-0.75, 0.75]) { B(0.07, 0.42, 0.44, u, 0.28, 0, STEEL); B(0.06, 0.5, 0.05, u, 0.72, 0.3, STEEL, 0.2); } };
      bench(-1.6, -9.3, 0); bench(8.4, -9.3, 0); bench(15.3, -2.8, -HP); bench(15.3, 5.4, -HP);
      // табличка «что видно»
      for (const q of [-0.62, 0.62]) K.rod(0.03, 5.9 + q, 0.08, -9.9, 5.9 + q, 0.98, -9.9, STEEL); K.box(1.5, 0.05, 1.02, 5.9, 1.05, -9.85, STEEL, 0, 0.6); S.push(sign('map', 0.98, 5.9, 1.085, -9.83, 0, -HP + 0.6));
      // киоск с кофе, навес и высокие столики
      { const x = -13.4, z = -7.2; K.box(4.6, 0.16, 2.9, x, 0.14, z, 0x6d675d); K.box(4.4, 2.6, 0.12, x, 1.5, z - 1.3, 0x2b3136); for (const q of [-1, 1]) K.box(0.12, 2.6, 2.6, x + q * 2.15, 1.5, z, 0x2b3136); K.box(4.4, 1.05, 0.12, x, 0.74, z + 1.25, WOOD); for (let i = 0; i < 14; i++) K.box(0.03, 1.02, 0.02, x - 2.05 + i * 0.315, 0.74, z + 1.32, 0x6d4a2b); K.box(4.5, 0.07, 0.5, x, 1.29, z + 1.4, 0xd8d2c4); K.box(4.9, 0.16, 3.9, x, 2.88, z + 0.45, 0x23282c); G.push(new THREE.BoxGeometry(4, 0.03, 0.1).translate(x, 2.78, z + 1.9), new THREE.BoxGeometry(3.6, 0.03, 0.1).translate(x, 2.78, z - 0.4)); S.push(sign('cafe', 0.74, x, 3.36, z + 2.3)); K.box(3.6, 0.8, 0.06, x, 3.36, z + 2.25, 0x20262b); S.push(sign('menu', 1.2, x + 1.3, 2.05, z - 1.22));
        K.box(0.62, 0.5, 0.5, x - 1.2, 1.57, z + 0.7, 0xc9ccd0); K.box(0.5, 0.1, 0.3, x - 1.2, 1.4, z + 1, 0x33383d); K.box(3.8, 0.06, 0.4, x, 1.75, z - 1.05, WOOD); for (let i = 0; i < 9; i++) K.cyl(0.05, 0.06, 0.16, x - 1.7 + i * 0.27, 1.78, z - 1.05, [0xf4f1ee, 0xe0a03c, 0x6b3f2a][i % 3], 10); K.box(0.55, 0.4, 0.42, x + 0.3, 1.52, z + 1.05, 0xe9eef0);
        for (const [a, b] of [[-8.6, -6.3], [-9.2, -9]]) { K.cyl(0.24, 0.24, 0.04, a, 0.08, b, STEEL, 16); K.cyl(0.035, 0.035, 1.02, a, 0.1, b, STEEL, 10); K.cyl(0.36, 0.36, 0.045, a, 1.12, b, WOOD, 20); for (const q of [0.4, 2.5, 4.6]) { const u = a + Math.cos(q) * 0.62, v = b + Math.sin(q) * 0.62; K.cyl(0.16, 0.16, 0.03, u, 0.08, v, STEEL, 12); K.cyl(0.025, 0.025, 0.66, u, 0.1, v, STEEL, 8); K.cyl(0.17, 0.17, 0.06, u, 0.76, v, 0x2b3136, 14); } K.cyl(0.045, 0.035, 0.11, a + 0.1, 1.165, b - 0.08, 0xf4f1ee, 10); }
        K.cyl(0.24, 0.2, 0.75, -10.3, 0.08, -4.6, 0x33383d, 14); }
      // парковые светильники
      for (const [x, z] of [[-16.2, 0.4], [-16.2, 7.6], [16.2, 7.6], [16.2, -10.2], [-5.4, -10.2]]) { K.cyl(0.075, 0.05, 3.9, x, 0.08, z, 0x23282c, 12); K.cyl(0.19, 0.19, 0.05, x, 4.16, z, 0x23282c, 16); G.push(new THREE.CylinderGeometry(0.15, 0.15, 0.2, 16).translate(x, 4.05, z)); P.push(new THREE.PlaneGeometry(9, 9).rotateX(-HP).translate(clamp(x, -12.6, 12.6), 0.095, clamp(z, -6.6, 5))); }
      const gl = mat('lookglass', { color: 0xcfe3e6, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.2, envMapIntensity: 1.4, depthWrite: false });
      return [[mergeGeometries(A.map(g => g.toNonIndexed())), asph()], [mergeGeometries(T), tile()], K.out(), [mergeGeometries(K.B), H.leaves()], [mergeGeometries(S), atlas()], [mergeGeometries(G.map(g => g.toNonIndexed())), H.night('lotlamp', 0xffe2ae, 2.6)], [mergeGeometries(L), gl], [mergeGeometries(P), glow()]];
    } },
    PROPS: { e_look: { n: 'Смотровая с террасой', c: 'bld', make: 'look', lot: 'look', bld: true, full: true } },
  };
}

// ---------- в городе игрока: одна смотровая на вершине у вантового моста ----------
const SITE = [-1735.5, -1480, -0.1];
export function lookUp(ed, T) {
  const [x, z, r] = SITE, W = [...ed.objs.list.values()], c = Math.cos(r), s = Math.sin(r); if (W.some(o => o.k === 'e_look') || ed.roads.surf(x + s * (LOOK.hd + 3), z + c * (LOOK.hd + 3)) == null) return 0;
  const gone = []; for (const o of W) { const dx = o.x - x, dz = o.z - z, a = dx * c - dz * s, b = dx * s + dz * c; if (a < -LOOK.hw - 2.5 || a > LOOK.hw + 7 || b < -LOOK.hd - 6 || b > LOOK.hd + 1) continue; if (T.NAT[o.k] || T.PROP[o.k]?.c === 'nat') gone.push(o); else return 0; }
  ed.push(); for (const o of gone) ed.objs.remove(o.i); ed.objs.add({ i: ed.oid++, k: 'e_look', x, z, r, s: 0, w: 0, d: 0, f: 0, sc: 1, v: 0 }); ed.objs.propsDirty = ed.objs.treesDirty = true; ed.changed(); return 1;
}
