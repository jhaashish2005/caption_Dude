"""SQLite persistence for the CaptionDude web app.

A single database file holds:
  * videos    – the uploaded source files plus their pipeline status
  * captions  – generated / imported / edited caption sets (JSON cue arrays)

Thread usage: SQLite connections are created per-call (short lived). The
background transcription worker writes through a dedicated connection with a
thread-local lock so we never share a connection across threads.
"""

import json
import sqlite3
import threading
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path

_lock = threading.Lock()
_db_path: Path | None = None


def init(database_path: str | Path) -> None:
    global _db_path
    _db_path = Path(database_path)
    _db_path.parent.mkdir(parents=True, exist_ok=True)
    with _connect() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS videos (
                id          TEXT PRIMARY KEY,
                file_name   TEXT NOT NULL,
                original_name TEXT NOT NULL,
                path        TEXT NOT NULL,
                status      TEXT NOT NULL DEFAULT 'uploaded',
                stage       TEXT,
                progress    REAL DEFAULT 0,
                error       TEXT,
                language    TEXT,
                duration    REAL,
                created_at  TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS captions (
                id          INTEGER PRIMARY KEY AUTOINCREMENT,
                video_id    TEXT NOT NULL,
                kind        TEXT NOT NULL DEFAULT 'auto',
                source      TEXT NOT NULL DEFAULT 'transcription',
                format      TEXT NOT NULL DEFAULT 'json',
                content     TEXT NOT NULL,
                created_at  TEXT NOT NULL,
                FOREIGN KEY (video_id) REFERENCES videos(id)
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS templates (
                id            TEXT PRIMARY KEY,
                name          TEXT NOT NULL,
                description   TEXT NOT NULL DEFAULT '',
                preview       TEXT NOT NULL DEFAULT '',
                best_for      TEXT NOT NULL DEFAULT '',
                customizable  TEXT NOT NULL DEFAULT 'Full',
                tags          TEXT NOT NULL DEFAULT '[]',
                features      TEXT NOT NULL DEFAULT '[]',
                style         TEXT NOT NULL,
                is_custom     INTEGER NOT NULL DEFAULT 0,
                created_at    TEXT NOT NULL
            )
            """
        )
        # Lightweight migration: track that a video is a burned output of another.
        try:
            conn.execute("ALTER TABLE videos ADD COLUMN source_video_id TEXT")
        except sqlite3.OperationalError:
            pass  # column already exists

        # Lightweight migration: source video detection metadata (canvas/format).
        for col, decl in (("width", "INTEGER"), ("height", "INTEGER"),
                          ("aspect_ratio", "TEXT"), ("orientation", "TEXT"),
                          ("canvas", "TEXT")):
            try:
                conn.execute(f"ALTER TABLE videos ADD COLUMN {col} {decl}")
            except sqlite3.OperationalError:
                pass  # column already exists


@contextmanager
def _connect():
    if _db_path is None:
        raise RuntimeError("database not initialised")
    conn = sqlite3.connect(str(_db_path), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    try:
        with _lock:
            yield conn
    finally:
        conn.commit()
        conn.close()


def now() -> str:
    return datetime.now(timezone.utc).isoformat()


def new_id() -> str:
    return uuid.uuid4().hex


def create_video(file_name: str, original_name: str, path: str) -> dict:
    vid = new_id()
    with _connect() as conn:
        conn.execute(
            "INSERT INTO videos (id, file_name, original_name, path, status, created_at) "
            "VALUES (?, ?, ?, ?, 'uploaded', ?)",
            (vid, file_name, original_name, path, now()),
        )
    return get_video(vid)


def create_burned_video(file_name: str, original_name: str, path: str,
                        source_video_id: str,
                        source_name: str = "") -> dict:
    """Register a burned (template-applied) output as its own listable video."""
    vid = new_id()
    with _connect() as conn:
        conn.execute(
            "INSERT INTO videos (id, file_name, original_name, path, status, stage, "
            "progress, source_video_id, created_at) "
            "VALUES (?, ?, ?, ?, 'ready', 'done', 1.0, ?, ?)",
            (vid, file_name, original_name, path, source_video_id, now()),
        )
    return get_video(vid)


def _row_video(row: sqlite3.Row) -> dict:
    data = dict(row)
    raw_canvas = data.get("canvas")
    if raw_canvas:
        try:
            data["canvas"] = json.loads(raw_canvas)
        except ValueError:
            data["canvas"] = None
    else:
        data["canvas"] = None
    return data


def get_video(video_id: str) -> dict | None:
    with _connect() as conn:
        row = conn.execute("SELECT * FROM videos WHERE id=?", (video_id,)).fetchone()
    return _row_video(row) if row else None


def list_videos() -> list[dict]:
    with _connect() as conn:
        rows = conn.execute("SELECT * FROM videos ORDER BY created_at DESC").fetchall()
    return [_row_video(r) for r in rows]


def list_burned(source_video_id: str) -> list[dict]:
    with _connect() as conn:
        rows = conn.execute(
            "SELECT * FROM videos WHERE source_video_id=? ORDER BY created_at DESC",
            (source_video_id,),
        ).fetchall()
    return [_row_video(r) for r in rows]


def update_video(video_id: str, **fields) -> None:
    if not fields:
        return
    allowed = {"status", "stage", "progress", "error", "language", "duration",
               "width", "height", "aspect_ratio", "orientation", "canvas"}
    sets = ", ".join(f"{k}=?" for k in fields if k in allowed)
    values = [fields[k] for k in fields if k in allowed]
    if not sets:
        return
    with _connect() as conn:
        conn.execute(f"UPDATE videos SET {sets} WHERE id=?", (*values, video_id))


def add_captions(video_id: str, kind: str, source: str, cues: list[dict]) -> int:
    content = json.dumps(cues, ensure_ascii=False)
    with _connect() as conn:
        cur = conn.execute(
            "INSERT INTO captions (video_id, kind, source, content, created_at) "
            "VALUES (?, ?, ?, ?, ?)",
            (video_id, kind, source, content, now()),
        )
        # Prefer exactly the most recent caption set for simple "active" lookup.
        # Delete older "auto"/"manual" sets so the latest edit wins; keep history
        # of imports minimal by replacing import sets too.
    return cur.lastrowid


def save_captions(video_id: str, kind: str, source: str, cues: list[dict]) -> int:
    """Replace the active caption set of a given kind/source with new cues."""
    content = json.dumps(cues, ensure_ascii=False)
    with _connect() as conn:
        conn.execute("DELETE FROM captions WHERE video_id=? AND kind=? AND source=?",
                     (video_id, kind, source))
        cur = conn.execute(
            "INSERT INTO captions (video_id, kind, source, content, created_at) "
            "VALUES (?, ?, ?, ?, ?)",
            (video_id, kind, source, content, now()),
        )
    return cur.lastrowid


def get_captions(video_id: str, kind: str | None = None,
                 source: str | None = None) -> list[dict] | None:
    sql = "SELECT * FROM captions WHERE video_id=?"
    params: list = [video_id]
    if kind:
        sql += " AND kind=?"
        params.append(kind)
    if source:
        sql += " AND source=?"
        params.append(source)
    sql += " ORDER BY created_at DESC, id DESC LIMIT 1"
    with _connect() as conn:
        row = conn.execute(sql, params).fetchone()
    if not row:
        return None
    try:
        return json.loads(row["content"])
    except ValueError:
        return None


def list_caption_sets(video_id: str) -> list[dict]:
    with _connect() as conn:
        rows = conn.execute(
            "SELECT id, kind, source, created_at FROM captions WHERE video_id=? "
            "ORDER BY created_at DESC",
            (video_id,),
        ).fetchall()
    return [dict(r) for r in rows]


def _delete_video(video_id: str) -> None:
    """Remove a video (and its burned outputs) and all of their caption sets."""
    with _connect() as conn:
        children = conn.execute(
            "SELECT id FROM videos WHERE source_video_id=?", (video_id,)
        ).fetchall()
        for ch in children:
            conn.execute("DELETE FROM captions WHERE video_id=?", (ch["id"],))
        conn.execute("DELETE FROM videos WHERE source_video_id=?", (video_id,))
        conn.execute("DELETE FROM captions WHERE video_id=?", (video_id,))
        conn.execute("DELETE FROM videos WHERE id=?", (video_id,))


def seed_templates(seed: list[dict]) -> None:
    """Sync the built-in templates with the shipped seed.

    Built-in rows (``is_custom=0``) that no longer exist in the seed are
    removed and every seeded template is upserted, so updating the template
    library (adding/renaming/replacing styles) is reflected on the next boot
    without ever touching a user's custom templates.
    """
    seed_ids = {t["id"] for t in seed}
    with _connect() as conn:
        rows = conn.execute(
            "SELECT id FROM templates WHERE is_custom=0"
        ).fetchall()
        for row in rows:
            if row["id"] not in seed_ids:
                conn.execute("DELETE FROM templates WHERE id=?", (row["id"],))
    for tpl in seed:
        existing = get_template(tpl["id"])
        if existing is None:
            create_template(
                tpl_id=tpl["id"],
                name=tpl["name"],
                description=tpl.get("description", ""),
                preview=tpl.get("preview", ""),
                best_for=tpl.get("best_for", ""),
                customizable=tpl.get("customizable", "Full"),
                tags=tpl.get("tags", []),
                features=tpl.get("features", []),
                style=tpl.get("style", {}),
                is_custom=0,
            )
        else:
            update_template(
                tpl["id"],
                name=tpl["name"],
                description=tpl.get("description", ""),
                preview=tpl.get("preview", ""),
                best_for=tpl.get("best_for", ""),
                customizable=tpl.get("customizable", "Full"),
                tags=tpl.get("tags", []),
                features=tpl.get("features", []),
                style=tpl.get("style", {}),
            )


def _row_template(row: sqlite3.Row) -> dict:
    data = dict(row)
    try:
        data["tags"] = json.loads(data["tags"])
    except ValueError:
        data["tags"] = []
    try:
        data["features"] = json.loads(data["features"])
    except ValueError:
        data["features"] = []
    try:
        data["style"] = json.loads(data["style"])
    except ValueError:
        data["style"] = {}
    data["bestFor"] = data.pop("best_for", "")
    data["isCustom"] = bool(data.pop("is_custom", 0))
    data["createdAt"] = data.pop("created_at", now())
    return data


def list_templates() -> list[dict]:
    with _connect() as conn:
        rows = conn.execute("SELECT * FROM templates ORDER BY is_custom, name").fetchall()
    return [_row_template(r) for r in rows]


def get_template(tpl_id: str) -> dict | None:
    with _connect() as conn:
        row = conn.execute("SELECT * FROM templates WHERE id=?", (tpl_id,)).fetchone()
    return _row_template(row) if row else None


def create_template(tpl_id: str | None = None, name: str = "Untitled", description: str = "",
                    preview: str = "", best_for: str = "", customizable: str = "Full",
                    tags: list | None = None, features: list | None = None,
                    style: dict | None = None, is_custom: int = 1) -> dict:
    tid = tpl_id or new_id()
    with _connect() as conn:
        conn.execute(
            "INSERT INTO templates (id, name, description, preview, best_for, "
            "customizable, tags, features, style, is_custom, created_at) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (tid, name, description, preview, best_for, customizable,
             json.dumps(tags or [], ensure_ascii=False),
             json.dumps(features or [], ensure_ascii=False),
             json.dumps(style or {}, ensure_ascii=False),
             1 if is_custom else 0, now()),
        )
    tpl = get_template(tid)
    assert tpl is not None
    return tpl


def update_template(tpl_id: str, name: str | None = None, description: str | None = None,
                    preview: str | None = None, best_for: str | None = None,
                    customizable: str | None = None, tags: list | None = None,
                    features: list | None = None, style: dict | None = None) -> dict | None:
    existing = get_template(tpl_id)
    if existing is None:
        return None
    new_name = name if name is not None else existing["name"]
    new_desc = existing["description"] if description is None else description
    new_preview = existing["preview"] if preview is None else preview
    new_best = existing["bestFor"] if best_for is None else best_for
    new_custom = existing["customizable"] if customizable is None else customizable
    new_tags = existing["tags"] if tags is None else tags
    new_features = existing["features"] if features is None else features
    new_style = existing["style"] if style is None else style
    with _connect() as conn:
        conn.execute(
            "UPDATE templates SET name=?, description=?, preview=?, best_for=?, "
            "customizable=?, tags=?, features=?, style=? WHERE id=?",
            (new_name, new_desc, new_preview, new_best, new_custom,
             json.dumps(new_tags, ensure_ascii=False),
             json.dumps(new_features, ensure_ascii=False),
             json.dumps(new_style, ensure_ascii=False), tpl_id),
        )
    return get_template(tpl_id)


def delete_template(tpl_id: str) -> bool:
    with _connect() as conn:
        cur = conn.execute("DELETE FROM templates WHERE id=?", (tpl_id,))
    return cur.rowcount > 0
