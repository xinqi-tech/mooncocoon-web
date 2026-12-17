/**
 * @fileoverview 日站五题测评与可编辑人设卡的纯数据模型。
 * jp/who-i-love/index.html 加载，tests/jp-quiz.test.mjs 离线验证。
 * 回答决定初稿及正面短评，手写设定只属于本地私稿。界面负责字数提示与存储。
 */
(function () {
  "use strict";

  const questions = [
    {
      title: "初デートで道に迷ったら、どんなひと言に惹かれる？",
      options: [
        { text: "ちょっと待ってね。地図を見てみるよ。", draft: "慌てずに状況を整理して、頼りになる。" },
        { text: "せっかくだし、探検しようよ！", draft: "好奇心旺盛で、予定外のことも楽しめる。" },
        { text: "疲れてない？ いったん座ろうか。", draft: "小さな変化に気づいて、さりげなく気遣う。" },
        { text: "実はさっき、あの猫にも道を聞いたんだ。", draft: "ちょっとした冗談で緊張をほぐしてくれる。" }
      ]
    },
    {
      title: "一日の終わりに、どんなメッセージが届いたらうれしい？",
      options: [
        { text: "今日もお疲れさま。ゆっくり休んでね。", draft: "やわらかく、親しみのある言葉で話す。" },
        { text: "今日もお疲れさまでした。いい夢を。", draft: "近い関係でも、穏やかな敬語で話す。" },
        { text: "おつかれ。…声、聞きたくなった。", draft: "短い言葉で、少し照れながら本音を伝える。" },
        { text: "おつかれさま〜！ 今日もよくがんばったね。", draft: "明るく表情豊かに、思ったことをまっすぐ話す。" }
      ]
    },
    {
      title: "「仕事で失敗しちゃった」と打ち明けたら、どうしてほしい？",
      options: [
        { text: "うん、何があったの？ 聞くよ。", draft: "アドバイスを急がず、まずは話を聞いてくれる。" },
        { text: "無理に話さなくていいよ。そばにいるから。", draft: "話せるようになるまで、静かに寄り添ってくれる。" },
        { text: "明日どうするか、一緒に考えようか。", draft: "次にできることを一緒に考えてくれる。" },
        { text: "気分転換に、好きな映画でも観ようか。", draft: "気持ちを切り替えるきっかけをつくってくれる。" }
      ]
    },
    {
      title: "帰り際、いちばん心に残るのは？",
      options: [
        { text: "好きだよ。ちゃんと伝えておきたくて。", draft: "好きな気持ちを言葉にして伝える。" },
        { text: "寒くない？ このマフラー、使って。", draft: "小さな気遣いで、大切に思う気持ちを示す。" },
        { text: "もう少しだけ、遠回りしない？", draft: "一緒に過ごす時間をさりげなく延ばそうとする。" },
        { text: "この前話してた本、見つけたよ。", draft: "何気ない話を覚えていて、行動で気持ちを伝える。" }
      ]
    },
    {
      title: "ふたりの小さな習慣にしたいのは？",
      options: [
        { text: "朝、今日の楽しみをひとつずつ話す。", draft: "朝、その日の楽しみをひとつずつ話す。" },
        { text: "帰り道に見つけた景色を見せ合う。", draft: "帰り道に見つけた景色を見せ合う。" },
        { text: "夜、今日いちばん笑ったことを話す。", draft: "夜、その日いちばん笑ったことを話す。" },
        { text: "眠る前に、ひと言だけ「おやすみ」を交わす。", draft: "眠る前に短く「おやすみ」を交わす。" }
      ]
    }
  ];

  const fields = [
    { key: "name", label: "名前", limit: 20 },
    { key: "call", label: "あなたの呼び方", limit: 20 },
    { key: "personality", label: "性格", limit: 80 },
    { key: "speech", label: "話し方", limit: 80 },
    { key: "comfort", label: "落ち込んだとき", limit: 80 },
    { key: "love", label: "愛情表現", limit: 80 },
    { key: "routine", label: "ふたりの習慣", limit: 80 },
    { key: "looks", label: "見た目", limit: 100 },
    { key: "voice", label: "声のイメージ", limit: 60 },
    { key: "relation", label: "ふたりの関係", limit: 80 },
    { key: "first", label: "最初のひと言", limit: 80 }
  ];
  const questionKeys = ["personality", "speech", "comfort", "love", "routine"];

  function create() {
    return {
      answers: questions.map(() => null),
      values: Object.fromEntries(fields.map(({ key }) => [key, ""])),
      edited: {}
    };
  }

  function validChoice(index, choice) {
    return Number.isInteger(index) && Number.isInteger(choice) && !!questions[index]?.options[choice];
  }

  function answer(state, index, choice) {
    if (!validChoice(index, choice)) throw new RangeError("Invalid answer");
    state.answers[index] = choice;
    const key = questionKeys[index];
    if (!state.edited[key]) state.values[key] = questions[index].options[choice].draft;
  }

  function checkField(key) {
    if (!fields.some(field => field.key === key)) throw new RangeError("Unknown field");
  }

  function edit(state, key, value) {
    checkField(key);
    if (typeof value !== "string") throw new TypeError("Expected plain text");
    state.values[key] = value;
    state.edited[key] = true;
  }

  function resetField(state, key) {
    checkField(key);
    const index = questionKeys.indexOf(key);
    const choice = state.answers[index];
    state.values[key] = index < 0 || choice === null ? "" : questions[index].options[choice].draft;
    delete state.edited[key];
  }

  // Only these fixed phrases may appear on the public card.
  const comfort = [
    "まず話を聞いてくれて",
    "無理に聞き出さずそばにいてくれて",
    "次の一歩を一緒に考えてくれて",
    "気分転換に誘ってくれて"
  ];
  const affection = [
    "「好き」をまっすぐ言葉にしてくれる",
    "さりげない気遣いで気持ちを伝えてくれる",
    "一緒にいられる時間を大切にする",
    "何気ないひと言も覚えている"
  ];

  function summary(state) {
    if (!questions.every((_, index) => validChoice(index, state.answers[index]))) return "";
    return `あなたが心をひかれるのは、${comfort[state.answers[2]]}、${affection[state.answers[3]]}人。`;
  }

  function isRecord(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  // Rebuild from known keys so a stale draft cannot introduce fields or replace suggestions.
  function restore(saved) {
    if (!isRecord(saved) || !isRecord(saved.values) || !isRecord(saved.edited) ||
        !Array.isArray(saved.answers) || saved.answers.length !== questions.length) return null;
    const state = create();
    for (const [index, choice] of saved.answers.entries()) {
      if (choice === null) continue;
      if (!validChoice(index, choice)) return null;
      answer(state, index, choice);
    }
    for (const { key } of fields) {
      if (typeof saved.values[key] !== "string") return null;
      if (saved.edited[key] === true) edit(state, key, saved.values[key]);
      else if (saved.edited[key] !== undefined && saved.edited[key] !== false) return null;
    }
    return state;
  }

  const api = { questions, fields, create, answer, edit, resetField, summary, restore };
  if (typeof module === "object" && module.exports) module.exports = api;
  if (typeof window !== "undefined") window.JpQuiz = api;
})();
