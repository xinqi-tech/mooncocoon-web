import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const source = file => readFileSync(new URL('../jp/' + file, import.meta.url), 'utf8');
const home = source('index.html');
const host = source('journey.js');

test('日本の公式ドメインで広告パラメータと登録先を保ったまま予約できる', () => {
  const script = home.match(/<script>([\s\S]+?)<\/script>/)[1];
  function targets(url) {
    const urls = [];
    const location = new URL(url);
    location.replace = value => urls.push(new URL(value, url).href);
    runInNewContext(script, {location});
    return urls;
  }
  const link = 'https://www.lunakoru.com/jp/?utm_source=x&c=1%2B2#preregister';
  for (const base of ['https://lunakoru.com/jp/', 'https://lunakoru.com/jp',
    'http://www.lunakoru.com/jp/', 'https://www.lunakoru.com/jp']) {
    assert.deepEqual(targets(base + '?utm_source=x&c=1%2B2#preregister'), [link]);
  }
  for (const url of [link, 'http://localhost:8770/jp/', 'https://lunakoru.com.invalid/jp/']) {
    assert.deepEqual(targets(url), []);
  }
});

// Run the shipping handlers. The simulated browser records frame requests and
// scroll destinations without loading video, WebGL or mail services.
function browser({hash = '', height = 844, webgl = true, saveData = false, decode = () => Promise.resolve()} = {}) {
  const nodes = new Map(), loads = [], timers = new Set();
  function find(selector) {
    if (nodes.has(selector)) return nodes.get(selector);
    const classes = new Set(), attrs = new Map();
    const node = Object.assign(new EventTarget(), {
      querySelector: find, querySelectorAll: () => [],
      classList: Object.assign(classes, {
        toggle(key, on) { if (on) classes.add(key); else classes.delete(key); },
        remove: key => classes.delete(key), contains: key => classes.has(key)
      }),
      style: {setProperty(key, value) { this[key] = value; }},
      setAttribute: (key, value) => attrs.set(key, value),
      hasAttribute: key => attrs.has(key),
      remove() { this.removed = true; },
      removeAttribute: key => attrs.delete(key),
      getBoundingClientRect: () => ({top:0,bottom:0}),
      scrollIntoView() { this.scrolled = true; },
      pause() { this.paused = true; },
      click() { this.dispatchEvent(new Event('click', {cancelable: true})); }
    });
    nodes.set(selector, node);
    return node;
  }
  const document = Object.assign(find('document'), {
    documentElement: find('html'), body: find('body'), getElementById: id => find('#' + id)
  });
  const viewport = new EventTarget(), frames = [];
  const world = {
    document, location: {hash}, scrollY: 0, innerHeight: height, Event, performance,
    CSS: {supports: () => true}, WebGL2RenderingContext: webgl, Image: class { decode() { return decode(this.src); } },
    navigator: {connection: {saveData}},
    MutationObserver: class { observe() {} }, matchMedia: () => ({matches: true}),
    setTimeout(fn, delay) { fn.delay = delay; timers.add(fn); return fn; }, clearTimeout: fn => timers.delete(fn),
    requestAnimationFrame(callback) { frames.push(callback); },
    addEventListener: viewport.addEventListener.bind(viewport),
    dispatchEvent: viewport.dispatchEvent.bind(viewport),
    scrollTo({top}) { world.scrollY = top; viewport.dispatchEvent(new Event('scroll')); }
  };
  world.window = world;
  const journey = find('#journey'), frame = find('#journey-frame');
  journey.firstElementChild = {clientHeight: height};
  Object.defineProperty(frame, 'src', {
    set(src) { loads.push(src); frame.setAttribute('src', src); }
  });
  runInNewContext(host, world);
  const length = journey.style['--journey-length'] * height;
  journey.offsetHeight = length;
  function ready(api = {}) {
    frame.contentWindow = {journeyAPI: {getSound: () => false, cancel() {}, stop() {}, ...api}};
    frame.contentDocument = new EventTarget();
    frame.dispatchEvent(new Event('journey-ready'));
  }
  function paint() {
    for (let i = 1; i <= 10; i++) {
      for (const callback of frames.splice(0)) callback(performance.now() + i * 100);
    }
  }
  return {world, find, frame, loads, length, timers, ready, paint};
}

test('事前登録・FAQへの直リンクは演出を先読みしない', () => {
  assert.match(home, /<iframe\b[^>]*id="journey-frame"[^>]*>/);
  assert.doesNotMatch(home, /<iframe\b[^>]*\bsrc=|<link\b[^>]*href="[^"]*attic\//);
  assert.match(home, /class="register-link" href="#preregister" aria-haspopup="dialog">事前登録<\/a>/);
  assert.match(home, /<dialog id="preregister"/);
  for (const hash of ['#preregister', '#faq']) {
    const {world, frame, length, loads, find} = browser({hash});
    if (hash === '#faq') world.scrollTo({top: length - 104});
    world.dispatchEvent(new Event('pageshow'));
    assert.deepEqual(loads, [], hash);
    assert.ok(frame.inert);
    assert.ok(!find('#hero').inert);
    assert.ok(find('#loader').removed);
  }
});

test('初回は画像と最初の描画を両方待ち、二つ目の読み込み画面を出さない', async () => {
  assert.doesNotMatch(home, /journey-wait|物語を読み込んでいます/);
  for (const imageFirst of [true, false]) {
    let release;
    const {world, frame, find, loads, ready, paint} = browser({decode: src =>
      src.endsWith('reservation-button.png') ? new Promise(resolve => { release = resolve; }) : Promise.resolve()});
    assert.equal(loads.length, 1);
    assert.match(loads[0], /^\.\/attic\/index\.html\?v=[\w.-]+$/);
    assert.equal(frame.soulArt.src, './attic/soulArt.png');
    assert.ok(frame.inert);
    let stopped = 0;
    const scene = () => ready({stop: () => stopped++});
    (imageFirst ? release : scene)();
    await Promise.resolve();
    paint();
    assert.ok(!find('#loader').classList.has('is-done'));
    assert.ok(+find('#loaderNum').textContent < 100);
    (imageFirst ? scene : release)();
    await Promise.resolve();
    paint();
    assert.ok(find('#loader').classList.has('is-done'));
    assert.equal(+find('#loaderNum').textContent, 100);
    assert.ok(frame.inert);
    world.scrollTo({top: world.innerHeight});
    assert.equal(frame.inert, false);
    assert.ok(find('#hero').inert);
    world.scrollTo({top: 0});
    assert.equal(stopped, 1);
    assert.equal(find('#hero').inert, false);
    find('a[href="#character"]').click();
    assert.equal(loads.length, 1);
  }
});

test('トップ画像だけが応答しない場合は期限後に解除し、遅い画像が戻っても二度開かない', async () => {
  let release;
  const {world, find, timers, ready, paint} = browser({decode: src =>
    src.endsWith('reservation-button.png') ? new Promise(resolve => { release = resolve; }) : Promise.resolve()});
  await Promise.resolve();
  ready();
  paint();
  assert.ok(!find('#loader').classList.has('is-done'));
  world.document.hidden = true;
  world.document.dispatchEvent(new Event('visibilitychange'));
  assert.ok(![...timers].some(timer => timer.delay > 10000));
  world.document.hidden = false;
  world.document.dispatchEvent(new Event('visibilitychange'));
  [...timers].find(timer => timer.delay > 15000)();
  paint();
  assert.ok(find('#loader').classList.has('is-done'));
  release();
  await Promise.resolve();
  paint();
  assert.equal([...timers].filter(timer => timer.delay === 300).length, 1);
});

test('バックグラウンドで描画が止まっても演出の制限時間を消費しない', async () => {
  const {world, frame, timers, ready, paint, find} = browser();
  await Promise.resolve();
  assert.ok([...timers].some(timer => timer.delay === 15000));
  world.document.hidden = true;
  world.document.dispatchEvent(new Event('visibilitychange'));
  assert.ok(![...timers].some(timer => timer.delay > 10000));
  world.document.hidden = false;
  world.document.dispatchEvent(new Event('visibilitychange'));
  ready();
  paint();
  assert.ok(!frame.removed);
  assert.ok(find('#loader').classList.has('is-done'));
  assert.ok(![...timers].some(timer => timer.delay > 10000));
});

test('画像のデコードと描画フレームの後でのみプレイヤーが準備完了を通知する', async () => {
  for (const fail of [false, true]) {
    const events = [], frames = [];
    let start;
    const frame = Object.assign(new EventTarget(), {id:'journey-frame',
      soulArt:{async decode() { events.push('decode'); if (fail) throw new Error('image'); }}});
    for (const name of ['ready', 'error']) frame.addEventListener('journey-' + name, () => events.push(name));
    const child = {
      frameElement:frame, innerHeight:844, matchMedia:()=>({matches:false}), Event, performance,
      document:{addEventListener(){}}, moonShow:{}, jewels:{draw(n) { events.push('draw ' + n); }},
      requestAnimationFrame:fn=>frames.push(fn),
      addEventListener(name, fn) { if (name === 'DOMContentLoaded') start = fn; }
    };
    child.window = child;
    runInNewContext(source('attic/player.js'), child);
    const done = start();
    await new Promise(resolve => setImmediate(resolve));
    if (!fail) {
      assert.deepEqual(events, ['decode']);
      frames.shift()();
      await new Promise(resolve => setImmediate(resolve));
      assert.deepEqual(events, ['decode','draw 1']);
      frames.shift()();
    }
    await done;
    assert.deepEqual(events, fail ? ['decode','error'] : ['decode','draw 1','ready']);
  }
});

test('省データでは訪問だけで演出を取得せず、準備が整うまではトップを表示する', async () => {
  const {frame, find, loads, ready, paint} = browser({saveData:true});
  await Promise.resolve();
  paint();
  assert.ok(find('#loader').classList.has('is-done'));
  assert.deepEqual(loads, []);
  find('a[href="#character"]').click();
  assert.equal(loads.length, 1);
  assert.equal(find('#hero').style['--hero-opacity'], 1);
  assert.ok(frame.inert);
  ready();
  assert.equal(frame.inert, false);
  assert.equal(find('#hero').style['--hero-opacity'], 0);
});

test('初回の描画に失敗しても予約でき、遅れて届いた完了通知を無視する', async () => {
  const {frame, find, ready, paint} = browser();
  frame.dispatchEvent(new Event('journey-error'));
  await Promise.resolve();
  paint();
  ready();
  assert.ok(frame.removed);
  assert.ok(find('#loader').classList.has('is-done'));
  assert.ok(!find('#hero').inert);
  assert.ok(!find('#site-header').inert);
  assert.ok(!find('html').classList.contains('journey-on'));
});

test('三つの索引は対応するシーンに移動し、逆スクロールでも現在地が変わる', () => {
  const {world, find, frame, ready} = browser();
  ready();
  const child = {...world, parent: world, startDay() {}, reduced: true};
  child.window = child;
  runInNewContext(source('attic/timeline.js'), child);
  const links = ['character', 'day', 'together'].map(id => find('a[href="#' + id + '"]'));
  const at = index => child.distanceAt([1, 3, 7][index]) * .82 * world.innerHeight;
  const check = index => assert.deepEqual(links.map(link => link.hasAttribute('aria-current')),
    links.map((_, i) => i === index));
  for (const i of [2, 1, 0, 2]) {
    links[i].click();
    const anchor = find(['#character', '#day', '#together'][i]);
    const top = parseFloat(anchor.style['--chapter-top']) * find('#journey').offsetHeight / 100;
    assert.ok(Math.abs(top - at(i)) < 1);
    assert.ok(Math.abs(world.scrollY - at(i)) < 1);
    check(i);
  }
  world.scrollTo({top: at(1)});
  check(1);
  frame.dispatchEvent(new Event('journey-error'));
  assert.equal(world.scrollY, 0);
  assert.ok(!find('#hero').inert);
  check(-1);
});

test('アドレスバーや画面の回転で高さが変わっても同じシーンにいる', () => {
  const {world, find, ready} = browser();
  ready();
  const position = 17719 / 844;
  world.scrollTo({top: 17719});
  for (const height of [760,390,844]) {
    find('#journey').firstElementChild.clientHeight = height;
    world.dispatchEvent(new Event('resize'));
    assert.ok(Math.abs(world.scrollY - height * position) < 1);
    assert.ok(find('#hero').inert);
  }
});

test('最初のシーンと最終シーンの位置が親画面のスクロール範囲と一致する', () => {
  for (const height of [568, 844, 1080]) {
    const {world, find, frame, length} = browser({height});
    find('.scroll-hint').click();
    const first = world.scrollY;
    frame.id = 'journey-frame';
    const child = {...world, parent: world, frameElement: frame};
    child.window = child;
    runInNewContext(source('attic/timeline.js') + '\n' + source('attic/player.js'), child);
    child.go(1);
    assert.equal(world.scrollY, first);
    child.go(11);
    assert.ok(Math.abs(length - height - world.scrollY) < 1);
    // The final call to action must reuse the host registration dialog.
    let clicked = 0;
    find('#hero .register-link').addEventListener('click', () => clicked++);
    child.register({target: {closest: selector => selector === 'a[href="#preregister"]'}, preventDefault() {}});
    assert.equal(clicked, 1);
  }
});

function dayTransition(reduced = false) {
  const {world, find} = browser();
  const child = {...world, parent: world, reduced, startDay() {}};
  child.window = child;
  runInNewContext(source('attic/timeline.js'), child);
  return (beat, now) => {
    child.dayFilm.show(beat, now);
    const {visibility, opacity} = find('#dayPrelude').style;
    return {visible: visibility === 'visible' && +opacity > 0, blocked: find('#dayLayer').inert};
  };
}

test('着せ替えから朝に跳んでも一拍だけ章題を読み、時計を操作できる', () => {
  const show = dayTransition();
  show(2, 100);
  assert.deepEqual(show(3, 150), {visible: true, blocked: true});
  assert.equal(show(3, 1390).visible, true);
  assert.deepEqual(show(3, 2300), {visible: false, blocked: false});
  assert.equal(show(2.5, 2450).visible, true);
  assert.equal(show(2, 2500).visible, false);
  assert.equal(show(3, 2650).visible, true);
  assert.deepEqual(show(3.2, 2700), {visible: false, blocked: false});
  assert.equal(show(3, 2800).visible, false);
});

test('読み込み中に朝まで進んだ場合だけ章題を補い、日中の復帰を遮らない', () => {
  const show = dayTransition();
  assert.deepEqual(show(3, 4000), {visible: true, blocked: true});
  assert.deepEqual(show(3, 6100), {visible: false, blocked: false});
  const resume = dayTransition();
  assert.deepEqual(resume(4, 4000), {visible: false, blocked: false});
  assert.equal(resume(3, 4500).visible, false);
});

test('動きを減らす設定では章題を表示したまま時計を操作できる', () => {
  const show = dayTransition(true);
  show(2, 100);
  assert.deepEqual(show(3, 6000), {visible: true, blocked: false});
  assert.equal(show(3.2, 6100).visible, false);
});

test('WebGL 非対応・初期化エラー・タイムアウトでもトップの予約と FAQ を利用できる', () => {
  const unsupported = browser({webgl: false});
  unsupported.world.scrollTo({top: 1000});
  assert.deepEqual(unsupported.loads, []);
  assert.ok(!unsupported.find('html').classList.contains('journey-on'));
  for (const failure of ['error', 'timeout']) {
    const {world, find, frame, timers} = browser({hash: '#hero'});
    world.scrollTo({top: 900});
    if (failure === 'error') frame.dispatchEvent(new Event('journey-error'));
    else for (const timer of [...timers]) timer();
    assert.ok(frame.removed);
    assert.equal(world.scrollY, 0);
    assert.ok(!find('#hero').inert);
    assert.ok(!find('html').classList.contains('journey-on'));
  }
});

test('FAQ を読んでいるときに演出が失敗しても先頭まで戻らない', () => {
  const {world, find, frame, length} = browser();
  const track = find('#journey');
  Object.defineProperty(track, 'offsetHeight', {
    get: () => find('html').classList.contains('journey-on') ? length : world.innerHeight
  });
  world.scrollTo({top: length - 76});
  frame.dispatchEvent(new Event('journey-error'));
  assert.equal(world.scrollY, world.innerHeight - 76);
});

test('物語の紹介はその場で切り替わり、試し読みや分岐を開かない', () => {
  const gallery = source('attic/storyPassage.js');
  assert.match(gallery, /ArrowLeft/);
  assert.match(gallery, /ArrowRight/);
  assert.match(gallery, /onpointermove/);
  assert.doesNotMatch(gallery, /storyReply|storyLibrary|sp-trial|onclick|Enter['"]/);
});

test('途中で止めた場面転換だけをスクロール方向に合わせて完了する', () => {
  const jumps = [];
  const child = {
    matchMedia: () => ({matches:false}), document:{querySelector:()=>null,addEventListener(){}},
    frameElement: {id:'journey-frame'},
    addEventListener(){}, innerHeight:900, $(){}, dayFilm:{load(){}}, distanceAt: n => n
  };
  child.window = child.parent = child;
  child.scrollTo = ({top}) => jumps.push(Math.round(top / (.82*900) * 10)/10);
  runInNewContext(source('attic/player.js'), child);
  for (const n of [.48, 1, 2.4, 4.2, 6.5, 7.3, 7.91, 8, 7.91, 6.5, 2.4, .48]) {
    child.settle(n, 0);
    child.settle(n, 700);
  }
  assert.deepEqual(jumps,[1,3,7,8,7.8,6,2,0]);
});

test('着せ替えは完成画像だけを読み込み、前のリクエストが遅れても選択を上書きしない', async () => {
  const images = [], surface = {dataset: {}};
  class Picture {
    constructor() { this.naturalWidth = 4080; this.naturalHeight = 2720; images.push(this); }
    async decode() {}
    removeAttribute() {}
  }
  const context = {Image: Picture};
  runInNewContext(source('attic/portrait.js').replace('export function', 'function'), context);
  const actor = context.createPortrait({getContext: () => ({drawImage() {}, clearRect() {}})}, surface, () => {});
  const fit = {role: 1, hair: 2, outfit: 3, color: 4};
  actor.select(fit);
  const slow = images[0].onload();
  actor.select({...fit, color: 8});
  await images[1].onload();
  await slow;
  assert.deepEqual(images.map(i => i.src), ['./frames/hd-1234.webp', './frames/hd-1238.webp']);
  assert.equal(surface.dataset.rendered, '1238');
  assert.ok(actor.draw(1, true, 1));
  assert.equal(actor.draw(1, true, 2), false);
  actor.select(fit);
  images[2].onerror();
  actor.retry(fit);
  assert.equal(images[3].src, './frames/hd-1234.webp');
  await images[3].onload();
  assert.equal(surface.dataset.rendered, '1234');
});

test('終幕からキーボードで直接 FAQ へ進める', () => {
  const target = source('attic/dusk.js').match(/parent\.document\.getElementById\('([^']+)'\)\.scrollIntoView/);
  assert.equal(target?.[1], 'faq');
  assert.ok(home.includes('id="' + target[1] + '"'));
});

test('配楽は再生後にだけ読み込み、遅い音源は後の章やミュートを上書きしない', async () => {
  const audio = Object.assign(new EventTarget(), {paused: true});
  const requests = new Map(), started = [];
  const node = () => ({connect(other) { return other; }});
  let master;
  class AudioContext {
    createGain() {
      const gain = {setTargetAtTime(value) { this.value = value; }};
      master ??= gain;
      return {...node(), gain};
    }
    createMediaElementSource() { return node(); }
    createBufferSource() {
      return {...node(), start() { started.push(this.buffer); }, stop() {}};
    }
    decodeAudioData(name) { return name; }
    resume() { return Promise.resolve(); }
  }
  const window = {AudioContext};
  const fetch = url => new Promise(resolve => requests.set(url.split('/').pop(),
    () => resolve({ok: true, arrayBuffer: () => url.split('/').pop()})));
  runInNewContext(source('score.js'), {window, fetch, performance, document: {hidden: false}});
  const score = window.createJourneyScore(audio);
  const flush = () => new Promise(resolve => setImmediate(resolve));
  score.move('character');
  assert.equal(requests.size, 0);
  score.unlock();
  audio.paused = false;
  audio.dispatchEvent(new Event('play'));
  score.move('day');
  requests.get('pick-0.mp3')();
  await flush();
  requests.get('mirror-bgm.mp3')();
  await flush();
  assert.deepEqual(started, ['pick-0.mp3']);
  score.move('media');
  assert.equal(master.value, 0);
  score.move('together');
  audio.paused = true;
  audio.dispatchEvent(new Event('pause'));
  requests.get('pick-1.mp3')();
  await flush();
  assert.equal(master.value, 0);
  assert.deepEqual(started, ['pick-0.mp3']);
  audio.paused = false;
  audio.dispatchEvent(new Event('play'));
  await flush();
  assert.equal(master.value, 1);
  assert.deepEqual(started, ['pick-0.mp3', 'pick-1.mp3']);
});
