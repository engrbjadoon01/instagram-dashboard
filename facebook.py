"""Facebook Page data via the official Graph API (same Meta app and token as Instagram).

Needs a Facebook-login token (EAA...) with pages_show_list + pages_read_engagement, and
read_insights for views/reach. Every metric is fetched defensively: whatever Meta returns is kept.
"""
import time

from instagram import InstagramError

POST_FIELDS = ("id,message,created_time,permalink_url,full_picture,status_type,"
               "shares,reactions.summary(total_count).limit(0),comments.summary(total_count).limit(0)")
# Meta renames page/post metrics from time to time, so several names are tried; the first that works wins.
POST_METRICS = {
    "views": ["post_media_view", "post_impressions"],
    "reach": ["post_total_media_view_unique", "post_impressions_unique"],
    "clicks": ["post_clicks"],
    "video_views": ["post_video_views"],
}
PAGE_DAILY = {
    "views": ["page_media_view", "page_impressions"],
    "reach": ["page_total_media_view_unique", "page_impressions_unique"],
    "engagements": ["page_post_engagements"],
    "new_follows": ["page_daily_follows_unique", "page_follows"],
    "page_visits": ["page_views_total"],
}


class FacebookClient:
    def __init__(self, ig_client):
        self.c = ig_client  # reuse the Instagram client's session, retries and error handling
        self.missing = set()

    def pages(self):
        data = self.c._get("me/accounts", {"fields": "id,name,access_token,followers_count,fan_count"})
        return data.get("data", [])

    def _metric(self, obj_id, names, token, extra=None):
        for name in names:
            if name in self.missing:
                continue
            try:
                d = self.c._get(f"{obj_id}/insights", {"metric": name, "access_token": token, **(extra or {})})
                return d.get("data", [])
            except InstagramError as e:
                msg = str(e).lower()
                if "read_insights" in msg or "(#10)" in msg or "(#200)" in msg or "permission" in msg:
                    self.missing.add("read_insights")
                    return None
                self.missing.add(name)  # name not valid (renamed/deprecated) - skip it from now on
        return None

    def posts(self, page, limit=50):
        token = page["access_token"]
        d = self.c._get(f"{page['id']}/posts", {"fields": POST_FIELDS, "limit": limit, "access_token": token})
        out = []
        for p in d.get("data", []):
            row = {
                "id": p["id"], "page_id": page["id"], "message": p.get("message", ""),
                "created": p.get("created_time"), "permalink": p.get("permalink_url"),
                "picture": p.get("full_picture"), "status_type": p.get("status_type"),
                "reactions": (p.get("reactions") or {}).get("summary", {}).get("total_count", 0),
                "comments": (p.get("comments") or {}).get("summary", {}).get("total_count", 0),
                "shares": (p.get("shares") or {}).get("count", 0),
            }
            if "read_insights" not in self.missing:
                for key, names in POST_METRICS.items():
                    data = self._metric(p["id"], names, token, {"period": "lifetime"})
                    if data:
                        v = (data[0].get("values") or [{}])[0].get("value")
                        row[key] = v if isinstance(v, (int, float)) else None
            out.append(row)
        return out

    def daily(self, page, days=30):
        token, until = page["access_token"], int(time.time())
        out = {}
        if "read_insights" in self.missing:
            return out
        for key, names in PAGE_DAILY.items():
            data = self._metric(page["id"], names, token, {"period": "day", "since": until - days * 86400, "until": until})
            for item in data or []:
                for v in item.get("values", []):
                    if isinstance(v.get("value"), (int, float)) and "end_time" in v:
                        out.setdefault(v["end_time"][:10], {})[key] = v["value"]
        return out
