"""Translation of caption cues using the free online Google Translate API.

Uses ``deep-translator`` (no heavy ML deps, does not pull torch) so the
existing faster-whisper / ctranslate2 stack stays untouched. Falls back to
returning the original text if translation is unavailable (offline / rate
limit) so caption generation never blocks on the network.
"""

from typing import Optional

_DEFAULT_TARGET = "en"


def _make_translator(source: Optional[str], target: str):
    from deep_translator import GoogleTranslator
    if source:
        return GoogleTranslator(source=source, target=target)
    return GoogleTranslator(target=target)


def translate_cues(cues: list[dict], source: Optional[str] = None,
                   target: str = _DEFAULT_TARGET) -> list[dict]:
    """Translate each cue's ``text`` in-place-style and return new cue list.

    Text is translated one cue at a time and wrapped in a try/except so a
    single failure degrades gracefully (original text preserved).
    """
    translator = _make_translator(source, target)
    out: list[dict] = []
    for cue in cues:
        text = (cue.get("text") or "").strip()
        translated = _try_translate(translator, text)
        out.append({**cue, "text": translated or text})
    return out


def _try_translate(translator, text: str) -> Optional[str]:
    if not text:
        return text
    try:
        result = translator.translate(text)
        return result.strip() if result else None
    except Exception:
        return None
