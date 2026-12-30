import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const server = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'mcp', 'server.js'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'os-'));
const child = spawn('node', [server], { env: { ...process.env, SCHEDULE_DIR: dir }, stdio: ['pipe', 'pipe', 'ignore'] });
let buf = '', next = 1; const waiting = new Map();
child.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1); waiting.get(m.id)?.(m); } });
const rpc = (method, params) => new Promise((res) => { const id = next++; waiting.set(id, res); child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'); });
const call = async (name, args) => (await rpc('tools/call', { name, arguments: args })).result;
const ok = async (name, args) => { const r = await call(name, args); assert.ok(r && !r.isError, `${name}: ${r && r.content[0].text}`); return r; };
const bad = async (name, args, re) => { const r = await call(name, args); assert.equal(r.isError, true, name); assert.match(r.content[0].text, re); };
const file = 'job.schedule.json';
test.after(() => { child.kill(); fs.rmSync(dir, { recursive: true, force: true }); });

test('initialize and list tools', async () => {
  const m = await rpc('initialize', { protocolVersion: '2025-06-18' }); assert.equal(m.result.serverInfo.name, 'openschedule'); assert.match(m.result.instructions, /Never invent/);
  const { result } = await rpc('tools/list', {}); assert.ok(result.tools.length === 49); assert.equal(result.tools.find((t) => t.name === 'get_schedule').annotations.readOnlyHint, true); assert.equal(result.tools.find((t) => t.name === 'update_progress').annotations.readOnlyHint, false);
});
test('filters: lists and PDFs follow the same one, and paths need both halves', async () => {
  const file = 'views.schedule.json'; await ok('create_schedule', { file, name: 'Views', start: '2027-03-01' }); await ok('add_activities', { file, activities: [{ name: 'Dig', duration: 5, trade: 'Concrete', wbs: 'Ground' }, { name: 'Steel', duration: 10, trade: 'Steel', wbs: 'Frame', predecessors: 'A1000' }, { name: 'Order glass', duration: 2, trade: 'Glazing', wbs: 'Frame' }] }); const list = async (o) => (await ok('list_activities', { file, ...o })).structuredContent.activities.map((a) => a.id).join(' ');
  assert.equal(await list({ group: 'Frame' }), 'A1010 A1020'); assert.equal(await list({ path: 'driving', path_of: 'a1010' }), 'A1000 A1010'); assert.equal(await list({ check: 'nopred' }), 'A1000 A1020'); assert.equal(await list({ search: '-glass', trade: 'steel' }), 'A1010'); await bad('list_activities', { file, path: 'after' }, /both path and path_of/); await bad('list_activities', { file, group: 'Roof' }, /no group/);
  await ok('update_activity', { file, activity: 'A1010', mark: 'pink' }); assert.equal(await list({ mark: 'pink' }), 'A1010'); await ok('export_schedule', { file, out: 'steel.pdf', parts: ['chart'], color_by: 'trade', group_by: 'trade', only: { trade: 'Steel' } }); await bad('export_schedule', { file, out: 'none.pdf', only: { trade: 'Paint' } }, /No activity matches/);
});
test('build a schedule, change it, update it, and see the finish move', async () => {
  await ok('create_schedule', { file, name: 'Clinic', start: '2026-03-02' });
  const add = await ok('add_activities', { file, activities: [{ name: 'Demolition', duration: 5 }, { name: 'Framing', duration: 10, predecessors: 'A1000' }, { name: 'Drywall', duration: 5, predecessors: 'A1010' }] });
  assert.equal(add.structuredContent.finish, '2026-03-27');
  await ok('set_baseline', { file }); await bad('set_baseline', { file }, /already a baseline/);
  assert.match((await ok('update_activity', { file, activity: 'a1010', duration: 12 })).content[0].text, /from 2026-03-27 to 2026-03-31 \(\+4/);
  await bad('update_activity', { file, activity: 'A1000', predecessors: 'A1020' }, /loop: /);
  await bad('update_progress', { file, updates: [{ activity: 'A1000', actual_start: '2026-03-05' }] }, /after the data date/);
  await ok('update_progress', { file, data_date: '2026-03-09', updates: [{ activity: 'A1000', actual_start: '2026-03-02', actual_finish: '2026-03-06' }] });
  const s = (await ok('get_schedule', { file })).structuredContent.summary; assert.equal(s.slip_from_baseline, 4); assert.equal(s.complete, 1);
  assert.match((await ok('explain_date', { file, activity: 'A1020' })).content[0].text, /driven by FS from A1010/);
});
test('a failed change writes nothing', async () => {
  const before = fs.readFileSync(path.join(dir, file), 'utf8');
  await bad('add_activities', { file, activities: [{ name: 'Good' }, { name: 'Bad', predecessors: 'ZZZ' }] }, /does not match an activity/);
  assert.equal(fs.readFileSync(path.join(dir, file), 'utf8'), before);
});
test('templates, health, look-ahead, delay test and every export', async () => {
  const f = 'ti.schedule.json'; await ok('create_schedule', { file: f, name: 'TI', start: '2026-03-02', template: 'fitout' });
  assert.equal((await ok('check_health', { file: f })).structuredContent.points.length, 14); assert.ok((await ok('lookahead', { file: f, weeks: 3 })).structuredContent.activities.length);
  const t = await ok('time_impact', { file: f, name: 'Unforeseen asbestos', days: 5, holds: ['A1200'], save_as: 'tia.schedule.json' }); assert.equal(t.structuredContent.working_days, 5); assert.equal(t.structuredContent.project, undefined); assert.ok(fs.existsSync(path.join(dir, 'tia.schedule.json')));
  for (const out of ['a.xer', 'a.xml', 'a.xlsx', 'a.csv', 'a.ics']) await ok('export_schedule', { file: f, out }); await bad('export_schedule', { file: f, out: 'a.xer' }, /already exists/);
  const links = JSON.parse(fs.readFileSync(path.join(dir, f))).links.length;
  for (const source of ['a.xer', 'a.xml', 'a.xlsx', 'a.csv']) { const r = await ok('import_schedule', { source, file: source + '.schedule.json' }); assert.equal(r.structuredContent.summary.finish, '2026-08-04', source); assert.equal(r.structuredContent.summary.links, links, source); }
  assert.match((await ok('compare_schedules', { earlier: 'a.xer', later: 'tia.schedule.json' })).content[0].text, /\+7 calendar days\)\. 1 added/);
});
test('change orders that ask for time are listed', async () => {
  fs.writeFileSync(path.join(dir, 'j.changes.json'), JSON.stringify({ project: {}, events: [{ event_number: 'CE-001', title: 'Rock', estimated_days: 6, status: 'submitted' }, { event_number: 'CE-002', title: 'Paint', estimated_days: 0 }, { event_number: 'CE-003', title: 'x', estimated_days: 4, status: 'void' }] }));
  assert.deepEqual((await ok('delays_from_change_orders', { source: 'j.changes.json' })).structuredContent.events.map((e) => e.id), ['CE-001']);
});
test('weekly plan, roadblocks, locations, risk and what moved the finish', async () => {
  const f = 'ap.schedule.json'; await ok('create_schedule', { file: f, name: 'Apartments', start: '2026-03-02', template: 'floors' }); assert.equal((await ok('check_locations', { file: f })).structuredContent.areas.length, 5);
  await ok('plan_week', { file: f, week: '2026-03-04', promise: ['A1010', 'a1100'], results: [{ activity: 'A1100', done: false, reason: 'Labor' }, { activity: 'A1010', done: true }] }); await bad('plan_week', { file: f, week: '2026-03-04', results: [{ activity: 'A1010', done: false }] }, /Say why/);
  assert.match((await ok('update_roadblocks', { file: f, add: [{ activity: 'A1200', what: 'Permit not issued' }] })).content[0].text, /R1 needed by 2026-04-\d\d/); const w = await ok('weekly_plan', { file: f }); assert.equal(w.structuredContent.ppc, 50); assert.match(w.content[0].text, /Permit not issued/); await ok('update_roadblocks', { file: f, clear: ['R1'] }); assert.equal((await ok('weekly_plan', { file: f })).structuredContent.roadblocks.length, 0);
  const k = (await ok('finish_risk', { file: f, best_case_percent: 95, worst_case_percent: 125, runs: 200 })).structuredContent; assert.ok(k.p50 <= k.p80 && k.runs === 200); await bad('finish_risk', { file: f, best_case_percent: 120, worst_case_percent: 125 }, /best case/);
  assert.match((await ok('repeat_by_location', { file: 'ti.schedule.json', group: 'Finishes', locations: ['East', 'West'] })).content[0].text, /across 2 locations/); await ok('update_activity', { file: f, activity: 'A1200', duration: 15 }); await ok('export_schedule', { file: f, out: 'v1.xer' }); await ok('update_progress', { file: f, data_date: '2026-03-16', updates: [{ activity: 'A1000', actual_start: '2026-03-02' }] });
  assert.match((await ok('explain_movement', { versions: [f, 'v1.xer'] })).content[0].text, /^2026-03-02 to 2026-03-16 \(v1\.xer to ap/); await bad('explain_movement', { versions: [f] }, /two or more/);
});
test('create from a list, slippage, trend and prompts', async () => {
  const f = 'list.schedule.json'; assert.match((await ok('create_from_list', { file: f, name: 'Obra', start: '2026-03-02', list: '# Obra\nA | Excavación | 5 | | Civil\nB | Cimentación | 5 | A | Hormigón' })).content[0].text, /2 activities and 1 links. Finish 2026-03-13/); await bad('analyze_slippage', { file: f }, /baseline/); await ok('set_baseline', { file: f }); await ok('update_progress', { file: f, data_date: '2026-03-09', updates: [{ activity: 'A', actual_start: '2026-03-03', remaining: 2 }] });
  assert.equal((await ok('analyze_slippage', { file: f })).structuredContent.slip, 4); const t = (await ok('track_updates', { file: f, save: 'Week 1' })).structuredContent; assert.deepEqual(t.trend.map((x) => x.moved), [0, 4]); assert.equal(t.periods[0].by_progress, 4);
  const l = (await rpc('prompts/list', {})).result.prompts; assert.equal(l.length, 3); assert.equal(l[0].write, undefined); assert.match((await rpc('prompts/get', { name: 'monthly_update', arguments: { file: f } })).result.messages[0].content.text, /list\.schedule\.json/); assert.match((await rpc('prompts/get', { name: 'monthly_update' })).error.message, /required/);
});
test('stays inside its folder', async () => {
  await bad('get_schedule', { file: '../x.schedule.json' }, /outside/); await bad('export_schedule', { file, out: '../x.xer' }, /outside/); await bad('get_schedule', { file: 'none.schedule.json' }, /There is no/); await bad('get_schedule', { file, extra: 1 }, /Unknown field/); await bad('get_schedule', { file, constructor: 1 }, /Unknown field/);
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'os-out-')); fs.symlinkSync(out, path.join(dir, 'link')); await bad('export_schedule', { file, out: 'link/x.csv' }, /leads outside/); fs.rmSync(out, { recursive: true });
});
test('contract to schedule, exports with the company logo, an email draft, many edits', async () => {
  fs.writeFileSync(path.join(dir, 'agreement.txt'), 'Project: Test Clinic\n\nThe date of commencement of the Work shall be March 2, 2026.\n\nSubstantial Completion shall be achieved within 420 calendar days of commencement.'); const x = await ok('read_contract', { source: 'agreement.txt' }), ids = x.structuredContent.findings.map((f) => f.id); assert.equal(ids.length, 2);
  await bad('create_from_contract', { source: 'agreement.txt', file: 'c.schedule.json', confirmed: ['F9'], type: 'office', area: 2000 }, /no finding F9/); const c = await ok('create_from_contract', { source: 'agreement.txt', file: 'c.schedule.json', confirmed: ids, type: 'office', area: 2000, floors: 2 }); assert.equal(c.structuredContent.summary.contract_finish, '2027-04-26');
  fs.writeFileSync(path.join(dir, 'company.json'), JSON.stringify({ name: 'Example Builders' })); await ok('export_schedule', { file: 'c.schedule.json', out: 'c.pdf', paper: 'a3', watermark: 'Draft' }); assert.equal(fs.readFileSync(path.join(dir, 'c.pdf')).subarray(0, 5).toString(), '%PDF-');
  const im = await ok('import_schedule', { source: 'c.pdf', file: 'p.schedule.json' }); assert.match(im.content[0].text, /Imported/); assert.equal(im.structuredContent.summary.activities, c.structuredContent.summary.activities); await ok('draft_email', { file: 'c.schedule.json', out: 'c.eml', to: 'a@b.co' }); assert.match(fs.readFileSync(path.join(dir, 'c.eml'), 'utf8'), /application\/pdf/); fs.writeFileSync(path.join(dir, 'company.json'), JSON.stringify({ logo: '../x.png' })); await bad('export_schedule', { file: 'c.schedule.json', out: 'd.pdf' }, /outside/);
  await ok('build_schedule', { file: 'h.schedule.json', type: 'house', area: 180, start: '2026-03-02', country: 'IE' }); assert.match((await ok('edit_many', { file: 'h.schedule.json', activities: ['A1000', 'A1010'], duplicate: true })).content[0].text, /A1000-2/); await ok('copy_schedule', { file: 'h.schedule.json', out: 'h2.schedule.json', to_send: true });
});
test('crews, leveling, cost, codes and exports for other tools', async () => {
  fs.rmSync(path.join(dir, 'company.json'), { force: true });
  const f = 'w.schedule.json', at = async () => (await ok('get_schedule', { file: f })).structuredContent.summary.finish; await ok('create_from_list', { file: f, name: 'W', start: '2027-01-04', list: 'A | Form L1 | 5 | | Forms\nB | Form L2 | 5 | | Forms\nC | Pour | 2 | A, B | Concrete' });
  await ok('set_columns', { file: f, add_codes: ['Phase'], add_fields: [{ name: 'Crane hours', type: 'number' }] }); await ok('update_activity', { file: f, activity: 'A', codes: { Phase: 'Shell' }, fields: { 'Crane hours': 12 }, resources: 'Carpenters (4)', cost: 1000 }); await ok('update_activity', { file: f, activity: 'B', resources: 'Carpenters (4)' }); await bad('update_activity', { file: f, activity: 'A', codes: { Nope: 'x' } }, /Nope/); await bad('update_activity', { file: f, activity: 'A', codes: { Phase: { a: 1 } } }, /text or a number/);
  assert.equal((await ok('list_activities', { file: f, codes: { phase: 'shell' } })).structuredContent.count, 1); assert.equal((await ok('list_activities', { file: f, crew: 'Carpenters' })).structuredContent.count, 2); await bad('list_activities', { file: f, codes: { Stage: 'x' } }, /There are: .*Phase/);
  await ok('set_crews', { file: f, crews: [{ name: 'Carpenters', limit: 6, rate: 50 }] }); assert.equal((await ok('check_crews', { file: f })).structuredContent.overbooked[0].peak, 8); const was = await at(), t = await ok('level_work', { file: f }); assert.match(t.content[0].text, /Trial only/); assert.equal(await at(), was); await ok('level_work', { file: f, apply: true }); assert.ok(await at() > was); assert.deepEqual((await ok('check_crews', { file: f })).structuredContent.overbooked, []); await ok('level_work', { file: f, undo: true }); assert.equal(await at(), was);
  const c = (await ok('check_cost', { file: f })).structuredContent; assert.equal(c.flow.budget, 1000 + 2 * 4 * 40 * 50); await ok('set_baseline', { file: f }); assert.equal((await ok('check_cost', { file: f, by: 'week' })).structuredContent.earned_value.has_baseline, true);
  for (const [out, as, re] of [['w.ifc', undefined, /^ISO-10303-21/], ['w6.xml', 'p6xml', /APIBusinessObjects/], ['w4.csv', 'navisworks', /Form L1/], ['wd.xlsx', 'data', /^PK/]]) { await ok('export_schedule', { file: f, out, ...(as ? { as } : {}) }); assert.match(fs.readFileSync(path.join(dir, out), 'latin1'), re); } await bad('export_schedule', { file: f, out: 'q.pdf', as: 'data' }, /xlsx/); await ok('export_schedule', { file: f, out: 'w.pdf', color_by: 'Phase', group_by: 'crew' }); await bad('export_schedule', { file: f, out: 'w2.pdf', color_by: 'Mood' }, /Mood/);
});
test('an update from the field: a link out, a review, and nothing saved until it is approved', async () => {
  const f = 'w.schedule.json', q = await ok('ask_for_update', { file: f, to: 'Forming crew', trade: 'forms' }); assert.deepEqual(q.structuredContent.activities, ['A', 'B']); assert.match(q.structuredContent.link, /field\.html#f=/); assert.doesNotMatch(q.content[0].text, /cost/i);
  const reply = { format: 'openschedule-reply', id: q.structuredContent.request, reply: 'r1', by: 'Sam', at: '2027-01-08T10:00', items: [{ id: 'A', status: 'complete', started: '2027-01-04', finished: '2027-01-08' }, { id: 'B', stuck: 'No rebar' }], photos: {} }; fs.writeFileSync(path.join(dir, 'sam.update.json'), JSON.stringify(reply));
  const r = await ok('review_update', { file: f, source: 'sam.update.json' }); assert.match(r.content[0].text, /Nothing is saved yet/); assert.equal((await ok('list_activities', { file: f, status: 'complete' })).structuredContent.count, 0); await bad('review_update', { file: f, source: 'sam.update.json', approve: ['Z'] }, /says nothing about Z/); await ok('review_update', { file: f, source: 'sam.update.json', approve: ['A'] }); assert.equal((await ok('list_activities', { file: f, status: 'complete' })).structuredContent.count, 1);
  assert.match((await ok('review_update', { file: f, source: 'sam.update.json' })).content[0].text, /already handled/); await bad('review_update', { file: f }, /one of them/);
});
