<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/header-dark.png">
  <img alt="Scripta: spoken words fly away, written ones stay." src="docs/header-light.png" width="100%">
</picture>

<br>

[**Download for Android**](https://github.com/JeyaVardhan-L/Scripta/releases/latest)
&nbsp;·&nbsp;
[Website](https://jeyavardhan-l.github.io/Scripta/)
&nbsp;·&nbsp;
[Features](https://jeyavardhan-l.github.io/Scripta/features.html)
&nbsp;·&nbsp;
[Privacy](https://jeyavardhan-l.github.io/Scripta/privacy.html)

</div>

<br>

Tap, speak, leave. Scripta turns a spoken thought into a written one: your phone transcribes it, an AI model sorts it into short items (tasks, calls, things to delegate, ideas, things to learn, things to remember), and everything stays in sync with your computer, encrypted.

When the same thought comes back, it joins the item you already have (×2, ×3) instead of making a duplicate.

## How it works

1. **Record.** One tap in the app, from the home-screen widget, the long-press app shortcut or the Quick Settings tile. Recording stops by itself after a few seconds of silence, and the audio is saved to the phone straight away, so a thought is never lost, even offline.
2. **Transcribe on the device.** Whisper runs on your phone. The audio is never uploaded.
3. **Sort.** An AI model of your choice reads the text only and returns the items. Anything that fails waits in a queue and retries by itself.
4. **Sync.** Your notes are encrypted on the phone and kept in your Google Drive (or a private GitHub repository). The website opens the same notes on a computer.

## Features

- **Capture:** a rolling waveform while you speak, auto-stop on silence, offline queue with retry and backoff.
- **Items:** grouped by type, with a ×N badge for recurring thoughts. Swipe to finish or trash, with Undo. Open an item to edit it or read what you originally said.
- **Views and filters:** Today, This week, Recurring and By person, plus search.
- **Evening digest:** a notification at a time you choose, with the day's counts and the top recurring item.
- **Re-sort:** export everything for a bigger AI (ChatGPT, Claude, Gemini), paste its answer back, and the old items go to the trash. Or sort a single recording again.
- **Trash and backup:** restore deleted items, export or import everything as one file.
- **Website:** Today, All, Graph (items connected by person, wording and time), Trash and re-sort, with guides for each page.
- **Updates:** Settings → Updates checks GitHub Releases and installs the new APK.

## Install

1. Open the [latest release](https://github.com/JeyaVardhan-L/Scripta/releases/latest) on your Android phone and download `idea-bucket-<version>.apk`.
2. Open the file. If Android blocks it, allow your browser or file manager to **Install unknown apps**, then open it again.
3. Later versions install over the old one and keep your data, because every release is signed with the same key.

Needs a 64-bit ARM Android phone, which covers almost every phone from the last several years.

## First run

The app opens with a short setup guide. In short:

1. **Speech model.** Settings → Speech: download `base.en` (about 142 MB, English) or `tiny.en` (about 75 MB, faster). `base` handles other languages. Use Wi-Fi. Anything you record before the download finishes waits in the queue.
2. **AI key.** Settings → AI provider: paste your key, then **Test connection**. The default is NVIDIA NIM, which offers a free key at build.nvidia.com. The key is kept in Android's secure storage, is never synced or exported, and never leaves the phone except to reach your provider.
3. **Sync (optional).** Settings → Sync → **Sign in with Google**. Then open the pairing link on your computer and sign in with the same account. Scripta asks only for its own hidden Drive folder and cannot see your other files.

Prefer GitHub? Under **Use a GitHub repository instead**, make an empty private repository and a fine-grained token for just that repository with *Contents: Read and write*.

## AI providers

Any OpenAI-compatible `/chat/completions` endpoint works. Pick a preset or type your own base URL and model. You can also add a fallback provider that takes over when the first one is rate-limited or down.

| Provider | Base URL | Example model |
|---|---|---|
| NVIDIA NIM (default) | `https://integrate.api.nvidia.com/v1` | `nvidia/nemotron-3-ultra-550b-a55b` |
| Groq | `https://api.groq.com/openai/v1` | `llama-3.3-70b-versatile` |
| OpenRouter | `https://openrouter.ai/api/v1` | `meta-llama/llama-3.3-70b-instruct` |
| Google Gemini | `https://generativelanguage.googleapis.com/v1beta/openai` | `gemini-2.5-flash` |
| Local (Ollama, LM Studio) | `http://<your-pc-ip>:11434/v1` | any instruct model |

Model names change, so check your provider's list.

## Privacy

- Audio stays on the phone and is deleted after 7 days by default (you choose; 0 keeps it). Audio that hasn't been transcribed is never deleted.
- Only the text of a recording, plus the short text of your open items so duplicates can be spotted, goes to the AI provider you picked.
- Sync is end-to-end encrypted with XChaCha20-Poly1305. The key is made on your phone and travels to your computer inside the pairing link's `#` fragment, which browsers never send to any server. Google and GitHub only ever hold ciphertext.
- No accounts with us, no server of ours, no analytics, no ads. Read the full [privacy policy](https://jeyavardhan-l.github.io/Scripta/privacy.html).

## Development

```bash
npm ci
npm run typecheck && npm run lint && npm test
npx expo prebuild --platform android      # generates ./android (not committed)
cd android && ./gradlew assembleRelease   # set IB_KEYSTORE_* to sign with your own key
```

Website: `cd web && npm ci && npm run dev`. It reuses the app's pure logic from `src/core` through the `@core` alias.

**Stack:** Expo SDK 58 (development build, not Expo Go), React Native 0.88, TypeScript, expo-router, whisper.rn, expo-sqlite, expo-secure-store, zod. The website is Vite and React on GitHub Pages.

**Layout:**

- `src/core/`: pure logic with unit tests (prompt, parsing and repair, merge planner, queue, sync, encryption, graph, re-sort)
- `src/db/`: SQLite schema, migrations and repository
- `src/services/`: recording, Whisper, the queue runner, sync, notifications, background task, updater
- `src/app/`: screens
- `plugins/`: config plugins for the app shortcut, Quick Settings tile and release build
- `web/`: the website
- `.github/workflows/`: Android release and website deploy

**Releases.** Every push to `main` builds a signed APK and publishes it as `v0.<phase>.<run>`; branches named `v2-*` publish pre-releases, which the in-app updater ignores. Changes under `web/` or `src/core/` redeploy the website. CI signs with the repository secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` and `ANDROID_KEY_PASSWORD`. Keep a private copy of that key: a different one would stop new versions installing over existing ones.

**Google sign-in for your own build.** Create a Google Cloud project, enable the Drive API, add an Android OAuth client (package name and signing SHA-1) and a Web OAuth client (authorised origin = your website), and put the Web client id in `src/core/google.ts`. Left empty, the app offers GitHub sync only.

**Assets.** Icons come from `src/core/logo.ts` (`npx tsx scripts/make-icons.ts`), the cloth texture from `scripts/make-texture.ts`, and the header above from `scripts/make-readme-header.ts`. The design notes are in [docs/DESIGN.md](docs/DESIGN.md).
