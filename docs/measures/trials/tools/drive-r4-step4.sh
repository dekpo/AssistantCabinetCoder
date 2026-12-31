#!/bin/bash
# Lot R4, the measure of step 4 (31 December 2026, owner's decision to switch): coder-mini with the
# three command fixes and 4a (--step4 left-out), coder-compact with 4b (--step4 tolerant), the 13 tasks
# under --arm verify, --mode edit --commands on --rename off, traced, one run at a time. Run 1 of both
# models first, then run 2, so that a stop leaves both models with data. A unit that gives no line
# twice is left out and logged. Stop by creating the PAUSE file.
S=/c/Users/elise/AppData/Local/Temp/claude/s/277449214063/scratchpad
M=/c/Users/elise/trials-measure/r4-all
REPO=/c/Users/elise/Documents/CURSOR/AssistantCabinetCoder
PAUSE=/c/Users/elise/trials-measure/PAUSE
DONE=$M/done.txt
LOG=$M/sitting.log
TASKS=${TASKS:-"50 51 52 53 54 38 39 40 41 42 43 44 45"}
export NODE_PATH=$REPO/node_modules
mkdir -p "$M"
cd "$REPO" || exit 1
touch "$DONE"
echo "$(date +%H:%M:%S) status before: $(curl -s -m 8 http://192.168.75.1:1975/ide/v1/status)" >> "$LOG"

stamp() { date +%H:%M:%S; }

echo "$(stamp) R4 all-fixes sitting starts" >> "$LOG"

units() {
  for run in ${RUNS:-1 2 3}; do
    for model in ${MODELS:-coder-mini coder-compact}; do
      for task in $TASKS; do echo "$model $task $run mission"; done
    done
  done
}

units | while read -r model task run kind; do
  key="$model $task $run $kind"
  file=${model//:/_}
  grep -qx "$key" "$DONE" && continue
  if [ "$model" = coder-mini ]; then step4=left-out; else step4=tolerant,bounded,left-out,whole-file,timed-out,hand-over; fi
  tries=0
  while true; do
    while [ -f "$PAUSE" ]; do sleep 15; done
    echo "$(stamp) start $key" >> "$LOG"
    rm -f "$S/r4k.jsonl" "$S/r4k.answers.jsonl"
    mkdir -p "$M/traces/$model/run$run"
    node "$S/trialout7/test/bench/context-bench.js" --server http://192.168.75.1:1975 --model "$model" \
      --project . --tasks "$task" --runs 1 --mode edit --commands on --rename off --arm verify \
      --step4 "$step4" --trace "$M/traces/$model/run$run" \
      --answers-file "$S/r4k.answers.jsonl" > "$S/r4k.jsonl" 2>> "$M/$file.err" < /dev/null &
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
    if grep -q '"task"' "$S/r4k.jsonl"; then
      for pair in "r4k.jsonl:$file.jsonl:task" "r4k.answers.jsonl:$file.answers.jsonl:all"; do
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
    if [ $tries -ge 2 ]; then
      echo "$(stamp) left out after two tries without a line: $key exit=$status" >> "$LOG"
      break
    fi
    echo "$(stamp) no line for $key exit=$status, waiting 10 min" >> "$LOG"
    sleep 600
  done
done
echo "$(stamp) status after: $(curl -s -m 8 http://192.168.75.1:1975/ide/v1/status)" >> "$LOG"
echo "$(stamp) R4 all-fixes sitting ended" >> "$LOG"
