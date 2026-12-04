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
        # Tolerate copy-paste accidents: spaces, newlines, quotes, "Bearer " prefix.
        raw = (token or os.getenv("IG_ACCESS_TOKEN") or "").strip().strip('"\'').strip()
        self.token = raw.removeprefix("Bearer ").strip()
        if not self.token:
            raise InstagramError("IG_ACCESS_TOKEN is not set. Add it as a GitHub secret (see README).")
        # IGAA... tokens -> graph.instagram.com ; EAA... (Facebook-login) tokens -> graph.facebook.com
        self.facebook_token = self.token.startswith("EAA")
        default_base = "https://graph.facebook.com" if self.facebook_token else "https://graph.instagram.com"
        base = (base or os.getenv("IG_API_BASE") or default_base).rstrip("/")
        if self.facebook_token and "instagram.com" in base:
            base = "https://graph.facebook.com"
        self.root = f"{base}/{version or os.getenv('IG_API_VERSION', 'v23.0')}"
        self.session = requests.Session()
        self._ig_id = None
        print(f"Token: {len(self.token)} characters, starts with '{self.token[:4]}', API: {base}")

    def ig_id(self):
        """'me' for Instagram-login tokens; the linked Instagram account id for Facebook-login tokens."""
        if not self.facebook_token:
            return "me"
        if not self._ig_id:
            pages = self._get("me/accounts", {"fields": "name,instagram_business_account"}).get("data", [])
            ids = [p["instagram_business_account"]["id"] for p in pages if p.get("instagram_business_account")]
            if not ids:
                raise InstagramError("No Instagram account is linked to your Facebook Pages for this token.")
            self._ig_id = ids[0]
        return self._ig_id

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
            msg = f"{err.get('type')}: {err.get('message')} (code {err.get('code')})"
            if err.get("code") == 190:
                msg += ("\n>>> The token is invalid or expired. Generate a new token in the Meta app "
                        "and update the IG_ACCESS_TOKEN secret in GitHub (paste only the token, nothing else).")
            raise InstagramError(msg)
        return data

    def account(self):
        fields = "username,followers_count,media_count" if self.facebook_token else "user_id,username,followers_count,media_count"
        return self._get(self.ig_id(), {"fields": fields})

    def media(self, max_posts=100):
        out, url, params = [], f"{self.ig_id()}/media", {"fields": MEDIA_FIELDS, "limit": 50}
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
