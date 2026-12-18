/**
 * @fileoverview 日站 jp/who-i-love/model.js 的离线回归测试。
 * 五个答案分别生成五条草稿，翻卡人物对照中文原版，手改设定不参与匹配。
 */
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import quiz from "../jp/who-i-love/model.js";

const keys = ["personality", "speech", "comfort", "love", "routine"];

function complete(answers = [1, 2, 0, 3, 1]) {
  const state = quiz.create();
  answers.forEach((choice, index) => quiz.answer(state, index, choice));
  return state;
}

test("全1,024通りで中国語版と同じ13人のイラストと人物に一致する", () => {
  // Execute the original love scorer directly, without its DOM, rendering or share handlers.
  const source = readFileSync(new URL("../who-i-love/app.js", import.meta.url), "utf8");
  const questions = source.slice(source.indexOf("const questions="), source.indexOf("const deck="));
  const scoring = source.slice(source.indexOf("const people="), source.indexOf("function loadCardImage"));
  const original = runInNewContext(`${questions}\n${scoring}
    const state = {};
    ({ people, quizId, match(answers) { state.answers = answers; return matchResult(); } })`);
  assert.equal(original.quizId, "love");
  assert.equal(Object.keys(original.people).length, 13);
  assert.deepEqual(Object.keys(quiz.people).sort(), Object.keys(original.people).sort());
  for (const person of Object.values(original.people)) {
    const jp = quiz.people[person.id];
    for (const key of ["id", "kind", "source", "age", "quoted"]) assert.equal(jp[key], person[key]);
    assert.deepEqual(jp.love, [...person.love]);
    const image = new URL(jp.image, new URL("../jp/who-i-love/", import.meta.url));
    assert.equal(image.href, new URL(person.image, new URL("../who-i-love/", import.meta.url)).href);
    assert.ok(statSync(image).size > 0);
  }
  assert.equal(quiz.match(quiz.create()), null);
  assert.equal(quiz.match(complete([0, 1, 2, 3])), null);
  const matched = new Set();
  for (let n = 0; n < 1024; n++) {
    const answers = keys.map((_, i) => Math.floor(n / 4 ** i) % 4);
    const {person, contributions} = original.match(answers);
    const expected = person.id;
    const evidence = [...contributions.keys()].sort((a, b) => contributions[b] - contributions[a] || a - b)
      .slice(0, 2).sort((a, b) => a - b);
    const state = complete(answers);
    assert.equal(quiz.match(state).id, expected, answers.join(","));
    assert.deepEqual(quiz.evidence(state), evidence, answers.join(","));
    quiz.edit(state, "name", "私だけの名前");
    quiz.edit(state, "personality", "");
    assert.equal(quiz.match(state).id, expected);
    matched.add(expected);
  }
  assert.equal(matched.size, 13);
});

test("全1,024通りで回答ごとに一項目だけを生成し、好みの要約は16通り", () => {
  assert.equal(quiz.questions.length, 5);
  assert.deepEqual(quiz.fields.map(field => field.key), ["name", "call", ...keys, "looks", "voice", "relation", "first"]);
  assert.deepEqual(quiz.fields.map(field => field.limit), [20, 20, 80, 80, 80, 80, 80, 100, 60, 80, 80]);
  for (const { title, options } of quiz.questions) {
    assert.ok(title.trim());
    assert.equal(options.length, 4);
    assert.equal(new Set(options.map(option => option.text)).size, 4);
  }

  const profiles = new Set();
  const summaries = new Map();
  for (let n = 0; n < 1024; n++) {
    const answers = keys.map((_, index) => Math.floor(n / 4 ** index) % 4);
    const state = complete(answers);
    assert.deepEqual(state.answers, answers);
    assert.deepEqual(state.edited, {});
    for (const { key, limit } of quiz.fields) {
      const index = keys.indexOf(key);
      const expected = index < 0 ? "" : quiz.questions[index].options[answers[index]].draft;
      assert.equal(state.values[key], expected);
      assert.ok(Array.from(expected).length <= limit);
    }
    profiles.add(JSON.stringify(state.values));
    const pair = answers.slice(2, 4).join("");
    const summary = quiz.summary(state);
    assert.match(summary, /^あなたが心をひかれるのは、.+人。$/);
    if (summaries.has(pair)) assert.equal(summary, summaries.get(pair));
    summaries.set(pair, summary);
    assert.deepEqual(quiz.restore(JSON.parse(JSON.stringify(state))), state);
  }
  assert.equal(profiles.size, 1024);
  assert.equal(new Set(summaries.values()).size, 16);
});

test("回答を見直しても手書きや意図的な空欄を上書きしない", () => {
  const state = complete();
  assert.equal(state.values.comfort, "アドバイスを急がず、まずは話を聞いてくれる。");
  const initial = "あなたが心をひかれるのは、まず話を聞いてくれて、何気ないひと言も覚えている人。";
  assert.equal(quiz.summary(state), initial);
  quiz.edit(state, "name", "ふたりだけの名前");
  quiz.edit(state, "comfort", "まず「おかえり」と言ってほしい。");
  quiz.edit(state, "love", "");
  assert.equal(quiz.summary(state), initial);
  quiz.answer(state, 0, 3);
  quiz.answer(state, 2, 1);
  quiz.answer(state, 3, 0);
  assert.deepEqual(state.edited, { name: true, comfort: true, love: true });
  assert.equal(state.values.personality, "ちょっとした冗談で緊張をほぐしてくれる。");
  assert.equal(state.values.comfort, "まず「おかえり」と言ってほしい。");
  assert.equal(state.values.love, "");
  assert.equal(quiz.summary(state), quiz.summary(complete([3, 2, 1, 0, 1])));
  assert.notEqual(quiz.summary(state), initial);
  quiz.resetField(state, "comfort");
  quiz.resetField(state, "name");
  assert.equal(state.values.comfort, "話せるようになるまで、静かに寄り添ってくれる。");
  assert.equal(state.values.name, "");
  assert.deepEqual(state.edited, { love: true });
  assert.deepEqual(quiz.restore(state), state);
});

test("空白から作成でき、途中の入力は改行や長い文字列を含めてそのまま復元できる", () => {
  const state = quiz.create();
  assert.deepEqual(state.answers, [null, null, null, null, null]);
  assert.ok(Object.values(state.values).every(value => value === ""));
  assert.equal(quiz.summary(state), "");
  const input = "あ🌙".repeat(50) + "\n<ここはテキスト>";
  for (const { key } of quiz.fields) quiz.edit(state, key, input);
  quiz.answer(state, 2, 0);
  assert.equal(quiz.summary(state), "");
  const copy = quiz.restore(JSON.parse(JSON.stringify(state)));
  assert.deepEqual(copy, state);
  assert.ok(Object.values(copy.values).every(value => value === input));
  quiz.resetField(copy, "love");
  assert.equal(copy.values.love, "");
  assert.equal(state.values.love, input);
});

test("破損した保存データや不正なキーを受け付けず、未編集の提案は回答から再構成する", () => {
  const state = complete();
  for (const invalid of [null, [], {}, "{}", { ...state, edited: null }, { ...state, values: [] },
    { ...state, edited: { name: "false" } }, { ...state, values: { ...state.values, name: 9 } },
    { ...state, answers: [] }, ...["0", 4, -1, 0.1].map(index => ({ ...state, answers: [index, 0, 0, 0, 0] }))]) {
    assert.equal(quiz.restore(invalid), null);
  }
  assert.throws(() => quiz.answer(state, -1, 1));
  assert.throws(() => quiz.answer(state, 0, 4));
  assert.throws(() => quiz.edit(state, "__proto__", "x"));
  assert.throws(() => quiz.edit(state, "name", 5));
  assert.throws(() => quiz.resetField(state, "constructor"));
  state.values.love = "古い提案";
  state.values.name = "未編集";
  state.values.extra = "非表示";
  assert.deepEqual(quiz.restore(state), complete());
});
