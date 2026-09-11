"""Server-side output-canvas helpers.

Mirrors ``frontend/src/canvas.ts`` so the burned export and the live preview
agree on: which output format a video resolves to, its pixel dimensions, the
caption safe zones, and clamped caption positions.

Formats:
  * 9:16  → 1080×1920 (Reels / Shorts / TikTok)
  * 4:5   → 1080×1350 (Instagram portrait)
  * 1:1   → 1080×1080 (square)
  * 16:9  → 1920×1080 (YouTube / desktop)
"""

PRESET_DIMS = {
    "9:16": (1080, 1920),
    "4:5": (1080, 1350),
    "1:1": (1080, 1080),
    "16:9": (1920, 1080),
}

_PRESET_RATIO = {k: w / h for k, (w, h) in PRESET_DIMS.items()}


def _closest_format_ratio(width: int, height: int) -> str:
    if width <= 0 or height <= 0:
        return "16:9"
    ratio = width / height
    best = "16:9"
    best_delta = float("inf")
    for f, r in _PRESET_RATIO.items():
        delta = abs(ratio - r)
        if delta < best_delta:
            best_delta = delta
            best = f
    return best


def resolve_canvas(canvas_info: dict | None, dims: tuple[int, int] | None) -> dict:
    """Resolve the output (width, height, ratio) for a burn.

    ``canvas_info`` is the stored ``videos.canvas`` JSON (``{"mode", "aspectRatio"}``).
    Auto (or a manual value of ``auto``) exports at the source's native resolution;
    a manual preset exports at the preset's pixel size (scaled + padded to fit).
    """
    info = canvas_info or {}
    mode = info.get("mode") or "auto"
    ar = info.get("aspectRatio") or "auto"

    manual = mode == "manual" and ar != "auto" and ar in PRESET_DIMS
    if manual:
        w, h = PRESET_DIMS[ar]
        return {"width": w, "height": h, "ratio": ar, "is_manual": True}

    if dims and dims[0] > 0 and dims[1] > 0:
        w, h = int(dims[0]), int(dims[1])
        return {"width": w, "height": h,
                "ratio": _closest_format_ratio(w, h), "is_manual": False}

    # Unknown source: fall back to a 16:9 canvas.
    return {"width": 1920, "height": 1080, "ratio": "16:9", "is_manual": False}


def safe_zone_for(ratio: str) -> dict:
    """Normalised caption safe zone (fractions of width/height) per format."""
    return {
        "9:16": {"top": 0.14, "bottom": 0.13, "left": 0.06, "right": 0.06},
        "4:5": {"top": 0.12, "bottom": 0.11, "left": 0.06, "right": 0.06},
        "1:1": {"top": 0.10, "bottom": 0.10, "left": 0.08, "right": 0.08},
    }.get(ratio, {"top": 0.09, "bottom": 0.09, "left": 0.10, "right": 0.10})


def clamp_pos(x: float, y: float, ratio: str) -> tuple[float, float]:
    """Clamp normalised caption position into the format's safe zone."""
    z = safe_zone_for(ratio)
    return (
        min(1 - z["right"], max(z["left"], x)),
        min(1 - z["bottom"], max(z["top"], y)),
    )