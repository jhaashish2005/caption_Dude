"""Background transcription jobs.

Each uploaded video goes through:
    uploaded -> extracting audio -> transcribing -> transcribed
with a per-video progress value and stage persisted to SQLite so the frontend
can poll status.

Transcription runs in a daemon thread using the cached faster-whisper model;
word-level timestamps are produced so captions can be synchronised precisely.
"""

import threading
import traceback

from . import db


class JobRunner:
    """Simple fire-and-forget thread pool keyed by a unique job id.

    Jobs are keyed by an opaque ``key`` (e.g. ``"{video_id}:burn"``) so that
    distinct operations on the same video never block each other, while
    re-triggering the exact same operation is de-duplicated.
    """

    def __init__(self) -> None:
        self._active: dict[str, threading.Thread] = {}
        self._lock = threading.Lock()

    def start(self, key: str, worker: callable) -> None:
        with self._lock:
            existing = self._active.get(key)
            # Drop any stale entry that has since finished.
            if existing is None or not existing.is_alive():
                self._active.pop(key, None)
                t = threading.Thread(target=self._run, args=(key, worker), daemon=True)
                self._active[key] = t
                t.start()

    def _run(self, key: str, worker: callable) -> None:
        video_id = key.split(":", 1)[0]
        try:
            worker(video_id)
        except Exception:  # noqa: BLE001
            db.update_video(video_id, status="error",
                            error=traceback.format_exc()[-2000:])
        finally:
            with self._lock:
                self._active.pop(key, None)


runner = JobRunner()
