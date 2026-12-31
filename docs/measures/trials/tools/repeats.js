// R4: commands asked again with nothing changed since (what fix 3 would reuse), and the tail of a run.
const fs = require("fs"), path = require("path");
function files(d){return fs.readdirSync(d,{withFileTypes:true}).flatMap(x=>x.isDirectory()?files(path.join(d,x.name)):x.name.endsWith(".jsonl")?[path.join(d,x.name)]:[]);}
for (const f of files(process.argv[2]).sort()) {
  const l = fs.readFileSync(f,"utf8").trim().split("\n").map(JSON.parse);
  const results = new Map();
  for (const o of l) if (o.kind==="tool_result") results.set(o.id ?? o.tool_call_id ?? o.call_id, o);
  let last = new Map(), total=0, again=0, rejAgain=0, seenRej=new Set(), edits=0;
  const tools = {};
  for (const o of l.filter(o=>o.kind==="assistant")) for (const c of o.tool_calls||[]) {
    tools[c.name]=(tools[c.name]||0)+1;
    const r = results.get(c.id);
    const res = r ? String(r.content) : "";
    if (c.name==="propose_edit"||c.name==="delete_file"||c.name==="move_file") { if (/was applied|accepted|deleted|moved/i.test(res) && !/^Error|Not applied|Not run/.test(res)) { last.clear(); edits++; } continue; }
    if (c.name!=="run_command") continue;
    let cmd; try{cmd=JSON.parse(c.arguments).command.trim().replace(/\s+/g," ")}catch{continue}
    total++;
    if (res.startsWith("Rejected")) { if (seenRej.has(cmd)) rejAgain++; seenRej.add(cmd); continue; }
    if (/^(The command (failed|ended))/.test(res)) {
      if (last.has(cmd)) again++;
      last.set(cmd,1);
    } else last.clear();
  }
  console.log(path.basename(path.dirname(f))+"/"+path.basename(f).replace(".jsonl",""), "commands",total,"ranAgainNoChange",again,"rejectedAgain",rejAgain,"edits",edits, JSON.stringify(tools));
}
