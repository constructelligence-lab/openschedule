/* What an experienced scheduler looks for: schedule health, trade sequence, what moved between updates, the look-ahead, and what a
 * delay does to the finish. Everything here reads a schedule; nothing changes it. */
(function (root, factory) {
  const node = typeof require === 'function' && typeof module === 'object';
  const api = factory(node ? require('./engine.js') : root.OSEngine, node ? require('./core.js') : root.OSCore, () => (node ? require('./i18n.js') : root.OSLang));
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OSAnalyze = api;
})(typeof self !== 'undefined' ? self : this, function (E, C, lang) {
  'use strict';
  const { ScheduleError } = E;
  const pct = (n, d) => (d ? Math.round((n / d) * 1000) / 10 : 0), copy = (p) => JSON.parse(JSON.stringify(p)), s_ = (n, w, many) => `${n} ${n === 1 ? w : many || w + 's'}`;
  const finishOf = (r) => E.finishDay(r.finish);

  /** The headline numbers. */
  function summary(p, r) {
    r = r || E.schedule(p);
    const live = p.activities.filter((a) => !E.spansOthers(a)), st = { complete: 0, in_progress: 0, not_started: 0 }; let work = 0, done = 0, critical = 0, near = 0;
    for (const a of live) { const x = r.acts.get(a.id); st[x.done ? 'complete' : x.started ? 'in_progress' : 'not_started']++; const w = x.cal.minutes(a.duration); work += w; done += x.done ? w : x.started ? Math.max(0, w - x.dur) : 0; if (x.critical) critical++; else if (!x.done && x.tf <= 10) near++; }
    const fin = finishOf(r), must = p.project.must_finish ? p.project.must_finish.slice(0, 10) : '', bl = p.baseline_info && p.baseline_info.finish;
    return { name: p.project.name, data_date: E.day(r.dataDate), start: E.day(r.start), finish: fin, contract_finish: must, days_late: must ? E.dayIndex(fin) - E.dayIndex(must) : null, baseline_finish: bl || '', slip_from_baseline: bl ? E.dayIndex(fin) - E.dayIndex(bl) : null,
      activities: live.length, links: p.links.length, critical, near_critical: near, percent_complete: pct(done, work), ...st, warnings: r.warnings };
  }

  /* ── schedule health: the 14 points the US Defense Contract Management Agency checks, widely used in construction contracts ── */
  function dcma(p, r) {
    r = r || E.schedule(p);
    const G = { ...C.LIMITS, ...p.project.limits }, X = (a) => r.acts.get(a.id), work = p.activities.filter((a) => !E.spansOthers(a)), open = work.filter((a) => !X(a).done), openIds = new Set(open.map((a) => a.id)), tasks = open.filter((a) => !E.isMilestone(a));
    const ids = (l) => l.map((a) => a.id), links = r.links.filter((l) => openIds.has(l.to) && !X({ id: l.from }).spans), out = [];
    const add = (n, name, rule, list, of, limit, why, extra) => { const v = pct(list.length, of); out.push({ n, name, rule, status: of ? (v <= limit ? 'pass' : 'fail') : 'skipped', value: `${v}%`, count: list.length, of, items: list.slice(0, 200), why, ...(extra || {}) }); };
    const last = open.filter((a) => X(a).ef === r.finish), first = open.reduce((m, a) => (!m || X(a).es < X(m).es ? a : m), null);
    // one start and one finish are allowed to be open-ended
    const noPred = open.filter((a) => !X(a).started && !r.into.get(a.id).length), noSucc = open.filter((a) => !r.out.get(a.id).length);
    const missing = [...new Set([...noPred.filter((a) => a !== first), ...noSucc.filter((a) => !(last.length && a === last[last.length - 1]))])];
    add(1, 'Logic', `No more than ${G.share}% of unfinished activities without a predecessor or successor`, ids(missing), open.length, G.share, 'Work with nothing after it can slip forever without showing a delay.');
    const pair = (l) => `${l.from} → ${l.to}`;
    add(2, 'Leads', 'No negative lag', links.filter((l) => l.lag < 0).map(pair), links.length, 0, 'Negative lag hides overlap. Split the work, or use start-to-start.');
    add(3, 'Lags', `No more than ${G.share}% of links with lag`, links.filter((l) => l.lag > 0).map(pair), links.length, G.share, 'Lag is work nobody can see or status. Make curing, drying and lead times activities.');
    const fs = links.filter((l) => l.type === 'FS').length; out.push({ n: 4, name: 'Link types', rule: 'At least 90% finish-to-start', status: links.length ? (pct(fs, links.length) >= 90 ? 'pass' : 'fail') : 'skipped', value: `${pct(fs, links.length)}%`, count: links.length - fs, of: links.length, items: links.filter((l) => l.type !== 'FS').map((l) => `${pair(l)} ${l.type}`).slice(0, 200), why: 'Finish-to-start is the easiest to check and the hardest to hide behind. Trades overlapping floor by floor can fairly need more start-to-start.' });
    add(5, 'Hard constraints', `No more than ${G.share}% of unfinished activities`, ids(open.filter((a) => [a.constraint, a.constraint2].some((c) => c && C.HARD.includes(c.type)))), open.length, G.share, 'A fixed date stops the logic from moving the schedule when something slips.');
    add(6, 'High float', `No more than ${G.share}% with over ${G.float} days of float`, ids(open.filter((a) => X(a).tf > G.float)), open.length, G.share, 'Very high float usually means a missing successor.');
    add(7, 'Negative float', 'None', ids(open.filter((a) => X(a).tf < 0)), open.length, 0, 'The plan already misses a required date.');
    add(8, 'Long activities', `No more than ${G.share}% longer than ${G.long} working days`, ids(tasks.filter((a) => a.duration > G.long)), tasks.length, G.share, 'Progress on very long activities is a guess. Break them up by area or phase. Fabrication and delivery are often fairly this long.');
    const bad = work.filter((a) => [a.actual_start, a.actual_finish].some((d) => d && E.parse(d).min >= r.dataDate + (E.parse(d).dateOnly && !E.parse(p.project.data_date || p.project.start).dateOnly ? E.DAY : 0) && E.parse(d).min > r.dataDate));
    add(9, 'Invalid dates', 'No actual dates after the data date', ids(bad), work.length, 0, 'Nothing can have happened after the date the update is measured to.');
    const loaded = tasks.some((a) => a.resources || a.cost);
    if (loaded) add(10, 'Resources', 'Every activity has a resource or a cost', ids(tasks.filter((a) => !a.resources && !a.cost)), tasks.length, 0, 'Partly loaded schedules give misleading labor and cost curves.'); else out.push({ n: 10, name: 'Resources', rule: 'Every activity has a resource or a cost', status: 'skipped', value: 'not loaded', count: 0, of: 0, items: [], why: 'This schedule carries no resources or costs.' });
    const dd = E.day(r.dataDate), based = work.filter((a) => a.baseline), due = based.filter((a) => a.baseline.finish < dd);
    if (due.length) add(11, 'Missed activities', `No more than ${G.share}% finishing later than baseline`, ids(due.filter((a) => E.finishDay(X(a).ef) > a.baseline.finish)), due.length, G.share, 'The share of work due by now that finished, or will finish, late.'); else out.push({ n: 11, name: 'Missed activities', rule: `No more than ${G.share}% finishing later than baseline`, status: 'skipped', value: based.length ? 'none due yet' : 'no baseline', count: 0, of: 0, items: [], why: based.length ? 'No baselined work was due before the data date.' : 'Set a baseline to run this check.' });
    // the critical path test really is run: a long delay goes into a critical activity and the finish has to move by as much
    const probe = open.filter((a) => X(a).longest && !E.isMilestone(a)).sort((a, b) => X(a).es - X(b).es)[0];
    if (probe) { const q = copy(p), a = q.activities.find((x) => x.id === probe.id), cal = X(probe).cal; if (a.remaining != null) a.remaining += 600; a.duration += 600; let moved = 0; try { moved = cal.days(cal.W(E.schedule(q).finish) - cal.W(r.finish)); } catch (e) { moved = -1; }
      out.push({ n: 12, name: 'Critical path test', rule: 'A 600-day delay to a critical activity moves the finish by about as much', status: moved >= 570 ? 'pass' : 'fail', value: `${moved} days`, count: moved >= 570 ? 0 : 1, of: 1, items: moved >= 570 ? [] : [probe.id], why: moved >= 570 ? `Tested on ${probe.id}: the path to the finish is continuous.` : `Tested on ${probe.id}: something other than logic is holding the finish.` }); } else out.push({ n: 12, name: 'Critical path test', rule: 'A 600-day delay moves the finish by as much', status: 'skipped', value: 'no path', count: 0, of: 0, items: [], why: 'There is no unfinished critical activity to test.' });
    const cal = r.defaultCal, len = cal.days(cal.W(r.finish) - cal.W(r.dataDate)), goal = r.must != null ? r.must : p.baseline_info && E.isDate(p.baseline_info.finish) ? E.parse(p.baseline_info.finish).min + 17 * 60 : null;
    if (goal != null && len > 0) { const v = Math.round(((len + cal.days(cal.W(goal) - cal.W(r.finish))) / len) * 100) / 100; out.push({ n: 13, name: 'Critical path length index', rule: '0.95 or more', status: v >= 0.95 ? 'pass' : 'fail', value: v.toFixed(2), count: v >= 0.95 ? 0 : 1, of: 1, items: [], why: `How realistic the ${r.must != null ? 'contract' : 'baseline'} finish is: 1.00 is exactly on time, lower needs working faster than planned.` }); } else out.push({ n: 13, name: 'Critical path length index', rule: '0.95 or more', status: 'skipped', value: 'no target', count: 0, of: 0, items: [], why: 'Set a contract finish or a baseline to run this check.' });
    if (due.length) { const v = Math.round((based.filter((a) => X(a).done).length / due.length) * 100) / 100; out.push({ n: 14, name: 'Baseline execution index', rule: '0.95 or more', status: v >= 0.95 ? 'pass' : 'fail', value: v.toFixed(2), count: v >= 0.95 ? 0 : 1, of: 1, items: ids(due.filter((a) => !X(a).done)).slice(0, 200), why: 'Activities finished compared with the number the baseline had finished by now.' }); } else out.push({ n: 14, name: 'Baseline execution index', rule: '0.95 or more', status: 'skipped', value: based.length ? 'none due yet' : 'no baseline', count: 0, of: 0, items: [], why: based.length ? 'No baselined work was due before the data date.' : 'Set a baseline to run this check.' });
    return out;
  }

  /* ── construction sequence ──
   * Each rule: `then` work should be somewhere downstream of `first` work. Only names are read, so these are prompts to look, not findings.
   * `need: true` also asks whether the first item is missing altogether. */
  const RULES = [
    { first: /excavat|mass grading|\bdig\b/, then: /\bfootings?\b|\bfoundations?\b|pile cap|grade beam/, why: 'Foundations need the excavation open.' },
    { first: /under-?slab|underground (plumb|elec|mep|util)|under ?ground rough/, then: /slab[- ]on[- ]grade|\bsog\b|ground slab|pour .*slab.*grade/, why: 'Under-slab services are buried by the pour.' },
    { first: /(under-?slab|underground).*inspect|inspect.*(under-?slab|underground)/, then: /slab[- ]on[- ]grade|\bsog\b|ground slab/, why: 'Under-slab work normally has to be inspected before it is covered.', need: true },
    { first: /\bfootings?\b|\bfoundations?\b/, then: /(erect|install).*(steel|frame)|steel erect|structural steel|framing.*(wall|floor|roof)|wood frame/, not: /order|fabricat|submit|deliver|shop drawing|interior/, why: 'The frame stands on the foundations.' },
    { first: /steel erect|erect.*steel|structural steel/, then: /metal deck|roof deck|slab on (metal )?deck|elevated slab/, not: /order|fabricat|submit|deliver|shop drawing/, why: 'Deck goes on finished steel.' },
    { first: /\broof(ing)?\b|dry-?in|weather-?tight|watertight/, then: /(hang|install).*(drywall|gyp|board)|\bdrywall\b|gypsum board|plasterboard/, not: /submit|order|patch|deliver|roof ?top|roof deck|\brtu/, why: 'Board that gets wet has to come out again.' },
    { first: /(wall |interior |metal stud |stud )framing|frame (interior )?(walls|partitions)|metal studs?\b/, then: /in-?wall|wall rough|rough-?in/, not: /overhead|underground|under-?slab|submit|inspect/, why: 'In-wall services need the studs up.' },
    { first: /(in-?wall|rough-?in|wall close|cover|framing|mep).*inspect|inspect.*(in-?wall|rough|framing|cover)/, then: /(hang|install).*(drywall|gyp|board)|\bdrywall\b|gypsum board|close (up )?walls/, not: /submit|order|deliver|patch|tape|finish drywall/, why: 'Closing walls before the inspection risks opening them again.', need: true },
    { first: /(above|overhead).*(inspect)|ceiling.*inspect|inspect.*(above|overhead|ceiling)/, then: /ceiling tiles?|drop tile|acoustical tile|install .*\btiles?\b.*ceiling/, why: 'Above-ceiling work is normally inspected before tile goes in.', need: true },
    { first: /(tape|finish|hang).*(drywall|gyp|board)|\bdrywall\b|gypsum board/, then: /\bpaint/, not: /exterior|submit|touch|steel|site|order|prep/, why: 'Paint follows finished board.' },
    { first: /\bpaint|prime/, then: /\bcarpet|\blvt\b|resilient|finish floor|flooring/, not: /submit|order|deliver|sub ?floor|tile/, why: 'Finished floors are usually protected from painting by going in after it.' },
    { first: /(permanent|temporary conditioned|start-?up).*(power|air)|energi[sz]e|permanent power|hvac start/, then: /(balanc|\btab\b|commission)/, not: /submit|plan|kick/, why: 'Systems cannot be balanced or commissioned without power and air.' },
    { first: /balanc|\btab\b|commission|start-?up/, then: /certificate of occupancy|\bc of o\b|\btco\b|occupancy permit/, why: 'Occupancy normally follows working building systems.' },
    { first: /fire (alarm|marshal|sprinkler|protection).*(test|inspect|accept)|(test|inspect).*fire|final (building )?inspection/, then: /certificate of occupancy|\bc of o\b|\btco\b|occupancy permit|substantial completion/, why: 'Life-safety sign-off normally comes before occupancy.', need: true },
  ];
  const LONG_LEAD = [['switchgear or panels', /switch ?gear|switch ?board|transformer|\bmdp\b|electrical panel|panel ?boards?\b/], ['elevators', /elevator|\blift install/], ['rooftop or air handling units', /\brtus?\b|roof ?top unit|air handl|\bahus?\b|chiller|cooling tower/], ['a generator', /generator/], ['curtain wall or storefront', /curtain ?wall|storefront|window wall/], ['structural steel', /structural steel|steel erect|erect.*steel/], ['doors and hardware', /door hardware|install doors|doors and hardware|doors, frames/], ['casework', /casework|millwork/], ['joists or precast', /precast|bar joist/]];
  const BUY = /submit|procure|fabricat|order|deliver|purchas|lead time|shop drawing|release/;

  function construction(p, r) {
    r = r || E.schedule(p);
    const out = [], X = (a) => r.acts.get(a.id), work = p.activities.filter((a) => a.type !== 'loe' && a.type !== 'summary').map((a) => ({ a, n: lang().english(a.name).toLowerCase() })), open = work.filter(({ a }) => !X(a).done);
    const add = (level, title, items, why) => out.push({ level, title, items: items.slice(0, 200), why });
    const before = new Map(); // everything upstream of an activity
    const up = (id) => { if (before.has(id)) return before.get(id); const seen = new Set(), q = [id]; while (q.length) for (const l of r.into.get(q.pop())) if (!seen.has(l.from)) { seen.add(l.from); q.push(l.from); } before.set(id, seen); return seen; };
    if (p.links.length) for (const rule of RULES) {
      const firsts = work.filter(({ n }) => rule.first.test(n) && !BUY.test(n)), thens = open.filter(({ n, a }) => rule.then.test(n) && !rule.first.test(n) && !(rule.not && rule.not.test(n)) && !/inspect/.test(n) && !BUY.test(n) && !X(a).started);
      if (!thens.length) continue;
      if (!firsts.length) { if (rule.need) add('check', `No inspection found before ${thens[0].a.name.toLowerCase().slice(0, 60)}`, thens.map((t) => t.a.id), `${rule.why} Nothing in the schedule is named like that step.`); continue; }
      const loose = thens.filter(({ a }) => { const u = up(a.id), same = firsts.filter((f) => (f.a.wbs || '') === (a.wbs || '') && (f.a.area || '') === (a.area || '')); return !(same.length && same.some((f) => u.has(f.a.id))) && !firsts.some((f) => u.has(f.a.id)); });
      if (loose.length) add('check', `${loose[0].a.name} does not follow ${firsts[0].a.name}`, loose.map((t) => t.a.id), `${rule.why} There is no chain of logic between them.`);
    }
    for (const [what, re] of LONG_LEAD) { const use = open.filter(({ n, a }) => re.test(n) && !BUY.test(n) && !/inspect|demo|remov|tie-?in|test|pad\b|start-?up|commission/.test(n) && !X(a).started); if (use.length && !work.some(({ n }) => re.test(n) && BUY.test(n))) add('check', `No procurement shown for ${what}`, use.map((u) => u.a.id), 'Often a long-lead item. If the submittal, fabrication and delivery are not in the logic, a late order will not show.'); }
    if (open.length > 15) { if (!work.some(({ n }) => /punch|snag/.test(n))) add('info', 'No punch list activity', [], 'Punch work takes real time between the last trade and completion.'); if (!work.some(({ n, a }) => a.type === 'finish_milestone' && /complet|handover|turnover|occupan/.test(n))) add('info', 'No completion milestone', [], 'A finish milestone for substantial completion gives the contract date something to be measured against.'); }
    // logic that hangs: the start or the finish of the work is not tied to anything
    const tasks = open.filter(({ a }) => !E.isMilestone(a));
    const dangF = tasks.filter(({ a }) => { const o = r.out.get(a.id); return o.length && !o.some((l) => l.type === 'FS' || l.type === 'FF'); }), dangS = tasks.filter(({ a }) => { const i = r.into.get(a.id); return !X(a).started && i.length && !i.some((l) => l.type === 'FS' || l.type === 'SS'); });
    if (dangF.length) add('warning', `${s_(dangF.length, 'activity', 'activities')} whose finish drives nothing`, dangF.map((t) => t.a.id), 'Only the start is linked onward, so this work can run late with no effect on the schedule. Add a finish-to-finish or finish-to-start link.');
    if (dangS.length) add('warning', `${s_(dangS.length, 'activity', 'activities')} whose start is driven by nothing`, dangS.map((t) => t.a.id), 'Only the finish is linked, so making this work longer would make it start earlier.');
    const oos = []; for (const l of r.links) { const a = r.acts.get(l.from), b = r.acts.get(l.to); if (l.type === 'FS' && b.started && !a.spans && !b.spans && !(b.done && a.done && a.ef <= b.es + 1) && (!a.done ? true : a.cal.W(a.ef) > a.cal.W(b.es) + 1) && l.lag >= 0) oos.push(l.to); }
    if (oos.length) add('warning', `${s_(new Set(oos).size, 'activity', 'activities')} started out of sequence`, [...new Set(oos)], `Work began before its predecessor finished. The logic no longer describes how the job is being built. ${p.project.progress === 'override' ? 'Progress override is on, so that logic is being ignored.' : 'Retained logic is on, so the rest of the work waits for the predecessor.'}`);
    const stale = open.filter(({ a }) => { const x = X(a); return a.actual_start && !x.done && x.dur === 0 && !E.isMilestone(a); }); if (stale.length) add('warning', `${s_(stale.length, 'activity', 'activities')} with no work left but no finish date`, stale.map((t) => t.a.id), 'Record the actual finish.');
    const due = open.filter(({ a }) => { const x = X(a); return !x.started && a.baseline && a.baseline.start < E.day(r.dataDate); }); if (due.length) add('info', `${s_(due.length, 'activity', 'activities')} should have started by now`, due.map((t) => t.a.id), 'Their baseline start is before the data date and no actual start is recorded.');
    const summer = open.filter(({ a, n }) => { const x = X(a), m = +E.day(x.es).slice(5, 7); return /excavat|grading|asphalt|paving|exterior paint|roofing|masonry|site ?work|landscap/.test(n) && [12, 1, 2].includes(m); }); if (summer.length) add('info', `${s_(summer.length, 'weather-sensitive activity', 'weather-sensitive activities')} in December to February`, summer.map((t) => t.a.id), 'In a cold or wet climate, allow for lost days or winter protection. A weather allowance can be added to the calendar.');
    const noHol = p.calendars.filter((c) => c.hours_per_day < 24 && !c.holidays.length && !c.exceptions.length); if (noHol.length) add('info', `${s_(noHol.length, 'calendar')} with no holidays`, noHol.map((c) => c.name), 'Holidays and shutdowns quietly add days to the finish once they are entered.');
    return out;
  }
  function health(p) { const r = E.schedule(p), points = dcma(p, r), run = points.filter((x) => x.status !== 'skipped'); return { points, passed: run.filter((x) => x.status === 'pass').length, run: run.length, construction: construction(p, r), warnings: r.warnings }; }

  /* ── two versions of one schedule ── */
  /** What changed from `a` (earlier) to `b` (later), including the edits worth asking about. */
  function compare(first, b) {
    const { a, renumbered } = matchRenumbered(first, b), ra = E.schedule(a), rb = E.schedule(b), A = new Map(a.activities.map((x) => [x.id, x])), B = new Map(b.activities.map((x) => [x.id, x])), flags = [], moved = [], ch = { added: [], removed: [], renamed: [], duration: [], logic: [], constraints: [], calendars: [] };
    if (![...A.keys()].some((id) => B.has(id))) throw new ScheduleError('These two schedules share no activity IDs, and no activity names match, so they cannot be compared.');
    const lk = (l) => `${l.from} → ${l.to} ${l.type}`, LA = new Map(a.links.map((l) => [lk(l), l])), LB = new Map(b.links.map((l) => [lk(l), l]));
    for (const [id, x] of B) if (!A.has(id)) ch.added.push({ id, name: x.name });
    for (const [id, x] of A) if (!B.has(id)) ch.removed.push({ id, name: x.name, was: ra.acts.get(id).done ? 'complete' : ra.acts.get(id).critical ? 'critical' : 'not critical' });
    const cn = (x) => [x.constraint, x.constraint2].filter(Boolean).map((c) => `${C.CONSTRAINTS[c.type]} ${c.date}`.trim()).join(' and ') || 'none', dayOf = (d) => (d || '').slice(0, 10);
    for (const [id, x] of A) {
      const y = B.get(id); if (!y) continue; const p = ra.acts.get(id), q = rb.acts.get(id);
      if (x.name !== y.name) ch.renamed.push({ id, from: x.name, to: y.name }); if (Math.abs(x.duration - y.duration) > 1e-6) ch.duration.push({ id, name: y.name, from: x.duration, to: y.duration, critical: !!p.critical });
      if (cn(x) !== cn(y)) ch.constraints.push({ id, name: y.name, from: cn(x), to: cn(y) });
      const ca = a.calendars.find((c) => c.id === (x.calendar || a.project.default_calendar)), cb = b.calendars.find((c) => c.id === (y.calendar || b.project.default_calendar)); if (ca && cb && ca.name !== cb.name) ch.calendars.push({ id, name: y.name, from: ca.name, to: cb.name });
      const d = E.dayIndex(E.finishDay(q.ef)) - E.dayIndex(E.finishDay(p.ef)); moved.push({ id, name: y.name, from: E.finishDay(p.ef), to: E.finishDay(q.ef), days: d, float_from: p.tf, float_to: q.tf, critical_before: !!p.critical, critical_now: !!q.critical });
      for (const [k, w] of [['actual_start', 'start'], ['actual_finish', 'finish']]) { if (x[k] && dayOf(x[k]) !== dayOf(y[k])) flags.push({ level: 'high', id, what: `Recorded actual ${w} changed from ${dayOf(x[k])} to ${dayOf(y[k]) || 'blank'}`, why: 'History should not move once reported.' }); else if (!x[k] && y[k] && dayOf(y[k]) < E.day(ra.dataDate)) flags.push({ level: 'medium', id, what: `Actual ${w} of ${dayOf(y[k])} is earlier than the last data date`, why: 'It was reported as not yet happened in the earlier update.' }); }
      if (p.started && !p.done && !q.done && q.dur > p.dur + 1) flags.push({ level: 'medium', id, what: `Work left grew from ${p.cal.days(p.dur)} to ${q.cal.days(q.dur)} days`, why: 'The activity went backward since the last update.' });
      if (!q.started && y.duration < x.duration && p.tf <= 5) flags.push({ level: 'medium', id, what: `Shortened from ${x.duration} to ${y.duration} days before starting, with ${p.tf} days of float`, why: 'Cutting future critical durations can hide a delay. Ask what changed in crew or method.' });
    }
    for (const [k, l] of LB) { const o = LA.get(k); if (!o) { if (A.has(l.from) && A.has(l.to)) ch.logic.push({ change: 'added', link: k, lag: l.lag }); } else if (Math.abs(o.lag - l.lag) > 1e-6) ch.logic.push({ change: 'lag', link: k, from: o.lag, to: l.lag }); }
    for (const [k, l] of LA) if (!LB.has(k) && B.has(l.from) && B.has(l.to)) { const cl = ra.links.find((z) => z.link === l), drove = cl && ra.acts.get(l.to).longest && ra.acts.get(l.to).drivers.includes(cl); ch.logic.push({ change: 'removed', link: k, lag: l.lag, drove: !!drove }); if (drove && !rb.acts.get(l.to).done) flags.push({ level: 'high', id: l.to, what: `Link ${k} was removed, and it was driving the critical path`, why: 'Taking out driving logic moves the finish earlier on paper.' }); }
    for (const c of ch.constraints) if (/Mandatory|Start on 2|Finish on 2|or before/.test(c.to) && c.from !== c.to) flags.push({ level: 'medium', id: c.id, what: `New hard date: ${c.to}`, why: 'It can hold a date the logic no longer supports.' });
    for (const c of ch.removed) if (c.was === 'critical') flags.push({ level: 'high', id: c.id, what: 'A critical activity was deleted', why: 'Its scope needs to be somewhere else in the schedule.' });
    const fa = finishOf(ra), fb = finishOf(rb), pa = new Set([...ra.acts].filter(([, x]) => x.longest && !x.done).map(([id]) => id)), pb = [...rb.acts].filter(([, x]) => x.longest && !x.done).map(([id]) => id);
    flags.sort((x, y) => (x.level === y.level ? 0 : x.level === 'high' ? -1 : 1));
    let split = null; try { split = halfStep(a, b); } catch (e) { if (!(e instanceof ScheduleError)) throw e; }
    const eroded = moved.filter((m) => m.float_from != null && m.float_to != null && !rb.acts.get(m.id).done && !ra.acts.get(m.id).done), drop = eroded.map((m) => ({ id: m.id, name: m.name, from: m.float_from, to: m.float_to, change: Math.round((m.float_to - m.float_from) * 10) / 10 })), [was, now] = trend([{ name: 'a', project: a }]).concat(trend([{ name: 'b', project: b }]));
    const both = b.activities.filter((x) => A.has(x.id)), alike = both.filter((x) => x.name.trim().toLowerCase() === A.get(x.id).name.trim().toLowerCase()).length;
    return { was, now, unrelated: both.length > 2 && alike / both.length < 0.25, renumbered, float_lost: drop.filter((x) => x.change < 0).sort((x, y) => x.change - y.change), split, finish: { from: fa, to: fb, days: E.dayIndex(fb) - E.dayIndex(fa) }, data_date: { from: E.day(ra.dataDate), to: E.day(rb.dataDate) }, changes: ch, moved: moved.filter((m) => m.days).sort((x, y) => Math.abs(y.days) - Math.abs(x.days)), new_on_critical_path: pb.filter((id) => A.has(id) && !pa.has(id)), left_critical_path: [...pa].filter((id) => B.has(id) && !rb.acts.get(id).done && !pb.includes(id)), flags };
  }

  /** Split a move in the finish into what the work did and what the edits did (the half-step method). The earlier schedule is given
   *  only the later one's progress: actual dates, work left and data date. Whatever the finish does then came from the job. The rest
   *  came from changes to logic, durations, scope or calendars. */
  function halfStep(a, b) {
    const q = copy(a), later = new Map(b.activities.map((x) => [x.id, x])), ra = E.schedule(a), rb = E.schedule(b); let statused = 0;
    if (rb.dataDate < ra.dataDate) throw new ScheduleError('The earlier version has the later data date. Swap them round.');
    for (const x of q.activities) { const y = later.get(x.id); if (!y || E.spansOthers(x)) continue; for (const k of ['actual_start', 'actual_finish', 'resume', 'percent']) if (y[k] !== undefined) x[k] = y[k]; else delete x[k]; if (y.actual_start && !y.actual_finish && !E.isMilestone(x)) x.remaining = E.remainingDays(y); else delete x.remaining; if (y.actual_start || y.actual_finish) statused++; }
    q.project.data_date = b.project.data_date; const rm = E.schedule(q), [f0, f1, f2] = [ra, rm, rb].map(finishOf), i = E.dayIndex;
    return { from: f0, progress_only: f1, to: f2, by_progress: i(f1) - i(f0), by_edits: i(f2) - i(f1), statused };
  }

  /** Where the slip came from. Walks back along the work that carried the finish, and says how many days each piece lost (or won
   *  back) against its own baseline, both waiting to start and doing the work. The parts add up to the whole slip. */
  function slippage(p) {
    if (!p.baseline_info) throw new ScheduleError('Set a baseline first. Slippage is measured against it.');
    const r = E.schedule(p), dd = E.day(r.dataDate), X = (id) => r.acts.get(id), I = E.dayIndex, byId = new Map(p.activities.map((a) => [a.id, a])), live = p.activities.filter((a) => !E.spansOthers(a)), rows = [];
    // counted in working days on the project calendar: in calendar days, work that only crosses a weekend looks as if it slipped
    const r1 = (n) => Math.round(n * 10) / 10, wd = (u, v) => r1(r.defaultCal.days(r.defaultCal.W(u * E.DAY) - r.defaultCal.W(v * E.DAY)));
    const begin = (x, a) => E.day(a.type === 'finish_milestone' ? x.ef : x.es), end = (x, a) => (a.type === 'start_milestone' ? E.day(x.ef) : E.finishDay(x.ef));
    for (const a of live) { if (!a.baseline) continue; const x = X(a.id), s = wd(I(begin(x, a)), I(a.baseline.start)), f = wd(I(end(x, a)) + 1, I(a.baseline.finish) + 1), cal = x.cal, span = (u, v) => cal.days(cal.W(v) - cal.W(u));
      rows.push({ id: a.id, name: a.name, trade: a.trade, status: x.done ? 'complete' : x.started ? 'in progress' : 'not started', baseline_start: a.baseline.start, baseline_finish: a.baseline.finish, start: begin(x, a), finish: end(x, a), start_slip: s, finish_slip: f, own_slip: r1(f - s), late_days: I(end(x, a)) - I(a.baseline.finish), planned_days: E.isMilestone(a) ? 0 : a.baseline.duration, actual_days: E.isMilestone(a) || !x.done ? null : span(x.es, x.ef), critical: !!x.critical, total_float: x.done ? null : x.tf }); }
    const row = new Map(rows.map((x) => [x.id, x])), last = live.filter((a) => row.has(a.id)).reduce((m, a) => (!m || X(a.id).ef >= X(m.id).ef ? a : m), null); if (!last) throw new ScheduleError('No activity has baseline dates.');
    // done work has no computed driver, so the predecessor that ended last is taken as what it waited for
    const chain = [], seen = new Set(); let at = last.id; while (at && !seen.has(at)) { seen.add(at); chain.push(at); const x = X(at), before = r.into.get(at).filter((l) => !X(l.from).spans && !seen.has(l.from)); const l = !x.started && x.drivers.length ? x.drivers[0] : before.sort((u, v) => X(v.from).ef - X(u.from).ef)[0]; at = l && !X(l.from).spans ? l.from : null; }
    const steps = []; let carried = 0; for (const id of chain.reverse()) { const x = row.get(id); if (!x) { steps.push({ id, name: byId.get(id).name, trade: byId.get(id).trade, waiting: 0, working: 0, added: true }); continue; } steps.push({ id, name: x.name, trade: x.trade, waiting: r1(x.start_slip - carried), working: x.own_slip, status: x.status }); carried = x.finish_slip; }
    const work = rows.filter((x) => x.planned_days > 0), done = work.filter((x) => x.actual_days != null), rate = (l) => { const plan = l.reduce((t, x) => t + x.planned_days, 0); return plan ? Math.round((l.reduce((t, x) => t + x.actual_days, 0) / plan) * 100) / 100 : null; }, overall = done.length >= 3 ? rate(done) : null;
    const trades = [...new Set(work.map((x) => x.trade || 'No trade given'))].map((trade) => { const l = work.filter((x) => (x.trade || 'No trade given') === trade), d = l.filter((x) => x.actual_days != null), begun = l.filter((x) => x.status !== 'not started'); return { trade, activities: l.length, complete: d.length, started_late: begun.filter((x) => x.start_slip > 0).length, started: begun.length, days_lost: r1(begun.reduce((t, x) => t + Math.max(0, x.own_slip), 0)), pace: d.length >= 3 ? rate(d) : null }; }).sort((a, b) => b.days_lost - a.days_lost);
    // if the work left goes the way finished work went
    let at_pace = null; if (overall) { const q = copy(p), pace = new Map(trades.map((t) => [t.trade, t.pace])); for (const a of q.activities) { const x = X(a.id); if (x.done || x.spans || E.isMilestone(a)) continue; const k = pace.get(a.trade || 'No trade given') || overall; a.remaining = E.remainingDays(a) * k; if (!a.actual_start) a.duration = a.remaining; } at_pace = finishOf(E.schedule(q)); }
    const share = (key, by) => { const due = rows.filter((x) => x[key] < dd), hit = due.filter((x) => x.status === 'complete' || (key === 'baseline_start' && x.status !== 'not started')).filter((x) => x[by] <= x[key]); return { due: due.length, on_time: hit.length, percent: due.length ? Math.round((hit.length / due.length) * 100) : null }; };
    const s = summary(p, r);
    return { data_date: dd, finish: s.finish, baseline_finish: s.baseline_finish, slip: row.get(last.id).late_days, slip_working_days: row.get(last.id).finish_slip, through: last.id, chain: steps, activities: rows.filter((x) => x.finish_slip > 0 || x.start_slip > 0).sort((a, b) => b.own_slip - a.own_slip || b.finish_slip - a.finish_slip), trades, started_on_time: share('baseline_start', 'start'), finished_on_time: share('baseline_finish', 'finish'), pace: overall, finish_at_pace: at_pace };
  }

  /** The schedule as plain text, to paste into an AI chat that has no connection to the file. */
  function brief(p, limit = 400) {
    const r = E.schedule(p), s = summary(p, r), all = C.rows(p, r), open = (p.roadblocks || []).filter((b) => !b.cleared), plain = (v) => String(v ?? '').replace(/\|/g, '/');
    // too long to send whole: the unfinished work with the least room matters most, still shown in the order of the schedule
    const chosen = all.length <= limit ? null : new Set(all.slice().sort((a, b) => (a.status === 'complete') - (b.status === 'complete') || (a.total_float ?? 1e9) - (b.total_float ?? 1e9) || (a.start < b.start ? -1 : 1)).slice(0, limit).map((x) => x.id)), rows = chosen ? all.filter((x) => chosen.has(x.id)) : all;
    return [`Construction schedule: ${s.name}`, `Data date ${s.data_date}. Finish ${s.finish}.${s.contract_finish ? ` Contract finish ${s.contract_finish} (${s.days_late} days late).` : ''}${s.baseline_finish ? ` Baseline finish ${s.baseline_finish} (${s.slip_from_baseline} days slip).` : ''} ${s.percent_complete}% complete.`, 'Dates come from a critical path calculation. Durations are working days.', '', 'ID | name | days | predecessors | trade | start | finish | float | status', ...rows.map((x) => [x.id, x.name, x.duration, x.predecessors, x.trade, x.start, x.finish, x.total_float, x.status].map(plain).join(' | ')), ...(chosen ? [`(${all.length - limit} more not shown: finished work and the work with the most float)`] : []), ...(open.length ? ['', 'Open roadblocks:', ...open.map((b) => `${b.activity}: ${b.what}, needed by ${b.needed_by}`)] : [])].join('\n');
  }

  /** The headline figures of every version in data date order: how the finish and the float have moved, update by update. */
  function trend(list) {
    return list.map((v) => { const r = E.schedule(v.project), s = summary(v.project, r), open = v.project.activities.map((a) => r.acts.get(a.id)).filter((x) => !x.done && !x.spans && x.tf != null); return { name: v.name, data_date: s.data_date, finish: s.finish, contract_finish: s.contract_finish, days_late: s.days_late, percent_complete: s.percent_complete, activities: s.activities, critical: s.critical, near_critical: s.near_critical, average_float: open.length ? Math.round((open.reduce((t, x) => t + x.tf, 0) / open.length) * 10) / 10 : null }; })
      .sort((a, b) => (a.data_date < b.data_date ? -1 : 1)).map((v, i, l) => ({ ...v, moved: i ? E.dayIndex(v.finish) - E.dayIndex(l[i - 1].finish) : 0 }));
  }

  /** An activity that kept its name but got a new ID is the same work. Gives the earlier schedule the later one's IDs, where the name
   *  points to one activity only on each side. */
  function matchRenumbered(a, b) {
    const inA = new Set(a.activities.map((x) => x.id)), inB = new Set(b.activities.map((x) => x.id)), key = (x) => x.name.trim().toLowerCase().replace(/\s+/g, ' '), lone = (l) => { const m = new Map(); for (const x of l) m.set(key(x), m.has(key(x)) ? null : x.id); return m; }, A = lone(a.activities.filter((x) => !inB.has(x.id))), B = lone(b.activities.filter((x) => !inA.has(x.id))), to = new Map(); for (const [n, id] of A) if (id && B.get(n)) to.set(id, B.get(n));
    if (!to.size) return { a, renumbered: [] }; const q = copy(a); for (const x of q.activities) if (to.has(x.id)) x.id = to.get(x.id); for (const l of q.links) { l.from = to.get(l.from) || l.from; l.to = to.get(l.to) || l.to; } return { a: q, renumbered: [...to].map(([from, id]) => ({ from, to: id })) };
  }

  /** The same split for every period between a run of updates, oldest first. `list` holds { name, project }. */
  function periods(list) {
    if (list.length < 2) throw new ScheduleError('Give two or more versions of the schedule.'); const at = (v) => v.project.project.data_date || v.project.project.start, order = [...list].sort((x, y) => (at(x) < at(y) ? -1 : at(x) > at(y) ? 1 : 0));
    return order.slice(1).map((v, i) => ({ earlier: order[i].name, later: v.name, from_date: at(order[i]).slice(0, 10), to_date: at(v).slice(0, 10), ...halfStep(matchRenumbered(order[i].project, v.project).a, v.project) }));
  }

  /* ── the weekly plan ── */
  /** How many promises were kept, week by week, and why the rest were not. */
  function reliability(p) {
    const weeks = (p.weekly || []).map((w) => { const judged = w.items.filter((x) => x.done !== null), kept = judged.filter((x) => x.done).length; return { week: w.week, promised: w.items.length, judged: judged.length, kept, ppc: judged.length ? Math.round((kept / judged.length) * 100) : null }; }), reasons = {}, trades = {};
    for (const w of p.weekly || []) for (const x of w.items) if (x.done !== null) { const t = (trades[x.trade || 'No trade given'] = trades[x.trade || 'No trade given'] || { judged: 0, kept: 0 }); t.judged++; if (x.done) t.kept++; else reasons[x.reason] = (reasons[x.reason] || 0) + 1; }
    const judged = weeks.reduce((t, w) => t + w.judged, 0), kept = weeks.reduce((t, w) => t + w.kept, 0);
    return { weeks, judged, kept, ppc: judged ? Math.round((kept / judged) * 100) : null, reasons: Object.entries(reasons).sort((a, b) => b[1] - a[1]).map(([reason, count]) => ({ reason, count })), trades: Object.entries(trades).map(([trade, t]) => ({ trade, ...t, ppc: Math.round((t.kept / t.judged) * 100) })).sort((a, b) => a.ppc - b.ppc) };
  }

  /* ── how likely is the finish? ── */
  /** Runs the schedule many times with durations drawn between low and high percent of plan (triangular, peak at plan). Crews in one
   *  trade tend to have good and bad runs together, so `together` percent of draws are shared across a trade: treating every activity
   *  as independent makes the finish look far more certain than it is. The draws are fixed, so the same inputs give the same answer
   *  as long as `budget` (ms) does not cut the runs short; `runs` says how many were done. */
  function risk(p, o = {}) {
    const low = o.low == null ? 90 : +o.low, high = o.high == null ? 130 : +o.high, share = (o.together == null ? 50 : +o.together) / 100, want = Math.min(5000, Math.max(100, o.runs || 1000));
    if (!(low > 0 && low <= 100 && high >= 100 && high <= 500)) throw new ScheduleError('The best case must be 1 to 100% of plan, and the worst case 100 to 500%.'); if (!(share >= 0 && share <= 1)) throw new ScheduleError('The shared part must be 0 to 100%.');
    const base = E.schedule(p), q = copy(p), live = q.activities.filter((a) => { const x = base.acts.get(a.id); return !x.done && !x.spans && x.dur > 0; }), plan = new Map(live.map((a) => [a.id, E.remainingDays(a)])); if (!live.length || low === high) throw new ScheduleError(live.length ? 'Give a range: the best and worst case are the same.' : 'There is no unfinished work to test.');
    let seed = 20260302; const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const lo = low / 100, hi = high / 100, peak = (1 - lo) / (hi - lo), tri = (u) => (u < peak ? lo + Math.sqrt(u * (hi - lo) * (1 - lo)) : hi - Math.sqrt((1 - u) * (hi - lo) * (hi - 1)));
    const ends = [], hits = new Map(live.map((a) => [a.id, 0])), t0 = Date.now(), limit = o.budget || 4000;
    while (ends.length < want && (ends.length < 100 || Date.now() - t0 < limit)) { const day_ = new Map(); for (const a of live) { const k = a.trade || a.id; if (!day_.has(k)) day_.set(k, rnd()); const own = rnd(), f = tri(rnd() < share ? day_.get(k) : own); a.remaining = plan.get(a.id) * f; if (!a.actual_start) a.duration = a.remaining; } const r = E.schedule(q, base.cals); ends.push(E.dayIndex(finishOf(r))); for (const a of live) if (r.acts.get(a.id).longest) hits.set(a.id, hits.get(a.id) + 1); }
    ends.sort((x, y) => x - y); const n = ends.length, at = (f) => E.fromIndex(ends[Math.min(n - 1, Math.ceil(f * n) - 1)]), by = (d) => Math.round((ends.filter((e) => e <= E.dayIndex(d)).length / n) * 100), planned = finishOf(base), must = p.project.must_finish.slice(0, 10), names = new Map(p.activities.map((a) => [a.id, a.name]));
    const wide = Math.max(1, Math.ceil((ends[n - 1] - ends[0] + 1) / 24)), bins = []; for (let d = ends[0]; d <= ends[n - 1]; d += wide) bins.push({ from: E.fromIndex(d), to: E.fromIndex(d + wide - 1), share: Math.round((ends.filter((e) => e >= d && e < d + wide).length / n) * 1000) / 10 });
    return { runs: n, low, high, together: Math.round(share * 100), planned, chance_planned: by(planned), contract: must, chance_contract: must ? by(must) : null, p10: at(0.1), p50: at(0.5), p80: at(0.8), p90: at(0.9), bins, drivers: [...hits].map(([id, h]) => ({ id, name: names.get(id), on_path: Math.round((h / n) * 100) })).filter((d) => d.on_path > 0).sort((a, b) => b.on_path - a.on_path) };
  }

  /* ── work by location ── */
  /** Where each trade is and when, and where two trades are planned in one place on the same days with no link between them. */
  function locations(p) {
    const r = E.schedule(p), order = [], items = [], names = new Map(p.activities.map((a) => [a.id, a.name]));
    for (const a of p.activities) { if (!a.area || E.isMilestone(a) || E.spansOthers(a)) continue; if (!order.includes(a.area)) order.push(a.area); const x = r.acts.get(a.id); items.push({ id: a.id, name: a.name, trade: a.trade, area: a.area, es: x.es, ef: x.ef, start: E.day(x.es), finish: E.finishDay(x.ef), done: x.done, critical: x.critical }); }
    const linked = new Set(p.links.flatMap((l) => [`${l.from}\u0000${l.to}`, `${l.to}\u0000${l.from}`])), clashes = []; for (const area of order) { const l = items.filter((i) => i.area === area && !i.done).sort((a, b) => a.es - b.es); for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length && l[j].es < l[i].ef; j++) if (l[i].trade !== l[j].trade && !linked.has(`${l[i].id}\u0000${l[j].id}`) && clashes.length < 500) clashes.push({ area, a: l[i].id, b: l[j].id, a_name: names.get(l[i].id), b_name: names.get(l[j].id), from: l[j].start, to: E.finishDay(Math.min(l[i].ef, l[j].ef)) }); }
    return { areas: order, items, clashes, unplaced: p.activities.filter((a) => a.type === 'task' && !a.area).length };
  }

  /* ── the look-ahead ── */
  /** Work in the next few weeks, with what has to be true before each activity can start. */
  function lookahead(p, weeks, from) {
    const r = E.schedule(p), a = from ? E.dayIndex(from) : Math.floor(r.dataDate / E.DAY), b = a + (weeks || 3) * 7, names = new Map(p.activities.map((x) => [x.id, x]));
    if (!Number.isFinite(a)) throw new ScheduleError('That start date could not be read.');
    const rows = C.rows(p, r).filter((x) => x.status !== 'complete' && x.type !== 'loe' && x.type !== 'summary' && E.dayIndex(x.start) < b && E.dayIndex(x.finish) >= a).sort((x, y) => (x.start < y.start ? -1 : x.start > y.start ? 1 : x.total_float - y.total_float))
      .map((x) => { const cal = r.acts.get(x.id).cal, first = Math.max(a, x.status === 'in progress' ? a : E.dayIndex(x.start)), last = E.dayIndex(x.finish); return { ...x, working: Array.from({ length: b - a }, (_, i) => a + i >= first && a + i <= last && (cal.works(a + i) || E.isMilestone(x))), roadblocks: (p.roadblocks || []).filter((b) => b.activity === x.id && !b.cleared), waiting_on: r.into.get(x.id).filter((l) => !r.acts.get(l.from).done && l.type === 'FS').map((l) => ({ id: l.from, name: names.get(l.from).name, finish: E.finishDay(r.acts.get(l.from).ef) })) }; });
    const trades = {}; for (const x of rows) if (x.trade) (trades[x.trade] = trades[x.trade] || []).push(x.id);
    return { from: E.fromIndex(a), to: E.fromIndex(b - 1), days: Array.from({ length: b - a }, (_, i) => ({ date: E.fromIndex(a + i), works: r.defaultCal.works(a + i) })), rows, trades };
  }

  /* ── time impact ── */
  /** What a delay does: a delay activity is put into the logic in front of the work it holds up, and the schedule is recalculated.
   *  o = { name, days, holds: [ids], after: id?, starts: date?, calendar_days?: true } */
  function timeImpact(p, o) {
    const days = +o.days; if (!(days > 0 && days <= 2000)) throw new ScheduleError('Give the delay in days, more than zero.');
    const holds = (Array.isArray(o.holds) ? o.holds : [o.holds]).filter(Boolean).map((id) => C.get(p, id)); if (!holds.length) throw new ScheduleError('Say which activity the delay holds up.');
    const before = E.schedule(p), q = copy(p);
    for (const h of holds) { const x = before.acts.get(h.id); if (x.done) throw new ScheduleError(`${h.id} is already finished, so a new delay cannot hold it up.`); if (E.spansOthers(h)) throw new ScheduleError(`${h.id} takes its dates from other work. Choose the work itself.`); }
    let id = 'DELAY-1', n = 1; while (q.activities.some((a) => a.id === id)) id = `DELAY-${++n}`;
    let calendar = holds[0].calendar; if (o.calendar_days) { let c = q.calendars.find((k) => k.hours_per_day === 24 && !k.holidays.length); if (!c) { c = { id: 'all-days', name: 'Every day', hours_per_day: 24, week: C.weekOf(E.DAYS, [['00:00', '24:00']]), holidays: [], exceptions: [] }; q.calendars.push(c); } calendar = c.id; }
    const d = { id, name: C.text(o.name, 300) || 'Delay', type: 'task', wbs: holds[0].wbs, calendar, duration: days, trade: '', percent: 0 };
    if (o.starts) { if (!E.isDate(o.starts)) throw new ScheduleError('The delay start is not a date.'); if (E.dayIndex(o.starts) < E.dayIndex(E.day(before.dataDate))) throw new ScheduleError(`The delay starts before the data date (${E.day(before.dataDate)}). Use the update from just before the event, so the delay is measured against the plan at that time.`); d.constraint = { type: 'SNET', date: o.starts }; }
    q.activities.push(d);
    const preds = o.after ? [{ from: C.get(p, o.after).id, type: 'FS', lag: 0 }] : o.starts ? [] : p.links.filter((l) => l.to === holds[0].id).map((l) => ({ from: l.from, type: l.type === 'SS' ? 'SS' : 'FS', lag: l.type === 'SS' || l.type === 'FS' ? l.lag : 0, ...(l.elapsed ? { elapsed: true } : {}) }));
    for (const l of preds) if (!holds.some((h) => h.id === l.from)) q.links.push({ ...l, to: id }); for (const h of holds) q.links.push({ from: id, to: h.id, type: 'FS', lag: 0 });
    let after = E.schedule(q);
    // under progress override, work already begun ignores its predecessors, so it is held by a resume date instead
    if (p.project.progress === 'override') { const begun = holds.filter((h) => h.actual_start); if (begun.length) { for (const h of begun) q.activities.find((a) => a.id === h.id).resume = E.iso(after.acts.get(id).ef); after = E.schedule(q); } }
    const f0 = finishOf(before), f1 = finishOf(after), cal = before.defaultCal, i0 = E.dayIndex(f0), i1 = E.dayIndex(f1), x = after.acts.get(id);
    const moved = p.activities.map((a) => ({ id: a.id, name: a.name, days: E.dayIndex(E.finishDay(after.acts.get(a.id).ef)) - E.dayIndex(E.finishDay(before.acts.get(a.id).ef)), float_before: before.acts.get(a.id).tf, float_after: after.acts.get(a.id).tf })).filter((m) => m.days > 0).sort((a, b) => b.days - a.days);
    const nowCritical = p.activities.filter((a) => { const u = before.acts.get(a.id), v = after.acts.get(a.id); return !v.done && v.longest && !u.longest; }).map((a) => a.id), float0 = Math.min(...holds.map((h) => before.acts.get(h.id).tf));
    return { name: d.name, delay: days, unit: o.calendar_days ? 'calendar days' : 'working days', holds: holds.map((h) => h.id), delay_start: E.day(x.es), delay_finish: E.finishDay(x.ef), finish_before: f0, finish_after: f1, calendar_days: i1 - i0, working_days: cal.countDays(i0 + 1, i1 + 1), float_before: float0, critical: i1 > i0, moved, now_critical: nowCritical, project: q, id,
      text: i1 > i0 ? `The ${days}-day delay moves the finish from ${f0} to ${f1}: ${s_(i1 - i0, 'calendar day')} (${s_(cal.countDays(i0 + 1, i1 + 1), 'working day')}).` : `The finish stays at ${f0}. The ${days}-day delay is absorbed by float (${float0} days were available).` };
  }

  /** Planned against actual, week by week, weighted by working time. */
  function curve(p) {
    const r = E.schedule(p), live = p.activities.filter((a) => a.duration > 0 && !E.spansOthers(a)), based = live.length > 0 && live.every((a) => a.baseline), at = (t, s, f, w) => (t >= f ? w : t <= s ? 0 : (w * (t - s)) / (f - s));
    let lo = Math.floor(r.start / E.DAY), hi = Math.ceil(r.finish / E.DAY); if (based) for (const a of live) { lo = Math.min(lo, E.dayIndex(a.baseline.start)); hi = Math.max(hi, E.dayIndex(a.baseline.finish) + 1); }
    const step = Math.max(7, Math.ceil((hi - lo) / 300) * 7), total = live.reduce((t, a) => t + r.acts.get(a.id).cal.minutes(a.duration), 0) || 1, out = [];
    for (let i = lo; ; i += step) { const d = Math.min(i, hi); let plan = 0, now = 0; const t = d * E.DAY; for (const a of live) { const x = r.acts.get(a.id), w = x.cal.minutes(a.duration), did = x.done ? w : x.started ? Math.max(0, w - x.dur) : 0; if (based) plan += at(d, E.dayIndex(a.baseline.start), E.dayIndex(a.baseline.finish) + 1, w);
        now += x.done ? at(t, x.es, x.ef, w) : (x.started ? at(t, x.es, Math.max(x.es + 1, r.dataDate), did) : 0) + at(t, x.rs, Math.max(x.rs + 1, x.ef), w - did); } out.push({ date: E.fromIndex(d), planned: based ? Math.round((plan / total) * 1000) / 10 : null, actual: Math.round((now / total) * 1000) / 10, forecast: t > r.dataDate }); if (d >= hi) break; }
    return out;
  }

  /** The time side of an OpenChangeOrder file: events that ask for days, ready to test. */
  function changeEvents(raw) {
    if (!raw || !Array.isArray(raw.events) || !raw.project) throw new ScheduleError('That is not an OpenChangeOrder file.');
    return raw.events.filter((e) => e && e.status !== 'void').map((e) => ({ id: C.text(e.event_number, 40), name: `${C.text(e.event_number, 40)} ${C.text(e.title, 240)}`.trim(), days: Math.min(2000, +(e.approved_days != null ? e.approved_days : e.estimated_days) || 0), date: E.isDate(e.event_date) ? e.event_date : '', status: C.text(e.status, 30) })).filter((e) => e.days > 0);
  }

  return { summary, dcma, construction, health, compare, lookahead, halfStep, periods, brief, slippage, trend, matchRenumbered, reliability, risk, locations, timeImpact, curve, changeEvents, RULES };
});
