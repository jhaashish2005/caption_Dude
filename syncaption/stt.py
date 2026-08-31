"""Lightweight speech-to-text using faster-whisper (CTranslate2, runs on CPU).

Produces segments with word-level timestamps so captions can be synced to
the video precisely. Models are cached in ~/.cache/syncaption/models (a
CTranslate2 directory per model, ~75 MB for the default tiny). A model name
like "tiny" is resolved from that cache, or passed to faster-whisper to be
downloaded from HuggingFace if it is not already present locally.
"""

import os
from pathlib import Path

from faster_whisper import WhisperModel

_model = None

_CACHE_ROOT = Path(os.environ.get("SYNCAPTION_MODELS", "~/.cache/syncaption/models")).expanduser()


class _Word:
    def __init__(self, w) -> None:
        self.start = w.start
        self.end = w.end
        self.word = w.word


class _Segment:
    def __init__(self, s) -> None:
        self.start = s.start
        self.end = s.end
        self.text = s.text
        self.words = [_Word(w) for w in (s.words or [])]


class _Info:
    language = None
    language_probability = None


def _resolve_model(model: str) -> str:
    """Resolve a shorthand name like 'tiny' to a cached local model directory if present.

    Otherwise pass the value straight through so faster-whisper can download it
    from HuggingFace on first use.
    """
    if Path(model).is_dir():
        return model
    local = _CACHE_ROOT / model
    if local.is_dir():
        return str(local)
    return model


def load_model(model: str = "tiny", device: str = "cpu", compute_type: str = "int8"):
    global _model
    if _model is None:
        _model = WhisperModel(_resolve_model(model), device=device, compute_type=compute_type)
    return _model


def transcribe(
    audio: str | Path,
    model_size: str = "tiny",
    language: str | None = None,
    beam_size: int = 5,
) -> tuple[list, object]:
    """Return (segments, info); each segment has .start/.end/.text/.words."""
    model = load_model(model_size)
    generator, result_info = model.transcribe(
        str(audio),
        language=language,
        beam_size=beam_size,
        word_timestamps=True,
    )
    segments = [_Segment(s) for s in generator]
    info = _Info()
    info.language = getattr(result_info, "language", None)
    info.language_probability = getattr(result_info, "language_probability", None)
    return segments, info
