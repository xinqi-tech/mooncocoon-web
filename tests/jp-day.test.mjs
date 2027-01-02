// Exercise the JP scroll timeline with the same ready marker and play
// toggle as the private day scene. No rendering assets are needed here.
import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';

const timeline = readFileSync(new URL('../jp/attic/timeline.js', import.meta.url), 'utf8');
function fixture(reduced = false) {
  const nodes = new Map();
  function getElementById(id) {
    if (!nodes.has(id)) nodes.set(id, Object.assign(new EventTarget(), {
      style: { setProperty() {} }, dataset: {}
    }));
    return nodes.get(id);
  }
  const outer = new EventTarget(), inner = new EventTarget();
  const document = { getElementById, querySelector: () => null, documentElement: {style: {}} };
  const stage = {
    reduced, document, startDay: frame => frame.dispatchEvent(new Event('load')),
    addEventListener: outer.addEventListener.bind(outer)
  };
  stage.window = stage.parent = stage;
  const frame = getElementById('dayPlayer');
  frame.contentWindow = inner;
  frame.contentDocument = document;
  const calls = [];
  inner.pauseJourney = () => calls.push('pause');
  getElementById('play').click = () => calls.push('play');
  runInNewContext(timeline, stage);
  return { film: stage.dayFilm, show: stage.dayFilm.show, actor: getElementById('world').dataset,
    inner, outer, calls };
}

test('朝の章題と実際の描画が終わってから一度だけ再生する', () => {
  const {show, actor, calls} = fixture();
  show(2, 10);
  show(3, 50);
  show(3, 2300);
  actor.actor = 'baked';
  show(3, 2500);
  assert.deepEqual(calls, []);
  show(3, 3000);
  show(3.02, 3700);
  show(6, 60000);
  assert.deepEqual(calls, ['play']);
});

test('時刻指定・操作・中断・逆スクロール後に勝手に再生しない', () => {
  for (const intent of ['pointerdown','keydown','click','touchstart','suspend','navigate','reverse','skip']) {
    const {show, actor, calls, inner, outer, film} = fixture();
    actor.actor = 'baked';
    show(3, 100);
    if (intent === 'suspend') film.interrupt();
    else if (intent === 'navigate') outer.dispatchEvent(new Event('lk-navigate'));
    else if (intent === 'reverse') show(2.9, 150);
    else if (intent === 'skip') show(4.5, 150);
    else inner.dispatchEvent(new Event(intent));
    show(3, 2900);
    show(3, 3500);
    assert.ok(!calls.includes('play'), intent);
  }
});

test('朝に滑り込むときは慣性を待ち、明示的な再訪だけもう一度再生する', () => {
  const {show, actor, calls, outer} = fixture();
  actor.actor = 'baked';
  show(2.52, 100);
  outer.dispatchEvent(new Event('wheel'));
  show(3, 2300);
  assert.deepEqual(calls, ['pause']);
  show(3, 2600);
  show(7, 3000);
  show(6, 3200);
  show(3, 3600);
  show(3, 6000);
  assert.deepEqual(calls, ['pause', 'play']);
  show(2, 6500);
  show(3, 6700);
  show(3, 9200);
  assert.deepEqual(calls, ['pause', 'play', 'play']);
});

test('動きを減らす設定と読み込み失敗時は自動再生しない', () => {
  for (const reduced of [true, false]) {
    const {show, actor, calls} = fixture(reduced);
    actor.actor = reduced ? 'baked' : 'failed';
    show(3, 100);
    show(3, 3000);
    assert.deepEqual(calls, []);
  }
});

test('入場時にヘッダーから音声を同期しても朝の再生は始まる', () => {
  const {show, actor, inner, calls} = fixture();
  actor.actor = 'baked';
  show(3, 100);
  // The host calls the inner sound button's click() to mirror an enabled BGM.
  inner.id = 'sound';
  inner.dispatchEvent(new Event('click'));
  show(3, 3000);
  assert.deepEqual(calls, ['play']);
});

test('FAQ へ直接移動した後に彼の一日を選ぶと朝から再生する', () => {
  const {film, show, actor, calls} = fixture();
  actor.actor = 'baked';
  show(3, 100);
  show(3, 2500);
  show(3.05, 3100);
  // The host stops ticking past the last scene, skipping the gallery.
  film.leave();
  assert.equal(film.active, false);
  show(3, 4500);
  show(3, 5200);
  assert.deepEqual(calls, ['play']);
  show(3, 7100);
  assert.deepEqual(calls, ['play','play']);
});
