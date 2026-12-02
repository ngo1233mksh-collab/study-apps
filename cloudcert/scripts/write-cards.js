// 使い方: node scripts/write-cards.js <カードの JSON ファイル> [確かめた日]
// 共通の項目（cert, checked, status）を付けて、data/aws-clf/cards.js を書き出す。
const fs = require("fs"), path = require("path");
const list = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const checked = process.argv[3] || new Date().toISOString().slice(0, 10);
const out = list.map((c) => Object.assign({ id: c.id, cert: "aws-clf" }, c, { checked: c.checked || checked, status: c.status || "unverified" }));
const head = "// サービス早見カード（AWS クラウドプラクティショナー）\n// notThis：混同しやすいカードとの違い（id は同じファイルにあるカード）\n// 内容は、refs の公式ページを Claude が読んで確かめたもの（checked の日付）。\nconst CARDS_AWS_CLF = [\n";
fs.writeFileSync(path.join(__dirname, "..", "data/aws-clf/cards.js"), head + out.map((c) => "  " + JSON.stringify(c)).join(",\n") + "\n];\n");
console.log("cards:", out.length);
