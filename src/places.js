/* Working weeks, public holidays and paper by country. National holidays only: states, provinces, cantons and trade agreements add their
 * own, and a government can move one. Holidays set by the moon are worked out by the computer's own calendar and can land a day either side. */
(function (root, factory) {
  const api = factory(typeof require === 'function' && typeof module === 'object' ? require('./engine.js') : root.OSEngine);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OSPlaces = api;
})(typeof self !== 'undefined' ? self : this, function (E) {
  'use strict';
  const F = ['mon', 'tue', 'wed', 'thu', 'fri'], GULF = ['sun', 'mon', 'tue', 'wed', 'thu'];
  /* A rule is a day: 12-25 | E-2 (days from Easter Sunday) | mon3-01 (third Monday of January) | monL-05 (last Monday of May) |
   * mon<05-25 (last Monday before) | i10-01+2 (Islamic month-day, that many days) | c01-01-1+3 (Chinese, starting a day early).
   * What happens when one falls at the weekend. near: the closest weekday (US); next: the next free weekday; sun: Sunday moves to Monday. */
  const LIST = {
    US: ['United States', 'letter', 'near', "01-01 New Year's Day; mon3-01 Martin Luther King Jr. Day; mon3-02 Presidents' Day; monL-05 Memorial Day; 06-19 Juneteenth; 07-04 Independence Day; mon1-09 Labor Day; mon2-10 Columbus Day; 11-11 Veterans Day; thu4-11 Thanksgiving; 12-25 Christmas Day"],
    CA: ['Canada', 'letter', 'next', "01-01 New Year's Day; E-2 Good Friday; mon<05-25 Victoria Day; 07-01 Canada Day; mon1-09 Labour Day; mon2-10 Thanksgiving; 12-25 Christmas Day; 12-26 Boxing Day"],
    MX: ['Mexico', 'letter', '', "01-01 New Year's Day; mon1-02 Constitution Day; mon3-03 Benito Juárez; 05-01 Labour Day; 09-16 Independence Day; mon3-11 Revolution Day; 12-25 Christmas Day"],
    BR: ['Brazil', 'a4', '', "01-01 New Year's Day; E-2 Good Friday; 04-21 Tiradentes; 05-01 Labour Day; 09-07 Independence Day; 10-12 Our Lady of Aparecida; 11-02 All Souls' Day; 11-15 Republic Day; 11-20 Black Awareness Day; 12-25 Christmas Day"],
    GB: ['United Kingdom (England and Wales)', 'a4', 'next', "01-01 New Year's Day; E-2 Good Friday; E+1 Easter Monday; mon1-05 Early May bank holiday; monL-05 Spring bank holiday; monL-08 Summer bank holiday; 12-25 Christmas Day; 12-26 Boxing Day"],
    IE: ['Ireland', 'a4', '', "01-01 New Year's Day; brigid St Brigid's Day; 03-17 St Patrick's Day; E+1 Easter Monday; mon1-05 May Day; mon1-06 June holiday; mon1-08 August holiday; monL-10 October holiday; 12-25 Christmas Day; 12-26 St Stephen's Day"],
    FR: ['France', 'a4', '', "01-01 New Year's Day; E+1 Easter Monday; 05-01 Labour Day; 05-08 Victory Day; E+39 Ascension; E+50 Whit Monday; 07-14 National Day; 08-15 Assumption; 11-01 All Saints' Day; 11-11 Armistice Day; 12-25 Christmas Day"],
    DE: ['Germany', 'a4', '', "01-01 New Year's Day; E-2 Good Friday; E+1 Easter Monday; 05-01 Labour Day; E+39 Ascension; E+50 Whit Monday; 10-03 German Unity Day; 12-25 Christmas Day; 12-26 Second Christmas Day"],
    ES: ['Spain', 'a4', '', "01-01 New Year's Day; 01-06 Epiphany; E-2 Good Friday; 05-01 Labour Day; 08-15 Assumption; 10-12 National Day; 11-01 All Saints' Day; 12-06 Constitution Day; 12-08 Immaculate Conception; 12-25 Christmas Day"],
    PT: ['Portugal', 'a4', '', "01-01 New Year's Day; E-2 Good Friday; 04-25 Freedom Day; 05-01 Labour Day; E+60 Corpus Christi; 06-10 Portugal Day; 08-15 Assumption; 10-05 Republic Day; 11-01 All Saints' Day; 12-01 Restoration of Independence; 12-08 Immaculate Conception; 12-25 Christmas Day"],
    IT: ['Italy', 'a4', '', "01-01 New Year's Day; 01-06 Epiphany; E+1 Easter Monday; 04-25 Liberation Day; 05-01 Labour Day; 06-02 Republic Day; 08-15 Assumption; 10-04>2026 St Francis of Assisi; 11-01 All Saints' Day; 12-08 Immaculate Conception; 12-25 Christmas Day; 12-26 St Stephen's Day"],
    NL: ['Netherlands', 'a4', '', "01-01 New Year's Day; E+1 Easter Monday; king King's Day; E+39 Ascension; E+50 Whit Monday; 12-25 Christmas Day; 12-26 Second Christmas Day"],
    BE: ['Belgium', 'a4', '', "01-01 New Year's Day; E+1 Easter Monday; 05-01 Labour Day; E+39 Ascension; E+50 Whit Monday; 07-21 National Day; 08-15 Assumption; 11-01 All Saints' Day; 11-11 Armistice Day; 12-25 Christmas Day"],
    AT: ['Austria', 'a4', '', "01-01 New Year's Day; 01-06 Epiphany; E+1 Easter Monday; 05-01 Labour Day; E+39 Ascension; E+50 Whit Monday; E+60 Corpus Christi; 08-15 Assumption; 10-26 National Day; 11-01 All Saints' Day; 12-08 Immaculate Conception; 12-25 Christmas Day; 12-26 St Stephen's Day"],
    PL: ['Poland', 'a4', '', "01-01 New Year's Day; 01-06 Epiphany; E+1 Easter Monday; 05-01 Labour Day; 05-03 Constitution Day; E+60 Corpus Christi; 08-15 Assumption; 11-01 All Saints' Day; 11-11 Independence Day; 12-24 Christmas Eve; 12-25 Christmas Day; 12-26 Second Christmas Day"],
    SE: ['Sweden', 'a4', '', "01-01 New Year's Day; 01-06 Epiphany; E-2 Good Friday; E+1 Easter Monday; 05-01 Labour Day; E+39 Ascension; 06-06 National Day; 12-25 Christmas Day; 12-26 Second Christmas Day"],
    NO: ['Norway', 'a4', '', "01-01 New Year's Day; E-3 Maundy Thursday; E-2 Good Friday; E+1 Easter Monday; 05-01 Labour Day; 05-17 Constitution Day; E+39 Ascension; E+50 Whit Monday; 12-25 Christmas Day; 12-26 Second Christmas Day"],
    DK: ['Denmark', 'a4', '', "01-01 New Year's Day; E-3 Maundy Thursday; E-2 Good Friday; E+1 Easter Monday; E+39 Ascension; E+50 Whit Monday; 12-25 Christmas Day; 12-26 Second Christmas Day"],
    FI: ['Finland', 'a4', '', "01-01 New Year's Day; 01-06 Epiphany; E-2 Good Friday; E+1 Easter Monday; 05-01 May Day; E+39 Ascension; 12-06 Independence Day; 12-25 Christmas Day; 12-26 Second Christmas Day"],
    TR: ['Türkiye', 'a4', '', "01-01 New Year's Day; 04-23 National Sovereignty and Children's Day; 05-01 Labour Day; 05-19 Youth and Sports Day; 07-15 Democracy and National Unity Day; 08-30 Victory Day; 10-29 Republic Day; i10-01+3 Ramazan Bayramı; i12-10+4 Kurban Bayramı"],
    AE: ['United Arab Emirates', 'a4', '', "01-01 New Year's Day; i10-01+3 Eid al-Fitr; i12-09+4 Arafat Day and Eid al-Adha; i01-01+1 Islamic New Year; i03-12+1 Prophet's Birthday; 12-02 National Day; 12-03 National Day"],
    SA: ['Saudi Arabia', 'a4', '', '02-22 Founding Day; 09-23 National Day; i10-01+4 Eid al-Fitr; i12-09+4 Arafat Day and Eid al-Adha', GULF],
    QA: ['Qatar', 'a4', '', 'tue2-02 Sports Day; 12-18 National Day; i10-01+3 Eid al-Fitr; i12-10+3 Eid al-Adha', GULF],
    IN: ['India', 'a4', '', '01-26 Republic Day; 08-15 Independence Day; 10-02 Gandhi Jayanti', [...F, 'sat']],
    CN: ['China', 'a4', '', "01-01 New Year's Day; c01-01-1+4 Spring Festival; qing Qingming Festival; 05-01 Labour Day; 05-02 Labour Day; c05-05+1 Dragon Boat Festival; c08-15+1 Mid-Autumn Festival; 10-01 National Day; 10-02 National Day; 10-03 National Day"],
    KR: ['South Korea', 'a4', '', "01-01 New Year's Day; c01-01-1+3 Seollal; 03-01 Independence Movement Day; 05-05 Children's Day; c04-08+1 Buddha's Birthday; 06-06 Memorial Day; 08-15 Liberation Day; c08-15-1+3 Chuseok; 10-03 National Foundation Day; 10-09 Hangul Day; 12-25 Christmas Day"],
    JP: ['Japan', 'a4', 'sun', "01-01 New Year's Day; mon2-01 Coming of Age Day; 02-11 National Foundation Day; 02-23 Emperor's Birthday; spring Vernal Equinox; 04-29 Showa Day; 05-03 Constitution Day; 05-04 Greenery Day; 05-05 Children's Day; mon3-07 Marine Day; 08-11 Mountain Day; mon3-09 Respect for the Aged Day; autumn Autumnal Equinox; mon2-10 Sports Day; 11-03 Culture Day; 11-23 Labour Thanksgiving Day"],
    SG: ['Singapore', 'a4', 'sun', "01-01 New Year's Day; c01-01+2 Chinese New Year; i10-01+1 Hari Raya Puasa; E-2 Good Friday; 05-01 Labour Day; i12-10+1 Hari Raya Haji; 08-09 National Day; 12-25 Christmas Day"],
    AU: ['Australia', 'a4', 'next', "01-01 New Year's Day; 01-26 Australia Day; E-2 Good Friday; E+1 Easter Monday; !04-25 Anzac Day; 12-25 Christmas Day; 12-26 Boxing Day"],
    NZ: ['New Zealand', 'a4', 'next', "01-01 New Year's Day; 01-02 Day after New Year's Day; 02-06 Waitangi Day; E-2 Good Friday; E+1 Easter Monday; 04-25 Anzac Day; mon1-06 King's Birthday; mon4-10 Labour Day; 12-25 Christmas Day; 12-26 Boxing Day"],
    ZA: ['South Africa', 'a4', 'sun', "01-01 New Year's Day; 03-21 Human Rights Day; E-2 Good Friday; E+1 Family Day; 04-27 Freedom Day; 05-01 Workers' Day; 06-16 Youth Day; 08-09 National Women's Day; 09-24 Heritage Day; 12-16 Day of Reconciliation; 12-25 Christmas Day; 12-26 Day of Goodwill"],
  };
  const MISSING = { IN: 'Diwali, Holi, Eid and state holidays are not included.', CN: 'Make-up working weekends are set by the government each year and are not included.', NZ: 'Matariki and provincial days are not included.', SG: 'Deepavali and Vesak Day are not included.', SA: 'Days added when Eid falls at a weekend are not included.', KR: 'Substitute holidays are not included.', AU: 'State holidays are not included.', CA: 'Provincial holidays are not included.', DE: 'Holidays of single states are not included.', ES: 'Regional holidays are not included.' };
  const p2 = (n) => String(n).padStart(2, '0'), idx = (y, m, d) => E.dayIndex(`${y}-${p2(m)}-${p2(d)}`);
  function easter(y) { const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = b >> 2, e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = c >> 2, k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114; return idx(y, Math.floor(n / 31), (n % 31) + 1); }
  // the moon calendars built into the browser and Node: every day of a year, keyed by that calendar's month and day
  const moons = new Map();
  function moon(cal, y) {
    const k = cal + y; if (moons.has(k)) return moons.get(k); const out = new Map();
    try { const f = new Intl.DateTimeFormat(`en-u-ca-${cal}-nu-latn`, { timeZone: 'UTC', month: 'numeric', day: 'numeric' }); if (f.resolvedOptions().calendar === cal) for (let i = idx(y, 1, 1); i <= idx(y, 12, 31); i++) { const q = {}; for (const x of f.formatToParts(new Date(i * 864e5))) q[x.type] = x.value; const n = `${p2(q.month)}-${p2(q.day)}`; if (/^\d\d-\d\d$/.test(n)) { if (!out.has(n)) out.set(n, []); out.get(n).push(i); } } } catch (e) { /* no such calendar here: those days are left out */ }
    moons.set(k, out); return out;
  }
  function days(rule, y) {
    let m; if ((m = /^(.+)>(\d{4})$/.exec(rule))) return y >= +m[2] ? days(m[1], y) : []; if ((m = /^(\d\d)-(\d\d)$/.exec(rule))) return [idx(y, +m[1], +m[2])]; if ((m = /^E([+-]\d+)$/.exec(rule))) return [easter(y) + +m[1]];
    if ((m = /^([a-z]{3})(\d|L)-(\d\d)$/.exec(rule))) { const wd = E.DAYS.indexOf(m[1]); if (m[2] === 'L') { let i = idx(y + (m[3] === '12' ? 1 : 0), (+m[3] % 12) + 1, 1) - 1; while (E.weekday(i) !== wd) i--; return [i]; } const f = idx(y, +m[3], 1); return [f + ((wd - E.weekday(f) + 7) % 7) + (+m[2] - 1) * 7]; }
    if ((m = /^([a-z]{3})<(\d\d)-(\d\d)$/.exec(rule))) { let i = idx(y, +m[2], +m[3]) - 1; while (E.weekday(i) !== E.DAYS.indexOf(m[1])) i--; return [i]; }
    if ((m = /^([ic])(\d\d-\d\d)(-\d)?\+(\d)$/.exec(rule))) { const hit = []; for (const yy of [y - 1, y, y + 1]) for (const i of moon(m[1] === 'i' ? 'islamic-umalqura' : 'chinese', yy).get(m[2]) || []) hit.push(i); return hit.flatMap((i) => Array.from({ length: +m[4] }, (_, k) => i + +(m[3] || 0) + k)).filter((i) => i >= idx(y, 1, 1) && i <= idx(y, 12, 31)); }
    if (rule === 'brigid') { const i = idx(y, 2, 1); return [E.weekday(i) === 5 ? i : days('mon1-02', y)[0]]; } if (rule === 'king') { const i = idx(y, 4, 27); return [E.weekday(i) === 0 ? i - 1 : i]; }
    const leap = (base) => Math.floor(base + 0.242194 * (y - 1980) - Math.floor((y - 1980) / 4)); if (rule === 'spring') return [idx(y, 3, leap(20.8431))]; if (rule === 'autumn') return [idx(y, 9, leap(23.2488))]; if (rule === 'qing') return [idx(y, 4, Math.floor((y % 100) * 0.2422 + 4.81) - Math.floor((y % 100) / 4))];
    return [];
  }
  /** Public holidays from one year to another: [{ date, name }], on the day they are taken. */
  function holidays(country, from, to) {
    const c = LIST[country]; if (!c) throw new E.ScheduleError(`There are no holidays here for "${String(country).slice(0, 20)}". Use one of: ${Object.keys(LIST).join(', ')}.`); const out = new Map(), week = c[4] || F, works = (i) => week.includes(E.DAYS[E.weekday(i)]);
    for (let y = from; y <= to; y++) {
      const all = c[3].split(/;\s*/).flatMap((s) => { const at = s.indexOf(' '), stay = s[0] === '!'; return days(s.slice(stay ? 1 : 0, at), y).map((i) => [i, s.slice(at + 1), stay]); }).sort((a, b) => a[0] - b[0]), taken = new Set(all.map((x) => x[0])), late = [];
      for (const [i, name, stay] of all) { const w = E.weekday(i); let d = i; if (!stay && c[2] === 'near') d = w === 0 ? i + 1 : w === 6 ? i - 1 : i; else if (!stay && ((c[2] === 'next' && (w === 0 || w === 6)) || (c[2] === 'sun' && w === 0))) { late.push([i, name]); continue; } if (!out.has(d)) out.set(d, name); }
      for (const [i, name] of late) { let d = i; while (taken.has(d) || !works(d)) d++; taken.add(d); if (!out.has(d)) out.set(d, name); }
      if (country === 'JP') for (const [i] of all) if (taken.has(i + 2) && !taken.has(i + 1)) out.set(i + 1, 'National holiday'); // a day between two holidays is one too
    }
    return [...out].filter(([i]) => works(i)).sort((a, b) => a[0] - b[0]).map(([i, name]) => ({ date: E.fromIndex(i), name }));
  }
  const info = (k) => { const c = LIST[k]; return c && { code: k, name: c[0], paper: c[1], week: c[4] || F, note: MISSING[k] || '' }; };
  /** The reader's country from the browser's language list, such as en-IE. */
  const pick = (list) => { for (const l of list || []) { const m = /[-_]([A-Z]{2})\b/.exec(l); if (m && LIST[m[1]]) return m[1]; } for (const l of list || []) { const k = { es: 'ES', fr: 'FR', de: 'DE', pt: 'PT', it: 'IT', pl: 'PL', tr: 'TR', ar: 'SA', hi: 'IN', zh: 'CN', ja: 'JP', ko: 'KR' }[String(l).slice(0, 2)]; if (k) return k; } return 'US'; };
  return { LIST, holidays, info, pick, easter };
});
