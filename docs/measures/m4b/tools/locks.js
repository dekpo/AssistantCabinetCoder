// Replays two tighter proofs on the sitting's lines: lock 1 (the newest test run passed and came
// after the last change) and lock 2 approximated (the run changed at least one test file).
// Usage: node locks.js <lines.jsonl>... ; prints each run with a verified requirement and totals.
const fs = require("fs");
let total = 0;
let kept1 = 0;
let kept2 = 0;
for (const file of process.argv.slice(2)) {
  for (const raw of fs.readFileSync(file, "utf8").trim().split("\n")) {
    const l = JSON.parse(raw);
    const verified = (l.missionRequirements || []).filter((r) => r.state === "verified");
    if (verified.length === 0) continue;
    const codes = l.commandCodes || [];
    const lock1 = codes.length > 0 && codes[codes.length - 1] === 0 && (l.checkedAfterLastChange || []).includes("tests");
    const changed = l.facts && l.facts.testsChanged;
    const lock2 = typeof changed === "number" ? changed > 0 : "unknown";
    total += verified.length;
    if (lock1) kept1 += verified.length;
    if (lock1 && lock2 === true) kept2 += verified.length;
    console.log(
      `${l.model} t${l.task} r${l.run} verified=${verified.length} missed=${JSON.stringify(l.missed || [])} lock1=${lock1} lock2=${lock2}`,
    );
  }
}
console.log(`verified ${total}; kept by lock 1: ${kept1}; kept by locks 1 and 2: ${kept2}`);
