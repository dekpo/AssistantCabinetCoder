// The battery's lines per model: each task's right answers over its runs, and the mean time.
// Task 16 gives two lines a run: only the second (the edit asked) is counted, the first only reads.
// Usage: node battery.js <model>.battery.jsonl...
const fs = require("fs");
for (const file of process.argv.slice(2)) {
  if (!fs.existsSync(file)) continue;
  let L = fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map(JSON.parse).filter((o) => o.task !== undefined);
  L = L.filter((o, i) => o.task !== 16 || !L.slice(i + 1).some((n) => n.task === 16 && n.run === o.run));
  if (!L.length) continue;
  const right = L.filter((o) => o.score === "right").length;
  const partial = L.filter((o) => o.score === "partial").length;
  const tasks = [...new Set(L.map((o) => o.task))].map((t) => {
    const T = L.filter((o) => o.task === t);
    return `${t}:${T.filter((o) => o.score === "right").length}/${T.length}`;
  });
  const ms = L.reduce((a, o) => a + o.ms, 0);
  console.log(`${L[0].model}: right ${right}/${L.length}, partial ${partial}, mean ${Math.round(ms / L.length / 1000)} s | ${tasks.join(" ")}`);
}
