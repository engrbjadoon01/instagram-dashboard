"""Pull account + post insights from Instagram into SQLite.

Usage:  python sync.py          (real data, needs IG_ACCESS_TOKEN in .env)
        python sync.py --demo   (fills the DB with simulated sample data)
"""
import json
import sys
from datetime import datetime, timezone

from dotenv import load_dotenv

load_dotenv()

import os  # noqa: E402

import db  # noqa: E402
from instagram import InstagramClient  # noqa: E402

DATA_JSON = os.path.join(os.path.dirname(os.path.abspath(__file__)), "docs", "data.json")


def export():
    with db.connect() as conn:
        data = db.export_data(conn)
    with open(DATA_JSON, "w") as f:
        json.dump(data, f, separators=(",", ":"))
    print(f"Wrote {DATA_JSON}")


def sync():
    client = InstagramClient()
    now = datetime.now(timezone.utc)
    acct = client.account()
    posts = client.media(int(os.getenv("IG_MAX_POSTS", "100")))
    print(f"@{acct.get('username')}: {acct.get('followers_count')} followers, syncing {len(posts)} posts")

    with db.connect() as conn:
        if db.get_meta(conn, "mode") == "demo":   # switching from demo to real data: start clean
            conn.execute("DELETE FROM posts")
            conn.execute("DELETE FROM account_snapshots")
            conn.execute("DELETE FROM account_daily")
        db.upsert_snapshot(conn, now.date().isoformat(), acct.get("username"),
                           acct.get("followers_count"), acct.get("media_count"))
        for i, m in enumerate(posts, 1):
            product = m.get("media_product_type", "FEED")
            ins = client.insights(m["id"], product) if product != "STORY" else {}
            extra = client.extra_insights(m["id"]) if product != "STORY" else {}
            db.upsert_post(conn, {
                "id": m["id"],
                "caption": m.get("caption", ""),
                "media_type": m.get("media_type"),
                "product_type": product,
                "permalink": m.get("permalink"),
                "timestamp": m.get("timestamp"),
                "likes": m.get("like_count", 0),
                "comments": m.get("comments_count", 0),
                "views": ins.get("views"),
                "reach": ins.get("reach"),
                "saves": ins.get("saved"),
                "shares": ins.get("shares"),
                "avg_watch_ms": ins.get("ig_reels_avg_watch_time"),
                "total_watch_ms": ins.get("ig_reels_video_view_total_time"),
                "follows": extra.get("follows"),
                "profile_visits": extra.get("profile_visits"),
                "thumb": m.get("thumbnail_url") or m.get("media_url"),
                "updated_at": now.isoformat(),
            })
            print(f"  [{i}/{len(posts)}] {product:6} views={ins.get('views')} extra={extra}")
        series = client.account_series(30)
        dates = set().union(*[v.keys() for v in series.values()]) if series else set()
        for d in dates:
            db.upsert_account_day(conn, d, series.get("reach", {}).get(d), series.get("follower_count", {}).get(d))
        print(f"Account daily series: {list(series)} ({len(dates)} days)")
        db.set_meta(conn, "mode", "live")
        db.set_meta(conn, "last_sync", now.isoformat())
    print("Done.")


if __name__ == "__main__":
    if "--demo" in sys.argv:
        from demo_data import generate
        generate()
    else:
        sync()
    export()
