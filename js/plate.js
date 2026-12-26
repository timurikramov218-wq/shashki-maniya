// Свой номер: латиница и цифры. Русские буквы, похожие на латинские, меняются на них, остальные — по звучанию.
const RU = { А: 'A', В: 'B', Е: 'E', К: 'K', М: 'M', Н: 'H', О: 'O', Р: 'P', С: 'C', Т: 'T', У: 'Y', Х: 'X', Б: 'B', Г: 'G', Д: 'D', Ё: 'E', Ж: 'J', З: 'Z', И: 'I', Й: 'Y', Л: 'L', П: 'P', Ф: 'F', Ц: 'C', Ч: 'CH', Ш: 'SH', Щ: 'SH', Ы: 'Y', Э: 'E', Ю: 'YU', Я: 'YA', Ъ: '', Ь: '' };
export function plateText(t) {
  let n = 0, o = ''; for (const c of String(t || '').toUpperCase().replace(/[А-ЯЁ]/g, c => RU[c] ?? '').replace(/[-–—]/g, ' ').replace(/[^A-Z0-9 ]/g, '').replace(/ +/g, ' ').trimStart()) { if (c !== ' ' && ++n > 9) break; o += c; }
  return o.trimEnd();
}
const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); };
// S — пикселей на мм, размер 520×110 мм
export function drawOwn(g, { t }, S, fam) {
  const W = 520 * S, H = 110 * S, mm = v => v * S; g.clearRect(0, 0, W, H); g.fillStyle = '#17181a'; rr(g, 0, 0, W, H, mm(6)); g.fill();
  const b = g.createLinearGradient(0, 0, 0, H); b.addColorStop(0, '#fbfbf8'); b.addColorStop(1, '#eeeeea'); g.fillStyle = b; rr(g, mm(3.4), mm(3.4), W - mm(6.8), H - mm(6.8), mm(4)); g.fill();
  g.textBaseline = 'alphabetic'; g.font = `700 ${mm(100)}px ${fam}`; const cap = g.measureText('H').actualBoundingBoxAscent || mm(70);
  // слово заданной высоты по центру участка; если не помещается — сужается
  const word = (q, x0, x1, h) => { const fs = mm(100) * mm(h) / cap; g.font = `700 ${fs}px ${fam}`; const sx = mm(45) * (h / 75) / g.measureText('M').width, ls = mm(3); let w = 0; for (const c of q) w += (c === ' ' ? mm(15) / sx : g.measureText(c).width) + ls / sx; w -= ls / sx; const k = Math.min(sx, (x1 - x0) / w); g.save(); g.translate((x0 + x1) / 2 - w * k / 2, H / 2 + mm(h) / 2); g.scale(k, 1); g.fillStyle = '#121214'; g.textAlign = 'left'; let x = 0; for (const c of q) { if (c !== ' ') g.fillText(c, x, 0); x += (c === ' ' ? mm(15) / sx : g.measureText(c).width) + ls / sx; } g.restore(); };
  g.save(); rr(g, mm(3.4), mm(3.4), W - mm(6.8), H - mm(6.8), mm(4)); g.clip(); g.fillStyle = '#0a3d9e'; g.fillRect(mm(3.4), 0, mm(38), H); g.restore(); const cx = mm(22.4), cy = mm(38), r = mm(12.5); g.fillStyle = '#ffd200';
  for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2, x = cx + Math.sin(a) * r, y = cy - Math.cos(a) * r; g.beginPath(); for (let j = 0; j < 10; j++) { const c = j / 10 * Math.PI * 2, q = mm(j % 2 ? 0.95 : 2.4); g.lineTo(x + Math.sin(c) * q, y - Math.cos(c) * q); } g.closePath(); g.fill(); }
  word(t, mm(52), mm(508), 75);
}
