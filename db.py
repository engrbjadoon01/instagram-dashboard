"""SQLite storage for posts and daily account snapshots."""
import os
import sqlite3
from contextlib import contextmanager

DB_PATH = os.getenv("DB_PATH", os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "ig_data.db"))

SCHEMA = """
CREATE TABLE IF NOT EXISTS posts (
    id TEXT PRIMARY KEY,
    caption TEXT,
    media_type TEXT,          -- IMAGE / VIDEO / CAROUSEL_ALBUM
    product_type TEXT,        -- FEED / REELS / STORY
    permalink TEXT,
    timestamp TEXT,           -- ISO 8601, UTC
    likes INTEGER DEFAULT 0,
    comments INTEGER DEFAULT 0,
    views INTEGER,
    reach INTEGER,
    saves INTEGER,
    shares INTEGER,
    avg_watch_ms INTEGER,     -- Reels only
    updated_at TEXT
);
CREATE TABLE IF NOT EXISTS account_snapshots (
    date TEXT PRIMARY KEY,    -- YYYY-MM-DD
    username TEXT,
    followers INTEGER,
    media_count INTEGER
);
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS account_daily (
    date TEXT PRIMARY KEY,    -- YYYY-MM-DD (Instagram's day)
    reach INTEGER,
    follower_change INTEGER   -- new followers that day (Instagram 'follower_count' metric)
);
"""

# Columns added after the first version; added automatically to older databases.
NEW_POST_COLUMNS = {"thumb": "TEXT", "follows": "INTEGER", "profile_visits": "INTEGER", "total_watch_ms": "INTEGER"}


def _migrate(conn):
    have = {r[1] for r in conn.execute("PRAGMA table_info(posts)")}
    for col, typ in NEW_POST_COLUMNS.items():
        if col not in have:
            conn.execute(f"ALTER TABLE posts ADD COLUMN {col} {typ}")


@contextmanager
def connect():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    try:
        conn.executescript(SCHEMA)
        _migrate(conn)
        yield conn
        conn.commit()
    finally:
        conn.close()


def upsert_post(conn, p: dict):
    cols = ["id", "caption", "media_type", "product_type", "permalink", "timestamp",
            "likes", "comments", "views", "reach", "saves", "shares", "avg_watch_ms",
            "updated_at", "thumb", "follows", "profile_visits", "total_watch_ms"]
    conn.execute(
        f"INSERT OR REPLACE INTO posts ({','.join(cols)}) VALUES ({','.join('?' * len(cols))})",
        [p.get(c) for c in cols],
    )


def upsert_snapshot(conn, date, username, followers, media_count):
    conn.execute(
        "INSERT OR REPLACE INTO account_snapshots VALUES (?,?,?,?)",
        (date, username, followers, media_count),
    )


def upsert_account_day(conn, date, reach=None, follower_change=None):
    conn.execute(
        "INSERT INTO account_daily (date, reach, follower_change) VALUES (?,?,?) "
        "ON CONFLICT(date) DO UPDATE SET reach=COALESCE(excluded.reach, reach), "
        "follower_change=COALESCE(excluded.follower_change, follower_change)",
        (date, reach, follower_change),
    )


def set_meta(conn, key, value):
    conn.execute("INSERT OR REPLACE INTO meta VALUES (?,?)", (key, str(value)))


def get_meta(conn, key, default=None):
    row = conn.execute("SELECT value FROM meta WHERE key=?", (key,)).fetchone()
    return row["value"] if row else default


def export_data(conn):
    """Everything the dashboard needs, as one dict (also written to docs/data.json)."""
    posts = [dict(r) for r in conn.execute("SELECT * FROM posts ORDER BY timestamp")]
    followers = [dict(r) for r in conn.execute("SELECT * FROM account_snapshots ORDER BY date")]
    for p in posts:
        interactions = sum(p.get(k) or 0 for k in ("likes", "comments", "saves", "shares"))
        p["engagement_rate"] = round(interactions / p["reach"], 4) if p.get("reach") else None
    daily = [dict(r) for r in conn.execute("SELECT * FROM account_daily ORDER BY date")]
    return {"mode": get_meta(conn, "mode", "empty"), "last_sync": get_meta(conn, "last_sync"),
            "posts": posts, "followers": followers, "account_daily": daily}
