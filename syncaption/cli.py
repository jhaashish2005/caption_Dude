"""Command-line interface for the syncaption pipeline."""

import argparse
import sys
from pathlib import Path

from .audio import extract_audio
from .burn import burn, has_captions
from .captions import write_srt
from .stt import transcribe


def _run(args: argparse.Namespace) -> None:
    """Full pipeline: extract audio -> speech-to-text -> SRT -> burned-in video."""
    video = Path(args.video)
    if not video.exists():
        sys.exit(f"video not found: {video}")

    print(f"[1/4] extracting audio from {video}")
    wav = extract_audio(video)

    try:
        print(f"[2/4] transcribing with faster-whisper model '{args.model}'")
        segments, info = transcribe(wav, model_size=args.model, language=args.language)
        print(
            f"      detected language: {info.language} "
            f"(probability {info.language_probability}), {len(segments)} segments"
        )

        print("[3/4] writing SRT caption file")
        srt = write_srt(segments, video.with_suffix(".srt"), word_level=args.word_level)

        if args.no_burn:
            print(f"SRT written: {srt}")
        elif not has_captions(srt):
            print(f"SRT written:     {srt}")
            print("No speech detected; skipping burn-in.")
        else:
            print("[4/4] burning captions into video")
            out = burn(video, srt, video.with_stem(video.stem + "_captioned"))
            print(f"SRT written:     {srt}")
            print(f"Captioned video: {out}")
    finally:
        wav.unlink(missing_ok=True)


def _transcribe(args: argparse.Namespace) -> None:
    video = Path(args.video)
    if not video.exists():
        sys.exit(f"video not found: {video}")

    print(f"[1/2] extracting audio from {video}")
    wav = extract_audio(video)
    try:
        print(f"[2/2] transcribing with faster-whisper model '{args.model}'")
        segments, info = transcribe(wav, model_size=args.model, language=args.language)
        srt = write_srt(segments, args.out, word_level=args.word_level)
        print(f"detected language: {info.language} (probability {info.language_probability})")
        print(f"SRT written: {srt}")
    finally:
        wav.unlink(missing_ok=True)


def _burn(args: argparse.Namespace) -> None:
    video = Path(args.video)
    srt = Path(args.srt)
    if not video.exists():
        sys.exit(f"video not found: {video}")
    if not srt.exists():
        sys.exit(f"srt not found: {srt}")
    if not has_captions(srt):
        sys.exit(f"srt contains no captions: {srt}")
    out = burn(video, srt)
    print(f"Captioned video: {out}")


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="syncaption",
        description="Autogenerate lightweight speech-to-text captions for video "
                    "and sync them to the video.",
    )
    sub = parser.add_subparsers(dest="cmd", required=True)

    run = sub.add_parser("run", help="full pipeline")
    run.add_argument("video", help="path to input video (mp4, mkv, webm, ...)")
    run.add_argument("--model", default="tiny", choices=["tiny", "tiny.en", "base", "base.en", "small"],
                     help="Whisper model size (default: tiny)")
    run.add_argument("--language", default=None, help="e.g. 'en'; auto-detected if omitted")
    run.add_argument("--word-level", action="store_true", help="one caption per word")
    run.add_argument("--no-burn", action="store_true", help="skip burning; write SRT only")
    run.set_defaults(func=_run)

    tr = sub.add_parser("transcribe", help="audio -> SRT only")
    tr.add_argument("video")
    tr.add_argument("-o", "--out", default=None, help="output SRT path (default: video path + .srt)")
    tr.add_argument("--model", default="tiny", choices=["tiny", "tiny.en", "base", "base.en", "small"])
    tr.add_argument("--language", default=None)
    tr.add_argument("--word-level", action="store_true")
    tr.set_defaults(func=_transcribe)

    bn = sub.add_parser("burn", help="video + SRT -> burned-in video")
    bn.add_argument("video")
    bn.add_argument("srt")
    bn.set_defaults(func=_burn)

    return parser


def main(argv: list[str] | None = None) -> None:
    args = build_parser().parse_args(argv)
    args.func(args)


if __name__ == "__main__":
    main()