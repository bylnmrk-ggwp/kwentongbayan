// Saves the Kwentong Bayan brand images as PNGs next to this file.
//   NODE_PATH=<kit>/node_modules CHROME=<chrome.exe> node render.js [asset ...]
const { chromium } = require('playwright');
const path = require('path');
const { pathToFileURL } = require('url');

(async () => {
  const browser = await chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}),
                                          args: ['--allow-file-access-from-files'] });
  const page = await browser.newPage();
  const html = pathToFileURL(path.join(__dirname, 'brand.html')).href;
  await page.goto(html);
  const assets = await page.evaluate(() => ASSETS);
  for (const a of process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(assets)) {
    const { w, h, file } = assets[a];
    await page.setViewportSize({ width: w, height: h });
    await page.goto(`${html}?a=${a}`);
    const font = await page.evaluate(async () => (await document.fonts.load('700 40px Lora')).length > 0);
    if (!font) throw new Error('the Lora font did not load');
    await page.screenshot({ path: path.join(__dirname, file), omitBackground: a === 'logo' || a === 'icon' });
    console.log(`wrote ${file} (${w}x${h})`);
  }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
