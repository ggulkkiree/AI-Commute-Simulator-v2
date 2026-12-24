# Supertonic 3 F1 voice pack

Run commands from the repository root in PowerShell. The tool lives outside the
repository, in a folder that is not cleaned up (downloaded again on 2026-12-24
from huggingface.co/Supertone/supertonic-3, all files checked against the
published sha256; the code repository is archived):

- `C:\Users\user\Projects\voice-tool-supertonic3\supertonic-code` — code, and the model in `assets`
- `C:\Users\user\Projects\voice-tool-supertonic3\venv` — Python with onnxruntime **1.20.1**, numpy, soundfile

No npm install is needed. Do not copy the model or venv into this repository.

```powershell
node scripts/voice/collect-lines.mjs
$v = 'C:\Users\user\Projects\voice-tool-supertonic3'
& "$v\venv\Scripts\python.exe" scripts/voice/generate.py --supertonic-dir "$v\supertonic-code" --limit 10
# After listening to the sample, run without --limit to complete the pack.
```

For many missing lines, run four parts at the same time in four windows
(`--shard 0/4 --threads 3` … `--shard 3/4 --threads 3`, about 1.3 lines a second
together), then once `--limit 0` to write the manifest. Collect the lines again
only after the manifest is written.

Files for lines the game no longer says stay in the folder until they are
removed. On 2026-12-24 the 2,787 unused files (85 MB) were deleted: every entry
in `manifest.json` is now a line in `lines.json`.

## Chunks and sentences

A subtitle chunk plays its own file if there is one. Otherwise the player looks
up each sentence of the chunk and plays the files one after another
(`voiceParts`). Only when a sentence has no file does the whole chunk use the
device voice. The collector follows the same rule, so it asks for new files
sentence by sentence: names, numbers and times are not multiplied with each
other. A key and the same key without its final period are one file.

The collector uses the already installed esbuild/Rollup parser to read JS/JSX
strings, including static templates, excluding `src/teacher/`. It also imports
data modules and enumerates company/start time/default routine/support/stage
briefings, coach ladders, route announcements and feedback combinations.
Browser-dependent imports are reported and skipped. New dynamic text builders
should be enumerated here or captured via the development miss log.

`lines.json` contains `counts` and `lines: [{ key, text, count }]`. Every utterance
is split with the app's `subtitleChunks` for the three text sizes. `key` uses
the same `voiceKey` as the player; `text` is the generation-only pronunciation
input. `count` counts occurrences across extraction/enumeration and all three
split sizes, **not actual student usage frequency**. Source extraction is
pragmatic and may include a few labels. Dynamic texts and combined utterances
can exceed the static extraction limit of 120 characters.

The generator loads the ONNX model and F1 style once, with language `ko`, speed
1.0 and 8 steps. It writes mono 22.05 kHz files into `public/voice/f1/`, using
the first 12 hex characters of SHA-1 of the UTF-8 **key**. It probes MP3 support
in soundfile/libsndfile, then OGG/Vorbis, then uses standard-library 16-bit WAV.
The model leaves about half a second of silence on both sides; new files keep
0.1 s before and 0.3 s after the speech.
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
the manifest is fetched once per page load. If it takes longer than 3 seconds the
current line uses the device voice and the pack is used as soon as it arrives.

## Capture missing chunks

In a Vite development session, exercise the app using the AI voice. With
`?mute` in the address nothing is played, and every line that has no voice in
any of the three text sizes is still logged, so many plays can be run silently.
Missing lines are saved uniquely (up to 3000) in localStorage, even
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
and numeric minutes/seconds/won to Sino-Korean readings (`10500원` → `만 오백
원`). Counted things use native numbers: `3번 더` → `세 번 더`, `2개` → `두 개`,
`1번째` → `첫 번째`. Quote marks are left out because they make the voice
20–30% faster (measured 2026-12-24). Times use a 12-hour
spoken clock, matching Korean usage; the displayed/key text is unchanged.

Listen to a small generation first, especially bus identifiers, stop/company
proper names, job names with parentheses, counters such as `3가지`, and any
custom names. The files made on 2026-12-24 were checked by measuring length,
speed, pitch and silence, not by listening. Amounts that can grow without
limit (savings), names the teacher types, and leaving times of routines that
differ from the default students still use the device voice.
