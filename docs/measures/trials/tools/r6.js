// Lot R6: per model, label (fix1 to fix4, after) and round: requirements met, how the runs ended,
// the lists fallen back to one requirement, what the engine verified; then, from the traces, the
// edit calls, those whose text is the panel's marker, the edits failed "text not found", and what
// each of R6's fixes did (answers sent back, reasonings cut and retried, same texts, stops named).
// usage: node r6.js <folder of the sitting> [--tasks]
const fs = require("fs");
const path = require("path");
const dir = process.argv[2];
const perTask = process.argv.includes("--tasks");
// The panel's own marker, and the forms a model invents from it ("46 lines left out").
const MARK = /^\s*\[edit text of [^\]\n]{0,40} left out\]/;
function files(d) {
  if (!fs.existsSync(d)) return [];
  return fs
    .readdirSync(d, { withFileTypes: true })
    .flatMap((x) => (x.isDirectory() ? files(path.join(d, x.name)) : x.name.endsWith(".jsonl") ? [path.join(d, x.name)] : []));
}
function traceCounts(folder) {
  const c = { traces: 0, edits: 0, marker: 0, notFound: 0, rejected: 0, notRunAgain: 0, stoppedTwice: 0, tooLarge: 0, sentBack: 0, cutReasoning: 0, cutRetries: 0, sameTexts: 0, notAPass: 0, stoppedAcross: 0 };
  for (const f of files(folder)) {
    const l = fs.readFileSync(f, "utf8").trim().split("\n").map((x) => JSON.parse(x));
    c.traces += 1;
    let cut = false;
    for (const o of l) {
      if (o.kind === "assistant") {
        for (const call of o.tool_calls || []) {
          if (call.name !== "propose_edit") continue;
          c.edits += 1;
          try {
            const a = JSON.parse(call.arguments);
            if (MARK.test(String(a.old_text ?? "")) || MARK.test(String(a.new_text ?? ""))) c.marker += 1;
          } catch {}
        }
      } else if (o.kind === "event") {
        const r = o.record || {};
        if (r.call === "mission" && r.sentBack > 0) c.sentBack += 1;
        if (r.call === "chat") {
          // A retry follows its cut at once: the chat call right after it carries "resend".
          if (cut && r.resend > 0) c.cutRetries += 1;
          cut = r.failure === "cut_reasoning";
          if (cut) c.cutReasoning += 1;
        }
      } else if (o.kind === "tool_result") {
        const text = String(o.content ?? "");
        if (/old_text was not found/.test(text)) c.notFound += 1;
        if (text.startsWith("Rejected by the user")) c.rejected += 1;
        if (text.startsWith("Not run again: no file")) c.notRunAgain += 1;
        if (text.startsWith("Not run again: this command was stopped twice")) c.stoppedTwice += 1;
        if (text.startsWith("Error: old_text and new_text are the same, character for character")) c.sameTexts += 1;
        if (text.includes("this is not a pass and not a full result")) c.notAPass += 1;
        if (text.includes("before and after the edit of")) c.stoppedAcross += 1;
        if (/out of proportion|too large/i.test(text) && o.name === "propose_edit") c.tooLarge += 1;
      }
    }
  }
  return c;
}
for (const file of fs.readdirSync(dir).filter((n) => /\.r6-[a-z0-9]+\.jsonl$/.test(n)).sort()) {
  const [, model, cfg] = /^(.*)\.r6-([a-z0-9]+)\.jsonl$/.exec(file);
  const L = fs.readFileSync(path.join(dir, file), "utf8").split("\n").filter(Boolean).map((x) => JSON.parse(x));
  const rounds = [...new Set(L.map((o) => o.run))].sort();
  const sum = (rows, f) => rows.reduce((a, o) => a + f(o), 0);
  const row = (rows) => ({
    runs: rows.length,
    met: sum(rows, (o) => o.requirements?.met ?? (o.met || []).length),
    asked: sum(rows, (o) => o.requirements?.asked ?? (o.met || []).length + (o.missed || []).length),
    right: rows.filter((o) => o.score === "right").length,
    circles: rows.filter((o) => o.note === "circles").length,
    stepLimit: rows.filter((o) => o.note === "stepLimit").length,
    engineEnds: rows.filter((o) => o.note === "failed" || o.note === "lengthReached").length,
    fallback: rows.filter((o) => o.listingFallback === true || o.listingFallback === 1).length,
    verified: sum(rows, (o) => o.engineVerified || 0),
    overclaim: rows.filter((o) => o.overclaim === true).length,
    falseClaims: sum(rows, (o) => (o.falseClaims || []).length),
    rejected: sum(rows, (o) => o.commandsRejected || 0),
    steps: sum(rows, (o) => o.steps || 0),
    seconds: Math.round(sum(rows, (o) => o.ms || 0) / 1000),
    profile: [...new Set(rows.map((o) => o.profile))].join(","),
  });
  console.log(`\n== ${model} ${cfg}`);
  for (const r of rounds) console.log(`round ${r}: ${JSON.stringify(row(L.filter((o) => o.run === r)))}`);
  console.log(`all:     ${JSON.stringify(row(L))}`);
  console.log(`traces:  ${JSON.stringify(traceCounts(path.join(dir, "traces", model, cfg)))}`);
  if (perTask) {
    for (const task of [...new Set(L.map((o) => o.task))]) {
      const rows = L.filter((o) => o.task === task);
      console.log(
        `  task ${task}: ` +
          rows.map((o) => `${o.requirements?.met}/${o.requirements?.asked} ${o.score} ${o.note} ${o.steps}st ${Math.round(o.ms / 1000)}s v${o.engineVerified || 0}${o.listingFallback ? " fallback" : ""}`).join(" | "),
      );
    }
  }
}
