#!/usr/bin/env bash
# Wait for the handler's GET rejection. A connected gateway can still return 502.
set -euo pipefail
pid=${1:?Expected the local functions serve PID}
[[ "$pid" =~ ^[1-9][0-9]*$ ]] || exit 2
for attempt in {1..45}; do
  if ! kill -0 "$pid" 2>/dev/null; then
    echo "Local Edge stopped before readiness" >&2
    exit 1
  fi
  if status=$(curl -q --silent --noproxy '*' --max-time 3 --output /dev/null --write-out '%{http_code}' \
    http://127.0.0.1:54321/functions/v1/record-sale-transaction); then
    case "$status" in
      405) echo "Local sale handler rejected GET as expected (attempt $attempt)"; exit 0 ;;
      502|503|504) ;;
      *) echo "Unexpected sale handler GET status $status" >&2; exit 1 ;;
    esac
  fi
  sleep 2
done
echo "Local Edge readiness timed out (last status ${status:-unreachable})" >&2
exit 1
