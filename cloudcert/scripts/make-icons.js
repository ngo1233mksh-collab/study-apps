// アイコンを作る：node scripts/make-icons.js
// 青地に白い雲と、ITパスポート版と同じ「丸付けの4つの丸」
const { chromium } = require("playwright");
const path = require("path");
const svg = (s) => `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 512 512">
<rect width="512" height="512" fill="#2d5be3"/>
<path d="M150 300 a62 62 0 0 1 14-122 a92 92 0 0 1 172-18 a72 72 0 0 1 32 140 z" fill="#fff"/>
<g fill="none" stroke="#fff" stroke-width="12"><circle cx="146" cy="380" r="24"/><circle cx="292" cy="380" r="24"/><circle cx="366" cy="380" r="24"/></g>
<circle cx="219" cy="380" r="22" fill="#fff"/>
<path d="M248 356 A40 40 0 1 1 222 340" fill="none" stroke="#d9363e" stroke-width="12" stroke-linecap="round"/>
</svg>`;
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  for (const [name, size] of [["icon-512", 512], ["icon-192", 192], ["apple-touch-icon", 180], ["favicon-32", 32]]) {
    await p.setViewportSize({ width: size, height: size });
    await p.setContent(`<html><body style="margin:0">${svg(size)}</body></html>`);
    await p.screenshot({ path: path.join(__dirname, "..", "icons", name + ".png"), clip: { x: 0, y: 0, width: size, height: size } });
  }
  await b.close();
  console.log("icons done");
})();
