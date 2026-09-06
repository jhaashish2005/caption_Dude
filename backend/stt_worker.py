"""Speech-to-text helpers using the cached faster-whisper model.

Produces a uniform word-timestamp structure consumed by the aligner and the
caption build step:

    {
      "language": "en",
      "segments": [{"start":..,"end":..,"text":..,"words":[{"word","start","end"},...]}...],
      "words":     [{"word","start","end"},...],   # flattened
    }
"""

import os
from pathlib import Path

from faster_whisper import WhisperModel

# Keep model storage on the project drive (C: is usually tiny). Everything the
# HF downloader fetches lands under this cache root too.
ROOT = Path(__file__).resolve().parent.parent
_CACHE_ROOT = Path(os.environ.get(
    "SYNCAPTION_MODELS", ROOT / "models")).expanduser()
os.environ.setdefault("HF_HOME", str(_CACHE_ROOT / "hf"))
os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")

_model = None
_model_key = None


def _resolve_model(model: str) -> str:
    if Path(model).is_dir():
        return model
    local = _CACHE_ROOT / model
    if local.is_dir():
        return str(local)
    return model


def _get_model(model_size: str) -> WhisperModel:
    global _model, _model_key
    if _model is None or _model_key != model_size:
        _model = WhisperModel(_resolve_model(model_size), device="cpu",
                              compute_type="int8")
        _model_key = model_size
    return _model


def transcribe_words(audio: str | Path, model_size: str = "tiny",
                     language: str | None = None, beam_size: int = 5) -> dict:
    """Transcribe `audio` and return the rich word-timestamp structure."""
    model = _get_model(model_size)
    generator, info = model.transcribe(
        str(audio),
        language=language,
        beam_size=beam_size,
        word_timestamps=True,
    )
    segments = []
    words = []
    for seg in generator:
        seg_words = []
        for w in (seg.words or []):
            sw = {
                "word": w.word,
                "start": float(w.start),
                "end": float(w.end),
            }
            seg_words.append(sw)
            words.append(sw)
        segments.append({
            "start": float(seg.start),
            "end": float(seg.end),
            "text": seg.text,
            "language": getattr(seg, "language", None),
            "words": seg_words,
        })
    return {
        "language": getattr(info, "language", None),
        "language_probability": getattr(info, "language_probability", None),
        "segments": segments,
        "words": words,
    }
