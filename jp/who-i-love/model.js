/**
 * @fileoverview 日站五题测评与可编辑人设卡的纯数据模型。
 * jp/who-i-love/index.html 加载，tests/jp-quiz.test.mjs 离线验证。
 * 回答决定初稿、原版人物和短评，手写设定只属于本地私稿。界面负责字数提示与存储。
 */
(function () {
  "use strict";

  const questions = [
    {
      title: "初デートで道に迷ったら、\nどんなひと言に惹かれる？",
      options: [
        { text: "ちょっと待ってね。地図を見てみるよ。", detail: "ふたりでのぞき込めるように、スマホを少し傾けてくれる。", draft: "慌てずに状況を整理して、頼りになる。" },
        { text: "せっかくだし、探検しようよ！", detail: "路地の奥から、焼きたてのパンの匂いがする。", draft: "好奇心旺盛で、予定外のことも楽しめる。" },
        { text: "疲れてない？ いったん座ろうか。", detail: "靴ずれを気にしていたら、木陰のベンチを指さしてくれた。", draft: "小さな変化に気づいて、さりげなく気遣う。" },
        { text: "実はさっき、あの猫にも道を聞いたんだ。", detail: "目が合った途端、ふたり同時に吹き出した。", draft: "ちょっとした冗談で緊張をほぐしてくれる。" }
      ]
    },
    {
      title: "一日の終わりに、\nどんなメッセージが\n届いたらうれしい？",
      options: [
        { text: "今日もお疲れさま。ゆっくり休んでね。", detail: "玄関で靴を脱いだところで、ふっと肩の力が抜ける。", draft: "やわらかく、親しみのある言葉で話す。" },
        { text: "今日もお疲れさまでした。いい夢を。", detail: "丁寧な言葉のあとに、小さな月の絵文字がひとつ。", draft: "近い関係でも、穏やかな敬語で話す。" },
        { text: "おつかれ。…声、聞きたくなった。", detail: "「入力中」の表示が何度か消えて、ようやく届いた一通。", draft: "短い言葉で、少し照れながら本音を伝える。" },
        { text: "おつかれさま〜！ 今日もよくがんばったね。", detail: "続けて届いたのは、盛大に拍手するスタンプ。", draft: "明るく表情豊かに、思ったことをまっすぐ話す。" }
      ]
    },
    {
      title: "「仕事で失敗しちゃった」\nと打ち明けたら、\nどうしてほしい？",
      options: [
        { text: "うん、何があったの？ 聞くよ。", detail: "言葉に詰まっても、電話の向こうで待っていてくれる。", draft: "アドバイスを急がず、まずは話を聞いてくれる。" },
        { text: "無理に話さなくていいよ。そばにいるから。", detail: "湯気の立つマグカップが、そっと目の前に置かれる。", draft: "話せるようになるまで、静かに寄り添ってくれる。" },
        { text: "明日どうするか、一緒に考えようか。", detail: "白いノートのいちばん上に、明日の日付が書き込まれる。", draft: "次にできることを一緒に考えてくれる。" },
        { text: "気分転換に、好きな映画でも観ようか。", detail: "差し出されたリモコンの横には、もうポップコーンがある。", draft: "気持ちを切り替えるきっかけをつくってくれる。" }
      ]
    },
    {
      title: "帰り際、\nいちばん心に残るのは？",
      options: [
        { text: "好きだよ。ちゃんと伝えておきたくて。", detail: "改札の手前で足を止めて、まっすぐに目を見てくれた。", draft: "好きな気持ちを言葉にして伝える。" },
        { text: "寒くない？ このマフラー、使って。", detail: "頬に触れた毛糸に、まだぬくもりが残っていた。", draft: "小さな気遣いで、大切に思う気持ちを示す。" },
        { text: "もう少しだけ、遠回りしない？", detail: "駅への近道を通り過ぎて、川沿いの桜並木へ。", draft: "一緒に過ごす時間をさりげなく延ばそうとする。" },
        { text: "この前話してた本、見つけたよ。", detail: "紙袋の中には、タイトルを思い出せずにいた一冊。", draft: "何気ない話を覚えていて、行動で気持ちを伝える。" }
      ]
    },
    {
      title: "ふたりの小さな習慣に\nしたいのは？",
      options: [
        { text: "朝、今日の楽しみをひとつずつ話す。", detail: "「お昼のプリン」くらいの小さなことでもいい。", draft: "朝、その日の楽しみをひとつずつ話す。" },
        { text: "帰り道に見つけた景色を見せ合う。", detail: "同じ夕焼けを、違う街から撮っていた日もある。", draft: "帰り道に見つけた景色を見せ合う。" },
        { text: "夜、今日いちばん笑ったことを話す。", detail: "話し始める前から、また笑いがこみ上げる。", draft: "夜、その日いちばん笑ったことを話す。" },
        { text: "眠る前に、ひと言だけ「おやすみ」を交わす。", detail: "枕元でスマホが一度だけ震えて、そっと目を閉じる。", draft: "眠る前に短く「おやすみ」を交わす。" }
      ]
    }
  ];

  // Original Who I Love portraits and love-mode preferences, localized for the
  // Japanese reveal. The editor and invitation keep their own separate data.
  const people = {
    "darkjade": {
      id: "darkjade", kind: "quiet", source: "official", love: [0, 1, 0, 2, 1],
      name: "墨玉", age: 29, job: "法医学者／闇夜の裁定者", archetype: "",
      image: "../../who-i-love/assets/4016ca2a828c6ef9.webp", quoted: true,
      line: "闇が君に近づくなら、僕が君と闇の間に立つ。",
      analysisTitle: "月影に秘めた愛",
      matchLove: "あなたが弱いのは、さりげない気遣いと、ふとこぼれる意外な素顔。何度でも自分から会いに来てくれる。その一歩一歩に「好き」を感じる人です。"
    },
    "amber": {
      id: "amber", kind: "sunny", source: "official", love: [1, 2, 3, 0, 2],
      name: "琥珀", age: 22, job: "体育系大学院生／パーソナルトレーナー", archetype: "",
      image: "../../who-i-love/assets/a6fc67e23964d1c9.webp", quoted: true,
      line: "ゴールで君が待っててくれるなら、俺は絶対に負けない。",
      analysisTitle: "陽だまりの直球",
      matchLove: "あなたの胸を打つのは、まっすぐ伝わってくる好意。「会いたい」と言ったそばから、本当に会いに来てくれる。そんな人に惹かれます。"
    },
    "amethyst": {
      id: "amethyst", kind: "spark", source: "official", love: [2, 3, 1, 3, 0],
      name: "紫翎", age: 21, job: "バーテンダー／アングラダンサー「Joker」", archetype: "",
      image: "../../who-i-love/assets/8a10a26f10b69bbe.webp", quoted: true,
      line: "俺は君を振り回す厄介者で、君の解毒剤でもある。",
      analysisTitle: "夕風の駆け引き",
      matchLove: "軽口を交わすテンポがぴったりで、ふざけていた彼がふと真顔になる。そんな瞬間に心が弾むあなた。お互いの言葉を受け止めて返せる関係が理想です。"
    },
    "emerald": {
      id: "emerald", kind: "gentle", source: "official", love: [3, 0, 2, 1, 3],
      name: "翡", age: 27, job: "フリーの写真家／画廊主", archetype: "",
      image: "../../who-i-love/assets/d55ae03727e53aa2.webp", quoted: true,
      line: "白黒の世界に色をくれたのは君だ。僕にとって、君は現像液なんだよ。",
      analysisTitle: "灯りの下で育つ恋",
      matchLove: "ふたりの歩調が合うこと、何気ない話も覚えていてくれること。そんな小さな幸せを大切にするあなたは、一緒にいても自分の時間を持てる人に惹かれます。"
    },
    "5EFWR53W": {
      id: "5EFWR53W", kind: "quiet", source: "custom", love: [0, 1, 2, 2, 3],
      name: "謝停雪", age: 32, job: "聴雪峰の主／剣士", archetype: "冷ややかな師匠",
      image: "../../who-i-love/assets/9309af45f5fffefd.webp", quoted: false,
      line: "情を断てと教えた師匠のほうが、先にあなたに心を乱された。",
      analysisTitle: "雪の下の甘さ",
      matchLove: "普段はそっけないのに、あなただけには少し甘い。そんな特別扱いに弱いあなた。愛をささやくことは少なくても、彼はあなたのことなら何でも覚えています。"
    },
    "ZMJS7JTC": {
      id: "ZMJS7JTC", kind: "sunny", source: "custom", love: [1, 3, 1, 0, 0],
      name: "周燃", age: 24, job: "インディーズ音楽プロデューサー", archetype: "毒舌な大型犬系",
      image: "../../who-i-love/assets/d5ae9cc1252c1003.webp", quoted: false,
      line: "「音、外れてるぞ」と笑うくせに、プレイリストはあなたのために書いた曲ばかり。",
      analysisTitle: "憎まれ口の奥の熱",
      matchLove: "にぎやかな言い合いを楽しみながら、冗談の奥に本気があるかを見ているあなた。いつもは口げんかの相手でも、いざというときは真っ先に味方になってくれます。"
    },
    "YAL47MAN": {
      id: "YAL47MAN", kind: "spark", source: "custom", love: [2, 3, 2, 3, 2],
      name: "緋燼", age: 126, job: "夜の劇場の主", archetype: "夢魔",
      image: "../../who-i-love/assets/c5d1416b9fb81d1d.webp", quoted: false,
      line: "どんな口説き文句もお手のもの。なのに「私のこと、好き？」にだけは答えられない。",
      analysisTitle: "先に恋した誘惑者",
      matchLove: "華やかな魅力に目を奪われたあと、仮面の下の不器用な本音まで知りたくなるあなた。幕が下りたあとにこそ、彼の意外な一面が待っています。"
    },
    "9HGYVXJH": {
      id: "9HGYVXJH", kind: "gentle", source: "custom", love: [3, 1, 2, 1, 2],
      name: "沈知序", age: 24, job: "図書館の作文講師／翻訳家", archetype: "年下の先生",
      image: "../../who-i-love/assets/0e6e9e66be94b487.webp", quoted: false,
      line: "あんなにすらすら話していたのに、あなたがひと言ほめると、続きが出てこない。",
      analysisTitle: "照れ屋な知性派",
      matchLove: "距離の取り方がうまい知的な人が、不器用なくらいまっすぐに思いを伝えてくれる。そんな姿に弱いあなた。彼とは深い話もできて、緊張したときは素直にそう言い合えます。"
    },
    "JSR5H9BS": {
      id: "JSR5H9BS", kind: "gentle", source: "custom", love: [3, 0, 2, 0, 3],
      name: "温以瀾", age: 26, job: "絵本画家／紙資料の修復士", archetype: "穏やかな芸術家",
      image: "../../who-i-love/assets/3fe5628637a64983.webp", quoted: false,
      line: "何度も春を描いてきた。風の色を知ったのは、あなたに出会ってから。",
      analysisTitle: "春のささやき",
      matchLove: "小さな変化にも気づく優しさと、自分の考えを持つ芯の強さ。その両方に惹かれるあなた。彼はあなたの気持ちを大切にしながら、一緒に答えを出してくれます。"
    },
    "A2P5SH34": {
      id: "A2P5SH34", kind: "quiet", source: "custom", love: [0, 0, 0, 1, 1],
      name: "裴凛", age: 30, job: "古時計の修復士／競売顧問", archetype: "クールなDom",
      image: "../../who-i-love/assets/b12fff8d584b2c5d.webp", quoted: false,
      line: "いつも主導権を握る彼が、最後の選択だけはあなたに委ねる。",
      analysisTitle: "揺るぎない特別扱い",
      matchLove: "頼もしく、はっきり応えてくれる人が好き。自分で選ぶ自由も大事にしたい。そんなあなたの心をつかむのは、物事を引き受けたうえで、望みをきちんと聞いてくれる彼です。"
    },
    "7WZ6LZ6B": {
      id: "7WZ6LZ6B", kind: "quiet", source: "custom", love: [0, 2, 0, 2, 3],
      name: "陸照霜", age: 27, job: "山の巡察隊長／剣士", archetype: "凛とした一番弟子",
      image: "../../who-i-love/assets/001f87d539974966.webp", quoted: false,
      line: "門派の掟は一字一句そらで言える。あなたと山を下りるための休みも、もう取ってある。",
      analysisTitle: "灯りを手に歩くふたり",
      matchLove: "自然に歩調がそろう心地よさと、約束を守る誠実さに惹かれるあなた。彼は多くを語りません。待ち合わせのたびに必ずそこにいることが、彼なりの愛情表現です。"
    },
    "XLAF9XFX": {
      id: "XLAF9XFX", kind: "sunny", source: "custom", love: [3, 0, 0, 0, 1],
      name: "江叙", age: 27, job: "街の建築家", archetype: "年上の幼なじみ",
      image: "../../who-i-love/assets/73e55f8fdacd4b85.webp", quoted: false,
      line: "誰かがあなたに好きなタイプを聞くと、あなたより先に彼が緊張する。",
      analysisTitle: "幼なじみの長い恋",
      matchLove: "昔から気を許せる仲だからこそ、変わっていく自分のことも知ってほしい。彼はふたりの思い出を大切にしながら、今のあなたの話に耳を傾けてくれます。"
    },
    "YDYCPKNB": {
      id: "YDYCPKNB", kind: "gentle", source: "custom", love: [3, 1, 2, 2, 3],
      name: "伊瑟爾", age: 128, job: "夜の森の記録官／植物画家", archetype: "エルフ",
      image: "../../who-i-love/assets/5c8bbe1e34bdf601.webp", quoted: false,
      line: "百年ものあいだ月を眺めてきた彼が、今いちばん知りたいのは、あなたが笑う理由。",
      analysisTitle: "夜の森の理解者",
      matchLove: "知らない世界の小さな発見に心が躍り、少しずつ近づく時間も愛おしいあなた。謎めいた彼が、あなたのためにそっと夜の森への扉を開いてくれます。"
    }
  };

  // Each original question has four distinct kinds, so only an exact option
  // earns points. Preserve the original late-question tie break and ID order.
  const weights = [2, 2, 3, 3, 2];
  function matchResult(state) {
    const answers = state?.answers;
    if (!Array.isArray(answers) || answers.length !== questions.length ||
        !questions.every((_, index) => validChoice(index, answers[index]))) return null;
    const ranked = Object.values(people).map(person => {
      const points = weights.map((weight, i) => answers[i] === person.love[i] ? 3 * weight : 0);
      return { person, points, total: points.reduce((sum, value) => sum + value, 0) };
    });
    ranked.sort((a, b) => {
      if (a.total !== b.total) return b.total - a.total;
      for (let i = weights.length - 1; i >= 0; i--) {
        if (a.points[i] !== b.points[i]) return b.points[i] - a.points[i];
      }
      return a.person.id < b.person.id ? -1 : a.person.id > b.person.id ? 1 : 0;
    });
    return ranked[0];
  }

  function match(state) {
    return matchResult(state)?.person ?? null;
  }

  function evidence(state) {
    const result = matchResult(state);
    if (!result) return [];
    const { points } = result;
    return points.map((_, index) => index)
      .sort((a, b) => points[b] - points[a] || a - b)
      .slice(0, 2)
      .sort((a, b) => a - b);
  }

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

  const api = { questions, people, match, evidence, fields, create, answer, edit, resetField, summary, restore };
  if (typeof module === "object" && module.exports) module.exports = api;
  if (typeof window !== "undefined") window.JpQuiz = api;
})();
