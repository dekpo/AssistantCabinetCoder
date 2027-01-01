#!/bin/bash
# Lot R6 (D-151): the measure of the fixes of D-150 point 8, in the product's own configuration:
# --mode edit --commands on --rename off --profiles on, traced, one run at a time, with the --step4
# words the panel passes since this lot (tolerant,bounded,left-out,whole-file,timed-out,step-reset;
# the hand-over follows the model's profile). The units are read from a file, one per line:
#   <model> <task> <run> <label> <arm> <r6 words or ->
# The lines go to $M/<model>.r6-<label>.jsonl, the traces to $M/traces/<model>/<label>/run<run>.
# A unit that gives no line twice is left out and logged; a run of more than 45 minutes is cut and
# left out. Stop by creating the PAUSE file.
# usage: drive-r6.sh <file of units> <folder of the compiled copy>
UNITS=$1
COPY=$2
S=$(dirname "$COPY")
M=/c/Users/elise/trials-measure/r6
REPO=/c/Users/elise/Documents/CURSOR/AssistantCabinetCoder
PAUSE=/c/Users/elise/trials-measure/PAUSE
SERVER=${SERVER:-http://192.168.75.1:1975}
DONE=$M/done.txt
LOG=$M/sitting.log
PANEL=tolerant,bounded,left-out,whole-file,timed-out,step-reset
LIMIT_S=2700
export NODE_PATH=$REPO/node_modules
mkdir -p "$M"
cd "$REPO" || exit 1
touch "$DONE"
stamp() { date +%H:%M:%S; }
status() { curl -s -m 8 "$SERVER/ide/v1/status"; }
echo "$(stamp) status before: $(status)" >> "$LOG"
echo "$(stamp) R6 sitting starts: $(basename "$UNITS")" >> "$LOG"

grep -v '^#' "$UNITS" | while read -r model task run label arm words; do
  [ -z "$model" ] && continue
  key="$model $task $run $label"
  file=${model//:/_}.r6-$label
  grep -qx "$key" "$DONE" && continue
  r6=()
  [ "$words" != "-" ] && r6=(--r6 "$words")
  tries=0
  while true; do
    while [ -f "$PAUSE" ]; do sleep 15; done
    echo "$(stamp) start $key" >> "$LOG"
    rm -f "$S/r6k.jsonl" "$S/r6k.answers.jsonl"
    traces=$M/traces/${model//:/_}/$label/run$run
    mkdir -p "$traces"
    node "$COPY/test/bench/context-bench.js" --server "$SERVER" --model "$model" \
      --project . --tasks "$task" --runs 1 --mode edit --commands on --rename off --arm "$arm" \
      --profiles on --step4 "$PANEL" "${r6[@]}" --trace "$traces" \
      --answers-file "$S/r6k.answers.jsonl" > "$S/r6k.jsonl" 2>> "$M/$file.err" < /dev/null &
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
    if grep -q '"task"' "$S/r6k.jsonl"; then
      for pair in "r6k.jsonl:$file.jsonl:task" "r6k.answers.jsonl:$file.answers.jsonl:all"; do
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
echo "$(stamp) status after: $(status)" >> "$LOG"
echo "$(stamp) R6 sitting ended: $(basename "$UNITS")" >> "$LOG"
