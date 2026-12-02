// 電波がなくても開けるようにする仕組み（サービスワーカー）
// ファイルを更新して公開するときは、VERSION の数字を1つ上げる。
// 消すのは、このアプリの古いキャッシュ（cloudcert- で始まるもの）だけ。ITパスポート版のキャッシュには触らない。
const VERSION = "cloudcert-v3";
const FILES = [
  "./", "index.html", "style.css", "app.css", "app.js", "cardsui.js", "backup.js", "logic.js", "store.js",
  "data/certs.js", "data/aws-clf/exam.js", "data/aws-clf/questions.js", "data/aws-clf/cards.js",
  "data/khk-hanbai1/exam.js", "data/khk-hanbai1/questions.js", "data/khk-hanbai1/cards.js",
  "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png", "icons/favicon-32.png"
];
self.addEventListener("install", (e) => {
  // cache: "reload"：ブラウザの HTTP キャッシュに残った古いファイルではなく、必ずネットから取り直す
  // （取り直せなかったときは、インストールをやめて、次に開いたときにやり直す）
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("cloudcert-") && k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
// キャッシュにあればそれを使い、なければネットから取って、キャッシュに入れる
// （ほかのアプリにキャッシュを消されても、次にネットにつながったときに作り直される）
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    // 同じドメインにほかのアプリ（ITパスポート版など）のキャッシュがあっても、自分のキャッシュだけを見る
    caches.open(VERSION).then((c) => c.match(e.request)).then((hit) => hit || fetch(e.request).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); }
      return res;
    }))
  );
});
