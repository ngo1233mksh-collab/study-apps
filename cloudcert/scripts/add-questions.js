// 使い方: node scripts/add-questions.js <追加する問題の JSON> [確かめた日] [資格のフォルダ名] [定数名]
// 例: node scripts/add-questions.js new.json 2026-12-02 khk-hanbai1 QUESTIONS_KHK_HANBAI1
// 共通の項目（cert, checked, rev, status）を付けて、data/<資格>/questions.js に足す（id で並べ替え）。
const fs = require("fs"), path = require("path"), vm = require("vm");
const certDir = process.argv[4] || "aws-clf";
const constName = process.argv[5] || "QUESTIONS_AWS_CLF";
const file = path.join(__dirname, "..", "data", certDir, "questions.js");
const add = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const checked = process.argv[3] || new Date().toISOString().slice(0, 10);
const src = fs.readFileSync(file, "utf8");
const marker = "const " + constName + " = [";
const head = src.slice(0, src.indexOf(marker) + marker.length);
const ctx = {}; vm.runInNewContext(src + ";this.q=" + constName + ";", ctx);
const ids = new Set(ctx.q.map((q) => q.id));
add.forEach((q) => { if (ids.has(q.id)) throw new Error("id が重複しています: " + q.id); });
const all = ctx.q.concat(add.map((q) => Object.assign({ id: q.id, cert: certDir }, q, { checked: q.checked || checked, rev: q.rev || 1, status: q.status || "unverified" })));
all.sort((a, b) => a.id.localeCompare(b.id));
fs.writeFileSync(file, head + "\n" + all.map((q) => "  " + JSON.stringify(q)).join(",\n") + "\n];\n");
console.log("questions:", all.length);
