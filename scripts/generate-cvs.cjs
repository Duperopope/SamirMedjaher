// Run from the repository with Playwright available: node scripts/generate-cvs.cjs
const { chromium } = require('playwright');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const { copyFileSync } = require('node:fs');
(async () => {
  const root = resolve(__dirname, '..');
  const browser = await chromium.launch();
  try {
    for (const [query, filename] of [
      ['lang=fr', 'CV-Samir-Medjaher-FR.pdf'],
      ['lang=en', 'CV-Samir-Medjaher-EN.pdf'],
      ['profile=transport', 'CV-Samir-Medjaher-Transport-2026-corrige.pdf'],
      ['profile=support', 'CV-Samir-Medjaher-Support-IT-2026-corrige.pdf']
    ]) {
      const page = await browser.newPage();
      await page.goto(pathToFileURL(resolve(root, 'cv-print.html')).href + '?' + query);
      await page.evaluate(() => document.fonts.ready);
      await page.emulateMedia({ media: 'print' });
      const fits = await page.locator('.sheet').evaluate(el => {
        const bottom = el.getBoundingClientRect().bottom - parseFloat(getComputedStyle(el).paddingBottom);
        return el.scrollHeight <= el.clientHeight + 1 && el.querySelector('.footer').getBoundingClientRect().bottom <= bottom + 1;
      });
      if (!fits) throw new Error('CV exceeds A4 page: ' + filename);
      await page.pdf({ path: resolve(root, filename), format: 'A4', printBackground: true, preferCSSPageSize: true, tagged: true });
      await page.close();
      console.log(filename);
    }
    copyFileSync(resolve(root, 'CV-Samir-Medjaher-Transport-2026-corrige.pdf'), resolve(root, 'CV-Samir-Medjaher-Transport-FR.pdf'));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
