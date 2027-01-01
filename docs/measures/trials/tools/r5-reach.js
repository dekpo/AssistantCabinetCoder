// Lot R5 (lesson 201): the requirements met, split by whether the fixes could reach the task. A
// task is "reached" for a model when one of its runs carried a masked call (before: the rung
// `arguments`) or a hand-over (after: `fresh`), or lost its list of requirements (`fallback`).
// usage: node r5-reach.js <folder of the sitting>
const fs = require("fs");
const path = require("path");
const dir = process.argv[2];
function files(d) {
  if (!fs.existsSync(d)) return [];
  return fs
    .readdirSync(d, { withFileTypes: true })
    .flatMap((x) => (x.isDirectory() ? files(path.join(d, x.name)) : x.name.endsWith(".jsonl") ? [path.join(d, x.name)] : []));
}
for (const model of fs.readdirSync(path.join(dir, "traces")).sort()) {
  const reached = new Set();
  const lines = { before: [], after: [] };
  for (const cfg of ["before", "after"]) {
    for (const f of files(path.join(dir, "traces", model, cfg))) {
      const l = fs.readFileSync(f, "utf8").trim().split("\n").map((x) => JSON.parse(x));
      const end = l.find((o) => o.kind === "end")?.line;
      if (!end) continue;
      lines[cfg].push(end);
      const touched = l.some(
        (o) => o.kind === "event" && o.record.call === "chat" && (o.record.rung === "arguments" || o.record.fresh !== undefined),
      );
      if (touched || end.listingFallback === true) reached.add(end.task);
    }
  }
  const sum = (rows) => `${rows.reduce((a, o) => a + o.requirements.met, 0)}/${rows.reduce((a, o) => a + o.requirements.asked, 0)}`;
  const stuck = (rows) => rows.filter((o) => o.note !== "none").length;
  console.log(`\n== ${model}: reached tasks ${[...reached].sort((a, b) => a - b).join(", ") || "none"}`);
  for (const part of ["reached", "not reached"]) {
    const keep = (o) => reached.has(o.task) === (part === "reached");
    const b = lines.before.filter(keep);
    const a = lines.after.filter(keep);
    console.log(`${part}: before ${sum(b)} (${b.length} runs, ${stuck(b)} not ended by the model), after ${sum(a)} (${a.length} runs, ${stuck(a)})`);
  }
}
