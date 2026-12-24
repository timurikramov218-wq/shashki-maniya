// Откуда качаются файлы игры: сайт, при сбое — снова сайт в обход памяти устройства, потом запасной адрес (те же файлы на GitHub)
// адрес файла с отпечатком содержимого (?h=…): пока файл не поменялся, он берётся из памяти устройства (sw.js), а не из сети
export const assetUrl = url => { const h = window.__H?.[url]; return h ? url + '?h=' + h : url; };
const MIRROR = 'https://raw.githubusercontent.com/timurikramov218-wq/shashki-maniya/claude/friendly-goodall-r852zj/';
// n — номер попытки: 0, 1, 2
export const siteFile = (url, n) => n > 1 && !window.__EXT ? MIRROR + url : n ? url + '?r=' + Date.now() : assetUrl(url);
