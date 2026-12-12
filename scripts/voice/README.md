# Supertonic 3 F1 voice pack

Run commands from the repository root in PowerShell. Use the existing external
Supertonic environment (onnxruntime **1.20.1** on this PC). No npm install is
needed. Do not copy its model or venv into this repository.

```powershell
node scripts/voice/collect-lines.mjs
& 'C:\Users\user\AppData\Local\Temp\claude\s\235330829839\scratchpad\tts\supertonic-code\.venv\Scripts\python.exe' scripts/voice/generate.py --supertonic-dir 'C:\Users\user\AppData\Local\Temp\claude\s\235330829839\scratchpad\tts\supertonic-code' --limit 10
# After listening to the sample, run without --limit to complete the pack.
```

The collector uses the already installed esbuild/Rollup parser to read JS/JSX
strings, including static templates, excluding `src/teacher/`. It also imports
data modules and enumerates company/start time/default routine/support/stage
briefings, coach ladders, route announcements and feedback combinations.
Browser-dependent imports are reported and skipped. New dynamic text builders
should be enumerated here or captured via the development miss log.

`lines.json` contains `counts` and `lines: [{ key, text, count }]`. Every utterance
is split with the app's `splitSubtitle` at 44, 36 and 30 characters. `key` uses
the same `voiceKey` as the player; `text` is the generation-only pronunciation
input. `count` counts occurrences across extraction/enumeration and all three
split sizes, **not actual student usage frequency**. Source extraction is
pragmatic and may include a few labels. Dynamic texts and combined utterances
can exceed the static extraction limit of 120 characters.

The generator loads the ONNX model and F1 style once, with language `ko`, speed
1.0 and 8 steps. It writes mono 22.05 kHz files into `public/voice/f1/`, using
the first 12 hex characters of SHA-1 of the UTF-8 **key**. It probes MP3 support
in soundfile/libsndfile, then OGG/Vorbis, then uses standard-library 16-bit WAV.
The selected format is printed. Peak normalization targets -1 dBFS before lossy
encoding. The model stays outside the repo.

`manifest.json` maps normalized keys to filenames and records
`voice: 'supertonic3-F1'`, `license: 'OpenRAIL-M'`, `version: 1`.
Completed files are reused, including when resuming an interrupted run.
`--limit N` limits **new synthesis**, preserving existing manifest entries;
`--limit 0` only rebuilds the manifest from existing files. Each completed file
and manifest update is written atomically. If pronunciation rules change for
an existing key, remove that key's audio file and rerun to regenerate it.

The final output reports new/existing files, total audio MiB, collected-key
coverage and enumeration-weighted coverage. Full collection coverage does not
guarantee all runtime text: teacher customizations, nicknames, arbitrary clock
values, and newly added expressions can still use device TTS. Files are
ordinary Vite public assets; include them and the manifest in the build.

The player checks the pack only for the student's `sensory.voice: 'ai'`
(default). `device` uses the existing browser TTS. Existing `audioMap[id]`
recordings keep their priority. A missing manifest/key, network failure or
audio playback failure falls back to the device voice. Muting and on-demand
speech keep their existing behavior. Reload the app after generating a pack:
the manifest is fetched once per page load, with a 3-second network timeout.

## Capture missing chunks

In a Vite development session, exercise the app using the AI voice with audio
enabled. Missing chunks are saved uniquely (up to 500) in localStorage, even
if storage was unavailable earlier. In browser DevTools Console:

```js
copy(JSON.stringify(JSON.parse(localStorage.getItem('haessal-voice-misses') || '[]'), null, 2))
```

Paste that JSON array into `scripts/voice/lines-extra.json` (UTF-8). Keep earlier
entries when adding another exported list. Run the collector again; it merges
and splits these texts with the rest. Run the generator again to fill only
missing audio. After exporting, optionally reset the development log:

```js
localStorage.removeItem('haessal-voice-misses')
```

## Pronunciation review

`cleanForSpeech` removes emoji in its existing ranges and replaces middle dots
with commas, but does not read digits. `voiceSpeechText` changes generation
input only: `200번` → `이백 번`, `510번` → `오백십 번`, `70-1번` →
`칠십 다시 일 번`, `8:20` → `여덟 시 이십 분`, `09:00` → `아홉 시`,
and numeric minutes/seconds/won to Sino-Korean readings. Times use a 12-hour
spoken clock, matching Korean usage; the displayed/key text is unchanged.

Listen to a small generation first, especially bus identifiers, stop/company
proper names, job names with parentheses, counters such as `3가지`, and any
custom names. No synthesized audio has been generated or listened to as part
of this code change, so auditory quality and final compressed size remain to
be checked on the synthesis PC. Until generation, pack coverage is 0% and the
browser voice remains the fallback.
