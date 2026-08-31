"""Burn caption (SRT) files into the video frames using ffmpeg/libass."""

import shutil
import subprocess
from pathlib import Path

import imageio_ffmpeg

FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()


def has_captions(srt: str | Path) -> bool:
    """Return True if the SRT file actually contains any caption blocks."""
    text = Path(srt).read_text(encoding="utf-8", errors="replace")
    return bool(text.strip()) and "-->" in text


def burn(
    video: str | Path,
    srt: str | Path,
    out_video: str | Path | None = None,
    style: str = "FontName=DejaVu Sans,FontSize=16,PrimaryColour=&H00FFFFFF,OutlineColour=&H00101010,Outline=1",
) -> Path:
    """Hardcode the captions of `srt` into `video` and write `out_video`."""
    video = Path(video)
    srt = Path(srt)
    if out_video is None:
        out_video = video.with_stem(video.stem + "_captioned")
    out_video = Path(out_video)

    workdir = out_video.parent
    safe_srt = Path(f"_captions_{out_video.stem}.srt").resolve()
    shutil.copyfile(srt, safe_srt)

    filter_arg = f"subtitles={safe_srt.name}:force_style='{style}'"
    cmd = [
        FFMPEG,
        "-y",
        "-i", str(video),
        "-vf", filter_arg,
        "-c:a", "copy",
        str(out_video),
    ]
    try:
        result = subprocess.run(cmd, cwd=workdir, capture_output=True, text=True)
        if result.returncode != 0:
            raise RuntimeError(
                f"ffmpeg failed (exit {result.returncode}) burning captions.\n"
                f"{result.stderr.strip()}"
            )
    finally:
        safe_srt.unlink(missing_ok=True)
    return out_video