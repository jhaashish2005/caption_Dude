"""Caption file generation from transcription segments."""

from pathlib import Path


def _fmt_ts(seconds: float) -> str:
    ms = int(round(seconds * 1000))
    h, rem = divmod(ms, 3_600_000)
    m, rem = divmod(rem, 60_000)
    s, ms = divmod(rem, 1000)
    return f"{h:02}:{m:02}:{s:02},{ms:03}"


def segments_to_srt(segments) -> str:
    """Render timed transcription segments as SubRip (.srt) text."""
    blocks = []
    for i, seg in enumerate(segments, start=1):
        text = " ".join(seg.text.split())
        blocks.append(
            f"{i}\n{_fmt_ts(seg.start)} --> {_fmt_ts(seg.end)}\n{text}\n"
        )
    return "\n".join(blocks)


def segments_to_word_srt(segments) -> str:
    """Render word-level timing as one caption per word (karaoke style)."""
    blocks = []
    i = 0
    for seg in segments:
        for word in getattr(seg, "words", None) or []:
            i += 1
            blocks.append(
                f"{i}\n{_fmt_ts(word.start)} --> {_fmt_ts(word.end)}\n{word.word.strip()}\n"
            )
    return "\n".join(blocks)


def write_srt(segments, srt_path: str | Path, word_level: bool = False) -> Path:
    srt_path = Path(srt_path)
    if word_level:
        srt_path.write_text(segments_to_word_srt(segments), encoding="utf-8")
    else:
        srt_path.write_text(segments_to_srt(segments), encoding="utf-8")
    return srt_path