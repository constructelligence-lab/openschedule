/* What the browser remembers. The schedule itself goes in localStorage, which is read at once when the page opens but holds about 5 MB.
 * Photos and the kept parts of P6 files go in IndexedDB, which has far more room; so does a schedule too big for the first. */
(function () {
  'use strict';
  let db; const open = () => db || (db = new Promise((ok, no) => { const q = indexedDB.open('openschedule', 1); q.onupgradeneeded = () => q.result.createObjectStore('kv'); q.onsuccess = () => ok(q.result); q.onerror = () => { db = null; no(q.error); }; q.onblocked = () => no(new Error('blocked')); }));
  const run = async (mode, fn) => { const d = await open(); return new Promise((ok, no) => { const t = d.transaction('kv', mode), q = fn(t.objectStore('kv')); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error || new Error('storage')); }); };
  const put = (k, v) => run('readwrite', (s) => s.put(v, k)), get = (k) => run('readonly', (s) => s.get(k)), del = (k) => run('readwrite', (s) => s.delete(k)), keys = () => run('readonly', (s) => s.getAllKeys());
  const last = new Map(), PLACE = 'heavy:';
  /** Remember a schedule under a localStorage key. `sad` is called when there is no room anywhere. */
  function save(key, p, sad) {
    const { p6, photos, ...light } = p, had = last.get(key) || {}, heavy = !!(p6 || photos), text = JSON.stringify(heavy ? { ...light, _heavy: 1 } : light);
    if (heavy && (had.p6 !== p6 || had.photos !== photos)) { last.set(key, { p6, photos }); put(PLACE + key, { p6, photos }).catch(sad); } else if (!heavy && had.p6 !== undefined | had.photos !== undefined) { last.delete(key); del(PLACE + key).catch(() => {}); }
    try { localStorage.setItem(key, text); if (had.all) { last.set(key, { ...last.get(key), all: false }); del('all:' + key).catch(() => {}); } } catch (e) { try { localStorage.removeItem(key); localStorage.setItem(key, '{"_all":1}'); last.set(key, { ...last.get(key), all: true }); put('all:' + key, text).catch(sad); } catch (x) { sad(x); } }
  }
  /** -> the raw schedule, or null. Reads localStorage at once and waits only when there is more elsewhere. */
  async function load(key) {
    const text = localStorage.getItem(key); if (!text) return null; let o = JSON.parse(text); if (o._all) { const t = await get('all:' + key); if (!t) throw new Error('missing'); o = JSON.parse(t); last.set(key, { all: true }); }
    if (o._heavy) { delete o._heavy; try { const x = (await get(PLACE + key)) || {}; if (x.p6) o.p6 = x.p6; if (x.photos) o.photos = x.photos; } catch (e) { /* the schedule still opens without them */ } } return o;
  }
  const forget = (key) => { localStorage.removeItem(key); if (last.has(key)) { last.delete(key); del(PLACE + key).catch(() => {}); del('all:' + key).catch(() => {}); } };
  /** Schedules put aside: the list is light, and what is heavy sits beside it. */
  const light = (p) => !p.p6 && !p.photos && JSON.stringify(p).length <= 1e6;
  async function shelve(p) { const { p6, photos, ...light } = p, big = JSON.stringify(light).length > 1e6, id = `shelf:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`; if (!big && !p6 && !photos) return { project: p }; await put(id, big ? p : { p6, photos }); return big ? { project: { project: { name: p.project.name } }, shelf: id, whole: true } : { project: light, shelf: id }; }
  async function unshelve(e) { if (!e.shelf) return e.project; const x = await get(e.shelf); if (!x) { if (e.whole) throw new Error('missing'); return e.project; } return e.whole ? x : { ...e.project, ...(x.p6 ? { p6: x.p6 } : {}), ...(x.photos ? { photos: x.photos } : {}) }; }
  /** Earlier states of the open schedule, kept aside on their own so they never crowd out the schedule itself. */
  async function keep(p) { const id = `point:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`; await put(id, p); return id; }
  const drop = (id) => del(id).catch(() => {});
  /** Things nothing points at any more are cleared when the app starts. */
  async function tidy(entries, points) { const used = new Set([...entries.map((e) => e && e.shelf), ...(points || []).map((e) => e && e.id)]); for (const k of await keys()) if (/^(shelf|point):/.test(k) && !used.has(k)) await del(k); }
  window.OSStore = { save, load, forget, light, shelve, unshelve, tidy, keep, fetch: get, drop };
})();
