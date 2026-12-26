// Сжатие картинок в формат видеокарты (ASTC 4×4 на айпаде и айфоне, BC7 на компьютере): 8 бит на точку вместо 32, без лишней загрузки из сети.
// Работает в отдельном потоке. Если после сжатия картинка заметно отличается от исходной — остаётся исходная.
export function texWorker() {
  const B = new Float32Array(48), T = new Float32Array(16), W = new Uint8Array(16), WA = [0, 9, 18, 27, 37, 46, 55, 64], WB = [0, 4, 9, 13, 17, 21, 26, 30, 34, 38, 43, 47, 51, 55, 60, 64], cl = v => v < 0 ? 0 : v > 255 ? 255 : v;
  const U = new Uint8Array(16); let sq = 0, bad = 0;
  // блок 4×4 → две опорные точки цвета и доли: главная ось разброса, затем уточнение методом наименьших квадратов
  function fit(n) {
    let r = 0, g = 0, b = 0; for (let i = 0; i < 48; i += 3) { r += B[i]; g += B[i + 1]; b += B[i + 2]; } r /= 16; g /= 16; b /= 16;
    let rr = 0, rg = 0, rb = 0, gg = 0, gb = 0, bb = 0; for (let i = 0; i < 48; i += 3) { const x = B[i] - r, y = B[i + 1] - g, z = B[i + 2] - b; rr += x * x; rg += x * y; rb += x * z; gg += y * y; gb += y * z; bb += z * z; }
    let x = 1, y = 1, z = 1; if (rr >= gg && rr >= bb) { x = rr; y = rg; z = rb; } else if (gg >= bb) { x = rg; y = gg; z = gb; } else { x = rb; y = gb; z = bb; }
    for (let k = 0; k < 4; k++) { const m = Math.max(Math.abs(x), Math.abs(y), Math.abs(z)); if (m < 1e-9) { x = y = z = 1; break; } x /= m; y /= m; z /= m; const u = x * rr + y * rg + z * rb, v = x * rg + y * gg + z * gb, w = x * rb + y * gb + z * bb; x = u; y = v; z = w; }
    const L = Math.hypot(x, y, z) || 1; if (L > 1e-9) { x /= L; y /= L; z /= L; } let lo = 1e9, hi = -1e9; for (let i = 0, k = 0; k < 16; k++, i += 3) { const t = (B[i] - r) * x + (B[i + 1] - g) * y + (B[i + 2] - b) * z; T[k] = t; if (t < lo) lo = t; if (t > hi) hi = t; }
    let a0 = r + x * lo, a1 = g + y * lo, a2 = b + z * lo, b0 = r + x * hi, b1 = g + y * hi, b2 = b + z * hi; const d = hi - lo;
    if (d > 2) { let aa = 0, ab = 0, bB = 0, p0 = 0, p1 = 0, p2 = 0, q0 = 0, q1 = 0, q2 = 0; for (let i = 0, k = 0; k < 16; k++, i += 3) { const w = Math.round((T[k] - lo) / d * n) / n, v = 1 - w; aa += v * v; ab += v * w; bB += w * w; p0 += v * B[i]; p1 += v * B[i + 1]; p2 += v * B[i + 2]; q0 += w * B[i]; q1 += w * B[i + 1]; q2 += w * B[i + 2]; }
      const D = aa * bB - ab * ab; if (D > 1e-4) { a0 = (p0 * bB - q0 * ab) / D; a1 = (p1 * bB - q1 * ab) / D; a2 = (p2 * bB - q2 * ab) / D; b0 = (q0 * aa - p0 * ab) / D; b1 = (q1 * aa - p1 * ab) / D; b2 = (q2 * aa - p2 * ab) / D; } }
    if (a0 + a1 + a2 > b0 + b1 + b2) { let t = a0; a0 = b0; b0 = t; t = a1; a1 = b1; b1 = t; t = a2; a2 = b2; b2 = t; }
    U[0] = cl(a0) + 0.5; U[1] = cl(b0) + 0.5; U[2] = cl(a1) + 0.5; U[3] = cl(b1) + 0.5; U[4] = cl(a2) + 0.5; U[5] = cl(b2) + 0.5;
  }
  function weigh(n, WT) {
    const r = U[0], g = U[2], b = U[4], x = U[1] - r, y = U[3] - g, z = U[5] - b, l = x * x + y * y + z * z, k = l ? n / l : 0; let e = 0;
    for (let i = 0, j = 0; j < 16; j++, i += 3) { let w = ((B[i] - r) * x + (B[i + 1] - g) * y + (B[i + 2] - b) * z) * k + 0.5 | 0; if (w < 0) w = 0; else if (w > n) w = n; W[j] = w; const t = WT[w] / 64, u = r + x * t - B[i], v = g + y * t - B[i + 1], q = b + z * t - B[i + 2]; e += u * u + v * v + q * q; }
    sq += e; if (e > 48 * 200) bad++;
  }
  function astc(O, o) {
    fit(7); if (U[0] + U[2] + U[4] > U[1] + U[3] + U[5]) for (let i = 0; i < 6; i += 2) { const t = U[i]; U[i] = U[i + 1]; U[i + 1] = t; } weigh(7, WA);
    // режим 0x53 (сетка 4×4, доли по 3 бита), одна пара цветов RGB по 8 бит с 17-го бита, доли — с конца блока задом наперёд
    const v = 8 << 13; O[o] = 0x53; O[o + 1] = v >> 8 & 0xff; let acc = v >> 16 & 1, n = 1, q = o + 2; for (let i = 0; i < 6; i++) { acc |= U[i] << n; O[q++] = acc & 0xff; acc >>= 8; } O[q++] = acc; while (q < o + 16) O[q++] = 0;
    for (let i = 0; i < 16; i++) { const w = W[i]; for (let k = 0; k < 3; k++) if (w >> k & 1) { const p = 127 - i * 3 - k; O[o + (p >> 3)] |= 1 << (p & 7); } }
  }
  function bc7(O, o) {
    fit(15);   // общий младший бит — единица: непрозрачность остаётся ровно 255
    for (let i = 0; i < 6; i++) U[i] = Math.min(255, Math.max(0, Math.round((U[i] - 1) / 2)) * 2 + 1); weigh(15, WB); let s = W[0] > 7; const E = [U[0], U[1], U[2], U[3], U[4], U[5], 255, 255]; if (s) for (let i = 0; i < 6; i += 2) { const t = E[i]; E[i] = E[i + 1]; E[i + 1] = t; }
    for (let i = 0; i < 16; i++) O[o + i] = 0; let p = 0; const put = (v, n) => { for (let i = 0; i < n; i++, p++) if (v >> i & 1) O[o + (p >> 3)] |= 1 << (p & 7); }; put(64, 7); for (let i = 0; i < 8; i++) put(E[i] >> 1, 7); put(3, 2); for (let i = 0; i < 16; i++) put(s ? 15 - W[i] : W[i], i ? 4 : 3);
  }
  async function level(D, w, h, f) {
    const bw = Math.max(1, w + 3 >> 2), bh = Math.max(1, h + 3 >> 2), O = new Uint8Array(bw * bh * 16); let o = 0;
    for (let y = 0; y < bh; y++) { if (rest && !(y & 3)) await nap(); for (let x = 0; x < bw; x++, o += 16) { let k = 0; for (let j = 0; j < 4; j++) { const r = Math.min(h - 1, y * 4 + j) * w; for (let i = 0; i < 4; i++) { const q = (r + Math.min(w - 1, x * 4 + i)) * 4; B[k++] = D[q]; B[k++] = D[q + 1]; B[k++] = D[q + 2]; } } f(O, o); } }
    return O;
  }
  // уменьшенные копии: цвет усредняется по яркости (как у видеокарты), карты нормалей и шероховатости — как есть
  const S2L = new Float32Array(256), L2S = new Uint8Array(4096); for (let i = 0; i < 256; i++) { const c = i / 255; S2L[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; } for (let i = 0; i < 4096; i++) { const c = i / 4095; L2S[i] = (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055) * 255 + 0.5; }
  function half(D, w, h, srgb) {
    const W2 = Math.max(1, w >> 1), H2 = Math.max(1, h >> 1), O = new Uint8Array(W2 * H2 * 4); let o = 0; const dx = w > 1 ? 4 : 0, dy = h > 1 ? w * 4 : 0;
    for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++, o += 4) { const q = (y * 2 * w + x * 2) * 4; for (let c = 0; c < 3; c++) { const a = D[q + c], b = D[q + dx + c], d = D[q + dy + c], e = D[q + dx + dy + c]; O[o + c] = srgb ? L2S[(S2L[a] + S2L[b] + S2L[d] + S2L[e]) * 1023.75 | 0] : a + b + d + e + 2 >> 2; } O[o + 3] = 255; } return O;
  }
  // пока машина едет, работа идёт порциями по 6 мс с передышкой вдвое длиннее: процессор остаётся игре
  let rest = false, tq = 0; const nap = () => { const q = performance.now(); if (q - tq < 6) return; return new Promise(r => setTimeout(r, 12)).then(() => { tq = performance.now(); }); }; let line = Promise.resolve();
  self.onmessage = ev => { if (ev.data.id === undefined) { rest = !!ev.data.rest; return; } line = line.then(() => job(ev.data)); };
  async function job({ id, bm, url, kind, srgb, flip, max }) {
    try {
      if (!bm) { try { bm = await createImageBitmap(await (await fetch(url, { cache: 'force-cache' })).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); } catch { return postMessage({ id, again: 1 }); } }
      const w = bm.width, h = bm.height, c = new OffscreenCanvas(w, h), g = c.getContext('2d', { willReadFrequently: true }); if (flip) { g.translate(0, h); g.scale(1, -1); } g.drawImage(bm, 0, 0); bm.close?.(); let D = g.getImageData(0, 0, w, h).data; c.width = c.height = 1;
      for (let i = 3; i < D.length; i += 4) if (D[i] < 255) return postMessage({ id, no: 'alpha' });
      const f = kind === 'astc' ? astc : bc7, M = []; sq = bad = 0; let a = w, b = h; M.push({ data: await level(D, a, b, f), width: a, height: b }); const rms = Math.sqrt(sq / (w * h * 3)), bp = bad / (w * h / 16); if (rms > max) return postMessage({ id, no: 'err', rms, bp });
      while (a > 1 || b > 1) { D = half(D, a, b, srgb); a = Math.max(1, a >> 1); b = Math.max(1, b >> 1); if (rest) await nap(); M.push({ data: await level(D, a, b, f), width: a, height: b }); }
      postMessage({ id, M, rms, bp }, M.map(m => m.data.buffer));
    } catch (e) { postMessage({ id, no: String(e) }); }
  }
}
