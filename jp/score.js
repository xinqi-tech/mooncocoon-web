/* The original login player is also the visitor's play/pause switch. Keep
   its playback position through scene changes. Fetch only on explicit play. */
window.createJourneyScore = function (audio) {
  'use strict';
  const tracks = {
    character: ['mirror-bgm.mp3', .17],
    day: ['pick-0.mp3', .54],
    together: ['pick-1.mp3', .44]
  };
  const clips = new Map();
  let context, master, home, current, scene = 'home', lastCue = -Infinity;
  const ramp = (gain, target, speed) => {
    gain.setTargetAtTime(target, context.currentTime, speed);
  };

  function clip(name) {
    if (!clips.has(name)) {
      const request = fetch('./attic/' + name).then(response => {
        if (!response.ok) throw Error('Audio unavailable');
        return response.arrayBuffer();
      }).then(bytes => context.decodeAudioData(bytes)).catch(() => {
        clips.delete(name);
        return null;
      });
      clips.set(name, request);
    }
    return clips.get(name);
  }

  function unlock() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    if (!context) {
      context = new Audio();
      master = context.createGain();
      home = context.createGain();
      master.gain.value = home.gain.value = 0;
      context.createMediaElementSource(audio).connect(home).connect(master).connect(context.destination);
      audio.volume = 1;
    }
    context.resume().catch(() => audio.pause());
  }

  function fade(buffer, volume) {
    if (current?.source.buffer === buffer) return;
    const speed = scene === 'media' ? .027 : .26;
    ramp(home.gain, buffer || scene === 'media' ? 0 : .36, speed);
    if (current) {
      ramp(current.level.gain, 0, speed);
      current.source.stop(context.currentTime + 6 * speed);
      current = null;
    }
    if (!buffer) return;
    const source = context.createBufferSource();
    const level = context.createGain();
    source.buffer = buffer;
    source.loop = true;
    level.gain.value = 0;
    source.connect(level).connect(master);
    source.start();
    ramp(level.gain, volume, speed);
    current = {source, level};
  }

  async function mix() {
    if (!context) {
      audio.muted = scene === 'media';
      return;
    }
    const target = scene;
    if (target === 'media' || audio.paused) {
      ramp(master.gain, 0, .018);
      fade(null);
      return;
    }
    ramp(master.gain, 1, .07);
    const track = tracks[target];
    // Keep the previous music until its replacement is actually playable.
    // A late response after a fast jump must never reclaim the soundtrack.
    if (!track) return fade(null);
    const buffer = await clip(track[0]);
    if (target === scene && !audio.paused) fade(buffer, track[1]);
  }

  function move(next) {
    if (next === scene) return;
    scene = next;
    mix();
  }

  // Keep short actions tactile. Scroll noise and repeated wheel events
  // never start a voice, and a late sound effect is simply dropped.
  async function cue(kind) {
    if (!context || audio.paused || scene === 'media' || document.hidden) return;
    const at = performance.now(), here = scene;
    if (at - lastCue < 180) return;
    lastCue = at;
    const buffer = await clip(kind + '.mp3');
    if (!buffer || audio.paused || document.hidden || here !== scene || performance.now() - at > 230) return;
    const effect = context.createBufferSource();
    const gain = context.createGain();
    gain.gain.value = kind === 'select' ? .33 : .43;
    effect.buffer = buffer;
    effect.connect(gain).connect(master);
    effect.start();
  }

  audio.addEventListener('play', () => {
    mix();
    if (context) {
      clip('select.mp3');
      clip('change.mp3');
    }
  });
  audio.addEventListener('pause', mix);
  return {unlock, move, cue};
};
