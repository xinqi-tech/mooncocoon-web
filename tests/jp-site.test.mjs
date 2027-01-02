import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFile, stat } from "node:fs/promises";
import test from "node:test";

const require = createRequire(import.meta.url);
const site = require("../jp/site.js");

test("予約メールをtrimして小文字へ正規化する", () => {
  assert.equal(site.normalizeEmail("  USER@Example.COM "), "user@example.com");
});

test("明らかな不正メールを拒否する", () => {
  assert.equal(site.isValidEmail("user@example.com"), true);
  assert.equal(site.isValidEmail("user@localhost"), false);
  assert.equal(site.isValidEmail("a b@example.com"), false);
  assert.equal(site.isValidEmail(""), false);
});

test("API baseは末尾スラッシュを除去し未設定時は本番SCFを使う", () => {
  assert.equal(site.apiBase({ body: { dataset: { apiBase: "https://example.test/" } } }), "https://example.test");
  assert.equal(site.apiBase({ body: { dataset: {} } }), site.DEFAULT_API_BASE);
});

test("予約送信はfileプロトコルでもpreflight不要なフォーム形式を使う", async () => {
  let captured;
  const form = {
    elements: {
      email: { value: "USER@example.com" },
      consent: { checked: true },
      variantInterest: { value: "WHITE" },
      website: { value: "" }
    },
    querySelector(selector) {
      if (selector === "button[type='submit']") return { disabled: false };
      if (selector === "[data-form-message]") return { textContent: "", dataset: {} };
      return null;
    }
  };
  const ok = await site.submitWaitlist(form, async (_url, options) => {
    captured = options;
    return { ok: true, json: async () => ({ result: 0 }) };
  }, { body: { dataset: { apiBase: "https://example.test" } } });
  assert.equal(ok, true);
  assert.equal(captured.headers["Content-Type"], undefined);
  assert.equal(captured.body instanceof URLSearchParams, true);
  assert.equal(captured.body.get("email"), "user@example.com");
});

test("登録済みメールには重複不要の案内を表示する", async () => {
  const message = { textContent: "", dataset: {} };
  const form = {
    elements: {
      email: { value: "user@example.com" },
      consent: { checked: true },
      variantInterest: { value: "WHITE" },
      website: { value: "" }
    },
    querySelector(selector) {
      if (selector === "button[type='submit']") return { disabled: false };
      if (selector === "[data-form-message]") return message;
      return null;
    }
  };

  const ok = await site.submitWaitlist(form, async () => ({
    ok: true,
    json: async () => ({ result: 0, data: { accepted: true, alreadyRegistered: true } })
  }), { body: { dataset: { apiBase: "https://example.test" } } });

  assert.equal(ok, true);
  assert.equal(message.textContent, "このメールアドレスは登録済みです。再度ご登録いただく必要はありません。");
  assert.equal(message.dataset.kind, "info");
});

test("商品ページのBGMボタンは再生と停止の状態を切り替える", async () => {
  let clickHandler;
  let paused = true;
  const classes = new Set();
  const attributes = {};
  const button = {
    classList: {
      add(value) { classes.add(value); },
      remove(value) { classes.delete(value); }
    },
    setAttribute(name, value) { attributes[name] = value; },
    addEventListener(_name, handler) { clickHandler = handler; }
  };
  const audio = {
    volume: 1,
    get paused() { return paused; },
    play() { paused = false; return Promise.resolve(); },
    pause() { paused = true; }
  };
  site.initBgm({
    querySelector(selector) {
      if (selector === "[data-bgm-toggle]") return button;
      if (selector === "[data-bgm-audio]") return audio;
      return null;
    }
  });

  clickHandler();
  await Promise.resolve();
  assert.equal(audio.volume, 0.55);
  assert.equal(classes.has("playing"), true);
  assert.equal(attributes["aria-pressed"], "true");

  clickHandler();
  assert.equal(paused, true);
  assert.equal(classes.has("playing"), false);
  assert.equal(attributes["aria-pressed"], "false");
});

test("商品ページはスクロール時にホームと同じ上部マスクを表示する", () => {
  let scrollHandler;
  const classes = new Set();
  const header = {
    classList: {
      toggle(value, enabled) {
        if (enabled) classes.add(value);
        else classes.delete(value);
      }
    }
  };
  const viewport = {
    scrollY: 0,
    addEventListener(_name, handler) { scrollHandler = handler; }
  };
  site.initScrollMask({ querySelector: () => header }, viewport);
  assert.equal(classes.has("scrolled"), false);

  viewport.scrollY = 120;
  scrollHandler();
  assert.equal(classes.has("scrolled"), true);
});

test("日本首页移除独立 PV，保留三个功能分组、十二项日语说明与全部功能视频和封面", async () => {
  const domestic = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const home = await readFile(new URL("../jp/index.html", import.meta.url), "utf8");
  const jpRoot = new URL("../jp/", import.meta.url);
  const modules = html => {
    const data = html.match(/const moduleData\s*=\s*(\[[\s\S]*?\])\s*;/);
    assert.ok(data, "Missing feature data");
    return JSON.parse(data[1]);
  };
  const original = modules(domestic);
  const localized = modules(home);
  assert.equal(localized.length, 3);
  assert.equal(localized.length, original.length);
  const clips = new Set();
  for (const [i, group] of localized.entries()) {
    const reference = original[i];
    assert.equal(group.subs.length, 4);
    assert.equal(new Set(group.subs).size, 4);
    assert.equal(group.descs.length, 4);
    assert.equal(group.captions.length, 4);
    assert.deepEqual(group.videos, reference.videos.map(row => row.map(file => "../" + file)));
    for (const [j, videos] of group.videos.entries()) {
      assert.ok(group.subs[j].trim());
      assert.match(group.descs[j], /[ぁ-んァ-ヶ]/);
      assert.equal(group.descs[j].trim().split("\n").length, 3);
      assert.equal(group.captions[j].length, videos.length);
      assert.ok(group.captions[j].every(label => label.trim()));
      for (const src of videos) {
        clips.add(src);
        for (const file of [src, src.replace(/\.mp4$/, ".jpg")]) {
          assert.ok((await stat(new URL(file, jpRoot))).size > 0, file);
        }
      }
    }
  }
  assert.equal(clips.size, 27);

  assert.doesNotMatch(home, /href="#pv"|id="pv(?:Video)?"|videos\/pv[._]|紹介映像へ進む/);
  assert.match(home, /class="scroll-hint" href="#character"/);
  const index = home.match(/<div class="nav-links">([\s\S]*?)<\/div>/)[1];
  assert.deepEqual([...index.matchAll(/<a href="([^"]+)"/g)].map(match => match[1]),
    ['#character', '#day', '#together', '#faq']);
  assert.doesNotMatch(index, /恋愛診断|事前登録/);
  assert.match(home, /class="quiz-link" href="[^"]+" data-quiz/);
  for (const [id, title] of [['character', '性格と見た目'], ['day', '彼の一日'], ['together', '次元を越えて']]) {
    assert.ok(home.includes('<a href="#' + id + '">' + title + '</a>'));
    assert.ok(home.includes('<section id="' + id + '" class="module"'));
  }
});

test("日区邮箱发布标记和缓存版本仅覆盖首页、测评和 App 退订页", async () => {
  const versions = new Set();
  for (const page of ["jp", "jp/who-i-love", "jp/app-unsubscribe"]) {
    const html = await readFile(new URL("../" + page + "/index.html", import.meta.url), "utf8");
    assert.match(html, /<html lang="ja" data-jp-mail="release">/);
    assert.doesNotMatch(html, /事前登録は準備中|data-jp-mail="test"|jp-mail\.invalid/);
    for (const kind of ["css", "js"]) {
      const link = html.match(new RegExp("registration\\." + kind + "\\?v=([a-zA-Z0-9._-]+)"));
      assert.ok(link, page + " registration." + kind);
      versions.add(link[1]);
    }
  }
  assert.equal(versions.size, 1);
  for (const page of ["jp/product", "jp/unsubscribe"]) {
    const html = await readFile(new URL("../" + page + "/index.html", import.meta.url), "utf8");
    assert.doesNotMatch(html, /data-jp-mail|registration\.js/);
  }
});

test("国内站不链接日本站，日本 App 与商品提醒入口分开", async () => {
  const domestic = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const home = await readFile(new URL("../jp/index.html", import.meta.url), "utf8");
  const product = await readFile(new URL("../jp/product/index.html", import.meta.url), "utf8");
  const styles = await readFile(new URL("../jp/styles.css", import.meta.url), "utf8");
  const siteJs = await readFile(new URL("../jp/site.js", import.meta.url), "utf8");
  assert.doesNotMatch(domestic, /href="jp\//);
  assert.match(home, /<html lang="ja" data-jp-mail="release">/);
  assert.match(home, /location\.pathname \+ '\/' \+ location\.search \+ location\.hash/);
  assert.match(home, /href="https:\/\/www\.lunakoru\.com\/jp\/"/);
  assert.match(home, /id="hero"/);
  assert.match(home, /id="modules"/);
  assert.match(home, /id="preregister"/);
  assert.match(home, /別途お手続きが必要/);
  assert.match(home, /配信を停止する/);
  assert.doesNotMatch(home, /事前登録は準備中|apps\.apple\.com|play\.google\.com/);
  assert.match(home, /href="\.\.\/jp\/who-i-love\/"/);
  assert.doesNotMatch(home, /#blank|白紙からつくる|事前登録について/);
  assert.match(home, /class="hero-logo" src="\.\.\/images\/lunakoru-moon\.png"/);
  assert.match(home, /class="register-link" href="#preregister"[^>]*>事前登録</);
  assert.match(home, /class="gift-link" href="#benefits"/);
  assert.match(home, /<dialog id="benefits"/);
  assert.match(home, /href="\.\.\/redeem\/\?region=jp"/);
  assert.doesNotMatch(home, /公式設定|product\/index|data-waitlist|<form|reservation\.js|data-reservation-entry|\/api\/reservation-gift|class="loader"|douyin\.com|instagram\.com|x\.com\//);
  for (const pathname of ["/jp", "/jp/", "/jp/index.html"]) {
    for (const [, link] of home.matchAll(/(?:src|href)="(\.\.[^"]+)"/g)) {
      const url = new URL(link, "https://www.lunakoru.com" + pathname);
      const file = url.pathname.endsWith("/") ? url.pathname + "index.html" : url.pathname;
      assert.ok((await stat(new URL(".." + file, import.meta.url))).isFile(), link);
    }
  }
  const productNav = product.match(/<div class="nav-links"[^>]*>([\s\S]*?)<\/div>/)?.[1] || "";
  assert.equal((productNav.match(/<a\b/g) || []).length, 3);
  assert.equal((productNav.match(/<span>/g) || []).length, 3);
  assert.match(productNav, /href="\.\.\/\.\.\/redeem\/\?region=jp"/);
  assert.match(productNav, /href="\.\.\/index\.html"/);
  assert.match(product, /<body class="product-page">/);
  assert.doesNotMatch(product, /data-menu-button/);
  assert.match(product, /ホワイト/);
  assert.match(product, /パープル/);
  assert.match(product, /product-angle-01\.png/);
  assert.match(product, /側面図 1/);
  assert.match(product, /側面図 2/);
  assert.match(product, /正面図/);
  assert.match(product, /側面図 3/);
  assert.match(styles, /grid-template-columns:\s*repeat\(6,/);
  assert.match(styles, /\.angle-card:nth-child\(-n \+ 2\)\s*\{\s*grid-column:\s*span 3/);
  assert.match(styles, /\.angle-card:nth-child\(n \+ 3\)\s*\{\s*grid-column:\s*span 2/);
  assert.match(styles, /\.product-page \.nav-links a\[aria-current="page"\]::before/);
  assert.match(styles, /background:\s*transparent url\("assets\/tab-selected-frame\.png"\) center \/ contain no-repeat/);
  assert.match(product, /<section class="section" id="specs">/);
  assert.match(product, /安全な使用について/);
  assert.match(product, /保証について（1年保証）/);
  assert.match(product, /水深30cm以上/);
  assert.doesNotMatch(product, /class="policy-alert"/);
  assert.match(product, /<div class="product-media"><span class="status-badge">/);
  assert.match(styles, /\.product-page \.nav-links a\s*\{[\s\S]*?justify-content:\s*center/);
  assert.doesNotMatch(styles, /a\[aria-current="page"\] > span\s*\{\s*transform:/);
  assert.match(styles, /\.product-page \.section,[\s\S]*?\.product-page \.footer-inner\s*\{\s*width:\s*min\(1440px, 100%\)/);
  assert.match(styles, /\.product-page \.nav\s*\{[\s\S]*?max-width:\s*1440px;[\s\S]*?padding:\s*0 var\(--page-x\)/);
  assert.match(styles, /\.product-page\s*\{\s*--page-x:\s*18px;\s*line-height:\s*1\.72/);
  assert.match(styles, /\.product-page \.site-header\.scrolled::after\s*\{\s*opacity:\s*1/);
  assert.match(product, /class="product-title"/);
  assert.match(product, /class="title-initial">想<\/span>/);
  assert.match(styles, /@keyframes product-halo/);
  assert.match(styles, /\.product-page\.motion-ready \[data-reveal\]\.is-visible/);
  assert.match(styles, /\.product-page main > \.section \+ \.section\s*\{[\s\S]*?border-top:\s*1px solid/);
  assert.match(styles, /\.product-page \.section-heading > \.eyebrow,[\s\S]*?margin-bottom:\s*32px/);
  assert.match(siteJs, /function initProductMotion/);
  assert.match(product, /data-bgm-toggle/);
  assert.match(product, /data-bgm-audio/);
  assert.match(product, /manual-white\.png/);
  assert.match(product, /manual-purple\.png/);
  assert.equal((product.match(/class="manual-card"/g) || []).length, 2);
  assert.equal((product.match(/data-waitlist-form/g) || []).length, 1);
  assert.ok(product.indexOf('id="waitlist"') < product.indexOf("THREE WAYS TO CONNECT"));
  assert.match(product, /PRE-LAUNCH/);
  assert.match(product, /購入手続きではありません/);
  assert.doesNotMatch(product, /今すぐ購入/);
});

test("补充的品牌、商品角度和说明书素材均已接入", async () => {
  const assets = [
    "brand-logo.png", "product-white.png", "product-purple.png",
    "product-angle-01.png", "product-angle-02.png", "product-angle-03.png",
    "product-angle-04.png", "product-angle-05.png", "manual-white.png", "manual-purple.png",
    "tab-selected-frame.png", "instagram.png", "x.png"
  ];
  const files = await Promise.all(assets.map((name) => stat(new URL(`../jp/assets/${name}`, import.meta.url))));
  assert.equal(files.every((file) => file.isFile() && file.size > 0), true);
});

test("隐私页说明邮箱用途、去重和退订", async () => {
  const privacy = await readFile(new URL("../jp/privacy/index.html", import.meta.url), "utf8");
  assert.match(privacy, /メールアドレス/);
  assert.match(privacy, /複数回登録/);
  assert.match(privacy, /配信停止/);
});

test("日本公式サイトのフッターに提供会社と連絡先を掲載する", async () => {
  const html = await readFile(new URL("../jp/index.html", import.meta.url), "utf8");
  const footer = html.match(/<footer>[\s\S]*?<\/footer>/)?.[0] ?? "";
  for (const value of ["HEABOO PTE. LTD.", "202556564H", "8 Hullet Road, #04-01, 8 Hullet, Singapore 229160",
    "mailto:support@lunakoru.com", "../privacy-policy/en/"]) {
    assert.ok(footer.includes(value), value);
  }
});
