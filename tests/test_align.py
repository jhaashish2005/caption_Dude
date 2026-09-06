"""Tests for the caption-to-audio alignment engine."""

from backend.align import align_cues, offset_cues, tokenize

# A synthetic transcript with known word timings.
WORDS = [
    {"word": "Hello", "start": 1.0, "end": 1.4},
    {"word": "world", "start": 1.4, "end": 2.0},
    {"word": "this", "start": 2.1, "end": 2.3},
    {"word": "is", "start": 2.3, "end": 2.5},
    {"word": "a", "start": 2.5, "end": 2.6},
    {"word": "test", "start": 2.6, "end": 3.2},
    {"word": "goodbye", "start": 4.0, "end": 4.8},
]


def test_tokenize():
    # Apostrophes are kept as part of the token (matches the aligned-word regex).
    assert tokenize("Hello, world! It's 2.") == ["hello", "world", "it's", "2"]


def test_align_reorders_wrong_timings():
    cues = [
        {"start": 0.0, "end": 0.0, "text": "Hello world"},
        {"start": 0.0, "end": 0.0, "text": "This is a test"},
        {"start": 0.0, "end": 0.0, "text": "Goodbye"},
    ]
    out = align_cues(cues, WORDS)
    assert out[0]["start"] == 1.0
    assert out[0]["end"] == 2.0
    assert out[1]["start"] == 2.1
    assert out[1]["end"] == 3.2
    assert out[2]["start"] == 4.0


def test_align_handles_text_case_and_punctuation():
    cues = [{"start": 0.0, "end": 0.0, "text": "HELLO WORLd."}]
    out = align_cues(cues, WORDS)
    assert out[0]["start"] == 1.0


def test_offset_shifts_by_estimate():
    cues = [{"start": 0.5, "end": 1.2, "text": "Hello world"}]
    out = offset_cues(cues, WORDS)
    # expected shift ~ +0.5s so start lands near 1.0
    assert out[0]["start"] == 1.0
    assert out[0]["end"] == 1.7
