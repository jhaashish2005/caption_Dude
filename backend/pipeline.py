"""Pipeline orchestration for the web backend.

These functions run inside background threads (see ``tasks.runner``) and
report progress by writing stage/progress/status rows to SQLite.
"""

from pathlib import Path

import os

from . import align, caption_io, db, emojify
from .audio_probe import extract_audio, extract_audio_enhanced, probe_duration
from .stt_worker import transcribe_words

MODEL_SIZE = os.environ.get("SYNCAPTION_MODEL", "medium")


def _audiopath(video_id: str, data_dir: Path) -> Path:
    return data_dir / "audio" / f"{video_id}.wav"


def _srtpath(video_id: str, data_dir: Path, tag: str) -> Path:
    return data_dir / "captions" / f"{video_id}_{tag}.srt"


def run_auto(video_id: str, data_dir: Path, language: str | None = None,
             enhance: str | None = None, emojis: bool = True) -> None:
    """Full automatic pipeline: extract audio, transcribe, build captions.

    ``enhance`` optionally applies ffmpeg noise-reduction to the extracted
    audio before transcription ('light' | 'medium' | 'strong'). Defaults to
    no enhancement.

    ``emojis`` appends relevant, attractive emojis to every caption line
    automatically after transcription (rule-based, fully offline).
    """
    video = db.get_video(video_id)
    if not video:
        return
    video_path = Path(video["path"])

    db.update_video(video_id, status="processing", stage="extract", progress=0.05)
    wav = _audiopath(video_id, data_dir)
    wav.parent.mkdir(parents=True, exist_ok=True)
    if enhance:
        extract_audio_enhanced(video_path, wav, strength=enhance)
    else:
        extract_audio(video_path, wav)

    db.update_video(video_id, status="processing", stage="transcribe", progress=0.15)
    result = transcribe_words(wav, model_size=MODEL_SIZE, language=language)
    duration = probe_duration(video_path)

    # Build cues: group words into sentence-length captions for readability.
    cues = _group_words(result["words"])
    if not cues:
        # fall back to whisper segment cues if no word timestamps
        cues = [{"start": s["start"], "end": s["end"], "text": s["text"]}
                for s in result["segments"]]

    if emojis:
        emojify.decorate_cues(cues)

    db.save_captions(video_id, "auto", "transcription", cues)
    db.save_captions(video_id, "auto", "grouped", cues)
    db.update_video(video_id, status="ready", stage="done",
                    progress=1.0, language=result.get("language"),
                    duration=duration)
    wav.unlink(missing_ok=True)


def run_import(video_id: str, data_dir: Path, content: str,
               strategy: str = "align", language: str | None = None) -> None:
    """Import existing captions: parse, then optionally align to the audio.

    ``strategy`` one of:
      * 'align'  – fuzzy re-time every cue against a fresh transcription
      * 'offset' – estimate one global offset and shift all cues
      * 'keep'   – use the cues' timings as-is
    """
    video = db.get_video(video_id)
    if not video:
        return
    video_path = Path(video["path"])
    raw_cues = caption_io.parse_captions(content)
    if not raw_cues:
        raise ValueError("no captions could be parsed from the supplied text")

    wav = _audiopath(video_id, data_dir)
    wav.parent.mkdir(parents=True, exist_ok=True)
    extract_audio(video_path, wav)

    if strategy in ("align", "offset"):
        db.update_video(video_id, status="processing", stage="transcribe",
                        progress=0.1)
        result = transcribe_words(wav, model_size=MODEL_SIZE, language=language)
        words = result["words"]
        db.update_video(video_id, status="processing", stage="align", progress=0.6)
        if strategy == "align":
            cues = align.align_cues(raw_cues, words)
        else:
            cues = align.offset_cues(raw_cues, words)
    else:
        db.update_video(video_id, status="processing", stage="align", progress=0.6)
        cues = [dict(c, start=c.get("start", 0.0), end=c.get("end", 0.0))
                for c in raw_cues]

    duration = probe_duration(video_path)
    db.save_captions(video_id, "manual", "import", cues)
    db.update_video(video_id, status="ready", stage="done",
                    progress=1.0, duration=duration)
    wav.unlink(missing_ok=True)


def _group_words(words: list[dict], words_per_cap: int = 10,
                 max_gap: float = 1.5, min_words: int = 1) -> list[dict]:
    """Bundle word timestamps into non-overlapping sentence-line captions.

    A new caption starts on a sentence boundary (period / question / exclamation)
    so each spoken line becomes its own cue, automatically synced to the audio.
    Word-level punctuation is preserved but never split between cues.
    """
    if not words:
        return []
    cues: list[dict] = []
    buf: list[dict] = []
    last_end = None

    for w in words:
        tok = (w.get("word") or "").strip()
        buf.append(w)
        if last_end is not None and w["start"] - last_end > max_gap:
            cues.append(_make_cue(buf))
            buf = []
            last_end = w["end"]
            continue
        last_end = w["end"]
        # End the line when a sentence-ending punctuation mark is seen or when
        # the buffer has grown too long to be one readable subtitle line.
        if (len(buf) >= words_per_cap
                or any(ch in tok for ch in ".!?…❓")):
            cues.append(_make_cue(buf))
            buf = []
    if buf:
        cues.append(_make_cue(buf))
    return cues


def _make_cue(buf: list[dict]) -> dict:
    """Build a single caption from the buffered words."""
    return {
        "start": buf[0]["start"],
        "end": buf[-1]["end"],
        "text": _words_text(buf),
        "words": [
            {"word": w["word"].strip(), "start": w["start"], "end": w["end"]}
            for w in buf
        ],
    }


def _words_text(buf: list[dict]) -> str:
    text = ""
    for w in buf:
        tok = w["word"].strip()
        if not text:
            text = tok
        elif tok and tok[0] in ".,!?;:":
            text = text.rstrip() + tok
        else:
            text += " " + tok
    return text
