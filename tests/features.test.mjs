import test from 'node:test';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const E = require('../src/engine.js'), C = require('../src/core.js'), F = require('../src/formats.js'), A = require('../src/analyze.js'), T = require('../src/templates.js'), X = require('../src/xlsx.js');
const bytes = (s) => new TextEncoder().encode(s), dates = (p) => Object.fromEntries(C.rows(p).map((r) => [r.id, `${r.start}/${r.finish}`]));
const ex = T.example(), point = (h, n) => h.points.find((x) => x.n === n);

test('predecessors are read the way people write them', () => {
  const ids = ['A1000', 'A100', 'MEP-1', '5', 'L2-FS'], one = (s) => C.parsePreds(s, ids)[0];
  assert.deepEqual(one('a1000'), { from: 'A1000', type: 'FS', lag: 0 }); assert.deepEqual(one('A100SS+3d'), { from: 'A100', type: 'SS', lag: 3 }); assert.deepEqual(one('5FS-1 wk'), { from: '5', type: 'FS', lag: -5 });
  assert.deepEqual(one('MEP-1 FF + 2 days'), { from: 'MEP-1', type: 'FF', lag: 2 }); assert.deepEqual(one('5+7ed'), { from: '5', type: 'FS', lag: 7, elapsed: true }); assert.equal(one('L2-FS').from, 'L2-FS'); assert.equal(one('A1000: FS').from, 'A1000');
  assert.throws(() => one('A999'), /does not match/); assert.throws(() => one('A1000+x'), /lag/);
});
test('a line of plain words becomes an activity', () => {
  const p = T.create('fitout', { start: '2026-03-02' }); assert.deepEqual(C.quick(p, 'Hang drywall L2, 5d, after A1400 and A1360, Drywall'), { name: 'Hang drywall L2', duration: 5, trade: 'Drywall', predecessors: 'A1400, A1360' });
  assert.equal(C.quick(p, 'Owner walk, milestone').type, 'finish_milestone'); assert.equal(C.quick(p, 'Steel, 3 weeks').duration, 15);
});
test('removing an activity joins the chain across it', () => {
  const p = T.create('fitout', { start: '2026-03-02' }), n = p.links.length; const { joined } = C.removeActivity(p, 'A1420'); assert.equal(joined, 1); assert.equal(p.links.length, n - 1); assert.match(C.formatPreds(p, 'A1430'), /A1410/);
});
test('progress has to make sense', () => {
  const p = T.create('fitout', { start: '2026-03-02' }); C.setDataDate(p, '2026-04-01');
  assert.throws(() => C.setProgress(p, 'A1010', { percent: 50 }), /needs an actual start/); assert.throws(() => C.setProgress(p, 'A1010', { actual_start: '2026-03-10', actual_finish: '2026-03-05' }), /before the actual start/); assert.throws(() => C.setProgress(p, 'A1010', { actual_start: '2026-04-02' }), /after the data date/);
  assert.equal(C.setProgress(p, 'A1010', { actual_start: '2026-03-03', remaining: 5 }).percent, 75);
});
test('a weather allowance is spread over the working days and can be replaced', () => {
  const p = C.blank({ start: '2026-01-05' }), n = C.planWeather(p, '5day', { 1: 4, 2: 3 }, '2026-01-01', '2026-03-31'); assert.equal(n, 7); assert.equal(C.planWeather(p, '5day', { 1: 2 }, '2026-01-01', '2026-01-31'), 2); assert.equal(p.calendars[0].exceptions.length, 2);
});

test('Primavera: calendars, codes, resources, constraints and a second project', () => {
  const cal = '(0||CalendarData()((0||DaysOfWeek()((0||1()())(0||2()((0||0(s|07:00|f|17:00)())))(0||3()((0||0(s|07:00|f|17:00)())))(0||4()((0||0(s|07:00|f|17:00)())))(0||5()((0||0(s|07:00|f|17:00)())))(0||6()())(0||7()())))(0||Exceptions()((0||0(d|46084)())))))';
  const xer = ['ERMHDR\t19.12', '%T\tPROJECT', '%F\tproj_id\tproj_short_name\tclndr_id\tlast_recalc_date\tplan_start_date', '%R\t1\tMAIN\t9\t2026-03-02 00:00\t2026-03-02 07:00', '%R\t2\tOTHER\t9\t2026-03-02 00:00\t2026-03-02 07:00', '%T\tCALENDAR', '%F\tclndr_id\tclndr_name\tday_hr_cnt\tclndr_data', `%R\t9\tFour tens\t10\t${cal}`,
    '%T\tACTVTYPE', '%F\tactv_code_type_id\tactv_code_type', '%R\t1\tResponsibility', '%T\tACTVCODE', '%F\tactv_code_id\tactv_code_type_id\tactv_code_name', '%R\t5\t1\tJosé Steel', '%T\tTASK', '%F\ttask_id\tproj_id\tclndr_id\ttask_code\ttask_name\ttask_type\tstatus_code\ttarget_drtn_hr_cnt\tremain_drtn_hr_cnt\tcstr_type\tcstr_date',
    '%R\t10\t1\t9\tA\tOne\tTT_Task\tTK_NotStart\t30\t30\t\t', '%R\t11\t1\t9\tB\tTwo\tTT_Task\tTK_NotStart\t10\t10\tCS_MEOB\t2026-03-09 17:00', '%R\t12\t2\t9\tC\tThree\tTT_Task\tTK_NotStart\t10\t10\t\t', '%T\tTASKPRED', '%F\ttask_id\tpred_task_id\tpred_type\tlag_hr_cnt', '%R\t11\t10\tPR_FS\t10', '%R\t11\t12\tPR_FS\t0', '%T\tTASKACTV', '%F\ttask_id\tactv_code_type_id\tactv_code_id', '%R\t10\t1\t5', '%E'].join('\r\n');
  const raw = new Uint8Array([...xer].map((c) => c.charCodeAt(0))), { project: p, notes } = F.readXer(raw); // Windows-1252 bytes
  assert.equal(p.calendars[0].holidays[0].date, '2026-03-03'); assert.equal(p.activities[0].duration, 3); assert.equal(p.activities[0].trade, 'José Steel'); assert.deepEqual(p.activities[1].constraint, { type: 'FNLT', date: '2026-03-09' }); assert.equal(p.links[0].lag, 1);
  assert.deepEqual(dates(p), { A: '2026-03-02/2026-03-05', B: '2026-03-10/2026-03-10' }); assert.match(notes.join(' '), /2 projects/); assert.match(notes.join(' '), /1 link to other projects was left out/); assert.equal(F.readXer(raw, { project: 'OTHER' }).project.activities[0].id, 'C'); assert.throws(() => F.readXer(raw, { project: 'NOPE' }), /It has: MAIN, OTHER/);
  assert.deepEqual(dates(F.readXer(F.writeXer(p).bytes).project), dates(p)); assert.equal(F.readXer(F.writeXer(p).bytes).project.activities[0].trade, 'José Steel');
});
test('Microsoft Project: elapsed lag, summary logic, percent lag, manual and inactive tasks', () => {
  const t = (uid, name, level, days, extra = '') => `<Task><UID>${uid}</UID><Name>${name}</Name><OutlineLevel>${level}</OutlineLevel><Duration>PT${days * 8}H0M0S</Duration>${extra}</Task>`, l = (u, type, lag, fmt) => `<PredecessorLink><PredecessorUID>${u}</PredecessorUID><Type>${type}</Type><LinkLag>${lag}</LinkLag><LagFormat>${fmt}</LagFormat></PredecessorLink>`;
  const xml = `<?xml version="1.0"?><Project xmlns="http://schemas.microsoft.com/project"><Title>Pour &amp; strip</Title><StartDate>2026-05-20T08:00:00</StartDate><MinutesPerDay>480</MinutesPerDay><Tasks>${t(1, 'Slab', 1, 0, '<Summary>1</Summary>')}${t(2, 'Pour', 2, 2)}${t(3, 'Joints', 2, 1, l(2, 1, 0, 7))}${t(4, 'Strip', 1, 1, l(2, 1, 100800, 8))}${t(5, 'After slab', 1, 4, '<Manual>1</Manual>' + l(1, 1, 0, 7))}${t(6, 'Half', 1, 1, l(5, 3, 50, 19))}${t(7, 'Off', 1, 1, '<Active>0</Active>')}</Tasks></Project>`;
  const { project: p, notes } = F.readMsp(xml), d = dates(p); assert.equal(p.project.name, 'Pour & strip'); assert.equal(d[4], '2026-05-29/2026-05-29'); assert.equal(d[5].slice(0, 10), '2026-05-25'); assert.equal(d[6].slice(0, 10), '2026-05-27'); assert.equal(p.activities.length, 5);
  assert.match(notes.join(' '), /1 link on summary rows/); assert.match(notes.join(' '), /1 manually scheduled/); assert.match(notes.join(' '), /1 inactive/);
});
test('Excel and CSV: P6 and Project style headings, actual dates, row links', async () => {
  const { project: p } = F.readRows([['Project: X'], ['Activity ID', 'Activity Name', 'Original Duration', 'Start', 'Finish', 'Predecessors', 'Activity % Complete'], ['A1', 'Dig', '5', '02-Mar-26 A', '06-Mar-26 A', '', '100%'], ['A2', 'Pour', '3', '09-Mar-26 A', '12-Mar-26', 'A1', '33%'], ['A3', 'Backfill', '2d', '13-Mar-26*', '', 'A2FS+1d', '0%']]);
  assert.equal(p.activities[0].actual_finish, '2026-03-06'); assert.equal(p.activities[1].percent, 33); assert.equal(p.links.length, 2); assert.equal(p.project.data_date, '2026-03-10');
  const csv = await F.open(bytes('ID;Task Name;Duration;Predecessors\n1;Demo;1 wk;\n2;Frame;"2 wks";1SS+2 days\n'), 'x.csv'); assert.equal(csv.project.activities[1].duration, 10); assert.deepEqual(csv.project.links[0], { from: '1', to: '2', type: 'SS', lag: 2 });
  const flat = F.readRows([['Task', 'Start', 'End'], ['Demo', '13/3/2026', '17/3/2026'], ['Frame', '18/3/2026', '20/3/2026']]); assert.equal(dates(flat.project).A1010, '2026-03-18/2026-03-20'); assert.match(flat.notes.join(' '), /list of dates, not yet a schedule/);
  assert.equal(F.anyDate(46083).date, '2026-03-02'); assert.equal(F.anyDate('Mon 3/2/26').date, '2026-03-02'); assert.equal(F.anyDate('Mar 2, 2026').date, '2026-03-02');
});
test('the example survives every format, statused and with a baseline', async () => {
  const want = dates(ex); for (const [b, n] of [[F.writeXer(ex).bytes, 'a.xer'], [F.writeMsp(ex).bytes, 'a.xml'], [bytes(JSON.stringify(ex)), 'a.schedule.json']]) assert.deepEqual(dates((await F.open(b, n)).project), want, n);
  const m = (await F.open(F.writeMsp(ex).bytes, 'a.xml')).project; assert.deepEqual(m.activities.find((a) => a.id === 'A1300').baseline, ex.activities.find((a) => a.id === 'A1300').baseline);
  const sheet = (await X.read(F.writeXlsx(ex)))[0].rows; assert.equal(sheet.length, ex.activities.length + 1); assert.match(F.writeIcs(ex), /SUMMARY:A1730 Substantial completion/);
});
test('hostile files are refused or made harmless', async () => {
  await assert.rejects(F.open(bytes('<?xml version="1.0"?><!DOCTYPE a [<!ENTITY x "y">]><Project/>'), 'a.xml'), /entities/); await assert.rejects(F.open(bytes('<Project><Tasks>'), 'a.xml'), /cut short/); await assert.rejects(F.open(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]), 'a.mpp'), /That file is damaged/); await assert.rejects(F.open(bytes('%PDF-1.7'), 'a.pdf'), /not its logic/); await assert.rejects(F.open(bytes('<APIBusinessObjects/>'), 'a.xml'), /no project in it/);
  const p = C.blank({ start: '2026-03-02' }); C.addActivity(p, { name: '=HYPERLINK("http://x")' }); assert.match(F.writeCsv(p), /'=HYPERLINK/); assert.doesNotMatch(F.writeMsp({ ...p, project: { ...p.project, name: '<x>' } }).bytes.toString(), /<x>/);
  assert.throws(() => C.clean({ format: 'openschedule', calendars: [{ id: 'a', week: { mon: [['08:00', '12:00'], ['11:00', '13:00']] } }] }), /overlap/); assert.throws(() => C.clean({ ...ex, activities: [ex.activities[0], ex.activities[0]] }), /share the ID/);
});

test('health: the starter templates are clean, and each fault is caught', () => {
  for (const k of Object.keys(T.LIST)) { const h = A.health(T.create(k, { start: '2026-03-02' })); assert.deepEqual(h.points.filter((x) => x.status === 'fail' && ![6, 8].includes(x.n)).map((x) => x.name), [], k); assert.deepEqual(h.construction.filter((x) => x.level !== 'info').map((x) => x.title), [], k); }
  const p = T.create('fitout', { start: '2026-03-02' }); C.setPreds(p, 'A1410', 'A1300'); C.removeActivity(p, 'A1370'); C.removeActivity(p, 'A1110'); C.removeActivity(p, 'A1100'); C.updateActivity(p, 'A1500', { constraint: { type: 'MF', date: '2026-06-01' } });
  p.links = p.links.filter((l) => l.to !== 'A1640'); const h = A.health(p), t = h.construction.map((x) => x.title).join('\n');
  assert.match(t, /Hang drywall does not follow In-wall rough-in inspection/); assert.match(t, /No inspection found before install ceiling tile/); assert.match(t, /No procurement shown for switchgear or panels/); assert.equal(point(h, 7).status, 'fail'); assert.ok(point(h, 1).items.includes('A1640')); assert.match(h.warnings[0], /mandatory/);
});
test('health: update checks use the baseline and data date', () => {
  const h = A.health(ex); assert.equal(point(h, 14).status, 'fail'); assert.ok(+point(h, 13).value < 1); assert.equal(point(h, 12).status, 'pass'); assert.equal(point(h, 9).status, 'pass');
  const p = structuredClone(ex); p.activities.find((a) => a.id === 'A1300').actual_start = '2026-06-01'; assert.deepEqual(point(A.health(p), 9).items, ['A1300']);
  const o = structuredClone(ex); Object.assign(o.activities.find((a) => a.id === 'A1410'), { actual_start: '2026-05-01', remaining: 6 }); assert.match(A.health(o).construction.map((x) => x.title).join(), /1 activity started out of sequence/);
});
test('comparing updates finds the edits worth asking about', () => {
  const b = structuredClone(ex); b.activities.find((a) => a.id === 'A1200').actual_finish = '2026-04-10'; C.updateActivity(b, 'A1420', { duration: 4 }); C.setPreds(b, 'A1360', 'A1340'); C.addActivity(b, { id: 'NEW', name: 'Extra', duration: 1, predecessors: 'A1500' });
  const c = A.compare(ex, b), f = c.flags.map((x) => `${x.id} ${x.what}`).join('\n'); assert.match(f, /A1200 Recorded actual finish changed from 2026-04-16 to 2026-04-10/); assert.match(f, /A1420 Shortened from 8 to 4/); assert.match(f, /Link A1350 → A1360 FS was removed, and it was driving/); assert.deepEqual(c.changes.added, [{ id: 'NEW', name: 'Extra' }]); assert.ok(c.finish.days < 0);
  assert.deepEqual(A.compare(ex, ex).flags, []); const other = C.blank({ start: '2026-01-05' }); C.addActivity(other, { id: 'Z1', name: 'Other' }); assert.throws(() => A.compare(ex, other), /share no activity IDs/);
});
test('time impact: float absorbs, criticality moves the finish, holidays count', () => {
  const p = T.create('fitout', { start: '2026-03-02' }), was = JSON.stringify(p), crit = A.timeImpact(p, { name: 'Asbestos', days: 10, holds: ['A1200'] }); assert.equal(crit.working_days, 10); assert.equal(crit.calendar_days, 14);
  const tf = C.rows(p).find((r) => r.id === 'A1620').total_float, soft = A.timeImpact(p, { name: 'Crane', days: tf, holds: ['A1620'] }); assert.equal(soft.working_days, 0); assert.equal(A.timeImpact(p, { name: 'Crane', days: tf + 1, holds: ['A1620'] }).working_days, 1);
  assert.equal(JSON.stringify(p), was); assert.throws(() => A.timeImpact(ex, { name: 'x', days: 5, holds: ['A1200'] }), /already finished/); assert.throws(() => A.timeImpact(ex, { name: 'x', days: 5, holds: ['A1420'], starts: '2026-04-01' }), /before the data date/);
  const q = structuredClone(ex), hold = { name: 'Stop', days: 10, holds: ['A1300'] }, a = A.timeImpact(q, hold); q.project.progress = 'override'; assert.equal(A.timeImpact(q, hold).delay_finish, a.delay_finish); assert.ok(A.timeImpact(q, hold).working_days > 0);
});
test('look-ahead and progress curve', () => {
  const l = A.lookahead(ex, 3); assert.equal(l.from, '2026-05-04'); assert.equal(l.days.length, 21); const x = l.rows.find((r) => r.id === 'A1340'); assert.equal(x.waiting_on[0].id, 'A1300'); assert.ok(l.rows.every((r) => r.start <= l.to && r.finish >= l.from));
  const c = A.curve(ex); assert.equal(c.at(-1).actual, 100); assert.equal(c.at(-1).planned, 100); for (let i = 1; i < c.length; i++) assert.ok(c[i].actual >= c[i - 1].actual && c[i].planned >= c[i - 1].planned); assert.equal(A.summary(ex).days_late, 5);
});

test('weekly plan: promises, reasons, percent plan complete', () => {
  const p = T.example(); assert.equal(C.monday('2026-05-06'), '2026-05-04'); C.commitWeek(p, '2026-05-06', ['A1300', 'A1310']); C.commitWeek(p, '2026-05-04', ['A1310', 'A1330']); assert.deepEqual(p.weekly.at(-1).items.map((i) => i.id), ['A1310', 'A1330']);
  C.markCommitment(p, '2026-05-04', 'a1310', true); assert.throws(() => C.markCommitment(p, '2026-05-04', 'A1330', false), /Say why/); C.markCommitment(p, '2026-05-04', 'A1330', false, 'Materials'); assert.throws(() => C.markCommitment(p, '2026-05-04', 'A1500', true), /not promised/); assert.throws(() => C.commitWeek(p, '2026-05-04', ['A1200']), /already finished/);
  C.commitWeek(p, '2026-05-04', []); assert.equal(p.weekly.at(-1).items.length, 2, 'judged promises stay'); const r = A.reliability(p); assert.deepEqual([r.kept, r.judged, r.ppc], [6, 9, 67]); assert.deepEqual(r.reasons[0], { reason: 'Materials', count: 2 }); assert.equal(r.weeks.at(-1).ppc, 50);
  assert.deepEqual(C.clean(JSON.parse(JSON.stringify(p))).weekly, p.weekly);
});
test('roadblocks sit on the look-ahead until cleared, and go with their activity', () => {
  const p = T.example(), at = (id) => A.lookahead(p, 4).rows.find((x) => x.id === id).roadblocks.length; assert.equal(p.roadblocks[1].needed_by, C.rows(p).find((x) => x.id === 'A1360').start); assert.equal(at('A1350'), 1); C.clearRoadblock(p, 'r1', '2026-05-04'); assert.equal(at('A1350'), 0); assert.equal(C.addRoadblock(p, { activity: 'A1330', what: 'Lift not on site' }).id, 'R3');
  assert.throws(() => C.addRoadblock(p, { activity: 'A1330', what: ' ' }), /in the way/); assert.throws(() => C.clearRoadblock(p, 'R9'), /no roadblock/); assert.deepEqual(C.clean(JSON.parse(JSON.stringify(p))).roadblocks, p.roadblocks); C.removeActivity(p, 'A1330'); assert.equal(p.roadblocks.length, 2);
});
test('work repeated by location keeps its logic and moves crews from place to place', () => {
  const p = C.blank({ start: '2026-03-02' }); p.wbs.push({ id: 'W1', parent: '', name: 'Floor' }); for (const [id, d, pre, trade, wbs] of [['S', 1, '', 'GC', ''], ['A', 3, 'S', 'Framing', 'W1'], ['B', 5, 'A', 'Drywall', 'W1'], ['Z', 1, '', 'GC', '']]) C.addActivity(p, { id, name: id, duration: d, predecessors: pre, trade, wbs }); C.setPreds(p, 'Z', 'B');
  C.repeatByLocation(p, 'floor', ['L1', 'L2', 'L3']); assert.equal(p.activities.length, 8); const has = (f, t) => p.links.some((l) => l.from === f && l.to === t); for (const [f, t] of [['A', 'B'], ['A-2', 'B-2'], ['A', 'A-2'], ['A-2', 'A-3'], ['B-2', 'B-3'], ['S', 'A-3'], ['B', 'Z'], ['B-3', 'Z']]) assert.ok(has(f, t), `${f} to ${t}`);
  assert.equal(dates(p)['B-3'], '2026-03-20/2026-03-26'); // 1 + 3 + 3 crews of 5 days: day 5 to day 19
  assert.deepEqual(A.locations(p).areas, ['L1', 'L2', 'L3']); assert.equal(A.locations(p).clashes.length, 0); assert.throws(() => C.repeatByLocation(p, 'nope', ['a', 'b']), /no group/); assert.throws(() => C.repeatByLocation(p, 'W1', ['a']), /two or more/); assert.throws(() => C.repeatByLocation(p, 'W1', ['a', 'A']), /different/);
  C.addActivity(p, { id: 'X', name: 'Duct', duration: 2, predecessors: 'A', trade: 'HVAC', area: 'L1' }); assert.deepEqual(A.locations(p).clashes.map((c) => [c.area, c.a, c.b, c.from, c.to]), [['L1', 'B', 'X', '2026-03-06', '2026-03-09']]);
});
test('finish movement is split between the work and the edits', () => {
  const make = () => { const p = C.blank({ start: '2026-03-02' }); C.addActivity(p, { id: 'A', name: 'A', duration: 10 }); C.addActivity(p, { id: 'B', name: 'B', duration: 10, predecessors: 'A' }); return p; }; const a = make(), b = make(); // plan ends Fri 27 Mar
  C.setDataDate(b, '2026-03-09'); C.setProgress(b, 'A', { actual_start: '2026-03-02', remaining: 8 }); const only = A.halfStep(a, b); assert.deepEqual([only.from, only.progress_only, only.to, only.by_progress, only.by_edits], ['2026-03-27', '2026-04-01', '2026-04-01', 5, 0]);
  const c = JSON.parse(JSON.stringify(b)); C.updateActivity(c, 'B', { duration: 7 }); const both = A.halfStep(a, c); assert.deepEqual([both.to, both.by_progress, both.by_edits], ['2026-03-27', 5, -5]); assert.equal(A.compare(a, c).split.by_edits, -5); assert.throws(() => A.halfStep(c, a), /later data date/); assert.equal(A.compare(c, a).split, null);
  const d = JSON.parse(JSON.stringify(c)); C.setDataDate(d, '2026-03-16'); C.setProgress(d, 'A', { remaining: 3 }); const run = A.periods([{ name: 'd', project: d }, { name: 'a', project: a }, { name: 'c', project: c }]); assert.deepEqual(run.map((x) => x.earlier + x.later), ['ac', 'cd']); assert.equal(run.reduce((t, x) => t + x.by_progress + x.by_edits, 0), E.dayIndex(run[1].to) - E.dayIndex(run[0].from));
});
test('finish risk matches the arithmetic on one activity, and repeats', () => {
  const p = C.blank({ start: '2026-01-05' }); p.project.default_calendar = '7day'; p.calendars.forEach((c) => { c.holidays = []; }); C.addActivity(p, { id: 'A', name: 'A', duration: 200 }); const k = A.risk(p, { low: 90, high: 130, runs: 3000, budget: 60000 });
  const tri = (u) => (u < 0.25 ? 0.9 + Math.sqrt(u * 0.4 * 0.1) : 1.3 - Math.sqrt((1 - u) * 0.4 * 0.3)), days = (d) => E.dayIndex(d) - E.dayIndex('2026-01-05') + 1; for (const [key, u] of [['p10', 0.1], ['p50', 0.5], ['p80', 0.8], ['p90', 0.9]]) assert.ok(Math.abs(days(k[key]) - 200 * tri(u)) <= 2.5, `${key}: ${days(k[key])} against ${200 * tri(u)}`); assert.ok(Math.abs(k.chance_planned - 25) <= 3, String(k.chance_planned)); assert.deepEqual(A.risk(p, { low: 90, high: 130, runs: 3000, budget: 60000 }), k);
  assert.ok(Math.abs(k.bins.reduce((t, b) => t + b.share, 0) - 100) < 1.5); assert.equal(k.drivers[0].on_path, 100);
  const m = C.blank({ start: '2026-01-05' }); for (let i = 0; i < 8; i++) C.addActivity(m, { id: 'P' + i, name: 'P', duration: 100, trade: 'T' }); const alone = A.risk(m, { together: 0 }), shared = A.risk(m, { together: 100 }); assert.ok(alone.chance_planned < 3 && shared.chance_planned > 20, `parallel work: ${alone.chance_planned} and ${shared.chance_planned}`);
  assert.throws(() => A.risk(p, { low: 110 }), /best case/); assert.throws(() => A.risk(p, { low: 100, high: 100 }), /same/); assert.throws(() => A.risk(C.blank({ start: '2026-01-05' })), /no unfinished/);
});

test('slippage: the parts add up, and each day lands on the work that lost it', () => {
  const p = C.fromText('A | Dig | 5 | | Civil\nB | Pour | 5 | A | Concrete\nC | Frame | 5 | B | Steel\nD | Side job | 3 | A | Civil', { start: '2026-03-02' }); assert.throws(() => A.slippage(p), /baseline/); C.setBaseline(p);
  C.setDataDate(p, '2026-03-23'); C.setProgress(p, 'A', { actual_start: '2026-03-02', actual_finish: '2026-03-10' }); C.setProgress(p, 'B', { actual_start: '2026-03-12', actual_finish: '2026-03-18' }); C.setProgress(p, 'D', { actual_start: '2026-03-11', actual_finish: '2026-03-13' }); C.updateActivity(p, 'C', { duration: 3 });
  const k = A.slippage(p); assert.deepEqual(k.chain.map((x) => [x.id, x.waiting, x.working]), [['A', 0, 2], ['B', 1, 0], ['C', 2, -2]]); // planned A 2-6, B 9-13, C 16-20; now A 2-10, B 12-18, C 23-25
  assert.equal(k.chain.reduce((t, x) => t + x.waiting + x.working, 0), k.slip_working_days); assert.equal(k.slip_working_days, 3); assert.equal(k.slip, 5); assert.equal(k.pace, Math.round((7 + 5 + 3) / 13 * 100) / 100); assert.deepEqual(k.started_on_time, { due: 4, on_time: 1, percent: 25 }); assert.equal(k.finished_on_time.on_time, 0);
  for (const q of [T.example()]) { const s = A.slippage(q); assert.equal(s.chain.reduce((t, x) => t + x.waiting + x.working, 0), s.slip_working_days); assert.equal(s.slip, 8); for (const x of s.chain) if (x.status === 'not started') assert.equal(x.working, 0, `${x.id} has not started and its duration has not changed`); }
});
test('moving the data date keeps the update it closes, and the trend follows them', () => {
  const p = T.example(); assert.deepEqual(p.updates.map((u) => u.project.project.data_date), ['2026-03-02', '2026-04-06']); const all = [...p.updates, { name: 'Now', project: p }], t = A.trend(all); assert.deepEqual(t.map((x) => x.data_date), ['2026-03-02', '2026-04-06', '2026-05-04']); assert.equal(t.reduce((s, x) => s + x.moved, 0), 8);
  assert.equal(A.periods(all).reduce((s, x) => s + x.by_progress + x.by_edits, 0), 8); const again = C.clean(JSON.parse(JSON.stringify(p))); assert.deepEqual(again.updates, p.updates); assert.equal(again.updates[0].project.updates, undefined); C.saveUpdate(p, 'May'); C.saveUpdate(p, 'May again'); assert.equal(p.updates.length, 3); assert.equal(p.updates[2].name, 'May again');
});
test('comparison sees through renumbering and reports lost float', () => {
  const a = T.create('fitout', { start: '2026-03-02' }), b = JSON.parse(JSON.stringify(a)); for (const x of b.activities) x.id = 'N' + x.id; for (const l of b.links) { l.from = 'N' + l.from; l.to = 'N' + l.to; } const same = A.compare(a, b); assert.equal(same.renumbered.length, 42); assert.equal(same.changes.added.length + same.changes.removed.length + same.changes.logic.length + same.flags.length, 0);
  C.updateActivity(b, 'NA1110', { duration: 70 }); const c = A.compare(a, b), f = c.float_lost.find((x) => x.id === 'NA1110'); assert.equal(f.change, -10); assert.ok(c.was.average_float > c.now.average_float); assert.throws(() => A.compare(a, C.fromText('Z | Zzz | 1', { start: '2026-03-02' })), /cannot be compared/);
});
test('comparison warns when two files look like different jobs', () => { const at = { start: '2026-03-02' }; assert.equal(A.compare(T.create('fitout', at), T.create('house', at)).unrelated, true); assert.equal(A.compare(T.create('fitout', at), T.create('fitout', at)).unrelated, false); });
test('a pasted list becomes a schedule', () => {
  const p = C.fromText('# Groundworks\nA1 | Excavate | 5 | | Civil\n| A2 | Cimentación | 2 w | A1SS+2d | Hormigón |\n# Frame\n1. Steel, 10d, after A2, Steel\nTopped out, milestone', { start: '2026-03-02', chain: true }); assert.deepEqual(p.activities.map((a) => [a.id, a.name, a.duration]), [['A1', 'Excavate', 5], ['A2', 'Cimentación', 10], [p.activities[2].id, 'Steel', 10], [p.activities[3].id, 'Topped out', 0]]); assert.deepEqual(p.wbs.map((w) => w.name), ['Groundworks', 'Frame']); assert.equal(p.links.length, 3); assert.equal(p.links[0].type, 'SS');
  assert.throws(() => C.fromText('A | x | soon', { start: '2026-03-02' }), /Line 1.*number of days/); assert.throws(() => C.fromText('A | x | 1 | Q', { start: '2026-03-02' }), /Line 1.*does not match/); assert.throws(() => C.fromText('  ', {}), /one piece/);
  assert.equal(C.fromText('| ID | Name | Days | After | Trade |\n|---|---|---|---|---|\n| A | x | 1 | | |', { start: '2026-03-02' }).activities.length, 1);
});
test('spreadsheets with headings in other languages open', async () => {
  for (const [head, name] of [['Código;Nombre de tarea;Duración;Predecesoras', 'Cimentación'], ['Nr.;Vorgangsname;Dauer;Vorgänger', 'Gründung'], ['ID;Nom de la tâche;Durée;Prédécesseurs', 'Béton'], ['Kod;Nazwa zadania;Czas trwania;Poprzedniki', 'Ławy'], ['Kod;Görev Adı;Süre;Öncüller', 'Temel'], ['标识号;任务名称;工期;前置任务', '基础'], ['番号;タスク名;期間;先行タスク', '基礎']]) { const o = await F.open(bytes(`${head.replace(/;/g, ',')}\n1,${name},5,\n2,B,3,1\n`), 'x.csv'); assert.equal(o.project.activities[0].name, name, head); assert.equal(o.project.activities[0].duration, 5, head); assert.equal(o.project.links.length, 1, head); }
});

test('every phrase has all twelve translations, with the same blanks', () => {
  const L = require('../src/i18n.js'); for (const row of L.TABLE) { assert.equal(row.length, 13, row[0]); const n = (row[0].match(/\{/g) || []).length; row.slice(1).forEach((x, i) => { assert.ok(x.trim(), `${row[0]} in ${L.ORDER[i]}`); assert.equal(new Set(x.match(/\{\d\}/g) || []).size, n, `${row[0]} in ${L.ORDER[i]}`); }); } assert.equal(new Set(L.TABLE.map((r) => r[0])).size, L.TABLE.length);
  L.set('es'); assert.equal(L.tr('5 days late'), '5 días de retraso'); assert.equal(L.tr('1 day later'), '1 día más tarde'); assert.equal(L.tr('42 activities, 59 links'), 'Actividades: 42, vínculos: 59'); assert.equal(L.tr('A1010 Deliver to site'), 'A1010 Deliver to site'); L.set('pl'); assert.equal(L.tr('5 days late'), '5 dni opóźnienia'); L.set('xx'); assert.equal(L.tr('5 days late'), '5 days late'); assert.equal(L.pick(['nl-NL', 'de-AT']), 'de');
});

test('names in any alphabet survive a round trip, and old regional files can be read', async () => {
  const p = C.fromText('A | 基础 Ławy تأسيس | 5 | | 土建', { start: '2026-03-02' }); for (const [w, n] of [[F.writeXer(p), 'a.xer'], [F.writeMsp(p), 'a.xml'], [{ bytes: F.writeXlsx(p) }, 'a.xlsx']]) assert.equal((await F.open(w.bytes, n)).project.activities[0].name, '基础 Ławy تأسيس', n); assert.match(F.writeXer(p).notes.join(' '), /UTF-8/);
  const west = F.writeXer(C.fromText('A | Béton | 5', { start: '2026-03-02' })); assert.ok(west.bytes.includes(0xe9)); assert.equal(west.notes.length, 0);
  const swap = (hex) => { const b = [...west.bytes], i = b.indexOf(0xe9); b.splice(i, 1, ...hex); return new Uint8Array(b); }; assert.equal((await F.open(swap([0xb3]), 'a.xer', { encoding: 'windows-1250' })).project.activities[0].name, 'Błton'); assert.equal((await F.open(swap([0xbb, 0xf9]), 'a.xer', { encoding: 'gbk' })).project.activities[0].name, 'B基ton'); await assert.rejects(F.open(swap([0xb3]), 'a.xer', { encoding: 'nope' }), /no text encoding/);
});
test('the published site and the offline copy hold every page and script', () => {
  const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), pages = read('.github/workflows/pages.yml'), offline = read('sw.js'); for (const h of ['index.html', 'field.html']) { assert.ok(new RegExp(`cp -r .*\\b${h.replace('.', '\\.')}`).test(pages), `${h} is published`); assert.ok(offline.includes(h), `${h} works offline`); for (const [, f] of read(h).matchAll(/<script[^>]* src="([^"]+)"/g)) assert.ok(offline.includes(f), `${f} works offline`); }
});
