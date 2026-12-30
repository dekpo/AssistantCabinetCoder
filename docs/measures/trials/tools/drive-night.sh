#!/bin/bash
# The night of 29 to 30 December 2026 (D-144 point 7, the owner's order): after the second pass,
# the battery of other code tasks on qwen4:35b-a3b first (read by the agent while awake), then the
# three models of today's range on the 13 tasks (three runs, as the candidates), then the battery on
# the five other models. One run at a time, the owner's pause; a unit that gives no line twice is
# left out and logged, so that one broken task never stops the night.
S=/c/Users/elise/AppData/Local/Temp/claude/s/278376156137/scratchpad
M=/c/Users/elise/trials-measure
REPO=/c/Users/elise/Documents/CURSOR/AssistantCabinetCoder
PAUSE=$M/PAUSE
DONE=$M/done.txt
LOG=$M/sitting.log
BATTERY="15 16 24 27 34 35 36"
export NODE_PATH=$REPO/node_modules
cd "$REPO" || exit 1
touch "$DONE"

stamp() { date +%H:%M:%S; }

# Wait for the second pass to end (its driver writes the first "sitting ended" line).
while [ "$(grep -c 'sitting ended' "$LOG")" -lt 1 ]; do sleep 30; done
echo "$(stamp) night sitting starts" >> "$LOG"

units() {
  for task in $BATTERY; do for run in 1 2 3; do echo "qwen4:35b-a3b $task $run battery"; done; done
  for model in coder-medium cabinet-xxl coder-large; do
    for run in 1 2 3; do
      for task in 50 51 52 53 54 38 39 40 41 42 43 44 45; do echo "$model $task $run mission"; done
    done
  done
  for model in gemma4:26b qwen3.5:9b coder-medium cabinet-xxl coder-large; do
    for task in $BATTERY; do for run in 1 2 3; do echo "$model $task $run battery"; done; done
  done
}

units | while read -r model task run kind; do
  key="$model $task $run $kind"
  file=${model//:/_}
  [ "$kind" = battery ] && file="$file.battery"
  grep -qx "$key" "$DONE" && continue
  tries=0
  while true; do
    while [ -f "$PAUSE" ]; do sleep 15; done
    echo "$(stamp) start $key" >> "$LOG"
    rm -f "$S/one.jsonl" "$S/one.answers.jsonl"
    if [ "$kind" = mission ]; then
      flags="--arm verify"
    else
      flags="--problems both"
    fi
    node "$S/trialout/test/bench/context-bench.js" --server http://192.168.75.1:1975 --model "$model" \
      --project . --tasks "$task" --runs 1 --mode edit --commands on --rename off $flags \
      --answers-file "$S/one.answers.jsonl" > "$S/one.jsonl" 2>> "$M/$file.err" < /dev/null &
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
      for pair in "one.jsonl:$file.jsonl:task" "one.answers.jsonl:$file.answers.jsonl:all"; do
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
echo "$(stamp) night sitting ended" >> "$LOG"
