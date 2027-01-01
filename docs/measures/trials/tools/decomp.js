// R4: what the mission's decomposition said and why it failed, from a trace.
const fs = require("fs");
const { readDecomposition, splitRequest } = require("C:/Users/elise/Documents/CURSOR/AssistantCabinetCoder/out/src/ledger.js");
for (const file of process.argv.slice(2)) {
  const l = fs.readFileSync(file, "utf8").trim().split("\n").map((x) => JSON.parse(x));
  const req = l.find((o) => o.kind === "request");
  const user = String(req.body.messages.at(-1).content);
  const m = /Its sentences, numbered:\n([\s\S]*?)(\n\n|$)/.exec(user);
  const count = m ? m[1].split("\n").filter((x) => /^\d+\. /.test(x)).length : 0;
  const decomps = [];
  let i = 0;
  const kinds = l.filter((o) => ["request", "assistant"].includes(o.kind));
  for (let k = 0; k < kinds.length && decomps.length < 3; k++) {
    const o = kinds[k];
    if (o.kind === "assistant" && o.text && o.text.trim().startsWith("{") && !(o.tool_calls || []).length) decomps.push(o.text);
    if (o.kind === "assistant" && (o.tool_calls || []).length) break;
  }
  console.log(file.split(/[\\/]/).pop(), "sentences:", count);
  for (const d of decomps) {
    const r = readDecomposition(d, count);
    console.log("  attempt:", r.ok ? "ok " + r.requirements.length : "FAULT " + r.fault, "len", d.length);
  }
}
