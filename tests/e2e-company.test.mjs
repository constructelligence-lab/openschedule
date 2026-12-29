/* The company's logo and watermark on exported files, and the builder, in headless Chrome. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { page, shot, upload, got, errors, saved } from './browser.mjs';
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="100"><circle cx="50" cy="50" r="36" fill="#146e5a"/><rect x="110" y="30" width="150" height="40" fill="#146e5a"/></svg>';
const pdf = async (n) => { const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download PDF' }).click()]), b = fs.readFileSync(await d.path()); if (process.env.SHOTS) fs.writeFileSync(`${process.env.SHOTS}/${n}.pdf`, b); assert.equal(b.subarray(0, 5).toString(), '%PDF-'); return b.toString('latin1'); };
const openPdf = async () => { await page.click('#btn-export'); await page.click('[data-export=pdf]'); };

test('build a schedule from size and type', async () => { await page.getByRole('button', { name: 'Build from size and type' }).click(); await shot('20-build'); await page.locator('#dlg').getByLabel('Country').selectOption('IE'); await page.locator('#dlg').getByRole('button', { name: 'Build schedule' }).click(); await page.waitForSelector('.grow'); const p = await saved(); assert.equal(p.project.country, 'IE'); assert.ok(p.activities.length > 60); });
test('a PDF without company details has no picture', async () => { await openPdf(); await shot('21-pdf'); assert.doesNotMatch(await pdf('none'), /DeviceRGB\/BitsPerComponent 8/); });
test('logo, details and watermark reach the PDF and Excel, and are remembered', async () => {
  await openPdf(); await page.getByRole('button', { name: 'Add your logo' }).click(); await page.setInputFiles('#dlg input[type=file]', { name: 'logo.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(SVG) }); await page.waitForSelector('.sheet img');
  await page.getByLabel('Company name').fill('Example Builders'); await page.getByLabel('Contact line').fill('office@example.com'); await page.getByLabel('Company color').fill('#146e5a'); await shot('22-company'); await page.locator('#dlg').getByRole('button', { name: 'Save' }).click();
  await page.locator('#dlg select').nth(2).selectOption('Draft'); await shot('23-pdf-brand'); assert.match(await pdf('draft'), /DeviceRGB\/BitsPerComponent 8/); await page.reload(); await openPdf(); assert.equal(await page.locator('#dlg select').nth(2).inputValue(), 'Draft'); await page.locator('#dlg select').nth(2).selectOption('logo'); await pdf('logo');
  const x = (await got('xlsx')).bytes; if (process.env.SHOTS) fs.writeFileSync(`${process.env.SHOTS}/brand.xlsx`, x); assert.ok(x.includes('xl/media/image')); assert.ok(!JSON.stringify(await saved()).includes('Example Builders'));
});
test('a file that is not a picture is refused in words', async () => { await page.click('#btn-more'); await page.click('#m-company'); await page.setInputFiles('#dlg input[type=file]', { name: 'x.png', mimeType: 'image/png', buffer: Buffer.from('nope') }); await page.waitForFunction(() => /could not be read/.test(document.querySelector('#dlg .error').textContent)); await page.getByRole('button', { name: 'Remove logo' }).click(); assert.equal(await page.locator('.sheet img').count(), 0); await page.locator('#dlg').getByRole('button', { name: 'Cancel' }).click(); });
test('install: the browser prompt when there is one, otherwise how to do it', async () => {
  await page.click('#btn-more'); await page.click('#m-install'); await page.waitForFunction(() => /Add to Dock/.test(document.querySelector('#dlg').textContent)); assert.doesNotMatch(await page.locator('#dlg').textContent(), /null|undefined/); await shot('24-install'); await page.keyboard.press('Escape');
  await page.evaluate(() => { const e = new Event('beforeinstallprompt', { cancelable: true }); e.prompt = () => { window.asked = true; }; dispatchEvent(e); }); await page.click('#btn-more'); await page.click('#m-install'); assert.equal(await page.evaluate(() => window.asked && !document.querySelector('#dlg').open), true);
});
test('Japanese: letters the PDF fonts lack are drawn', async () => { await page.evaluate(() => localStorage.setItem('openschedule:lang', 'ja')); await page.reload(); await page.click('#btn-export'); await page.click('[data-export=pdf]'); await page.locator('#dlg select').nth(2).selectOption('For review'); const [d] = await Promise.all([page.waitForEvent('download'), page.locator('#dlg .primary').click()]), b = fs.readFileSync(await d.path()); if (process.env.SHOTS) fs.writeFileSync(`${process.env.SHOTS}/ja.pdf`, b); assert.match(b.toString('latin1'), /ImageMask true/); });
test('no errors in the console', () => assert.deepEqual(errors.filter((e) => !/favicon/.test(e)), []));
