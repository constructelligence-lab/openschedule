/* Makes assets/demo.gif, the README screenshots in docs/ and the PNG icons, from the running app and its made-up example job.
 * Needs Google Chrome, macOS (Quick Look draws the PDF page) and Python with Pillow: npm i --no-save playwright-core && node scripts/demo.mjs */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
process.env.PORT = '5196';
const require = createRequire(import.meta.url), { chromium } = require('playwright-core'), server = require('./serve.js'), root = path.join(import.meta.dirname, '..');
await new Promise((r) => (server.listening ? r() : server.once('listening', r)));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'osch-')), frames = [], browser = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
try {
  const icon = await browser.newPage(), svg = fs.readFileSync(path.join(root, 'assets/icon.svg'), 'utf8');
  for (const n of [180, 192, 512]) { await icon.setViewportSize({ width: n, height: n }); await icon.setContent(`<style>body{margin:0}svg{display:block;width:${n}px;height:${n}px}</style>${svg}`); await icon.screenshot({ path: path.join(root, `assets/icon-${n}.png`) }); }
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 720 }, deviceScaleFactor: 2, acceptDownloads: true, colorScheme: 'light', locale: 'en-US' }), page = await ctx.newPage(); page.setDefaultTimeout(8000);
  const snap = async (ms, doc) => { await page.waitForTimeout(250); const f = path.join(tmp, `${frames.length}.png`); await page.screenshot({ path: f }); frames.push([f, ms]); if (doc) fs.copyFileSync(f, path.join(root, `docs/${doc}.png`)); };
  const hush = () => page.evaluate(() => document.querySelector('#toast').classList.remove('on')), tab = (n) => page.getByRole('tab', { name: n }).click(), dlg = page.locator('#dlg');
  await page.goto('http://localhost:5196/'); await snap(1500);
  await page.getByRole('button', { name: 'See an example' }).click(); await page.waitForSelector('.grow'); await hush(); await snap(2400, 'schedule');
  await page.locator('.grow', { hasText: 'A1410' }).click(); await page.waitForSelector('.panel'); await snap(1500);
  await page.getByLabel('Duration (days)').fill('12'); await snap(900); await page.keyboard.press('Tab'); await snap(2600); await page.locator('#toast .link').click(); await hush();
  await page.locator('.panel').getByRole('button', { name: 'Close' }).click(); await page.getByLabel('Color by').selectOption('trade'); await snap(1600); await page.locator('.key button', { hasText: 'Electrical' }).click(); await snap(1900); await page.click('#btn-filter'); await snap(1700, 'filter'); await page.click('#btn-filter'); await page.locator('.look-bar .link').click();
  await page.fill('.find', 'Final paint'); await page.locator('.grow:not(.group) .c-id').first().click(); await page.getByRole('button', { name: 'What drives it' }).click(); await page.locator('.panel').getByRole('button', { name: 'Close' }).click(); await snap(2400, 'path'); await page.locator('.look-bar .link').click(); await page.getByLabel('Color by').selectOption('critical');
  await tab('Crews'); await snap(2300, 'crews'); await page.getByRole('button', { name: 'Level the work' }).click(); await dlg.getByRole('button', { name: 'Let the finish move' }).click(); await snap(2300, 'level'); await dlg.getByRole('button', { name: 'Cancel' }).click(); await tab('Cost'); await snap(2300, 'cost');
  await tab('Look-ahead'); await snap(1900, 'lookahead'); await page.getByRole('button', { name: 'Ask for updates' }).click(); await dlg.getByLabel('Whose work').selectOption({ label: 'Drywall' }); await dlg.getByLabel('To', { exact: true }).fill('Sam, drywall'); await dlg.getByLabel('From').fill('Site office'); await dlg.getByRole('button', { name: 'Make the link' }).click(); await page.waitForFunction(() => [...document.querySelectorAll('dialog input')].some((i) => /#f=/.test(i.value)));
  { const url = await page.evaluate(() => [...document.querySelectorAll('dialog input')].find((i) => /#f=/.test(i.value)).value), phone = await (await browser.newContext({ viewport: { width: 390, height: 700 }, deviceScaleFactor: 2, locale: 'en-US' })).newPage(); await phone.goto(url); await phone.locator('.job').first().waitFor(); await phone.locator('.job').first().getByRole('button', { name: 'Something is in the way' }).click(); await phone.locator('.job textarea').first().fill('Waiting for two door frames'); await phone.keyboard.press('Tab'); await phone.evaluate(() => scrollTo(0, 0)); const f = path.join(tmp, 'phone.png'); await phone.screenshot({ path: f }); fs.copyFileSync(f, path.join(root, 'docs/phone.png'));
    const desk = await ctx.newPage(); await desk.setContent(`<body style="margin:0;height:720px;background:#d9d9de;display:grid;place-items:center"><img style="height:670px" src="data:image/png;base64,${fs.readFileSync(f).toString('base64')}">`); await desk.waitForTimeout(200); const g = path.join(tmp, 'desk.png'); await desk.screenshot({ path: g }); frames.push([g, 2600]); await desk.close(); await phone.context().close(); } await dlg.getByRole('button', { name: 'Close' }).click();
  await tab('Health'); await snap(1900, 'health'); await tab('Progress'); await snap(1900, 'progress');
  await tab('Delays'); await page.getByLabel('What happened').fill('Asbestos above ceiling'); await page.getByLabel('Days lost').fill('10'); await page.getByLabel('Work it holds up (IDs)').fill('A1350'); await page.getByRole('button', { name: 'Test this delay' }).click(); await snap(2400, 'delay');
  await tab('Schedule'); if (await page.locator('.panel').count()) await page.locator('.panel').getByRole('button', { name: 'Close' }).click(); await page.click('#btn-more'); await page.click('#m-company');
  await page.setInputFiles('#dlg input[type=file]', { name: 'logo.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="560" height="120"><path fill="#146e5a" d="M0 110V50l45-40 45 40v60H60V70H30v40z"/><text x="112" y="82" font-family="Helvetica" font-weight="700" font-size="62" fill="#146e5a">Example Build</text></svg>') }); await page.waitForSelector('.sheet img');
  await dlg.getByLabel('Company name').fill('Example Build'); await dlg.getByLabel('Contact line').fill('office@example.com'); await dlg.getByLabel('Company color').fill('#146e5a'); await snap(2300, 'company'); await dlg.getByRole('button', { name: 'Save' }).click(); await hush();
  await page.click('#btn-export'); await page.click('[data-export=pdf]'); await dlg.locator('select').nth(2).selectOption('For review'); for (const n of [0, 2]) await dlg.locator('input[type=checkbox]').nth(n).uncheck(); await snap(1700);
  const [d] = await Promise.all([page.waitForEvent('download'), dlg.getByRole('button', { name: 'Download PDF' }).click()]), pdf = path.join(tmp, 'x.pdf'); await d.saveAs(pdf); execFileSync('qlmanage', ['-t', '-s', '1800', '-o', tmp, pdf], { stdio: 'ignore' }); fs.copyFileSync(pdf + '.png', path.join(root, 'docs/pdf.png'));
  const sheet = await ctx.newPage(); await sheet.setContent(`<body style="margin:0;height:720px;background:#d9d9de;display:grid;place-items:center"><img style="height:670px;background:#fff" src="data:image/png;base64,${fs.readFileSync(path.join(root, 'docs/pdf.png')).toString('base64')}">`); await sheet.waitForTimeout(200); const last = path.join(tmp, 'last.png'); await sheet.screenshot({ path: last }); frames.push([last, 3400]);
  await hush(); await page.click('#btn-more'); await page.click('#m-new'); await page.getByRole('button', { name: 'Build from size and type' }).click(); await page.waitForTimeout(200); await page.screenshot({ path: path.join(root, 'docs/build.png') });
  execFileSync('python3', ['-c', `
import json,sys,glob
from PIL import Image
fr=json.loads(sys.argv[1]); root=sys.argv[2]
im=[Image.open(f).convert('RGB').resize((1000,600),Image.LANCZOS) for f,_ in fr]
strip=Image.new('RGB',(1000,600*len(im)))
for i,x in enumerate(im): strip.paste(x,(0,600*i))
pal=strip.quantize(128,dither=Image.Dither.NONE)
q=[x.quantize(palette=pal,dither=Image.Dither.NONE) for x in im]
q[0].save(root+'/assets/demo.gif',save_all=True,append_images=q[1:],duration=[t for _,t in fr],loop=0,optimize=False)
for f in glob.glob(root+'/docs/*.png'):
  a=Image.open(f).convert('RGBA'); Image.alpha_composite(Image.new('RGBA',a.size,'white'),a).convert('RGB').quantize(256,dither=Image.Dither.NONE).save(f,optimize=True)
sheet=Image.new('RGB',(1000*4//2,300*4))
for i,x in enumerate(im): sheet.paste(x.resize((500,300)),(500*(i%4),300*(i//4)))
sheet.save(sys.argv[3])`, JSON.stringify(frames), root, process.env.CONTACT || path.join(tmp, 'contact.png')], { stdio: 'inherit' });
} finally { await browser.close(); server.close(); }
