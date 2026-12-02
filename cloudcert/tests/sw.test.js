// サービスワーカー：自分のキャッシュだけを読み、更新時はネットから取り直す
const test = require("node:test"); const assert = require("node:assert/strict");
const fs = require("node:fs"); const path = require("node:path"); const vm = require("node:vm");
function load() {
  const handlers = {}, opened = [], matchedGlobal = [], added = [];
  const cache = (name) => ({ match: async () => "hit:" + name, put: async () => {}, addAll: async (l) => { added.push(...l); } });
  const ctx = {
    self: { addEventListener: (t, f) => { handlers[t] = f; }, skipWaiting: () => {}, clients: { claim: () => {} } },
    caches: { open: async (n) => { opened.push(n); return cache(n); }, match: async () => { matchedGlobal.push(1); return "hit:any"; }, keys: async () => [], delete: async () => {} },
    location: { origin: "https://x" }, URL, Request: function (u, o) { this.url = u; this.cache = o && o.cache; }, fetch: async () => ({ ok: true, clone() { return this; } }), Promise
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "sw.js"), "utf8"), ctx);
  return { handlers, opened, matchedGlobal, added };
}
test("fetch は自分のキャッシュ（cloudcert-）からだけ読む", async () => {
  const s = load();
  let resp;
  s.handlers.fetch({ request: { method: "GET", url: "https://x/index.html" }, respondWith: (p) => { resp = p; } });
  assert.match(await resp, /^hit:cloudcert-v\d+$/);
  assert.equal(s.matchedGlobal.length, 0);
});
test("install はブラウザのキャッシュを使わず、ネットから取り直す", async () => {
  const s = load();
  let w;
  s.handlers.install({ waitUntil: (p) => { w = p; } });
  await w;
  assert.ok(s.added.length > 0 && s.added.every((r) => r.cache === "reload"));
});
