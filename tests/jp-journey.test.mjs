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
function browser({hash = '', height = 844, webgl = true, decode = () => Promise.resolve()} = {}) {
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
  const viewport = new EventTarget();
  const world = {
    document, location: {hash}, scrollY: 0, innerHeight: height, Event, performance,
    CSS: {supports: () => true}, WebGL2RenderingContext: webgl, Image: class { decode() { return decode(this.src); } },
    navigator: {},
    MutationObserver: class { observe() {} }, matchMedia: () => ({matches: true}),
    setTimeout(fn) { timers.add(fn); return fn; }, clearTimeout: fn => timers.delete(fn),
    requestAnimationFrame() {}, cancelAnimationFrame() {},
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
  return {world, find, frame, loads, length, timers};
}

test('初回表示と事前登録・FAQ・機能一覧への直リンクは重いシーンを読み込まない', () => {
  assert.match(home, /<iframe\b[^>]*id="journey-frame"[^>]*>/);
  assert.doesNotMatch(home, /<iframe\b[^>]*\bsrc=|<link\b[^>]*href="[^"]*attic\//);
  assert.match(home, /class="register-link" href="#preregister" aria-haspopup="dialog">事前登録<\/a>/);
  assert.match(home, /<dialog id="preregister"/);
  for (const hash of ['', '#preregister', '#faq', '#modules']) {
    const {world, frame, length, loads, find} = browser({hash});
    if (hash === '#faq' || hash === '#modules') world.scrollTo({top: length - 104});
    world.dispatchEvent(new Event('pageshow'));
    assert.deepEqual(loads, [], hash);
    assert.ok(frame.inert);
    assert.ok(!find('#hero').inert);
    if (hash) assert.ok(find('#loader').removed);
  }
});

test('スクロールで一度だけ読み込み、準備ができたら操作を渡す', async () => {
  const {world, frame, find, loads} = browser();
  world.scrollTo({top: 1});
  assert.deepEqual(loads, []);
  world.scrollTo({top: world.innerHeight});
  assert.deepEqual(loads, ['./attic/index.html?v=20270101-5']);
  assert.ok(frame.inert);
  let stopped = 0;
  frame.contentWindow = {journeyAPI: {getSound: () => false, cancel() {}, stop: () => stopped++}};
  frame.contentDocument = new EventTarget();
  frame.dispatchEvent(new Event('journey-ready'));
  assert.equal(frame.inert, true);
  await Promise.resolve();
  assert.equal(frame.inert, false);
  assert.equal(find('#hero').inert, true);
  world.scrollTo({top: 0});
  assert.equal(stopped, 1);
  assert.equal(find('#hero').inert, false);
  find('a[href="#character"]').click();
  assert.equal(frame.inert, false);
  assert.equal(loads.length, 1);
});

test('魂の画像は一度だけ先読みし、読み込み中は空の役柄を選択させない', async () => {
  const requests = [];
  let release;
  const {world, frame, find} = browser({decode(src) {
    requests.push(src);
    if (src.endsWith('soulArt.png')) return new Promise(resolve => { release = resolve; });
    return Promise.resolve();
  }});
  world.dispatchEvent(new Event('load'));
  assert.ok(requests.some(src => src.endsWith('reservation-button.png')));
  find('a[href="#character"]').click();
  frame.contentWindow = {journeyAPI: {getSound: () => false, cancel() {}}};
  frame.contentDocument = new EventTarget();
  frame.dispatchEvent(new Event('journey-ready'));
  assert.ok(frame.inert);
  assert.equal(find('.journey-wait').hidden, false);
  find('a[href="#day"]').click();
  assert.equal(frame.inert, false);
  find('a[href="#character"]').click();
  assert.ok(frame.inert);
  release();
  await Promise.resolve();
  assert.equal(frame.inert, false);
  assert.equal(requests.filter(src => src.endsWith('soulArt.png')).length, 1);
});

test('魂の画像がないときは対応する紹介へ戻り、直接予約と省データでは先読みしない', async () => {
  for (const hash of ['#preregister', '']) {
    const {world, frame} = browser({hash});
    world.navigator.connection = {saveData: !hash};
    world.dispatchEvent(new Event('load'));
    assert.ok(!frame.soulArt);
  }
  const {frame, find} = browser({decode: src => src.endsWith('soulArt.png') ? Promise.reject() : Promise.resolve()});
  find('a[href="#character"]').click();
  await Promise.resolve();
  assert.ok(frame.removed);
  assert.ok(find('#character').scrolled);
});

test('三つの索引は対応するシーンに移動し、逆スクロールでも現在地が変わる', () => {
  const {world, find, frame} = browser();
  const child = {...world, parent: world, startDay() {}, reduced: true};
  child.window = child;
  runInNewContext(source('attic/timeline.js'), child);
  const links = ['character', 'day', 'together'].map(id => find('a[href="#' + id + '"]'));
  const at = index => child.distanceAt([1, 3, 7][index]) * .82 * world.innerHeight;
  const check = index => assert.deepEqual(links.map(link => link.hasAttribute('aria-current')),
    links.map((_, i) => i === index));
  for (const i of [2, 1, 0, 2]) {
    links[i].click();
    assert.ok(Math.abs(world.scrollY - at(i)) < 1);
    check(i);
  }
  world.scrollTo({top: at(1)});
  check(1);
  frame.dispatchEvent(new Event('journey-error'));
  assert.ok(find('#day').scrolled);
  check(-1);
});

test('アドレスバーや画面の回転で高さが変わっても同じシーンにいる', () => {
  const {world, find} = browser();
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

test('WebGL 非対応・初期化エラー・タイムアウトでも既存の機能紹介と予約を利用できる', () => {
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
    assert.ok(find('#character').scrolled);
    assert.ok(!find('#hero').inert);
    assert.ok(!find('html').classList.contains('journey-on'));
  }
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

test('終幕をキーボードで抜けたときに到着する紹介セクションがある', () => {
  const target = source('attic/dusk.js').match(/parent\.document\.getElementById\('([^']+)'\)\.scrollIntoView/);
  assert.equal(target?.[1], 'modules');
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
