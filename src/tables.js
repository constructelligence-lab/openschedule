/* Finds the schedule in a table, however it was laid out: a spreadsheet from P6, Project or somebody's own template, or a printed PDF.
 * Everything here ends as plain rows under known columns. Turning those into a schedule is readRows() in formats.js. */
(function (root, factory) {
  const api = factory(typeof require === 'function' && typeof module === 'object' ? require('./engine.js') : root.OSEngine);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OSTables = api;
})(typeof self !== 'undefined' ? self : this, function (E) {
  'use strict';
  const EPOCH = E.dayIndex('1899-12-30');
  const HEAD = {
    id: ['código', 'codigo', 'identifiant', 'vorgangsnr', 'nr', 'kod', 'identificador', '標識號', '标识号', '编号', '番号', '번호', 'المعرف', 'activityid', 'id', 'taskid', 'code', 'activitycode', 'no', 'uniqueid', 'taskcode', 'item'],
    name: ['nombre', 'nombredetarea', 'nombredelaactividad', 'actividad', 'tarea', 'nomdelatâche', 'tâche', 'activité', 'vorgangsname', 'vorgang', 'aktivität', 'nome', 'nomedatarefa', 'atividade', 'tarefa', 'nomeattività', 'attività', 'nazwazadania', 'zadanie', 'nazwa', 'görevadı', 'görev', 'faaliyet', '任务名称', '名称', '作業名', 'タスク名', '작업이름', '작업명', 'اسمالمهمة', 'المهمة', 'النشاط', 'activityname', 'name', 'taskname', 'description', 'activity', 'task', 'activitydescription', 'work', 'taskdescription'],
    duration: ['duración', 'duracion', 'durée', 'dauer', 'duração', 'durata', 'czastrwania', 'czas', 'süre', '工期', '期間', '기간', 'المدة', 'duration', 'originalduration', 'origdur', 'od', 'dur', 'days', 'durationdays', 'plannedduration', 'atcompletionduration', 'workingdays'],
    remaining: ['remainingduration', 'rd', 'remdur', 'remaining'],
    predecessors: ['predecesoras', 'predecesora', 'predecesores', 'prédécesseurs', 'prédécesseur', 'vorgänger', 'predecessoras', 'predecessora', 'predecessori', 'predecessore', 'poprzedniki', 'poprzednik', 'öncüller', 'öncül', '前置任务', '先行タスク', '先行作業', '선행작업', 'السوابق', 'predecessors', 'predecessor', 'preds', 'pred', 'dependson', 'dependencies', 'dependency', 'predecessordetails', 'after'],
    successors: ['sucesoras', 'successeurs', 'nachfolger', 'sucessoras', 'successori', 'następniki', 'ardıllar', '后续任务', '後続タスク', '후행작업', 'successors', 'successor', 'succs', 'succ', 'successordetails'],
    start: ['comienzo', 'inicio', 'début', 'anfang', 'beginn', 'início', 'inizio', 'rozpoczęcie', 'początek', 'başlangıç', '开始时间', '开始', '開始日', '開始', '시작', '시작날짜', 'البدء', 'البداية', 'start', 'startdate', 'plannedstart', 'earlystart', 'begin'],
    finish: ['fin', 'ende', 'término', 'termino', 'conclusão', 'fine', 'zakończenie', 'koniec', 'bitiş', '完成时间', '完成', '終了日', '終了', '완료', '완료날짜', 'الانتهاء', 'النهاية', 'finish', 'finishdate', 'end', 'enddate', 'plannedfinish', 'earlyfinish'],
    percent: ['completado', 'achevé', 'abgeschlossen', 'concluído', 'completato', 'ukończono', 'tamamlandı', '완료율', '达成率', '達成率', 'مكتمل', 'percentcomplete', 'complete', 'percent', 'progress', 'activitycomplete', 'physicalcomplete', 'durationcomplete'],
    actual_start: ['actualstart', 'as'], actual_finish: ['actualfinish', 'af', 'actualend'],
    trade: ['responsable', 'contratista', 'subcontratista', 'entreprise', 'lot', 'gewerk', 'firma', 'responsável', 'empreiteiro', 'impresa', 'wykonawca', 'taşeron', '班组', '분야', 'المقاول', 'trade', 'responsible', 'responsibility', 'responsibleparty', 'subcontractor', 'contractor', 'crew', 'sub', 'company', 'owner'],
    wbs: ['edt', 'eap', 'fase', 'phase', 'grupo', 'groupe', 'gruppe', 'pspcode', 'sgp', 'aşama', 'wbs', 'wbsname', 'section', 'group', 'stage'],
    area: ['ubicación', 'zona', 'nivel', 'niveau', 'bereich', 'localização', 'posizione', 'piętro', 'kat', '位置', '場所', '위치', 'الموقع', 'area', 'location', 'level', 'zone', 'floor'],
    cost: ['cost', 'budget', 'value', 'budgetedcost', 'budgetedtotalcost', 'amount'], type: ['type', 'activitytype'], calendar: ['calendar', 'calendarname'],
    csi: ['csi', 'specsection', 'costcode', 'masterformat'], baseline_start: ['baselinestart', 'blstart', 'blprojectstart'], baseline_finish: ['baselinefinish', 'blfinish', 'blprojectfinish'],
    notes: ['notes', 'comments', 'remarks'], status: ['status', 'activitystatus', 'estado', 'statut', 'stato'], outline: ['outlinelevel', 'gliederungsebene'], summary: ['summary', 'issummary'], milestone: ['milestone', 'ismilestone', 'ms'], lag: ['lag', 'lagdays'],
  };
  // headings in other languages are matched without accents, so "Duración" and "DURACION" are the same
  const key = (s) => String(s).toLowerCase().replace(/ı/g, 'i').replace(/ł/g, 'l').normalize('NFD').replace(/[^\p{L}]/gu, '').normalize('NFC');
  const EXACT = new Map(); for (const k of Object.keys(HEAD)) for (const w of HEAD[k]) { const n = key(w); if (!EXACT.has(n)) EXACT.set(n, k); }
  // headings in the wording people make up, tried in order. The first that fits wins; '' means a column we know and do not use
  const SOFT = [
    [/\b(float|slack|variance|drift)\b|critical|longest path|\blate (start|finish)|\b(ls|lf|tf|ff)\b|^(project|job) (name|no|number|id)|prepared|approved|\bdays? (late|early|remaining|elapsed)\b/, ''],
    [/\b(succ(essor)?s?)\b/, 'successors'], [/\b(pred(ecessor)?s?|depend(s|ency|encies|ent)?( on)?|follows|prerequisites?)\b/, 'predecessors'],
    [/%|\bpercent(age)?\b|\bpct\b/, 'percent'], [/\b(remaining|rem|remain)\b.*\b(dur\w*|drtn|days)\b/, 'remaining'], [/\b(actual|act)\b.*\b(dur\w*|drtn|days|cost|work)\b/, ''],
    [/\b(baseline|bl)\b.*\b(start|begin)\b/, 'baseline_start'], [/\b(baseline|bl)\b.*\b(finish|end|complet\w*)\b/, 'baseline_finish'], [/\b(baseline|bl)\b/, ''],
    [/\b(actual|act)\b.*\b(start|begin|began)\b|\bstarted\b/, 'actual_start'], [/\b(actual|act)\b.*\b(finish|end|complet\w*)\b|^date completed$/, 'actual_finish'],
    [/\b(dur|durations?|drtn)\b|\b(no|number|#) of (work(ing)? |calendar )?days\b|^(work(ing)?|cal(endar)?|#) days$|^days (req\w*|needed|allowed)$|^how long/, 'duration'],
    [/\b(start(s|ing)?|begin(s|ning)?|commence(s|ment)?)\b/, 'start'], [/\b(finish(es)?|end(s|ing)?|completion|complete by|due|deadline|target date)\b/, 'finish'],
    [/^(act(ivity)?|task|line|item|ref(erence)?|job|step|sl|s|sr)?\.? ?(id|no|nr|num|number|#|code|ref)\.?$|^#$|^(line|step|item) ?#?$/, 'id'],
    [/^(milestone|ms)\??$/, 'milestone'], [/\b(responsib\w*|assigned|assignee|resource|resources|subcontractors?|contractors?|trades?|crew|foreman|company|performed by|by whom)\b/, 'trade'],
    [/\b(location|area|room|zone|building|bldg|floor|level)\b/, 'area'], [/\b(wbs|phase|stage|division|category|section|group)\b/, 'wbs'], [/\b(notes?|comments?|remarks?)\b/, 'notes'], [/\bstatus\b/, 'status'],
    [/\b(activity|activities|tasks?|description|work items?|scope( of work)?|operation|milestones?|event|deliverable|item)\b/, 'name'],
  ];
  const plainHead = (t) => String(t == null ? '' : t).toLowerCase().replace(/\([^)]*\)?/g, ' ').replace(/[_\-–/\\.:*?▾▼\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
  /** Which schedule column a heading names, or ''. `soft` also takes headings in people's own words. */
  function heading(t, soft) {
    if (typeof t !== 'string' && typeof t !== 'number') return ''; const s = String(t).trim(); if (!s || s.length > 60 || typeof t === 'number') return s === '#' ? 'id' : '';
    const k = key(s), hit = k && EXACT.get(k); if (hit || !soft) return hit || ''; const w = plainHead(s); if (!w || w.split(' ').length > 6) return ''; if (/%|percent/i.test(s) && !/\b(work|cost|float)\b/i.test(s)) return 'percent'; const again = EXACT.get(key(w)); if (again) return again; for (const [re, f] of SOFT) if (re.test(w)) return f; return '';
  }
  // two columns can both be "start": the better one is used, and a plan beside a forecast becomes the baseline
  const rank = (t) => { const w = plainHead(t); return /\b(forecast|current|revised|projected|expected)\b/.test(w) ? 5 : /unique|\bpriority\b/.test(w) ? 0 : /^(activity|task) (id|name)$|^(start|finish|end|duration)( date)?$|^id$/.test(w) ? 4 : /\b(early|original|activity|task)\b/.test(w) ? 3 : /\b(planned|scheduled|target|proposed)\b/.test(w) ? 2 : EXACT.has(key(w)) ? 2.5 : 1; };

  const MONTHS = {}; ('jan january janvier janv januar jänner janeiro gennaio gen enero ene styczeń stycznia sty ocak oca|feb february février févr fév februar fevereiro fev febbraio febrero luty lutego lut şubat şub|mar march mars märz mär mrz março marzo marzec marca mart|apr april avril avr abril abr aprile kwiecień kwietnia kwi nisan nis|may mai maio maggio mag mayo maj maja mayıs|jun june juin juni junho giugno giu junio czerwiec czerwca cze haziran haz|jul july juillet juil juli julho luglio lug julio lipiec lipca lip temmuz tem|aug august août agosto ago sierpień sierpnia sie ağustos ağu|sep sept september septembre setembro set settembre septiembre wrzesień września wrz eylül eyl|oct october octobre oktober okt outubro out ottobre ott octubre październik października paź ekim eki|nov november novembre novembro noviembre listopad listopada lis kasım kas|dec december décembre déc dezember dez dezembro dicembre dic diciembre grudzień grudnia gru aralık ara').split('|').forEach((l, i) => l.split(' ').forEach((w) => { MONTHS[key(w)] = i + 1; }));
  const mon = (w) => MONTHS[key(w)] || 0;
  /** Dates as people and programs write them. P6 marks an actual date with " A" and a constrained one with "*". */
  function anyDate(v, dayFirst) {
    if (v === '' || v == null) return null;
    if (typeof v === 'number') return v > 20000 && v < 80000 ? { date: E.fromIndex(EPOCH + Math.floor(v)) } : null;
    let s = String(v).trim(); if (s.length < 6 || s.length > 48 || !/\d/.test(s)) return null; const actual = /\sA\*?$/.test(s), fixed = /\*$/.test(s);
    s = s.replace(/\s*A?\*?$/, '').replace(/[T, ]+\d{1,2}[:.]\d{2}(:\d{2}(\.\d+)?)?\s*([ap]\.?m\.?|Z)?$/i, '').replace(/^\p{L}{2,12}\.?,?\s+(?=\d)/u, (w) => (mon(w) ? w : '')).replace(/^(mon|tue|wed|thu|fri|sat|sun)[a-z]*,?\s+/i, '').trim();
    const y4 = (y) => (y.length === 2 ? `20${y}` : y), mk = (y, m, d) => { const t = `${y4(y)}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`; return E.isDate(t) ? { date: t, actual, fixed } : null; }; let m;
    if ((m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(s)) || (m = /^(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/.exec(s)) || (m = /^(\d{4})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일/.exec(s)) || (m = /^(20\d\d)(\d\d)(\d\d)$/.exec(s))) return mk(m[1], m[2], m[3]);
    if ((m = /^(\d{1,2})(?:st|nd|rd|th|er|º)?[-/. ]+(?:de )?(\p{L}{3,12})\.?(?: de)?[-/. ,']+(\d{4}|\d{2})$/iu.exec(s))) return mon(m[2]) ? mk(m[3], mon(m[2]), m[1]) : null;
    if ((m = /^(\p{L}{3,12})\.?[- /]+(\d{1,2})(?:st|nd|rd|th)?,?[-, /']+(\d{4}|\d{2})$/iu.exec(s))) return mon(m[1]) ? mk(m[3], mon(m[1]), m[2]) : null;
    if ((m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})$/.exec(s))) return dayFirst ? mk(m[3], m[2], m[1]) : mk(m[3], m[1], m[2]);
    return null;
  }
  /** Is 3/4/2026 the 4th of March or the 3rd of April? Settled from the rest of the column: [start, finish, days] for each row. */
  function dayOrder(rows) {
    const re = /^(?:(\p{L}+)\.?,?\s+)?(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/u, all = rows.flatMap((r) => [r[0], r[1]]).filter((v) => typeof v === 'string').map((v) => re.exec(v.trim())).filter(Boolean); if (!all.length) return { dayFirst: false, sure: true };
    if (all.some((m) => +m[2] > 12)) return { dayFirst: true, sure: true }; if (all.some((m) => +m[3] > 12)) return { dayFirst: false, sure: true };
    const score = [false, true].map((df) => { let n = 0; for (const m of all) if (m[1]) { const d = anyDate(`${m[2]}/${m[3]}/${m[4]}`, df); if (d && E.DAYS[E.weekday(E.dayIndex(d.date))] === m[1].slice(0, 3).toLowerCase()) n += 5; } for (const [a, b, c] of rows) { const s = anyDate(a, df), f = anyDate(b, df); if (!s || !f) continue; const gap = E.dayIndex(f.date) - E.dayIndex(s.date), days = parseFloat(c); if (gap < 0) n -= 3; else if (days >= 0 && Math.abs(gap + 1 - days) <= 2 + days * 0.5) n += 1; } return n; });
    return score[0] === score[1] ? { dayFirst: false, sure: all.every((m) => m[2] === m[3]) } : { dayFirst: score[1] > score[0], sure: true };
  }

  const str = (v) => (v == null ? '' : typeof v === 'string' ? v.trim() : String(v)), META = {}, meta = (r) => r.meta || META;
  /** Match one row of headings, with up to `depth` rows above it read as the upper part of the heading. */
  function headRow(rows, i, depth) {
    const own = rows[i] || [], ups = []; if (own.filter((v) => str(v)).length > 400) return null;
    for (let k = depth; k > 0; k--) { const u = rows[i - k]; if (!u) return null; const line = []; let last = '', blank = 0; const spans = rows.merges && rows.merges.filter((m) => m.r1 <= meta(u).r && m.r2 >= meta(u).r && m.c2 - m.c1 < 40); for (let x = 0; x < Math.max(own.length, u.length); x++) { const v = str(u[x]); if (v) { last = v; blank = 0; } else blank++; line[x] = v || (rows.merges ? '' : blank < 4 ? last : ''); } if (spans) for (const m of spans) for (let x = m.c1; x <= m.c2; x++) line[x] = str(u[m.c1]); ups.push(line); }
    const map = {}, text = {}, preds = [], put = (f, x, label) => { if (map[f] === undefined || rank(label) > rank(text[f])) { if (map[f] !== undefined && (f === 'start' || f === 'finish') && /planned|scheduled|original|target/.test(plainHead(text[f])) && map['baseline_' + f] === undefined) { map['baseline_' + f] = map[f]; text['baseline_' + f] = text[f]; } map[f] = x; text[f] = label; } else if ((f === 'start' || f === 'finish') && /planned|scheduled|original|target/.test(plainHead(label)) && map['baseline_' + f] === undefined) { map['baseline_' + f] = x; text['baseline_' + f] = label; } };
    for (let x = 0; x < Math.max(own.length, ...ups.map((u) => u.length)); x++) {
      const o = str(own[x]), up = ups.map((u) => u[x] || '').join(' ').trim(); if (!o && !up) continue; if (typeof own[x] === 'number') continue;
      let f = heading(o, true); if (up) { const u = plainHead(up), side = /\b(actual|act)\b/.test(u) ? 'actual_' : /\b(baseline|bl)\b/.test(u) ? 'baseline_' : ''; if ((f === 'start' || f === 'finish') && side) f = side + f; else if (!f || (o.length < 5 && !EXACT.has(key(o)))) f = heading(`${up} ${o}`.trim(), true) || (o ? '' : heading(up, true)) || f; else if (f === 'duration' && /\b(actual|act|remaining)\b/.test(u)) f = /remaining/.test(u) ? 'remaining' : ''; }
      if (!f && up && heading(up, true) === 'predecessors') f = 'predecessors'; if (!f) continue; if (f === 'predecessors') preds.push(x); put(f, x, o || up);
    }
    // a wide "Predecessors" heading can cover several unnamed columns, one for each
    if (map.predecessors !== undefined) { const m = (rows.merges || []).find((q) => q.c1 === map.predecessors && q.c2 > q.c1 && q.c2 - q.c1 < 15 && [i - depth, i].some((z) => rows[z] && q.r1 <= meta(rows[z]).r && q.r2 >= meta(rows[z]).r)); if (m) for (let x = m.c1 + 1; x <= m.c2; x++) if (!str(own[x])) preds.push(x); }
    return { at: i, map, text, preds: [...new Set(preds)], n: Object.keys(map).length };
  }
  /** The heading row, or null. */
  function headings(rows) {
    let best = null; const usable = (h) => h && h.map.name !== undefined && (h.map.duration !== undefined || h.map.start !== undefined || h.map.finish !== undefined || h.map.actual_start !== undefined || h.map.predecessors !== undefined);
    for (let i = 0; i < Math.min(rows.length, 80); i++) { if (!rows[i].some((v) => typeof v === 'string' && v.trim())) continue; for (const d of [0, 1, 2]) { const h = headRow(rows, i, d); if (!h || (h.n < 2 && !(d === 0 && h.map.name !== undefined && timeline(rows, i)))) continue; h.ok = usable(h); if (!h.ok && !(d === 0 && h.map.name !== undefined)) continue; const v = h.n + (h.ok ? 10 : 0) - d * 0.5; if (!best || v > best.v || (v === best.v && i === best.at + 1 && d === 0)) best = { ...h, v }; } } return best;
  }
  const asDate = (v) => (typeof v === 'number' ? (v > 36000 && v < 62000 && Number.isInteger(v) ? v + EPOCH : null) : ((d) => d && E.dayIndex(d.date))(anyDate(v)));
  /** A row of dates across the top of a bar chart drawn in cells -> { at, cols: [[column, day]], step }. */
  function timeline(rows, at) {
    for (let i = Math.max(0, at - 3); i <= Math.min(rows.length - 1, at + 3); i++) { let run = [], best = []; rows[i].forEach((v, x) => { const d = asDate(v); if (d == null) return; const l = run[run.length - 1]; if (l && d > l[1] && x - l[0] < 9 && d - l[1] < 95) run.push([x, d]); else run = [[x, d]]; if (run.length > best.length) best = run; }); if (best.length >= 5) { const gaps = best.slice(1).map((c, k) => c[1] - best[k][1]).sort((a, b) => a - b); return { at: i, cols: best, step: gaps[gaps.length >> 1] }; } } return null;
  }
  const YES = /^(yes|y|true|1|x|sí|si|oui|ja|sim|evet|是)$/i, NOTDATA = /^(total|totals|legend|key|notes?|page \d|printed|prepared by|project( name)?|date|disclaimer)\b/i;

  const FIELDS = ['id', 'name', 'wbs', 'duration', 'remaining', 'predecessors', 'successors', 'start', 'finish', 'percent', 'actual_start', 'actual_finish', 'trade', 'area', 'cost', 'type', 'calendar', 'csi', 'baseline_start', 'baseline_finish', 'notes', 'status'];
  /** Rows of a sheet -> { fields, rows, used, unit, cutoff, skipped, summaries, bars, score } with one row per activity, or null when it holds no schedule.
   *  A row can carry `meta`: { r, level, indent: { column: n }, fills: { column: colour }, band }. */
  function prepare(rows) {
    let h = headings(rows), tl; if (!h) return null; const map = { ...h.map }, get = (r, f) => (map[f] === undefined ? '' : r[map[f]] == null ? '' : r[map[f]]);
    tl = map.start === undefined || map.finish === undefined ? timeline(rows, h.at) : null; let from = Math.max(h.at, tl ? tl.at : 0) + 1;
    const inName = /^(.*?\S)[\s,:(]+(\d{1,4}[-/.]\d{1,2}[-/.]\d{2,4})(?:\s*(?:-|–|to)\s*(\d{1,4}[-/.]\d{1,2}[-/.]\d{2,4})?)?\)?$/, body = rows.slice(from); let split = false;
    if (!h.ok && !tl) { const names = body.map((r) => str(get(r, 'name'))).filter(Boolean); split = names.length > 2 && names.filter((n) => inName.test(n)).length >= Math.max(3, names.length * 0.1); if (!split) return null; }
    // a run of the same colour down a column is shading for a weekend, not a bar
    const shaded = new Set(); if (tl) for (const [x] of tl.cols) { const live = body.filter((r) => str(get(r, 'name'))), n = live.filter((r) => meta(r).fills && meta(r).fills[x]).length; if (live.length > 3 && n > live.length * 0.7) shaded.add(x); }
    const bar = (r) => { if (!tl) return null; const on = tl.cols.filter(([x]) => { const v = str(r[x]); return (v && !/^[-–.]$/.test(v) && asDate(r[x]) == null) || (!shaded.has(x) && meta(r).fills && meta(r).fills[x]); }); if (!on.length) return null; let f = on[on.length - 1][1] + tl.step - 1; if (tl.step >= 28) { const nx = tl.cols.find((c) => c[1] > on[on.length - 1][1]); if (nx) f = nx[1] - 1; } while (tl.step > 1 && (E.weekday(f) === 0 || E.weekday(f) === 6)) f--; return [E.fromIndex(on[0][1]), E.fromIndex(f)]; };
    const codes = body.map((r) => str(get(r, 'wbs'))).filter(Boolean), coded = codes.length > 1 && codes.filter((c) => /^\d+(\.\d+)*\.?$/.test(c)).length > codes.length * 0.6;
    const live = []; let cutoff = 0, skipped = 0, bars = 0, noted = false;
    for (const r of body) {
      if (!r.some((v) => str(v))) continue; if (['name', 'start', 'finish', 'duration', 'id', 'predecessors'].filter((f) => map[f] !== undefined && typeof get(r, f) === 'string' && heading(get(r, f), true) === f).length >= 2) continue; // the headings again
      const first = r.findIndex((v) => str(v)), m = meta(r); let raw = r[map.name], name = str(raw), at = map.name, start = get(r, 'start'), finish = get(r, 'finish');
      if (!name && first >= 0 && first < Math.max(3, map.name) && typeof r[first] === 'string' && first !== map.wbs) { const v = str(r[first]); if (/\p{L}{2}/u.test(v) && (first !== map.id || /\s/.test(v) || !/\d/.test(v))) { raw = r[first]; name = v; at = first; } }
      if (!name || (typeof raw === 'number' && !str(get(r, 'id')))) { if (['id', 'start', 'duration'].filter((f) => str(get(r, f))).length > 1 && str(get(r, 'start')) && !m.band) skipped++; continue; }
      if (start === 0) start = ''; if (finish === 0) finish = ''; if (split) { const q = inName.exec(name); if (q) { name = q[1]; start = q[2]; finish = q[3] || (/[-–]\s*$/.test(name + str(raw).slice(-2)) ? start : ''); if (finish === start && !q[3]) cutoff++; } }
      if (anyDate(start) == null && !str(get(r, 'actual_start'))) { const b = bar(r); if (b) { [start, finish] = b; bars++; } }
      const has = (v) => str(v) !== '', dated = has(start) || has(finish) || has(get(r, 'actual_start')) || (has(get(r, 'duration')) && /\d/.test(str(get(r, 'duration'))));
      if (!dated && (name.length > 140 || NOTDATA.test(name))) { if (live.length) noted = true; continue; }
      const lead = typeof raw === 'string' ? /^[\s\u00a0]*/.exec(raw)[0].replace(/\t/g, '   ').length : 0;
      live.push({ r, m, name, at, id: str(get(r, 'id')), start, finish, dated, banner: at !== map.name || m.band, lead: lead + ((m.indent && m.indent[at]) || 0) * 3, code: str(get(r, 'wbs')), style: (m.fills && (m.fills[at] || m.fills[first])) || '' });
    }
    const numId = live.filter((q) => /\d/.test(q.id)).length > live.filter((q) => q.id).length * 0.7, note = (q) => !/\d/.test(`${str(q.start)}${str(q.finish)}${str(get(q.r, 'duration'))}`) && (/^[▾▼*•†]/.test(q.name) || (q.banner && q.name.length > 90) || (numId && q.id && !/\d/.test(q.id) && !q.code)); for (let i = live.length; i--;) if (note(live[i])) live.splice(i, 1); // instructions and legends printed inside the table
    while (live.length > 1 && live[live.length - 1].banner) live.pop(); // a heading with nothing under it is a footer
    let undated = 0; if (split) { const n = live.length, keep = live.filter((q) => q.dated); if (keep.length < n * 0.5) { undated = n - keep.length; live.splice(0, n, ...keep); for (const q of live) q.lead = 0; } }
    const ided = live.filter((q) => q.id).length > live.length * 0.4; if (ided) while (live.length > 1 && !live[live.length - 1].dated && !live[live.length - 1].id) { live.pop(); noted = true; } // a legend or a signature block under the table
    if (!live.length) return null; const tied = live.filter((q) => q.dated).length;
    // how deep each row sits: an outline column, WBS numbers, indents, or Excel's own row groups
    const varies = (f) => new Set(live.map(f)).size > 1; let depth = null;
    if (map.outline !== undefined) depth = (q) => +get(q.r, 'outline') || 0; else if (coded) depth = (q) => (/^\d+(\.\d+)*\.?$/.test(q.code) ? q.code.replace(/\.$/, '').split('.').length : null); else if (varies((q) => q.lead)) depth = (q) => q.lead; else if (varies((q) => q.m.level || 0)) depth = (q) => q.m.level || 0;
    const lv = live.map((q) => (depth ? depth(q) : null)), sure = map.outline !== undefined || coded, more = (q) => ['trade', 'percent', 'predecessors', 'status'].some((f) => { const v = str(get(q.r, f)); return v && !/^0(\.0+)?%?$/.test(v); }) || (q.id && tied < live.length * 0.6);
    const wbsText = map.wbs !== undefined && !coded && codes.length > live.length * 0.4; let heads = live.map((q, i) => { if (map.summary !== undefined && str(get(q.r, 'summary'))) return YES.test(str(get(q.r, 'summary'))); if (q.banner) return true; let n = i + 1; const deeper = lv[i] != null && lv[n] != null && lv[n] > lv[i];
      if (deeper && (sure || !q.dated)) return true; const least = Math.min(...lv.filter((x) => x != null)); if (deeper) { const s = asDate(q.start), t = asDate(live[n].start); return s == null || t == null || (s <= t && str(get(q.r, 'predecessors')) === ''); } if (lv[i] != null && !q.dated && lv[i] > least && (coded || !(q.id && tied >= live.length * 0.6))) return false; return !q.dated && !more(q) && !wbsText; });
    if (!live.some((q, i) => !heads[i])) heads = live.map((q) => q.banner); // nothing but titles: the days were simply left blank
    if (heads.filter(Boolean).length > live.length * 0.75 && !depth && !live.some((q) => q.banner)) heads = heads.map(() => false);
    const numbered = map.id === undefined && !coded && live.some((q) => /^\s*\d/.test(str(get(q.r, 'predecessors')))), stack = [], out = []; let summaries = 0, plain = 0, tie = 0;
    live.forEach((q, i) => {
      if (heads[i]) { if (q.dated) summaries++; const L = lv[i]; if (L != null && !(q.banner && !q.lead)) while (stack.length && !(stack[stack.length - 1].L < L)) stack.pop(); else { const k = stack.findIndex((x) => x.L == null && x.style === q.style); if (k >= 0) stack.length = k; else if (stack.length && !q.style) stack.length = 0; } stack.push({ L, style: q.style, name: q.name.replace(/\s+>\s+/g, ' - ') }); return; }
      if (lv[i] != null) while (stack.length && stack[stack.length - 1].L != null && stack[stack.length - 1].L >= lv[i]) stack.pop();
      const val = (f) => get(q.r, f), st = str(val('status')).toLowerCase(), group = stack.map((x) => x.name).join(' > '), ms = map.milestone !== undefined && YES.test(str(val('milestone')));
      let pct = val('percent'); if (str(pct) === '' || (pct === 0 && /^(complete|completed|done|finished|closed|100)/.test(st))) pct = /^(complete|completed|done|finished|closed|100)/.test(st) ? '100%' : pct;
      const preds = h.preds.length > 1 ? h.preds.map((x) => str(q.r[x])).filter((v) => v && v !== '0').join(', ') : val('predecessors');
      const row = { id: str(val('id')) || (coded && q.code) || (numbered ? String(i + 1) : ''), name: q.name, wbs: coded || !q.code ? group : q.code, start: q.start, finish: q.finish, percent: pct, predecessors: preds, type: ms ? 'milestone' : val('type'), status: st };
      if (q.dated) tie++; else plain++; out.push(FIELDS.map((f) => (row[f] !== undefined ? row[f] : val(f))));
    });
    if (!out.length) return null; const du = `${h.text.duration || ''} ${h.text.duration ? str(rows[h.at][map.duration]) : ''}`.toLowerCase(), unit = /\(?\b(h|hr|hrs|hours?)\b\)?|hr cnt/.test(plainHead(du.replace(/[()]/g, ' '))) ? 'h' : /\bweeks?|wks?\b/.test(du) ? 'w' : /\bmonths?\b/.test(du) ? 'mo' : '';
    return { fields: Object.fromEntries(FIELDS.map((f, i) => [f, i])), has: Object.fromEntries([...Object.keys(map), ...(map.milestone !== undefined ? ['type'] : []), ...(map.status !== undefined ? ['percent'] : []), ...(tl || split ? ['start', 'finish'] : [])].map((f) => [f, true])), rows: out, used: h.text, unit, cutoff, undated, skipped, summaries, bars, noted, score: tie * (1 + Object.keys(map).length / 20) + plain * 0.05 };
  }
  /** A sheet of links, such as P6's TASKPRED -> [{ from, to, type, lag }] with lag in days, or null. */
  function links(rows, hours) {
    let best = null; for (let i = 0; i < Math.min(rows.length, 12); i++) { const m = {}, t = {}; rows[i].forEach((v, x) => { const w = plainHead(v), f = /^pred task id$|^predecessor( id| activity)?$/.test(w) ? 'from' : /^task id$|^successor( id| activity)?$/.test(w) ? 'to' : /^(relationship )?type$|^pred type$/.test(w) ? 'type' : /^lag\b/.test(w) ? 'lag' : /^elapsed$/.test(w) ? 'elapsed' : ''; if (f && m[f] === undefined) { m[f] = x; t[f] = String(v); } }); if (m.from !== undefined && m.to !== undefined) best = { at: i, m, t }; }
    if (!best) return null; const { m, t } = best, per = /\bh(r|rs|ours?)?\b/i.test(String(t.lag || '').replace(/[_()]/g, ' ')) ? 1 / (hours || 8) : 1;
    return rows.slice(best.at + 1).map((r) => { const v = str(r[m.lag]), n = parseFloat(v.replace(',', '.')) || 0, k = str(r[m.type]).toUpperCase(); return { from: str(r[m.from]), to: str(r[m.to]), type: (/(FS|SS|FF|SF)/.exec(k) || (/FINISH.*START/.test(k) ? ['', 'FS'] : /START.*START/.test(k) ? ['', 'SS'] : /FINISH.*FINISH/.test(k) ? ['', 'FF'] : ['', 'FS']))[1], lag: n * (/h/i.test(v) ? 1 / (hours || 8) : per), ...(YES.test(str(r[m.elapsed])) ? { elapsed: true } : {}) }; }).filter((l) => l.from && l.to);
  }

  /* ═══ tables printed in a PDF ═══ */
  const DATEISH = '(?:\\p{L}{3}\\.? )?(?:\\d{1,2}[-/. ]\\p{L}{3,9}\\.?[-/. ,]+\\d{2,4}|\\p{L}{3,9}\\.? \\d{1,2},? \\d{4}|\\d{1,4}[-/.]\\d{1,2}[-/.]\\d{2,4})(?: \\d{1,2}:\\d\\d(?: ?[AP]M)?)?(?: ?A\\b)?\\*?', VALUE = `(?:${DATEISH}|-?\\d+(?:\\.\\d+)?\\s?(?:%|e?d(?:ays?)?|w(?:ks?|eeks?)?|h(?:rs?|ours?)?|mons?)?\\??)`, TAIL = new RegExp(`^(.*?)((?:(?:^|\\s+)${VALUE}){1,8})$`, 'u'), EACH = new RegExp(VALUE, 'gu'), ONLYDATE = new RegExp(`^${DATEISH}$`, 'u');
  const midOf = (c) => c.x + c.w / 2, over = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  /** Letters on a page, joined into the pieces that belong together: [{ y, h, cells: [{ x, w, s }] }], top to bottom. */
  function lines(items) {
    const seen = new Set(), list = []; for (const i of items.slice().sort((a, b) => a.y - b.y || a.x - b.x)) { const k = `${Math.round(i.x)}|${Math.round(i.y)}|${i.s}`; if (seen.has(k)) continue; seen.add(k); let l = null; for (let n = list.length - 1; n >= Math.max(0, list.length - 3); n--) if (Math.abs(list[n].y - i.y) <= Math.max(1.2, Math.max(list[n].h, i.h) * (list[n].h === i.h ? 0.4 : 0.36))) { l = list[n]; break; } if (l) { l.items.push(i); if (i.h < l.h) { l.h = i.h; } } else list.push({ y: i.y, h: i.h || 8, items: [i] }); } // bold is sometimes the same words printed again on the spot
    for (const l of list) { l.items.sort((a, b) => a.x - b.x); l.cells = []; for (const i of l.items) { const c = l.cells[l.cells.length - 1], gap = c ? i.x - (c.x + c.w) : 0; if (c && gap < Math.max(1.6, i.h * 0.5) && gap > -i.h * 3) { c.s += (gap > i.h * 0.12 && !/\s$/.test(c.s) && !/^\s/.test(i.s) ? ' ' : '') + i.s; c.w = Math.max(c.w, i.x + i.w - c.x); } else l.cells.push({ x: i.x, w: i.w, s: i.s, h: i.h }); } for (const c of l.cells) c.s = c.s.replace(/ﬁ/g, 'fi').replace(/ﬂ/g, 'fl').trim(); l.cells = l.cells.filter((c) => c.s); }
    return list.filter((l) => l.cells.length).sort((a, b) => a.y - b.y);
  }
  const colHead = (t) => (/:\s*\S/.test(t) || t.length > 45 ? '' : heading(t, true));
  /** Look for the headings around line i. A heading can take up to three lines. */
  function pdfHead(ls, i) {
    let best = null; for (const n of [1, 2, 3]) {
      const part = ls.slice(i, i + n); if (part.length < n || part.some((l, k) => k && l.y - part[k - 1].y > Math.max(l.h, 6) * 2.1)) break; let cols = [];
      for (const l of part) for (const c of l.cells) { let bits = [c]; if (!colHead(c.s) && /\s/.test(c.s)) { const w = c.s.split(/\s+/); for (let k = 1; k < w.length; k++) { const a = w.slice(0, k).join(' '), b = w.slice(k).join(' '); if (heading(a) && heading(b)) { const at = (c.w * (a.length + 0.5)) / c.s.length; bits = [{ ...c, s: a, w: at - 1 }, { ...c, s: b, x: c.x + at, w: c.w - at }]; break; } } } for (const b of bits) { const on = cols.filter((q) => over(q, b) > -0.5 && !q.lines.includes(l)); const q = on.sort((p, r) => over(r, b) - over(p, b))[0]; if (q) { const x = Math.min(q.x, b.x); q.w = Math.max(q.x + q.w, b.x + b.w) - x; q.x = x; q.s += ' ' + b.s; q.lines.push(l); } else cols.push({ x: b.x, w: b.w, s: b.s, lines: [l] }); } }
      cols.sort((a, b) => a.x - b.x); const f = cols.map((c) => colHead(c.s)), set = new Set(f.filter(Boolean)); let end = cols.length; while (end && !f[end - 1] && !/float|slack|calendar|%|path|cost|variance/i.test(cols[end - 1].s)) end--; // beyond the last heading is the bar chart
      const dated = ['start', 'finish', 'duration', 'actual_start'].filter((k) => set.has(k)).length, good = set.has('name') && (dated ? set.size >= 3 || (set.size >= 2 && dated && cols.length <= 4) : set.size >= 2 && set.has('id') && n === 1); if (!good) continue; cols = cols.slice(0, end).filter((c) => !/^\d+$/.test(c.s)); const v = set.size + (dated ? 5 : 0) - n * 0.3; if (!best || v > best.v) best = { v, n, cols: cols.map((c) => ({ x: c.x, w: c.w, s: c.s, f: colHead(c.s) })), dated }; }
    return best;
  }
  /** Rows of the schedule printed in a PDF, ready for prepare(). `pages`: [[{ x, y, w, h, s }]] with y measured down the page. */
  function fromPdf(pages) {
    const all = pages.map(lines), often = new Map(), sign = (l) => `${Math.round(l.y / 4)}|${l.cells.map((c) => c.s).join(' ').replace(/\d+/g, '#')}`; for (const ls of all) for (const k of new Set(ls.map(sign))) often.set(k, (often.get(k) || 0) + 1);
    const tables = new Map(); let table = null;
    for (const ls of all) {
      const parts = []; for (let i = 0; i < ls.length; i++) { const q = pdfHead(ls, i); if (!q) continue; const nx = pdfHead(ls, i + 1); if (nx && nx.v > q.v) continue; parts.push({ from: i + q.n, top: i, ...q }); i += q.n - 1; } if (!parts.length || parts[0].top > 0) parts.unshift({ from: 0, cont: true, end: parts.length ? parts[0].top : ls.length });
      parts.forEach((q, n) => {
        const end = q.end !== undefined ? q.end : n + 1 < parts.length ? parts[n + 1].top : ls.length; if (q.cont) { if (!table || parts.length > 1) return; } else { const k = q.cols.map((c) => c.s).join('|'); if (!tables.has(k)) tables.set(k, { cols: q.cols, lines: [] }); table = tables.get(k); table.moved = q.cols; }
        table.lines.push({ gap: true }); for (const l of ls.slice(q.from, end)) { if (pages.length > 1 && often.get(sign(l)) > 1 && (!l.cells.some((c) => ONLYDATE.test(c.s)) || often.get(sign(l)) > 2)) continue; if (/^(page \d+|printed|run date|data date|status date|date:|project:|(layout|filter|legend)\s*:|©)/i.test(l.cells[0].s)) continue; table.lines.push({ ...l, cols: table.moved || table.cols }); }
      });
    }
    const built = [...tables.values()].map((t) => rowsOf(t)).filter((r) => r.length > 1); return built.sort((a, b) => b.length - a.length)[0] || []; // a file can hold several tables: the longest is the schedule
  }
  function rowsOf(t) {
    const cols = t.cols, F_ = cols.map((c) => c.f), at = (f) => F_.indexOf(f), ext = cols.map((c) => ({ x: c.x, w: c.w })), isDateCol = (j) => /start|finish/.test(F_[j]), shift = (l) => l.cols[0].x - cols[0].x;
    // how wide each column really is: grown by the pieces that sit under one heading only
    for (let pass = 0; pass < 2; pass++) for (const l of t.lines) if (!l.gap) for (const c of l.cells) { const q = { x: c.x - shift(l), w: c.w }, hit = cols.map((k, j) => j).filter((j) => over(ext[j], q) > 0); if (hit.length !== 1) continue; const j = hit[0], lo = j ? cols[j - 1].x + cols[j - 1].w : -1e9, hi = j + 1 < cols.length ? cols[j + 1].x : cols[j].x + cols[j].w + 260; if (q.x < lo - 1 || q.x + q.w > hi + 1) continue; const x = Math.min(ext[j].x, q.x); ext[j].w = Math.max(ext[j].x + ext[j].w, q.x + q.w) - x; ext[j].x = x; }
    const place = (q) => { let best = -1, v = -1e9; const date = ONLYDATE.test(q.s), num = /^-?[\d.,]+\s?(%|d|days?)?\??$/.test(q.s); cols.forEach((k, j) => { const o = over(ext[j], q); let s = o > 0 ? 100 + (o / Math.min(q.w || 1, ext[j].w || 1)) * 50 : o; if (date && !isDateCol(j)) s -= 160; if (!date && isDateCol(j) && !/^(n\/?a|tbd|\*|a)$/i.test(q.s)) s -= num ? 40 : 90; if (s > v) { v = s; best = j; } }); return j_ok(best, q) ? best : -1; }, j_ok = (j, q) => j >= 0 && (j < cols.length - 1 ? over(ext[j], q) > -30 : over(ext[j], q) > -2);
    const nameAt = at('name'), idAt = at('id'), rows = [];
    for (const l of t.lines) {
      if (l.gap) { rows.push({ gap: true }); continue; } const dx = shift(l), row = cols.map(() => []), limit = ext[cols.length - 1].x + ext[cols.length - 1].w + 3; let bandAt = null, firstX = null;
      for (const c of l.cells) {
        const q = { x: c.x - dx, w: c.w, s: c.s }; if (q.x > limit) break; if (firstX == null) firstX = q.x; let bits = [q]; const span = cols.filter((k, j) => over(ext[j], q) > 1).length;
        if (span > 1) { const cut = (n) => (q.w * n) / q.s.length, m = TAIL.exec(q.s); if (m && m[2].trim() && nameAt >= 0 && (m[1] || span > 1)) { const vals = [...m[2].matchAll(EACH)].map((k) => ({ s: k[0].trim(), n: m[1].length + k.index })).filter((k) => k.s); const far = vals.filter((k) => q.x + cut(k.n + k.s.length / 2) > (nameAt + 1 < cols.length ? Math.min(...cols.filter((z, j) => j > nameAt).map((z) => z.x)) - 6 : 1e9) || !m[1]); if (far.length) { bits = [{ x: q.x, w: cut(far[0].n), s: q.s.slice(0, far[0].n).trim() }, ...far.map((k) => ({ x: q.x + cut(k.n), w: cut(k.s.length), s: k.s }))].filter((b) => b.s); } }
          if (idAt >= 0 && idAt < nameAt) { const b = bits[0], n = /^([\p{Lu}]{0,8}[-.]?\d[\w.-]*)\s+(.*\p{L}.*)$/u.exec(b.s); if (n && b.x < ext[idAt].x + ext[idAt].w && b.x + b.w > ext[nameAt].x + 4) { const w = (b.w * n[1].length) / b.s.length; bits.splice(0, 1, { x: b.x, w, s: n[1] }, { x: Math.max(b.x + w + 2, ext[nameAt].x), w: b.w - w, s: n[2] }); } } }
        for (const b of bits) { const j = place(b); if (j >= 0) row[j].push(b); }
      }
      const cells = row.map((r) => r.map((b) => b.s).join(' ').trim()), has = (f) => at(f) >= 0 && cells[at(f)], idText = idAt >= 0 ? cells[idAt] : '';
      if (idAt >= 0 && idAt !== nameAt && idText && !cells[nameAt] && /\p{L}{2}/u.test(idText)) { if (/\s/.test(idText) || !/\d/.test(idText) || row[idAt][0].w > cols[idAt].w * 1.8) bandAt = row[idAt][0].x; } else if (idAt > -1 && idAt < nameAt && !idText && cells[nameAt] && row[nameAt][0].x < ext[nameAt].x - 3) bandAt = row[nameAt][0].x;
      rows.push({ y: l.y, h: l.h, cells, row, data: /\d/.test(has('duration') || '') && !/[a-z]{5}/i.test(cells[at('duration')].replace(/days|weeks|hours|months/gi, '')) || ['start', 'finish', 'actual_start', 'actual_finish'].some((f) => has(f) && (anyDate(has(f)) || (/^[\p{L}\d]{1,4}[-/. ]/u.test(has(f)) && (!!idText || idAt < 0) && /\d/.test(has(f))))) || !cols.some((c) => /start|finish|duration/.test(c.f)), band: bandAt, x: nameAt >= 0 && row[nameAt][0] ? row[nameAt][0].x : firstX, any: cells.some(Boolean) });
    }
    // words that wrapped onto the next line belong to the row they are close to
    const out = [], real = rows.filter((r) => !r.gap && r.any); for (const r of real) if (!r.data && r.band == null) { const i = rows.indexOf(r), near = [rows[i - 1], rows[i + 1]].map((q, k) => { let z = q; const step = q && !q.gap ? Math.abs(q.y - r.y) : 1e9; if (z && !z.gap && z.joined) z = z.joined; return z && !z.gap && z.data && z.band == null ? { z, k, d: step } : null; }).filter((q) => q && q.d <= Math.max(r.h, 4) * 1.42).sort((a, b) => (a.z.cells[nameAt] ? 1 : 0) - (b.z.cells[nameAt] ? 1 : 0) || a.d - b.d)[0]; if (near && r.cells.every((c, j) => !c || !/start|finish|duration|percent/.test(F_[j]) || (/start|finish/.test(F_[j]) && !anyDate(near.z.cells[j])))) { r.joined = near.z; r.cells.forEach((c, j) => { if (c) near.z.cells[j] = near.z.y > r.y && !(near.k === 0) ? `${c} ${near.z.cells[j]}`.trim() : /\p{L}-$/u.test(near.z.cells[j]) && /^\p{Ll}/u.test(c) ? near.z.cells[j] + c : `${near.z.cells[j]} ${c}`.trim(); }); if (near.z.x == null) near.z.x = r.x; } }
    const keep = real.filter((r) => !r.joined), xs = keep.filter((r) => r.band == null && r.cells[nameAt]).map((r) => r.x), base = xs.length ? Math.min(...xs) : 0, bx = keep.filter((r) => r.band != null).map((r) => r.band), low = bx.length ? Math.min(...bx) : 0;
    const head = cols.map((c) => c.s); out.push(head); for (const r of keep) { const row = r.cells.slice(); if (r.band != null && !row[nameAt]) { row[nameAt] = row[idAt]; row[idAt] = ''; } if (!row[nameAt]) continue; const indent = r.band != null ? Math.round((r.band - low) * 2) / 6 : bx.length ? 1000 : Math.round((r.x - base) / 1.5) / 2; Object.defineProperty(row, 'meta', { value: { band: r.band != null, indent: { [nameAt]: indent } } }); out.push(row); }
    return out;
  }
  /** Tables in a saved web page, which is what many programs call an .xls file. Also the older XML kind of workbook. */
  function fromMarkup(txt) {
    const un = (s) => s.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '').replace(/&nbsp;|&#160;/g, '\u00a0').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, '&'), num = (s) => (/^-?\d+(\.\d+)?$/.test(s) ? +s : s);
    if (/<Workbook[\s>]/i.test(txt.slice(0, 3000))) return txt.split(/<(?:ss:)?Worksheet\b/).slice(1).map((w) => ({ name: (/(?:ss:)?Name="([^"]*)"/.exec(w) || [])[1] || '', rows: w.split(/<Row\b/).slice(1).map((r) => { const o = []; for (const c of r.split(/<Cell\b/).slice(1)) { const ix = /^[^>]*ss:Index="(\d+)"/.exec(c), i = ix ? +ix[1] - 1 : o.length; while (o.length < i) o.push(''); const d = /<(?:ss:)?Data\b([^>]*)>([\s\S]*?)<\/(?:ss:)?Data>/.exec(c), v = d ? un(d[2]) : ''; o[i] = d && /Number/.test(d[1]) ? +v : v; } return o; }) }));
    return txt.split(/<table\b/i).slice(1).map((t, i) => ({ name: `Table ${i + 1}`, rows: t.split(/<\/table/i)[0].split(/<tr\b/i).slice(1).map((r) => { const o = []; for (const c of r.split(/<t[dh]\b/i).slice(1)) { const tag = c.slice(0, c.indexOf('>') + 1), v = un(c.slice(tag.length).split(/<\/t[dh]/i)[0]).replace(/\s*\n\s*/g, ' '); o.push(num(v.replace(/\s+$/, ''))); for (let k = +(/colspan=["']?(\d+)/i.exec(tag) || [])[1] || 1; k > 1 && o.length < 500; k--) o.push(''); } return o; }) }));
  }
  return { HEAD, FIELDS, heading, key, anyDate, dayOrder, headings, prepare, links, fromPdf, fromMarkup };
});
