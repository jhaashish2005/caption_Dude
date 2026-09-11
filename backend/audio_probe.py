"""Shared ffmpeg helpers built around the bundled static binary."""

import json
import re
import subprocess
from pathlib import Path

import imageio_ffmpeg

FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()


def probe_duration(media: str | Path) -> float:
    """Return media duration in seconds using ffprobe-parsing via ffmpeg -i."""
    cmd = [FFMPEG, "-i", str(media)]
    try:
        result = subprocess.run(cmd, capture_output=True, text=True, timeout=120)
        err = result.stderr
    except subprocess.TimeoutExpired:
        return 0.0
    m = re.search(r"Duration:\s*(\d+):(\d+):(\d+)(?:\.(\d+))?", err)
    if not m:
        return 0.0
    h, mi, s = int(m.group(1)), int(m.group(2)), int(m.group(3))
    frac = int(m.group(4) or 0)
    return h * 3600 + mi * 60 + s + frac / 100.0


def extract_audio(video: str | Path, out_wav: str | Path,
                  sample_rate: int = 16000) -> Path:
    """Extract a mono 16 kHz PCM WAV from a video file."""
    cmd = [
        FFMPEG, "-y",
        "-i", str(video),
        "-vn", "-ac", "1", "-ar", str(sample_rate),
        "-acodec", "pcm_s16le",
        str(out_wav),
    ]
    subprocess.run(cmd, check=True, capture_output=True)
    return Path(out_wav)


def extract_audio_enhanced(video: str | Path, out_wav: str | Path,
                           sample_rate: int = 16000, strength: str = "medium") -> Path:
    """Extract a mono 16 kHz WAV with noise reduction for cleaner transcription.

    Uses ffmpeg's built-in filters so no extra dependencies are needed:
      * afftdn  – adaptive noise reduction (FFT-based spectral denoising)
      * highpass/lowpass – trim hum / hiss outside the speech band

    ``strength`` maps the ``nr`` (noise reduction) level of afftdn:
      light  -> 8, medium -> 16, strong -> 26
    """
    nr = {"light": "8", "medium": "16", "strong": "26"}.get(strength, "16")
    cmd = [
        FFMPEG, "-y",
        "-i", str(video),
        "-vn", "-ac", "1", "-ar", str(sample_rate),
        "-af",
        f"highpass=f=80,lowpass=f=7500,afftdn=nr={nr}:nf=-55",
        "-acodec", "pcm_s16le",
        str(out_wav),
    ]
    subprocess.run(cmd, check=True, capture_output=True)
    return Path(out_wav)


def get_dimensions(media: str | Path) -> tuple[int, int] | None:
    """Return (width, height) of a video, or None if unknown."""
    cmd = [FFMPEG, "-i", str(media)]
    try:
        result = subprocess.run(cmd, capture_output=True, text=True, timeout=120)
        m = re.search(r"(\d{2,5})x(\d{2,5})", result.stderr)
        return (int(m.group(1)), int(m.group(2))) if m else None
    except subprocess.TimeoutExpired:
        return None


def _gcd(a: int, b: int) -> int:
    while b:
        a, b = b, a % b
    return a or 1


def aspect_ratio_string(width: int, height: int) -> str:
    """Reduce a resolution to its simplest ``W:H`` ratio (e.g. 1080×1920 → "9:16")."""
    g = _gcd(width, height)
    return f"{width // g}:{height // g}"


def orientation_of(width: int, height: int) -> str:
    """Return 'portrait', 'landscape' or 'square' for a resolution."""
    if width == height:
        return "square"
    return "portrait" if height > width else "landscape"


def probe_video_info(media: str | Path) -> dict:
    """Probe a video and return a dict of detection metadata.

    Keys: ``width``, ``height`` (int or None), ``aspect_ratio`` and
    ``orientation`` (empty string when unknown).
    """
    dims = get_dimensions(media)
    if not dims:
        return {"width": None, "height": None, "aspect_ratio": "", "orientation": ""}
    w, h = dims
    return {
        "width": w,
        "height": h,
        "aspect_ratio": aspect_ratio_string(w, h),
        "orientation": orientation_of(w, h),
    }


def build_force_style(opts: dict | None = None) -> str:
    """Build an ffmpeg ASS force_style string from user caption-style options.

    Colors are given as #RRGGBB and converted to libass BBGGRR format.
    """
    o = opts or {}
    font = o.get("font") or "DejaVu Sans"
    size = int(o.get("fontSize") or 18)
    primary = _hex_to_ass(o.get("primaryColor")) or "&H00FFFFFF"
    outline_c = _hex_to_ass(o.get("outlineColor")) or "&H00101010"
    if o.get("backColor"):
        back_c = _hex_to_ass(o.get("backColor")) or "&H80000000"
    else:
        back_c = "&H80000000"
    outline = int(o.get("outline") if o.get("outline") is not None else 2)
    shadow = int(o.get("shadow") if o.get("shadow") is not None else 0)
    bold = "1" if o.get("bold") else "0"
    align = int(o.get("alignment") or 2)

    parts = [
        f"FontName={font}",
        f"FontSize={size}",
        f"PrimaryColour={primary}",
        f"OutlineColour={outline_c}",
        f"BackColour={back_c}",
        f"Outline={outline}",
        f"Shadow={shadow}",
        f"Bold={bold}",
        f"Alignment={align}",
    ]
    return ",".join(parts)


def _hex_to_ass(color: str | None) -> str | None:
    """Convert a #RRGGBB (or RRGGBB) hex to libass &HAABBGGRR."""
    if not color:
        return None
    hex_val = color.lstrip("#")
    if len(hex_val) != 6:
        return None
    r, g, b = hex_val[0:2], hex_val[2:4], hex_val[4:6]
    return f"&H00{b}{g}{r}".upper()


def burn_subs(video: str | Path, srt_path: str | Path,
              out_video: str | Path, style: dict | None = None,
              canvas: tuple[int, int] | None = None,
              fonts_dir: str | Path | None = None) -> Path:
    """Hard-burn an SRT/ASS file into a video, returning the output path.

    ``style`` is an optional dict of caption-style options (font, color, size…)
    accepted by :func:`build_force_style`. When omitted, a readable default is
    used. NOTE: ``style``/force_style is only applied to ``.srt`` inputs — for
    ``.ass`` subtitles the file already carries its own styling and forcing a
    style would override the template look, so force_style is omitted there.

    ``canvas`` (optional ``(width, height)``) scales + pads the source to an
    exact output canvas before burning, keeping the whole frame visible
    (``object-contain`` style black bars). When omitted the video keeps its
    native resolution.

    ``fonts_dir`` (optional) points at a folder of TTF/OTF files that libass
    loads via the ``subtitles`` filter's ``fontsdir`` option, so bundled Google
    fonts such as Montserrat resolve during the burn just like the preview.
    Defaults to ``backend/fonts`` (next to this module).
    """
    if fonts_dir is None:
        fonts_dir = Path(__file__).resolve().parent / "fonts"
    srt_path = Path(srt_path).resolve()
    ext = srt_path.suffix.lower() or ".srt"
    safe_name = f"_subs_{Path(out_video).stem}{ext}"
    import shutil
    workdir = Path(out_video).parent
    safe_srt = (workdir / safe_name).resolve()
    shutil.copyfile(srt_path, safe_srt)
    if ext == ".ass":
        # ASS carries its own styles — do not force a style or it overrides
        # the template's look/animations.
        force_arg = ""
    else:
        force_style = build_force_style(style)
        force_arg = f":force_style='{force_style}'"
    prefix = ""
    if canvas:
        cw, ch = int(canvas[0]), int(canvas[1])
        prefix = (
            f"scale={cw}:{ch}:force_original_aspect_ratio=decrease,"
            f"pad={cw}:{ch}:(ow-iw)/2:(oh-ih)/2,"
            f"setsar=1,"
        )
    fontdir_arg = ""
    fdir = Path(fonts_dir)
    if fdir.is_dir() and any(fdir.iterdir()):
        # libass fontsdir: forward slashes; the Windows drive-letter colon must
        # be escaped for ffmpeg's filter parser (``\\:`` un-escapes to ``\:``
        # which then survives option splitting).
        fontdir_arg = f":fontsdir={fdir.as_posix().replace(':', '\\\\:')}"
    filter_arg = f"{prefix}subtitles={safe_srt.name}{fontdir_arg}{force_arg}"
    cmd = [
        FFMPEG, "-y",
        "-i", str(video),
        "-vf", filter_arg,
        "-c:a", "copy",
        str(out_video),
    ]
    try:
        r = subprocess.run(cmd, cwd=workdir, capture_output=True, text=True)
        if r.returncode != 0:
            raise RuntimeError(
                f"ffmpeg failed (exit {r.returncode}) burning captions.\n"
                f"{r.stderr.strip()}"
            )
    finally:
        safe_srt.unlink(missing_ok=True)
    return Path(out_video)


def make_thumbnail(video: str | Path, out_jpg: str | Path,
                   at_seconds: float = 0.0) -> Path:
    cmd = [FFMPEG, "-y", "-ss", f"{max(0.0, at_seconds):.3f}",
           "-i", str(video), "-frames:v", "1", str(out_jpg)]
    subprocess.run(cmd, capture_output=True)
    return Path(out_jpg)
