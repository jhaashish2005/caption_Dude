"""Align caption text to the transcribed audio.

Given a list of word-level transcription timestamps
    [{"word": str, "start": float, "end": float}, ...]
and a list of captions (each with text and possibly timing), this module
recomputes reliable start/end times for every caption by matching its words
against the spoken words.

Two strategies are used, depending on the input:

* ``align_cues``  – full re-alignment: for every cue, search the whole
  transcript for the *best matching* contiguous run of words (ignoring sentinel
  boundaries) and assign that run's start/end. This fixes captions whose timing
  is wrong, missing, or offset, regardless of cause.

* ``offset_cues`` – lightweight sync: if the words already match 1:1 in
  position (e.g. the user only shifted everything by a constant offset or
  everything is late/early), apply a single estimated offset rather than doing
  per-cue fuzzy matching. Cheap and fast.
"""

import re
import unicodedata

_WORD_RE = re.compile(r"[\w'\u2019]+", re.UNICODE)


def _norm(word: str) -> str:
    word = unicodedata.normalize("NFKD", word.lower())
    word = "".join(c for c in word if not unicodedata.combining(c))
    return word


def tokenize(text: str) -> list[str]:
    """Split text into normalised lowercase word tokens."""
    return [_norm(t) for t in _WORD_RE.findall(text or "")]


def _word_sequences(words: list[dict]) -> tuple[list[str], list[float], list[float]]:
    """Expand word timestamps into parallel lists of tokens/starts/ends."""
    toks, starts, ends = [], [], []
    for w in words:
        t = _norm((w.get("word") or "").strip())
        if not t:
            continue
        toks.append(t)
        starts.append(float(w.get("start", 0.0)))
        ends.append(float(w.get("end", 0.0)))
    return toks, starts, ends


def _distance(a: str, b: str) -> int:
    """Damerau-style Levenshtein distance used as a per-word match cost."""
    if a == b:
        return 0
    if len(a) < len(b):
        a, b = b, a
    pa, pb = a, b
    if pb in pa:
        return max(0, len(pa) - len(pb))
    if len(pb) == 1:
        return 1
    prev = list(range(len(pb) + 1))
    for i, ca in enumerate(pa, 1):
        cur = [i]
        for j, cb in enumerate(pb, 1):
            cost = 0 if ca == cb else 1
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost))
        prev = cur
    return prev[-1]


def _best_run(tokens: list[str], query: list[str], starts: list[float],
              ends: list[float], window: int = 40):
    """Find the transcript span that best matches `query`.

    Returns (start, end, score) or None if nothing looks like a match.
    """
    qn = len(query)
    if qn == 0:
        return None
    tn = len(tokens)

    best = None
    # Subsequence search: walk the transcript and try windows that start near a
    # matching first token, bounded locally to keep this O(n) in practice.
    leading_penalty = 2.0
    for i in range(tn):
        skip = _distance(tokens[i], query[0])
        if skip > 2 and tokens[i] != query[0]:
            continue
        max_j = min(tn, i + qn + window)
        span_tokens = tokens[i:max_j]
        # score by sum of per-word distances using a greedy match
        score, first_hit, last_hit = _greedy_match(span_tokens, query)
        if score >= 1e8:
            continue
        # Penalise starting the match late in the window: if the first matched
        # transcript word is `first_hit` positions into the window, those words
        # were spoken before this cue, so this is a weaker match.
        score += leading_penalty * first_hit
        if best is None or score < best[0]:
            best = (score, i + first_hit, i + last_hit)
    if best is None:
        return None
    _, si, ei = best
    if si < 0 or ei < si:
        return None
    return (starts[si], ends[ei], best[0])


def _greedy_match(span: list[str], query: list[str]) -> tuple[float, int, int]:
    """Approximate alignment cost + first/last matched transcript indices.

    Returns (cost, first_hit, last_hit) where ``first_hit``/``last_hit`` are the
    positions in ``span`` of the first/last transcript word the query aligned
    to.
    """
    if not span:
        return 1e9, 0, 0
    # Treat this as a subsequence alignment; allow skipping transcript words.
    cost = 0.0
    j = 0
    first_hit = None
    last_hit = None
    for q in query:
        best_k, best_c = None, 1e9
        for k in range(j, min(len(span), j + 8)):
            c = _distance(span[k], q)
            if c < best_c:
                best_c = c
                best_k = k
        if best_k is None or best_c > 3:
            cost += 2.0
        else:
            cost += best_c
            if first_hit is None:
                first_hit = best_k
            last_hit = best_k
            j = best_k + 1
    # Reject clearly unrelated text.
    if len(query) and cost / len(query) > 1.6:
        return 1e9, 0, 0
    return cost, first_hit if first_hit is not None else 0, last_hit if last_hit is not None else 0


def align_cues(cues: list[dict], words: list[dict]) -> list[dict]:
    """Re-time `cues` against `words` (fuzzy full re-alignment)."""
    if not cues or not words:
        return [dict(c, start=c.get("start", 0.0), end=c.get("end", 0.0))
                for c in cues]
    tokens, starts, ends = _word_sequences(words)
    out = []
    for cue in cues:
        query = tokenize(cue.get("text", ""))
        entry = dict(cue)
        if not query:
            entry["start"] = cue.get("start", 0.0)
            entry["end"] = cue.get("end", 0.0)
            out.append(entry)
            continue
        res = _best_run(tokens, query, starts, ends)
        if res is None:
            # fall back to keeping original timing
            entry["start"] = cue.get("start", 0.0)
            entry["end"] = cue.get("end", 0.0)
        else:
            entry["start"] = round(res[0], 3)
            entry["end"] = round(res[1], 3)
        out.append(entry)
    _sort_and_dedupe_starts(out)
    return out


def offset_cues(cues: list[dict], words: list[dict]) -> list[dict]:
    """Estimate a single global offset and shift all cues by it.

    This is exact when the captions already match the transcript token-for-token
    (e.g. same order of words) but differ only by a time shift.
    """
    out = [dict(c) for c in cues]
    if not out:
        return out
    tokens, starts, _ = _word_sequences(words)
    if not tokens:
        return out

    offsets = []
    for cue in out:
        query = tokenize(cue.get("text", ""))
        if not query:
            continue
        # Simple 1:1 token match first; component shift otherwise.
        k = _index_of(tokens, query[0])
        if k >= 0 and k < len(starts) and cue.get("start") is not None:
            offsets.append(starts[k] - float(cue["start"]))
    if not offsets:
        return out
    offsets.sort()
    offset = offsets[len(offsets) // 2]
    for cue in out:
        if cue.get("start") is not None:
            cue["start"] = round(max(0.0, float(cue["start"]) + offset), 3)
            cue["end"] = round(max(0.0, float(cue["end"]) + offset), 3)
    _sort_and_dedupe_starts(out)
    return out


def _index_of(tokens: list[str], tok: str) -> int:
    for i, t in enumerate(tokens):
        if _distance(t, tok) <= 1:
            return i
    return -1


def _sort_and_dedupe_starts(cues: list[dict]) -> None:
    cues.sort(key=lambda c: c.get("start", 0.0))
    prev_end = None
    for cue in cues:
        if prev_end is not None and cue["start"] < prev_end:
            cue["start"] = round(prev_end, 3)
        if cue["end"] <= cue["start"]:
            cue["end"] = round(cue["start"] + 0.2, 3)
        prev_end = max(prev_end or 0.0, cue["end"])
