"""Preview/export motion parity tests.

Every animation value (entry / word / exit durations and distances) lives in
``shared/motion.json`` — the SAME file consumed by the frontend preview
(frontend/src/motion.ts) and the backend export (backend/ass_render.py). These
tests lock the export to that spec so preview and burn cannot drift apart.
"""

import json
from pathlib import Path

SHARED = Path(__file__).resolve().parents[1] / "shared" / "motion.json"

from backend import ass_render

CUES = [{
    "text": "Hello world",
    "start": 1.0,
    "end": 3.0,
    "words": [
        {"word": "Hello", "start": 1.0, "end": 1.6},
        {"word": "world", "start": 1.6, "end": 3.0},
    ],
}]


def _events(ass: str) -> list[str]:
    body = ass.split("[Events]\n")[-1]
    return [ln.strip() for ln in body.splitlines() if ln.strip().startswith("Dialogue:")]


def test_backend_and_frontend_read_the_same_spec():
    spec = ass_render.motion_spec()
    assert spec["version"] == 1
    assert spec["speed"]["default"] == 1.0
    fs = SHARED.read_text(encoding="utf-8")
    assert json.loads(fs)["version"] == spec["version"]  # same physical file


def test_entry_speed_scaling_matches_spec():
    # pop entry: 200ms -> 20cs; bounce word: 150ms -> 15cs; fade exit: 140ms -> 14cs
    spec = ass_render.motion_spec()
    assert spec["entryAnim"]["pop"]["ms"] == 200
    assert spec["wordAnim"]["bounce"]["ms"] == 150
    assert spec["exitAnim"]["fade"]["ms"] == 140

    ass = ass_render.render_custom_ass(CUES, width=1080, height=1920, style={
        "entryAnimation": "pop",
        "wordAnimation": "bounce",
        "exitAnimation": "fade",
        "animationSpeed": 1.0,
    }, ratio="9:16")
    events = _events(ass)
    assert len(events) == 2
    # Word 1 entry (fade + scale from 115) + word bounce (3-step scale, 15cs).
    assert r"\alpha&HFF&\t(0,20,\alpha&H00&)" in events[0]
    assert r"\fscx115\fscy115\t(0,20,\fscx100\fscy100)" in events[0]
    assert r"\fscx118\fscy118\t(0,8,\fscx108\fscy108)\t(8,15,\fscx100\fscy100)" in events[0]
    # Last event carries the exit fade-in window and is extended past cue end.
    assert r"\fad(0,14)" in events[1]
    assert events[1].split(",")[1] == "0:00:01.60"
    assert events[1].split(",")[2] == "0:00:03.14"


def test_speed_multiplier_shortens_timings():
    # speed 2.0 -> pop entry 100ms -> 10cs; bounce word 75ms -> 8cs (round(7.5)).
    ass = ass_render.render_custom_ass(CUES, width=1080, height=1920, style={
        "entryAnimation": "pop",
        "wordAnimation": "bounce",
        "exitAnimation": "fade",
        "animationSpeed": 2.0,
    }, ratio="9:16")
    events = _events(ass)
    assert r"\t(0,10,\alpha&H00&)" in events[0]
    assert r"\t(4,8,\fscx100\fscy100)" in events[0]
    assert r"\fad(0,7)" in events[1]  # 140/2 = 70ms -> 7cs


def test_new_word_animations_hit_the_recipe():
    spec = ass_render.motion_spec()
    assert spec["wordAnim"]["kinetic-slam"]["ms"] == 170
    assert spec["wordAnim"]["zoom"]["ms"] == 140
    assert spec["wordAnim"]["weight"]["ms"] == 160
    assert spec["entryAnim"]["zoom"]["ms"] == 210
    assert spec["entryAnim"]["blur-in"]["ms"] == 230
    assert spec["entryAnim"]["slam"]["ms"] == 250

    ass = ass_render.render_custom_ass(CUES, width=1080, height=1920, style={
        "entryAnimation": "slam",
        "wordAnimation": "kinetic-slam",
        "exitAnimation": "none",
        "animationSpeed": 1.0,
    }, ratio="9:16")
    events = _events(ass)
    # slam entry 250ms -> 25cs: 40->110 at 70% (18cs) -> 100 at 25cs.
    assert r"\fscx40\fscy40\t(0,18,\fscx110\fscy110)\t(18,25,\fscx100\fscy100)" in events[0]
    # kinetic-slam word 170ms -> 17cs: 40->112 at 60% (10cs) -> 100 at 17cs.
    assert r"\fscx40\fscy40\t(0,10,\fscx112\fscy112)\t(10,17,\fscx100\fscy100)" in events[0]


def test_blur_in_entry_emits_blur_fade():
    ass = ass_render.render_custom_ass(CUES, width=1080, height=1920, style={
        "entryAnimation": "blur-in",
        "wordAnimation": "none",
        "exitAnimation": "none",
        "animationSpeed": 1.0,
    }, ratio="9:16")
    events = _events(ass)
    # blur-in entry 230ms -> 23cs: sharp blur keyframe then fade to crisp.
    assert r"\blur16\t(0,23,\blur0)" in events[0]
    assert r"\alpha&HFF&\t(0,23,\alpha&H00&)" in events[0]


def test_weight_word_animation_uses_active_highlight_color():
    ass = ass_render.render_custom_ass(CUES, width=1080, height=1920, style={
        "entryAnimation": "none",
        "wordAnimation": "weight",
        "exitAnimation": "none",
        "color": "#FFFFFF",
        "highlight_col": "#00E5FF",
        "animationSpeed": 1.0,
    }, ratio="9:16")
    events = _events(ass)
    # The spoken word now carries the base "Text colour" — the highlight accent
    # is reserved for karaoke sweeps / marker / box fills.
    assert r"\c&H00FFE500" not in events[0]
    assert r"\c&H00FFFFFF" in events[0]
    # and drives scale 96 -> 100 over its 16cs word window.
    assert r"\fscx96\fscy96\t(0,16,\fscx100\fscy100)" in events[0]


def test_caption_behavior_styles_override_speech_sync():
    specs = ass_render.sync_styles()
    assert specs["version"] == 1
    assert specs["word-sync"]["behavior"] == "active-highlight"
    assert specs["word-sync"]["word"] == "fade"
    assert specs["focus-word"]["focus"] is True

    # word-sync -> per-word fade on the spoken word (140ms -> 14cs).
    ass = ass_render.render_custom_ass(CUES, width=1080, height=1920, style={
        "syncStyle": "word-sync", "animationSpeed": 1.0,
    }, ratio="9:16")
    events = _events(ass)
    assert r"\alpha&HFF&\t(0,14,\alpha&H00&)" in events[0]

    # karaoke-sweep drives wordAnimation karaoke -> \kf fill of the word window.
    ass = ass_render.render_custom_ass(CUES, width=1080, height=1920, style={
        "syncStyle": "karaoke-sweep", "animationSpeed": 1.0,
    }, ratio="9:16")
    events = _events(ass)
    assert r"\kf60}" in events[0]

    # focus-word renders ONLY the spoken word and holds it at one anchor —
    # no hidden placeholder words, so the focused word never drifts off the
    # caption's position (both events share the exact same \an2/\pos).
    ass = ass_render.render_custom_ass(CUES, width=1080, height=1920, style={
        "syncStyle": "focus-word", "animationSpeed": 1.0,
    }, ratio="9:16")
    events = _events(ass)
    assert "Hello" in events[0] and "world" not in events[0]
    assert "world" in events[1]
    anchor = r"{\an2\pos(540,1651)}"
    assert anchor in events[0]
    assert anchor in events[1]
    assert r"\fscx118\fscy118\t(0,8,\fscx108\fscy108)" in events[0]

    # word-emphasis colourises the spoken word (highlight) with no motion.
    ass = ass_render.render_custom_ass(CUES, width=1080, height=1920, style={
        "syncStyle": "word-emphasis", "animationSpeed": 1.0,
    }, ratio="9:16")
    events = _events(ass)
    # word-emphasis shows the spoken word in the base "Text colour" with no motion
    # (highlight is not applied to the active word).
    assert r"\c&H00A6B6FF" not in events[0]
    assert r"\c&H00FFFFFF" in events[0]
    assert r"\t(0," not in events[0]

    # default keeps the caller's own behavior untouched.
    ass = ass_render.render_custom_ass(CUES, width=1080, height=1920, style={
        "syncStyle": "default", "entryAnimation": "none",
        "wordAnimation": "none", "exitAnimation": "none",
    }, ratio="9:16")
    events = _events(ass)
    assert r"\t(" not in events[0]


def test_no_animations_emit_plain_events():
    ass = ass_render.render_custom_ass(CUES, width=1080, height=1920, style={
        "entryAnimation": "none",
        "wordAnimation": "none",
        "exitAnimation": "none",
    }, ratio="9:16")
    events = _events(ass)
    assert events[0].count(r"\t(") == 0
    assert r"\fad" not in "\n".join(events)
    # Hidden placeholders keep line geometry for the not-yet-spoken word.
    assert r"{\alpha&HFF&}world" in events[0]


def test_karaoke_uses_kf_fill_with_word_duration():
    ass = ass_render.render_ass(CUES, template="karaoke", style={
        "wordAnimation": "karaoke", "animationSpeed": 1.0,
    })
    events = _events(ass)
    # \kf dur is the spoken word's own window in centiseconds (0.6s -> 60).
    assert r"\kf60}" in events[0]
    assert r"\kf140}" in events[1]
    # SecondaryColour in the header is the highlight (neon-karaoke = #FF2E63)
    # so \kf fills left->right, matching the preview sweep.
    assert "&H00632EFF" in ass.split("[Events]")[0]


def test_word_boxes_emit_box_tags_per_state():
    ass = ass_render.render_ass([{"text": "A B C", "start": 0.0, "end": 3.0}],
                                template="pill", style={})
    events = _events(ass)
    # Active word uses the highlight box (modern-pill = #3B82F6); hidden word
    # stays transparent placeholder.
    assert r"\1a&H60\4a&H00\3c&H00F6823B\bord3\be1" in events[0]
    assert r"{\alpha&HFF&}C" in events[0]