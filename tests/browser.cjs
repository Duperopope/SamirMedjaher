// Run against a static preview or the published site. No external traffic or real form submissions.
const assert = require('node:assert/strict');
const browserType = require('playwright')[process.env.ENGINE || 'chromium'];
const base = new URL(process.argv[2] || 'http://127.0.0.1:8734/');
if (!base.pathname.endsWith('/')) base.pathname += '/';
const failures = [];
let passed = 0;
let browser;
const verifiedPdfs = new Set();
async function verifyPdf(page, file) {
  if (verifiedPdfs.has(file)) return;
  const url = new URL(file, base);
  assert.equal(url.origin, base.origin);
  assert.ok(url.pathname.startsWith(base.pathname));
  const response = await page.request.get(url.href, { maxRedirects: 0, timeout: 15000 });
  assert.equal(response.status(), 200, `PDF request failed: ${file}`);
  assert.equal((await response.body()).subarray(0, 5).toString(), '%PDF-', `Invalid PDF: ${file}`);
  verifiedPdfs.add(file);
}

async function run(name, options, task) {
  if (process.env.TEST_FILTER && !name.includes(process.env.TEST_FILTER)) return;
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block', ...options });
  const errors = [], failedAssets = [], submissions = [];
  let formResponse = null;
  await context.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (!['GET', 'HEAD'].includes(request.method())) {
      submissions.push(request.url());
      if (formResponse && url.pathname.endsWith('/career-intake')) {
        if (formResponse === 'offline') return route.abort('internetdisconnected');
        return route.fulfill({ status: formResponse, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': base.origin }, body: JSON.stringify(formResponse < 400 ? { ok: true } : { error: 'test_service_unavailable' }) });
      }
      return route.abort('blockedbyclient');
    }
    if (url.origin === base.origin && url.pathname.startsWith(base.pathname)) return route.continue();
    return route.abort('blockedbyclient');
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    const url = new URL(response.url());
    if (url.origin === base.origin && response.status() >= 400) failedAssets.push(`${response.status()} ${url.pathname}`);
  });
  try {
    await task(page, { setFormResponse: value => { formResponse = value; }, submissions });
    assert.deepEqual(errors, [], 'Uncaught JavaScript errors');
    assert.deepEqual(failedAssets, [], 'Failed same-origin requests');
    passed++;
    console.log(`PASS ${name}`);
  } catch (error) {
    failures.push({ name, error: error.message, errors, failedAssets });
    console.error(`FAIL ${name}: ${error.message}`);
  } finally { await context.close(); }
}
async function visit(page, route) {
  const response = await page.goto(new URL(route, base).href, { waitUntil: 'domcontentloaded', timeout: 20000 });
  assert.equal(response.status(), 200, 'Page must return HTTP 200');
  await page.waitForLoadState('load', {timeout: 20000});
}
async function layout(page) {
  const dimensions = await page.evaluate(() => ({ width: innerWidth, actual: document.documentElement.scrollWidth }));
  assert.ok(dimensions.actual <= dimensions.width + 2, `Horizontal overflow ${dimensions.actual}px at ${dimensions.width}px`);
  // Lazy horizontal galleries can keep offscreen thumbnails unloaded.
  const readImages = () => page.locator('img').evaluateAll(nodes => nodes.filter(image => {
    if (!image.getAttribute('src') || new URL(image.src).origin !== location.origin) return false;
    const rect = image.getBoundingClientRect();
    if (rect.height < 1 || rect.width < 1) return false;
    return image.loading !== 'lazy' || (rect.top < innerHeight && rect.bottom > 0 && rect.left < innerWidth && rect.right > 0);
  }).map(image => ({ source: image.getAttribute('src'), loaded: image.complete && image.naturalWidth > 0 })));
  const deadline = Date.now() + 5000;
  let images = await readImages();
  while (images.some(image => !image.loaded) && Date.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, 100));
    images = await readImages();
  }
  assert.deepEqual(images.filter(image => !image.loaded), [], 'Broken local images');
}
async function home(page, lang) {
  await visit(page, lang === 'fr' ? 'index.html' : 'en.html');
  assert.equal(await page.locator('html').getAttribute('lang'), lang);
  assert.match(await page.locator('h1').innerText(), /Samir\s+Medjaher/);
  const pdf = `CV-Samir-Medjaher-${lang.toUpperCase()}.pdf`;
  assert.ok(await page.locator(`a[download][href="${pdf}"]`).count(), 'Download link missing');
  await verifyPdf(page, pdf);
  assert.ok(await page.locator(`a[href="contact.html${lang === 'en' ? '?lang=en' : ''}"]`).count(), 'Contact link missing');
  for (const id of ['portfolio', 'parcours', 'competences']) {
    assert.ok((await page.locator(`#${id}`).innerText()).trim().length > 30, `${id} must contain readable content`);
  }
  assert.ok(await page.locator('a[href^="interactif.html"]').count(), 'Interactive mode link missing');
  await layout(page);
  await page.locator('#portfolio').scrollIntoViewIfNeeded();
  await layout(page);
}
(async () => {
  browser = await browserType.launch();
  try {
    for (const width of [390, 1440]) {
      for (const lang of ['fr', 'en']) {
        await run(`home ${lang} ${width}px`, { viewport: { width, height: 900 } }, page => home(page, lang));
        await run(`home without JavaScript ${lang} ${width}px`, { viewport: { width, height: 900 }, javaScriptEnabled: false }, page => home(page, lang));
      }
      for (const [file, pdf] of [['support-it.html', 'CV-Samir-Medjaher-Support-IT-2026-corrige.pdf'], ['transport.html', 'CV-Samir-Medjaher-Transport-2026-corrige.pdf']]) {
        await run(`${file} ${width}px`, { viewport: { width, height: 900 } }, async page => {
          await visit(page, file);
          assert.ok(await page.locator(`a[download][href="${pdf}"]`).count(), 'Targeted CV download missing');
          await verifyPdf(page, pdf);
          await layout(page);
        });
      }
      await run(`contact layout ${width}px`, { viewport: { width, height: 900 } }, async page => { await visit(page, 'contact.html'); await layout(page); });
    }
    for (const file of ['applications.html','apps.html']) for (const width of [320,1440]) {
      await run('app discovery ' + file + ' ' + width, { viewport:{width,height:900}, javaScriptEnabled:false }, async page => {
        await visit(page,file);
        assert.equal(await page.locator('.app-item').count(),3);
        for (const [id,url] of [['caproute','https://duperopope.github.io/caproute/'],['lignepilote','https://duperopope.github.io/caproute/tcl/'],['colispret','https://duperopope.github.io/colispret/']]) {
          assert.equal(await page.locator('#'+id+' .app-actions .button').getAttribute('href'),url);
        }
        await page.locator('.apps-heading>a').click();
        assert.equal(new URL(page.url()).hash,'#install');
        await layout(page);
      });
    }
    for (const lang of ['fr','en']) {
      const file = lang === 'fr' ? 'projets.html' : 'projects.html';
      await run('portfolio keyboard ' + lang, { viewport:{width:320,height:810} }, async (page, test) => {
        await visit(page, file + '#concat');
        await page.waitForFunction(() => Math.abs(document.querySelector('#concat').getBoundingClientRect().top) < 70);
        assert.equal(await page.locator('html').getAttribute('lang'), lang);
        const total = await page.locator('.entry').count();
        assert.ok(total >= 9);
        for (const category of ['web','lab','outils','all']) {
          const tab = page.locator('[data-filter="' + category + '"]');
          await tab.focus();
          await page.keyboard.press('Enter');
          assert.equal(await tab.getAttribute('aria-pressed'),'true');
          const expected = category === 'all' ? total : await page.locator('[data-category="' + category + '"]').count();
          assert.ok(expected > 0);
          assert.equal(await page.locator('.entry:visible').count(), expected);
          assert.equal(parseInt(await page.locator('#count').innerText(),10), expected);
          await layout(page);
        }
        assert.equal(test.submissions.length,0);
      });
      await run('portfolio without scripts ' + lang, { javaScriptEnabled:false }, async page => {
        await visit(page, file);
        assert.ok(await page.locator('.filters').isHidden());
        assert.ok(await page.locator('.entry:visible').count() >= 9);
        await layout(page);
      });
      await run('privacy and contact ' + lang, {}, async (page,test) => {
        await visit(page, 'contact.html' + (lang === 'en' ? '?lang=en' : ''));
        await page.locator('#privacy').click();
        await page.locator('.notice').waitFor();
        assert.equal(await page.locator('html').getAttribute('lang'), lang);
        await layout(page);
        assert.equal(test.submissions.length,0);
      });
    }
    if (!process.env.ENGINE || process.env.ENGINE === 'chromium') {
      for (const file of ['index.html','en.html','contact.html','contact.html?lang=en','projets.html','projects.html','privacy.html','privacy-en.html','applications.html','apps.html','support-it.html','transport.html','cv-print.html','interactif.html']) {
        await run('automated accessibility ' + file, {}, async page => {
          await visit(page,file);
          await page.evaluate(() => document.fonts.ready);
          await page.addScriptTag({path: require.resolve('axe-core/axe.min.js')});
          const findings = await page.evaluate(async () => {
            const results = await axe.run(document, {runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}});
            return results.violations.map(v => [v.id,v.nodes.map(n => n.target)]);
          });
          assert.deepEqual(findings,[]);
        });
      }
    }
    for (const scenario of ['normal', 'bad-theme', 'null-game', 'bad-language', 'bad-particles', 'bad-hud', 'blocked', 'english']) {
      await run(`interactive ${scenario}`, {}, async page => {
        await page.addInitScript(s => {
          localStorage.setItem('test-unrelated-app', 'preserve');
          localStorage.setItem('portfolio-analytics-consent-v1', 'no');
          const entries = {
            'bad-theme': { 'cv-theme': 'oops' }, 'null-game': { gameStats: 'null' },
            'bad-language': { preferredLanguage: 'de' }, 'bad-particles': { 'particle-settings': 'null' },
            'bad-hud': { 'hud-positions': 'null', 'hud-settings': '[42]' }, english: { preferredLanguage: 'en' }
          };
          for (const [key, value] of Object.entries(entries[s] || {})) localStorage.setItem(key, value);
          if (s === 'blocked') Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Denied by browser test', 'SecurityError'); } });
        }, scenario);
        await visit(page, 'interactif.html');
        await page.waitForFunction(() => document.querySelector('#experienceContent')?.textContent.trim().length > 100);
        assert.ok((await page.locator('#developmentSkills').innerText()).trim().length > 20, 'Skills did not render');
        assert.equal(await page.locator('html').getAttribute('lang'), scenario === 'english' ? 'en' : 'fr');
        if (scenario !== 'blocked') assert.equal(await page.evaluate(() => localStorage.getItem('test-unrelated-app')), 'preserve');
        assert.deepEqual(await page.locator('.contact-item').evaluateAll(nodes => nodes.filter(node => node.tagName !== 'A' || node.tabIndex < 0).map(node => node.textContent)), [], 'Contact actions must be keyboard-accessible links');
        await layout(page);
        if (scenario === 'normal') {
          await page.locator('[data-lang-key="en"]').click();
          assert.equal(await page.locator('html').getAttribute('lang'), 'en');
          assert.match(await page.locator('#downloadLink').getAttribute('href'), /-EN\.pdf$/);
          await page.locator('#portfolioSection').scrollIntoViewIfNeeded();
          const title = await page.locator('#cfTitle').innerText();
          await page.locator('.cf-next').click();
          await page.waitForFunction(previous => document.querySelector('#cfTitle').textContent.trim() !== previous.trim(), title);
        }
      });
    }
    await run('interactive navigation and resize', {}, async page => {
      await visit(page, 'interactif.html?lang=en#portfolioSection');
      assert.equal(await page.locator('html').getAttribute('lang'), 'en');
      await page.waitForFunction(() => window.scrollY > 0 && document.querySelector('#portfolioSection').getBoundingClientRect().top < 120);
      const stage = page.locator('#cfStage');
      const heading = page.locator('#cfTitle');
      const first = await heading.textContent();
      await stage.focus();
      await page.keyboard.press('ArrowRight');
      await page.waitForFunction(text => document.querySelector('#cfTitle').textContent !== text, first);
      await page.setViewportSize({ width: 1200, height: 900 });
      await page.locator('.cf-prev').click();
      await page.waitForFunction(text => document.querySelector('#cfTitle').textContent === text, first);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.locator('.cf-next').click();
      await page.waitForFunction(text => document.querySelector('#cfTitle').textContent !== text, first);
      await layout(page);
    });
    await run('all gallery items', {}, async page => {
      await visit(page, 'interactif.html#portfolioSection');
      const dots = page.locator('.cf-dot');
      const count = await dots.count();
      assert.ok(count >= 12);
      for (let i = 0; i < count; i++) {
        await dots.nth(i).click();
        await page.waitForFunction(index => {
          const image = document.querySelector('.cf-item.active img');
          return image && image.closest('.cf-item').dataset.i === String(index) &&
            image.complete && image.naturalWidth > 0;
        }, i);
        const destination = await page.locator('#cfCta').getAttribute('href');
        assert.equal(new URL(destination).protocol, 'https:');
      }
    });
    for (const lang of ['fr', 'en']) {
      await run('contact CapRoute ' + lang, {}, async (page, test) => {
        await visit(page, 'contact.html' + (lang === 'en' ? '?lang=en' : '') + '#caproute=25.5');
        assert.equal(await page.inputValue('#kind'), 'client');
        const text = await page.inputValue('#message');
        assert(text.includes('25') && text.includes('CapRoute'));
        assert(text.includes(lang === 'en' ? 'Profile and vehicle dimension configuration' : 'Configuration des profils et gabarits'));
        assert(text.includes(lang === 'en' ? 'Business tool integration' : 'Intégration des outils métier'));
        assert(!text.includes(lang === 'en' ? 'Driver training' : 'Formation conducteurs'));
        assert.equal(await page.evaluate(() => document.activeElement.id), 'display_name');
        await page.fill('#message', 'Mon brouillon personnel');
        await page.selectOption('#kind', 'partner');
        await page.evaluate(() => { location.hash = 'caproute=999999.15'; });
        await page.waitForTimeout(80);
        assert.equal(await page.inputValue('#message'), 'Mon brouillon personnel');
        assert.equal(await page.inputValue('#kind'), 'partner');
        assert.deepEqual(test.submissions, []);
        await layout(page);
      });
    }
    await run('contact CapRoute restored draft', {}, async (page, test) => {
      await page.addInitScript(() => {
        new MutationObserver(() => {
          const field = document.getElementById('message');
          if (field && field.value === '') field.value = 'Brouillon restauré';
        }).observe(document, { childList: true, subtree: true });
      });
      await visit(page, 'contact.html#caproute=25.5');
      assert.equal(await page.inputValue('#message'), 'Brouillon restauré');
      assert.equal(await page.inputValue('#kind'), 'recruiter');
      assert.deepEqual(test.submissions, []);
    });
    await run('contact CapRoute validation', {}, async (page, test) => {
      for (const hash of ['0.1', '1000000.1', '01.1', '1.0', '1.16', '1.01', '1.-1',
        '1.1&message=hello', '1.1%0A', '-1.1', '1e2.1', '1.1.1', '1%2E1', '1.1<script>']) {
        await page.goto('about:blank');
        await visit(page, 'contact.html#caproute=' + hash);
        assert.equal(await page.inputValue('#message'), '', hash);
        assert.equal(await page.inputValue('#kind'), 'recruiter', hash);
      }
      for (const hash of ['1.1', '999999.15']) {
        await page.goto('about:blank');
        await visit(page, 'contact.html#caproute=' + hash);
        assert.equal(await page.inputValue('#kind'), 'client');
        assert((await page.inputValue('#message')).includes(hash.split('.')[0]));
        assert.equal((await page.inputValue('#message')).split('• ').length - 1, hash.endsWith('.15') ? 4 : 1);
      }
      assert.deepEqual(test.submissions, []);
    });
    await run('contact without JavaScript', { javaScriptEnabled:false }, async page => {
      await visit(page, 'contact.html');
      assert.ok(await page.locator('form').isHidden());
      assert.ok(await page.locator('noscript').innerText());
    });
    await run('home with disabled storage', {}, async (page, test) => {
      await page.addInitScript(() => Object.defineProperty(window, 'localStorage', {
        get() { throw new DOMException('Denied by browser test', 'SecurityError'); }
      }));
      await home(page, 'fr');
      assert.equal(test.submissions.length, 0);
    });
    for (const response of [200, 201, 202, 429, 503, 'offline']) {
      await run(`contact simulated ${response}`, {}, async (page, test) => {
        test.setFormResponse(response);
        await visit(page, 'contact.html');
        await page.locator('#display_name').fill('Browser regression test');
        await page.locator('#email').fill('test@example.invalid');
        await page.locator('#message').fill('Synthetic browser check. This request is intercepted locally and is never sent.');
        await page.locator('#contact-form button[type="submit"]').click();
        await page.waitForFunction(() => !document.querySelector('#contact-form button[type="submit"]').disabled && document.querySelector('#form-status').textContent.trim());
        assert.equal(test.submissions.length, 1, 'Expected exactly one intercepted submission');
        assert.ok(await page.locator(`#form-status.${[200, 201].includes(response) ? 'ok' : 'err'}`).count(), 'Submission status incorrect');
        if (![200, 201].includes(response)) assert.ok((await page.locator('#message').inputValue()).length > 30, 'Failed submissions must preserve user input');
      });
    }
  } finally { await browser.close(); }
  console.log(JSON.stringify({ passed, failed: failures.length, verifiedPdfs: [...verifiedPdfs], failures }, null, 2));
  process.exitCode = failures.length ? 1 : 0;
})().catch(error => { console.error(error); process.exitCode = 1; });
