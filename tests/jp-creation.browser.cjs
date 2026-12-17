/** Offline Chromium/WebKit check for jp/index.html and jp/who-i-love/.
 * Mock the static host (including slashless paths). No live registrations or outbound calls.
 */
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFile} = require('node:fs/promises');
const {join} = require('node:path');
const {chromium, webkit} = require('playwright');
const origin = 'https://www.lunakoru.com';
const quiz = origin + '/jp/who-i-love/';

async function fixture(t, browser, width) {
  const context = await browser.newContext({locale:'ja-JP', viewport:{width, height:844}, reducedMotion:'reduce'});
  t.after(() => context.close());
  const errors = [];
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.protocol === 'blob:') return route.continue();
    if (url.origin !== origin || request.method() !== 'GET' ||
        !/^\/(jp(\/|$)|region\.js|images\/|vendor\/|audio\/|fonts\/)/.test(url.pathname) ||
        !['', '?utm_source=sample'].includes(url.search)) {
      errors.push('Unexpected request');
      return route.abort();
    }
    let path = url.pathname;
    if (path === '/jp' || path === '/jp/who-i-love') path += '/';
    if (path.endsWith('/')) path += 'index.html';
    const file = join(__dirname, '..', path);
    try {
      await readFile(file);
      await route.fulfill({path:file});
    } catch {
      errors.push('Missing asset ' + path);
      await route.abort();
    }
  });
  await page.addInitScript(() => {
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async text => { window.copied = text; }}});
  });
  t.after(() => assert.deepEqual(errors, []));
  return page;
}

for (const engine of [chromium, webkit]) {
  test(engine.name() + ' Japanese home, responsive composition and store readiness', async t => {
    const browser = await engine.launch();
    try {
      const page = await fixture(t, browser, 390);
      await page.goto(origin + '/jp?utm_source=sample#preregister');
      await page.waitForURL(origin + '/jp/?utm_source=sample#preregister');
      assert.match(await page.innerText('#preregister'), /準備中/);
      assert.equal(await page.locator('form,video').count(), 0);
      for (const width of [320,390,430,768,1240]) {
        await page.setViewportSize({width,height:844});
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        assert.ok(await page.locator('.wordmark img').evaluate(img => img.naturalWidth > 0));
        assert.ok(await page.locator('.intro .action').evaluate(btn => btn.offsetTop + btn.offsetHeight < innerHeight));
      }
      await page.click('label[for=shy]');
      assert.match(await page.innerText('blockquote:visible'), /会いたかった/);
      await page.click('.intro .action');
      await page.waitForSelector('#choices button');
      assert.equal(page.url(), quiz);
      const box = await page.locator('#choices button').boundingBox();
      await page.mouse.move(box.x + box.width * .75, box.y + 70);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width * .25, box.y + 70, {steps:5});
      await page.mouse.up();
      assert.match(await page.innerText('#choices'), /探検/);
      await page.keyboard.press('ArrowLeft');
      await page.keyboard.press('ArrowRight');
      assert.match(await page.innerText('#choices'), /探検/);
      await page.keyboard.press('Enter');
      await page.click('#back');
      assert.match(await page.innerText('#choices'), /探検/);
      await page.click('#mode');
      for (const i of [1,2,0,3,1]) await page.locator('#choices button').nth(i).click();
      assert.match(await page.innerText('#summary'), /覚えている人/);
      await page.click('#flip');
      assert.equal(await page.locator('#profile dd').count(), 5);
      await page.click('[data-action=edit]');
      const secret = '自分だけのメモ <b>夜</b> 🌸';
      await page.fill('#field-name', 'あかり');
      await page.fill('#field-comfort', secret);
      await page.reload();
      await page.waitForSelector('#field-comfort');
      assert.equal(await page.inputValue('#field-comfort'), secret);
      await page.click('#edit [data-action=review]');
      await page.locator('#jump button').nth(2).click();
      await page.locator('#choices button').nth(2).click();
      assert.equal(await page.inputValue('#field-comfort'), secret);
      await page.click('#editor .sticky button');
      assert.ok((await page.innerText('#profile')).includes(secret));
      assert.equal(await page.locator('#profile b').count(), 0);
      await page.click('#copy');
      await page.waitForFunction(() => !!window.copied);
      assert.ok((await page.evaluate(() => window.copied)).includes(secret));
      for (const button of ['save', 'invite']) {
        await page.click('#' + button);
        await page.waitForFunction(() => document.querySelector('#images img')?.naturalWidth === 1080);
        assert.equal(await page.locator('#images img').evaluate(img => img.naturalHeight), 1920);
        if (button === 'invite') {
          assert.equal(await page.locator('#manual-copy').inputValue(), '');
          await page.click('#copy-link');
          await page.waitForFunction(url => window.copied === url, quiz);
        } else {
          assert.equal(await page.isVisible('#share'), false);
        }
        await page.click('#close');
      }
      // A delayed private clipboard rejection must not populate the invitation.
      await page.evaluate(() => {
        navigator.clipboard.writeText = () => new Promise((_, reject) => { window.failCopy = reject; });
      });
      await page.click('#copy');
      await page.click('#invite');
      await page.evaluate(() => window.failCopy(new Error('clipboard unavailable')));
      await page.waitForSelector('#images img');
      assert.equal(await page.inputValue('#manual-copy'), '');
      await page.click('#close');
      page.once('dialog', dialog => dialog.accept());
      await page.click('#profile [data-action=clear]');
      await page.waitForSelector('#question');
      assert.equal(await page.locator('#field-name').count(), 0);
      assert.equal(await page.textContent('#profile dl'), '');
      assert.ok(await page.evaluate(() => !JSON.stringify(sessionStorage).includes('自分だけ')));
    } finally { await browser.close(); }
  });

  test(engine.name() + ' blank draft, limits and privacy-safe failure states', async t => {
    const browser = await engine.launch();
    try {
      const page = await fixture(t, browser, 320);
      await page.addInitScript(() => {
        Object.defineProperty(window,'sessionStorage',{get(){throw Error('disabled');}});
        HTMLCanvasElement.prototype.toBlob = callback => callback(null);
      });
      await page.goto(quiz + '#blank');
      await page.waitForSelector('#editor');
      assert.equal(await page.locator('#editor input, #editor textarea').count(), 11);
      assert.ok(await page.isVisible('#memory'));
      await page.click('.sticky button');
      assert.ok((await page.innerText('#error')).length > 0);
      await page.fill('#field-name','星'.repeat(21));
      await page.click('.sticky button');
      assert.equal(await page.getAttribute('#field-name','aria-invalid'),'true');
      await page.fill('#field-name','🌙'.repeat(20));
      await page.click('.sticky button');
      await page.click('#save');
      await page.waitForFunction(() => document.querySelector('#export-status').textContent.includes('設定をコピー'));
      await page.click('#close');
      await page.click('[data-action=edit]');
      assert.equal(await page.inputValue('#field-name'),'🌙'.repeat(20));
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    } finally { await browser.close(); }
  });
}
