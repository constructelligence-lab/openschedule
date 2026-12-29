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
  const { result } = await rpc('tools/list', {}); assert.ok(result.tools.length === 29); assert.equal(result.tools.find((t) => t.name === 'get_schedule').annotations.readOnlyHint, true); assert.equal(result.tools.find((t) => t.name === 'update_progress').annotations.readOnlyHint, false);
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
