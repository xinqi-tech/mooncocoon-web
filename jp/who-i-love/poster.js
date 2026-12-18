/**
 * @fileoverview 日站测评的本地卡图。调用方负责展示、保存与分享确认。
 * AI Context
 * - 人物图沿用 who-i-love/app.js 的构图，只从 model.js 的日文测评人物读取，不带导入码。
 * - 私人图接收编辑后的非空字段，分页保留原稿，不画二维码。
 * - 邀请图仅接收 model.js 的公开短评或空串。vendor/qrcode-generator.js
 *   只编码固定日语问卷地址，图片和画布均不上传。
 */
(function () {
  'use strict';

  const WIDTH = 1080, HEIGHT = 1920;
  const SURVEY = 'https://www.lunakoru.com/jp/who-i-love/';
  const SERIF = '"Yu Mincho", "Hiragino Mincho ProN", "Noto Serif JP", serif';
  const SANS = '"Hiragino Kaku Gothic ProN", "Yu Gothic", "Noto Sans JP", sans-serif';
  const MOON = '#f6fbff', ICE = '#c7e5ff', NIGHT = '#06142f';
  const base = document.currentScript?.src || document.baseURI;
  const segmenter = typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter('ja', { granularity: 'grapheme' }) : null;

  // Decorations are optional. Never taint the canvas or block saving on slow image loads.
  function artwork(path, timeout = 4500) {
    const url = new URL(path, base);
    if (url.origin !== location.origin || url.protocol === 'file:') return null;
    return new Promise(resolve => {
      const image = new Image();
      const finish = value => {
        clearTimeout(timer);
        image.onload = image.onerror = null;
        resolve(value);
      };
      const timer = setTimeout(() => finish(null), timeout);
      image.crossOrigin = 'anonymous';
      image.onload = () => finish(image);
      image.onerror = () => finish(null);
      image.src = url.href;
    });
  }

  function assets() {
    return Promise.all([artwork('../../images/bg.png'), artwork('../assets/brand-logo.png')]);
  }

  function label(ctx, value, x, y, font, color = MOON, align = 'center') {
    ctx.textAlign = align;
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.fillText(value, x, y);
  }

  function surface() {
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('画像を作成できませんでした。');
    return ctx;
  }

  function page([sky, logo]) {
    const ctx = surface();
    ctx.textBaseline = 'middle';
    ctx.fillStyle = NIGHT;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    if (sky) {
      // Keep the moon clear of the title and the flower border clear of the notes.
      ctx.drawImage(sky, 820, 0, 1000, 821, 0, 0, WIDTH, 887);
      ctx.drawImage(sky, 836, 385, 1080, 436, 0, 1484, WIDTH, 436);
      const veil = ctx.createLinearGradient(0, 0, 0, HEIGHT);
      veil.addColorStop(0, 'rgba(6,20,47,0)');
      veil.addColorStop(.2, 'rgba(6,20,47,.6)');
      veil.addColorStop(.46, NIGHT);
      veil.addColorStop(.78, NIGHT);
      veil.addColorStop(1, 'rgba(6,20,47,.15)');
      ctx.fillStyle = veil;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
    }
    ctx.strokeStyle = 'rgba(220,240,255,.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(42, 42, WIDTH - 84, HEIGHT - 84);
    if (logo) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      // The dark half of the wordmark needs extra contrast against the night sky.
      ctx.drawImage(logo, 100, 98, 290, 86);
      ctx.drawImage(logo, 100, 98, 290, 86);
      ctx.restore();
    } else {
      label(ctx, 'LunaKoru', 100, 140, '52px ' + SERIF, MOON, 'left');
    }
    return ctx;
  }

  function wrap(ctx, text, width) {
    const lines = [];
    for (const paragraph of text.split(/\r\n?|\n/)) {
      const chars = segmenter ? Array.from(segmenter.segment(paragraph), p => p.segment)
        : Array.from(paragraph);
      let line = '';
      for (let i = 0; i < chars.length; i++) {
        const ch = chars[i], next = chars[i + 1] || '';
        // Reserve room for closing punctuation; avoid ending a line with an opening bracket.
        const pair = /[「『（【]/.test(ch) || /[。、！？）」』】ー]/.test(next);
        if (line && ctx.measureText(line + ch + (pair ? next : '')).width > width) {
          const stop = line.lastIndexOf('、') + 1;
          const cut = ctx.measureText(line.slice(0, stop)).width > width * .42 ? stop : line.length;
          lines.push(line.slice(0, cut));
          line = line.slice(cut);
        }
        line += ch;
      }
      lines.push(line);
    }
    return lines;
  }

  // Match the original portrait's foil, stars, navy details and pearl footer.
  // Only the 13 illustrations in the quiz catalogue can be used here.
  async function portrait(person) {
    const profile = window.JpQuiz?.people?.[person?.id];
    if (!profile || profile.image !== person.image ||
        !/^\.\.\/\.\.\/who-i-love\/assets\/[a-f0-9]{16}\.webp$/.test(profile.image)) {
      throw new Error('人物カードが見つかりませんでした。');
    }
    const image = await artwork(profile.image, 15000);
    if (!image?.naturalWidth || !image.naturalHeight) throw new Error('イラストを読み込めませんでした。');
    const ctx = surface();
    const layer = (gradient, stops, y, height) => {
      for (const [offset, color] of stops) gradient.addColorStop(offset, color);
      ctx.fillStyle = gradient;
      ctx.fillRect(0, y, WIDTH, height);
    };
    layer(ctx.createLinearGradient(0, 100, WIDTH, 950), [
      [0, '#7e83cc'], [.23, '#ad94bc'], [.48, '#a5c9c5'], [.73, '#548eb7'], [1, '#7976b4']
    ], 0, 1580);
    layer(ctx.createRadialGradient(530, 340, 30, 530, 490, 660), [
      [0, 'rgba(246,241,231,.42)'], [.6, 'rgba(210,239,245,.10)'], [1, 'rgba(201,220,242,0)']
    ], 0, 1424);
    ctx.strokeStyle = 'rgba(230,247,255,.25)';
    ctx.beginPath();
    ctx.ellipse(540, 600, 430, 520, -.3, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 30; i++) {
      ctx.fillStyle = i % 7 ? 'rgba(236,248,255,.44)' : '#fff';
      ctx.beginPath();
      ctx.arc(46 + (i * 173) % 990, 70 + (i * 137) % 1300, i % 7 ? 1.8 : 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, 0, 28, WIDTH, image.naturalHeight * WIDTH / image.naturalWidth);
    layer(ctx.createLinearGradient(0, 830, 0, 1570), [
      [0, 'rgba(23,43,73,0)'], [.45, 'rgba(23,43,73,.81)'], [.73, 'rgba(23,43,73,.96)'], [1, '#172b49']
    ], 830, 750);

    ctx.textBaseline = 'top';
    label(ctx, 'あなたの心に響く人', 76, 1110, '28px ' + SANS, '#d3e5f6', 'left');
    label(ctx, profile.name, 72, 1165, '86px ' + SERIF, '#f7f7ff', 'left');
    const details = [profile.archetype, profile.job, profile.age + '歳'].filter(Boolean).join(' · ');
    label(ctx, details, 76, 1270, '29px ' + SANS, '#c8d8ec', 'left');
    const quote = profile.quoted ? '「' + profile.line + '」' : profile.line;
    ctx.font = '38px ' + SERIF;
    wrap(ctx, quote, 916).forEach((line, i) => {
      label(ctx, line, 76, 1337 + i * 60, ctx.font, '#f1f3ff', 'left');
    });

    layer(ctx.createLinearGradient(24, 1530, 1056, HEIGHT), [
      [0, '#dbe4f0'], [.45, '#f4f6fb'], [1, '#deebef']
    ], 1524, HEIGHT - 1524);
    layer(ctx.createLinearGradient(70, 0, 1010, 0), [
      [0, '#c0b9dd'], [.5, '#fffdf3'], [1, '#a9dce2']
    ], 1524, 2);
    label(ctx, 'LunaKoru', 76, 1604, 'italic 55px Georgia, serif', '#344e73', 'left');
    label(ctx, profile.analysisTitle, 76, 1694, '40px ' + SERIF, '#455b7b', 'left');
    ctx.fillStyle = '#6b7d98';
    ctx.fillRect(76, 1767, 52, 1);
    label(ctx, '5つの質問から見えた、あなたの恋の好み。', 76, 1800, '29px ' + SANS, '#455b7b', 'left');
    return ctx.canvas;
  }

  const BODY = '40px ' + SANS;
  const ROW = 60, MARGIN = 78, ROOM = 1240;

  function paginate(ctx, rows) {
    const pages = [];
    let sheet;
    ctx.font = BODY;
    for (const row of rows) {
      const lines = wrap(ctx, row.value, 850);
      const total = MARGIN + lines.length * ROW;
      let continuation = false;
      while (lines.length) {
        // Move a whole field to the next page if possible. Only split very tall fields.
        if (!sheet || sheet.height + Math.min(ROOM, total) > ROOM) {
          sheet = { height: 0, fields: [] };
          pages.push(sheet);
        }
        const part = lines.splice(0, Math.floor((ROOM - sheet.height - MARGIN) / ROW));
        sheet.fields.push({ label: row.label + (continuation ? '（続き）' : ''), lines: part });
        sheet.height += MARGIN + part.length * ROW;
        continuation = true;
      }
    }
    return pages;
  }

  async function privateCards(rows) {
    if (!rows.length) return [];
    const art = await assets();
    const first = page(art);
    const pages = paginate(first, rows);
    // Keep the worst-case number of full-size canvases bounded on mobile.
    // For excessive manual line breaks the editor still offers lossless text copy.
    if (pages.length > 6) throw new RangeError('改行を減らすか、設定をコピーしてください。');
    return pages.map((sheet, index) => {
      const ctx = index ? page(art) : first;
      label(ctx, '私のAIパートナー', 100, 264, '61px ' + SERIF, MOON, 'left');
      label(ctx, '自分用・設定メモ', 102, 342, '31px ' + SANS, ICE, 'left');
      const gap = Math.min(70, (ROOM - sheet.height) / sheet.fields.length);
      let y = 454 + (ROOM - sheet.height - gap * sheet.fields.length) / 2 + gap / 2;
      for (const field of sheet.fields) {
        label(ctx, field.label, 114, y, 'bold 31px ' + SANS, ICE, 'left');
        ctx.fillStyle = 'rgba(220,240,255,.30)';
        const start = 146 + ctx.measureText(field.label).width;
        ctx.fillRect(start, y, 966 - start, 1.5);
        for (const line of field.lines) {
          y += ROW;
          label(ctx, line, 114, y, BODY, MOON, 'left');
        }
        y += MARGIN + gap;
      }
      label(ctx, (index + 1) + '  /  ' + pages.length, 540, 1752, '32px ' + SERIF);
      return ctx.canvas;
    });
  }

  function drawInvitationCode(ctx) {
    const qr = window.qrcode(0, 'Q');
    qr.addData(SURVEY);
    qr.make();
    const count = qr.getModuleCount();
    const cell = Math.floor(360 / (count + 8));
    const size = cell * (count + 8);
    const left = (WIDTH - size) / 2, top = 1500 - size / 2;
    // Four quiet modules, with integer pixels and no interpolation at every edge.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(left, top, size, size);
    ctx.fillStyle = '#030d20';
    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (qr.isDark(r, c)) ctx.fillRect(left + (4 + c) * cell, top + (4 + r) * cell, cell, cell);
      }
    }
  }

  async function invitation(summary) {
    const ctx = page(await assets());
    label(ctx, 'パートナーカード', 100, 264, '61px ' + SERIF, MOON, 'left');
    label(ctx, summary ? '診断結果' : 'あなたへの招待状', 540, 548, '36px ' + SANS, ICE);
    // Each of the three phrases in the quiz result gets its own line.
    const lines = summary ? summary.replace(/、/g, '、\n').split('\n') : ['あなたは、どんな人に', '心をひかれますか？'];
    ctx.font = '54px ' + SERIF;
    const longest = Math.max(...lines.map(line => ctx.measureText(line).width));
    const heading = Math.min(54, Math.floor(54 * 872 / longest)) + 'px ' + SERIF;
    lines.forEach((line, i) => {
      label(ctx, line, 540, 841 + (i - (lines.length - 1) / 2) * 96, heading);
    });
    ctx.fillStyle = 'rgba(220,240,255,.45)';
    ctx.fillRect(445, 1120, 190, 2);
    label(ctx, '5つの質問で、あなただけの一枚を。', 540, 1240, '41px ' + SERIF, ICE);
    drawInvitationCode(ctx);
    label(ctx, '読み取って、カードをつくる', 540, 1746, '32px ' + SANS);
    return ctx.canvas;
  }

  window.JpPoster = Object.freeze({ surveyUrl: SURVEY, portrait, privateCards, invitation });
})();
