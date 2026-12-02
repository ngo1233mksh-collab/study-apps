// 計算の部品（画面を触らない）。ブラウザでは window.Logic、Node では require("./logic.js")。
const Logic = (function () {
  const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);
  const httpsOk = (r) => r && typeof r.url === "string" && /^https:\/\//.test(r.url) && r.title;

  // ---------- 組み合わせ問題（イ・ロ・ハ・ニ） ----------
  const KANA = ["イ", "ロ", "ハ", "ニ"];
  const sameSet = (a, b) => a.length === b.length && a.every((x) => b.indexOf(x) >= 0);
  const correctMarks = (q) => q.statements.map((s, i) => (s.ok ? KANA[i] : null)).filter(Boolean);
  // 正しい記述の集まりと同じ組み合わせの番号（なければ -1）
  const comboAnswer = (q) => q.combos.findIndex((c) => sameSet(c, correctMarks(q)));
  const comboLabel = (c) => c.join("、");

  // ---------- 計算問題（数値を変えて毎回作る） ----------
  // 前提：標準状態 0℃・0.1013MPa、1mol = 22.4L（1kmol = 22.4m3）、R = 8.31 J/(mol·K)、絶対温度 = ℃ + 273
  const GAS = { "水素": 2, "メタン": 16, "アンモニア": 17, "窒素": 28, "酸素": 32, "アルゴン": 40, "二酸化炭素": 44, "プロパン": 44, "ブタン": 58 };
  const pick = (rand, list) => list[Math.floor(rand() * list.length)];
  const between = (rand, lo, hi, step) => {
    const n = Math.round((hi - lo) / step);
    return Number((lo + Math.floor(rand() * (n + 1)) * step).toFixed(3));
  };
  // 答えの丸め：100未満は有効数字2けた、100以上は整数
  const fmt = (x) => (Math.abs(x) >= 100 ? String(Math.round(x)) : String(Number(x.toPrecision(2))));
  // 正解と、よくある間違い（係数違い）から、重ならない5つの選択肢を作り、小さい順に並べる
  function choicesFor(correct, wrongs, unit) {
    const right = fmt(correct);
    const set = [right];
    wrongs.concat([0.5, 2, 0.8, 1.25, 0.1, 10, 1.5, 0.67, 3, 0.33].map((f) => correct * f)).forEach((w) => {
      if (set.length < 5 && isFinite(w) && w > 0 && set.indexOf(fmt(w)) < 0) set.push(fmt(w));
    });
    const sorted = set.slice().sort((a, b) => Number(a) - Number(b));
    return { choices: sorted.map((c) => c + unit), answer: sorted.indexOf(right) };
  }
  const CALC = {
    stdVolumeToMass: {
      title: "標準状態の体積から質量",
      solve: (p) => fmt((p.vol / 22.4) * GAS[p.gas]),
      make(rand) {
        const p = { gas: pick(rand, ["アンモニア", "窒素", "酸素", "二酸化炭素", "メタン", "プロパン"]), vol: between(rand, 1, 12, 0.1) };
        const M = GAS[p.gas], ans = (p.vol / 22.4) * M;
        return Object.assign({ params: p, unit: " kg",
          question: "標準状態で " + p.vol + " m³ の体積を占める気体の" + p.gas + "の質量はおよそいくらか。理想気体として計算せよ。",
          explanation: p.gas + "の分子量は " + M + "。標準状態で 1 kmol は 22.4 m³ なので、物質量は " + p.vol + " ÷ 22.4 ≒ " + fmt(p.vol / 22.4) +
            " kmol。質量は 物質量 × 分子量 = " + fmt(p.vol / 22.4) + " × " + M + " ≒ " + fmt(ans) + " kg。" }, choicesFor(ans, [p.vol * 22.4 / M, p.vol * M / 22.4 / 10], " kg"));
      }
    },
    massToStdVolume: {
      title: "質量から標準状態の体積",
      solve: (p) => fmt((p.mass / GAS[p.gas]) * 22.4),
      make(rand) {
        const p = { gas: pick(rand, ["窒素", "酸素", "二酸化炭素", "プロパン", "アルゴン"]), mass: between(rand, 2, 30, 0.5) };
        const M = GAS[p.gas], ans = (p.mass / M) * 22.4;
        return Object.assign({ params: p, unit: " m³",
          question: "質量 " + p.mass + " kg の" + p.gas + "は、標準状態でおよそ何 m³ の体積を占めるか。理想気体として計算せよ。",
          explanation: p.gas + "の分子量は " + M + "。物質量は " + p.mass + " ÷ " + M + " ≒ " + fmt(p.mass / M) + " kmol。標準状態で 1 kmol は 22.4 m³ なので、" +
            fmt(p.mass / M) + " × 22.4 ≒ " + fmt(ans) + " m³。" }, choicesFor(ans, [p.mass * M / 22.4], " m³"));
      }
    },
    cylinderPressure: {
      title: "容器に充塡した気体の圧力",
      solve: (p) => fmt(((p.mass * 1000) / GAS[p.gas]) * 8.31 * (p.temp + 273) / (p.vol / 1000) / 1e6),
      make(rand) {
        const p = { gas: pick(rand, ["窒素", "酸素", "アルゴン", "水素"]), vol: pick(rand, [10, 40, 47]), temp: pick(rand, [15, 20, 25, 35]) };
        p.mass = p.gas === "水素" ? between(rand, 0.3, 0.7, 0.1) : between(rand, 2, 8, 0.1);
        const n = (p.mass * 1000) / GAS[p.gas], ans = n * 8.31 * (p.temp + 273) / (p.vol / 1000) / 1e6;
        return Object.assign({ params: p, unit: " MPa",
          question: "内容積 " + p.vol + " L の容器に質量 " + p.mass + " kg の" + p.gas + "を充塡すると、その圧力は温度 " + p.temp + " ℃でおよそ何 MPa（絶対圧力）になるか。理想気体として計算せよ。",
          explanation: "物質量 n = " + p.mass * 1000 + " g ÷ " + GAS[p.gas] + " ≒ " + fmt(n) + " mol。理想気体の状態方程式 P = nRT ÷ V に、R = 8.31、T = " + p.temp + " + 273 = " +
            (p.temp + 273) + " K、V = " + p.vol + " L = " + p.vol / 1000 + " m³ を入れると、P ≒ " + fmt(ans * 1e6) + " Pa = " + fmt(ans) + " MPa。" },
          choicesFor(ans, [ans / 10, ans * 10], " MPa"));
      }
    },
    cylinderStdVolume: {
      title: "容器の気体の標準状態の体積",
      solve: (p) => fmt((p.vol / 1000) * ((p.gauge + 0.1013) / 0.1013) * (273 / (273 + p.temp))),
      make(rand) {
        const p = { vol: pick(rand, [10, 40, 47]), temp: pick(rand, [15, 20, 25, 35]), gauge: between(rand, 5, 14.7, 0.1) };
        const abs = p.gauge + 0.1013, ans = (p.vol / 1000) * (abs / 0.1013) * (273 / (273 + p.temp));
        const noAbs = (p.vol / 1000) * (p.gauge / 0.1013) * (273 / (273 + p.temp));
        const noTemp = (p.vol / 1000) * (abs / 0.1013);
        return Object.assign({ params: p, unit: " m³",
          question: "温度 " + p.temp + " ℃、圧力 " + p.gauge + " MPa（ゲージ圧力）の酸素の体積が " + p.vol + " L であった。この酸素の標準状態での体積はおよそいくらか。理想気体として計算せよ。",
          explanation: "まず絶対圧力にする：" + p.gauge + " + 0.1013 = " + fmt(abs) + " MPa。ボイル・シャルルの法則で、V₀ = V × (P ÷ P₀) × (T₀ ÷ T) = " + p.vol / 1000 + " m³ × (" + fmt(abs) +
            " ÷ 0.1013) × (273 ÷ " + (273 + p.temp) + ") ≒ " + fmt(ans) + " m³。ゲージ圧力のまま計算したり、温度の補正を忘れたりしないように注意。" },
          choicesFor(ans, [noAbs, noTemp], " m³"));
      }
    },
    avgMolWeight: {
      title: "混合気体の平均分子量",
      solve: (p) => fmt((GAS[p.a] * p.va + GAS[p.b] * p.vb) / (p.va + p.vb)),
      make(rand) {
        const names = ["水素", "窒素", "酸素", "二酸化炭素", "メタン", "アルゴン"];
        const a = pick(rand, names);
        let b = pick(rand, names);
        if (b === a) b = names[(names.indexOf(a) + 1) % names.length];
        const p = { a: a, va: between(rand, 1, 9, 1), b: b, vb: between(rand, 1, 9, 1) };
        const ans = (GAS[a] * p.va + GAS[b] * p.vb) / (p.va + p.vb);
        return Object.assign({ params: p, unit: "",
          question: "標準状態において、体積 " + p.va + ".0 m³ の" + a + "と体積 " + p.vb + ".0 m³ の" + b + "を混合すると、この混合気体の平均分子量はおよそいくらか。理想気体として計算せよ。",
          explanation: "同じ温度・圧力では、体積の割合 = 物質量の割合。平均分子量 = (" + GAS[a] + " × " + p.va + " + " + GAS[b] + " × " + p.vb + ") ÷ (" + p.va + " + " + p.vb + ") ≒ " + fmt(ans) + "。" },
          choicesFor(ans, [(GAS[a] + GAS[b]) / 2], ""));
      }
    },
    molWeightFromVolume: {
      title: "質量と標準状態の体積から分子量",
      solve: (p) => fmt(p.mass / (p.vol / 22.4)),
      make(rand) {
        const gas = pick(rand, ["窒素", "酸素", "二酸化炭素", "プロパン", "ブタン", "アンモニア"]);
        const mass = between(rand, 5, 30, 1);
        const vol = Number(((mass / GAS[gas]) * 22.4).toFixed(1));
        const p = { mass: mass, vol: vol };
        const ans = mass / (vol / 22.4);
        return Object.assign({ params: p, unit: "",
          question: "ある液化ガス " + mass + " kg をすべて気化させたとき、標準状態において体積が " + vol + " m³ であった。この液化ガスの分子量はおよそいくらか。気体は理想気体として計算せよ。",
          explanation: "標準状態で 1 kmol は 22.4 m³ なので、物質量は " + vol + " ÷ 22.4 ≒ " + fmt(vol / 22.4) + " kmol。分子量 = 質量 ÷ 物質量 = " + mass + " ÷ " + fmt(vol / 22.4) + " ≒ " + fmt(ans) + "。" },
          choicesFor(ans, [vol / mass * 22.4], ""));
      }
    }
  };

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
      if (q.type === "combo") {
        // 組み合わせ問題：記述3〜4個（理由つき）、組み合わせ5つ、正しい記述の集まりと一致するものがちょうど1つ
        if (!Array.isArray(q.statements) || q.statements.length < 3 || q.statements.length > 4) return bad("記述は3〜4個にします");
        if (!q.statements.every((s) => s && s.text && typeof s.ok === "boolean" && s.why)) return bad("記述に text / ok / why がありません");
        if (!Array.isArray(q.combos) || q.combos.length !== 5) return bad("組み合わせは5つにします");
        const marks = KANA.slice(0, q.statements.length);
        if (!q.combos.every((c) => Array.isArray(c) && c.length && c.every((m) => marks.indexOf(m) >= 0))) return bad("組み合わせに使えない記号があります");
        if (q.combos.filter((c) => sameSet(c, correctMarks(q))).length !== 1) return bad("正しい組み合わせがちょうど1つになっていません");
      } else if (q.type === "calc") {
        if (!CALC[q.gen]) return bad("計算の作り方（gen）がありません");
      } else if (q.type === "pick") {
        // 番号選択（過去問の数値問題など）：5つから1つ。並べ替えない
        if (!Array.isArray(q.choices) || q.choices.length !== 5 || !Array.isArray(q.answer) || q.answer.length !== 1 ||
          !Number.isInteger(q.answer[0]) || q.answer[0] < 0 || q.answer[0] > 4) return bad("番号選択は5つから1つにします");
      } else {
      if (!Array.isArray(q.choices) || !Array.isArray(q.answer)) return bad("choices / answer がありません");
      if (new Set(q.answer).size !== q.answer.length) return bad("answer が重複しています");
      if (!q.answer.every((a) => Number.isInteger(a) && a >= 0 && a < q.choices.length)) return bad("answer が選択肢の範囲外です");
      }
      if (q.type === "combo" || q.type === "calc" || q.type === "pick") {
        // 上で確かめた
      } else if (q.type === "single") {
        if (q.choices.length !== 4 || q.answer.length !== 1) return bad("択一は4択・正解1つにします");
      } else if (q.type === "multi") {
        if (q.choices.length < 5 || q.answer.length < 2) return bad("複数選択は5択以上・正解2つ以上にします");
      } else return bad("type は single か multi です");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(q.checked || "")) return bad("checked（確かめた日）がありません");
      if (!Number.isInteger(q.rev) || q.rev < 1) return bad("rev がありません");
      if (q.status !== "unverified" && q.status !== "verified" && q.status !== "past") return bad("status が正しくありません");
    });
    return errs;
  }

  // ---------- 過去問ファイル（自分の端末にだけ取り込む。公開サイトには置かない） ----------
  // { app: "cloudcert-pack", v: 1, cert, title, questions: [{ id: "P-...", domain, task, type: "combo"|"pick", source,
  //   question, statements: [{ text, why? }], combos, choices, answer: 本番の番号(1〜5), explanation? }] }
  // 記述の正誤は、正解の組み合わせに入っているかどうかで決める。
  const PACK_APP = "cloudcert-pack";
  const PACK_REF = { title: "高圧ガス保安協会 試験問題・解答", url: "https://shiken.khk.or.jp/shiken.html" };
  const NO_WHY = "過去問のため、記述ごとの解説はありません（正誤は、正解の組み合わせから判定しています）。";
  function readPack(obj, certId, exam) {
    if (!obj || obj.app !== PACK_APP || obj.v !== 1 || !Array.isArray(obj.questions)) return { errs: ["過去問ファイルではありません"], questions: [] };
    if (obj.cert !== certId) return { errs: ["ほかの資格の過去問ファイルです"], questions: [] };
    const out = [], errs = [];
    obj.questions.forEach((raw, i) => {
      const id = raw && typeof raw.id === "string" ? raw.id : "#" + i;
      if (!/^P-/.test(id)) return errs.push(id + ": id は P- で始めます");
      const n = raw.answer;
      if (!Number.isInteger(n) || n < 1 || n > 5) return errs.push(id + ": answer は1〜5です");
      const q = { id: id, cert: certId, domain: raw.domain, task: raw.task, type: raw.type, source: String(raw.source || ""),
        question: String(raw.question || ""), explanation: String(raw.explanation || "解説は、テキストや解答速報で確認してください。"),
        refs: [PACK_REF], checked: "2000-01-01", rev: 1, status: "past", past: true };
      if (raw.type === "combo") {
        const right = Array.isArray(raw.combos) && Array.isArray(raw.combos[n - 1]) ? raw.combos[n - 1] : [];
        q.statements = (Array.isArray(raw.statements) ? raw.statements : []).map((s, k) => ({
          text: String((s && s.text) || ""), ok: right.indexOf(KANA[k]) >= 0, why: String((s && s.why) || NO_WHY) }));
        q.combos = raw.combos;
      } else if (raw.type === "pick") {
        q.choices = Array.isArray(raw.choices) ? raw.choices.map(String) : [];
        q.answer = [n - 1];
      }
      const e = validateQuestions([q], exam);
      if (e.length) return errs.push.apply(errs, e);
      out.push(q);
    });
    return { errs: errs, questions: out, title: String(obj.title || "過去問") };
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
  const isVerified = (q, verified) => q.status === "verified" || q.status === "past" || !!(verified && verified[verifiedKey(q)]);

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
    drill: (v) => isObj(v) && typeof v.n === "number" && typeof v.c === "number",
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

  return { KANA, comboAnswer, comboLabel, CALC, validateQuestions, validateCards, isCorrect, togglePick, shuffledOrder, choiceLabel, dayStr, addDays,
    REVIEW_GAP, GRADUATE, applyAnswer, markLucky, CAUSES, setCause, causeTable, domainStats,
    verifiedKey, isVerified, findCardTerms, safeParse, BACKUP_APP, makeBackup, checkBackup, sanitize, isFlagged, readPack };
})();
if (typeof module !== "undefined") module.exports = Logic; else window.Logic = Logic;
