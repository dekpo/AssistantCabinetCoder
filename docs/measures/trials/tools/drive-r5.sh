#!/bin/bash
# Lot R5, the night measure (1 January 2027, the owner's leave given in the lot's first message):
# the 13 tasks under --arm verify --profiles on, --mode edit --commands on --rename off, traced, one
# run at a time. "before" has no --step4 word, "after" has the seven of D-149. Round 1 of
# coder-compact and coder-mini (before, then after), round 2 the same, then qwen4:35b-a3b (the model
# behind coder-xl, which this server does not list under that alias), one round before and after.
# A unit that gives no line twice is left out and logged; a run of more than 45 minutes is cut and
# left out. Stop by creating the PAUSE file.
S=/c/Users/elise/AppData/Local/Temp/claude/s/475042613457/scratchpad
M=/c/Users/elise/trials-measure/r5
REPO=/c/Users/elise/Documents/CURSOR/AssistantCabinetCoder
PAUSE=/c/Users/elise/trials-measure/PAUSE
DONE=$M/done.txt
LOG=$M/sitting.log
TASKS=${TASKS:-"50 51 52 53 54 38 39 40 41 42 43 44 45"}
AFTER=tolerant,bounded,left-out,whole-file,timed-out,hand-over,step-reset
LIMIT_S=2700
export NODE_PATH=$REPO/node_modules
mkdir -p "$M"
cd "$REPO" || exit 1
touch "$DONE"
stamp() { date +%H:%M:%S; }
echo "$(stamp) status before: $(curl -s -m 8 http://192.168.75.1:1975/ide/v1/status)" >> "$LOG"
echo "$(stamp) R5 night sitting starts" >> "$LOG"

units() {
  for run in 1 2; do
    for cfg in before after; do
      for model in coder-compact coder-mini; do
        for task in $TASKS; do echo "$model $task $run $cfg"; done
      done
    done
  done
  for cfg in before after; do
    for task in $TASKS; do echo "qwen4:35b-a3b $task 1 $cfg"; done
  done
}

units | while read -r model task run cfg; do
  key="$model $task $run $cfg"
  file=${model//:/_}.r5-$cfg
  grep -qx "$key" "$DONE" && continue
  step4=()
  [ "$cfg" = after ] && step4=(--step4 "$AFTER")
  tries=0
  while true; do
    while [ -f "$PAUSE" ]; do sleep 15; done
    echo "$(stamp) start $key" >> "$LOG"
    rm -f "$S/r5k.jsonl" "$S/r5k.answers.jsonl"
    traces=$M/traces/${model//:/_}/$cfg/run$run
    mkdir -p "$traces"
    node "$S/r5/out/test/bench/context-bench.js" --server http://192.168.75.1:1975 --model "$model" \
      --project . --tasks "$task" --runs 1 --mode edit --commands on --rename off --arm verify \
      --profiles on "${step4[@]}" --trace "$traces" \
      --answers-file "$S/r5k.answers.jsonl" > "$S/r5k.jsonl" 2>> "$M/$file.err" < /dev/null &
    pid=$!
    winpid=$(cat /proc/$pid/winpid 2>/dev/null)
    cut=0
    began=$(date +%s)
    while kill -0 $pid 2>/dev/null; do
      if [ -f "$PAUSE" ]; then
        taskkill //PID "$winpid" //T //F > /dev/null 2>&1
        cut=1
        echo "$(stamp) paused, run cut: $key" >> "$LOG"
        break
      fi
      if [ $(($(date +%s) - began)) -gt $LIMIT_S ]; then
        taskkill //PID "$winpid" //T //F > /dev/null 2>&1
        cut=2
        echo "$(stamp) cut after 45 minutes, left out: $key" >> "$LOG"
        break
      fi
      sleep 5
    done
    wait $pid 2>/dev/null
    status=$?
    if [ $cut -eq 1 ]; then continue; fi
    if [ $cut -eq 2 ]; then break; fi
    if grep -q '"task"' "$S/r5k.jsonl"; then
      for pair in "r5k.jsonl:$file.jsonl:task" "r5k.answers.jsonl:$file.answers.jsonl:all"; do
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
echo "$(stamp) R5 night sitting ended" >> "$LOG"
