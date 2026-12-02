// 記録の保存（ブラウザの localStorage）。名前はすべて cloudcert- で始め、ITパス版（itpass-）と混ざらないようにする。
// 保存できない環境（プライベートブラウズなど）では、記録はページを開いている間だけになる。
const Store = (function () {
  const L = typeof Logic !== "undefined" ? Logic : require("./logic.js");
  const key = (certId, name) => "cloudcert-" + certId + "-" + name + "-v1";
  const commonKey = (name) => "cloudcert-" + name + "-v1";
  function get(k, fallback) {
    try { return L.safeParse(localStorage.getItem(k), fallback); } catch (e) { return fallback; }
  }
  function put(k, v) {
    try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) {}
  }
  return {
    key,
    load: (certId, name, fallback) => get(key(certId, name), fallback),
    save: (certId, name, v) => put(key(certId, name), v),
    loadCommon: (name, fallback) => get(commonKey(name), fallback),
    saveCommon: (name, v) => put(commonKey(name), v),
    // 資格ごとに保存しているものの名前（バックアップで使う）
    NAMES: ["records", "stats", "causes", "verified", "flags", "qstars", "cardMarks", "drill", "range", "daily", "examDay"]
  };
})();
if (typeof module !== "undefined") module.exports = Store; else window.Store = Store;
