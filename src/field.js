/* Updates from site without accounts. The scheduler sends a link that holds one crew's work and nothing else. The foreman opens it on a
 * phone, says what has started, finished or is stuck, adds photos, and sends a reply back as a file or a link. Nothing changes in the
 * schedule until the scheduler approves it, item by item. There is no server: the link is the message.
 *
 * A reply says who it is from, but nothing proves it. It carries the number of the request it answers, so a stray one is pointed out. */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports, api = factory(node ? require('./engine.js') : root.OSEngine);
  if (node) module.exports = api; else root.OSField = api;
})(typeof self !== 'undefined' ? self : this, function (E) {
  'use strict';
  const { ScheduleError } = E, text = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, n || 200), date = (v) => (/^\d{4}-\d\d-\d\d$/.test(v || '') && E.isDate(v) ? v : ''), MAX_ITEMS = 300, MAX_PHOTOS = 60;
  const PICTURE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/, STATES = ['not started', 'in progress', 'complete'], list = (v, n) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object').slice(0, n) : []), pct = (v) => (v === '' || v == null || !Number.isFinite(+v) ? null : Math.max(0, Math.min(100, Math.round(+v)))), left = (v) => (v === '' || v == null || !Number.isFinite(+v) ? null : Math.max(0, Math.min(5000, Math.round(+v * 100) / 100)));
  const newId = () => { const b = new Uint8Array(9); globalThis.crypto.getRandomValues(b); return Array.from(b, (x) => (x % 36).toString(36)).join(''); };

  /** Make a request. o: { to, from, ids, message, lang }. Only what the crew needs goes out: no costs, notes, float or other trades' work. */
  function ask(p, r, rows, o, C) {
    const want = new Set(o.ids), list_ = rows.filter((x) => want.has(x.id) && x.status !== 'complete' && !E.spansOthers(p.activities.find((a) => a.id === x.id))); if (!list_.length) throw new ScheduleError('There is no unfinished work to ask about.'); if (list_.length > MAX_ITEMS) throw new ScheduleError(`Send ${MAX_ITEMS} activities or fewer at a time.`);
    const req = { id: newId(), to: text(o.to, 100), at: C.today(), ids: list_.map((x) => x.id), replies: [] }; p.requests = [...(p.requests || []), req].slice(-500); C.log(p, `Asked ${req.to || 'the field'} for an update on ${req.ids.length} activities`, o.by);
    const names = new Map(rows.map((x) => [x.id, x.name]));
    return { req, pack: cleanAsk({ format: 'openschedule-ask', id: req.id, project: p.project.name, to: req.to, from: o.from, message: o.message, lang: o.lang, data_date: E.day(r.dataDate), items: list_.map((x) => ({ id: x.id, name: x.name, area: x.area, group: x.wbs, start: x.start, finish: x.finish, days: x.duration, left: x.remaining, percent: x.percent, status: x.status, actual_start: x.actual_start.slice(0, 10), point: /milestone/.test(x.type), after: p.links.filter((l) => l.to === x.id && r.acts.get(l.from) && !r.acts.get(l.from).done).slice(0, 4).map((l) => names.get(l.from)) })) }) };
  }
  function cleanAsk(q) {
    if (!q || q.format !== 'openschedule-ask') throw new ScheduleError('That is not a request for an update.');
    const o = { format: 'openschedule-ask', id: text(q.id, 40), project: text(q.project), to: text(q.to, 100), from: text(q.from, 100), message: text(q.message, 600), lang: /^[a-z]{2}$/.test(q.lang || '') ? q.lang : '', data_date: date(q.data_date), items: list(q.items, MAX_ITEMS).map((x) => ({ id: text(x.id, 40), name: text(x.name, 300), area: text(x.area, 100), group: text(x.group, 300), start: date(x.start), finish: date(x.finish), days: left(x.days) || 0, left: left(x.left) || 0, percent: pct(x.percent) || 0, status: STATES.includes(x.status) ? x.status : STATES[0], actual_start: date(x.actual_start), point: !!x.point, after: (Array.isArray(x.after) ? x.after : []).slice(0, 4).map((n) => text(n, 300)) })).filter((x) => x.id) };
    if (!o.items.length) throw new ScheduleError('That request has no work in it.'); return o;
  }
  /** What came back. Everything in it is checked again here: it may have come from anywhere. */
  function cleanReply(q) {
    if (!q || q.format !== 'openschedule-reply') throw new ScheduleError('That is not an update from the field.'); const photos = {}; let n = 0; for (const [k, v] of Object.entries(q.photos || {})) if (n < MAX_PHOTOS && /^[\w-]{1,40}$/.test(k) && k !== '__proto__' && typeof v === 'string' && v.length < 3e6 && PICTURE.test(v)) { photos[k] = v; n++; }
    return { format: 'openschedule-reply', id: text(q.id, 40), reply: text(q.reply, 40), project: text(q.project), by: text(q.by, 100), at: text(q.at, 30), data_date: date(q.data_date), left_out: Math.max(0, Math.min(999, +q.left_out || 0)), photos, items: list(q.items, MAX_ITEMS).map((x) => ({ id: text(x.id, 40), status: STATES.includes(x.status) ? x.status : '', started: date(x.started), finished: date(x.finished), percent: pct(x.percent), left: left(x.left), note: text(x.note, 1000), stuck: text(x.stuck, 300), photos: (Array.isArray(x.photos) ? x.photos : []).filter((k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(photos, k)).slice(0, 12) })).filter((x) => x.id) };
  }

  /** Set a reply beside the schedule. -> { by, at, warnings, items: [{ id, name, now, next, changes, note, stuck, photos, problem }], latest } */
  function review(p, reply) {
    const act = new Map(p.activities.map((a) => [a.id, a])), req = (p.requests || []).find((q) => q.id === reply.id), warnings = [], dd = (p.project.data_date || p.project.start).slice(0, 10); let latest = '';
    if (!req) warnings.push('This does not answer a request sent from this schedule. Check who it came from before you approve it.'); else if (reply.reply && req.replies.includes(reply.reply)) warnings.push('You have already handled this update once.'); else if (req.replies.length) warnings.push('An earlier update for the same request was already handled. This one is newer or a correction.');
    if (reply.left_out) warnings.push(`${reply.left_out} photos were too big for the link. Ask for the file to get them.`);
    const items = reply.items.map((x) => {
      const a = act.get(x.id), o = { id: x.id, name: a ? a.name : '', note: x.note, stuck: x.stuck, photos: x.photos, changes: [], problem: '' }; if (!a) { o.problem = 'This activity is not in the schedule any more.'; return o; }
      if (req && !req.ids.includes(x.id)) o.problem = 'This activity was not part of the request.'; const ms = E.isMilestone(a), next = {}, was = { started: (a.actual_start || '').slice(0, 10), finished: (a.actual_finish || '').slice(0, 10), percent: a.percent, left: a.actual_finish ? 0 : E.remainingDays(a) };
      if (x.status === 'complete' && x.finished) { next.actual_finish = x.finished; next.actual_start = ms ? x.finished : x.started || was.started || x.finished; if (next.actual_start > next.actual_finish) o.problem = 'The finish is before the start.'; }
      else if (x.status === 'in progress' && !ms && (x.started || was.started)) { next.actual_start = x.started || was.started; if (x.percent != null && x.percent !== was.percent) next.percent = Math.min(99, x.percent); if (x.left != null && x.left !== was.left) next.remaining = x.left; }
      if (a.actual_finish && !next.actual_finish && x.status !== 'complete' && x.status) { o.problem = 'The schedule already shows this as finished.'; for (const k of Object.keys(next)) delete next[k]; }
      const put = (k, b, c) => { if (c !== undefined && b !== c) o.changes.push([k, b, c]); }; put('Actual start', was.started, next.actual_start); put('Actual finish', was.finished, next.actual_finish); if (!next.actual_finish) { put('Percent', was.percent, next.percent); put('Days left', was.left, next.remaining); }
      for (const d of [next.actual_start, next.actual_finish]) if (d && d > latest) latest = d; o.next = next; o.empty = !o.changes.length && !o.note && !o.stuck && !o.photos.length; return o;
    }).filter((o) => !o.empty);
    return { by: reply.by, at: reply.at, project: reply.project, known: !!req, warnings, items, latest, move_to: [latest && latest > dd ? E.fromIndex(E.dayIndex(latest) + 1) : '', reply.data_date > dd ? reply.data_date : ''].sort().pop() };
  }
  /** Put the approved items into the schedule: progress, notes, photos and roadblocks. `ids`: the ones approved. */
  function approve(p, reply, ids, C, by) {
    const v = review(p, reply), want = new Set(ids), who = reply.by || 'the field', done = []; if (v.items.some((o) => want.has(o.id) && o.problem && !/part of the request/.test(o.problem))) throw new ScheduleError('An item with a problem cannot be approved.');
    const chosen = v.items.filter((o) => want.has(o.id)), last = chosen.flatMap((o) => (o.next ? [o.next.actual_start, o.next.actual_finish] : [])).filter(Boolean).sort().pop(); const dd = (p.project.data_date || p.project.start).slice(0, 10), to = [last && last > dd ? E.fromIndex(E.dayIndex(last) + 1) : '', chosen.length && reply.data_date > dd ? reply.data_date : ''].sort().pop(); if (to) C.setDataDate(p, to, by);
    for (const o of chosen) {
      if (o.changes.length) { const n = { ...o.next }; if (n.percent !== undefined && n.remaining === undefined) { const a = C.get(p, o.id); n.remaining = Math.round(a.duration * (100 - n.percent)) / 100; } if (n.remaining !== undefined && n.percent === undefined && !n.actual_finish) { const a = C.get(p, o.id); if (a.duration) n.percent = Math.max(0, Math.min(99, Math.round((1 - n.remaining / a.duration) * 100))); } C.setProgress(p, o.id, n, `${who}, approved`); }
      if (o.note || o.photos.length) { p.site = p.site || []; const photos = o.photos.map((k) => { const id = `${reply.reply || newId()}-${k}`.slice(0, 40); p.photos = { ...p.photos, [id]: reply.photos[k] }; return id; }); p.site.push({ id: newId(), activity: o.id, at: reply.at.slice(0, 16) || C.today(), by: who, note: o.note, photos }); }
      if (o.stuck) { const a = C.get(p, o.id); if (!a.actual_finish) C.addRoadblock(p, { activity: o.id, what: o.stuck, owner: '' }, who); } done.push(o.id);
    }
    const req = (p.requests || []).find((q) => q.id === reply.id); if (req && reply.reply) req.replies = [...req.replies, reply.reply]; C.log(p, `Update from ${who}: ${done.length} of ${v.items.length} approved`, by); return done;
  }

  /* ── the messages ── */
  const b64 = (b) => { let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); };
  async function through(bytes, stream, limit) { const r = new Blob([bytes]).stream().pipeThrough(stream).getReader(), parts = []; let n = 0; for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (limit && n > limit) { r.cancel().catch(() => {}); throw new ScheduleError('That link holds too much to open.'); } parts.push(value); } const out = new Uint8Array(n); let o = 0; for (const q of parts) { out.set(q, o); o += q.length; } return out; }
  async function pack(o) { return b64(await through(new TextEncoder().encode(JSON.stringify(o)), new CompressionStream('deflate-raw'))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  async function unpack(s, check) { try { const b = Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)); return check(JSON.parse(new TextDecoder().decode(await through(b, new DecompressionStream('deflate-raw'), 3e7)))); } catch (e) { if (e.name === 'ScheduleError') throw e; throw new ScheduleError('That link is incomplete. Some chat programs cut long links short.'); } }
  /** The answer in a few plain lines, for a text message. */
  function summary(ask_, reply, tr) { const t = tr || ((s) => s), by = new Map(ask_.items.map((x) => [x.id, x])); return [`${ask_.project}: ${t('update from site')}${reply.by ? `, ${reply.by}` : ''}, ${reply.at.slice(0, 10)}`, ...reply.items.map((x) => `- ${(by.get(x.id) || {}).name || x.id}: ${[x.status === 'complete' ? `${t('Done')} ${x.finished}` : x.status === 'in progress' ? [t('In progress'), x.percent != null ? `${x.percent}%` : '', x.left != null ? `${t('Days left')} ${x.left}` : ''].filter(Boolean).join(', ') : t('Not started'), x.stuck ? `${t('Stuck')}: ${x.stuck}` : '', x.note].filter(Boolean).join('. ')}`)].join('\n'); }
  return { ask, cleanAsk, cleanReply, review, approve, pack, unpack, summary, newId, STATES };
});
