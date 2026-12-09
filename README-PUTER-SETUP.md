# DD AI Llama Setup

DD AI uses Meta Llama 4 Scout through OpenRouter for text chat and image understanding.

1. Create an OpenRouter API key at https://openrouter.ai/keys.
2. Run `bash start.sh` in this project folder.
3. Paste the key into the hidden Termux prompt.
4. Open http://127.0.0.1:3000.

The key is stored in the local `.env` file and is not sent to the browser. Do not share it. The app has no daily message counter, but provider quotas, availability and usage charges may apply. Image generation is not included in this configuration.
