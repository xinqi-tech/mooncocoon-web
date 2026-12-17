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
  let gesture, swiped = false;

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
    screen = next;
    screens.forEach(id => { byId(id).hidden = id !== screen; });
    byId('notice').textContent = '';
    if (screen === 'question') renderQuestion();
    if (screen === 'result') byId('summary').textContent = quiz.summary(state);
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
    byId('question').querySelector('h1').textContent = quiz.questions[step].title;
    byId('step').textContent = '質問 ' + (step + 1) + ' / ' + pages;
    document.querySelector('progress').value = step + 1;
    byId('back').hidden = step === 0 && !complete() && !Object.keys(state.edited).length;
    byId('back').textContent = complete() || step === 0 ? '設定に戻る' : 'ひとつ戻る';
    byId('blank').hidden = complete();
    renderChoices();
  }

  function renderChoices() {
    const choices = byId('choices');
    choices.replaceChildren();
    choices.classList.toggle('list', list);
    byId('pager').hidden = list;
    byId('mode').textContent = list ? 'カードで見る' : '一覧で見る';
    byId('position').textContent = (choice + 1) + ' / 4';
    byId('help').textContent = complete() ? '手書きの設定は、回答を変えても残ります。'
      : (list ? '心に響くひと言を選んでください。' : '左右にスワイプして、心に響くカードをタップ。') +
        '設定はあとで自由に書き換えられます。';
    quiz.questions[step].options.forEach(({text}, index) => {
      if (!list && choice !== index) return;
      const option = element('button', '');
      const selected = state.answers[step] === index;
      option.setAttribute('aria-pressed', String(selected));
      option.append(element('b', 'ABCD'[index]), element('span', text),
        element('small', selected ? '選択中' : 'この答えを選ぶ'));
      option.addEventListener('click', event => {
        if (event.detail && swiped) return;
        const reviewing = complete();
        quiz.answer(state, step, index);
        if (reviewing) show('edit');
        else if (complete()) show('result');
        else {
          step = Math.min(step + 1, state.answers.indexOf(null));
          show('question');
        }
      });
      choices.append(option);
    });
  }

  function turn(direction) {
    choice = (choice + direction + 4) % 4;
    renderChoices();
  }
  byId('prev').onclick = () => turn(-1);
  byId('next').onclick = () => turn(1);
  byId('mode').onclick = () => { list = !list; renderChoices(); persist(); };
  byId('choices').onpointerdown = event => {
    if (!event.isPrimary || event.button !== 0) return;
    // Only suppress the click generated by this swipe. A new tap is immediately valid.
    swiped = false;
    if (list) return;
    gesture = {x: event.clientX, y: event.clientY, id: event.pointerId};
    event.target.setPointerCapture(event.pointerId);
  };
  byId('choices').onpointercancel = () => { gesture = null; };
  byId('choices').onpointerup = event => {
    if (!gesture || gesture.id !== event.pointerId) return;
    const dx = event.clientX - gesture.x, dy = event.clientY - gesture.y;
    gesture = null;
    if (Math.abs(dx) >= 35 && Math.abs(dx) > Math.abs(dy)) {
      swiped = true;
      turn(dx < 0 ? 1 : -1);
    }
  };
  document.addEventListener('keydown', event => {
    if (screen !== 'question' || list || event.metaKey || event.altKey || event.ctrlKey) return;
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      turn(event.key === 'ArrowRight' ? 1 : -1);
      byId('choices').firstChild.focus({preventScroll: true});
    }
  });
  byId('back').onclick = () => {
    if (complete() || step === 0) show('edit');
    else { step--; show('question'); }
  };
  byId('blank').onclick = () => restart(true);
  byId('flip').onclick = () => show('profile');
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
