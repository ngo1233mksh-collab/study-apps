// 電波がなくても開けるようにする仕組み（サービスワーカー）
// アプリのファイルを、スマホの中にしまっておく。
// ファイルを更新したら、下の VERSION の数字を1つ上げる（新しいファイルを取りに行くため）
const VERSION = "itpass-v5";
const FILES = [
  "./",
  "index.html",
  "app.js",
  "questions.js",
  "topics.js",
  "questions_r06_more.js",
  "questions_r05.js",
  "questions_r04.js",
  "questions_r03.js",
  "questions_r02.js",
  "glossary.js",
  "manifest.webmanifest",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/apple-touch-icon.png",
  "img/r06-008.png", "img/r06-024.png", "img/r06-041.png", "img/r06-053.png",
  "img/r06-057.png", "img/r06-060.png", "img/r06-062.png", "img/r06-065.png",
  "img/r06-067.png", "img/r06-081.png", "img/r06-085.png", "img/r06-093.png",
  "img/r05-033.png", "img/r05-041.png", "img/r05-059.png", "img/r05-060.png",
  "img/r05-064.png", "img/r05-076.png", "img/r05-086.png",
  "img/r04-011.png", "img/r04-015.png", "img/r04-032.png", "img/r04-043.png",
  "img/r04-078.png", "img/r04-079.png", "img/r04-096.png", "img/r04-097.png",
  "img/r03-050.png", "img/r03-074.png", "img/r03-095.png", "img/r02-011.png"
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

// 古い版のしまったファイルを捨てる
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      // 同じ場所に置いたほかのアプリ（クラウド資格版など）のキャッシュは消さない
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("itpass-") && k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// 開くとき：まずネットから新しいものを取り、取れなければしまってあるものを使う。
// （文字のフォントだけは、しまってあるものを先に使う）
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const isFont = url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com";
  if (isFont) {
    e.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(VERSION).then((c) => c.put(req, copy));
        return res;
      }))
    );
    return;
  }
  if (url.origin !== location.origin) return;
  e.respondWith(
    fetch(req).then((res) => {
      if (res.ok) {
        const copy = res.clone();
        caches.open(VERSION).then((c) => c.put(req, copy));
      }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match("index.html")))
  );
});
