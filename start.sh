#!/usr/bin/env bash
# Launches both the Flask backend (:5001) and the Next.js frontend (:3000).
# Press Ctrl-C to stop both.

set -e
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

cleanup() {
  echo "Stopping..."
  jobs -p | xargs -I {} kill {} 2>/dev/null || true
  wait 2>/dev/null || true
}
trap cleanup EXIT INT TERM

echo "Starting Flask backend on http://localhost:5001 ..."
(cd "$DIR/backend" && python3 app.py) &

echo "Starting Next.js frontend on http://localhost:3000 ..."
(cd "$DIR/frontend" && npm run dev) &

echo
echo "Both servers starting. Open http://localhost:3000 once Next.js reports ready."
echo "Press Ctrl-C to stop."
wait
