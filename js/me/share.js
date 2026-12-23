// Общий город: правки автора видят все. Хранилище — ветка «city» этого же репозитория на GitHub (один файл city.json, без истории):
// автор пишет туда своим ключом, который лежит только на его устройстве; у остальных ключа нет, поэтому они могут только читать.
const REPO = 'timurikramov218-wq/shashki-maniya', BR = 'city', FILE = 'city.json', API = `https://api.github.com/repos/${REPO}/`, RAW = `https://raw.githubusercontent.com/${REPO}/`, KEY = 'sm-gh';
export const TOKEN_URL = 'https://github.com/settings/personal-access-tokens/new?' + new URLSearchParams({ name: 'Шашкомания: мой город', description: 'Игра сохраняет город, чтобы его видели все', expires_in: '365', contents: 'write' });
export const REPO_NAME = REPO.split('/')[1];
// одинаковые ли города: время сохранения и положение камеры не важны
export const core = s => s.replace(/"saved":"[^"]*"/, '').replace(/"cam":\[[^\]]*\]/, '');
const lim = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('долго нет ответа')), ms))]);

export class Share {
  constructor() { this.sha = null; this.text = null; this.at = 0; this.err = ''; try { this.token = localStorage.getItem(KEY) || ''; } catch (e) { this.token = ''; } }
  async api(path, o = {}) {
    const r = await lim(fetch(API + path, { cache: 'no-cache', ...o, headers: { Accept: 'application/vnd.github+json', ...(this.token ? { Authorization: 'Bearer ' + this.token } : {}), ...(o.body ? { 'Content-Type': 'application/json' } : {}) } }), 60000);
    if (!r.ok) { const e = new Error(r.status === 401 ? 'ключ не подходит или закончился' : r.status === 403 && this.token ? 'у ключа нет права записи (Contents: Read and write)' : 'GitHub ответил ' + r.status); e.status = r.status; throw e; } return r.json();
  }
  // номер последней версии города; null — ещё ничего не отправляли
  async head() { try { return (await this.api('git/ref/heads/' + BR)).object.sha; } catch (e) { if (e.status === 404) return null; throw e; } }
  // свежий город: новый текст или null, если он не поменялся. Если GitHub ограничил число запросов — берём копию, она отстаёт минут на пять
  async pull() {
    let sha = null, r; try { sha = await this.head(); if (!sha || sha === this.sha) return null; r = await lim(fetch(`${RAW}${sha}/${FILE}`), 40000); } catch (e) { r = await lim(fetch(`${RAW}${BR}/${FILE}`), 40000); if (r.status === 404) return null; }
    if (!r.ok) throw new Error('GitHub ответил ' + r.status); const s = await r.text(); JSON.parse(s); const same = this.text && core(s) === core(this.text); this.sha = sha || this.sha; this.text = s; return same ? null : s;
  }
  async connect(token) {
    const old = this.token; this.token = token.trim(); try { const q = await this.api(''); if (!q.permissions?.push) throw new Error('ключ не видит игру: выбери репозиторий ' + REPO_NAME); try { localStorage.setItem(KEY, this.token); } catch (e) {} } catch (e) { this.token = old; throw e; }
  }
  forget() { this.token = ''; this.err = ''; try { localStorage.removeItem(KEY); } catch (e) {} }
  // отправка: через несколько секунд после правки, не чаще раза в 20 с; не вышло — повтор через минуту
  queue(s) { if (!this.token || this.text && core(s) === core(this.text)) return; this.next = s; clearTimeout(this.tm); this.tm = setTimeout(() => this.flush(), Math.max(5000, this.at + 20000 - Date.now())); }
  async flush() {
    if (this.busy || !this.next || !this.token) return; const s = this.next; this.next = null; clearTimeout(this.tm); this.busy = true;
    try {
      const js = o => ({ method: 'POST', body: JSON.stringify(o) }), b = await this.api('git/blobs', js({ content: s, encoding: 'utf-8' })), tr = await this.api('git/trees', js({ tree: [{ path: FILE, mode: '100644', type: 'blob', sha: b.sha }] })), c = await this.api('git/commits', js({ message: 'Город из игры', tree: tr.sha, parents: [] }));
      if (await this.head()) await this.api('git/refs/heads/' + BR, { method: 'PATCH', body: JSON.stringify({ sha: c.sha, force: true }) }); else await this.api('git/refs', js({ ref: 'refs/heads/' + BR, sha: c.sha }));
      this.sha = c.sha; this.text = s; this.at = Date.now(); this.err = '';
    } catch (e) { console.warn('share', e.message); this.err = e.message; this.next ||= s; clearTimeout(this.tm); this.tm = setTimeout(() => this.flush(), 60000); } finally { this.busy = false; this.on?.(); }
    if (this.next && !this.err) this.queue(this.next);
  }
}
