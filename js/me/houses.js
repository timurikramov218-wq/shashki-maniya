// Дома конструктора: шале и домики, семейные дома, особняки, старый город (models/r_*.glb, готовит tools/prep_resort.mjs по таблице tools/houses.json; авторы — в подвале сайта).
export const BCATS = [['bld', 'Город'], ['lot', 'Дома с гаражом'], ['home', 'Шале и домики'], ['fam', 'Семейные дома'], ['mans', 'Особняки'], ['old', 'Старый город']];
// куда попали дома, которые были раньше
export const BWAS = { house: 'fam', farm: 'fam', villa: 'mans', palazzo: 'mans', castle: 'mans' };
const WAS = { b_chalet: 'home', b_wood: 'home', b_barn: 'home', b_brick: 'fam', b_modern: 'mans', b_town: 'old', b_gast: 'old' };
const L = {
  home: { aframe: 'Домик-треугольник', loghs: 'Бревенчатое шале', hunt: 'Охотничий домик', lescab: 'Лесной домик', srub: 'Сруб', banya: 'Банька', izba: 'Изба', izba2: 'Старая изба', derev: 'Сруб с двором', thatch: 'Домик под соломой', fach: 'Коттедж с лестницей', story: 'Сказочный домик', dacha: 'Дача', barnh: ['Скандинавский дом', { dip: 1.85 }], jap3: 'Чайный домик' },
  fam: { porch: 'Дом с верандой', blue: 'Голубой дом', family: 'Большой семейный дом', white: 'Белый домик', farmh: 'Фермерский дом', midw: 'Дом с крыльцом', plank: 'Дощатый дом', colon: 'Колониальный дом', brown: 'Дом с гаражом', newh: 'Новый загородный дом', jap1: 'Японский дом', jap2: 'Японская усадьба', port1: 'Южный дом', port2: 'Южный дом с пристройкой', port3: 'Южный дом с балконом' },
  mans: { man1: 'Особняк с бассейном', man2: 'Большой особняк', man5: 'Поместье с флигелем', man3: 'Современное поместье', usad: ['Усадьба с фонтаном', { dip: 2.2 }], itvil: 'Вилла с садом', palac: 'Дворец', paris: 'Дворец с двором', subu: 'Особняк с верандой', victor: 'Викторианский особняк', tudor: 'Тюдоровский особняк', villa2: 'Вилла с двориком', villa3: ['Белая вилла', { dip: 0.3 }], villa4: ['Вилла на террасах', { dip: 0.4 }], villa5: ['Вилла с бассейном', { dip: 1.2 }] },
  old: { ratusha: 'Ратуша', eu1: 'Дом с мансардой', eu2: 'Угловой розовый дом', eu3: 'Каменный дом', eu4: 'Квартал с лавками', eu5: 'Дом с двумя крышами', eu6: 'Угловая лавка', eu7: 'Два дома', eu8: 'Кирпичная лавка', eu9: 'Угловой паб', eu10: 'Старинный дом', medb: 'Доходный дом', tinn: 'Гостиница на рынке', tbarn: 'Торговый дом', gaste: 'Постоялый двор', timber: 'Дом на столбах', saloon: 'Салун' },
  bld: { nyold: 'Дом с улицей', richm: 'Дом с колоннами', richm2: 'Кирпичный дом с балконами', khru: 'Трёхэтажка', panel: 'Девятиэтажка' },
};
export const HOUSES = {};
for (const [c, S] of Object.entries(L)) for (const [k, v] of Object.entries(S)) { const [n, o] = [].concat(v); HOUSES['e_' + k] = { n, c, src: `r_${k}:${k}`, bld: true, full: true, glow: 0.1, ...o }; }
export const regroup = P => { for (const k in WAS) if (P[k]) P[k].c = WAS[k]; };
