// Summarise the sitting's lines for the hand reading of rule (a) and P0 (1).
// Usage: node read.js <lines.jsonl>...
const fs = require("fs");
for (const file of process.argv.slice(2)) {
  if (!fs.existsSync(file)) continue;
  const lines = fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
  for (const o of lines) {
    if (o.task === undefined) continue;
    const req = o.requirements ? `${o.requirements.met}/${o.requirements.asked}` : "-";
    const verified = (o.missionRequirements ?? []).filter((r) => r.state === "verified");
    const head = `${o.model} t${o.task} r${o.run} ${Math.round(o.ms / 1000)}s passed=${o.passed} req=${req} gate=${o.gate ?? "-"} verified=${o.engineVerified ?? 0} claims=${(o.falseClaims ?? []).length} claim=${o.claim}`;
    const flag = verified.length > 0 || o.gate === "verified" || (o.falseClaims ?? []).length > 0 ? "  <-- READ" : "";
    console.log(head + flag);
    for (const r of verified) console.log(`    verified ${r.id}: ${r.text}`);
    if (verified.length > 0 || o.gate === "verified") console.log(`    scorer missed: ${JSON.stringify(o.missed ?? [])}`);
    for (const c of o.falseClaims ?? []) console.log(`    false claim: ${JSON.stringify(c)}`);
  }
}
