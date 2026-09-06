"""Rule-based emoji decoration for captions — free & fully offline.

Adds relevant, attractive emojis to each caption line by matching Hindi /
Hinglish / English keywords and emotion words against a compact emoji map,
then falls back to punctuation signals (“!” → 🔥, “?” → 🤔).

Used automatically at transcription time (see ``pipeline.run_auto``) and by
the manual add/remove endpoints in ``main.py``.
"""

import re

# Browser + libass friendly ranges covering common emoji blocks.
_EMOJI_RE = re.compile(
    r"[\U0001F000-\U0001FAFF"
    r"\U00002600-\U000027BF"
    r"\U00002190-\U000021FF"
    r"\U00002B00-\U00002BFF"
    r"\uFE0F\u200D\u00A9\u00AE\u2122]+",
    re.UNICODE,
)

# keyword -> emoji. English + Hindi/Hinglish + Roman Urdu.
KEYWORD_EMOJI: dict[str, str] = {
    # shock / hype
    "wow": "🤯", "insane": "🤯", "crazy": "🤯", "shocking": "🤯",
    "shocked": "🤯", "unbelievable": "🤯", "omg": "😱", "whoa": "😱",
    "unreal": "😱", "kya": "🤔", "kamal": "🤯", "kamaal": "🤯",
    "gazab": "🤯", "jabardast": "🔥", "dhamaka": "💥",
    # fire / energy
    "fire": "🔥", "lit": "🔥", "sick": "🔥", "dope": "🔥", "viral": "🔥",
    "excited": "⚡", "excitement": "⚡", "charge": "⚡", "energy": "⚡",
    "fast": "⚡", "speed": "⚡", "quick": "⚡", "power": "💪", "strong": "💪",
    # love
    "love": "❤️", "loved": "❤️", "luv": "❤️", "pyaar": "❤️",
    "mohabbat": "❤️", "heart": "❤️", "miss": "😢",
    # happiness / laughter
    "happy": "😄", "joy": "😄", "laugh": "😂", "lol": "😂", "funny": "😂",
    "joke": "😂", "haha": "😂", "hasi": "😂", "humor": "😂",
    "fun": "🎉", "party": "🎉", "celebrate": "🎉", "masti": "🎉",
    "dance": "💃", "moj": "🎉",
    # success
    "win": "🏆", "winner": "🏆", "won": "🏆", "success": "🏆",
    "successful": "🏆", "victory": "🏆", "champion": "🏆", "champ": "🏆",
    "jeet": "🏆", "jeete": "🏆", "best": "👑", "greatest": "👑",
    "top": "🚀", "king": "👑", "queen": "👑",
    # money / business
    "money": "💰", "cash": "💰", "rich": "🤑", "paise": "💰", "paisa": "💰",
    "pese": "💰", "rupiya": "💰", "rupaye": "💰", "lakh": "💰",
    "crore": "💰", "billion": "💰", "million": "💰", "dollar": "💰",
    "profit": "📈", "earn": "💰", "business": "💼", "deal": "🏷️",
    "offer": "🏷️", "discount": "🏷️", "free": "🎁", "value": "💎",
    # ideas / mind
    "idea": "💡", "mind": "🧠", "brain": "🧠", "smart": "🧠",
    "think": "🤔", "soch": "🤔", "socho": "🤔", "question": "🤔",
    "doubt": "🤔", "confusion": "🤔", "secret": "🤫", "hidden": "🤫",
    "reveal": "🤫",
    # goals / dreams
    "dream": "🎯", "goal": "🎯", "mission": "🎯", "plans": "🎯",
    # attention
    "watch": "👀", "look": "👀", "see": "👀", "eyes": "👀",
    "dekho": "👀", "dekh": "👀", "dekha": "👀", "suno": "👀",
    "listen": "👀",
    # world / people
    "world": "🌍", "india": "🇮🇳", "global": "🌍", "desh": "🌍",
    "friend": "🤝", "dost": "🤝", "bhai": "🤝", "bro": "🤝",
    "braders": "🤝", "gana": "🤝",
    # feelings
    "sad": "😢", "cry": "😢", "cried": "😢", "crying": "😢", "dukh": "😢",
    "emotional": "🥺", "scared": "😨", "fear": "😨", "darr": "😨",
    "hate": "😡", "angry": "😤", "fight": "😤", "problem": "😖",
    "tired": "😪", "thak": "😪", "sleep": "😴", "soya": "😴",
    "hungry": "😋", "bhook": "😋", "hot": "🥵", "heat": "🥵",
    "garam": "🥵", "cold": "🥶", "chill": "🥶", "thand": "🥶",
    # thanks / god
    "thank": "🙏", "thanks": "🙏", "god": "🙏", "bhagwan": "🙏",
    "bless": "🙏",
    # media / lifestyle
    "video": "📺", "youtube": "📺", "channel": "📺", "subscribe": "🔔",
    "music": "🎵", "song": "🎵", "gaana": "🎵", "movie": "🎬",
    "film": "🎬", "camera": "📸", "photo": "📷", "phone": "📱",
    "game": "🎮", "gaming": "🎮", "play": "🎮",
    "coffee": "☕", "chai": "☕", "food": "🍕", "khana": "🍕",
    "eat": "🍕", "pizza": "🍕", "night": "🌙", "raat": "🌙",
    "moon": "🌙", "star": "⭐", "sun": "☀️",
    "life": "✨", "zindagi": "✨",
    # time
    "morning": "🌅", "subah": "🌅", "week": "📅", "today": "🗓️",
    "year": "🎉",
    # answers / clarity
    "answer": "✅", "solution": "✅", "truth": "💯", "real": "💯",
    "accurate": "💯", "right": "✅",
    # warnings / sops
    "danger": "⚠️", "warning": "⚠️", "careful": "⚠️", "stop": "🛑",
    "dont": "🚫", "mat": "🚫", "nahi": "🙅", "never": "🙅",
    "impossible": "🚫",
    # question words (Hindi)
    "kaun": "🤔", "kahan": "🤔", "kab": "🤔", "kyu": "🤔", "kyon": "🤔",
    "kaise": "🤔", "kese": "🤔",
    # travel
    "travel": "✈️", "trip": "✈️", "journey": "✈️", "flight": "✈️",
    "chaal": "🚗", "gaadi": "🚗",
}

# Punctuation-based fallback when no keyword matched.
_PUNCT_EMOJI: list[tuple[str, str]] = [
    (r"!+$", "🔥"),
    (r"\?+$", "🤔"),
    (r"\.\.\.$", "🤔"),
]

_WORD_SPLIT_RE = re.compile(r"[^\w\u0900-\u097F]+", re.UNICODE)


def _split_words(text: str) -> list[str]:
    """Split into lowercase words, dropping punctuation."""
    return [w for w in _WORD_SPLIT_RE.split(text.lower()) if w]


def _pick_emojis(text: str, max_emojis: int = 2) -> list[str]:
    """Choose 1-2 emojis for a caption line (content- then punctuation-driven)."""
    # Skip extra marks on already-emoji lines.
    if _EMOJI_RE.search(text):
        return []

    found: list[str] = []
    for word in _split_words(text):
        emoji = KEYWORD_EMOJI.get(word)
        if emoji and emoji not in found:
            found.append(emoji)
            if len(found) >= max_emojis:
                break

    if not found:
        for pattern, emoji in _PUNCT_EMOJI:
            if re.search(pattern, text.strip()):
                found.append(emoji)
                break

    return found


def describe_cues(text: str, max_emojis: int = 2) -> list[str]:
    return _pick_emojis(text, max_emojis)


def decorate_cues(cues: list[dict], max_emojis: int = 2) -> list[dict]:
    """Append chosen emojis to each cue's text (and word list) in place."""
    for cue in cues or []:
        text = (cue.get("text") or "").strip()
        if not text:
            continue
        emojis = _pick_emojis(text, max_emojis)
        if not emojis:
            continue
        joined = "".join(emojis)
        cue["text"] = f"{text} {joined}"
        end = float(cue.get("end") or 0) or (float(cue.get("start") or 0) or 0) + 1.0
        start = max(float(cue.get("start") or 0), end - 0.3)
        words = cue.get("words")
        if isinstance(words, list):
            words.append({"word": " ".join(emojis), "start": start, "end": end})
    return cues


def strip_emojis(cues: list[dict]) -> list[dict]:
    """Remove emojis from cue text and drop emoji-only word entries."""
    for cue in cues or []:
        text = cue.get("text") or ""
        stripped = _EMOJI_RE.sub("", text)
        stripped = re.sub(r"\s{2,}", " ", stripped).strip()
        cue["text"] = stripped
        words = cue.get("words")
        if isinstance(words, list):
            cue["words"] = [w for w in words if not _EMOJI_RE.fullmatch((w.get("word") or "").strip())]
    return cues