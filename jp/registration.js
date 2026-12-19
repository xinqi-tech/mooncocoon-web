/**
 * @fileoverview Japanese campaign dialogs shared by the homepage and the quiz.
 * The existing quiz runs in its own same-origin viewport, with the same session draft.
 * Local previews use their own mail mode. Only the published documents on the
 * official HTTPS origin may call the production registration API.
 */
(() => {
  'use strict';
  const frame = window.frameElement;
  if (frame?.id === 'quiz-frame') {
    document.body.classList.add('embedded');
    // No answers or private card data cross the frame boundary.
    document.querySelectorAll('[data-register]').forEach(link => {
      link.addEventListener('click', event => {
        event.preventDefault();
        frame.dispatchEvent(new Event('open-registration'));
      });
    });
    const close = () => frame.closest('dialog').close();
    document.getElementById('exit-quiz').addEventListener('click', close);
    document.querySelectorAll('.q-logo, .quiz-header .wordmark').forEach(link => {
      link.setAttribute('aria-label', '診断を閉じる');
      link.addEventListener('click', event => { event.preventDefault(); close(); });
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !document.querySelector('dialog[open]') && !event.isComposing) {
        event.preventDefault();
        close();
      }
    });
    return;
  }

  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname);
  const mode = document.documentElement.dataset.jpMail;
  const simulated = local && !mode;
  const test = local && mode === 'test';
  const release = location.origin === 'https://www.lunakoru.com' && mode === 'release';
  const testNote = 'テスト用のアドレスは「名前@jp-mail.invalid」。名前には半角英数字と「-」「_」が使えます（1〜32文字）。';
  const inboxNote = '管理画面の「测试收件箱」で認証コードを確認し、10分以内に入力してください。';
  if (document.getElementById('app-unsubscribe')) {
    setupUnsubscribe();
    return;
  }

  const registration = document.getElementById('preregister');
  const quiz = document.getElementById('quiz');
  const panels = [...document.querySelectorAll('.campaign-dialog')];
  // Text editing in a direct quiz link must not advance the underlying card deck.
  registration.addEventListener('keydown', event => event.stopPropagation());
  if (simulated || test || release) setupMail(registration);
  let opener;
  function loadQuiz() {
    const mounted = quiz.querySelector('iframe');
    if (mounted) return mounted.focus({preventScroll:true});
    const content = document.createElement('iframe');
    content.id = 'quiz-frame';
    content.title = '恋愛診断とパートナーカード';
    content.src = document.querySelector('.quiz-link').href;
    content.addEventListener('open-registration', () => navigate('preregister', quiz));
    content.addEventListener('load', () => {
      if (quiz.open && location.hash === '#quiz') content.focus({preventScroll:true});
    }, {once:true});
    quiz.append(content);
  }
  function sync() {
    const target = panels.find(item => '#' + item.id === location.hash);
    const keepQuiz = target && history.state?.overQuiz;
    for (const panel of panels) {
      if (panel.open && panel !== target && !(panel === quiz && keepQuiz)) panel.close();
    }
    if (quiz && (target === quiz || keepQuiz)) {
      if (!quiz.open) {
        quiz.showModal();
        loadQuiz();
      }
    }
    if (target && !target.open) target.showModal();
    if (!target && opener) {
      opener.focus({preventScroll:true});
      opener = null;
    }
  }
  function navigate(id, source) {
    const overQuiz = !!quiz && source === quiz;
    if (source && !overQuiz) {
      // Switching between the rewards and email panels is one history step.
      history.replaceState(history.state, '', '#' + id);
    } else {
      history.pushState({campaign:true, overQuiz}, '', '#' + id);
    }
    sync();
  }
  document.addEventListener('click', event => {
    const link = event.target.closest('a[aria-haspopup="dialog"]');
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const source = link.closest('dialog');
    if (!source) opener = link;
    navigate(link.hasAttribute('data-quiz') ? 'quiz' : link.hash.slice(1), source);
  });
  for (const panel of panels) {
    panel.addEventListener('click', event => {
      if (event.target === panel || event.target.closest('.dismiss')) panel.close();
    });
    panel.addEventListener('close', () => {
      if (panel.open || location.hash !== '#' + panel.id) return;
      if (history.state?.campaign) history.back();
      else history.replaceState(history.state, '', location.pathname + location.search);
    });
  }
  addEventListener('hashchange', sync);
  sync();

  async function post(action, payload) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), simulated ? 10000 : 30000);
    const headers = {'Content-Type':'application/json'};
    if (test) headers['X-JP-App-Test'] = '1';
    const base = release ? 'https://1259219143-fp8pc6xpyz.ap-guangzhou.tencentscf.com' : '';
    try {
      const response = await fetch(base + '/api/jp-preregistration/' + action, {
        method:'POST', credentials:'omit', cache:'no-store', mode:release ? 'cors' : 'same-origin',
        redirect:'error', referrerPolicy:'origin', headers, body:JSON.stringify(payload),
        signal:controller.signal
      });
      const data = await response.json();
      if (!data || typeof data !== 'object' || (!response.ok && !data.error)) {
        return {error:'temporarily_unavailable'};
      }
      return data;
    } finally {
      clearTimeout(timeout);
    }
  }

  function setupUnsubscribe() {
    const match = /^#token=([0-9a-f]{64})$/.exec(location.hash);
    // Remove the fragment before the visitor can copy the URL or follow another link.
    history.replaceState(null, '', location.pathname);
    const status = document.getElementById('unsubscribe-status');
    const button = document.getElementById('unsubscribe-confirm');
    const warning = document.getElementById('unsubscribe-test');
    if (test) warning.hidden = false;
    if (!test && !release) {
      status.textContent = 'このページでは配信を停止できません。メールに記載されたリンクをご利用ください。';
      return;
    }
    if (!match) {
      status.textContent = 'リンクが無効です。受信した最新のメールから開き直してください。';
      return;
    }
    status.textContent = 'LunaKoru 日本版アプリの事前登録に関するメール配信を停止しますか？';
    button.hidden = false;
    button.onclick = async () => {
      if (button.disabled) return;
      button.disabled = true;
      status.textContent = '配信停止の手続き中です。';
      try {
        const result = await post('unsubscribe', {token:match[1]});
        if (result.status === 'unsubscribed' && !result.error) {
          status.textContent = 'メールの配信停止を受け付けました。';
          button.hidden = true;
          button.onclick = null;
          return;
        }
        if (result.error === 'invalid_token') {
          status.textContent = 'リンクが無効です。受信した最新のメールから開き直してください。';
          button.hidden = true;
          return;
        }
      } catch { /* A failed request leaves the confirmation button available. */ }
      status.textContent = '配信停止を確認できませんでした。時間をおいて、もう一度お試しください。';
      button.disabled = false;
    };
  }

  function setupMail(dialog) {
    const sheet = dialog.querySelector('.sheet');
    const gifts = sheet.querySelector('.see-gifts');
    const title = sheet.querySelector('h2');
    sheet.querySelector('p').remove();
    sheet.classList.add('mail-sheet');
    // This template is constant. Dynamic values always use textContent or value.
    title.insertAdjacentHTML('afterend', [
      simulated ? '<div class="mail-preview-note">プレビュー専用・実際のメールは届きません</div>' : '',
      test ? '<div class="mail-test-note">' + testNote + '</div>' : '',
      '<form class="mail-start" novalidate>',
      '  <p>ストアでの事前登録開始と日本版の配信開始をメールでお知らせします。</p>',
      '  <label class="mail-label" for="jp-email">メールアドレス</label>',
      '  <input class="email-field" id="jp-email" type="email" inputmode="email" autocomplete="email" required maxlength="254" spellcheck="false" autocapitalize="none" placeholder="name@example.com">',
      '  <label class="mail-consent"><input class="mail-agree" type="checkbox" required><span>本人確認、登録完了のご連絡、ストアでの事前登録開始と日本版の配信開始のお知らせをメールで受け取ることに同意します。</span></label>',
      '  <button class="action request-code" type="submit" disabled>認証コードを送る</button>',
      '</form>',
      '<form class="mail-verify" hidden novalidate>',
      '  <p><strong class="mail-address"></strong> 宛ての<br>6桁の認証コードを入力してください。</p>',
      simulated ? '  <button type="button" class="preview-code"><span>テストメール</span><b></b><span>入力する</span></button>' : '',
      '  <input class="code-field" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="12" aria-label="6桁の認証コード" placeholder="000000" required>',
      '  <p class="mail-time"></p>',
      release ? '  <p class="mail-help">届かない場合は、迷惑メールフォルダと<br>register@mail.lunakoru.com からの<br>受信設定をご確認ください。</p>' : '',
      '  <button class="action verify-code" type="submit">認証して事前登録する</button>',
      '  <div class="mail-tools"><button type="button" class="change-email">アドレスを変更</button><button type="button" class="resend-code">再送する</button></div>',
      '</form>',
      '<div class="mail-complete" hidden>',
      '  <p><strong class="mail-address"></strong> 宛てに<br>ストアでの事前登録開始と日本版の配信開始をお知らせします。</p>',
      '  <p class="mail-confirmation" role="status" hidden></p>',
      '  <p class="mail-detail">ストアでの事前登録には別途お手続きが必要です。アプリは自動でインストールされません。</p>',
      '  <button type="button" class="action mail-done"></button>',
      '  <div class="mail-tools"><button type="button" class="other-email">別のアドレスで登録</button><button type="button" class="stop-mail">登録を解除</button></div>',
      '</div>',
      '<div class="mail-confirm" hidden>',
      '  <p><strong class="mail-address"></strong> への<br>お知らせの配信を停止しますか？</p>',
      '  <button type="button" class="action keep-mail">登録を続ける</button>',
      '  <button type="button" class="confirm-stop">登録を解除する</button>',
      '</div>',
      '<div class="mail-cancelled" hidden><p>お知らせの配信を停止しました。</p>',
      '  <button type="button" class="action new-mail">もう一度登録する</button>',
      '</div>',
      '<p class="mail-error" role="alert" hidden></p>',
      release ? [
        '<details class="mail-info">',
        '  <summary>登録情報の取り扱い・お問い合わせ</summary>',
        '  <p>メールアドレスは、本人確認と登録完了のご連絡、ストアでの事前登録開始と日本版アプリの配信開始のお知らせにのみ使用します。登録元と同意内容、認証日時を記録します。診断の回答やカードの内容は送信しません。</p>',
        '  <p>登録完了メールやお知らせの「配信停止」リンクからいつでも配信を停止できます。</p>',
        '  <p>お問い合わせは <a href="mailto:support@lunakoru.com">support@lunakoru.com</a> まで。</p>',
        '</details>'
      ].join('') : ''
    ].join(''));
    const get = selector => sheet.querySelector(selector);
    const email = get('.email-field');
    if (test) email.placeholder = 'sora@jp-mail.invalid';
    const agreed = get('.mail-agree');
    const sendButton = get('.request-code');
    const code = get('.code-field');
    const retry = get('.resend-code');
    const inbox = get('.preview-code');
    const confirmation = get('.mail-confirmation');
    const error = get('.mail-error');
    const screens = {start:'メールで事前登録', verify:'認証コードを入力', complete:'事前登録完了',
      confirm:'事前登録の解除', cancelled:'登録を解除しました'};
    const errors = {
      invalid_email:'メールアドレスを確認してください。',
      consent_required:'メールアドレスの利用目的に同意してください。',
      invalid_code:'認証コードが違います。最新のコードをご確認ください。',
      expired:'有効期限が切れました。コードを再送してください。',
      locked:'入力回数の上限に達しました。コードを再送してください。',
      mail_unavailable:test
        ? '現在、外部のメールアドレスには送信できません。sora@jp-mail.invalid のようなテスト用アドレスをお使いください。'
        : '現在メールを送信できません。時間をおいて、もう一度お試しください。',
      delivery_failed:'認証メールを送信できませんでした。メールアドレスをご確認ください。',
      temporarily_unavailable:'一時的にご利用いただけません。時間をおいて、もう一度お試しください。',
      invalid_request:'ページを再読み込みして、もう一度お試しください。',
      invalid_token:'登録情報を確認できません。メールアドレスをもう一度認証してください。'
    };
    let step = 'start', busy = false, challenge, expiresAt, resendAt, timer, receipt;
    let locked = false;
    function notice(message = '') {
      error.hidden = !message;
      error.textContent = message;
      if (message && dialog.open) error.scrollIntoView({block:'nearest'});
    }
    function tick() {
      const left = Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000));
      const wait = Math.max(0, Math.ceil((resendAt - Date.now()) / 1000));
      get('.mail-time').textContent = left
        ? '有効期限まで ' + Math.floor(left/60) + ':' + String(left%60).padStart(2,'0')
        : locked ? errors.locked : errors.expired;
      retry.disabled = busy || wait > 0;
      retry.textContent = wait ? '再送まで ' + wait + '秒' : '再送する';
      code.disabled = get('.verify-code').disabled = busy || !left;
      if (inbox) inbox.disabled = code.disabled;
      if (!left && !wait) clearInterval(timer);
    }
    function refresh() {
      clearInterval(timer);
      if (!dialog.open) return;
      if (step === 'verify') {
        tick();
        timer = setInterval(tick, 1000);
      }
      get('.mail-done').textContent = quiz?.open ? '診断に戻る' : quiz ? '恋愛診断をはじめる' : 'カードに戻る';
    }
    function show(next) {
      step = next;
      notice();
      if (release) get('.mail-info').open = false;
      sendButton.disabled = !agreed.checked;
      for (const name of Object.keys(screens)) get('.mail-' + name).hidden = name !== next;
      title.textContent = next === 'complete' && receipt.status === 'already_registered' ? '登録済みです' : screens[next];
      title.setAttribute('aria-live', 'polite');
      if (test) {
        const useInbox = next === 'verify' && /@jp-mail\.invalid$/i.test(email.value);
        get('.mail-test-note').textContent = next === 'start' ? testNote : useInbox ? inboxNote : 'テスト環境です。';
      }
      if (gifts) gifts.hidden = !['start','complete'].includes(next);
      dialog.scrollTop = 0;
      refresh();
      if (dialog.open) {
        const control = get('.mail-' + next).querySelector('input,button.action');
        control.focus({preventScroll:true});
      }
    }
    new MutationObserver(refresh).observe(dialog, {attributes:true, attributeFilter:['open']});
    async function request(action, payload, success) {
      if (busy) return;
      busy = true;
      notice();
      sheet.setAttribute('aria-busy','true');
      const controls = sheet.querySelectorAll('input,button:not(.dismiss)');
      controls.forEach(control => control.disabled = true);
      let data;
      try {
        data = await post(action, payload);
        if (data.error) {
          if (data.error === 'rate_limited') {
            const seconds = Math.ceil(Number(data.retryAfter) || 60);
            if (step === 'verify') resendAt = Date.now() + seconds * 1000;
            notice(seconds + '秒後にもう一度お試しください。');
          } else if (data.error === 'expired' || data.error === 'locked') {
            expiresAt = 0;
            locked = data.error === 'locked';
          } else if (data.error === 'invalid_token') {
            resetReceipt();
            notice(errors.invalid_token);
          } else {
            notice(errors[data.error] || '手続きに失敗しました。もう一度お試しください。');
          }
          return;
        }
      } catch {
        notice('通信できませんでした。接続を確認して、もう一度お試しください。');
        return;
      } finally {
        busy = false;
        sheet.removeAttribute('aria-busy');
        controls.forEach(control => control.disabled = control === sendButton && !agreed.checked);
        if (step === 'verify') tick();
      }
      success(data);
    }
    function send() {
      email.value = email.value.trim();
      if (!email.value || !email.validity.valid || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value)) {
        email.focus();
        return notice(errors.invalid_email);
      }
      if (!agreed.checked) {
        agreed.focus();
        return notice(errors.consent_required);
      }
      const payload = {email:email.value, consent:true};
      if (!simulated) {
        const channel = new URLSearchParams(location.search).get('utm_source')?.toLowerCase();
        payload.source = ['x','line'].includes(channel) ? channel : !quiz || quiz.open ? 'quiz' : 'jp_website';
        payload.consentVersion = 'jp-app-v1';
      }
      request('send', payload, data => {
        if (!data.challengeId || (simulated && !/^\d{6}$/.test(data.previewCode)) ||
            !(data.expiresIn > 0) || !(data.retryAfter >= 0)) {
          return notice('認証コードを取得できませんでした。');
        }
        locked = false;
        challenge = data.challengeId;
        expiresAt = Date.now() + data.expiresIn * 1000;
        resendAt = Date.now() + data.retryAfter * 1000;
        get('.mail-verify .mail-address').textContent = email.value;
        if (inbox) inbox.querySelector('b').textContent = data.previewCode;
        code.value = '';
        show('verify');
      });
    }
    function editAddress() {
      challenge = null;
      code.value = '';
      agreed.checked = false;
      if (inbox) inbox.querySelector('b').textContent = '';
      get('.mail-verify .mail-address').textContent = '';
      show('start');
    }
    email.oninput = () => notice();
    agreed.onchange = () => {
      sendButton.disabled = !agreed.checked || busy;
      notice();
    };
    get('.mail-start').onsubmit = event => { event.preventDefault(); send(); };
    get('.change-email').onclick = editAddress;
    retry.onclick = send;
    if (inbox) inbox.onclick = () => {
      code.value = inbox.querySelector('b').textContent;
      notice();
      get('.verify-code').focus();
    };
    code.oninput = () => {
      code.value = code.value.normalize('NFKC').replace(/[\s-]/g,'');
      notice();
    };
    get('.mail-verify').onsubmit = event => {
      event.preventDefault();
      if (Date.now() >= expiresAt) return tick();
      if (!/^\d{6}$/.test(code.value)) return notice('6桁の数字を入力してください。');
      request('verify', {challengeId:challenge, code:code.value}, data => {
        if (!['registered','already_registered'].includes(data.status) || !data.maskedEmail || !data.manageToken ||
            (!simulated && typeof data.confirmationSent !== 'boolean')) {
          return notice('登録を確認できませんでした。もう一度お試しください。');
        }
        receipt = data;
        email.value = '';
        agreed.checked = false;
        challenge = null;
        code.value = '';
        if (inbox) inbox.querySelector('b').textContent = '';
        confirmation.hidden = simulated || (data.status === 'already_registered' && !data.confirmationSent);
        confirmation.textContent = confirmation.hidden ? '' : data.confirmationSent ? '登録完了メールを送信しました。'
          : '登録は完了しましたが、確認メールを送信できませんでした。再登録は不要です。';
        sheet.querySelectorAll('.mail-address').forEach(item => item.textContent = data.maskedEmail);
        show('complete');
      });
    };
    get('.mail-done').onclick = () => {
      if (!quiz || quiz.open) dialog.close();
      else navigate('quiz', dialog);
    };
    get('.stop-mail').onclick = () => show('confirm');
    get('.keep-mail').onclick = () => show('complete');
    get('.confirm-stop').onclick = () => request('cancel', {manageToken:receipt.manageToken}, data => {
      if (data.status !== 'cancelled') return notice('解除できませんでした。もう一度お試しください。');
      receipt = null;
      sheet.querySelectorAll('.mail-address').forEach(item => item.textContent = '');
      show('cancelled');
    });
    function resetReceipt() {
      receipt = null;
      sheet.querySelectorAll('.mail-address').forEach(item => item.textContent = '');
      editAddress();
    }
    get('.other-email').onclick = get('.new-mail').onclick = resetReceipt;
    show('start');
  }
})();
