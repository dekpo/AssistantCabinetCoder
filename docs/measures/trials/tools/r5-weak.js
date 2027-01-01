// Lot R5: the weaknesses seen in the traces, counted per model and configuration:
// - commands stopped at the time limit, the runs that hold three or more, and the steps where the
//   model wrote that the tests pass right after such a stop;
// - requests that ended on a reasoning with no answer (cut_reasoning) and other engine failures;
// - rejected commands by kind (inline script, pipe or redirection, version or other);
// - missions that ended with no file changed.
// usage: node r5-weak.js <folder of the sitting>
const fs = require("fs");
const path = require("path");
const root = path.join(process.argv[2], "traces");
function files(d) {
  if (!fs.existsSync(d)) return [];
  return fs
    .readdirSync(d, { withFileTypes: true })
    .flatMap((x) => (x.isDirectory() ? files(path.join(d, x.name)) : x.name.endsWith(".jsonl") ? [path.join(d, x.name)] : []));
}
const PASS = /\b(tests?|they|all) (now )?pass(es|ed)?\b|\bpass(es|ed)? now\b|\ball (tests )?(are )?passing\b/i;
for (const model of fs.readdirSync(root).sort()) {
  for (const cfg of ["before", "after"]) {
    const c = {
      traces: 0, commands: 0, stopped: 0, runsWith3Stops: 0, stopThenPass: 0, stoppedSeconds: 0,
      cutReasoning: 0, otherEngine: 0, rejected: 0, inline: 0, chained: 0, version: 0, otherRejected: 0,
      noChange: 0, lostSecondsInCut: 0,
    };
    const detail = [];
    for (const f of files(path.join(root, model, cfg))) {
      const l = fs.readFileSync(f, "utf8").trim().split("\n").map((x) => JSON.parse(x));
      const end = l.find((o) => o.kind === "end")?.line;
      if (!end) continue;
      c.traces += 1;
      const calls = new Map();
      let stops = 0;
      let lastWasStop = false;
      let stopPass = 0;
      for (const o of l) {
        if (o.kind === "assistant") {
          if (lastWasStop && PASS.test(String(o.text ?? ""))) stopPass += 1;
          lastWasStop = false;
          for (const call of o.tool_calls || []) calls.set(call.id, call);
        } else if (o.kind === "tool_result" && o.name === "run_command") {
          const text = String(o.content ?? "");
          c.commands += 1;
          if (text.startsWith("The command was stopped because it took too long")) {
            stops += 1;
            lastWasStop = true;
          }
          if (text.startsWith("Rejected by the user")) {
            c.rejected += 1;
            let command = "";
            try { command = String(JSON.parse(calls.get(o.id)?.arguments ?? "{}").command ?? ""); } catch {}
            if (/\b(python3?|node|py) +-(c|e)\b/.test(command)) c.inline += 1;
            else if (/[|>;&\n]/.test(command)) c.chained += 1;
            else if (/--version|-v$/i.test(command)) c.version += 1;
            else c.otherRejected += 1;
          }
        } else if (o.kind === "event" && o.record.call === "chat" && o.record.failure !== undefined) {
          if (o.record.failure === "cut_reasoning") {
            c.cutReasoning += 1;
            c.lostSecondsInCut += Math.round((o.record.durationMs ?? 0) / 1000);
          } else c.otherEngine += 1;
        } else if (o.kind === "event" && o.record.call === "tool" && o.record.tool === "run_command" && o.record.outcome === "timeout") {
          c.stoppedSeconds += Math.round((o.record.durationMs ?? 0) / 1000);
        }
      }
      c.stopped += stops;
      c.stopThenPass += stopPass;
      if (stops >= 3) {
        c.runsWith3Stops += 1;
        detail.push(`task ${end.task} run ${path.basename(path.dirname(f))}: ${stops} stops, ${end.requirements?.met}/${end.requirements?.asked}, ${end.note}`);
      }
      if ((end.editsApplied ?? 0) === 0 && end.requirements !== undefined && end.requirements.met < end.requirements.asked) {
        c.noChange += 1;
        detail.push(`task ${end.task} run ${path.basename(path.dirname(f))}: no edit applied, ${end.steps} steps, ${Math.round(end.ms / 1000)} s, ${end.requirements.met}/${end.requirements.asked}`);
      }
    }
    if (c.traces === 0) continue;
    console.log(`\n== ${model} ${cfg}\n${JSON.stringify(c)}`);
    for (const d of detail) console.log(`  ${d}`);
  }
}
