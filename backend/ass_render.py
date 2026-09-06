"""Template-aware ASS subtitle generation.

Builds libass-compatible ASS subtitle files that implement distinct,
Kalakar-style caption looks for each template by using per-word
timestamps to drive karaoke / highlight / pop-in animations.

Supported templates:
  * mrbeast       – words pop up in chunks of ~2 with bold yellow + thick outline
  * hormozi       – all-caps, each word gets a yellow highlight block behind it
  * imangadzhi    – clean minimal, thin outline, no shadow
  * aliabdaal     – friendly, plain white line, soft shadow
  * bubble        – each word inside a rounded opaque box
  * devinjatho    – modern flat, square-ish clean blocks
  * editingschool – bold white with violet accent outline
  * rajshamani    – bold with deep drop shadow
  * varunmayya    – professional light-weight clean
  * mumbai        – gold text with red outline (desi street energy)
  * neon          – electric pink neon glow
  * retro         – serif warm golden vintage
  * classic       – default readable white on black box
"""

from __future__ import annotations

import html

ASS_TIME_F = "%d:%02d:%02d.%02d"


def _ts(seconds: float) -> str:
    """Convert seconds to ASS timecode (h:mm:ss.cc)."""
    if seconds < 0:
        seconds = 0
    ms = int(round(seconds * 100))
    centi = ms % 100
    total_s = ms // 100
    h = total_s // 3600
    m = (total_s % 3600) // 60
    s = total_s % 60
    return ASS_TIME_F % (h, m, s, centi)


def _hex_ass(color: str | None) -> str:
    """Convert #RRGGBB to libass &H00BBGGRR."""
    if not color:
        return "&H00FFFFFF"
    hex_val = color.lstrip("#")
    if len(hex_val) != 6:
        return "&H00FFFFFF"
    r, g, b = hex_val[0:2], hex_val[2:4], hex_val[4:6]
    return f"&H00{b}{g}{r}".upper()


def _esc(text: str) -> str:
    return html.escape(text, quote=False).replace("\\", "\\\\")


def _apply_case(text: str, mode: str | None) -> str:
    """Apply a text-case transform honoured by both the live frontend preview
    and the burned ASS output so they always match."""
    if not mode or mode == "none":
        return text
    if mode == "uppercase":
        return text.upper()
    if mode == "lowercase":
        return text.lower()
    if mode == "capitalize":
        return " ".join(w.capitalize() for w in text.split(" "))
    return text


def _sync_words(text: str, start: float, end: float) -> list[dict]:
    """Split a caption into evenly-timed pseudo words when real word
    timestamps are unavailable (SRT import / manual / segment fallback)."""
    tokens = [t for t in text.split() if t]
    n = len(tokens)
    if n == 0:
        return []
    dur = max(0.001, (end - start) / n)
    words: list[dict] = []
    for i, tok in enumerate(tokens):
        ws = start + i * dur
        words.append({"word": tok, "start": ws, "end": ws + dur})
    return words


TEMPLATE_DEFAULTS = {
    "mrbeast": {
        "font": "Arial Black", "size": 34, "color": "#FFD400",
        "outline": 4, "shadow": 0, "bold": True, "highlight": False,
    },
    "hormozi": {
        "font": "Arial", "size": 30, "color": "#FFFFFF",
        "outline": 2, "shadow": 0, "bold": True, "highlight": True,
    },
    "imangadzhi": {
        "font": "Arial", "size": 24, "color": "#FFFFFF",
        "outline": 1, "shadow": 1, "bold": False, "highlight": False,
    },
    "aliabdaal": {
        "font": "DejaVu Sans", "size": 24, "color": "#FFFFFF",
        "outline": 1, "shadow": 1, "bold": False, "highlight": False,
    },
    "bubble": {
        "font": "DejaVu Sans", "size": 26, "color": "#FFFFFF",
        "outline": 2, "shadow": 1, "bold": True, "highlight": False,
        "box": True,
    },
    "devinjatho": {
        "font": "Arial", "size": 26, "color": "#F8FAFC",
        "outline": 3, "shadow": 0, "bold": True, "highlight": False,
    },
    "editingschool": {
        "font": "Arial", "size": 26, "color": "#FFFFFF",
        "outline_color": "#7C3AED", "outline": 3, "shadow": 0, "bold": True,
        "highlight": False,
    },
    "rajshamani": {
        "font": "DejaVu Sans", "size": 26, "color": "#FFFFFF",
        "outline": 2, "shadow": 3, "bold": True, "highlight": False,
    },
    "varunmayya": {
        "font": "Arial", "size": 24, "color": "#F1F5F9",
        "outline": 2, "shadow": 1, "bold": False, "highlight": False,
    },
    "mumbai": {
        "font": "DejaVu Sans", "size": 28, "color": "#FFD700",
        "outline_color": "#B91C1C", "outline": 3, "shadow": 1, "bold": True,
        "highlight": False,
    },
    "neon": {
        "font": "Arial", "size": 30, "color": "#FF2E63",
        "outline": 4, "shadow": 2, "bold": True, "highlight": False,
    },
    "retro": {
        "font": "Times New Roman", "size": 24, "color": "#F5D97B",
        "outline": 2, "shadow": 2, "bold": True, "highlight": False,
    },
    "classic": {
        "font": "DejaVu Sans", "size": 22, "color": "#FFFFFF",
        "outline": 2, "shadow": 0, "bold": True, "highlight": False,
        "box": True,
    },
}


def render_ass(cues: list[dict], width: int = 1920, height: int = 1080,
               template: str = "classic", style: dict | None = None) -> str:
    """Render cues (+ optional word timings) to an ASS script string.

    ``template`` picks the caption look. ``style`` may override colors/font
    on top of the template defaults, matching how the frontend sends a
    BurnStyle with a template name.
    """
    tpl = template.lower().replace(" ", "")
    tpl = {
        "mrbeast": "mrbeast",
        "alexhormozi": "hormozi",
        "hormozi": "hormozi",
        "imangadzhi": "imangadzhi",
        "aliabdaal": "aliabdaal",
        "bubble": "bubble",
        "devinjatho": "devinjatho",
        "editingschool": "editingschool",
        "rajshamani": "rajshamani",
        "varunmayya": "varunmayya",
        "mumbai": "mumbai",
        "neonpop": "neon",
        "neon": "neon",
        "retro": "retro",
        "classic": "classic",
    }.get(tpl, "classic")

    st = dict(TEMPLATE_DEFAULTS[tpl])
    # Apply the frontend's per-template style so the burned video matches the
    # template card preview exactly. The frontend sends camelCase keys
    # (primaryColor, outlineColor, fontSize, backColor) which differ from the
    # ASS keys used here, so map them before merging. Animations are still
    # driven by the template slug below regardless of these colour/font values.
    _style_alias = {
        "fontSize": "size",
        "primaryColor": "color",
        "outlineColor": "outline_color",
        "highlightColor": "highlight_col",
    }
    for k, v in (style or {}).items():
        if v is None:
            continue
        st[_style_alias.get(k, k)] = v

    font = st["font"]
    size = int(st["size"])
    color = _hex_ass(st.get("color"))
    outline_c = _hex_ass(st.get("outline_color", "#000000"))
    outline = int(st.get("outline", 2))
    shadow = int(st.get("shadow", 0))
    bold = st.get("bold", True)
    highlight = st.get("highlight", False)
    box = st.get("box", False)
    box_c = _hex_ass(st.get("backColor", "#000000"))
    highlight_col = _hex_ass(st.get("highlight_col", "#FFD400"))
    text_case = st.get("textCase", "none")

    header = _ass_header(font=font, size=size, color=color,
                         outline_c=outline_c, outline=outline,
                         shadow=shadow, bold=bold, box_c=box_c, box=box,
                         width=width, height=height)

    # Normalise cues so every template sees word-level timings. Transcripts
    # without word timestamps (SRT import, manual edits, whisper segment
    # fallback) are split and distributed evenly so animated templates stay
    # visually distinct instead of all falling back to a plain solid line.
    prepared: list[dict] = []
    for cue in cues:
        c = dict(cue)
        words = c.get("words") or []
        start = float(c.get("start") or 0.0)
        end = float(c.get("end") or (start + 1.0))
        text = (c.get("text") or "").strip()
        if not text:
            continue
        text = _apply_case(text, text_case)
        if not words:
            words = _sync_words(text, start, end)
            c["words"] = words
            c["text"] = " ".join((w["word"] or "").strip() for w in words).strip()
        else:
            c["text"] = text
            for w in words:
                w["word"] = _apply_case(w.get("word", "").strip(), text_case)
        prepared.append(c)

    events: list[str] = []
    for cue in prepared:
        words = cue.get("words") or []
        start = cue.get("start") or 0.0
        end = cue.get("end") or (start + 1.0)
        text = (cue.get("text") or "").strip()

        if tpl == "mrbeast" and words:
            events.extend(_mrbeast(words, start, end, font, size, color, outline_c))
        elif tpl == "hormozi" and words:
            events.extend(_hormozi(words, start, end, font, size, color, outline_c,
                                   highlight_col))
        elif tpl == "bubble" and words:
            events.extend(_bubble(words, start, end, font, size, color, outline_c, box_c))
        elif tpl == "aliabdaal":
            events.extend(_solid(cue, start, end, font, size, color, outline_c, gentle=True))
        elif tpl == "imangadzhi":
            events.extend(_solid(cue, start, end, font, size, color, outline_c, gentle=False))
        elif tpl == "varunmayya":
            events.extend(_solid(cue, start, end, font, size, color, outline_c, gentle=False))
        elif tpl == "retro":
            events.extend(_solid(cue, start, end, font, size, color, outline_c, gentle=True))
        elif tpl == "devinjatho" and words:
            events.extend(_slide_up(words, start, end, font, size, color, outline_c,
                                    width=width, height=height))
        elif tpl == "editingschool" and words:
            events.extend(_cascade(words, start, end, font, size, color, outline_c))
        elif tpl == "rajshamani" and words:
            events.extend(_scale_pop(words, start, end, font, size, color, outline_c))
        elif tpl == "mumbai" and words:
            gold = _hex_ass("#FFD700")
            red = _hex_ass("#B91C1C")
            events.extend(_alt_color(words, start, end, font, size, gold, red))
        elif tpl == "neon" and words:
            events.extend(_neon_glow(words, start, end, font, size, color, outline_c))
        else:
            events.extend(_solid(cue, start, end, font, size, color, outline_c, gentle=False))

    return header + "\n".join(events)


def _ass_header(font: str, size: int, color: str, outline_c: str,
                outline: int, shadow: int, bold: bool, box_c: str, box: bool,
                width: int, height: int) -> str:
    b = "1" if bold else "0"
    box_col = box_c if box else "&H00000000"
    return (
        "[Script Info]\n"
        f"ScriptType: v4.00+\n"
        f"PlayResX: {width}\n"
        f"PlayResY: {height}\n"
        "ScaledBorderAndShadow: yes\n\n"
        "[V4+ Styles]\n"
        "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, "
        "OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, "
        "ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, "
        "Alignment, MarginL, MarginR, MarginV, Encoding\n"
        f"Style: Default,{font},{size},{color},&H000000FF,"
        f"{outline_c},{box_col},{b},0,0,0,100,100,0,0,1,{outline},{shadow},"
        f"2,60,60,10,1\n\n"
        "[Events]\n"
        "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, "
        "Effect, Text\n"
    )


def _simple(cue: dict, start: float, end: float, font: str, size: int,
            color: str, outline_c: str, highlight: bool, box: bool,
            box_c: str) -> list[str]:
    text = _esc((cue.get("text") or "").strip())
    hi = ""
    if highlight:
        hi = r"{\1c%s&H00000000\b1}" % _hex_ass("#FFD400")
    box_tag = r"{\1a&H80\3c%s\bord2}" % box_c if box else ""
    lay = 0 if box else 2
    eff_start = box_tag + hi if box else hi
    return [f"Dialogue: {lay},{_ts(start)},{_ts(end)},Default,,0,0,0,,{eff_start}{text}"]


def _solid(cue: dict, start: float, end: float, font: str, size: int,
           color: str, outline_c: str, gentle: bool = False) -> list[str]:
    """One clean solid line for the whole cue.

    ``gentle=True`` adds a soft fade-in; ``gentle=False`` keeps it on screen
    with no animation (premium/minimal feel).
    """
    text = _esc((cue.get("text") or "").strip())
    if not text:
        return []
    dur = max(0.001, (end - start) * 100)
    if gentle:
        fade = r"{\fad(100,0)}"
    else:
        fade = ""
    return [f"Dialogue: 0,{_ts(start)},{_ts(end)},Default,,0,0,0,,{fade}{text}"]


def _slide_up(words: list[dict], start: float, end: float, font: str,
              size: int, color: str, outline_c: str,
              width: int = 0, height: int = 0) -> list[str]:
    """Words rise up into place (modern flat, Devin Jatho style)."""
    out = []
    margin_v = 10
    bottom_y = (height - margin_v) if height else 0
    center_x = width // 2 if width else 0
    for i, w in enumerate(words):
        ws = w.get("start", start)
        we = w.get("end", end)
        word = _esc(w.get("word", "").strip())
        if not word:
            continue
        rise = r"{\an2\pos(%d,%d)\t(%d,%d,\pos(%d,%d))}" % (
            center_x, bottom_y + 8, int((ws - start) * 100),
            int((ws + 0.15 - start) * 100), center_x, bottom_y)
        out.append(
            f"Dialogue: 0,{_ts(ws)},{_ts(max(we, ws + 0.1))},"
            f"Default,,0,0,0,,{rise}{word}"
        )
    return out


def _cascade(words: list[dict], start: float, end: float, font: str,
             size: int, color: str, outline_c: str) -> list[str]:
    """Words cascade in left-to-right with a slight tilt (Editing School)."""
    out = []
    for i, w in enumerate(words):
        ws = w.get("start", start)
        we = w.get("end", end)
        word = _esc(w.get("word", "").strip())
        if not word:
            continue
        tilt = r"{\frx0\frz-4\t(%d,%d,\frz0)}" % (
            int((ws - start) * 100), int((ws + 0.18 - start) * 100))
        out.append(
            f"Dialogue: 2,{_ts(ws)},{_ts(max(we, ws + 0.1))},"
            f"Default,,0,0,0,,{tilt}{word}"
        )
    return out


def _scale_pop(words: list[dict], start: float, end: float, font: str,
               size: int, color: str, outline_c: str) -> list[str]:
    """Words scale up quickly then settle (Raj Shamani, deep shadow)."""
    out = []
    for w in words:
        ws = w.get("start", start)
        we = w.get("end", end)
        word = _esc(w.get("word", "").strip())
        if not word:
            continue
        pop = r"{\fscx120\fscy120\t(%d,%d,\fscx100\fscy100)}" % (
            int((ws - start) * 100), int((ws + 0.12 - start) * 100))
        out.append(
            f"Dialogue: 3,{_ts(ws)},{_ts(max(we, ws + 0.1))},"
            f"Default,,0,0,0,,{pop}{word}"
        )
    return out


def _alt_color(words: list[dict], start: float, end: float, font: str,
               size: int, color_a: str, color_b: str) -> list[str]:
    """Words alternate between two colours with a small bounce (Mumbai energy)."""
    out = []
    for i, w in enumerate(words):
        ws = w.get("start", start)
        we = w.get("end", end)
        word = _esc(w.get("word", "").strip())
        if not word:
            continue
        col = color_a if i % 2 == 0 else color_b
        bounce = r"{\c%s\fscx108\fscy108\t(%d,%d,\fscx100\fscy100)}" % (
            col, int((ws - start) * 100), int((ws + 0.12 - start) * 100))
        out.append(
            f"Dialogue: 2,{_ts(ws)},{_ts(max(we, ws + 0.1))},"
            f"Default,,0,0,0,,{bounce}{word}"
        )
    return out


def _neon_glow(words: list[dict], start: float, end: float, font: str,
               size: int, color: str, outline_c: str) -> list[str]:
    """Pulsing glow around each word (Neon)."""
    out = []
    for i, w in enumerate(words):
        ws = w.get("start", start)
        we = w.get("end", end)
        word = _esc(w.get("word", "").strip())
        if not word:
            continue
        # Layer a thick semi-transparent border that pulses in
        glow = "{%s\\t(%d,%d,%s)}" % (
            r"\bord8\3a&H60", int((ws - start) * 100),
            int((ws + 0.2 - start) * 100), r"\bord3")
        out.append(
            f"Dialogue: 1,{_ts(ws)},{_ts(max(we, ws + 0.1))},"
            f"Default,,0,0,0,,{glow}{word}"
        )
    return out


def _chunk(words: list[dict], n: int) -> list[list[dict]]:
    return [words[i:i + n] for i in range(0, len(words), n)]


def _mrbeast(words: list[dict], start: float, end: float, font: str,
             size: int, color: str, outline_c: str) -> list[str]:
    """Words pop in chunks of ~2-3, each chunk its own event with pop-in."""
    out = []
    chunks = _chunk(words, 2)
    for ci, chunk in enumerate(chunks):
        cstart = chunk[0].get("start", start)
        cend = chunk[-1].get("end", end)
        if ci > 0:
            cstart = max(cstart, chunks[ci - 1][-1].get("end", cstart))
        text = " ".join(_esc(w.get("word", "").strip()) for w in chunk).strip()
        pop = r"{\fscx115\fscy115\t(%d,%d,\fscx100\fscy100)}" % (
            int((cstart - start) * 100), int((cstart + 0.15 - start) * 100))
        out.append(
            f"Dialogue: 3,{_ts(cstart)},{_ts(max(cend, cstart + 0.15))},"
            f"Default,,0,0,0,,{pop}{text}"
        )
    return out


def _hormozi(words: list[dict], start: float, end: float, font: str,
             size: int, color: str, outline_c: str,
             highlight_col: str = "&H0000D4FF") -> list[str]:
    """All caps; each word gets a bright highlight behind it."""
    out = []
    for w in words:
        ws = w.get("start", start)
        we = w.get("end", end)
        word = _esc(w.get("word", "").strip())
        if not word:
            continue
        hl = (
            r"{\c%s\b1\t(%d,%d,\c%s)}"
            % (outline_c, int((ws - start) * 100),
               int((we - start) * 100), highlight_col)
        )
        out.append(
            f"Dialogue: 2,{_ts(ws)},{_ts(max(we, ws + 0.1))},"
            f"Default,,0,0,0,,{hl}{word}"
        )
    return out


def _bubble(words: list[dict], start: float, end: float, font: str,
            size: int, color: str, outline_c: str, box_c: str) -> list[str]:
    """Each word inside a rounded opaque box (bubble feel)."""
    out = []
    for w in words:
        ws = w.get("start", start)
        we = w.get("end", end)
        word = _esc(w.get("word", "").strip())
        if not word:
            continue
        btag = (r"{\1a&H70\4a&H00\3c%s\bord4\be1}" % box_c)
        out.append(
            f"Dialogue: 1,{_ts(ws)},{_ts(max(we, ws + 0.1))},"
            f"Default,,0,0,0,,{btag}{word}"
        )
    return out
