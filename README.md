# CaptionDude

Professional speech-to-text captions for video, synced to every word. Make every word move.



live video : https://drive.google.com/file/d/1Ii_1V70hSLZfHm-YhcHLq3sSFTgxWCD4/view?usp=drive_link

Pipeline:

```
video ──► extract audio (ffmpeg) ──► speech-to-text (faster-whisper) ──► SRT
                                                      │
                                     video + SRT ────┴──► burned-in captioned video (ffmpeg/libass)
```

## Requirements

- Python 3.10+
- No system FFmpeg needed: a static `ffmpeg` binary is bundled via `imageio-ffmpeg`.
- FFmpeg's `subtitles` filter needs `libass`. The bundled binary is a GPL build and
  includes libass; if your environment's build does not, burning captions will fail.

## Install

```powershell
cd D:\project\syncaption
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -e .
```

The faster-whisper model (~75 MB for `tiny`) is downloaded on the first run and
cached in `~/.cache/syncaption/models`. To use a pre-downloaded model there,
just pass its name (`tiny`, `base`, ...); syncaption resolves it from that
cache folder (set `SYNCAPTION_MODELS` to override).

## Usage

Full pipeline (extract → STT → SRT → burned-in video):

```powershell
syncaption run myvideo.mp4
```

Transcribe only, one caption per word (karaoke timing):

```powershell
syncaption run myvideo.mp4 --word-level
```

Audio → SRT only (no video output):

```powershell
syncaption transcribe myvideo.mp4 -o myvideo.srt
```

Burn an existing SRT into a video:

```powershell
syncaption burn myvideo.mp4 myvideo.srt
```

Model size and language:

```powershell
syncaption run myvideo.mp4 --model base.en --language en
```

Outputs (placed next to the input video):

- `myvideo.srt` — timed caption file
- `myvideo_captioned.mp4` — video with captions burned into the frames

## Project layout

- `syncaption/audio.py` — extract audio track as 16 kHz mono WAV
- `syncaption/stt.py` — faster-whisper transcription with word timestamps
- `syncaption/captions.py` — SRT generation (segment- and word-level)
- `syncaption/burn.py` — burn SRT captions into video frames via ffmpeg
- `syncaption/cli.py` — `syncaption` command-line interface
