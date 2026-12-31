import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'

for (const lang of ['ja', 'en']) {
  for (const doc of ['privacy-policy', 'user-agreement']) {
    test(doc + '/' + lang + ' describes the overseas app and links to the matching language', () => {
      const url = new URL('../' + doc + '/' + lang + '/index.html', import.meta.url)
      const draft = new URL('./policy-review/' + doc + '/' + lang + '/index.html', import.meta.url)
      const html = readFileSync(lang === 'ja' ? url : draft, 'utf8')
      if (lang === 'ja') {
        assert.match(html, /施行日：<time datetime="2026-12-31">2026年12月31日<\/time>/)
        assert.doesNotMatch(html, /noindex|草案・未施行|公開前に、|href="[^"]*\/en\//)
        assert.ok(!existsSync(draft))
      } else {
        assert.match(html, /name="robots" content="noindex"/)
        assert.match(html, /Draft · Not in effect/)
        if (existsSync(url)) assert.doesNotMatch(readFileSync(url, 'utf8'), /Draft · Not in effect/)
      }
      assert.doesNotMatch(html, /jp\/app\/(terms|privacy)\//)
      if (doc === 'privacy-policy') {
        for (const term of ['Bugly', 'IDFV', lang === 'ja' ? '生年月日' : 'date of birth']) assert.ok(html.includes(term))
        if (lang === 'ja') assert.ok(html.includes('移行に伴う情報の取扱いと保存場所は確認中です。'))
      } else {
        assert.ok(html.includes('月の絹'))
        assert.match(html, lang === 'ja' ? /未使用残高/ : /unused balance/)
      }
      const otherDoc = doc === 'privacy-policy' ? 'user-agreement' : 'privacy-policy'
      assert.ok(html.includes('<html lang="' + lang + '">'))
      assert.ok(html.includes('href="https://www.lunakoru.com/' + doc + '/' + lang + '/"'))
      assert.match(html, /HEABOO PTE\. LTD\./)
      assert.match(html, lang === 'ja' ? /18歳以上/ : /at least 18|18 and over/)
      for (const term of ['iOS', 'Android', 'Google', 'LINE', 'Apple', 'mailto:techxinqi@gmail.com']) {
        assert.ok(html.includes(term), term)
      }
      assert.ok(html.includes('href="../../' + otherDoc + '/' + lang + '/"'))
      if (lang === 'en') assert.ok(html.includes('href="../ja/"'))
      assert.doesNotMatch(html, /\/jp\/privacy|<script\b|\[Google|\[Apple/)
      for (const [, link] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
        const isDraftLink = lang === 'en' && !link.startsWith('../../account-deletion/') && link !== '../ja/'
        const target = new URL(link, isDraftLink ? draft : url)
        if (target.protocol === 'file:') {
          if (target.pathname.endsWith('/')) target.pathname += 'index.html'
          assert.ok(existsSync(target), link)
        }
        if (link.startsWith('#')) assert.ok(html.includes('id="' + link.slice(1) + '"'))
      }
    })
  }
}

test('account deletion keeps SMS and email alongside overseas identity verification', () => {
  for (const path of ['account-deletion/index.html', 'account-deletion/zh/index.html']) {
    const html = readFileSync(new URL('../' + path, import.meta.url), 'utf8')
    for (const term of ['Google', 'LINE', 'Apple', 'iOS', 'mailto:techxinqi@gmail.com']) assert.ok(html.includes(term))
    assert.match(html, /six-digit|6 位验证码/)
    assert.match(html, /No linked phone number|未绑定手机号/)
  }
})

test('Published Japanese policies use the Chinese production layout', () => {
  for (const doc of ['user-agreement', 'privacy-policy']) {
    const cn = readFileSync(new URL('../' + doc + '/index.html', import.meta.url), 'utf8')
    const ja = readFileSync(new URL('../' + doc + '/ja/index.html', import.meta.url), 'utf8')
    for (const html of [cn, ja]) {
      assert.ok(html.includes('/user-agreement/policy.css"'))
      for (const part of ['container', 'brand', 'header-meta', 'effective-date', 'content', 'intro', 'contact-card']) {
        assert.ok(html.includes('class="' + part + '"'), doc + ' ' + part)
      }
    }
    assert.doesNotMatch(ja, /account-deletion\/style\.css|上海灵契|生效日期/)
  }
})
