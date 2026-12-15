// Verify static page destinations with no JS or network required.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
const home = new URL("../jp/",import.meta.url);
const index = await readFile(new URL("index.html",home),"utf8");
const pages = ["terms","privacy","commerce","prepaid"];
for (const name of pages) test("Japanese app legal page " + name, async () => {
  const dir = new URL("app/"+name+"/",home);
  const html = await readFile(new URL("index.html",dir),"utf8");
  assert.ok(index.includes('href="app/'+name+'/"'));
  assert.ok(html.includes('<html lang="ja">'));
  assert.ok(html.includes('HEABOO PTE. LTD.'));
  assert.equal((html.match(/<h1>/g)||[]).length,1);
  assert.ok(!html.includes("<script"));
  for(const other of pages) assert.ok(html.includes('href="../'+other+'/"'));
  for(const [,path] of html.matchAll(/(?:href|src)="([^"]+)"/g)){
    if(path.startsWith("#")||path.startsWith("mailto:")) continue;
    const url = new URL(path,dir);
    assert.ok((await stat(path.endsWith("/") ? new URL("index.html",url) : url)).isFile());
  }
});
