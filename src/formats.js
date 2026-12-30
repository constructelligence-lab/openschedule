/* Reading and writing other tools' files: Primavera P6 (.xer), Microsoft Project (.xml), Excel and CSV, and calendars (.ics).
 *
 * Every reader returns { project, notes, source }. `notes` says in plain words what was assumed or left out, and `source` holds the
 * dates the other program had calculated, so `agreement()` can show whether this engine lands on the same ones. */
(function (root, factory) {
  const node = typeof require === 'function' && typeof module === 'object';
  const api = factory(node ? require('./engine.js') : root.OSEngine, node ? require('./core.js') : root.OSCore, node ? require('./xlsx.js') : root.OSXlsx, node ? require('./tables.js') : root.OSTables, node ? require('./xls.js') : root.OSXls, node ? require('./p6.js') : root.OSP6, node ? require('./p6xml.js') : root.OSP6Xml, node ? require('./resources.js') : root.OSResources, node ? require('./mpp.js') : root.OSMpp);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OSFormats = api;
})(typeof self !== 'undefined' ? self : this, function (E, C, X, T, Old, Six, P6X, R, Mpp) {
  'use strict';
  const { ScheduleError } = E;
  const A = () => (typeof require === 'function' && typeof module === 'object' ? require('./analyze.js') : self.OSAnalyze); // looked up when used: the page loads it after this file
  const round = (x, n) => { const k = 10 ** (n == null ? 4 : n); return Math.round(x * k) / k; };
  const stamp = (min) => E.iso(min).replace('T', ' ');
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many || one + 's'}`;
  function decode(bytes, regional) { // `regional`: the old encoding used by computers in that language, tried before the Western one
    if (typeof bytes === 'string') return bytes.replace(/^\uFEFF/, '');
    if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch (e) { /* not UTF-8 */ }
    if (regional) try { return new TextDecoder(regional, { fatal: true }).decode(bytes); } catch (e) { if (e instanceof RangeError) throw new ScheduleError(`There is no text encoding called ${String(regional).slice(0, 30)}.`); }
    return new TextDecoder('windows-1252').decode(bytes);
  }
  /** Drop the clock time from a date when it only repeats the start or end of that calendar's day. */
  function tidy(s, cal, end) {
    const q = E.parse(s); if (!q) return ''; if (q.dateOnly) return s;
    const i = Math.floor(q.min / E.DAY), sp = cal.spansOn(i), edge = sp.length ? (end ? sp[sp.length - 1][1] : sp[0][0]) : -1;
    return q.min - i * E.DAY === edge ? E.fromIndex(i) : E.iso(q.min);
  }
  const TIMES = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

  /* ═══ Primavera P6 XER ═══ */
  const EPOCH = E.dayIndex('1899-12-30');
  function tables(txt) {
    const T = {}; let t = null, f = null;
    for (const line of txt.split(/\r?\n/)) {
      const p = line.split('\t');
      if (p[0] === '%T') { t = T[p[1]] = T[p[1]] || []; f = null; } else if (p[0] === '%F') { f = p.slice(1); while (f.length && !f[f.length - 1]) f.pop(); if (t) t.columns = f; }
      else if (p[0] === '%R' && t && f) { const o = {}; f.forEach((k, i) => { o[k] = p[i + 1] === undefined ? '' : p[i + 1]; }); t.push(o); }
    }
    return T;
  }
  /** P6 keeps calendars as nested text: (0||name(key|value|...)(children...)) */
  function nested(src) {
    const s = src.replace(/[\u0000-\u001f\u007f]/g, ''); let i = 0;
    const ws = () => { while (s[i] === ' ') i++; };
    const node = (depth) => {
      if (depth > 12) throw new Error('deep');
      ws(); if (s[i] !== '(') throw new Error('shape'); i++;
      const bar = s.indexOf('||', i), open = s.indexOf('(', bar); if (bar < 0 || open < 0) throw new Error('shape');
      const name = s.slice(bar + 2, open).trim(), close = s.indexOf(')', open), parts = s.slice(open + 1, close).split('|'), attrs = {};
      for (let k = 0; k + 1 < parts.length; k += 2) attrs[parts[k].trim()] = parts[k + 1].trim();
      i = close + 1; ws();
      const kids = [];
      if (s[i] === '(') { i++; ws(); while (s[i] === '(') { kids.push(node(depth + 1)); ws(); } if (s[i] !== ')') throw new Error('shape'); i++; }
      ws(); if (s[i] === ')') i++;
      return { name, attrs, kids };
    };
    return node(0);
  }
  const pad5 = (t) => { const m = /^(\d{1,2}):(\d{2})/.exec(t || ''); return m ? `${m[1].padStart(2, '0')}:${m[2]}` : null; };
  const hoursOf = (n) => n.kids.map((k) => [pad5(k.attrs.s), pad5(k.attrs.f)]).filter((x) => x[0] && x[1] && x[0] !== x[1] || (x[0] === '00:00' && x[1] === '00:00')).map(([a, b]) => [a, b === '00:00' ? '24:00' : b]);
  function readCalendar(c, notes) {
    const hours = +c.day_hr_cnt || 8, out = { id: c.clndr_id, name: c.clndr_name || `Calendar ${c.clndr_id}`, hours_per_day: hours, week: null, holidays: [], exceptions: [] };
    try {
      const rootNode = nested(c.clndr_data || ''), part = (n) => rootNode.kids.find((k) => k.name === n);
      const wk = part('DaysOfWeek');
      out.week = Object.fromEntries(E.DAYS.map((d, i) => { const n = wk.kids.find((k) => +k.name === i + 1); return [d, n ? hoursOf(n) : []]; }));
      for (const x of (part('Exceptions') || { kids: [] }).kids) { const d = +x.attrs.d; if (!d) continue; const h = hoursOf(x), dt = E.fromIndex(EPOCH + d); if (h.length) out.exceptions.push({ date: dt, hours: h }); else out.holidays.push({ date: dt, name: '' }); }
      if (!Object.values(out.week).some((d) => d.length) && !out.exceptions.length) throw new Error('empty');
    } catch (e) {
      const said = out.name.toLowerCase(), hint = /24\s*[x\/-]\s*7|7\s*[x\/-]\s*24|\b7[\s-]*day|seven[\s-]*day|calendar days/.test(said) ? 7 : /\b6[\s-]*day|six[\s-]*day|6\s*x\s*\d/.test(said) ? 6 : 5, days = Math.round((+c.week_hr_cnt || hours * hint) / hours), names = days >= 7 ? E.DAYS : days === 6 ? E.DAYS.slice(1) : E.DAYS.slice(1, 6);
      out.week = C.weekOf(names, hours >= 24 ? [['00:00', '24:00']] : hours > 5 ? [['08:00', '12:00'], ['13:00', TIMES(Math.min(1440, 780 + Math.round((hours - 4) * 60)))]] : [['08:00', TIMES(480 + Math.round(hours * 60))]]);
      out.holidays = []; out.exceptions = [];
      notes.push(`Calendar "${out.name}" has no readable hours in the file, so a ${names.length}-day week with no holidays was assumed. Check it.`);
    }
    return out;
  }
  const CSTR = { CS_MSOA: 'SNET', CS_MSOB: 'SNLT', CS_MEOA: 'FNET', CS_MEOB: 'FNLT', CS_MSO: 'SO', CS_MEO: 'FO', CS_MANDSTART: 'MS', CS_MANDFIN: 'MF', CS_ALAP: 'ALAP' };
  const LAGCAL = { rcal_Predecessor: 'predecessor', rcal_Successor: 'successor', rcal_ProjDefault: 'project', rcal_24Hour: '24h' };
  const TYPE = { TT_Task: 'task', TT_Rsrc: 'task', TT_Mile: 'start_milestone', TT_FinMile: 'finish_milestone', TT_LOE: 'loe', TT_WBS: 'summary' };

  function readXer(data, opts = {}) {
    const txt = decode(data), T = tables(txt), head = txt.trimStart().slice(0, 400);
    if (!/^ERMHDR/.test(head) && !T.TASK) throw new ScheduleError('That is not a Primavera XER file.');
    return fromTables(T, opts, [], { version: (/^ERMHDR\t([^\t\r\n]*)/.exec(head) || [])[1] || '', currency: (/^ERMHDR[^\r\n]*\t([A-Z]{3})[ \t]*\r?\n/.exec(head) || [])[1] || '' });
  }
  /** A P6 project from its tables, whichever kind of file they came from. */
  function fromTables(T, opts, notes, meta) {
    if (!T.TASK || !T.TASK.length) throw new ScheduleError('That P6 file has no activities in it.');
    const count = {}; for (const t of T.TASK) count[t.proj_id] = (count[t.proj_id] || 0) + 1;
    const projects = (T.PROJECT || []).filter((x) => count[x.proj_id]);
    const P = (opts.project && projects.find((x) => x.proj_short_name === opts.project || x.proj_id === opts.project)) || projects.sort((a, b) => count[b.proj_id] - count[a.proj_id])[0] || { proj_id: T.TASK[0].proj_id, proj_short_name: 'Imported schedule' };
    if (opts.project && P.proj_short_name !== opts.project && P.proj_id !== opts.project) throw new ScheduleError(`No project "${opts.project}" in that file. It has: ${projects.map((x) => x.proj_short_name).join(', ')}.`);
    if (projects.length > 1) notes.push(`The file holds ${projects.length} projects (${projects.map((x) => x.proj_short_name).join(', ')}). "${P.proj_short_name}" was opened.`);
    const tasks = T.TASK.filter((t) => t.proj_id === P.proj_id);
    const O = (T.SCHEDOPTIONS || []).find((o) => o.proj_id === P.proj_id) || (T.SCHEDOPTIONS || [])[0] || {};

    // calendars: only those in use, with holidays inherited from their parents
    const allCals = new Map((T.CALENDAR || []).map((c) => [c.clndr_id, c]));
    const fallback = allCals.has(P.clndr_id) ? P.clndr_id : ((T.CALENDAR || []).find((c) => c.default_flag === 'Y') || (T.CALENDAR || [])[0] || {}).clndr_id;
    const used = new Set([fallback, ...tasks.map((t) => t.clndr_id)].filter((id) => allCals.has(id)));
    const calendars = [...used].map((id) => {
      const c = readCalendar(allCals.get(id), notes), have = new Set([...c.holidays, ...c.exceptions].map((x) => x.date)); let up = allCals.get(allCals.get(id).base_clndr_id), n = 0;
      while (up && n++ < 10) { const b = readCalendar(up, []); for (const k of ['holidays', 'exceptions']) for (const x of b[k]) if (!have.has(x.date)) { have.add(x.date); c[k].push(x); } up = allCals.get(up.base_clndr_id); }
      return c;
    });
    if (!calendars.length) { calendars.push({ id: 'default', name: '5-day week', hours_per_day: 8, week: C.weekOf(E.DAYS.slice(1, 6)), holidays: [], exceptions: [] }); notes.push('The file has no calendar, so a 5-day, 8-hour week with no holidays was used.'); }
    const cals = new Map(calendars.map((c) => [c.id, new E.Calendar(c)])), projCal = used.has(fallback) ? fallback : calendars[0].id;
    const calId = (t) => (cals.has(t.clndr_id) ? t.clndr_id : projCal), cal = (t) => cals.get(calId(t));

    const lagMode = LAGCAL[O.sched_calendar_on_relationship_lag] || 'predecessor';
    let firstStart = tasks.map((t) => t.act_start_date || t.early_start_date || t.target_start_date).filter(E.isDate).sort()[0] || '';
    const start = E.isDate(P.plan_start_date) ? P.plan_start_date : firstStart;
    const dataDate = E.isDate(P.last_recalc_date) ? P.last_recalc_date : start;
    if (!start && !dataDate) throw new ScheduleError('That XER file has no start date or data date.');

    // codes, custom fields, people, costs and notes, and whatever else the file holds
    const wbsRows = (T.PROJWBS || []).filter((w) => w.proj_id === P.proj_id), rootW = wbsRows.find((w) => w.proj_node_flag === 'Y'), known = {};
    const extra = Six.read(T, P, tasks, { calendars: used, version: meta.version, currency: meta.currency, root: rootW ? rootW.wbs_id : '', tasks: known });

    const ids = new Map(), usedIds = new Set(), source = new Map(), odd = { suspend: 0, expect: 0, dup: 0 };
    const activities = tasks.map((t) => {
      let id = (t.task_code || `T${t.task_id}`).trim(); while (usedIds.has(id)) { id += '*'; odd.dup++; } usedIds.add(id); ids.set(t.task_id, id); known[id] = t.task_id;
      const k = cal(t), type = TYPE[t.task_type] || 'task', ms = type.endsWith('milestone'), done = t.status_code === 'TK_Complete', active = t.status_code === 'TK_Active';
      const dur = round((+t.target_drtn_hr_cnt || 0) / k.hours), rem = round((+t.remain_drtn_hr_cnt || 0) / k.hours);
      if (t.suspend_date && !t.resume_date && active) odd.suspend++;
      const resume = active && E.isDate(t.resume_date) ? tidy(t.resume_date, k, false) : '';
      const pct = done ? 100 : t.complete_pct_type === 'CP_Phys' ? +t.phys_complete_pct || 0 : active && dur ? Math.max(0, Math.min(100, round((1 - rem / dur) * 100, 1))) : +t.phys_complete_pct || 0;
      const a = { id, name: t.task_name, type, wbs: t.wbs_id, calendar: calId(t), duration: ms ? 0 : dur, ...extra.of(t, ms ? 0 : +t.target_drtn_hr_cnt || 0), percent: active || done ? pct : 0 };
      if (resume) a.resume = resume;
      if (!ms && !done && (active || rem !== dur)) a.remaining = rem;
      if ((active || done) && E.isDate(t.act_start_date)) a.actual_start = tidy(t.act_start_date, k, false);
      if (done && E.isDate(t.act_end_date)) a.actual_finish = tidy(t.act_end_date, k, true);
      if (done && !a.actual_finish) a.actual_finish = a.actual_start || tidy(dataDate, k, true);
      if (active && !a.actual_start) a.actual_start = tidy(start, k, false);
      for (const [n, ty, d] of [['constraint', t.cstr_type, t.cstr_date], ['constraint2', t.cstr_type2, t.cstr_date2]]) if (CSTR[ty] && (E.isDate(d) || ty === 'CS_ALAP')) a[n] = { type: CSTR[ty], date: E.isDate(d) ? tidy(d, k, /^(FN|FO|MF)/.test(CSTR[ty])) : '' };
      if (!done && type !== 'loe' && type !== 'summary' && E.isDate(t.early_start_date)) source.set(id, { es: active ? null : E.parse(t.early_start_date).min, ef: (E.parse(t.early_end_date) || {}).min, lf: (E.parse(t.late_end_date) || {}).min, tf: t.total_float_hr_cnt === '' || t.total_float_hr_cnt == null ? null : +t.total_float_hr_cnt * 60 });
      return a;
    });
    const byTask = new Map(tasks.map((t) => [t.task_id, t])); let outside = 0;
    const links = [];
    for (const l of T.TASKPRED || []) {
      const a = byTask.get(l.pred_task_id), b = byTask.get(l.task_id);
      if (!a || !b) { if (a || b) outside++; continue; }
      const lc = lagMode === '24h' ? E.ALWAYS : lagMode === 'successor' ? cal(b) : lagMode === 'project' ? cals.get(projCal) : cal(a);
      links.push({ from: ids.get(l.pred_task_id), to: ids.get(l.task_id), type: (l.pred_type || 'PR_FS').slice(3), lag: round((+l.lag_hr_cnt || 0) / lc.hours) });
    }
    const wbs = wbsRows.filter((w) => w !== rootW).sort((a, b) => (+a.seq_num || 0) - (+b.seq_num || 0)).map((w) => ({ id: w.wbs_id, parent: rootW && w.parent_wbs_id === rootW.wbs_id ? '' : w.parent_wbs_id, name: w.wbs_name || w.wbs_short_name }));
    if (outside) notes.push(`${plural(outside, 'link')} to other projects ${outside === 1 ? 'was' : 'were'} left out.`);
    if (odd.dup) notes.push('Some activity IDs were repeated, so a * was added to tell them apart.');
    if (odd.suspend) notes.push(`${plural(odd.suspend, 'activity is', 'activities are')} suspended in P6 with no resume date. OpenSchedule carries on from the data date instead.`);
    notes.push(...extra.notes);
    if (!(T.TASKPRED || []).length) notes.push('The file has no logic links, so no critical path can be worked out from it.');
    const project = C.clean({ format: 'openschedule', project: { id: P.proj_short_name, name: rootW ? rootW.wbs_name : P.proj_short_name, start: tidy(start, cals.get(projCal), false) || dataDate, data_date: tidy(dataDate, cals.get(projCal), false), must_finish: E.isDate(P.plan_end_date) ? tidy(P.plan_end_date, cals.get(projCal), true) : '', default_calendar: projCal,
      progress: O.sched_progress_override === 'Y' ? 'override' : 'retained', lag_calendar: lagMode, critical: P.critical_path_type === 'CT_DrivPath' ? 'longest' : 'float', critical_float: round((+P.critical_drtn_hr_cnt || 0) / cals.get(projCal).hours) }, calendars, wbs, resources: extra.resources, codes: extra.codes, fields: extra.fields, p6: extra.p6, activities, links });
    return { project, notes, source, kind: 'Primavera P6' };
  }

  /** How many of the other program's own dates this engine reproduces. Friday 17:00 and Monday 08:00 count as the same moment on a
   *  5-day calendar: no working time lies between them. Files that carry only dates are compared by day. */
  function agreement(p, source, r) {
    if (!source || !source.size) return null;
    r = r || E.schedule(p); const diff = []; let dates = 0, floats = 0, floatN = 0;
    const byDay = [...source.values()].every((s) => (s.es == null || s.es % E.DAY === 0) && (s.ef == null || s.ef % E.DAY === 0));
    for (const [id, s] of source) {
      const x = r.acts.get(id); if (!x) continue;
      const eq = (a, b, end) => b == null || (byDay ? (end ? E.finishDay(a) : E.day(a)) === E.day(b) : Math.abs(x.cal.W(a) - x.cal.W(b)) <= 1);
      const same = eq(x.rs, s.es, false) && eq(x.ef, s.ef, true);
      if (same) dates++; else diff.push({ id, ours: `${E.iso(x.rs)} to ${E.iso(x.ef)}`, later: s.es != null && s.es > x.rs, theirs: `${s.es == null ? 'started' : E.iso(s.es)} to ${s.ef == null ? '?' : E.iso(s.ef)}` });
      if (s.tf != null) { floatN++; if (Math.abs(x.tfMin - s.tf) <= 1) floats++; }
    }
    return { of: source.size, dates, floats, floatOf: floatN, diff };
  }

  function table(name, fields, list) { const c = (v) => String(v == null ? '' : v).replace(/[\t\r\n]+/g, ' '); return [`%T\t${name}`, `%F\t${fields.join('\t')}`, ...list.map((o) => `%R\t${fields.map((f) => c(o[f])).join('\t')}`)]; }
  /** Text -> the Windows-1252 bytes P6 expects, or null when a letter has no place in that encoding. */
  function ansi(s) {
    const hi = {}; const d = new TextDecoder('windows-1252'); for (let i = 128; i < 256; i++) hi[d.decode(new Uint8Array([i]))] = i;
    const out = []; for (const ch of s) { const c = ch.codePointAt(0); if (c >= 128 && !hi[ch]) return null; out.push(c < 128 ? c : hi[ch]); } return new Uint8Array(out);
  }
  function calendarData(c) {
    const hrs = (l) => l.map(([s, f], i) => `(0||${i}(s|${s}|f|${f === '24:00' ? '00:00' : f})())`).join('');
    const ex = new Map(); for (const h of c.holidays) ex.set(h.date, []); for (const x of c.exceptions) ex.set(x.date, x.hours);
    return `(0||CalendarData()((0||DaysOfWeek()(${E.DAYS.map((d, i) => `(0||${i + 1}()(${hrs(c.week[d])}))`).join('')}))(0||Exceptions()(${[...ex].sort().map(([d, h], i) => `(0||${i}(d|${E.dayIndex(d) - EPOCH})(${hrs(h)}))`).join('')}))))`;
  }
  const invert = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [v, k]));
  /** The tables of a P6 project, for either kind of P6 file: { tables: [[name, fields, rows]], calendars: Map(record number -> calendar), notes, now }. */
  function p6Tables(p) {
    const r = E.schedule(p), notes = [], s = p.project, now = new Date().toISOString().slice(0, 10), num = Six.numbers(p), PID = (p.p6 && p.p6.proj) || '1', root = (p.p6 && p.p6.root) || '1000', keptTask = new Map(Six.originals(p, 'TASK').map((t) => [t.task_id, t]));
    const calNo = num('CALENDAR', 'clndr_id', p.calendars.map((c) => c.id), 1), wbsNo = num('PROJWBS', 'wbs_id', p.wbs.map((w) => w.id), 1001), taskNo = num('TASK', 'task_id', p.activities.map((a) => a.id), 10001, (id) => p.p6 && p.p6.tasks[id]); let leveled = 0, crowded = 0;
    const short = (s.id || s.name).replace(/[^\w.-]+/g, '-').slice(0, 40) || 'PROJECT';
    const cs = invert(CSTR), ty = { ...invert(TYPE), task: 'TT_Task' }, dd = (d, cal, end) => { const q = E.parse(d); if (!q) return ''; if (!q.dateOnly) return stamp(q.min); const sp = cal.spansOn(q.min / E.DAY); return stamp(q.min + (sp.length ? (end ? sp[sp.length - 1][1] : sp[0][0]) : end ? 1020 : 480)); };
    const dc = r.defaultCal, hrs = (min) => round(min / 60);
    let elapsed = 0;
    const tasks = p.activities.map((a) => {
      const x = r.acts.get(a.id), cal = x.cal, dur = a.duration * cal.hours, live = !x.done && !x.spans, was = keptTask.get(taskNo.get(a.id)), own = (k, v) => (was && was[k] ? {} : { [k]: v }); let c1 = a.constraint, c2 = a.constraint2; if (a.level && live && !x.started) { const c = { type: 'SNET', date: a.level }; if (!c1) c1 = c; else if (!c2) c2 = c; else crowded++; leveled++; }
      return { task_id: taskNo.get(a.id), proj_id: PID, wbs_id: wbsNo.get(a.wbs) || root, clndr_id: calNo.get(a.calendar) || calNo.get(s.default_calendar), phys_complete_pct: was && was.complete_pct_type !== 'CP_Phys' ? was.phys_complete_pct : a.percent, ...own('rev_fdbk_flag', 'N'), ...own('lock_plan_flag', 'N'), ...own('auto_compute_act_flag', 'N'), ...own('complete_pct_type', 'CP_Drtn'), task_type: ty[a.type], ...own('duration_type', 'DT_FixedDrtn'), status_code: x.done ? 'TK_Complete' : x.started ? 'TK_Active' : 'TK_NotStart', task_code: a.id, task_name: a.name,
        total_float_hr_cnt: live ? hrs(x.tfMin) : '', free_float_hr_cnt: live ? round(x.ff * cal.hours) : '', remain_drtn_hr_cnt: x.done ? 0 : x.spans ? round(dur) : hrs(x.dur), target_drtn_hr_cnt: round(dur), cstr_date: c1 ? dd(c1.date, cal, /^(FN|FO|MF)/.test(c1.type)) : '', act_start_date: a.actual_start ? dd(a.actual_start, cal, false) : '', act_end_date: a.actual_finish ? dd(a.actual_finish, cal, true) : '',
        late_start_date: x.done ? '' : stamp(x.ls), late_end_date: x.done ? '' : stamp(x.lf), early_start_date: x.done ? '' : stamp(x.rs), early_end_date: x.done ? '' : stamp(x.ef), restart_date: x.done ? '' : stamp(x.rs), reend_date: x.done ? '' : stamp(x.ef), ...(x.started && !a.baseline && was && was.target_start_date ? {} : { target_start_date: a.baseline ? dd(a.baseline.start, cal, false) : stamp(x.es), target_end_date: a.baseline ? dd(a.baseline.finish, cal, a.type !== 'start_milestone') : stamp(x.ef) }),
        cstr_type: c1 ? cs[c1.type] : '', ...own('priority_type', 'PT_Normal'), cstr_date2: c2 ? dd(c2.date, cal, /^(FN|FO|MF)/.test(c2.type)) : '', cstr_type2: c2 ? cs[c2.type] : '', suspend_date: a.resume && live ? dd(a.actual_start, cal, false) : '', resume_date: a.resume && live ? dd(a.resume, cal, false) : '', driving_path_flag: x.longest ? 'Y' : 'N' };
    });
    const remarks = new Map(Six.originals(p, 'TASKPRED').map((x) => [[x.pred_task_id, x.task_id, x.pred_type].join(), x.comments]));
    const preds = r.links.map((l, i) => {
      let lag = l.lagMin / 60;
      if (l.elapsed && l.lagMin) { elapsed++; // P6 has one lag calendar for the whole project, so find the working lag that lands in the same place
        const q = r.acts.get(l.from), t = l.type === 'FS' || l.type === 'FF' ? q.ef : q.es, k = { predecessor: q.cal, successor: r.acts.get(l.to).cal, project: dc, '24h': E.ALWAYS }[s.lag_calendar] || q.cal; lag = (k.W(t + l.lagMin) - k.W(t)) / 60; }
      return { task_pred_id: 50001 + i, ...(remarks.size ? { comments: remarks.get([taskNo.get(l.from), taskNo.get(l.to), `PR_${l.type}`].join()) || '' } : {}), task_id: taskNo.get(l.to), pred_task_id: taskNo.get(l.from), proj_id: PID, pred_proj_id: PID, pred_type: `PR_${l.type}`, lag_hr_cnt: round(lag) };
    });
    if (elapsed) notes.push(`${plural(elapsed, 'elapsed lag')} (such as curing) became the closest working-time lag, because P6 has one lag calendar per project. Check those dates after importing: P6 will not treat ${elapsed === 1 ? 'it' : 'them'} as round-the-clock time.`);
    if (p.activities.some((a) => a.baseline)) notes.push('Baseline dates were written as planned dates. P6 keeps true baselines in a separate project.');
    if (leveled) notes.push(`${plural(leveled, 'activity', 'activities')} held back by leveling ${leveled === 1 ? 'has' : 'have'} a "Start on or after" date in the file, so P6 shows the same dates.`); if (crowded) notes.push(`${plural(crowded, 'activity', 'activities')} already had two constraints, so leveling could not be written on ${crowded === 1 ? 'it' : 'them'}.`);
    const byNo = new Map(tasks.map((t) => [t.task_id, t])), more = Six.rows(p, taskNo, num, { today: E.day(r.dataDate), calendar: calNo.get(s.default_calendar), day: (d) => dd(d, dc, false), of: (id) => byNo.get(taskNo.get(id)) }); notes.push(...more.notes);
    for (const a of p.activities) { const t = byNo.get(taskNo.get(a.id)), w = more.work.get(a.id), was = keptTask.get(t.task_id); if (w) Object.assign(t, { target_work_qty: round(w.labor[0]), remain_work_qty: round(w.labor[1]), act_work_qty: round(w.labor[2]), target_equip_qty: round(w.equipment[0]), remain_equip_qty: round(w.equipment[1]), act_equip_qty: round(w.equipment[2]) }); else if (!was || p.resources.length) Object.assign(t, { act_work_qty: 0, remain_work_qty: 0, target_work_qty: 0 }); }
    const wbsWas = new Set(Six.originals(p, 'PROJWBS').map((w) => w.wbs_id)), optWas = Six.originals(p, 'SCHEDOPTIONS')[0], projWas = Six.originals(p, 'PROJECT')[0], calWas = new Set(Six.originals(p, 'CALENDAR').map((c) => c.clndr_id)), own = (o, x) => Object.fromEntries(Object.entries(x).filter(([k]) => !o || !o[k]));
    const out = {
      PROJECT: [{ proj_id: PID, proj_short_name: short, clndr_id: calNo.get(s.default_calendar), last_recalc_date: dd(s.data_date || s.start, dc, false), plan_start_date: dd(s.start, dc, false), plan_end_date: s.must_finish ? stamp(r.must) : '', scd_end_date: stamp(r.finish), critical_path_type: s.critical === 'longest' ? 'CT_DrivPath' : 'CT_TotFloat', critical_drtn_hr_cnt: round(s.critical_float * dc.hours), ...own(projWas, { def_complete_pct_type: 'CP_Drtn', project_flag: 'Y', task_code_base: 1000, task_code_step: 10, task_code_prefix: 'A' }) }],
      CALENDAR: p.calendars.map((c) => { const wk = Object.values(c.week).flatMap((d) => E.spans(d)).reduce((t, [a, b]) => t + b - a, 0) / 60, id = calNo.get(c.id); return { clndr_id: id, clndr_name: c.name, base_clndr_id: '', day_hr_cnt: c.hours_per_day, clndr_data: calendarData(c), ...(calWas.has(id) ? {} : { default_flag: 'N', proj_id: PID, clndr_type: 'CA_Project', week_hr_cnt: wk, month_hr_cnt: Math.round(wk * 4.3), year_hr_cnt: wk * 50, rsrc_private: 'N' }) }; }),
      SCHEDOPTIONS: [{ schedoptions_id: optWas ? optWas.schedoptions_id : 1, proj_id: PID, sched_retained_logic: s.progress === 'override' ? 'N' : 'Y', sched_calendar_on_relationship_lag: invert(LAGCAL)[s.lag_calendar], sched_progress_override: s.progress === 'override' ? 'Y' : 'N', ...own(optWas, { sched_outer_depend_type: 'SD_Both', sched_open_critical_flag: 'N', sched_lag_early_start_flag: 'N', sched_setplantoforecast: 'N', sched_float_type: 'FT_FF', sched_use_expect_end_flag: 'N' }) }],
      PROJWBS: [{ wbs_id: root, proj_id: PID, seq_num: 0, wbs_name: s.name, parent_wbs_id: '', ...(wbsWas.has(root) ? {} : { proj_node_flag: 'Y', status_code: 'WS_Open', wbs_short_name: short }) }, ...p.wbs.map((w, i) => { const id = wbsNo.get(w.id); return { wbs_id: id, proj_id: PID, seq_num: (i + 1) * 10, wbs_name: w.name, parent_wbs_id: wbsNo.get(w.parent) || root, ...(wbsWas.has(id) ? {} : { proj_node_flag: 'N', status_code: 'WS_Open', wbs_short_name: String(i + 1) }) }; })],
      TASK: tasks, TASKPRED: preds, ...more.out,
    };
    return { tables: Six.merge(p, out, { tasks: new Set(taskNo.values()), wbs: new Set([root, ...wbsNo.values()]) }), calendars: new Map(p.calendars.map((c) => [calNo.get(c.id), c])), notes, now };
  }
  /** A Primavera P6 XER file. Returns { bytes, notes }. */
  function writeXer(p) {
    const { tables: made, notes, now } = p6Tables(p);
    const lines = [`ERMHDR\t${(p.p6 && p.p6.version) || '19.12'}\t${now}\tProject\topenschedule\tOpenSchedule\tdbxDatabaseNoName\tProject Management\t${(p.p6 && p.p6.currency) || 'USD'}`, ...made.flatMap(([name, fields, list]) => table(name, fields, list)), '%E', ''];
    const body = lines.join('\r\n'), western = ansi(body); if (!western) notes.push('Some names use letters that Primavera\'s usual file encoding cannot hold, so this file is written in UTF-8. Check the names after importing it. The Microsoft Project (.xml) export always keeps them.');
    return { bytes: western || new TextEncoder().encode(body), notes };
  }

  /** A Primavera P6 XML file. Returns { bytes, notes }. */
  function writeP6Xml(p) {
    const o = p6Tables(p), known = new Set(['CURRTYPE', 'MEMOTYPE', 'OBS', 'UDFTYPE', 'UMEASURE', 'ROLES', 'PROJECT', 'CALENDAR', 'SCHEDOPTIONS', 'PROJWBS', 'RSRC', 'RSRCRATE', 'ACTVTYPE', 'TASK', 'ACTVCODE', 'PROJCOST', 'TASKPRED', 'TASKRSRC', 'TASKACTV', 'TASKMEMO', 'UDFVALUE']), other = o.tables.filter(([n, , r]) => !known.has(n) && r.length).length;
    if (other) o.notes.push('Steps, documents, risks and other parts kept from the original P6 file only go into the XER export.'); return { bytes: new TextEncoder().encode(P6X.write(o.tables, o.calendars, esc)), notes: o.notes };
  }
  function readP6Xml(top, opts) {
    const notes = [], T = P6X.read(top, { kid, kids, val, calendarData }, notes); if (!T) throw new ScheduleError('That P6 XML file has no project in it.'); const o = fromTables(T, opts || {}, notes, { version: '', currency: '' }); return o;
  }

  /* ═══ Microsoft Project XML ═══ */
  const unesc = (s) => s.replace(/&(#x?[0-9a-f]+|amp|lt|gt|quot|apos);/gi, (m, e) => { if (e[0] !== '#') return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[e.toLowerCase()]; const c = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1); return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : ''; });
  /** A small XML reader: elements and text, no document types, so nothing in a file can expand or reach outside it. */
  function xml(src) {
    if (/<!DOCTYPE|<!ENTITY/i.test(src)) throw new ScheduleError('That XML file declares its own entities, which are not accepted.');
    const re = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<\?[\s\S]*?\?>|<(\/?)([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
    const rootNode = { n: '', kids: [], t: '' }, stack = [rootNode]; let m;
    while ((m = re.exec(src))) {
      const top = stack[stack.length - 1];
      if (m[1] !== undefined) top.t += m[1]; else if (m[6] !== undefined) top.t += unesc(m[6]);
      else if (m[3]) { const n = m[3].replace(/^.*:/, ''); if (m[2]) { if (stack.length < 2 || top.n !== n) throw new ScheduleError('That XML file is damaged.'); stack.pop(); } else { const k = { n, kids: [], t: '' }; top.kids.push(k); if (!m[5]) { stack.push(k); if (stack.length > 60) throw new ScheduleError('That XML file is nested too deeply.'); } } }
    }
    if (stack.length !== 1) throw new ScheduleError('That XML file is cut short.');
    return rootNode.kids[0];
  }
  const kid = (n, k) => (n ? n.kids.find((x) => x.n === k) : undefined), kids = (n, k) => (n ? n.kids.filter((x) => x.n === k) : []), val = (n, k) => { const x = kid(n, k); return x ? x.t.trim() : ''; };
  const minutes = (s) => { const m = /^-?P(?:(\d+)D)?T?(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?$/.exec(s || ''); return m ? (+m[1] || 0) * 1440 + (+m[2] || 0) * 60 + (+m[3] || 0) + (+m[4] || 0) / 60 : 0; };
  const MSC = { 1: 'ALAP', 2: 'MS', 3: 'MF', 4: 'SNET', 5: 'SNLT', 6: 'FNET', 7: 'FNLT' };
  const ELAPSED = new Set([4, 6, 8, 10, 12, 36, 38, 40, 42, 44]), PERCENT = new Set([19, 20, 51, 52]);
  const ID_FIELD = '188743731'; // Text1

  /** Custom columns in Project: Text1 holds the activity ID, and Text2 to Text30 are free. */
  const TEXT = [734, 737, 740, 743, 746, 747, 748, 749, 750, ...Array.from({ length: 20 }, (_, i) => 997 + i)].map((n) => String(188743000 + n));
  function readMsp(data, opts) {
    const rootNode = xml(decode(data)), notes = [];
    if (rootNode && rootNode.n === 'APIBusinessObjects') return readP6Xml(rootNode, opts);
    if (!rootNode || rootNode.n !== 'Project' || !kid(rootNode, 'Tasks')) throw new ScheduleError('That is not a Microsoft Project XML file. In Project, use File > Save As > XML.');
    const perDay = +val(rootNode, 'MinutesPerDay') || 480, raw = new Map(kids(kid(rootNode, 'Calendars'), 'Calendar').map((c) => [val(c, 'UID'), c]));
    let recurring = 0;
    const times = (n) => kids(kid(n, 'WorkingTimes'), 'WorkingTime').map((w) => [val(w, 'FromTime').slice(0, 5), val(w, 'ToTime').slice(0, 5)]).filter((x) => x[0]).map(([a, b]) => [a, b === '00:00' ? '24:00' : b]);
    /** The days of a repeating exception, or null when it can't be told. */
    const repeats = (x, from, to) => {
      const n = (k) => +val(x, k) || 0, type = n('Type'), every = Math.max(1, n('Period')), most = n('Occurrences') || 2000, a = E.dayIndex(from), b = E.dayIndex(to), out = [], push = (i) => { if (i >= a && i <= b && out.length < most) out.push(E.fromIndex(i)); }; if (!(b >= a) || most > 5000) return null;
      if (type === 7) for (let i = a; i <= b && out.length < Math.min(most, 5000); i += every) push(i);
      else if (type === 6) { const sun = a - new Date(a * 864e5).getUTCDay(); for (let w = sun; w <= b && out.length < Math.min(most, 5000); w += 7 * every) for (let d = 0; d < 7; d++) if ((n('DaysOfWeek') >> d) & 1) push(w + d); }
      else if (type >= 2 && type <= 5) { const by = type < 4 ? 12 : every, first = new Date(a * 864e5), pos = n('MonthPosition'), item = n('MonthItem'), fits = (d) => { const k = d.getUTCDay(); return item === 0 || (item === 1 ? k > 0 && k < 6 : item === 2 ? k === 0 || k === 6 : k === item - 3); };
        for (let m = first.getUTCFullYear() * 12 + (type < 4 ? n('Month') : first.getUTCMonth()), g = 0; g < 1300 && out.length < most; m += by, g++) { const y = Math.floor(m / 12), len = new Date(Date.UTC(y, (m % 12) + 1, 0)).getUTCDate(), at = (d) => Math.round(Date.UTC(y, m % 12, d) / 864e5); if (at(1) > b) break; if (type % 2 === 0) { if (n('MonthDay') <= len) push(at(n('MonthDay'))); } else { const l = []; for (let d = 1; d <= len; d++) if (fits(new Date(Date.UTC(y, m % 12, d)))) l.push(d); const d = pos >= 4 ? l[l.length - 1] : l[pos]; if (d) push(at(d)); } } }
      else return null; return out;
    };
    const readCal = (uid, depth) => {
      const c = raw.get(uid), base = c && depth < 8 && raw.has(val(c, 'BaseCalendarUID')) && val(c, 'BaseCalendarUID') !== uid ? readCal(val(c, 'BaseCalendarUID'), depth + 1) : null;
      const out = base || { week: C.weekOf(E.DAYS.slice(1, 6)), holidays: [], exceptions: [] }; if (!c) return out;
      const span = (from, to, hours, name) => { const a = E.dayIndex(from.slice(0, 10)), b = E.dayIndex((to || from).slice(0, 10)); if (!(b >= a) || b - a > 1500) return; for (let i = a; i <= b; i++) { const d = E.fromIndex(i); if (hours.length) out.exceptions.push({ date: d, hours }); else out.holidays.push({ date: d, name }); } };
      const wds = kids(kid(c, 'WeekDays'), 'WeekDay'), modern = kids(kid(c, 'Exceptions'), 'Exception');
      if (!wds.length && !base && depth === 0) notes.push(`Calendar "${val(c, 'Name')}" gives no working hours, so a Monday to Friday, 8-hour week was assumed.`);
      for (const w of wds) { const t = +val(w, 'DayType'), work = val(w, 'DayWorking') === '1'; if (t >= 1 && t <= 7) out.week[E.DAYS[t - 1]] = work ? times(w) : []; else if (!modern.length) { const tp = kid(w, 'TimePeriod'); if (tp) span(val(tp, 'FromDate'), val(tp, 'ToDate'), work ? times(w) : [], ''); } }
      for (const w of kids(kid(c, 'WorkWeeks'), 'WorkWeek')) { const tp = kid(w, 'TimePeriod'), own = new Map(kids(kid(w, 'WeekDays'), 'WeekDay').map((d) => [+val(d, 'DayType') - 1, val(d, 'DayWorking') === '1' ? times(d) : []])); if (!tp || !own.size) continue; const a = E.dayIndex(val(tp, 'FromDate').slice(0, 10)), b = E.dayIndex(val(tp, 'ToDate').slice(0, 10)); if (!(b >= a)) continue; if (b - a > 1500) { recurring++; continue; } for (let i = a; i <= b; i++) { const h = own.get(new Date(i * 864e5).getUTCDay()); if (h) out.exceptions.push({ date: E.fromIndex(i), hours: h }); } }
      for (const x of modern) { const tp = kid(x, 'TimePeriod'); if (!tp) continue; if (+val(x, 'Type') > 1) { const l = repeats(x, val(tp, 'FromDate').slice(0, 10), val(tp, 'ToDate').slice(0, 10)); if (!l) { recurring++; continue; } const h = val(x, 'DayWorking') === '1' ? times(x) : []; for (const d of l) if (h.length) out.exceptions.push({ date: d, hours: h }); else out.holidays.push({ date: d, name: val(x, 'Name') }); continue; } span(val(tp, 'FromDate'), val(tp, 'ToDate'), val(x, 'DayWorking') === '1' ? times(x) : [], val(x, 'Name')); }
      return out;
    };
    const tnodes = kids(kid(rootNode, 'Tasks'), 'Task').filter((t) => val(t, 'IsNull') !== '1' && val(t, 'UID') !== '0');
    const projCal = val(rootNode, 'CalendarUID') || [...raw.keys()][0] || '1', usedCals = new Set([projCal]);
    for (const t of tnodes) { const c = val(t, 'CalendarUID'); if (c && c !== '-1' && raw.has(c)) usedCals.add(c); }
    const calendars = [...usedCals].map((id) => { const c = readCal(id, 0); return { id, name: raw.has(id) ? val(raw.get(id), 'Name') : 'Standard', hours_per_day: perDay / 60, ...c }; });
    const cals = new Map(calendars.map((c) => [c.id, new E.Calendar(c)]));
    if (recurring) notes.push(`${plural(recurring, 'long or unusual calendar rule')} could not be read. Add those days to the calendar by hand.`);

    const idCol = kids(kid(rootNode, 'ExtendedAttributes'), 'ExtendedAttribute').find((x) => /^text/i.test(val(x, 'FieldName')) && /^activity id$/i.test(val(x, 'Alias').trim())), alias = idCol ? val(idCol, 'FieldID') : '';
    // resources, what they are used for, and custom columns
    const people = kids(kid(rootNode, 'Resources'), 'Resource').filter((r) => val(r, 'Name') && val(r, 'UID') !== '0'), names = new Set(), resources = people.map((r) => { const kind = val(r, 'Type') === '0' ? 'material' : 'labor', base = val(r, 'Name'); let name = base, n = 2; while (names.has(name.toLowerCase())) name = `${base} (${n++})`; names.add(name.toLowerCase()); const max = +val(r, 'MaxUnits'); return { id: val(r, 'UID'), name, kind, ...(val(r, 'MaterialLabel') ? { unit: val(r, 'MaterialLabel') } : {}), ...(max > 0 && kind !== 'material' ? { limit: round(max) } : {}), ...(+val(r, 'StandardRate') ? { rate: +val(r, 'StandardRate') } : {}), msp: { uid: val(r, 'UID'), initials: val(r, 'Initials'), code: val(r, 'Code'), group: val(r, 'Group'), email: val(r, 'EmailAddress'), cost: val(r, 'IsCostResource') === '1' ? '1' : '' } }; }), byUid = new Map(resources.map((r) => [r.id, r])), uses = new Map();
    for (const a of kids(kid(rootNode, 'Assignments'), 'Assignment')) { const r = byUid.get(val(a, 'ResourceUID')); if (r) (uses.get(val(a, 'TaskUID')) || uses.set(val(a, 'TaskUID'), []).get(val(a, 'TaskUID'))).push({ r, units: val(a, 'Units') === '' ? 1 : +val(a, 'Units') || 0, work: minutes(val(a, 'Work')) / 60, cost: (+val(a, 'Cost') || 0) / 100, spent: (+val(a, 'ActualCost') || 0) / 100, did: minutes(val(a, 'ActualWork')) / 60 }); }
    const KINDS = [[/^(text|outline)/i, 'text'], [/^number/i, 'number'], [/^cost/i, 'cost'], [/^(date|start|finish)/i, 'date'], [/^flag/i, 'text']], columns = kids(kid(rootNode, 'ExtendedAttributes'), 'ExtendedAttribute').filter((x) => !alias || val(x, 'FieldID') !== alias).map((x) => ({ id: val(x, 'FieldID'), name: val(x, 'Alias') || val(x, 'FieldName'), type: (KINDS.find(([re]) => re.test(val(x, 'FieldName'))) || [0, ''])[1] })).filter((x) => x.id && x.type), place = columns.find((x) => /^(location|area)$/i.test(x.name)), colBy = new Map(columns.map((x) => [x.id, x]));

    const wbs = [], activities = [], idOf = new Map(), nodeOf = new Map(), kidsOf = new Map(), source = new Map(), stack = [], usedIds = new Set(); let manual = 0, inactive = 0, eDur = 0; const typed = [];
    const title = val(rootNode, 'Title') || val(rootNode, 'Name').replace(/\.(xml|mpp)$/i, '');
    const s0 = val(rootNode, 'StartDate') || tnodes.map((t) => val(t, 'Start')).filter(E.isDate).sort()[0];
    if (!s0) throw new ScheduleError('That file has no start date.');
    for (const t of tnodes) {
      const uid = val(t, 'UID'), level = +val(t, 'OutlineLevel') || (val(t, 'OutlineNumber') || '1').split('.').length;
      if (val(t, 'Active') === '0') { inactive++; continue; }
      nodeOf.set(uid, t); while (stack.length && stack[stack.length - 1].level >= level) stack.pop();
      const parent = stack.length ? stack[stack.length - 1].uid : '';
      for (const u of stack) kidsOf.get(u.uid).push(uid);
      if (val(t, 'Summary') === '1') { wbs.push({ id: `S${uid}`, parent: parent ? `S${parent}` : '', name: val(t, 'Name') }); kidsOf.set(uid, []); stack.push({ uid, level, typed: val(t, 'Manual') === '1' ? val(t, 'Start') : '' }); continue; }
      const cid = usedCals.has(val(t, 'CalendarUID')) ? val(t, 'CalendarUID') : projCal; let k = cals.get(cid), calendar = cid;
      const dur = minutes(val(t, 'Duration')), rem = val(t, 'RemainingDuration'); let days = dur / (k.hours * 60);
      if (ELAPSED.has(+val(t, 'DurationFormat')) && dur) { eDur++; days = dur / 1440; calendar = '24h'; if (!cals.has('24h')) { const c = { id: '24h', name: '24 hours', hours_per_day: 24, week: C.weekOf(E.DAYS, [['00:00', '24:00']]), holidays: [], exceptions: [] }; calendars.push(c); cals.set('24h', new E.Calendar(c)); } k = cals.get('24h'); }
      let id = alias ? kids(t, 'ExtendedAttribute').filter((x) => val(x, 'FieldID') === alias).map((x) => val(x, 'Value'))[0] : ''; if (!id || usedIds.has(id)) id = uid; while (usedIds.has(id)) id += '*'; usedIds.add(id); idOf.set(uid, id);
      if (val(t, 'Manual') === '1') { manual++; typed.push(id); } const over = stack.findLast((u) => u.typed); if (over && val(t, 'Start') === over.typed) typed.push(id);
      const ms = val(t, 'Milestone') === '1' && !dur, hasPred = kids(t, 'PredecessorLink').length, a = { id, name: val(t, 'Name'), type: ms || !dur ? (hasPred ? 'finish_milestone' : 'start_milestone') : 'task', wbs: parent ? `S${parent}` : '', calendar, duration: round(days), trade: val(t, 'Contact') || '', percent: +val(t, 'PercentComplete') || 0 };
      const as = val(t, 'ActualStart'), af = val(t, 'ActualFinish');
      if (E.isDate(as)) a.actual_start = tidy(as, k, false); if (E.isDate(af) && a.percent === 100) a.actual_finish = tidy(af, k, true);
      if (!a.actual_start) a.percent = 0; else if (!a.actual_finish && rem && dur) a.remaining = round(minutes(rem) / (k.hours * 60));
      if (a.actual_start && !a.actual_finish && E.isDate(val(t, 'Resume'))) a.resume = tidy(val(t, 'Resume'), k, false);
      const ct = MSC[val(t, 'ConstraintType')], cd = val(t, 'ConstraintDate'); if (ct && (ct === 'ALAP' || E.isDate(cd))) a.constraint = { type: ct, date: ct === 'ALAP' ? '' : tidy(cd, k, /^(FN|FO|MF)/.test(ct)) };
      const h = days * k.hours, seen = new Map(); for (const u of uses.get(uid) || []) { const mat = u.r.kind === 'material', full = mat ? u.units : h * u.units, q = mat ? u.units : u.work || full, w = seen.get(u.r.id), n = { resource: u.r.id, units: round(u.units), ...(Math.abs(q - full) > 0.05 ? { qty: round(q) } : {}), ...(Math.abs(u.cost - q * (u.r.rate || 0)) > 0.05 ? { cost: round(u.cost, 2) } : {}), ...(u.spent ? { actual_cost: round(u.spent, 2) } : {}), ...(u.did && !mat ? { actual_qty: round(u.did) } : {}) }; if (w) { w.units = round(w.units + n.units); w.qty = round((w.qty == null ? h * (w.units - n.units) : w.qty) + q); w.cost = round((w.cost == null ? 0 : w.cost) + u.cost, 2); } else seen.set(u.r.id, n); }
      if (seen.size) a.assign = [...seen.values()]; const inUse = uses.get(uid) || [], fixed = round((+val(t, 'Cost') || 0) / 100 - inUse.reduce((n, u) => n + u.cost, 0), 2), paid = round((+val(t, 'ActualCost') || 0) / 100 - inUse.reduce((n, u) => n + u.spent, 0), 2); if (fixed > 0.05) a.cost = fixed; if (paid > 0.05) a.actual_cost = paid;
      for (const v of kids(t, 'ExtendedAttribute')) { const c = colBy.get(val(v, 'FieldID')), x = val(v, 'Value'); if (!c || !x) continue; if (c === place) { a.area = x; continue; } if ((c.type === 'number' || c.type === 'cost') && !+x) continue; if (c.type === 'date' && !E.isDate(x.slice(0, 16))) continue; (a.fields = a.fields || {})[c.id] = c.type === 'cost' ? round(+x / 100, 2) : c.type === 'number' ? +x : c.type === 'date' ? x.slice(0, 16) : x; }
 if (val(t, 'Notes')) a.notes = val(t, 'Notes');
      const bl = kids(t, 'Baseline').find((b) => (val(b, 'Number') || '0') === '0'); if (bl && E.isDate(val(bl, 'Start')) && E.isDate(val(bl, 'Finish'))) a.baseline = { start: val(bl, 'Start').slice(0, 10), finish: val(bl, 'Finish').slice(0, 10), duration: round(minutes(val(bl, 'Duration')) / (k.hours * 60)), ...(+val(bl, 'Cost') > 0 ? { cost: round(+val(bl, 'Cost') / 100, 2) } : {}) };
      if (!a.actual_finish && E.isDate(val(t, 'Start')) && E.isDate(val(t, 'Finish'))) source.set(id, { es: a.actual_start ? null : E.parse(val(t, 'Start')).min, ef: E.parse(val(t, 'Finish')).min, tf: val(t, 'TotalSlack') === '' ? null : +val(t, 'TotalSlack') / 10 });
      a.msp = { uid, ...(val(t, 'Priority') && val(t, 'Priority') !== '500' ? { priority: val(t, 'Priority') } : {}), ...(val(t, 'Type') ? { type: Math.min(2, +val(t, 'Type')) } : {}), ...(val(t, 'EffortDriven') === '1' ? { effort: 1 } : {}), ...(val(t, 'Manual') === '1' ? { manual: 1 } : {}), ...(E.isDate(val(t, 'Deadline')) ? { deadline: val(t, 'Deadline').slice(0, 16) } : {}), wbs: val(t, 'WBS') };
      activities.push(a);
    }
    // MS Project lets a summary row carry logic. It is moved to the work inside: what follows the group waits for all of it.
    const leaves = (uid) => (kidsOf.has(uid) ? kidsOf.get(uid).filter((u) => idOf.has(u)) : idOf.has(uid) ? [uid] : []), links = []; let grouped = 0;
    for (const [uid, t] of nodeOf) for (const l of kids(t, 'PredecessorLink')) {
      const from = val(l, 'PredecessorUID'), type = { 0: 'FF', 1: 'FS', 2: 'SF', 3: 'SS' }[val(l, 'Type') || '1'] || 'FS', fmt = +val(l, 'LagFormat') || 7, amount = +val(l, 'LinkLag') || 0; let first = null;
      if (kidsOf.has(uid) || kidsOf.has(from)) grouped++;
      for (const f of leaves(from)) for (const to of leaves(uid)) {
        const fa = activities.find((a) => a.id === idOf.get(f)), k = cals.get(fa.calendar); first = fa;
        const el = ELAPSED.has(fmt), lag = PERCENT.has(fmt) ? (amount / 100) * fa.duration : el ? amount / 10 / 1440 : amount / 10 / (k.hours * 60);
        links.push({ from: idOf.get(f), to: idOf.get(to), type, lag: round(lag), ...(el && lag ? { elapsed: true } : {}) });
      }
    }
    if (grouped) notes.push(`${plural(grouped, 'link')} on summary rows ${grouped === 1 ? 'was' : 'were'} moved to the activities inside them.`);
    if (inactive) notes.push(`${plural(inactive, 'inactive task')} left out.`);
    if (eDur) notes.push(`${plural(eDur, 'elapsed duration')} put on a 24-hour calendar.`);
    const filled = new Set(activities.flatMap((a) => Object.keys(a.fields || {}))), fields = columns.filter((c) => c !== place && filled.has(c.id)); if (uses.size) notes.push('Resources, units, rates and costs were kept. Work is not leveled until you ask for it.'); if (fields.length) notes.push(`${fields.length === 1 ? 'Custom field' : 'Custom fields'} kept: ${fields.slice(0, 8).map((c) => c.name).join(', ')}${fields.length > 8 ? ` and ${fields.length - 8} more` : ''}.`);
    const status = val(rootNode, 'StatusDate'); if (E.isDate(status)) notes.push('Unfinished work is scheduled from the status date onward. MS Project leaves late work in the past until told to move it.');
    else if (activities.some((a) => a.actual_start)) notes.push('There is progress but no status date, so the project start is used. Set the data date.');
    const project = C.clean({ format: 'openschedule', project: { id: '', name: title, start: s0.slice(0, 10), data_date: E.isDate(status) ? E.fromIndex(E.dayIndex(status.slice(0, 10)) + (+status.slice(11, 13) >= 12 ? 1 : 0)) : s0.slice(0, 10), default_calendar: projCal, critical_float: +val(rootNode, 'CriticalSlackLimit') || 0 }, calendars, wbs, resources, fields, activities, links, ...(activities.some((a) => a.baseline) ? { baseline_info: { name: 'MS Project baseline', date: '', finish: activities.map((a) => (a.baseline ? a.baseline.finish : '')).sort().pop() } } : {}) });
    if (typed.length) { const n = hold(project, new Set(typed), source); if (manual) notes.push(`${plural(manual, 'manually scheduled task')} will now follow the logic.${n ? ` ${plural(n, 'activity', 'activities')} would have moved earlier, so ${n === 1 ? 'it has' : 'they have'} a "Start no earlier than" date.` : ''}`); }
    return { project, notes, source, kind: 'Microsoft Project' };
  }

  /** Typed dates stay where they were: those the logic would pull earlier get a start-no-earlier-than date, from the front of the chain on, and no others. */
  function hold(p, typed, source) {
    const by = new Map(p.activities.map((a) => [a.id, a])), before = new Map(); for (const l of p.links) (before.get(l.to) || before.set(l.to, []).get(l.to)).push(l.from); let n = 0;
    for (let round = 0; round < 200; round++) {
      let r; try { r = E.schedule(p); } catch (e) { return n; } const early = new Set([...typed].filter((id) => { const a = by.get(id), s = source.get(id); return a && s && s.es != null && !a.actual_start && !a.constraint && r.acts.get(id).es < s.es - 1; })); if (!early.size) return n;
      const waits = (id) => { const q = [...(before.get(id) || [])], seen = new Set(q); while (q.length) { const x = q.pop(); if (early.has(x)) return true; for (const y of before.get(x) || []) if (!seen.has(y)) { seen.add(y); q.push(y); } } return false; };
      for (const id of early) if (!waits(id)) { const a = by.get(id); a.constraint = { type: 'SNET', date: E.iso(source.get(id).es) }; if (a.msp) a.msp.held = a.constraint.date; n++; }
    }
    return n;
  }

  const esc = (s) => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  /** A Microsoft Project XML file (open it with File > Open in Project). Returns { bytes, notes }. */
  function writeMsp(p) {
    const r = E.schedule(p), notes = [], s = p.project, el = (n, v) => (v === '' || v == null ? '' : `<${n}>${esc(v)}</${n}>`), T = (min) => E.iso(min) + ':00', pt = (min) => `PT${Math.floor(min / 60)}H${Math.round(min % 60)}M0S`;
    const calNo = new Map(p.calendars.map((c, i) => [c.id, i + 1])), back = { ...invert(MSC), SO: '2', FO: '3' }, dc = r.defaultCal;
    const wt = (l) => (l.length ? `<WorkingTimes>${l.slice(0, 5).map(([a, b]) => `<WorkingTime><FromTime>${a}:00</FromTime><ToTime>${b === '24:00' ? '00:00' : b}:00</ToTime></WorkingTime>`).join('')}</WorkingTimes>` : '');
    const cal = (c) => { const ex = new Map(); for (const h of c.holidays) ex.set(h.date, { hours: [], name: h.name }); for (const x of c.exceptions) ex.set(x.date, x);
      return `<Calendar><UID>${calNo.get(c.id)}</UID>${el('Name', c.name)}<IsBaseCalendar>1</IsBaseCalendar><BaseCalendarUID>-1</BaseCalendarUID><WeekDays>${E.DAYS.map((d, i) => `<WeekDay><DayType>${i + 1}</DayType><DayWorking>${c.week[d].length ? 1 : 0}</DayWorking>${wt(c.week[d])}</WeekDay>`).join('')}</WeekDays>${ex.size ? `<Exceptions>${[...ex].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([d, x]) => `<Exception><EnteredByOccurrences>0</EnteredByOccurrences><TimePeriod><FromDate>${d}T00:00:00</FromDate><ToDate>${d}T23:59:00</ToDate></TimePeriod><Occurrences>1</Occurrences>${el('Name', x.name || 'Non-work day')}<Type>1</Type><DayWorking>${x.hours.length ? 1 : 0}</DayWorking>${wt(x.hours)}</Exception>`).join('')}</Exceptions>` : ''}</Calendar>`; };
    const uid = new Map(), w_no = new Map(), out = [], kidsW = new Map(), byW = new Map(); let n = 0, softened = 0, second = 0, held = 0; const every = [...(p.activities.some((a) => a.area) ? [{ name: 'Location', of: (a) => a.area }] : []), ...p.codes.filter((c) => !c.as).map((c) => { const by = new Map(c.values.map((v) => [v.id, v.name])); return { name: c.name, of: (a) => a.codes && by.get(a.codes[c.id]) }; }), ...p.fields.map((f) => ({ name: f.name, col: Mpp.COLUMNS.get(f.id), was: f.id, of: (a) => (a.fields && a.fields[f.id] != null ? (f.type === 'date' ? String(a.fields[f.id]).replace('T', ' ') : String(a.fields[f.id])) : '') }))].filter((c) => p.activities.some((a) => c.of(a)));
    const had = p.activities.map((a) => a.msp && a.msp.uid), fromMsp = had.some(Boolean), nos = new Set(), free = (want) => { let k = want; if (!k || nos.has(k)) { k = nextNo; while (nos.has(k)) k++; nextNo = k + 1; } nos.add(k); return k; }; let nextNo = 1; for (const w of p.wbs) { const m = fromMsp && /^S(\d{1,9})$/.exec(w.id); if (m && +m[1] && !had.includes(+m[1])) { nos.add(+m[1]); w_no.set(w.id, +m[1]); } } nextNo = Math.max(0, ...had.filter(Boolean), ...nos) + 1; if (!fromMsp) nextNo = 1;
    p.activities.forEach((a) => uid.set(a.id, free(a.msp && a.msp.uid)));
    const plainIds = fromMsp && p.activities.every((a) => a.id === String(uid.get(a.id))), taken = new Set(every.filter((c) => c.col).map((c) => c.was)), room = [ID_FIELD, ...TEXT].filter((id) => !taken.has(id)), idField = plainIds ? '' : room.shift() || '', own = [], lost = []; for (const c of every) { const id = c.col ? c.was : room.shift(); if (id) own.push({ ...c, id, kind: c.col ? c.col.kind : 's' }); else lost.push(c.name); } if (lost.length) notes.push(`MS Project has no text columns left, so these were left out: ${lost.join(', ')}.`); const put = (c, v) => (c.kind === 'c' ? Math.round(+v * 100) : c.kind === 'd' ? String(v).replace(' ', 'T').slice(0, 16) + (String(v).length > 10 ? ':00' : 'T08:00:00') : v);
    for (const w of p.wbs) (kidsW.get(w.parent || '') || kidsW.set(w.parent || '', []).get(w.parent || '')).push(w); for (const a of p.activities) (byW.get(a.wbs || '') || byW.set(a.wbs || '', []).get(a.wbs || '')).push(a);
    const clock = fromMsp && s.default_calendar !== '24h' && p.calendars.some((c) => c.id === '24h'); // Project's elapsed days, which readMsp puts on a 24-hour calendar
    const into = new Map(); for (const l of r.links) (into.get(l.to) || into.set(l.to, []).get(l.to)).push(l);
    const total = (id) => (byW.get(id) || []).length + (kidsW.get(id) || []).reduce((t, w) => t + total(w.id), 0);
    const task = (a, num_) => {
      const x = r.acts.get(a.id), k = x.cal, ms = E.isMilestone(a), m = a.msp || {}, typed = m.manual && m.held && a.constraint && a.constraint.type === 'SNET' && a.constraint.date === m.held, hold = a.level && !x.started && !x.done && !a.constraint, c = typed ? null : hold ? { type: 'SNET', date: a.level } : a.constraint && back[a.constraint.type] ? a.constraint : null, spentHere = R.spent(a), total = R.budget(p, a); if (hold) held++; const dur = x.spans ? k.W(x.ef) - k.W(x.es) : k.minutes(a.duration);
      const round_ = clock && a.calendar === '24h', put_ = typed ? E.parse(m.held) : null, typedAt = put_ && !put_.dateOnly && !x.started && k.nextStart(put_.min) === x.es ? put_.min : x.es; // a typed start outside working hours stays where it was typed
      if (c && (c.type === 'SO' || c.type === 'FO')) softened++; if (a.constraint2) second++;
      const cd = c && c.date ? (() => { const q = E.parse(c.date), sp = k.spansOn(Math.floor(q.min / 1440)), end = /^(FN|FO|MF)/.test(c.type); return T(q.dateOnly ? q.min + (sp.length ? (end ? sp[sp.length - 1][1] : sp[0][0]) : 480) : q.min); })() : '';
      return `<Task><UID>${uid.get(a.id)}</UID><ID>${++n}</ID>${el('Name', a.name)}<Active>1</Active><Manual>${m.manual ? 1 : 0}</Manual><Type>${m.type == null ? 1 : m.type}</Type>${el('Contact', a.trade)}${m.wbs && fromMsp ? el('WBS', m.wbs) : ''}<OutlineNumber>${num_}</OutlineNumber><OutlineLevel>${num_.split('.').length}</OutlineLevel>${m.priority == null ? '' : `<Priority>${m.priority}</Priority>`}<Start>${T(typedAt)}</Start><Finish>${T(x.ef)}</Finish><Duration>${pt(dur)}</Duration>${m.manual ? `<ManualStart>${T(typedAt)}</ManualStart><ManualFinish>${T(x.ef)}</ManualFinish><ManualDuration>${pt(dur)}</ManualDuration>` : ''}<DurationFormat>${round_ ? 8 : 7}</DurationFormat>${x.started && !x.done ? `<Resume>${T(x.rs)}</Resume>` : ''}<EffortDriven>${m.effort ? 1 : 0}</EffortDriven><Milestone>${ms ? 1 : 0}</Milestone><Summary>0</Summary><Critical>${x.critical ? 1 : 0}</Critical>${x.tfMin != null && !x.done ? `<TotalSlack>${x.tfMin * 10}</TotalSlack>` : ''}${total ? `<FixedCost>${Math.round((a.cost || 0) * 100)}</FixedCost>` : ''}<PercentComplete>${x.done ? 100 : Math.round(a.duration ? (1 - x.dur / k.minutes(a.duration)) * 100 : 0) || 0}</PercentComplete>${total ? `<Cost>${Math.round(total * 100)}</Cost>` : ''}${x.started ? `<ActualStart>${T(x.es)}</ActualStart>` : ''}${x.done ? `<ActualFinish>${T(x.ef)}</ActualFinish>` : ''}${spentHere ? `<ActualCost>${Math.round(spentHere * 100)}</ActualCost>` : ''}<RemainingDuration>${pt(x.done ? 0 : x.spans ? dur : x.dur)}</RemainingDuration><ConstraintType>${c ? back[c.type] : 0}</ConstraintType><CalendarUID>${a.calendar && a.calendar !== s.default_calendar && !round_ ? calNo.get(a.calendar) : -1}</CalendarUID>${el('ConstraintDate', cd)}${a.id === last ? `<Deadline>${s.must_finish.slice(0, 10)}T17:00:00</Deadline>` : m.deadline ? `<Deadline>${m.deadline.length > 10 ? m.deadline + ':00' : m.deadline + 'T17:00:00'}</Deadline>` : ''}${el('Notes', a.notes)}${(into.get(a.id) || []).map((l) => `<PredecessorLink><PredecessorUID>${uid.get(l.from)}</PredecessorUID><Type>${{ FF: 0, FS: 1, SF: 2, SS: 3 }[l.type]}</Type><CrossProject>0</CrossProject><LinkLag>${Math.round(l.lagMin * 10)}</LinkLag><LagFormat>${l.elapsed ? 8 : 7}</LagFormat></PredecessorLink>`).join('')}${idField ? `<ExtendedAttribute><FieldID>${idField}</FieldID>${el('Value', a.id)}</ExtendedAttribute>` : ''}${own.map((c) => { const v = c.of(a); return v ? `<ExtendedAttribute><FieldID>${c.id}</FieldID>${el('Value', put(c, v))}</ExtendedAttribute>` : ''; }).join('')}${a.baseline ? `<Baseline><Number>0</Number><Start>${a.baseline.start}T08:00:00</Start><Finish>${a.baseline.finish}T17:00:00</Finish><Duration>${pt(k.minutes(a.baseline.duration))}</Duration><DurationFormat>7</DurationFormat>${a.baseline.cost ? `<Cost>${Math.round(a.baseline.cost * 100)}</Cost>` : ''}</Baseline>` : ''}</Task>`;
    };
    // the contract finish goes on the last activity to finish, as a Project deadline: it shows a warning, and moves nothing
    const last = s.must_finish ? p.activities.filter((a) => !E.spansOthers(a)).reduce((m, a) => { const f = r.acts.get(a.id).ef; return !m || f > r.acts.get(m).ef || (f === r.acts.get(m).ef && E.isMilestone(a)) ? a.id : m; }, '') : '';
    const crewNo = new Map(), crewHad = new Set(p.resources.map((x) => x.msp && +x.msp.uid).filter(Boolean)); { let k = 1; const used = new Set(); for (const x of p.resources) { let no = x.msp && +x.msp.uid; if (!no || used.has(no)) { while (crewHad.has(k) || used.has(k)) k++; no = k; } used.add(no); crewNo.set(x.id, no); } } const kindOf = new Map(p.resources.map((x) => [x.id, x.kind])), jobs = p.activities.flatMap((a) => (a.assign || []).map((k) => ({ a, k, q: R.qty(p, a, k), c: R.price(p, a, k), mat: kindOf.get(k.resource) === 'material' })));
    let sums = Math.max(100000, nextNo);
    const spot = new Map(p.activities.map((a, i) => [a, i])), first = (id) => Math.min(Infinity, ...(byW.get(id) || []).map((a) => spot.get(a)), ...(kidsW.get(id) || []).map((w) => first(w.id))); // a file that came from Project keeps its row order
    const walk = (id, prefix) => { let i = 0; const at = () => (prefix ? `${prefix}.${++i}` : String(++i)), list = [...(byW.get(id) || []).map((a) => ({ a, at: spot.get(a) })), ...(kidsW.get(id) || []).filter((w) => total(w.id)).map((w) => ({ w, at: fromMsp ? first(w.id) : 0 }))]; if (fromMsp) list.sort((x, y) => x.at - y.at); for (const { a, w } of list) { const o = at(); if (a) { out.push(task(a, o)); continue; } out.push(`<Task><UID>${w_no.get(w.id) || ++sums}</UID><ID>${++n}</ID>${el('Name', w.name)}<Active>1</Active><Manual>0</Manual><OutlineNumber>${o}</OutlineNumber><OutlineLevel>${o.split('.').length}</OutlineLevel><Summary>1</Summary></Task>`); walk(w.id, o); } };
    walk('', '');
    if (p.calendars.some((c) => c.hours_per_day !== dc.hours)) notes.push(`MS Project shows every task in ${dc.hours}-hour days, so durations on other calendars will read differently. The dates are the same.`);
    if (s.lag_calendar !== 'successor' && r.links.some((l) => l.lagMin && !l.elapsed && l.cal !== r.acts.get(l.to).cal)) notes.push('MS Project counts lag on the successor\'s calendar, so a few dates may move where linked activities use different calendars.');
    if (softened) notes.push('"Start on" and "Finish on" became MS Project\'s "Must" constraints, which are stricter.'); if (second) notes.push(`${plural(second, 'second constraint')} left out: MS Project allows one per task.`);
    if (last) notes.push(`The contract finish is a deadline on ${last}.`); if (held) notes.push(`${plural(held, 'activity', 'activities')} held back by leveling ${held === 1 ? 'has' : 'have'} a "Start no earlier than" date in the file, so the dates match.`); if (own.some((c) => !c.col)) notes.push('Activity codes and custom fields are text columns in Project, under their own names.');
    if (fromMsp) notes.push('In Project, use File > Open to open this file. To get an .mpp, use File > Save As there. Only Project can write one.');
    const x = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Project xmlns="http://schemas.microsoft.com/project"><SaveVersion>14</SaveVersion>${el('Name', s.name + '.xml')}${el('Title', s.name)}<ScheduleFromStart>1</ScheduleFromStart><StartDate>${T(dc.nextStart(E.parse(s.start || s.data_date).min))}</StartDate><FinishDate>${T(p.activities.length ? r.finish : r.dataDate)}</FinishDate><CriticalSlackLimit>${Math.max(0, Math.round(s.critical_float))}</CriticalSlackLimit><CalendarUID>${calNo.get(s.default_calendar)}</CalendarUID><DefaultStartTime>08:00:00</DefaultStartTime><DefaultFinishTime>17:00:00</DefaultFinishTime><MinutesPerDay>${dc.hours * 60}</MinutesPerDay><MinutesPerWeek>${dc.hours * 300}</MinutesPerWeek><DaysPerMonth>20</DaysPerMonth><StatusDate>${T(r.dataDate)}</StatusDate><NewTasksAreManual>0</NewTasksAreManual><ExtendedAttributes>${idField ? `<ExtendedAttribute><FieldID>${idField}</FieldID><FieldName>${Mpp.COLUMNS.get(idField).name}</FieldName><Alias>Activity ID</Alias></ExtendedAttribute>` : ''}${own.map((c) => { const f = Mpp.COLUMNS.get(c.id).name; return `<ExtendedAttribute><FieldID>${c.id}</FieldID><FieldName>${f}</FieldName>${c.name === f ? '' : el('Alias', c.name)}</ExtendedAttribute>`; }).join('')}</ExtendedAttributes><Calendars>${p.calendars.filter((c) => !(clock && c.id === '24h')).map(cal).join('')}</Calendars><Tasks>${out.join('\n')}</Tasks>${p.resources.length ? `<Resources>${p.resources.map((x) => `<Resource><UID>${crewNo.get(x.id)}</UID><ID>${crewNo.get(x.id)}</ID>${el('Name', x.name)}<Type>${x.kind === 'material' ? 0 : 1}</Type>${x.kind === 'material' || x.msp ? el('MaterialLabel', x.unit) : ''}${x.msp ? el('Initials', x.msp.initials) + el('Code', x.msp.code) + el('Group', x.msp.group) + el('EmailAddress', x.msp.email) + (x.msp.cost ? '<IsCostResource>1</IsCostResource>' : '') : ''}${x.limit != null && x.kind !== 'material' ? `<MaxUnits>${x.limit}</MaxUnits>` : ''}${x.rate ? `<StandardRate>${x.rate}</StandardRate>${x.kind === 'material' ? '' : '<StandardRateFormat>2</StandardRateFormat>'}` : ''}</Resource>`).join('')}</Resources><Assignments>${jobs.map(({ a, k, q, c, mat }, i) => `<Assignment><UID>${i + 1}</UID><TaskUID>${uid.get(a.id)}</TaskUID><ResourceUID>${crewNo.get(k.resource)}</ResourceUID>${k.actual_cost ? `<ActualCost>${Math.round(k.actual_cost * 100)}</ActualCost>` : ''}${k.actual_qty && !mat ? `<ActualWork>${pt(k.actual_qty * 60)}</ActualWork>` : ''}<Cost>${Math.round(c * 100)}</Cost><Units>${mat ? q : k.units}</Units><Work>${pt(mat ? 0 : q * 60)}</Work></Assignment>`).join('')}</Assignments>` : ''}</Project>\n`;
    return { bytes: new TextEncoder().encode(x), notes };
  }

  /* ═══ Excel and CSV ═══ */
  function parseCsv(s) {
    const head = s.slice(0, 2000), sep = [',', ';', '\t'].map((c) => [c, head.split(c).length]).sort((a, b) => b[1] - a[1])[0][0], out = []; let row = [], cell = '', q = false;
    for (let i = 0; i < s.length; i++) { const c = s[i]; if (q) { if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; } else if (c === '"' && !cell) q = true; else if (c === sep) { row.push(cell); cell = ''; } else if (c === '\n') { row.push(cell.replace(/\r$/, '')); out.push(row); row = []; cell = ''; } else cell += c; }
    if (cell || row.length) { row.push(cell); out.push(row); } return out;
  }
  const { anyDate, heading, key } = T;
  const UNITS = [[/^e?(w|sem|wo|周|週|주|нед)/i, 5], [/^e?(h|std|ч|小时|時間|시간)/i, 1 / 8], [/^e?mi/i, 1 / 480], [/^e?(mo|mes|mê|mois|个月|ヶ月|개월)/i, 20]];
  /** A length as written ("10d", "2 wks", "80 h", "7,5 jours") -> working days, or null. */
  function days(v, unit) { const m = /^\s*(\d+(?:[.,]\d+)?)\s*([^\d\s?.]*)\.?\s*\??\s*$/.exec(String(v == null ? '' : v)); if (!m) return null; const n = +m[1].replace(',', '.'), w = m[2] || unit || 'd', u = UNITS.find(([re]) => re.test(w)); return u ? n * u[1] : /^\W/.test(w) && !/^[\p{L}]/u.test(w) ? null : n; }
  /** Rows of a sheet, or of a table in a PDF, as a schedule. `o`: { what (sheet or PDF, for the notes), links: rows of a sheet that lists the links }. */
  function readRows(rows, name, o = {}) {
    const notes = [], q = T.prepare(rows);
    if (!q) throw new ScheduleError('No schedule was found in that sheet. It needs a heading row with an activity name, and a duration or dates.');
    if (!q.rows.length) throw new ScheduleError('There are no activities under the headings.');
    const map = Object.fromEntries(Object.entries(q.fields).filter(([k]) => q.has[k] || ['id', 'name', 'wbs', 'start', 'finish', 'percent'].includes(k))), body = q.rows;
    const cell = (r, k) => (map[k] === undefined ? '' : r[map[k]] == null ? '' : r[map[k]]), order = T.dayOrder(['', 'actual_', 'baseline_'].flatMap((k) => body.map((r) => [cell(r, k + 'start'), cell(r, k + 'finish'), k ? '' : cell(r, 'duration')]))), dayFirst = order.dayFirst;
    if (!order.sure) notes.push('Dates like 3/4/2026 were read as month/day. If yours are day/month, change them to 4-Mar-2026 and import again.');
    const D = (r, k) => anyDate(cell(r, k), dayFirst);
    const starts = body.map((r) => D(r, 'actual_start') || D(r, 'start')).filter(Boolean).map((x) => x.date).sort(), p = C.blank({ name: name || 'Imported schedule', start: starts[0] }); if (!starts.length) notes.push(`There are no start dates, so the schedule starts today (${p.project.start}).`);
    // the working week is not written down, but the dates give it away: the one on which most durations fit start to finish
    const cals = p.calendars.map((c) => new E.Calendar(c)), span = (c, a, b) => c.countDays(E.dayIndex(a), E.dayIndex(b) + 1), timed = body.map((r) => { const s = D(r, 'start') || D(r, 'actual_start'), f = D(r, 'finish') || D(r, 'actual_finish'); return s && f && f.date >= s.date ? [s.date, f.date, q.has.duration ? days(cell(r, 'duration'), q.unit) : null] : null; }).filter(Boolean), known = timed.filter((x) => x[2] > 0), fit = (c) => known.filter((x) => Math.abs(span(c, x[0], x[1]) - x[2]) < 0.51).length, off = (d) => [0, 6].includes(E.weekday(E.dayIndex(d))); let use = 0;
    if (known.length > 2) { const bare = p.calendars.slice(0, 2).map((c) => new E.Calendar({ ...c, holidays: [] })), all = [...cals.map(fit), ...bare.map(fit)], top = all.indexOf(Math.max(...all)); if (top > 2 && all[top] > all[top - 3]) { for (const i of [0, 1]) { p.calendars[i].holidays = []; cals[i] = bare[i]; } notes.push('The dates run through public holidays, so none are set on the calendars. Add your own in Project settings.'); } use = top > 2 ? top - 3 : top; if (use && !(all[top] > Math.max(all[0], all[3]) * 1.2 + 1 && all[top] >= known.length * 0.5)) use = 0; }
    else if (timed.length > 3) { const n = timed.filter((x) => off(x[0]) || off(x[1])).length; if (n > timed.length * 0.15) use = timed.some((x) => [x[0], x[1]].some((d) => E.weekday(E.dayIndex(d)) === 0)) ? 2 : 1; }
    if (use) { p.project.default_calendar = p.calendars[use].id; notes.push(`The dates fit a ${use === 2 ? '7' : '6'}-day week, so that is the project calendar.`); }
    const cal = cals[use], linked = (q.has.predecessors && body.some((r) => String(cell(r, 'predecessors')).trim())) || (q.has.successors && body.some((r) => String(cell(r, 'successors')).trim())) || !!(o.links && o.links.length), whole = body.some((r) => typeof cell(r, 'percent') === 'number' && cell(r, 'percent') > 1), seen = new Set(), raw = [], source = new Map(); let guessed = 0, badDur = 0, actuals = false, latest = '', longer = 0, future = 0, seven = 0, ahead = 0; const today = C.today();
    body.forEach((r, i) => {
      let id = C.text(cell(r, 'id'), 40).replace(/\.0$/, '') || `A${1000 + i * 10}`; while (seen.has(id.toLowerCase())) id += '*'; seen.add(id.toLowerCase());
      const s = D(r, 'start'), f = D(r, 'finish'), as0 = D(r, 'actual_start'), s1 = s || as0, f1 = f || D(r, 'actual_finish'); let dur = days(cell(r, 'duration'), q.unit), own = '';
      if (dur == null) { if (s1 && f1 && f1.date >= s1.date) { dur = /milestone/.test(key(cell(r, 'type'))) ? 0 : Math.max(1, span(cal, s1.date, f1.date)); guessed++; } else if ((s1 || f1) && !(s1 && f1) && (q.has.duration || o.what === 'PDF') && !as0) dur = 0; else { dur = 1; badDur++; } }
      else if (use !== 2 && dur > 1 && s1 && f1 && f1.date >= s1.date && Math.abs(span(cal, s1.date, f1.date) - dur) >= 1 && span(cals[2], s1.date, f1.date) === dur) { own = p.calendars[2].id; seven++; }
      // with no links, the dates are all there is: they win over a duration that does not fit them, and weekend work keeps its weekend
      else if (!linked && s1 && f1 && f1.date >= s1.date && dur > 0) { const n = span(cal, s1.date, f1.date); if (Math.abs(n - dur) >= 1) { dur = Math.max(1, n); longer++; } }
      if (!own && !linked && use !== 2 && dur > 0 && s1 && f1 && f1.date >= s1.date && (!cal.works(E.dayIndex(s1.date)) || !cal.works(E.dayIndex(f1.date)))) { own = p.calendars[2].id; dur = span(cals[2], s1.date, f1.date); }
      const t = key(cell(r, 'type')), loe = /levelofeffort|^loe$/.test(t); if (/milestone/.test(t)) dur = 0; let as = D(r, 'actual_start') || (s && s.actual ? s : null), af = D(r, 'actual_finish') || (f && f.actual ? f : null);
      if (as && as.date > today) { as = null; ahead++; } if (af && af.date > today) af = null; // nothing can have happened yet: a plan typed in the wrong column
      const type = loe ? 'loe' : /startmilestone/.test(t) || (dur === 0 && ((s && !f) || (!s && !f && !/finish/.test(t) && !String(cell(r, 'predecessors')).trim()))) ? 'start_milestone' : dur === 0 || /milestone/.test(t) ? 'finish_milestone' : 'task';
      const a = { id, name: cell(r, 'name'), type, wbs: cell(r, 'wbs'), duration: dur, trade: cell(r, 'trade'), area: cell(r, 'area'), csi: cell(r, 'csi'), notes: cell(r, 'notes'), cost: +String(cell(r, 'cost')).replace(/[$,£€\s]/g, '') || 0, percent: 0, _preds: String(cell(r, 'predecessors')), _succs: String(cell(r, 'successors')), _start: s1 && s1.date, ...(own ? { calendar: own } : {}) }; if (type === 'finish_milestone' && f && !s) a._start = f.date;
      const pc = String(cell(r, 'percent')).replace('%', '').trim(); let pct = pc === '' ? 0 : +pc.replace(',', '.') || 0; if (!whole && typeof cell(r, 'percent') === 'number' && pct <= 1 && pct > 0) pct *= 100;
      if (af) { a.actual_finish = af.date; a.actual_start = (as || s || af).date; a.percent = 100; } else if (as || (pct > 0 && s && s.date <= today)) { a.actual_start = (as || s).date; if (a.actual_start > today) a.actual_start = today; a.percent = Math.max(0, Math.min(99, pct || 0)); if (pct >= 100 && f && f.date <= today) { a.actual_finish = f.date; a.percent = 100; } else if (pct >= 100) { let d = E.dayIndex(a.actual_start), n = Math.ceil(dur); while (!cal.works(d) || --n > 0) d++; const end = E.fromIndex(d); a.actual_finish = end < today ? end : today; a.percent = 100; } }
      if (map.remaining !== undefined && a.actual_start && !a.actual_finish && cell(r, 'remaining') !== '') { const rd = parseFloat(cell(r, 'remaining')); if (rd >= 0) a.remaining = rd; }
      if (a.actual_start) { actuals = true; for (const d of [a.actual_start, a.actual_finish]) if (d && d > latest) latest = d; }
      const bs = D(r, 'baseline_start'), bf = D(r, 'baseline_finish'); if (bs && bf) a.baseline = { start: bs.date, finish: bf.date, duration: dur };
      if (pct > 0 && !a.actual_start) future++; if (type !== 'loe' && !a.actual_finish && (s || f) && !(a.actual_start && !f)) source.set(id, { es: a.actual_start || !s ? null : E.dayIndex(s.date) * E.DAY, ef: f ? E.dayIndex(f.date) * E.DAY : null }); raw.push(a);
    });
    if (actuals) for (const [id, x] of source) if (raw.find((a) => a.id === id).actual_start || (x.es != null && x.es <= E.dayIndex(latest) * E.DAY)) source.delete(id); // moved by the progress, so there is nothing to compare
    for (const a of raw) if (a.wbs) { let parent = '', path = ''; for (const part of String(a.wbs).split(/\s+>\s+/).slice(0, 20)) { path += '\u0001' + part; let w = p.wbs.find((x) => x._p === path); if (!w) { w = { id: `W${p.wbs.length + 1}`, parent, name: part, _p: path }; p.wbs.push(w); } parent = w.id; } a.wbs = parent; }
    const ids = raw.map((a) => a.id), bad = [], tame = (t) => t.replace(/^(\s*\S+?)\s*[:(]\s*(FS|SS|FF|SF)\s*\)?\s*(\d)/i, '$1$2+$3').replace(/^(\s*\S+?)\s*\((FS|SS|FF|SF)([^)]*)\)/i, '$1$2$3');
    for (const a of raw) for (const part of a._preds.split(/[,;\n]+/)) { if (!part.trim()) continue; try { for (const l of C.parsePreds(tame(part), ids)) p.links.push({ ...l, to: a.id }); } catch (e) { bad.push(`${a.id}: ${part.trim()}`); } }
    const pair = new Set(p.links.map((l) => `${l.from}|${l.to}`.toLowerCase())), join = (l) => { const k = `${l.from}|${l.to}`.toLowerCase(); if (!pair.has(k) && l.from !== l.to) { pair.add(k); p.links.push(l); } };
    for (const a of raw) for (const part of a._succs.split(/[,;\n]+/)) { if (!part.trim()) continue; try { for (const l of C.parsePreds(tame(part), ids)) join({ ...l, from: a.id, to: l.from }); } catch (e) { bad.push(`${a.id}: ${part.trim()}`); } }
    if (o.links && !p.links.length) { const real = new Map(ids.map((i) => [i.toLowerCase(), i])); for (const l of o.links) { const from = real.get(l.from.toLowerCase()), to = real.get(l.to.toLowerCase()); if (from && to) join({ ...l, from, to }); } if (p.links.length) notes.push(`${plural(p.links.length, 'link')} came from the sheet that lists them.`); }
    if (bad.length) notes.push(`${plural(bad.length, 'predecessor')} could not be read: ${bad.slice(0, 5).join('; ')}${bad.length > 5 ? ' and more' : ''}.`);
    if (!p.links.length) { for (const a of raw) if (a._start && !a.actual_start) a.constraint = { type: 'SNET', date: a._start }; notes.push(raw.some((a) => a._start) ? `There are no predecessors in this ${o.what || 'sheet'}, so it is a list of dates, not yet a schedule. Each activity was held to its start date; add logic to get a critical path.` : `There are no predecessors or dates in this ${o.what || 'sheet'}, so every activity starts on day one. Add links to get a schedule.`); }
    if (q.bars) notes.push(`${plural(q.bars, 'activity', 'activities')} got ${q.bars === 1 ? 'its' : 'their'} dates from the bars drawn in the cells.`); if (q.summaries) notes.push(`${plural(q.summaries, 'summary row')} became ${q.summaries === 1 ? 'a group' : 'groups'}; ${q.summaries === 1 ? 'its' : 'their'} dates come from the work inside.`);
    if (seven) notes.push(`${plural(seven, 'activity', 'activities')} ${seven === 1 ? 'runs' : 'run'} on calendar days, from the dates and durations.`); if (ahead) notes.push(`${plural(ahead, 'actual date')} after today ${ahead === 1 ? 'was' : 'were'} read as planned.`); if (q.undated) notes.push(`${plural(q.undated, 'row')} had no dates in the file, so only the rows with dates were kept.`); if (q.cutoff) notes.push(`${plural(q.cutoff, 'finish date')} ${q.cutoff === 1 ? 'was' : 'were'} cut off in the file. ${q.cutoff === 1 ? 'That activity' : 'Those activities'} got 1 day.`);
    if (longer) notes.push(`${plural(longer, 'duration')} did not fit the start and finish dates. The dates were kept.`); if (q.skipped) notes.push(`${plural(q.skipped, 'row')} with dates but no name ${q.skipped === 1 ? 'was' : 'were'} left out.`); if (future) notes.push(`${plural(future, 'activity', 'activities')} had progress but a start date after today, so the progress was left out.`);
    if (guessed) notes.push(`${plural(guessed, 'duration')} worked out from start and finish dates on a ${use === 2 ? 7 : use === 1 ? 6 : 5}-day week.`); if (badDur) notes.push(`${plural(badDur, 'activity', 'activities')} had no readable duration and got 1 day.`);
    p.activities = raw.map(({ _preds, _succs, _start, ...a }) => a);
    if (actuals) { p.project.data_date = E.fromIndex(E.dayIndex(latest) + 1); notes.push(`The data date was set to ${p.project.data_date}, the day after the last actual date. Change it if that is wrong.`); }
    if (raw.some((a) => a.baseline)) p.baseline_info = { name: 'Imported baseline', date: '', finish: raw.map((a) => (a.baseline ? a.baseline.finish : '')).sort().pop() };
    let project = C.clean(p); try { E.schedule(project); } catch (e) { if (e.name !== 'ScheduleError' || !project.links.length) throw e; const kept = []; for (const l of project.links) { project.links = [...kept, l]; try { E.schedule(project); kept.push(l); } catch (x) { if (project.links.length > 3000) throw e; } } const lost = p.links.length - kept.length; project.links = kept; E.schedule(project); notes.push(`${plural(lost, 'link')} made a loop and ${lost === 1 ? 'was' : 'were'} left out.`); }
    return { project, notes, source, kind: 'spreadsheet' };
  }

  const COLUMNS = [['Activity ID', 'id'], ['Activity Name', 'name'], ['WBS', 'wbs'], ['Type', 'type'], ['Original Duration', 'duration'], ['Remaining Duration', 'remaining'], ['Percent Complete', 'percent'], ['Start', 'start'], ['Finish', 'finish'], ['Predecessors', 'predecessors'], ['Total Float', 'total_float'], ['Free Float', 'free_float'], ['Critical', 'critical'], ['Responsible', 'trade'], ['Area', 'area'], ['Actual Start', 'actual_start'], ['Actual Finish', 'actual_finish'], ['Baseline Start', 'baseline_start'], ['Baseline Finish', 'baseline_finish'], ['Days Late', 'slip']];
  const cellOf = (v) => (v == null ? '' : v === true ? 'Yes' : v === false ? '' : v);
  const grid = (p) => [COLUMNS.map((c) => c[0]), ...C.rows(p).map((r) => COLUMNS.map((c) => cellOf(c[1] === 'percent' ? `${r.percent}%` : /^actual/.test(c[1]) ? String(r[c[1]]).slice(0, 10) : r[c[1]])))];
  /** The workbook: activities (the sheet other programs read), a summary, a bar chart in cells, the look-ahead and the links.
   *  `tr` translates headings on the sheets meant for people; the activity and link sheets keep English headings so they open anywhere. */
  function writeXlsx(p, more, opts = {}) {
    const brand = opts.brand || {}, footer = [brand.name, brand.contact, brand.footer, brand.plain ? '' : 'OpenSchedule by Constructelligence'].filter(Boolean).join('   '); const tr = opts.tr || ((x) => x), r = E.schedule(p), rows = C.rows(p, r), sm = A().summary(p, r), day = (v) => String(v || '').slice(0, 10), D = (v, s) => ({ v: day(v), s: s || 'date' }), LOOKS = { duration: 'num', remaining: 'num', total_float: 'num', free_float: 'num', slip: 'num' };
    const acts = { name: 'Activities', filter: true, freeze: 2, rows: [COLUMNS.map((c) => c[0]), ...rows.map((x) => COLUMNS.map(([, k]) => { const v = x[k]; if (/start$|finish$/.test(k)) return D(v); if (k === 'percent') return { v: x.percent / 100, s: 'pct' }; if ((k === 'total_float' && v < 0) || (k === 'slip' && v > 0)) return { v, s: 'badnum' }; return LOOKS[k] ? { v, s: LOOKS[k] } : cellOf(v); }))], widths: [11, 44, 26, 15, 10, 10, 10, 13, 13, 24, 8, 8, 8, 20, 14, 13, 13, 13, 13, 8] };
    const late = (n) => (n > 0 ? { v: tr(`${n} ${n === 1 ? 'day' : 'days'} late`), s: 'bad' } : { v: tr(n < 0 ? `${-n} ${n === -1 ? 'day' : 'days'} early` : 'on time'), s: 'good' }), path = rows.filter((x) => x.longest_path && x.status !== 'complete').sort((a, b) => (a.start < b.start ? -1 : 1));
    const facts = [[tr('Finish'), D(sm.finish, 'factdate')], ...(sm.contract_finish ? [[tr('Contract finish'), D(sm.contract_finish, 'factdate'), late(sm.days_late)]] : []), ...(sm.baseline_finish ? [[tr('Baseline'), D(sm.baseline_finish, 'factdate'), late(sm.slip_from_baseline)]] : []), [tr('Data date'), D(sm.data_date, 'factdate')], [tr('Complete'), { v: sm.percent_complete / 100, s: 'factpct' }], [tr('Activities'), { v: sm.activities, s: 'fact' }], [tr('Critical'), { v: sm.critical, s: 'fact' }]].map(([k, ...v]) => [{ v: k, s: 'muted' }, ...v]);
    const summary = { name: tr('Summary'), head: 0, grid: false, ...(brand.logo ? { picture: { ...brand.logo, col: 0 }, heights: [52] } : {}), rows: [...(brand.logo ? [[]] : []), [{ v: p.project.name, s: 'title' }], [{ v: [brand.name, opts.watermark && opts.watermark !== 'logo' ? tr(opts.watermark) : ''].filter(Boolean).join('   '), s: 'muted' }], ...facts, [], [{ v: tr('Critical path'), s: 'bold' }], ['ID', tr('Activity'), tr('Trade'), tr('Start'), tr('Finish'), tr('Float')].map((v) => ({ v, s: 'head' })), ...path.map((x) => [x.id, x.name, x.trade, D(x.start), D(x.finish), { v: x.total_float, s: x.total_float < 0 ? 'badnum' : 'num' }])], widths: [18, 44, 24, 14, 14, 9] };
    // the bar chart: one column a week, or a day on a short job
    const lo0 = Math.floor(Math.min(r.start, r.dataDate) / E.DAY), hi = Math.ceil(r.finish / E.DAY), step = hi - lo0 <= 70 ? 1 : hi - lo0 <= 2100 ? 7 : 28, lo = step === 1 ? lo0 : lo0 - ((E.weekday(lo0) + 6) % 7), n = Math.ceil((hi - lo) / step), list = C.outline(p, rows), now = Math.floor((r.dataDate / E.DAY - lo) / step), LEFT = 6;
    const paint = (es, ef, look) => Array.from({ length: n }, (_, i) => { const a = (lo + i * step) * E.DAY, b = a + step * E.DAY; return es < b && Math.max(ef, es + 1) > a ? { v: '', s: look(a) } : i === now ? { v: '', s: 'now' } : ''; });
    const chart = { name: tr('Bar chart'), freeze: 2, grid: false, levels: [0, ...list.map((q) => Math.min(7, q.depth + (q.x ? 1 : 0)))], heights: [42], rows: [[...['ID', tr('Activity'), tr('Days'), tr('Start'), tr('Finish'), tr('Float')].map((v) => ({ v, s: 'head' })), ...Array.from({ length: n }, (_, i) => ({ v: E.fromIndex(lo + i * step), s: 'week' }))], ...list.map((q) => { if (q.w) return [{ v: '', s: 'group' }, { v: q.w.name, s: 'group' }, { v: '', s: 'group' }, D(E.day(q.es), 'groupdate'), D(E.finishDay(q.ef), 'groupdate'), { v: '', s: 'group' }, ...paint(q.es, q.ef, () => 'sum')]; const x = q.x, a = r.acts.get(x.id); return [x.id, x.name, { v: x.duration, s: 'num' }, D(x.start), D(x.finish), { v: x.total_float, s: x.total_float < 0 ? 'badnum' : 'num' }, ...paint(a.es, a.ef, (t) => (a.done || (a.started && t + step * E.DAY <= r.dataDate) ? 'done' : x.critical ? 'crit' : 'bar'))]; })], widths: [11, 40, 7, 13, 13, 7, ...Array(n).fill(step === 1 ? 3 : 2.6)] };
    const la = A().lookahead(p, 3), look = { name: tr('Look-ahead'), filter: true, rows: [['ID', 'Activity', 'Trade', 'Area', 'Start', 'Finish', 'Float', 'Waiting on', 'Open roadblocks'].map(tr), ...la.rows.map((x) => [x.id, x.name, x.trade, x.area, D(x.start), D(x.finish), { v: x.total_float, s: x.total_float < 0 ? 'badnum' : 'num' }, { v: x.waiting_on.map((w) => w.id).join(', '), s: 'wrap' }, { v: x.roadblocks.map((b) => `${b.what}${b.owner ? ` (${b.owner})` : ''}`).join('; '), s: 'wrap' }])], widths: [11, 40, 20, 14, 13, 13, 8, 20, 40] };
    return X.workbook([acts, summary, chart, look, { name: 'Relationships', filter: true, rows: [['Predecessor', 'Successor', 'Type', 'Lag (days)', 'Elapsed'], ...p.links.map((l) => [l.from, l.to, l.type, { v: l.lag, s: 'num' }, l.elapsed ? 'Yes' : ''])] }, ...(more || [])].map((x) => ({ footer, ...x })));
  }
  // a cell that starts like a formula gets a leading apostrophe, so opening the file in Excel can never run it
  const writeCsv = (p) => '\uFEFF' + grid(p).map((r) => r.map((v) => { let s = String(v); if (typeof v === 'string' && /^[=+\-@\t]/.test(s)) s = `'${s}`; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(',')).join('\r\n') + '\r\n';

  /** Milestones (and anything else asked for) as all-day calendar entries. */
  function writeIcs(p, pick) {
    const t = (s) => String(s).replace(/([\\;,])/g, '\\$1').replace(/\r?\n/g, '\\n'), fold = (s) => { const out = []; let line = '', n = 0; for (const ch of s) { const b = new TextEncoder().encode(ch).length; if (n + b > 73) { out.push(line); line = ' '; n = 1; } line += ch; n += b; } return out.concat(line).join('\r\n'); }, d = (s, add) => E.fromIndex(E.dayIndex(s) + (add || 0)).replace(/-/g, '');
    const now = new Date().toISOString().replace(/[-:]|\.\d+/g, ''), list = C.rows(p).filter((r) => r.status !== 'complete' && (pick ? pick(r) : /milestone/.test(r.type)));
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//OpenSchedule//EN', ...list.flatMap((r) => ['BEGIN:VEVENT', `UID:${encodeURIComponent((p.project.id || p.project.name) + '-' + r.id)}@openschedule`, `DTSTAMP:${now}`, `DTSTART;VALUE=DATE:${d(r.start)}`, `DTEND;VALUE=DATE:${d(r.finish, 1)}`, `SUMMARY:${t(`${r.id} ${r.name}`)}`, `DESCRIPTION:${t(`${p.project.name}. Forecast at data date ${p.project.data_date}. Float ${r.total_float} days.`)}`, 'END:VEVENT']), 'END:VCALENDAR', ''].map(fold).join('\r\n');
  }

  /** A summary sheet, like the one written here, can say what a list of activities cannot: the data date and the contract finish. */
  function facts(o, sheets) {
    const find = (re) => { for (const s of sheets) for (const r of s.rows.slice(0, 40)) if (r.length < 5 && re.test(String(r[0] || '').trim())) { const d = anyDate(r[1]); if (d) return d.date; } return ''; }, p = o.project, dd = find(/^data date$/i), must = find(/^contract finish$/i);
    if (dd && !p.activities.some((a) => (a.actual_finish || a.actual_start || '').slice(0, 10) > dd)) { p.project.data_date = dd; o.notes = o.notes.filter((n) => !/^The data date was set/.test(n)); o.notes.push(`The data date, ${dd}, came from the summary sheet.`); } if (must) { p.project.must_finish = must; o.notes.push(`The contract finish, ${must}, came from the summary sheet.`); } E.schedule(p); return o;
  }
  /** The sheet in a workbook that holds the schedule: the one with the most dated activities. */
  function book(sheets, stem) {
    const good = sheets.map((s) => ({ s, q: T.prepare(s.rows) })).filter((x) => x.q).map((x, i) => ({ ...x, v: x.q.score * (x.s.hidden ? 0.3 : 1) - i * 1e-6 })).sort((a, b) => b.v - a.v); if (!good.length) throw new ScheduleError(sheets.some((s) => s.rows.length) ? 'No schedule was found in that workbook. It needs a heading row with an activity name, and a duration or dates.' : 'That workbook is empty.');
    let links = null; for (const s of sheets) if (s !== good[0].s && (links = T.links(s.rows)) && links.length) break; let err; for (const g of good) try { const o = readRows(g.s.rows, stem, { links }), rest = good.filter((x) => x !== g && x.v > g.v * 0.5 && !/^(bar chart|look-ahead)$/i.test(x.s.name)); if (sheets.length > 1) { o.sheet = g.s.name; if (rest.length) o.notes.unshift(`This is the sheet "${g.s.name}". There ${rest.length === 1 ? 'is another schedule' : 'are other schedules'} in the file: ${rest.slice(0, 4).map((x) => `"${x.s.name}"`).join(', ')}. To open one, save it as its own file.`); } return facts(o, sheets); } catch (e) { if (e.name !== 'ScheduleError') throw e; err = err || e; } throw err;
  }
  /** Open anything: works out what the file is from its name and contents. */
  async function open(bytes, name, opts) {
    const n = String(name || '').toLowerCase(), stem = String(name || '').replace(/^.*[\\/]/, '').replace(/\.[^.]*$/, '');
    if (bytes.length > 80e6) throw new ScheduleError('That file is over 80 MB.');
    if (bytes[0] === 0xd0 && bytes[1] === 0xcf) { let m = null; try { m = Mpp.read(bytes); } catch (e) { throw new ScheduleError(/^That /.test(e.message) ? e.message : 'That .mpp file could not be read. In Project, use File > Save As > XML, then open that.'); } if (m) { const o = readMsp(m.xml, opts), name = o.project.project.name; if (!name || name === 'Untitled schedule') o.project.project.name = stem || 'Untitled schedule'; o.notes.unshift(...m.notes, 'To save changes for Project, export as Microsoft Project (.xml). Project opens that file and can save it as .mpp.'); return o; } let old; try { old = Old.read(bytes); } catch (e) { throw new ScheduleError(/^That /.test(e.message) ? e.message : 'That .xls file could not be read. Save it as .xlsx and try again.'); } if (!old) throw new ScheduleError('That file is neither a Microsoft Project file nor an Excel workbook.'); return book(old, stem); }
    if (bytes[0] === 0x50 && bytes[1] === 0x4b) { let sheets; try { sheets = await X.read(bytes); } catch (e) { throw new ScheduleError(e.message || 'That workbook could not be read.'); } return book(sheets, stem); }
    const txt = decode(bytes, (opts || {}).encoding), head = txt.trimStart().slice(0, 400);
    if (/^ERMHDR|^%T\t/.test(head)) return readXer(txt, opts);
    if (head[0] === '<') { if (/<html|<table|<!doctype html|<Workbook[\s>]|Excel\.Sheet/i.test(txt.slice(0, 3000))) return book(T.fromMarkup(txt), stem); return readMsp(txt, opts); }
    if (head[0] === '{') { let o; try { o = JSON.parse(txt); } catch (e) { throw new ScheduleError('That file is not valid JSON.'); } return { project: C.clean(o), notes: [], source: new Map(), kind: 'OpenSchedule' }; }
    if (/^%PDF/.test(head)) throw new ScheduleError('A PDF holds a picture of a schedule, not its logic. Ask for the .xer, the .xml or an Excel export.');
    return readRows(parseCsv(txt), stem);
  }

  return { heading, open, days, readXer, writeXer, writeP6Xml, readMsp, writeMsp, readRows, parseCsv, writeXlsx, writeCsv, writeIcs, agreement, anyDate, grid };
});
