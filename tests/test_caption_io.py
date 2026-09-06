"""Tests for caption parsing and serialisation (SRT / VTT)."""

import pytest

from backend.caption_io import parse_captions, to_srt, to_vtt


SRT = (
    "1\n"
    "00:00:01,000 --> 00:00:03,500\n"
    "Hello world\n"
    "\n"
    "2\n"
    "00:00:04,000 --> 00:00:06,000\n"
    "This is a test\n"
)


def test_parse_srt():
    cues = parse_captions(SRT)
    assert len(cues) == 2
    assert cues[0]["start"] == 1.0
    assert cues[0]["end"] == 3.5
    assert cues[0]["text"] == "Hello world"


def test_parse_vtt_header_and_dots():
    vtt = "WEBVTT\n\n1\n00:00:01.500 --> 00:00:02.750\nHi there\n"
    cues = parse_captions(vtt)
    assert len(cues) == 1
    assert cues[0]["start"] == 1.5
    assert cues[0]["end"] == 2.75
    assert cues[0]["text"] == "Hi there"


def test_parse_crlf_and_bom():
    content = "\ufeff" + SRT.replace("\n", "\r\n")
    cues = parse_captions(content)
    assert len(cues) == 2
    assert cues[0]["text"] == "Hello world"


def test_roundtrip_srt():
    cues = parse_captions(SRT)
    out = to_srt(cues)
    assert parse_captions(out) == cues


def test_roundtrip_vtt():
    cues = parse_captions(SRT)
    out = to_vtt(cues)
    assert out.startswith("WEBVTT")
    assert parse_captions(out) == cues


def test_multiline_text_joined():
    srt = "1\n00:00:00,000 --> 00:00:01,000\nline one\nline two\n"
    cues = parse_captions(srt)
    assert cues[0]["text"] == "line one line two"


def test_empty_text_cue_ignored():
    srt = "1\n00:00:00,000 --> 00:00:01,000\n\n2\n00:00:02,000 --> 00:00:03,000\nKeep\n"
    cues = parse_captions(srt)
    assert len(cues) == 1
    assert cues[0]["text"] == "Keep"
