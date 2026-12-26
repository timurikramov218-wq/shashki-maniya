// Лодки и яхты гавани: готовые модели из открытого архива (набор models/boats.glb — tools/pf/kit.mjs; авторы — в подвале index.html).
// Все качаются на волне. Нос смотрит в +z, вода — y = 0. Швартовый буй — свой.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { live } from './anim.js';

// имя в наборе → размах качки: подъём, наклон
const SEA = { yacht: [0.05, 0.004], yacht2: [0.05, 0.005], cruise: [0, 0], gozzo: [0.045, 0.026], row: [0.045, 0.035], yamaha: [0.045, 0.02], rib: [0.045, 0.022], fisher: [0.05, 0.018], sport: [0.05, 0.013], irwin: [0.05, 0.012], sail: [0.05, 0.008] };
// открытые лодки: дно ниже воды, и вода была бы видна внутри. Невидимая крышка по обводу корпуса на уровне воды закрывает её; [полуширина корпуса, корма, нос]
const LID = { gozzo: [1.02, -2.9, 3.3], row: [0.72, -1.9, 1.95], yamaha: [1.15, -2.9, 3.4], rib: [1.2, -3.1, 3.7], fisher: [1.5, -4.4, 4.6] };
function hull(P, hw, z0, z1) {
  const y = 0.07, Q = []; for (const [g] of P) { const p = g.attributes.position, I = g.index?.array, n = I ? I.length : p.count, V = i => { const k = I ? I[i] : i; return [p.getX(k), p.getY(k), p.getZ(k)]; }; for (let i = 0; i < n; i += 3) { const t = [V(i), V(i + 1), V(i + 2)]; for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3]; if ((a[1] < y) !== (b[1] < y)) { const f = (y - a[1]) / (b[1] - a[1]), x = a[0] + (b[0] - a[0]) * f, z = a[2] + (b[2] - a[2]) * f; if (Math.abs(x) < hw && z > z0 && z < z1) Q.push([x, z]); } } } }
  Q.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const half = L => { const H = []; for (const q of L) { while (H.length > 1 && (H[H.length - 1][0] - H[H.length - 2][0]) * (q[1] - H[H.length - 2][1]) - (H[H.length - 1][1] - H[H.length - 2][1]) * (q[0] - H[H.length - 2][0]) <= 0) H.pop(); H.push(q); } H.pop(); return H; }, H = [...half(Q), ...half(Q.slice().reverse())], s = 0.985, v = [], I = []; for (const [x, z] of H) v.push(x * s, y, z * s); for (let i = 1; i + 1 < H.length; i++) I.push(0, i + 1, i); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(v.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(H.length * 2), 2)); g.setIndex(I); return g;
}
export function boats({ Kit, mat, raw, fuse }) {
  // лак и стекло блестят, дерево и ткань — нет; плоские краски одной лодки сливаются в одну часть
  const ship = name => {
    const L = raw('boats', name); if (!L) return null; const [A, R] = SEA[name.replace(/\d$/, '')] || SEA[name];
    for (const [, m] of L) { if (/glass/i.test(m.name)) { m.transparent = true; m.depthWrite = false; m.opacity = Math.min(0.55, Math.max(0.3, m.opacity)); m.roughness = 0.05; m.envMapIntensity = 1.3; } else m.envMapIntensity = 0.85; }
    const P = fuse(L, 'bt-' + name); const lid = LID[name.replace(/\d$/, '')]; if (lid) P.push([hull(P, ...lid), mat('bt-lid', { color: 0x000000, colorWrite: false, transparent: true, depthWrite: true })]); if (A) for (const [, m] of P) live(m, 'bob', [0, 0, 0], [A, R]); return P;
  };
  const MAKE = { boat: null };
  const one = (id, L) => { MAKE['bt_' + id] = o => ship(L[(o.v || 0) % L.length]); return L.length; };
  MAKE.mbuoy = o => { const v = o.v % 2, M = new Kit(), c = [0xe2571f, 0xf0eee6][v]; M.add(new THREE.SphereGeometry(0.3, 24, 16).scale(1, 0.92, 1).translate(0, 0.1, 0), c); M.add(new THREE.SphereGeometry(0.303, 24, 3, 0, 6.2832, 1.35, 0.35).scale(1, 0.92, 1).translate(0, 0.1, 0), v ? 0x2a4d7a : 0xe9e7df); M.add(new THREE.TorusGeometry(0.07, 0.014, 6, 14).translate(0, 0.44, 0), 0x9aa0a4); return [[mergeGeometries(M.L), live(mat('bt-buoy', { vertexColors: true, roughness: 0.55 }), 'bob', [0, 0, 0], [0.05, 0.12])]]; };
  const P = (n, id, L, vn, d1 = 45, lod = [0.5, 0.004]) => ({ n, c: 'water', make: 'bt_' + id, kit: 'boats', v: one(id, L), vn, water: true, ...(lod ? { lod } : {}), d1 }); delete MAKE.boat;
  return { MAKE, PROPS: {
    b_gozzo: { ...P('Гоццо', 'gozzo', ['gozzo0', 'gozzo1', 'gozzo2', 'gozzo3'], ['голубая', 'зелёная', 'синяя', 'красная']), sc: [0.7, 1.4, 1] }, b_row: { ...P('Вёсельная лодка', 'row', ['row'], ['деревянная'], 45, undefined), sc: [0.7, 1.4, 1] },
    b_open: { ...P('Катер', 'open', ['yamaha', 'sport'], ['открытый', 'спортивный'], 40, [0.22, 0.015]), sc: [0.7, 1.4, 1] }, b_rib: { ...P('Надувная лодка', 'rib', ['rib'], ['чёрная']), sc: [0.7, 1.4, 1] }, b_fish: { ...P('Рыбацкий баркас', 'fish', ['fisher'], ['синий']), sc: [0.7, 1.4, 1] },
    b_sloop: { ...P('Парусная яхта', 'sloop', ['irwin'], ['белая'], 60, [0.25, 0.012]), sc: [0.7, 1.5, 1] }, b_schoon: { ...P('Старинный парусник', 'sail', ['sail'], ['под парусами'], 110, [0.4, 0.004]), sc: [0.7, 1.4, 1] },
    b_yacht2: { ...P('Моторная яхта 28 м', 'yacht2', ['yacht2'], ['белая'], 100, [0.3, 0.005]), sc: [0.7, 1.4, 1] }, b_myacht: { ...P('Моторная яхта 40 м', 'myacht', ['yacht'], ['белая'], 400, [0.6, 0.002]), sc: [0.7, 1.5, 1] }, b_cruise: P('Круизный лайнер', 'cruise', ['cruise'], ['белый'], 420, [0.4, 0.002]),
    b_mbuoy: { n: 'Швартовый буй', c: 'water', make: 'mbuoy', v: 2, vn: ['оранжевый', 'белый'], water: true },
  } };
}
