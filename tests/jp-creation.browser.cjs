/** Offline Chromium/WebKit check for jp/index.html and jp/who-i-love/.
 * Mock the static host (including slashless paths). No live registrations or outbound calls.
 */
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {existsSync} = require('node:fs');
const {readFile} = require('node:fs/promises');
const {join} = require('node:path');
const {chromium, webkit} = require('playwright');
const origin = 'https://www.lunakoru.com';
const quiz = origin + '/jp/who-i-love/';
const local = 'http://127.0.0.1:8770';
const hasStage = existsSync(join(__dirname, '../jp/attic/soulArt.png'));

async function fixture(t, browser, width, touch = false, site = origin, mailMode = site === local ? '' : 'release') {
  const context = await browser.newContext({locale:'ja-JP', viewport:{width, height:844}, hasTouch:touch, isMobile:touch, reducedMotion:touch?'no-preference':'reduce'});
  t.after(() => context.close());
  const errors = [];
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.protocol === 'blob:') return route.continue();
    const campaign = /^\/jp\/?$/.test(url.pathname) &&
      /^\?utm_source=(?:sample|line|X)(?:&jp_mail=test)?$/.test(url.search);
    const versioned = (/^\/jp\/attic\/(?:index|day)\.html$/.test(url.pathname) ||
      /\.(?:css|js|jpg|png|webp|svg|mp[34]|woff2?|ttf)$/.test(url.pathname)) &&
      /^\?v=[a-zA-Z0-9._-]+$/.test(url.search);
    if (url.origin !== site || request.method() !== 'GET' ||
        !/^\/(jp(\/|$)|who-i-love\/(?:style\.css$|critical\/|assets\/[0-9a-f]{16}\.webp$)|(?:region\.js|title-plates\.js|app-ui\.css)$|videos\/[\w/-]+\.(?:jpg|mp4)$|images\/|vendor\/|audio\/|fonts\/)/.test(url.pathname) ||
        (url.search && !campaign && !versioned)) {
      errors.push('Unexpected request');
      return route.abort();
    }
    let path = url.pathname;
    if (!hasStage && /^\/jp\/attic\/ring(?:Serif|Sans)\.woff2$/.test(path)) return route.abort();
    // Exercise the carousel DOM without buffering the full video collection.
    // jp-site.test.mjs independently checks every source and matching poster on disk.
    if (path.endsWith('.mp4')) return route.fulfill({status:204});
    if (path === '/jp' || path === '/jp/who-i-love') path += '/';
    if (path.endsWith('/')) path += 'index.html';
    const file = join(__dirname, '..', path);
    try {
      // Load the real release documents as-is. Only previews and negative controls
      // override their mode, exactly like preview_server.py.
      if (mailMode !== 'release' && path.endsWith('/index.html')) {
        const html = await readFile(file, 'utf8');
        return route.fulfill({contentType:'text/html; charset=utf-8',
          body:html.replace(' data-jp-mail="release"', mailMode ? ' data-jp-mail="' + mailMode + '"' : '')});
      }
      await route.fulfill({path:file});
    } catch {
      errors.push('Missing asset ' + path);
      await route.abort();
    }
  });
  await page.addInitScript(hasStage => {
    // The public checkout excludes the production artwork. Run the existing
    // homepage and booking checks on the static fallback in that checkout.
    if (!hasStage) Object.defineProperty(window, 'WebGL2RenderingContext', {value:undefined});
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async text => { window.copied = text; }}});
  }, hasStage);
  t.after(() => assert.deepEqual(errors, []));
  return page;
}

async function waitForOpening(page) {
  await page.locator('#loader').waitFor({state:'detached', timeout:12000});
}

async function checkRegistrationPopup(page, expectedTitle, maskedEmail) {
  await page.waitForSelector('#preregister[open] .mail-complete');
  assert.equal(await page.innerText('#register-title'), expectedTitle);
  const message = await page.innerText('.mail-complete');
  assert.ok(message.includes(maskedEmail));
  assert.match(message, /ストア.*配信開始/);
  assert.doesNotMatch(await page.innerText('#preregister'), /登録完了の?メール|確認メール|再登録は不要/);
  assert.equal(await page.isVisible('.mail-error'), false);
}

for (const engine of [chromium, webkit]) {
  test(engine.name() + ' app mail test mode uses explicit consent, real code entry and masked receipt', async t => {
    const browser = await engine.launch();
    try {
      const page = await fixture(t, browser, 390, false, local, 'test');
      const sent = [];
      const email = 'app_1-A@jp-mail.invalid', manageToken = 'b'.repeat(64);
      let failure = true, receipt;
      await page.route(local + '/api/jp-preregistration/*', async route => {
        const req = route.request();
        const action = req.url().split('/').pop();
        sent.push([req.method(), req.headers()['x-jp-app-test'], action, req.postDataJSON()]);
        if (action === 'send') {
          if (failure) return route.fulfill({status:503, json:{error:'mail_unavailable'}});
          return route.fulfill({json:{challengeId:'challenge', expiresIn:600, retryAfter:60}});
        }
        if (action === 'verify') return route.fulfill({
          json:{...receipt, maskedEmail:'a***@jp-mail.invalid', manageToken}
        });
        if (action === 'cancel') return route.fulfill({json:{status:'cancelled'}});
        return route.abort();
      });
      for (const [path, source, result] of [
        ['/jp/?utm_source=line','line',{status:'registered', confirmationSent:false}],
        ['/jp/who-i-love/','quiz',{status:'registered'}],
        ['/jp/?utm_source=sample','jp_website',{status:'registered', confirmationSent:true}],
        ['/jp/?utm_source=X','x',{status:'already_registered'}]
      ]) {
        receipt = result;
        await page.goto(local + path + '#preregister');
        await page.waitForSelector('#preregister[open] .mail-test-note');
        assert.match(await page.innerText('.mail-test-note'), /@jp-mail\.invalid.*半角英数字.*「-」「_」.*1〜32文字/);
        assert.equal(await page.getAttribute('.email-field','placeholder'), 'sora@jp-mail.invalid');
        assert.equal(await page.locator('.preview-code, .mail-preview-note').count(), 0);
        assert.match(await page.innerText('.mail-consent'), /認証コード.*ストア.*配信開始/);
        assert.doesNotMatch(await page.innerText('.mail-consent'), /登録完了/);
        await page.fill('.email-field', failure ? 'external@example.test' : email);
        await page.check('.mail-agree');
        await page.click('.request-code');
        if (failure) {
          await page.waitForSelector('.mail-error');
          assert.match(await page.innerText('.mail-error'), /送信できません.*@jp-mail\.invalid/);
          failure = false;
          await page.fill('.email-field', email);
          await page.click('.request-code');
        }
        await page.waitForSelector('.code-field');
        assert.match(await page.innerText('.mail-test-note'), /管理画面.*测试收件箱.*10分以内/);
        assert.deepEqual(sent.at(-1), ['POST','1','send',{email, consent:true, consentVersion:'jp-app-v1', source}]);
        assert.equal(await page.inputValue('.code-field'), '');
        await page.fill('.code-field','712345');
        await page.click('.verify-code');
        await checkRegistrationPopup(page, result.status === 'registered' ? '事前登録完了' : '登録済みです',
          'a***@jp-mail.invalid');
        assert.deepEqual(sent.at(-1), ['POST','1','verify',{challengeId:'challenge', code:'712345'}]);
        assert.ok(await page.evaluate(() => !/app_1-A@|712345|b{64}/.test(
          location.href + document.body.innerText + JSON.stringify([sessionStorage, localStorage]))));
        await page.click('.stop-mail');
        await page.click('.confirm-stop');
        await page.waitForSelector('.mail-cancelled');
        assert.deepEqual(sent.at(-1), ['POST','1','cancel',{manageToken}]);
      }
    } finally { await browser.close(); }
  });

  test(engine.name() + ' app unsubscribe requires confirmation and never exposes test mode to the static host', async t => {
    const browser = await engine.launch();
    try {
      const token = 'a'.repeat(64), path = '/jp/app-unsubscribe/';
      const page = await fixture(t, browser, 320, false, local, 'test');
      const posts = [];
      await page.route(local + '/api/jp-preregistration/unsubscribe', async route => {
        const request = route.request();
        posts.push([request.method(), request.headers()['x-jp-app-test'], request.postDataJSON()]);
        if (posts.length === 1) return route.fulfill({status:503,json:{error:'temporarily_unavailable'}});
        return route.fulfill({json:{status:'unsubscribed'}});
      });
      await page.goto(local + path + '#token=invalid');
      assert.equal(await page.isVisible('#unsubscribe-confirm'), false);
      assert.match(await page.innerText('#unsubscribe-status'), /無効/);
      await page.goto(local + path + 'index.html#token=' + token);
      await page.waitForSelector('#unsubscribe-confirm');
      assert.equal(page.url(),local + path + 'index.html');
      assert.ok(await page.evaluate(() => !/a{64}/.test(document.documentElement.innerHTML +
        JSON.stringify([sessionStorage, localStorage])) && document.body.scrollWidth <= innerWidth));
      assert.deepEqual(posts, []);
      await page.click('#unsubscribe-confirm');
      await page.waitForSelector('#unsubscribe-status:has-text("もう一度")');
      await page.click('#unsubscribe-confirm');
      await page.waitForSelector('#unsubscribe-confirm', {state:'hidden'});
      assert.match(await page.innerText('#unsubscribe-status'), /受け付け/);
      assert.deepEqual(posts, Array(2).fill(['POST','1',{token}]));
      for (const marker of ['', 'test']) {
        const live = await fixture(t, browser, 390, false, origin, marker);
        await live.addInitScript(() => { localStorage.jpMail = 'test'; });
        await live.goto(origin + '/jp/?utm_source=sample&jp_mail=test#preregister');
        await live.waitForSelector('#preregister[open]');
        assert.equal(await live.locator('.mail-start, .mail-preview-note, .mail-test-note').count(), 0);
        await live.goto(origin + path + '#token=' + token);
        assert.equal(await live.isVisible('#unsubscribe-confirm'), false);
        assert.equal(live.url(), origin + path);
      }
    } finally { await browser.close(); }
  });

  test(engine.name() + ' only an approved release document on the official origin targets the production API', async t => {
    const browser = await engine.launch();
    try {
      const api = 'https://1259219143-fp8pc6xpyz.ap-guangzhou.tencentscf.com/api/jp-preregistration/';
      const page = await fixture(t, browser, 390);
      const email = 'app@example.test', manageToken = 'a'.repeat(64), token = 'd'.repeat(64);
      const posts = [];
      await page.route(api + '*', async route => {
        const req = route.request();
        const headers = {'Access-Control-Allow-Origin':origin, 'Access-Control-Allow-Headers':'Content-Type',
          'Access-Control-Allow-Methods':'POST'};
        if (req.method() === 'OPTIONS') return route.fulfill({status:204,headers});
        const action = req.url().slice(api.length);
        const json = {
          send:{challengeId:'release', expiresIn:600, retryAfter:60},
          verify:{status:'registered', maskedEmail:'a***@example.test',manageToken,confirmationSent:false},
          cancel:{status:'cancelled'}, unsubscribe:{status:'unsubscribed'}
        }[action];
        posts.push({action, payload:req.postDataJSON(), method:req.method(), headers:await req.allHeaders()});
        return json ? route.fulfill({headers,json}) : route.abort();
      });
      await page.addInitScript(() => { localStorage.jpMail = 'test'; });
      await page.goto(origin + '/jp/?utm_source=X&jp_mail=test#preregister');
      await page.waitForSelector('.mail-start');
      assert.equal(await page.locator('.preview-code, .mail-preview-note, .mail-test-note').count(), 0);
      assert.equal(await page.getAttribute('.email-field','placeholder'), 'name@example.com');
      assert.equal(await page.isChecked('.mail-agree'),false);
      assert.equal(await page.isDisabled('.request-code'),true);
      await page.click('.mail-info summary');
      assert.match(await page.innerText('.mail-info'), /認証コード.*ストア.*配信開始/);
      assert.match(await page.innerText('.mail-info'), /お知らせメールの「配信停止」/);
      assert.doesNotMatch(await page.innerText('.mail-info'), /登録完了メール|登録完了のご連絡/);
      const faq = await page.textContent('#faq');
      assert.match(faq, /認証コード.*「事前登録完了」/);
      assert.match(faq, /「登録を解除」.*お知らせメールの「配信停止」/);
      assert.doesNotMatch(faq, /登録完了の?メール/);
      assert.equal(await page.getAttribute('.mail-info a','href'),'mailto:support@lunakoru.com');
      await page.fill('.email-field',email);
      assert.equal(posts.length,0);
      await page.check('.mail-agree');
      await page.click('.request-code');
      await page.waitForSelector('.code-field');
      assert.equal(await page.inputValue('.code-field'), '');
      assert.match(await page.innerText('.mail-help'), /register@mail\.lunakoru\.com/);
      await page.fill('.code-field','234567');
      await page.click('.verify-code');
      await checkRegistrationPopup(page, '事前登録完了', 'a***@example.test');
      assert.deepEqual(posts.map(p => p.action), ['send', 'verify']);
      assert.match(await page.innerText('.mail-detail'), /別途お手続き/);
      await page.click('.stop-mail');
      await page.click('.confirm-stop');
      await page.waitForSelector('.mail-cancelled');
      await page.goto(origin + '/jp/app-unsubscribe/#token=' + token);
      await page.waitForSelector('#unsubscribe-confirm');
      assert.equal(page.url(),origin + '/jp/app-unsubscribe/');
      assert.equal(posts.length,3);
      assert.equal(await page.isVisible('#unsubscribe-test'), false);
      assert.equal(await page.getAttribute('.mail-links a:last-child','href'),'mailto:support@lunakoru.com');
      await page.click('#unsubscribe-confirm');
      await page.waitForSelector('#unsubscribe-status:has-text("受け付け")');
      await page.goto(quiz + '#preregister');
      await page.waitForSelector('.mail-start');
      await page.fill('.email-field',email);
      await page.check('.mail-agree');
      await page.click('.request-code');
      await page.waitForSelector('.code-field');
      assert.deepEqual(posts.map(({action,payload}) => [action,payload]), [
        ['send',{email,consent:true,consentVersion:'jp-app-v1',source:'x'}],
        ['verify',{challengeId:'release',code:'234567'}],
        ['cancel',{manageToken}],
        ['unsubscribe',{token}],
        ['send',{email,consent:true,consentVersion:'jp-app-v1',source:'quiz'}]
      ]);
      for (const {method,headers} of posts) {
        assert.equal(method,'POST');
        assert.equal(headers.origin,origin);
        assert.equal(headers['content-type'],'application/json');
        assert.equal(headers['x-jp-app-test'],undefined);
        assert.equal(headers.cookie,undefined);
        assert.equal(headers.authorization,undefined);
      }
      const other = await fixture(t,browser,390,false,local,'release');
      await other.goto(local + '/jp/#preregister');
      await other.waitForSelector('#preregister[open]');
      assert.equal(await other.locator('.mail-start').count(), 0);
    } finally { await browser.close(); }
  });

  test(engine.name() + ' Japanese opening waits for the first interactive frame before scrolling',
    {skip: !hasStage && 'Requires the Japanese release artwork'}, async t => {
    const browser = await engine.launch();
    try {
      const page = await fixture(t, browser, 1240);
      const requests = [];
      page.on('request', request => requests.push(new URL(request.url()).pathname));
      let release;
      const held = new Promise(resolve => { release = resolve; });
      await page.route(origin + '/jp/attic/soulArt.png', async route => {
        await held;
        await route.fallback();
      });
      await page.goto(origin + '/jp/', {waitUntil:'domcontentloaded'});
      const stage = page.frameLocator('#journey-frame');
      const choices = stage.locator('.treasure');
      // All scripts and the hero can finish while the one shared texture is held.
      await choices.first().waitFor({state:'attached'});
      await page.waitForFunction(() => +document.querySelector('#loaderNum')?.textContent >= 70);
      assert.equal(await page.locator('#loader:not(.is-done)').isVisible(), true);
      assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).overflowY), 'hidden');
      assert.equal(await page.locator('#site-header[inert], main[inert]').count(), 2);
      assert.equal(await page.locator('#journey-frame').evaluate(frame => frame.inert), true);
      assert.equal(await stage.locator('#stoneLight[data-phase]').count(), 0);
      release();
      await waitForOpening(page);
      assert.equal(await stage.locator('#stoneLight[data-phase]').count(), 1);
      assert.equal(await page.locator('.journey-wait').count(), 0);
      assert.equal(requests.filter(path => path === '/jp/attic/soulArt.png').length, 1);
      assert.ok(!requests.some(path => /^\/jp\/attic\/(?:day\.html|(?:day-)?frames\/|art-\d+)/.test(path) ||
        path.startsWith('/who-i-love/assets/') || /\.mp[34]$/.test(path)));
      await page.evaluate(() => scrollTo(0, 124));
      const header = page.locator('#site-header.scrolled');
      await header.waitFor();
      assert.ok(await header.evaluate(el => {
        const css = getComputedStyle(el);
        return css.backgroundColor === 'rgba(0, 0, 0, 0)' && css.backgroundImage === 'none' &&
          (css.backdropFilter || css.webkitBackdropFilter || 'none') === 'none';
      }), 'scrolling must keep the scene visible behind the header');
      await page.click('.nav-links a[href="#character"]');
      await choices.first().waitFor();
      assert.equal(await choices.count(), 4);
      await choices.first().click();
      await stage.locator('#stoneLight[data-rendered="0000"]').waitFor({timeout:12000});
    } finally { await browser.close(); }
  });

  test(engine.name() + ' Japanese chapter navigation and original feature clips without a separate PV', async t => {
    const browser = await engine.launch();
    try {
      const page = await fixture(t, browser, 1240);
      await page.goto(origin + '/jp/');
      await waitForOpening(page);
      assert.equal(await page.locator('#pvVideo, a[href="#pv"]').count(), 0);
      assert.deepEqual(await page.locator('.nav-links a').allTextContents(),
        ['性格と見た目', '彼の一日', '次元を越えて', 'FAQ']);
      const groups = page.locator('#modules .module');
      assert.equal(await groups.count(), 3);
      const sources = new Set();
      for (const group of await groups.all()) {
        await group.scrollIntoViewIfNeeded();
        const buttons = group.locator('button.sub-tab');
        assert.equal(await buttons.count(), 4);
        const center = group.locator('.video-card.center video');
        await center.waitFor({state:'visible'});
        for (const button of await buttons.all()) {
          await button.click();
          assert.equal((await group.locator('.tab-detail-title').textContent()).trim(), (await button.textContent()).trim());
          assert.match(await group.locator('.tab-detail-desc').innerText(), /[ぁ-んァ-ヶ]/);
          const selected = await center.getAttribute('src');
          assert.match(selected, /\/videos\/.+\.mp4$/);
          assert.equal(await center.getAttribute('poster'), selected.replace(/\.mp4$/, '.jpg'));
          assert.ok((await group.locator('.video-caption').textContent()).trim());
          for (const src of await group.locator('.video-card video').evaluateAll(videos => videos.map(v => v.src))) {
            sources.add(src);
          }
        }
      }
      assert.equal(sources.size, 27);
      const first = groups.first();
      await first.locator('button.sub-tab').first().click();
      const side = first.locator('.video-card.side video').first();
      const next = await side.getAttribute('src');
      await first.locator('.video-card.side').first().click();
      assert.equal(await first.locator('.video-card.center video').getAttribute('src'), next);
    } finally { await browser.close(); }
  });

  test(engine.name() + ' local gift preview, email entry and dismissal', async t => {
    const browser = await engine.launch();
    try {
      const page = await fixture(t, browser, 320, false, local);
      await page.goto(local + '/jp/');
      await waitForOpening(page);
      for (const [width,height] of [[320,568],[390,844],[1240,820]]) {
        await page.setViewportSize({width,height});
        await page.focus('.gift-link');
        await page.keyboard.press('Enter');
        await page.waitForSelector('#benefits[open]');
        assert.match(await page.innerText('#benefits'), /日本版の特典は未定/);
        assert.deepEqual(await page.locator('.gifts strong').allTextContents(),
          ['月の約束','オーシャンハート','インディゴ・ウィークエンド']);
        await page.locator('.gifts img').evaluateAll(images => Promise.all(images.map(img => img.decode())));
        assert.ok(await page.locator('#benefits').evaluate(sheet =>
          sheet.scrollWidth <= sheet.clientWidth && sheet.scrollHeight <= sheet.clientHeight));
        await page.click('#benefits .register-link');
        await page.waitForSelector('#preregister[open] .email-field');
        assert.ok(await page.locator('#preregister').evaluate(sheet => sheet.scrollWidth <= sheet.clientWidth));
        assert.equal(await page.locator('dialog[open]').count(), 1);
        await page.click('#preregister .dismiss');
        await page.waitForURL(local + '/jp/');
        await page.waitForSelector('.gift-link:focus');
      }
      await page.click('#hero .register-link');
      await page.waitForSelector('#preregister[open]');
      await page.mouse.click(4, 4);
      await page.waitForURL(local + '/jp/');
      await page.click('#hero .register-link');
      await page.waitForSelector('#preregister[open]');
      await page.goBack();
      await page.waitForSelector('dialog[open]', {state:'hidden'});
      assert.equal(await page.locator('[data-waitlist-form], input[type=tel], .stores').count(), 0);
    } finally { await browser.close(); }
  });

  test(engine.name() + ' local email verification, correction, resend, consent and withdrawal', async t => {
    const browser = await engine.launch();
    try {
      const page = await fixture(t, browser, 390, false, local);
      const requests = [];
      const email = 'sample@example.test';
      const maskedEmail = 's***@example.test';
      const manageToken = 'm'.repeat(32);
      let sendCount = 0;
      let registered = false;
      // Mock only these same-origin requests. The fixture rejects all other API traffic.
      await page.route(local + '/api/jp-preregistration/*', async route => {
        const request = route.request();
        const endpoint = request.url().split('/').pop();
        requests.push([request.method(), endpoint, request.postDataJSON()]);
        if (endpoint === 'send') {
          sendCount++;
          return route.fulfill({json:{challengeId:'test-' + sendCount, previewCode:'01234' + sendCount, expiresIn:600, retryAfter:60}});
        }
        if (endpoint === 'verify') {
          if (request.postDataJSON().code !== '01234' + sendCount) return route.fulfill({status:400, json:{error:'invalid_code'}});
          if (registered) return route.fulfill({json:{status:'already_registered', maskedEmail, manageToken:'n'.repeat(32)}});
          registered = true;
          return route.fulfill({json:{status:'registered', maskedEmail, manageToken}});
        }
        if (endpoint === 'cancel') return route.fulfill({json:{status:'cancelled'}});
        await route.abort();
      });
      await page.clock.install();
      await page.goto(local + '/jp/');
      await waitForOpening(page);
      await page.click('#hero .register-link');
      const dialog = page.locator('#preregister[open]');
      const field = dialog.locator('.email-field');
      const send = dialog.locator('.request-code');
      const code = dialog.locator('.code-field');
      const resend = dialog.locator('.resend-code');
      const verify = dialog.locator('.verify-code');
      const complete = dialog.locator('.mail-complete');
      const error = dialog.locator('.mail-error:visible');
      const agree = dialog.locator('.mail-agree');
      await field.fill('invalid');
      assert.equal(await agree.isChecked(), false);
      await agree.check();
      await send.click();
      assert.match(await error.innerText(), /メールアドレス/);
      assert.equal(requests.length, 0);
      await field.fill('first@example.test');
      await agree.uncheck();
      assert.ok(await send.isDisabled());
      assert.equal(requests.length, 0);
      await agree.check();
      await send.click();
      await code.waitFor();
      assert.ok(await resend.isDisabled());
      await dialog.locator('.change-email').click();
      await field.fill(email);
      await agree.check();
      await send.click();
      await code.waitFor();
      assert.ok(await resend.isDisabled());
      await page.clock.fastForward(61000);
      assert.ok(await resend.isEnabled());
      assert.ok(await verify.isEnabled());
      await page.clock.fastForward(540000);
      assert.ok(await verify.isDisabled());
      await resend.click();
      await dialog.locator('.preview-code').filter({hasText:'012343'}).waitFor();
      await code.fill('012342');
      await verify.click();
      assert.match(await error.innerText(), /認証コード/);
      assert.equal(await complete.isVisible(), false);
      await dialog.locator('.preview-code').click();
      assert.equal(await code.inputValue(), '012343');
      await verify.click();
      await complete.waitFor();
      assert.ok((await dialog.innerText()).includes(maskedEmail));
      assert.ok(!(await dialog.innerText()).includes(email));
      assert.ok(await page.evaluate(() =>
        !/sample@example|012343|m{32}/.test(location.href + JSON.stringify([sessionStorage, localStorage]))));
      await dialog.locator('.mail-done').click();
      await page.frameLocator('#quiz[open] iframe').locator('#choices .q-card[data-active=true]').waitFor();
      await page.mouse.click(2, 2); // Dismiss via the backdrop.
      await page.waitForURL(local + '/jp/');
      await page.click('#hero .register-link');
      await complete.waitFor();
      await page.clock.fastForward(61000);
      await dialog.locator('.other-email').click();
      await field.fill(email);
      await agree.check();
      await send.click();
      await dialog.locator('.preview-code').click();
      await verify.click();
      await complete.waitFor();
      assert.match(await dialog.locator('h2').innerText(), /登録済み/);
      await dialog.locator('.stop-mail').click();
      assert.equal(requests.length, 7);
      await dialog.locator('.confirm-stop').click();
      await dialog.locator('.mail-cancelled').waitFor();
      assert.deepEqual(requests, [
        ['POST','send',{email:'first@example.test',consent:true}],
        ['POST','send',{email,consent:true}],
        ['POST','send',{email,consent:true}],
        ['POST','verify',{challengeId:'test-3',code:'012342'}],
        ['POST','verify',{challengeId:'test-3',code:'012343'}],
        ['POST','send',{email,consent:true}],
        ['POST','verify',{challengeId:'test-4',code:'012344'}],
        ['POST','cancel',{manageToken:'n'.repeat(32)}],
      ]);
    } finally { await browser.close(); }
  });

  test(engine.name() + ' direct email dialog keeps keyboard focus and recovers from lockout', async t => {
    const browser = await engine.launch();
    try {
      const page = await fixture(t, browser, 390, false, local);
      await page.clock.install();
      let sent = 0;
      await page.route(local + '/api/jp-preregistration/send', route => route.fulfill({
        json:{challengeId:'round-' + ++sent, previewCode:'02345' + sent, expiresIn:600, retryAfter:60}
      }));
      await page.route(local + '/api/jp-preregistration/verify', route => route.fulfill({
        status:423, json:{error:'locked', retryAfter:60}
      }));
      await page.goto(local + '/jp/who-i-love/#preregister');
      const dialog = page.locator('#preregister[open]');
      const email = dialog.locator('.email-field');
      await email.fill('mail@example.test');
      await email.press('ArrowLeft');
      assert.equal(await email.evaluate(input => document.activeElement === input), true);
      await dialog.locator('.mail-agree').check();
      await dialog.locator('.request-code').click();
      await dialog.locator('.code-field').fill('123456');
      await dialog.locator('.verify-code').click();
      await dialog.locator('.mail-time').filter({hasText:'上限'}).waitFor();
      assert.doesNotMatch(await dialog.innerText(), /有効期限が切れ/);
      assert.ok(await dialog.locator('.code-field').isDisabled());
      await page.clock.fastForward(61000);
      await dialog.locator('.resend-code').click();
      await dialog.locator('.preview-code').filter({hasText:'023452'}).waitFor();
      assert.ok(await dialog.locator('.code-field').isEnabled());
      await page.keyboard.press('Escape');
      await page.waitForURL(local + '/jp/who-i-love/');
      assert.ok(await page.isVisible('#choices button[data-active=true]'));
    } finally { await browser.close(); }
  });

  for (const site of [origin, local]) test(engine.name() + ' registration overlays the portrait and returns to it in both quiz entry modes on ' + site, async t => {
    const browser = await engine.launch();
    try {
      const page = await fixture(t, browser, 390, false, site);
      // A saved list preference from the standalone page must not strand the popup in list mode.
      const direct = site + '/jp/who-i-love/';
      await page.goto(direct);
      await page.click('#mode');
      await page.waitForSelector('#choices.list button');
      await page.click('.q-logo');
      await page.waitForURL(site + '/jp/');
      await waitForOpening(page);
      await page.click('.quiz-link');
      await page.waitForURL(site + '/jp/#quiz');
      const frame = page.frameLocator('#quiz[open] iframe');
      const front = frame.locator('#choices .q-card[data-active=true]');
      await front.waitFor();
      assert.equal(await page.locator('#quiz .quiz-bar, #quiz .dismiss, #quiz [data-register]').count(), 0);
      assert.equal(await frame.locator('.quiz-tools:visible, .quiz-header:visible, #exit-quiz:visible').count(), 0);
      const hidesScrollbar = el => getComputedStyle(el).scrollbarWidth === 'none' ||
        getComputedStyle(el, '::-webkit-scrollbar').display === 'none';
      assert.ok(await frame.locator('html').evaluate(hidesScrollbar));
      // With no list or pager, choose A/C/A/A/B directly from the stack.
      for (const turns of [0,-2,0,0,1]) {
        for (let i = 0; i < Math.abs(turns); i++) await front.press(turns < 0 ? 'ArrowLeft' : 'ArrowRight');
        await front.click();
      }
      await frame.locator('#flip').click();
      await frame.locator('#portrait-actions').waitFor();
      assert.equal(await frame.locator('#person-name').innerText(), '江叙');
      assert.ok(await frame.locator('.q-screen').evaluate(hidesScrollbar));
      await frame.locator('#result [data-register]').click();
      await page.waitForSelector('#preregister[open] .email-field');
      assert.equal(await page.isVisible('.mail-info'),site === origin);
      assert.equal(await page.isVisible('.mail-preview-note'),site === local);
      assert.ok(await page.isVisible('#quiz[open]'));
      await page.click('#preregister .see-gifts');
      await page.click('#benefits[open] .register-link');
      await page.waitForSelector('#preregister[open] .email-field');
      await page.click('#preregister .dismiss');
      await page.waitForURL(site + '/jp/#quiz');
      await frame.locator('#portrait-actions').waitFor();
      assert.equal(await frame.locator('#person-name').innerText(), '江叙');
      assert.equal(await frame.locator('#exit-quiz').isVisible(), false);
      await frame.locator('#portrait-actions [data-action=edit]').click();
      await frame.locator('#field-name').fill('あかり');
      for (const screen of ['edit', 'profile']) {
        const exit = frame.locator('#exit-quiz');
        assert.ok(await exit.isVisible(), 'close control on ' + screen);
        await exit.click();
        await page.waitForURL(site + '/jp/');
        await page.click('.quiz-link');
        await frame.locator('#' + screen).waitFor();
        if (screen === 'edit') {
          assert.equal(await frame.locator('#field-name').inputValue(), 'あかり');
          await frame.locator('#editor .sticky button').click();
        }
      }
      assert.match(await frame.locator('#profile').innerText(), /あかり/);
      await frame.locator('#show-match').click();
      await frame.locator('.q-logo').click();
      await page.waitForURL(site + '/jp/');
      // A shared link must still work without the home document or a parent frame.
      await page.goto(direct);
      await page.waitForSelector('#portrait-actions');
      await page.click('#result [data-register]');
      await page.waitForSelector('#preregister[open] .email-field');
      assert.equal(new URL(page.url()).pathname, '/jp/who-i-love/');
      await page.keyboard.press('Escape');
      await page.waitForSelector('#preregister[open]', {state:'hidden'});
      assert.equal(await page.innerText('#person-name'), '江叙');
      assert.ok(await page.isVisible('#portrait-actions'));
    } finally { await browser.close(); }
  });

  test(engine.name() + ' Japanese home, responsive composition and store readiness', async t => {
    const browser = await engine.launch();
    try {
      const page = await fixture(t, browser, 390);
      await page.goto(origin + '/jp/#faq');
      assert.equal(await page.locator('#journey-frame[src]').count(), 0);
      await page.goto(origin + '/jp?utm_source=sample#preregister');
      await page.waitForURL(origin + '/jp/?utm_source=sample#preregister');
      await page.waitForSelector('#preregister[open] .mail-start');
      assert.equal(await page.locator('#journey-frame[src]').count(), 0);
      assert.equal(await page.innerText('#register-title'), 'メールで事前登録');
      assert.equal(await page.locator('#preregister .email-field').count(), 1);
      assert.equal(await page.locator('#pvVideo, a[href="#pv"]').count(), 0);
      assert.equal(await page.locator('.stores, #preregister input[type=tel], #hero a[href*="#blank"]').count(), 0);
      await page.click('#preregister .see-gifts');
      await page.waitForSelector('#benefits[open]');
      assert.match(await page.innerText('#benefits'), /特典は未定/);
      assert.equal(await page.locator('.gifts').count(), 0, 'Unconfirmed rewards stay off the public page');
      await page.keyboard.press('Escape');
      await page.waitForURL(origin + '/jp/?utm_source=sample');
      assert.equal(await page.locator('dialog[open]').count(), 0);
      assert.equal(await page.getAttribute('.quiz-link','href'), '../jp/who-i-love/');
      assert.ok(await page.isVisible('#hero a[href="#preregister"]'));
      assert.ok(await page.isVisible('#faq'));
      for (const width of [320,390,430,550,551,768,1240]) {
        await page.setViewportSize({width,height:844});
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        assert.ok(await page.locator('.wordmark img').first().evaluate(img => img.naturalWidth > 0));
        assert.ok(await page.locator('.nav').evaluate(nav => {
          const logo = nav.querySelector('.wordmark').getBoundingClientRect();
          const sound = nav.querySelector('.bgm-toggle').getBoundingClientRect();
          return logo.height <= 46 && Math.abs(logo.top - sound.top) < 3;
        }), 'single-line brand and sound controls at ' + width);
        if (width <= 550) {
          assert.ok(await page.locator('#site-header .nav-links').isHidden());
          assert.ok(await page.locator('#site-header').evaluate(el => el.clientHeight <= 64));
          assert.ok(await page.locator('#site-header [data-region-button]').isVisible());
        } else {
          assert.ok(await page.locator('.nav-links a').evaluateAll(links => {
            const [first, ...rest] = links.map(link => link.getBoundingClientRect());
            return rest.length === 3 && first.width > 0 &&
              Math.abs(first.left + rest.at(-1).right - innerWidth) < 2 &&
              rest.every(rect => rect.width > 0 && rect.top === first.top);
          }), 'four centered chapter links at ' + width);
        }
        for (const link of ['.quiz-link','#hero .register-link','.gift-link']) {
          assert.ok(await page.locator(link).evaluate(btn => btn.getBoundingClientRect().bottom + scrollY <= innerHeight), link + ' at ' + width);
        }
      }
      await page.click('label[for=shy]');
      assert.match(await page.innerText('blockquote:visible'), /会いたかった/);
      // The hero is sticky and inert during the film. Return via the real
      // brand link before exercising the hero's quiz entry point.
      await page.click('#site-header .wordmark');
      await page.waitForFunction(() => scrollY === 0 && !document.getElementById('hero').inert);
      const home = page.url();
      for (const selector of ['.quiz-link','#diagnosis .action']) {
        await page.click(selector);
        await page.waitForURL(new URL('#quiz', home).href);
        await page.frameLocator('#quiz[open] iframe').locator('#choices button[data-active=true]').waitFor();
        await page.keyboard.press('Escape');
        await page.waitForURL(home);
      }
      assert.equal(page.context().pages().length, 1);
      await page.goto(quiz);
      await page.waitForSelector('#choices button');
      assert.equal(page.url(), quiz);
      assert.ok(await page.isVisible('#blank'));
      const front = page.locator('#choices button[data-active=true]');
      assert.equal(await page.locator('#step .q-star').count(), 5);
      assert.equal(await page.locator('#choices button').count(), 4);
      assert.equal(await page.locator('#choices button[aria-hidden=true]').count(), 3);
      assert.equal(await page.locator('#choices .q-detail').count(), 4);
      assert.match(await front.innerText(), /地図/);
      const box = await front.boundingBox();
      await page.mouse.move(box.x + box.width * .75, box.y + 70);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width * .25, box.y + 70, {steps:5});
      await page.mouse.up();
      assert.match(await front.innerText(), /探検/);
      assert.equal(await page.getAttribute('#step', 'aria-label'), '全5問中の第1問');
      await page.keyboard.press('ArrowLeft');
      assert.match(await front.innerText(), /地図/);
      await page.keyboard.press('ArrowRight');
      assert.match(await front.innerText(), /探検/);
      await page.keyboard.press('Enter');
      assert.equal(await page.getAttribute('#step', 'aria-label'), '全5問中の第2問');
      await page.click('#back');
      assert.match(await front.innerText(), /探検/);
      await page.click('#mode');
      assert.equal(await page.locator('#choices.list button').count(), 4);
      for (const i of [1,2,0,3,1]) await page.locator('#choices button').nth(i).click();
      assert.equal(await page.innerText('#summary'), '揺るぎない特別扱い');
      assert.equal(await page.isVisible('#portrait-actions'), false);
      const faceOpacity = () => page.locator('.q-flipper .q-face').evaluateAll(faces =>
        faces.map(face => getComputedStyle(face).opacity));
      assert.deepEqual(await faceOpacity(), ['1', '0']);
      await page.click('#flip');
      await page.waitForFunction(() => document.getElementById('portrait').naturalWidth > 0);
      assert.equal(await page.innerText('#person-name'), '裴凛');
      assert.match(await page.innerText('#person-meta'), /古時計の修復士.*30歳/);
      assert.equal(await page.getAttribute('#person','aria-hidden'), 'false');
      assert.deepEqual(await faceOpacity(), ['0', '1']);
      assert.match(await page.getAttribute('#quiz-qr','src'), /^data:image/);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.click('#analysis');
      assert.equal(await page.getAttribute('#person','aria-hidden'), 'true');
      assert.deepEqual(await faceOpacity(), ['1', '0']);
      await page.click('#flip');
      await page.reload();
      await page.waitForSelector('#portrait-actions');
      assert.equal(await page.innerText('#person-name'), '裴凛');
      await page.click('#portrait-save');
      await page.waitForFunction(() => document.querySelector('#images img')?.naturalWidth === 1080);
      assert.equal(await page.getAttribute('#images a','download'), 'LunaKoru-portrait.png');
      assert.equal(await page.locator('#images img').evaluate(img => img.naturalHeight), 1920);
      await page.click('#close');
      await page.click('#portrait-actions [data-action=edit]');
      assert.equal(await page.isVisible('#exit-quiz'), false);
      assert.equal(await page.inputValue('#field-name'), '');
      const secret = '自分だけのメモ <b>夜</b> 🌸';
      await page.fill('#field-name', 'あかり');
      await page.fill('#field-comfort', secret);
      await page.reload();
      await page.waitForSelector('#field-comfort');
      assert.equal(await page.inputValue('#field-comfort'), secret);
      await page.click('#return-match');
      assert.equal(await page.innerText('#person-name'), '裴凛');
      assert.ok(!(await page.innerText('#result')).includes(secret));
      await page.click('#portrait-actions [data-action=edit]');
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

  test(engine.name() + ' old results reveal the original portrait and retain custom profiles', async t => {
    const browser = await engine.launch();
    try {
      const page = await fixture(t, browser, 320, true);
      await page.goto(quiz);
      await page.waitForSelector('#choices button');
      // Reproduce the previous text-only result from this visitor's five answers.
      await page.evaluate(() => {
        const state = JpQuiz.create();
        [0,2,0,0,1].forEach((value, i) => JpQuiz.answer(state, i, value));
        sessionStorage.setItem('lunakoru.jp.partner.v1', JSON.stringify({state, screen:'profile', step:4}));
      });
      await page.reload();
      await page.waitForSelector('#portrait-actions');
      assert.equal(await page.innerText('#person-name'), '江叙');
      assert.match(await page.getAttribute('#portrait','src'), /73e55f8fdacd4b85\.webp$/);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.tap('#portrait-invite');
      await page.waitForSelector('#images img');
      assert.equal(await page.getAttribute('#images a','download'), 'LunaKoru-invitation.png');
      await page.tap('#close');
      await page.evaluate(() => {
        const key = 'lunakoru.jp.partner.v1';
        const {state} = JSON.parse(sessionStorage.getItem(key));
        JpQuiz.edit(state, 'name', 'あおい');
        sessionStorage.setItem(key, JSON.stringify({state, screen:'profile', step:4}));
      });
      await page.reload();
      await page.waitForSelector('#profile');
      assert.equal(await page.innerText('#profile h1'), 'あおい');
      await page.tap('#show-match');
      assert.equal(await page.innerText('#person-name'), '江叙');
      await page.tap('#portrait-actions [data-action=edit]');
      assert.equal(await page.inputValue('#field-name'), 'あおい');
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
      assert.equal(await page.isVisible('#return-match'), false);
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
      await page.click('#profile [data-action=edit]');
      assert.equal(await page.inputValue('#field-name'),'🌙'.repeat(20));
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    } finally { await browser.close(); }
  });
}

test('touching card text can drag the stack, spring back and select without advancing on swipe', async t => {
  const browser = await chromium.launch();
  try {
    const page = await fixture(t, browser, 390, true);
    await page.goto(quiz);
    const front = page.locator('.q-card[data-active=true]');
    const client = await page.context().newCDPSession(page);
    const touch = (type,x,y) => client.send('Input.dispatchTouchEvent', {
      type, touchPoints: type === 'touchEnd' ? [] : [{x, y}]
    });
    for (const [dx, expected] of [[-10, /地図/], [-120, /探検/], [120, /地図/]]) {
      const box = await front.locator('.q-detail').boundingBox();
      const x = box.x + box.width / 2, y = box.y + box.height / 2;
      await touch('touchStart', x, y);
      await touch('touchMove', x + dx / 2, y);
      await touch('touchMove', x + dx, y);
      if (Math.abs(dx) > 30) {
        const dragged = await front.boundingBox();
        assert.ok(Math.abs(dragged.x + dragged.width / 2 - 195) > 60);
      }
      await touch('touchEnd');
      await page.waitForFunction(() => !document.querySelector('.q-settling, .q-returning'));
      assert.match(await front.innerText(), expected);
      assert.equal(await page.getAttribute('#step', 'aria-label'), '全5問中の第1問');
    }
    await front.tap();
    await page.waitForSelector('#step .is-done');
    assert.equal(await page.getAttribute('#step', 'aria-label'), '全5問中の第2問');
  } finally { await browser.close(); }
});
