"""Caption parsing and serialisation.

Everything is normalised to a list of cues:
    [{"start": float, "end": float, "text": str}, ...]

Times are in seconds. Parsing is tolerant of blank lines, BOMs and CRLF.
"""

import re

_CUE_RE = re.compile(
    r"^\s*(?P<h>\d+):(?P<m>\d{1,2}):(?P<s>\d{1,2})(?P<ms>[.,]\d{1,3})?\s*"
    r"-->\s*"
    r"(?P<h2>\d+):(?P<m2>\d{1,2}):(?P<s2>\d{1,2})(?P<ms2>[.,]\d{1,3})?\s*"
)

_TS_RE = re.compile(
    r"^\s*(?P<h>\d+):(?P<m>\d{1,2}):(?P<s>\d{1,2})(?P<ms>[.,]\d{1,3})?\s*"
)


def _timecode(seconds: float, sep: str = ",") -> str:
    ms = int(round(seconds * 1000))
    h, rem = divmod(ms, 3_600_000)
    m, rem = divmod(rem, 60_000)
    s, ms = divmod(rem, 1000)
    if h > 99:
        return f"{h:03d}:{m:02d}:{s:02d}{sep}{ms:03d}"
    return f"{h:02d}:{m:02d}:{s:02d}{sep}{ms:03d}"


def _parse_clock(txt: str) -> float | None:
    m = _TS_RE.match(txt)
    if not m:
        return None
    ms = int((m.group("ms") or "").lstrip(".,") or "0")
    if m.group("ms") and len(m.group("ms").lstrip(".,")) == 2:
        ms *= 10
    return (
        int(m.group("h")) * 3600
        + int(m.group("m")) * 60
        + int(m.group("s"))
        + ms / 1000
    )


def parse_captions(content: str) -> list[dict]:
    """Parse SRT or VTT text into a list of cue dicts.

    SRT and VTT share the same block structure; the only practical difference
    is that VTT may start with a 'WEBVTT' header line. Both are handled here.
    """
    # Strip BOM and normalise line endings.
    content = content.lstrip("\ufeff")
    lines = content.replace("\r\n", "\n").split("\n")

    cues: list[dict] = []
    i = 0
    n = len(lines)

    while i < n:
        line = lines[i]

        # Skip a leading WEBVTT header / metadata.
        if line.strip().startswith("WEBVTT"):
            while i < n and lines[i].strip() != "" and not _CUE_RE.match(lines[i]):
                i += 1
            continue

        cue_match = _CUE_RE.match(line)
        if cue_match:
            start = _parse_clock(cue_match.group("h") + ":" + cue_match.group("m")
                                 + ":" + cue_match.group("s")
                                 + (cue_match.group("ms") or ""))
            end = _parse_clock(cue_match.group("h2") + ":" + cue_match.group("m2")
                               + ":" + cue_match.group("s2")
                               + (cue_match.group("ms2") or ""))
            i += 1
            text_lines = []
            while i < n and lines[i].strip() != "":
                text_lines.append(lines[i].strip())
                i += 1
            text = " ".join(text_lines).strip()
            if text:
                cues.append({"start": start or 0.0, "end": end or start or 0.0,
                             "text": text})
            continue
        i += 1

    return cues


def to_srt(cues: list[dict]) -> str:
    blocks = []
    for idx, cue in enumerate(cues, start=1):
        text = cue.get("text", "").strip()
        if not text:
            continue
        blocks.append(
            f"{idx}\n{_timecode(cue['start'])} --> {_timecode(cue['end'])}\n{text}\n"
        )
    return "\n".join(blocks)


def to_vtt(cues: list[dict]) -> str:
    out = ["WEBVTT", ""]
    for idx, cue in enumerate(cues, start=1):
        text = cue.get("text", "").strip()
        if not text:
            continue
        out.append(f"{idx}")
        out.append(f"{_timecode(cue['start'], '.')} --> {_timecode(cue['end'], '.')}")
        out.append(text)
        out.append("")
    return "\n".join(out)


def to_plain(cues: list[dict]) -> str:
    """Plain-text transcript: each cue on its own line, in order."""
    lines = []
    for cue in cues:
        text = cue.get("text", "").strip()
        if text:
            lines.append(text)
    return "\n".join(lines)


def to_markdown(cues: list[dict]) -> str:
    """Markdown transcript with a timestamped list."""
    blocks = ["# Transcript", ""]
    for cue in cues:
        text = cue.get("text", "").strip()
        if not text:
            continue
        start = _fmt_clock(cue["start"])
        blocks.append(f"- **[{start}]** {text}")
    return "\n".join(blocks)


def _fmt_clock(seconds: float) -> str:
    ms = int(round(seconds * 1000))
    h, rem = divmod(ms, 3_600_000)
    m, rem = divmod(rem, 60_000)
    s, ms = divmod(rem, 1000)
    return f"{h:02d}:{m:02d}:{s:02d}"
