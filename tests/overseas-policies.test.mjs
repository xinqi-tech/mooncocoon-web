import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'

for (const lang of ['ja', 'en']) {
  for (const doc of ['privacy-policy', 'user-agreement']) {
    test(doc + '/' + lang + ' describes the overseas app and links to the matching language', () => {
      const url = new URL('../' + doc + '/' + lang + '/index.html', import.meta.url)
      const html = readFileSync(url, 'utf8')
      const otherDoc = doc === 'privacy-policy' ? 'user-agreement' : 'privacy-policy'
      assert.ok(html.includes('<html lang="' + lang + '">'))
      assert.ok(html.includes('href="https://www.lunakoru.com/' + doc + '/' + lang + '/"'))
      assert.match(html, /HEABOO PTE\. LTD\./)
      assert.match(html, lang === 'ja' ? /18歳以上/ : /at least 18|18 and over/)
      for (const term of ['iOS', 'Android', 'Google', 'Apple', 'mailto:techxinqi@gmail.com']) {
        assert.ok(html.includes(term), term)
      }
      assert.ok(html.includes('href="../../' + otherDoc + '/' + lang + '/"'))
      assert.ok(html.includes('href="../' + (lang === 'ja' ? 'en' : 'ja') + '/"'))
      assert.doesNotMatch(html, /\/jp\/privacy|<script\b|\[Google|\[Apple/)
      for (const [, link] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
        const target = new URL(link, url)
        if (target.protocol === 'file:') {
          if (target.pathname.endsWith('/')) target.pathname += 'index.html'
          assert.ok(existsSync(target), link)
        }
        if (link.startsWith('#')) assert.ok(html.includes('id="' + link.slice(1) + '"'))
      }
    })
  }
}
