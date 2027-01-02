// Run on the release directory with the separate, finished-media bundle installed.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const root = process.argv[2] ?? '.';
const base = join(root, 'jp/attic');
const manifest = new URL('./jp-attic-assets.sha256', import.meta.url);
const hashes = new Map();
for (const line of readFileSync(manifest, 'utf8').trim().split('\n')) {
  const match = /^([a-f0-9]{64})  jp\/attic\/([a-zA-Z0-9/_-]+\.[a-z0-9]+)$/.exec(line);
  assert.ok(match && !hashes.has(match[2]), 'Invalid or duplicate asset entry');
  hashes.set(match[2], match[1]);
}
const code = new Set([
  'index.html', 'player.js', 'timeline.js', 'portrait.js', 'screen.css', 'ja.css',
  'crystalDive.js', 'soulStage.js', 'soulOptics.js', 'orbitStage.js', 'orbitLight.js',
  'dusk.js', 'storyPassage.js', 'THREE-LICENSE.txt'
]);
const assets = new Set([
  'day.html', 'skin.css', 'ringSans.woff2', 'ringSerif.woff2', 'stories.js', 'media.js',
  'three.js', 'studio.js', 'autumn.jpg', 'summer.jpg', 'poster.jpg', 'screening.png',
  'mirror-bgm.mp3', 'change.mp3', 'select.mp3',
  'listening.png', 'soulArt.png', 'spark.png', 'cover.mp3', 'seat.mp4', 'pick-0.mp3', 'pick-1.mp3'
]);
for (let i = 0; i < 105; i++) assets.add('art-' + i + '.webp');
for (let i = 0; i < 64; i++) {
  for (let color = 0; color < 9; color++) {
    const filename = i.toString(4).padStart(3, '0') + color + '.webp';
    assets.add('frames/hd-' + filename);
    assets.add('day-frames/rh-' + filename);
  }
}
assert.deepEqual(new Set(hashes.keys()), assets, 'Incomplete Japan asset list');
const files = new Set();
function visit(dir = '') {
  for (const entry of readdirSync(join(base, dir), {withFileTypes: true})) {
    const f = dir + entry.name;
    if (entry.isDirectory() && ['frames', 'day-frames'].includes(f)) {
      visit(f + '/');
      continue;
    }
    assert.ok(entry.isFile() && (code.has(f) || assets.has(f)), 'Unexpected release entry ' + f);
    files.add(f);
    const bytes = readFileSync(join(base, f));
    if (assets.has(f)) {
      assert.equal(createHash('sha256').update(bytes).digest('hex'), hashes.get(f), f);
    }
    if (f.includes('/')) {
      assert.equal(bytes.toString('ascii', 8, 16), 'WEBPVP8X', f);
      assert.equal(bytes.readUInt32LE(4) + 8, bytes.length, f);
      const dims = [bytes.readUIntLE(24, 3) + 1, bytes.readUIntLE(27, 3) + 1];
      assert.deepEqual(dims, f.startsWith('frames/') ? [4080, 2720] : [2880, 1536], f);
    }
    if (/\.(js|html|css)$/.test(f)) {
      const text = bytes.toString();
      const blocked = /cubism|live2d|workbench|\.moc3|\.(?:model|physics|motion|cdi)3\.json|portraits\.zip|soulActor|ParamAngleX|xintoufa|data:application\/(zip|octet-stream)|\/Users\//i;
      assert.ok(!blocked.test(text), 'Character source or private marker in ' + f);
      if (code.has(f)) assert.ok(!/base64,/i.test(text), 'Embedded asset in ' + f);
    }
  }
}
visit();
assert.deepEqual(files, new Set([...assets, ...code]), 'Incomplete release');
const stories = JSON.parse(readFileSync(join(base, 'stories.js'), 'utf8').replace(/^export const catalogue = /, ''));
assert.equal(stories.length, 105);
stories.forEach(({i, title, intro, tags, src}, index) => {
  assert.equal(i, index);
  assert.ok(title && intro && Array.isArray(tags) && src === 'art-' + i + '.webp', 'Story ' + i);
});
console.log('JP release verified:', assets.size, 'assets, 576 paired looks, 105 stories');
