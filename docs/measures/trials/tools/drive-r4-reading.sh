#!/bin/bash
# Lot R4 step 1 (31 December 2026, the owner's leave given in the first message of the day):
# the traced reading of coder-compact then coder-mini on tasks 50, 51 and battery task 27, two runs
# each, R3's flags plus --trace. One run at a time; a unit that gives no line twice is left out.
S=/c/Users/elise/AppData/Local/Temp/claude/s/277449214063/scratchpad
M=/c/Users/elise/trials-measure/r4-reading
REPO=/c/Users/elise/Documents/CURSOR/AssistantCabinetCoder
LOG=$M/sitting.log
DONE=$M/done.txt
export NODE_PATH=$REPO/node_modules
cd "$REPO" || exit 1
touch "$DONE"
stamp() { date +%H:%M:%S; }
echo "$(stamp) status before: $(curl -s -m 8 http://192.168.75.1:1975/ide/v1/status)" >> "$LOG"
units() {
  for model in coder-compact coder-mini; do
    for run in 1 2; do for task in 50 51 27; do echo "$model $task $run"; done; done
  done
}
units | while read -r model task run; do
  key="$model $task $run"
  grep -qx "$key" "$DONE" && continue
  flags="--arm verify --profiles off"
  [ "$task" = 27 ] && flags="--problems both"
  tries=0
  while true; do
    echo "$(stamp) start $key" >> "$LOG"
    rm -f "$S/r4.jsonl" "$S/r4.answers.jsonl"
    mkdir -p "$M/traces/run$run"
    node "$S/trialout/test/bench/context-bench.js" --server http://192.168.75.1:1975 --model "$model" \
      --project . --tasks "$task" --runs 1 --mode edit --commands on --rename off $flags \
      --trace "$M/traces/run$run" --answers-file "$S/r4.answers.jsonl" > "$S/r4.jsonl" 2>> "$M/$model.err" < /dev/null
    status=$?
    if grep -q '"task"' "$S/r4.jsonl"; then
      for pair in "r4.jsonl:$model.jsonl:task" "r4.answers.jsonl:$model.answers.jsonl:all"; do
        IFS=: read -r src dst sel <<< "$pair"
        node -e '
          const fs = require("fs");
          const [file, out, run, sel] = process.argv.slice(1);
          if (!fs.existsSync(file)) process.exit(0);
          const lines = fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l))
            .filter((o) => sel === "all" || o.task !== undefined)
            .map((o) => { o.run = Number(run); return JSON.stringify(o); });
          fs.appendFileSync(out, lines.join("\n") + (lines.length ? "\n" : ""));
        ' "$S/$src" "$M/$dst" "$run" "$sel"
      done
      echo "$key" >> "$DONE"
      echo "$(stamp) done $key exit=$status" >> "$LOG"
      break
    fi
    tries=$((tries + 1))
    if [ $tries -ge 2 ]; then echo "$(stamp) left out: $key exit=$status" >> "$LOG"; break; fi
    echo "$(stamp) no line for $key exit=$status, waiting 5 min" >> "$LOG"
    sleep 300
  done
done
echo "$(stamp) status after: $(curl -s -m 8 http://192.168.75.1:1975/ide/v1/status)" >> "$LOG"
echo "$(stamp) sitting ended" >> "$LOG"
