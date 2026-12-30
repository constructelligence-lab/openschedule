/* The schedule file: what is in it, checking it, and every way of changing it. Used by the app and the MCP server. */
(function (root, factory) {
  const node = typeof require === 'function' && typeof module === 'object', api = factory(node ? require('./engine.js') : root.OSEngine, node ? require('./places.js') : root.OSPlaces, node ? require('./resources.js') : root.OSResources);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OSCore = api;
})(typeof self !== 'undefined' ? self : this, function (E, P, R) {
  'use strict';
  const { ScheduleError } = E;
  const TYPES = ['task', 'start_milestone', 'finish_milestone', 'loe', 'summary'];
  const LINKS = ['FS', 'SS', 'FF', 'SF'];
  const CONSTRAINTS = { SNET: 'Start on or after', SNLT: 'Start on or before', FNET: 'Finish on or after', FNLT: 'Finish on or before', SO: 'Start on', FO: 'Finish on', MS: 'Mandatory start', MF: 'Mandatory finish', ALAP: 'As late as possible' };
  const HARD = ['MS', 'MF', 'SO', 'FO', 'SNLT', 'FNLT']; // the ones that can stop logic driving the schedule
  const MAX = 20000;
  const MAX_UPDATES = 24, REASONS = ['Earlier work not finished', 'Materials', 'Labor', 'Equipment', 'Design or RFI', 'Inspection or permit', 'Owner decision', 'Weather', 'Scope change', 'Took longer than planned', 'Other'];

  const text = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, n || 200);
  const num = (v, min, max, what) => { const x = Number(v); if (!Number.isFinite(x) || x < min || x > max) throw new ScheduleError(`${what} must be a number from ${min} to ${max}.`); return x; };
  const date = (v, what) => { const s = String(v == null ? '' : v).trim(); if (!s) return ''; if (!E.isDate(s)) throw new ScheduleError(`${what} "${s.slice(0, 40)}" is not a date. Use YYYY-MM-DD.`); return s.replace(' ', 'T').slice(0, 16); };
  const oneOf = (v, list, what) => { if (!list.includes(v)) throw new ScheduleError(`${what} must be one of: ${list.join(', ')}.`); return v; };
  const today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };

  /* ── calendars ── */
  const SHIFT = [['08:00', '12:00'], ['13:00', '17:00']];
  const weekOf = (days, hours) => Object.fromEntries(E.DAYS.map((d) => [d, days.includes(d) ? hours || SHIFT : []]));
  const FIVE = ['mon', 'tue', 'wed', 'thu', 'fri'];
  /** US federal holidays on the day they are observed. Site calendars differ: many crews work some and take others. */
  const usHolidays = (from, to) => P.holidays('US', from, to);
  /** The usual three calendars, with a country's working week and holidays: the standard week, one day more, and round the clock. */
  function standardCalendars(year, country, hours) {
    const at = P.info(country || 'US'); if (!at) throw new ScheduleError(`There is no working week here for "${text(country, 20)}". Use one of: ${Object.keys(P.LIST).join(', ')}.`);
    const holidays = P.holidays(at.code, year, year + 4), n = num(hours || 8, 1, 24, 'Hours per day'), end = 480 + n * 60 + (n > 5 ? 60 : 0), hm = (t) => `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(Math.round(t % 60)).padStart(2, '0')}`; if (end > 1440) throw new ScheduleError('Hours per day must be 15 or fewer for a day shift.');
    const shift = n === 8 ? SHIFT : n > 5 ? [['08:00', '12:00'], ['13:00', hm(end)]] : [['08:00', hm(end)]], six = at.week.length > 5 ? at.week : [...at.week, at.week.includes('sat') ? 'fri' : 'sat'].filter((d, i, l) => l.indexOf(d) === i), five = at.week.length > 5 ? at.week.slice(0, 5) : at.week, H = `${n} hour${n === 1 ? '' : 's'}`;
    return [
      { id: '5day', name: `5-day week, ${H}`, hours_per_day: n, week: weekOf(five, shift), holidays, exceptions: [] },
      { id: '6day', name: `6-day week, ${H}`, hours_per_day: n, week: weekOf(six.length > 5 ? six : [...five, 'sat'], shift), holidays, exceptions: [] },
      { id: '7day', name: '7 days, 24 hours (curing, drying)', hours_per_day: 24, week: weekOf(E.DAYS, [['00:00', '24:00']]), holidays: [], exceptions: [] },
    ];
  }
  /** Set aside expected bad-weather days: takes days per month (1-12) and spreads that many non-work days evenly over each
   *  month's working days. The numbers must come from the contract or local records. */
  function planWeather(p, calendarId, perMonth, from, to) {
    const c = p.calendars.find((x) => x.id === calendarId); if (!c) throw new ScheduleError(`No calendar ${calendarId}.`);
    c.exceptions = c.exceptions.filter((x) => x.name !== 'Weather allowance');
    const cal = new E.Calendar(c), a = E.dayIndex(from), b = E.dayIndex(to); let count = 0;
    if (!(b > a) || b - a > 366 * 15) throw new ScheduleError('Give a start and end date for the weather allowance.');
    const months = new Map();
    for (let i = a; i <= b; i++) if (cal.works(i)) { const k = E.fromIndex(i).slice(0, 7); if (!months.has(k)) months.set(k, []); months.get(k).push(i); }
    for (const [k, list] of months) {
      const full = Math.round(num(perMonth[+k.slice(5)] || 0, 0, 25, 'Weather days'));
      const n = Math.min(list.length - 1, Math.round(full * Math.min(1, list.length / 20)));
      for (let j = 0; j < n; j++) { c.exceptions.push({ date: E.fromIndex(list[Math.floor((j + 0.5) * list.length / n)]), hours: [], name: 'Weather allowance' }); count++; }
    }
    return count;
  }

  /* ── reading a file ── */
  function cleanCalendar(c) {
    const id = text(c.id, 40); if (!id) throw new ScheduleError('A calendar has no id.');
    const hours = (l) => { const v = (Array.isArray(l) ? l : []).slice(0, 24).map((x) => [text(x[0], 5), text(x[1], 5)]); E.spans(v); return v; };
    const days = (l) => (Array.isArray(l) ? l : []).slice(0, 5000);
    return { id, name: text(c.name, 100) || id, hours_per_day: num(c.hours_per_day || 8, 0.25, 24, 'Hours per day'), week: Object.fromEntries(E.DAYS.map((d) => [d, hours((c.week || {})[d])])),
      holidays: days(c.holidays).map((h) => ({ date: date(h.date, 'Holiday').slice(0, 10), name: text(h.name, 80) })).filter((h) => h.date),
      exceptions: days(c.exceptions).map((h) => ({ date: date(h.date, 'Calendar exception').slice(0, 10), hours: hours(h.hours), ...(h.name ? { name: text(h.name, 80) } : {}) })).filter((h) => h.date) };
  }
  function cleanConstraint(c) { if (!c || !c.type) return null; oneOf(c.type, Object.keys(CONSTRAINTS), 'Constraint'); const d = date(c.date, 'Constraint date'); if (!d && c.type !== 'ALAP') throw new ScheduleError('A constraint needs a date.'); return { type: c.type, date: d }; }
  function cleanActivity(a) {
    const id = text(a.id, 40); if (!id) throw new ScheduleError('An activity has no ID.');
    const type = oneOf(a.type || 'task', TYPES, `${id}: type`), ms = type.endsWith('milestone');
    const o = { id, name: text(a.name, 300) || id, type, wbs: text(a.wbs, 60), calendar: text(a.calendar, 40), duration: ms ? 0 : num(a.duration == null ? 1 : a.duration, 0, 5000, `${id}: duration`), trade: text(a.trade, 100), percent: num(a.percent || 0, 0, 100, `${id}: percent complete`) };
    if (a.remaining != null && a.remaining !== '') o.remaining = num(a.remaining, 0, 5000, `${id}: remaining duration`);
    for (const k of ['actual_start', 'actual_finish', 'resume']) { const d = date(a[k], `${id}: ${k.replace('_', ' ')}`); if (d) o[k] = d; }
    if (o.actual_finish && !o.actual_start) o.actual_start = o.actual_finish;
    if (o.actual_finish && E.parse(o.actual_finish).min + (E.parse(o.actual_finish).dateOnly ? 1439 : 0) < E.parse(o.actual_start).min) throw new ScheduleError(`${id}: the actual finish is before the actual start.`);
    for (const k of ['constraint', 'constraint2']) { const c = cleanConstraint(a[k]); if (c) o[k] = c; }
    for (const [k, n] of [['area', 100], ['csi', 20], ['resources', 2000], ['notes', 4000], ['unit', 20]]) { const t = text(a[k], n); if (t) o[k] = t; }
    if (['yellow', 'green', 'blue', 'pink'].includes(a.mark)) o.mark = a.mark; // a highlighter pen
    for (const k of ['cost', 'quantity', 'rate_per_day']) if (a[k] != null && a[k] !== '' && +a[k] !== 0) o[k] = num(a[k], -1e12, 1e12, `${id}: ${k}`);
    if (a.actual_cost != null && a.actual_cost !== '') o.actual_cost = num(a.actual_cost, -1e12, 1e12, `${id}: actual cost`);
    if (a.level) { const d = date(a.level, `${id}: leveled start`); if (d) o.level = d; }
    const m = cleanMsp(a.msp, id); if (m) o.msp = m;
    if (Array.isArray(a.assign)) o.assign = a.assign.slice(0, 200).map((k) => cleanUse(k, id));
    for (const k of ['codes', 'fields']) if (a[k] && typeof a[k] === 'object') { const m = {}; for (const [n, v] of Object.entries(a[k]).slice(0, 300)) if (v != null && v !== '' && n !== '__proto__') m[text(n, 40)] = typeof v === 'number' && Number.isFinite(v) ? v : text(v, 2000); if (Object.keys(m).length) o[k] = m; }
    if (a.baseline && a.baseline.start) o.baseline = { start: date(a.baseline.start, 'Baseline start').slice(0, 10), finish: date(a.baseline.finish, 'Baseline finish').slice(0, 10), duration: num(a.baseline.duration || 0, 0, 5000, 'Baseline duration'), ...(a.baseline.cost != null ? { cost: num(a.baseline.cost, -1e12, 1e12, 'Baseline cost') } : {}) };
    return o;
  }
  /** What Microsoft Project keeps about a task that has no place here. It goes back when the file is saved for Project. */
  function cleanMsp(x, id) { if (!x || typeof x !== 'object') return null; const o = {}; for (const [k, top] of [['uid', 2147483647], ['priority', 1000], ['type', 2], ['effort', 1], ['manual', 1]]) if (x[k] != null && x[k] !== '') o[k] = Math.round(num(x[k], 0, top, `${id}: ${k}`)); for (const k of ['deadline', 'held']) { const d = date(x[k], `${id}: ${k}`); if (d) o[k] = d; } if (text(x.wbs, 100)) o.wbs = text(x.wbs, 100); return Object.keys(o).length ? o : null; }
  const cleanUse = (k, id) => { const o = { ...(k.id ? { id: text(k.id, 40) } : {}), resource: text(k.resource, 60), units: num(k.units == null ? 1 : k.units, 0, 1e9, `${id}: units`) }; for (const n of ['qty', 'cost', 'actual_qty', 'actual_cost', 'left_qty', 'left_cost']) if (k[n] != null && k[n] !== '') o[n] = num(k[n], -1e12, 1e12, `${id}: ${n.replace('_', ' ')}`); return o; };
  const unique = (l) => { const seen = new Set(); return l.filter((x) => x.id && !seen.has(x.id) && seen.add(x.id)); }, FIELD_TYPES = ['text', 'number', 'date', 'cost'];
  function cleanResource(r) { const o = { id: text(r.id, 60), name: text(r.name, 200) || text(r.id, 60), kind: r.kind in R.KINDS ? r.kind : 'labor' }; if (text(r.unit, 20)) o.unit = text(r.unit, 20); if (r.limit != null && r.limit !== '') o.limit = num(r.limit, 0, 1e9, `${o.name}: limit`); if (r.rate != null && r.rate !== '' && +r.rate !== 0) o.rate = num(r.rate, 0, 1e9, `${o.name}: rate`); if (r.msp && typeof r.msp === 'object') { const m = {}; for (const k of ['uid', 'initials', 'code', 'group', 'email', 'cost']) if (text(r.msp[k], 200)) m[k] = text(r.msp[k], 200); if (Object.keys(m).length) o.msp = m; } return o; }
  function cleanCode(c) { return { id: text(c.id, 40), name: text(c.name, 100) || 'Code', ...(c.as === 'trade' || c.as === 'area' ? { as: c.as } : {}), values: unique((Array.isArray(c.values) ? c.values : []).slice(0, 5000).map((v) => ({ id: text(v && v.id, 40), name: text(v && v.name, 200) || text(v && v.short, 60) || '?', ...(text(v && v.short, 60) ? { short: text(v.short, 60) } : {}), ...(text(v && v.parent, 40) ? { parent: text(v.parent, 40) } : {}) }))) }; }
  /** What a P6 file held that has no place here. Kept as it was, and put back on export. Only plain text in rows and columns. */
  function cleanP6(x) {
    if (!x || typeof x !== 'object' || !x.tables) return null; const cell = (v) => String(v == null ? '' : v).replace(/[\u0000-\u001f]+/g, ' ').slice(0, 1e6), name = (v) => /^[A-Za-z_][A-Za-z0-9_]{0,59}$/.test(v), tables = {}; let n = 0;
    for (const [k, t] of Object.entries(x.tables).slice(0, 200)) { if (!name(k) || !t || !Array.isArray(t.f) || !Array.isArray(t.r)) continue; const f = t.f.slice(0, 200).map(cell); if (!f.every(name)) continue; const r = t.r.filter(Array.isArray).map((l) => f.map((_, i) => cell(l[i]))); n += r.length; if (n > 1e6) throw new ScheduleError('That file holds too much P6 data.'); tables[k] = { f, r }; if (t.same && typeof t.same === 'object') { const s = {}; for (const [a, b] of Object.entries(t.same).slice(0, 200)) if (name(a)) s[a] = cell(b); tables[k].same = s; } if (Array.isArray(t.all)) tables[k].all = t.all.slice(0, 300).map(cell).filter(name); }
    const tasks = {}; for (const [a, b] of Object.entries(x.tasks || {}).slice(0, MAX)) if (a !== '__proto__') tasks[text(a, 40)] = text(b, 40); return { version: text(x.version, 12), currency: text(x.currency, 12), proj: text(x.proj, 40), root: text(x.root, 40), order: (Array.isArray(x.order) ? x.order : []).filter(name).slice(0, 200), tasks, tables };
  }
  const PICTURE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
  /** Resources written as words become real ones, and the words are kept in step with them. */
  function bind(p, a, typed) {
    if (typed || (!a.assign && a.resources)) a.assign = R.read(p, a.resources, a.assign); if (!a.assign) { delete a.resources; return a; }
    a.assign = a.assign.filter((k) => p.resources.some((r) => r.id === k.resource)); if (!a.assign.length) { delete a.assign; delete a.resources; } else a.resources = R.label(p, a.assign); return a;
  }
  /** The limits a contract or company sets for the quality checks, where they differ from the usual ones. */
  const LIMITS = { long: 44, float: 44, share: 5 };
  function cleanLimits(l) { const o = {}; for (const [k, usual] of Object.entries(LIMITS)) if (l && l[k] != null && l[k] !== '') { const v = num(l[k], k === 'share' ? 0 : 1, k === 'share' ? 100 : 5000, 'The limit'); if (v !== usual) o[k] = v; } return Object.keys(o).length ? { limits: o } : {}; }
  /** Check a whole project and return a tidy copy. Throws with a plain message when something is wrong. */
  function clean(raw, inner) {
    if (!raw || typeof raw !== 'object' || raw.format !== 'openschedule') throw new ScheduleError('That is not an OpenSchedule file.');
    const s = raw.project || {}, list = (v, what) => { const l = Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []; if (l.length > MAX * 4) throw new ScheduleError(`Too many ${what}.`); return l; };
    const calendars = list(raw.calendars, 'calendars').slice(0, 500).map(cleanCalendar);
    if (!calendars.length) { if (raw.calendars) throw new ScheduleError('The schedule has no calendar.'); calendars.push(...standardCalendars(+String(s.start || today()).slice(0, 4) || +today().slice(0, 4), s.country)); } // a file written by hand or by an assistant may leave them out
    const p = { format: 'openschedule', version: 1, project: { id: text(s.id, 60), name: text(s.name, 200) || 'Untitled schedule', start: date(s.start, 'Project start'), data_date: date(s.data_date, 'Data date'), must_finish: date(s.must_finish, 'Contract finish'),
      default_calendar: calendars.some((c) => c.id === s.default_calendar) ? s.default_calendar : calendars[0].id, progress: s.progress === 'override' ? 'override' : 'retained', lag_calendar: ['successor', 'project', '24h'].includes(s.lag_calendar) ? s.lag_calendar : 'predecessor',
      critical: s.critical === 'longest' ? 'longest' : 'float', critical_float: num(s.critical_float || 0, -1000, 1000, 'Critical float'), ...(/^[A-Z]{2}$/.test(s.country || '') ? { country: s.country } : {}), ...(s.paper ? { paper: text(s.paper, 10) } : {}), ...cleanLimits(s.limits) },
      calendars, wbs: [], activities: [], links: [], history: list(raw.history, 'history entries').slice(-500).map((h) => ({ at: text(h.at, 30), by: text(h.by, 60), what: text(h.what, 300) })) };
    if (!p.project.start) p.project.start = p.project.data_date.slice(0, 10) || today();
    if (raw.baseline_info) p.baseline_info = { name: text(raw.baseline_info.name, 120), date: text(raw.baseline_info.date, 30), finish: text(raw.baseline_info.finish, 30) };
    const seenW = new Set();
    for (const w of list(raw.wbs, 'WBS rows')) { const id = text(w.id, 60); if (!id || seenW.has(id)) continue; seenW.add(id); p.wbs.push({ id, parent: text(w.parent, 60), name: text(w.name, 200) || id }); }
    for (const w of p.wbs) { const up = new Set([w.id]); let q = w; while (q && q.parent) { if (up.has(q.parent) || !seenW.has(q.parent)) { q.parent = ''; break; } up.add(q.parent); q = p.wbs.find((x) => x.id === q.parent); } }
    p.resources = unique(list(raw.resources, 'resources').map(cleanResource)); p.codes = unique(list(raw.codes, 'codes').slice(0, 500).map(cleanCode)); p.fields = unique(list(raw.fields, 'custom fields').slice(0, 500).map((f) => ({ id: text(f.id, 40), name: text(f.name, 100) || 'Field', type: FIELD_TYPES.includes(f.type) ? f.type : 'text' })));
    const codeSet = new Map(p.codes.map((c) => [c.id, new Set(c.values.map((v) => v.id))])), codeOk = (n, v) => codeSet.has(n) && codeSet.get(n).has(v), fieldOk = new Set(p.fields.map((f) => f.id));
    const seen = new Set();
    for (const a of list(raw.activities, 'activities')) { const c = cleanActivity(a); if (seen.has(c.id)) throw new ScheduleError(`Two activities share the ID ${c.id}.`); seen.add(c.id); if (!seenW.has(c.wbs)) c.wbs = ''; if (!calendars.some((k) => k.id === c.calendar)) c.calendar = ''; bind(p, c); for (const k of ['codes', 'fields']) if (c[k]) { for (const n of Object.keys(c[k])) if (!(k === 'codes' ? codeOk(n, c[k][n]) : fieldOk.has(n))) delete c[k][n]; if (!Object.keys(c[k]).length) delete c[k]; } p.activities.push(c); }
    if (p.activities.length > MAX) throw new ScheduleError(`OpenSchedule handles up to ${MAX} activities.`);
    const known = (id) => seen.has(id);
    p.weekly = list(raw.weekly, 'weekly plans').slice(-520).map((w) => ({ week: date(w.week, 'Week').slice(0, 10), items: list(w.items, 'commitments').slice(0, 1000).map((i) => ({ id: text(i.id, 40), name: text(i.name, 300), trade: text(i.trade, 100), done: i.done === true ? true : i.done === false ? false : null, reason: REASONS.includes(i.reason) ? i.reason : '' })) })).filter((w) => w.week);
    p.roadblocks = list(raw.roadblocks, 'roadblocks').slice(0, 5000).map((b) => ({ id: text(b.id, 20), activity: text(b.activity, 40), what: text(b.what, 300), owner: text(b.owner, 100), needed_by: date(b.needed_by, 'Needed by').slice(0, 10), raised: date(b.raised, 'Raised').slice(0, 10), cleared: date(b.cleared, 'Cleared').slice(0, 10) })).filter((b) => b.what && known(b.activity));
    if (!inner) {
      const x = cleanP6(raw.p6); if (x) p.p6 = x; const pics = {}; let size = 0; for (const [k, v] of Object.entries(raw.photos || {}).slice(0, 2000)) if (/^[\w-]{1,40}$/.test(k) && k !== '__proto__' && typeof v === 'string' && v.length < 3e6 && PICTURE.test(v) && (size += v.length) < 6e7) pics[k] = v; if (Object.keys(pics).length) p.photos = pics;
      const site = list(raw.site, 'site notes').slice(-5000).map((n) => ({ id: text(n.id, 40), activity: text(n.activity, 40), at: text(n.at, 30), by: text(n.by, 100), note: text(n.note, 2000), photos: (Array.isArray(n.photos) ? n.photos : []).filter((k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(pics, k)).slice(0, 20) })).filter((n) => known(n.activity) && (n.note || n.photos.length)); if (site.length) p.site = site;
      const asks = list(raw.requests, 'field requests').slice(-500).map((q) => ({ id: text(q.id, 40), to: text(q.to, 100), at: text(q.at, 30), ids: (Array.isArray(q.ids) ? q.ids : []).slice(0, 1000).map((i) => text(i, 40)), replies: (Array.isArray(q.replies) ? q.replies : []).slice(-50).map((i) => text(i, 60)) })).filter((q) => q.id); if (asks.length) p.requests = asks;
    }
    // earlier updates kept inside the file, so slippage can be followed without hunting for old copies
    if (!inner) p.updates = list(raw.updates, 'saved updates').slice(-MAX_UPDATES).map((u) => ({ name: text(u.name, 120) || 'Update', project: clean({ ...u.project, format: 'openschedule' }, true) }));
    const pairs = new Set();
    for (const l of list(raw.links, 'links')) { const c = cleanLink(l), k = `${c.from}\u0000${c.to}\u0000${c.type}`; if (c.from === c.to || pairs.has(k) || !seen.has(c.from) || !seen.has(c.to)) continue; pairs.add(k); p.links.push(c); }
    return p;
  }
  const cleanLink = (l) => ({ from: text(l.from, 40), to: text(l.to, 40), type: oneOf(l.type || 'FS', LINKS, 'Link type'), lag: num(l.lag || 0, -5000, 5000, 'Lag'), ...(l.elapsed ? { elapsed: true } : {}) });

  function blank(o = {}) {
    const start = date(o.start, 'Start') || today(), at = o.country ? P.info(o.country) : null;
    return { format: 'openschedule', version: 1, project: { id: text(o.id, 60), name: text(o.name, 200) || 'New schedule', start, data_date: date(o.data_date, 'Data date') || start, must_finish: date(o.must_finish, 'Contract finish'), default_calendar: at && at.week.length > 5 ? '6day' : '5day', progress: 'retained', lag_calendar: 'predecessor', critical: 'float', critical_float: 0, ...(at ? { country: at.code, paper: at.paper } : {}) },
      calendars: standardCalendars(+start.slice(0, 4), o.country, o.hours), wbs: [], resources: [], codes: [], fields: [], activities: [], links: [], weekly: [], roadblocks: [], updates: [], history: [] };
  }

  /* ── predecessors as people write them: "A1000, A1010SS+3d, A1020FF-1w, A1030+7ed" (ed = elapsed, round the clock) ── */
  function parsePreds(str, ids, hoursPerDay) {
    const known = new Map([...ids].map((i) => [i.toLowerCase(), i])), out = [];
    for (const part of String(str || '').split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean)) {
      let id = null, rest = '';
      for (let n = part.length; n > 0 && !id; n--) { const hit = known.get(part.slice(0, n).trim().toLowerCase()); if (hit && /^\s*:?\s*(FS|SS|FF|SF)?\s*([+-].*)?$/i.test(part.slice(n))) { id = hit; rest = part.slice(n); } }
      if (!id) throw new ScheduleError(`"${part.slice(0, 60)}" does not match an activity ID. Write predecessors like A1010 or A1010SS+3d.`);
      const m = /^\s*:?\s*(FS|SS|FF|SF)?\s*(?:([+-])\s*(\d+(?:\.\d+)?)\s*(e?)(d|w|h|m)?[a-z]*\.?)?$/i.exec(rest);
      if (!m) throw new ScheduleError(`The lag in "${part.slice(0, 60)}" could not be read. Write it like +3d, -1w or +7ed.`);
      const elapsed = !!m[4], unit = (m[5] || 'd').toLowerCase();
      const per = unit === 'w' ? (elapsed ? 7 : 5) : unit === 'h' ? 1 / (elapsed ? 24 : hoursPerDay || 8) : unit === 'm' ? 1 / 60 / (elapsed ? 24 : hoursPerDay || 8) : 1;
      out.push({ from: id, type: (m[1] || 'FS').toUpperCase(), lag: m[3] ? (m[2] === '-' ? -1 : 1) * +m[3] * per : 0, ...(elapsed ? { elapsed: true } : {}) });
    }
    return out;
  }
  const lagText = (l) => (l.lag ? `${l.lag > 0 ? '+' : '-'}${+Math.abs(l.lag).toFixed(3)}${l.elapsed ? 'ed' : 'd'}` : '');
  const formatPreds = (p, id) => p.links.filter((l) => l.to === id).map((l) => l.from + (l.type !== 'FS' || l.lag ? l.type : '') + lagText(l)).join(', ');
  const formatSuccs = (p, id) => p.links.filter((l) => l.from === id).map((l) => l.to + (l.type !== 'FS' || l.lag ? l.type : '') + lagText(l)).join(', ');

  /* ── changing it ── */
  const get = (p, id) => { const a = p.activities.find((x) => x.id.toLowerCase() === String(id || '').trim().toLowerCase()); if (!a) throw new ScheduleError(`There is no activity ${text(id, 40)}.`); return a; };
  const log = (p, what, by) => { p.history.push({ at: new Date().toISOString().slice(0, 16), by: by || 'you', what: text(what, 300) }); if (p.history.length > 500) p.history.shift(); };
  const nextId = (p) => { let n = 990; for (const a of p.activities) { const m = /^A(\d+)$/i.exec(a.id); if (m) n = Math.max(n, +m[1]); } return `A${Math.floor(n / 10) * 10 + 10}`; };
  /** Swap one activity's predecessors for new ones, refusing anything that makes a loop. */
  function setPreds(p, id, preds, by) {
    const a = get(p, id), before = p.links;
    const list = typeof preds === 'string' ? parsePreds(preds, p.activities.map((x) => x.id)) : preds.map((l) => ({ ...cleanLink({ ...l, to: a.id }), from: get(p, l.from).id }));
    const was = formatPreds(p, a.id), seen = new Set();
    p.links = before.filter((l) => l.to !== a.id);
    for (const l of list) { if (l.from === a.id) { p.links = before; throw new ScheduleError('An activity cannot follow itself.'); } const k = l.from + l.type; if (!seen.has(k)) { seen.add(k); p.links.push(cleanLink({ ...l, to: a.id })); } }
    try { E.schedule(p); } catch (e) { p.links = before; throw e; }
    const now = formatPreds(p, a.id); if (was !== now) log(p, `${a.id} predecessors: ${was || 'none'} to ${now || 'none'}`, by);
    return a;
  }
  function wbsFor(p, name) {
    const s = text(name, 200); if (!s) return '';
    const hit = p.wbs.find((w) => w.id === s) || p.wbs.find((w) => w.name.toLowerCase() === s.toLowerCase()); if (hit) return hit.id;
    let n = p.wbs.length + 1; while (p.wbs.some((w) => w.id === `W${n}`)) n++;
    p.wbs.push({ id: `W${n}`, parent: '', name: s }); return `W${n}`;
  }
  function addActivity(p, o, by) {
    const id = text(o.id, 40) || nextId(p);
    if (p.activities.some((a) => a.id.toLowerCase() === id.toLowerCase())) throw new ScheduleError(`${id} is already used.`);
    if (o.calendar && !p.calendars.some((c) => c.id === o.calendar)) throw new ScheduleError(`No calendar ${o.calendar}. There are: ${p.calendars.map((c) => c.id).join(', ')}.`);
    const a = cleanActivity({ ...o, id, wbs: '' });
    a.wbs = wbsFor(p, o.wbs); bind(p, a, !o.assign && !!o.resources); setCodes(p, a, o);
    const at = o.before ? p.activities.indexOf(get(p, o.before)) : p.activities.length;
    p.activities.splice(at, 0, a);
    if (o.predecessors && o.predecessors.length) { try { setPreds(p, id, o.predecessors, by); } catch (e) { p.activities.splice(at, 1); throw e; } }
    log(p, `Added ${id} ${a.name}`, by);
    return a;
  }
  const FIELDS = ['name', 'type', 'duration', 'trade', 'area', 'csi', 'calendar', 'constraint', 'constraint2', 'notes', 'resources', 'cost', 'quantity', 'unit', 'rate_per_day', 'wbs', 'mark', 'assign', 'actual_cost'];
  const lookup = (l, k, what) => { const s = text(k, 100).toLowerCase(), hit = l.find((x) => x.id.toLowerCase() === s) || l.find((x) => x.name.toLowerCase() === s); if (!hit) throw new ScheduleError(`There is no ${what} called ${text(k, 60)}.${l.length ? ` There ${l.length === 1 ? 'is' : 'are'}: ${l.slice(0, 20).map((x) => x.name).join(', ')}.` : ''}`); return hit; };
  /** Codes and custom fields by id or by name. A new code value is added to its list. */
  function setCodes(p, a, o) {
    const said = [];
    if (o.codes) for (const [k, v] of Object.entries(o.codes)) { const c = lookup(p.codes, k, 'code'), s = text(v, 200), low = s.toLowerCase(); if (c.as) { a[c.as] = s.slice(0, 100); if (!s && c.as === 'area') delete a.area; said.push(`${c.name} ${s || 'cleared'}`); continue; } a.codes = { ...a.codes }; if (!s) delete a.codes[c.id]; else { let x = c.values.find((y) => y.id === s) || c.values.find((y) => y.name.toLowerCase() === low || (y.short || '').toLowerCase() === low); if (!x) { let n = c.values.length + 1; while (c.values.some((y) => y.id === `V${n}`)) n++; x = { id: `V${n}`, name: s }; c.values.push(x); } a.codes[c.id] = x.id; } said.push(`${c.name} ${s || 'cleared'}`); if (!Object.keys(a.codes).length) delete a.codes; }
    if (o.fields) for (const [k, v] of Object.entries(o.fields)) { const f = lookup(p.fields, k, 'custom field'); a.fields = { ...a.fields }; if (v === '' || v == null) delete a.fields[f.id]; else a.fields[f.id] = f.type === 'number' || f.type === 'cost' ? num(v, -1e15, 1e15, f.name) : f.type === 'date' ? date(v, f.name) : text(v, 2000); said.push(`${f.name} ${v === '' || v == null ? 'cleared' : text(v, 60)}`); if (!Object.keys(a.fields).length) delete a.fields; }
    return said;
  }
  const freeId = (l, pre) => { let n = l.length + 1; while (l.some((x) => x.id === `${pre}${n}`)) n++; return `${pre}${n}`; };
  function addCode(p, name, by) { const n = text(name, 100); if (!n) throw new ScheduleError('Give the code a name.'); if (p.codes.some((c) => c.name.toLowerCase() === n.toLowerCase())) throw new ScheduleError(`There is already a code called ${n}.`); const c = { id: freeId(p.codes, 'C'), name: n, values: [] }; p.codes.push(c); log(p, `Code added: ${n}`, by); return c; }
  function addField(p, name, type, by) { const n = text(name, 100); if (!n) throw new ScheduleError('Give the field a name.'); if (p.fields.some((c) => c.name.toLowerCase() === n.toLowerCase())) throw new ScheduleError(`There is already a field called ${n}.`); const f = { id: freeId(p.fields, 'F'), name: n, type: oneOf(type || 'text', FIELD_TYPES, 'Field type') }; p.fields.push(f); log(p, `Custom field added: ${n}`, by); return f; }
  /** Take away a code or a custom field, and what every activity had under it. */
  function dropColumn(p, kind, id, by) { const l = p[kind], x = lookup(l, id, kind === 'codes' ? 'code' : 'custom field'); if (x.as) throw new ScheduleError(`${x.name} is used for the ${x.as === 'trade' ? 'trade' : 'location'}, so it stays.`); p[kind] = l.filter((y) => y !== x); for (const a of p.activities) if (a[kind]) { delete a[kind][x.id]; if (!Object.keys(a[kind]).length) delete a[kind]; } log(p, `Removed ${x.name}`, by); return x; }
  /** Add a crew, machine or material, or change one: { id or name, new_name, kind, limit, rate, unit }. */
  function setResource(p, o, by) {
    const was = o.id ? p.resources.find((r) => r.id === o.id) : R.byName(p, text(o.name, 200)); if (o.id && !was) throw new ScheduleError(`There is no resource ${text(o.id, 60)}.`); if (o.kind) oneOf(o.kind, Object.keys(R.KINDS), 'Kind'); const name = text(o.new_name !== undefined ? o.new_name : was ? was.name : o.name, 200); if (!name) throw new ScheduleError('Give the crew a name.');
    if (p.resources.some((r) => r !== was && r.name.toLowerCase() === name.toLowerCase())) throw new ScheduleError(`There is already a crew called ${name}.`); const next = cleanResource({ ...(was || { id: R.newId(p) }), name, ...Object.fromEntries(['kind', 'limit', 'rate', 'unit'].filter((k) => o[k] !== undefined).map((k) => [k, o[k]])) });
    if (was) p.resources[p.resources.indexOf(was)] = next; else p.resources.push(next); for (const a of p.activities) if (a.assign && a.assign.some((k) => k.resource === next.id)) a.resources = R.label(p, a.assign); log(p, `${next.name}: ${next.limit == null ? 'no limit' : `limit ${next.limit}`}${next.rate ? `, rate ${next.rate}` : ''}`, by); return next;
  }
  function dropResource(p, id, by) { const x = lookup(p.resources, id, 'crew'); p.resources = p.resources.filter((r) => r !== x); for (const a of p.activities) if (a.assign) bind(p, a); log(p, `Removed ${x.name}`, by); return x; }
  /** Give every trade a crew: one per activity, so the workload can be seen before anyone sets it up by hand. */
  function crewsFromTrades(p, by) { let n = 0; for (const a of p.activities) if (a.trade && !(a.assign || []).length && a.type === 'task') { a.assign = R.read(p, a.trade.replace(/[,;\n]+/g, ' /')); bind(p, a); n++; } if (!n) throw new ScheduleError('Every activity with a trade already has a crew.'); log(p, `A crew on ${n} activities, from their trades`, by); return n; }
  function updateActivity(p, id, o, by) {
    const a = get(p, id), next = { ...a }, said = [];
    for (const k of FIELDS) if (o[k] !== undefined) { next[k] = k === 'wbs' ? wbsFor(p, o[k]) : o[k]; if (JSON.stringify(next[k] ?? '') !== JSON.stringify(a[k] ?? '')) said.push(k === 'mark' ? 'highlight' : typeof next[k] === 'object' || typeof a[k] === 'object' || k === 'notes' ? k : `${k} ${a[k] ?? 'blank'} to ${next[k] || 'blank'}`); }
    if (o.calendar && !p.calendars.some((c) => c.id === o.calendar)) throw new ScheduleError(`No calendar ${o.calendar}. There are: ${p.calendars.map((c) => c.id).join(', ')}.`);
    const c = cleanActivity(next); bind(p, c, o.resources !== undefined && o.assign === undefined && o.resources !== a.resources); said.push(...setCodes(p, c, o));
    if (o.duration !== undefined && c.remaining != null && !a.actual_start) delete c.remaining;
    if (o.predecessors !== undefined) setPreds(p, a.id, o.predecessors, by);
    p.activities[p.activities.indexOf(a)] = c;
    if (said.length) log(p, `${a.id}: ${said.join('; ')}`, by);
    return c;
  }
  /** Take an activity out. Its predecessors are joined to its successors so the chain holds. */
  function removeActivity(p, id, by, cut) {
    const a = get(p, id), ins = p.links.filter((l) => l.to === a.id), outs = p.links.filter((l) => l.from === a.id);
    p.links = p.links.filter((l) => l.to !== a.id && l.from !== a.id);
    let joined = 0;
    if (!cut) for (const i of ins) for (const o of outs) if (i.type === 'FS' && o.type === 'FS' && !p.links.some((l) => l.from === i.from && l.to === o.to && l.type === 'FS')) { p.links.push({ from: i.from, to: o.to, type: 'FS', lag: 0 }); joined++; }
    p.activities.splice(p.activities.indexOf(a), 1); p.roadblocks = (p.roadblocks || []).filter((b) => b.activity !== a.id); if (p.site) p.site = p.site.filter((n) => n.activity !== a.id);
    log(p, `Removed ${a.id} ${a.name}${joined ? `, joining ${joined} link${joined > 1 ? 's' : ''} across it` : ''}`, by);
    return { removed: a, joined };
  }
  /** Record what has happened. Actual dates may not be later than the data date: move the data date first. */
  function setProgress(p, id, o, by) {
    const a = get(p, id), next = { ...a }, dd = p.project.data_date || p.project.start;
    if (E.spansOthers(a)) throw new ScheduleError(`${a.id} takes its dates from other activities, so it has no progress of its own.`);
    for (const k of ['actual_start', 'actual_finish']) if (o[k] !== undefined) {
      const d = date(o[k], k.replace('_', ' ')); if (d) { if (d.slice(0, 10) > dd.slice(0, 10)) throw new ScheduleError(`${d.slice(0, 10)} is after the data date (${dd.slice(0, 10)}). Move the data date first, then record what happened up to it.`); next[k] = d; } else delete next[k];
    }
    if (o.resume !== undefined) { const d = date(o.resume, 'Resume date'); if (d) next.resume = d; else delete next.resume; }
    if ((o.percent !== undefined && +o.percent !== a.percent || o.remaining !== undefined || o.actual_finish !== undefined) && next.assign) next.assign = next.assign.map(({ left_qty, left_cost, ...k }) => k);
    if (o.percent !== undefined) { next.percent = num(o.percent, 0, 100, 'Percent complete'); if (o.remaining === undefined) delete next.remaining; }
    if (o.remaining !== undefined) { if (o.remaining === '' || o.remaining === null) delete next.remaining; else { next.remaining = num(o.remaining, 0, 5000, 'Remaining duration'); if (o.percent === undefined && a.duration) next.percent = Math.max(0, Math.min(100, Math.round((1 - next.remaining / a.duration) * 100))); } }
    if (next.actual_finish) { next.percent = 100; next.remaining = 0; delete next.resume; if (!next.actual_start) next.actual_start = E.isMilestone(a) ? next.actual_finish : null; if (!next.actual_start) throw new ScheduleError(`${a.id} needs an actual start as well as a finish.`); }
    else if (!next.actual_start && next.percent > 0) throw new ScheduleError(`${a.id} has progress, so it needs an actual start.`);
    else if (a.actual_finish) { if (o.percent === undefined) next.percent = 0; if (o.remaining === undefined) delete next.remaining; }
    if (E.isMilestone(a)) delete next.remaining;
    const c = cleanActivity(next);
    p.activities[p.activities.indexOf(a)] = c;
    log(p, `${a.id} progress: ${c.actual_finish ? `finished ${c.actual_finish.slice(0, 10)}` : c.actual_start ? `started ${c.actual_start.slice(0, 10)}, ${c.percent}%` : 'not started'}`, by);
    return c;
  }
  /** Keep a copy of the schedule as it stands, to measure later ones against. One is kept per data date: the newest wins. */
  function saveUpdate(p, name, by) {
    const at = (q) => (q.project.data_date || q.project.start).slice(0, 10), { history, updates, weekly, roadblocks, p6, photos, site, requests, ...rest } = p, copy = JSON.parse(JSON.stringify(rest)); for (const a of copy.activities) delete a.notes; E.schedule(copy);
    const u = { name: text(name, 120) || `Update ${at(p)}`, project: clean(copy, true) }; p.updates = [...(p.updates || []).filter((x) => at(x.project) !== at(p)), u].sort((x, y) => (at(x.project) < at(y.project) ? -1 : 1)).slice(-MAX_UPDATES); log(p, `Saved ${u.name}`, by); return u;
  }
  /** Go back to a kept version. What an update leaves out (weekly plans, roadblocks, notes, photos, history) stays as it is now. */
  function restore(p, old, name, by) {
    const now = { ...p }, notes = new Map(p.activities.map((a) => [a.id, a.notes])), q = clean({ ...JSON.parse(JSON.stringify(old)), format: 'openschedule' }, true); for (const a of q.activities) if (!a.notes && notes.get(a.id)) a.notes = notes.get(a.id); const has = new Set(q.activities.map((a) => a.id));
    for (const k of Object.keys(p)) delete p[k]; Object.assign(p, q, { history: now.history, updates: now.updates || [], weekly: now.weekly || [], roadblocks: (now.roadblocks || []).filter((b) => has.has(b.activity)) }); if (now.p6) p.p6 = now.p6; if (now.photos) p.photos = now.photos; if (now.site) p.site = now.site.filter((n) => has.has(n.activity)); if (now.requests) p.requests = now.requests; log(p, `Went back to ${text(name, 120)}`, by); return p;
  }
  /** Move the data date. The update being closed is kept first, unless the schedule is so big that copies would swamp the file. */
  function setDataDate(p, d, by) { const next = date(d, 'Data date'), now = p.project.data_date || p.project.start; if (next && now && next.slice(0, 10) > now.slice(0, 10) && p.activities.length && p.activities.length <= 2000) saveUpdate(p, '', by); return moveDataDate(p, d, by); }
  function moveDataDate(p, d, by) { const v = date(d, 'Data date'); if (!v) throw new ScheduleError('Give a data date.'); const was = p.project.data_date; p.project.data_date = v; log(p, `Data date ${was || 'unset'} to ${v}`, by); return v; }
  /** Freeze today's calculated dates as the plan to measure against. */
  function setBaseline(p, name, by) {
    const r = E.schedule(p);
    for (const a of p.activities) { const x = r.acts.get(a.id); a.baseline = { start: E.day(x.es), finish: a.type === 'start_milestone' ? E.day(x.ef) : E.finishDay(x.ef), duration: a.duration, ...(R.budget(p, a) ? { cost: R.budget(p, a) } : {}) }; }
    p.baseline_info = { name: text(name, 120) || 'Baseline', date: today(), finish: E.finishDay(r.finish) };
    log(p, `Baseline set: ${p.baseline_info.name}, finish ${p.baseline_info.finish}`, by);
    return p.baseline_info;
  }
  /* ── the weekly plan and roadblocks ── */
  const monday = (d) => { const i = E.dayIndex(d); if (!Number.isFinite(i)) throw new ScheduleError('That week is not a date.'); return E.fromIndex(i - ((E.weekday(i) + 6) % 7)); };
  /** Write down what the trades promise to finish in a week. Promises already marked done or not done are kept. */
  function commitWeek(p, day, ids, by) {
    const week = monday(day), old = p.weekly.find((w) => w.week === week), kept = old ? old.items.filter((i) => i.done !== null) : [], items = [...kept];
    for (const id of ids) { const a = get(p, id); if (a.actual_finish && !kept.some((i) => i.id === a.id)) throw new ScheduleError(`${a.id} is already finished.`); if (!items.some((i) => i.id === a.id)) items.push({ id: a.id, name: a.name, trade: a.trade, done: null, reason: '' }); }
    p.weekly = p.weekly.filter((w) => w.week !== week); if (items.length) p.weekly.push({ week, items }); p.weekly.sort((x, y) => (x.week < y.week ? -1 : 1)); log(p, `Week of ${week}: ${items.length} commitments`, by); return { week, items };
  }
  function markCommitment(p, day, id, done, reason, by) {
    const w = p.weekly.find((x) => x.week === monday(day)), i = w && w.items.find((x) => x.id.toLowerCase() === String(id).toLowerCase()); if (!i) throw new ScheduleError(`${text(id, 40)} was not promised that week.`);
    if (done === false && !REASONS.includes(reason)) throw new ScheduleError(`Say why it was missed: ${REASONS.join(', ')}.`); i.done = done; i.reason = done === false ? reason : ''; log(p, `Week of ${w.week}: ${i.id} ${done === null ? 'reopened' : done ? 'done as promised' : `missed (${reason})`}`, by); return i;
  }
  function addRoadblock(p, o, by) {
    const a = get(p, o.activity), what = text(o.what, 300); if (!what) throw new ScheduleError('Say what is in the way.'); if (a.actual_finish) throw new ScheduleError(`${a.id} is already finished.`);
    const n = p.roadblocks.reduce((m, b) => Math.max(m, +b.id.slice(1) || 0), 0) + 1, x = E.schedule(p).acts.get(a.id), b = { id: `R${n}`, activity: a.id, what, owner: text(o.owner, 100), needed_by: date(o.needed_by, 'Needed by').slice(0, 10) || E.day(x.rs), raised: (p.project.data_date || p.project.start).slice(0, 10), cleared: '' };
    p.roadblocks.push(b); log(p, `Roadblock ${b.id} on ${a.id}: ${what}`, by); return b;
  }
  function clearRoadblock(p, id, day, by) { const b = p.roadblocks.find((x) => x.id.toLowerCase() === String(id).toLowerCase()); if (!b) throw new ScheduleError(`There is no roadblock ${text(id, 20)}.`); b.cleared = date(day, 'Cleared').slice(0, 10) || today(); log(p, `Roadblock ${b.id} cleared`, by); return b; }

  /** What a copy must not claim: money and hours already spent, the original file's record numbers, and where leveling put the first one. */
  const fresh = (a) => { const c = JSON.parse(JSON.stringify(a)); delete c.baseline; delete c.level; delete c.actual_cost; delete c.msp; if (c.assign) c.assign = c.assign.map(({ id, actual_cost, actual_qty, left_qty, left_cost, ...k }) => k); return c; };
  /** Repeat a group of work in more places (floors, wings, units). Each copy keeps the logic inside the group, and each crew moves
   *  from one place to the next: the same activity is linked finish-to-start from place to place. */
  function repeatByLocation(p, group, places, by) {
    const w = p.wbs.find((x) => x.id === group) || p.wbs.find((x) => x.name.toLowerCase() === String(group || '').toLowerCase()); if (!w) throw new ScheduleError(`There is no group called ${text(group, 60)}.`);
    const names = places.map((x) => text(x, 100)).filter(Boolean); if (names.length < 2 || new Set(names.map((n) => n.toLowerCase())).size !== names.length) throw new ScheduleError('Give two or more different locations.'); if (names.length > 200) throw new ScheduleError('That is more than 200 locations.');
    const src = p.activities.filter((a) => a.wbs === w.id && !E.spansOthers(a)), inside = new Set(src.map((a) => a.id)); if (!src.length) throw new ScheduleError(`${w.name} has no activities to repeat.`); if (src.some((a) => a.actual_start)) throw new ScheduleError(`Work in ${w.name} has already started. Repeat it before recording progress.`); if (src.length * names.length + p.activities.length > MAX) throw new ScheduleError('That would be too many activities.');
    const links = p.links.filter((l) => inside.has(l.from) || inside.has(l.to)), used = new Set(p.activities.map((a) => a.id.toLowerCase())), idAt = (id, k) => (k ? `${id}-${k + 1}` : id);
    for (let k = 1; k < names.length; k++) for (const a of src) if (used.has(idAt(a.id, k).toLowerCase())) throw new ScheduleError(`${idAt(a.id, k)} already exists.`);
    let at = p.activities.indexOf(src[src.length - 1]) + 1; for (const a of src) a.area = names[0];
    for (let k = 1; k < names.length; k++) {
      const id = `${w.id}-${k + 1}`; p.wbs.splice(p.wbs.indexOf(w) + k, 0, { id, parent: w.parent, name: `${w.name}, ${names[k]}` });
      for (const a of src) { const c = { ...fresh(a), id: idAt(a.id, k), wbs: id, area: names[k] }; p.activities.splice(at++, 0, c); if (a.type === 'task') p.links.push({ from: idAt(a.id, k - 1), to: c.id, type: 'FS', lag: 0 }); }
      for (const l of links) p.links.push({ ...l, from: inside.has(l.from) ? idAt(l.from, k) : l.from, to: inside.has(l.to) ? idAt(l.to, k) : l.to });
    }
    w.name = `${w.name}, ${names[0]}`; E.schedule(p); log(p, `Repeated ${src.length} activities across ${names.length} locations`, by); return { added: src.length * (names.length - 1), places: names };
  }

  /* ── editing many at once ── */
  const pickAll = (p, ids) => { const want = new Set(ids.map((i) => get(p, i).id)); if (!want.size) throw new ScheduleError('Choose some activities first.'); return p.activities.filter((a) => want.has(a.id)); };
  /** Change the same fields on several activities. `scale` multiplies durations: 1.1 adds a tenth, to the nearest half day. */
  function bulk(p, ids, o, by) {
    const list = pickAll(p, ids), { scale, unfix, ...rest } = o; if (unfix) { rest.constraint = null; rest.constraint2 = null; } let k = 0; if (scale !== undefined) num(scale, 0.05, 20, 'The duration change');
    for (const a of list) { if (E.spansOthers(a) && scale) continue; const next = { ...rest }; if (scale && a.type === 'task' && !a.actual_finish) next.duration = Math.max(0.5, Math.round(a.duration * scale * 2) / 2); if (Object.keys(next).length) { updateActivity(p, a.id, next, by); k++; } } return k;
  }
  /** Link activities one after another, in the order given. */
  function chain(p, ids, by) { if (ids.length < 2) throw new ScheduleError('Choose two or more activities to link.'); for (let i = 1; i < ids.length; i++) addLink(p, { from: ids[i - 1], to: ids[i] }, by); return ids.length - 1; }
  function addLink(p, l, by) { const from = get(p, l.from).id, to = get(p, l.to).id, c = cleanLink({ type: 'FS', ...l, from, to }), old = p.links.find((x) => x.from === from && x.to === to && x.type === c.type), rest = p.links.filter((x) => x.to === to && x !== old); setPreds(p, to, [...rest, c], by); return c; }
  function removeLink(p, from, to, type, by) { const l = p.links.find((x) => x.from === from && x.to === to && (!type || x.type === type)); if (!l) throw new ScheduleError('Those activities are not linked.'); p.links.splice(p.links.indexOf(l), 1); log(p, `Unlinked ${from} and ${to}`, by); }
  /** Swap the activities that follow this one, written the same way as predecessors. */
  function setSuccs(p, id, str, by) {
    const a = get(p, id), before = p.links, was = formatSuccs(p, a.id), next = parsePreds(str, p.activities.map((x) => x.id)).map((l) => cleanLink({ ...l, from: a.id, to: l.from })); if (next.some((l) => l.to === a.id)) throw new ScheduleError('An activity cannot follow itself.');
    p.links = [...before.filter((l) => l.from !== a.id), ...next]; try { E.schedule(p); } catch (e) { p.links = before; throw e; } const now = formatSuccs(p, a.id); if (was !== now) log(p, `${a.id} followed by: ${was || 'nothing'} to ${now || 'nothing'}`, by); return a;
  }
  /** Copy activities, with the links between them, in place below the last one. Progress and baseline are not copied. */
  function duplicate(p, ids, by) {
    const list = pickAll(p, ids), used = new Set(p.activities.map((a) => a.id.toLowerCase())), map = new Map(); let at = p.activities.indexOf(list[list.length - 1]) + 1;
    for (const a of list) { let k = 2, id; do id = `${a.id.slice(0, 34)}-${k++}`; while (used.has(id.toLowerCase())); used.add(id.toLowerCase()); map.set(a.id, id); const c = cleanActivity({ ...fresh(a), id, percent: 0, remaining: undefined, actual_start: '', actual_finish: '', resume: '', baseline: undefined }); p.activities.splice(at++, 0, c); }
    for (const l of p.links.slice()) if (map.has(l.from) && map.has(l.to)) p.links.push({ ...l, from: map.get(l.from), to: map.get(l.to) }); log(p, `Copied ${list.length} activities`, by); return [...map.values()];
  }
  /** Move activities up or down the list, or in front of another one (taking its group). Order is for reading: dates do not change. */
  function moveTo(p, ids, o, by) {
    const list = pickAll(p, ids), set = new Set(list); if (o.before) { const t = get(p, o.before); if (set.has(t)) return; p.activities = p.activities.filter((a) => !set.has(a)); for (const a of list) a.wbs = t.wbs; p.activities.splice(p.activities.indexOf(t), 0, ...list); }
    else { const up = o.by < 0, seq = up ? list : list.slice().reverse(); for (const a of seq) { const same = p.activities.filter((x) => x.wbs === a.wbs), i = same.indexOf(a), n = same[i + (up ? -1 : 1)]; if (!n || set.has(n)) continue; const x = p.activities.indexOf(a), y = p.activities.indexOf(n); p.activities[x] = n; p.activities[y] = a; } } log(p, `Moved ${list.map((a) => a.id).slice(0, 8).join(', ')}`, by);
  }
  function addGroup(p, name, parent, by) { const n = text(name, 200); if (!n) throw new ScheduleError('Give the group a name.'); let k = p.wbs.length + 1; while (p.wbs.some((w) => w.id === `W${k}`)) k++; if (parent && !p.wbs.some((w) => w.id === parent)) throw new ScheduleError('That parent group does not exist.'); p.wbs.push({ id: `W${k}`, parent: parent || '', name: n }); log(p, `Added group ${n}`, by); return `W${k}`; }
  function renameGroup(p, id, name, by) { const w = p.wbs.find((x) => x.id === id), n = text(name, 200); if (!w || !n) throw new ScheduleError('Give the group a name.'); if (n !== w.name) { log(p, `Group ${w.name} renamed ${n}`, by); w.name = n; } }
  function moveGroup(p, id, by_, by) { const w = p.wbs.find((x) => x.id === id), same = p.wbs.filter((x) => x.parent === w.parent), n = same[same.indexOf(w) + by_]; if (!n) return; const x = p.wbs.indexOf(w), y = p.wbs.indexOf(n); p.wbs[x] = n; p.wbs[y] = w; log(p, `Moved group ${w.name}`, by); }
  /** Take a group away. What was in it moves up to the group around it. */
  function removeGroup(p, id, by) { const w = p.wbs.find((x) => x.id === id); if (!w) throw new ScheduleError('There is no such group.'); for (const a of p.activities) if (a.wbs === id) a.wbs = w.parent; for (const x of p.wbs) if (x.parent === id) x.parent = w.parent; p.wbs.splice(p.wbs.indexOf(w), 1); log(p, `Removed group ${w.name}, keeping its work`, by); }
  function removeMany(p, ids, by) { for (const a of pickAll(p, ids)) removeActivity(p, a.id, by); }

  /** Days needed for a quantity at a daily output, rounded up to half days. The output rate is yours: none is supplied. */
  const daysFor = (quantity, perDay, crews) => { const q = num(quantity, 0, 1e12, 'Quantity'), r = num(perDay, 1e-9, 1e12, 'Output per day') * (crews || 1); return Math.max(0.5, Math.ceil((q / r) * 2 - 1e-9) / 2); };

  /** "Hang drywall L2, 5d, after A1060, Drywall" -> the parts of a new activity. */
  /** Build a whole schedule from a list, one piece of work per line. Three ways of writing a line are read, and may be mixed:
   *  "Hang drywall, 5d, after A1060, Drywall"; "A1060 | Hang drywall | 5 | A1050 | Drywall"; or cells copied from a spreadsheet in that
   *  same order. A line starting with # starts a group. `chain`: a line that names no predecessor follows the line above. */
  function fromText(str, o = {}) { const p = blank(o); addLines(p, str, o); p.history = p.history.filter((h) => /^Built/.test(h.what)); return clean(p); }
  /** Add a list to a schedule. Returns the new IDs. */
  function addLines(p, str, o = {}) {
    const put = []; let group = '', n = 0; const lines = String(str || '').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !/^```|^\|?[\s:|-]+\|?$/.test(l)); if (lines.length > MAX) throw new ScheduleError('That list is too long.');
    for (const raw of lines) {
      const line = raw.replace(/^\|\s*/, '').replace(/\s*\|$/, ''), g = /^#+\s*(.+)$/.exec(line); if (g) { group = text(g[1], 200); continue; }
      const cells = /[|\t]/.test(raw) ? line.split(/[|\t]/).map((x) => x.trim()) : null; if (cells && !put.length && /^(id|activity id)$/i.test(cells[0])) continue; n++; let a, preds;
      try {
        if (cells) { const [id, name, dur, pre, trade] = cells, ms = /^(start|finish|milestone|0\s*d?(ays?)?)$/i.exec(dur || ''), d = /^(\d+(?:\.\d+)?)\s*(d|days?|w|wks?|weeks?)?$/i.exec(dur || ''); if (!ms && !d && dur) throw new ScheduleError(`"${text(dur, 20)}" is not a number of days.`); a = { id, name, trade, type: ms ? (/start/i.test(dur) ? 'start_milestone' : 'finish_milestone') : 'task', duration: ms ? 0 : d ? +d[1] * (/^w/i.test(d[2] || '') ? 5 : 1) : 1 }; preds = pre || ''; }
        else { const q = quick(p, line.replace(/^([-*•]|\d+[.)])\s+/, '')); a = { ...q }; preds = q.predecessors || ''; delete a.predecessors; }
        const made = addActivity(p, { ...a, id: a.id || undefined, wbs: group || o.wbs || undefined }, o.by), prior = put.length ? put[put.length - 1].id : ''; put.push({ id: made.id, preds: preds || (o.chain ? prior : ''), n, line });
      } catch (e) { if (!(e instanceof ScheduleError)) throw e; throw new ScheduleError(`Line ${n}, "${text(line, 50)}": ${e.message}`); }
    }
    if (!put.length) throw new ScheduleError('Write one piece of work per line.'); for (const x of put) if (x.preds) try { setPreds(p, x.id, x.preds, o.by); } catch (e) { if (!(e instanceof ScheduleError)) throw e; throw new ScheduleError(`Line ${x.n}, "${text(x.line, 50)}": ${e.message}`); }
    E.schedule(p); p.history = p.history.filter((h) => !put.some((x) => h.what.startsWith(`Added ${x.id} `) || h.what.startsWith(`${x.id} predecessors`))); log(p, `Built from a list of ${put.length}`, o.by); return put.map((x) => x.id);
  }
  function quick(p, line) {
    const parts = String(line || '').split(',').map((x) => x.trim()).filter(Boolean), o = { name: '', duration: 1 }, preds = [];
    let after = false;
    for (const part of parts) {
      const d = /^(\d+(?:\.\d+)?)\s*(d|day|days|w|wk|wks|week|weeks)$/i.exec(part), f = /^(?:after|pred(?:ecessor)?s?:?)\s+(.+)$/i.exec(part);
      if (/^milestone$/i.test(part)) { o.type = 'finish_milestone'; o.duration = 0; }
      else if (d) { o.duration = +d[1] * (/^w/i.test(d[2]) ? 5 : 1); after = false; }
      else if (f) { after = true; for (const x of f[1].split(/\s+(?:and|&)\s+/i)) preds.push(x); }
      else if (after && p.activities.some((a) => part.toLowerCase().startsWith(a.id.toLowerCase()))) preds.push(part);
      else if (!o.name) o.name = part; else if (!o.trade) o.trade = part;
    }
    if (!o.name) throw new ScheduleError('Start with the name of the work.');
    if (preds.length) o.predecessors = preds.join(', ');
    return o;
  }

  /** Every activity with its calculated dates, ready to show or export. */
  function rows(p, r) {
    r = r || E.schedule(p);
    const names = new Map(p.wbs.map((w) => [w.id, w]));
    const path = (id) => { const out = []; let w = names.get(id); while (w && out.length < 30) { out.unshift(w.name); w = names.get(w.parent); } return out.join(' > '); };
    const preds = new Map(), succs = new Map();
    for (const l of p.links) { const t = (id) => id + (l.type !== 'FS' || l.lag ? l.type : '') + lagText(l); preds.set(l.to, (preds.get(l.to) || []).concat(t(l.from))); succs.set(l.from, (succs.get(l.from) || []).concat(t(l.to))); }
    return p.activities.map((a) => {
      const x = r.acts.get(a.id), sm = a.type === 'start_milestone', fin = (t) => (sm ? E.day(t) : E.finishDay(t));
      const start = a.type === 'finish_milestone' ? E.finishDay(x.es) : E.day(x.es), finish = fin(x.ef);
      return { id: a.id, name: a.name, type: a.type, wbs: path(a.wbs), trade: a.trade, area: a.area || '', duration: a.duration, remaining: x.done ? 0 : Math.round(E.remainingDays(a) * 100) / 100, percent: x.done ? 100 : a.percent, start, finish,
        status: x.done ? 'complete' : x.started ? 'in progress' : 'not started', late_start: x.done ? '' : E.day(x.ls), late_finish: x.done ? '' : fin(x.lf), total_float: x.tf, free_float: x.ff, critical: !!x.critical, longest_path: !!x.longest,
        predecessors: (preds.get(a.id) || []).join(', '), successors: (succs.get(a.id) || []).join(', '), actual_start: a.actual_start || '', actual_finish: a.actual_finish || '',
        baseline_start: a.baseline ? a.baseline.start : '', baseline_finish: a.baseline ? a.baseline.finish : '', slip: a.baseline ? E.dayIndex(finish) - E.dayIndex(a.baseline.finish) : null };
    });
  }

  /** The rows in the order they are read: groups with their dates, and the work inside them. Empty groups are left out. */
  function outline(p, list) {
    const kids = new Map(), acts = new Map(), out = [], put = (m, k, v) => { if (!m.has(k)) m.set(k, []); m.get(k).push(v); }, r = E.schedule(p), at = new Map(p.activities.map((a) => [a.id, a.wbs || '']));
    for (const w of p.wbs) put(kids, w.parent || '', w); for (const x of list || rows(p, r)) put(acts, at.get(x.id), x);
    const walk = (id, depth) => { const found = (acts.get(id) || []).slice(); for (const x of found) out.push({ x, depth }); for (const w of kids.get(id) || []) { const head = { w, depth }, n = out.length; out.push(head); const inner = walk(w.id, depth + 1); if (!inner.length) { out.length = n; continue; } head.n = inner.length; head.es = Math.min(...inner.map((x) => r.acts.get(x.id).es)); head.ef = Math.max(...inner.map((x) => r.acts.get(x.id).ef)); for (const x of inner) found.push(x); } return found; };
    walk('', 0); return out;
  }

  return { LIMITS, restore, FIELD_TYPES, addCode, addField, dropColumn, setResource, dropResource, crewsFromTrades, bind, outline, addLines, bulk, chain, addLink, removeLink, setSuccs, duplicate, moveTo, addGroup, renameGroup, moveGroup, removeGroup, removeMany, ScheduleError, TYPES, LINKS, CONSTRAINTS, HARD, REASONS, saveUpdate, fromText, monday, commitWeek, markCommitment, addRoadblock, clearRoadblock, repeatByLocation, today, text, clean, blank, usHolidays, standardCalendars, weekOf, planWeather, parsePreds, formatPreds, formatSuccs, lagText, get, nextId, setPreds, addActivity, updateActivity, removeActivity, setProgress, setDataDate, setBaseline, daysFor, quick, rows, wbsFor, log };
});
