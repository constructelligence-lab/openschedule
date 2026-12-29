#!/usr/bin/env node
/* Compare this engine with the dates already in a Primavera or MS Project file: npm run check:p6 -- file.xer [more files] */
const fs = require('fs'), path = require('path'), F = require('../src/formats.js');
(async () => {
  for (const f of process.argv.slice(2)) {
    try {
      const o = await F.open(new Uint8Array(fs.readFileSync(f)), f), g = F.agreement(o.project, o.source);
      console.log(`${path.basename(f)}: ${o.project.activities.length} activities. ${g ? `Dates ${g.dates} of ${g.of} the same, float ${g.floats} of ${g.floatOf}.` : 'The file has no calculated dates to compare with.'}`);
      for (const n of o.notes) console.log('  note:', n); for (const d of (g ? g.diff : []).slice(0, 25)) console.log(`  ${d.id}: here ${d.ours}, file ${d.theirs}${d.later ? ' (later than its logic requires: levelled or held by hand?)' : ''}`);
    } catch (e) { console.log(`${path.basename(f)}: ${e.message}`); process.exitCode = 1; }
  }
})();
