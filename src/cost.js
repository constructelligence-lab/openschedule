/* Money over time: a cash-flow curve on early and late dates, and earned value against the baseline.
 * Cost is spread evenly over the working time of each activity. Real spending is lumpier: deposits, deliveries and retainage are not modeled. */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports, api = factory(node ? require('./engine.js') : root.OSEngine, node ? require('./resources.js') : root.OSResources);
  if (node) module.exports = api; else root.OSCost = api;
})(typeof self !== 'undefined' ? self : this, function (E, R) {
  'use strict';
  const { DAY } = E, r2 = (x) => Math.round(x * 100) / 100, share = (x) => Math.round(x * 1000) / 1000;
  const done = (a) => (a.actual_finish ? 1 : a.actual_start ? (a.percent || 0) / 100 : 0);
  const key = (d, by) => (by === 'week' ? E.fromIndex(d - ((E.weekday(d) + 6) % 7)) : E.fromIndex(d).slice(0, 7));
  function periods(from, to, by) { const out = []; for (let d = from; d <= to; d++) { const k = key(d, by); if (out[out.length - 1] !== k) out.push(k); } return out; }

  /** Cost by month or week. -> { by, rows: [{ period, spent, early, late, total_early, total_late }], budget, spent, to_go } */
  function flow(p, r, by) {
    r = r || E.schedule(p); const cells = new Map(), put = (t, k, v) => { const id = key(Math.floor(t / DAY), by); if (!cells.has(id)) cells.set(id, { spent: 0, early: 0, late: 0 }); cells.get(id)[k] += v; };
    const spread = (cal, s, f, k, v) => { if (!v) return; const l = []; if (f > s) R.stretches(cal, s, f, (d, x, y) => l.push([x, y - x])); const all = l.reduce((t, x) => t + x[1], 0); if (!all) put(Math.max(s, 0) - (f === s && s % DAY === 0 ? 1 : 0), k, v); else for (const [x, m] of l) put(x, k, v * m / all); };
    let budget = 0, gone = 0, left = 0, last = r.finish;
    for (const a of p.activities) {
      const x = r.acts.get(a.id), b = R.budget(p, a), paid = R.spent(a); if (!b && !paid) continue; budget += b;
      if (x.spans) { const cut = Math.max(x.es, Math.min(x.ef, r.dataDate)), all = x.cal.W(x.ef) - x.cal.W(x.es) || 1, past = (x.cal.W(cut) - x.cal.W(x.es)) / all * b; spread(x.cal, x.es, cut, 'spent', paid == null ? past : paid); spread(x.cal, cut, x.ef, 'early', b - past); spread(x.cal, cut, x.ef, 'late', b - past); gone += paid == null ? past : paid; left += b - past; continue; }
      const did = done(a), was = paid == null ? b * did : paid, rest = b * (1 - did);
      if (was) spread(x.cal, x.started || x.done ? x.es : r.dataDate - 1, x.done ? x.ef : Math.max(x.es, r.dataDate), 'spent', was); if (!x.done) { spread(x.cal, x.rs, x.ef, 'early', rest); const slack = x.tfMin >= 0 ? x : null; spread(x.cal, slack ? x.ls : x.rs, slack ? x.lf : x.ef, 'late', rest); if (slack && x.lf > last) last = x.lf; } gone += was; left += x.done ? 0 : rest;
    }
    const ids = [...cells.keys()].sort(), day = (k) => E.dayIndex(k.length === 7 ? k + '-01' : k), rows = ids.length ? periods(day(ids[0]), day(ids[ids.length - 1]), by) : []; let e = 0, l = 0;
    return { by: by === 'week' ? 'week' : 'month', budget: r2(budget), spent: r2(gone), to_go: r2(left), forecast: r2(gone + left), rows: rows.map((k) => { const c = cells.get(k) || { spent: 0, early: 0, late: 0 }; e += c.spent + c.early; l += c.spent + c.late; return { period: k, spent: r2(c.spent), early: r2(c.early), late: r2(c.late), total_early: r2(e), total_late: r2(l) }; }) };
  }

  const planned = (p) => (a) => (a.baseline ? (a.baseline.cost != null ? a.baseline.cost : R.budget(p, a)) : 0);
  /** How much of the baseline should have been done by a moment, from its dates and the activity's own calendar. */
  function plan(p, cals) { const cost = planned(p); return p.activities.filter((a) => a.baseline).map((a) => { const cal = cals.get(a.calendar) || cals.get(p.project.default_calendar), s = cal.W(E.dayIndex(a.baseline.start) * DAY), f = cal.W((E.dayIndex(a.baseline.finish) + 1) * DAY); return { a, b: cost(a), at: (t) => { const w = cal.W(t); return f > s ? Math.max(0, Math.min(1, (w - s) / (f - s))) : t >= E.dayIndex(a.baseline.finish) * DAY + 1 ? 1 : 0; } }; }); }
  function totals(p, r) {
    const by = new Map(plan(p, r.cals).map((x) => [x.a.id, x])), sum = () => ({ budget: 0, baseline: 0, planned: 0, earned: 0, actual: 0, known: 0, open: 0 }), all = sum(), trades = new Map(), silent = [];
    for (const a of p.activities) {
      const b = R.budget(p, a), q = by.get(a.id), x = r.acts.get(a.id), paid = R.spent(a); if (!b && !paid && !(q && q.b)) continue; const pv = q ? q.at(r.dataDate) * q.b : 0, scope = q ? q.b : b, ev = x.spans ? (q ? pv : scope * Math.max(0, Math.min(1, (r.dataDate - x.es) / Math.max(1, x.ef - x.es)))) : done(a) * scope, k = a.trade || ''; if (!trades.has(k)) trades.set(k, sum());
      if (ev > 0 && paid == null) silent.push(a.id); for (const t of [all, trades.get(k)]) { t.budget += b; t.baseline += q ? q.b : 0; t.planned += pv; t.earned += ev; t.actual += paid || 0; if (paid != null) t.known += ev; t.open += scope - ev; }
    }
    return { all, trades, silent };
  }
  /** The usual measures. CPI only counts work whose actual cost has been entered, and says how much that is. */
  function measures(t) {
    const o = { budget: r2(t.budget), planned: r2(t.planned), earned: r2(t.earned), actual: r2(t.actual), schedule_variance: r2(t.earned - t.planned), spi: t.planned > 0 ? share(t.earned / t.planned) : null, covered: t.earned > 0 ? share(t.known / t.earned) : null }; const cpi = t.actual > 0 && t.known > 0 ? t.known / t.actual : null;
    return { ...o, cost_variance: cpi ? r2(t.known - t.actual) : null, cpi: cpi ? share(cpi) : null, at_completion: cpi ? r2(t.actual + (t.earned - t.known + t.open) / cpi) : null, variance_at_completion: cpi ? r2(t.earned + t.open - (t.actual + (t.earned - t.known + t.open) / cpi)) : null };
  }
  /** Earned value now, by trade, and as a curve: the plan for the whole job, and what was earned and spent at each saved update. */
  function earned(p, r) {
    r = r || E.schedule(p); const t = totals(p, r), acts = plan(p, r.cals), base = acts.reduce((n, x) => n + x.b, 0), curve = [], points = [];
    if (base) { const s = Math.min(...acts.map((x) => E.dayIndex(x.a.baseline.start))), f = Math.max(...acts.map((x) => E.dayIndex(x.a.baseline.finish))) + 1, step = Math.max(1, Math.ceil((f - s) / 60)); for (let d = s; ; d = Math.min(f, d + step)) { curve.push({ date: E.fromIndex(d), planned: r2(acts.reduce((n, x) => n + x.b * x.at(d * DAY), 0)) }); if (d >= f) break; } }
    for (const u of [...(p.updates || []).map((x) => x.project), p]) { const q = u === p ? r : E.schedule(u); if (points.length && points[points.length - 1].date === E.day(q.dataDate)) points.pop(); const m = totals(u, q).all; points.push({ date: E.day(q.dataDate), earned: r2(m.earned), actual: m.known ? r2(m.actual) : null }); }
    return { has_baseline: acts.length > 0, baseline_budget: r2(base), ...measures(t.all), no_actual_cost: t.silent, trades: [...t.trades].map(([trade, x]) => ({ trade, ...measures(x) })).sort((a, b) => b.budget - a.budget), curve, points };
  }
  return { flow, earned };
});
