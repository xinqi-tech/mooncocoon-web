/**
 * @fileoverview 日区海报的无浏览器排版和隐私回归。
 * AI Context
 * - 用模拟画布记录 jp/who-i-love/poster.js 的绘制指令。
 * - 使用 model.js 的实际人物表检查日文资料和原版立绘，不读取编辑器私稿。
 * - 公共码与 vendor/qrcode-generator.js 编码的固定问卷地址逐格比对。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import quiz from '../jp/who-i-love/model.js';
import qrcode from '../vendor/qrcode-generator.js';

const source = readFileSync(new URL('../jp/who-i-love/poster.js', import.meta.url), 'utf8');
const segments = new Intl.Segmenter('ja', { granularity: 'grapheme' });

function recordingCanvas() {
  const canvas = { texts: [], rects: [], images: [] };
  const ctx = {
    canvas,
    createLinearGradient() { return { addColorStop() {} }; },
    createRadialGradient() { return { addColorStop() {} }; },
    beginPath() {}, ellipse() {}, arc() {}, stroke() {}, fill() {},
    drawImage(image, ...size) { canvas.images.push([image.src, ...size]); },
    strokeRect() {},
    fillRect(...rect) { canvas.rects.push(rect); },
    fillText(value, x, y) { canvas.texts.push({ value, x, y }); },
    measureText(value) { return { width: [...segments.segment(value)].length * parseFloat(this.font.replace('bold ', '')) }; }
  };
  canvas.getContext = () => ctx;
  return canvas;
}

function fixture() {
  // File previews have no trusted images. Text export must still work.
  const window = { qrcode };
  const document = { baseURI: 'file:///jp/who-i-love/', createElement: recordingCanvas };
  runInNewContext(source, { window, document, location: { origin: 'null' }, URL });
  return window.JpPoster;
}

function portraitFixture(available = true) {
  const origin = 'https://example.test';
  const document = { baseURI: origin + '/jp/who-i-love/', createElement: recordingCanvas };
  const window = { JpQuiz: quiz };
  class Image {
    naturalWidth = 1080;
    naturalHeight = 1919;
    width = 320;
    height = 568;
    set src(value) {
      this.url = value;
      if (available) this.onload();
      else this.onerror();
    }
    get src() { return this.url; }
  }
  runInNewContext(source, { window, document, location: { origin }, Image, URL, setTimeout, clearTimeout });
  return window.JpPoster;
}

test('all Japanese result cards use the original portrait at natural size without private fields or import codes', async () => {
  const poster = portraitFixture();
  for (const person of Object.values(quiz.people)) {
    const canvas = await poster.portrait({ ...person, name: '私の名前', line: '秘密の台詞', qrImage: 'private.png' });
    assert.deepEqual([canvas.width, canvas.height], [1080, 1920]);
    const url = new URL(person.image, 'https://example.test/jp/who-i-love/');
    assert.deepEqual(canvas.images, [[url.href, 0, 28, 1080, 1919]]);
    assert.ok(canvas.rects.every(([, , w, h]) => w !== h));
    const text = canvas.texts.map(t => t.value).join('');
    for (const detail of ['あなたの心に響く人', person.name, person.archetype, person.job, person.age + '歳',
      person.quoted ? '「' + person.line + '」' : person.line, 'LunaKoru', person.analysisTitle]) {
      assert.ok(text.includes(detail), detail);
    }
    assert.doesNotMatch(text, /秘密の台詞|私の名前|月光茧|导入|QR/);
    assert.ok(canvas.texts.every(({ y }) => y < 1470 || y > 1524));
  }
});

test('a missing or untrusted illustration fails instead of exporting a blank or unrelated card', async () => {
  const person = Object.values(quiz.people)[0];
  const poster = portraitFixture();
  await assert.rejects(poster.portrait(null), /見つかりません/);
  for (const image of ['https://example.org/p.webp', '../../who-i-love/assets/../private.webp', 'code.png']) {
    await assert.rejects(poster.portrait({ ...person, image }), /見つかりません/);
  }
  await assert.rejects(portraitFixture(false).portrait(person), /読み込めません/);
});

test('private notes preserve graphemes, punctuation, newlines and long fields across pages', async () => {
  const poster = fixture();
  const family = '👩‍👩‍👦';
  const text = '月'.repeat(20) + family + '花。';
  const lines = Array.from({ length: 38 }, (_, i) => '行' + i);
  const pages = await poster.privateCards([
    { label: '性格', value: text + '\n\n' + lines.join('\n') },
    { label: '話し方', value: '「やっほー」<tag>' }
  ]);
  assert.ok(pages.length >= 3);
  const body = [];
  for (const [index, canvas] of pages.entries()) {
    assert.equal(canvas.width, 1080);
    assert.equal(canvas.height, 1920);
    const texts = canvas.texts.map(t => t.value);
    assert.ok(texts.includes('自分用・設定メモ'));
    assert.ok(texts.includes((index + 1) + '  /  ' + pages.length));
    assert.equal(canvas.rects.some(([, , w, h]) => w === h), false);
    for (const { value, x, y } of canvas.texts) {
      if (x === 114 && !value.startsWith('性格') && value !== '話し方') {
        assert.ok(y > 352 && y < 1700);
        body.push(value);
      }
    }
  }
  assert.deepEqual(body, ['月'.repeat(20) + family, '花。', '', ...lines, '「やっほー」<tag>']);
  assert.equal((await poster.privateCards([])).length, 0);
});

test('every field is preserved for a full profile with Japanese text at all length limits', async () => {
  const rows = [20, 20, 80, 80, 80, 80, 80, 100, 60, 80, 80].map((limit, i) => ({
    label: '設定' + i, value: String.fromCharCode(0x4e00 + i).repeat(limit)
  }));
  const pages = await fixture().privateCards(rows);
  const drawn = Array.from(pages).flatMap(page => page.texts.filter(t => t.x === 114).map(t => t.value));
  assert.equal(drawn.join(''), rows.map(r => r.label + r.value).join(''));
});

test('sharing uses a fresh canvas and only encodes the Japanese quiz, with or without a result', async () => {
  const poster = fixture();
  await poster.privateCards([{ label: '名前', value: '秘密の呼び名' }]);
  const qr = qrcode(0, 'Q');
  qr.addData('https://www.lunakoru.com/jp/who-i-love/');
  qr.make();
  for (const summary of ['あなたが心をひかれるのは、まず話を聞いてくれて、何気ないひと言も覚えている人。', '']) {
    const canvas = await poster.invitation(summary);
    const text = canvas.texts.map(t => t.value).join('');
    assert.doesNotMatch(text, /自分用|秘密の呼び名/);
    assert.equal(text.includes('診断結果'), Boolean(summary));
    assert.ok(text.includes(summary || 'あなたへの招待状'));
    const [left, top, size] = canvas.rects.find(([, , w, h]) => w === h);
    const n = qr.getModuleCount(), cell = size / (n + 8);
    assert.ok(Number.isInteger(cell) && cell > 0);
    const expected = [];
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (qr.isDark(r, c)) expected.push([left + (4 + c) * cell, top + (4 + r) * cell, cell, cell]);
      }
    }
    assert.deepEqual(canvas.rects.filter(([, , w, h]) => w === cell && h === cell), expected);
  }
});

test('extreme line breaks use the copy fallback instead of exhausting mobile canvas memory', async () => {
  const rows = Array.from({length: 5}, () => ({ label: '設定', value: '月\n'.repeat(38) }));
  await assert.rejects(fixture().privateCards(rows), /コピー/);
});
