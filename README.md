# DD AI USER — Meta Llama Chat + Image Vision

- Main model: Meta Llama 4 Scout via OpenRouter.
- Supports text chat and image understanding (upload a photo or screenshot and ask a question).
- Image generation is intentionally not part of this configuration.
- The old 200-message app-side daily credit limit/display has been removed.

## Setup

Create an OpenRouter API key at https://openrouter.ai/keys. From Termux home storage, run:

```bash
cd ~/ddai_run/ddai_work/DD_Maths_Help_AI
bash start.sh
```

Enter the key at the hidden prompt. Then open http://127.0.0.1:3000. Keep Termux running.

The default model is `meta-llama/llama-4-scout`, which accepts text and image input. The app itself does not impose a daily message cap, but OpenRouter/provider rate limits, availability and usage charges still apply. Unlimited use cannot be guaranteed. Keep `.env` private and never publish your API key.
