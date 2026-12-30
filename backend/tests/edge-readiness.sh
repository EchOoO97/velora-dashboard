#!/usr/bin/env bash
# Test only the startup gate, with simulated gateway replies and no network.
set -euo pipefail
probe="$(dirname "$0")/../scripts/wait-for-local-edge.sh"
curl() {
  [[ "${!#}" == http://127.0.0.1:54321/functions/v1/record-sale-transaction ]] || exit 9
  local values
  read -ra values <<< "$STAGES"
  printf '%s' "${values[attempt-1]:-502}"
}
sleep() { :; }
export -f curl sleep
result=$(STAGES="502 503 504 405" bash "$probe" "$$")
[[ "$result" == *"attempt 4"* ]]
for code in 200 302 401 403 500; do
  if result=$(STAGES="$code 405" bash "$probe" "$$" 2>&1); then exit 1; fi
  [[ "$result" == *"status $code"* ]]
done
if result=$(STAGES="502" bash "$probe" "$$" 2>&1); then exit 1; fi
[[ "$result" == *"timed out"* ]]
if result=$(STAGES="405" bash "$probe" 99999999 2>&1); then exit 1; fi
[[ "$result" == *"stopped"* ]]
echo "PASS local Edge readiness gate, transient failures, unexpected statuses, timeout and dead PID"
