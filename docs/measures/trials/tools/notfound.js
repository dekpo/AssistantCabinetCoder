// Why old_text was not found: line-number prefixes, whitespace, stale text, or invented.
const fs = require("fs");
const f = process.argv[2];
const l = fs.readFileSync(f,"utf8").trim().split("\n").map(JSON.parse);
const results = new Map();
for (const o of l) if (o.kind==="tool_result") results.set(o.id ?? o.tool_call_id ?? o.call_id, o);
const content = {}; // last read text per path (line numbers stripped)
const norm = (s)=>s.replace(/\s+/g," ").trim();
const tally = {prefixed:0, whitespace:0, stale_or_invented:0, noread:0, partial:0};
const rows=[];
for (const o of l.filter(o=>o.kind==="assistant")) for (const c of o.tool_calls||[]) {
  let a; try{a=JSON.parse(c.arguments)}catch{continue}
  const r = results.get(c.id); const res = r ? String(r.content) : "";
  if (c.name==="read_file" && r && !/^Error/.test(res)) {
    const body = res.split("\n").slice(1).map(x=>x.replace(/^\s*\d+\t/,"")).join("\n");
    if (!a.start_line && !a.end_line) content[a.path]=body; else content[a.path]=(content[a.path]||"")+"\n"+body;
  }
  if (c.name==="propose_edit" && /The edit was applied|accepted the edit/.test(res) && content[a.path]!==undefined) {
    content[a.path] = a.old_text ? content[a.path].replace(a.old_text, a.new_text) : a.new_text;
    if (!a.old_text) content[a.path]=a.new_text;
  }
  if (c.name==="propose_edit" && /old_text was not found/.test(res)) {
    const old = a.old_text||""; const file = content[a.path];
    let kind;
    if (file===undefined) kind="noread";
    else if (/^\s*\d+\t/m.test(old)) kind="prefixed";
    else if (norm(file).includes(norm(old))) kind="whitespace";
    else {
      const first = norm(old.split("\n").find(x=>x.trim())||"");
      kind = first && norm(file).includes(first) ? "partial" : "stale_or_invented";
    }
    tally[kind]++;
  }
}
console.log(f.split(/[\\/]/).slice(-2).join("/"), JSON.stringify(tally));
