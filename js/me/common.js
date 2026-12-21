// Конструктор карты: общие размеры. Карта 2048 × 2048 м, рельеф — сетка 513 × 513 вершин через 4 м, вода — на высоте 0.
export const MAPW = 2048, HM = 1024, RES = 4, NV = 513, N2 = NV * NV;
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const sst = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// индекс вершины по координате (с отсечением по краю)
export const gi = x => clamp(Math.round((x + HM) / RES), 0, NV - 1);
