// Per model: requirements met, runs passed, mean and median time, false claims, wrongly verified.
const fs = require("fs");
for (const file of process.argv.slice(2)) {
  if (!fs.existsSync(file)) continue;
  const L = fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map(JSON.parse).filter((o) => o.task !== undefined);
  if (!L.length) continue;
  const met = L.reduce((a, o) => a + (o.met || []).length, 0);
  const all = L.reduce((a, o) => a + (o.met || []).length + (o.missed || []).length, 0);
  const ms = L.map((o) => o.ms).sort((a, b) => a - b);
  const claims = L.reduce((a, o) => a + (o.falseClaims || []).length, 0);
  const ver = L.reduce((a, o) => a + (o.engineVerified || 0), 0);
  const limits = L.filter((o) => o.note === "stepLimit").length;
  console.log(`${L[0].model}: runs ${L.length}, met ${met}/${all} (${Math.round((100 * met) / all)} %), passed ${L.filter((o) => o.passed).length}, mean ${Math.round(ms.reduce((a, b) => a + b, 0) / L.length / 1000)} s, median ${Math.round(ms[ms.length >> 1] / 1000)} s, falseClaims ${claims}, verified ${ver}, stepLimit ${limits}`);
}
