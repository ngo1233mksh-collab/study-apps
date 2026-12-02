# 高圧ガス（第一種販売）追加 Implementation Plan

> For agentic workers: superpowers:executing-plans（inline）。テストは `cd cloudcert && npm test`、画面は `node scripts/shot.js <dir>`。

**Goal:** クラウド資格版に資格の切り替えを足し、高圧ガス販売主任者（第一種）を、組み合わせ問題・記述ドリル・計算問題つきで入れる。
**Spec:** `docs/superpowers/specs/2026-12-02-koatsu-gas-design.md`
**作業場所:** `/home/user/study-apps/cloudcert`（リポジトリ `ngo1233mksh-collab/study-apps`、ブランチ main。各タスクの終わりに commit・push）

## Global Constraints
- 既存の AWS の挙動・記録キーを変えない（`cloudcert-aws-clf-*`）。高圧ガスは `cloudcert-khk-hanbai1-*`。
- 外部ライブラリなし。資格を足すときは data フォルダ＋ app.js の DATA に1行＋ index.html の script 行。
- 組み合わせ問題の選択肢は並べ替えない。記号は (1)〜(5)。

## Task 1: logic（組み合わせ・計算）
- `Logic.comboAnswer(q) -> number`：ok の記述の集合と一致する combo の番号（なければ -1）。
- `validateQuestions` に combo（statements 3〜4、combos 5、ちょうど1つ一致、各記述に why）と calc（gen が Logic.CALC にある）を足す。
- `Logic.CALC = { stdVolumeToMass, massToStdVolume, cylinderPressure, avgMolWeight, gaugeToAbs }`：各 `(rand) -> { question, choices: string[5], answer: number, explanation }`。テスト：固定の rand で答えが式どおり、選択肢5つが重複しない、正解が含まれる。
- テスト先行。

## Task 2: 資格の切り替えと呼び方
- `data/khk-hanbai1/{exam,questions,cards}.js`、`certs.js` に追加、app.js DATA に追加。
- exam に `labels: { domain, task }`、`choiceStyle: "number"`（任意）。app.js の「分野」「タスク」の固定文字をこれに置き換える。
- トップに資格の切り替え（select）。変えたら `Store.saveCommon("lastCert")` して再読み込み。
- カードが0枚の資格では早見カードのボタンを隠す。
- UI チェック：切り替えると題名と問題数が変わる・記録が混ざらない。

## Task 3: 組み合わせ問題の画面と記述ドリル
- 問題画面：記述（イ・ロ・ハ…）を問題文の下に表示、選択肢は (1)〜(5)「イ、ハ」。
- 結果画面：記述ごとに ○×・理由・根拠。
- 記述ドリル：トップのボタン（combo がある資格だけ）。記録 `S.drill[qid#i] = {n,c}`（Store.NAMES に drill を追加）。
- UI チェック。

## Task 4: 計算問題
- calc の問題を出すたびに `Logic.CALC[gen](Math.random)` で作り、current に結果を持たせる。結果画面に解き方を出す。
- UI チェック。

## Task 5: 問題データ
- 法令 15問程度・保安管理技術 10問程度・計算 5種類。e-Gov などで根拠を確かめてから入れる。全部 unverified。

## Task 6: 仕上げ
- 全テスト・全 UI チェック。sw.js の VERSION と FILES 更新。入口ページの説明更新。push。
