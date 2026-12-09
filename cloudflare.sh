#!/data/data/com.termux/files/usr/bin/bash
set -e
cd "$(dirname "$0")"
PORT="${PORT:-3000}"
if ! command -v cloudflared >/dev/null 2>&1; then
  echo "cloudflared is not installed. Install it in Termux, then run this script again."
  exit 1
fi
if ! curl -fsS "http://127.0.0.1:${PORT}/api/health" >/dev/null 2>&1; then
  echo "DD AI server is not responding on port ${PORT}."
  echo "Open another Termux session and run: cd ~/storage/downloads/DD_Maths_Help_AI && bash ./start.sh"
  exit 1
fi
echo "Starting HTTPS tunnel for DD AI on port ${PORT}..."
echo "Keep this session open. Cloudflare will print your https://....trycloudflare.com link below."
exec cloudflared tunnel --url "http://127.0.0.1:${PORT}"
