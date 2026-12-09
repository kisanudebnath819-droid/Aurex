#!/data/data/com.termux/files/usr/bin/bash
set -e
cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js is missing. Install it first: pkg install nodejs-lts"
  exit 1
fi

if [ ! -f .env ]; then cp .env.example .env; fi

# Install server dependencies on first run (or if node_modules is incomplete).
if [ ! -d node_modules/nodemailer ] || [ ! -d node_modules/firebase-admin ]; then
  echo "Installing required DD AI packages..."
  if ! npm install --no-audit --no-fund; then
    echo "Package installation failed. Check your internet connection and run: npm install"
    exit 1
  fi
fi

set_env_value() {
  KEY="$1" VALUE="$2" node -e '
    const fs = require("fs");
    const file = ".env";
    const key = process.env.KEY;
    const value = process.env.VALUE || "";
    let lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
    const index = lines.findIndex(line => line.trim().startsWith(key + "="));
    const replacement = key + "=" + value;
    if (index >= 0) lines[index] = replacement;
    else lines.push(replacement);
    fs.writeFileSync(file, lines.filter((line, i, all) => i < all.length - 1 || line !== "").join("\n") + "\n");
  '
}

if ! grep -q '^OPENROUTER_API_KEY=.' .env; then
  echo "DD AI uses Meta Llama 4 Scout for chat + image vision through OpenRouter."
  echo "Create an API key at https://openrouter.ai/keys"
  printf "OpenRouter API key (hidden input): "
  read -r -s OPENROUTER_KEY
  echo
  if [ -n "$OPENROUTER_KEY" ]; then set_env_value OPENROUTER_API_KEY "$OPENROUTER_KEY"; fi
  unset OPENROUTER_KEY
fi

if ! grep -q '^OPENROUTER_API_KEY=.' .env; then
  echo "No Llama API key configured. Add OPENROUTER_API_KEY to .env."
  exit 1
fi

echo "Starting DD AI USER with Meta Llama 4 Scout (chat + image vision)..."
node server.js
