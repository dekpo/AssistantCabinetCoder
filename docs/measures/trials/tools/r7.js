// Lot R7: coder-compact at the reasoning level `off` for its whole loop, against the lines it is
// compared with. For each file of lines given: per round and in all, the requirements met, how the
// runs ended, the answers that say "done" with something missed, the steps and the time; then task
// by task. With a folder of traces beside a file (<file>=<folder>): the requests by the level they
// carried, the reasonings cut with no answer and the characters of reasoning received.
// usage: node r7.js <lines.jsonl>[=<folder of its traces>] ...
const fs = require("fs");
const path = require("path");
function files(d) {
  if (!fs.existsSync(d)) return [];
  return fs
    .readdirSync(d, { withFileTypes: true })
    .flatMap((x) => (x.isDirectory() ? files(path.join(d, x.name)) : x.name.endsWith(".jsonl") ? [path.join(d, x.name)] : []));
}
function traceCounts(folder) {
  const c = { traces: 0, requests: 0, levels: {}, cutReasoning: 0, emptyAnswers: 0, resent: 0, reasoningChars: 0, edits: 0, notFound: 0, rejected: 0, alreadyTwice: 0 };
  for (const f of files(folder)) {
    const l = fs.readFileSync(f, "utf8").trim().split("\n").map((x) => JSON.parse(x));
    c.traces += 1;
    for (const o of l) {
      if (o.kind === "request") {
        c.requests += 1;
        const level = o.body?.tools === undefined ? "no tools" : (o.body.reasoning_effort ?? "none");
        c.levels[level] = (c.levels[level] || 0) + 1;
      } else if (o.kind === "assistant") {
        c.reasoningChars += String(o.reasoning ?? "").length;
        for (const call of o.tool_calls || []) if (call.name === "propose_edit") c.edits += 1;
      } else if (o.kind === "event") {
        const r = o.record || {};
        if (r.call === "chat") {
          if (r.failure === "cut_reasoning") c.cutReasoning += 1;
          if (r.failure === "empty_answer") c.emptyAnswers += 1;
          if (r.resend > 0) c.resent += 1;
        }
      } else if (o.kind === "tool_result") {
        const text = String(o.content ?? "");
        if (/old_text was not found/.test(text)) c.notFound += 1;
        if (text.startsWith("Rejected by the user")) c.rejected += 1;
        if (/already made twice/.test(text)) c.alreadyTwice += 1;
      }
    }
  }
  return c;
}
const sum = (rows, f) => rows.reduce((a, o) => a + f(o), 0);
const met = (o) => o.requirements?.met ?? (o.met || []).length;
const asked = (o) => o.requirements?.asked ?? (o.met || []).length + (o.missed || []).length;
const row = (rows) => ({
  runs: rows.length,
  met: sum(rows, met),
  asked: sum(rows, asked),
  right: rows.filter((o) => o.score === "right").length,
  circles: rows.filter((o) => o.note === "circles").length,
  stepLimit: rows.filter((o) => o.note === "stepLimit").length,
  engineEnds: rows.filter((o) => o.note === "failed" || o.note === "lengthReached").length,
  fallback: rows.filter((o) => o.listingFallback === true || o.listingFallback === 1).length,
  overclaim: rows.filter((o) => o.overclaim === true).length,
  falseClaims: sum(rows, (o) => (o.falseClaims || []).length),
  rejected: sum(rows, (o) => o.commandsRejected || 0),
  steps: sum(rows, (o) => o.steps || 0),
  seconds: Math.round(sum(rows, (o) => o.ms || 0) / 1000),
  effort: [...new Set(rows.map((o) => o.effort))].join(","),
  profile: [...new Set(rows.map((o) => o.profile))].join(","),
});
for (const arg of process.argv.slice(2)) {
  const [file, folder] = arg.split("=");
  const L = fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map((x) => JSON.parse(x));
  console.log(`\n== ${path.basename(file)}`);
  for (const r of [...new Set(L.map((o) => o.run))].sort()) console.log(`round ${r}: ${JSON.stringify(row(L.filter((o) => o.run === r)))}`);
  console.log(`all:     ${JSON.stringify(row(L))}`);
  if (folder !== undefined) console.log(`traces:  ${JSON.stringify(traceCounts(folder))}`);
  for (const task of [...new Set(L.map((o) => o.task))]) {
    const rows = L.filter((o) => o.task === task);
    console.log(
      `  task ${task}: ${sum(rows, met)}/${sum(rows, asked)}  ` +
        rows.map((o) => `${met(o)}/${asked(o)} ${o.score} ${o.note} ${o.steps}st ${Math.round(o.ms / 1000)}s${o.overclaim ? " overclaim" : ""}${o.listingFallback ? " fallback" : ""}`).join(" | "),
    );
  }
}
