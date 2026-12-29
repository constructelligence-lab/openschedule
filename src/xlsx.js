/* A small .xlsx writer and reader with no dependencies. Writes formatted sheets (real dates, filters, frozen headings, print set-up) into a stored zip;
 * reads the cell values of an .xlsx someone else saved (shared or inline strings and numbers). Not a general spreadsheet library. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OSXlsx = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const enc = new TextEncoder();
  const TABLE = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc32 = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = TABLE[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

  function zip(files) {
    const parts = [], central = [];
    let offset = 0;
    const header = (size, fields) => { const b = new Uint8Array(size), v = new DataView(b.buffer); for (const [at, n, val] of fields) n === 2 ? v.setUint16(at, val, true) : v.setUint32(at, val, true); return b; };
    for (const [name, text] of files) {
      const nm = enc.encode(name), data = typeof text === 'string' ? enc.encode(text) : text, crc = crc32(data);
      const local = header(30, [[0, 4, 0x04034b50], [4, 2, 20], [12, 2, 33], [14, 4, crc], [18, 4, data.length], [22, 4, data.length], [26, 2, nm.length]]);
      central.push(header(46, [[0, 4, 0x02014b50], [4, 2, 20], [6, 2, 20], [14, 2, 33], [16, 4, crc], [20, 4, data.length], [24, 4, data.length], [28, 2, nm.length], [42, 4, offset]]), nm);
      parts.push(local, nm, data);
      offset += local.length + nm.length + data.length;
    }
    const cdSize = central.reduce((s, b) => s + b.length, 0);
    const end = header(22, [[0, 4, 0x06054b50], [8, 2, files.length], [10, 2, files.length], [12, 4, cdSize], [16, 4, offset]]);
    const all = parts.concat(central, [end]);
    const out = new Uint8Array(all.reduce((s, b) => s + b.length, 0));
    let at = 0; for (const b of all) { out.set(b, at); at += b.length; }
    return out;
  }

  const esc = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const col = (i) => { let s = ''; for (i += 1; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s; return s; };

  /* Looks a cell can have. A cell is a plain value, or { v, s: 'name' }; dates are { v: 'YYYY-MM-DD', s: 'date' } and become real dates. */
  const INK = 'FF1D1D1F', GREY = 'FF6E6E73';
  const LOOK = {
    '': {}, head: { bold: 1, line: 1, wrap: 1 }, title: { bold: 1, size: 16 }, muted: { color: GREY }, bold: { bold: 1 }, group: { bold: 1, fill: 'FFF3F3F5' }, bad: { bold: 1, color: 'FFD70015' }, good: { color: 'FF1D7A37' },
    date: { fmt: 164 }, groupdate: { bold: 1, fill: 'FFF3F3F5', fmt: 164 }, factdate: { bold: 1, fmt: 164, align: 'left' }, num: { fmt: 165 }, badnum: { fmt: 165, color: 'FFD70015' }, pct: { fmt: 9 }, factpct: { bold: 1, fmt: 166, align: 'left' }, fact: { bold: 1, align: 'left' }, money: { fmt: 3 }, wrap: { wrap: 1 }, week: { fmt: 167, rotate: 1, size: 8, color: GREY },
    crit: { fill: 'FFD70015' }, bar: { fill: 'FF0071E3' }, done: { fill: 'FFAEAEB2' }, sum: { fill: INK }, now: { left: 1 }, off: { fill: 'FFF3F3F5' },
  };
  const NAMES = Object.keys(LOOK), idx = (n) => Math.max(0, NAMES.indexOf(n || ''));
  function stylesXml() {
    const fonts = [], fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'], borders = ['<border><left/><right/><top/><bottom/><diagonal/></border>'], at = (l, x) => { const i = l.indexOf(x); return i >= 0 ? i : l.push(x) - 1; };
    const xfs = NAMES.map((n) => { const k = LOOK[n], font = at(fonts, `<font>${k.bold ? '<b/>' : ''}<sz val="${k.size || 10}"/><color rgb="${k.color || INK}"/><name val="Arial"/><family val="2"/></font>`), fill = k.fill ? at(fills, `<fill><patternFill patternType="solid"><fgColor rgb="${k.fill}"/><bgColor indexed="64"/></patternFill></fill>`) : 0, border = k.line ? at(borders, `<border><left/><right/><top/><bottom style="thin"><color rgb="${INK}"/></bottom><diagonal/></border>`) : k.left ? at(borders, `<border><left style="medium"><color rgb="${INK}"/></left><right/><top/><bottom/><diagonal/></border>`) : 0;
      return `<xf numFmtId="${k.fmt || 0}" fontId="${font}" fillId="${fill}" borderId="${border}" xfId="0"${k.fmt ? ' applyNumberFormat="1"' : ''} applyFont="1"${fill ? ' applyFill="1"' : ''}${border ? ' applyBorder="1"' : ''} applyAlignment="1"><alignment vertical="${k.wrap ? 'top' : 'center'}"${k.align ? ` horizontal="${k.align}"` : ''}${k.wrap ? ' wrapText="1"' : ''}${k.rotate ? ' textRotation="90"' : ''}/></xf>`; });
    return `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="4"><numFmt numFmtId="164" formatCode="d\\-mmm\\-yyyy"/><numFmt numFmtId="165" formatCode="0.##;\\-0.##;0"/><numFmt numFmtId="166" formatCode="0.0%"/><numFmt numFmtId="167" formatCode="d\\ mmm"/></numFmts><fonts count="${fonts.length}">${fonts.join('')}</fonts><fills count="${fills.length}">${fills.join('')}</fills><borders count="${borders.length}">${borders.join('')}</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  }
  const serial = (d) => Math.round(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 86400000) + 25569;
  const isDate = (v) => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v);

  /** A sheet: { name, rows, head (how many heading rows, 1 unless given), widths, filter, freeze (columns), footer, picture ({ bytes, ext, w, h, col } placed in the top row), levels (outline level per row), landscape }. */
  function sheetXml(sheet) {
    const { rows } = sheet, head = sheet.head == null ? 1 : sheet.head, widths = [], val = (c) => (c && typeof c === 'object' ? c.v : c);
    rows.forEach((r, y) => r.forEach((c, i) => { const v = val(c); if (y < head - 1) return; widths[i] = Math.min(60, Math.max(widths[i] || 9, (isDate(v) ? 11 : String(v == null ? '' : v).length) + 2)); }));
    (sheet.widths || []).forEach((w, i) => { if (w) widths[i] = w; });
    const body = rows.map((r, y) => `<row r="${y + 1}"${sheet.levels && sheet.levels[y] ? ` outlineLevel="${Math.min(7, sheet.levels[y])}"` : ''}${sheet.heights && sheet.heights[y] ? ` ht="${sheet.heights[y]}" customHeight="1"` : ''}>${r.map((c, x) => {
      const ref = col(x) + (y + 1), v = val(c), s = idx(c && typeof c === 'object' ? c.s : y === head - 1 ? 'head' : ''), style = s ? ` s="${s}"` : '';
      if (v === '' || v == null) return s ? `<c r="${ref}"${style}/>` : '';
      if (LOOK[NAMES[s]].fmt >= 164 && isDate(v)) return `<c r="${ref}"${style}><v>${serial(v)}</v></c>`;
      // text that begins like a formula stays text: it is written as an inline string, never as <f>
      return typeof v === 'number' && Number.isFinite(v) ? `<c r="${ref}"${style}><v>${v}</v></c>` : `<c r="${ref}" t="inlineStr"${style}><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
    }).join('')}</row>`).join('');
    const fx = sheet.freeze || 0, tl = col(fx) + (head + 1), pane = head || fx ? `<pane${fx ? ` xSplit="${fx}"` : ''}${head ? ` ySplit="${head}"` : ''} topLeftCell="${tl}" activePane="${fx && head ? 'bottomRight' : head ? 'bottomLeft' : 'topRight'}" state="frozen"/>` : '', wide = rows.reduce((m, r) => Math.max(m, r.length), 1);
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr>${sheet.levels ? '<outlinePr summaryBelow="0"/>' : ''}<pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView${sheet.grid === false ? ' showGridLines="0"' : ''} workbookViewId="0">${pane}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"${sheet.levels ? ` outlineLevelRow="${Math.min(7, Math.max(...sheet.levels.map((l) => l || 0)))}"` : ''}/><cols>${Array.from(widths, (w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w || 9}" customWidth="1"/>`).join('')}</cols><sheetData>${body}</sheetData>${sheet.filter && rows.length > head ? `<autoFilter ref="A${head}:${col(wide - 1)}${rows.length}"/>` : ''}<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/><headerFooter><oddFooter>&amp;L&amp;8${esc(String(sheet.footer || 'OpenSchedule by Constructelligence').replace(/&/g, '&&'))}&amp;R&amp;8&amp;P / &amp;N</oddFooter></headerFooter>${sheet.picture ? '<drawing xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="rId1"/>' : ''}</worksheet>`;
  }

  /** sheets: [{ name, rows, ... }] -> Uint8Array of an .xlsx file. */
  function workbook(sheets) {
    const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', used = new Set();
    const names = sheets.map((s, i) => { const base = String(s.name || `Sheet${i + 1}`).replace(/[\[\]:*?/\\']/g, ' ').slice(0, 28); let n = base, k = 2; while (used.has(n.toLowerCase())) n = `${base} ${k++}`; used.add(n.toLowerCase()); return n; });
    const def = sheets.flatMap((s, i) => { const h = s.head == null ? 1 : s.head, q = `'${esc(names[i])}'`, wide = s.rows.reduce((m, r) => Math.max(m, r.length), 1); return [s.filter && s.rows.length > h ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${q}!$A$${h}:$${col(wide - 1)}$${s.rows.length}</definedName>` : '', h ? `<definedName name="_xlnm.Print_Titles" localSheetId="${i}">${q}!$${h}:$${h}</definedName>` : '']; }).join('');
    const files = [
      ['[Content_Types].xml', `${X}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
      ['_rels/.rels', `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
      ['xl/workbook.xml', `${X}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${names.map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>${def ? `<definedNames>${def}</definedNames>` : ''}</workbook>`],
      ['xl/_rels/workbook.xml.rels', `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
      ['xl/styles.xml', X + stylesXml()],
    ].concat(sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s)]));
    // a picture on a sheet takes four small parts of its own
    const NS = 'http://schemas.openxmlformats.org/', REL = NS + 'officeDocument/2006/relationships', PK = NS + 'package/2006/relationships';
    sheets.forEach((s, i) => { const m = s.picture; if (!m) return; const k = i + 1, h = 44, w = Math.min(220, Math.round((h * m.w) / m.h)), cy = Math.round((w * m.h) / m.w); files[0][1] = files[0][1].replace('</Types>', `${files[0][1].includes(`Extension="${m.ext}"`) ? '' : `<Default Extension="${m.ext}" ContentType="image/${m.ext}"/>`}<Override PartName="/xl/drawings/drawing${k}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/></Types>`);
      files.push([`xl/worksheets/_rels/sheet${k}.xml.rels`, `${X}<Relationships xmlns="${PK}"><Relationship Id="rId1" Type="${REL}/drawing" Target="../drawings/drawing${k}.xml"/></Relationships>`], [`xl/drawings/_rels/drawing${k}.xml.rels`, `${X}<Relationships xmlns="${PK}"><Relationship Id="rId1" Type="${REL}/image" Target="../media/image${k}.${m.ext}"/></Relationships>`], [`xl/media/image${k}.${m.ext}`, m.bytes],
        [`xl/drawings/drawing${k}.xml`, `${X}<xdr:wsDr xmlns:xdr="${NS}drawingml/2006/spreadsheetDrawing" xmlns:a="${NS}drawingml/2006/main"><xdr:oneCellAnchor><xdr:from><xdr:col>${m.col || 0}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>0</xdr:row><xdr:rowOff>38100</xdr:rowOff></xdr:from><xdr:ext cx="${w * 9525}" cy="${cy * 9525}"/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="2" name="Logo" descr="Company logo"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr><xdr:blipFill><a:blip xmlns:r="${REL}" r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${w * 9525}" cy="${cy * 9525}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor></xdr:wsDr>`]); });
    return zip(files);
  }

  const dec = new TextDecoder();
  async function inflate(bytes) {
    const ds = new DecompressionStream('deflate-raw');
    const stream = new Blob([bytes]).stream().pipeThrough(ds);
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  /** name -> text, for the XML parts of a zip. Refuses files that would expand past `limit` bytes. */
  async function unzip(bytes, limit, raw) {
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let end = bytes.length - 22;
    while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
    if (end < 0) throw new Error('That is not an .xlsx, .docx or .bcfzip file.');
    const count = v.getUint16(end + 10, true);
    let at = v.getUint32(end + 16, true), total = 0;
    const out = {};
    for (let i = 0; i < count; i++) {
      const method = v.getUint16(at + 10, true), size = v.getUint32(at + 20, true), full = v.getUint32(at + 24, true);
      const nameLen = v.getUint16(at + 28, true), extra = v.getUint16(at + 30, true), comment = v.getUint16(at + 32, true), local = v.getUint32(at + 42, true);
      const name = dec.decode(bytes.subarray(at + 46, at + 46 + nameLen));
      at += 46 + nameLen + extra + comment;
      if (!raw && !/\.(xml|rels|bcf|version)$/.test(name)) continue;
      total += full;
      if (total > (limit || 60e6)) throw new Error('That file is too large to import.');
      const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
      const data = bytes.subarray(start, start + size);
      const plain = method === 0 ? data : await inflate(data);
      if (raw && plain.length !== full) throw new Error('That file is damaged.');
      out[name] = raw ? plain : dec.decode(plain);
    }
    return out;
  }
  const unesc = (s) => s.replace(/&(#x?[0-9a-f]+|amp|lt|gt|quot|apos);/gi, (m, e) => (e[0] === '#' ? String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1)) : { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[e.toLowerCase()]));
  const textOf = (xml) => (xml.match(/<(?:\w+:)?t(?:\s[^>]*)?>[\s\S]*?<\/(?:\w+:)?t>/g) || []).map((t) => unesc(t.replace(/^<[^>]*>|<\/[^>]*>$/g, ''))).join('');
  const colIndex = (ref) => [...ref.replace(/\d+$/, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

  /** Which cell styles are dates, and which have a colour or an indent. */
  function styles(xml) {
    const part = (n) => { const m = new RegExp(`<(?:\\w+:)?${n}\\b[^>]*>([\\s\\S]*?)</(?:\\w+:)?${n}>`).exec(xml); return m ? m[1] : ''; }, custom = new Map((part('numFmts').match(/<(?:\w+:)?numFmt\b[^>]*>/g) || []).map((t) => [(/numFmtId="(\d+)"/.exec(t) || [])[1], unesc((/formatCode="([^"]*)"/.exec(t) || [])[1] || '')]));
    const fills = part('fills').split(/<(?:\w+:)?fill>|<(?:\w+:)?fill\s*\/>/).slice(1).map((t) => { if (!/patternType="(?!none|gray125)/.test(t)) return ''; const c = (/<(?:\w+:)?fgColor\b([^>]*)>/.exec(t) || [])[1] || ''; return /rgb="(FF|00)?FFFFFF"/i.test(c) || (/theme="0"/.test(c) && !/tint/.test(c)) ? '' : c.replace(/["\s/]/g, ''); });
    return (part('cellXfs').match(/<(?:\w+:)?xf\b[^>]*?(?:\/>|>[\s\S]*?<\/(?:\w+:)?xf>)/g) || []).map((t) => { const n = +(/numFmtId="(\d+)"/.exec(t) || [])[1] || 0; return { date: (n >= 14 && n <= 17) || n === 22 || (n >= 27 && n <= 36) || (n >= 50 && n <= 58) || /[dy]/i.test((custom.get(String(n)) || '').replace(/"[^"]*"|\[[^\]]*\]|\\./g, '')), fill: fills[+(/fillId="(\d+)"/.exec(t) || [])[1]] || '', indent: +(/\bindent="(\d+)"/.exec(t) || [])[1] || 0 }; });
  }
  /** Uint8Array of an .xlsx -> [{ name, rows, hidden }], in workbook order. Values are strings, numbers or true/false. A row's `meta` (not
   *  listed with its cells) has its number, outline level, colours and indents, and `rows.merges` the joined cells: layouts carry meaning. */
  async function read(bytes) {
    const files = await unzip(bytes, 200e6);
    const shared = (files['xl/sharedStrings.xml'] || '').split(/<(?:\w+:)?si(?:\s[^>]*)?>/).slice(1).map((t) => textOf(t.replace(/<(?:\w+:)?rPh\b[\s\S]*?<\/(?:\w+:)?rPh>/g, '')));
    const attr = (tag, name) => { const m = new RegExp(`\\s${name}="([^"]*)"`).exec(tag); return m ? unesc(m[1]) : ''; };
    const rels = {}, looks = styles(files['xl/styles.xml'] || ''), late = /<(?:\w+:)?workbookPr\b[^>]*date1904="(1|true)"/.test(files['xl/workbook.xml'] || '') ? 1462 : 0; // old Mac workbooks count days from 1904
    for (const r of (files['xl/_rels/workbook.xml.rels'] || '').match(/<(?:\w+:)?Relationship\b[^>]*>/g) || []) rels[attr(r, 'Id')] = attr(r, 'Target').replace(/^\//, '').replace(/^(?!xl\/)/, 'xl/');
    return ((files['xl/workbook.xml'] || '').match(/<(?:\w+:)?sheet\b[^>]*>/g) || []).map((tag) => {
      const xml = files[rels[attr(tag, 'r:id')]] || '', rows = [], end = Math.max(0, xml.search(/<\/(?:\w+:)?sheetData>/)), re = /<(?:\w+:)?(row|c)\b([^>]*)>/g; let m, row = null, count = 0;
      const close = () => { if (row) { while (row.length && row[row.length - 1] === '') row.pop(); rows.push(row); } };
      while (end && (m = re.exec(xml)) && m.index < end) { // one pass, tag by tag: some workbooks have millions of empty cells
        const a = m[2], shut = a.endsWith('/');
        if (m[1] === 'row') { close(); row = []; count = +(/\br="(\d+)"/.exec(a) || [])[1] || count + 1; Object.defineProperty(row, 'meta', { value: { r: count, level: +(/\boutlineLevel="(\d+)"/.exec(a) || [])[1] || 0, hidden: /\bhidden="(1|true)"/.test(a), fills: {}, indent: {} } }); row.next = 0; Object.defineProperty(row, 'next', { enumerable: false }); continue; }
        if (!row) continue; const ref = /\br="([A-Z]+)\d*"/.exec(a), i = ref ? colIndex(ref[1]) : row.next, look = looks[+(/\bs="(\d+)"/.exec(a) || [])[1]]; row.next = i + 1; if (i > 2000) continue; if (look && look.fill) row.meta.fills[i] = look.fill; if (shut) continue;
        const pre = /^<(\w+:)?/.exec(m[0])[1] || '', to = xml.indexOf(`</${pre}c>`, re.lastIndex), c = xml.slice(re.lastIndex, to), type = (/\bt="(\w+)"/.exec(a) || [])[1], v = /<(?:\w+:)?v(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?v>/.exec(c); re.lastIndex = to;
        const val = type === 's' ? shared[+v?.[1]] ?? '' : type === 'inlineStr' ? textOf(c) : !v ? '' : type === 'str' || type === 'd' ? unesc(v[1]) : type === 'e' ? '' : type === 'b' ? v[1] === '1' : Number(v[1]) + (late && look && look.date ? late : 0);
        if (val === '') continue; while (row.length < i) row.push(''); row[i] = val; if (look && look.indent) row.meta.indent[i] = look.indent;
      }
      close(); Object.defineProperty(rows, 'merges', { value: (xml.slice(end).match(/<(?:\w+:)?mergeCell\b[^>]*>/g) || []).map((t) => /ref="([A-Z]+)(\d+):([A-Z]+)(\d+)"/.exec(t)).filter(Boolean).map((q) => ({ r1: +q[2], r2: +q[4], c1: colIndex(q[1]), c2: colIndex(q[3]) })) });
      return { name: attr(tag, 'name'), rows, hidden: /hidden/i.test(attr(tag, 'state')) };
    });
  }

  return { workbook, read, crc32, zip, unzip };
});
