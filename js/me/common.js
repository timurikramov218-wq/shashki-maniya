// Конструктор карты: общие размеры. Рельеф — сетка 809 × 809 вершин через 4 м (3232 × 3232 м), вода — на высоте 0.
// Ноль координат — середина Ташкент-Сити: район стоит на своём месте, а город игрока — к северо-западу от него.
export const RES = 4, NV = 809, N2 = NV * NV, GX = -1968, GZ = -2200, GS = (NV - 1) * RES, EX = GX + GS, EZ = GZ + GS;
export const NV1 = 513, HM1 = 1024;   // прежняя карта: 2048 × 2048 м, ноль — в её середине
export const OX = 944, OZ = 1176;     // на сколько сдвинут город игрока: было (x, z) — стало (x − OX, z − OZ)
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const sst = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const inMap = (x, z, m = 0) => x > GX + m && x < EX - m && z > GZ + m && z < EZ - m;   // m — отступ от края карты
export const cel = v => Math.floor((v + 2208) / 16);   // клетка 16 м для поиска дорог и твёрдых предметов (номер никогда не отрицательный)
