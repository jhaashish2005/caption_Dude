"""FastAPI application for CaptionDude.

Run (from the project root, with the venv active):
    uvicorn backend.main:app --reload --port 8000

Frontend static build (if present) is served from ``frontend/dist``.
"""

import json
import shutil
import tempfile
from pathlib import Path

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from typing import Optional

from . import caption_io, db, emojify, pipeline, tasks, translate
from .audio_probe import burn_subs, get_dimensions, make_thumbnail, probe_duration, probe_video_info
from .template_seed import SEED_TEMPLATES
ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
DB_PATH = ROOT / "syncaption.db"
UPLOAD_DIR = DATA_DIR / "uploads"
AUDIO_DIR = DATA_DIR / "audio"
CAPTION_DIR = DATA_DIR / "captions"
THUMB_DIR = DATA_DIR / "thumbs"
BURN_DIR = DATA_DIR / "burned"

for d in (UPLOAD_DIR, AUDIO_DIR, CAPTION_DIR, THUMB_DIR, BURN_DIR):
    d.mkdir(parents=True, exist_ok=True)

db.init(DB_PATH)
db.seed_templates(SEED_TEMPLATES)

app = FastAPI(title="CaptionDude API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


from starlette.responses import Response as StarletteResponse


@app.middleware("http")
async def no_cache_html(request, call_next):
    """Don't let the browser cache the SPA HTML, so a fresh reload always
    picks up the latest JS bundle (assets are cache-busted by filename)."""
    response: StarletteResponse = await call_next(request)
    ctype = response.headers.get("content-type", "")
    if "text/html" in ctype:
        response.headers["Cache-Control"] = "no-cache, no-store, must-revalidate"
    return response


@app.get("/api/health")
def health() -> dict:
    return {"status": "ok"}


class TemplatePayload(BaseModel):
    name: str
    description: Optional[str] = None
    preview: Optional[str] = None
    bestFor: Optional[str] = None
    customizable: Optional[str] = "Full"
    tags: Optional[list] = None
    features: Optional[list] = None
    style: Optional[dict] = None
    isCustom: Optional[bool] = False


@app.get("/api/templates")
def list_templates() -> list[dict]:
    return db.list_templates()


@app.post("/api/templates", status_code=201)
def create_template(payload: TemplatePayload) -> dict:
    tpl = db.create_template(
        name=payload.name,
        description=payload.description or "",
        preview=payload.preview or "",
        best_for=payload.bestFor or "",
        customizable=payload.customizable or "Full",
        tags=payload.tags or [],
        features=payload.features or [],
        style=payload.style or {},
        is_custom=1 if payload.isCustom is not False else 0,
    )
    return tpl


@app.put("/api/templates/{template_id}")
def update_template(template_id: str, payload: TemplatePayload) -> dict:
    tpl = db.update_template(
        template_id,
        name=payload.name,
        description=payload.description,
        preview=payload.preview,
        best_for=payload.bestFor,
        customizable=payload.customizable,
        tags=payload.tags,
        features=payload.features,
        style=payload.style,
    )
    if tpl is None:
        raise HTTPException(404, "template not found")
    return tpl


@app.delete("/api/templates/{template_id}")
def delete_template(template_id: str) -> dict:
    tpl = db.get_template(template_id)
    if tpl is None:
        raise HTTPException(404, "template not found")
    if not tpl.get("isCustom"):
        raise HTTPException(400, "built-in templates cannot be deleted")
    db.delete_template(template_id)
    return {"status": "deleted"}


def _serialize_video(v: dict) -> dict:
    """Add frontend-facing fields to a video row (URLs + camelCase meta)."""
    thumb = THUMB_DIR / f"{v['id']}.jpg"
    v["thumbnail_url"] = f"/api/videos/{v['id']}/thumbnail" if thumb.exists() else None
    v["video_url"] = f"/api/videos/{v['id']}/stream"
    v["is_burned"] = bool(v.get("source_video_id"))
    v["caption_sets"] = db.list_caption_sets(v["id"])
    v["aspectRatio"] = v.pop("aspect_ratio", "") or None
    if v.get("canvas") is None:
        v["canvas"] = {"mode": "auto", "aspectRatio": "auto"}
    return v


@app.get("/api/videos")
def list_videos() -> list[dict]:
    return [_serialize_video(v) for v in db.list_videos()]


@app.post("/api/videos", status_code=201)
async def upload_video(file: UploadFile = File(...)) -> dict:
    ext = Path(file.filename or "video").suffix
    if not ext:
        ext = ".mp4"
    file_name = db.new_id() + ext
    target = UPLOAD_DIR / file_name
    with open(target, "wb") as fh:
        shutil.copyfileobj(file.file, fh)
    record = db.create_video(file_name, file.filename or file_name, str(target))
    info = probe_video_info(target)
    fields: dict = {"canvas": json.dumps({"mode": "auto", "aspectRatio": "auto"})}
    if info["width"]:
        fields.update(
            width=info["width"],
            height=info["height"],
            aspect_ratio=info["aspect_ratio"],
            orientation=info["orientation"],
        )
    if fields:
        db.update_video(record["id"], **fields)
    make_thumbnail(target, THUMB_DIR / f"{record['id']}.jpg", 0.0)
    record = db.get_video(record["id"])
    return _serialize_video(record)


@app.get("/api/videos/{video_id}")
def get_video(video_id: str) -> dict:
    video = db.get_video(video_id)
    if not video:
        raise HTTPException(404, "video not found")
    return _serialize_video(video)


@app.post("/api/videos/{video_id}/transcribe")
def start_transcription(video_id: str, language: str | None = None,
                        enhance: str | None = None,
                        emojis: bool = True) -> dict:
    video = db.get_video(video_id)
    if not video:
        raise HTTPException(404, "video not found")
    if enhance is not None and enhance not in ("light", "medium", "strong"):
        raise HTTPException(400, "enhance must be 'light', 'medium', 'strong' or omitted")
    tasks.runner.start(
        f"{video_id}:transcribe",
        lambda vid: pipeline.run_auto(vid, DATA_DIR, language, enhance, emojis),
    )
    return {"status": "started"}


@app.post("/api/videos/{video_id}/import")
async def import_captions(video_id: str, content: str = Form(...),
                          strategy: str = Form("align"),
                          language: str | None = Form(None)) -> dict:
    video = db.get_video(video_id)
    if not video:
        raise HTTPException(404, "video not found")
    tasks.runner.start(
        f"{video_id}:import",
        lambda vid: pipeline.run_import(vid, DATA_DIR, content, strategy, language),
    )
    return {"status": "started"}


class CanvasPayload(BaseModel):
    mode: str = "auto"            # auto | manual
    aspectRatio: str = "auto"     # auto | 9:16 | 4:5 | 1:1 | 16:9


@app.put("/api/videos/{video_id}/canvas")
def set_canvas(video_id: str, payload: CanvasPayload) -> dict:
    video = db.get_video(video_id)
    if not video:
        raise HTTPException(404, "video not found")
    if payload.mode not in ("auto", "manual"):
        raise HTTPException(400, "mode must be 'auto' or 'manual'")
    valid_ratios = {"auto", "9:16", "4:5", "1:1", "16:9"}
    if payload.aspectRatio not in valid_ratios:
        raise HTTPException(
            400, "aspectRatio must be one of 'auto', '9:16', '4:5', '1:1', '16:9'")
    db.update_video(
        video_id,
        canvas=json.dumps({"mode": payload.mode, "aspectRatio": payload.aspectRatio}),
    )
    return _serialize_video(db.get_video(video_id))


@app.get("/api/videos/{video_id}/captions")
def get_captions(video_id: str, kind: str | None = None,
                 source: str | None = None) -> dict:
    cues = db.get_captions(video_id, kind, source)
    if cues is None:
        raise HTTPException(404, "no captions")
    return {"cues": cues}


@app.put("/api/videos/{video_id}/captions")
def save_captions(video_id: str, cues: list[dict]) -> dict:
    # FastAPI will parse a JSON body list into `cues`.
    db.save_captions(video_id, "manual", "edit", cues)
    return {"cues": cues}


@app.post("/api/videos/{video_id}/translate")
def translate_video(video_id: str, target: str = "en",
                    language: str | None = None) -> dict:
    """Translate the active captions to ``target`` and store as the newest set."""
    video = db.get_video(video_id)
    if not video:
        raise HTTPException(404, "video not found")
    cues = (db.get_captions(video_id, "manual", "edit")
            or db.get_captions(video_id, "manual", "import")
            or db.get_captions(video_id, "auto", "grouped")
            or db.get_captions(video_id, "auto", "transcription"))
    if not cues:
        raise HTTPException(404, "no captions to translate")
    src = language or video.get("language")
    translated = translate.translate_cues(cues, source=src, target=target)
    db.save_captions(video_id, "manual", "translated", translated)
    return {"status": "ok", "cues": translated}


def _active_cues(video_id: str) -> list[dict] | None:
    """Newest active caption set, matching the translate endpoint's lookup."""
    return (db.get_captions(video_id, "manual", "edit")
            or db.get_captions(video_id, "manual", "translated")
            or db.get_captions(video_id, "manual", "import")
            or db.get_captions(video_id, "auto", "grouped")
            or db.get_captions(video_id, "auto", "transcription"))


@app.post("/api/videos/{video_id}/emojis")
def add_emojis(video_id: str) -> dict:
    """Automatically add relevant emojis to the active captions."""
    video = db.get_video(video_id)
    if not video:
        raise HTTPException(404, "video not found")
    cues = _active_cues(video_id)
    if not cues:
        raise HTTPException(404, "no captions to decorate")
    emojify.decorate_cues(cues)
    db.save_captions(video_id, "manual", "emoji", cues)
    return {"status": "ok", "cues": cues}


@app.delete("/api/videos/{video_id}/emojis")
def remove_emojis(video_id: str) -> dict:
    """Strip emojis from the active captions."""
    video = db.get_video(video_id)
    if not video:
        raise HTTPException(404, "video not found")
    cues = _active_cues(video_id)
    if not cues:
        raise HTTPException(404, "no captions to clean")
    emojify.strip_emojis(cues)
    db.save_captions(video_id, "manual", "emoji", cues)
    return {"status": "ok", "cues": cues}


@app.get("/api/videos/{video_id}/captions/export")
def export_captions(video_id: str, fmt: str = "srt") -> FileResponse:
    if fmt not in ("srt", "vtt", "txt", "md", "docx"):
        raise HTTPException(400, "fmt must be one of 'srt', 'vtt', 'txt', 'md', 'docx'")
    video = db.get_video(video_id)
    if not video:
        raise HTTPException(404, "video not found")
    cues = (db.get_captions(video_id, "manual", "edit")
            or db.get_captions(video_id, "manual", "translated")
            or db.get_captions(video_id, "manual", "import")
            or db.get_captions(video_id, "auto", "grouped")
            or db.get_captions(video_id, "auto", "transcription"))
    if not cues:
        raise HTTPException(404, "no captions to export")
    stem = Path(video["original_name"]).stem
    if fmt == "srt":
        text = caption_io.to_srt(cues)
        fname = f"{stem}_captions.srt"
        media_type = "application/x-subrip"
    elif fmt == "vtt":
        text = caption_io.to_vtt(cues)
        fname = f"{stem}_captions.vtt"
        media_type = "text/vtt"
    elif fmt == "txt":
        text = caption_io.to_plain(cues)
        fname = f"{stem}_transcript.txt"
        media_type = "text/plain"
    elif fmt == "md":
        text = caption_io.to_markdown(cues)
        fname = f"{stem}_transcript.md"
        media_type = "text/markdown"
    else:  # docx
        bytes_ = _captions_to_docx(cues)
        fname = f"{stem}_transcript.docx"
        return Response(bytes_, media_type=(
            "application/vnd.openxmlformats-officedocument"
            ".wordprocessingml.document"), headers={"Content-Disposition":
            f'attachment; filename="{fname}"'})
    path = CAPTION_DIR / f"{video['id']}.{fmt}"
    path.write_text(text, encoding="utf-8")
    return FileResponse(path, media_type=media_type, filename=fname)


def _captions_to_docx(cues: list[dict]) -> bytes:
    """Render cues as a .docx transcript (lazily; requires python-docx)."""
    try:
        import docx  # package: python-docx
    except ImportError:
        raise HTTPException(501, "docx export unavailable (python-docx not installed)")
    from io import BytesIO

    document = docx.Document()
    document.add_heading("Transcript", level=1)
    for cue in cues:
        text = (cue.get("text") or "").strip()
        if not text:
            continue
        document.add_paragraph(text)
    buf = BytesIO()
    document.save(buf)
    return buf.getvalue()


class BurnStyle(BaseModel):
    model_config = {"extra": "forbid"}
    font: Optional[str] = None
    fontSize: Optional[int] = None
    primaryColor: Optional[str] = None
    outlineColor: Optional[str] = None
    backColor: Optional[str] = None
    highlightColor: Optional[str] = None
    inactiveColor: Optional[str] = None
    shadowColor: Optional[str] = None
    outline: Optional[int] = None
    shadow: Optional[int] = None
    bold: Optional[bool] = None
    fontWeight: Optional[str] = None
    textCase: Optional[str] = None
    letterSpacing: Optional[float] = None
    lineHeight: Optional[float] = None
    positionX: Optional[float] = None
    positionY: Optional[float] = None
    alignment: Optional[int] = None
    maxLines: Optional[int] = None
    maxWords: Optional[int] = None
    showBox: Optional[bool] = None
    wordBehavior: Optional[str] = None
    syncStyle: Optional[str] = None
    entryAnimation: Optional[str] = None
    exitAnimation: Optional[str] = None
    wordAnimation: Optional[str] = None
    animationDuration: Optional[int] = None
    animationSpeed: Optional[float] = None
    template: Optional[str] = None
    wordBox: Optional[str] = None
    boxColor: Optional[str] = None
    boxActiveColor: Optional[str] = None
    boxRadius: Optional[int] = None
    boxPadX: Optional[int] = None
    boxPadY: Optional[int] = None
    markerTextColor: Optional[str] = None
    secondaryColor: Optional[str] = None
    glow: Optional[bool] = None
    glowColor: Optional[str] = None


def _style_dict(s: Optional[BurnStyle]) -> dict:
    if s is None:
        return {}
    return {k: v for k, v in s.model_dump().items() if v is not None}


import time as _time

@app.post("/api/videos/{video_id}/burn")
def burn_video(video_id: str, style: Optional[BurnStyle] = None) -> dict:
    video = db.get_video(video_id)
    if not video:
        raise HTTPException(404, "video not found")
    cues = (db.get_captions(video_id, "manual", "edit")
            or db.get_captions(video_id, "manual", "translated")
            or db.get_captions(video_id, "manual", "import")
            or db.get_captions(video_id, "auto", "grouped")
            or db.get_captions(video_id, "auto", "transcription"))
    if not cues:
        raise HTTPException(404, "no captions to burn")

    style_opts = _style_dict(style)
    template = style_opts.pop("template", None) if style_opts else None
    # Unique output per burn so a new template never reuses a stale file and
    # browser caching never serves an old style.
    tag = str(template).lower().replace(" ", "") if template else "custom"
    ts = _time.strftime("%H%M%S")
    out_name = f"{video['id']}_captioned_{tag}_{ts}.mp4"
    out = BURN_DIR / out_name
    job_key = f"{video['id']}:burn:{tag}:{ts}"

    from . import ass_render, canvas as canvas_util
    dims = get_dimensions(Path(video["path"]))
    canvas = canvas_util.resolve_canvas(video.get("canvas"), dims)
    out_w, out_h = canvas["width"], canvas["height"]
    fit = (out_w, out_h) if dims and (out_w, out_h) != tuple(dims) else None

    if template:
        # Template-based burn: render word-timed ASS for Kalakar-style looks
        overrides = {k: v for k, v in style_opts.items() if v is not None}
        srt = CAPTION_DIR / f"{video['id']}.burnsrc.ass"
        srt.write_text(ass_render.render_ass(
            cues, width=out_w, height=out_h, template=str(template),
            style=overrides, ratio=canvas["ratio"],
        ), encoding="utf-8")
        tasks.runner.start(
            job_key,
            lambda vid: _do_burn_template(vid, Path(video["path"]), srt, out,
                                          video["original_name"], tag, fit),
        )
    else:
        # Custom burn: position-aware ASS honoring style X/Y + safe zones
        srt = CAPTION_DIR / f"{video['id']}.burnsrc.ass"
        srt.write_text(ass_render.render_custom_ass(
            cues, width=out_w, height=out_h, style=style_opts,
            ratio=canvas["ratio"],
        ), encoding="utf-8")
        tasks.runner.start(
            job_key,
            lambda vid: _do_burn(vid, Path(video["path"]), srt, out,
                                 video["original_name"], tag, fit),
        )
    return {"status": "started", "burn_url": f"/api/videos/{video_id}/burned?file={out_name}"}


def _register_burned_output(source_video_id: str, source_name: str, tag: str,
                            out: Path) -> None:
    """Record a successfully burned video as its own listable video so it stays
    in the library to watch/download later (not just a one-off download link)."""
    try:
        stem = Path(source_name).stem or "video"
        disp = f"{stem}_{tag}_burned.mp4"
        rec = db.create_burned_video(
            Path(out).name, disp, str(out),
            source_video_id=source_video_id, source_name=source_name,
        )
        make_thumbnail(out, THUMB_DIR / f"{rec['id']}.jpg", 0.0)
    except Exception:  # pragma: no cover - recording must not break the burn
        pass


def _do_burn_template(video_id: str, video_path: Path, srt: Path, out: Path,
                      source_name: str, tag: str,
                      fit: tuple[int, int] | None = None) -> None:
    db.update_video(video_id, status="processing", stage="burn", progress=0.5)
    burn_subs(video_path, srt, out, canvas=fit)
    db.update_video(video_id, status="ready", stage="done", progress=1.0)
    _register_burned_output(video_id, source_name, tag, out)


def _do_burn(video_id: str, video_path: Path, srt: Path, out: Path,
             source_name: str = "", tag: str = "custom",
             fit: tuple[int, int] | None = None) -> None:
    db.update_video(video_id, status="processing", stage="burn", progress=0.5)
    burn_subs(video_path, srt, out, canvas=fit)
    db.update_video(video_id, status="ready", stage="done", progress=1.0)
    _register_burned_output(video_id, source_name, tag, out)


def _resolve_burned(video_id: str, file: Optional[str] = None) -> Path:
    """Resolve a burned-output path for ``video_id``.

    When ``file`` is given it is used directly (the unique per-burn filename
    the frontend gets from ``burn_url``). Otherwise fall back to the most
    recent ``{video_id}_captioned*.mp4`` in the burn directory so parameter-less
    clients always see the latest completed burn.
    """
    if file:
        out = BURN_DIR / file
        if out.exists():
            return out
    matches = sorted(
        BURN_DIR.glob(f"{video_id}_captioned*.mp4"),
        key=lambda p: p.stat().st_mtime,
        reverse=True,
    )
    return matches[0] if matches else BURN_DIR / f"{video_id}_captioned.mp4"


@app.get("/api/videos/{video_id}/burned")
def get_burned(video_id: str, file: Optional[str] = None) -> FileResponse:
    out = _resolve_burned(video_id, file)
    if not out.exists() or out.suffix != ".mp4":
        raise HTTPException(404, "burned video not ready")
    video = db.get_video(video_id)
    stem = Path(video["original_name"]).stem if video else video_id
    return FileResponse(out, media_type="video/mp4", filename=f"{stem}.mp4")


@app.get("/api/videos/{video_id}/burn-status")
def burn_status(video_id: str, file: Optional[str] = None) -> dict:
    """Lightweight status used by the frontend to poll burn completion."""
    out = _resolve_burned(video_id, file)
    return {"ready": out.exists()}


@app.get("/api/videos/{video_id}/stream")
def stream_video(video_id: str) -> FileResponse:
    video = db.get_video(video_id)
    if not video:
        raise HTTPException(404, "video not found")
    return FileResponse(video["path"], media_type="video/mp4")


@app.get("/api/videos/{video_id}/thumbnail")
def thumbnail(video_id: str) -> FileResponse:
    thumb = THUMB_DIR / f"{video_id}.jpg"
    if not thumb.exists():
        raise HTTPException(404, "thumbnail not found")
    return FileResponse(thumb, media_type="image/jpeg")


@app.delete("/api/videos/{video_id}")
def delete_video(video_id: str) -> dict:
    video = db.get_video(video_id)
    if not video:
        raise HTTPException(404, "video not found")
    Path(video["path"]).unlink(missing_ok=True)
    for d in (UPLOAD_DIR, AUDIO_DIR, CAPTION_DIR, THUMB_DIR, BURN_DIR):
        for f in d.glob(f"{video_id}*"):
            f.unlink(missing_ok=True)
    # Remove rows: add a helper in db to delete by video id.
    db._delete_video(video_id)
    return {"status": "deleted"}


def _mount_frontend() -> None:
    dist = ROOT / "frontend" / "dist"
    if dist.exists():
        assets = dist / "assets"
        if assets.exists():
            app.mount("/assets", StaticFiles(directory=assets), name="assets")
        app.mount("/", StaticFiles(directory=dist, html=True), name="frontend")


_mount_frontend()
