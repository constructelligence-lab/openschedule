/* The view from further away: one schedule cut down to a page for an owner, and several jobs side by side. Nothing here changes a schedule. */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports, api = node ? factory(require('./engine.js'), require('./core.js'), require('./analyze.js'), require('./xlsx.js')) : factory(root.OSEngine, root.OSCore, root.OSAnalyze, root.OSXlsx);
  if (node) module.exports = api; else root.OSJobs = api;
})(typeof self !== 'undefined' ? self : this, function (E, C, A, X) {
  'use strict';
  const pct = (done, all) => (all ? Math.round((done / all) * 1000) / 10 : 0), min = (l) => l.reduce((a, b) => (b < a ? b : a), Infinity), max = (l) => l.reduce((a, b) => (b > a ? b : a), -Infinity), BY = { wbs: 'Group', area: 'Location', trade: 'Trade' };

  /** The stretches a list of [from, to] covers, as days. A gap of a weekend or less is closed. */
  function spans(l) { const out = []; for (const [a, b] of l.map(([x, y]) => [E.dayIndex(E.day(x)), E.dayIndex(E.finishDay(y))]).sort((x, y) => x[0] - y[0])) { const z = out.at(-1); if (z && a - z[1] <= 4) z[1] = Math.max(z[1], b); else out.push([a, b]); } return out.map(([a, b]) => ({ from: E.fromIndex(a), to: E.fromIndex(b) })); }
  /** What a set of activities adds up to: the dates they span, how much is done (weighted by working time) and whether the finish depends on them. */
  function roll(acts, r) {
    const live = acts.filter((a) => !E.spansOthers(a)), use = live.length ? live : acts, x = use.map((a) => r.acts.get(a.id)); let all = 0, done = 0; use.forEach((a, i) => { const k = x[i], w = k.cal.minutes(a.duration); all += w; done += k.done ? w : k.started ? Math.max(0, w - k.dur) : 0; });
    const es = min(x.map((k) => k.es)), ef = max(x.map((k) => k.ef)), based = use.filter((a) => a.baseline), finish = E.finishDay(ef), complete = x.every((k) => k.done), bf = based.length ? based.reduce((m, a) => (a.baseline.finish > m ? a.baseline.finish : m), '') : '';
    return { es, ef, start: E.day(es), finish, percent: complete ? 100 : Math.min(99.9, pct(done, all)), complete, critical: x.some((k) => k.longest && !k.done), hot: spans(x.filter((k) => k.longest && !k.done && k.ef > k.es).map((k) => [k.rs && k.rs > k.es ? k.rs : k.es, k.ef])), count: use.length, baseline_start: based.length ? based.reduce((m, a) => (a.baseline.start < m ? a.baseline.start : m), '9999') : '', baseline_finish: bf, slip: bf ? E.dayIndex(finish) - E.dayIndex(bf) : null };
  }

  /** A schedule on one page: a bar for each group, and the milestones. o.by: wbs, area or trade (chosen from what the schedule has); o.levels: how
   *  many levels of groups; o.milestones: the most to show. Whatever is left out is counted, never dropped in silence. */
  function onepage(p, o = {}) {
    if (!p.activities.length) throw new C.ScheduleError('Add some work first.'); const r = E.schedule(p), work = p.activities.filter((a) => !E.isMilestone(a)), used = (k) => new Set(work.map((a) => a[k]).filter(Boolean)).size;
    if (o.by && !Object.hasOwn(BY, o.by)) throw new C.ScheduleError(`Group by one of: ${Object.keys(BY).join(', ')}.`); const by = o.by || (used('wbs') > 1 ? 'wbs' : used('area') > 1 ? 'area' : used('trade') > 1 ? 'trade' : 'wbs'), want = Math.max(1, Math.min(4, Math.round(+o.levels) || 1)), rows = [];
    if (by === 'wbs') {
      const at = new Map(p.wbs.map((w) => [w.id, w])), chain = (id) => { const out = []; for (let w = at.get(id); w && out.length < 30; w = at.get(w.parent)) out.unshift(w); return out; }, all = work.map((a) => [a, chain(a.wbs)]);
      let skip = 0; while (skip < 20 && all.length && all.every(([, c]) => c.length > skip + 1 && c[skip].id === all[0][1][skip].id)) skip++; // one group around everything says nothing on its own
      const tree = { kids: new Map(), acts: [] }; for (const [a, c] of all) { let t = tree; for (const w of c.slice(skip, skip + want)) { if (!t.kids.has(w.id)) t.kids.set(w.id, { w, kids: new Map(), acts: [] }); t = t.kids.get(w.id); t.acts.push(a); } if (!c.slice(skip).length) tree.acts.push(a); }
      const order = new Map(p.wbs.map((w, i) => [w.id, i])), walk = (t, depth) => { for (const k of [...t.kids.values()].sort((x, y) => order.get(x.w.id) - order.get(y.w.id))) { rows.push({ name: k.w.name, depth, ...roll(k.acts, r) }); if (k.kids.size > 1) walk(k, depth + 1); } }; walk(tree, 0); if (tree.acts.length) rows.push({ name: rows.length ? 'Not in a group' : 'All work', made: true, depth: 0, ...roll(tree.acts, r) });
    } else { const m = new Map(); for (const a of work) { const k = a[by] || ''; (m.get(k) || m.set(k, []).get(k)).push(a); } for (const [k, l] of m) rows.push({ name: k || (by === 'area' ? 'No location given' : 'No trade given'), made: !k, depth: 0, ...roll(l, r) }); rows.sort((a, b) => a.es - b.es || a.ef - b.ef); }
    const points = p.activities.filter(E.isMilestone).map((a) => { const x = r.acts.get(a.id), first = a.type === 'start_milestone', t = first ? x.es : x.ef, d = first ? E.day(t) : E.finishDay(t), b = a.baseline ? (first ? a.baseline.start : a.baseline.finish) : ''; return { id: a.id, name: a.name, at: t, first, date: d, done: !!x.done, critical: !!x.longest && !x.done, baseline: b, slip: b ? E.dayIndex(d) - E.dayIndex(b) : null, fixed: !!a.constraint }; }).sort((a, b) => a.at - b.at);
    const most = o.milestones == null ? 14 : Math.max(0, Math.round(+o.milestones) || 0), rank = (m) => (m === points.at(-1) ? 4 : 0) + (m.fixed ? 2 : 0) + (m.done ? 0 : 1), keep = new Set([...points].sort((a, b) => rank(b) - rank(a) || a.at - b.at).slice(0, most)), sum = A.summary(p, r);
    return { ...sum, by, levels: want, rows, milestones: points.filter((m) => keep.has(m)), milestones_left_out: points.length - keep.size, from: E.day(r.start), to: [sum.finish, sum.contract_finish, sum.baseline_finish].sort().pop() };
  }

  /** Several jobs side by side. list: [{ name, project }]. A job that cannot be calculated is listed with its reason. */
  function together(list) {
    const jobs = [], use = new Map(); let now = '';
    list.forEach((e, i) => {
      try {
        const p = e.project; if (!p.activities.length) throw new C.ScheduleError('This schedule is empty.'); const r = E.schedule(p), s = A.summary(p, r), h = A.health(p), next = p.activities.filter((a) => E.isMilestone(a) && !r.acts.get(a.id).done).map((a) => { const x = r.acts.get(a.id); return { id: a.id, name: a.name, date: a.type === 'start_milestone' ? E.day(x.es) : E.finishDay(x.ef) }; }).sort((a, b) => (a.date < b.date ? -1 : 1))[0] || null;
        if (s.data_date > now) now = s.data_date; jobs.push({ key: i, file: e.name || '', name: s.name, start: s.start, finish: s.finish, data_date: s.data_date, percent_complete: s.percent_complete, contract_finish: s.contract_finish || '', days_late: s.days_late, baseline_finish: s.baseline_finish, slip: s.slip_from_baseline, activities: s.activities, complete: s.complete === s.activities, checks_passed: h.passed, checks_run: h.run, roadblocks: (p.roadblocks || []).filter((b) => !b.cleared).length, next });
        for (const a of p.activities) { const x = r.acts.get(a.id); if (!a.trade || x.done || E.spansOthers(a) || E.isMilestone(a)) continue; const k = a.trade.trim().toLowerCase(); if (!use.has(k)) use.set(k, { trade: a.trade.trim(), jobs: new Map() }); const u = use.get(k); if (!u.jobs.has(i)) u.jobs.set(i, []); u.jobs.get(i).push([E.dayIndex(E.day(Math.max(x.rs || x.es, x.es))), E.dayIndex(E.finishDay(x.ef)), a.id]); }
      } catch (x) { if (!(x instanceof E.ScheduleError)) throw x; jobs.push({ key: i, file: e.name || '', name: (e.project && e.project.project && e.project.project.name) || e.name || '?', error: x.message }); }
    });
    const good = jobs.filter((j) => !j.error), clashes = [];
    for (const u of use.values()) {
      if (u.jobs.size < 2) continue; const days = new Map(); for (const [i, l] of u.jobs) for (const [a, b] of l) for (let d = a; d <= b; d++) { if (!days.has(d)) days.set(d, new Set()); days.get(d).add(i); }
      let run = null; const close = () => { if (run) clashes.push({ trade: u.trade, from: E.fromIndex(run.from), to: E.fromIndex(run.to), days: run.to - run.from + 1, jobs: [...run.jobs].sort((x, y) => x - y).map((i) => jobs.find((j) => j.key === i).name), keys: [...run.jobs].sort((x, y) => x - y) }); run = null; };
      for (const d of [...days.keys()].sort((x, y) => x - y)) { const s = days.get(d); if (s.size < 2 || d < E.dayIndex(now)) continue; if (run && d - run.to > 3) close(); if (!run) run = { from: d, to: d, jobs: new Set() }; run.to = d; for (const i of s) run.jobs.add(i); } close();
    }
    clashes.sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : b.days - a.days)); for (const j of good) j.days_old = E.dayIndex(now) - E.dayIndex(j.data_date);
    return { jobs, clashes, latest: now, late: good.filter((j) => j.days_late > 0).length, from: good.length ? good.map((j) => j.start).sort()[0] : '', to: good.length ? good.flatMap((j) => [j.finish, j.contract_finish]).sort().pop() : '' };
  }
  /** The same as an Excel file. */
  function sheet(t) {
    const D = (d) => (d ? { v: d, s: 'date' } : ''), N = (n) => (n == null ? '' : { v: n, s: 'num' });
    return X.workbook([{ name: 'Jobs', filter: true, rows: [['Job', 'Data date', 'Complete %', 'Start', 'Finish', 'Contract finish', 'Days late', 'Baseline finish', 'Days from baseline', 'Next milestone', 'Milestone date', 'Checks passed', 'Open roadblocks', 'Note'], ...t.jobs.map((j) => (j.error ? [j.name, '', '', '', '', '', '', '', '', '', '', '', '', j.error] : [j.name, D(j.data_date), N(j.percent_complete), D(j.start), D(j.finish), D(j.contract_finish), N(j.days_late), D(j.baseline_finish), N(j.slip), j.next ? j.next.name : '', D(j.next && j.next.date), `${j.checks_passed} of ${j.checks_run}`, N(j.roadblocks), '']))] }, { name: 'Same trade, two jobs', filter: true, rows: [['Trade', 'From', 'To', 'Calendar days', 'Jobs'], ...t.clashes.map((c) => [c.trade, D(c.from), D(c.to), N(c.days), c.jobs.join(', ')])] }]);
  }
  return { BY, onepage, together, sheet };
});
