const fs = require("fs"), path = require("path");
function files(d){return fs.readdirSync(d,{withFileTypes:true}).flatMap(x=>x.isDirectory()?files(path.join(d,x.name)):x.name.endsWith(".jsonl")?[path.join(d,x.name)]:[]);}
for (const f of files(process.argv[2]).sort()) {
  const l = fs.readFileSync(f,"utf8").trim().split("\n").map(JSON.parse);
  const results = new Map();
  for (const o of l) if (o.kind==="tool_result") results.set(o.id ?? o.tool_call_id ?? o.call_id, o);
  const kinds = {};
  for (const o of l.filter(o=>o.kind==="assistant")) for (const c of o.tool_calls||[]) {
    if (c.name!=="propose_edit") continue;
    const r = results.get(c.id); let k = r ? String(r.content).replace(/\s+/g," ").slice(0,70) : "NO RESULT";
    k = k.replace(/ to \S+\.$/,"");
    kinds[k]=(kinds[k]||0)+1;
  }
  console.log(path.basename(path.dirname(f))+"/"+path.basename(f).replace(".jsonl",""));
  for (const [k,v] of Object.entries(kinds).sort((a,b)=>b[1]-a[1])) console.log("   ",v,k);
}
