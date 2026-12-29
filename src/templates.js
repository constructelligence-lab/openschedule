/* Starter schedules. The logic is the useful part; every duration is a placeholder to replace with your own.
 * One line per activity: ID | name | days | predecessors | trade | MasterFormat section. A line starting with # is a WBS heading. */
(function (root, factory) {
  const node = typeof require === 'function' && typeof module === 'object';
  const api = factory(node ? require('./engine.js') : root.OSEngine, node ? require('./core.js') : root.OSCore);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OSTemplates = api;
})(typeof self !== 'undefined' ? self : this, function (E, C) {
  'use strict';
  const fitout = `
# Preconstruction
A1000 | Notice to proceed | start | | General contractor |
A1010 | Building permit | 20 | A1000 | General contractor |
A1020 | Mobilize and protect existing | 2 | A1010 | General contractor | 01 50 00
# Procurement
A1100 | Submittals: electrical panels | 10 | A1000 | Electrical | 26 24 16
A1110 | Fabricate and deliver electrical panels | 60 | A1100 | Electrical | 26 24 16
A1120 | Submittals: rooftop units | 10 | A1000 | HVAC | 23 74 00
A1130 | Fabricate and deliver rooftop units | 55 | A1120 | HVAC | 23 74 00
A1140 | Submittals: doors, frames and hardware | 10 | A1000 | Doors | 08 71 00
A1150 | Fabricate and deliver doors and hardware | 45 | A1140 | Doors | 08 71 00
A1160 | Submittals: casework | 15 | A1000 | Millwork | 06 41 00
A1170 | Fabricate and deliver casework | 35 | A1160 | Millwork | 06 41 00
# Demolition and layout
A1200 | Selective demolition | 8 | A1020 | Demolition | 02 41 19
A1210 | Layout walls | 2 | A1200 | Drywall | 09 22 16
# Rough-in
A1300 | Interior framing | 10 | A1210 | Drywall | 09 22 16
A1310 | Overhead ductwork | 12 | A1210 | HVAC | 23 31 00
A1320 | Overhead sprinkler mains and branches | 8 | A1310SS+4d | Fire protection | 21 13 13
A1330 | Overhead electrical and data | 10 | A1310SS+5d | Electrical | 26 05 33
A1340 | In-wall plumbing rough-in | 6 | A1300 | Plumbing | 22 11 00
A1350 | In-wall electrical rough-in | 8 | A1300 | Electrical | 26 05 33
A1360 | In-wall rough-in inspection | 2 | A1340, A1350 | General contractor |
A1370 | Above-ceiling inspection | 2 | A1310, A1320, A1330 | General contractor |
# Finishes
A1400 | Insulate walls | 3 | A1360 | Drywall | 07 21 00
A1410 | Hang drywall | 8 | A1400 | Drywall | 09 29 00
A1420 | Tape and finish drywall | 8 | A1410 | Drywall | 09 29 00
A1430 | Prime and first coat paint | 5 | A1420 | Painting | 09 91 23
A1440 | Install ceiling grid | 5 | A1430 | Ceilings | 09 51 00
A1450 | Install lights, diffusers and heads in grid | 6 | A1440, A1370 | Electrical | 26 51 00
A1460 | Install ceiling tile | 4 | A1450 | Ceilings | 09 51 13
A1470 | Install casework | 6 | A1430, A1170 | Millwork | 06 41 00
A1480 | Install flooring | 7 | A1460, A1470 | Flooring | 09 65 00
A1490 | Install doors and hardware | 4 | A1430, A1150 | Doors | 08 71 00
A1500 | Final paint | 4 | A1480, A1490 | Painting | 09 91 23
# Building systems
A1600 | Install electrical panels | 4 | A1110, A1350 | Electrical | 26 24 16
A1610 | Energize permanent power | 2 | A1600 | Electrical | 26 24 16
A1620 | Set rooftop units | 3 | A1130, A1310 | HVAC | 23 74 00
A1630 | HVAC start-up | 3 | A1620, A1610, A1450 | HVAC | 23 08 00
A1640 | Test and balance | 4 | A1630, A1460 | HVAC | 23 05 93
A1650 | Fire alarm and sprinkler test | 2 | A1450, A1610 | Fire protection | 21 08 00
# Closeout
A1700 | Final building inspection | 3 | A1640, A1650, A1500 | General contractor |
A1710 | Punch list | 7 | A1500, A1640 | General contractor | 01 77 00
A1720 | Certificate of occupancy | finish | A1700 | General contractor |
A1730 | Substantial completion | finish | A1720, A1710 | General contractor | 01 77 00`;

  const commercial = `
# Preconstruction
A1000 | Notice to proceed | start | | General contractor |
A1010 | Site permit | 15 | A1000 | General contractor |
A1020 | Building permit | 30 | A1000 | General contractor |
# Procurement
A1100 | Submittals: structural steel shop drawings | 20 | A1000 | Steel | 05 12 00
A1110 | Fabricate and deliver structural steel | 45 | A1100 | Steel | 05 12 00
A1120 | Submittals: switchgear | 15 | A1000 | Electrical | 26 24 13
A1130 | Fabricate and deliver switchgear | 160 | A1120 | Electrical | 26 24 13
A1140 | Submittals: rooftop units | 15 | A1000 | HVAC | 23 74 00
A1150 | Fabricate and deliver rooftop units | 90 | A1140 | HVAC | 23 74 00
A1160 | Submittals: storefront and curtain wall | 20 | A1000 | Glazing | 08 44 00
A1170 | Fabricate and deliver curtain wall | 70 | A1160 | Glazing | 08 44 00
A1180 | Submittals: elevator | 20 | A1000 | Elevator | 14 20 00
A1190 | Fabricate and deliver elevator | 110 | A1180 | Elevator | 14 20 00
A1192 | Submittals: doors, frames and hardware | 15 | A1000 | Doors | 08 71 00
A1194 | Fabricate and deliver doors and hardware | 60 | A1192 | Doors | 08 71 00
# Site and foundations
A1200 | Mobilize and erosion control | 5 | A1010 | Sitework | 31 25 00
A1210 | Clear and mass grading | 10 | A1200 | Sitework | 31 22 00
A1220 | Site utilities | 15 | A1210 | Sitework | 33 00 00
A1230 | Excavate footings | 5 | A1210, A1020 | Sitework | 31 23 16
A1240 | Form, reinforce and pour footings | 10 | A1230 | Concrete | 03 30 00
A1250 | Foundation walls | 10 | A1240 | Concrete | 03 30 00
A1260 | Backfill foundations | 4 | A1250 | Sitework | 31 23 23
A1270 | Underground plumbing and electrical | 8 | A1260 | Plumbing | 22 13 16
A1280 | Underground inspection | 1 | A1270 | General contractor |
A1290 | Slab on grade | 6 | A1280 | Concrete | 03 30 00
A1295 | Cure slab on grade | 7:7day | A1290 | Concrete | 03 39 00
# Structure and envelope
A1300 | Erect structural steel | 15 | A1110, A1295 | Steel | 05 12 00
A1310 | Install metal deck | 8 | A1300 | Steel | 05 31 00
A1320 | Pour elevated slabs on deck | 6 | A1310 | Concrete | 03 30 00
A1330 | Exterior framing and sheathing | 15 | A1320 | Framing | 05 40 00
A1340 | Roofing | 12 | A1310, A1335 | Roofing | 07 50 00
A1335 | Roof curbs and blocking | 3 | A1310 | Framing | 06 10 00
A1350 | Install curtain wall and windows | 15 | A1330, A1170 | Glazing | 08 44 00
A1360 | Exterior cladding | 20 | A1330 | Masonry | 04 20 00
A1370 | Building weathertight | finish | A1340, A1350 | General contractor |
# Interior rough-in
A1400 | Interior framing | 15 | A1320, A1340 | Drywall | 09 22 16
A1410 | Overhead mechanical, plumbing and sprinkler | 25 | A1320 | HVAC | 23 31 00
A1420 | Overhead electrical | 20 | A1410SS+8d, A1340 | Electrical | 26 05 33
A1430 | In-wall rough-in | 15 | A1400 | Electrical | 26 05 33
A1440 | In-wall rough-in inspection | 2 | A1430 | General contractor |
A1450 | Above-ceiling inspection | 2 | A1410, A1420 | General contractor |
A1460 | Install elevator | 30 | A1190, A1340 | Elevator | 14 20 00
# Finishes
A1500 | Insulate and hang drywall | 15 | A1440, A1370 | Drywall | 09 29 00
A1510 | Tape and finish drywall | 12 | A1500 | Drywall | 09 29 00
A1520 | Prime and first coat paint | 8 | A1510 | Painting | 09 91 23
A1530 | Install ceiling grid | 8 | A1520 | Ceilings | 09 51 00
A1540 | Install lights, diffusers and heads in grid | 8 | A1530, A1450 | Electrical | 26 51 00
A1550 | Install ceiling tile | 6 | A1540 | Ceilings | 09 51 13
A1560 | Ceramic tile in restrooms | 10 | A1510 | Tile | 09 30 00
A1570 | Install plumbing fixtures | 6 | A1560, A1520 | Plumbing | 22 40 00
A1580 | Install doors and hardware | 6 | A1520, A1194 | Doors | 08 71 00
A1590 | Install flooring | 10 | A1550 | Flooring | 09 65 00
A1595 | Final paint | 6 | A1590, A1580 | Painting | 09 91 23
# Building systems
A1600 | Install switchgear | 6 | A1130, A1370 | Electrical | 26 24 13
A1610 | Energize permanent power | 3 | A1600, A1220 | Electrical | 26 24 13
A1620 | Set rooftop units | 4 | A1150, A1335 | HVAC | 23 74 00
A1630 | HVAC start-up | 5 | A1620, A1610, A1540 | HVAC | 23 08 00
A1640 | Test and balance | 8 | A1630, A1550 | HVAC | 23 05 93
A1650 | Fire alarm and sprinkler test | 4 | A1610, A1550 | Fire protection | 21 08 00
A1660 | Elevator inspection | 2 | A1460, A1610 | Elevator | 14 20 00
# Site finishes and closeout
A1700 | Paving and curbs | 12 | A1220, A1360 | Sitework | 32 12 00
A1710 | Landscaping | 8 | A1700 | Landscape | 32 90 00
A1720 | Final building inspection | 5 | A1640, A1650, A1660, A1595, A1570, A1700 | General contractor |
A1730 | Punch list | 15 | A1595, A1640, A1570 | General contractor | 01 77 00
A1740 | Certificate of occupancy | finish | A1720 | General contractor |
A1750 | Substantial completion | finish | A1740, A1730, A1710 | General contractor | 01 77 00`;

  const floors = `
# Preconstruction
A1000 | Notice to proceed | start | | General contractor |
A1010 | Building permit | 30 | A1000 | General contractor |
# Procurement
A1100 | Submittals: windows | 15 | A1000 | Glazing | 08 50 00
A1110 | Fabricate and deliver windows | 60 | A1100 | Glazing | 08 50 00
A1120 | Submittals: elevator | 20 | A1000 | Elevator | 14 20 00
A1130 | Fabricate and deliver elevator | 100 | A1120 | Elevator | 14 20 00
A1140 | Submittals: switchgear | 15 | A1000 | Electrical | 26 24 13
A1150 | Fabricate and deliver switchgear | 150 | A1140 | Electrical | 26 24 13
A1160 | Submittals: doors and hardware | 15 | A1000 | Doors | 08 71 00
A1170 | Fabricate and deliver doors and hardware | 50 | A1160 | Doors | 08 71 00
A1180 | Submittals: casework | 15 | A1000 | Millwork | 12 35 00
A1190 | Fabricate and deliver casework | 60 | A1180 | Millwork | 12 35 00
# Foundations
A1200 | Mobilize and erosion control | 5 | A1010 | Sitework | 31 25 00
A1210 | Excavate foundations | 8 | A1200 | Sitework | 31 23 16
A1220 | Form, reinforce and pour footings | 10 | A1210 | Concrete | 03 30 00
A1230 | Foundation walls | 8 | A1220 | Concrete | 03 30 00
A1240 | Backfill foundations | 4 | A1230 | Sitework | 31 23 23
A1250 | Underground plumbing and electrical | 6 | A1240 | Plumbing | 22 13 16
A1260 | Underground inspection | 1 | A1250 | General contractor |
A1270 | Slab on grade | 5 | A1260 | Concrete | 03 30 00
A1280 | Cure slab on grade | 7:7day | A1270 | Concrete | 03 39 00
# Typical floor
A2000 | Frame walls and floor above | 8 | A1280 | Framing | 06 10 00
A2010 | Plumbing rough-in | 5 | A2000 | Plumbing | 22 10 00
A2020 | Sprinkler rough-in | 4 | A2010 | Fire protection | 21 13 13
A2030 | Duct rough-in | 5 | A2020 | HVAC | 23 31 00
A2040 | Electrical rough-in | 6 | A2030 | Electrical | 26 05 33
A2050 | Rough-in inspection | 1 | A2040 | General contractor |
A2060 | Install windows | 3 | A2000, A1110 | Glazing | 08 50 00
A2070 | Insulate and hang drywall | 6 | A2050, A2060, A1300 | Drywall | 09 29 00
A2080 | Tape and finish drywall | 6 | A2070 | Drywall | 09 29 00
A2090 | Prime and paint | 5 | A2080 | Painting | 09 91 23
A2100 | Install casework | 4 | A2090, A1190 | Millwork | 12 35 00
A2110 | Install plumbing fixtures | 3 | A2100 | Plumbing | 22 40 00
A2120 | Install lights and devices | 3 | A2110 | Electrical | 26 51 00
A2130 | Install doors and hardware | 3 | A2120, A1170 | Doors | 08 71 00
A2140 | Install flooring | 5 | A2130 | Flooring | 09 65 00
A2150 | Touch-up paint and clean | 3 | A2140 | Painting | 09 91 23
# Roof, exterior and systems
A1300 | Roofing | 8 | A2000 | Roofing | 07 50 00
A1310 | Exterior cladding | 25 | A2060 | Masonry | 04 20 00
A1320 | Install elevator | 25 | A1300, A1130 | Elevator | 14 20 00
A1330 | Elevator inspection | 2 | A1320, A1350 | Elevator | 14 20 00
A1340 | Install switchgear | 5 | A1280, A1150 | Electrical | 26 24 13
A1350 | Energize permanent power | 3 | A1340 | Electrical | 26 24 13
# Closeout
A1400 | HVAC start-up and balance | 8 | A2150, A1350 | HVAC | 23 05 93
A1410 | Fire alarm and sprinkler test | 4 | A2150, A1350 | Fire protection | 21 08 00
A1420 | Final building inspection | 3 | A1400, A1410, A1330, A1310 | General contractor |
A1430 | Punch list | 12 | A2150, A1310 | General contractor | 01 77 00
A1440 | Certificate of occupancy | finish | A1420 | General contractor |
A1450 | Substantial completion | finish | A1440, A1430 | General contractor | 01 77 00`;

  const house = `
# Start
A1000 | Permit in hand | start | | Builder |
A1010 | Order windows and exterior doors | 40 | A1000 | Builder | 08 50 00
A1020 | Order and fabricate kitchen casework | 45 | A1000 | Millwork | 12 35 00
# Foundation
A1100 | Clear site and stake out | 2 | A1000 | Sitework | 31 10 00
A1110 | Excavate foundation | 3 | A1100 | Sitework | 31 23 16
A1120 | Pour footings | 3 | A1110 | Concrete | 03 30 00
A1130 | Foundation walls | 6 | A1120 | Concrete | 03 30 00
A1140 | Waterproof and backfill | 4 | A1130 | Sitework | 07 10 00
A1150 | Under-slab plumbing | 3 | A1140 | Plumbing | 22 13 16
A1160 | Under-slab inspection | 1 | A1150 | Builder |
A1170 | Slab on grade | 3 | A1160 | Concrete | 03 30 00
A1180 | Cure slab on grade | 5:7day | A1170 | Concrete | 03 39 00
# Shell
A1200 | Frame walls, floors and roof | 18 | A1180 | Framing | 06 10 00
A1210 | Roofing | 4 | A1200 | Roofing | 07 31 00
A1220 | Install windows and exterior doors | 3 | A1200, A1010 | Framing | 08 50 00
A1230 | Weathertight | finish | A1210, A1220 | Builder |
A1240 | Siding and exterior trim | 12 | A1220 | Siding | 07 46 00
# Rough-in
A1300 | Plumbing rough-in | 5 | A1210 | Plumbing | 22 11 00
A1310 | HVAC rough-in | 5 | A1210 | HVAC | 23 31 00
A1320 | Electrical rough-in | 5 | A1300, A1310 | Electrical | 26 05 00
A1330 | Framing and rough-in inspection | 2 | A1320, A1230 | Builder |
# Finishes
A1400 | Insulation | 3 | A1330 | Insulation | 07 21 00
A1410 | Hang drywall | 4 | A1400 | Drywall | 09 29 00
A1420 | Tape and finish drywall | 7 | A1410 | Drywall | 09 29 00
A1430 | Interior trim and doors | 8 | A1420 | Carpentry | 06 20 00
A1440 | Interior paint | 7 | A1430 | Painting | 09 91 23
A1450 | Install kitchen casework | 4 | A1440, A1020 | Millwork | 12 35 00
A1460 | Countertops | 8 | A1450 | Millwork | 12 36 00
A1470 | Bathroom tile | 6 | A1420 | Tile | 09 30 00
A1480 | Plumbing fixtures | 3 | A1460, A1470 | Plumbing | 22 40 00
A1490 | Electrical devices and lights | 3 | A1440 | Electrical | 26 50 00
A1500 | HVAC trim and start-up | 2 | A1440, A1490 | HVAC | 23 08 00
A1510 | Finish flooring | 5 | A1450, A1440 | Flooring | 09 64 00
# Closeout
A1600 | Driveway and landscaping | 8 | A1240 | Sitework | 32 00 00
A1610 | Final building inspection | 2 | A1480, A1490, A1500, A1510 | Builder |
A1620 | Punch list | 5 | A1480, A1500, A1510 | Builder | 01 77 00
A1630 | Certificate of occupancy | finish | A1610 | Builder |
A1640 | Handover complete | finish | A1630, A1620, A1600 | Builder | 01 77 00`;

  const LIST = { fitout: { title: 'Office fit-out', text: fitout }, commercial: { title: 'Two-story commercial building', text: commercial }, floors: { title: 'Apartments, five floors', text: floors, repeat: ['Typical floor', ['Level 1', 'Level 2', 'Level 3', 'Level 4', 'Level 5']] }, house: { title: 'House', text: house } };

  function create(key, o = {}) {
    const t = LIST[key]; if (!t) throw new C.ScheduleError(`No template ${key}. There are: ${Object.keys(LIST).join(', ')}.`);
    const p = C.blank({ name: o.name || t.title, start: o.start, id: o.id, must_finish: o.must_finish }), links = [];
    for (const line of t.text.trim().split('\n')) {
      if (line[0] === '#') { p.wbs.push({ id: `W${p.wbs.length + 1}`, parent: '', name: line.slice(2) }); continue; }
      const [id, name, dur, preds, trade, csi] = line.split('|').map((x) => x.trim()), [days, calendar] = dur.split(':');
      p.activities.push({ id, name, type: dur === 'start' ? 'start_milestone' : dur === 'finish' ? 'finish_milestone' : 'task', duration: +days || 0, calendar: calendar || '', wbs: `W${p.wbs.length}`, trade, csi, percent: 0 }); links.push([id, preds]);
    }
    const ids = p.activities.map((a) => a.id); for (const [id, s] of links) for (const l of C.parsePreds(s, ids)) p.links.push({ ...l, to: id });
    const out = C.clean(p); if (t.repeat) { C.repeatByLocation(out, ...t.repeat); for (const w of out.wbs) w.name = w.name.replace(`${t.repeat[0]}, `, ''); out.history = []; } C.log(out, `Started from the ${t.title.toLowerCase()} template`, o.by); return out;
  }

  /** The example job: a fit-out part way through, running late, with a baseline to measure against. */
  function example() {
    const p = create('fitout', { name: 'Riverside Clinic fit-out', id: 'RC-104', start: '2026-03-02', must_finish: '2026-08-07' });
    // crews, rates and costs are made up, like everything else in this job
    for (const [name, kind, limit, rate] of [['Drywall crew', 'labor', 6, 78], ['Electricians', 'labor', 5, 96], ['Sheet metal crew', 'labor', 4, 92], ['Sprinkler fitters', 'labor', 2, 94], ['Plumbers', 'labor', 2, 95], ['Painters', 'labor', 4, 66], ['Ceiling crew', 'labor', 3, 74], ['Carpenters', 'labor', 4, 80], ['Laborers', 'labor', 4, 58], ['Superintendent', 'labor', 1, 110], ['Scissor lift', 'equipment', 2, 24]]) C.setResource(p, { name, kind, limit, rate }, 'example');
    for (const [id, resources, cost] of [['A1010', '', 6500], ['A1020', 'Laborers (3)', 2400], ['A1100', '', 1800], ['A1110', '', 84000], ['A1120', '', 1800], ['A1130', '', 128000], ['A1140', '', 1200], ['A1150', '', 38000], ['A1160', '', 2200], ['A1170', '', 56000], ['A1200', 'Laborers (4)', 9500], ['A1210', 'Drywall crew (2)', 0], ['A1300', 'Drywall crew (4)', 14500], ['A1310', 'Sheet metal crew (4), Scissor lift', 26000], ['A1320', 'Sprinkler fitters (2), Scissor lift', 12500], ['A1330', 'Electricians (4), Scissor lift', 18500], ['A1340', 'Plumbers (2)', 9800], ['A1350', 'Electricians (3)', 11200], ['A1360', 'Superintendent', 600], ['A1370', 'Superintendent', 600], ['A1400', 'Drywall crew (3)', 5200], ['A1410', 'Drywall crew (6)', 13800], ['A1420', 'Drywall crew (3)', 3600], ['A1430', 'Painters (3)', 2900], ['A1440', 'Ceiling crew (3), Scissor lift', 8800], ['A1450', 'Electricians (3), Scissor lift', 31000], ['A1460', 'Ceiling crew (3)', 9400], ['A1470', 'Carpenters (3)', 1500], ['A1480', 'Laborers (3)', 27500], ['A1490', 'Carpenters (3)', 900], ['A1500', 'Painters (4)', 3100], ['A1600', 'Electricians (3)', 2200], ['A1610', 'Electricians (2)', 1500], ['A1620', 'Sheet metal crew (3)', 7800], ['A1630', 'Sheet metal crew (2)', 0], ['A1640', 'Sheet metal crew (2)', 4200], ['A1650', 'Sprinkler fitters (2)', 1600], ['A1700', 'Superintendent', 0], ['A1710', 'Laborers (2), Superintendent', 3000]]) C.updateActivity(p, id, { ...(resources ? { resources } : {}), ...(cost ? { cost } : {}) }, 'example');
    const paid = (l) => { for (const [id, actual_cost] of l) C.updateActivity(p, id, { actual_cost }, 'example'); };
    p.history = []; C.setBaseline(p, 'Contract baseline', 'example'); p.baseline_info.date = '2026-03-02';
    // the April update, so there is a history to follow
    C.setDataDate(p, '2026-04-06', 'example'); const on = (id, s, o) => C.setProgress(p, id, { actual_start: `2026-${s}`, ...o }, 'example'); for (const [id, s, f] of [['A1000', '03-02', '03-02'], ['A1010', '03-02', '04-01'], ['A1020', '04-02', '04-03'], ['A1100', '03-02', '03-13'], ['A1120', '03-02', '03-13'], ['A1140', '03-02', '03-18'], ['A1160', '03-02', '03-20']]) on(id, s, { actual_finish: `2026-${f}` }); for (const [id, s, n] of [['A1110', '03-16', 45], ['A1130', '03-16', 40], ['A1150', '03-19', 33], ['A1170', '03-23', 25]]) on(id, s, { remaining: n });
    paid([['A1010', 6500], ['A1020', 5400], ['A1100', 1800], ['A1120', 1800], ['A1140', 1450], ['A1160', 2200], ['A1110', 21000], ['A1130', 32000], ['A1150', 9500], ['A1170', 14000]]);
    C.setDataDate(p, '2026-05-04', 'example'); p.updates[0].name = 'Contract baseline'; p.updates[1].name = 'April update';
    const done = [['A1000', '03-02', '03-02'], ['A1010', '03-02', '04-01'], ['A1020', '04-02', '04-03'], ['A1100', '03-02', '03-13'], ['A1120', '03-02', '03-13'], ['A1140', '03-02', '03-18'], ['A1160', '03-02', '03-20'], ['A1200', '04-06', '04-16'], ['A1210', '04-17', '04-20']];
    for (const [id, s, f] of done) C.setProgress(p, id, { actual_start: `2026-${s}`, actual_finish: `2026-${f}` }, 'example');
    for (const [id, s, rem] of [['A1110', '03-16', 32], ['A1130', '03-16', 20], ['A1150', '03-19', 16], ['A1170', '03-23', 5], ['A1300', '04-21', 3], ['A1310', '04-21', 5], ['A1320', '04-28', 6]]) C.setProgress(p, id, { actual_start: `2026-${s}`, remaining: rem }, 'example');
    paid([['A1110', 42000], ['A1130', 83000], ['A1150', 24500], ['A1170', 49000], ['A1200', 27800], ['A1210', 2700], ['A1300', 31500], ['A1310', 30200], ['A1320', 8600]]);
    const said = (id, done, reason) => { const a = C.get(p, id); return { id, name: a.name, trade: a.trade, done, reason: reason || '' }; };
    p.weekly = [{ week: '2026-04-20', items: [said('A1210', true), said('A1300', true), said('A1310', true)] }, { week: '2026-04-27', items: [said('A1300', false, 'Labor'), said('A1310', false, 'Materials'), said('A1320', true), said('A1170', true)] }];
    C.addRoadblock(p, { activity: 'A1350', what: 'Panel schedule RFI not answered', owner: 'Engineer', needed_by: '2026-05-06' }, 'example'); C.addRoadblock(p, { activity: 'A1360', what: 'Inspection not booked', owner: 'Superintendent' }, 'example');
    return p;
  }
  return { LIST, create, example };
});
