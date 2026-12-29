/* Crews, equipment and materials: what each activity uses, how much of each is needed on any day, where a crew is booked beyond its
 * limit, and leveling, which delays work until the crew is free.
 *
 * `units` on an assignment is how many are on the job at once: 4 carpenters, 1 crane. `limit` on a resource is how many there are. */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports, api = factory(node ? require('./engine.js') : root.OSEngine);
  if (node) module.exports = api; else root.OSResources = api;
})(typeof self !== 'undefined' ? self : this, function (E) {
  'use strict';
  const { ScheduleError, DAY } = E, KINDS = { labor: 'Crew', equipment: 'Equipment', material: 'Material' }, r2 = (x) => Math.round(x * 100) / 100, r4 = (x) => Math.round(x * 1e4) / 1e4;

  /* ── names as people write them: "Carpenters (4), Crane" ── */
  const label = (p, list) => (list || []).map((k) => { const r = p.resources.find((x) => x.id === k.resource); return r ? r.name + (k.units !== 1 ? ` (${k.units})` : '') : ''; }).filter(Boolean).join(', ');
  const newId = (p) => { let n = p.resources.length + 1; while (p.resources.some((r) => r.id === `R${n}`)) n++; return `R${n}`; };
  const byName = (p, name) => { const k = String(name).trim().toLowerCase(); return p.resources.find((r) => r.name.toLowerCase() === k) || p.resources.find((r) => r.id.toLowerCase() === k); };
  /** Text -> assignments. New names become resources with no limit. Details of assignments that stay are kept. */
  function read(p, str, old) {
    const out = [], seen = new Set();
    for (const part of String(str || '').split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean).slice(0, 60)) {
      let name = part, units = 1; const whole = byName(p, part), m = whole ? null : /^(.*\S)\s*(?:\((\d+(?:\.\d+)?)\)|\s[x×]\s*(\d+(?:\.\d+)?))$/.exec(part); if (m) { name = m[1].trim(); units = +(m[2] || m[3]); }
      let r = whole || byName(p, name); if (!r) { r = { id: newId(p), name: name.slice(0, 100), kind: 'labor' }; p.resources.push(r); } if (seen.has(r.id)) continue; seen.add(r.id);
      const was = (old || []).find((k) => k.resource === r.id); out.push(was && was.units === units ? was : { ...(was && was.id ? { id: was.id } : {}), resource: r.id, units });
    }
    return out;
  }

  /* ── amounts ── */
  const hoursOf = (p, a) => { const c = p.calendars.find((k) => k.id === (a.calendar || p.project.default_calendar)) || p.calendars[0]; return a.duration * c.hours_per_day; };
  const find = (p, id) => p.resources.find((r) => r.id === id);
  /** Budgeted hours (or the amount, for a material) of one assignment. */
  const qty = (p, a, k) => (k.qty != null ? k.qty : (find(p, k.resource) || {}).kind === 'material' ? k.units : hoursOf(p, a) * k.units);
  const price = (p, a, k) => (k.cost != null ? k.cost : qty(p, a, k) * ((find(p, k.resource) || {}).rate || 0));
  /** What an activity is budgeted to cost: its own fixed cost and everything it uses. */
  const budget = (p, a) => r2((a.cost || 0) + (a.assign || []).reduce((t, k) => t + price(p, a, k), 0));
  const spent = (a) => { const l = [a.actual_cost, ...(a.assign || []).map((k) => k.actual_cost)].filter((x) => x != null); return l.length ? r2(l.reduce((t, x) => t + x, 0)) : null; };

  /* ── how much is needed, when ── */
  /** The working stretches of an activity between two moments, one day at a time: fn(day index, from, to) in minutes. */
  function stretches(cal, from, to, fn) {
    for (let d = Math.floor(from / DAY), n = 0; d * DAY < to && n < 20000; d++, n++) for (const [a, b] of cal.spansOn(d)) { const s = Math.max(from, d * DAY + a), f = Math.min(to, d * DAY + b); if (f > s) fn(d, s, f); }
  }
  /** Most in use at one moment, from a list of [from, to, units]. */
  function peakOf(list) {
    if (list.length === 1) return list[0][2]; const pts = []; for (const [a, b, u] of list) pts.push([a, u], [b, -u]); pts.sort((x, y) => x[0] - y[0] || x[1] - y[1]); let now = 0, top = 0; for (const [, u] of pts) { now += u; if (now > top) top = now; } return r4(top);
  }
  /** Demand for every resource, day by day.
   *  -> { from (day index), days, list: [{ id, name, kind, unit, limit, peak, use: [per day], hours: [per day], total }] } */
  function load(p, r) {
    r = r || E.schedule(p); const from = Math.floor(r.start / DAY), days = Math.max(1, Math.ceil(r.finish / DAY) - from), at = new Map(p.resources.map((x) => [x.id, new Map()])), hours = new Map(), who = new Map();
    for (const a of p.activities) {
      if (!(a.assign || []).length) continue; const x = r.acts.get(a.id), todo = []; if (!(x.ef > x.es)) continue; stretches(x.cal, x.es, x.ef, (d, s, f) => todo.push([d, s, f])); const all = todo.reduce((t, k) => t + k[2] - k[1], 0) || 1;
      for (const k of a.assign) {
        const m = at.get(k.resource); if (!m) continue; const mat = find(p, k.resource).kind === 'material', total = qty(p, a, k); if (!hours.has(k.resource)) hours.set(k.resource, new Float64Array(days)); const h = hours.get(k.resource);
        for (const [d, s, f] of todo) { if (d - from < 0 || d - from >= days) continue; if (!m.has(d)) m.set(d, []); m.get(d).push([s, f, k.units]); h[d - from] += mat ? total * (f - s) / all : (f - s) / 60 * k.units; const w = `${k.resource}\u0000${d}`; if (!who.has(w)) who.set(w, new Set()); who.get(w).add(a.id); }
      }
    }
    const list = p.resources.map((x) => { const use = new Array(days).fill(0), h = hours.get(x.id) || new Float64Array(days); for (const [d, l] of at.get(x.id)) use[d - from] = x.kind === 'material' ? r2(h[d - from]) : peakOf(l); return { id: x.id, name: x.name, kind: x.kind, unit: x.unit || '', limit: x.limit == null ? null : x.limit, use, hours: Array.from(h, r2), peak: Math.max(0, ...use.length < 1e5 ? use : [0]), total: r2(h.reduce((t, v) => t + v, 0)) }; });
    return { from, days, today: Math.floor(r.dataDate / DAY), list, ids: (id, d) => [...(who.get(`${id}\u0000${d}`) || [])] };
  }
  /** Stretches of days, from the data date on, when more is booked than there is. A weekend in between does not split one. */
  function over(p, r, w) {
    w = w || load(p, r); const out = [];
    for (const x of w.list) {
      if (x.limit == null || x.kind === 'material') continue; let now = null;
      for (let i = Math.max(0, w.today - w.from); i < w.days; i++) { if (x.use[i] > x.limit + 1e-6) { const d = w.from + i; if (!now) { now = { resource: x.id, name: x.name, limit: x.limit, from: d, to: d, days: 0, peak: 0, ids: new Set() }; out.push(now); } now.to = d; now.days++; now.peak = Math.max(now.peak, x.use[i]); for (const id of w.ids(x.id, d)) now.ids.add(id); } else if (x.use[i] > 0) now = null; }
    }
    return out.sort((a, b) => a.from - b.from).map((o) => ({ ...o, from: E.fromIndex(o.from), to: E.fromIndex(o.to), ids: [...o.ids] }));
  }

  /* ── leveling ── */
  /** Delay work until its crews are free. Work with the least room goes first. Changes `p` and says what moved.
   *  o: { within: true to use float only and leave the finish alone, only: [resource ids] } */
  function level(p, o = {}) {
    for (const a of p.activities) delete a.level; const base = E.schedule(p), was = base.finish, only = o.only && o.only.length ? new Set(o.only) : null, cap = new Map(p.resources.filter((x) => x.limit != null && x.kind !== 'material' && (!only || only.has(x.id))).map((x) => [x.id, x.limit]));
    if (!cap.size) throw new ScheduleError('Set a limit on at least one crew first, so there is something to level to.');
    const act = new Map(p.activities.map((a) => [a.id, a])), booked = new Map([...cap.keys()].map((id) => [id, new Map()])), moved = [], tooBig = [];
    const need = (a) => (a.assign || []).filter((k) => cap.has(k.resource) && k.units > 0), book = (list, cal, s, f) => { for (const k of list) { const m = booked.get(k.resource); stretches(cal, s, f, (d, x, y) => { if (!m.has(d)) m.set(d, []); m.get(d).push([x, y, k.units]); }); } };
    // work under way stays put, and so does anything with a mandatory date
    const fixed = new Set(); for (const a of p.activities) { const x = base.acts.get(a.id), must = [a.constraint, a.constraint2].some((c) => c && /^(MS|MF)$/.test(c.type)); if (x.done || E.spansOthers(a) || !(x.dur > 0)) continue; if (x.started || must) { fixed.add(a.id); book(need(a), x.cal, x.rs, x.ef); } }
    const rank = new Map(p.activities.map((a, i) => { const x = base.acts.get(a.id); return [a.id, [x.ls == null ? 0 : x.ls, x.tfMin == null ? 0 : x.tfMin, i]]; }));
    // Days with no room left for so many of a crew stay full, since bookings are only ever added. Remembering them saves walking the whole queue for every activity.
    const full = new Map(), after1 = (key, d) => { const m = full.get(key); if (!m || !m.has(d)) return d; let e = d; while (m.has(e)) e = m.get(e); for (let c = d; m.has(c);) { const n = m.get(c); m.set(c, e); c = n; } return e; };
    const isFull = (k, cal, d) => { const spans = cal.spansOn(d), l = booked.get(k.resource).get(d) || [], room = cap.get(k.resource) - k.units + 1e-6; if (!spans.length) return true; if (!l.length) return false; return spans.every(([a, b]) => { const s = d * DAY + a, f = d * DAY + b, cuts = [...new Set([s, ...l.flatMap((q) => [q[0], q[1]]).filter((t) => t > s && t < f)])]; return cuts.every((t) => l.reduce((n, q) => n + (q[0] <= t && q[1] > t ? q[2] : 0), 0) > room); }); };
    const skip = (list, cal, t) => { for (let d = Math.floor(cal.startAt(t) / DAY), again = true; again;) { again = false; for (const k of list) { const key = `${k.resource}|${k.units}|${cal.id}`; let e = after1(key, d); if (e === d && isFull(k, cal, d)) { if (!full.has(key)) full.set(key, new Map()); full.get(key).set(d, d + 1); e = after1(key, d); } if (e > d) { t = Math.max(t, cal.W(e * DAY)); d = Math.max(e, Math.floor(cal.startAt(t) / DAY)); again = true; } } } return t; };
    const hold = (a, x, w) => {
      if (fixed.has(a.id) || !(x.dur > 0)) return w; const list = need(a).filter((k) => { if (k.units <= cap.get(k.resource) + 1e-6) return true; tooBig.push({ id: a.id, name: a.name, resource: find(p, k.resource).name, units: k.units, limit: cap.get(k.resource) }); return false; }); if (!list.length) return w;
      const cal = x.cal, last = o.within ? cal.W(base.acts.get(a.id).ls) : Infinity; let t = w;
      for (let n = 0; n < 20000; n++) {
        const s = cal.startAt(t), f = cal.finishAt(t + x.dur); let free = 0;
        for (const k of list) { const m = booked.get(k.resource), room = cap.get(k.resource) - k.units + 1e-6; stretches(cal, s, f, (d, x1, y1) => { if (free) return; const l = (m.get(d) || []).filter((q) => q[0] < y1 && q[1] > x1); if (!l.length) return; if (peakOf(l.map((q) => [Math.max(q[0], x1), Math.min(q[1], y1), q[2]])) > room) free = Math.min(...l.map((q) => q[1])); }); if (free) break; }
        if (!free) { book(list, cal, s, f); if (t > w) moved.push({ id: a.id, name: a.name, at: E.iso(s) }); return t; }
        const next = skip(list, cal, Math.max(cal.W(free), t + 1)); if (next > last) break; t = next;
      }
      book(list, cal, cal.startAt(w), cal.finishAt(w + x.dur)); return w; // no room within the float: left where it was
    };
    E.schedule(p, null, { rank, hold }); for (const m of moved) act.get(m.id).level = m.at;
    const after = E.schedule(p), day = (t) => E.finishDay(t); for (const m of moved) { m.from = E.day(base.acts.get(m.id).es); m.to = E.day(after.acts.get(m.id).es); }
    return { moved, finish_before: day(was), finish_after: day(after.finish), left: over(p, after), too_big: tooBig };
  }
  const unlevel = (p) => { let n = 0; for (const a of p.activities) if (a.level) { delete a.level; n++; } return n; };
  return { KINDS, label, read, byName, newId, qty, price, budget, spent, hoursOf, stretches, load, over, level, unlevel };
});
