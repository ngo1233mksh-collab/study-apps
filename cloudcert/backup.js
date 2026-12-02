// 記録のバックアップ（保存・戻す）。ITパスポート版と同じ使い方。
// ファイルの中身：{ app: "cloudcert-study", v: 1, savedAt, certs: { "aws-clf": { records, stats, ... } }, common: { lastCert } }
// 資格ごとに分けて入れるので、あとで AZ-900 を足しても、同じファイルにまとめて保存できる。
(function () {
  const { el, S } = App;
  let pending = null;

  function collect() {
    // いま開いている資格はメモリの値、それ以外の資格は保存してある値を使う
    const certs = {};
    CERTS.forEach((c) => {
      const box = {};
      Store.NAMES.forEach((n) => { box[n] = c.id === App.cert.id ? S[n] : Store.load(c.id, n, null); });
      certs[c.id] = box;
    });
    return Logic.makeBackup(certs, { lastCert: App.cert.id }, new Date().toISOString());
  }
  function stamp(iso) {
    const d = new Date(iso), p = (n) => String(n).padStart(2, "0");
    return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + "-" + p(d.getHours()) + p(d.getMinutes());
  }
  function msg(id, text, ng) {
    const m = el(id);
    m.textContent = text;
    m.classList.toggle("ng", !!ng);
    m.classList.toggle("hidden", !text);
  }
  function markSaved(iso) {
    Store.saveCommon("backupAt", iso);
    el("bk-last").textContent = "前回の保存：" + App.fmtDate(iso);
  }
  const count = (o) => Object.keys(o && typeof o === "object" ? o : {}).length;
  function describe(b) {
    return Object.keys(b.certs).map((id) => {
      const c = b.certs[id] || {}, name = (CERTS.find((x) => x.id === id) || { short: id }).short;
      return name + "：間違えた問題 " + count(c.records) + "問・正答率の記録 " + count(c.stats) + "問分・原因の記録 " + count(c.causes) + "問・確認済み " +
        count(c.verified) + "件・要修正 " + count(c.flags) + "問・カードの記録 " + count(c.cardMarks) + "枚・勉強した日 " + count(c.daily) + "日";
    }).join("／");
  }

  function show() {
    const at = Store.loadCommon("backupAt", null);
    el("bk-last").textContent = at ? "前回の保存：" + App.fmtDate(at) : "まだ保存していません。";
    ["bk-msg", "bk-in-msg"].forEach((id) => msg(id, ""));
    el("bk-text").classList.add("hidden");
    el("bk-paste").classList.add("hidden");
    el("bk-confirm").classList.add("hidden");
    pending = null;
    App.show("backup-screen");
  }
  // アーティファクトの画面ではふつうのダウンロードが止められているので、claude.use("downloads") で保存する
  let downloadsNs;
  const getDownloads = () => {
    if (downloadsNs === undefined) {
      downloadsNs = window.claude && typeof window.claude.use === "function"
        ? window.claude.use("downloads").catch(() => null) : Promise.resolve(null);
    }
    return downloadsNs;
  };
  getDownloads();
  async function saveFile() {
    const b = collect();
    const filename = "cloudcert-backup-" + stamp(b.savedAt) + ".json";
    const dl = await getDownloads();
    if (dl) {
      try {
        await dl.save({ filename: filename, data: JSON.stringify(b) });
        markSaved(b.savedAt);
        msg("bk-msg", "ファイルに保存しました（" + filename + "）。");
      } catch (e) {
        const code = e && e.code;
        msg("bk-msg", code === "declined" ? "保存をやめました。" : code === "rate_limited" ? "少し待ってから、もう一度押してください。"
          : "この画面ではファイルに保存できませんでした。「文字でコピー」を使ってください。", code !== "declined");
      }
      return;
    }
    saveLink(b, filename);
  }
  function saveLink(b, filename) {
    const blob = new Blob([JSON.stringify(b)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    markSaved(b.savedAt);
    msg("bk-msg", "ファイルに保存しました（" + a.download + "）。");
  }
  function copyText() {
    const b = collect();
    const t = el("bk-text");
    t.value = JSON.stringify(b);
    t.classList.remove("hidden");
    t.select();
    const done = () => { markSaved(b.savedAt); msg("bk-msg", "コピーしました。メモアプリなどに貼り付けておいてください。"); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(t.value).then(done, () => msg("bk-msg", "自動でコピーできませんでした。下の文字を長押しして、全部コピーしてください。", true));
    } else {
      try { document.execCommand("copy"); done(); } catch (e) { msg("bk-msg", "下の文字を長押しして、全部コピーしてください。", true); }
    }
  }
  // 読み込んだ文字を確かめて、戻してよいか聞く。だめなら理由を出し、記録は変えない
  function check(text) {
    const s = String(text || "");
    const a = s.indexOf("{"), z = s.lastIndexOf("}");
    let obj = null;
    try { obj = JSON.parse(s.slice(a, z + 1)); } catch (e) {}
    const r = Logic.checkBackup(obj);
    if (!r.ok) {
      pending = null;
      el("bk-confirm").classList.add("hidden");
      msg("bk-in-msg", r.reason + "。このアプリで保存したファイル（または文字）を、そのまま選んでください。いまの記録は変わっていません。", true);
      return;
    }
    pending = r.data;
    msg("bk-in-msg", "");
    el("bk-confirm-text").textContent = App.fmtDate(pending.savedAt) + " に保存した記録です（" + describe(pending) + "）。今この中にある記録は、この内容に置きかわります。戻しますか？";
    el("bk-confirm").classList.remove("hidden");
  }
  function apply() {
    if (!pending) return;
    Object.keys(pending.certs).forEach((id) => {
      if (!CERTS.some((c) => c.id === id)) return; // 知らない資格は無視
      const box = pending.certs[id] || {};
      Store.NAMES.forEach((n) => Store.save(id, n, box[n] === undefined ? null : box[n]));
    });
    pending = null;
    el("bk-confirm").classList.add("hidden");
    App.reload();
    App.show("backup-screen");
    msg("bk-in-msg", "記録を戻しました。");
  }

  el("go-backup").addEventListener("click", show);
  el("bk-save").addEventListener("click", saveFile);
  el("bk-copy").addEventListener("click", copyText);
  el("bk-file").addEventListener("change", (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    const rd = new FileReader();
    rd.onload = () => check(rd.result);
    rd.readAsText(f);
    e.target.value = "";
  });
  el("bk-paste-open").addEventListener("click", () => el("bk-paste").classList.toggle("hidden"));
  el("bk-paste-go").addEventListener("click", () => check(el("bk-in").value));
  el("bk-yes").addEventListener("click", apply);
  el("bk-no").addEventListener("click", () => { pending = null; el("bk-confirm").classList.add("hidden"); });
})();
