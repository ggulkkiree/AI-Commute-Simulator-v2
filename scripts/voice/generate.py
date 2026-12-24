"""Generate the F1 voice pack. Run with the existing external Supertonic venv."""
import argparse
import hashlib
import io
import json
from pathlib import Path
import sys
import time
import wave


ROOT = Path(__file__).resolve().parents[2]
SAMPLE_RATE = 22050


def write_manifest(output, manifest):
    temporary = output / "manifest.json.tmp"
    temporary.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    for _ in range(20):
        try:
            temporary.replace(output / "manifest.json")
            return
        except PermissionError:  # A running dev server can keep the old file open: it cannot be swapped, only rewritten.
            time.sleep(0.1)
    (output / "manifest.json").write_text(temporary.read_text(encoding="utf-8"), encoding="utf-8")
    temporary.unlink()


def choose_encoder(np):
    """Probe the installed libsndfile, not just its advertised format list."""
    try:
        import soundfile as sf
        for extension, fmt, subtype in [("mp3", "MP3", None), ("ogg", "OGG", "VORBIS")]:
            try:
                sf.write(io.BytesIO(), np.zeros(SAMPLE_RATE // 5, dtype=np.float32),
                         SAMPLE_RATE, format=fmt, subtype=subtype)

                def write_audio(filename, audio, fmt=fmt, subtype=subtype):
                    sf.write(str(filename), audio, SAMPLE_RATE, format=fmt, subtype=subtype)

                return extension, write_audio
            except (RuntimeError, ValueError, TypeError) as error:
                print(f"{fmt} unavailable: {error}")
    except ImportError:
        print("soundfile unavailable; using standard-library WAV writer.")

    def write_wav(filename, audio):
        pcm = np.rint(np.clip(audio, -1, 1) * 32767).astype("<i2")
        with wave.open(str(filename), "wb") as target:
            target.setnchannels(1)
            target.setsampwidth(2)
            target.setframerate(SAMPLE_RATE)
            target.writeframes(pcm.tobytes())

    return "wav", write_wav


def trim_silence(np, audio, rate, lead=0.1, tail=0.3):
    """Cut the model's long silence (~0.5 s each side) so speech starts right after a press."""
    window = max(1, int(rate * 0.01))
    level = np.sqrt(np.convolve(audio * audio, np.ones(window) / window, mode="same"))
    voiced = np.flatnonzero(level > 0.012 * float(np.max(np.abs(audio))))
    if not voiced.size:
        return audio
    start = max(0, voiced[0] - int(rate * lead))
    end = min(audio.size, voiced[-1] + int(rate * tail))
    audio = audio[start:end].copy()
    fade = min(int(rate * 0.008), audio.size // 2)
    audio[:fade] *= np.linspace(0, 1, fade, dtype=np.float32)
    audio[-fade:] *= np.linspace(1, 0, fade, dtype=np.float32)
    return audio


def limit_threads(count):
    """Let several shards share the CPU instead of each taking every core."""
    import onnxruntime as ort
    options = ort.SessionOptions

    def limited():
        value = options()
        value.intra_op_num_threads = count
        value.inter_op_num_threads = 1
        return value

    ort.SessionOptions = limited


def prepare_audio(np, audio, source_rate):
    audio = np.asarray(audio, dtype=np.float32).reshape(-1)
    if not audio.size or not np.isfinite(audio).all():
        raise ValueError("Supertonic returned empty or non-finite audio")
    if source_rate != SAMPLE_RATE:
        # Small windowed-sinc low-pass before downsampling; no scipy dependency.
        if source_rate > SAMPLE_RATE:
            positions = np.arange(-32, 33)
            cutoff = SAMPLE_RATE / source_rate * 0.45
            kernel = 2 * cutoff * np.sinc(2 * cutoff * positions) * np.hamming(65)
            kernel /= kernel.sum()
            audio = np.convolve(np.pad(audio, (32, 32), mode="edge"), kernel, mode="valid")
        length = max(1, round(audio.size * SAMPLE_RATE / source_rate))
        audio = np.interp(np.arange(length) * source_rate / SAMPLE_RATE,
                          np.arange(audio.size), audio).astype(np.float32)
    peak = float(np.max(np.abs(audio)))
    if peak < 1e-8:
        raise ValueError("Supertonic returned silent audio")
    audio = trim_silence(np, audio, SAMPLE_RATE)
    return audio * (10 ** (-1 / 20) / peak)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--supertonic-dir", required=True, type=Path,
                        help="External supertonic-code directory (contains py/ and assets/)")
    parser.add_argument("--limit", type=int, help="Maximum number of NEW chunks to synthesize")
    parser.add_argument("--shard", default="0/1", help="K/N: make only every Nth missing chunk, starting at K. Run N shards at once, then --limit 0 once")
    parser.add_argument("--threads", type=int, default=0, help="CPU threads for this process (0: all)")
    args = parser.parse_args()
    shard, shards = (int(value) for value in args.shard.split("/"))
    if not 0 <= shard < shards:
        parser.error("--shard must be K/N with 0 <= K < N")
    if args.limit is not None and args.limit < 0:
        parser.error("--limit must be nonnegative")
    source = json.loads((Path(__file__).with_name("lines.json")).read_text(encoding="utf-8-sig"))
    lines = source["lines"]
    if not all(isinstance(line.get("key"), str) and line["key"]
               and isinstance(line.get("text"), str) and line["text"] for line in lines):
        raise ValueError("lines.json must contain nonempty key/text strings; run collect-lines.mjs")
    output = ROOT / "public" / "voice" / "f1"
    output.mkdir(parents=True, exist_ok=True)
    manifest_path = output / "manifest.json"
    previous = json.loads(manifest_path.read_text(encoding="utf-8")) if manifest_path.exists() else {}
    if previous and (previous.get("voice") != "supertonic3-F1" or previous.get("version") != 1):
        raise ValueError("Existing manifest uses a different voice/version; move it aside first")
    # Restore all valid entries, including chunks outside this --limit run.
    existing = {}
    for key, filename in previous.get("files", {}).items():
        stem = hashlib.sha1(key.encode("utf-8")).hexdigest()[:12]
        if filename in [f"{stem}.{ext}" for ext in ("mp3", "ogg", "wav")]:
            target = output / filename
            if target.is_file() and target.stat().st_size > 0:
                existing[key] = filename
    manifest = {"version": 1, "voice": "supertonic3-F1", "license": "OpenRAIL-M", "files": existing}
    pending = []
    stems = {}
    for line in lines:
        key = line["key"]
        stem = hashlib.sha1(key.encode("utf-8")).hexdigest()[:12]
        if stem in stems and stems[stem] != key:
            raise ValueError(f"12-digit SHA-1 collision: {stem}")
        stems[stem] = key
        if key in existing:
            continue
        # Recover an audio file written just before an interrupted manifest save.
        found = next((f"{stem}.{ext}" for ext in ("mp3", "ogg", "wav")
                      if (output / f"{stem}.{ext}").is_file() and (output / f"{stem}.{ext}").stat().st_size > 0), None)
        if found:
            existing[key] = found
        else:
            pending.append((line, stem))
    selected = pending[shard::shards]
    selected = selected if args.limit is None else selected[:args.limit]
    if shards == 1:  # Shards only write audio files; the last --limit 0 run collects them.
        write_manifest(output, manifest)
    generated = 0
    if selected:
        supertonic = args.supertonic_dir.resolve()
        for required in [supertonic / "py" / "helper.py", supertonic / "assets" / "onnx" / "tts.json",
                         supertonic / "assets" / "voice_styles" / "F1.json"]:
            if not required.is_file():
                parser.error(f"Missing Supertonic asset: {required}")
        sys.path.insert(0, str(supertonic / "py"))
        import numpy as np
        if args.threads:
            limit_threads(args.threads)
        from helper import load_text_to_speech, load_voice_style

        extension, write_audio = choose_encoder(np)
        print(f"Output: mono {extension.upper()}, {SAMPLE_RATE} Hz; peak -1 dBFS before encoding.")
        # Load ONNX sessions and F1 exactly once. No model assets enter the repo.
        tts = load_text_to_speech(str(supertonic / "assets" / "onnx"), use_gpu=False)
        style = load_voice_style([str(supertonic / "assets" / "voice_styles" / "F1.json")])
        for index, (line, stem) in enumerate(selected, 1):
            filename = f"{stem}.{extension}"
            temporary = output / f"{stem}.tmp.{extension}"
            try:
                wav, duration = tts(line["text"], "ko", style, total_step=8, speed=1.0)
                samples = int(tts.sample_rate * duration[0].item())
                audio = prepare_audio(np, wav[0, :samples], tts.sample_rate)
                write_audio(temporary, audio)
                temporary.replace(output / filename)
            finally:
                temporary.unlink(missing_ok=True)
            existing[line["key"]] = filename
            generated += 1
            if shards == 1:
                write_manifest(output, manifest)  # Each completed chunk survives interruption.
            print(f"[{index}/{len(selected)}] {filename}: {line['key']}")
    total_bytes = sum((output / file).stat().st_size for file in set(existing.values()))
    covered = sum(line["key"] in existing for line in lines)
    occurrences = sum(line.get("count", 1) for line in lines)
    covered_occurrences = sum(line.get("count", 1) for line in lines if line["key"] in existing)
    print(f"Generated {generated}; retained/skipped {len(existing) - generated}; "
          f"{len(existing)} files, {total_bytes / 1024 / 1024:.2f} MiB audio.")
    print(f"Collected-chunk coverage: {covered}/{len(lines)} ({covered / max(1, len(lines)):.1%}); "
          f"enumeration-weighted {covered_occurrences / max(1, occurrences):.1%}. "
          "This is not measured classroom usage coverage.")


if __name__ == "__main__":
    main()
