"""Fill the database with SIMULATED posts so the dashboard can be tried without a token.
The dashboard shows a 'Demo data' banner whenever this mode is active."""
import os
import random
from datetime import datetime, timedelta, timezone

import db

TOPICS = ["Morning routine", "3 tips for beginners", "Behind the scenes", "Day in my life",
          "Common mistakes", "Before vs after", "Q&A", "Tutorial", "Story time", "Myth vs fact"]


def generate(n_posts=60, days=120, seed=7):
    rng = random.Random(seed)
    now = datetime.now(timezone.utc)
    if os.path.exists(db.DB_PATH):
        os.remove(db.DB_PATH)
    with db.connect() as conn:
        followers = 4200
        for d in range(days, -1, -1):
            followers += rng.randint(-5, 40)
            db.upsert_snapshot(conn, (now - timedelta(days=d)).date().isoformat(), "demo_creator", followers, n_posts)
        for i in range(n_posts):
            ts = now - timedelta(days=rng.uniform(0, days))
            ts = ts.replace(hour=rng.choice([8, 9, 12, 13, 18, 19, 20, 21, 22]), minute=rng.randint(0, 59))
            product = rng.choices(["REELS", "FEED"], [0.7, 0.3])[0]
            media = "VIDEO" if product == "REELS" else rng.choice(["IMAGE", "CAROUSEL_ALBUM"])
            base = 9000 if product == "REELS" else 2500
            boost = 1.6 if ts.hour >= 18 else 1.0          # evenings do better in the demo
            views = int(base * boost * rng.lognormvariate(0, 0.7))
            reach = int(views * rng.uniform(0.55, 0.8))
            db.upsert_post(conn, {
                "id": f"demo_{i}", "caption": f"{rng.choice(TOPICS)} #demo",
                "media_type": media, "product_type": product,
                "permalink": "https://www.instagram.com/", "timestamp": ts.isoformat(),
                "likes": int(reach * rng.uniform(0.03, 0.09)), "comments": int(reach * rng.uniform(0.002, 0.01)),
                "views": views, "reach": reach,
                "saves": int(reach * rng.uniform(0.005, 0.03)), "shares": int(reach * rng.uniform(0.003, 0.02)),
                "avg_watch_ms": (aw := int(rng.uniform(3500, 14000))) if product == "REELS" else None,
                "total_watch_ms": aw * views if product == "REELS" else None,
                "follows": int(reach * rng.uniform(0, 0.004)), "profile_visits": int(reach * rng.uniform(0.005, 0.02)),
                "updated_at": now.isoformat(),
            })
        for d in range(30, 0, -1):
            db.upsert_account_day(conn, (now - timedelta(days=d)).date().isoformat(),
                                  int(rng.uniform(2000, 9000)), rng.randint(0, 40))
        db.set_meta(conn, "mode", "demo")
        db.set_meta(conn, "last_sync", now.isoformat())
    print(f"Demo database created with {n_posts} simulated posts.")
