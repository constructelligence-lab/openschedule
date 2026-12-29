/* Everything in a P6 file beyond dates and logic: activity codes, custom fields (user-defined fields), resources, costs and notebooks,
 * and the parts with no place here, which are kept as they were and put back on export.
 *
 * On export the original row of each table is the starting point and only the columns this program owns are written over it, under the
 * original record numbers. So steps, documents, risks, financial periods and the rest still point at the right activity. */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports, api = factory(node ? require('./engine.js') : root.OSEngine, node ? require('./resources.js') : root.OSResources);
  if (node) module.exports = api; else root.OSP6 = api;
})(typeof self !== 'undefined' ? self : this, function (E, R) {
  'use strict';
  const round = (x, n) => { const k = 10 ** (n == null ? 4 : n); return Math.round(x * k) / k; }, near = (a, b, t) => Math.abs(a - b) <= (t || 0.01) + Math.abs(b) * 1e-6, group = (l, k) => { const m = new Map(); for (const x of l || []) (m.get(x[k]) || m.set(x[k], []).get(x[k])).push(x); return m; };
  const TRADE = /resp|trade|\bsub|contractor|crew|discipline/i, AREA = /area|location|level|zone|floor|building/i, KIND = { RT_Labor: 'labor', RT_Equip: 'equipment', RT_Mat: 'material' }, TYPE = { FT_TEXT: 'text', FT_START_DATE: 'date', FT_END_DATE: 'date', FT_FLOAT: 'number', FT_FLOAT_2_DECIMALS: 'number', FT_INT: 'number', FT_MONEY: 'cost', FT_STATICTYPE: 'text' }, BACK = { text: 'FT_TEXT', date: 'FT_START_DATE', number: 'FT_FLOAT_2_DECIMALS', cost: 'FT_MONEY' };
  // columns worked out here again, so the old values are not kept
  const OWN = {
    PROJECT: ['proj_short_name', 'last_recalc_date', 'plan_start_date', 'plan_end_date', 'scd_end_date', 'critical_path_type', 'critical_drtn_hr_cnt'],
    CALENDAR: ['clndr_name', 'day_hr_cnt', 'clndr_data'], SCHEDOPTIONS: ['sched_retained_logic', 'sched_progress_override', 'sched_calendar_on_relationship_lag'], PROJWBS: ['seq_num', 'wbs_name', 'parent_wbs_id'],
    TASK: ['wbs_id', 'clndr_id', 'task_type', 'status_code', 'task_code', 'task_name', 'total_float_hr_cnt', 'free_float_hr_cnt', 'remain_drtn_hr_cnt', 'target_drtn_hr_cnt', 'cstr_date', 'act_start_date', 'act_end_date', 'late_start_date', 'late_end_date', 'early_start_date', 'early_end_date', 'restart_date', 'reend_date', 'cstr_type', 'cstr_date2', 'cstr_type2', 'suspend_date', 'resume_date', 'driving_path_flag', 'rem_late_start_date', 'rem_late_end_date', 'float_path', 'float_path_order'],
    ACTVTYPE: ['actv_code_type'], ACTVCODE: ['actv_code_name', 'parent_actv_code_id'],
    TASKRSRC: ['target_qty', 'target_cost', 'target_qty_per_hr', 'rsrc_type', 'restart_date', 'reend_date', 'rem_late_start_date', 'rem_late_end_date'],
  }, KEY = { PROJECT: 'proj_id', CALENDAR: 'clndr_id', SCHEDOPTIONS: 'schedoptions_id', PROJWBS: 'wbs_id', TASK: 'task_id', ACTVTYPE: 'actv_code_type_id', ACTVCODE: 'actv_code_id', RSRC: 'rsrc_id', TASKRSRC: 'taskrsrc_id', UDFTYPE: 'udf_type_id' };
  const MADE = new Set(['TASKPRED', 'TASKACTV']); // written afresh every time
  const ORDER = ['CURRTYPE', 'FINTMPL', 'MEMOTYPE', 'NONWORK', 'OBS', 'PCATTYPE', 'RCATTYPE', 'UDFTYPE', 'ACCOUNT', 'COSTTYPE', 'UMEASURE', 'PCATVAL', 'RCATVAL', 'ROLES', 'PROJECT', 'CALENDAR', 'RSRCCURV', 'SCHEDOPTIONS', 'PROJWBS', 'RSRC', 'RSRCCURVDATA', 'ACTVTYPE', 'ROLELIMIT', 'ROLERATE', 'RSRCRATE', 'RSRCROLE', 'RSRCRCAT', 'TASK', 'ACTVCODE', 'PROJCOST', 'TASKPRED', 'TASKPROC', 'TASKRSRC', 'TASKACTV', 'MEMO', 'TASKMEMO', 'UDFVALUE'];
  const words = (html) => String(html || '').replace(/<(style|script)[\s\S]*?<\/\1>/gi, '').replace(/\s*[\r\n]\s*/g, ' ').replace(/<br\s*\/?>|<\/(p|div|li|tr|h\d)>/gi, '\n').replace(/<[^>]*>/g, '').replace(/&nbsp;|\u007f/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#(\d+);/g, (m, n) => (+n < 0x110000 ? String.fromCodePoint(+n) : '')).replace(/&amp;/g, '&').replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  const markup = (t) => `<HTML><BODY>${t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').split('\n').map((l) => `<P>${l || '&nbsp;'}</P>`).join('')}</BODY></HTML>`;
  /** The rate in force: the latest one that has started. */
  const rateNow = (l, day) => (l || []).slice().sort((a, b) => ((a.start_date || '') < (b.start_date || '') ? -1 : 1)).reduce((m, x) => (!m || (x.start_date || '').slice(0, 10) <= day ? x : m), null);

  /** Raw tables of one project -> { resources, codes, fields, p6, of(task) -> what to add to that activity, notes }. */
  function read(T, P, tasks, info) {
    const on = new Set(tasks.map((t) => t.task_id)), notes = [], today = (P.last_recalc_date || '').slice(0, 10) || '9999';
    // resources, and roles that are assigned with nobody named
    const uses = (T.TASKRSRC || []).filter((x) => on.has(x.task_id)), rates = group(T.RSRCRATE, 'rsrc_id'), units = new Map((T.UMEASURE || []).map((u) => [u.unit_id, u.unit_abbrev || u.unit_name])), roles = new Map((T.ROLES || []).map((x) => [x.role_id, x])), limits = group(T.ROLELIMIT, 'role_id'), roleRates = group(T.ROLERATE, 'role_id');
    const usedR = new Set(uses.map((x) => x.rsrc_id).filter(Boolean)), usedRole = new Set(uses.filter((x) => !x.rsrc_id && x.role_id).map((x) => x.role_id)), money = (x) => (x ? +x.cost_per_qty || +x.cost_per_qty2 || 0 : 0);
    const resources = [...(T.RSRC || []).filter((x) => usedR.has(x.rsrc_id) || (T.RSRC || []).length < 300).map((x) => { const q = rateNow(rates.get(x.rsrc_id), today), max = q ? +q.max_qty_per_hr || 0 : 0; return { id: x.rsrc_id, name: x.rsrc_name || x.rsrc_short_name, kind: KIND[x.rsrc_type] || 'labor', ...(units.get(x.unit_id) ? { unit: units.get(x.unit_id) } : {}), ...(max > 0 && x.rsrc_type !== 'RT_Mat' ? { limit: round(max) } : {}), ...(money(q) ? { rate: money(q) } : {}) }; }),
      ...[...usedRole].filter((id) => roles.has(id)).map((id) => { const x = roles.get(id), m = rateNow(limits.get(id), today), max = m ? +m.max_qty_per_hr || 0 : 0, c = rateNow(roleRates.get(id), today); return { id: `role:${id}`, name: x.role_name || x.role_short_name, kind: 'labor', ...(max > 0 ? { limit: round(max) } : {}), ...(money(c) ? { rate: money(c) } : {}) }; })];
    // two people can share a name; here names tell crews apart
    const names = new Set(); for (const x of resources) { let n = x.name, k = 2; while (names.has(n.toLowerCase())) n = `${x.name} (${k++})`; x.name = n; names.add(n.toLowerCase()); }
    const have = new Map(resources.map((x) => [x.id, x])), byTask = group(uses, 'task_id'), costs = group((T.PROJCOST || []).filter((x) => on.has(x.task_id)), 'task_id'), memos = group((T.TASKMEMO || []).filter((x) => on.has(x.task_id)), 'task_id');

    // codes: the one that best says who does the work is the trade, and the one that best says where is the location
    const given = group((T.TASKACTV || []).filter((x) => on.has(x.task_id)), 'actv_code_type_id'), valuesOf = group(T.ACTVCODE, 'actv_code_type_id'), known = new Map((T.ACTVTYPE || []).map((x) => [x.actv_code_type_id, x])); for (const k of valuesOf.keys()) if (!known.has(k) && k) known.set(k, { actv_code_type_id: k, actv_code_type: `Code ${k}` });
    const types = [...known.values()].filter((x) => !x.proj_id || x.proj_id === P.proj_id || given.has(x.actv_code_type_id)), best = (re, not) => types.filter((x) => re.test(x.actv_code_type) && x !== not).sort((a, b) => (given.get(b.actv_code_type_id) || []).length - (given.get(a.actv_code_type_id) || []).length)[0], tradeT = best(TRADE), areaT = best(AREA, tradeT);
    const codes = types.map((x) => ({ id: x.actv_code_type_id, name: x.actv_code_type || `Code ${x.actv_code_type_id}`, ...(x === tradeT ? { as: 'trade' } : x === areaT ? { as: 'area' } : {}), values: (valuesOf.get(x.actv_code_type_id) || []).sort((a, b) => (+a.seq_num || 0) - (+b.seq_num || 0)).map((v) => ({ id: v.actv_code_id, name: v.actv_code_name || v.short_name, short: v.short_name, parent: v.parent_actv_code_id })) })), titles = new Map((T.ACTVCODE || []).map((v) => [v.actv_code_id, v.actv_code_name || v.short_name])), codesOf = group((T.TASKACTV || []).filter((x) => on.has(x.task_id)), 'task_id');

    // custom fields on activities
    const fieldRows = (T.UDFTYPE || []).filter((x) => x.table_name === 'TASK'), fields = fieldRows.map((x) => ({ id: x.udf_type_id, name: x.udf_type_label || x.udf_type_name, type: TYPE[x.logical_data_type] || 'text' })), fieldBy = new Map(fields.map((f) => [f.id, f])), mine = (x) => fieldBy.has(x.udf_type_id) && on.has(x.fk_id) && !x.udf_code_id, valueOf = group((T.UDFVALUE || []).filter(mine), 'fk_id');

    const of = (t, hours) => {
      const a = {}, id = t.task_id, pct = t.status_code === 'TK_Complete' ? 1 : 0;
      const list = (byTask.get(id) || []).map((x) => {
        const res = x.rsrc_id || (x.role_id ? `role:${x.role_id}` : ''), r = have.get(res); if (!r) return null; const mat = r.kind === 'material', q = +x.target_qty || 0, per = +x.target_qty_per_hr || 0, k = { id: x.taskrsrc_id, resource: res, units: mat ? q || per : round(per || (hours ? q / hours : 0) || (q ? 1 : 0)) }; const calc = mat ? k.units : hours * k.units; if (!near(q, calc, 0.05)) k.qty = q;
        const c = +x.target_cost || 0; if (!near(c, (k.qty == null ? calc : k.qty) * (r.rate || 0), 0.05)) k.cost = c; const aq = (+x.act_reg_qty || 0) + (+x.act_ot_qty || 0), ac = (+x.act_reg_cost || 0) + (+x.act_ot_cost || 0); if (aq) k.actual_qty = round(aq); if (ac) k.actual_cost = round(ac, 2); if (!pct && x.remain_qty !== undefined && x.remain_qty !== '') k.left_qty = +x.remain_qty || 0; if (!pct && x.remain_cost !== undefined && x.remain_cost !== '') k.left_cost = +x.remain_cost || 0; return k;
      }).filter(Boolean), seen = new Map(); // the same crew twice on one activity counts once, with both amounts
      for (const k of list) { const w = seen.get(k.resource); if (!w) seen.set(k.resource, k); else { const r = have.get(k.resource), full = (z) => (z.qty != null ? z.qty : r.kind === 'material' ? z.units : hours * z.units), cash = (z) => (z.cost != null ? z.cost : full(z) * (r.rate || 0)); const q = full(w) + full(k), c = cash(w) + cash(k); w.units = round(w.units + k.units); w.qty = q; w.cost = c; for (const n of ['actual_qty', 'actual_cost', 'left_qty', 'left_cost']) if (k[n] != null) w[n] = (w[n] || 0) + k[n]; } }
      if (seen.size) a.assign = [...seen.values()];
      const c = costs.get(id) || []; if (c.length) { a.cost = round(c.reduce((n, x) => n + (+x.target_cost || 0), 0), 2); const spent = round(c.reduce((n, x) => n + (+x.act_cost || 0), 0), 2); if (spent) a.actual_cost = spent; }
      const note = (memos.get(id) || []).map((m) => words(m.task_memo)).filter(Boolean).join('\n\n').slice(0, 4000); if (note) a.notes = note;
      for (const x of codesOf.get(id) || []) { const title = titles.get(x.actv_code_id); if (!title) continue; if (tradeT && x.actv_code_type_id === tradeT.actv_code_type_id) a.trade = title; else if (areaT && x.actv_code_type_id === areaT.actv_code_type_id) a.area = title; else (a.codes = a.codes || {})[x.actv_code_type_id] = x.actv_code_id; }
      for (const x of valueOf.get(id) || []) { const f = fieldBy.get(x.udf_type_id), v = f.type === 'text' ? x.udf_text : f.type === 'date' ? (E.isDate(x.udf_date) ? x.udf_date : '') : x.udf_number; if (v === '' || v == null) continue; (a.fields = a.fields || {})[f.id] = f.type === 'number' || f.type === 'cost' ? +v || 0 : v; }
      return a;
    };

    /* what is left over */
    const tables = {}, wanted = (name, x) => { if (x.task_id !== undefined && !on.has(x.task_id) && name !== 'TASK') return !x.task_id && (!x.proj_id || x.proj_id === P.proj_id); return !x.proj_id || x.proj_id === P.proj_id || name === 'RSRC' || name === 'CALENDAR' && info.calendars.has(x.clndr_id); };
    for (const [name, list] of Object.entries(T)) {
      if (MADE.has(name) && name !== 'TASKPRED') continue; const all = list.columns || Object.keys(list[0] || {}); let rows = list.filter((x) => wanted(name, x)), f = all;
      if (name === 'TASKPRED') { if (!all.includes('comments')) continue; rows = rows.filter((x) => x.comments && on.has(x.task_id)); f = ['task_id', 'pred_task_id', 'pred_type', 'comments']; if (!rows.length) continue; }
      if (name === 'UDFVALUE') rows = rows.filter((x) => !mine(x));
      if (name === 'CALENDAR') { const kept = rows.filter((x) => !info.calendars.has(x.clndr_id)); tables.CALENDAR = pack(all, rows.filter((x) => info.calendars.has(x.clndr_id)), OWN.CALENDAR); if (kept.length) tables.CALENDAR_other = { f: all, r: kept.map((x) => all.map((k) => x[k] || '')) }; continue; }
      if (OWN[name]) { tables[name] = pack(all, rows, OWN[name]); continue; } if (rows.length || !list.length) tables[name] = { f, r: rows.map((x) => f.map((k) => (x[k] == null ? '' : x[k]))) };
    }
    function pack(all, rows, own) { const f = all.filter((k) => !own.includes(k)), same = {}, vary = f.filter((k) => { if (rows.length < 3 || /_id$/.test(k)) return true; const v = rows[0][k]; if (rows.every((x) => x[k] === v)) { same[k] = v || ''; return false; } return true; }); return { f: vary, r: rows.map((x) => vary.map((k) => (x[k] == null ? '' : x[k]))), same, all }; }
    const p6 = { version: info.version, currency: info.currency, proj: P.proj_id, root: info.root, order: Object.keys(T), tasks: info.tasks, tables };
    const extra = Object.keys(tables).filter((k) => !OWN[k] && !['TASKPRED', 'UDFTYPE', 'UDFVALUE', 'RSRCRATE', 'ROLES', 'ROLELIMIT', 'ROLERATE', 'UMEASURE', 'PROJCOST', 'TASKMEMO', 'MEMOTYPE', 'CALENDAR_other', 'CURRTYPE', 'OBS'].includes(k) && tables[k].r.length);
    const list = (l) => l.map((x) => x.name).slice(0, 8).join(', ') + (l.length > 8 ? ` and ${l.length - 8} more` : ''), others = codes.filter((c) => !c.as && c.values.length);
    if (tradeT) notes.push(`The code "${tradeT.actv_code_type}" is used as the trade.`); if (areaT) notes.push(`The code "${areaT.actv_code_type}" is used as the location.`);
    if (others.length) notes.push(`${others.length === 1 ? 'Activity code' : 'Activity codes'} kept: ${list(others)}.`); if (fields.length) notes.push(`${fields.length === 1 ? 'Custom field' : 'Custom fields'} kept: ${list(fields)}.`); if (uses.length) notes.push('Resources, units, rates and costs were kept. Work is not leveled until you ask for it.'); if (extra.length) notes.push('Parts of the P6 file that are not shown here, such as steps, documents and risks, are kept and written back when you export to P6.');
    return { resources, codes, fields, p6, of, notes };
  }

  /** The other way. `out` holds the tables this program writes: { NAME: [rows] }; the originals are merged in underneath.
   *  -> { tables: [[name, fields, rows]], notes } */
  function numbers(p) {
    // the original record number where there is one, and a free one after the highest for anything added since
    const x = p.p6, col = (name, key) => { const t = x && x.tables[name]; if (!t) return []; const i = t.f.indexOf(key); return i < 0 ? [] : t.r.map((r) => r[i]); };
    return (name, key, ids, first, orig) => {
      const old = new Set([...col(name, key), ...(name === 'CALENDAR' ? col('CALENDAR_other', key) : [])]), used = new Set(old), out = new Map(), taken = new Set(); let n = first; for (const o of old) if (+o >= n) n = +o + 1;
      for (const id of ids) { const was = orig ? orig(id) : id; if (was && old.has(String(was)) && !taken.has(String(was))) { taken.add(String(was)); out.set(id, String(was)); } }
      for (const id of ids) if (!out.has(id)) { while (used.has(String(n))) n++; used.add(String(n)); out.set(id, String(n++)); } return out;
    };
  }
  function originals(p, name) { const t = p.p6 && p.p6.tables[name]; if (!t) return []; return t.r.map((r) => { const o = { ...(t.same || {}) }; t.f.forEach((k, i) => { o[k] = r[i]; }); return o; }); }
  function merge(p, out, live) {
    const x = p.p6, done = new Map(), columns = (name, rows) => { const t = x && x.tables[name], f = t ? (t.all || t.f).slice() : [], seen = new Set(f); for (const r of rows) for (const k of Object.keys(r)) if (!seen.has(k)) { seen.add(k); f.push(k); } return f; };
    for (const [name, rows] of Object.entries(out)) { if (!rows.length) continue; const key = KEY[name], old = key ? new Map(originals(p, name).map((r) => [r[key], r])) : new Map(); const all = rows.map((r) => ({ ...(old.get(String(r[key])) || {}), ...r })); done.set(name, [columns(name, all), all]); }
    if (x) for (const [name, t] of Object.entries(x.tables)) { if (done.has(name) || name === 'CALENDAR_other' || name === 'TASKPRED' || out[name]) continue; if (OWN[name]) continue; const keep = originals(p, name).filter((r) => (r.task_id === undefined || !r.task_id || live.tasks.has(r.task_id)) && (r.wbs_id === undefined || !r.wbs_id || live.wbs.has(r.wbs_id) || name === 'ACTVTYPE')); done.set(name, [t.all || t.f, keep]); }
    if (x && x.tables.CALENDAR_other) { const c = done.get('CALENDAR'); c[1] = [...originals(p, 'CALENDAR_other'), ...c[1]]; }
    const rank = (n) => { const i = ORDER.indexOf(n); return i < 0 ? 999 : i; }, order = x && x.order.length ? x.order.filter((n) => done.has(n)) : []; for (const n of [...done.keys()].filter((k) => !order.includes(k)).sort((a, b) => rank(a) - rank(b))) { let i = order.length; for (let k = 0; k < order.length; k++) if (rank(order[k]) > rank(n) && rank(order[k]) < 999) { i = k; break; } order.splice(i, 0, n); }
    return order.map((n) => [n, ...done.get(n)]);
  }

  /** Rows for codes, custom fields, resources, costs and notes. `ids`: numbers given to tasks, `num`: from numbers(), `x` the calculated dates. */
  function rows(p, ids, num, dates) {
    const PID = (p.p6 && p.p6.proj) || '1', out = {}, notes = [], live = new Set(ids.values());
    /* codes: trades and locations go back to the code they came from */
    const codes = p.codes.map((c) => ({ ...c, values: c.values.slice() })); for (const [as, name] of [['trade', 'Responsibility'], ['area', 'Area']]) if (!codes.some((c) => c.as === as) && p.activities.some((a) => a[as])) codes.push({ id: `new-${as}`, name: codes.some((c) => c.name === name) ? `${name} 2` : name, as, values: [] });
    for (const c of codes) if (c.as) { const have = new Set(c.values.map((v) => v.name)); for (const a of p.activities) if (a[c.as] && !have.has(a[c.as])) { have.add(a[c.as]); c.values.push({ id: `new-${c.as}-${have.size}`, name: a[c.as] }); } }
    const typeNo = num('ACTVTYPE', 'actv_code_type_id', codes.map((c) => c.id), 1), valueNo = num('ACTVCODE', 'actv_code_id', codes.flatMap((c) => c.values.map((v) => `${c.id}\u0000${v.id}`)), 1, (k) => k.split('\u0000')[1]), oldType = new Set(originals(p, 'ACTVTYPE').map((r) => r.actv_code_type_id)), oldValue = new Set(originals(p, 'ACTVCODE').map((r) => r.actv_code_id));
    out.ACTVTYPE = codes.map((c, i) => { const id = typeNo.get(c.id); return { actv_code_type_id: id, actv_code_type: c.name, ...(oldType.has(id) ? {} : { actv_short_len: 20, seq_num: i + 1, proj_id: PID, wbs_id: '', actv_code_type_scope: 'AS_Project' }) }; });
    out.ACTVCODE = codes.flatMap((c) => c.values.map((v, i) => { const id = valueNo.get(`${c.id}\u0000${v.id}`); return { actv_code_id: id, parent_actv_code_id: v.parent ? valueNo.get(`${c.id}\u0000${v.parent}`) || '' : '', actv_code_type_id: typeNo.get(c.id), actv_code_name: v.name, ...(oldValue.has(id) ? {} : { short_name: (v.short || v.name).slice(0, 20), seq_num: i + 1 }) }; }));
    out.TASKACTV = p.activities.flatMap((a) => codes.map((c) => { const v = c.as ? (a[c.as] ? c.values.find((y) => y.name === a[c.as]) : null) : a.codes && a.codes[c.id] ? { id: a.codes[c.id] } : null; return v ? { task_id: ids.get(a.id), actv_code_type_id: typeNo.get(c.id), actv_code_id: valueNo.get(`${c.id}\u0000${v.id}`), proj_id: PID } : null; }).filter(Boolean));

    /* custom fields */
    const typesOld = originals(p, 'UDFTYPE'), fieldNo = num('UDFTYPE', 'udf_type_id', p.fields.map((f) => f.id), 1), was = new Map(typesOld.map((r) => [r.udf_type_id, r])), keptTypes = typesOld.filter((r) => r.table_name !== 'TASK');
    if (p.fields.length || keptTypes.length) out.UDFTYPE = [...keptTypes, ...p.fields.map((f) => { const id = fieldNo.get(f.id); return { udf_type_id: id, udf_type_label: f.name, ...(was.has(id) ? {} : { table_name: 'TASK', udf_type_name: `user_field_${id}`, logical_data_type: BACK[f.type], super_flag: 'N' }) }; })];
    const values = originals(p, 'UDFVALUE').filter((r) => { const t = was.get(r.udf_type_id); return !t || t.table_name !== 'TASK' || live.has(r.fk_id); });
    for (const a of p.activities) for (const f of p.fields) { const v = a.fields && a.fields[f.id]; if (v == null) continue; values.push({ udf_type_id: fieldNo.get(f.id), fk_id: ids.get(a.id), proj_id: PID, udf_date: f.type === 'date' ? String(v).replace('T', ' ') + (String(v).length < 11 ? ' 00:00' : '') : '', udf_number: f.type === 'number' || f.type === 'cost' ? v : '', udf_text: f.type === 'text' ? v : '', udf_code_id: '' }); } out.UDFVALUE = values;

    /* resources and what they are doing */
    const real = p.resources.filter((r) => !/^role:/.test(r.id) || !originals(p, 'ROLES').some((x) => `role:${x.role_id}` === r.id)), resNo = num('RSRC', 'rsrc_id', real.map((r) => r.id), 1), oldRes = new Set(originals(p, 'RSRC').map((r) => r.rsrc_id)), PCODE = { labor: 'RT_Labor', equipment: 'RT_Equip', material: 'RT_Mat' }, day = dates.day;
    const shown = new Set(resNo.values()); if (real.length !== p.resources.length) for (const x of originals(p, 'ROLES')) { const r = p.resources.find((y) => y.id === `role:${x.role_id}`), l = r && rateNow(originals(p, 'ROLELIMIT').filter((y) => y.role_id === x.role_id), dates.today); if (r && ((l && +l.max_qty_per_hr) || 0) !== (r.limit || 0)) { notes.push('Limits changed on P6 roles were not written. Set them in P6.'); break; } }
    if (real.length) out.RSRC = [...originals(p, 'RSRC').filter((r) => !shown.has(r.rsrc_id)), ...real.map((r, i) => { const id = resNo.get(r.id); return { rsrc_id: id, rsrc_name: r.name, rsrc_type: PCODE[r.kind], ...(oldRes.has(id) ? {} : { parent_rsrc_id: '', clndr_id: dates.calendar, role_id: '', shift_id: '', user_id: '', pobs_id: '', guid: '', rsrc_seq_num: i + 1, email_addr: '', employee_code: '', office_phone: '', other_phone: '', rsrc_short_name: r.name.replace(/[^\p{L}\p{N}]+/gu, '').slice(0, 16) + id, rsrc_title_name: '', def_qty_per_hr: r.kind === 'material' ? 0 : 1, cost_qty_type: 'QT_Hour', ot_factor: 0, active_flag: 'Y', auto_compute_act_flag: 'Y', def_cost_qty_link_flag: 'Y', ot_flag: 'N', curr_id: '1', unit_id: '', rsrc_notes: '', load_tasks_flag: 'N', level_flag: 'N' }) }; })];
    const rates = originals(p, 'RSRCRATE'), rateBy = group(rates, 'rsrc_id'); let rateNo = Math.max(0, ...rates.map((r) => +r.rsrc_rate_id || 0)) + 1;
    for (const r of real) { const id = resNo.get(r.id), q = rateNow(rateBy.get(id), dates.today); if (q) { if ((+q.max_qty_per_hr || 0) !== (r.limit || 0) && r.kind !== 'material') q.max_qty_per_hr = r.limit || 0; if ((+q.cost_per_qty || +q.cost_per_qty2 || 0) !== (r.rate || 0)) q.cost_per_qty = r.rate || 0; } else if (r.limit != null || r.rate) rates.push({ rsrc_rate_id: rateNo++, rsrc_id: id, max_qty_per_hr: r.limit == null ? 0 : r.limit, cost_per_qty: r.rate || 0, start_date: day(p.project.start), shift_period_id: '', cost_per_qty2: 0, cost_per_qty3: 0, cost_per_qty4: 0, cost_per_qty5: 0 }); } if (rates.length) out.RSRCRATE = rates;
    const useNo = num('TASKRSRC', 'taskrsrc_id', p.activities.flatMap((a) => (a.assign || []).map((k) => `${a.id}\u0000${k.resource}`)), 1, (() => { const m = new Map(); for (const a of p.activities) for (const k of a.assign || []) m.set(`${a.id}\u0000${k.resource}`, k.id); return (k) => m.get(k); })()), oldUse = new Map(originals(p, 'TASKRSRC').map((r) => [r.taskrsrc_id, r])), work = new Map();
    out.TASKRSRC = p.activities.flatMap((a) => (a.assign || []).map((k) => {
      const r = p.resources.find((y) => y.id === k.resource), id = useNo.get(`${a.id}\u0000${k.resource}`), o = oldUse.get(id), q = round(R.qty(p, a, k)), c = round(R.price(p, a, k), 2), did = a.actual_finish ? 1 : a.actual_start ? a.percent / 100 : 0, actQ = k.actual_qty != null ? k.actual_qty : 0, actC = k.actual_cost != null ? k.actual_cost : 0, leftQ = did === 1 ? 0 : k.left_qty != null ? k.left_qty : round(q * (1 - did)), leftC = did === 1 ? 0 : k.left_cost != null ? k.left_cost : round(c * (1 - did), 2), per = r.kind === 'material' ? round(q / (R.hoursOf(p, a) || 1)) : k.units, role = /^role:/.test(r.id) && !resNo.has(r.id), x = dates.of(a.id), w = work.get(a.id) || { labor: [0, 0, 0], equipment: [0, 0, 0] };
      if (w[r.kind]) { w[r.kind][0] += q; w[r.kind][1] += leftQ; w[r.kind][2] += actQ; } work.set(a.id, w);
      return { taskrsrc_id: id, task_id: ids.get(a.id), proj_id: PID, rsrc_id: role ? '' : resNo.get(r.id), role_id: role ? r.id.slice(5) : o ? o.role_id : '', target_qty: q, remain_qty: leftQ, target_qty_per_hr: per, remain_qty_per_hr: o && o.remain_qty_per_hr !== undefined && o.remain_qty_per_hr !== '' && k.left_qty != null ? o.remain_qty_per_hr : did === 1 ? 0 : per, target_cost: c, remain_cost: leftC,
        ...(o && near(actQ, (+o.act_reg_qty || 0) + (+o.act_ot_qty || 0)) ? {} : { act_reg_qty: round(actQ - (o ? +o.act_ot_qty || 0 : 0)), act_ot_qty: o ? +o.act_ot_qty || 0 : 0 }), ...(o && near(actC, (+o.act_reg_cost || 0) + (+o.act_ot_cost || 0)) ? {} : { act_reg_cost: round(actC - (o ? +o.act_ot_cost || 0 : 0), 2), act_ot_cost: o ? +o.act_ot_cost || 0 : 0 }), ...(o ? {} : { cost_qty_link_flag: 'Y', acct_id: '', pobs_id: '', skill_level: '', target_lag_drtn_hr_cnt: 0, relag_drtn_hr_cnt: 0, ot_factor: '', cost_per_qty: r.rate || 0, rollup_dates_flag: 'Y', curv_id: '', cost_per_qty_source_type: 'ST_Rsrc', rate_type: 'COST_PER_QTY' }),
        rsrc_type: PCODE[r.kind], act_start_date: x.act_start_date, act_end_date: x.act_end_date, restart_date: x.restart_date, reend_date: x.reend_date, target_start_date: x.target_start_date, target_end_date: x.target_end_date };
    }));

    /* expenses: a change to the total goes on the only expense, or on a balancing line of its own */
    const spends = originals(p, 'PROJCOST').filter((r) => !r.task_id || live.has(r.task_id)), by = group(spends, 'task_id'); let spendNo = Math.max(0, ...spends.map((r) => +r.cost_item_id || 0)) + 1; const drop = new Set();
    for (const a of p.activities) { const l = by.get(ids.get(a.id)) || [], want = [a.cost || 0, a.actual_cost || 0], sum = (k, z) => round((z || l).reduce((n, r) => n + (+r[k] || 0), 0), 2), did = a.actual_finish ? 1 : a.percent / 100; if (near(sum('target_cost'), want[0]) && near(sum('act_cost'), want[1])) continue; let row = l.length === 1 ? l[0] : l.find((r) => r.cost_name === 'OpenSchedule'); if (!row) { row = { cost_item_id: spendNo++, acct_id: '', pobs_id: '', cost_type_id: '', proj_id: PID, task_id: ids.get(a.id), cost_name: l.length ? 'OpenSchedule' : 'Budget', po_number: '', vendor_name: '', target_qty: 1, cost_load_type: 'CL_Uniform', auto_compute_act_flag: 'N', qty_name: '', cost_descr: '' }; spends.push(row); } const rest = l.filter((r) => r !== row); row.target_cost = round(want[0] - sum('target_cost', rest), 2); row.act_cost = round(want[1] - sum('act_cost', rest), 2); row.remain_cost = round(row.target_cost * (1 - did), 2); row.cost_per_qty = row.target_cost; if (!row.target_cost && !row.act_cost && rest.length) drop.add(row); }
    out.PROJCOST = spends.filter((r) => !drop.has(r));

    /* notes go in the notebook; one that has not changed keeps its layout */
    const memos = originals(p, 'TASKMEMO').filter((r) => live.has(r.task_id)), memoBy = group(memos, 'task_id'), gone = new Set(), kinds = originals(p, 'MEMOTYPE'); let memoNo = Math.max(0, ...memos.map((r) => +r.memo_id || 0)) + 1;
    for (const a of p.activities) { const l = memoBy.get(ids.get(a.id)) || [], had = l.map((m) => words(m.task_memo)).filter(Boolean).join('\n\n').slice(0, 4000).trim(); if (had === (a.notes || '')) continue; if (a.notes && !kinds.length) kinds.push({ memo_type_id: 1, seq_num: 1, eps_flag: 'N', proj_flag: 'N', wbs_flag: 'N', task_flag: 'Y', memo_type: 'Notes' }); const keep = l[0]; l.slice(a.notes ? 1 : 0).forEach((m) => gone.add(m)); if (!a.notes) continue; if (keep) keep.task_memo = markup(a.notes); else memos.push({ memo_id: memoNo++, task_id: ids.get(a.id), memo_type_id: (kinds.find((k) => k.task_flag === 'Y') || kinds[0]).memo_type_id, proj_id: PID, task_memo: markup(a.notes) }); }
    out.TASKMEMO = memos.filter((m) => !gone.has(m)); if (kinds.length) out.MEMOTYPE = kinds;
    return { out, work, notes };
  }
  return { read, numbers, originals, merge, rows, words };
});
