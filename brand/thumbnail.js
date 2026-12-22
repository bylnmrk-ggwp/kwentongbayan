// Makes a reel thumbnail from one of its frames.
//   node thumbnail.js <frame.jpg> "<title words>" <out.jpg> [logo=0] [kulay=puti] [font=makapal] [puwesto=gitna]
//   node thumbnail.js <frame.jpg> "<title words>" --measure [...]     prints where the title landed, as JSON
// The look (thumbnail.html lists the choices) is the owner's, from the Settings page; a choice left out is the default.
// Needs Playwright (NODE_PATH=<kit>/node_modules) and Chrome (CHROME=<chrome.exe>, else Playwright's own browser).
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const [frame, text, out, ...look] = process.argv.slice(2);
const LOOK = /^(logo|kulay|font|puwesto)=([a-z0-9]{1,20})$/;
if (!frame || !text || !out || look.some(a => !LOOK.test(a))) {
  console.error('usage: node thumbnail.js <frame.jpg> "<title words>" <out.jpg | --measure> [logo=0] [kulay=…] [font=…] [puwesto=…]');
  process.exit(2);
}
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';

(async () => {
  const browser = await chromium.launch({ ...(fs.existsSync(CHROME) ? { executablePath: CHROME } : {}),
                                          args: ['--allow-file-access-from-files'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
    const q = new URLSearchParams([['frame', pathToFileURL(path.resolve(frame)).href], ['text', text],
                                   ...look.map(a => a.match(LOOK).slice(1, 3))]);
    await page.goto(`${pathToFileURL(path.join(__dirname, 'thumbnail.html')).href}?${q}`);
    await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 30000 });
    const error = await page.evaluate(() => window.__error);
    if (error) throw new Error(error);
    // a 16:9 frame lays the page out 1920x1080 (thumbnail.html): the picture is the whole page
    if (await page.evaluate(() => 'pahiga' in document.documentElement.dataset)) await page.setViewportSize({ width: 1920, height: 1080 });
    if (out === '--measure') console.log(JSON.stringify(await page.evaluate(() => window.__measure)));
    else await page.screenshot({ path: out, type: 'jpeg', quality: 90 });
  } finally {
    await browser.close();
  }
})().catch(e => { console.error(`thumbnail: ${e.message}`); process.exit(1); });
