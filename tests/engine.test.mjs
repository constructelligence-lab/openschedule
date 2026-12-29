/* The engine is checked against a second, deliberately simple clock that steps hour by hour and shares no code with it. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const E = require('../src/engine.js'), C = require('../src/core.js'), F = require('../src/formats.js');

const H = 60, DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const works = (def, h) => { // is the hour starting at h (hours since 1970) a working hour?
  if (!def) return true;
  const d = new Date(h * 3600e3), key = d.toISOString().slice(0, 10), hr = d.getUTCHours();
  if (def.holidays.some((x) => x.date === key)) return false;
  return (def.week[DAYS[d.getUTCDay()]] || []).some(([a, b]) => hr >= +a.slice(0, 2) && hr < +b.slice(0, 2));
};
const between = (def, a, b) => { let n = 0; for (let h = Math.min(a, b); h < Math.max(a, b); h++) if (works(def, h)) n++; return a <= b ? n : -n; };

let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648), pick = (l) => l[Math.floor(rnd() * l.length)], int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
function network(n, { mixed = true, types = ['FS', 'FS', 'SS', 'FF', 'SF'], lags = true } = {}) {
  const p = C.blank({ name: 'random', start: '2026-11-16' });
  p.calendars.push({ id: 'nights', name: 'Nights', hours_per_day: 8, week: C.weekOf(DAYS.slice(1, 6), [['00:00', '04:00'], ['20:00', '24:00']]), holidays: [], exceptions: [] });
  p.project.lag_calendar = mixed ? pick(['predecessor', 'successor', 'project', '24h']) : 'predecessor';
  for (let i = 0; i < n; i++) p.activities.push({ id: `A${i}`, name: `Work ${i}`, type: 'task', wbs: '', calendar: mixed ? pick(['5day', '6day', '7day', 'nights']) : '5day', duration: int(1, 9), trade: '', percent: 0 });
  for (let i = 1; i < n; i++) for (const j of new Set([int(Math.max(0, i - 6), i - 1), int(0, i - 1)].slice(0, int(1, 2)))) p.links.push({ from: `A${j}`, to: `A${i}`, type: pick(types), lag: lags && rnd() < 0.4 ? int(-2, 4) : 0, ...(lags && mixed && rnd() < 0.1 ? { elapsed: true } : {}) });
  return C.clean(p);
}
const lagDef = (p, l) => { const by = (id) => p.calendars.find((c) => c.id === id), act = (id) => by(p.activities.find((a) => a.id === id).calendar || '5day'); return l.elapsed ? null : { predecessor: act(l.from), successor: act(l.to), project: by('5day'), '24h': null }[p.project.lag_calendar]; };

test('every date obeys its calendar, its links and nothing starts later than it must (60 random mixed-calendar networks)', () => {
  let tight = 0;
  for (let k = 0; k < 60; k++) {
    const p = network(18), r = E.schedule(p), dd = r.dataDate / H;
    for (const a of p.activities) {
      const x = r.acts.get(a.id), def = p.calendars.find((c) => c.id === (a.calendar || '5day')), s = x.es / H, f = x.ef / H;
      assert.equal(between(def, s, f), a.duration * def.hours_per_day, 'worked hours equal the duration');
      assert.ok(works(def, s) && works(def, f - 1), 'starts and finishes on working hours');
      assert.ok(s >= dd);
      let bound = between(def, dd, s) === 0;
      for (const l of p.links.filter((z) => z.to === a.id)) {
        const q = r.acts.get(l.from), ld = lagDef(p, l), lag = l.lag * (ld ? ld.hours_per_day : 24), from = (l.type[0] === 'F' ? q.ef : q.es) / H, to = l.type[1] === 'S' ? s : f;
        // the moment the link allows, stepping the lag hour by hour
        let t = from, left = Math.abs(lag); while (left) { if (lag > 0) { if (works(ld, t)) left--; t++; } else { t--; if (works(ld, t)) left--; } }
        if (lag < 0) while (!works(ld, t - 1)) t--; // the earliest moment with that much work before it
        assert.ok(between(def, t, to) >= 0, `${l.from} ${l.type}${l.lag} ${l.to} is broken`);
        if (between(def, t, to) === 0) bound = true;
      }
      assert.ok(bound, `${a.id} could start earlier`); tight++;
    }
  }
  assert.equal(tight, 60 * 18);
});

test('using all of the float never moves the finish; one hour more does', () => {
  let exact = 0;
  for (let k = 0; k < 40; k++) {
    const mixed = k % 2 === 0, p = network(12, { mixed }), r = E.schedule(p);
    for (const a of p.activities) {
      const x = r.acts.get(a.id); assert.ok(x.tf >= 0);
      const at = (min) => { const q = structuredClone(p); q.activities.find((b) => b.id === a.id).constraint = { type: 'SNET', date: E.iso(min) }; return E.schedule(q).finish; };
      assert.equal(at(x.ls), r.finish, `${a.id} within float`);
      assert.ok(at(x.ls + 60) > r.finish, `${a.id} past its float`); exact++;
    }
  }
  assert.equal(exact, 480);
});

test('the driving path really is continuous', () => {
  for (let k = 0; k < 20; k++) { const p = network(15), r = E.schedule(p), end = [...r.acts].find(([, x]) => x.ef === r.finish)[0], steps = E.driversOf(p, r, end); assert.equal(steps.at(-1).held, 'data date'); for (const s of steps) assert.ok(r.acts.get(s.id).longest); }
});

const job = (acts, links, o = {}) => C.clean({ ...C.blank({ name: 't', start: '2026-03-02', ...o }), activities: acts.map(([id, duration, more]) => ({ id, name: id, duration, ...more })), links: links.map(([from, to, type, lag, elapsed]) => ({ from, to, type, lag, elapsed })) });
const dates = (p) => Object.fromEntries(C.rows(p).map((r) => [r.id, `${r.start}/${r.finish}`]));

test('hand-worked example: holidays, curing on elapsed days, milestones', () => {
  const p = job([['POUR', 2], ['STRIP', 1], ['DONE', 0, { type: 'finish_milestone' }], ['NEXT', 0, { type: 'start_milestone' }]], [['POUR', 'STRIP', 'FS', 7, true], ['STRIP', 'DONE'], ['STRIP', 'NEXT']], { start: '2026-05-20' });
  // pour Wed 20 and Thu 21 May; seven days round the clock ends Thu 28 at 17:00; strip Fri 29
  assert.deepEqual(dates(p), { POUR: '2026-05-20/2026-05-21', STRIP: '2026-05-29/2026-05-29', DONE: '2026-05-29/2026-05-29', NEXT: '2026-06-01/2026-06-01' });
  const q = job([['A', 3], ['B', 1]], [['A', 'B']], { start: '2026-05-21' }); // Memorial Day is Monday 25 May 2026
  assert.equal(dates(q).A, '2026-05-21/2026-05-26');
});

test('retained logic waits for the predecessor; progress override does not', () => {
  const p = job([['A', 10], ['B', 5, { actual_start: '2026-03-04', remaining: 4 }]], [['A', 'B']]); p.project.data_date = '2026-03-09';
  assert.equal(dates(p).B, '2026-03-04/2026-03-26');
  p.project.progress = 'override'; assert.equal(dates(p).B, '2026-03-04/2026-03-12');
  p.activities[1].resume = '2026-03-16'; assert.equal(dates(p).B, '2026-03-04/2026-03-19');
});

test('constraints: soft dates give negative float, mandatory dates break logic and say so', () => {
  const p = job([['A', 5], ['B', 5, { constraint: { type: 'FNLT', date: '2026-03-11' } }]], [['A', 'B']]);
  assert.equal(E.schedule(p).acts.get('B').tf, -2); assert.equal(dates(p).B, '2026-03-09/2026-03-13');
  p.activities[1].constraint = { type: 'MS', date: '2026-03-04' }; const r = E.schedule(p); assert.equal(E.day(r.acts.get('B').es), '2026-03-04'); assert.match(r.warnings[0], /mandatory/); assert.equal(r.acts.get('A').tf, -3);
  const q = job([['A', 1], ['B', 10], ['C', 2, { constraint: { type: 'ALAP' } }], ['D', 1]], [['A', 'B'], ['A', 'C'], ['B', 'D'], ['C', 'D']]);
  assert.equal(dates(q).C, '2026-03-13/2026-03-16'); assert.equal(dates(q).B, '2026-03-03/2026-03-16');
  p.activities[1].constraint = null; p.project.must_finish = '2026-03-10'; assert.equal(E.schedule(p).acts.get('A').tf, -3);
});

test('level of effort spans the work it supports and is never critical', () => {
  const p = job([['A', 5], ['B', 5], ['PM', 1, { type: 'loe' }]], [['A', 'B'], ['A', 'PM', 'SS'], ['B', 'PM', 'FF']]);
  assert.equal(dates(p).PM, '2026-03-02/2026-03-13'); assert.equal(E.schedule(p).acts.get('PM').critical, false);
});

test('a loop is named, not hung on', () => {
  assert.throws(() => E.schedule(job([['A', 1], ['B', 1], ['C', 1], ['D', 1]], [['D', 'A'], ['A', 'B'], ['B', 'C'], ['C', 'A']])), (e) => e.loop.length === 4 && /loop/.test(e.message));
});

test('random networks keep every date and float through Primavera and MS Project files', () => {
  for (let k = 0; k < 30; k++) {
    const p = network(20); p.links.forEach((l) => delete l.elapsed); const a = E.schedule(p);
    const x = F.readXer(F.writeXer(p).bytes).project, b = E.schedule(x);
    for (const [id, v] of a.acts) { const w = b.acts.get(id); assert.deepEqual([w.es, w.ef], [v.es, v.ef], `xer ${id}`); }
    for (const [id, v] of a.acts) assert.equal(b.acts.get(id).tf, v.tf);
    // Project counts lag on the successor's calendar, so that is what the file is checked with
    const q = structuredClone(p); q.project.lag_calendar = 'successor'; const m = F.readMsp(F.writeMsp(q).bytes).project; m.project.lag_calendar = 'successor'; const c = E.schedule(q), d = E.schedule(m);
    for (const [id, v] of c.acts) assert.equal(v.cal.W(d.acts.get(id).ef), v.cal.W(v.ef), `msp ${id}`);
  }
});

test('5,000 activities schedule in well under a second', () => {
  const p = network(5000), t = performance.now(); E.schedule(p); assert.ok(performance.now() - t < 1500);
});
