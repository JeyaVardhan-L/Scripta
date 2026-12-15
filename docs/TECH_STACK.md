# Scripta: how it is built

Revision notes for explaining the project: what each part is, why it was chosen, and what was hard.

## One-line pitch

Scripta is an Android app that turns voice notes into organised tasks and ideas. You speak, the phone transcribes the audio on the device, and an AI model sorts the text into tasks, calls, ideas and reminders. Everything syncs end-to-end encrypted to a website, using the user's own Google Drive (or a private GitHub repository) as storage.

## The pipeline, step by step

1. **Record**: `expo-audio` records to a file. You can start from the app, a home-screen widget, a long-press app shortcut or a Quick Settings tile.
2. **Transcribe on the device**: `whisper.rn` runs OpenAI's Whisper model (C++ whisper.cpp underneath) on the phone's CPU. Models are downloaded once (`tiny.en`, `base.en`, multilingual `base`). Audio never leaves the phone.
3. **Queue**: every recording becomes a *capture* row in SQLite with a status (pending, transcribed, sorted, failed). A failed step is retried later instead of losing the note. Work survives the app being killed.
4. **Sort with an LLM**: the transcript, plus a short list of the user's open items, is sent to an OpenAI-compatible chat API. The default is NVIDIA NIM (`nvidia/nemotron-3-ultra-550b-a55b`), and any provider with the same API works. A fallback provider is tried automatically on rate limits or outages.
5. **Parse and validate**: the model returns JSON, which is validated with **Zod**. Bad output is rejected, never trusted.
6. **Merge**: the result is applied as operations: *insert* a new item, or *duplicate* (the note updates an existing item, so nothing is created twice). The model sees existing items under short aliases (`e1`, `e2`), so it never handles real ids.
7. **Store**: items go into SQLite (`expo-sqlite`), and the UI updates.
8. **Sync**: the database is merged with an encrypted vault file in the user's Google Drive or private GitHub repo. The website reads the same file.

## Mobile app

| Thing | What | Why |
|---|---|---|
| Expo SDK 58 / React Native 0.88 | Cross-platform app framework in TypeScript | One codebase, fast iteration, cloud builds without Android Studio |
| Expo Router | File-based navigation (`src/app/`, each file is a screen) | Same mental model as Next.js; deep links work for free (`ideabucket://settings/speech`) |
| TypeScript (strict) | Typed JS | Catches bugs at compile time; shared types between app and website |
| expo-sqlite | Local SQL database | Offline-first: the app works with no internet; sync is extra |
| FlashList (Shopify) | Fast list rendering | Recycles rows; smooth scrolling with hundreds of items |
| Reanimated 4 + Gesture Handler | Animations and swipe gestures on the UI thread | Swipe to complete or trash without JS-thread jank |
| whisper.rn | On-device speech-to-text | Privacy (audio stays local), no per-minute cost, works offline |
| expo-secure-store | Android Keystore-backed storage | API keys and the sync token are encrypted at rest, never synced |
| expo-background-task | Periodic background work | Retries the queue and syncs while the app is closed |
| expo-notifications | Local notifications | Evening digest of what was captured |
| react-native-android-widget | Home-screen widget | One-tap record |
| Config plugins (`plugins/`) | Custom native code generated at build time | Quick Settings tile and app shortcut without hand-editing the `android/` folder (Continuous Native Generation) |
| In-app updater | Checks GitHub Releases, downloads the APK, opens the installer | Not on the Play Store, so the app updates itself |

## Website (`web/`)

| Thing | What | Why |
|---|---|---|
| Vite 8 + React 19 | Build tool and UI library | Fast builds; same language as the app |
| Shared `src/core` | The app's pure logic (encryption, merge, sorting) imported directly via an alias | One implementation, tested once, used by both |
| GitHub Pages | Static hosting | Free; the site has no server at all |
| react-force-graph-2d / d3-force | Graph of how items relate | Visual exploration on a big screen |
| motion, lenis | Animation, smooth scroll | Landing page polish |

The website has **no backend**. It talks to the GitHub API straight from the browser, using a token it received during pairing.

## Sync and security (the part interviewers like)

- **Storage**: a single file in the user's own cloud. Google Drive is the default: the hidden app folder, scope `drive.appdata`, which only this app can open and Google classes as non-sensitive. A private GitHub repo is the advanced option. Both implement one `RemoteStore` interface (`read`, `write` with a version), so the sync logic does not know which one it is using. No server of mine, so no hosting cost and I never hold user data.
- **Sign-in**: the phone uses Google's native account picker (`@react-native-google-signin`); the website uses Google Identity Services, which gives a one-hour access token in a popup.
- **Encryption**: XChaCha20-Poly1305 (authenticated encryption, from the audited `@noble/ciphers` library). It uses a 32-byte random key and a fresh 24-byte random nonce for every write. Google and GitHub only ever see ciphertext.
- **Pairing**: the phone shows a QR code containing the key (plus the account email for Drive, or a token for GitHub) in the URL **fragment** (`#pair=...`). Browsers never send the fragment to a server, so the key does not pass through GitHub Pages.
- **Concurrency**: optimistic locking. Every write names the version it read; if someone else wrote first, it is a conflict, and the client re-reads, merges and retries. GitHub enforces this itself (the file `sha`, 409/422). Drive has no compare-and-swap, so the app checks the head revision first; a write in the same instant can still overwrite, and the union merge puts the lost edit back on the next sync.
- **Merge rule**: per item, the newest edit wins. Deletions are kept as *tombstones* and win over edits, so a deleted item cannot come back from an old device.
- **Least privilege**: Drive access covers only the app's own hidden folder; a GitHub token is fine-grained, scoped to one repository with Contents read/write only.
- **Secrets**: the AI key never leaves the phone and is never synced or exported.

## Engineering practice

- **Tests**: Jest (`jest-expo`), 14 test files and about 100 tests. They cover encryption round-trips, merge rules, LLM output parsing, fallback logic, settings validation, and a swipe-config regression test.
- **CI/CD (GitHub Actions)**: every push to `main` builds a signed release APK, tags it `v0.4.N`, publishes a GitHub Release with notes from `RELEASE_NOTES.md`, and redeploys the website. Branch builds become pre-releases that the updater ignores.
- **Signing**: one keystore, stored as base64 in GitHub secrets. Losing it would mean users cannot update, so it is backed up.
- **Release rule**: a test APK is installed on a real phone over `adb` and tried by hand before merging. This rule came from a real bug (below).
- **Lint and types**: ESLint (expo config) plus `tsc --noEmit` on every change.

## Stories to tell (problems I actually solved)

1. **A release that broke scrolling.** The swipe library expects one gesture offset to be negative; I passed `+40`. That made every row grab touches instantly, so lists stopped scrolling. Development builds throw on this, but release builds don't check it, so it only showed up in production. Fix: correct sign, constants moved to one file, a regression test, and on-device testing before every release.
2. **Model not downloaded.** A user picked a Whisper model that was not downloaded yet, and transcription silently waited forever. Fix: fall back to any downloaded model and tell the user.
3. **LLM unreliability.** Models sometimes return broken JSON, over-split one thought into five items, or the API is rate-limited. Fixes: Zod validation, prompt rules against over-splitting, an automatic fallback provider, and a queue so nothing is lost.
4. **Renaming the repo.** The website path and update feed depend on the repo name. CI injects the name at build time (`GITHUB_REPOSITORY`, `PAGES_BASE`), so a rename needs no code change.

## Likely questions, short answers

- **Why on-device transcription?** Privacy, cost and offline use. The trade-off is speed and accuracy on cheap phones, so the user picks the model size.
- **Why not your own backend?** Zero cost and zero user data held by me. The trade-off: sync depends on the user having a Google (or GitHub) account.
- **How do you stop the LLM creating duplicates?** It sees the open items under aliases and can answer "duplicate of e3" instead of inserting.
- **What happens offline?** Recording, transcription and browsing all work. Sorting and sync wait in the queue.
- **How is the app updated without the Play Store?** It compares its version with the latest GitHub Release, downloads the APK and hands it to Android's installer. The same signing key makes it an update, not a new app.
- **What would you change?** An easier way to get an AI key, an iOS build, and moving sorting to an on-device model when phones can handle it.
