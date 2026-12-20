#!/bin/bash
# Start Media Downloader and Converter in the background (no Terminal) and open it in the browser.
# Called by "Media Downloader and Converter.app"; safe to run again while it's already running.
DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$DIR" || exit 1
PORT=5005
URL="http://127.0.0.1:$PORT/"
LOG="$HOME/Library/Logs/Media Downloader and Converter.log"

# Apps started from the Dock get a bare PATH. Add the places uv, Deno, Node and
# Homebrew live so the YouTube helpers (Deno, the Node PO-token server) are found.
export PATH="$HOME/.local/bin:$HOME/.deno/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"

up() { curl -s -o /dev/null --max-time 1 "$URL"; }

if up; then
  open "$URL"            # already running: just bring the page up
  exit 0
fi

{
  echo
  echo "===== $(date) launch ====="

  # First launch (or requirements changed): build the environment quietly.
  if [ ! -x .venv/bin/python ] || [ requirements.txt -nt .venv/.deps-installed ]; then
    if [ ! -x .venv/bin/python ]; then
      if command -v uv >/dev/null 2>&1; then
        uv venv --python 3.12 .venv
      else
        for PY in python3.13 python3.12 python3.11 python3.10; do
          command -v "$PY" >/dev/null 2>&1 && "$PY" -m venv .venv && break
        done
      fi
    fi
    if command -v uv >/dev/null 2>&1; then
      uv pip install --python .venv/bin/python -r requirements.txt
    else
      .venv/bin/python -m pip install -r requirements.txt
    fi && touch .venv/.deps-installed
  fi
} >>"$LOG" 2>&1

if [ ! -x .venv/bin/python ]; then
  echo "Could not set up Python. Install uv or Python 3.10+ and try again." >&2
  exit 1
fi

# The app opens the browser itself once it's listening.
nohup .venv/bin/python app.py >>"$LOG" 2>&1 &

for _ in $(seq 1 60); do
  up && exit 0
  sleep 0.5
done
echo "The app didn't start. Details are in: $LOG" >&2
exit 1
