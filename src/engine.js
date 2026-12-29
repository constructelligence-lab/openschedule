/* The scheduling engine: working calendars and the critical path method (CPM).
 *
 * Time is whole minutes since 1970-01-01 with no time zone, so a schedule reads the same everywhere. Every activity is scheduled
 * on its own calendar, to the minute, and lag is counted on the calendar the project says. That is what makes the dates agree
 * with Primavera P6 when calendars are mixed; an engine that counts in day offsets cannot do it.
 *
 * No dependencies; the same file runs in the browser and in Node. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OSEngine = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const DAY = 1440;
  class ScheduleError extends Error { constructor(message, detail) { super(message); this.name = 'ScheduleError'; Object.assign(this, detail || {}); } }

  /* ── dates ── */
  const RE = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?)?$/;
  /** 'YYYY-MM-DD' or 'YYYY-MM-DDTHH:MM' -> { min, dateOnly }, or null when it is not a real date. */
  function parse(s) {
    const m = RE.exec(String(s == null ? '' : s).trim());
    if (!m) return null;
    const ms = Date.UTC(+m[1], +m[2] - 1, +m[3]), d = new Date(ms);
    if (d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3] || +(m[4] || 0) > 24 || +(m[5] || 0) > 59) return null;
    return { min: ms / 60000 + (+(m[4] || 0)) * 60 + (+(m[5] || 0)), dateOnly: m[4] === undefined };
  }
  const isDate = (s) => !!parse(s);
  const iso = (min) => new Date(min * 60000).toISOString().slice(0, 16);
  const day = (min) => iso(min).slice(0, 10);
  /** The date a finish falls on: midnight belongs to the day that just ended. */
  const finishDay = (min) => day(min - 1);
  const dayIndex = (s) => { const p = parse(s); return p ? Math.floor(p.min / DAY) : NaN; };
  const fromIndex = (i) => day(i * DAY);
  const weekday = (i) => (((i + 4) % 7) + 7) % 7; // 0 = Sunday; 1970-01-01 was a Thursday

  /* ── calendars ── */
  const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  const clock = (s) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(s)); if (!m || +m[1] > 24 || +m[2] > 59) throw new ScheduleError(`"${s}" is not a time of day.`); return +m[1] * 60 + +m[2]; };
  const spans = (list) => {
    const out = (list || []).map(([s, f]) => { const a = clock(s); let b = clock(f); if (b === 0 || b === 23 * 60 + 59) b = DAY; return [a, b]; }).filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0]);
    for (let i = 1; i < out.length; i++) if (out[i][0] < out[i - 1][1]) throw new ScheduleError('Work periods in a calendar overlap.');
    return out;
  };
  const FIRST = Date.UTC(1980, 0, 1) / 864e5, LAST = Date.UTC(2100, 0, 1) / 864e5;

  /** A working calendar. W(t) is the working minutes since 1980; every other question is an inverse of it. */
  class Calendar {
    constructor(def) {
      this.id = def.id; this.name = def.name || def.id;
      this.week = DAYS.map((d) => spans((def.week || {})[d]));
      this.special = new Map();
      for (const h of def.holidays || []) this.special.set(dayIndex(h.date), []);
      for (const x of def.exceptions || []) this.special.set(dayIndex(x.date), spans(x.hours));
      const n = LAST - FIRST, cum = new Float64Array(n + 1);
      const len = (list) => list.reduce((t, [a, b]) => t + b - a, 0), wk = this.week.map(len);
      for (let i = 0; i < n; i++) { const sp = this.special.get(FIRST + i); cum[i + 1] = cum[i] + (sp ? len(sp) : wk[weekday(FIRST + i)]); }
      if (!cum[n]) throw new ScheduleError(`Calendar "${this.name}" has no working time.`);
      this.cum = cum;
      this.hours = +def.hours_per_day > 0 ? +def.hours_per_day : (Math.max(...wk) / 60 || 8);
    }
    spansOn(i) { return this.special.get(i) || this.week[weekday(i)]; }
    works(i) { return this.spansOn(i).length > 0; }
    W(t) {
      const d = Math.floor(t / DAY), k = d - FIRST;
      if (k < 0) return 0;
      if (k >= this.cum.length - 1) return this.cum[this.cum.length - 1];
      let w = this.cum[k];
      const m = t - d * DAY;
      for (const [a, b] of this.spansOn(d)) w += Math.max(0, Math.min(m, b) - a);
      return w;
    }
    /** Last k with cum[k] <= w (or < w when strict). */
    find(w, strict) { let lo = 0, hi = this.cum.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (strict ? this.cum[mid] < w : this.cum[mid] <= w) lo = mid; else hi = mid - 1; } return lo; }
    /** The earliest moment by which w minutes are worked: where a finish sits. */
    finishAt(w) {
      if (w <= 0) return FIRST * DAY;
      if (w > this.cum[this.cum.length - 1]) throw new ScheduleError('The schedule runs past the year 2099. Check durations and calendars.');
      const k = this.find(w, true); let left = w - this.cum[k];
      for (const [a, b] of this.spansOn(FIRST + k)) { if (left <= b - a) return (FIRST + k) * DAY + a + left; left -= b - a; }
      return (FIRST + k + 1) * DAY;
    }
    /** The latest moment with only w minutes worked: where the next start sits. */
    startAt(w) {
      if (w >= this.cum[this.cum.length - 1]) throw new ScheduleError('The schedule runs past the year 2099. Check durations and calendars.');
      const k = this.find(Math.max(0, w), false); let left = Math.max(0, w) - this.cum[k];
      for (const [a, b] of this.spansOn(FIRST + k)) { if (left < b - a) return (FIRST + k) * DAY + a + left; left -= b - a; }
      return (FIRST + k + 1) * DAY;
    }
    nextStart(t) { return this.startAt(this.W(t)); }
    prevFinish(t) { return this.finishAt(this.W(t)); }
    minutes(days) { return Math.round(days * this.hours * 60); }
    days(min) { return Math.round((min / (this.hours * 60)) * 100) / 100; }
    /** Working days in [from, to), as day indexes. */
    countDays(from, to) { let n = 0; for (let i = from; i < to; i++) if (this.works(i)) n++; return n; }
  }
  const ALWAYS = new Calendar({ id: '24h', name: '24 hours', hours_per_day: 24, week: Object.fromEntries(DAYS.map((d) => [d, [['00:00', '24:00']]])) });

  /* ── the critical path ── */
  const isMilestone = (a) => a.type === 'start_milestone' || a.type === 'finish_milestone';
  const spansOthers = (a) => a.type === 'loe' || a.type === 'summary';
  const remainingDays = (a) => (a.actual_finish || isMilestone(a) ? 0 : a.remaining != null ? a.remaining : a.actual_start ? a.duration * (1 - (a.percent || 0) / 100) : a.duration);

  function findLoop(ids, out) {
    const state = new Map(), left = new Set(ids);
    for (const start of ids) {
      if (state.get(start)) continue;
      const stack = [[start, 0]]; state.set(start, 1);
      while (stack.length) {
        const top = stack[stack.length - 1], next = (out.get(top[0]) || []).filter((l) => left.has(l.to))[top[1]++];
        if (!next) { state.set(top[0], 2); stack.pop(); continue; }
        if (state.get(next.to) === 1) { const path = stack.map((x) => x[0]); return path.slice(path.indexOf(next.to)).concat(next.to); }
        if (!state.get(next.to)) { state.set(next.to, 1); stack.push([next.to, 0]); }
      }
    }
    return ids;
  }

  /** Work out every date and float. Never changes the project it is given.
   *  Returns { acts: Map(id -> dates), links, order, start, finish, dataDate, cals, warnings }. All times are minutes. */
  function schedule(p, ready, opts = {}) { // `ready`: calendars from an earlier result, to save building them again on repeat runs. `opts`: { rank, hold }, used by leveling to take work in turn and hold it back
    const set = p.project || {}, warnings = [];
    const cals = ready || new Map(p.calendars.map((c) => [c.id, new Calendar(c)]));
    const defaultCal = cals.get(set.default_calendar) || cals.values().next().value;
    if (!defaultCal) throw new ScheduleError('The schedule has no calendar.');
    const acts = new Map(p.activities.map((a) => [a.id, a]));
    const calOf = (a) => cals.get(a.calendar) || defaultCal;
    const begin = parse(set.data_date) || parse(set.start);
    if (!begin) throw new ScheduleError('The schedule needs a start date.');
    const dataDate = begin.min, override = set.progress === 'override';
    const links = [];
    for (const l of p.links) {
      const a = acts.get(l.from), b = acts.get(l.to);
      if (!a || !b) { warnings.push(`A link from ${l.from} to ${l.to} was ignored: one end does not exist.`); continue; }
      const cal = l.elapsed ? ALWAYS : { predecessor: calOf(a), successor: calOf(b), project: defaultCal, '24h': ALWAYS }[set.lag_calendar || 'predecessor'] || calOf(a);
      links.push({ from: l.from, to: l.to, type: l.type || 'FS', lag: l.lag || 0, elapsed: !!l.elapsed, cal, lagMin: cal.minutes(l.lag || 0), link: l });
    }
    const real = links.filter((l) => !spansOthers(acts.get(l.from)) && !spansOthers(acts.get(l.to)));
    const into = new Map(), out = new Map();
    for (const id of acts.keys()) { into.set(id, []); out.set(id, []); }
    for (const l of real) { into.get(l.to).push(l); out.get(l.from).push(l); }

    // order the network; whatever is left over is a loop
    const need = new Map([...into].map(([id, l]) => [id, l.length])), first = [...need].filter(([, n]) => !n).map(([id]) => id), order = opts.rank ? [] : first;
    if (opts.rank) { // leveling: of the work that is ready, the one with the least room goes next
      const heap = [], less = (a, b) => { const x = opts.rank.get(a), y = opts.rank.get(b); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] < y[i]; return false; }, swap = (i, j) => { const t = heap[i]; heap[i] = heap[j]; heap[j] = t; };
      const push = (v) => { heap.push(v); for (let i = heap.length - 1; i > 0;) { const u = (i - 1) >> 1; if (!less(heap[i], heap[u])) break; swap(i, u); i = u; } }, pop = () => { const v = heap[0], end = heap.pop(); if (heap.length) { heap[0] = end; for (let i = 0; ;) { let m = i; for (const k of [2 * i + 1, 2 * i + 2]) if (k < heap.length && less(heap[k], heap[m])) m = k; if (m === i) break; swap(i, m); i = m; } } return v; };
      first.forEach(push); while (heap.length) { const id = pop(); order.push(id); for (const l of out.get(id)) { need.set(l.to, need.get(l.to) - 1); if (!need.get(l.to)) push(l.to); } }
    } else for (let i = 0; i < order.length; i++) for (const l of out.get(order[i])) { need.set(l.to, need.get(l.to) - 1); if (!need.get(l.to)) order.push(l.to); }
    if (order.length < acts.size) {
      const done = new Set(order), loop = findLoop([...acts.keys()].filter((id) => !done.has(id)), out);
      throw new ScheduleError(`The logic goes round in a loop: ${loop.join(' → ')}. Remove one of those links.`, { loop });
    }

    // a date with no time means the whole day: its first working minute for a start, its last for a finish
    const at = (s, cal, end) => {
      const q = parse(s); if (!q) return null;
      if (!q.dateOnly) return q.min;
      const sp = cal.spansOn(q.min / DAY);
      return end ? q.min + (sp.length ? sp[sp.length - 1][1] : 17 * 60) : q.min + (sp.length ? sp[0][0] : 0);
    };
    const shift = (l, t) => (l.lagMin ? l.cal.finishAt(l.cal.W(t) + l.lagMin) : t);
    const unshift = (l, t) => (l.lagMin ? l.cal.startAt(l.cal.W(t) - l.lagMin) : t); // the latest moment that still leaves the lag

    // the most work that can be behind an activity whose start (or finish) must fall by t. A start needs care: if t is outside this
    // calendar's hours the next start would come after t, so the latest allowed start is the last minute before the shift ended
    const by = (cal, t, isStart) => { const w = cal.W(t); return isStart && cal.startAt(w) > t ? w - 1 : w; };
    const latest = (s, t) => s.cal.startAt(s.cal.W(t)); // Friday 17:00 is as good as Monday 08:00 to a finish on that calendar
    const point = (a, r) => r.dur === 0 && a.type !== 'finish_milestone'; // sits on a start even when its finish is linked

    /* forward pass */
    const R = new Map();
    for (const id of order) {
      const a = acts.get(id), cal = calOf(a), r = { id, cal, started: !!a.actual_start, done: !!a.actual_finish, drivers: [], held: '' };
      R.set(id, r);
      if (spansOthers(a)) continue;
      r.dur = cal.minutes(remainingDays(a));
      r.actualStart = r.started || r.done ? at(a.actual_start || a.actual_finish, cal, false) : null;
      if (r.done) { r.es = r.actualStart; r.ef = Math.max(r.es, at(a.actual_finish, cal, true)); if (a.type === 'start_milestone') r.ef = r.es; else if (isMilestone(a)) r.es = r.ef; r.rs = r.ef; continue; }
      let w = cal.W(dataDate); r.held = 'data date';
      for (const l of into.get(id)) {
        const q = R.get(l.from);
        if (override && r.started && (l.type === 'FS' || l.type === 'SS')) { l.w = -Infinity; continue; }
        const t = shift(l, l.type === 'FS' || l.type === 'FF' ? q.ef : q.es);
        l.w = l.type === 'FS' || l.type === 'SS' ? cal.W(t) : cal.W(t) - r.dur;
        if (l.w > w) { w = l.w; r.held = 'logic'; }
      }
      if (r.started && a.resume) { const rw = cal.W(at(a.resume, cal, false)); if (rw > w) { w = rw; r.held = 'resume date'; } }
      if (!r.started) for (const c of [a.constraint, a.constraint2]) {
        if (!c || !c.type) continue;
        const finish = /finish|FN|FO|MF/.test(c.type), t = at(c.date, cal, finish);
        if (t == null) continue;
        const cw = finish ? cal.W(t) - r.dur : cal.W(t);
        if ((c.type === 'SNET' || c.type === 'SO' || c.type === 'FNET' || c.type === 'FO') && cw > w) { w = cw; r.held = 'constraint'; }
        if (c.type === 'MS' || c.type === 'MF') { r.broken = w > cw; w = cw; r.held = 'constraint'; }
      }
      const firm = [a.constraint, a.constraint2].some((c) => c && (c.type === 'MS' || c.type === 'MF'));
      if (!r.started && a.level && !firm) { const t = at(a.level, cal, false), lw = t == null ? -Infinity : cal.W(t); if (lw > w) { w = lw; r.held = 'leveling'; } }
      if (opts.hold && !r.started && !firm) { const lw = opts.hold(a, r, w); if (lw > w) { w = lw; r.held = 'leveling'; } }
      r.drivers = into.get(id).filter((l) => l.w === w);
      if (r.drivers.length && !['constraint', 'resume date', 'leveling'].includes(r.held)) r.held = 'logic';
      r.w = w;
      place(a, r);
    }
    function place(a, r) {
      if (r.dur > 0) { r.rs = r.cal.startAt(r.w); r.ef = r.cal.finishAt(r.w + r.dur); }
      else r.rs = r.ef = a.type === 'finish_milestone' ? Math.max(r.cal.finishAt(r.w), r.cal.finishAt(r.cal.W(dataDate))) : r.cal.startAt(r.w);
      r.es = r.started ? r.actualStart : r.rs;
    }

    const live = order.filter((id) => !spansOthers(acts.get(id)));
    const finish = live.reduce((t, id) => Math.max(t, R.get(id).ef), -Infinity);
    const start = live.reduce((t, id) => Math.min(t, R.get(id).es), Infinity);

    /* backward pass */
    const must = set.must_finish ? at(set.must_finish, defaultCal, true) : null;
    const target = must != null ? must : finish;
    for (let i = order.length - 1; i >= 0; i--) {
      const a = acts.get(order[i]), r = R.get(a.id), cal = r.cal;
      if (spansOthers(a) || r.done) continue;
      let w = cal.W(target); // late finish, in working minutes
      for (const l of out.get(a.id)) {
        const s = R.get(l.to);
        if (s.done || l.w === -Infinity) continue;
        if (l.type === 'FS') w = Math.min(w, by(cal, unshift(l, s.ls), point(a, r)));
        else if (l.type === 'FF') w = Math.min(w, by(cal, unshift(l, latest(s, s.lf)), point(a, r)));
        else if (!r.started) w = Math.min(w, by(cal, unshift(l, l.type === 'SS' ? s.ls : latest(s, s.lf)), a.type !== 'finish_milestone') + r.dur);
      }
      if (!r.started) for (const c of [a.constraint, a.constraint2]) {
        if (!c || !c.type) continue;
        const end = /^(FN|FO|MF)/.test(c.type), t = at(c.date, cal, end);
        if (t == null) continue;
        const cw = end ? cal.W(t) : cal.W(t) + r.dur;
        if (/^(SNLT|SO|FNLT|FO)$/.test(c.type)) w = Math.min(w, cw);
        if (c.type === 'MS' || c.type === 'MF') w = cw;
      }
      r.lw = w;
      if (r.dur > 0) { r.lf = cal.finishAt(w); r.ls = cal.startAt(w - r.dur); }
      else r.lf = r.ls = a.type === 'finish_milestone' ? cal.finishAt(w) : cal.startAt(w);
    }

    /* free float, and as-late-as-possible activities, from the end back */
    const freeOf = (id) => {
      const r = R.get(id), a = acts.get(id); let w = Infinity;
      for (const l of out.get(id)) {
        const s = R.get(l.to);
        if (s.done || l.w === -Infinity) continue;
        if (l.type === 'FS') w = Math.min(w, by(r.cal, unshift(l, s.rs), point(a, r)) - r.w - r.dur);
        else if (l.type === 'FF') w = Math.min(w, by(r.cal, unshift(l, latest(s, s.ef)), point(a, r)) - r.w - r.dur);
        else if (!r.started) w = Math.min(w, by(r.cal, unshift(l, l.type === 'SS' ? s.rs : latest(s, s.ef)), a.type !== 'finish_milestone') - r.w);
      }
      return Math.max(0, w === Infinity ? r.cal.W(finish) - r.w - r.dur : w);
    };
    for (let i = live.length - 1; i >= 0; i--) {
      const a = acts.get(live[i]), r = R.get(a.id);
      if (r.done) continue;
      if (!r.started && [a.constraint, a.constraint2].some((c) => c && c.type === 'ALAP')) { const f = freeOf(a.id); if (f > 0) { r.w += f; r.held = 'as late as possible'; r.drivers = []; place(a, r); } }
    }
    const limit = set.critical_float || 0;
    for (const id of live) {
      const r = R.get(id);
      if (r.done) { r.tf = r.ff = null; r.critical = false; continue; }
      r.ff = r.cal.days(freeOf(id));
      r.tfMin = r.lw - r.w - r.dur; r.tf = r.cal.days(r.tfMin);
    }

    /* the longest path: what drives the finish, followed back link by link */
    const path = new Set(), queue = live.filter((id) => R.get(id).ef === finish);
    while (queue.length) { const id = queue.pop(); if (path.has(id)) continue; path.add(id); for (const l of R.get(id).drivers) queue.push(l.from); }
    for (const id of live) { const r = R.get(id); r.longest = path.has(id); if (!r.done) r.critical = set.critical === 'longest' ? r.longest : r.tf <= limit; }

    /* level of effort and summary activities take their dates from the work around them */
    const wbsKids = new Map(); for (const w of p.wbs || []) { if (!wbsKids.has(w.parent || '')) wbsKids.set(w.parent || '', []); wbsKids.get(w.parent || '').push(w.id); }
    const under = (id, seen = new Set()) => { if (seen.has(id)) return seen; seen.add(id); for (const k of wbsKids.get(id) || []) under(k, seen); return seen; };
    for (const a of acts.values()) {
      if (!spansOthers(a)) continue;
      const r = R.get(a.id); let s = Infinity, f = -Infinity;
      if (a.type === 'summary') { const ids = under(a.wbs || ''); for (const id of live) if (ids.has(acts.get(id).wbs || '')) { s = Math.min(s, R.get(id).es); f = Math.max(f, R.get(id).ef); } }
      else for (const l of links) {
        const mine = l.to === a.id, o = mine ? R.get(l.from) : l.from === a.id ? R.get(l.to) : null;
        if (!o || o.es == null) continue;
        if (mine) { if (l.type === 'SS') s = Math.min(s, shift(l, o.es)); else if (l.type === 'FS') s = Math.min(s, r.cal.nextStart(shift(l, o.ef))); else f = Math.max(f, shift(l, l.type === 'FF' ? o.ef : o.es)); }
        else if (l.type === 'FF') f = Math.max(f, unshift(l, o.ef)); else if (l.type === 'FS') f = Math.max(f, r.cal.prevFinish(unshift(l, o.es))); else s = Math.min(s, unshift(l, o.es));
      }
      if (a.actual_start) s = at(a.actual_start, r.cal, false);
      if (s === Infinity) s = r.cal.nextStart(f > -Infinity ? Math.min(f, dataDate) : dataDate);
      if (f === -Infinity || f < s) f = r.cal.finishAt(r.cal.W(s) + Math.max(1, r.cal.minutes(a.duration)));
      if (a.actual_finish) f = at(a.actual_finish, r.cal, true);
      Object.assign(r, { es: s, rs: s, ef: f, ls: s, lf: f, tf: null, ff: null, dur: 0, critical: false, longest: false, spans: true });
    }
    for (const r of R.values()) if (r.broken) warnings.push(`${r.id} has a mandatory date earlier than its predecessors allow, so its dates break the logic.`);
    return { acts: R, links, into, out, order, start, finish, dataDate, target, must, cals, defaultCal, calOf, warnings };
  }

  /** Follow the driving links back from an activity: why is it on this date? Nearest first. */
  function driversOf(p, result, id) {
    const steps = [], seen = new Set(); let at_ = id;
    while (at_ && !seen.has(at_)) {
      seen.add(at_);
      const r = result.acts.get(at_); if (!r) break;
      const l = r.done || r.spans ? null : r.drivers[0];
      steps.push({ id: at_, es: r.es, ef: r.ef, done: r.done, held: r.done ? 'actual dates' : r.held, link: l ? { from: l.from, type: l.type, lag: l.lag, elapsed: l.elapsed } : null, also: l ? r.drivers.slice(1).map((x) => x.from) : [] });
      at_ = l ? l.from : null;
    }
    return steps;
  }

  return { ScheduleError, DAY, DAYS, Calendar, ALWAYS, parse, isDate, iso, day, finishDay, dayIndex, fromIndex, weekday, schedule, driversOf, isMilestone, spansOthers, remainingDays, spans };
});
