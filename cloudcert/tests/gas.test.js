// 高圧ガス（組み合わせ問題・計算問題）のテスト
const test = require("node:test"); const assert = require("node:assert/strict");
const L = require("../logic.js");
const exam = { domains: [{ n: 1, tasks: [{ id: "L1" }] }] };
const combo = { id: "G-L1-001", cert: "khk-hanbai1", domain: 1, task: "L1", type: "combo", question: "次の記述のうち、正しいものはどれか。",
  statements: [{ text: "a", ok: true, why: "x" }, { text: "b", ok: false, why: "y" }, { text: "c", ok: true, why: "z" }],
  combos: [["イ"], ["ロ"], ["イ", "ハ"], ["ロ", "ハ"], ["イ", "ロ", "ハ"]],
  explanation: "e", refs: [{ title: "t", url: "https://laws.e-gov.go.jp/law/326AC0000000204" }], checked: "2026-12-02", rev: 1, status: "unverified" };

test("comboAnswer: 正しい記述の集まりと同じ組み合わせの番号", () => assert.equal(L.comboAnswer(combo), 2));
test("comboAnswer: 一致するものがなければ -1", () => assert.equal(L.comboAnswer({ ...combo, combos: [["イ"], ["ロ"], ["ハ"], ["ロ", "ハ"], ["イ", "ロ"]] }), -1));
test("validate: 正しい組み合わせ問題はエラーなし", () => assert.deepEqual(L.validateQuestions([combo], exam), []));
test("validate: 一致する組み合わせがないとエラー", () => assert.equal(L.validateQuestions([{ ...combo, combos: [["イ"], ["ロ"], ["ハ"], ["ロ", "ハ"], ["イ", "ロ"]] }], exam).length, 1));
test("validate: 組み合わせは5つ", () => assert.equal(L.validateQuestions([{ ...combo, combos: combo.combos.slice(0, 4) }], exam).length, 1));
test("validate: 記述に理由がないとエラー", () => assert.equal(L.validateQuestions([{ ...combo, statements: [{ text: "a", ok: true }, combo.statements[1], combo.statements[2]] }], exam).length, 1));
test("validate: 計算問題は gen が必要", () => {
  const c = { ...combo, type: "calc", gen: "cylinderPressure" }; delete c.statements; delete c.combos;
  assert.deepEqual(L.validateQuestions([c], exam), []);
  assert.equal(L.validateQuestions([{ ...c, gen: "nope" }], exam).length, 1);
});
test("comboLabel: イ、ハ の形", () => assert.equal(L.comboLabel(["イ", "ハ"]), "イ、ハ"));

// 計算：令和8年度・令和7年度の本番と同じ数値で、本番の正解になること
test("CALC: 標準状態 8.7m3 のアンモニアの質量 → 6.6kg", () => assert.equal(L.CALC.stdVolumeToMass.solve({ gas: "アンモニア", vol: 8.7 }), "6.6"));
test("CALC: 窒素1.0m3と二酸化炭素7.0m3の平均分子量 → 42", () => assert.equal(L.CALC.avgMolWeight.solve({ a: "窒素", va: 1, b: "二酸化炭素", vb: 7 }), "42"));
test("CALC: 40Lに窒素4.2kg、25℃の圧力 → 9.3MPa", () => assert.equal(L.CALC.cylinderPressure.solve({ gas: "窒素", mass: 4.2, vol: 40, temp: 25 }), "9.3"));
test("CALC: 40L・15℃・ゲージ9.0MPaの酸素の標準状態の体積 → 3.4m3", () => assert.equal(L.CALC.cylinderStdVolume.solve({ vol: 40, temp: 15, gauge: 9.0 }), "3.4"));
test("CALC: 20kgの液化ガスが標準状態で7.7m3 → 分子量58", () => assert.equal(L.CALC.molWeightFromVolume.solve({ mass: 20, vol: 7.7 }), "58"));
test("CALC: どの作り方も、選択肢5つ・重複なし・正解を含む", () => {
  let s = 1; const rand = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  Object.keys(L.CALC).forEach((k) => {
    for (let i = 0; i < 30; i++) {
      const q = L.CALC[k].make(rand);
      assert.equal(q.choices.length, 5, k);
      assert.equal(new Set(q.choices).size, 5, k + " " + q.choices.join(","));
      assert.ok(q.answer >= 0 && q.answer < 5, k);
      assert.equal(q.choices[q.answer], L.CALC[k].solve(q.params) + q.unit, k);
      assert.ok(q.question && q.explanation, k);
    }
  });
});
test("sanitize: 記述ドリルの記録は {n,c} の形だけ残す", () => {
  assert.deepEqual(L.sanitize("drill", { "G-L1-001#0": { n: 2, c: 1 }, bad: "x", bad2: { n: "1" } }), { "G-L1-001#0": { n: 2, c: 1 } });
});
