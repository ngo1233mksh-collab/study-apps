// 過去問ファイル（自分の端末にだけ取り込むもの）のテスト
const test = require("node:test"); const assert = require("node:assert/strict");
const L = require("../logic.js");
const exam = { domains: [{ n: 1, tasks: [{ id: "L1" }] }, { n: 2, tasks: [{ id: "T2" }] }] };
const pack = () => ({ app: "cloudcert-pack", v: 1, cert: "khk-hanbai1", title: "R8 過去問",
  questions: [
    { id: "P-R8-L01", domain: 1, task: "L1", type: "combo", source: "R8 法令 問1", question: "次のうち正しいものはどれか。",
      statements: [{ text: "a" }, { text: "b", why: "理由" }, { text: "c" }],
      combos: [["イ"], ["ロ"], ["イ", "ハ"], ["ロ", "ハ"], ["イ", "ロ", "ハ"]], answer: 3 },
    { id: "P-R8-T01", domain: 2, task: "T2", type: "pick", source: "R8 保安 問1", question: "何 kg か。",
      choices: ["1", "2", "3", "4", "5"], answer: 2 }
  ] });

test("pack: 正しいファイルは読み込める", () => {
  const r = L.readPack(pack(), "khk-hanbai1", exam);
  assert.deepEqual(r.errs, []);
  assert.equal(r.questions.length, 2);
});
test("pack: 記述の正誤は正解の組み合わせから決まる", () => {
  const q = L.readPack(pack(), "khk-hanbai1", exam).questions[0];
  assert.deepEqual(q.statements.map((s) => s.ok), [true, false, true]);
  assert.equal(L.comboAnswer(q), 2);
  assert.equal(q.statements[1].why, "理由");
  assert.ok(q.statements[0].why.length > 0);
});
test("pack: 番号選択は answer を0始まりの配列にする", () => {
  const q = L.readPack(pack(), "khk-hanbai1", exam).questions[1];
  assert.deepEqual(q.answer, [1]);
  assert.equal(q.status, "past");
});
test("pack: 取り込んだ問題は validateQuestions を通る", () => {
  assert.deepEqual(L.validateQuestions(L.readPack(pack(), "khk-hanbai1", exam).questions, exam), []);
});
test("pack: ほかの資格のファイルは断る", () => {
  assert.ok(L.readPack(pack(), "aws-clf", exam).errs.length > 0);
});
test("pack: 種類が違うファイルは断る", () => {
  assert.ok(L.readPack({ app: "cloudcert-study", v: 1 }, "khk-hanbai1", exam).errs.length > 0);
  assert.ok(L.readPack(null, "khk-hanbai1", exam).errs.length > 0);
});
test("pack: 壊れた問題は1問ずつエラー", () => {
  const p = pack();
  p.questions[0].answer = 9;
  p.questions[1].choices = ["1"];
  assert.equal(L.readPack(p, "khk-hanbai1", exam).errs.length, 2);
});
test("pack: id は P- で始める（オリジナル問題と混ざらない）", () => {
  const p = pack(); p.questions[0].id = "G-L1-001";
  assert.equal(L.readPack(p, "khk-hanbai1", exam).errs.length, 1);
});
test("isVerified: 過去問は未確認の印を出さない", () => assert.ok(L.isVerified({ status: "past" }, {})));
