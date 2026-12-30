#!/bin/bash
# The second pass of the trial (D-144 point 3): runs 2 and 3 of the chosen models, task 26 for qwen4.
# as M3 (D-139), so that every candidate stands beside M3's coder-medium, coder-large and cabinet-xxl.
# One run at a time, with a pause the owner sets by a click; a run cut by the pause is run again.
S=/c/Users/elise/AppData/Local/Temp/claude/s/278376156137/scratchpad
M=/c/Users/elise/trials-measure
REPO=/c/Users/elise/Documents/CURSOR/AssistantCabinetCoder
PAUSE=$M/PAUSE
DONE=$M/done.txt
LOG=$M/sitting.log
export NODE_PATH=$REPO/node_modules
cd "$REPO" || exit 1
touch "$DONE"

units_first() {
  for model in qwen3.5:9b mimo-v2.6:9b cabinet-small qwen4:35b-a3b qwen3.5:35b gemma4:26b qwen3.8:27b qwen3.5:27b; do
    for task in 50 51 52 53 54 38 39 40 41 42 43 44 45; do echo "$model $task 1"; done
  done
}

units() {
  for model in qwen4:35b-a3b gemma4:26b qwen3.5:9b; do
    for run in 2 3; do
      for task in 50 51 52 53 54 38 39 40 41 42 43 44 45; do echo "$model $task $run"; done
    done
  done
  for run in 1 2 3; do echo "qwen4:35b-a3b 26 $run"; done
}

stamp() { date +%H:%M:%S; }

units | while read -r model task run; do
  key="$model $task $run"
  file=${model//:/_}
  grep -qx "$key" "$DONE" && continue
  while true; do
    while [ -f "$PAUSE" ]; do sleep 15; done
    echo "$(stamp) start $key" >> "$LOG"
    rm -f "$S/one.jsonl" "$S/one.answers.jsonl"
    node "$S/trialout/test/bench/context-bench.js" --server http://192.168.75.1:1975 --model "$model" \
      --project . --tasks "$task" --runs 1 --mode edit --commands on --rename off --arm verify \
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
        IFS=: read -r src dst kind <<< "$pair"
        node -e '
          const fs = require("fs");
          const [file, out, run, kind] = process.argv.slice(1);
          if (!fs.existsSync(file)) process.exit(0);
          const lines = fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l))
            .filter((o) => kind === "all" || o.task !== undefined)
            .map((o) => { o.run = Number(run); return JSON.stringify(o); });
          fs.appendFileSync(out, lines.join("\n") + (lines.length ? "\n" : ""));
        ' "$S/$src" "$M/$dst" "$run" "$kind"
      done
      echo "$key" >> "$DONE"
      echo "$(stamp) done $key exit=$status" >> "$LOG"
      break
    fi
    echo "$(stamp) no line for $key exit=$status, waiting 10 min" >> "$LOG"
    sleep 600
  done
done
echo "$(stamp) sitting ended" >> "$LOG"
