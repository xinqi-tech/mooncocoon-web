/* Only the first two hero images drive first paint. The interactive film,
   portrait animations and audio are independent of direct registration. */
(() => {
  'use strict';
  const loader = document.getElementById('loader');
  if (location.hash || scrollY > 0) {
    loader.remove();
    return;
  }
  const ring = document.getElementById('loaderRingFill');
  const light = document.getElementById('loaderProgressLight');
  const counter = document.getElementById('loaderNum');
  const start = performance.now();
  const minTime = matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 350;
  let last = start, target = 0, shown = 0, complete = false, raf;
  const timer = setTimeout(finish, 4500);

  function paint(value) {
    const angle = value * 2 * Math.PI;
    counter.textContent = Math.round(100 * value);
    loader.setAttribute('aria-valuenow', counter.textContent);
    ring.setAttribute('stroke-dashoffset', 289.03 * (1 - value));
    light.setAttribute('x', 36 + 46 * Math.cos(angle));
    light.setAttribute('y', 36 + 46 * Math.sin(angle));
  }
  function finish() {
    if (complete) return;
    complete = true;
    clearTimeout(timer);
    cancelAnimationFrame(raf);
    paint(1);
    loader.classList.add('is-done');
    setTimeout(() => loader.remove(), 300);
  }
  function tick(now) {
    const elapsed = Math.min(100, Math.max(0, now - last));
    last = now;
    shown += (target - shown) * (1 - Math.exp(-elapsed / 70));
    paint(shown);
    if (shown > .995 && now - start >= minTime) finish();
    else raf = requestAnimationFrame(tick);
  }

  loader.hidden = false;
  for (const src of [document.querySelector('.hero-logo').src, '../images/banner_bg.webp']) {
    const image = new Image();
    image.onload = image.onerror = () => { target += .5; };
    image.src = src;
  }
  raf = requestAnimationFrame(tick);
})();

(() => {
  'use strict';
  const root = document.documentElement;
  const journey = document.getElementById('journey');
  const frame = document.getElementById('journey-frame');
  const waiting = journey.querySelector('.journey-wait');
  const header = document.getElementById('site-header');
  const hero = document.getElementById('hero');
  const bgm = header.querySelector('[data-bgm-audio]');
  const sound = header.querySelector('[data-bgm-toggle]');
  const arrow = hero.querySelector('.scroll-hint');
  const modules = header.querySelector('a[href="#modules"]');
  const dialogs = [...document.querySelectorAll('.campaign-dialog')];
  const destinations = ['pv','modules','faq'].map(id => ({
    section: document.getElementById(id), link: header.querySelector('a[href="#' + id + '"]')
  }));
  const reduced = matchMedia('(prefers-reduced-motion:reduce)');
  if (!CSS.supports('overflow', 'clip') || !window.WebGL2RenderingContext) return;

  // Match the child's distanceAt(11) and its 0.82-viewport scroll unit.
  const step = .82;
  const length = 1 + 10.4 + step * (4 + 6.4 + 1 + 3 * 1.52);
  let api, deadline, active = false, failed = false, suspended = false;
  let lastHeight = 0, lastPosition = 0, currentLink;
  journey.style.setProperty('--journey-length', length);
  root.classList.add('journey-on');
  arrow.setAttribute('aria-label', '彼との物語を体験する');

  function syncOverlay() {
    root.classList.toggle('journey-locked', active && frame.hasAttribute('locked'));
    header.hidden = active && frame.hasAttribute('covered');
  }
  new MutationObserver(syncOverlay).observe(frame, {
    attributes: true, attributeFilter: ['locked', 'covered']
  });

  function syncPlayback() {
    suspended = document.hidden || dialogs.some(panel => panel.open);
    api?.suspend?.(suspended);
    if (suspended) {
      bgm.pause();
      document.querySelector('#pvVideo video').pause();
      for (const clip of document.querySelectorAll('.video-card video')) clip.muted = true;
    }
  }
  const modalChanges = new MutationObserver(syncPlayback);
  for (const panel of dialogs) modalChanges.observe(panel, {attributes:true, attributeFilter:['open']});
  document.addEventListener('visibilitychange', syncPlayback);

  function highlight(height) {
    const link = active ? modules : destinations.find(({section}) => {
      const rect = section.getBoundingClientRect();
      return rect.top <= height * .4 && rect.bottom > height * .4;
    })?.link;
    if (link === currentLink) return;
    currentLink?.removeAttribute('aria-current');
    link?.setAttribute('aria-current', 'location');
    currentLink = link;
  }

  function syncSound() {
    const playing = active ? !!api?.getSound() : !bgm.paused;
    sound.classList.toggle('playing', playing);
    sound.setAttribute('aria-pressed', String(playing));
    sound.setAttribute('aria-label', active
      ? (playing ? '音をオフにする' : '音をオンにする')
      : (playing ? 'BGMを一時停止' : 'BGMを再生'));
  }

  // Take over the original control only while the film owns the viewport.
  sound.addEventListener('click', event => {
    if (!active) return;
    event.stopImmediatePropagation();
    api?.toggleSound();
    syncSound();
  }, true);
  frame.addEventListener('journey-sound', syncSound);
  bgm.addEventListener('pause', syncSound);

  function engage(value) {
    if (active === value) return;
    active = value;
    hero.inert = active;
    document.body.classList.toggle('in-journey', active);
    if (active) {
      bgm.pause();
      document.querySelector('#pvVideo video').pause();
      for (const clip of document.querySelectorAll('.video-card video')) clip.muted = true;
    } else api?.stop();
    syncOverlay();
    syncSound();
  }

  function fallback() {
    if (failed) return;
    failed = true;
    clearTimeout(deadline);
    const past = scrollY - journey.offsetHeight;
    const entered = active;
    engage(false);
    currentLink?.removeAttribute('aria-current');
    api = null;
    root.classList.remove('journey-on');
    arrow.setAttribute('aria-label', '紹介映像を見る');
    frame.remove();
    waiting.remove();
    if (past >= 0) scrollTo({top: journey.offsetHeight + past, behavior: 'instant'});
    else if (entered) document.getElementById('modules').scrollIntoView({behavior: 'instant'});
  }

  frame.addEventListener('journey-error', fallback);
  frame.addEventListener('journey-ready', () => {
    if (failed) return;
    clearTimeout(deadline);
    api = frame.contentWindow.journeyAPI;
    if (!api) return fallback();
    // Pointer events in an iframe never bubble to the region menu outside.
    frame.contentDocument.addEventListener('pointerdown', () => {
      header.querySelector('.region-switcher.is-open [data-region-button]')?.click();
    }, true);
    waiting.hidden = true;
    syncPlayback();
    draw();
    syncSound();
  }, {once:true});

  function draw() {
    if (failed) return;
    const height = journey.firstElementChild.clientHeight;
    if (!height) return;
    // Browser chrome and rotation resize the entire scroll track. Remap
    // the last visible shot before the shorter document can clamp scrollY.
    if (lastHeight && lastHeight !== height && active) {
      lastHeight = height;
      scrollTo({top: lastPosition * step * height, behavior:'instant'});
    }
    const position = Math.max(0, scrollY / (step * height));
    lastPosition = position;
    lastHeight = height;
    const inside = scrollY < (length - .5) * height;
    if (position > .06 && inside && !frame.hasAttribute('src')) {
      deadline = setTimeout(fallback, 25000);
      frame.hidden = false;
      frame.src = './attic/index.html?v=20270101-3';
    }
    const t = Math.max(0, Math.min(1, (position - .17) / .52));
    hero.style.setProperty('--hero-opacity', 1 - t*t*(3 - 2*t));
    engage(inside && position > .49);
    highlight(height);
    const disabled = !active || !api;
    const hideStatus = !active || !!api;
    if (frame.inert !== disabled) frame.inert = disabled;
    if (waiting.hidden !== hideStatus) waiting.hidden = hideStatus;
  }

  function enter(event) {
    if (failed || event.metaKey || event.shiftKey || event.ctrlKey || event.altKey) return;
    event.preventDefault();
    api?.cancel();
    if (location.hash) history.replaceState(history.state, '', location.pathname + location.search);
    const height = journey.firstElementChild.clientHeight;
    scrollTo({top: height * step, behavior: reduced.matches || scrollY > 3*height ? 'instant' : 'smooth'});
  }
  arrow.addEventListener('click', enter);
  modules.addEventListener('click', enter);
  header.querySelector('.wordmark').addEventListener('click', event => {
    if (failed || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    api?.cancel();
    if (location.hash) history.replaceState(history.state, '', location.pathname + location.search);
    scrollTo({top: 0, behavior: 'instant'});
  });
  header.addEventListener('click', event => {
    if (event.target.closest('a[href="#pv"],a[href="#faq"]')) api?.cancel();
  });
  // A wheel gesture over the header belongs to the same film as one over the canvas.
  for (const name of ['wheel','touchmove']) addEventListener(name, () => {
    if (active && !suspended) api?.cancel();
  }, {passive:true});
  addEventListener('keydown', event => {
    if (!active || suspended || !api || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','PageUp','PageDown'].includes(event.key)) return;
    if (event.target !== document.body && event.target !== modules && event.target !== arrow) return;
    if (api.galleryKey?.(event.key)) event.preventDefault();
    else api.cancel();
  });
  addEventListener('scroll', draw, {passive:true});
  addEventListener('resize', draw);
  addEventListener('pageshow', draw);
  draw();
})();
