const test = require("node:test"); const assert = require("node:assert/strict");
const fs = require("node:fs"); const path = require("node:path"); const vm = require("node:vm");
const L = require("../logic.js");
// データファイルを実行して、const で宣言された名前を取り出す
function loadData(rel, names) {
  const src = fs.readFileSync(path.join(__dirname, "..", rel), "utf8");
  const ctx = {};
  vm.runInNewContext(src + "\n;this.__x = {" + names.map((n) => n + ": typeof " + n + " !== 'undefined' ? " + n + " : undefined").join(",") + "};", ctx);
  return ctx.__x;
}
const { EXAM_AWS_CLF } = loadData("data/aws-clf/exam.js", ["EXAM_AWS_CLF"]);
const { QUESTIONS_AWS_CLF } = loadData("data/aws-clf/questions.js", ["QUESTIONS_AWS_CLF"]);
const { CARDS_AWS_CLF } = loadData("data/aws-clf/cards.js", ["CARDS_AWS_CLF"]);
const { CERTS } = loadData("data/certs.js", ["CERTS"]);

test("exam: タスク19件・重みの合計100", () => {
  assert.equal(EXAM_AWS_CLF.domains.reduce((s, d) => s + d.tasks.length, 0), 19);
  assert.equal(EXAM_AWS_CLF.domains.reduce((s, d) => s + d.weight, 0), 100);
});
test("certs に aws-clf がある", () => assert.equal(CERTS[0].id, "aws-clf"));
test("問題データに誤りがない", () => assert.deepEqual(L.validateQuestions(QUESTIONS_AWS_CLF, EXAM_AWS_CLF), []));
test("カードデータに誤りがない", () => assert.deepEqual(L.validateCards(CARDS_AWS_CLF), []));
module.exports = { loadData };

test("問題の数：分野ごとに 10・12・13・5 問、全19タスクに1問以上、複数選択8問以上", () => {
  const byDomain = [1, 2, 3, 4].map((d) => QUESTIONS_AWS_CLF.filter((q) => q.domain === d).length);
  assert.deepEqual(byDomain, [10, 12, 13, 5]);
  const tasks = new Set(QUESTIONS_AWS_CLF.map((q) => q.task));
  EXAM_AWS_CLF.domains.forEach((d) => d.tasks.forEach((t) => assert.ok(tasks.has(t.id), "タスク " + t.id + " に問題がない")));
  assert.ok(QUESTIONS_AWS_CLF.filter((q) => q.type === "multi").length >= 8);
});
test("カードは35枚以上、全部 unverified で入っている", () => {
  assert.ok(CARDS_AWS_CLF.length >= 35);
  assert.ok(CARDS_AWS_CLF.every((c) => c.status === "unverified"));
  assert.ok(QUESTIONS_AWS_CLF.every((q) => q.status === "unverified" && q.rev === 1));
});
test("複数選択の正解は、選択肢の並びの最初に偏らない（全部が先頭2つではない）", () => {
  const m = QUESTIONS_AWS_CLF.filter((q) => q.type === "multi");
  assert.ok(m.some((q) => q.answer.some((a) => a >= 2)));
});

// ---------- 高圧ガス（第一種販売） ----------
const { EXAM_KHK_HANBAI1 } = loadData("data/khk-hanbai1/exam.js", ["EXAM_KHK_HANBAI1"]);
const { QUESTIONS_KHK_HANBAI1 } = loadData("data/khk-hanbai1/questions.js", ["QUESTIONS_KHK_HANBAI1"]);
test("高圧ガス：問題データに誤りがない", () => assert.deepEqual(L.validateQuestions(QUESTIONS_KHK_HANBAI1, EXAM_KHK_HANBAI1), []));
test("高圧ガス：計算問題の作り方が全部入っている", () => {
  const gens = QUESTIONS_KHK_HANBAI1.filter((q) => q.type === "calc").map((q) => q.gen).sort();
  assert.deepEqual(Array.from(gens), Object.keys(L.CALC).sort());
});
test("高圧ガス：記述の根拠に条文や資料の名前がある", () => {
  QUESTIONS_KHK_HANBAI1.filter((q) => q.type === "combo").forEach((q) => q.statements.forEach((s, i) => assert.ok(s.ref, q.id + " の記述" + (i + 1) + " に ref がない")));
});
