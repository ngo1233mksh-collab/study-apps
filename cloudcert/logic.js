// 計算の部品（画面を触らない）。ブラウザでは window.Logic、Node では require("./logic.js")。
const Logic = (function () {
  const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);
  const httpsOk = (r) => r && typeof r.url === "string" && /^https:\/\//.test(r.url) && r.title;

  // ---------- データの検査 ----------
  function validateQuestions(list, exam) {
    const errs = [], seen = {};
    const tasks = {};
    (exam.domains || []).forEach((d) => (d.tasks || []).forEach((t) => { tasks[t.id] = d.n; }));
    (list || []).forEach((q, i) => {
      const id = q && q.id ? q.id : "#" + i;
      const bad = (m) => errs.push(id + ": " + m);
      if (seen[id]) return bad("id が重複しています");
      seen[id] = 1;
      if (!(q.task in tasks)) return bad("task " + q.task + " が試験ガイドにありません");
      if (tasks[q.task] !== q.domain) return bad("domain と task が合っていません");
      if (!q.question || !q.explanation) return bad("問題文か解説がありません");
      if (!Array.isArray(q.refs) || !q.refs.length || !q.refs.every(httpsOk)) return bad("根拠（refs）が正しくありません");
      if (!Array.isArray(q.choices) || !Array.isArray(q.answer)) return bad("choices / answer がありません");
      if (new Set(q.answer).size !== q.answer.length) return bad("answer が重複しています");
      if (!q.answer.every((a) => Number.isInteger(a) && a >= 0 && a < q.choices.length)) return bad("answer が選択肢の範囲外です");
      if (q.type === "single") {
        if (q.choices.length !== 4 || q.answer.length !== 1) return bad("択一は4択・正解1つにします");
      } else if (q.type === "multi") {
        if (q.choices.length < 5 || q.answer.length < 2) return bad("複数選択は5択以上・正解2つ以上にします");
      } else return bad("type は single か multi です");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(q.checked || "")) return bad("checked（確かめた日）がありません");
      if (!Number.isInteger(q.rev) || q.rev < 1) return bad("rev がありません");
      if (q.status !== "unverified" && q.status !== "verified") return bad("status が正しくありません");
    });
    return errs;
  }

  function validateCards(list) {
    const errs = [], ids = {}, seen = {};
    (list || []).forEach((c) => { if (c && c.id) ids[c.id] = 1; });
    (list || []).forEach((c, i) => {
      const id = c && c.id ? c.id : "#" + i;
      const bad = (m) => errs.push("カード " + id + ": " + m);
      if (seen[id]) return bad("id が重複しています");
      seen[id] = 1;
      if (!c.name || !c.group || !c.oneLine) return bad("name / group / oneLine がありません");
      if (!Array.isArray(c.useFor) || !c.useFor.length) return bad("useFor がありません");
      if (!Array.isArray(c.refs) || !c.refs.length || !c.refs.every(httpsOk)) return bad("根拠（refs）が正しくありません");
      if (!Array.isArray(c.notThis) || !c.notThis.every((n) => n && ids[n.id] && n.id !== c.id && n.diff)) return bad("notThis の相手が見つかりません");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(c.checked || "")) return bad("checked がありません");
      if (c.status !== "unverified" && c.status !== "verified") return bad("status が正しくありません");
    });
    return errs;
  }


  // ---------- 採点・選択 ----------
  function isCorrect(answer, picked) {
    if (!Array.isArray(picked) || picked.length !== answer.length) return false;
    const set = new Set(picked);
    return set.size === answer.length && answer.every((a) => set.has(a));
  }
  function togglePick(picked, i) {
    return picked.indexOf(i) >= 0 ? picked.filter((x) => x !== i) : picked.concat([i]);
  }
  function shuffledOrder(n, rand) {
    rand = rand || Math.random;
    const a = [];
    for (let i = 0; i < n; i++) a.push(i);
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  const choiceLabel = (i) => String.fromCharCode(65 + i);

  // ---------- 日付（その日の0時で区切る。"2026-12-02"） ----------
  function dayStr(d) {
    const p = (n) => String(n).padStart(2, "0");
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
  }
  function addDays(day, n) {
    const a = day.split("-").map(Number);
    const d = new Date(a[0], a[1] - 1, a[2]);
    d.setDate(d.getDate() + n);
    return dayStr(d);
  }

  // ---------- 復習（ITパス版と同じ間隔） ----------
  const REVIEW_GAP = [1, 3, 7];
  const GRADUATE = 3;
  function applyAnswer(rec, ok, isReview, today, nowIso) {
    if (!ok) {
      const r = Object.assign({ wrong: 0, streak: 0, lucky: 0 }, rec);
      r.wrong += 1; r.streak = 0; r.last = nowIso; r.due = addDays(today, REVIEW_GAP[0]);
      return { rec: r, graduated: false };
    }
    if (!rec) return { rec: null, graduated: false };
    if (!isReview) return { rec: rec, graduated: false };
    const r = Object.assign({}, rec);
    r.streak = (r.streak || 0) + 1; r.last = nowIso;
    if (r.streak >= GRADUATE) return { rec: null, graduated: true };
    r.due = addDays(today, REVIEW_GAP[r.streak]);
    return { rec: r, graduated: false };
  }
  function markLucky(rec, today, nowIso) {
    const r = Object.assign({ wrong: 0, streak: 0, lucky: 0 }, rec);
    r.lucky = (r.lucky || 0) + 1; r.streak = 0; r.last = nowIso; r.due = addDays(today, REVIEW_GAP[0]);
    return r;
  }

  // ---------- ミス原因 ----------
  const CAUSES = [
    { key: "knowledge", label: "知識不足" },
    { key: "confusion", label: "用語の混同" },
    { key: "misread", label: "読み違い" },
    { key: "timeout", label: "時間切れ" }
  ];
  function setCause(causes, id, key, prevKey) {
    const out = Object.assign({}, causes);
    const c = { last: key, n: Object.assign({}, (causes[id] || {}).n) };
    if (prevKey && c.n[prevKey] > 0) c.n[prevKey] -= 1;
    c.n[key] = (c.n[key] || 0) + 1;
    out[id] = c;
    return out;
  }
  function causeTable(questions, misses, causes) {
    const t = {};
    [1, 2, 3, 4].forEach((d) => { t[d] = { knowledge: 0, confusion: 0, misread: 0, timeout: 0, none: 0 }; });
    questions.forEach((q) => {
      const m = misses[q.id] || 0;
      if (!t[q.domain]) t[q.domain] = { knowledge: 0, confusion: 0, misread: 0, timeout: 0, none: 0 };
      const n = (causes[q.id] || {}).n || {};
      let sum = 0;
      CAUSES.forEach((c) => { const v = n[c.key] || 0; t[q.domain][c.key] += v; sum += v; });
      t[q.domain].none += Math.max(0, m - sum);
    });
    return t;
  }
  function domainStats(questions, stats) {
    const out = [1, 2, 3, 4].map((d) => ({ domain: d, n: 0, c: 0, rate: null }));
    questions.forEach((q) => {
      const s = stats[q.id], o = out[q.domain - 1];
      if (s && o) { o.n += s.n; o.c += s.c; }
    });
    out.forEach((o) => { o.rate = o.n ? o.c / o.n : null; });
    return out;
  }

  // ---------- 確認済み ----------
  const verifiedKey = (q) => q.id + "@" + (q.rev || 1);
  const isVerified = (q, verified) => q.status === "verified" || !!(verified && verified[verifiedKey(q)]);

  // ---------- 文中のサービス名を探す（解説の下線用） ----------
  // 長い名前を優先し、重ならないように選ぶ。英数字の語は、前後が英数字なら一致させない（XS3 の S3 など）。
  function findCardTerms(text, cards) {
    const words = [];
    cards.forEach((c) => [c.name].concat(c.alias || []).forEach((w) => { if (w) words.push({ w: w, card: c }); }));
    words.sort((a, b) => b.w.length - a.w.length);
    const isAl = (ch) => !!ch && /[A-Za-z0-9]/.test(ch);
    const taken = [], out = [];
    words.forEach((x) => {
      let from = 0, i;
      while ((i = text.indexOf(x.w, from)) >= 0) {
        const end = i + x.w.length;
        from = i + 1;
        if (isAl(x.w[0]) && isAl(text[i - 1])) continue;
        if (isAl(x.w[x.w.length - 1]) && isAl(text[end])) continue;
        if (taken.some((t) => i < t.end && end > t.start)) continue;
        taken.push({ start: i, end: end });
        out.push({ start: i, end: end, card: x.card });
      }
    });
    return out.sort((a, b) => a.start - b.start);
  }

  // ---------- 保存・バックアップ ----------
  function safeParse(text, fallback) {
    let v;
    try { v = JSON.parse(text); } catch (e) { return fallback; }
    if (v == null) return fallback;
    if (fallback !== null && fallback !== undefined) {
      if (Array.isArray(fallback) !== Array.isArray(v) || typeof fallback !== typeof v) return fallback;
    }
    return v;
  }
  const BACKUP_APP = "cloudcert-study";
  function makeBackup(all, common, nowIso) {
    return { app: BACKUP_APP, v: 1, savedAt: nowIso, certs: all, common: common };
  }
  function checkBackup(obj) {
    if (!isObj(obj) || obj.app !== BACKUP_APP) return { ok: false, reason: "このアプリのバックアップではないようです" };
    if (!isObj(obj.certs)) return { ok: false, reason: "バックアップの中身が読めませんでした" };
    // 途中で切れたファイルなどで、資格の中身が空・壊れているものは断る（戻すと記録が消えてしまうため）
    const ids = Object.keys(obj.certs);
    if (!ids.length || !ids.every((id) => isObj(obj.certs[id]))) return { ok: false, reason: "バックアップの中身が読めませんでした" };
    return { ok: true, data: obj };
  }

  // ---------- 読み込んだ記録の形をそろえる（壊れた項目は捨てる） ----------
  const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  const ENTRY_OK = {
    records: isObj, stats: (v) => isObj(v) && typeof v.n === "number" && typeof v.c === "number",
    causes: isObj, verified: (v) => v === 1 || v === true, flags: isObj, qstars: (v) => v === 1 || v === true,
    cardMarks: isObj, daily: (v, k) => DATE_RE.test(k) && typeof v === "number" && v >= 0
  };
  function sanitize(name, value) {
    if (name === "examDay") return typeof value === "string" && DATE_RE.test(value) ? value : null;
    if (name === "range") return isObj(value) ? value : {};
    const ok = ENTRY_OK[name];
    const src = isObj(value) ? value : {};
    if (!ok) return src;
    const out = {};
    Object.keys(src).forEach((k) => {
      if (!ok(src[k], k)) return;
      out[k] = name === "causes" ? Object.assign({}, src[k], { n: isObj(src[k].n) ? src[k].n : {} }) : src[k];
    });
    return out;
  }

  // ---------- 要修正 ----------
  // 印を付けたときの rev と今の rev が同じあいだだけ「要修正」（直して rev が上がったら、自動でまた出題される）
  function isFlagged(q, flags) {
    const f = flags && flags[q.id];
    if (!isObj(f)) return false;
    return f.rev === undefined || f.rev === (q.rev || 1);
  }

  return { validateQuestions, validateCards, isCorrect, togglePick, shuffledOrder, choiceLabel, dayStr, addDays,
    REVIEW_GAP, GRADUATE, applyAnswer, markLucky, CAUSES, setCause, causeTable, domainStats,
    verifiedKey, isVerified, findCardTerms, safeParse, BACKUP_APP, makeBackup, checkBackup, sanitize, isFlagged };
})();
if (typeof module !== "undefined") module.exports = Logic; else window.Logic = Logic;
