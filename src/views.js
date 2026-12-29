/* Which activities to look at, and how: filters, paths through the logic, grouping, sorting and bar colors.
 * Shared by the Gantt, the PDF and the MCP server, so all three show the same thing. */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports, api = factory(node ? require('./engine.js') : root.OSEngine, node ? require('./resources.js') : root.OSResources);
  if (node) module.exports = api; else root.OSViews = api;
})(typeof self !== 'undefined' ? self : this, function (E, R) {
  'use strict';
  const NONE = '(none)', LISTS = ['status', 'trade', 'area', 'group', 'mark', 'checks'], STATUS = ['not started', 'in progress', 'complete'];
  const MARKS = { yellow: '#ffe45c', green: '#8fe388', blue: '#8fd0ff', pink: '#ffa6cf' };
  const CHECKS = { critical: 'Critical', milestone: 'Milestones', late: 'Behind baseline', nopred: 'No predecessor', nosucc: 'No successor', fixed: 'Fixed date', blocked: 'Open roadblock', notes: 'Has notes', over: 'Crew overbooked', leveled: 'Held back by leveling' };
  const PATHS = { driving: 'What drives it', before: 'Everything before it', after: 'Everything after it', driven: 'What it drives' };
  const COLORS = { critical: 'Critical', trade: 'Trade', area: 'Location', group: 'Group', status: 'Status', float: 'Float', slip: 'Against baseline' }, GROUPS = { wbs: 'Groups', trade: 'Trade', area: 'Location', status: 'Status', float: 'Float', month: 'Start month', none: 'No groups' };
  // seven hues that stay apart for color-blind readers; red is kept for critical work. The same list, with dark steps, is in styles.css.
  const HUES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2'], FIXED = { crit: '#d70015', done: '#aeaeb2', other: '#8e8e93', f1: '#0f4a96', f2: '#2370cd', f3: '#519ced', f4: '#84b9f3', over: '#f47230', ahead: '#257de0' };
  const has = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
  const day = (v) => (/^\d{4}-\d\d-\d\d$/.test(v || '') ? v : '');
  const blank = () => ({ text: '', status: [], trade: [], area: [], group: [], mark: [], checks: [], from: '', to: '', float: null, more: {} });
  /* Codes, custom fields and crews are different in every schedule. Each is known by a key: 'crew', 'code:41' or 'field:12'. */
  const KEYS = /^(crew|(code|field):.{1,40})$/;
  function dims(p) {
    const out = []; if ((p.resources || []).length) { const names = new Map(p.resources.map((r) => [r.id, r.name])); out.push({ key: 'crew', name: 'Crew or resource', of: (a) => (a.assign || []).map((k) => names.get(k.resource)).filter(Boolean) }); }
    for (const c of p.codes || []) { if (c.as) continue; const by = new Map(c.values.map((v) => [v.id, v])), title = new Map(), n = new Map(); for (const v of c.values) n.set(v.name, (n.get(v.name) || 0) + 1); for (const v of c.values) title.set(v.id, n.get(v.name) > 1 ? (by.get(v.parent) ? `${by.get(v.parent).name} > ${v.name}` : `${v.name}${v.short && v.short !== v.name ? ` (${v.short})` : ''}`) : v.name); out.push({ key: `code:${c.id}`, name: c.name, own: true, of: (a) => { const v = a.codes && title.get(a.codes[c.id]); return v ? [v] : []; } }); }
    for (const f of p.fields || []) out.push({ key: `field:${f.id}`, name: f.name, own: true, type: f.type, of: (a) => { const v = a.fields && a.fields[f.id]; return v == null || v === '' ? [] : [f.type === 'date' ? String(v).slice(0, 10) : String(v)]; } }); return out;
  }
  const dimOf = (p, key) => (KEYS.test(key || '') ? dims(p).find((d) => d.key === key) : null);
  /** What bars can be colored by, and rows grouped by, in this schedule. Names from the schedule itself are marked, as they are not translated. */
  const choices = (p, base) => [...Object.entries(base).filter(([k]) => k !== 'none').map(([key, name]) => ({ key, name })), ...dims(p).map(({ key, name, own }) => ({ key, name, own })), ...(base.none ? [{ key: 'none', name: base.none }] : [])];
  /** A filter from storage or an assistant: only what is understood is kept. */
  function clean(q) { const o = blank(); q = q || {}; o.text = String(q.text || '').slice(0, 200); for (const k of LISTS) o[k] = (Array.isArray(q[k]) ? q[k] : q[k] ? [q[k]] : []).map((v) => String(v).slice(0, 200)).slice(0, 200); o.checks = o.checks.filter((k) => has(CHECKS, k)); o.from = day(q.from); o.to = day(q.to); o.float = q.float == null || q.float === '' || !Number.isFinite(+q.float) ? null : +q.float; if (q.more && typeof q.more === 'object') for (const k of Object.keys(q.more).slice(0, 50)) if (KEYS.test(k)) { const l = (Array.isArray(q.more[k]) ? q.more[k] : [q.more[k]]).map((v) => String(v).slice(0, 200)).slice(0, 200); if (l.length) o.more[k] = l; } return o; }
  const count = (q) => LISTS.reduce((n, k) => n + q[k].length, 0) + Object.values(q.more || {}).reduce((n, l) => n + l.length, 0) + (q.from || q.to ? 1 : 0) + (q.float != null ? 1 : 0);
  const top = (x) => (x.wbs || '').split(' > ')[0];

  /** Facts about each activity that its row does not carry. */
  function context(p, r) {
    let crowded; const over = () => crowded || (crowded = new Set((p.resources || []).some((x) => x.limit != null) ? R.over(p, r || E.schedule(p)).flatMap((o) => o.ids) : []));
    const preds = new Set(p.links.map((l) => l.to)), succs = new Set(p.links.map((l) => l.from)), act = new Map(p.activities.map((a) => [a.id, a])), blocked = new Set((p.roadblocks || []).filter((b) => !b.cleared).map((b) => b.activity));
    return { is: { critical: (x) => x.critical && x.status !== 'complete', milestone: (x) => /milestone/.test(x.type), late: (x) => x.slip > 0, nopred: (x) => !preds.has(x.id), nosucc: (x) => !succs.has(x.id), fixed: (x) => !!act.get(x.id).constraint, blocked: (x) => blocked.has(x.id), notes: (x) => !!act.get(x.id).notes, over: (x) => over().has(x.id), leveled: (x) => !!act.get(x.id).level && x.status === 'not started' }, act, dims: dims(p) };
  }
  /** Words of a search: all must appear, "quoted words" stay together, and a leading minus leaves out. */
  const words = (t) => [...String(t || '').toLowerCase().matchAll(/(-?)(?:"([^"]*)"?|(\S+))/g)].map((m) => ({ no: !!m[1] && !!(m[2] || m[3]), w: m[2] || m[3] || '' })).filter((k) => k.w);
  /** A test for one row. Choices within a list widen it; different lists narrow it. */
  function matcher(p, q, ctx) {
    ctx = ctx || context(p); const find = words(q.text), low = (l) => new Set(l.map((v) => v.toLowerCase())), S = Object.fromEntries(['status', 'trade', 'area', 'mark'].map((k) => [k, low(q[k])])), groups = q.group.map((g) => g.toLowerCase()), all = ctx.dims || dims(p), more = Object.entries(q.more || {}).filter(([, l]) => l.length).map(([k, l]) => [all.find((d) => d.key === k), low(l)]);
    const within = (set, v) => !set.size || set.has((v || NONE).toLowerCase());
    return (x) => within(S.status, x.status) && within(S.trade, x.trade) && within(S.area, x.area) && within(S.mark, ctx.act.get(x.id).mark) && (!groups.length || groups.some((g) => { const w = (x.wbs || NONE).toLowerCase(); return w === g || w.startsWith(g + ' > '); }))
      && more.every(([d, set]) => { if (!d) return false; const v = d.of(ctx.act.get(x.id)); return v.length ? v.some((t) => set.has(t.toLowerCase())) : set.has(NONE); })
      && (!q.checks.length || q.checks.some((k) => ctx.is[k](x))) && (!q.from || x.finish >= q.from) && (!q.to || x.start <= q.to) && (q.float == null || (x.total_float != null && x.status !== 'complete' && x.total_float <= q.float))
      && (!find.length || ((t) => find.every((k) => t.includes(k.w) !== k.no))(`${x.id} ${x.name} ${x.trade} ${x.area} ${x.wbs}${all.map((d) => ' ' + d.of(ctx.act.get(x.id)).join(' ')).join('')}`.toLowerCase()));
  }
  /** How many rows each choice in a list would give, with the other choices left as they are. */
  function counts(p, rows, q, k, ctx) {
    ctx = ctx || context(p); if (KEYS.test(k)) { const d = ctx.dims.find((y) => y.key === k), ok = matcher(p, { ...q, more: { ...q.more, [k]: [] } }, ctx), out = new Map(); for (const x of rows) { const v = d.of(ctx.act.get(x.id)), yes = ok(x) ? 1 : 0; for (const t of v.length ? v : [NONE]) out.set(t, (out.get(t) || 0) + yes); } return new Map([...out].sort((a, b) => (a[0] === NONE) - (b[0] === NONE) || a[0].localeCompare(b[0], undefined, { numeric: true }))); }
    const ok = matcher(p, { ...q, [k]: [] }, ctx), out = new Map(); if (k === 'checks') { for (const c of Object.keys(CHECKS)) out.set(c, 0); for (const x of rows) if (ok(x)) for (const c of Object.keys(CHECKS)) if (ctx.is[c](x)) out.set(c, out.get(c) + 1); return out; }
    const of = (x) => (k === 'mark' ? ctx.act.get(x.id).mark : k === 'group' ? top(x) : x[k]) || NONE; for (const x of rows) out.set(of(x), (out.get(of(x)) || 0) + (ok(x) ? 1 : 0)); if (k === 'mark') out.delete(NONE);
    const order = k === 'status' ? (a, b) => STATUS.indexOf(a) - STATUS.indexOf(b) : k === 'group' ? () => 0 : (a, b) => (a === NONE) - (b === NONE) || a.localeCompare(b, undefined, { numeric: true }); return new Map([...out].sort((a, b) => order(a[0], b[0])));
  }
  /** The activities on a path through one activity, itself included. */
  function path(r, id, kind) {
    if (!r.acts.has(id)) throw new E.ScheduleError(`There is no activity ${id}.`); const next = new Map(), add = (a, b) => (next.get(a) || next.set(a, []).get(a)).push(b);
    if (kind === 'driving' || kind === 'driven') { for (const [k, x] of r.acts) for (const l of x.done ? [] : x.drivers || []) kind === 'driving' ? add(k, l.from) : add(l.from, k); } else if (kind === 'before' || kind === 'after') { for (const l of r.links) kind === 'before' ? add(l.to, l.from) : add(l.from, l.to); } else throw new E.ScheduleError(`A path must be one of: ${Object.keys(PATHS).join(', ')}.`);
    const seen = new Set([id]), todo = [id]; while (todo.length) for (const n of next.get(todo.pop()) || []) if (!seen.has(n)) { seen.add(n); todo.push(n); } return seen;
  }

  const BANDS = [['Behind', (f) => f < 0], ['0 days', (f) => f <= 0], ['1 to 5 days', (f) => f <= 5], ['6 to 10 days', (f) => f <= 10], ['11 to 20 days', (f) => f <= 20], ['Over 20 days', () => true]];
  const band = (x) => (x.status === 'complete' ? ['Done', 9] : x.total_float == null ? [NONE, 10] : ((i) => [BANDS[i][0], i])(BANDS.findIndex((b) => b[1](x.total_float))));
  /** One color per activity. The colors depend on the whole schedule, so filtering never repaints a bar.
   *  -> { of(row) -> key, legend: [{ key, name, hex, css, n, values }] } */
  function color(p, rows, by) {
    const dim = dimOf(p, by); if (!by || by === 'critical' || !(dim || has(COLORS, by))) return null; let of, keys;
    if (dim || by === 'trade' || by === 'area' || by === 'group') {
      const act = dim && new Map(p.activities.map((a) => [a.id, a])), val = (x) => (dim ? dim.of(act.get(x.id))[0] : by === 'group' ? top(x) : x[by]) || '', n = new Map(); for (const x of rows) if (val(x)) n.set(val(x), (n.get(val(x)) || 0) + 1); const big = [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])), own = big.slice(0, HUES.length).map((x) => x[0]), rest = big.slice(HUES.length).map((x) => x[0]), blankOnes = rows.some((x) => !val(x));
      of = (x) => { const i = own.indexOf(val(x)); return i < 0 ? 'other' : `k${i}`; }; keys = own.map((v, i) => ({ key: `k${i}`, name: v, own: true, hex: HUES[i], values: [v] })); if (rest.length || blankOnes) keys.push({ key: 'other', name: rest.length ? 'Other' : 'Not set', hex: FIXED.other, values: [...rest, ...(blankOnes ? [NONE] : [])] });
    } else if (by === 'status') { const m = { complete: 'done', 'in progress': 'k0', 'not started': 'k2' }; of = (x) => m[x.status]; keys = [['done', 'Complete', FIXED.done, 'complete'], ['k0', 'In progress', HUES[0], 'in progress'], ['k2', 'Not started', HUES[2], 'not started']].map(([key, name, hex, v]) => ({ key, name, hex, values: [v] })); }
    else if (by === 'float') { const m = ['crit', 'crit', 'f1', 'f2', 'f3', 'f4']; of = (x) => (x.status === 'complete' ? 'done' : x.total_float == null ? 'other' : m[band(x)[1]]); keys = [['crit', '0 or behind'], ['f1', '1 to 5 days'], ['f2', '6 to 10 days'], ['f3', '11 to 20 days'], ['f4', 'Over 20 days'], ['done', 'Done']].map(([key, name]) => ({ key, name, hex: FIXED[key] })); }
    else { of = (x) => (x.slip == null ? 'other' : x.slip > 10 ? 'crit' : x.slip > 0 ? 'over' : x.slip < 0 ? 'ahead' : 'done'); keys = [['crit', 'Over 10 days late'], ['over', '1 to 10 days late'], ['done', 'On time'], ['ahead', 'Early'], ['other', 'No baseline']].map(([key, name]) => ({ key, name, hex: FIXED[key] })); }
    const n = new Map(); for (const x of rows) n.set(of(x), (n.get(of(x)) || 0) + 1); return { by, of, legend: keys.filter((k) => n.get(k.key)).map((k) => ({ ...k, n: n.get(k.key) })), hex: Object.fromEntries(keys.map((k) => [k.key, k.hex])) };
  }
  const SORTS = { id: (a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }), name: (a, b) => a.name.localeCompare(b.name), duration: (a, b) => a.duration - b.duration, start: (a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0), finish: (a, b) => (a.finish < b.finish ? -1 : a.finish > b.finish ? 1 : 0), float: (a, b) => (a.total_float ?? 1e9) - (b.total_float ?? 1e9) };
  /** The rows of a Gantt in order: headings { w, depth, es, ef, n } and activities { x, depth }. `o`: { hit(row), group, sort: [column, 1 | -1], closed: Set }. */
  function outline(p, r, rows, o = {}) {
    const closed = o.closed || new Set(), list = o.hit ? rows.filter(o.hit) : rows.slice(), out = [], sort = o.sort && has(SORTS, o.sort[0]) ? (l) => l.map((x, i) => [x, i]).sort((a, b) => SORTS[o.sort[0]](a[0], b[0]) * o.sort[1] || a[1] - b[1]).map((q) => q[0]) : (l) => l;
    const span = (head, inner) => { head.es = Infinity; head.ef = -Infinity; for (const x of inner) { const a = r.acts.get(x.id); if (a.es < head.es) head.es = a.es; if (a.ef > head.ef) head.ef = a.ef; } head.n = inner.length; };
    if (o.group === 'none') return sort(list).map((x) => ({ x, depth: 0 }));
    const dim = dimOf(p, o.group);
    if (o.group && o.group !== 'wbs' && (dim || has(GROUPS, o.group))) {
      const act = dim && new Map(p.activities.map((a) => [a.id, a])), by = new Map(), of = dim ? (x) => { const v = dim.of(act.get(x.id)).join(', '); return [v || 'Not set', v ? 0 : 1]; } : { trade: (x) => [x.trade || 'Not set', x.trade ? 0 : 1], area: (x) => [x.area || 'Not set', x.area ? 0 : 1], status: (x) => [x.status, STATUS.indexOf(x.status)], float: band, month: (x) => [x.start.slice(0, 7), 0] }[o.group]; for (const x of list) { const [k, n] = of(x); if (!by.has(k)) by.set(k, { n, rows: [] }); by.get(k).rows.push(x); }
      for (const [k, v] of [...by].sort((a, b) => a[1].n - b[1].n || a[0].localeCompare(b[0], undefined, { numeric: true }))) { const head = { w: { id: `=${o.group}:${k}`, name: k, made: true, own: (!!dim || o.group === 'trade' || o.group === 'area') && !v.n, month: o.group === 'month' }, depth: 0 }; span(head, v.rows); out.push(head); if (!closed.has(head.w.id)) for (const x of sort(v.rows)) out.push({ x, depth: 1 }); } return out;
    }
    const kids = new Map(), acts = new Map(), put = (m, k, v) => { if (!m.has(k)) m.set(k, []); m.get(k).push(v); }, home = new Map(p.activities.map((a) => [a.id, a.wbs || ''])); for (const w of p.wbs) put(kids, w.parent || '', w); for (const x of list) put(acts, home.get(x.id), x);
    const walk = (id, depth) => { let found = sort(acts.get(id) || []); for (const x of found) out.push({ x, depth }); for (const w of kids.get(id) || []) { const at = out.length, head = { w, depth }; out.push(head); const inner = walk(w.id, depth + 1); if (!inner.length) { out.length = at; continue; } span(head, inner); if (closed.has(w.id)) out.length = at + 1; found = found.concat(inner); } return found; };
    walk('', 0); return out;
  }
  /** Ready-made views. Dates are filled in from the data date. */
  const READY = [
    { name: 'Critical path', q: { checks: ['critical'] }, sort: ['start', 1], group: 'none' },
    { name: 'Next 3 weeks by trade', ahead: 21, q: { status: ['not started', 'in progress'] }, color: 'trade', group: 'trade', sort: ['start', 1] },
    { name: 'By location', color: 'trade', group: 'area', sort: ['start', 1] },
    { name: 'Running out of float', q: { float: 5 }, color: 'float', group: 'float', sort: ['start', 1] },
    { name: 'Behind baseline', q: { checks: ['late'] }, color: 'slip' },
    { name: 'Overbooked crews', q: { checks: ['over'] }, color: 'crew', group: 'crew', sort: ['start', 1] },
    { name: 'Loose ends', q: { checks: ['nopred', 'nosucc'] } },
  ];
  function ready(v, dataDate) { const q = clean(v.q); if (v.ahead) { q.from = dataDate; q.to = E.fromIndex(E.dayIndex(dataDate) + v.ahead - 1); } return { q, dim: !!v.dim, color: has(COLORS, v.color) || KEYS.test(v.color || '') ? v.color : 'critical', group: has(GROUPS, v.group) || KEYS.test(v.group || '') ? v.group : 'wbs', sort: Array.isArray(v.sort) && has(SORTS, v.sort[0]) ? [v.sort[0], v.sort[1] < 0 ? -1 : 1] : null }; }
  return { dims, choices, NONE, STATUS, MARKS, CHECKS, PATHS, COLORS, GROUPS, HUES, READY, blank, clean, count, context, words, matcher, counts, path, color, outline, ready };
});
