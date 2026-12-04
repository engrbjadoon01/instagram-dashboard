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


def sync_facebook(client, conn, now):
    """Facebook Pages: never lets a Facebook problem stop the Instagram sync."""
    if not client.facebook_token:
        db.set_meta(conn, "fb_status", "Facebook needs a Facebook-login token (starts with EAA).")
        return
    from facebook import FacebookClient
    try:
        fb = FacebookClient(client)
        pages = fb.pages()
        print(f"Facebook pages: {[p['name'] for p in pages]}")
        for page in pages:
            conn.execute("INSERT OR REPLACE INTO fb_pages VALUES (?,?,?,?)",
                         (now.date().isoformat(), page["id"], page["name"],
                          page.get("followers_count") or page.get("fan_count")))
            try:
                posts = fb.posts(page)
            except Exception as e:  # noqa: BLE001
                if "pages_read_user_content" in str(e):
                    fb.missing.add("pages_read_user_content")
                    posts = []
                else:
                    raise
            for p in posts:
                p["updated_at"] = now.isoformat()
                db.upsert_fb_post(conn, p)
            days = fb.daily(page)
            for d, vals in days.items():
                db.upsert_fb_daily(conn, d, page["id"], vals)
            print(f"  {page['name']}: {len(posts)} posts, {len(days)} days of page metrics")
        status = "" if pages else "No Facebook Pages visible to this token."
        need = [p for p in ("pages_read_user_content", "read_insights") if p in fb.missing]
        if need:
            status = "missing:" + ",".join(need)
        print(f"  unavailable metric names: {sorted(fb.missing)}")
        db.set_meta(conn, "fb_status", status)
    except Exception as e:  # noqa: BLE001
        print(f"Facebook sync skipped: {e}")
        db.set_meta(conn, "fb_status", f"Facebook sync failed: {e}")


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
        sync_facebook(client, conn, now)
        if client.facebook_token:  # remember when the token expires, shown on the dashboard
            try:
                info = client._get("debug_token", {"input_token": client.token}).get("data", {})
                exp = info.get("data_access_expires_at") if not info.get("expires_at") else info.get("expires_at")
                db.set_meta(conn, "token_expires", exp or "")
                print(f"Token expires at: {datetime.fromtimestamp(exp, timezone.utc).isoformat() if exp else 'never/unknown'}")
            except Exception as e:  # noqa: BLE001
                print(f"  (token expiry check skipped: {e})")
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
