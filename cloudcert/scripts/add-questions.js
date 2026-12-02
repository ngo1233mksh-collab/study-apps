// 使い方: node scripts/add-questions.js <追加する問題の JSON ファイル>
// 共通の項目（cert, checked, rev, status）を付けて、data/aws-clf/questions.js の末尾に足す。
const fs = require("fs"), path = require("path");
const file = path.join(__dirname, "..", "data/aws-clf/questions.js");
const add = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const checked = process.argv[3] || new Date().toISOString().slice(0, 10);
const src = fs.readFileSync(file, "utf8");
const head = src.slice(0, src.indexOf("const QUESTIONS_AWS_CLF = [") + "const QUESTIONS_AWS_CLF = [".length);
const vm = require("vm"); const ctx = {}; vm.runInNewContext(src + ";this.q=QUESTIONS_AWS_CLF;", ctx);
const all = ctx.q.concat(add.map((q) => Object.assign({ id: q.id, cert: "aws-clf" }, q, { checked: q.checked || checked, rev: q.rev || 1, status: q.status || "unverified" })));
all.sort((a, b) => a.id.localeCompare(b.id));
fs.writeFileSync(file, head + "\n" + all.map((q) => "  " + JSON.stringify(q)).join(",\n") + "\n];\n");
console.log("questions:", all.length);
