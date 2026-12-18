/**
 * Japanese partner-card flow for index.html. model.js keeps manual edits separate
 * from suggestions. poster.js sees private fields OR the public summary, never both.
 * No account, server upload, analytics or registration requests.
 */
(() => {
  'use strict';

  const quiz = window.JpQuiz;
  const byId = id => document.getElementById(id);
  const storageKey = 'lunakoru.jp.partner.v1';
  const screens = ['question', 'result', 'profile', 'edit'];
  const fields = quiz.fields;
  const pages = quiz.questions.length;
  const complete = () => state.answers.every(value => value !== null);
  const rows = () => fields.map(({key, label}) => ({label, value: state.values[key]}))
    .filter(row => row.value.trim() !== '');
  const length = value => Array.from(value).length;
  let state = quiz.create();
  let screen = 'question', step = 0, choice = 0, list = false;
  const deck = byId('choices');
  const stage = document.querySelector('.q-screen');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let gesture, swiped = false, direction = 1, busy = false, timer;
  let wheel = 0, lastWheel = -Infinity;
  function updateHeight() { stage.style.setProperty('--app-height', window.innerHeight + 'px'); }
  updateHeight();
  window.addEventListener('resize', updateHeight);

  function element(tag, text, className) {
    const node = document.createElement(tag);
    node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function persist() {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify({state, screen, step, list}));
    } catch {
      byId('memory').hidden = false;
      try { sessionStorage.removeItem(storageKey); } catch { /* Memory only. */ }
    }
  }

  function clearViews() {
    discardImages();
    byId('profile').querySelector('h1').textContent = '';
    byId('profile').querySelector('dl').replaceChildren();
    byId('core').replaceChildren();
    byId('more').querySelectorAll('.field').forEach(node => node.remove());
    byId('more').open = false;
    byId('summary').textContent = '';
    byId('evidence').textContent = '';
    byId('choices').replaceChildren();
  }

  function load() {
    clearViews();
    state = quiz.create();
    screen = 'question';
    step = 0;
    list = false;
    const blank = location.hash === '#blank';
    let saved;
    try { saved = JSON.parse(sessionStorage.getItem(storageKey)); }
    catch { byId('memory').hidden = false; }
    const previous = quiz.restore(saved?.state);
    if (previous && screens.includes(saved.screen)) {
      state = previous;
      screen = saved.screen;
      step = Number.isInteger(saved.step) && saved.step >= 0 && saved.step < pages ? saved.step : 0;
      list = saved.list === true;
      if (screen === 'result' && !complete()) screen = 'question';
      if (screen === 'profile' && (!rows().length || invalidField())) screen = 'edit';
    }
    if (blank) {
      try { history.replaceState(null, '', location.pathname + location.search); } catch { /* Local file. */ }
      if (!hasDraft() || confirm('いまの下書きを消して、白紙からつくりますか？')) {
        state = quiz.create();
        step = 0;
        screen = 'edit';
      }
    }
    show(screen, false);
  }

  function show(next, focus = true) {
    generation++; // Ignore a clipboard/export result arriving after a screen change.
    stopAnimation();
    screen = next;
    document.body.dataset.screen = screen;
    byId('who-i-love').hidden = !['question', 'result'].includes(screen);
    document.querySelector('.quiz-tools').hidden = screen !== 'question';
    document.querySelector('.q-live').textContent = '';
    document.querySelector('.q-restart').hidden = screen !== 'result';
    stage.classList.toggle('show-result', screen === 'result');
    stage.scrollTop = 0;
    screens.forEach(id => { byId(id).hidden = id !== screen; });
    byId('notice').textContent = '';
    if (screen === 'question') renderQuestion();
    if (screen === 'result') {
      byId('summary').textContent = quiz.summary(state).replace(/^あなたが心をひかれるのは、/, '');
      byId('evidence').textContent = [2, 3].map(i => '「' + quiz.questions[i].options[state.answers[i]].text + '」').join(' ');
    }
    if (screen === 'profile') renderProfile();
    if (screen === 'edit') renderEditor();
    persist();
    if (focus) {
      window.scrollTo({top: 0, behavior: 'instant'});
      byId(screen).querySelector('h1').focus({preventScroll: true});
    }
  }

  function hasDraft() {
    return state.answers.some(value => value !== null) || Object.keys(state.edited).length > 0;
  }

  function restart(blank) {
    if (hasDraft() && !confirm('回答と下書きが消えます。必要な設定は先に保存してください。やり直しますか？')) return;
    clearViews();
    state = quiz.create();
    step = 0;
    show(blank ? 'edit' : 'question');
  }

  function renderQuestion() {
    choice = state.answers[step] ?? 0;
    const jump = byId('jump');
    jump.hidden = !complete();
    jump.replaceChildren();
    if (complete()) {
      state.answers.forEach((_, index) => {
        const select = element('button', 'Q' + (index + 1));
        select.setAttribute('aria-pressed', String(index === step));
        select.onclick = () => { step = index; show('question'); };
        jump.append(select);
      });
    }
    const heading = byId('question').querySelector('h1');
    heading.textContent = quiz.questions[step].title;
    heading.classList.toggle('three-lines', heading.textContent.split('\n').length === 3);
    const progress = byId('step');
    progress.setAttribute('aria-label', '全5問中の第' + (step + 1) + '問');
    progress.replaceChildren();
    quiz.questions.forEach((_, i) => {
      const star = element('span', '✦', 'q-star' + (i < step ? ' is-done' : i === step ? ' is-current' : ''));
      star.setAttribute('aria-hidden', 'true');
      progress.append(star);
    });
    byId('back').disabled = step === 0 && !complete() && !Object.keys(state.edited).length;
    byId('back').textContent = complete() || step === 0 ? '設定に戻る' : '前の質問';
    byId('blank').hidden = complete();
    renderChoices();
  }

  function renderChoices() {
    deck.replaceChildren();
    deck.className = list ? 'list' : 'q-deck';
    byId('pager').hidden = list;
    byId('mode').textContent = list ? 'カードで見る' : '一覧で見る';
    byId('help').textContent = complete() ? '手書きの設定は、回答を変えても残ります。'
      : (list ? '心に響くひと言を選んでください。' : '左右にスワイプして、心に響くカードをタップ。') +
        '設定はあとで自由に書き換えられます。';
    deck.setAttribute('aria-label', list ? '回答の一覧' : '左右にスワイプするか矢印キーでカードをめくり、手前のカードを選んでください。');
    if (!list) deck.append(element('div', '', 'q-floor'));
    quiz.questions[step].options.forEach(({text, detail}, index) => {
      const option = element('button', '');
      option.setAttribute('aria-pressed', String(state.answers[step] === index));
      if (list) {
        const caption = element('span', text);
        caption.append(element('small', detail));
        option.append(element('b', 'ABCD'[index]), caption);
      } else {
        option.className = 'q-card';
        const body = element('div', '', 'q-text');
        body.append(element('h3', text.replace(/([？！]) /, '$1\n'), 'q-answer'), element('p', detail, 'q-detail'));
        const end = element('div', '', 'q-card-end');
        end.append(element('span', '選ぶ', 'q-select'));
        option.append(body, end);
      }
      option.onclick = event => {
        if (busy || (event.detail && swiped) || (!list && index !== choice)) return;
        const reviewing = complete();
        function accept() {
          quiz.answer(state, step, index);
          if (reviewing) show('edit');
          else if (complete()) show('result');
          else {
            step = Math.min(step + 1, state.answers.indexOf(null));
            show('question');
            if (!list) deck.classList.add('q-enter');
          }
        }
        if (list) accept();
        else animate('q-picking', 250, accept);
      };
      deck.append(option);
    });
    if (!list) paint();
  }

  // Same four physical layers, rotations, lift and reveal curves as who-i-love/app.js.
  const wrap = value => (value + 4) % 4;
  const mix = (from, to, progress) => from + (to - from) * progress;
  function paint(progress = 0, dx = 0) {
    const layers = [
      {x:0, y:0, ry:-7, rz:-3, scale:1},
      {x:19 * direction, y:25, ry:-2, rz:5 * direction, scale:.95},
      {x:-13 * direction, y:40, ry:3, rz:-5 * direction, scale:.9},
      {x:2, y:51, ry:0, rz:2, scale:.86}
    ];
    deck.querySelectorAll('.q-card').forEach((card, index) => {
      const rank = wrap((index - choice) * direction);
      const front = rank === 0;
      card.dataset.active = String(front);
      card.tabIndex = front ? 0 : -1;
      card.setAttribute('aria-hidden', String(!front));
      const style = card.style;
      style.zIndex = String(8 - rank);
      const pose = {...layers[rank]};
      if (front) {
        pose.x = dx;
        pose.y = -Math.min(23, Math.abs(dx) * .055);
        pose.rz += dx / 22;
        pose.ry += dx / 40;
        pose.scale -= progress * .025;
        style.opacity = String(1 - Math.max(0, progress - .55) / .45);
        style.filter = 'brightness(1)';
        style.setProperty('--reveal', '1');
      } else {
        for (const key of Object.keys(pose)) pose[key] = mix(pose[key], layers[rank - 1][key], progress);
        style.opacity = rank === 3 ? String(progress) : '1';
        style.filter = 'brightness(' + mix(.79 + .03 * (3 - rank), rank === 1 ? 1 : .85, progress) + ')';
        style.setProperty('--reveal', rank === 1 ? String(progress) : '0');
      }
      style.transform = 'translateX(calc(-50% + ' + pose.x + 'px)) translateY(' + pose.y + 'px)' +
        ' rotateX(5deg) rotateY(' + pose.ry + 'deg) rotateZ(' + pose.rz + 'deg) scale(' + pose.scale + ')';
    });
    byId('position').textContent = (choice + 1) + ' / 4';
  }

  function stopAnimation() {
    clearTimeout(timer);
    busy = false;
    gesture = null;
    direction = 1;
    deck.classList.remove('q-picking', 'q-returning', 'q-settling', 'q-enter');
    document.querySelector('.q-flip-stage').classList.remove('is-revealed');
  }

  function animate(className, delay, done, move) {
    busy = true;
    deck.classList.remove('q-enter');
    if (move) void deck.offsetWidth;
    deck.classList.add(className);
    if (move) move();
    const finish = () => {
      stopAnimation();
      done();
    };
    if (reduce.matches) finish();
    else timer = setTimeout(finish, delay);
  }

  function turn(dir, dragged = false) {
    if (busy || list || screen !== 'question') return;
    const focus = deck.contains(document.activeElement);
    if (focus) document.activeElement.blur();
    direction = dir;
    if (!dragged) paint();
    animate('q-settling', 440, () => {
      choice = wrap(choice + dir);
      paint();
      document.querySelector('.q-live').textContent = quiz.questions[step].options[choice].text;
      if (focus) deck.querySelector('[data-active=true]').focus({preventScroll:true});
    }, () => paint(1, -dir * deck.clientWidth * 1.18));
  }

  byId('prev').onclick = () => turn(-1);
  byId('next').onclick = () => turn(1);
  byId('mode').onclick = () => { list = !list; show('question'); };
  deck.onpointerdown = event => {
    if (!event.isPrimary || event.button !== 0 || busy) return;
    swiped = false;
    if (list) return;
    deck.classList.remove('q-enter');
    gesture = {x:event.clientX, y:event.clientY, id:event.pointerId,
      lastX:event.clientX, lastTime:performance.now(), velocity:0};
  };
  deck.onpointermove = event => {
    if (gesture?.id !== event.pointerId) return;
    const dx = event.clientX - gesture.x;
    if (!swiped && Math.abs(event.clientY - gesture.y) > Math.max(16, Math.abs(dx) * 1.35)) {
      gesture = null;
      return;
    }
    if (!swiped && Math.abs(dx) <= 6) return;
    if (!swiped) deck.setPointerCapture(event.pointerId);
    swiped = true;
    const now = performance.now();
    gesture.velocity = (event.clientX - gesture.lastX) / Math.max(1, now - gesture.lastTime);
    gesture.lastX = event.clientX;
    gesture.lastTime = now;
    direction = dx <= 0 ? 1 : -1;
    paint(Math.min(.92, Math.abs(dx) / (deck.clientWidth * .73)), dx);
  };
  function finishGesture(event) {
    if (gesture?.id !== event.pointerId) return;
    const dx = event.clientX - gesture.x;
    const speed = performance.now() - gesture.lastTime < 120 ? Math.abs(gesture.velocity) : 0;
    gesture = null;
    if (!swiped) return;
    if (event.type === 'pointerup' && (Math.abs(dx) > Math.max(30, deck.clientWidth * .1) ||
        (Math.abs(dx) > 18 && speed > .4))) turn(dx < 0 ? 1 : -1, true);
    else animate('q-returning', 270, () => paint(), () => paint());
  }
  deck.onpointerup = deck.onpointercancel = finishGesture;
  deck.onlostpointercapture = event => {
    // On touch, the original child loses implicit capture when the deck takes over.
    if (event.target === deck) finishGesture(event);
  };
  deck.addEventListener('wheel', event => {
    if (list || Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
    event.preventDefault();
    if (busy || performance.now() - lastWheel < 600) return;
    wheel += event.deltaX;
    if (Math.abs(wheel) > 28) {
      turn(wheel > 0 ? 1 : -1);
      wheel = 0;
      lastWheel = performance.now();
    }
  }, {passive:false});
  document.addEventListener('keydown', event => {
    if (screen !== 'question' || list || event.metaKey || event.altKey || event.ctrlKey) return;
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      deck.querySelector('[data-active=true]').focus({preventScroll:true});
      turn(event.key === 'ArrowRight' ? 1 : -1);
    }
  });
  byId('back').onclick = () => {
    if (complete() || step === 0) show('edit');
    else { step--; show('question'); }
  };
  byId('blank').onclick = () => restart(true);
  byId('flip').onclick = () => {
    if (busy) return;
    if (reduce.matches) return show('profile');
    busy = true;
    document.querySelector('.q-flip-stage').classList.add('is-revealed');
    timer = setTimeout(() => show('profile'), 400);
  };
  document.querySelectorAll('[data-action="edit"]').forEach(button => {
    button.onclick = () => show('edit');
  });
  document.querySelectorAll('[data-action="clear"]').forEach(button => {
    button.onclick = () => restart(false);
  });
  document.querySelectorAll('[data-action="review"]').forEach(button => {
    button.onclick = () => {
      step = 0;
      show('question');
    };
  });

  function renderProfile() {
    byId('profile').querySelector('h1').textContent = state.values.name.trim() || '私のAIパートナー';
    const body = byId('profile').querySelector('dl');
    body.replaceChildren();
    for (const row of rows()) {
      if (row.label === fields[0].label) continue;
      body.append(element('dt', row.label), element('dd', row.value));
    }
    byId('profile').querySelector('[data-action="review"]').hidden = !complete();
  }

  function invalidField() {
    return fields.find(({key, limit}) => length(state.values[key]) > limit);
  }

  function renderEditor() {
    byId('error').textContent = '';
    byId('core').replaceChildren();
    byId('more').querySelectorAll('.field').forEach(node => node.remove());
    byId('edit').querySelector('[data-action="review"]').hidden = !complete();
    fields.forEach(({key, label, limit}, index) => {
      const field = element('div', '', 'field');
      const title = element('label', label);
      const count = element('span', '', 'count');
      const input = document.createElement(index < 2 ? 'input' : 'textarea');
      input.id = 'field-' + key;
      input.value = state.values[key];
      input.autocomplete = 'off';
      count.id = 'count-' + key;
      title.htmlFor = input.id;
      input.setAttribute('aria-describedby', count.id);
      field.append(title, count, input);
      const suggestion = element('p', '');
      if (index >= 2 && index < 7 && complete()) {
        const q = index - 2;
        const draft = quiz.questions[q].options[state.answers[q]].draft;
        const change = element('button', 'この回答を変える');
        const reset = element('button', '提案に戻す');
        change.type = reset.type = 'button';
        change.onclick = () => { step = q; show('question'); };
        reset.onclick = () => {
          quiz.resetField(state, key);
          input.value = state.values[key];
          update();
          persist();
          input.focus();
        };
        const options = element('div', '', 'row');
        options.append(change, reset);
        suggestion.textContent = '回答からの提案　' + draft;
        field.append(suggestion, options);
      }
      function update() {
        const used = length(input.value);
        count.textContent = used > limit ? 'あと' + (used - limit) + '文字減らしてください' : used + ' / ' + limit;
        count.classList.toggle('excess', used > limit);
        input.setAttribute('aria-invalid', String(used > limit));
        suggestion.hidden = !state.edited[key];
        byId('error').textContent = '';
      }
      input.addEventListener('input', () => {
        quiz.edit(state, key, input.value);
        update();
        persist();
      });
      update();
      byId(index < 7 ? 'core' : 'more').append(field);
    });
  }

  byId('editor').onsubmit = event => {
    event.preventDefault();
    const invalid = invalidField();
    if (invalid || !rows().length) {
      byId('error').textContent = invalid ? '「' + invalid.label + '」の文字数を確認してください。'
        : '保存したい設定をひとつ以上入力してください。';
      const input = byId('field-' + (invalid?.key || 'name'));
      if (input.closest('details')) byId('more').open = true;
      input.focus();
      return;
    }
    show('profile');
  };

  // A single-use preview keeps private pictures separate from invitations.
  const output = byId('output');
  let generation = 0;
  let shareData;
  const urls = [];
  function discardImages() {
    generation++;
    shareData = null;
    byId('images').replaceChildren();
    urls.splice(0).forEach(url => URL.revokeObjectURL(url));
    byId('manual-copy').hidden = true;
    byId('manual-copy').value = '';
    byId('export-status').textContent = '';
    byId('share').hidden = true;
  }
  byId('close').onclick = () => output.close();
  output.addEventListener('close', discardImages);

  async function copy(text, status) {
    const id = ++generation;
    try {
      await navigator.clipboard.writeText(text);
      if (id !== generation) return;
      status.textContent = 'コピーしました。';
    } catch {
      if (id !== generation) return;
      if (!output.open) {
        discardImages();
        byId('output-title').textContent = '設定のコピー';
        byId('warning').textContent = '';
        output.showModal();
      }
      const area = byId('manual-copy');
      area.hidden = false;
      area.value = text;
      area.focus();
      area.select();
      byId('export-status').textContent = '選択したテキストを手動でコピーしてください。';
    }
  }
  byId('copy').onclick = () => copy(rows().map(row => row.label + '\n' + row.value).join('\n\n'), byId('notice'));
  byId('copy-link').onclick = () => copy('https://www.lunakoru.com/jp/who-i-love/', byId('export-status'));
  byId('share-image').onclick = async () => {
    if (!shareData) return;
    try { await navigator.share(shareData); }
    catch (error) {
      if (error.name !== 'AbortError') byId('export-status').textContent = '画像を保存してからシェアしてください。';
    }
  };

  async function exportCard(publicCard) {
    discardImages();
    const id = generation;
    byId('output-title').textContent = publicCard ? '招待用のカード' : '自分用のカード';
    byId('warning').textContent = publicCard
      ? '名前や手書きの設定は含まれません。シェアする前に内容をご確認ください。'
      : 'すべての設定が入っています。自分用に保存してください。';
    byId('export-status').textContent = '画像を準備しています…';
    output.showModal();
    output.scrollTop = 0;
    try {
      const canvases = publicCard ? [await window.JpPoster.invitation(quiz.summary(state))]
        : await window.JpPoster.privateCards(rows());
      if (id !== generation) return;
      for (const [index, canvas] of canvases.entries()) {
        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
        canvas.width = canvas.height = 0;
        if (id !== generation) return;
        if (!blob) throw new Error('PNG export failed');
        const url = URL.createObjectURL(blob);
        urls.push(url);
        const image = new Image();
        image.src = url;
        image.alt = publicCard ? '招待用画像のプレビュー' : '自分用画像のプレビュー ' + (index + 1);
        const count = canvases.length > 1 ? '（' + (index + 1) + ' / ' + canvases.length + '）' : '';
        const save = element('a', '画像を保存' + count, 'action');
        save.href = url;
        save.download = publicCard ? 'LunaKoru-invitation.png' : 'LunaKoru-private-' + (index + 1) + '.png';
        byId('images').append(image, save);
        if (publicCard && navigator.share && navigator.canShare) {
          const data = {files: [new File([blob], save.download, {type: blob.type})]};
          try { if (navigator.canShare(data)) shareData = data; }
          catch { /* Download and the invitation URL remain available. */ }
        }
      }
      byId('share').hidden = !publicCard;
      byId('share-image').hidden = !shareData;
      byId('export-status').textContent = 'スマートフォンでは画像の長押しでも保存できます。';
    } catch (error) {
      if (id !== generation) return;
      byId('share').hidden = !publicCard;
      byId('share-image').hidden = true;
      byId('images').replaceChildren();
      byId('export-status').textContent = publicCard ? '画像を作成できませんでした。招待リンクをご利用ください。'
        : error instanceof RangeError ? '改行を減らすか、閉じて「設定をコピー」をお試しください。'
        : '画像を作成できませんでした。閉じて「設定をコピー」をお試しください。';
    }
  }
  byId('save').onclick = () => exportCard(false);
  byId('invite').onclick = () => exportCard(true);
  window.addEventListener('pageshow', event => {
    // History may restore a stale page after another visit cleared its draft.
    if (!event.persisted || !byId('memory').hidden) return;
    if (output.open) output.close();
    load();
  });
  load();
})();
