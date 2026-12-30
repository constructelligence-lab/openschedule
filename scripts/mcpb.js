/* Makes openschedule.mcpb, the extension Claude Desktop installs with a double click: the MCP server and what it needs, with a folder picker.
 * node scripts/mcpb.js [out]. The file list is package.json's own, so the npm package and the extension never differ. */
'use strict';
const fs = require('fs'), path = require('path'), { zip } = require('../src/xlsx.js'), pkg = require('../package.json'), { TOOLS } = require('../mcp/server.js'), root = path.join(__dirname, '..');
const manifest = {
  manifest_version: '0.3', name: 'openschedule', display_name: 'OpenSchedule', version: pkg.version, description: 'Build, update and check construction schedules with Claude.',
  long_description: 'Works on schedule files in a folder you choose, and nowhere else. Critical path on real calendars, Primavera P6 and Microsoft Project files, health checks, look-aheads and delay analysis. It makes no network calls unless you enter a Procore or Autodesk sign-in below, and then only to that service. Tools that write files are marked as such, and every change is recorded in the schedule\'s history.',
  author: { name: 'Constructelligence', url: 'https://constructelligence.co' }, repository: { type: 'git', url: 'https://github.com/constructelligence-lab/openschedule.git' }, homepage: pkg.homepage, support: 'https://github.com/constructelligence-lab/openschedule/issues', icon: 'icon.png', license: pkg.license, keywords: ['construction', 'schedule', 'critical path', 'primavera'],
  server: { type: 'node', entry_point: 'mcp/server.js', mcp_config: { command: 'node', args: ['${__dirname}/mcp/server.js'], env: { SCHEDULE_DIR: '${user_config.folder}', PROCORE_CLIENT_ID: '${user_config.procore_id}', PROCORE_CLIENT_SECRET: '${user_config.procore_secret}', PROCORE_COMPANY_ID: '${user_config.procore_company}', APS_CLIENT_ID: '${user_config.aps_id}', APS_CLIENT_SECRET: '${user_config.aps_secret}' } } },
  tools: TOOLS.map((t) => ({ name: t.name, description: t.title })),
  user_config: { folder: { type: 'directory', title: 'Schedules folder', description: 'The one folder OpenSchedule may read and write.', required: true, default: '${HOME}/Documents' },
    procore_id: { type: 'string', title: 'Procore client ID', description: 'Optional. Only for sending schedules to Procore, with an app your company set up.', required: false }, procore_secret: { type: 'string', title: 'Procore client secret', description: 'Optional. Goes with the Procore client ID.', required: false, sensitive: true }, procore_company: { type: 'string', title: 'Procore company ID', description: 'Optional. The number of your company in Procore.', required: false },
    aps_id: { type: 'string', title: 'Autodesk client ID', description: 'Optional. Only for sending schedules to Autodesk Build.', required: false }, aps_secret: { type: 'string', title: 'Autodesk client secret', description: 'Optional. Goes with the Autodesk client ID.', required: false, sensitive: true } },
  compatibility: { platforms: ['darwin', 'win32', 'linux'], runtimes: { node: pkg.engines.node } },
};
const walk = (f) => { const full = path.join(root, f); return fs.statSync(full).isDirectory() ? fs.readdirSync(full).sort().flatMap((x) => walk(`${f}/${x}`)) : [f]; };
/** The bundle as bytes. */
function bundle() { return zip([['manifest.json', JSON.stringify(manifest, null, 2)], ['icon.png', new Uint8Array(fs.readFileSync(path.join(root, 'assets/icon-512.png')))], ...['package.json', ...pkg.files].flatMap(walk).map((name) => [name, new Uint8Array(fs.readFileSync(path.join(root, name)))])]); }
if (require.main === module) { const out = process.argv[2] || 'openschedule.mcpb', b = bundle(); fs.writeFileSync(out, b); console.log(`${out}: ${Math.round(b.length / 1024)} KB`); }
module.exports = { manifest, bundle };
