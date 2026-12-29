/* Sending a schedule to someone without a server. A share link carries the whole schedule inside itself, after the # sign, which browsers
 * never send over the network. An email draft is an .eml file with the documents attached, which mail programs open ready to send. */
(function (root, factory) {
  const node = typeof require === 'function' && typeof module === 'object';
  const api = factory(node ? require('./engine.js') : root.OSEngine, node ? require('./core.js') : root.OSCore, node ? require('./analyze.js') : root.OSAnalyze);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OSShare = api;
})(typeof self !== 'undefined' ? self : this, function (E, C, A) {
  'use strict';
  const MAX = 30e6, enc = new TextEncoder(), dec = new TextDecoder();
  const b64 = (b) => { let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); };
  async function through(bytes, stream, limit) { const r = new Blob([bytes]).stream().pipeThrough(stream).getReader(), parts = []; let n = 0; for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (limit && n > limit) { r.cancel().catch(() => {}); throw new E.ScheduleError('That link holds too much to open.'); } parts.push(value); } const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; }
  /** A copy fit to send. Private parts are left out unless asked for: notes, money, photos, the kept parts of a P6 file, history, weekly promises, roadblocks and saved updates. */
  function bare(q) { const money = new Set((q.fields || []).filter((f) => f.type === 'cost').map((f) => f.id)); for (const r of q.resources || []) delete r.rate; for (const a of q.activities) { delete a.cost; delete a.actual_cost; delete a.rate_per_day; if (a.baseline) delete a.baseline.cost; for (const k of a.assign || []) { delete k.cost; delete k.actual_cost; delete k.left_cost; } for (const k of Object.keys(a.fields || {})) if (money.has(k)) delete a.fields[k]; } if (q.fields) q.fields = q.fields.filter((f) => f.type !== 'cost'); }
  function copyOf(p, keep = {}) {
    const q = JSON.parse(JSON.stringify(p)); if (!keep.notes) for (const a of q.activities) delete a.notes; delete q.requests; if (!keep.photos) { delete q.photos; delete q.site; } if (!(keep.notes && keep.costs)) delete q.p6; if (!keep.costs) { bare(q); for (const u of q.updates || []) bare(u.project); } if (!keep.history) q.history = []; if (!keep.weekly) { q.weekly = []; q.roadblocks = []; } if (!keep.updates) q.updates = []; else for (const u of q.updates || []) { for (const a of u.project.activities) { if (!keep.notes) delete a.notes; } if (!keep.history) u.project.history = []; } return C.clean(q);
  }
  async function pack(p) { const z = await through(enc.encode(JSON.stringify(p)), new CompressionStream('deflate-raw')); return b64(z).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  async function unpack(s) { let b; try { b = Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)); return C.clean(JSON.parse(dec.decode(await through(b, new DecompressionStream('deflate-raw'), MAX)))); } catch (e) { if (e.name === 'ScheduleError') throw e; throw new E.ScheduleError('That share link is incomplete. Some email and chat programs cut long links short: ask for the file instead.'); } }

  /** The words of a short update, ready to send. */
  function message(p, tr) {
    const t = tr || ((s) => s), s = A.summary(p), late = (n) => t(n > 0 ? `${n} ${n === 1 ? 'day' : 'days'} late` : n < 0 ? `${-n} ${n === -1 ? 'day' : 'days'} early` : 'on time'), next = A.lookahead(p, 2).rows.slice(0, 8);
    return { subject: `${s.name}: ${t('Schedule')}, ${s.data_date}`, body: [`${t('Finish')}: ${s.finish}`, s.contract_finish ? `${t('Contract finish')}: ${s.contract_finish} (${late(s.days_late)})` : '', `${t('Complete')}: ${s.percent_complete}%`, `${t('Data date')}: ${s.data_date}`, next.length ? `\n${t('Next two weeks')}:` : '', ...next.map((x) => `- ${x.name}${x.trade ? ` (${x.trade})` : ''}, ${x.start} - ${x.finish}`)].filter(Boolean).join('\n') };
  }
  const mailto = (to, subject, body) => `mailto:${encodeURIComponent(to || '').replace(/%40/g, '@').replace(/%2C/g, ',')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body.replace(/\n/g, '\r\n'))}`;
  /** An unsent message with files attached: { to, subject, body, files: [{ name, type, bytes }] } -> text of an .eml file. */
  function eml(o) {
    const clean = (s) => String(s || '').replace(/[\r\n]+/g, ' ').trim(), word = (s) => (/^[\x20-\x7e]*$/.test(s) ? s : (s.match(/.{1,14}/gsu) || []).map((x) => `=?UTF-8?B?${b64(enc.encode(x))}?=`).join('\r\n ')), wrap = (b) => (b64(b).match(/.{1,76}/g) || []).join('\r\n'), B = `=_openschedule_${Date.now().toString(36)}`, to = clean(o.to).split(/[,;\s]+/).filter((x) => /^[^@\s<>"]+@[^@\s<>"]+$/.test(x)).join(', ');
    const name = (n) => `filename="${clean(n).replace(/[^\x20-\x7e]|["\\]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(clean(n))}`;
    return [`To: ${to}`, `Subject: ${word(clean(o.subject))}`, 'X-Unsent: 1', 'MIME-Version: 1.0', `Content-Type: multipart/mixed; boundary="${B}"`, '', `--${B}`, 'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: base64', '', wrap(enc.encode(String(o.body || '').replace(/\r?\n/g, '\r\n'))), ...(o.files || []).flatMap((f) => [`--${B}`, `Content-Type: ${f.type || 'application/octet-stream'}`, `Content-Disposition: attachment; ${name(f.name)}`, 'Content-Transfer-Encoding: base64', '', wrap(typeof f.bytes === 'string' ? enc.encode(f.bytes) : f.bytes)]), `--${B}--`, ''].join('\r\n');
  }
  return { copyOf, pack, unpack, message, mailto, eml };
});
