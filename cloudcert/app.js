// クラウド資格 学習アプリ：画面の処理（トップ・出題範囲・問題・結果・ミス原因・記録・ミニテスト・★・復習・試験日）
// 計算は logic.js、保存は store.js。早見カードは cardsui.js、バックアップは backup.js。
// ITパスポート版の app.js を元に、年度をやめて「分野・タスク」で出題する形にしています。

// ---------- 資格のデータ ----------
// 資格を足すときは、data/<id>/ のファイルを index.html で読み込み、ここに1行足す。
const DATA = {
  "aws-clf": { exam: EXAM_AWS_CLF, questions: QUESTIONS_AWS_CLF, cards: CARDS_AWS_CLF },
  "khk-hanbai1": { exam: EXAM_KHK_HANBAI1, questions: QUESTIONS_KHK_HANBAI1, cards: CARDS_KHK_HANBAI1 }
};
const certId = (function () {
  const last = Store.loadCommon("lastCert", null);
  return DATA[last] ? last : CERTS[0].id;
})();
const CERT = CERTS.find((c) => c.id === certId);
const EXAM = DATA[certId].exam;
// 過去問ファイル：この端末に取り込んだものだけを足す（公開サイトには置かない）
const PACK = (function () {
  const r = Logic.readPack(Store.load(certId, "pack", null), certId, EXAM);
  return r.questions.length ? r : null;
})();
const QUESTIONS = DATA[certId].questions.concat(PACK ? PACK.questions : []);
const CARDS = DATA[certId].cards;
const QMAP = {};
QUESTIONS.forEach((q) => { QMAP[q.id] = q; });
const TASKS = {};
EXAM.domains.forEach((d) => d.tasks.forEach((t) => { TASKS[t.id] = t; }));
const domainName = (n) => (EXAM.domains.find((d) => d.n === n) || {}).name || "";
// 資格ごとの呼び方（AWS：分野1・タスク 1.1 ／ 高圧ガス：法令・テーマ名）
const LBL = Object.assign({ domain: "分野", task: "タスク", named: false }, EXAM.labels);
const dLabel = (n) => (LBL.named ? domainName(n) : LBL.domain + n);
const tLabel = (id) => (LBL.named ? (TASKS[id] || {}).name || id : LBL.task + " " + id);

// ---------- 記録（資格ごと） ----------
const DEFAULTS = {
  records: {}, stats: {}, causes: {}, verified: {}, flags: {}, qstars: {}, cardMarks: {}, drill: {},
  range: { domain: "all", task: "all", order: "random" }, daily: {}, examDay: null
};
const S = {};
function loadAll() {
  Store.NAMES.forEach((n) => {
    const d = DEFAULTS[n];
    const v = Store.load(certId, n, d && typeof d === "object" ? JSON.parse(JSON.stringify(d)) : d);
    const clean = Logic.sanitize(n, v); // 壊れた項目は捨てる（壊れた試験日や記録で画面が止まらないように）
    S[n] = n === "range" ? Object.assign({}, DEFAULTS.range, clean) : clean;
  });
}
const save = (n) => Store.save(certId, n, S[n]);
loadAll();

// ---------- 日付の表示 ----------
const today = () => Logic.dayStr(new Date());
function dayLabel(s) { const a = s.split("-"); return parseInt(a[1], 10) + "月" + parseInt(a[2], 10) + "日"; }
function dayLabelY(s) { const a = s.split("-"); return a[0] + "年" + dayLabel(s); }
function fmtDate(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return "";
  return (d.getMonth() + 1) + "月" + d.getDate() + "日 " + d.getHours() + ":" + String(d.getMinutes()).padStart(2, "0");
}
function shuffle(list) {
  return Logic.shuffledOrder(list.length).map((i) => list[i]);
}
const el = (id) => document.getElementById(id);
function make(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

// ---------- 出題範囲 ----------
function inRange(q) {
  const r = S.range;
  return (r.domain === "all" || q.domain === r.domain) && (r.task === "all" || q.task === r.task);
}
// 出題範囲の問題（要修正の問題は、直るまで外す）
const rangeQuestions = () => QUESTIONS.filter((q) => inRange(q) && !Logic.isFlagged(q, S.flags));
const isDue = (r) => (r.due || "2000-01-01") <= today();
const reviewQuestions = (all) => rangeQuestions().filter((q) => S.records[q.id] && (all || isDue(S.records[q.id])));
function nextDueDay() {
  const days = rangeQuestions().filter((q) => S.records[q.id] && !isDue(S.records[q.id])).map((q) => S.records[q.id].due);
  return days.length ? days.sort()[0] : null;
}
const starredQuestions = () => rangeQuestions().filter((q) => S.qstars[q.id]);

function rangeLabel() {
  const r = S.range, parts = [];
  parts.push(r.task !== "all" ? tLabel(r.task) : r.domain === "all" ? "すべての" + LBL.domain : LBL.named ? domainName(r.domain) : dLabel(r.domain) + "（" + domainName(r.domain) + "）");
  parts.push(r.order === "number" ? "番号順" : "ランダム");
  return parts.join("・");
}
function renderRange() {
  const r = S.range;
  const seg = (boxId, items, key) => {
    const box = el(boxId);
    box.innerHTML = "";
    items.forEach((it) => {
      const b = make("button", "seg-btn", it[1]);
      b.setAttribute("aria-pressed", r[key] === it[0]);
      b.addEventListener("click", () => {
        r[key] = it[0];
        if (key === "domain") r.task = "all";
        save("range");
        renderRange();
        updateTop();
      });
      box.appendChild(b);
    });
  };
  seg("range-domain", [["all", "すべて"]].concat(EXAM.domains.map((d) => [d.n, LBL.named ? d.name : String(d.n)])), "domain");
  seg("range-order", [["random", "ランダム"], ["number", "番号順"]], "order");
  const sel = el("range-task");
  sel.innerHTML = "";
  sel.appendChild(new Option("すべての" + LBL.task, "all"));
  EXAM.domains.filter((d) => r.domain === "all" || d.n === r.domain).forEach((d) => {
    const og = document.createElement("optgroup");
    og.label = LBL.named ? d.name : "分野" + d.n + "　" + d.name + "（" + d.weight + "%）";
    d.tasks.forEach((t) => {
      const n = QUESTIONS.filter((q) => q.task === t.id && !Logic.isFlagged(q, S.flags)).length;
      og.appendChild(new Option((LBL.named ? "" : t.id + " ") + t.name + "（" + n + "問）", t.id));
    });
    sel.appendChild(og);
  });
  sel.value = r.task;
  if (sel.value !== r.task) { r.task = "all"; sel.value = "all"; }
  sel.onchange = () => { r.task = sel.value; save("range"); updateTop(); };
}

// ---------- 画面の切りかえ ----------
const SCREENS = ["top-screen", "drill-screen", "question-screen", "result-screen", "empty-screen", "mini-result-screen", "records-screen",
  "cards-screen", "card-detail-screen", "flash-screen", "flash-result-screen", "backup-screen"];
function show(id) {
  SCREENS.forEach((s) => el(s).classList.toggle("hidden", s !== id));
  document.body.dataset.screen = id;
  document.querySelectorAll(".confirm").forEach((c) => c.classList.add("hidden"));
  document.querySelectorAll("[data-ask]").forEach((b) => b.classList.remove("hidden"));
  window.scrollTo(0, 0);
}

// ---------- トップ画面 ----------
function addDaily(n) {
  const t = today();
  S.daily[t] = (S.daily[t] || 0) + n;
  save("daily");
}
function streakDays() {
  const d = new Date();
  if (!S.daily[Logic.dayStr(d)]) d.setDate(d.getDate() - 1);
  let n = 0;
  while (S.daily[Logic.dayStr(d)]) { n += 1; d.setDate(d.getDate() - 1); }
  return n;
}
function renderToday() {
  const ex = S.examDay;
  const head = el("td-exam");
  head.innerHTML = "";
  if (ex) {
    const left = Math.round((new Date(ex + "T00:00:00") - new Date(today() + "T00:00:00")) / 86400000);
    if (left > 0) {
      head.append("試験まで あと ");
      head.append(make("b", "td-big", left));
      head.append(" 日");
    } else {
      head.textContent = left === 0 ? "今日が試験日です。がんばって！" : "試験日（" + dayLabel(ex) + "）が過ぎました";
    }
    head.append(make("small", null, CERT.short + " の試験日 " + dayLabel(ex)));
  } else {
    head.textContent = "試験日を決めると、残りの日数が出ます";
  }
  head.classList.toggle("td-none", !ex);
  el("td-edit").textContent = ex ? "変える" : "試験日を決める";
  el("td-n").textContent = S.daily[today()] || 0;
  el("td-streak").textContent = streakDays();
  const week = el("td-week");
  week.innerHTML = "";
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    days.push({ key: Logic.dayStr(d), label: i === 0 ? "今日" : "日月火水木金土".charAt(d.getDay()) });
  }
  const max = Math.max(10, ...days.map((d) => S.daily[d.key] || 0));
  days.forEach((d) => {
    const n = S.daily[d.key] || 0;
    const col = make("div", "td-col");
    col.title = dayLabel(d.key) + "：" + n + "問";
    const bar = make("span", "td-bar");
    const fill = make("i");
    fill.style.height = Math.round((n / max) * 100) + "%";
    bar.appendChild(fill);
    col.append(make("span", "td-v", n || ""), bar, make("span", "td-l", d.label));
    week.appendChild(col);
  });
}
function updateTop() {
  el("app-title").textContent = CERT.name;
  const dueN = reviewQuestions().length, allN = reviewQuestions(true).length;
  el("review-count").textContent = dueN;
  const nd = nextDueDay();
  el("review-sub").textContent = allN === 0
    ? "間違えた問題は、翌日・3日後・1週間後に出ます。3回続けて正解で卒業"
    : "今日の分 " + dueN + "問" + (allN > dueN ? "・あとで出る問題 " + (allN - dueN) + "問" + (dueN === 0 && nd ? "（次は" + dayLabel(nd) + "）" : "") : "");
  el("starred-count").textContent = starredQuestions().length;
  el("total-count").textContent = rangeQuestions().length;
  el("card-count").textContent = CARDS.length;
  el("range-label").textContent = rangeLabel();
  const bkAt = Store.loadCommon("backupAt", null);
  el("backup-sub").textContent = bkAt ? "前回の保存：" + fmtDate(bkAt) : "";
  const unv = QUESTIONS.filter((q) => !Logic.isVerified(q, S.verified)).length;
  el("top-note").textContent = "問題 " + QUESTIONS.length + "問（うち未確認 " + unv + "問）。問題はすべてオリジナルで、根拠は公式ドキュメントです。";
  renderToday();
}
function goTop() {
  updateTop();
  show("top-screen");
}

// ---------- 出題 ----------
const MINI_N = 10;
let mode = "random";   // random / review / starred / mini / one（指定した1問）
let reviewAll = false;
let order = [];
let current = null;
let view = [];         // 表示している順番 → 元の選択肢の番号
let picked = [];       // 複数選択で選んでいる元の番号
let mini = null;
let live = null;       // 計算問題の、今出している数値・選択肢・正解
// 問題の種類ごとの選択肢と正解（組み合わせ・計算は、その場で作る）
const numbered = (q) => q.type === "combo" || q.type === "calc" || q.type === "pick";
function choicesOf(q) { return q.type === "combo" ? q.combos.map(Logic.comboLabel) : q.type === "calc" ? live.choices : q.choices; }
function answerOfQ(q) { return q.type === "combo" ? [Logic.comboAnswer(q)] : q.type === "calc" ? [live.answer] : q.answer; }
const markOf = (q, k) => (numbered(q) ? "(" + (k + 1) + ")" : Logic.choiceLabel(k));
let lastAns = null;    // { id, ok, picked, prev, lucky, cause }

function startMode(m, all) {
  mode = m;
  reviewAll = !!all;
  order = [];
  current = null;
  mini = m === "mini" ? { list: [] } : null;
  showNextQuestion();
}
function poolFor() {
  if (mode === "review") return reviewQuestions(reviewAll);
  if (mode === "starred") return starredQuestions();
  if (mode === "past") return pastQuestions();
  return rangeQuestions();
}
function showNextQuestion() {
  updateTop();
  if (mode === "mini" && mini.list.length > 0 && order.length === 0) return showMiniResult();
  const pool = poolFor();
  if (mode !== "one" && pool.length === 0) return showEmpty();
  if (mode === "review" || mode === "starred") {
    const ids = {};
    pool.forEach((q) => { ids[q.id] = 1; });
    order = order.filter((q) => ids[q.id]);
  }
  if (order.length === 0) {
    if (mode === "one") mode = "random";
    if (mode === "mini") order = shuffle(pool).slice(0, Math.min(MINI_N, pool.length));
    else if ((S.range.order === "number" && mode === "random") || mode === "past") order = pool.slice().sort((a, b) => a.id.localeCompare(b.id));
    else {
      order = shuffle(poolFor());
      if (current && order.length > 1 && order[0].id === current.id) order.push(order.shift());
    }
    if (order.length === 0) return showEmpty();
  }
  current = order.shift();
  renderQuestion();
}
function solveNow(q) {
  mode = "one";
  mini = null;
  order = [q];
  showNextQuestion();
}

function metaText(q) {
  if (q.past) return (mode === "past" ? "過去問　" : mode === "review" ? "復習　" : "") + q.source + "　" + tLabel(q.task);
  const label = mode === "review" ? "復習　" : mode === "starred" ? "★気になる　"
    : mode === "mini" ? "ミニテスト " + (mini.list.length + 1) + " / " + (mini.list.length + 1 + order.length) + "　" : "";
  return label + dLabel(q.domain) + "・" + tLabel(q.task) + (q.type === "multi" ? "　複数選択" : q.type === "calc" ? "　計算" : "");
}
function setQStar(btn, id) {
  btn.setAttribute("aria-pressed", !!S.qstars[id]);
  btn.textContent = S.qstars[id] ? "★ 気になる" : "☆ 気になる";
}
function toggleQStar() {
  const id = current.id;
  if (S.qstars[id]) delete S.qstars[id]; else S.qstars[id] = 1;
  save("qstars");
  document.querySelectorAll(".qstar").forEach((b) => setQStar(b, id));
}

function renderQuestion() {
  const q = current;
  el("q-meta").textContent = metaText(q);
  setQStar(el("q-star"), q.id);
  el("q-status").classList.toggle("hidden", Logic.isVerified(q, S.verified));
  if (q.type === "calc") live = Logic.CALC[q.gen].make(Math.random);
  el("q-text").textContent = q.type === "calc" ? live.question : q.question;
  const st = el("q-stmts");
  st.innerHTML = "";
  (q.statements || []).forEach((s, i) => {
    const li = make("li");
    li.append(make("span", "kana", Logic.KANA[i] + "．"), make("span", null, s.text));
    st.appendChild(li);
  });
  st.classList.toggle("hidden", q.type !== "combo");
  const opts = choicesOf(q);
  // 組み合わせ・計算は、本番どおり (1)〜(5) の順のまま出す
  view = numbered(q) ? opts.map((x, i) => i) : Logic.shuffledOrder(opts.length);
  picked = [];
  const multi = q.type === "multi";
  el("q-picks").classList.toggle("hidden", !multi);
  el("q-submit-wrap").classList.toggle("hidden", !multi);
  const box = el("q-choices");
  box.innerHTML = "";
  view.forEach((orig, k) => {
    const btn = make("button", "choice");
    btn.dataset.orig = orig;
    btn.append(make("span", "mark", markOf(q, k)), make("span", null, opts[orig]));
    btn.addEventListener("click", () => {
      if (!multi) return submitAnswer([orig]);
      picked = Logic.togglePick(picked, orig);
      updatePicks();
    });
    box.appendChild(btn);
  });
  if (multi) updatePicks();
  show("question-screen");
}
function updatePicks() {
  const need = current.answer.length;
  document.querySelectorAll("#q-choices .choice").forEach((b) => {
    const on = picked.indexOf(Number(b.dataset.orig)) >= 0;
    b.classList.toggle("picked", on);
    b.setAttribute("aria-pressed", on);
  });
  const p = el("q-picks");
  p.textContent = need + "つ選んでください（いま " + picked.length + "つ）";
  p.classList.toggle("full", picked.length === need);
  el("q-submit").disabled = picked.length !== need;
}

// ---------- 答え合わせ ----------
function addStat(id, ok) {
  const s = S.stats[id] || { n: 0, c: 0 };
  s.n += 1;
  if (ok) s.c += 1;
  S.stats[id] = s;
  save("stats");
}
function submitAnswer(sel) {
  const q = current, id = q.id;
  const ok = Logic.isCorrect(answerOfQ(q), sel);
  lastAns = { id: id, ok: ok, picked: sel.slice(), prev: S.records[id] ? Object.assign({}, S.records[id]) : null, lucky: false, cause: null };
  addStat(id, ok);
  addDaily(1);
  if (mode === "mini") mini.list.push({ id: id, ok: ok });
  const res = Logic.applyAnswer(S.records[id], ok, mode === "review", today(), new Date().toISOString());
  let note = "";
  if (!ok) note = "間違えた問題として記録しました。明日の「間違えた問題を復習」に出ます。";
  else if (mode === "review" && lastAns.prev) {
    note = res.graduated
      ? Logic.GRADUATE + "回続けて正解したので卒業です。復習から外しました。"
      : "連続正解 " + res.rec.streak + " / " + Logic.GRADUATE + "。次は" + dayLabel(res.rec.due) + "にもう一度出ます。";
  }
  if (res.rec) S.records[id] = res.rec; else delete S.records[id];
  save("records");
  renderAnswer(note);
}
// 選択肢を「記号　文」の行にする（表示している順番の記号）
function answerLines(q, origs) {
  const opts = choicesOf(q);
  return view.filter((o) => origs.indexOf(o) >= 0).map((o) => markOf(q, view.indexOf(o)) + "　" + opts[o]).join("\n");
}
function renderAnswer(note) {
  const q = current, ok = lastAns.ok;
  const judge = el("r-judge");
  judge.textContent = ok ? "正解" : "不正解";
  judge.className = ok ? "result-ok" : "result-ng";
  const noteEl = el("r-note");
  noteEl.textContent = note;
  noteEl.classList.toggle("hidden", !note);
  noteEl.classList.toggle("ng", !ok);
  noteEl.classList.toggle("ok", ok);
  el("r-answer").textContent = answerLines(q, answerOfQ(q));
  renderStmtResults(q);
  const yours = el("r-yours");
  yours.textContent = answerLines(q, lastAns.picked);
  yours.classList.toggle("wrong", !ok);
  const ex = el("r-explanation");
  ex.innerHTML = "";
  ex.appendChild(App.linkify(q.type === "calc" ? live.explanation : q.explanation));
  el("r-termcard").classList.add("hidden");
  renderRefs(el("r-refs"), q.refs);
  el("r-checked").textContent = q.past ? "出典：" + q.source + "（過去問。この端末にだけ入っています）"
    : "内容を確かめた日：" + dayLabelY(q.checked) + "（Claude が根拠のページを読んで確認）";
  renderVerify();
  el("r-flag-form").classList.add("hidden");
  el("r-flag-msg").classList.add("hidden");
  el("r-flag").classList.toggle("hidden", Logic.isFlagged(q, S.flags));
  const lucky = el("lucky-btn");
  lucky.classList.toggle("hidden", !ok);
  lucky.disabled = false;
  lucky.textContent = "たまたま正解だった（復習に入れる）";
  renderCauses(!ok);
  setQStar(el("r-star"), q.id);
  el("next-btn").textContent = mode === "mini" && order.length === 0 ? "ミニテストの結果を見る" : "次の問題へ";
  show("result-screen");
}
function renderRefs(box, refs) {
  box.innerHTML = "";
  box.appendChild(make("strong", null, "根拠（公式ドキュメント）"));
  refs.forEach((r) => {
    const a = make("a");
    a.href = r.url;
    a.target = "_blank";
    a.rel = "noopener";
    a.append(make("span", "t", r.title), make("small", null, r.url));
    box.appendChild(a);
  });
}
function renderVerify() {
  const b = el("r-verify");
  const v = Logic.isVerified(current, S.verified);
  b.disabled = v;
  b.textContent = v ? "確認済み ✓" : "根拠を読んで、正しいと確認した";
}

// 「たまたま正解」：復習に入れ、正答率では不正解として数える
function markLucky() {
  if (!lastAns || !lastAns.ok || lastAns.lucky) return;
  lastAns.lucky = true;
  const id = lastAns.id;
  S.records[id] = Logic.markLucky(S.records[id] || lastAns.prev, today(), new Date().toISOString());
  save("records");
  const s = S.stats[id];
  if (s && s.c > 0) { s.c -= 1; save("stats"); }
  if (mode === "mini") mini.list[mini.list.length - 1].lucky = true;
  const b = el("lucky-btn");
  b.disabled = true;
  b.textContent = "復習に入れました（明日出ます）";
  renderCauses(true);
}

// ---------- 組み合わせ問題：記述ごとの○×と理由 ----------
function renderStmtResults(q) {
  const box = el("r-stmts");
  box.innerHTML = "";
  box.classList.toggle("hidden", q.type !== "combo");
  if (q.type !== "combo") return;
  box.appendChild(make("strong", null, "記述ごとの正誤"));
  q.statements.forEach((s, i) => {
    const d = make("div", "stmt-res " + (s.ok ? "ok" : "ng"));
    const h = make("div", "stmt-head");
    h.append(make("span", "stmt-mark", s.ok ? "○" : "×"), make("span", "kana", Logic.KANA[i] + "．"), make("span", null, s.ok ? "正しい" : "誤り"));
    d.append(h, make("p", "stmt-text", s.text), make("p", "stmt-why", s.why));
    if (s.ref) d.append(make("p", "stmt-ref", "根拠：" + s.ref));
    box.appendChild(d);
  });
}

// ---------- 記述ドリル（○×） ----------
let drillQueue = [];
let drillNow = null;
const drillKey = (q, i) => q.id + "#" + i;
function drillPool() {
  const items = [];
  rangeQuestions().filter((q) => q.type === "combo").forEach((q) => q.statements.forEach((s, i) => items.push({ q: q, i: i })));
  // まだ解いていない記述と、間違いが多い記述を先に出す
  const score = (it) => { const r = S.drill[drillKey(it.q, it.i)]; return r ? r.c / r.n : -1; };
  return shuffle(items).sort((a, b) => score(a) - score(b));
}
function startDrill() {
  drillQueue = drillPool();
  if (!drillQueue.length) { mode = "drill"; return showEmpty(); }
  nextDrill();
}
function nextDrill() {
  if (!drillQueue.length) drillQueue = drillPool();
  drillNow = drillQueue.shift();
  const q = drillNow.q, s = q.statements[drillNow.i];
  const r = S.drill[drillKey(q, drillNow.i)];
  el("dr-meta").textContent = "記述ドリル　" + dLabel(q.domain) + "・" + tLabel(q.task) + (r ? "　（これまで " + r.c + " / " + r.n + " 回正解）" : "");
  el("dr-text").textContent = s.text;
  el("dr-btns").classList.remove("hidden");
  el("dr-res").classList.add("hidden");
  el("dr-next").classList.add("hidden");
  show("drill-screen");
}
function answerDrill(saysOk) {
  const q = drillNow.q, s = q.statements[drillNow.i];
  const ok = saysOk === s.ok;
  const k = drillKey(q, drillNow.i);
  const r = S.drill[k] || { n: 0, c: 0 };
  r.n += 1;
  if (ok) r.c += 1;
  S.drill[k] = r;
  save("drill");
  addDaily(1);
  const j = el("dr-judge");
  j.textContent = (ok ? "正解" : "不正解") + "：この記述は「" + (s.ok ? "正しい" : "誤り") + "」";
  j.className = ok ? "result-ok" : "result-ng";
  el("dr-why").textContent = s.why;
  el("dr-ref").textContent = s.ref ? "根拠：" + s.ref : "";
  el("dr-btns").classList.add("hidden");
  el("dr-res").classList.remove("hidden");
  el("dr-next").classList.remove("hidden");
}

// ---------- ミス原因 ----------
function renderCauses(on) {
  el("r-causes").classList.toggle("hidden", !on);
  const box = el("r-cause-btns");
  box.innerHTML = "";
  if (!on) return;
  Logic.CAUSES.forEach((c) => {
    const b = make("button", "seg-btn", c.label);
    b.setAttribute("aria-pressed", lastAns.cause === c.key);
    b.addEventListener("click", () => {
      if (lastAns.cause === c.key) return;
      S.causes = Logic.setCause(S.causes, lastAns.id, c.key, lastAns.cause);
      lastAns.cause = c.key;
      save("causes");
      renderCauses(true);
    });
    box.appendChild(b);
  });
}

// ---------- 確認済み・要修正 ----------
function markVerified() {
  S.verified[Logic.verifiedKey(current)] = 1;
  save("verified");
  renderVerify();
}
function saveFlag() {
  S.flags[current.id] = { memo: el("r-flag-memo").value.trim(), at: new Date().toISOString(), rev: current.rev };
  save("flags");
  el("r-flag-form").classList.add("hidden");
  el("r-flag").classList.add("hidden");
  const m = el("r-flag-msg");
  m.textContent = "要修正にしました。直るまで出題しません。";
  m.classList.remove("hidden");
}

// ---------- 解く問題がないとき ----------
function showEmpty() {
  const h = el("empty-h"), p = el("empty-p"), all = el("empty-all");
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
    h.textContent = "この範囲に問題がありません";
    p.textContent = "トップ画面の「出題範囲」を変えてください。問題は順に増やしていきます。";
  }
  show("empty-screen");
}

// ---------- ミニテストの結果 ----------
function shortQ(q, n) {
  const t = q.type === "combo" ? q.statements[0].text : q.type === "calc" ? "計算：" + Logic.CALC[q.gen].title : q.question;
  return t.length > n ? t.slice(0, n) + "…" : t;
}
function showMiniResult() {
  const n = mini.list.length, c = mini.list.filter((x) => x.ok && !x.lucky).length;
  el("mr-score").textContent = c;
  el("mr-total").textContent = "/ " + n + "問 正解";
  el("mr-msg").textContent = c / n >= 0.8 ? "よくできました。この調子です。"
    : c / n >= 0.7 ? "合格ラインの目安（7割）を超えています。" : "間違えた問題は、明日の復習に出ます。";
  const ol = el("mr-list");
  ol.innerHTML = "";
  mini.list.forEach((x) => {
    const q = QMAP[x.id];
    const li = make("li", x.ok && !x.lucky ? "ok" : "ng");
    li.append(make("span", "mr-mark", x.ok ? (x.lucky ? "△" : "○") : "✕"), make("span", null, tLabel(q.task) + "　" + shortQ(q, 30)));
    ol.appendChild(li);
  });
  show("mini-result-screen");
}

// ---------- 記録画面 ----------
function misses() {
  const m = {};
  Object.keys(S.records).forEach((id) => { m[id] = (S.records[id].wrong || 0) + (S.records[id].lucky || 0); });
  // 卒業した問題も、原因の記録が残っていれば数える
  Object.keys(S.causes).forEach((id) => {
    const n = S.causes[id].n || {};
    const sum = Object.keys(n).reduce((a, k) => a + n[k], 0);
    m[id] = Math.max(m[id] || 0, sum);
  });
  return m;
}
function showRecords() {
  renderStats();
  renderCauseTable();
  el("cause-list").classList.add("hidden");
  renderFlags();
  const list = QUESTIONS.filter((q) => S.records[q.id]).map((q) => ({ q: q, r: S.records[q.id] }));
  list.sort((a, b) => b.r.wrong - a.r.wrong || String(b.r.last).localeCompare(String(a.r.last)));
  el("rec-summary").textContent = list.length ? "復習に入っている問題：" + list.length + "問（間違えた回数が多い順）" : "まだ、間違えた問題はありません。";
  const ol = el("rec-list");
  ol.innerHTML = "";
  list.forEach((x) => {
    const li = make("li");
    const row = make("div", "solve-row");
    row.append(make("span", null, tLabel(x.q.task) + "　" + shortQ(x.q, 40)));
    const b = make("button", "plain", "解く");
    b.addEventListener("click", () => solveNow(x.q));
    row.append(b);
    li.append(row, make("span", "count", "間違えた回数 " + x.r.wrong + (x.r.lucky ? "・たまたま正解 " + x.r.lucky : "") +
      "・連続正解 " + (x.r.streak || 0) + " / " + Logic.GRADUATE + "・" + (isDue(x.r) ? "今日の復習に出ます" : dayLabel(x.r.due) + "に出ます")));
    ol.appendChild(li);
  });
  show("records-screen");
}
function statRow(name, n, c, total) {
  const row = make("div", "stat-row" + (total ? " total" : ""));
  const rate = n ? Math.round((c / n) * 100) : null;
  const bar = make("div", "stat-bar");
  const fill = make("span");
  fill.style.width = (rate || 0) + "%";
  bar.appendChild(fill);
  row.append(make("span", "stat-name", name), bar, make("span", "stat-val", rate === null ? "—" : rate + "%"),
    make("span", "stat-sub", n ? c + " / " + n + " 回正解" : "まだ解いていません"));
  return row;
}
function renderStats() {
  const box = el("stats");
  box.innerHTML = "";
  const ds = Logic.domainStats(QUESTIONS, S.stats);
  const n = ds.reduce((a, d) => a + d.n, 0), c = ds.reduce((a, d) => a + d.c, 0);
  box.appendChild(statRow("全体", n, c, true));
  ds.forEach((d) => box.appendChild(statRow(d.domain + ". " + domainName(d.domain), d.n, d.c)));
  box.appendChild(make("p", "stats-cap", "「たまたま正解」は不正解として数えています。本番の配分：" + EXAM.domains.map((d) => dLabel(d.n) + " " + d.weight + "%").join("・")));
}
function renderCauseTable() {
  const t = Logic.causeTable(QUESTIONS, misses(), S.causes);
  const tbl = el("cause-table");
  tbl.innerHTML = "";
  const cols = Logic.CAUSES.map((c) => [c.key, c.label]).concat([["none", "未記入"]]);
  const hr = make("tr");
  // 表は狭いので、見出しは短い言葉にする（押したときの一覧には正式な名前を出す）
  const SHORT = { knowledge: "知識\n不足", confusion: "用語の\n混同", misread: "読み\n違い", timeout: "時間\n切れ", none: "未記入" };
  hr.append(make("th", null, LBL.domain));
  cols.forEach((c) => { const th = make("th", null, SHORT[c[0]]); th.title = c[1]; hr.append(th); });
  tbl.appendChild(hr);
  const sum = {};
  EXAM.domains.forEach((d) => {
    const tr = make("tr");
    const name = make("td", null, dLabel(d.n));
    name.title = d.name;
    tr.append(name);
    const max = Math.max(1, ...cols.slice(0, 4).map((c) => t[d.n][c[0]]));
    cols.forEach((c) => {
      const v = t[d.n][c[0]];
      sum[c[0]] = (sum[c[0]] || 0) + v;
      const td = make("td");
      const b = make("button", v && c[0] !== "none" && v === max ? "hot" : "", v);
      b.disabled = !v || c[0] === "none";
      b.setAttribute("aria-label", d.name + "・" + c[1] + "：" + v + "回");
      b.addEventListener("click", () => showCauseList(d.n, c[0], c[1]));
      td.appendChild(b);
      tr.appendChild(td);
    });
    tbl.appendChild(tr);
  });
  const st = make("tr", "sum");
  st.append(make("td", null, "合計"));
  cols.forEach((c) => st.append(make("td", null, sum[c[0]])));
  tbl.appendChild(st);
}
function showCauseList(domain, key, label) {
  const box = el("cause-list");
  box.innerHTML = "";
  box.appendChild(make("h3", null, dLabel(domain) + "・" + label));
  const ol = make("ol", "rec-list");
  QUESTIONS.filter((q) => q.domain === domain && ((S.causes[q.id] || {}).n || {})[key] > 0).forEach((q) => {
    const li = make("li");
    const row = make("div", "solve-row");
    row.append(make("span", null, tLabel(q.task) + "　" + shortQ(q, 40)));
    const b = make("button", "plain", "解く");
    b.addEventListener("click", () => solveNow(q));
    row.append(b);
    li.append(row, make("span", "count", label + " " + S.causes[q.id].n[key] + "回" + (S.causes[q.id].last === key ? "（最後に選んだ原因）" : "")));
    ol.appendChild(li);
  });
  box.appendChild(ol);
  box.classList.remove("hidden");
  box.scrollIntoView({ block: "nearest" });
}
function renderFlags() {
  const ids = Object.keys(S.flags).filter((id) => QMAP[id]);
  const waiting = ids.filter((id) => Logic.isFlagged(QMAP[id], S.flags)).length;
  el("flag-summary").textContent = ids.length
    ? "直るのを待っている問題 " + waiting + "問（出題しません）" + (ids.length > waiting ? "・直った問題 " + (ids.length - waiting) + "問（また出題します。確かめたら印を消してください）" : "") +
      "。バックアップを Claude に渡すと、まとめて直せます。"
    : "「この問題はおかしい」を押した問題が、ここに並びます。";
  const ol = el("flag-list");
  ol.innerHTML = "";
  ids.forEach((id) => {
    const q = QMAP[id], f = S.flags[id];
    const li = make("li");
    const row = make("div", "solve-row");
    row.append(make("span", null, id + "　" + shortQ(q, 30)));
    const solve = make("button", "plain", "解く");
    solve.addEventListener("click", () => solveNow(q));
    const un = make("button", "plain", "印を消す");
    un.addEventListener("click", () => { delete S.flags[id]; save("flags"); renderFlags(); });
    const btns = make("span");
    btns.append(solve, " ", un);
    row.append(btns);
    li.append(row);
    if (f.memo) li.append(make("span", "flag-memo", "メモ：" + f.memo));
    const fixed = !Logic.isFlagged(q, S.flags);
    li.append(make("span", "count", fmtDate(f.at) + (fixed ? "　→ 直りました（また出題します）" : "　→ 直るまで出題しません")));
    ol.appendChild(li);
  });
}

// ---------- ホーム画面に追加の案内 ----------
function initA2hs() {
  const standalone = window.matchMedia && window.matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  if (standalone || Store.loadCommon("a2hsClosed", false)) return;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const android = /android/i.test(navigator.userAgent);
  if (!ios && !android) return;
  el("a2hs-how").textContent = ios ? "Safari の共有ボタン（□に↑）から「ホーム画面に追加」を選んでください。" : "ブラウザのメニュー（︙）から「ホーム画面に追加」を選んでください。";
  el("a2hs").classList.remove("hidden");
}

// ---------- ボタン ----------
document.querySelectorAll("[data-top]").forEach((b) => b.addEventListener("click", goTop));
el("go-random").addEventListener("click", () => startMode("random"));
el("go-mini").addEventListener("click", () => startMode("mini"));
el("mr-again").addEventListener("click", () => startMode("mini"));
el("go-starred").addEventListener("click", () => startMode("starred"));
el("go-past").addEventListener("click", () => startMode("past"));
el("go-review").addEventListener("click", () => startMode("review"));
el("go-drill").addEventListener("click", startDrill);
el("dr-ok").addEventListener("click", () => answerDrill(true));
el("dr-ng").addEventListener("click", () => answerDrill(false));
el("dr-next").addEventListener("click", nextDrill);
el("empty-all").addEventListener("click", () => startMode("review", true));
el("go-records").addEventListener("click", showRecords);
el("next-btn").addEventListener("click", showNextQuestion);
el("q-submit").addEventListener("click", () => { if (picked.length === current.answer.length) submitAnswer(picked); });
el("q-star").addEventListener("click", toggleQStar);
el("r-star").addEventListener("click", toggleQStar);
el("lucky-btn").addEventListener("click", markLucky);
el("r-verify").addEventListener("click", markVerified);
el("r-flag").addEventListener("click", () => { el("r-flag-memo").value = ""; el("r-flag-form").classList.remove("hidden"); });
el("r-flag-cancel").addEventListener("click", () => el("r-flag-form").classList.add("hidden"));
el("r-flag-save").addEventListener("click", saveFlag);
el("td-edit").addEventListener("click", () => {
  el("td-date").value = S.examDay || "";
  el("td-form").classList.toggle("hidden");
});
el("td-save").addEventListener("click", () => {
  const v = el("td-date").value;
  if (!v) return;
  S.examDay = v;
  save("examDay");
  el("td-form").classList.add("hidden");
  renderToday();
});
el("td-clear").addEventListener("click", () => {
  S.examDay = null;
  save("examDay");
  el("td-form").classList.add("hidden");
  renderToday();
});
el("a2hs-close").addEventListener("click", () => { Store.saveCommon("a2hsClosed", true); el("a2hs").classList.add("hidden"); });
// 確認の小窓（data-ask で開き、data-cancel で閉じる）
document.querySelectorAll("[data-ask]").forEach((b) => b.addEventListener("click", () => {
  el(b.dataset.ask).classList.remove("hidden");
  b.classList.add("hidden");
}));
document.querySelectorAll("[data-cancel]").forEach((b) => b.addEventListener("click", () => {
  const box = b.closest(".confirm");
  box.classList.add("hidden");
  document.querySelectorAll('[data-ask="' + box.id + '"]').forEach((x) => x.classList.remove("hidden"));
}));
el("stats-clear-yes").addEventListener("click", () => { S.stats = {}; save("stats"); showRecords(); });
el("rec-clear-yes").addEventListener("click", () => { S.records = {}; S.causes = {}; save("records"); save("causes"); showRecords(); });

// ---------- ほかのファイルに渡すもの ----------
let linker = null;
window.App = {
  cert: CERT, exam: EXAM, questions: QUESTIONS, cards: CARDS, S: S, save: save, show: show, goTop: goTop, el: el, make: make,
  renderRefs: renderRefs, dayLabelY: dayLabelY, fmtDate: fmtDate, reload: () => { loadAll(); renderRange(); goTop(); },
  currentCert: () => ({ cert: CERT, exam: EXAM, questions: QUESTIONS, cards: CARDS }),
  setLinker: (fn) => { linker = fn; },
  live: () => live,
  linkify: (text) => {
    if (linker) return linker(text);
    const f = document.createDocumentFragment();
    f.append(text);
    return f;
  }
};

// ---------- 過去問ファイルの取り込み ----------
function pastQuestions() { return QUESTIONS.filter((q) => q.past && !Logic.isFlagged(q, S.flags)); }
function initPack() {
  const msg = (t, ng) => { const m = el("pk-msg"); m.textContent = t; m.classList.toggle("ng", !!ng); m.classList.toggle("hidden", !t); };
  el("pk-now").textContent = PACK ? "取り込み済み：" + PACK.title + "（" + PACK.questions.length + "問）" : "まだ取り込んでいません";
  el("pk-del").classList.toggle("hidden", !PACK);
  el("pk-file").addEventListener("change", (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      const obj = Logic.safeParse(String(rd.result), null);
      const r = Logic.readPack(obj, certId, EXAM);
      e.target.value = "";
      if (r.errs.length) return msg("取り込めませんでした：" + r.errs.slice(0, 3).join("／") + (r.errs.length > 3 ? " ほか" + (r.errs.length - 3) + "件" : ""), true);
      Store.save(certId, "pack", obj);
      Store.saveCommon("packMsg", r.title + "（" + r.questions.length + "問）を取り込みました");
      location.reload();
    };
    rd.readAsText(f);
  });
  el("pk-del").addEventListener("click", () => {
    if (!confirm("取り込んだ過去問を消しますか？（解いた記録は残ります）")) return;
    Store.save(certId, "pack", null);
    location.reload();
  });
  const done = Store.loadCommon("packMsg", null);
  // 取り込んだ直後は、取り込みの画面を開いて結果を見せる
  if (done) { Store.saveCommon("packMsg", null); msg(done); setTimeout(() => el("go-backup").click(), 0); }
}

// ---------- 資格の切り替え（2つ以上あるときだけ出す） ----------
function initCertSwitch() {
  const sel = el("cert-select");
  CERTS.filter((c) => DATA[c.id]).forEach((c) => sel.appendChild(new Option(c.name, c.id)));
  sel.value = certId;
  el("cert-switch").classList.toggle("hidden", sel.options.length < 2);
  sel.addEventListener("change", () => {
    Store.saveCommon("lastCert", sel.value);
    location.reload();
  });
  // 資格ごとの呼び方を、画面の固定の文字にも反映する
  el("lbl-domain").textContent = LBL.domain;
  el("lbl-task").textContent = LBL.task;
  el("range-task").setAttribute("aria-label", LBL.task);
  el("lbl-stats").textContent = LBL.domain + "別の正答率";
  el("lbl-records").textContent = LBL.domain + "別の正答率と、間違えた原因";
  // 早見カードがない資格では、カードのボタンを出さない
  el("go-cards").classList.toggle("hidden", CARDS.length === 0);
  // 過去問：取り込んであるときだけボタンを出す。取り込みは組み合わせ問題のある資格（高圧ガス）だけ
  el("go-past").classList.toggle("hidden", !PACK);
  if (PACK) { el("past-count").textContent = PACK.questions.length; el("past-sub").textContent = PACK.title + "・本番の順番で出題"; }
  el("pk-box").classList.toggle("hidden", !DATA[certId].questions.some((q) => q.type === "combo"));
  initPack();
  // 組み合わせ問題がある資格だけ、記述ドリルを出す
  el("go-drill").classList.toggle("hidden", !QUESTIONS.some((q) => q.type === "combo"));
}

// ---------- はじめ ----------
initCertSwitch();
renderRange();
updateTop();
initA2hs();
if ("serviceWorker" in navigator && location.protocol === "https:") {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
