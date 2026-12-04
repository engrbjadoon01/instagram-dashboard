"""Minimal client for the official Instagram Graph API (Instagram Login flavour)."""
import os
import time

import requests

MEDIA_FIELDS = "id,caption,media_type,media_product_type,permalink,timestamp,like_count,comments_count,thumbnail_url,media_url"

REELS_METRICS = ["views", "reach", "saved", "shares", "ig_reels_avg_watch_time", "ig_reels_video_view_total_time"]
FEED_METRICS = ["views", "reach", "saved", "shares"]
# Optional per-post metrics: not every account / post type supports them, so they are fetched separately.
EXTRA_METRICS = ["follows", "profile_visits"]
# Account-level daily series (may need 100+ followers; missing ones are skipped).
ACCOUNT_SERIES = ["reach", "follower_count"]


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
            self._ig_id = self._find_ig_account()
        return self._ig_id

    def _get(self, path_or_url, params=None, retries=3):
        url = path_or_url if path_or_url.startswith("http") else f"{self.root}/{path_or_url}"
        params = dict(params or {})
        if "access_token=" not in url and "access_token" not in params:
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

    def _try(self, path, params=None):
        try:
            return self._get(path, params)
        except InstagramError as e:
            print(f"  ({path}: {e})")
            return None

    def _find_ig_account(self):
        """Find the Instagram account behind a Facebook-login (EAA...) token, trying every route."""
        perms = self._try("me/permissions") or {}
        granted = [p["permission"] for p in perms.get("data", []) if p.get("status") == "granted"]
        print(f"Granted permissions: {granted or 'unknown'}")

        # 1) Token belongs directly to an Instagram user (Unified login)
        me = self._try("me", {"fields": "id,username"}) or {}
        if me.get("username"):
            print(f"Token is an Instagram user token for @{me['username']}")
            return "me"

        # 2) Instagram account linked to one of your Facebook Pages
        pages = (self._try("me/accounts", {"fields": "name,instagram_business_account,connected_instagram_account"}) or {}).get("data", [])
        print(f"Facebook Pages visible to this token: {[p.get('name') for p in pages]}")
        for p in pages:
            acct = p.get("instagram_business_account") or p.get("connected_instagram_account")
            if acct:
                print(f"Using Instagram account linked to Page '{p.get('name')}'")
                return acct["id"]

        # 3) Instagram accounts owned by your Business portfolio
        businesses = (self._try("me/businesses", {"fields": "name"}) or {}).get("data", [])
        print(f"Business portfolios visible to this token: {[b.get('name') for b in businesses]}")
        for b in businesses:
            for edge in ("owned_instagram_accounts", "instagram_accounts", "instagram_business_accounts"):
                data = (self._try(f"{b['id']}/{edge}", {"fields": "id,username"}) or {}).get("data", [])
                if data:
                    print(f"Using Instagram account @{data[0].get('username')} from portfolio '{b.get('name')}'")
                    return data[0]["id"]

        raise InstagramError(
            "Could not find your Instagram account with this token.\n"
            ">>> Fix: link Instagram to your Facebook Page (Page settings -> Linked accounts -> Instagram), "
            "and when generating the token allow: instagram_basic, instagram_manage_insights, "
            "pages_show_list, pages_read_engagement, business_management. See the log lines above for details.")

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

    def extra_insights(self, media_id):
        out = {}
        for m in EXTRA_METRICS:
            try:
                out.update(self._parse(self._get(f"{media_id}/insights", {"metric": m})))
            except InstagramError:
                pass
        return out

    def account_series(self, days=30):
        """Daily account-level values for the last `days` days: {metric: {YYYY-MM-DD: value}}."""
        until = int(time.time())
        since = until - days * 86400
        out = {}
        for m in ACCOUNT_SERIES:
            try:
                data = self._get(f"{self.ig_id()}/insights",
                                 {"metric": m, "period": "day", "since": since, "until": until})
            except InstagramError as e:
                print(f"  (account {m}: not available - {str(e)[:120]})")
                continue
            for item in data.get("data", []):
                vals = {v["end_time"][:10]: v.get("value") for v in item.get("values", []) if "end_time" in v}
                if vals:
                    out[item["name"]] = vals
        return out

    @staticmethod
    def _parse(data):
        return {item["name"]: (item.get("values") or [{}])[0].get("value") for item in data.get("data", [])}
