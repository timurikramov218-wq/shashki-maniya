// Хранилище файлов игры на устройстве. Сюда попадают только файлы, адрес которых меняется вместе с содержимым
// (?h=… и ?v=…), и библиотека three.js (vendor/). Страница index.html всегда берётся из сети, поэтому обновления приходят сразу.
// Собирается из tools/sw.src.js (tools/build.mjs).
const LIB = 'sm-lib-__VENDOR__', FILES = 'sm-files-1', ROOT = new URL('./', self.location).pathname;
const kind = u => u.origin !== self.location.origin || !u.pathname.startsWith(ROOT) ? null : u.pathname.startsWith(ROOT + 'vendor/') ? LIB : /[?&][hv]=\w+/.test(u.search) && /\.(glb|webp|js|css|jpg|json)$/.test(u.pathname) ? FILES : null;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(L => Promise.all(L.filter(n => n.startsWith('sm-') && n !== LIB && n !== FILES).map(n => caches.delete(n)))).then(() => self.clients.claim())));
// положить в хранилище; прежняя версия того же файла удаляется
async function put(name, url, res) {
  try { const c = await caches.open(name); await c.put(url, res); if (name === FILES) { const p = new URL(url).pathname; for (const k of await c.keys()) if (k.url !== url && new URL(k.url).pathname === p) await c.delete(k); } } catch (e) {}
}
self.addEventListener('fetch', e => {
  const q = e.request; if (q.method !== 'GET' || q.headers.has('range')) return;
  const name = kind(new URL(q.url)); if (!name) return;
  e.respondWith((async () => {
    try { const hit = await (await caches.open(name)).match(q.url); if (hit) return hit; } catch (err) {}
    const r = await fetch(q); if (r.ok && r.type === 'basic') e.waitUntil(put(name, q.url, r.clone())); return r;
  })());
});
// первый запуск: страница сообщает, что уже скачала, — складываем по одному, не мешая игре
self.addEventListener('message', e => { const L = e.data && e.data.keep; if (!Array.isArray(L)) return;
  e.waitUntil((async () => { for (const url of L) { try { const name = kind(new URL(url)); if (!name || await (await caches.open(name)).match(url)) continue; const r = await fetch(url); if (r.ok) await put(name, url, r); } catch (err) {} } })()); });
