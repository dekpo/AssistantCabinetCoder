#!/bin/bash
# Lot R4, step 2's measure (31 December 2026): the same sitting as R3 (D-148 point 7) with this lot's
# compiled copy: coder-compact then coder-mini, the 13 tasks three times under --arm verify
# --profiles off, the battery three times with --problems both, all with --mode edit --commands on
# --rename off, one run at a time, traces off. A unit that gives no line twice is left out and logged.
S=/c/Users/elise/AppData/Local/Temp/claude/s/277449214063/scratchpad
M=/c/Users/elise/trials-measure/r4-evening
REPO=/c/Users/elise/Documents/CURSOR/AssistantCabinetCoder
PAUSE=/c/Users/elise/trials-measure/PAUSE
DONE=$M/done.txt
LOG=$M/sitting.log
BATTERY="15 16 24 27 34 35 36"
TASKS="50 51 52 53 54 38 39 40 41 42 43 44 45"
export NODE_PATH=$REPO/node_modules
mkdir -p "$M"
cd "$REPO" || exit 1
touch "$DONE"
echo "$(date +%H:%M:%S) status before: $(curl -s -m 8 http://192.168.75.1:1975/ide/v1/status)" >> "$LOG"

stamp() { date +%H:%M:%S; }
minutes() { echo $((10#$(date +%H) * 60 + 10#$(date +%M))); }

echo "$(stamp) R4 evening sitting starts" >> "$LOG"

units() {
  for model in coder-compact coder-mini; do
    for run in 1 2 3; do for task in $TASKS; do echo "$model $task $run mission"; done; done
    for task in $BATTERY; do for run in 1 2 3; do echo "$model $task $run battery"; done; done
  done
}

late() {
  # Run by day: bonsai-2:4b is never cut by the clock.
  return 1
}

stopped=0
units | while read -r model task run kind; do
  key="$model $task $run $kind"
  file=${model//:/_}
  [ "$kind" = battery ] && file="$file.battery"
  grep -qx "$key" "$DONE" && continue
  if [ "$model" = bonsai-2:4b ]; then
    if [ $stopped -eq 1 ]; then continue; fi
    if late "$kind" "$task"; then
      stopped=1
      echo "$(stamp) too late, bonsai-2:4b stops before: $key" >> "$LOG"
      continue
    fi
  fi
  tries=0
  while true; do
    while [ -f "$PAUSE" ]; do sleep 15; done
    echo "$(stamp) start $key" >> "$LOG"
    rm -f "$S/r4e.jsonl" "$S/r4e.answers.jsonl"
    if [ "$kind" = mission ]; then
      flags="--arm verify"
    else
      flags="--problems both"
    fi
    node "$S/trialout2/test/bench/context-bench.js" --server http://192.168.75.1:1975 --model "$model" \
      --project . --tasks "$task" --runs 1 --mode edit --commands on --rename off $flags \
      --answers-file "$S/r4e.answers.jsonl" > "$S/r4e.jsonl" 2>> "$M/$file.err" < /dev/null &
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
    if grep -q '"task"' "$S/r4e.jsonl"; then
      for pair in "r4e.jsonl:$file.jsonl:task" "r4e.answers.jsonl:$file.answers.jsonl:all"; do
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
echo "$(stamp) R4 evening sitting ended" >> "$LOG"
