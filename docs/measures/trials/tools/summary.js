// R4: one line per trace: where the run went (tools by kind, first edit, tests, rejections, end).
const fs = require("fs");
const path = require("path");
const { readDecomposition } = require("C:/Users/elise/Documents/CURSOR/AssistantCabinetCoder/out/src/ledger.js");
function files(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? files(path.join(dir, d.name)) : d.name.endsWith(".jsonl") ? [path.join(dir, d.name)] : []));
}
const rows = [];
for (const file of files(process.argv[2]).sort()) {
  const l = fs.readFileSync(file, "utf8").trim().split("\n").map((x) => JSON.parse(x));
  const asst = l.filter((o) => o.kind === "assistant");
  const decomp = [];
  for (const o of asst) {
    if ((o.tool_calls || []).length) break;
    if (o.text && o.text.trim().startsWith("{")) decomp.push(o);
  }
  const req = l.find((o) => o.kind === "request");
  const user = String(req.body.messages.at(-1).content);
  const m = /Its sentences, numbered:\n([\s\S]*?)(\n\n|$)/.exec(user);
  const count = m ? m[1].split("\n").filter((x) => /^\d+\. /.test(x)).length : 0;
  const faults = decomp.map((d) => { const r = readDecomposition(d.text, count); return r.ok ? "ok" : r.fault; });
  let firstEdit = null, step = 0, edits = 0, creates = 0, runs = 0, rej = 0, repeated = 0, tests = 0, reads = 0, lists = 0, searches = 0, other = 0;
  const results = {};
  for (const o of l) { if (o.kind === "tool_result") results[o.id ?? o.tool_call_id ?? o.call_id] = o; }
  const stepOf = [];
  for (const o of l) {
    if (o.kind === "request") step++;
    if (o.kind === "assistant") for (const c of o.tool_calls || []) {
      const n = c.name;
      if (n === "propose_edit") { edits++; firstEdit ??= step; try { if (JSON.parse(c.arguments).old_text === "") creates++; } catch {} }
      else if (n === "run_command") runs++;
      else if (n === "read_file") reads++;
      else if (n === "list_files" || n === "find_files") lists++;
      else if (n === "search_text") searches++;
      else other++;
    }
    if (o.kind === "tool_result" && o.name === "run_command") {
      const c = String(o.content);
      if (c.startsWith("Rejected by the user")) rej++;
      else if (c.startsWith("Not run: this exact call")) repeated++;
      else if (/Ran \d+ tests?|# tests|ok \d+ - /.test(c)) tests++;
    }
  }
  const end = l.find((o) => o.kind === "end")?.line;
  const chatEv = l.filter((o) => o.kind === "event" && o.record.call === "chat");
  const last = chatEv.at(-1)?.record;
  rows.push({ file: path.basename(file).replace(/\.jsonl$/, ""), steps: end?.steps, ms: end ? Math.round(end.ms / 1000) : null, note: end?.note, met: end ? `${(end.met || []).length}/${(end.met || []).length + (end.missed || []).length}` : "?", faults, firstEdit, edits, creates, reads, lists, searches, runs, rej, repeated, tests, fail: last?.failure, code: end?.code });
}
for (const r of rows) console.log(JSON.stringify(r));
