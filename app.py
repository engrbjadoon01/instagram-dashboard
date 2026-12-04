"""Optional local server (the main way to run this is GitHub Pages + Actions, see README).
Run:  uvicorn app:app --port 8000   then open http://localhost:8000"""
from pathlib import Path

from dotenv import load_dotenv

load_dotenv()

from fastapi import FastAPI, HTTPException  # noqa: E402
from fastapi.responses import FileResponse  # noqa: E402

import db  # noqa: E402

app = FastAPI(title="Instagram Analytics Dashboard")
STATIC = Path(__file__).parent / "docs"


@app.get("/")
def index():
    return FileResponse(STATIC / "index.html")


@app.get("/data.json")
def data():
    with db.connect() as conn:
        return db.export_data(conn)


@app.post("/api/sync")
def run_sync():
    from instagram import InstagramError
    from sync import export, sync
    try:
        sync()
        export()
    except InstagramError as e:
        raise HTTPException(400, str(e))
    return {"ok": True}
