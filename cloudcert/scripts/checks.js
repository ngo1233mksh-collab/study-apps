// scripts/shot.js が順に実行する確認。1つの確認ごとに、記録を消した状態から始める。
const vis = (page, sel) => page.isVisible(sel);
const text = (page, sel) => page.textContent(sel);
// 指定した問題を、記録画面などを通さず直接出す（テスト用）
const openQ = (page, id) => page.evaluate((id) => {
  const q = App.questions.find((x) => x.id === id);
  // 範囲を「そのタスク・番号順」にして、その問題から始める
  App.S.range = { domain: q.domain, task: q.task, order: "number" };
  App.save("range");
  document.getElementById("go-random").click();
  let guard = 0;
  while (document.getElementById("q-text").textContent !== q.question && guard++ < 50) document.getElementById("next-btn").click() || 0;
}, id);
// 正しい答え（元の番号）を、表示中のボタンで押す
const clickOrig = (page, origs) => page.evaluate((origs) => {
  document.querySelectorAll("#q-choices .choice").forEach((b) => { if (origs.indexOf(Number(b.dataset.orig)) >= 0) b.click(); });
}, origs);
const answerOf = (page) => page.evaluate(() => {
  const t = document.getElementById("q-text").textContent;
  return App.questions.find((q) => q.question === t);
});

module.exports = [
  { name: "トップ", run: async ({ page, shot, check, noOverflow }) => {
    check("タイトル", (await text(page, "#app-title")).includes("AWS"));
    check("問題数が出る", Number(await text(page, "#total-count")) > 0);
    await page.click("details.range summary");
    await shot("top");
    await noOverflow("トップ");
  } },
  { name: "択一", run: async ({ page, shot, check, noOverflow }) => {
    await page.click("#go-random");
    let q = await answerOf(page);
    let guard = 0;
    while (q.type !== "single" && guard++ < 30) { await clickOrig(page, q.answer); if (await vis(page, "#q-submit-wrap")) await page.click("#q-submit"); await page.click("#next-btn"); q = await answerOf(page); }
    check("未確認バッジ", await vis(page, "#q-status"));
    check("記号は A から", (await text(page, "#q-choices .choice .mark")) === "A");
    await shot("single-q");
    await noOverflow("択一の問題");
    const wrong = [0, 1, 2, 3].find((i) => q.answer.indexOf(i) < 0);
    await clickOrig(page, [wrong]);
    check("不正解の判定", (await text(page, "#r-judge")) === "不正解");
    check("原因のボタンが出る", await vis(page, "#r-causes"));
    check("根拠リンクがある", (await page.$$eval("#r-refs a", (a) => a.map((x) => x.href))).every((h) => h.startsWith("https://")));
    check("確かめた日", (await text(page, "#r-checked")).includes("2026年"));
    const rec = await page.evaluate(() => JSON.parse(localStorage.getItem("cloudcert-aws-clf-records-v1")));
    check("間違いを記録", rec && rec[q.id] && rec[q.id].wrong === 1);
    await shot("single-result");
    await noOverflow("結果");
  } },
  { name: "複数選択", run: async ({ page, shot, check, noOverflow }) => {
    await page.click("#go-random");
    let q = await answerOf(page), guard = 0;
    while (q.type !== "multi" && guard++ < 60) { await clickOrig(page, q.answer); await page.click("#next-btn"); q = await answerOf(page); }
    check("複数選択の問題がある", q.type === "multi");
    check("選ぶ数を表示", (await text(page, "#q-picks")).startsWith(q.answer.length + "つ選んで"));
    check("最初は答えるボタンが押せない", await page.isDisabled("#q-submit"));
    await clickOrig(page, [q.answer[0]]);
    check("1つ選んだ状態の表示", (await text(page, "#q-picks")).includes("いま 1つ"));
    await shot("multi-q-one");
    await noOverflow("複数選択");
    // 同じものを2回押すと外れる
    await clickOrig(page, [q.answer[0]]);
    check("2回押すと外れる", (await text(page, "#q-picks")).includes("いま 0つ"));
    await clickOrig(page, q.answer);
    check("指定の数で押せる", !(await page.isDisabled("#q-submit")));
    await page.click("#q-submit");
    check("正解の判定", (await text(page, "#r-judge")) === "正解");
    check("正しい答えが複数行", (await text(page, "#r-answer")).split("\n").length === q.answer.length);
    await shot("multi-result");
  } },
  { name: "確認済みと要修正", run: async ({ page, check }) => {
    await page.click("#go-random");
    const q = await answerOf(page);
    await clickOrig(page, q.answer);
    if (await vis(page, "#q-submit-wrap")) await page.click("#q-submit");
    await page.click("#r-verify");
    check("確認済みになる", (await text(page, "#r-verify")).includes("確認済み"));
    await page.click("#r-flag");
    await page.fill("#r-flag-memo", "テストのメモ");
    await page.click("#r-flag-save");
    const flags = await page.evaluate(() => JSON.parse(localStorage.getItem("cloudcert-aws-clf-flags-v1")));
    check("要修正を保存", flags[q.id] && flags[q.id].memo === "テストのメモ");
    await page.click(".bar [data-top]");
    const total = await page.evaluate(() => App.questions.length);
    check("要修正は出題から外れる", Number(await text(page, "#total-count")) === total - 1);
  } },
  { name: "ミス原因と記録", run: async ({ page, check, shot, noOverflow }) => {
    // 分野1を番号順に解き、2問は間違えて原因を付け（1問は選び直す）、1問は原因なしで進む
    await page.evaluate(() => { App.S.range = { domain: 1, task: "all", order: "number" }; App.save("range"); App.reload(); });
    await page.click("#go-random");
    const wrongPick = async () => {
      const q = await answerOf(page);
      const w = [];
      for (let i = 0; i < q.choices.length && w.length < q.answer.length; i++) if (q.answer.indexOf(i) < 0) w.push(i);
      await clickOrig(page, w);
      if (await vis(page, "#q-submit-wrap")) await page.click("#q-submit");
      return q;
    };
    await wrongPick();
    await page.click("#r-cause-btns button:nth-child(1)"); // 知識不足
    await page.click("#r-cause-btns button:nth-child(2)"); // 用語の混同に選び直す
    await page.click("#next-btn");
    await wrongPick();
    await page.click("#r-cause-btns button:nth-child(2)"); // 用語の混同
    await page.click("#next-btn");
    await wrongPick(); // 原因なし
    await page.click(".bar [data-top]");
    await page.click("#go-records");
    const cells = await page.$$eval("#cause-table tr:nth-child(2) td button", (b) => b.map((x) => x.textContent));
    // 列：知識不足・用語の混同・読み違い・時間切れ・未記入
    check("知識不足は0（選び直したので）", cells[0] === "0", cells.join(","));
    check("用語の混同は2", cells[1] === "2", cells.join(","));
    check("未記入は1", cells[4] === "1", cells.join(","));
    await page.click("#cause-table tr:nth-child(2) td:nth-child(3) button");
    check("原因の一覧に2問", (await page.$$("#cause-list li")).length === 2);
    check("正答率の行が出る", (await page.$$("#stats .stat-row")).length === 5);
    check("間違えた問題の記録に3問", (await page.$$("#rec-list li")).length === 3);
    await shot("records");
    await noOverflow("記録");
    await page.click("#cause-list li button");
    check("一覧から解ける", await vis(page, "#question-screen"));
  } },
  { name: "たまたま正解", run: async ({ page, check }) => {
    await page.click("#go-random");
    const q = await answerOf(page);
    await clickOrig(page, q.answer);
    if (await vis(page, "#q-submit-wrap")) await page.click("#q-submit");
    check("正解なので原因は隠れている", !(await vis(page, "#r-causes")));
    await page.click("#lucky-btn");
    check("たまたま正解で原因が出る", await vis(page, "#r-causes"));
    const r = await page.evaluate((id) => JSON.parse(localStorage.getItem("cloudcert-aws-clf-records-v1"))[id], q.id);
    check("lucky を数える・wrong は0", r.lucky === 1 && r.wrong === 0);
    const st = await page.evaluate((id) => JSON.parse(localStorage.getItem("cloudcert-aws-clf-stats-v1"))[id], q.id);
    check("正答率では不正解", st.n === 1 && st.c === 0);
  } },
  { name: "早見カード", run: async ({ page, check, shot, noOverflow }) => {
    await page.click("#go-cards");
    const n = await page.evaluate(() => App.cards.length);
    check("一覧に全カード", (await page.$$("#c-list .c-item")).length === n);
    await shot("cards");
    await noOverflow("カード一覧");
    await page.fill("#c-search", "S3");
    check("検索で絞れる", (await page.$$("#c-list .c-item")).length >= 2 && (await page.$$("#c-list .c-item")).length < n);
    await page.click("#c-list .c-item");
    check("詳細が出る", await vis(page, "#card-detail-screen"));
    check("似ているけど違う", (await page.$$("#cd-not li")).length >= 1);
    check("根拠リンク", (await page.$$("#cd-refs a")).length >= 1);
    await shot("card-detail");
    await noOverflow("カード詳細");
    const before = await text(page, "#cd-name");
    await page.click("#cd-not li button");
    check("違いの相手に移れる", (await text(page, "#cd-name")) !== before);
    await page.click("#cd-verify");
    check("カードも確認済みにできる", (await text(page, "#cd-verify")).includes("確認済み"));
    await page.click("#cd-back");
    // フラッシュカード：概念・料金だけ、2枚を「まだ」にする
    await page.selectOption("#flash-group", "概念・料金");
    const m = await page.evaluate(() => App.cards.filter((c) => c.group === "概念・料金").length);
    await page.click("#go-flash");
    check("おもてが出る", (await text(page, "#fl-side")) === "おもて");
    await shot("flash-front");
    await page.click("#fl-card");
    check("めくるとうら", (await text(page, "#fl-side")) === "うら");
    await shot("flash-back");
    await noOverflow("フラッシュカード");
    let seen = 0;
    for (let i = 0; i < m + 2; i++) {
      if (!(await vis(page, "#flash-screen"))) break;
      if ((await text(page, "#fl-side")) === "おもて") await page.click("#fl-flip");
      seen++;
      await page.click(i < 2 ? "#fl-ng" : "#fl-ok");
    }
    check("「まだ」の2枚がもう一度出る", seen === m + 2, seen + " / " + (m + 2));
    check("結果画面", await vis(page, "#flash-result-screen"));
    check("覚えた数", (await text(page, "#fr-ok")) === String(m - 2));
  } },
  { name: "解説のリンク", run: async ({ page, check, shot }) => {
    await openQ(page, "CLF-1.4-002"); // 解説に「スポットインスタンス」「Savings Plans」が出る問題
    const q = await answerOf(page);
    await clickOrig(page, q.answer);
    const terms = await page.$$("#r-explanation .term");
    check("解説にサービス名の下線", terms.length >= 1, String(terms.length));
    if (terms.length) {
      await terms[0].click();
      check("押すと小さなカード", await vis(page, "#r-termcard"));
      await shot("termcard");
      await page.click("#r-termcard .more");
      check("くわしく見る", await vis(page, "#card-detail-screen"));
      await page.click("#cd-back");
      check("解説に戻る", await vis(page, "#result-screen"));
    }
  } },
  { name: "バックアップ", run: async ({ page, check, shot, noOverflow, base }) => {
    // 1問間違えて記録を作る → 文字でコピー → 記録を消す → 貼り付けて戻す
    await page.click("#go-random");
    const q = await answerOf(page);
    const w = [];
    for (let i = 0; i < q.choices.length && w.length < q.answer.length; i++) if (q.answer.indexOf(i) < 0) w.push(i);
    await clickOrig(page, w);
    if (await vis(page, "#q-submit-wrap")) await page.click("#q-submit");
    await page.click("#r-cause-btns button:nth-child(3)");
    await page.click(".bar [data-top]");
    await page.click("#go-backup");
    await page.click("#bk-copy");
    const saved = await page.inputValue("#bk-text");
    check("バックアップの文字ができる", saved.includes('"app":"cloudcert-study"'));
    await shot("backup");
    await noOverflow("バックアップ");
    await page.evaluate(() => { Object.keys(localStorage).filter((k) => k.startsWith("cloudcert-aws")).forEach((k) => localStorage.removeItem(k)); });
    await page.goto(base);
    await page.click("#go-backup");
    // ITパスのバックアップは断る
    await page.click("#bk-paste-open");
    await page.fill("#bk-in", JSON.stringify({ app: "itpass-study", v: 1, records: { "R06-001": { wrong: 1 } } }));
    await page.click("#bk-paste-go");
    check("ITパスのバックアップは断る", (await text(page, "#bk-in-msg")).includes("このアプリのバックアップではない"));
    check("断ったときは確認が出ない", !(await vis(page, "#bk-confirm")));
    await page.fill("#bk-in", "メモのタイトル\n" + saved + "\n");
    await page.click("#bk-paste-go");
    check("確認が出る", await vis(page, "#bk-confirm"));
    check("中身の説明", (await text(page, "#bk-confirm-text")).includes("間違えた問題 1問"));
    await page.click("#bk-yes");
    const rec = await page.evaluate(() => JSON.parse(localStorage.getItem("cloudcert-aws-clf-records-v1") || "{}"));
    const cz = await page.evaluate(() => JSON.parse(localStorage.getItem("cloudcert-aws-clf-causes-v1") || "{}"));
    check("記録が戻る", rec[q.id] && rec[q.id].wrong === 1);
    check("原因も戻る", cz[q.id] && cz[q.id].last === "misread");
  } },
  { name: "ITパスの記録に触らない", run: async ({ page, check, base }) => {
    const ITP = { "itpass-records-v1": '{"R06-001":{"wrong":2}}', "itpass-stats-v1": '{"R06-001":{"n":3,"c":1}}', "itpass-filter-v1": '{"year":"R06"}', "itpass-backup-at-v1": '"2026-11-30T00:00:00.000Z"' };
    await page.evaluate((o) => Object.keys(o).forEach((k) => localStorage.setItem(k, o[k])), ITP);
    await page.goto(base);
    // ひととおり操作する：解く・原因・確認済み・要修正・記録・カード・バックアップ・リセット
    await page.click("#go-random");
    for (let i = 0; i < 5; i++) {
      const q = await answerOf(page);
      await clickOrig(page, i % 2 ? q.answer : [q.answer.length > 1 ? 4 : (q.answer[0] + 1) % 4].concat(q.answer.length > 1 ? q.answer.slice(1) : []));
      if (await vis(page, "#q-submit-wrap") && !(await page.isDisabled("#q-submit"))) await page.click("#q-submit");
      if (await vis(page, "#r-causes")) await page.click("#r-cause-btns button:nth-child(1)");
      if (i === 2) { await page.click("#r-verify"); await page.click("#r-flag"); await page.click("#r-flag-save"); }
      await page.click("#next-btn");
    }
    await page.click(".bar [data-top]");
    await page.click("#go-records");
    await page.click('[data-ask="stats-confirm"]');
    await page.click("#stats-clear-yes");
    await page.click('[data-ask="rec-confirm"]');
    await page.click("#rec-clear-yes");
    await page.click(".bar [data-top]");
    await page.click("#go-cards");
    await page.click("#go-flash");
    await page.click("#fl-flip");
    await page.click("#fl-ng");
    await page.click(".bar [data-top]");
    await page.click("#go-backup");
    await page.click("#bk-copy");
    const after = await page.evaluate((keys) => keys.map((k) => localStorage.getItem(k)), Object.keys(ITP));
    check("itpass- の値が変わっていない", JSON.stringify(after) === JSON.stringify(Object.values(ITP)));
    const keys = await page.evaluate(() => Object.keys(localStorage));
    check("このアプリのキーはすべて cloudcert-", keys.filter((k) => !k.startsWith("itpass-")).every((k) => k.startsWith("cloudcert-")), keys.join(","));
  } },
  { name: "壊れた試験日と記録の中身", run: async ({ page, check, base }) => {
    await page.evaluate(() => {
      localStorage.setItem("cloudcert-aws-clf-examDay-v1", "5");
      localStorage.setItem("cloudcert-aws-clf-records-v1", '{"x":null,"CLF-1.1-001":{"wrong":1,"streak":0,"due":"2000-01-01"}}');
      localStorage.setItem("cloudcert-aws-clf-causes-v1", '{"x":null}');
    });
    await page.goto(base);
    await page.click("#go-random");
    check("問題を解くが動く", await vis(page, "#question-screen"));
    await page.click(".bar [data-top]");
    await page.click("#go-records");
    check("記録画面が開く", await vis(page, "#records-screen"));
  } },
  { name: "直した問題はまた出る", run: async ({ page, check, base }) => {
    // rev 0 で付けた印（＝そのあと問題が直された）と、今の rev で付けた印
    await page.evaluate(() => localStorage.setItem("cloudcert-aws-clf-flags-v1", JSON.stringify({ "CLF-1.1-001": { memo: "", at: "2026-12-01T00:00:00Z", rev: 0 }, "CLF-1.1-002": { memo: "", at: "2026-12-01T00:00:00Z", rev: 1 } })));
    await page.goto(base);
    const total = await page.evaluate(() => App.questions.length);
    check("今の rev の印だけ出題から外れる", Number(await text(page, "#total-count")) === total - 1);
    await page.click("#go-records");
    check("直った問題は「直りました」と出る", (await text(page, "#flag-list")).includes("直りました"));
  } },
  { name: "全部が要修正の範囲", run: async ({ page, check, base }) => {
    await page.evaluate(() => {
      const f = {}; App.questions.filter((q) => q.task === "1.1").forEach((q) => { f[q.id] = { memo: "", at: "t", rev: q.rev }; });
      localStorage.setItem("cloudcert-aws-clf-flags-v1", JSON.stringify(f));
      localStorage.setItem("cloudcert-aws-clf-range-v1", JSON.stringify({ domain: 1, task: "1.1", order: "random" }));
    });
    await page.goto(base);
    await page.click("#go-random");
    check("「この範囲に問題がありません」", (await text(page, "#empty-h")).includes("この範囲に問題がありません"));
    await page.goto(base);
    await page.click("#go-mini");
    check("ミニテストも空の画面", await vis(page, "#empty-screen"));
  } },
  { name: "アーティファクトでのファイル保存", run: async ({ page, check, base }) => {
    // アーティファクトの画面と同じように claude.use("downloads") がある状態をまねる
    await page.evaluate(() => sessionStorage.setItem("fakeClaude", "1"));
    await page.addInitScript(() => {
      if (!sessionStorage.getItem("fakeClaude")) return;
      window.__saved = [];
      window.claude = { use: async (n) => (n === "downloads" ? { save: async (r) => { window.__saved.push(r); return { status: "saved" }; } } : null) };
    });
    await page.goto(base);
    await page.click("#go-backup");
    await page.click("#bk-save");
    await page.waitForFunction(() => window.__saved && window.__saved.length === 1, null, { timeout: 3000 }).catch(() => {});
    const saved = await page.evaluate(() => window.__saved || []);
    check("downloads.save で保存する", saved.length === 1 && /^cloudcert-backup-\d{8}-\d{4}\.json$/.test(saved[0].filename) && saved[0].data.includes("cloudcert-study"), JSON.stringify(saved.map((s) => s.filename)));
    check("保存できたと表示", (await text(page, "#bk-msg")).includes("保存しました"));
    await page.evaluate(() => sessionStorage.removeItem("fakeClaude"));
  } },
  { name: "資格の切り替え", run: async ({ page, check, shot, noOverflow, base }) => {
    check("切り替えが出る", await vis(page, "#cert-switch"));
    // AWS で1問間違えて記録を作る
    await page.click("#go-random");
    const q = await answerOf(page);
    const w = [];
    for (let i = 0; i < q.choices.length && w.length < q.answer.length; i++) if (q.answer.indexOf(i) < 0) w.push(i);
    await clickOrig(page, w);
    if (await vis(page, "#q-submit-wrap")) await page.click("#q-submit");
    await page.goto(base);
    await Promise.all([page.waitForNavigation(), page.selectOption("#cert-select", "khk-hanbai1")]);
    check("題名が高圧ガスになる", (await text(page, "#app-title")).includes("高圧ガス"));
    check("呼び方が「科目」", (await text(page, "#lbl-domain")) === "科目");
    check("早見カードのボタンは隠れる", !(await vis(page, "#go-cards")));
    check("AWS の記録は混ざらない", (await text(page, "#review-sub")).includes("翌日・3日後"));
    await page.click("details.range summary");
    await shot("gas-top");
    await noOverflow("高圧ガスのトップ");
    await Promise.all([page.waitForNavigation(), page.selectOption("#cert-select", "aws-clf")]);
    check("AWS に戻せる", (await text(page, "#app-title")).includes("AWS"));
    check("AWS の記録は残っている", (await text(page, "#review-sub")).includes("あとで出る問題 1問"));
    check("AWS では記述ドリルを出さない", !(await vis(page, "#go-drill")));
  } },
  { name: "組み合わせ問題", run: async ({ page, check, shot, noOverflow, base }) => {
    await page.evaluate(() => localStorage.setItem("cloudcert-lastCert-v1", '"khk-hanbai1"'));
    await page.goto(base);
    await openQ(page, "G-L9-001"); // 正解は (5) イ、ロ、ハ
    check("記述が3つ出る", (await page.$$("#q-stmts li")).length === 3);
    check("選択肢は (1) から", (await text(page, "#q-choices .choice .mark")) === "(1)");
    check("選択肢は並べ替えない", (await page.$$eval("#q-choices .choice", (b) => b.map((x) => x.dataset.orig).join(""))) === "01234");
    await shot("combo-q");
    await noOverflow("組み合わせ問題");
    await page.click('#q-choices .choice[data-orig="0"]');
    check("不正解の判定", (await text(page, "#r-judge")) === "不正解");
    check("正しい答えは (5) イ、ロ、ハ", (await text(page, "#r-answer")).includes("(5)") && (await text(page, "#r-answer")).includes("イ、ロ、ハ"));
    check("記述ごとの○×が3つ", (await page.$$("#r-stmts .stmt-res")).length === 3);
    check("記述の根拠が出る", (await text(page, "#r-stmts")).includes("第36条"));
    await shot("combo-result");
    await noOverflow("組み合わせの結果");
  } },
  { name: "計算問題", run: async ({ page, check, shot, noOverflow, base }) => {
    await page.evaluate(() => {
      localStorage.setItem("cloudcert-lastCert-v1", '"khk-hanbai1"');
      localStorage.setItem("cloudcert-khk-hanbai1-range-v1", JSON.stringify({ domain: 2, task: "T2", order: "number" }));
    });
    await page.goto(base);
    await page.click("#go-random");
    check("計算の問題文", (await text(page, "#q-text")).includes("標準状態"));
    check("選択肢5つ", (await page.$$("#q-choices .choice")).length === 5);
    const ans = await page.evaluate(() => App.live().answer);
    await shot("calc-q");
    await page.click('#q-choices .choice[data-orig="' + ans + '"]');
    check("正解の判定", (await text(page, "#r-judge")) === "正解");
    check("解き方が出る", (await text(page, "#r-explanation")).includes("22.4"));
    await page.click("#next-btn");
    const q2 = await text(page, "#q-text");
    check("次の計算問題も出る", q2.length > 10);
    await noOverflow("計算問題");
  } },
  { name: "記述ドリル", run: async ({ page, check, shot, noOverflow, base }) => {
    await page.evaluate(() => localStorage.setItem("cloudcert-lastCert-v1", '"khk-hanbai1"'));
    await page.goto(base);
    check("ドリルのボタンが出る", await vis(page, "#go-drill"));
    await page.click("#go-drill");
    check("記述が出る", (await text(page, "#dr-text")).length > 10);
    await shot("drill-q");
    await page.click("#dr-ok");
    check("判定が出る", (await text(page, "#dr-judge")).length > 0);
    check("理由が出る", (await text(page, "#dr-why")).length > 5);
    await shot("drill-result");
    await noOverflow("記述ドリル");
    const d = await page.evaluate(() => JSON.parse(localStorage.getItem("cloudcert-khk-hanbai1-drill-v1") || "{}"));
    const keys = Object.keys(d);
    check("記録が1件残る", keys.length === 1 && d[keys[0]].n === 1);
    await page.click("#dr-next");
    check("次の記述が出る", await vis(page, "#dr-ok"));
  } },
  { name: "過去問の取り込み", run: async ({ page, check, shot, noOverflow, base }) => {
    await page.evaluate(() => localStorage.setItem("cloudcert-lastCert-v1", '"khk-hanbai1"'));
    await page.goto(base);
    check("取り込む前は過去問ボタンなし", !(await vis(page, "#go-past")));
    await page.click("#go-backup");
    check("取り込みの欄がある", await vis(page, "#pk-box"));
    const pack = { app: "cloudcert-pack", v: 1, cert: "khk-hanbai1", title: "テスト過去問", questions: [
      { id: "P-T-L01", domain: 1, task: "L1", type: "combo", source: "テスト 法令 問1", question: "正しいものはどれか。",
        statements: [{ text: "記述あ" }, { text: "記述い" }, { text: "記述う" }], combos: [["イ"], ["ロ"], ["イ", "ハ"], ["ロ", "ハ"], ["イ", "ロ", "ハ"]], answer: 3 },
      { id: "P-T-T01", domain: 2, task: "T2", type: "pick", source: "テスト 保安 問1", question: "何kgか。", choices: ["1", "2", "3", "4", "5"], answer: 2 } ] };
    // 壊れたファイルは断る
    await page.setInputFiles("#pk-file", { name: "bad.json", mimeType: "application/json", buffer: Buffer.from('{"app":"cloudcert-study"}') });
    await page.waitForSelector("#pk-msg:not(.hidden)");
    check("壊れたファイルは断る", (await text(page, "#pk-msg")).includes("取り込めませんでした"));
    await Promise.all([page.waitForNavigation(), page.setInputFiles("#pk-file", { name: "p.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(pack)) })]);
    await page.waitForSelector("#pk-msg:not(.hidden)");
    check("取り込みの結果が出る", (await text(page, "#pk-msg")).includes("（2問）を取り込みました"));
    await shot("pack-import");
    await noOverflow("過去問の取り込み");
    await page.click(".bar [data-top]");
    check("過去問ボタンが出る", (await text(page, "#past-count")) === "2");
    await page.click("#go-past");
    check("本番の順番で1問目から", (await text(page, "#q-meta")).includes("テスト 法令 問1"));
    check("未確認の印は出ない", !(await vis(page, "#q-status")));
    await page.click('#q-choices .choice[data-orig="2"]');
    check("正解の判定", (await text(page, "#r-judge")) === "正解");
    check("記述の正誤は正解から決まる", (await page.$$eval("#r-stmts .stmt-res", (d) => d.map((x) => x.classList.contains("ok") ? "o" : "x").join(""))) === "oxo");
    check("出典が出る", (await text(page, "#r-checked")).includes("出典：テスト 法令 問1"));
    await shot("pack-result");
    await page.click("#next-btn");
    check("2問目は番号選択", (await text(page, "#q-choices .choice .mark")) === "(1)");
    await page.click(".bar [data-top]");
    await page.click("#go-backup");
    await page.click("#bk-copy");
    check("バックアップに過去問は入らない", !(await page.inputValue("#bk-text")).includes("記述あ"));
  } },
  { name: "空の範囲", run: async ({ page, check, shot }) => {
    // 問題がまだないタスクを選ぶ
    const empty = await page.evaluate(() => {
      const has = {}; App.questions.forEach((q) => { has[q.task] = 1; });
      for (const d of App.exam.domains) for (const t of d.tasks) if (!has[t.id]) return { d: d.n, t: t.id };
      return null;
    });
    if (!empty) return check("（問題のないタスクがないので省略）", true);
    await page.evaluate((e) => { App.S.range = { domain: e.d, task: e.t, order: "random" }; App.save("range"); App.reload(); }, empty);
    await page.click("#go-random");
    check("「この範囲に問題がありません」", (await text(page, "#empty-h")).includes("この範囲に問題がありません"));
    await shot("empty");
  } },
  { name: "壊れた記録", run: async ({ page, check, base }) => {
    await page.evaluate(() => { localStorage.setItem("cloudcert-aws-clf-records-v1", "{こわれた"); localStorage.setItem("cloudcert-aws-clf-range-v1", "[1,2]"); });
    await page.goto(base);
    check("トップが出る", await vis(page, "#go-random"));
    check("問題数が出る", Number(await text(page, "#total-count")) > 0);
  } }
];
