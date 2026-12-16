#!/bin/sh
set -eu

cd "$(dirname "$0")"

for command in python3 node npm; do
  if ! command -v "$command" >/dev/null 2>&1; then
    echo "Missing required command: $command. Install Python 3 and Node.js (including npm) first." >&2
    exit 1
  fi
done

if [ ! -x .venv/bin/python ]; then
  echo "Creating Python virtual environment..."
  python3 -m venv .venv
fi

echo "Installing Python dependencies..."
.venv/bin/python -m pip install -r requirements.txt
echo "Installing JavaScript dependencies..."
npm ci
echo "Building the character sheet..."
npm run build
echo "Starting the app at http://127.0.0.1:${PORT:-5000} (press Ctrl+C to stop)."
exec .venv/bin/python app.py
