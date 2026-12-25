// Свой номер: латиница и цифры. Русские буквы, похожие на латинские, меняются на них, остальные — по звучанию.
const RU = { А: 'A', В: 'B', Е: 'E', К: 'K', М: 'M', Н: 'H', О: 'O', Р: 'P', С: 'C', Т: 'T', У: 'Y', Х: 'X', Б: 'B', Г: 'G', Д: 'D', Ё: 'E', Ж: 'J', З: 'Z', И: 'I', Й: 'Y', Л: 'L', П: 'P', Ф: 'F', Ц: 'C', Ч: 'CH', Ш: 'SH', Щ: 'SH', Ы: 'Y', Э: 'E', Ю: 'YU', Я: 'YA', Ъ: '', Ь: '' };
export function plateText(t) {
  let n = 0, o = ''; for (const c of String(t || '').toUpperCase().replace(/[А-ЯЁ]/g, c => RU[c] ?? '').replace(/[-–—]/g, ' ').replace(/[^A-Z0-9 ]/g, '').replace(/ +/g, ' ').trimStart()) { if (c !== ' ' && ++n > 9) break; o += c; }
  return o.trimEnd();
}
const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); };
// флаг Узбекистана: голубая, белая и зелёная полосы, красные каймы, полумесяц и 12 звёзд
function flagUz(g, x, y, w, h) {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); const s = h / 3; g.fillStyle = '#0099b5'; g.fillRect(x, y, w, s); g.fillStyle = '#fff'; g.fillRect(x, y + s, w, s); g.fillStyle = '#1eb53a'; g.fillRect(x, y + 2 * s, w, s); g.fillStyle = '#ce1126'; g.fillRect(x, y + s - h * 0.02, w, h * 0.04); g.fillRect(x, y + 2 * s - h * 0.02, w, h * 0.04);
  g.fillStyle = '#fff'; const r = s * 0.38, cx = x + w * 0.14, cy = y + s / 2; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill(); g.fillStyle = '#0099b5'; g.beginPath(); g.arc(cx + r * 0.45, cy, r * 0.88, 0, 7); g.fill(); g.fillStyle = '#fff';
  [[2, 0], [1, 1], [0, 2]].forEach(([from, row]) => { for (let i = from; i < 5; i++) { g.beginPath(); g.arc(x + w * (0.25 + i * 0.062), cy + (row - 1) * r * 0.75, r * 0.17, 0, 7); g.fill(); } }); g.restore();
}
// S — пикселей на мм, размер 520×110 мм
export function drawOwn(g, { t, s }, S, fam) {
  const W = 520 * S, H = 110 * S, mm = v => v * S; g.clearRect(0, 0, W, H); g.fillStyle = '#17181a'; rr(g, 0, 0, W, H, mm(6)); g.fill();
  const b = g.createLinearGradient(0, 0, 0, H); b.addColorStop(0, '#fbfbf8'); b.addColorStop(1, '#eeeeea'); g.fillStyle = b; rr(g, mm(3.4), mm(3.4), W - mm(6.8), H - mm(6.8), mm(4)); g.fill();
  g.textBaseline = 'alphabetic'; g.font = `700 ${mm(100)}px ${fam}`; const cap = g.measureText('H').actualBoundingBoxAscent || mm(70);
  // слово заданной высоты по центру участка; если не помещается — сужается
  const word = (q, x0, x1, h) => { const fs = mm(100) * mm(h) / cap; g.font = `700 ${fs}px ${fam}`; const sx = mm(45) * (h / 75) / g.measureText('M').width, ls = mm(3); let w = 0; for (const c of q) w += (c === ' ' ? mm(15) / sx : g.measureText(c).width) + ls / sx; w -= ls / sx; const k = Math.min(sx, (x1 - x0) / w); g.save(); g.translate((x0 + x1) / 2 - w * k / 2, H / 2 + mm(h) / 2); g.scale(k, 1); g.fillStyle = '#121214'; g.textAlign = 'left'; let x = 0; for (const c of q) { if (c !== ' ') g.fillText(c, x, 0); x += (c === ' ' ? mm(15) / sx : g.measureText(c).width) + ls / sx; } g.restore(); };
  if (s === 'uz') {
    const m = /^(\d\d) ?(.+)$/.exec(t), R = mm(452); let L = mm(12);
    if (m) { word(m[1], mm(12), mm(88), 66); g.fillStyle = '#17181a'; g.fillRect(mm(95), mm(3.4), mm(3.2), H - mm(6.8)); L = mm(106); }
    let q = m ? m[2] : t; q = q.replace(/^([A-Z])(\d{3})([A-Z]{2})$/, '$1 $2 $3').replace(/^(\d{3})([A-Z]{3})$/, '$1 $2'); word(q, L, R, 76);
    flagUz(g, mm(460), mm(20), mm(46), mm(30)); g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = S * 0.4; g.strokeRect(mm(460), mm(20), mm(46), mm(30));
    g.fillStyle = '#1b7f4b'; g.font = `700 ${mm(40)}px ${fam}`; g.textAlign = 'center'; g.fillText('UZ', mm(483), mm(88));
  } else {
    g.save(); rr(g, mm(3.4), mm(3.4), W - mm(6.8), H - mm(6.8), mm(4)); g.clip(); g.fillStyle = '#0a3d9e'; g.fillRect(mm(3.4), 0, mm(38), H); g.restore(); const cx = mm(22.4), cy = mm(38), r = mm(12.5); g.fillStyle = '#ffd200';
    for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2, x = cx + Math.sin(a) * r, y = cy - Math.cos(a) * r; g.beginPath(); for (let j = 0; j < 10; j++) { const c = j / 10 * Math.PI * 2, q = mm(j % 2 ? 0.95 : 2.4); g.lineTo(x + Math.sin(c) * q, y - Math.cos(c) * q); } g.closePath(); g.fill(); }
    word(t, mm(52), mm(508), 75);
  }
}
