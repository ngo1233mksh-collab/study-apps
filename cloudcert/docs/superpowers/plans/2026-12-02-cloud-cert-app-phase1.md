# クラウド資格 学習アプリ Phase 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ITパス版の作りを流用して、AWS Cloud Practitioner（CLF-C02）用の学習アプリを作る。問題演習（択一・複数選択）、ミス原因タグ、サービス早見カードを入れ、資格を差し替えられる形にする。

**Architecture:** ビルドなしの静的サイト（PWA）。採点・集計・復習日程・データ検査など、純粋な計算は `logic.js` に置き、Node の組み込みテストランナーで検査する。画面の処理は `app.js`（問題・記録）と `cards.js`（早見カード）に分ける。データは `data/<資格id>/*.js` に、グローバル変数として置く。

**Tech Stack:** HTML / CSS / JavaScript（ES2017 程度・モジュールなし）、localStorage、Service Worker、`node --test`（Node 22）、Playwright（動作確認のスクリーンショット用。プリインストール済み）

**Spec:** `docs/superpowers/specs/2026-12-02-cloud-cert-app-design.md`

**参考にするITパス版:** `ref-itpass/`（git 管理外。コピー元としてだけ使い、変更しない）

## Global Constraints

- ITパス版のアーティファクト（b21877f4-…）は変更しない。
- localStorage のキー名・Cache Storage の名前は、すべて `cloudcert-` で始める。
- 資格ごとの記録キーは `cloudcert-<certId>-<名前>-v1`。例: `cloudcert-aws-clf-records-v1`
- バックアップの目印は `app: "cloudcert-study"`。それ以外の `app` 値のファイルは読み込みを断る。
- 外部ライブラリは使わない。npm パッケージも入れない。
- 画面の文言は、やさしい日本語にする。色・文字・部品は ITパス版の CSS 変数とクラスをそのまま使う。
- 問題の `refs` は1件以上必須。データに入れる前に、Claude が Web 取得ツールで根拠ページを読み、裏付けを確かめる。
- 問題・カードを入れたときの `status` は、すべて `"unverified"`。
- 対応する画面幅は 390px（スマホ）と 1280px（PC）。横にはみ出さないこと。
- コミットのたびに `node --test tests/` が通っていること。

## Review Focus

1. **古い記録や、壊れた localStorage**（JSON でない値・null・別の形）: ITパス版と同じく、読めなければ空の記録として起動する。真っ白な画面にしない。→ Task 2 の `safeParse` のテスト
2. **問題データを直して `rev` を上げたあと**: 確認済みの印は外れるが、正答率と間違いの記録は残る。→ Task 2 の `isVerified` のテスト
3. **複数選択で、同じ選択肢を2回押して外した場合**（重複・取り消し）: 選んだ数の数え方が狂わない。→ Task 2 の `togglePick` のテスト
4. **出題範囲が0問になる絞り込み**（タスクに問題がない、全部「要修正」になっている）: 空の画面ではなく、「この範囲に問題がありません」と出す。→ Task 4 の手順で確認
5. **ITパスのバックアップや、他のJSONを読み込んだ場合**: 断るメッセージを出し、今の記録は変えない。→ Task 2 の `checkBackup` のテスト

---

## ファイル構成

```
index.html              画面（ITパス版の CSS を流用）。全画面の section を持つ
app.js                  画面の処理：トップ・出題範囲・問題・結果・ミス原因・記録・ミニテスト・★・復習・試験日・バックアップ
cardsui.js              早見カード：一覧・詳細・フラッシュカード・解説の中のサービス名リンク
logic.js                純粋関数（DOM を触らない）。ブラウザでは window.Logic、Node では module.exports
store.js                localStorage の読み書き（資格ごとのキー）。window.Store
sw.js                   オフライン用（キャッシュ名 cloudcert-v1。消すのは cloudcert- で始まる古いものだけ）
manifest.webmanifest    名前「クラウド資格」、短い名前「クラウド資格」
icons/                  新しいアイコン（雲＋丸付け。scripts/make-icons.js で生成）
data/certs.js           const CERTS = [{ id, name, short, examFile }]
data/aws-clf/exam.js    const EXAM_AWS_CLF = { id, name, minutes, total, scored, pass, domains:[{ n, name, weight, tasks:[{ id, name }] }], guideUrl, checked }
data/aws-clf/questions.js  const QUESTIONS_AWS_CLF = [ … ]（設計書 5章の形）
data/aws-clf/cards.js   const CARDS_AWS_CLF = [ … ]（設計書 5章の形）
tests/logic.test.js     logic.js のテスト
tests/data.test.js      データファイルの検査（vm で読み込み、validate* にかける）
scripts/make-icons.js   Playwright で SVG を PNG にする
scripts/shot.js         Playwright でスクリーンショット（390px・1280px）
```

読み込み順: `data/certs.js` → `data/aws-clf/exam.js` → `data/aws-clf/questions.js` → `data/aws-clf/cards.js` → `logic.js` → `store.js` → `app.js` → `cardsui.js`。
資格が1つのうちは、資格の切り替えは画面に出さない。`App.currentCert()` は `CERTS[0]`（または `Store.loadCommon("lastCert")`）を返す。

---

### Task 1: 骨組み（リポジトリ・データの入れ物・テストの仕組み）

**Files:**
- Create: `data/certs.js`, `data/aws-clf/exam.js`, `data/aws-clf/questions.js`（空配列）, `data/aws-clf/cards.js`（空配列）, `logic.js`（`validateQuestions` / `validateCards` だけ）, `tests/data.test.js`, `tests/logic.test.js`, `package.json`（`{"private":true,"scripts":{"test":"node --test tests/"}}` だけ。依存なし）

**Interfaces:**
- Produces:
  - `Logic.validateQuestions(list: Question[], exam: Exam) -> string[]`（エラー文の配列。空なら合格）
  - `Logic.validateCards(list: Card[]) -> string[]`
  - `logic.js` の末尾: `if (typeof module !== "undefined") module.exports = Logic; else window.Logic = Logic;`
  - テストでのデータ読み込み: `loadData(file) -> object`（`vm.runInNewContext` でファイルを実行し、`const` で宣言した名前を返す。`const` は context に乗らないので、実行前にファイル末尾へ `;this.__x = {QUESTIONS_AWS_CLF: typeof QUESTIONS_AWS_CLF!=="undefined"?QUESTIONS_AWS_CLF:undefined, …}` を足して評価する）

- [ ] **Step 1: `data/aws-clf/exam.js` を書く。** 設計書 3章の値をそのまま使う: `minutes:90, total:65, scored:50, pass:700`。分野は `[{n:1,name:"クラウドのコンセプト",weight:24,…},{n:2,name:"セキュリティとコンプライアンス",weight:30},{n:3,name:"クラウドテクノロジーとサービス",weight:34},{n:4,name:"請求、料金、サポート",weight:12}]`。タスク 1.1〜4.3 の19件は、`guideUrl`（https://docs.aws.amazon.com/ja_jp/aws-certification/latest/cloud-practitioner-02/cloud-practitioner-02.html とその分野ページ）を Web 取得ツールで読み、日本語の公式名をそのまま写す。`checked:"2026-12-02"`。

- [ ] **Step 2: 失敗するテストを書く（`tests/logic.test.js`）**

```js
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
```

1つのエラーにつき、1行のエラー文を返す（エラー文には問題の id を含める）。

- [ ] **Step 3: `npm test` が失敗することを確認する。** 期待結果: `validateQuestions is not a function` で FAIL

- [ ] **Step 4: `validateQuestions` と `validateCards` を実装する。**

- [ ] **Step 5: `tests/data.test.js` を書く。** 3つのデータファイルを読み込み、`validateQuestions(QUESTIONS_AWS_CLF, EXAM_AWS_CLF)` と `validateCards(CARDS_AWS_CLF)` が `[]` を返すことを確かめる。exam のタスクが合計19件、weight の合計が100であることも確かめる。

- [ ] **Step 6: `npm test` が通ることを確認する。**

- [ ] **Step 7: コミットする。** `git add -A && git commit -m "骨組み：データの入れ物と検査"`

---

### Task 2: 計算の部品（logic.js・store.js）

**Files:**
- Modify: `logic.js`
- Create: `store.js`
- Test: `tests/logic.test.js`

**Interfaces:**
- Consumes: Task 1 の `Logic`
- 補足: `markLucky` は `lucky`（回数）も +1 する（Task 4 で使う）。テスト: `L.markLucky({wrong:1,streak:2,lucky:0},"2026-12-02","t")` が `{wrong:1, streak:0, lucky:1, due:"2026-12-03", …}` になる。
- Produces（すべて `Logic.` から使う。DOM を触らない）:
  - `isCorrect(answer: number[], picked: number[]) -> boolean`: 集合として完全一致なら true。順番は関係ない。
  - `togglePick(picked: number[], i: number) -> number[]`: i があれば外し、なければ足した、新しい配列を返す（重複しない）。
  - `shuffledOrder(n: number, rand = Math.random) -> number[]`: 0..n-1 の並べ替え（Fisher–Yates）。
  - `choiceLabel(i) -> "A".."Z"`
  - `dayStr(d: Date) -> "YYYY-MM-DD"`、`addDays(day: string, n: number) -> string`
  - `REVIEW_GAP = [1, 3, 7]`、`GRADUATE = 3`
  - `applyAnswer(rec: Rec|undefined, ok: boolean, isReview: boolean, today: string, nowIso: string) -> { rec: Rec|null, graduated: boolean }`: ITパス版の `markWrong` と、復習で正解したときの処理（`ref-itpass/app.js:54-62, 670-690`）を純粋関数にしたもの。不正解なら `wrong+1・streak=0・due=今日+1`。復習で正解なら `streak+1`、`streak>=3` で `rec:null・graduated:true`、そうでなければ `due=今日+REVIEW_GAP[streak]`。復習以外で正解したら、rec はそのまま。`Rec = { wrong, streak, last, due }`
  - `markLucky(rec, today, nowIso) -> Rec`: 「たまたま正解」。wrong は増やさず、streak=0・due=今日+1。
  - `CAUSES = [{key:"knowledge",label:"知識不足"},{key:"confusion",label:"用語の混同"},{key:"misread",label:"読み違い"},{key:"timeout",label:"時間切れ"}]`
  - `setCause(causes: {[id]: CauseRec}, id: string, key: string, prevKey: string|null) -> {[id]: CauseRec}`: `CauseRec = { last: key, n: {[key]: count} }`。prevKey は「同じ結果画面で選び直したとき」の、前の選択。prevKey があれば、その数を1減らしてから key を足す（あとで変えても二重に数えない）。
  - `causeTable(questions, misses: {[id]: number}, causes) -> { [domain: number]: { knowledge, confusion, misread, timeout, none } }`: misses は問題ごとの「間違えた回数＋たまたま正解の回数」。none = misses − 原因の合計（0未満にしない）。
  - `domainStats(questions, stats: {[id]: {n, c}}) -> [{ domain, n, c, rate: number|null }]`: 分野1〜4の順。n=0 なら rate は null。
  - `verifiedKey(q) -> "\${q.id}@\${q.rev}"`、`isVerified(q, verified: {[key]: 1}) -> boolean`: `q.status === "verified"` か、verified に `verifiedKey(q)` があれば true。
  - `safeParse(text: string|null, fallback) -> any`: JSON でない・null・型が違う（fallback がオブジェクトなのに配列が来た、など）場合は fallback を返す。
  - `BACKUP_APP = "cloudcert-study"`、`makeBackup(all: {[certId]: CertData}, common: object, nowIso) -> object`、`checkBackup(obj) -> { ok: true, data } | { ok: false, reason: string }`: `app` が違えば `reason:"このアプリのバックアップではないようです"`。
- Produces（`Store.`）:
  - `Store.key(certId, name) -> "cloudcert-<certId>-<name>-v1"`
  - `Store.load(certId, name, fallback)` / `Store.save(certId, name, value)`: localStorage を使い、例外は握りつぶす（プライベートブラウズ対策。ITパス版と同じ）。
  - 資格に関係しない設定（最後に選んだ資格、最後のバックアップ日時）は `Store.loadCommon(name, fallback)` / `Store.saveCommon(name, value)`。キーは `cloudcert-<name>-v1`。
  - 資格ごとの記録の名前: `records`, `stats`, `causes`, `verified`, `flags`（`{[id]: { memo, at }}`）, `qstars`, `cardMarks`（`{[cardId]: { ok, ng }}`）, `range`, `daily`, `examDay`

- [ ] **Step 1: 失敗するテストを足す**

```js
test("isCorrect: 完全一致のみ", () => {
  assert.equal(L.isCorrect([0, 2], [2, 0]), true);   // 順番違い
  assert.equal(L.isCorrect([0, 2], [0]), false);     // 1つ足りない
  assert.equal(L.isCorrect([0, 2], [0, 2, 3]), false); // 1つ多い
  assert.equal(L.isCorrect([0, 2], [0, 3]), false);  // 1つ違う
  assert.equal(L.isCorrect([1], [1]), true);
});
test("togglePick: 2回押すと外れる・重複しない", () => {
  assert.deepEqual(L.togglePick(L.togglePick([], 2), 2), []);
  assert.deepEqual(L.togglePick([1], 3).sort(), [1, 3]);
});
test("shuffledOrder は並べ替え", () => assert.deepEqual(L.shuffledOrder(5).slice().sort(), [0,1,2,3,4]));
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
});
test("checkBackup: ITパスのバックアップは断る", () => {
  assert.equal(L.checkBackup({ app: "itpass-study" }).ok, false);
  assert.equal(L.checkBackup(null).ok, false);
  assert.equal(L.checkBackup(L.makeBackup({ "aws-clf": {} }, {}, "t")).ok, true);
});
```

- [ ] **Step 2: `npm test` が失敗することを確認する。**
- [ ] **Step 3: 上の Interfaces どおりに `logic.js` と `store.js` を実装する。** `store.js` は `Logic.safeParse` を使って読む。
- [ ] **Step 4: `npm test` が全部通ることを確認する。**
- [ ] **Step 5: コミットする。** `"計算の部品：採点・復習・ミス原因・集計・バックアップ検査"`

---

### Task 3: 画面の土台と問題演習（区切り1）

**Files:**
- Create: `index.html`, `app.js`, `sw.js`, `manifest.webmanifest`, `icons/*`, `scripts/make-icons.js`, `scripts/shot.js`
- Modify: `data/aws-clf/questions.js`（動作確認用に、Task 6 の手順で作った本物の問題を、分野1から4問入れる。うち1問は複数選択）

**Interfaces:**
- Consumes: `Logic.*`, `Store.*`, `CERTS`, `EXAM_AWS_CLF`, `QUESTIONS_AWS_CLF`
- Produces（cardsui.js が使う）:
  - `window.App.currentCert() -> { cert, exam, questions, cards }`
  - `window.App.show(sectionId)`: ITパス版の `show()` と同じ。body の `data-screen` を変える。
  - `window.App.linkify(text: string) -> DocumentFragment`: 解説の中の文字列を、テキストノードとリンクボタンに分ける。cardsui.js が `App.setLinker(fn)` で中身を差し込む。差し込むまでは、ただの文字。

- [ ] **Step 1: `index.html` を作る。** `ref-itpass/index.html` から、`<head>` の CSS と `.bar`・トップ・出題範囲・問題・結果・空の画面・10問ミニテストの結果の section をコピーする。年度・本番モード・用語集・用語クイズに関わる部分は消す。タイトルは「クラウド資格 学習アプリ」、バーの表示は「AWS クラウドプラクティショナー」（資格の `name`）。出題範囲の「年度」の行は「分野」に、「テーマ」の select は「タスク」（`1.1 …` の形）に置き換える。

- [ ] **Step 2: 問題画面と結果画面に、新しい部品を足す**（CSS は既存の変数を使う）
  - 問題画面:
    - `#q-status`: 未確認なら「未確認の問題」のバッジ（`--note` の黄色）
    - `#q-picks`: 「2つ選んでください（いま1つ）」
    - `#q-submit`: 「答える」ボタン。複数選択のときだけ表示し、選んだ数がちょうど指定の数のときだけ押せる。
    - 複数選択の選択肢は、押すと `.picked` が付いたり外れたりする（ITパス版の本番モードの `.choice.picked` を流用）。
  - 結果画面: 既存の部品のあとに、次を足す。
    - `#r-refs`: 「根拠（公式ドキュメント）」の見出しと、リンクの一覧。`target="_blank" rel="noopener"`
    - `#r-checked`: 「内容を確かめた日：2026年12月2日」
    - `#r-verify`: 「根拠を読んで、正しいと確認した」ボタン。確認済みなら「確認済み ✓」にして押せなくする。
    - `#r-flag`: 「この問題はおかしい」ボタン。押すとメモ欄と「送る」ボタンを開く。保存先は `flags[id] = { memo, at }`

- [ ] **Step 3: `app.js` を書く。** ITパス版の `app.js` から、次のものを、`Store` と `Logic` を使う形に直して持ってくる。
  - 流用するもの: 出題順（全問出してから並べ直す）、ランダム／順番、復習（`Logic.applyAnswer`）、★気になる、たまたま正解（`Logic.markLucky`）、10問ミニテスト、今日の数・連続日数・7日間、試験日、ホーム画面に追加の案内
  - 絞り込み: `range = { domain: "all"|1..4, task: "all"|"1.1"…, order }`
  - 出題から外すもの: `flags` にある問題。
  - 選択肢: 出すたびに `Logic.shuffledOrder` で並べ替え、記号は `Logic.choiceLabel`。記録・採点は元の番号で行う。
  - 択一は、押したらすぐ `showResult([元の番号])`。複数選択は `#q-submit` で `showResult(picked)`。
  - 結果画面の「正しい答え／あなたの答え」は、表示中の記号と選択肢の文で出す。複数あるときは改行でつなぐ。

- [ ] **Step 4: `sw.js` と `manifest.webmanifest` を書く。**
  - `sw.js`: `VERSION = "cloudcert-v1"`。activate では `k.startsWith("cloudcert-") && k !== VERSION` のものだけを消す。fetch は、キャッシュを先に見て、なければネットに取りに行き、取れたらキャッシュに入れる。ITパス版のキャッシュが同じドメインにあっても、消さない。
  - manifest: `name: "クラウド資格 学習アプリ"`、`short_name: "クラウド資格"`、`theme_color: "#f3f5f8"`

- [ ] **Step 5: アイコンを作る。** `scripts/make-icons.js` で SVG（青地 `#2d5be3` に白い雲の形。その下に、ITパス版と同じ「丸付けの4つの丸」）を、Playwright で 512・192・180（apple-touch）・32 の PNG にする。実行コマンド: `node scripts/make-icons.js`。期待結果: `icons/` に4ファイルができる。

- [ ] **Step 6: 動作確認する。** `scripts/shot.js` は、`python3 -m http.server 8765` で配信したページを開き、指定の操作をしてスクリーンショットを撮る。次を確かめる。
  - 390px と 1280px の両方で、トップ・択一の結果・複数選択（1つ選んだ状態／正解の結果）・未確認バッジ・根拠リンクを撮る。
  - 横スクロールがないこと（`document.documentElement.scrollWidth <= innerWidth` を、スクリプトで確認する）。
  - 分野を、問題のない分野にしたとき、「この範囲に問題がありません」が出ること（Review Focus 4）。
  - localStorage の `cloudcert-aws-clf-records-v1` に、壊れた文字列を入れてから再読み込みしても、トップが出ること（Review Focus 1）。

- [ ] **Step 7: `npm test` が通ることを確認して、コミットする。** `"問題演習：択一・複数選択・根拠表示・確認済み・要修正"`

- [ ] **Step 8: 区切り1として公開する。** 新しい非公開アーティファクトとして公開する（`publish_files`。title「クラウド資格 学習アプリ」。`ref-itpass/`・`docs/`・`tests/`・`scripts/` は含めない）。slug を `docs/superpowers/plans/` のこのファイルの末尾に記録する。ユーザーにリンクを伝え、動作確認をお願いする。

---

### Task 4: ミス原因タグと記録画面（区切り2）

**Files:**
- Modify: `index.html`, `app.js`

**Interfaces:**
- Consumes: `Logic.CAUSES`, `Logic.setCause`, `Logic.causeTable`, `Logic.domainStats`, `Store`（`causes`, `flags`, `stats`, `records`）

- [ ] **Step 1: 結果画面に `#r-causes` を足す。**
  - 不正解のとき、または「たまたま正解」を押したあとに、「間違えた原因は？」と 4 つのボタン（`.seg-btn` を流用、`aria-pressed`）を出す。
  - 押したら `Logic.setCause(causes, id, key, prevKeyOnThisScreen)` を呼んで保存する。
  - 同じ画面での選び直しは、前の選択を差し引く。
  - 選ばずに次へ進んでもよい。

- [ ] **Step 2: 記録画面を作る。** 上から次の順に並べる。
  1. 分野別の正答率（`Logic.domainStats`。ITパス版の `.stat-row` を流用。全体の行を先頭に置く）
  2. 「間違えた原因」の表（`Logic.causeTable`）。行が分野、列が4つの原因と「未記入」。数字のセルは押せるボタンにし、押すとその分野・その原因で最後に間違えた問題の一覧を出す。一覧から「この問題を解く」を押せる。
  3. 「要修正の問題」（`flags`。メモと日時。「解く」と「印を消す」）
  4. 間違えた問題の記録（ITパス版と同じ）
  5. リセットのボタン（ITパス版と同じ確認つき）
  - `misses` は、`records[id].wrong` と、たまたま正解の回数（`records[id].lucky`。Task 2 の `markLucky` が +1 している）の合計にする。

- [ ] **Step 3: 動作確認する。** スクリプトで、2問をわざと間違えて原因を付け、1問は原因を付けずに進める。記録画面で、原因のセルに1、未記入のセルに1が出ることを確かめる。スクリーンショットは 390px と 1280px。

- [ ] **Step 4: `npm test` が通ることを確認して、コミットする。** その後、アーティファクトを再公開し、ユーザーに確認をお願いする。

---

### Task 5: サービス早見カード（区切り3）

**Files:**
- Create: `cardsui.js`
- Modify: `index.html`（`#cards-screen`、`#card-detail-screen`、`#flash-screen`、トップのボタン）、`app.js`（トップのボタンと `App.setLinker`）

**Interfaces:**
- Consumes: `App.currentCert()`, `App.show()`, `App.setLinker(fn)`, `Store`（`cardMarks`）
- Produces: `Cards.findInText(text, cards) -> [{ start, end, card }]`。重ならず、長い名前を優先する。`card.name` と `card.alias`（任意の配列。例: `["S3"]`）の両方で探す。英字の語は、前後が英数字なら一致させない（ITパス版の `isWholeWord` と同じ考え方）。これは純粋関数なので `logic.js` に `Logic.findCardTerms` として置き、テストする。

- [ ] **Step 1: 失敗するテストを足す**

```js
test("findCardTerms: 長い名前を優先・単語の途中は一致しない", () => {
  const cards = [{ id: "s3", name: "Amazon S3", alias: ["S3"] }, { id: "s3g", name: "S3 Glacier", alias: [] }];
  const r = L.findCardTerms("Amazon S3 と S3 Glacier と XS3", cards);
  assert.deepEqual(r.map((x) => x.card.id), ["s3", "s3g"]);
});
```

- [ ] **Step 2: 失敗を確認し、`Logic.findCardTerms` を実装し、通ることを確認する。**

- [ ] **Step 3: カードの一覧画面を作る。**
  - グループ見出しごとに並べる。グループの順番は「概念・料金」「コンピューティング」「ストレージ」「データベース」「ネットワーク」「セキュリティ」「管理・監視」「その他」。
  - 検索欄で、name・alias・oneLine を部分一致で探す。
  - 「★苦手だけ」の切り替えを付ける。苦手 = `cardMarks[id].ng >= 2` かつ `ng > ok`。
  - 未確認のカードには、小さく「未確認」と出す。

- [ ] **Step 4: カードの詳細を作る。**
  - 表示するもの: 名前・グループ・一言・使う場面・「似ているけど違う」（相手の名前を押すと、そのカードへ移る）・根拠リンク・確かめた日
  - 下に「このカードの確認済み」ボタンを置く（問題と同じ `verified` を使い、キーは `card:<id>@1`）。

- [ ] **Step 5: フラッシュカードを作る。**
  - 出題範囲: すべて／グループ／★苦手。向きは「名前→説明」か「説明→名前」。
  - 押すとめくれる。「覚えた／まだ」で、`cardMarks` の ok / ng を +1 する。
  - 「まだ」のカードは、そのセットの最後にもう一度入れる。2回目の「まだ」では、もう入れない。
  - セットが終わったら、「覚えた n 枚・まだ m 枚」を出す。

- [ ] **Step 6: 解説のリンクを作る。** `App.setLinker` に、`findCardTerms` を使った関数を渡す。結果画面の解説では、サービス名に点線の下線を付ける（ITパス版の `.term` を流用）。押すと、解説の下に小さなカード（`.termcard` を流用。一言＋「くわしく見る」）を出す。

- [ ] **Step 7: 動作確認する（390px・1280px）。** 一覧・検索・詳細・フラッシュカードの裏表・解説の下線を、スクリーンショットで確かめる。コミットし、アーティファクトを再公開する。

---

### Task 6: 問題とカードのデータ（40問・約40枚）

各回の作業手順（全部の回で同じ）:
1. 試験ガイドの、そのタスクの「対象知識・対象スキル」を読む。
2. 1つの論点について、オリジナルの問題文を書く。ダンプや他社の問題集は検索しない・見ない。
3. 根拠にする AWS 公式ページ（日本語があれば ja_jp）を、Web 取得ツール（Parallel `web_fetch` / Tavily `tavily_extract`）で開く。正解と、各選択肢が誤りである理由が、そのページで裏付けられることを確かめる。裏付けられなければ、問題を書き直すか、捨てる。
4. `checked` に取得した日、`rev: 1`、`status: "unverified"` を入れる。
5. `npm test` を通す（データ検査）。

**Files:**
- Modify: `data/aws-clf/questions.js`, `data/aws-clf/cards.js`

- [ ] **Step 1: 分野1を10問書く**（1.1〜1.4 のそれぞれに2問以上。うち複数選択を2〜3問）。`npm test` → コミット。
- [ ] **Step 2: 分野2を12問書く**（2.1〜2.4。責任共有モデルを2問以上。うち複数選択を3問）。`npm test` → コミット。
- [ ] **Step 3: 分野3を13問書く**（3.1〜3.8 のそれぞれに1問以上。うち複数選択を3問）。`npm test` → コミット。
- [ ] **Step 4: 分野4を5問書く**（4.1〜4.3。うち複数選択を1問）。`npm test` → コミット。
- [ ] **Step 5: カードを書く。** サービス約30枚と、「概念・料金」約10枚。サービスは、試験ガイドの「対象の AWS サービス」にあるものから選ぶ。カードの `notThis` に書く相手は、必ず同じファイルに入っているカードにする（データ検査で確かめる）。`npm test` → コミット。
- [ ] **Step 6: 件数を確かめるテストを `tests/data.test.js` に足す。** 分野ごとに `[10, 12, 13, 5]` 問、全19タスクに1問以上、複数選択が合計8問以上、カードが35枚以上。`npm test` → コミット。

---

### Task 7: バックアップと仕上げ

**Files:**
- Modify: `index.html`, `app.js`

- [ ] **Step 1: バックアップ画面を、ITパス版からコピーして直す。**
  - 保存の中身: `Logic.makeBackup({ [certId]: { records, stats, causes, verified, flags, qstars, cardMarks, range, daily, examDay } }, { lastCert }, nowIso)`
  - ファイル名: `cloudcert-backup-YYYYMMDD-HHMM.json`
  - 読み込みは `Logic.checkBackup` で確かめる。だめなら、その理由を表示して、記録を変えない（Review Focus 5）。
  - 中身の説明: 「間違えた問題 n 問・正答率の記録 n 問分・原因の記録 n 問・確認済み n 件・要修正 n 問・苦手なカード n 枚・勉強した日 n 日」

- [ ] **Step 2: 受け入れ基準（設計書 9章）を、1つずつ確かめる。** スクリプトとスクリーンショットで確かめ、結果を表にしてユーザーに見せる。7番（ITパスの記録に影響しない）は、ITパス版の `itpass-` キーを localStorage に入れてから全機能を操作し、値が変わっていないことで確かめる。

- [ ] **Step 3: `npm test` が通ることを確認して、コミットする。** アーティファクトを再公開する。`sw.js` の `VERSION` は、公開のたびに1つ上げる。
