const test = require("node:test"); const assert = require("node:assert/strict");
const L = require("../logic.js");
const exam = { domains: [{ n: 1, tasks: [{ id: "1.1" }] }] };
const ok = { id: "CLF-1.1-001", cert: "aws-clf", domain: 1, task: "1.1", type: "single", question: "q",
  choices: ["a","b","c","d"], answer: [1], explanation: "e", refs: [{ title: "t", url: "https://docs.aws.amazon.com/x" }],
  checked: "2026-12-02", rev: 1, status: "unverified" };
test("正しい問題はエラーなし", () => assert.deepEqual(L.validateQuestions([ok], exam), []));
test("refs が空ならエラー", () => assert.equal(L.validateQuestions([{ ...ok, refs: [] }], exam).length, 1));
test("id の重複はエラー", () => assert.equal(L.validateQuestions([ok, ok], exam).length, 1));
test("択一は4択・正解1つ", () => {
  assert.equal(L.validateQuestions([{ ...ok, choices: ["a","b","c"] }], exam).length, 1);
  assert.equal(L.validateQuestions([{ ...ok, answer: [0, 1] }], exam).length, 1);
});
test("複数選択は5択以上・正解2つ以上", () => {
  const m = { ...ok, type: "multi", choices: ["a","b","c","d","e"], answer: [0, 2] };
  assert.deepEqual(L.validateQuestions([m], exam), []);
  assert.equal(L.validateQuestions([{ ...m, answer: [0] }], exam).length, 1);
  assert.equal(L.validateQuestions([{ ...m, choices: ["a","b","c","d"] }], exam).length, 1);
});
test("answer が範囲外ならエラー", () => assert.equal(L.validateQuestions([{ ...ok, answer: [4] }], exam).length, 1));
test("task が exam にないならエラー", () => assert.equal(L.validateQuestions([{ ...ok, task: "9.9" }], exam).length, 1));
test("url が https でないならエラー", () => assert.equal(L.validateQuestions([{ ...ok, refs: [{ title: "t", url: "http://x" }] }], exam).length, 1));
test("カード: id重複・refsなし・notThis の id が存在しない はエラー", () => {
  const c = { id: "s3", name: "Amazon S3", group: "ストレージ", oneLine: "x", useFor: ["y"], notThis: [], refs: ok.refs, checked: "2026-12-02", status: "unverified" };
  assert.deepEqual(L.validateCards([c]), []);
  assert.equal(L.validateCards([c, c]).length, 1);
  assert.equal(L.validateCards([{ ...c, refs: [] }]).length, 1);
  assert.equal(L.validateCards([{ ...c, notThis: [{ id: "nope", diff: "d" }] }]).length, 1);
});

// ---------- Task 2 ----------
test("isCorrect: 完全一致のみ", () => {
  assert.equal(L.isCorrect([0, 2], [2, 0]), true);
  assert.equal(L.isCorrect([0, 2], [0]), false);
  assert.equal(L.isCorrect([0, 2], [0, 2, 3]), false);
  assert.equal(L.isCorrect([0, 2], [0, 3]), false);
  assert.equal(L.isCorrect([1], [1]), true);
  assert.equal(L.isCorrect([0, 2], [0, 0]), false);
});
test("togglePick: 2回押すと外れる・重複しない", () => {
  assert.deepEqual(L.togglePick(L.togglePick([], 2), 2), []);
  assert.deepEqual(L.togglePick([1], 3).sort(), [1, 3]);
});
test("shuffledOrder は並べ替え", () => assert.deepEqual(L.shuffledOrder(5).slice().sort(), [0,1,2,3,4]));
test("choiceLabel は A から", () => { assert.equal(L.choiceLabel(0), "A"); assert.equal(L.choiceLabel(4), "E"); });
test("addDays は月をまたぐ", () => assert.equal(L.addDays("2026-12-30", 3), "2027-01-02"));
test("applyAnswer: 不正解→翌日", () => {
  const r = L.applyAnswer(undefined, false, false, "2026-12-02", "t").rec;
  assert.deepEqual([r.wrong, r.streak, r.due], [1, 0, "2026-12-03"]);
});
test("applyAnswer: 復習で正解→3日後→7日後→卒業", () => {
  let r = { wrong: 1, streak: 0, due: "2026-12-03" };
  r = L.applyAnswer(r, true, true, "2026-12-03", "t").rec; assert.equal(r.due, "2026-12-06");
  r = L.applyAnswer(r, true, true, "2026-12-06", "t").rec; assert.equal(r.due, "2026-12-13");
  const g = L.applyAnswer(r, true, true, "2026-12-13", "t"); assert.deepEqual([g.rec, g.graduated], [null, true]);
});
test("applyAnswer: 復習以外で正解したら記録はそのまま", () => {
  const r = { wrong: 1, streak: 0, due: "2026-12-03" };
  assert.deepEqual(L.applyAnswer(r, true, false, "2026-12-02", "t"), { rec: r, graduated: false });
  assert.deepEqual(L.applyAnswer(undefined, true, false, "2026-12-02", "t"), { rec: null, graduated: false });
});
test("markLucky: wrong は増やさず lucky を数える", () => {
  const r = L.markLucky({ wrong: 1, streak: 2, lucky: 0 }, "2026-12-02", "t");
  assert.deepEqual([r.wrong, r.streak, r.lucky, r.due], [1, 0, 1, "2026-12-03"]);
});
test("setCause: 選び直しても二重に数えない", () => {
  let c = L.setCause({}, "Q1", "knowledge", null);
  c = L.setCause(c, "Q1", "misread", "knowledge");
  assert.deepEqual(c.Q1, { last: "misread", n: { knowledge: 0, misread: 1 } });
});
test("causeTable: 未記入を数える", () => {
  const qs = [{ id: "Q1", domain: 2 }, { id: "Q2", domain: 2 }];
  const t = L.causeTable(qs, { Q1: 2, Q2: 1 }, { Q1: { last: "confusion", n: { confusion: 1 } } });
  assert.equal(t[2].confusion, 1); assert.equal(t[2].none, 2); assert.equal(t[1].none, 0);
});
test("domainStats: 解いていない分野は rate null", () => {
  const s = L.domainStats([{ id: "Q1", domain: 1 }], { Q1: { n: 4, c: 3 } });
  assert.equal(s[0].rate, 0.75); assert.equal(s[1].rate, null);
});
test("isVerified: rev が上がると未確認に戻る", () => {
  const v = { "Q1@1": 1 };
  assert.equal(L.isVerified({ id: "Q1", rev: 1, status: "unverified" }, v), true);
  assert.equal(L.isVerified({ id: "Q1", rev: 2, status: "unverified" }, v), false);
  assert.equal(L.isVerified({ id: "Q1", rev: 2, status: "verified" }, {}), true);
});
test("safeParse: 壊れた値は fallback", () => {
  assert.deepEqual(L.safeParse("{x", {}), {});
  assert.deepEqual(L.safeParse(null, {}), {});
  assert.deepEqual(L.safeParse("[1]", {}), {});
  assert.deepEqual(L.safeParse('{"a":1}', {}), { a: 1 });
  assert.deepEqual(L.safeParse("[1]", []), [1]);
  assert.equal(L.safeParse('"2026-12-24"', null), "2026-12-24");
});
test("checkBackup: ITパスのバックアップは断る", () => {
  assert.equal(L.checkBackup({ app: "itpass-study" }).ok, false);
  assert.equal(L.checkBackup(null).ok, false);
  assert.equal(L.checkBackup(L.makeBackup({ "aws-clf": {} }, {}, "t")).ok, true);
});

// ---------- Task 5 ----------
test("findCardTerms: 長い名前を優先・単語の途中は一致しない", () => {
  const cards = [{ id: "s3", name: "Amazon S3", alias: ["S3"] }, { id: "s3g", name: "S3 Glacier", alias: [] }];
  const r = L.findCardTerms("Amazon S3 と S3 Glacier と XS3", cards);
  assert.deepEqual(r.map((x) => x.card.id), ["s3", "s3g"]);
});
test("findCardTerms: 別名でも見つかり、位置を返す", () => {
  const cards = [{ id: "iam", name: "AWS IAM", alias: ["IAM"] }];
  const r = L.findCardTerms("まず IAM ユーザーを作る", cards);
  assert.deepEqual(r.map((x) => [x.start, x.end, x.card.id]), [[3, 6, "iam"]]);
});
test("findCardTerms: 日本語の語は前後に関係なく一致する", () => {
  const cards = [{ id: "srm", name: "責任共有モデル", alias: [] }];
  assert.equal(L.findCardTerms("AWSの責任共有モデルでは", cards).length, 1);
});

// ---------- 最終レビューの修正 ----------
test("sanitize: examDay は YYYY-MM-DD の文字列だけ", () => {
  assert.equal(L.sanitize("examDay", 5), null);
  assert.equal(L.sanitize("examDay", {}), null);
  assert.equal(L.sanitize("examDay", "あした"), null);
  assert.equal(L.sanitize("examDay", "2027-01-20"), "2027-01-20");
});
test("sanitize: 記録の中の壊れた項目は捨てる", () => {
  assert.deepEqual(L.sanitize("records", { a: null, b: 3, c: { wrong: 1 } }), { c: { wrong: 1 } });
  assert.deepEqual(L.sanitize("causes", { x: null, y: { last: "misread", n: { misread: 1 } } }), { y: { last: "misread", n: { misread: 1 } } });
  assert.deepEqual(L.sanitize("causes", { z: { last: "misread", n: null } }), { z: { last: "misread", n: {} } });
  assert.deepEqual(L.sanitize("stats", { s: { n: 2, c: 1 }, t: "x" }), { s: { n: 2, c: 1 } });
  assert.deepEqual(L.sanitize("daily", { "2026-12-01": 3, bad: "x" }), { "2026-12-01": 3 });
  assert.deepEqual(L.sanitize("records", null), {});
});
test("isFlagged: 直して rev が上がったら、要修正から外れる", () => {
  const flags = { Q1: { memo: "", at: "t", rev: 1 } };
  assert.equal(L.isFlagged({ id: "Q1", rev: 1 }, flags), true);
  assert.equal(L.isFlagged({ id: "Q1", rev: 2 }, flags), false);
  assert.equal(L.isFlagged({ id: "Q2", rev: 1 }, flags), false);
  assert.equal(L.isFlagged({ id: "Q1", rev: 1 }, { Q1: { memo: "" } }), true); // rev のない古い印
});
test("checkBackup: 中身が空・壊れたバックアップは断る", () => {
  assert.equal(L.checkBackup({ app: "cloudcert-study", certs: { "aws-clf": null } }).ok, false);
  assert.equal(L.checkBackup({ app: "cloudcert-study", certs: {} }).ok, false);
  assert.equal(L.checkBackup({ app: "cloudcert-study", certs: { "aws-clf": "x" } }).ok, false);
  assert.equal(L.checkBackup({ app: "cloudcert-study", certs: { "aws-clf": { records: {} } } }).ok, true);
});
