"""Data-driven ASS subtitle generation.

Both the live preview (frontend) and the burnt export (this module) read the
SAME single source of truth — ``shared/motion.json`` — for animation timing and
distances, so the burned video always matches what the editor previews.

Instead of a bespoke function per template, one generic engine interprets the
template's *style data* (colors, word behavior, word boxes, entry / word / exit
animations, speed) and emits libass-compatible per-word events. Each template's
visual identity comes from its own style configuration, not from hard-coded
rendering branches.

Rendering model (matches the frontend)
--------------------------------------
One caption = one contiguous line. The engine emits one ``Dialogue`` event per
word spanning ``[word.start, next_word.start)`` (the last word runs to
``cue.end`` plus the exit-animation window). Every event carries the FULL phrase
so the line layout never reflows:

  * words after the spoken word are hidden (alpha = fully transparent)
    placeholders — they reveal themselves only when their own event starts;
  * words before it render with their resting (inactive / dimmed) styling;
  * the spoken word gets the active emphasis: entry fade/scale via ``\\t``,
    word animation (scale pop / bounce, or ``\\kf`` karaoke sweep), highlight
    colour, and active word-box colours.

The exit animation is a fade-over written in the final event's tail, mirroring
the preview where the caption is held mounted past ``cue.end`` and fades out.
"""

from __future__ import annotations

import html
import json
from pathlib import Path

from .canvas import clamp_pos

ASS_TIME_F = "%d:%02d:%02d.%02d"

_SHARED_MOTION = Path(__file__).resolve().parents[1] / "shared" / "motion.json"
_SHARED_SYNC_STYLES = Path(__file__).resolve().parents[1] / "shared" / "sync_styles.json"

_motion_cache: dict | None = None
_sync_styles_cache: dict | None = None


def motion_spec() -> dict:
    global _motion_cache
    if _motion_cache is None:
        _motion_cache = json.loads(_SHARED_MOTION.read_text(encoding="utf-8"))
    return _motion_cache


def sync_styles() -> dict:
    """Speech-sync behavior recipes (shared/sync_styles.json).

    Each optional caption behavior maps to a word-behavior / word-animation
    combination that wins over the template's own behavior while leaving its
    design (font, colours, boxes, layout) untouched — identical to the frontend
    helper in frontend/src/syncStyle.ts so preview === export."""
    global _sync_styles_cache
    if _sync_styles_cache is None:
        _sync_styles_cache = json.loads(_SHARED_SYNC_STYLES.read_text(encoding="utf-8"))
    return _sync_styles_cache


def _motion_ms(spec_name: str, anim: str | None, speed: float) -> int:
    """Effective wall-clock ms for an animation, honouring animationSpeed.

    Identical math to frontend/src/motion.ts (effMs), so preview == export.
    """
    recipe = motion_spec().get(spec_name, {}).get(anim or "none") or {}
    base = recipe.get("ms", 0)
    if not base:
        return 0
    return max(1, round(base / (speed or 1.0)))


def _motion_scale_steps(spec_name: str, anim: str | None) -> list[tuple[int, int]]:
    """Full [percent, scale*100] step list from shared/motion.json for an
    animation recipe (``[[0, pct_start], ...]`` milestones). Empty when the
    recipe has no scale curve so callers fall back to alpha-only motion."""
    recipe = motion_spec().get(spec_name, {}).get(anim or "none") or {}
    scale = recipe.get("scale")
    if not scale:
        return []
    steps: list[tuple[int, int]] = []
    for pct, val in scale:
        if not isinstance(val, (int, float)):
            continue
        steps.append((int(round(float(pct))), round(float(val) * 100)))
    return steps


def _scale_ass_tags(steps: list[tuple[int, int]], dur_cs: int) -> str:
    """Emit the ASS start-scale + stacked ``\\t`` segments for a keyframed
    scale recipe, matching the frontend's CSS keyframes (same milestones).

    e.g. [[0,40],[60,112],[100,100]] at 20cs →
        \fscx40\fscy40\t(0,12,\fscx112\fscy112)\t(12,20,\fscx100\fscy100)
    """
    if not steps:
        return ""
    start = steps[0][1]
    parts = [r"\fscx%d\fscy%d" % (start, start)]
    pairs = list(zip(steps, steps[1:]))
    for (p1, s1), (p2, s2) in pairs:
        t1 = max(0, round(p1 / 100.0 * dur_cs))
        t2 = max(t1, round(p2 / 100.0 * dur_cs))
        parts.append(r"\t(%d,%d,\fscx%d\fscy%d)" % (t1, t2, s2, s2))
    return "".join(parts)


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
    """Text-case transform, same as the live preview."""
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
    "kinetic-slam": {
        "font": "Arial Black", "size": 34, "color": "#FFFFFF",
        "outline": 3, "shadow": 0, "bold": True,
        "wordBehavior": "emphasis", "entryAnimation": "slam",
        "exitAnimation": "fade", "wordAnimation": "kinetic-slam",
    },
    "pill-karaoke": {
        "font": "Arial", "size": 26, "color": "#FFFFFF",
        "highlight_col": "#FFD400", "outline": 0, "shadow": 0, "bold": True,
        "wordBox": "pill", "box_col": "#1E293B", "box_active_col": "#FFD400",
        "wordAnimation": "karaoke", "entryAnimation": "fade",
    },
    "weight-shift": {
        "font": "DejaVu Sans", "size": 28, "color": "#FDFBF7",
        "outline": 0, "shadow": 0, "bold": False, "fontWeight": "light",
        "wordAnimation": "weight", "entryAnimation": "none",
        "exitAnimation": "none",
    },
    "hustle": {
        "font": "Arial Black", "size": 30, "color": "#FFFFFF",
        "outline_color": "#C0272D", "outline": 4, "shadow": 0, "bold": True,
        "textCase": "uppercase", "letterSpacing": -1,
        "wordBehavior": "emphasis", "entryAnimation": "none",
    },
    "soft-ai": {
        "font": "Verdana", "size": 26, "color": "#FFFFFF",
        "highlight_col": "#B8C7FF", "outline": 0, "shadow": 0, "bold": True,
        "entryAnimation": "blur-in", "exitAnimation": "fade",
        "wordBehavior": "active-highlight",
    },
    "gaming": {
        "font": "Arial", "size": 30, "color": "#00E5FF",
        "outline_col": "#0B1220", "outline": 4, "shadow": 0, "bold": True,
        "glow": True, "glow_col": "#00E5FF",
        "wordAnimation": "pop", "entryAnimation": "pop",
    },
    "one-word": {
        "font": "Arial Black", "size": 40, "color": "#FFFFFF",
        "outline": 4, "shadow": 0, "bold": True,
        "textCase": "uppercase", "maxWords": 1,
        "entryAnimation": "pop", "exitAnimation": "fade",
        "wordAnimation": "pop",
    },
    "capcut-pop": {
        "font": "Verdana", "size": 30, "color": "#FFFFFF",
        "highlight_col": "#4ADE80", "outline": 2, "shadow": 0, "bold": True,
        "entryAnimation": "pop", "exitAnimation": "fade",
        "wordAnimation": "pop", "wordBehavior": "emphasis",
    },
    "editorial-serif": {
        "font": "Georgia", "size": 28, "color": "#F5F2EA",
        "highlight_col": "#E0A458", "outline": 0, "shadow": 1, "bold": False,
        "letterSpacing": 1, "wordBehavior": "active-highlight",
        "entryAnimation": "none", "exitAnimation": "none",
    },
    "kinetic-type": {
        "font": "Arial Black", "size": 34, "color": "#FFFFFF",
        "highlight_col": "#FF4D6D", "outline": 3, "shadow": 1, "bold": True,
        "wordAnimation": "zoom", "entryAnimation": "none",
        "exitAnimation": "fade", "wordBehavior": "emphasis",
    },
    "neon-karaoke": {
        "font": "Arial", "size": 30, "color": "#FFFFFF",
        "highlight_col": "#FF2E63", "outline": 2, "shadow": 0, "bold": True,
        "glow": True, "glow_col": "#FF2E63",
        "wordAnimation": "karaoke", "entryAnimation": "none",
        "exitAnimation": "none",
    },
    "zoom-cinematic": {
        "font": "Arial", "size": 24, "color": "#FFFFFF",
        "outline": 0, "shadow": 1, "bold": False, "fontWeight": "light",
        "letterSpacing": 2, "wordAnimation": "zoom",
        "entryAnimation": "fade", "exitAnimation": "fade",
    },
    "hype-bounce": {
        "font": "Arial Black", "size": 32, "color": "#FFFFFF",
        "highlight_col": "#FACC15", "outline": 3, "shadow": 0, "bold": True,
        "textCase": "uppercase", "entryAnimation": "bounce",
        "exitAnimation": "none", "wordAnimation": "pop",
        "wordBehavior": "emphasis",
    },
    "marker-notes": {
        "font": "Arial Black", "size": 30, "color": "#FFFFFF",
        "outline": 1, "shadow": 0, "bold": True,
        "wordBox": "marker", "box_active_col": "#FFE600",
        "marker_text": "#111827",
    },
    "bubble-talk": {
        "font": "DejaVu Sans", "size": 24, "color": "#FFFFFF",
        "highlight_col": "#FBBF24", "outline": 1, "shadow": 0, "bold": True,
        "wordBox": "bubble", "box_col": "#1E293B", "box_active_col": "#FBBF24",
        "entryAnimation": "bounce", "exitAnimation": "bounce",
        "wordAnimation": "pop",
    },
    "modern-pill": {
        "font": "Arial", "size": 26, "color": "#FFFFFF",
        "highlight_col": "#3B82F6", "outline": 0, "shadow": 0, "bold": True,
        "wordBox": "pill", "box_col": "#1E293B", "box_active_col": "#3B82F6",
        "entryAnimation": "fade", "exitAnimation": "fade",
    },
    "broadcast": {
        "font": "DejaVu Sans", "size": 24, "color": "#FFFFFF",
        "outline": 1, "shadow": 0, "bold": True,
        "showBox": True, "back_col": "#000000",
        "entryAnimation": "none", "exitAnimation": "none",
    },
    "two-tone-pod": {
        "font": "Arial", "size": 26, "color": "#FFFFFF",
        "highlight_col": "#22D3EE", "inactive_col": "#94A3B8",
        "secondary_col": "#FBBF24", "outline": 1, "shadow": 0, "bold": True,
        "wordBehavior": "alternate",
    },
    "desi-street": {
        "font": "DejaVu Sans", "size": 28, "color": "#FFD700",
        "highlight_col": "#FFED4A", "secondary_col": "#FFF3C4",
        "outline_color": "#B91C1C", "outline": 3, "shadow": 1, "bold": True,
        "wordBehavior": "alternate", "entryAnimation": "bounce",
        "exitAnimation": "bounce", "wordAnimation": "slide-up",
    },
    "minimal-2026": {
        "font": "Verdana", "size": 30, "color": "#FFFFFF",
        "outline": 2, "shadow": 0, "bold": True,
        "entryAnimation": "fade", "exitAnimation": "fade",
        "wordAnimation": "fade",
    },
}

# camelCase keys that overwrite the template defaults on the core style dict.
_STYLE_ALIAS = {
    "fontSize": "size",
    "primaryColor": "color",
    "outlineColor": "outline_color",
    "highlightColor": "highlight_col",
    "secondaryColor": "secondary_col",
    "inactiveColor": "inactive_col",
    "markerTextColor": "marker_text",
    "boxColor": "box_col",
    "boxActiveColor": "box_active_col",
    "backColor": "back_col",
    "shadowColor": "shadow_col",
    "glowColor": "glow_col",
}


def _resolve_style(template: str, style: dict | None) -> dict:
    """Merge the template slug defaults with the frontend's BurnStyle values.

    The frontend sends camelCase keys; both are mapped onto one flat dict whose
    values the generic engine reads (animation keys are shared verbatim).
    """
    tpl = (template or "classic").lower().replace(" ", "")
    slug = {
        "kinetic-slam": "kinetic-slam",
        "kineticslam": "kinetic-slam",
        "pill-karaoke": "pill-karaoke",
        "pillkaraoke": "pill-karaoke",
        "weight-shift": "weight-shift",
        "weightshift": "weight-shift",
        "hustle": "hustle",
        "soft-ai": "soft-ai",
        "softai": "soft-ai",
        "gaming": "gaming",
        "one-word": "one-word",
        "oneword": "one-word",
        "capcut-pop": "capcut-pop",
        "capcutpop": "capcut-pop",
        "editorial-serif": "editorial-serif",
        "editorialserif": "editorial-serif",
        "kinetic-type": "kinetic-type",
        "kinetictype": "kinetic-type",
        "neon-karaoke": "neon-karaoke",
        "neonkaraoke": "neon-karaoke",
        "zoom-cinematic": "zoom-cinematic",
        "zoomcinematic": "zoom-cinematic",
        "hype-bounce": "hype-bounce",
        "hypebounce": "hype-bounce",
        "marker-notes": "marker-notes",
        "markernotes": "marker-notes",
        "bubble-talk": "bubble-talk",
        "bubbletalk": "bubble-talk",
        "modern-pill": "modern-pill",
        "modernpill": "modern-pill",
        "broadcast": "broadcast",
        "two-tone-pod": "two-tone-pod",
        "twotonepod": "two-tone-pod",
        "desi-street": "desi-street",
        "desistreet": "desi-street",
        "minimal-2026": "minimal-2026",
        "minimal2026": "minimal-2026",
        # legacy aliases kept so older saved styles still render
        "mrbeast": "kinetic-slam",
        "hormozi": "hustle",
        "dynamic": "minimal-2026",
        "karaoke": "neon-karaoke",
        "marker": "marker-notes",
        "pill": "modern-pill",
        "bubble": "bubble-talk",
        "condensed": "hype-bounce",
        "imangadzhi": "editorial-serif",
        "aliabdaal": "weight-shift",
        "edtech": "soft-ai",
        "mumbai": "desi-street",
        "retro": "editorial-serif",
        "neon": "gaming",
        "rajshamani": "hype-bounce",
        "twotone": "two-tone-pod",
        "classic": "broadcast",
    }.get(tpl, "broadcast")
    st = dict(TEMPLATE_DEFAULTS[slug])
    for k, v in (style or {}).items():
        if v is None:
            continue
        st[_STYLE_ALIAS.get(k, k)] = v

    # Optional "Caption Behavior" (speech-sync style): when a non-default style
    # is selected its recipe overrides the word behavior/animation so the burn
    # matches the preview regardless of which template the design came from.
    sync = st.get("syncStyle") or "default"
    recipe = sync_styles().get(sync) or {}
    if sync != "default" and recipe:
        if recipe.get("behavior"):
            st["wordBehavior"] = recipe["behavior"]
        if recipe.get("word"):
            st["wordAnimation"] = recipe["word"]
        if recipe.get("focus"):
            st["_focus"] = True
    return st


def render_ass(cues: list[dict], width: int = 1920, height: int = 1080,
               template: str = "classic", style: dict | None = None,
               ratio: str | None = None) -> str:
    """Render cues (+ optional word timings) to an ASS script string.

    ``template`` supplies fallback style data; ``style`` (the frontend's
    BurnStyle) overrides it. Both template burns and custom burns funnel
    through this one generic engine, sharing the motion spec with the preview.
    """
    st = _resolve_style(template, style)
    return _render(st, cues, width=width, height=height, ratio=ratio)


def render_custom_ass(cues: list[dict], width: int = 1920, height: int = 1080,
                      style: dict | None = None, ratio: str = "16:9") -> str:
    """Simple alias entry point: the custom burn uses the same generic engine."""
    st = _resolve_style("classic", style)
    return _render(st, cues, width=width, height=height, ratio=ratio)


def _render(st: dict, cues: list[dict], width: int, height: int,
            ratio: str | None) -> str:
    font = st.get("font") or "DejaVu Sans"
    # Font sizes are defined against a 720p reference; scale to the output
    # canvas height (matches live preview: fs = fontSize * displayHeight / 720).
    base_size = int(st.get("size") or st.get("fontSize") or 34)
    size = max(8, round(base_size * height / 720))
    highlight_hex = st.get("highlight_col") or "#FFB6A6"
    color = _hex_ass(st.get("color") or "#FFFFFF")
    highlight_col = _hex_ass(highlight_hex)
    secondary_col = _hex_ass(st.get("secondary_col") or highlight_hex)
    inactive_col = _hex_ass(st.get("inactive_col") or st.get("color") or "#FFFFFF")
    outline_c = _hex_ass(st.get("outline_color") or "#000000")
    outline = int(st.get("outline") if st.get("outline") is not None else 2)
    shadow = int(st.get("shadow") if st.get("shadow") is not None else 0)
    bold = _is_bold(st)
    letter_spacing = int(st.get("letterSpacing") or 0)
    text_case = st.get("textCase") or "none"
    show_box = bool(st.get("showBox", False)) and bool(st.get("back_col"))
    box_c = _hex_ass(st.get("back_col") or "#000000")
    glow = bool(st.get("glow", False))

    word_box = st.get("wordBox") or "none"
    box_fill = _hex_ass(st.get("box_col") or "#1E293B")
    box_active_fill = _hex_ass(st.get("box_active_col") or highlight_hex)
    marker_text = _hex_ass(st.get("marker_text") or "#111827")

    px, py = clamp_pos(
        float(st.get("positionX") or 0.5),
        float(st.get("positionY") or 0.86),
        ratio or "16:9",
    )
    x = int(round(px * width))
    y = int(round(py * height))

    header = _ass_header(font=font, size=size, color=color,
                         secondary=highlight_col, outline_c=outline_c,
                         outline=outline, shadow=shadow, bold=bold,
                         box_c=box_c, box=show_box, width=width, height=height)

    prepared: list[dict] = []
    for cue in cues:
        c = dict(cue)
        words = list(c.get("words") or [])
        start = float(c.get("start") or 0.0)
        end = float(c.get("end") or (start + 1.0))
        text = (c.get("text") or "").strip()
        if not text:
            continue
        text = _apply_case(text, text_case)
        if not words:
            words = _sync_words(text, start, end)
        else:
            for w in words:
                w["word"] = _apply_case(w.get("word", "").strip(), text_case)
        max_words = int(st.get("maxWords") or 0)
        if max_words > 0:
            words = words[:max_words]
        if not words:
            continue
        c["words"] = words
        c["text"] = text
        prepared.append(c)

    events: list[str] = []
    for cue in prepared:
        events.extend(_cue_events(
            cue, st, width, height, x, y,
            color=color, inactive_col=inactive_col, highlight_col=highlight_col,
            secondary_col=secondary_col, outline_c=outline_c,
            box_fill=box_fill, box_active_fill=box_active_fill,
            marker_text=marker_text, word_box=word_box,
            letter_spacing=letter_spacing, show_box=show_box, box_c=box_c,
            glow=glow,
        ))

    return header + "\n".join(events)


def _is_bold(st: dict) -> bool:
    fw = st.get("fontWeight")
    if fw in ("bold", "black"):
        return True
    if fw == "light":
        return False
    return bool(st.get("bold", False))


def _ass_header(font: str, size: int, color: str, secondary: str,
                outline_c: str, outline: int, shadow: int, bold: bool,
                box_c: str, box: bool, width: int, height: int) -> str:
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
        # SecondaryColour = highlight so \kf karaoke fills left->right in the
        # active (highlight) colour, matching the preview sweep.
        f"Style: Default,{font},{size},{color},{secondary},"
        f"{outline_c},{box_col},{b},0,0,0,100,100,0,0,1,{outline},{shadow},"
        f"2,60,60,10,1\n\n"
        "[Events]\n"
        "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, "
        "Effect, Text\n"
    )


def _cue_events(cue: dict, st: dict, width: int, height: int, x: int, y: int,
                color: str, inactive_col: str, highlight_col: str,
                secondary_col: str, outline_c: str, box_fill: str,
                box_active_fill: str, marker_text: str, word_box: str,
                letter_spacing: int, show_box: bool, box_c: str,
                glow: bool) -> list[str]:
    words = cue["words"]
    cue_end = float(cue["end"])
    motion = motion_spec()
    speed = float(st.get("animationSpeed") or motion["speed"]["default"])

    entry = st.get("entryAnimation") or "none"
    word_anim = st.get("wordAnimation") or "none"
    exit_anim = st.get("exitAnimation") or "none"
    e_ms = _motion_ms("entryAnim", entry, speed)
    w_ms = _motion_ms("wordAnim", word_anim, speed)
    x_ms = _motion_ms("exitAnim", exit_anim, speed)
    use_exit = exit_anim not in ("none", None) and x_ms > 0
    use_entry = entry not in ("none", None) and e_ms > 0
    karaoke = word_anim == "karaoke"
    alt = st.get("wordBehavior") == "alternate"
    focus = bool(st.get("_focus"))
    active_highlight = (
        st.get("wordBehavior") in ("active-highlight", "emphasis")
        or word_anim in ("highlight", "karaoke")
        or bool(motion["wordAnim"].get(word_anim, {}).get("color"))
    )

    e_cs = max(1, round(e_ms / 10))
    w_cs = max(1, round(w_ms / 10))
    x_cs = max(1, round(x_ms / 10))

    # Entry animation on the spoken word: alpha fade + keyframed scale from the
    # shared recipe, plus a soft blur-up for the "blur-in" entry.
    entry_tags: list[str] = []
    if use_entry:
        entry_tags.append(r"\alpha&HFF&\t(0,%d,\alpha&H00&)" % e_cs)
        entry_steps = _motion_scale_steps("entryAnim", entry)
        if entry_steps:
            entry_tags.append(_scale_ass_tags(entry_steps, e_cs))
        if entry == "blur-in":
            entry_tags.append(r"\blur16\t(0,%d,\blur0)" % e_cs)

    # Word animation on the spoken word: any keyframed scale recipe drives a
    # multi-step \t; alpha-only recipes (fade / slide-up) stay on plain alpha.
    word_tags: list[str] = []
    if w_ms > 0 and word_anim not in ("none", None) and not karaoke:
        w_recipe = motion["wordAnim"].get(word_anim) or {}
        w_steps = _motion_scale_steps("wordAnim", word_anim)
        if w_steps:
            word_tags.append(_scale_ass_tags(w_steps, w_cs))
        elif w_recipe.get("alpha"):
            word_tags.append(r"\alpha&HFF&\t(0,%d,\alpha&H00&)" % w_cs)

    pos = r"{\an2\pos(%d,%d)}" % (x, y)
    prefix_bits = [pos]
    if letter_spacing > 0:
        prefix_bits.append(r"{\fsp%d}" % letter_spacing)
    if show_box:
        prefix_bits.append(r"{\1a&H80\3c%s\bord2}" % box_c)
    if glow:
        prefix_bits.append(r"{\bord%d\3a&H45\3c%s}" % (
            max(3, int(st.get("outline") or 2) + 3), _hex_ass(st.get("glow_col"))))
    prefix = "".join(prefix_bits)

    n = len(words)
    events: list[str] = []
    for i, w in enumerate(words):
        ws = max(float(w.get("start") or 0.0), 0.0)
        if i + 1 < n:
            ev_end = float(words[i + 1].get("start") or (ws + 0.1))
        else:
            ev_end = cue_end + (x_ms / 1000.0 if use_exit else 0.0)
        if ev_end <= ws:
            ev_end = ws + 0.1

        text = _build_phrase(
            words, i, word_box=word_box, alt=alt,
            active_highlight=active_highlight, karaoke=karaoke, focus=focus,
            color=color, inactive_col=inactive_col, highlight_col=highlight_col,
            secondary_col=secondary_col, box_fill=box_fill,
            box_active_fill=box_active_fill, marker_text=marker_text,
            entry_tags="".join(entry_tags),
            word_tags="".join(word_tags),
        )

        # The final event is extended to cue.end + exit window and carries a
        # fade-out in that tail, mirroring the preview's held-exit.
        fad = r"{\fad(0,%d)}" % x_cs if (use_exit and i == n - 1) else ""
        events.append(
            f"Dialogue: 0,{_ts(ws)},{_ts(ev_end)},Default,,0,0,0,,"
            f"{prefix}{fad}{text}"
        )

    return events


def _build_phrase(words: list[dict], active_i: int, word_box: str,
                  alt: bool, active_highlight: bool, karaoke: bool,
                  focus: bool, color: str, inactive_col: str,
                  highlight_col: str, secondary_col: str, box_fill: str,
                  box_active_fill: str, marker_text: str,
                  entry_tags: str, word_tags: str) -> str:
    parts: list[str] = []
    focused_dur = 0.0
    for j, w in enumerate(words):
        word = _esc(w.get("word", "").strip())
        if not word:
            continue
        sep = " " if j < len(words) - 1 else ""

        if focus and j != active_i:
            # Focus Word shows ONLY the spoken word. No invisible placeholders —
            # a single centred line stays pinned to \an2/\pos, so each focused
            # word holds the caption's position instead of drifting with
            # per-word offsets inside a full-width line.
            continue

        if j > active_i:
            # Hidden placeholder: keeps the line geometry stable while the
            # word is not yet spoken (alpha keeps its advance width).
            parts.append(r"{\alpha&HFF&}%s%s" % (word, sep))
            continue

        base_color = color
        if alt:
            base_color = color if j % 2 == 0 else secondary_col
        elif j < active_i:
            base_color = inactive_col

        if j == active_i:
            if focused_dur == 0.0:
                focused_dur = float(w.get("end") or 0.0) - float(w.get("start") or 0.0)
            if karaoke:
                # \kf sweeps the active word from primary -> secondary (highlight).
                dur_cs = max(10, round(focused_dur * 100))
                kf_extra = []
                if word_box in ("pill", "bubble"):
                    kf_extra.append(r"\1a&H60\4a&H00\3c%s\bord3\be1" % box_active_fill)
                elif word_box == "marker":
                    kf_extra.append(r"\1c%s\3c%s\bord3\be1\1a&H00" % (marker_text, box_active_fill))
                parts.append(r"{%s\c%s\kf%d}%s%s" % ("".join(kf_extra), base_color, dur_cs, word, sep))
                continue
            # Active word: prebuilt entry + word-animation tags from the shared
            # recipe land here; the marker highlight overrides them via colour.
            tags = entry_tags
            if word_tags:
                tags = tags + word_tags
            fills = [r"\c%s" % base_color]  # spoken word = base "Text colour"
            if word_box == "pill" or word_box == "bubble":
                fills.append(r"\1a&H60\4a&H00\3c%s\bord3\be1" % box_active_fill)
            elif word_box == "marker":
                fills.append(r"\1c%s\3c%s\bord3\be1\1a&H00" % (marker_text, box_active_fill))
                tags = ""  # marker emphasises via colours, not fade/scale
            # The `\c base_color` above keeps the spoken word in the user's
            # "Text colour"; highlight stays an accent for karaoke / boxes.
            if tags or fills:
                parts.append(r"{%s}%s%s" % (tags + "".join(fills), word, sep))
            else:
                parts.append("%s%s" % (word, sep))
            continue

        # j < active_i: resting word.
        box_tags = []
        if word_box == "marker":
            pass  # resting marker words stay plain
        elif word_box in ("pill", "bubble"):
            box_tags.append(r"\1a&H60\4a&H00\3c%s\bord3\be1" % box_fill)
        if box_tags:
            parts.append(r"{\c%s%s}%s%s" % (base_color, "".join(box_tags), word, sep))
        else:
            parts.append(r"{\c%s}%s%s" % (base_color, word, sep))

    return "".join(parts)