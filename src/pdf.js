/* A PDF writer with no dependencies, and the printed schedule: summary, bar chart and look-ahead as real lines and text, not a picture.
 * Text in Western European letters uses the fonts every PDF reader has. Other alphabets are drawn by the browser (opts.raster) and placed
 * as sharp one-colour marks with the words kept behind them, so they can still be searched. */
(function (root, factory) {
  const node = typeof require === 'function' && typeof module === 'object';
  const api = factory(node ? require('./engine.js') : root.OSEngine, node ? require('./core.js') : root.OSCore, node ? require('./analyze.js') : root.OSAnalyze);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OSPdf = api;
})(typeof self !== 'undefined' ? self : this, function (E, C, A) {
  'use strict';
  const PAPER = { a4: [842, 595], a3: [1191, 842], a2: [1684, 1191], a1: [2384, 1684], letter: [792, 612], tabloid: [1224, 792], archd: [2592, 1728] }; // landscape, in points
  // character widths of Helvetica and Helvetica Bold, codes 32 to 255 of Windows-1252
  const W = [[278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584,750,556,0,222,556,333,1000,556,556,333,1000,667,333,1000,0,611,0,0,222,222,333,333,350,556,1000,333,1000,500,333,944,0,500,667,278,333,556,556,556,556,260,556,333,737,370,556,584,333,737,552,400,549,333,333,333,576,537,333,333,333,365,556,834,834,834,611,667,667,667,667,667,667,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,500,556,556,556,556,278,278,278,278,556,556,556,556,556,556,556,549,611,556,556,556,556,500,556,500], [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584,750,556,0,278,556,500,1000,556,556,333,1000,667,333,1000,0,611,0,0,278,278,500,500,350,556,1000,333,1000,556,333,944,0,500,667,278,333,556,556,556,556,280,556,333,737,370,556,584,333,737,552,400,549,333,333,333,576,556,333,333,333,365,556,834,834,834,611,722,722,722,722,722,722,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,556,556,556,556,556,278,278,278,278,611,611,611,611,611,611,611,549,611,611,611,611,611,556,611,556]].map((l) => Uint16Array.from(l));
  const HIGH = '\u20ac\u0000\u201a\u0192\u201e\u2026\u2020\u2021\u02c6\u2030\u0160\u2039\u0152\u0000\u017d\u0000\u0000\u2018\u2019\u201c\u201d\u2022\u2013\u2014\u02dc\u2122\u0161\u203a\u0153\u0000\u017e\u0178';
  const code = (ch) => { const c = ch.codePointAt(0); if ((c >= 32 && c < 127) || (c >= 160 && c < 256)) return c; const i = c ? HIGH.indexOf(ch) : -1; return i < 0 ? 0 : 128 + i; };
  const tidy = (s) => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/[\u2009\u202f]/g, ' ').normalize('NFC');
  const plain = (s) => [...s].every(code);
  const n2 = (v) => String(+(+v).toFixed(2));
  const enc = new TextEncoder(), utf16 = (s) => 'FEFF' + [...Array(s.length).keys()].map((i) => s.charCodeAt(i).toString(16).padStart(4, '0')).join('').toUpperCase();
  async function deflate(b) { if (typeof CompressionStream === 'undefined') return null; return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer()); }

  async function inflate(b) { return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()); }
  /** Read a company logo: PNG or JPEG bytes -> { w, h, jpeg } or { w, h, rgb }. See-through parts become white, as on paper. */
  async function image(b) {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength), no = (m) => { throw new E.ScheduleError(m || 'That logo could not be read. Use a PNG or JPEG.'); };
    if (b[0] === 0xff && b[1] === 0xd8) { let i = 2; while (i < b.length - 9) { if (b[i] !== 0xff) { i++; continue; } const k = b[i + 1]; if (k >= 0xc0 && k <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(k)) { if (![1, 3].includes(b[i + 9])) no('That JPEG uses print colours (CMYK). Save it as an ordinary RGB picture.'); return { w: v.getUint16(i + 7), h: v.getUint16(i + 5), jpeg: b, grey: b[i + 9] === 1, bytes: b, ext: 'jpeg' }; } if (k === 0xff) { i++; continue; } if (k === 0xd8 || (k >= 0xd0 && k <= 0xd7)) { i += 2; continue; } i += 2 + v.getUint16(i + 2); } no(); }
    if (!(b[0] === 0x89 && b[1] === 0x50)) no(); let at = 8, w = 0, h = 0, type = 0, pal, trns; const idat = [];
    while (at + 8 <= b.length) { const n = v.getUint32(at), k = String.fromCharCode(...b.subarray(at + 4, at + 8)), d = b.subarray(at + 8, at + 8 + n); if (k === 'IHDR') { w = v.getUint32(at + 8); h = v.getUint32(at + 12); type = d[9]; if (d[8] !== 8 || d[12]) no('That PNG is a kind this cannot read. Save it as an ordinary 8-bit PNG.'); } else if (k === 'PLTE') pal = d; else if (k === 'tRNS') trns = d; else if (k === 'IDAT') idat.push(d); at += 12 + n; }
    if (!w || !h || w * h > 25e6) no('That logo is too large. Use one under 25 megapixels.'); const all = new Uint8Array(idat.reduce((t, d) => t + d.length, 0)); let o = 0; for (const d of idat) { all.set(d, o); o += d.length; }
    const raw = await inflate(all), ch = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[type], line = w * ch, rgb = new Uint8Array(w * h * 3); let prev = new Uint8Array(line); if (raw.length < h * (line + 1)) no();
    for (let y = 0; y < h; y++) {
      const f = raw[y * (line + 1)], r = raw.subarray(y * (line + 1) + 1, (y + 1) * (line + 1));
      for (let i = 0; i < line; i++) { const a = i >= ch ? r[i - ch] : 0, u = prev[i], c = i >= ch ? prev[i - ch] : 0; let q = 0; if (f === 1) q = a; else if (f === 2) q = u; else if (f === 3) q = (a + u) >> 1; else if (f === 4) { const t = a + u - c, pa = Math.abs(t - a), pb = Math.abs(t - u), pc = Math.abs(t - c); q = pa <= pb && pa <= pc ? a : pb <= pc ? u : c; } r[i] += q; }
      for (let x = 0; x < w; x++) { let R, G, B, A_ = 255; const i = x * ch; if (type === 3) { const k = r[i]; R = pal[k * 3]; G = pal[k * 3 + 1]; B = pal[k * 3 + 2]; if (trns && k < trns.length) A_ = trns[k]; } else if (ch < 3) { R = G = B = r[i]; if (ch === 2) A_ = r[i + 1]; } else { R = r[i]; G = r[i + 1]; B = r[i + 2]; if (ch === 4) A_ = r[i + 3]; } const j = (y * w + x) * 3, k = 255 - A_; rgb[j] = (R * A_ + 255 * k) / 255; rgb[j + 1] = (G * A_ + 255 * k) / 255; rgb[j + 2] = (B * A_ + 255 * k) / 255; }
      prev = r;
    }
    return { w, h, rgb, bytes: b, ext: 'png' };
  }

  /** A document measured in points from the top left. */
  function doc(size, opts) {
    const [PW, PH] = size, pages = [], marks = new Map(), pics = []; let out = null, lost = false;
    const rgb = (c) => { const v = parseInt(c.slice(1), 16); return [v >> 16, (v >> 8) & 255, v & 255].map((x) => n2(x / 255)).join(' '); };
    // letters with no place in the built-in fonts: ask the browser to draw them, or fall back to the nearest plain letter and say so
    const drawn = (s, bold) => { const k = (bold ? 'b' : 'r') + s; if (!marks.has(k)) { const m = opts.raster ? opts.raster(s, bold) : null; marks.set(k, m && { ...m, name: `I${marks.size}`, text: s }); } return marks.get(k); };
    const near = (s) => [...s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l').replace(/Ł/g, 'L').replace(/ı/g, 'i')].map((c) => (code(c) ? c : (lost = true, '?'))).join('');
    const width = (str, sz, bold) => { let s = tidy(str); if (!plain(s)) { const m = drawn(s, bold); if (m) return (m.w / m.em) * sz; s = near(s); } let t = 0; for (const ch of s) t += W[bold ? 1 : 0][code(ch) - 32]; return (t * sz) / 1000; };
    const fit = (str, sz, bold, max) => { let s = tidy(str); if (width(s, sz, bold) <= max) return s; const l = [...s]; let a = 0, b = l.length; while (a < b) { const m = (a + b + 1) >> 1; if (width(l.slice(0, m).join('').trimEnd() + '…', sz, bold) <= max) a = m; else b = m - 1; } return a ? l.slice(0, a).join('').trimEnd() + '…' : ''; };
    const d = {
      w: PW, h: PH, width, lost: () => lost, count: () => pages.length,
      page() { out = []; pages.push(out); return d; }, at(i) { out = pages[i]; return d; },
      rect(x, y, w, h, fill) { out.push(`${rgb(fill)} rg ${n2(x)} ${n2(PH - y - h)} ${n2(w)} ${n2(h)} re f`); return d; },
      line(x1, y1, x2, y2, color, w, dash) { out.push(`${rgb(color)} RG ${n2(w || 0.5)} w [${dash || ''}] 0 d ${n2(x1)} ${n2(PH - y1)} m ${n2(x2)} ${n2(PH - y2)} l S`); return d; },
      poly(pts, o) { out.push(`${o.fill ? rgb(o.fill) + ' rg ' : ''}${o.stroke ? `${rgb(o.stroke)} RG ${n2(o.w || 0.5)} w [] 0 d ` : ''}${pts.map(([x, y], i) => `${n2(x)} ${n2(PH - y)} ${i ? 'l' : 'm'}`).join(' ')} ${o.fill ? 'h f' : 'S'}`); return d; },
      image(x, y, w, h, img) { let i = pics.indexOf(img); if (i < 0) i = pics.push(img) - 1; out.push(`q ${n2(w)} 0 0 ${n2(h)} ${n2(x)} ${n2(PH - y - h)} cm /P${i} Do Q`); return d; },
      /** Draw something faintly, turned `deg` about a point. The callback draws around 0,0 (measured down from the top left as usual). */
      faint(cx, cy, deg, fn) { const a = (deg * Math.PI) / 180, c = Math.cos(a), k = Math.sin(a); out.push(`q /G1 gs ${c.toFixed(4)} ${k.toFixed(4)} ${(-k).toFixed(4)} ${c.toFixed(4)} ${n2(cx)} ${n2(PH - cy)} cm 1 0 0 1 0 ${-PH} cm`); fn(); out.push('Q'); return d; },
      /** o: size, bold, color, align (left, right, center), max (width to fit in). Returns the width drawn. */
      text(x, y, str, o = {}) {
        const sz = o.size || 8, bold = !!o.bold; let s = tidy(str); if (o.max) s = fit(s, sz, bold, o.max); if (!s) return 0;
        const w = width(s, sz, bold), left = o.align === 'right' ? x - w : o.align === 'center' ? x - w / 2 : x, col = rgb(o.color || '#1d1d1f');
        if (!plain(s)) { const m = drawn(s, bold); if (m) { const k = sz / m.em; out.push(`/Span <</ActualText <${utf16(s)}>>> BDC q ${col} rg ${n2(m.w * k)} 0 0 ${n2(m.h * k)} ${n2(left)} ${n2(PH - y - (m.h - m.base) * k)} cm /${m.name} Do Q EMC`); return w; } s = near(s); }
        out.push(`BT /${bold ? 'F2' : 'F1'} ${n2(sz)} Tf ${col} rg ${n2(left)} ${n2(PH - y)} Td (${[...s].map((c) => { const v = code(c); return v > 126 ? '\\' + v.toString(8).padStart(3, '0') : c === '(' || c === ')' || c === '\\' ? '\\' + c : c; }).join('')}) Tj ET`); return w;
      },
      async bytes(info) {
        const objs = [], put = (body, stream) => { objs.push([body, stream]); return objs.length; }, packed = async (b, dict) => { const z = await deflate(b), data = z && z.length < b.length ? z : b; return put(`<<${dict || ''}/Length ${data.length}${data === z ? '/Filter/FlateDecode' : ''}>>`, data); };
        const cat = put(''), tree = put(''), f1 = put('<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>'), f2 = put('<</Type/Font/Subtype/Type1/BaseFont/Helvetica-Bold/Encoding/WinAnsiEncoding>>'), names = [];
        for (const m of marks.values()) if (m) names.push(`/${m.name} ${await packed(m.bits, `/Type/XObject/Subtype/Image/Width ${m.w}/Height ${m.h}/ImageMask true/BitsPerComponent 1/Decode[1 0]/Interpolate true`)} 0 R`);
        for (let i = 0; i < pics.length; i++) { const m = pics[i], dict = `/Type/XObject/Subtype/Image/Width ${m.w}/Height ${m.h}/ColorSpace/${m.grey ? 'DeviceGray' : 'DeviceRGB'}/BitsPerComponent 8`; names.push(`/P${i} ${m.jpeg ? put(`<<${dict}/Filter/DCTDecode/Length ${m.jpeg.length}>>`, m.jpeg) : await packed(m.rgb, dict)} 0 R`); }
        const res = put(`<</Font<</F1 ${f1} 0 R/F2 ${f2} 0 R>>/ExtGState<</G1<</ca 0.09/CA 0.09>>>>/XObject<<${names.join('')}>>>>`), kids = [];
        for (const pg of pages) { const c = await packed(enc.encode(pg.join('\n'))); kids.push(put(`<</Type/Page/Parent ${tree} 0 R/MediaBox[0 0 ${PW} ${PH}]/Resources ${res} 0 R/Contents ${c} 0 R>>`)); }
        objs[tree - 1][0] = `<</Type/Pages/Count ${kids.length}/Kids[${kids.map((k) => `${k} 0 R`).join(' ')}]>>`; objs[cat - 1][0] = `<</Type/Catalog/Pages ${tree} 0 R/Lang(${(opts.lang || 'en').replace(/[^\w-]/g, '')})/ViewerPreferences<</DisplayDocTitle true>>>>`;
        const about = put(`<</Title<${utf16(tidy(info.title))}>/Producer(OpenSchedule)/CreationDate(D:${new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)}Z)>>`);
        const parts = [], at = []; let pos = 0; const add = (b) => { const v = typeof b === 'string' ? enc.encode(b) : b; parts.push(v); pos += v.length; };
        add('%PDF-1.5\n'); add(new Uint8Array([37, 226, 227, 207, 211, 10])); objs.forEach(([body, stream], i) => { at.push(pos); add(`${i + 1} 0 obj\n${body}\n`); if (stream) { add('stream\n'); add(stream); add('\nendstream\n'); } add('endobj\n'); });
        const x = pos; add(`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map((v) => `${String(v).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<</Size ${objs.length + 1}/Root ${cat} 0 R/Info ${about} 0 R>>\nstartxref\n${x}\n%%EOF\n`);
        const all = new Uint8Array(pos); let o = 0; for (const b of parts) { all.set(b, o); o += b.length; } return all;
      },
    };
    return d;
  }

  const INK = '#1d1d1f', GREY = '#6e6e73', HAIR = '#d9d9de', BLUE = '#0071e3', RED = '#d70015', DONE = '#aeaeb2', PALE = '#f3f3f5', BASE = '#8e8e93';
  /** The Constructelligence mark: two chevrons on a navy tile. */
  function mark(d, x, y, s) { const k = s / 32, pt = (l) => l.map(([a, b]) => [x + a * k, y + b * k]); d.rect(x, y, s, s, '#17243f'); d.poly(pt([[6.99, 17.6], [16, 8.6], [25.01, 17.6], [22.6, 20], [16, 13.4], [9.4, 20]].map(([a, b]) => [a, b - 1.8])), { fill: '#ffffff' }); d.poly(pt([[10.1, 24.6], [16, 18.7], [21.9, 24.6], [19.5, 27], [16, 23.5], [12.5, 27]].map(([a, b]) => [a, b - 1.8])), { fill: '#e07a52' }); }
  const STAMPS = ['Draft', 'For review', 'For approval', 'Not for construction', 'Superseded'];

  /** The printed schedule. opts: paper, parts (any of summary, chart, lookahead), weeks, tr (translates a phrase), lang, raster,
   *  brand { name, contact, color, footer, logo (from image()), plain (leave our line off) }, watermark (words, or 'logo').
   *  Returns { bytes, notes, pages }. */
  async function schedule(p, opts = {}) {
    if (!p.activities.length) throw new E.ScheduleError('There is nothing in this schedule to print yet.');
    const size = PAPER[opts.paper || p.project.paper || 'letter']; if (!size) throw new E.ScheduleError(`Paper must be one of: ${Object.keys(PAPER).join(', ')}.`);
    const tr = opts.tr || ((s) => s), parts = opts.parts && opts.parts.length ? opts.parts : ['summary', 'chart', 'lookahead'], d = doc(size, opts), r = E.schedule(p), rows = C.rows(p, r), sm = A.summary(p, r), M = 30, R = d.w - M, foot = d.h - 38, brand = opts.brand || {}, TONE = /^#[0-9a-f]{6}$/i.test(brand.color || '') ? brand.color : INK, logo = brand.logo || null;
    const loc = opts.lang ? `${opts.lang}-u-nu-latn-ca-gregory` : 'en-US', fmt = new Intl.DateTimeFormat(loc, { timeZone: 'UTC', day: 'numeric', month: 'short', year: '2-digit' }), long = new Intl.DateTimeFormat(loc, { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' }), mon = new Intl.DateTimeFormat(loc, { timeZone: 'UTC', month: 'short' });
    const D = (s, f) => (s ? (f || fmt).format(new Date(s.slice(0, 10) + 'T00:00:00Z')) : ''), days = (n) => `${n} ${Math.abs(n) === 1 ? 'day' : 'days'}`, late = (n) => tr(n > 0 ? `${days(n)} late` : n < 0 ? `${days(-n)} early` : 'on time');
    const stamp = () => { const w = opts.watermark; if (!w) return; if (w === 'logo') { if (!logo) return; const k = Math.min((d.w * 0.5) / logo.w, (d.h * 0.45) / logo.h); d.faint(d.w / 2, d.h / 2, 0, () => d.image((-logo.w * k) / 2, (-logo.h * k) / 2, logo.w * k, logo.h * k, logo)); return; } const t = tr(C.text(w, 40)).toUpperCase(), size = Math.min(130, (Math.hypot(d.w, d.h) * 0.62) / Math.max(1, d.width(t, 1, true))); d.faint(d.w / 2, d.h / 2, (Math.atan2(d.h, d.w) * 180) / Math.PI, () => d.text(0, size * 0.35, t, { size, bold: true, align: 'center', color: '#3a3a40' })); };
    const head = (title) => { d.page(); let x0 = M; if (logo) { const k = Math.min(110 / logo.w, 30 / logo.h); d.image(M, 27 + (30 - logo.h * k) / 2, logo.w * k, logo.h * k, logo); x0 = M + logo.w * k + 12; } d.text(x0, 41, p.project.name, { size: 15, bold: true, max: d.w * 0.6 - x0 }); d.text(x0, 54, [brand.name, tr(title), `${tr('Data date')} ${D(sm.data_date, long)}`].filter(Boolean).join('   '), { size: 8, color: GREY, max: d.w * 0.6 - x0 }); d.text(R, 41, `${tr('Finish')} ${D(sm.finish, long)}`, { size: 11, bold: true, align: 'right' }); if (sm.contract_finish) d.text(R, 54, `${tr('Against contract')}: ${late(sm.days_late)}`, { size: 8, align: 'right', color: sm.days_late > 0 ? RED : GREY }); d.line(M, 62, R, 62, TONE, brand.color ? 1.8 : 0.8); return 62; };

    if (parts.includes('summary')) {
      let y = head('Summary') + 18; const cell = (R - M) / 4;
      const facts = [[tr('Finish'), D(sm.finish, long)], sm.contract_finish && [tr('Contract finish'), D(sm.contract_finish, long), late(sm.days_late), sm.days_late > 0], sm.baseline_finish && [tr('Baseline'), D(sm.baseline_finish, long), late(sm.slip_from_baseline), sm.slip_from_baseline > 0], [tr('Complete'), `${sm.percent_complete}%`], [tr('Activities'), String(sm.activities)], [tr('Critical'), String(sm.critical)], [tr('In progress'), String(sm.in_progress)], [tr('Open roadblocks'), String((p.roadblocks || []).filter((b) => !b.cleared).length)]].filter(Boolean);
      facts.forEach(([k, v, more, bad], i) => { const x = M + (i % 4) * cell, yy = y + Math.floor(i / 4) * 46; d.text(x, yy + 8, k, { size: 7.5, color: GREY, max: cell - 8 }); d.text(x, yy + 24, v, { size: 14, bold: true, max: cell - 8 }); if (more) d.text(x, yy + 35, more, { size: 7.5, color: bad ? RED : GREY, max: cell - 8 }); });
      y += Math.ceil(facts.length / 4) * 46 + 14;
      const table = (title, heads, list) => { if (!list.length || y > foot - 60) return; d.text(M, y, title, { size: 10.5, bold: true }); y += 14; const xs = []; let x = M; for (const h of heads) { xs.push(x); x += h[1] * (R - M); } heads.forEach((h, i) => d.text(h[2] ? xs[i] + h[1] * (R - M) - 8 : xs[i], y, h[0], { size: 7, color: GREY, align: h[2] ? 'right' : 'left', max: h[1] * (R - M) - 8 })); y += 4; d.line(M, y, R, y, INK, 0.5);
        const room = Math.max(1, Math.floor((foot - y - 14) / 13)), some = list.slice(0, room); for (const row of some) { y += 13; row.forEach((v, i) => { const h = heads[i], bad = v && v.bad; d.text(h[2] ? xs[i] + h[1] * (R - M) - 8 : xs[i], y - 3.5, bad ? v.bad : v, { size: 8, align: h[2] ? 'right' : 'left', max: h[1] * (R - M) - 8, color: bad ? RED : INK }); }); d.line(M, y, R, y, HAIR, 0.4); } if (some.length < list.length) { y += 11; d.text(M, y, `+ ${list.length - some.length}`, { size: 7.5, color: GREY }); } y += 24; };
      const path = rows.filter((x) => x.longest_path && x.status !== 'complete').sort((a, b) => (a.start < b.start ? -1 : 1));
      table(tr('Critical path'), [['ID', 0.08], [tr('Activity'), 0.42], [tr('Trade'), 0.18], [tr('Start'), 0.12], [tr('Finish'), 0.12], [tr('Float'), 0.08, 1]], path.map((x) => [x.id, x.name, x.trade, D(x.start), D(x.finish), x.total_float < 0 ? { bad: String(x.total_float) } : String(x.total_float ?? '')]));
      if (sm.baseline_finish) table(tr('Milestones'), [['ID', 0.08], [tr('Activity'), 0.44], [tr('Baseline'), 0.16], [tr('Finish'), 0.16], ['', 0.16]], rows.filter((x) => /milestone/.test(x.type) && x.baseline_finish).map((x) => [x.id, x.name, D(x.baseline_finish), D(x.finish), x.slip > 0 ? { bad: late(x.slip) } : late(x.slip || 0)]));
    }

    if (parts.includes('chart')) {
      const list = C.outline(p, rows), RH = 13.5, wide = d.w > 1000, cols = [['ID', wide ? 58 : 46], [tr('Activity'), wide ? 230 : 172], [tr('Days'), 28, 1], [tr('Start'), 52, 1], [tr('Finish'), 52, 1], [tr('Float'), 30, 1]], L = M + cols.reduce((t, c) => t + c[1], 0) + 8, bl = rows.reduce((m, x) => (x.baseline_finish > m ? x.baseline_finish : m), '');
      const lo = Math.floor(Math.min(r.start, r.dataDate) / E.DAY) - 2, hi = Math.max(Math.ceil(r.finish / E.DAY), r.must == null ? 0 : Math.ceil(r.must / E.DAY), bl ? E.dayIndex(bl) + 1 : 0) + 3, px = (R - L) / (hi - lo), X = (t) => L + (t / E.DAY - lo) * px, top = 92, per = Math.floor((foot - top - 4) / RH);
      for (let from = 0; from < list.length; from += per) {
        head('Schedule'); const some = list.slice(from, from + per), end = top + some.length * RH; let x = M; for (const [t, w, right] of cols) { d.text(right ? x + w - 4 : x, 86, t, { size: 7, color: GREY, align: right ? 'right' : 'left', max: w - 5 }); x += w; }
        // time scale: months, then weeks when there is room
        let year = '', last = -99; for (let i = lo; i < hi; i++) { const s = E.fromIndex(i), gx = L + (i - lo) * px; if (s.slice(8) === '01') { d.line(gx, 66, gx, end, HAIR, 0.4); if (gx - last > 24) { const t = `${mon.format(new Date(s + 'T00:00:00Z'))}${s.slice(0, 4) !== year ? ` ${s.slice(0, 4)}` : ''}`, w = d.width(t, 7, true); if (gx + w + 3 < R) { d.text(gx + 3, 74, t, { size: 7, bold: true }); last = gx + w - 14; year = s.slice(0, 4); } } } else if (px * 7 > 13 && E.weekday(i) === 1) d.text(gx + 1, 86, String(+s.slice(8)), { size: 6, color: GREY }); if (px > 2.2 && !r.defaultCal.works(i)) d.rect(gx, top, px, end - top, '#f5f5f7'); }
        d.line(M, 90, R, 90, INK, 0.5); const at = new Map(some.map((q, i) => [q.x && q.x.id, top + i * RH]));
        if (r.links.length < 1500) for (const l of r.links) { const a = at.get(l.from), b = at.get(l.to); if (a === undefined || b === undefined) continue; const u = r.acts.get(l.from), v = r.acts.get(l.to), x1 = X(l.type[0] === 'F' ? u.ef : u.es), x2 = X(l.type[1] === 'S' ? v.es : v.ef) + (l.type[1] === 'S' ? 1 : -1), y1 = a + RH / 2, y2 = b + (b > a ? 3 : RH - 3), hot = u.longest && v.longest && !u.done; d.poly(x2 >= x1 ? [[x1, y1], [x2, y1], [x2, y2]] : [[x1, y1], [x1 + 2, y1], [x1 + 2, a + (b > a ? RH : 0)], [x2, a + (b > a ? RH : 0)], [x2, y2]], { stroke: hot ? '#e8848f' : '#b9b9bf', w: 0.4 }); }
        some.forEach((q, i) => {
          const y = top + i * RH, ty = y + 9.4; d.line(M, y + RH, L - 8, y + RH, HAIR, 0.3);
          if (q.w) { d.rect(M, y, L - 8 - M, RH, PALE); d.text(M + 3 + q.depth * 7, ty, q.w.name, { size: 7.5, bold: true, max: L - 130 - M }); d.text(L - 42, ty, D(E.finishDay(q.ef)), { size: 7, color: GREY, align: 'right' }); const a = X(q.es), b = X(q.ef); d.rect(a, y + 4.5, Math.max(1, b - a), 2.4, INK); return; }
          const z = q.x, a = r.acts.get(z.id), ms = /milestone/.test(z.type), hot = z.critical, col = z.status === 'complete' ? DONE : hot ? RED : BLUE, x1 = X(a.es), x2 = X(a.ef); let cx = M; const put = (v, c, o) => { d.text(c[2] ? cx + c[1] - 4 : cx, ty, v, { size: 7.5, align: c[2] ? 'right' : 'left', max: c[1] - 5, ...o }); cx += c[1]; };
          put(z.id, cols[0], { color: GREY }); const pad = q.depth * 6; d.text(cx + pad, ty, z.name, { size: 7.5, max: cols[1][1] - 6 - pad }); cx += cols[1][1]; put(ms ? '' : String(z.duration), cols[2]); put(D(z.start), cols[3], { bold: !!z.actual_start, max: 52 }); put(D(z.finish), cols[4], { bold: !!z.actual_finish, max: 52 }); put(z.total_float == null ? '' : String(z.total_float), cols[5], { color: hot ? RED : INK });
          if (z.baseline_start) d.rect(X(E.dayIndex(z.baseline_start) * E.DAY), y + 10.4, Math.max(1.5, (E.dayIndex(z.baseline_finish) - E.dayIndex(z.baseline_start) + 1) * px), 1.5, BASE);
          if (z.total_float > 0 && X(a.lf) > x2 + 2) d.line(x2, y + 6.4, X(a.lf), y + 6.4, BASE, 0.4, '1.2 1.2');
          if (ms) d.poly([[x2, y + 2.6], [x2 + 3.8, y + 6.4], [x2, y + 10.2], [x2 - 3.8, y + 6.4]], { fill: col }); else { d.rect(x1, y + 3.4, Math.max(1, x2 - x1), 6, col); if (a.started && !a.done) { const w = Math.max(0, Math.min(x2, X(r.dataDate)) - x1); if (w) d.rect(x1, y + 3.4, w, 6, DONE); } }
        });
        const dx = X(r.dataDate); d.line(dx, 66, dx, end, INK, 0.9); if (r.must != null) d.line(X(r.must), 66, X(r.must), end, RED, 0.7, '3 2');
        let kx = M; const key = (draw, t) => { draw(kx); kx += 14; kx += d.text(kx, foot + 7, t, { size: 6.5, color: GREY }) + 12; }, box = (c, h) => (x0) => d.rect(x0, foot + 6.5 - (h || 5), 11, h || 5, c); key(box(RED), tr('Critical')); key(box(BLUE), tr('Not critical')); key(box(DONE), tr('Done')); if (bl) key(box(BASE, 1.6), tr('Baseline')); key((x0) => d.line(x0, foot + 4, x0 + 11, foot + 4, BASE, 0.5, '1.2 1.2'), tr('Float')); key((x0) => d.line(x0 + 5, foot - 1, x0 + 5, foot + 8, INK, 1), tr('Data date')); if (r.must != null) key((x0) => d.line(x0 + 5, foot - 1, x0 + 5, foot + 8, RED, 0.8, '3 2'), tr('Contract finish')); if (rows.some((q) => q.actual_start)) d.text(kx, foot + 7, tr('Bold dates have happened'), { size: 6.5, color: GREY });
      }
    }

    if (parts.includes('lookahead')) {
      const la = A.lookahead(p, opts.weeks || 3), from = E.dayIndex(la.from), n = E.dayIndex(la.to) - from + 1, list = [], by = new Map(); for (const x of la.rows) { const k = x.trade || '-'; (by.get(k) || by.set(k, []).get(k)).push(x); } for (const k of [...by.keys()].sort()) { list.push({ trade: k }); list.push(...by.get(k)); }
      const L = M + Math.min(330, (R - M) * 0.44), cw = (R - L) / n, RH = 15, top = 92, per = Math.floor((foot - top) / RH); for (let at = 0; at < list.length; at += per) {
        head('Look-ahead'); const some = list.slice(at, at + per), end = top + some.length * RH; d.text(M, 86, tr('Activity'), { size: 7, color: GREY }); d.text(L - 66, 86, tr('Start'), { size: 7, color: GREY, align: 'right' }); d.text(L - 12, 86, tr('Finish'), { size: 7, color: GREY, align: 'right' });
        for (let i = 0; i < n; i++) { const s = E.fromIndex(from + i), x = L + i * cw; if (!r.defaultCal.works(from + i)) d.rect(x, top, cw, end - top, '#f0f0f3'); if (E.weekday(from + i) === 1 || i === 0) { d.line(x, 66, x, end, HAIR, 0.5); if (n - i > 3) d.text(x + 3, 74, D(s), { size: 7, bold: true }); } if (cw > 8.5) d.text(x + cw / 2, 86, String(+s.slice(8)), { size: 6, color: GREY, align: 'center' }); }
        d.line(M, 90, R, 90, INK, 0.5); some.forEach((q, i) => { const y = top + i * RH; if (q.trade !== undefined && !q.id) { d.rect(M, y, R - M, RH, PALE); d.text(M + 3, y + 10.4, q.trade, { size: 8, bold: true, max: L - M }); return; } const z = rows.find((v) => v.id === q.id), a = r.acts.get(q.id), room = L - M - 126; d.text(M, y + 10, q.id, { size: 7.5, color: GREY, max: 44 }); d.text(M + 46, y + 10, q.name, { size: 7.5, max: room - 40 }); d.text(L - 66, y + 10, D(z.start), { size: 7.5, align: 'right' }); d.text(L - 12, y + 10, D(z.finish), { size: 7.5, align: 'right' }); for (let k = 0; k < n; k++) { const t = from + k; if ((t + 1) * E.DAY > a.rs && t * E.DAY < a.ef && a.cal.works(t) && !a.done) d.rect(L + k * cw + 0.4, y + 4, cw - 0.8, 7, z.critical ? RED : BLUE); } if (/milestone/.test(z.type)) { const x = L + (E.dayIndex(z.finish) - from + 0.5) * cw; if (x > L && x < R) d.poly([[x, y + 3.4], [x + 4, y + 7.4], [x, y + 11.4], [x - 4, y + 7.4]], { fill: z.critical ? RED : BLUE }); } d.line(M, y + RH, R, y + RH, HAIR, 0.3); });
      } if (!list.length) { head('Look-ahead'); d.text(M, 100, tr('Nothing is planned in these weeks.'), { size: 9 }); }
    }
    const total = d.count(); if (!total) throw new E.ScheduleError('Choose at least one part to print.'); for (let i = 0; i < total; i++) { d.at(i); const y = d.h - 13; stamp(); let left = M; if (!brand.plain) { mark(d, M, y - 9.5, 13); left = M + 18 + d.text(M + 18, y, tr('OpenSchedule by Constructelligence'), { size: 7, color: GREY }); } const own = [brand.name, brand.contact, brand.footer].filter(Boolean).join('   '); if (own) d.text(brand.plain ? M : (left + R) / 2, y, own, { size: 7, color: GREY, align: brand.plain ? 'left' : 'center', max: brand.plain ? R - M - 60 : R - left - 90 }); d.text(R, y, `${i + 1} / ${total}`, { size: 7, color: GREY, align: 'right' }); }
    const bytes = await d.bytes({ title: p.project.name }); return { bytes, pages: total, notes: d.lost() ? ['Some letters are not in the fonts used here and became "?". Export the PDF from the app to keep them.'] : [] };
  }
  return { PAPER, STAMPS, image, doc, schedule, mark };
});
