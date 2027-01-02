/* The registration screen is independent of the film and audio. */
(() => {
  'use strict';
  const loader = document.getElementById('loader');
  if (!loader) return;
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
  const timer = setTimeout(finish, 8000);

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
  // Include CSS backgrounds as well as the visible controls. The ready
  // state must mean pixels can be painted, not just that a request ended.
  const images = [...document.querySelectorAll('#hero img, #site-header .bgm-off')];
  for (const src of ['../images/banner_bg.webp', '../images/app-ui/reservation-button.png']) {
    const image = new Image();
    image.src = src;
    images.push(image);
  }
  for (const image of images) {
    const settled = () => { target += 1 / images.length; };
    image.decode().then(settled, settled);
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
  const dialogs = [...document.querySelectorAll('.campaign-dialog')];
  const reduced = matchMedia('(prefers-reduced-motion:reduce)');
  // Same units as distanceAt() in attic/timeline.js. The film's day spans
  // 10.4 viewports, unlike the shorter transitions on either side of it.
  const step = .82;
  const travel = 10.4 / step;
  const length = 1 + step * (travel + 4 + 6.4 + 1 + 3 * 1.52);
  const destination = id => ({
    section: document.getElementById(id), link: header.querySelector('a[href="#' + id + '"]')
  });
  const chapters = [
    {...destination('character'), position: 1},
    {...destination('day'), position: 3},
    {...destination('together'), position: travel + 4}
  ];
  // A previously cached header may still carry only the old module link.
  if (chapters.some(({section, link}) => !section || !link)) return;
  const destinations = [...chapters, destination('faq')];
  const score = window.createJourneyScore?.(bgm);
  const chapterAt = position => chapters[position < 2.46 ? 0 : position < travel + 3.54 ? 1 : 2];
  let api, deadline, active = false, failed = false, suspended = false;
  let lastHeight = 0, lastPosition = 0, currentLink;
  // Share one decoded sprite sheet with the same-origin player. No WebGL,
  // videos or wardrobe sheets are started by an idle visit to the hero.
  let artState = 'idle';
  function prepareArt(priority) {
    if (failed || artState !== 'idle') return;
    artState = 'pending';
    const image = frame.soulArt = new Image();
    image.fetchPriority = priority;
    image.src = './attic/soulArt.png';
    image.decode().then(() => {
      artState = 'ready';
      draw();
    }, () => {
      artState = 'failed';
      draw();
    });
  }
  addEventListener('load', () => {
    const connection = navigator.connection;
    if (location.hash || document.hidden || connection?.saveData || /2g/.test(connection?.effectiveType)) return;
    if (root.classList.contains('journey-on')) prepareArt('low');
  }, {once:true});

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
      for (const clip of document.querySelectorAll('.video-card video')) clip.muted = true;
    }
  }
  const modalChanges = new MutationObserver(syncPlayback);
  for (const panel of dialogs) modalChanges.observe(panel, {attributes:true, attributeFilter:['open']});
  document.addEventListener('visibilitychange', syncPlayback);

  function highlight(height) {
    const link = active ? chapterAt(lastPosition).link : destinations.find(({section}) => {
      const rect = section.getBoundingClientRect();
      return rect.top <= height * .4 && rect.bottom > height * .4;
    })?.link;
    if (link === currentLink) return;
    currentLink?.removeAttribute('aria-current');
    link?.setAttribute('aria-current', 'location');
    currentLink = link;
    syncSound();
  }

  function syncSound() {
    const foreground = active ? api?.getSound() : null;
    const playing = foreground ?? !bgm.paused;
    const chapter = chapters.find(item => item.link === currentLink);
    score?.move(foreground != null ? 'media' : chapter?.section.id || 'home');
    api?.setAmbience?.(active && !bgm.paused && !suspended);
    sound.classList.toggle('playing', playing);
    sound.setAttribute('aria-pressed', String(playing));
    sound.setAttribute('aria-label', active
      ? (playing ? '音をオフにする' : '音をオンにする')
      : (playing ? 'BGMを一時停止' : 'BGMを再生'));
  }

  sound.addEventListener('click', event => {
    if (active && api?.getSound() != null) {
      event.stopImmediatePropagation();
      if (api.getSound()) bgm.pause();
      api.toggleSound();
    } else if (bgm.paused) {
      // Unlock Web Audio in the same user gesture as site.js's play().
      score?.unlock();
    }
  }, true);
  frame.addEventListener('journey-sound', syncSound);
  frame.addEventListener('journey-page', () => { if (active) score?.cue('change'); });
  bgm.addEventListener('play', syncSound);
  bgm.addEventListener('pause', syncSound);
  header.addEventListener('click', event => {
    if (event.target.closest('.nav-links a')) score?.cue('select');
  });

  function engage(value) {
    if (active === value) return;
    active = value;
    hero.inert = active;
    document.body.classList.toggle('in-journey', active);
    if (active) {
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
    api = null;
    root.classList.remove('journey-on');
    frame.remove();
    waiting.remove();
    if (past >= 0) scrollTo({top: journey.offsetHeight + past, behavior: 'instant'});
    else if (entered) chapterAt(lastPosition).section.scrollIntoView({behavior: 'instant'});
    highlight(innerHeight);
  }

  frame.addEventListener('journey-error', fallback);
  frame.addEventListener('journey-ready', () => {
    if (failed) return;
    api = frame.contentWindow.journeyAPI;
    if (!api) return fallback();
    // Pointer events in an iframe never bubble to the region menu outside.
    frame.contentDocument.addEventListener('pointerdown', () => {
      header.querySelector('.region-switcher.is-open [data-region-button]')?.click();
    }, true);
    frame.contentDocument.addEventListener('click', event => {
      if (event.target.closest('.treasure, #again, #nextDay')) score?.cue('select');
      if (event.target.closest('button[data-fit], #unfold, #restore')) score?.cue('change');
    });
    syncPlayback();
    draw();
    syncSound();
  }, {once:true});

  function draw() {
    if (failed) return highlight(innerHeight);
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
      prepareArt('high');
      frame.hidden = false;
      frame.src = './attic/index.html?v=20270101-5';
    }
    const t = Math.max(0, Math.min(1, (position - .17) / .52));
    hero.style.setProperty('--hero-opacity', 1 - t*t*(3 - 2*t));
    engage(inside && position > .49);
    highlight(height);
    const needsArt = active && chapterAt(position) === chapters[0];
    if (needsArt && artState === 'failed') return fallback();
    const loading = active && (!api || (needsArt && artState !== 'ready'));
    if (loading && !deadline) deadline = setTimeout(fallback, 25000);
    if (!loading && deadline) {
      clearTimeout(deadline);
      deadline = null;
    }
    const disabled = !active || loading;
    const hideStatus = !loading;
    if (frame.inert !== disabled) frame.inert = disabled;
    if (waiting.hidden !== hideStatus) waiting.hidden = hideStatus;
  }

  if (!CSS.supports('overflow', 'clip') || !window.WebGL2RenderingContext) {
    const markSection = () => highlight(innerHeight);
    addEventListener('scroll', markSection, {passive:true});
    addEventListener('resize', markSection);
    markSection();
    return;
  }
  journey.style.setProperty('--journey-length', length);
  root.classList.add('journey-on');

  function enter(event, chapter) {
    if (failed || event.metaKey || event.shiftKey || event.ctrlKey || event.altKey) return;
    event.preventDefault();
    api?.cancel();
    if (location.hash) history.replaceState(history.state, '', location.pathname + location.search);
    const height = journey.firstElementChild.clientHeight;
    const top = height * step * chapter.position;
    // Avoid playing every intermediate scene on a jump across chapters.
    scrollTo({top, behavior: reduced.matches || Math.abs(scrollY - top) > height ? 'instant' : 'smooth'});
  }
  arrow.addEventListener('click', event => enter(event, chapters[0]));
  for (const chapter of chapters) {
    chapter.link.addEventListener('click', event => enter(event, chapter));
  }
  header.querySelector('.wordmark').addEventListener('click', event => {
    if (failed || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    api?.cancel();
    if (location.hash) history.replaceState(history.state, '', location.pathname + location.search);
    scrollTo({top: 0, behavior: 'instant'});
  });
  header.addEventListener('click', event => {
    if (event.target.closest('a[href="#faq"]')) api?.cancel();
  });
  // A wheel gesture over the header belongs to the same film as one over the canvas.
  for (const name of ['wheel','touchmove']) addEventListener(name, () => {
    if (active && !suspended) api?.cancel();
  }, {passive:true});
  addEventListener('keydown', event => {
    if (!active || suspended || !api || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','PageUp','PageDown'].includes(event.key)) return;
    if (event.target !== document.body && event.target !== arrow && !chapters.some(({link}) => event.target === link)) return;
    if (api.galleryKey?.(event.key)) event.preventDefault();
    else api.cancel();
  });
  addEventListener('scroll', draw, {passive:true});
  addEventListener('resize', draw);
  addEventListener('pageshow', draw);
  draw();
})();
