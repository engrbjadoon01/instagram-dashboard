"""Minimal client for the official Instagram Graph API (Instagram Login flavour)."""
import os
import time

import requests

MEDIA_FIELDS = "id,caption,media_type,media_product_type,permalink,timestamp,like_count,comments_count"

REELS_METRICS = ["views", "reach", "saved", "shares", "ig_reels_avg_watch_time"]
FEED_METRICS = ["views", "reach", "saved", "shares"]


class InstagramError(Exception):
    pass


class InstagramClient:
    def __init__(self, token=None, base=None, version=None):
        self.token = token or os.getenv("IG_ACCESS_TOKEN")
        if not self.token:
            raise InstagramError("IG_ACCESS_TOKEN is not set. Copy .env.example to .env and add your token.")
        base = (base or os.getenv("IG_API_BASE", "https://graph.instagram.com")).rstrip("/")
        self.root = f"{base}/{version or os.getenv('IG_API_VERSION', 'v23.0')}"
        self.session = requests.Session()

    def _get(self, path_or_url, params=None, retries=3):
        url = path_or_url if path_or_url.startswith("http") else f"{self.root}/{path_or_url}"
        params = dict(params or {})
        if "access_token=" not in url:
            params["access_token"] = self.token
        for attempt in range(retries):
            r = self.session.get(url, params=params, timeout=30)
            if r.status_code < 500:
                break
            time.sleep(2 ** attempt)
        data = r.json()
        if "error" in data:
            err = data["error"]
            raise InstagramError(f"{err.get('type')}: {err.get('message')} (code {err.get('code')})")
        return data

    def account(self):
        return self._get("me", {"fields": "user_id,username,followers_count,media_count"})

    def media(self, max_posts=100):
        out, url, params = [], "me/media", {"fields": MEDIA_FIELDS, "limit": 50}
        while url and len(out) < max_posts:
            data = self._get(url, params)
            out.extend(data.get("data", []))
            url, params = data.get("paging", {}).get("next"), None
        return out[:max_posts]

    def insights(self, media_id, product_type):
        """Return {metric: value}. Falls back to one-by-one if a metric is unsupported."""
        metrics = REELS_METRICS if product_type == "REELS" else FEED_METRICS
        try:
            return self._parse(self._get(f"{media_id}/insights", {"metric": ",".join(metrics)}))
        except InstagramError:
            result = {}
            for m in metrics:
                try:
                    result.update(self._parse(self._get(f"{media_id}/insights", {"metric": m})))
                except InstagramError:
                    pass  # metric not available for this post (too old, story, etc.)
            return result

    @staticmethod
    def _parse(data):
        return {item["name"]: (item.get("values") or [{}])[0].get("value") for item in data.get("data", [])}
