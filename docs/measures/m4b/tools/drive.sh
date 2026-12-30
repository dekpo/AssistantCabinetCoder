#!/bin/bash
# Lot M4b's measure (D-142 point 7), one run at a time, with a pause the owner sets by a click.
# A run cut by the pause is thrown away and run again once the pause is lifted.
S=/c/Users/elise/AppData/Local/Temp/claude/s/076403177728/scratchpad
M=/c/Users/elise/m4b-measure
REPO=/c/Users/elise/Documents/CURSOR/AssistantCabinetCoder
PAUSE=$M/PAUSE
DONE=$M/done.txt
LOG=$M/sitting.log
export NODE_PATH=$REPO/node_modules
cd "$REPO" || exit 1
touch "$DONE"

units() {
  for model in coder-medium cabinet-xxl; do
    for run in 1 2 3 4 5; do
      for task in 50 51 52 53 54 38 39 40 41 42 43 44 45; do echo "$model $task $run"; done
    done
  done
  for run in 1 2 3 4 5; do
    for task in 38 42 54; do echo "coder-large $task $run"; done
  done
}

stamp() { date +%H:%M:%S; }

units | while read -r model task run; do
  key="$model $task $run"
  grep -qx "$key" "$DONE" && continue
  while true; do
    while [ -f "$PAUSE" ]; do sleep 15; done
    echo "$(stamp) start $key" >> "$LOG"
    rm -f "$S/one.jsonl" "$S/one.answers.jsonl"
    node "$S/m4bout/test/bench/context-bench.js" --server http://192.168.75.1:1975 --model "$model" \
      --project . --tasks "$task" --runs 1 --mode edit --commands on --rename off --arm full \
      --answers-file "$S/one.answers.jsonl" > "$S/one.jsonl" 2>> "$M/$model.err" < /dev/null &
    pid=$!
    winpid=$(cat /proc/$pid/winpid 2>/dev/null)
    cut=0
    while kill -0 $pid 2>/dev/null; do
      if [ -f "$PAUSE" ]; then
        taskkill //PID "$winpid" //T //F > /dev/null 2>&1
        cut=1
        echo "$(stamp) paused, run cut: $key" >> "$LOG"
        break
      fi
      sleep 5
    done
    wait $pid 2>/dev/null
    status=$?
    if [ $cut -eq 1 ]; then continue; fi
    if grep -q '"task"' "$S/one.jsonl"; then
      node -e '
        const fs = require("fs");
        const [file, out, run] = process.argv.slice(1);
        if (!fs.existsSync(file)) process.exit(0);
        const lines = fs.readFileSync(file, "utf8").split("\n").filter(Boolean)
          .map((l) => JSON.parse(l)).filter((o) => o.task !== undefined)
          .map((o) => { o.run = Number(run); return JSON.stringify(o); });
        fs.appendFileSync(out, lines.join("\n") + (lines.length ? "\n" : ""));
      ' "$S/one.jsonl" "$M/$model.jsonl" "$run"
      node -e '
        const fs = require("fs");
        const [file, out, run] = process.argv.slice(1);
        if (!fs.existsSync(file)) process.exit(0);
        const lines = fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => {
          const o = JSON.parse(l); o.run = Number(run); return JSON.stringify(o);
        });
        fs.appendFileSync(out, lines.join("\n") + (lines.length ? "\n" : ""));
      ' "$S/one.answers.jsonl" "$M/$model.answers.jsonl" "$run"
      echo "$key" >> "$DONE"
      echo "$(stamp) done $key exit=$status" >> "$LOG"
      break
    fi
    echo "$(stamp) no line for $key exit=$status, waiting 10 min" >> "$LOG"
    sleep 600
  done
done
echo "$(stamp) sitting ended" >> "$LOG"
