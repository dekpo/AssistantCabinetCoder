// Reads one R4 trace: the run's path step by step (not its content).
// usage: node readtrace.js <trace.jsonl> [--full]
const fs = require("fs");
const file = process.argv[2];
const full = process.argv.includes("--full");
const lines = fs.readFileSync(file, "utf8").trim().split("\n").map((l) => JSON.parse(l));
const header = lines[0];
const end = lines.find((l) => l.kind === "end");
console.log(`# ${file.split(/[\\/]/).pop()} model=${header.model} task=${header.task}`);
let step = 0;
const short = (s, n) => (s.length > n ? s.slice(0, n) + "…" : s).replace(/\s+/g, " ");
const toolResults = {};
for (const l of lines) {
  if (l.kind === "request") {
    step += 1;
  } else if (l.kind === "tool_result") {
    toolResults[l.id ?? l.call_id ?? l.tool_call_id] = l;
    console.log(`   <- result[${l.name ?? ""}] ${short(String(l.content ?? ""), full ? 400 : 110)}`);
  } else if (l.kind === "assistant") {
    const calls = (l.tool_calls ?? []).map((c) => {
      let a = c.arguments;
      try {
        const p = JSON.parse(a);
        a = Object.entries(p)
          .map(([k, v]) => `${k}=${short(typeof v === "string" ? v : JSON.stringify(v), k === "new_text" || k === "old_text" ? 40 : 70)}`)
          .join(" ");
      } catch {
        a = "INVALID:" + short(a, 70);
      }
      return `${c.name}(${a})`;
    });
    console.log(
      `#${step} t=${Math.round(l.t / 1000)}s ${l.outcome}/${l.finish} tok=${l.completion_tokens ?? "?"} ${l.text ? "TEXT:" + short(l.text, full ? 300 : 90) : ""} ${calls.join(" | ")}`,
    );
  } else if (l.kind === "event" && ["mission", "verify", "claims"].includes(l.record.call)) {
    console.log(`   * ${JSON.stringify(l.record)}`);
  }
}
if (end) {
  const e = end.line;
  console.log(
    `END steps=${e.steps} ms=${e.ms} note=${e.note} score=${e.score} met=${(e.met ?? []).length} missed=${JSON.stringify(e.missed)} rejected=${e.commandsRejected}`,
  );
} else {
  console.log("NO END LINE (run not finished)");
}
