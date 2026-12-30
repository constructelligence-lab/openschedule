/* Shared by the browser tests: starts the app and headless Chrome. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
process.env.PORT = String({ analysis: 5187, company: 5188, share: 5189, views: 5190, work: 5191, ai: 5192, report: 5193, jobs: 5194, mpp: 5195 }[(/^e2e-(\w+)\.test/.exec(path.basename(process.argv[1])) || [])[1]] || 5186); // each file runs its own server, so they can run at once. The file name decides: the folder can be called anything
const require = createRequire(import.meta.url), { chromium } = require('playwright-core'), server = require('../scripts/serve.js'), F = require('../src/formats.js'), T = require('../src/templates.js'), C = require('../src/core.js');
export { F, T, C };
const SHOTS = process.env.SHOTS; export const errors = []; let browser, base; export let page;
test.before(async () => {
  await new Promise((r) => (server.listening ? r() : server.once('listening', r))); base = `http://localhost:${server.address().port}/`;
  browser = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--disable-features=IsolateSandboxedIframes'] }); // some Chrome versions quit on a sandboxed frame when driven by a test
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 860 }, acceptDownloads: true, colorScheme: process.env.DARK ? 'dark' : 'light' }); await ctx.grantPermissions(['clipboard-read', 'clipboard-write']); page = await ctx.newPage(); page.setDefaultTimeout(6000); page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); }); await page.goto(base);
});
test.after(async () => { await browser?.close(); server.close(); });
export const shot = async (n) => { assert.doesNotMatch(await page.evaluate(() => document.body.innerText), /null(?![a-z])|\bundefined\b|\bNaN\b/, `${n}: a missing value was written out`); if (SHOTS) { await page.waitForTimeout(250); await page.screenshot({ path: path.join(SHOTS, n + '.png') }); } }, tabTo = (n) => page.getByRole('tab', { name: n }).click(), saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('openschedule:current'))), toast = () => page.locator('#toast').innerText();
export const upload = (sel, name, bytes) => page.setInputFiles(sel, { name, mimeType: 'application/octet-stream', buffer: Buffer.from(bytes) });
export const got = async (k) => { await page.click('#btn-export'); const [d] = await Promise.all([page.waitForEvent('download'), page.click(`[data-export=${k}]`)]); return { name: d.suggestedFilename(), bytes: fs.readFileSync(await d.path()) }; };
