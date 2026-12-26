import * as THREE from 'three';

// Вырезание дверей: треугольники на границе проёма режем точно по контуру (новые вершины получают
// все атрибуты по интерполяции), целые — просто раскладываем. Плюс торцы двери, проём и обшивка.

const FINE = 0.05;   // мельче не дробим: внутри такого треугольника граница почти прямая

// расстояние до контура в плоскости борта: внутри — отрицательное
function sdf(P, z, y) {
  let d = 1e9, ins = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [zi, yi] = P[i], [zj, yj] = P[j], ez = zj - zi, ey = yj - yi, wz = z - zi, wy = y - yi, t = Math.max(0, Math.min(1, (wz * ez + wy * ey) / (ez * ez + ey * ey || 1))), dz = wz - ez * t, dy = wy - ey * t;
    d = Math.min(d, dz * dz + dy * dy); if ((yi > y) !== (yj > y) && z < (zj - zi) * (y - yi) / (yj - yi) + zi) ins = !ins;
  }
  return ins ? -Math.sqrt(d) : Math.sqrt(d);
}

export function cutter(doors) {
  const box = doors.map(d => { const z = d.P.map(p => p[0]), y = d.P.map(p => p[1]); return [Math.min(...z), Math.max(...z), Math.min(...y), Math.max(...y)]; });
  return (g, M) => {
    const src = g.attributes, N = src.position.count, names = Object.keys(src), ext = names.map(() => []), V = [], v = new THREE.Vector3(), dist = doors.map(() => new Map()); let add = 0;
    // чтение сырых чисел: атрибуты бывают сжатые и вперемешку
    const rd = names.map((k, q) => { const a = src[k], n = a.itemSize, il = a.isInterleavedBufferAttribute, arr = il ? a.data.array : a.array, st = il ? a.data.stride : n, of = il ? a.offset : 0; return (i, c) => i < N ? arr[i * st + of + c] : ext[q][(i - N) * n + c]; });
    const at = i => V[i] || (v.fromBufferAttribute(src.position, i).applyMatrix4(M), V[i] = [v.x, v.y, v.z]);
    const D = (k, i) => { let r = dist[k].get(i); if (r === undefined) { const p = at(i), b = box[k]; const far = Math.max(b[0] - p[2], p[2] - b[1], b[2] - p[1], p[1] - b[3]); r = far > 0.3 ? far : sdf(doors[k].P, p[2], p[1]); dist[k].set(i, r); } return r; };
    const mix = (a, b, t) => {
      names.forEach((k, q) => {
        const n = src[k].itemSize, dir = k === 'normal' || k === 'tangent'; let u = t;
        if (dir) { let dot = 0, la = 0, lb = 0; for (let c = 0; c < 3; c++) { const x = rd[q](a, c), y = rd[q](b, c); dot += x * y; la += x * x; lb += y * y; } if (dot < -0.5 * Math.sqrt(la * lb) || !la || !lb) u = la >= lb ? 0 : 1; }   // встречные нормали посередине дают ноль и чёрную точку
        for (let c = 0; c < n; c++) ext[q].push(dir && c === 3 ? rd[q](u > 0.5 ? b : a, 3) : rd[q](a, c) * (1 - u) + rd[q](b, c) * u);
      });
      const A = at(a), B = at(b), i = N + add++; V[i] = [0, 1, 2].map(c => A[c] * (1 - t) + B[c] * t); return i;
    };
    const len = (a, b) => { const p = at(a), q = at(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
    // делим треугольник дверью k: внутреннее — в корзину, наружное отдаём дальше
    function clip(k, a, b, c, inn, rest) {
      const da = D(k, a), db = D(k, b), dc = D(k, c), ab = len(a, b), bc = len(b, c), ca = len(c, a), m = Math.max(ab, bc, ca), lo = Math.min(da, db, dc), hi = Math.max(da, db, dc);
      if (lo > m * 0.6 || (lo >= 0 && m < FINE)) return rest(a, b, c);
      if (hi < -m * 0.6 || (hi <= 0 && m < FINE)) { inn.push(a, b, c); return; }
      if (m > FINE) { if (m === ab) { const x = mix(a, b, 0.5); clip(k, a, x, c, inn, rest); clip(k, x, b, c, inn, rest); } else if (m === bc) { const x = mix(b, c, 0.5); clip(k, a, b, x, inn, rest); clip(k, a, x, c, inn, rest); } else { const x = mix(c, a, 0.5); clip(k, a, b, x, inn, rest); clip(k, x, b, c, inn, rest); } return; }
      const n = (da < 0) + (db < 0) + (dc < 0), odd = n === 1 ? x => x < 0 : x => x >= 0; let p = a, q = b, r = c, dp = da, dq = db, dr = dc;   // p — вершина, которая одна по свою сторону
      if (odd(db)) [p, q, r, dp, dq, dr] = [b, c, a, db, dc, da]; else if (odd(dc)) [p, q, r, dp, dq, dr] = [c, a, b, dc, da, db];
      const x = mix(p, q, dp / (dp - dq)), y = mix(p, r, dp / (dp - dr)), one = n === 1;
      const I = (...t) => inn.push(...t); (one ? I : rest)(p, x, y); (one ? rest : I)(x, q, r); (one ? rest : I)(x, r, y);
    }
    return {
      tri(a, b, c, whole, out) {
        const x = at(a)[0] + at(b)[0] + at(c)[0], ks = doors.map((d, k) => k).filter(k => Math.sign(x) === doors[k].sx);
        if (whole) { out[3 + (ks[whole - 1] ?? ks[0])].push(a, b, c); return; }   // обшивка, динамики, ручки, зеркало — целиком с дверью: 1 — передняя, 2 — задняя
        const go = (n, a, b, c) => { if (n === ks.length) out[0].push(a, b, c); else clip(ks[n], a, b, c, out[3 + ks[n]], (a, b, c) => go(n + 1, a, b, c)); }; go(0, a, b, c);
      },
      attributes() {
        if (!add) return src; const o = {};
        // сжатые целые переводим в дробные: округление новых точек давало бы щели вдоль старых рёбер
        names.forEach((k, q) => { const a = src[k], n = a.itemSize, arr = a.isInterleavedBufferAttribute ? a.data.array : a.array, m = !a.normalized || /Float/.test(arr.constructor.name) ? 1 : { Int8Array: 127, Uint8Array: 255, Int16Array: 32767, Uint16Array: 65535 }[arr.constructor.name] || 1, r = new Float32Array((N + add) * n); for (let i = 0; i < N; i++) for (let c = 0; c < n; c++) r[i * n + c] = rd[q](i, c) / m; for (let i = 0; i < ext[q].length; i++) r[N * n + i] = ext[q][i] / m; o[k] = new THREE.BufferAttribute(r, n); });
        return o;
      },
    };
  };
}

const mat = (c, r, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, side: THREE.DoubleSide });
let K = null; const mats = () => K ||= { rubber: mat('#0b0b0c', 0.75), skin: mat('#1b1a1b', 0.62), soft: mat('#2a2829', 0.8), metal: mat('#b9bdc2', 0.28, 1) };

// лента вдоль контура: от глубины a до глубины b (внутрь машины)
function band(P, sx, a, b, use) {
  const v = [], ix = [], n = P.length;
  for (let i = 0; i < n; i++) { const p = P[i], q = P[(i + 1) % n]; if (!use(p, q)) continue; const k = v.length / 3; for (const [r, d] of [[p, a], [q, a], [q, b], [p, b]]) v.push(sx * (r[2] - d), r[1], r[0]); ix.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(v.length / 3 * 2), 2)); g.setAttribute('uv1', g.attributes.uv); g.setIndex(ix); g.computeVertexNormals(); return g;
}

// стойка между дверями: плоскость чуть глубже дверей и бока внутрь салона
function pillar(P, sx, use) {
  const v = [], ix = []; P.forEach((p, i) => { const q = P[(i + 1) % P.length]; if (!use(p, q)) return; const [a, b] = p[1] < q[1] ? [p, q] : [q, p], w = 0.05; let k = v.length / 3;
    for (const [z0, z1, d0, d1] of [[-w, w, 0.075, 0.075], [-w, -w, 0.075, 0.17], [w, w, 0.075, 0.17]]) { for (const [r, z, d] of [[a, z0, d0], [a, z1, d1], [b, z1, d1], [b, z0, d0]]) v.push(sx * (r[2] - d), r[1], r[0] + z); ix.push(k, k + 1, k + 2, k, k + 2, k + 3); k += 4; } });
  if (!ix.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(v.length / 3 * 2), 2)); g.setAttribute('uv1', g.attributes.uv); g.setIndex(ix); g.computeVertexNormals(); return g;
}

// торцы двери и проёма, внутренняя обшивка
// nb — соседняя дверь того же борта: на общем шве вместо торца рисуем стойку кузова
export function doorShells(d, paint, nb) {
  const k = mats(), sx = d.sx, [a, b] = d.belt, hi = p => p[1] - (a + b * p[0]), P = d.P, own = [], low = (p, q) => hi(p) + hi(q) < 0.02, up = (p, q) => !low(p, q);
  const top = Math.max(...P.map(p => p[1])), open = a > 5, seam = p => !!nb && nb.P.some((q, i) => { const r = nb.P[(i + 1) % nb.P.length], ez = r[0] - q[0], ey = r[1] - q[1], t = Math.max(0, Math.min(1, ((p[0] - q[0]) * ez + (p[1] - q[1]) * ey) / (ez * ez + ey * ey || 1))); return Math.hypot(p[0] - q[0] - ez * t, p[1] - q[1] - ey * t) < 0.03; });
  // у открытых машин над дверью кузова нет; между дверями — стойка
  const S = P.map(seam), si = new Map(P.map((p, i) => [p, S[i]])), jam = f => (p, q) => f(p, q) && !(si.get(p) && si.get(q)) && !(open && (p[1] + q[1]) / 2 > top - 0.3 && Math.abs(p[1] - q[1]) < Math.abs(p[0] - q[0]));
  const door = new THREE.Group(), jamb = new THREE.Group(), put = (g, m, to) => { const o = new THREE.Mesh(g, m); o.receiveShadow = true; own.push(g); to.add(o); return o; };
  // дверь чуть меньше проёма
  const cz = P.reduce((s, p) => s + p[0], 0) / P.length, cy = P.reduce((s, p) => s + p[1], 0) / P.length, In = P.map(p => { const l = Math.hypot(p[0] - cz, p[1] - cy); return [p[0] - (p[0] - cz) / l * 0.003, p[1] - (p[1] - cy) / l * 0.003, p[2]]; });
  put(band(In, sx, 0.002, 0.06, low), paint || k.rubber, door); put(band(In, sx, 0.055, 0.075, low), k.rubber, door);
  put(band(P, sx, 0.002, 0.1, jam(low)), paint || k.rubber, jamb); put(band(P, sx, 0.1, 0.16, jam(low)), k.rubber, jamb);
  for (const [f, m] of [[low, paint || k.rubber], [up, k.rubber]]) { const g = pillar(P, sx, (p, q) => f(p, q) && si.get(p) && si.get(q)); if (g) put(g, m, jamb); }
  if (d.frame) { put(band(In, sx, 0.002, 0.03, up), k.rubber, door); put(band(P, sx, 0.002, 0.06, jam(up)), k.rubber, jamb); }
  // обшивка изнутри: у моделей со своей она скрыта за родной, у остальных закрывает голый металл
  const L = In.filter(p => hi(p) < 0.0), lz = L.map(p => p[0]), z0 = Math.min(...lz), z1 = Math.max(...lz);
  if (L.length > 4) {
    const sh = [...L], v = [];
    const tri = THREE.ShapeUtils.triangulateShape(sh.map(p => new THREE.Vector2(p[0], p[1])), []); for (const p of sh) v.push(sx * (p[2] - 0.062), p[1], p[0]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(tri.flat()); g.computeVertexNormals(); put(g, k.skin, door);
  }
  door.position.set(-d.pivot.position.x, 0, -d.pivot.position.z); door.visible = jamb.visible = false;
  return { door, jamb, dispose: () => own.forEach(g => g.dispose()) };
}
