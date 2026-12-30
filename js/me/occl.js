// Что закрыто домами. Глухие части зданий района известны заранее (js/tc/occdata.js, tools/tashkent/occl): контур в плане и высота.
// Вокруг камеры строится «горизонт»: для каждого направления и расстояния — какой высоты то, что стоит ближе. Предмет, чей верх ниже горизонта
// по всей ширине, из-за домов не виден — его можно не рисовать, картинка от этого не меняется.
// Контуры взяты с запасом внутрь на 3 м, а горизонтов два — от камеры и чуть впереди по ходу, поэтому ответ верен, пока камера не отъехала на ZR от этого отрезка.
import { SH } from './lod.js';
const B = 1024, ST = Math.PI * 2 / B, RD = [], ZR = 2, LOW = -1e6; for (let d = 14; d < 1400; d *= 1.14) RD.push(d);
const NR = RD.length, L14 = Math.log(1.14), CS = new Float32Array(B), SN = new Float32Array(B); for (let i = 0; i < B; i++) { CS[i] = Math.cos(i * ST); SN[i] = Math.sin(i * ST); }
const ring = d => { let r = Math.min(NR - 1, Math.floor(Math.log(d / 14) / L14)); while (r >= 0 && RD[r] > d) r--; return r; };
const EX = new Float32Array(B * 3), EN = new Float32Array(B * 3), VX = new Float32Array(B * 3), VN = new Float32Array(B * 3), T = [0, 0, 0, 0];
class Sky {   // горизонт из одной точки
  constructor() { this.H = new Float32Array(NR * B); this.n = 0; this.x = this.y = this.z = 1e9; }
  build(L, x, y, z) {
    const H = this.H; if (this.n) H.fill(LOW); else if (this.n === 0 && !this.i) { H.fill(LOW); this.i = 1; } this.x = x; this.y = y; this.z = z; this.n = 0;
    for (const o of L) {
      const bx = Math.max(o.x0 - x, 0, x - o.x1), bz = Math.max(o.z0 - z, 0, z - o.z1), bd = bx * bx + bz * bz; if (bd > 3.6e5) continue; const P = o.P, n = P.length; if (bd < 81 && close(P, x, z)) continue;
      let px = P[n - 2] - x, pz = P[n - 1] - z, a = Math.atan2(pz, px) / ST + B * 1.5, lo = 1e9, hi = -1e9; const a0 = a; let i0 = Math.floor(a), pd = Math.hypot(px, pz); T.length = 0;
      // углы вершин подряд, без скачка через ±180°
      for (let k = 0; k < n; k += 2) { const qx = P[k] - x, qz = P[k + 1] - z; let b = Math.atan2(qz, qx) / ST + B * 1.5; while (b - a > B / 2) b -= B; while (b - a < -B / 2) b += B; T.push(a, b); lo = Math.min(lo, b); hi = Math.max(hi, b); a = b; }
      if (lo < 0 || hi >= B * 3 || hi - lo > B * 0.6) continue; const l = Math.floor(lo), h = Math.ceil(hi); for (let i = l; i <= h; i++) { EX[i] = VX[i] = 0; EN[i] = VN[i] = 1e9; }
      for (let k = 0, j = 0; k < n; k += 2, j += 2) {
        const qx = P[k] - x, qz = P[k + 1] - z, ex = qx - px, ez = qz - pz, a1 = T[j], b1 = T[j + 1], cr = px * ez - pz * ex, i1 = Math.floor(b1), d = Math.hypot(qx, qz); if (d > VX[i1]) VX[i1] = d; if (d < VN[i1]) VN[i1] = d;
        for (let i = Math.ceil(Math.min(a1, b1)), e = Math.floor(Math.max(a1, b1)); i <= e; i++) { const u = (i + B * 1.5) % B | 0, w = CS[u] * ez - SN[u] * ex; if (Math.abs(w) < 1e-6) continue; const t = cr / w; if (t > EX[i]) EX[i] = t; if (t < EN[i]) EN[i] = t; } px = qx; pz = qz; }
      const up = o.h - y; let any = false; for (let i = l; i < h; i++) { if (!EX[i] || !EX[i + 1]) continue; const f = Math.max(EX[i], EX[i + 1], VX[i]), s = up > 0 ? up / f : up / Math.max(1, Math.min(EN[i], EN[i + 1], VN[i])); if (f > 1200) continue; const r = f <= 14 ? 0 : ring(f) + 1; if (r >= NR) continue; const q = r * B + (i + B * 1.5) % B | 0; if (s > H[q]) H[q] = s; any = true; } if (any) this.n++;
    }
    if (this.n) for (let q = B; q < NR * B; q++) if (H[q - B] > H[q]) H[q] = H[q - B];
  }
  // закрыт ли сектор углов a..b на расстоянии от n до f, если верх на высоте t
  shut(a, b, n, f, t) { const r = ring(n); if (r < 0) return false; const H = this.H, o = r * B, up = t - this.y, s = up > 0 ? up / n : up / f; for (let i = Math.floor(a / ST), e = Math.floor(b / ST); i <= e; i++) if (H[o + (i + B * 4) % B] <= s) return false; return true; }
  ball(x, z, r, t) { const dx = x - this.x, dz = z - this.z, d = Math.hypot(dx, dz); if (d - r < 14) return false; const a = Math.atan2(dz, dx), h = Math.asin(r / d); return this.shut(a - h, a + h, d - r, d + r, t); }
  box(b) {
    const x = this.x, z = this.z, m = b.min, M = b.max, nx = Math.max(m.x - x, 0, x - M.x), nz = Math.max(m.z - z, 0, z - M.z), n = Math.hypot(nx, nz); if (n < 14) return false; const c = Math.atan2((m.z + M.z) / 2 - z, (m.x + M.x) / 2 - x); let lo = 0, hi = 0, f = 0;
    for (let k = 0; k < 4; k++) { const dx = (k & 1 ? M.x : m.x) - x, dz = (k & 2 ? M.z : m.z) - z; let a = Math.atan2(dz, dx) - c; if (a > Math.PI) a -= Math.PI * 2; if (a < -Math.PI) a += Math.PI * 2; lo = Math.min(lo, a); hi = Math.max(hi, a); f = Math.max(f, Math.hypot(dx, dz)); } return this.shut(c + lo, c + hi, n, f, M.y);
  }
}
// ближе 9 м к глухой части (это около 5 м от стены) — не закрывает: камера могла зайти в сам дом
function close(P, x, z) { let c = false; for (let i = 0, j = P.length - 2; i < P.length; j = i, i += 2) { const ax = P[j], az = P[j + 1], bx = P[i], bz = P[i + 1], ex = bx - ax, ez = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))), dx = ax + ex * t - x, dz = az + ez * t - z; if (dx * dx + dz * dz < 81) return true; if ((az > z) !== (bz > z) && x < ex * (z - az) / ez + ax) c = !c; } return c; }

export class Occl {
  constructor(D) { this.on = true; this.gen = 0; this.L = D.map(a => { const P = new Float32Array(a.length - 1); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 1; i < a.length; i++) { const v = P[i - 1] = a[i] / 5; if (i & 1) { x0 = Math.min(x0, v); x1 = Math.max(x1, v); } else { z0 = Math.min(z0, v); z1 = Math.max(z1, v); } } return { h: a[0] / 10, P, x0, x1, z0, z1 }; }); this.A = new Sky(); this.F = new Sky(); this.zn = null; this.p = null; this.hid = new Set(); }
  // каждый кадр: горизонт заново, если камера ушла от прежнего места. dt — для скорости камеры
  tick(c, dt) {
    const p = this.p, x = c.x, y = c.y, z = c.z; let vx = 0, vz = 0; if (p && dt > 0) { vx = (x - p.x) / dt; vz = (z - p.z) / dt; if (Math.hypot(vx, vz) > 120) vx = vz = 0; } this.p = { x, y, z }; const Z = this.zn; if (Z && Math.hypot(x - Z.x, y - Z.y, z - Z.z) < 1.3) return Z;
    if (Z && inZone(Z, x, y, z) && Z.k > 0 && (x - Z.x) * Z.ux + (z - Z.z) * Z.uz < Z.k * 0.5) return Z;
    const v = Math.hypot(vx, vz), k = Math.min(9, v * 0.3); this.A.build(this.L, x, y, z); if (k > 0.8 && this.A.n) { this.F.build(this.L, x + vx / v * k, y, z + vz / v * k); this.two = true; } else this.two = false; this.gen++;
    return this.zn = { x, y, z, k: this.two ? k : 0, ux: v ? vx / v : 0, uz: v ? vz / v : 0 };
  }
  ball(x, z, r, t) { return this.on && this.A.n > 0 && this.A.ball(x, z, r, t) && (!this.two || this.F.ball(x, z, r, t)); }
  box(b) { return this.on && this.A.n > 0 && this.A.box(b) && (!this.two || this.F.box(b)); }
  // сетка закрыта: в кадр не идёт, но тень от неё остаётся
  hide(m, h) { if (h === this.hid.has(m)) return; if (h) { this.hid.add(m); if (m.castShadow) SH.add(m); m.visible = false; } else { this.hid.delete(m); SH.delete(m); delete m.userData.on; m.visible = true; } }
  dispose() { for (const m of [...this.hid]) this.hide(m, false); }
}
// камера ещё там, для чего посчитан горизонт
export function inZone(Z, x, y, z) { const t = Math.max(0, Math.min(Z.k, (x - Z.x) * Z.ux + (z - Z.z) * Z.uz)); return Math.hypot(x - Z.x - Z.ux * t, y - Z.y, z - Z.z - Z.uz * t) < ZR; }
