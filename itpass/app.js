// ステップ1：ランダム出題（F1）・解答（F2）・正誤表示（F3）
// ステップ2：間違い記録（F4）・復習モード（F5）・卒業（F6）
// ステップ3：記録の確認（F7）・トップ画面
// ステップ4：見た目（選択肢をマークシート風に、正誤を赤ペンの丸付け風に）

const LABELS = ["ア", "イ", "ウ", "エ"];
const STORE_KEY = "itpass-records-v1"; // ブラウザに記録を保存するときの名前
const GRADUATE = 3;                    // 復習モードで何回連続正解したら卒業か
// 復習に出す間隔：間違えた翌日 → 1回正解で3日後 → 2回正解で1週間後 → 3回正解で卒業
const REVIEW_GAP = [1, 3, 7];

let mode = "random"; // "random"＝ランダム／"review"＝復習／"starred"＝気になる問題／"mini"＝10問ミニテスト
let reviewAll = false; // 復習で、まだ日が来ていない問題もまとめて解くとき
let order = [];      // 出題する順番（全問出してから並べ直す）
let current = null;  // 今出している問題

// ---------- 学習記録（F4）：ブラウザの中に保存。ページを閉じても残る ----------
// 形：{ "問題ID": { wrong: 間違えた回数, streak: 復習での連続正解数, last: 最後に解いた日時 } }
function loadRecords() {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY)) || {};
  } catch (e) {
    return {};
  }
}
function saveRecords(rec) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(rec));
  } catch (e) {
    // 保存できない環境（プライベートブラウズなど）では、記録はこのページを開いている間だけになる
  }
}
let records = loadRecords();

// ---------- 日付（その日の0時で区切る。形は "2026-11-23"） ----------
function dayStr(d) {
  const p = (n) => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
}
const today = () => dayStr(new Date());
function addDays(n) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return dayStr(d);
}
function dayLabel(s) { // "2026-11-25" → "11月25日"
  const a = s.split("-");
  return parseInt(a[1], 10) + "月" + parseInt(a[2], 10) + "日";
}
// 復習に出す日（前の版の記録には日付がないので、すぐ出す）
const dueOf = (r) => r.due || "2000-01-01";
const isDue = (r) => dueOf(r) <= today();
// 間違えた（またはたまたま正解だった）ときの記録：翌日に復習に出す
function markWrong(id, countWrong) {
  const r = records[id] || { wrong: 0, streak: 0 };
  if (countWrong) r.wrong += 1;
  r.streak = 0;
  r.last = new Date().toISOString();
  r.due = addDays(REVIEW_GAP[0]);
  records[id] = r;
  return r;
}

// ---------- 出題範囲（年度・分野・順番）：ブラウザに保存 ----------
const YEAR_NAMES = { "R06": "令和6年度", "R05": "令和5年度", "R04": "令和4年度", "R03": "令和3年度", "R02": "令和2年度", "R01": "令和元年度（秋期）" };
const CATEGORIES = ["ストラテジ系", "マネジメント系", "テクノロジ系"];
const yearOf = (q) => q.id.slice(0, 3);          // "R06-012" → "R06"
const numOf = (q) => parseInt(q.id.slice(4), 10); // "R06-012" → 12
const yearName = (y) => YEAR_NAMES[y] || y;
const FILTER_KEY = "itpass-filter-v1";
let range = (function () {
  try {
    return Object.assign({ year: "all", cat: "all", topic: "all", order: "random" }, JSON.parse(localStorage.getItem(FILTER_KEY)));
  } catch (e) {
    return { year: "all", cat: "all", topic: "all", order: "random" };
  }
})();
function saveRange() {
  try { localStorage.setItem(FILTER_KEY, JSON.stringify(range)); } catch (e) {}
}
// 今の出題範囲に入る問題
function rangeQuestions() {
  return QUESTIONS.filter((q) =>
    (range.year === "all" || yearOf(q) === range.year) &&
    (range.cat === "all" || q.category === range.cat) &&
    (!range.topic || range.topic === "all" || topicOf(q) === range.topic));
}
// ---------- テーマ（topics.js）：問題ごとの細かいテーマ ----------
const topicOf = (q) => (typeof TOPICS !== "undefined" && TOPICS[q.id]) || "";
const topicList = () => (typeof TOPIC_LIST !== "undefined" ? TOPIC_LIST : []);
// 同じテーマのほかの問題（ほかの年度を先に。新しい年度順に並べる）
function similarQuestions(q, n) {
  const t = topicOf(q);
  if (!t) return [];
  const same = QUESTIONS.filter((x) => x.id !== q.id && topicOf(x) === t);
  const pick = shuffle(same.filter((x) => yearOf(x) !== yearOf(q))).slice(0, n);
  if (pick.length < n) pick.push.apply(pick, shuffle(same.filter((x) => yearOf(x) === yearOf(q))).slice(0, n - pick.length));
  return pick.sort((a, b) => yearOf(b).localeCompare(yearOf(a)) || numOf(a) - numOf(b));
}

// 記録に残っている問題（＝復習の対象）。出題範囲で絞る。all でなければ、今日までに出す日が来たものだけ
function reviewQuestions(all) {
  return rangeQuestions().filter((q) => records[q.id] && (all || isDue(records[q.id])));
}
// まだ日が来ていない復習の問題のうち、いちばん早い日
function nextDueDay() {
  const days = rangeQuestions().filter((q) => records[q.id] && !isDue(records[q.id])).map((q) => dueOf(records[q.id]));
  return days.length ? days.sort()[0] : null;
}

// ---------- ★気になる問題：{ "問題ID": 1 } ----------
const QSTAR_KEY = "itpass-qstars-v1";
let qstars = (function () {
  try { return JSON.parse(localStorage.getItem(QSTAR_KEY)) || {}; } catch (e) { return {}; }
})();
function toggleQStar(id) {
  if (qstars[id]) delete qstars[id]; else qstars[id] = 1;
  try { localStorage.setItem(QSTAR_KEY, JSON.stringify(qstars)); } catch (e) {}
  document.querySelectorAll(".qstar").forEach((b) => setQStar(b, id));
  updateModeBar();
}
function setQStar(btn, id) {
  btn.setAttribute("aria-pressed", !!qstars[id]);
  btn.textContent = qstars[id] ? "★ 気になる" : "☆ 気になる";
}
function starredQuestions() {
  return rangeQuestions().filter((q) => qstars[q.id]);
}

// ---------- 毎日の記録：{ "2026-11-23": 解いた問題数 } と試験日 ----------
const DAILY_KEY = "itpass-daily-v1";
const EXAMDAY_KEY = "itpass-examday-v1";
let daily = (function () {
  try { return JSON.parse(localStorage.getItem(DAILY_KEY)) || {}; } catch (e) { return {}; }
})();
function addDaily(n) {
  const t = today();
  daily[t] = (daily[t] || 0) + n;
  try { localStorage.setItem(DAILY_KEY, JSON.stringify(daily)); } catch (e) {}
}
// 続けて勉強した日数（今日まだ解いていなければ、昨日までで数える）
function streakDays() {
  const d = new Date();
  if (!daily[dayStr(d)]) d.setDate(d.getDate() - 1);
  let n = 0;
  while (daily[dayStr(d)]) { n += 1; d.setDate(d.getDate() - 1); }
  return n;
}

// ---------- 正答率：問題ごとに「解いた回数・正解した回数」を保存 ----------
// 形：{ "問題ID": { n: 解いた回数, c: 正解した回数 } }
const STATS_KEY = "itpass-stats-v1";
let stats = (function () {
  try { return JSON.parse(localStorage.getItem(STATS_KEY)) || {}; } catch (e) { return {}; }
})();
// 模擬試験で解いた分は、別の入れ物（examStats）に入れる
const EXAM_STATS_KEY = "itpass-stats-exam-v1";
let examStats = {};
function addStat(id, ok, isExam) {
  const box = isExam ? examStats : stats;
  const s = box[id] || { n: 0, c: 0 };
  s.n += 1;
  if (ok) s.c += 1;
  box[id] = s;
  try { localStorage.setItem(isExam ? EXAM_STATS_KEY : STATS_KEY, JSON.stringify(box)); } catch (e) {}
}
// 正答率をどれで見るか："practice"＝ふだんの練習／"exam"＝模擬試験／"all"＝合計
let statsSrc = "practice";
function statFor(id) {
  const a = statsSrc !== "exam" ? stats[id] : null;
  const b = statsSrc !== "practice" ? examStats[id] : null;
  if (!a && !b) return null;
  return { n: (a ? a.n : 0) + (b ? b.n : 0), c: (a ? a.c : 0) + (b ? b.c : 0) };
}
// 問題の集まりについて、解いた問題数・解いた回数・正解数をまとめる
function sumStats(list) {
  let done = 0, n = 0, c = 0;
  list.forEach((q) => {
    const s = statFor(q.id);
    if (s) { done += 1; n += s.n; c += s.c; }
  });
  return { total: list.length, done: done, n: n, c: c, rate: n ? Math.round((c / n) * 100) : null };
}

// ---------- 共通 ----------
function shuffle(list) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// 図のある問題：図を表示する（図がなければ隠す）。押すと拡大・縮小
function setFigure(id, q) {
  const fig = document.getElementById(id);
  const img = fig.querySelector("img");
  fig.classList.remove("zoom");
  if (q.figure) {
    img.src = q.figure;
    img.alt = q.figureAlt || "問題の図";
    fig.classList.remove("hidden");
  } else {
    img.removeAttribute("src");
    fig.classList.add("hidden");
  }
}
["q-figure", "r-figure", "ex-figure"].forEach((id) => {
  document.getElementById(id).addEventListener("click", function () { this.classList.toggle("zoom"); });
});

// 選択肢を文章にする（表の問題は「見出し：中身」を1行ずつ）
function choiceText(q, i) {
  const c = q.choices[i];
  if (q.table && Array.isArray(c)) {
    return q.table.head.map((h, j) => h + "：" + c[j]).join("\n");
  }
  return c;
}

function sourceText(q) {
  return q.modified ? q.source + "（一部改変）" : q.source;
}

function show(id) {
  ["top-screen", "records-screen", "question-screen", "result-screen", "empty-screen", "glossary-screen",
   "exam-intro-screen", "exam-screen", "exam-list-screen", "exam-result-screen", "backup-screen",
   "mini-result-screen", "quiz-screen"].forEach((s) => {
    document.getElementById(s).classList.toggle("hidden", s !== id);
  });
  document.body.dataset.screen = id; // トップ画面では「トップに戻る」を隠す
  // 本番モードの問題・一覧の画面だけ、上に残り時間を出す
  document.getElementById("ex-timer").classList.toggle("hidden", !(exam && (id === "exam-screen" || id === "exam-list-screen")));
  // 確認の小窓は、画面を移ったら閉じる
  document.querySelectorAll(".confirm").forEach((c) => c.classList.add("hidden"));
  document.querySelectorAll("[data-ask]").forEach((b) => b.classList.remove("hidden"));
  window.scrollTo(0, 0);
}

// トップ画面の問題数の表示を最新にする
function updateModeBar() {
  const dueN = reviewQuestions().length, allN = reviewQuestions(true).length;
  document.getElementById("review-count").textContent = dueN;
  const nd = nextDueDay();
  document.getElementById("review-sub").textContent = allN === 0
    ? "間違えた問題は、翌日・3日後・1週間後に出ます。3回続けて正解で卒業"
    : "今日の分 " + dueN + "問" + (allN > dueN ? "・あとで出る問題 " + (allN - dueN) + "問" + (dueN === 0 && nd ? "（次は" + dayLabel(nd) + "）" : "") : "");
  document.getElementById("starred-count").textContent = starredQuestions().length;
  document.getElementById("term-count").textContent = GLOSSARY.length;
  renderToday();
  document.getElementById("star-count").textContent = Object.keys(stars).length;
  document.getElementById("total-count").textContent = rangeQuestions().length;
  const bkAt = loadJSON(BACKUP_AT_KEY, null);
  document.getElementById("backup-sub").textContent = bkAt ? "前回の保存：" + fmtDate(bkAt) : "";
  document.getElementById("exam-sub").textContent = exam
    ? "途中の試験があります（" + answered(exam) + "問に回答・残り " + Math.ceil((EXAM_MS - exam.used) / 60000) + "分）"
    : hist.length
      ? "前回 " + scoreOf(hist[0]).total + "点・" + (scoreOf(hist[0]).pass ? "合格" : "不合格") + "（100問・120分）"
      : "100問・120分。最後に合否の目安が出ます";
  document.getElementById("range-label").textContent = rangeLabel();
}

// トップ画面の「試験まで」と「今日の勉強」
function renderToday() {
  const ex = loadJSON(EXAMDAY_KEY, null);
  const head = document.getElementById("td-exam");
  head.innerHTML = "";
  if (ex) {
    const left = Math.round((new Date(ex + "T00:00:00") - new Date(today() + "T00:00:00")) / 86400000);
    if (left > 0) {
      head.append("試験まで あと ");
      const b = document.createElement("b");
      b.className = "td-big";
      b.textContent = left;
      head.append(b, " 日");
    } else {
      head.textContent = left === 0 ? "今日が試験日です。がんばって！" : "試験日（" + dayLabel(ex) + "）が過ぎました";
    }
    const s = document.createElement("small");
    s.textContent = "試験日 " + dayLabel(ex);
    head.append(s);
  } else {
    head.textContent = "試験日を決めると、残りの日数が出ます";
    head.classList.add("td-none");
  }
  head.classList.toggle("td-none", !ex);
  document.getElementById("td-edit").textContent = ex ? "変える" : "試験日を決める";
  document.getElementById("td-n").textContent = daily[today()] || 0;
  document.getElementById("td-streak").textContent = streakDays();
  // 最近7日の解いた数（棒グラフ）
  const week = document.getElementById("td-week");
  week.innerHTML = "";
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    days.push({ key: dayStr(d), label: i === 0 ? "今日" : "日月火水木金土".charAt(d.getDay()) });
  }
  const max = Math.max(10, ...days.map((d) => daily[d.key] || 0));
  days.forEach((d) => {
    const n = daily[d.key] || 0;
    const col = document.createElement("div");
    col.className = "td-col";
    col.title = dayLabel(d.key) + "：" + n + "問";
    const v = document.createElement("span");
    v.className = "td-v";
    v.textContent = n || "";
    const bar = document.createElement("span");
    bar.className = "td-bar";
    const fill = document.createElement("i");
    fill.style.height = Math.round((n / max) * 100) + "%";
    bar.appendChild(fill);
    const l = document.createElement("span");
    l.className = "td-l";
    l.textContent = d.label;
    col.append(v, bar, l);
    week.appendChild(col);
  });
}

// 出題範囲の説明（例：「令和6年度・テクノロジ系・番号順」）
function rangeLabel() {
  const parts = [range.year === "all" ? "すべての年度" : yearName(range.year)];
  parts.push(range.cat === "all" ? "すべての分野" : range.cat);
  if (range.topic && range.topic !== "all") parts.push("テーマ「" + range.topic + "」");
  parts.push(range.order === "number" ? "問題番号順" : "ランダム");
  return parts.join("・");
}

// トップ画面の「出題範囲」のボタンを作る
function renderRange() {
  const years = [];
  QUESTIONS.forEach((q) => { if (years.indexOf(yearOf(q)) < 0) years.push(yearOf(q)); });
  years.sort().reverse();
  const groups = [
    { key: "year", box: "range-year", items: [["all", "すべて"]].concat(years.map((y) => [y, yearName(y)])) },
    { key: "cat", box: "range-cat", items: [["all", "すべて"]].concat(CATEGORIES.map((c) => [c, c.replace("系", "")])) },
    { key: "order", box: "range-order", items: [["random", "ランダム"], ["number", "問題番号順"]] }
  ];
  // テーマはたくさんあるので、選ぶ欄（分野ごとのまとまり）にする
  const sel = document.getElementById("range-topic");
  if (sel) {
    sel.innerHTML = "";
    const all = document.createElement("option");
    all.value = "all";
    all.textContent = "すべてのテーマ";
    sel.appendChild(all);
    CATEGORIES.forEach((c) => {
      const og = document.createElement("optgroup");
      og.label = c;
      topicList().filter((t) => t[0] === c).forEach((t) => {
        const o = document.createElement("option");
        o.value = t[1];
        o.textContent = t[1] + "（" + QUESTIONS.filter((q) => topicOf(q) === t[1]).length + "問）";
        og.appendChild(o);
      });
      sel.appendChild(og);
    });
    sel.value = range.topic || "all";
    if (sel.value !== (range.topic || "all")) { range.topic = "all"; sel.value = "all"; }
    sel.onchange = () => {
      range.topic = sel.value;
      saveRange();
      updateModeBar();
    };
  }
  groups.forEach((g) => {
    const box = document.getElementById(g.box);
    box.innerHTML = "";
    g.items.forEach((it) => {
      const b = document.createElement("button");
      b.className = "seg-btn";
      b.textContent = it[1];
      b.setAttribute("aria-pressed", range[g.key] === it[0]);
      b.addEventListener("click", () => {
        range[g.key] = it[0];
        saveRange();
        renderRange();
        updateModeBar();
      });
      box.appendChild(b);
    });
  });
}

// トップ画面を出す
function goTop() {
  updateModeBar();
  show("top-screen");
}

// ---------- F7：記録の確認 ----------
function showRecords() {
  renderStats();
  // 間違えた問題の一覧は、出題範囲に関係なくすべて出す
  const list = QUESTIONS.filter((q) => records[q.id]).map((q) => ({ q: q, r: records[q.id] }));
  // 間違えた回数が多い順、同じなら最近解いた順
  list.sort((a, b) => b.r.wrong - a.r.wrong || String(b.r.last).localeCompare(String(a.r.last)));

  document.getElementById("rec-summary").textContent = list.length
    ? "復習が必要な問題：" + list.length + "問"
    : "まだ記録はありません。間違えた問題は、ここに自動でたまります。";

  const ol = document.getElementById("rec-list");
  ol.innerHTML = "";
  list.forEach((x) => {
    const li = document.createElement("li");
    const head = x.q.question.length > 40 ? x.q.question.slice(0, 40) + "…" : x.q.question;
    li.textContent = head;
    const c = document.createElement("span");
    c.className = "count";
    c.textContent = "間違えた回数 " + x.r.wrong + "回" + (x.r.lucky ? "・たまたま正解 " + x.r.lucky + "回" : "") +
      "・連続正解 " + x.r.streak + " / " + GRADUATE + "・" + (isDue(x.r) ? "今日の復習に出ます" : dayLabel(dueOf(x.r)) + "に出ます");
    li.appendChild(c);
    ol.appendChild(li);
  });

  document.getElementById("rec-clear-area").classList.toggle("hidden", list.length === 0);
  document.getElementById("stats-clear-area").classList.toggle("hidden",
    Object.keys(stats).length === 0 && Object.keys(examStats).length === 0);
  renderHist("rec-exam", "rec-exam-wrap");
  show("records-screen");
}

// 正答率の表：全体と分野ごと（年度を選んでいれば、その年度で集計）
function renderStats() {
  const base = QUESTIONS.filter((q) => range.year === "all" || yearOf(q) === range.year);
  const rows = [["全体", base]].concat(CATEGORIES.map((c) => [c, base.filter((q) => q.category === c)]));
  const box = document.getElementById("stats");
  box.innerHTML = "";
  // ふだんの練習／模擬試験／合計 の切りかえ
  const seg = document.createElement("div");
  seg.className = "seg stats-src";
  [["practice", "ふだんの練習"], ["exam", "模擬試験"], ["all", "合計"]].forEach((it) => {
    const b = document.createElement("button");
    b.className = "seg-btn";
    b.textContent = it[1];
    b.setAttribute("aria-pressed", statsSrc === it[0]);
    b.addEventListener("click", () => { statsSrc = it[0]; renderStats(); });
    seg.appendChild(b);
  });
  box.appendChild(seg);
  const cap = document.createElement("p");
  cap.className = "stats-cap";
  cap.textContent = (range.year === "all" ? "すべての年度" : yearName(range.year)) + "・" +
    { practice: "「問題を解く」と「復習」で解いた分", exam: "本番モードで解いた分（答えた問題だけ）", all: "練習と模擬試験を合わせた分" }[statsSrc];
  box.appendChild(cap);
  rows.forEach((row) => {
    const s = sumStats(row[1]);
    const line = document.createElement("div");
    line.className = "stat-row" + (row[0] === "全体" ? " total" : "");
    const name = document.createElement("span");
    name.className = "stat-name";
    name.textContent = row[0];
    const bar = document.createElement("span");
    bar.className = "stat-bar";
    const fill = document.createElement("span");
    fill.style.width = (s.rate || 0) + "%";
    bar.appendChild(fill);
    const val = document.createElement("span");
    val.className = "stat-val";
    val.textContent = s.rate === null ? "—" : s.rate + "%";
    const sub = document.createElement("span");
    sub.className = "stat-sub";
    sub.textContent = "解いた問題 " + s.done + " / " + s.total + "問" + (s.n ? "（のべ" + s.n + "回）" : "");
    line.append(name, bar, val, sub);
    box.appendChild(line);
  });
  // テーマ別の正答率（解いた問題があるテーマだけ、低い順）
  const trows = topicList().map((t) => ({ name: t[1], s: sumStats(base.filter((q) => topicOf(q) === t[1])) }))
    .filter((r) => r.s.done > 0 && r.s.rate !== null)
    .sort((a, b) => a.s.rate - b.s.rate || b.s.n - a.s.n);
  const th = document.createElement("h3");
  th.className = "topic-h";
  th.textContent = "テーマ別の正答率（低い順）";
  box.appendChild(th);
  const tp = document.createElement("p");
  tp.className = "stats-cap";
  tp.textContent = trows.length ? "上にあるほど苦手なテーマです。押すと、そのテーマだけで出題します。"
    : "まだ解いた問題がありません。問題を解くと、テーマごとの正答率がここに出ます。";
  box.appendChild(tp);
  trows.forEach((r) => {
    const line = document.createElement("button");
    line.className = "stat-row topic-row";
    line.type = "button";
    const name = document.createElement("span");
    name.className = "stat-name";
    name.textContent = r.name;
    const bar = document.createElement("span");
    bar.className = "stat-bar";
    const fill = document.createElement("span");
    fill.style.width = r.s.rate + "%";
    bar.appendChild(fill);
    const val = document.createElement("span");
    val.className = "stat-val";
    val.textContent = r.s.rate + "%";
    const sub = document.createElement("span");
    sub.className = "stat-sub";
    sub.textContent = "解いた問題 " + r.s.done + " / " + r.s.total + "問（のべ" + r.s.n + "回）";
    line.append(name, bar, val, sub);
    line.addEventListener("click", () => {
      range.topic = r.name;
      saveRange();
      renderRange();
      startMode("random");
    });
    box.appendChild(line);
  });
}

// 消す・やめるなどの前の確認：ボタンを押すと、その下に確認の小窓が出る
document.querySelectorAll("[data-ask]").forEach((b) => {
  b.addEventListener("click", () => {
    b.classList.add("hidden");
    document.getElementById(b.dataset.ask).classList.remove("hidden");
  });
});
document.querySelectorAll("[data-cancel]").forEach((b) => {
  b.addEventListener("click", () => {
    const box = b.closest(".confirm");
    box.classList.add("hidden");
    document.querySelector('[data-ask="' + box.id + '"]').classList.remove("hidden");
  });
});

// 間違えた問題の記録だけを消す（正答率は残す）
function clearRecords() {
  records = {};
  saveRecords(records);
  updateModeBar();
  showRecords();
}
// 正答率だけをリセットする（間違えた問題の記録は残す）
function clearStats() {
  stats = {};
  examStats = {};
  try {
    localStorage.removeItem(STATS_KEY);
    localStorage.setItem(EXAM_STATS_KEY, "{}");
  } catch (e) {}
  showRecords();
}

// モードを切り替えて、最初の1問を出す
function startMode(m, all) {
  mode = m;
  reviewAll = !!all;
  order = [];
  current = null;
  mini = m === "mini" ? { list: [], done: false } : null;
  showNextQuestion();
}

// ---------- 10問ミニテスト ----------
const MINI_N = 10;
let mini = null; // { list: [{ id, picked, ok }] }

// 選択肢のボタンを作る（ふつうの出題・本番モードで共通）。picked＝選んである番号
function buildChoices(box, q, onPick, picked) {
  box.innerHTML = "";
  const head = q.table && q.table.head; // 表の問題なら、列の見出し
  box.classList.toggle("table-mode", !!head);
  if (head) {
    // 表の見出し行（元の試験の表と同じ並び）
    const hr = document.createElement("div");
    hr.className = "t-head";
    hr.style.setProperty("--cols", head.length);
    hr.innerHTML = "<span></span>";
    head.forEach((h) => {
      const c = document.createElement("span");
      c.textContent = h;
      hr.appendChild(c);
    });
    box.appendChild(hr);
  }
  q.choices.forEach((choice, i) => {
    const btn = document.createElement("button");
    btn.className = head ? "choice t-row" : "choice";
    const mark = document.createElement("span");
    mark.className = "mark";
    mark.textContent = LABELS[i];
    btn.append(mark);
    if (head) {
      // 表の行：セルを横に並べる。押すとその行を選んだことになる
      btn.style.setProperty("--cols", head.length);
      choice.forEach((cell) => {
        const c = document.createElement("span");
        c.className = "cell";
        c.textContent = cell;
        btn.append(c);
      });
    } else {
      const body = document.createElement("span");
      body.textContent = choice;
      btn.append(body);
    }
    if (picked === i) btn.classList.add("picked");
    btn.addEventListener("click", () => onPick(i));
    box.appendChild(btn);
  });
}

// ---------- F1・F5：次の問題を出す ----------
function showNextQuestion() {
  updateModeBar();
  // ミニテストは10問で終わり
  if (mode === "mini" && mini.list.length > 0 && order.length === 0) {
    showMiniResult();
    return;
  }
  const pool = mode === "review" ? reviewQuestions(reviewAll)
    : mode === "starred" ? starredQuestions() : rangeQuestions();

  if (pool.length === 0) {
    showEmpty();
    return;
  }

  // 卒業した問題・日が先になった問題・★を外した問題は、出題の順番から外す
  if (mode === "review" || mode === "starred") {
    const ids = {};
    pool.forEach((q) => { ids[q.id] = 1; });
    order = order.filter((q) => ids[q.id]);
  }
  if (order.length === 0) {
    if (mode === "mini") {
      order = shuffle(pool).slice(0, Math.min(MINI_N, pool.length));
    } else if (range.order === "number") {
      // 問題番号順：年度の新しい順、同じ年度は問1から
      order = pool.slice().sort((a, b) => yearOf(b).localeCompare(yearOf(a)) || numOf(a) - numOf(b));
    } else {
      order = shuffle(pool);
      // 並べ直したとき、直前と同じ問題が先頭に来ないようにする
      if (current && order.length > 1 && order[0].id === current.id) {
        order.push(order.shift());
      }
    }
  }
  current = order.shift();

  const label = mode === "review" ? "復習　"
    : mode === "starred" ? "★気になる問題　"
    : mode === "mini" ? "ミニテスト " + (mini.list.length + 1) + " / " + Math.min(MINI_N, mini.list.length + 1 + order.length) + "　" : "";
  document.getElementById("q-meta").textContent =
    label + yearName(yearOf(current)) + " 問" + numOf(current) + "　" + current.category;
  setQStar(document.getElementById("q-star"), current.id);
  document.getElementById("q-text").textContent = current.question;
  setFigure("q-figure", current);
  document.getElementById("q-source").textContent = sourceText(current);

  // F2：選択肢4つをボタンで表示
  buildChoices(document.getElementById("q-choices"), current, (i) => showResult(i), null);

  show("question-screen");
}

// ---------- F3・F4・F6：答え合わせと記録 ----------
let lastAns = null; // 直前の答え（「たまたま正解」を押したときに使う）
function showResult(selected) {
  const ok = selected === current.answer;
  const id = current.id;
  let note = "";
  lastAns = { id: id, ok: ok, prev: records[id] ? Object.assign({}, records[id]) : null, lucky: false };
  addStat(id, ok); // 正答率のために、毎回の結果を残す
  addDaily(1);
  if (mode === "mini") mini.list.push({ id: id, picked: selected, ok: ok });

  if (!ok) {
    // F4：間違えたら記録する（連続正解はリセット）。翌日の復習に出る
    markWrong(id, true);
    note = "間違えた問題として記録しました。明日の「間違えた問題を復習」に出ます。";
  } else if (mode === "review" && records[id]) {
    // F6：復習モードで正解したら連続正解を数え、間隔をあけて次に出す。3回で卒業
    const r = records[id];
    r.streak += 1;
    r.last = new Date().toISOString();
    if (r.streak >= GRADUATE) {
      delete records[id];
      note = GRADUATE + "回続けて正解したので卒業です。復習から外しました。";
    } else {
      r.due = addDays(REVIEW_GAP[r.streak]);
      note = "連続正解 " + r.streak + " / " + GRADUATE + "。次は" + dayLabel(r.due) + "（" + REVIEW_GAP[r.streak] + "日後）にもう一度出ます。";
    }
  }
  saveRecords(records);
  updateModeBar();
  renderAnswer(selected, note, null);
}

// 「たまたま正解」：勘で当たった問題を復習に入れ、正答率でも不正解として数える
function markLucky() {
  if (!lastAns || !lastAns.ok || lastAns.lucky) return;
  lastAns.lucky = true;
  const id = lastAns.id;
  if (!records[id] && lastAns.prev) records[id] = lastAns.prev; // 卒業したばかりなら元に戻す
  const r = markWrong(id, false);
  r.lucky = (r.lucky || 0) + 1;
  saveRecords(records);
  const s = stats[id];
  if (s && s.c > 0) { s.c -= 1; saveJSON(STATS_KEY, stats); }
  if (mode === "mini") mini.list[mini.list.length - 1].lucky = true;
  const b = document.getElementById("lucky-btn");
  b.disabled = true;
  b.textContent = "復習に入れました（明日出ます）";
  updateModeBar();
}

// 解く問題がないとき（モードごとに説明を変える）
function showEmpty() {
  const h = document.getElementById("empty-h"), p = document.getElementById("empty-p"), all = document.getElementById("empty-all");
  all.classList.add("hidden");
  if (mode === "review") {
    const rest = reviewQuestions(true).length;
    if (rest) {
      const nd = nextDueDay();
      h.textContent = "今日の復習は終わりです";
      p.textContent = "あと " + rest + "問 ありますが、" + (nd ? dayLabel(nd) + "から" : "後日") + "出ます。日をあけて解くほうが、記憶に残りやすくなります。";
      all.textContent = "待たずに " + rest + "問 を解く";
      all.classList.remove("hidden");
    } else {
      h.textContent = "復習する問題はありません";
      p.textContent = "間違えた問題は、ここに自動でたまります。";
    }
  } else if (mode === "starred") {
    h.textContent = "気になる問題はまだありません";
    p.textContent = "問題や解説の画面で「☆ 気になる」を押すと、ここにたまります（出題範囲の中だけ出ます）。";
  } else {
    h.textContent = "出題範囲に問題がありません";
    p.textContent = "トップ画面の「出題範囲」を変えてください。";
  }
  show("empty-screen");
}

// ミニテストの結果
function showMiniResult() {
  const n = mini.list.length, c = mini.list.filter((x) => x.ok && !x.lucky).length;
  document.getElementById("mr-score").textContent = c;
  document.getElementById("mr-total").textContent = "/ " + n + "問 正解";
  document.getElementById("mr-msg").textContent =
    c / n >= 0.8 ? "よくできました。この調子です。" : c / n >= 0.6 ? "合格ラインの6割は超えています。" : "間違えた問題は、明日の復習に出ます。";
  const ol = document.getElementById("mr-list");
  ol.innerHTML = "";
  mini.list.forEach((x) => {
    const q = QMAP[x.id];
    const li = document.createElement("li");
    li.className = x.ok && !x.lucky ? "ok" : "ng";
    const m = document.createElement("span");
    m.className = "mr-mark";
    m.textContent = x.ok ? (x.lucky ? "△" : "○") : "✕";
    const t = document.createElement("span");
    t.textContent = yearName(yearOf(q)) + " 問" + numOf(q) + "　" + (q.question.length > 30 ? q.question.slice(0, 30) + "…" : q.question);
    li.append(m, t);
    ol.appendChild(li);
  });
  show("mini-result-screen");
}

// 解説の下に「同じテーマのほかの問題」を出す。押すとその問題を解く
function renderSimilar(on) {
  const wrap = document.getElementById("r-similar-wrap");
  const box = document.getElementById("r-similar");
  if (!wrap || !box) return;
  box.innerHTML = "";
  const list = on ? similarQuestions(current, 3) : [];
  wrap.classList.toggle("hidden", list.length === 0);
  if (list.length === 0) return;
  document.getElementById("r-similar-topic").textContent = "テーマ：" + topicOf(current);
  list.forEach((q) => {
    const b = document.createElement("button");
    b.className = "sim-q";
    b.type = "button";
    const m = document.createElement("span");
    m.className = "sim-meta";
    m.textContent = yearName(yearOf(q)) + " 問" + numOf(q) + (stats[q.id] ? "（解いたことあり）" : "");
    const t = document.createElement("span");
    t.className = "sim-text";
    t.textContent = q.question.length > 46 ? q.question.slice(0, 46) + "…" : q.question;
    b.append(m, t);
    b.addEventListener("click", () => solveNow(q));
    box.appendChild(b);
  });
}
// 指定した問題をすぐに解く（ふだんの練習として。そのあとは出題範囲から続ける）
function solveNow(q) {
  if (mode !== "random") { mode = "random"; reviewAll = false; order = []; mini = null; }
  order = order.filter((x) => x.id !== q.id);
  order.unshift(q);
  showNextQuestion();
  window.scrollTo(0, 0);
}

// 答え合わせの画面を作る。selected が null なら「未回答」。examIdx は本番モードの見直しのとき
function renderAnswer(selected, note, examIdx) {
  const ok = selected === current.answer;
  const judge = document.getElementById("r-judge");
  judge.textContent = ok ? "正解" : (selected === null ? "未回答" : "不正解");
  judge.className = ok ? "result-ok" : "result-ng";

  const noteEl = document.getElementById("r-note");
  noteEl.textContent = note;
  noteEl.classList.toggle("hidden", note === "");
  noteEl.classList.toggle("ng", !ok); // 不正解のお知らせは赤
  noteEl.classList.toggle("ok", ok);  // 正解（連続正解・卒業）のお知らせは緑

  const yours = document.getElementById("r-yours");
  yours.textContent = selected === null ? "（答えていません）" : LABELS[selected] + "　" + choiceText(current, selected);
  yours.classList.toggle("wrong", !ok); // 不正解のときは赤字
  document.getElementById("r-answer").textContent =
    LABELS[current.answer] + "　" + choiceText(current, current.answer);
  setFigure("r-figure", current);
  // 解説：用語集にある言葉には下線を付けて、押すと意味が出るようにする
  const ex = document.getElementById("r-explanation");
  ex.innerHTML = "";
  ex.appendChild(linkTerms(current.explanation));
  hideTermCard();
  renderQuestionTerms();
  document.getElementById("r-draft").classList.toggle("hidden", !current.draft);
  document.getElementById("r-source").textContent = sourceText(current);
  renderSimilar(examIdx === null && mode !== "mini");

  // 本番モードの見直しのときは、下のボタンを「次の問題（見直し）」と「結果の一覧に戻る」にする
  reviewIdx = examIdx;
  const next = document.getElementById("next-btn");
  const back = document.getElementById("back-result");
  back.classList.toggle("hidden", examIdx === null);
  const lucky = document.getElementById("lucky-btn");
  lucky.classList.toggle("hidden", !(ok && examIdx === null));
  lucky.disabled = false;
  lucky.textContent = "たまたま正解だった（復習に入れる）";
  setQStar(document.getElementById("r-star"), current.id);
  if (examIdx === null) {
    next.textContent = mode === "mini" && order.length === 0 ? "ミニテストの結果を見る" : "次の問題へ";
    next.classList.remove("hidden");
  } else {
    const n = nextReviewIdx(examIdx);
    next.classList.toggle("hidden", n === null);
    if (n !== null) next.textContent = "次の間違えた問題へ（問" + numOf(QMAP[viewing.ids[n]]) + "）";
  }
  // 見直しのときは、問題文も上に出す
  document.getElementById("r-q").classList.toggle("hidden", examIdx === null);
  if (examIdx !== null) {
    document.getElementById("r-qmeta").textContent = "模擬試験の見直し　問" + numOf(current) + "　" + current.category;
    document.getElementById("r-qtext").textContent = current.question;
  }
  show("result-screen");
}

// ---------- 用語解説・用語集 ----------
// 苦手な用語（★）の登録：ブラウザに保存。形：{ "用語": 1 }
const STAR_KEY = "itpass-terms-v1";
let stars = (function () {
  try { return JSON.parse(localStorage.getItem(STAR_KEY)) || {}; } catch (e) { return {}; }
})();
function saveStars() {
  try { localStorage.setItem(STAR_KEY, JSON.stringify(stars)); } catch (e) {}
}
function toggleStar(term) {
  if (stars[term]) delete stars[term]; else stars[term] = 1;
  saveStars();
  updateModeBar();
  // 画面上の同じ用語の★をすべて最新にする
  document.querySelectorAll("[data-star]").forEach((b) => {
    if (b.dataset.star === term) setStarLabel(b, term);
  });
}
function setStarLabel(btn, term) {
  const on = !!stars[term];
  btn.textContent = on ? "★ 苦手に登録中" : "☆ 苦手に登録";
  btn.setAttribute("aria-pressed", on);
}
function starButton(term) {
  const b = document.createElement("button");
  b.className = "star";
  b.dataset.star = term;
  setStarLabel(b, term);
  b.addEventListener("click", (e) => { e.preventDefault(); toggleStar(term); });
  return b;
}

// 用語の探し方：長い言葉から先に当てる（「インシデント管理」を「インシデント」より優先）
const TERM_MAP = {};
GLOSSARY.forEach((g) => {
  [g.term].concat(g.alias || []).forEach((name) => { TERM_MAP[name] = g; });
});
const TERM_RE = new RegExp(
  Object.keys(TERM_MAP)
    .sort((a, b) => b.length - a.length)
    .map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|"),
  "g"
);
const KANA = /[ァ-ヶー]/;
const ALNUM = /[A-Za-z0-9]/;
// 「ログ」が「ブログ」「ログイン」の一部に当たらないように、前後の文字を確かめる
function isWholeWord(text, start, word) {
  const before = text.charAt(start - 1), after = text.charAt(start + word.length);
  const first = word.charAt(0), last = word.charAt(word.length - 1);
  if (before && ((KANA.test(first) && KANA.test(before)) || (ALNUM.test(first) && ALNUM.test(before)))) return false;
  if (after && ((KANA.test(last) && KANA.test(after)) || (ALNUM.test(last) && ALNUM.test(after)))) return false;
  return true;
}
// 文章の中の用語を見つける（重ならないように、出てきた順に）
function findTerms(text) {
  const found = [];
  let m;
  TERM_RE.lastIndex = 0;
  while ((m = TERM_RE.exec(text))) {
    if (isWholeWord(text, m.index, m[0])) found.push({ index: m.index, word: m[0], entry: TERM_MAP[m[0]] });
  }
  return found;
}
// 文章を、用語に下線ボタンを付けた形にする
function linkTerms(text) {
  const frag = document.createDocumentFragment();
  let pos = 0;
  const done = {}; // 同じ用語に下線を付けるのは最初の1回だけ
  findTerms(text).forEach((f) => {
    if (done[f.entry.term]) return;
    done[f.entry.term] = 1;
    frag.append(text.slice(pos, f.index));
    const b = document.createElement("button");
    b.className = "term";
    b.textContent = f.word;
    b.addEventListener("click", () => showTermCard(f.entry));
    frag.append(b);
    pos = f.index + f.word.length;
  });
  frag.append(text.slice(pos));
  return frag;
}
// 下線の用語を押したとき：解説の下に意味を出す
function showTermCard(g) {
  const card = document.getElementById("r-termcard");
  card.innerHTML = "";
  const h = document.createElement("strong");
  h.textContent = g.term;
  const p = document.createElement("p");
  p.textContent = g.desc;
  card.append(h, p, starButton(g.term));
  card.classList.remove("hidden");
}
function hideTermCard() {
  document.getElementById("r-termcard").classList.add("hidden");
}
// 1つの用語を、押すと開く形で作る（用語集・この問題の用語で共通）
function termItem(g) {
  const d = document.createElement("details");
  d.className = "term-item";
  const s = document.createElement("summary");
  s.textContent = g.term;
  if (stars[g.term]) {
    const st = document.createElement("span");
    st.className = "st";
    st.textContent = "★";
    s.append(st);
  }
  const p = document.createElement("p");
  p.textContent = g.desc;
  const meta = document.createElement("div");
  meta.className = "term-meta";
  meta.append(g.category + "　", starButton(g.term));
  d.append(s, p, meta);
  return d;
}
// 答え合わせの画面：この問題（問題文・選択肢・解説）に出てきた用語の一覧
function renderQuestionTerms() {
  const q = current;
  const texts = [q.question, q.explanation].concat(
    q.choices.map((c) => (Array.isArray(c) ? c.join(" ") : c))
  );
  const seen = {};
  texts.forEach((t) => findTerms(t).forEach((f) => { seen[f.entry.term] = f.entry; }));
  const list = Object.keys(seen).map((k) => seen[k]);
  const box = document.getElementById("r-terms");
  const wrap = document.getElementById("r-terms-wrap");
  box.innerHTML = "";
  list.forEach((g) => box.append(termItem(g)));
  wrap.classList.toggle("hidden", list.length === 0);
}
// 用語集の画面
let starOnly = false;
function showGlossary() {
  renderGlossary();
  show("glossary-screen");
}
function renderGlossary() {
  const word = document.getElementById("g-search").value.trim().toLowerCase();
  const list = GLOSSARY.filter((g) => {
    if (starOnly && !stars[g.term]) return false;
    if (!word) return true;
    return (g.term + " " + (g.alias || []).join(" ") + " " + g.desc).toLowerCase().indexOf(word) >= 0;
  });
  const box = document.getElementById("g-list");
  box.innerHTML = "";
  list.forEach((g) => box.append(termItem(g)));
  document.getElementById("g-count").textContent = list.length
    ? list.length + "語"
    : (starOnly ? "苦手に登録した用語はまだありません。" : "見つかりませんでした。");
  document.getElementById("g-star-only").setAttribute("aria-pressed", starOnly);
  const nStar = Object.keys(stars).length;
  const qs = document.getElementById("go-quiz-star");
  qs.disabled = nStar === 0;
  qs.textContent = "★苦手だけでクイズ（" + nStar + "語）";
}

// ---------- 用語クイズ：説明を読んで、どの用語かを4つから選ぶ ----------
let quiz = null; // { onlyStar, order, g, opts, n, c, answered }
function startQuiz(onlyStar) {
  const pool = GLOSSARY.filter((g) => !onlyStar || stars[g.term]);
  quiz = { onlyStar: onlyStar, pool: pool, order: [], n: 0, c: 0 };
  nextQuiz();
}
// 説明の中に答えの用語が書いてあると答えがわかるので、伏せ字にする
function maskTerm(g) {
  let s = g.desc;
  [g.term].concat(g.alias || []).sort((a, b) => b.length - a.length).forEach((w) => {
    s = s.split(w).join("〇〇");
    if (/[A-Za-z]/.test(w)) s = s.replace(new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), "〇〇");
  });
  return s;
}
function nextQuiz() {
  if (!quiz.order.length) quiz.order = shuffle(quiz.pool);
  const g = quiz.order.shift();
  // まちがいの選択肢：なるべく同じ分野の用語から3つ
  const same = shuffle(GLOSSARY.filter((x) => x !== g && x.category === g.category));
  const other = shuffle(GLOSSARY.filter((x) => x !== g && x.category !== g.category));
  const opts = shuffle([g].concat(same.concat(other).slice(0, 3)));
  quiz.g = g;
  quiz.opts = opts;
  quiz.answered = false;
  document.getElementById("qz-meta").textContent = "用語クイズ" + (quiz.onlyStar ? "（★苦手だけ）" : "") +
    "　" + (quiz.n ? "正解 " + quiz.c + " / " + quiz.n + "問" : "") ;
  document.getElementById("qz-desc").textContent = maskTerm(g);
  const box = document.getElementById("qz-choices");
  box.innerHTML = "";
  opts.forEach((o, i) => {
    const b = document.createElement("button");
    b.className = "choice";
    const m = document.createElement("span");
    m.className = "mark";
    m.textContent = LABELS[i];
    const t = document.createElement("span");
    t.textContent = o.term;
    b.append(m, t);
    b.addEventListener("click", () => answerQuiz(i));
    box.appendChild(b);
  });
  document.getElementById("qz-res").classList.add("hidden");
  document.getElementById("qz-next").classList.add("hidden");
  show("quiz-screen");
}
function answerQuiz(i) {
  if (quiz.answered) return;
  quiz.answered = true;
  const g = quiz.g, ok = quiz.opts[i] === g;
  quiz.n += 1;
  if (ok) quiz.c += 1;
  document.querySelectorAll("#qz-choices .choice").forEach((b, k) => {
    b.disabled = true;
    if (quiz.opts[k] === g) b.classList.add("right");
    else if (k === i) b.classList.add("wrongpick");
  });
  // 間違えた用語は、苦手に登録する
  let note = "";
  if (!ok && !stars[g.term]) { toggleStar(g.term); note = "苦手な用語に登録しました。"; }
  const res = document.getElementById("qz-res");
  res.innerHTML = "";
  const j = document.createElement("div");
  j.id = "qz-judge";
  j.className = ok ? "result-ok" : "result-ng";
  j.textContent = ok ? "正解" : "不正解";
  const card = document.createElement("div");
  card.className = "termcard";
  const h = document.createElement("strong");
  h.textContent = g.term;
  const p = document.createElement("p");
  p.textContent = g.desc;
  card.append(h, p);
  if (note) {
    const nt = document.createElement("p");
    nt.className = "qz-note";
    nt.textContent = note;
    card.append(nt);
  }
  card.append(starButton(g.term));
  res.append(j, card);
  res.classList.remove("hidden");
  document.getElementById("qz-meta").textContent = "用語クイズ" + (quiz.onlyStar ? "（★苦手だけ）" : "") + "　正解 " + quiz.c + " / " + quiz.n + "問";
  const nx = document.getElementById("qz-next");
  nx.classList.remove("hidden");
  // ★苦手だけで、全部正解して登録が残っていなくても、続けられるようにする
  nx.textContent = "次の用語へ";
}

// ---------- 本番モード（模擬試験） ----------
const EXAM_KEY = "itpass-exam-v1";      // 途中の試験：{year, ids, ans:{番号:選んだ答え}, flag:{番号:1}, pos, used(ミリ秒), start}
const HIST_KEY = "itpass-exam-hist-v1"; // これまでの結果（新しい順・20回分）
const EXAM_MS = 120 * 60 * 1000;        // 制限時間120分
const PASS_TOTAL = 600, PASS_CAT = 300; // 合格の目安（1000点満点）
const QMAP = {};
QUESTIONS.forEach((q) => { QMAP[q.id] = q; });
function loadJSON(key, def) {
  try { const v = JSON.parse(localStorage.getItem(key)); return v == null ? def : v; } catch (e) { return def; }
}
function saveJSON(key, v) {
  try { if (v == null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(v)); } catch (e) {}
}
let exam = loadJSON(EXAM_KEY, null);
let hist = loadJSON(HIST_KEY, []);

// 正答率を練習と模擬試験に分ける前は、模擬試験の分もふだんの正答率に入っていた。
// 初めて開いたときに一度だけ、これまでの模擬試験の結果から、その分を模擬試験の側へ移す
examStats = loadJSON(EXAM_STATS_KEY, null);
if (examStats === null) {
  examStats = {};
  hist.forEach((h) => h.ids.forEach((id, i) => {
    if (h.ans[i] === undefined || !QMAP[id]) return;
    const ok = h.ans[i] === QMAP[id].answer;
    const e = examStats[id] || { n: 0, c: 0 };
    e.n += 1;
    if (ok) e.c += 1;
    examStats[id] = e;
    const s = stats[id];
    if (s) {
      s.n -= 1;
      if (ok && s.c > 0) s.c -= 1;
      if (s.n <= 0) delete stats[id];
    }
  }));
  saveJSON(EXAM_STATS_KEY, examStats);
  saveJSON(STATS_KEY, stats);
}
let examYear = null;  // はじめの画面で選んでいる年度
let viewing = null;   // 結果を見ている試験
let reviewIdx = null; // 見直し中の問題（本番モードの結果から開いたとき）

// 本番モードで使える年度＝100問そろっている年度
function examYears() {
  const n = {};
  QUESTIONS.forEach((q) => { n[yearOf(q)] = (n[yearOf(q)] || 0) + 1; });
  return Object.keys(n).filter((y) => n[y] >= 80).sort().reverse();
}
function fmtTime(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}
function fmtDate(iso) {
  const d = new Date(iso);
  return (d.getMonth() + 1) + "月" + d.getDate() + "日 " + d.getHours() + ":" + String(d.getMinutes()).padStart(2, "0");
}
const has = (e, i) => e.ans[i] !== undefined;
const answered = (e) => e.ids.filter((id, i) => has(e, i)).length;

// 点数：分野ごとに「正解の割合×1000」（本番のIRT方式ではないので目安）
function scoreOf(h) {
  const cats = CATEGORIES.map((c) => ({ name: c, n: 0, c: 0 }));
  let correct = 0;
  h.ids.forEach((id, i) => {
    const q = QMAP[id];
    const k = cats[CATEGORIES.indexOf(q.category)];
    k.n += 1;
    if (h.ans[i] === q.answer) { k.c += 1; correct += 1; }
  });
  cats.forEach((k) => { k.score = k.n ? Math.round((k.c / k.n) * 1000) : 0; });
  const total = Math.round((correct / h.ids.length) * 1000);
  return { cats: cats, total: total, correct: correct, pass: total >= PASS_TOTAL && cats.every((k) => k.score >= PASS_CAT) };
}

// はじめの画面
function showExamIntro() {
  const years = examYears();
  if (years.indexOf(examYear) < 0) examYear = years[0];
  const box = document.getElementById("ex-year");
  box.innerHTML = "";
  years.forEach((y) => {
    const b = document.createElement("button");
    b.className = "seg-btn";
    b.textContent = yearName(y);
    b.setAttribute("aria-pressed", y === examYear);
    b.addEventListener("click", () => { examYear = y; showExamIntro(); });
    box.appendChild(b);
  });
  document.getElementById("ex-resume").classList.toggle("hidden", !exam);
  document.getElementById("ex-new").classList.toggle("hidden", !!exam);
  if (exam) {
    document.getElementById("ex-resume-text").textContent = "途中の試験があります：" + yearName(exam.year) +
      "・" + answered(exam) + " / " + exam.ids.length + "問に回答・残り " + fmtTime(EXAM_MS - exam.used);
  }
  renderHist("ex-hist", "ex-hist-wrap");
  show("exam-intro-screen");
}

// 模擬試験の結果の一覧（本番モードの画面・記録の画面で共通）。前回より何点上がったかも出す
function renderHist(listId, wrapId) {
  const ol = document.getElementById(listId);
  ol.innerHTML = "";
  hist.forEach((h, k) => {
    const r = scoreOf(h);
    const li = document.createElement("li");
    const b = document.createElement("button");
    const res = document.createElement("span");
    res.className = "h-res " + (r.pass ? "pass" : "fail");
    res.textContent = r.pass ? "合格" : "不合格";
    const sc = document.createElement("span");
    sc.className = "h-score";
    sc.textContent = r.total + "点";
    if (hist[k + 1]) {
      const d = r.total - scoreOf(hist[k + 1]).total;
      const ds = document.createElement("span");
      ds.className = "h-diff " + (d > 0 ? "up" : d < 0 ? "down" : "");
      ds.textContent = "前回より" + (d > 0 ? "+" + d : d === 0 ? "±0" : d);
      sc.append(ds);
    }
    const cats = document.createElement("span");
    cats.className = "h-cats";
    cats.textContent = r.cats.map((c) => c.name.replace("系", "") + " " + c.score).join("／");
    const dt = document.createElement("span");
    dt.className = "h-date";
    dt.textContent = fmtDate(h.date) + "・" + yearName(h.year) + "・" + Math.ceil(h.used / 60000) + "分";
    b.append(res, sc, cats, dt);
    b.addEventListener("click", () => showExamResult(h));
    li.appendChild(b);
    ol.appendChild(li);
  });
  document.getElementById(wrapId).classList.toggle("hidden", hist.length === 0);
}

function startExam() {
  const ids = QUESTIONS.filter((q) => yearOf(q) === examYear).sort((a, b) => numOf(a) - numOf(b)).map((q) => q.id);
  exam = { year: examYear, ids: ids, ans: {}, flag: {}, pos: 0, used: 0, start: new Date().toISOString() };
  saveJSON(EXAM_KEY, exam);
  showExamQ();
}

// 問題を出す（答えを選んでも、正解は出さない）
function showExamQ() {
  const q = QMAP[exam.ids[exam.pos]];
  document.getElementById("ex-meta").textContent = "問" + numOf(q) + "（" + (exam.pos + 1) + " / " + exam.ids.length + "）　" + q.category;
  document.getElementById("ex-text").textContent = q.question;
  setFigure("ex-figure", q);
  buildChoices(document.getElementById("ex-choices"), q, pickExam, has(exam, exam.pos) ? exam.ans[exam.pos] : null);
  document.getElementById("ex-flag").setAttribute("aria-pressed", !!exam.flag[exam.pos]);
  document.getElementById("ex-prev").disabled = exam.pos === 0;
  document.getElementById("ex-next").textContent = exam.pos === exam.ids.length - 1 ? "一覧へ" : "次へ";
  updateTimer();
  show("exam-screen");
}
function pickExam(i) {
  exam.ans[exam.pos] = i;
  saveJSON(EXAM_KEY, exam);
  // 選んだ印だけ付け直す（画面は動かさない）
  document.querySelectorAll("#ex-choices .choice").forEach((b, k) => b.classList.toggle("picked", k === i));
}
function goExam(pos) {
  exam.pos = pos;
  saveJSON(EXAM_KEY, exam);
  showExamQ();
}

// 番号のマス目（分野ごとにまとめる）
function buildGrid(boxId, ids, cls, onClick) {
  const box = document.getElementById(boxId);
  box.innerHTML = "";
  CATEGORIES.forEach((c) => {
    const idx = ids.map((id, i) => i).filter((i) => QMAP[ids[i]].category === c);
    if (!idx.length) return;
    const h = document.createElement("div");
    h.className = "grid-h";
    h.textContent = c + "（問" + numOf(QMAP[ids[idx[0]]]) + "〜" + numOf(QMAP[ids[idx[idx.length - 1]]]) + "）";
    const g = document.createElement("div");
    g.className = "qgrid";
    idx.forEach((i) => {
      const b = document.createElement("button");
      b.textContent = numOf(QMAP[ids[i]]);
      b.className = cls(i);
      b.addEventListener("click", () => onClick(i));
      g.appendChild(b);
    });
    box.append(h, g);
  });
}

// 問題の一覧（どこまで答えたか・見直す印）と終了
function showExamList() {
  const done = answered(exam);
  const flags = Object.keys(exam.flag).length;
  document.getElementById("ex-sum").textContent = "答えた問題 " + done + " / " + exam.ids.length + "問" +
    (flags ? "・あとで見直す " + flags + "問" : "") + "。番号を押すと、その問題に移ります。";
  buildGrid("ex-grid", exam.ids, (i) =>
    (has(exam, i) ? "done" : "") + (exam.flag[i] ? " flagged" : "") + (i === exam.pos ? " now" : ""), goExam);
  const left = exam.ids.length - done;
  document.getElementById("ex-finish-text").textContent = (left
    ? "まだ答えていない問題が " + left + "問 あります。このまま採点しますか？"
    : "すべての問題に答えました。採点しますか？") + "採点したあとは、答えを変えられません。";
  updateTimer();
  show("exam-list-screen");
}

// 残り時間：この画面を開いている間だけ進む
function updateTimer() {
  if (!exam) return;
  const left = EXAM_MS - exam.used;
  const t = document.getElementById("ex-timer");
  t.textContent = "残り " + fmtTime(left);
  t.classList.toggle("low", left < 10 * 60 * 1000); // 残り10分で赤
}
let lastTick = Date.now();
setInterval(() => {
  const now = Date.now();
  const d = Math.min(now - lastTick, 3000); // スマホが眠っていた分は数えない
  lastTick = now;
  const scr = document.body.dataset.screen;
  if (!exam || document.hidden || (scr !== "exam-screen" && scr !== "exam-list-screen")) return;
  exam.used += d;
  saveJSON(EXAM_KEY, exam);
  updateTimer();
  if (exam.used >= EXAM_MS) finishExam(true);
}, 1000);

// 採点：結果を残し、答えた問題は正答率と「間違えた問題」の記録にも入れる
function finishExam(timeUp) {
  const h = { year: exam.year, ids: exam.ids, ans: exam.ans, used: Math.min(exam.used, EXAM_MS),
              date: new Date().toISOString(), timeUp: !!timeUp };
  h.ids.forEach((id, i) => {
    if (!has(h, i)) return;
    const ok = h.ans[i] === QMAP[id].answer;
    addStat(id, ok, true);
    if (!ok) markWrong(id, true);
  });
  saveRecords(records);
  addDaily(answered(h));
  hist.unshift(h);
  hist = hist.slice(0, 20);
  saveJSON(HIST_KEY, hist);
  exam = null;
  saveJSON(EXAM_KEY, null);
  showExamResult(h);
}

// 結果（成績表）
function showExamResult(h) {
  viewing = h;
  const r = scoreOf(h);
  document.getElementById("xr-cap").textContent = yearName(h.year) + "　模擬試験の結果（" + fmtDate(h.date) + "）";
  const v = document.getElementById("xr-verdict");
  v.textContent = r.pass ? "合格" : "不合格";
  v.className = "verdict " + (r.pass ? "pass" : "fail");
  const why = [];
  if (r.total < PASS_TOTAL) why.push("総合が600点に届いていません");
  r.cats.forEach((k) => { if (k.score < PASS_CAT) why.push(k.name + "が300点に届いていません"); });
  const w = document.getElementById("xr-why");
  w.textContent = r.pass ? "総合も3つの分野も、合格の目安を超えています。" : why.join("。") + "。";
  w.style.color = r.pass ? "var(--green)" : "var(--red)";
  document.getElementById("xr-total").textContent = r.total;

  const rows = document.getElementById("xr-rows");
  rows.innerHTML = "";
  r.cats.forEach((k) => {
    const row = document.createElement("div");
    row.className = "srow";
    const short = k.score < PASS_CAT;
    row.innerHTML = '<span class="s-name"></span><span class="s-val"></span><span class="sbar"><span></span><i data-l="300点"></i></span>';
    row.querySelector(".s-name").textContent = k.name;
    const sm = document.createElement("small");
    sm.textContent = "正解 " + k.c + " / " + k.n + "問";
    row.querySelector(".s-name").appendChild(sm);
    const val = row.querySelector(".s-val");
    val.textContent = k.score + "点";
    val.classList.toggle("short", short);
    const fill = row.querySelector(".sbar span");
    fill.style.width = k.score / 10 + "%";
    fill.classList.toggle("short", short);
    row.querySelector(".sbar i").style.left = PASS_CAT / 10 + "%";
    rows.appendChild(row);
  });
  const sub = document.createElement("p");
  sub.className = "ex-sum";
  sub.style.marginTop = "12px";
  sub.textContent = "正解 " + r.correct + " / " + h.ids.length + "問・答えた問題 " + answered(h) + "問・かかった時間 " +
    Math.ceil(h.used / 60000) + "分" + (h.timeUp ? "（時間切れ）" : "");
  rows.appendChild(sub);

  buildGrid("xr-grid", h.ids, (i) => (!has(h, i) ? "" : h.ans[i] === QMAP[h.ids[i]].answer ? "ok" : "ng"), reviewExamQ);
  show("exam-result-screen");
}

// 結果から1問ずつ見直す（解説の画面を使う）
function reviewExamQ(i) {
  current = QMAP[viewing.ids[i]];
  renderAnswer(has(viewing, i) ? viewing.ans[i] : null, "", i);
}
// 次の「間違えた・答えていない」問題
function nextReviewIdx(i) {
  for (let k = i + 1; k < viewing.ids.length; k++) {
    if (viewing.ans[k] !== QMAP[viewing.ids[k]].answer) return k;
  }
  return null;
}

// ---------- 記録のバックアップ（保存・戻す） ----------
const BACKUP_AT_KEY = "itpass-backup-at-v1"; // 最後に保存した日時
const BACKUP_APP = "itpass-study";
let pendingBackup = null; // 読み込んで、戻すのを確認している内容

function makeBackup() {
  return {
    app: BACKUP_APP, v: 1, savedAt: new Date().toISOString(),
    records: records, stats: stats, examStats: examStats, stars: stars,
    range: range, exam: exam, hist: hist,
    qstars: qstars, daily: daily, examDay: loadJSON(EXAMDAY_KEY, null)
  };
}
function backupStamp(iso) { // ファイル名用：20261123-1305
  const d = new Date(iso), p = (n) => String(n).padStart(2, "0");
  return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + "-" + p(d.getHours()) + p(d.getMinutes());
}
function bkMsg(id, text, ng) {
  const m = document.getElementById(id);
  m.textContent = text;
  m.classList.toggle("ng", !!ng);
  m.classList.toggle("hidden", !text);
}
function markSaved(iso) {
  saveJSON(BACKUP_AT_KEY, iso);
  document.getElementById("bk-last").textContent = "前回の保存：" + fmtDate(iso);
}
// 中身の数を、人が読める形にまとめる
function describeBackup(b) {
  const parts = [
    "間違えた問題 " + Object.keys(b.records || {}).length + "問",
    "正答率の記録 " + Object.keys(Object.assign({}, b.stats || {}, b.examStats || {})).length + "問分",
    "模擬試験 " + (b.hist || []).length + "回" + (b.exam ? "（途中の試験あり）" : ""),
    "苦手な用語 " + Object.keys(b.stars || {}).length + "語",
    "気になる問題 " + Object.keys(b.qstars || {}).length + "問",
    "勉強した日 " + Object.keys(b.daily || {}).length + "日"
  ];
  return parts.join("・");
}

function showBackup() {
  const at = loadJSON(BACKUP_AT_KEY, null);
  document.getElementById("bk-last").textContent = at ? "前回の保存：" + fmtDate(at) : "まだ保存したことはありません。";
  document.getElementById("bk-text").classList.add("hidden");
  document.getElementById("bk-paste").classList.add("hidden");
  document.getElementById("bk-in").value = "";
  document.getElementById("bk-file").value = "";
  bkMsg("bk-msg", "");
  bkMsg("bk-in-msg", "");
  pendingBackup = null;
  show("backup-screen");
}

// ファイルに保存（スマホでは「ファイル」アプリやダウンロードに入ります）
function saveBackupFile() {
  const b = makeBackup();
  try {
    const blob = new Blob([JSON.stringify(b)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "itpass-backup-" + backupStamp(b.savedAt) + ".json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    markSaved(b.savedAt);
    bkMsg("bk-msg", "保存の画面が出て「ダウンロード」できたら完了です。何も起きなかったときは、この画面ではファイルに保存できません。「文字でコピー」を使ってください。");
  } catch (e) {
    bkMsg("bk-msg", "この画面ではファイルに保存できませんでした。「文字でコピー」を使ってください。", true);
  }
}

// 文字でコピー：コピーできなくても、文字を表示して手で選べるようにする
function copyBackupText() {
  const b = makeBackup();
  const text = JSON.stringify(b);
  const ta = document.getElementById("bk-text");
  ta.value = text;
  ta.classList.remove("hidden");
  const done = () => {
    markSaved(b.savedAt);
    bkMsg("bk-msg", "コピーしました。メモアプリなどに貼り付けて、残しておいてください。");
  };
  const manual = () => {
    ta.focus();
    ta.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch (e) {}
    if (ok) done();
    else bkMsg("bk-msg", "自動でコピーできませんでした。下の文字を長押しして「すべて選択」→「コピー」してください。", true);
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done, manual);
  } else {
    manual();
  }
}

// 読み込んだ文字を確かめて、戻してよいか聞く
function checkBackupText(text) {
  let b = null;
  // メモのタイトルなど、前後に余計な文字が付いていても読めるように、最初の { から最後の } までを使う
  const s = String(text);
  const a = s.indexOf("{"), z = s.lastIndexOf("}");
  try { b = JSON.parse(s.slice(a, z + 1)); } catch (e) {}
  if (!b || b.app !== BACKUP_APP) {
    bkMsg("bk-in-msg", "このアプリのバックアップではないようです。保存したファイル（または文字）をそのまま選んでください。", true);
    return;
  }
  pendingBackup = b;
  bkMsg("bk-in-msg", "");
  document.getElementById("bk-confirm-text").textContent =
    fmtDate(b.savedAt) + " に保存した記録です（" + describeBackup(b) + "）。今この中にある記録は、この内容に置きかわります。戻しますか？";
  document.getElementById("bk-confirm").classList.remove("hidden");
}
function applyBackup() {
  const b = pendingBackup;
  if (!b) return;
  const obj = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
  records = obj(b.records);
  stats = obj(b.stats);
  examStats = obj(b.examStats);
  stars = obj(b.stars);
  range = Object.assign({ year: "all", cat: "all", topic: "all", order: "random" }, obj(b.range));
  exam = b.exam && Array.isArray(b.exam.ids) ? b.exam : null;
  hist = Array.isArray(b.hist) ? b.hist : [];
  qstars = obj(b.qstars);
  daily = obj(b.daily);
  saveJSON(QSTAR_KEY, qstars);
  saveJSON(DAILY_KEY, daily);
  saveJSON(EXAMDAY_KEY, typeof b.examDay === "string" ? b.examDay : null);
  saveRecords(records);
  saveJSON(STATS_KEY, stats);
  saveJSON(EXAM_STATS_KEY, examStats);
  saveStars();
  saveRange();
  saveJSON(EXAM_KEY, exam);
  saveJSON(HIST_KEY, hist);
  pendingBackup = null;
  order = [];
  renderRange();
  updateModeBar();
  document.getElementById("bk-confirm").classList.add("hidden");
  document.getElementById("bk-paste").classList.add("hidden");
  bkMsg("bk-in-msg", "戻しました（" + describeBackup(b) + "）。");
}

document.getElementById("go-backup").addEventListener("click", showBackup);
document.getElementById("bk-save").addEventListener("click", saveBackupFile);
document.getElementById("bk-copy").addEventListener("click", copyBackupText);
document.getElementById("bk-file").addEventListener("change", function () {
  const f = this.files && this.files[0];
  if (!f) return;
  const r = new FileReader();
  r.onload = () => checkBackupText(r.result);
  r.onerror = () => bkMsg("bk-in-msg", "ファイルを読めませんでした。", true);
  r.readAsText(f);
});
document.getElementById("bk-paste-open").addEventListener("click", () => {
  document.getElementById("bk-paste").classList.remove("hidden");
  document.getElementById("bk-in").focus();
});
document.getElementById("bk-paste-go").addEventListener("click", () => checkBackupText(document.getElementById("bk-in").value));
document.getElementById("bk-yes").addEventListener("click", applyBackup);
document.getElementById("bk-no").addEventListener("click", () => {
  pendingBackup = null;
  document.getElementById("bk-confirm").classList.add("hidden");
});

// ---------- ホーム画面に追加（PWA） ----------
// 自分のアドレス（https）で直接開いているときだけ動かす。Claudeの中の画面やファイルから開いたときは何もしない
const inFrame = (function () { try { return window.self !== window.top; } catch (e) { return true; } })();
const onOwnSite = !inFrame && (location.protocol === "https:" || location.hostname === "localhost");
const standalone = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
if (onOwnSite && "serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
const A2HS_KEY = "itpass-a2hs-off-v1";
if (onOwnSite && !standalone && !loadJSON(A2HS_KEY, false)) {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  document.getElementById("a2hs-how").textContent = ios
    ? "Safariの下にある共有ボタン（四角から上向きの矢印）を押して、「ホーム画面に追加」を選んでください。"
    : "ブラウザの右上の「︙」を押して、「ホーム画面に追加」（または「アプリをインストール」）を選んでください。";
  document.getElementById("a2hs").classList.remove("hidden");
}
document.getElementById("a2hs-close").addEventListener("click", () => {
  saveJSON(A2HS_KEY, true);
  document.getElementById("a2hs").classList.add("hidden");
});

document.getElementById("go-exam").addEventListener("click", showExamIntro);
document.getElementById("ex-start").addEventListener("click", startExam);
document.getElementById("ex-resume-btn").addEventListener("click", showExamQ);
document.getElementById("ex-quit-yes").addEventListener("click", () => { exam = null; saveJSON(EXAM_KEY, null); showExamIntro(); });
document.getElementById("ex-prev").addEventListener("click", () => { if (exam.pos > 0) goExam(exam.pos - 1); });
document.getElementById("ex-next").addEventListener("click", () => {
  if (exam.pos < exam.ids.length - 1) goExam(exam.pos + 1); else showExamList();
});
document.getElementById("ex-list").addEventListener("click", showExamList);
document.getElementById("ex-flag").addEventListener("click", function () {
  if (exam.flag[exam.pos]) delete exam.flag[exam.pos]; else exam.flag[exam.pos] = 1;
  saveJSON(EXAM_KEY, exam);
  this.setAttribute("aria-pressed", !!exam.flag[exam.pos]);
});
document.getElementById("ex-finish-yes").addEventListener("click", () => finishExam(false));
document.getElementById("back-result").addEventListener("click", () => showExamResult(viewing));

document.getElementById("next-btn").addEventListener("click", () => {
  if (reviewIdx !== null) reviewExamQ(nextReviewIdx(reviewIdx)); else showNextQuestion();
});
document.getElementById("go-glossary").addEventListener("click", showGlossary);
document.getElementById("g-search").addEventListener("input", renderGlossary);
document.getElementById("g-star-only").addEventListener("click", () => { starOnly = !starOnly; renderGlossary(); });
document.getElementById("go-random").addEventListener("click", () => startMode("random"));
document.getElementById("go-review").addEventListener("click", () => startMode("review"));
document.getElementById("go-records").addEventListener("click", showRecords);
document.getElementById("empty-random").addEventListener("click", () => startMode("random"));
document.getElementById("empty-all").addEventListener("click", () => startMode("review", true));
document.getElementById("go-starred").addEventListener("click", () => startMode("starred"));
document.getElementById("go-mini").addEventListener("click", () => startMode("mini"));
document.getElementById("mr-again").addEventListener("click", () => startMode("mini"));
document.getElementById("lucky-btn").addEventListener("click", markLucky);
["q-star", "r-star"].forEach((id) => document.getElementById(id).addEventListener("click", () => toggleQStar(current.id)));
document.getElementById("go-quiz").addEventListener("click", () => startQuiz(false));
document.getElementById("go-quiz-star").addEventListener("click", () => { if (Object.keys(stars).length) startQuiz(true); });
document.getElementById("qz-next").addEventListener("click", nextQuiz);
// 試験日
document.getElementById("td-edit").addEventListener("click", () => {
  const f = document.getElementById("td-form");
  f.classList.toggle("hidden");
  document.getElementById("td-date").value = loadJSON(EXAMDAY_KEY, "") || "";
  document.getElementById("td-date").min = today();
});
document.getElementById("td-save").addEventListener("click", () => {
  const v = document.getElementById("td-date").value;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return;
  saveJSON(EXAMDAY_KEY, v);
  document.getElementById("td-form").classList.add("hidden");
  renderToday();
});
document.getElementById("td-clear").addEventListener("click", () => {
  saveJSON(EXAMDAY_KEY, null);
  document.getElementById("td-form").classList.add("hidden");
  renderToday();
});
document.getElementById("rec-clear-yes").addEventListener("click", clearRecords);
document.getElementById("stats-clear-yes").addEventListener("click", clearStats);
document.querySelectorAll("[data-top]").forEach((b) => b.addEventListener("click", goTop));

renderRange();
goTop();
