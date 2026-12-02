// 画面の動作確認：node scripts/shot.js <出力フォルダ> [確認の名前...]
// 自分で小さなサーバーを立て、390px（スマホ）と 1280px（PC）で操作してスクリーンショットを撮る。
// 失敗した確認があれば、終了コード 1 で終わる。
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..");
const OUT = process.argv[2] || "shots";
const ONLY = process.argv.slice(3);
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".webmanifest": "application/manifest+json", ".json": "application/json" };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split("?")[0]);
  if (p.endsWith("/")) p += "index.html";
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" });
  fs.createReadStream(f).pipe(res);
});
const results = [];
const check = (name, ok, info) => { results.push({ name, ok: !!ok }); console.log((ok ? "OK  " : "NG  ") + name + (info ? "  (" + info + ")" : "")); };

const CHECKS = require("./checks.js");

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  await new Promise((r) => server.listen(8765, r));
  const browser = await chromium.launch();
  for (const width of [390, 1280]) {
    const ctx = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 900 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const base = "http://localhost:8765/index.html";
    const shot = async (name) => page.screenshot({ path: path.join(OUT, width + "-" + name + ".png"), fullPage: true });
    const noOverflow = async (label) => {
      const w = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
      check(width + "px " + label + " 横にはみ出さない", w[0] <= w[1], w.join(" <= "));
    };
    for (const c of CHECKS) {
      if (ONLY.length && ONLY.indexOf(c.name) < 0) continue;
      await page.goto(base);
      await page.evaluate(() => localStorage.clear());
      await page.goto(base);
      try { await c.run({ page, width, shot, check: (n, ok, info) => check(width + "px " + c.name + "：" + n, ok, info), noOverflow, base }); }
      catch (e) { check(width + "px " + c.name + " 実行", false, e.message.split("\n")[0]); }
    }
    check(width + "px スクリプトのエラーなし", errors.length === 0, errors.join(" / "));
    await ctx.close();
  }
  await browser.close();
  server.close();
  const ng = results.filter((r) => !r.ok).length;
  console.log("\n" + (results.length - ng) + " / " + results.length + " OK");
  process.exit(ng ? 1 : 0);
})();
