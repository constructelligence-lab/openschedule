// Microsoft Project .mpp files: opening them, and keeping Project's own details through an edit.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { clinic, compound } from './mpp-file.mjs';
const need = createRequire(import.meta.url), F = need('../src/formats.js'), C = need('../src/core.js'), E = need('../src/engine.js'), Mpp = need('../src/mpp.js');
const get = (p, id) => p.activities.find((a) => a.id === id), day = (p, id) => { const x = E.schedule(p).acts.get(id); return [E.iso(x.es), E.iso(x.ef)]; }, again = async (p) => (await F.open(new Uint8Array(F.writeMsp(p).bytes), 'back.xml')).project;

test('.mpp: work, groups, links, crews and columns are read, and the dates come out the same', async () => {
  const o = await F.open(clinic(), 'clinic.mpp'), p = o.project, g = F.agreement(p, o.source); assert.equal(p.project.name, 'Clinic'); assert.deepEqual(p.activities.map((a) => [a.id, a.name, a.duration]), [['12', 'Pour footings', 5], ['31', 'Erect steel', 3.75], ['40', 'Owner walk', 2]]);
  assert.equal(g.dates, g.of); assert.equal(g.of, 3); assert.deepEqual(p.wbs.map((w) => [w.id, w.name]), [['S7', 'Structure']]); assert.equal(get(p, '12').wbs, 'S7'); assert.deepEqual(p.links.map((l) => [l.from, l.to, l.type]), [['12', '31', 'FS']]);
  assert.deepEqual(p.fields.map((f) => f.name), ['Bid package']); assert.equal(Object.values(get(p, '31').fields)[0], 'BP-05'); assert.equal(p.resources[0].name, 'Carpenters'); assert.equal(get(p, '12').assign[0].units, 2);
});
test('.mpp: a week with its own hours and a holiday that repeats every year', async () => {
  const p = (await F.open(clinic(), 'clinic.mpp')).project; assert.deepEqual(day(p, '31'), ['2026-03-09T07:00', '2026-03-11T18:00']); const off = p.calendars[0].holidays.map((h) => h.date); for (const y of [2026, 2027, 2028]) assert.ok(off.includes(`${y}-12-25`), String(y));
});
test('.mpp: a typed date holds, and is not turned into a constraint on the way back', async () => {
  const p = (await F.open(clinic(), 'clinic.mpp')).project; assert.deepEqual(day(p, '40'), ['2026-04-06T08:00', '2026-04-07T17:00']); const x = new TextDecoder().decode(F.writeMsp(p).bytes), t = x.slice(x.indexOf('<UID>40</UID>')); assert.match(t, /<Manual>1<\/Manual>/); assert.match(t, /<ManualStart>2026-04-06T08:00:00</); assert.match(t, /<ConstraintType>0</);
});
test('.mpp: an edit is saved as Project XML with the IDs, priorities and columns Project gave it', async () => {
  const p = (await F.open(clinic(), 'clinic.mpp')).project; C.updateActivity(p, '12', { duration: 7 }); const n = C.addActivity(p, { name: 'Grout base plates', duration: 1, wbs: 'S7' }), q = await again(p), x = new TextDecoder().decode(F.writeMsp(p).bytes);
  assert.equal(get(q, '12').duration, 7); assert.deepEqual(get(q, '12').msp, get(p, '12').msp); assert.equal(get(q, '12').msp.priority, 800); assert.equal(get(q, '12').msp.uid, 12); assert.deepEqual(q.fields, p.fields); assert.deepEqual(get(q, '12').fields, get(p, '12').fields); assert.ok(q.activities.some((a) => a.name === 'Grout base plates')); assert.ok(n);
  const uids = [...x.slice(x.indexOf('<Tasks>'), x.indexOf('</Tasks>')).matchAll(/<Task><UID>(\d+)</g)].map((m) => m[1]); assert.equal(new Set(uids).size, uids.length); assert.deepEqual(uids.slice(0, 3), ['7', '12', '31'], 'rows stay in order'); assert.ok(uids.indexOf('40') > uids.indexOf('31')); for (const a of p.activities) assert.deepEqual(day(q, q.activities.find((b) => b.name === a.name).id), day(p, a.id), a.name);
});
test('.mpp: a copied activity does not take the original\'s Project ID', async () => {
  const p = (await F.open(clinic(), 'clinic.mpp')).project; p.activities.push({ ...structuredClone(get(p, '12')), id: 'COPY' }); const x = new TextDecoder().decode(F.writeMsp(C.clean(p)).bytes); assert.equal(x.match(/<Task><UID>12</g).length, 1);
});
test('.mpp: old, locked and damaged files are refused in plain words', async () => {
  await assert.rejects(F.open(clinic({ folder: '   19' }), 'a.mpp'), /Project 2003 or earlier/); await assert.rejects(F.open(clinic({ locked: true }), 'a.mpp'), /locked with a password/); await assert.rejects(F.open(compound({ Letter: new Uint8Array(600) }), 'a.doc'), /neither a Microsoft Project file nor an Excel workbook/);
  const b = clinic(); let read = 0; for (let k = 1; k < 60; k++) { const cut = k % 2 ? b.slice(0, Math.floor((b.length * k) / 60)) : b.slice(); if (!(k % 2)) for (let i = 0; i < 40; i++) cut[512 + ((k * 7919 + i * 104729) % (cut.length - 512))] ^= 0xff; try { await F.open(cut, 'a.mpp'); read++; } catch (e) { assert.equal(e.name, 'ScheduleError', `${k}: ${e.stack}`); } } assert.ok(read < 60);
});
test('.mpp: notes lose their formatting codes and keep their words', () => { assert.equal(Mpp.plain('{\\rtf1\\ansi{\\fonttbl{\\f0 Arial;}}\\f0 Crane \\b booked\\b0\\par Gate 2 \\\'e9}'), 'Crane booked\nGate 2 é'); assert.equal(Mpp.plain('Just words'), 'Just words'); });
test('an empty schedule can still be saved for Project', () => { assert.match(new TextDecoder().decode(F.writeMsp(C.blank({ start: '2026-03-02' })).bytes), /<Tasks><\/Tasks>/); });
