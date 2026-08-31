"""Audio extraction from video using the bundled static ffmpeg binary."""

import subprocess
from pathlib import Path

import imageio_ffmpeg

FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()


def extract_audio(
    video: str | Path,
    out_wav: str | Path | None = None,
    sample_rate: int = 16000,
) -> Path:
    """Extract the audio track of `video` as a 16 kHz mono WAV file."""
    video = Path(video)
    if out_wav is None:
        out_wav = video.with_suffix(".wav")
    out_wav = Path(out_wav)

    cmd = [
        FFMPEG,
        "-y",
        "-i", str(video),
        "-vn",
        "-ac", "1",
        "-ar", str(sample_rate),
        "-acodec", "pcm_s16le",
        str(out_wav),
    ]
    subprocess.run(cmd, check=True, capture_output=True)
    return out_wav