# Voice oracle

Install `await page.addInitScript({path: 'tools/voice-probe.js'})` before `page.goto`.
Set `window.oracleFrame` in the guest iframe (original) or the game page (native).
The probe copies the current value at each event. Without a clock it records `null`.
Read `window.oracleVoices` there before exit removes the iframe, or listen to `page.on('console', ...)`.
Each entry has `{kind, frame, name, path}`; the console prints `kind frame name`.

| Kind | Observation |
|---|---|
| `S8B_OPEN` | Wine's `CreateFileW` returned a valid handle for this S8B. The probe pairs the call and return by Wine thread. |
| `AUDIO_VOICE` | Native `Audio.voice` started a call, including calls that reuse a cached buffer. |
| `S8B_REQUEST` | Native code called `fetch` for an S8B under `/gamedata/`. It need not reach the network. |

For native Vite runs, use the `audio.ts` Playwright route in `tools/voice-route.mjs` before navigation.
It appends `window.oracleHookVoice(Audio.prototype)` to the browser response before the startup voice.
For an already loaded bundle, `window.oracleHookVoice(window.carbou.audio)` captures **subsequent** calls only. Install once.

The original uses `WINEDEBUG=fixme-all,+file` inside the normal Boxedwine launch. This adds tracing overhead.
The probe ignores path lookups, reads and failed opens. A successful preload is still an open.
For example, the original opens `RADIO1.S8B` before the door tap. That does not establish that the radio played.
An open from an API that bypasses `CreateFileW` is outside the probe's coverage.

Run `node tools/voice-route.mjs original` and `node tools/voice-route.mjs native`.
Both tap the cockpit door and verify `KADQU01.S8B`. The reports and screenshots are in `screenshots/m1b-voices/`.
Their smoke-test clock counts browser animation frames from page load. Compare events against the input in the same run;
the frame numbers are not synchronized game ticks, and these checks do not measure audible onset.
