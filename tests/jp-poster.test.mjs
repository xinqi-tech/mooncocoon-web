/**
 * @fileoverview 日区海报的无浏览器排版和隐私回归。
 * AI Context
 * - 用模拟画布记录 jp/who-i-love/poster.js 的绘制指令。
 * - 公共码与 vendor/qrcode-generator.js 编码的固定问卷地址逐格比对。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import qrcode from '../vendor/qrcode-generator.js';

const source = readFileSync(new URL('../jp/who-i-love/poster.js', import.meta.url), 'utf8');
const segments = new Intl.Segmenter('ja', { granularity: 'grapheme' });

function recordingCanvas() {
  const canvas = { texts: [], rects: [] };
  const ctx = {
    canvas,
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
