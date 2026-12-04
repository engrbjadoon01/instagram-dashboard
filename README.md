# Instagram Analytics Dashboard

Shows which of your posts get the most views, reach and engagement, the best day and time to post, and which format works best.
It uses only the **official Instagram API**, so your account stays safe.

**Everything runs on GitHub for free. Nothing needs to be installed on your computer.**

- **GitHub Actions** fetches your Instagram data twice a day (8:47 AM and 8:47 PM Pakistan time).
- **GitHub Pages** hosts the dashboard at `https://<your-username>.github.io/<repo-name>/`.

![Dashboard](docs/screenshot.png)

## One-time setup

### Step 1: Turn on the website (GitHub Pages)
1. In this repo, go to **Settings → Pages**.
2. Under **Build and deployment → Source**, choose **Deploy from a branch**.
3. Branch: **main**, folder: **/docs**, then click **Save**.
4. After 1–2 minutes the page shows your dashboard link. It starts with demo data.

### Step 2: Make your Instagram a Professional account
In the Instagram app: **Profile → ☰ → Settings → Account type and tools → Switch to professional account** → choose **Creator** (or Business). It's free.

### Step 3: Get your Instagram access token
1. Go to https://developers.facebook.com and log in with Facebook.
2. **My Apps → Create App**. Give it any name, choose the use case **"Manage messaging & content on Instagram"** (or **Other → Business**), and finish.
3. In the app's left menu: **Instagram → API setup with Instagram login**.
4. Under **"Generate access tokens"**, click **Add account**, log into your Instagram, and allow the permissions.
5. Click **Generate token** and copy the long text (it starts with `IGAA...`).

> ⚠️ This token is like a password. Don't share it in chat or with anyone. Paste it only into GitHub Secrets (next step).

### Step 4: Save the token in GitHub
1. In this repo: **Settings → Secrets and variables → Actions → New repository secret**.
2. Name: `IG_ACCESS_TOKEN`
3. Secret: paste the token, then click **Add secret**.

### Step 5: Run the first sync
1. Open the **Actions** tab, click **Sync Instagram data**, then **Run workflow** → **Run workflow**.
2. Wait about 1 minute for the green tick ✅, then open your dashboard link. Your real data is there.

After this it updates **automatically twice a day**. The **Sync now** button on the dashboard opens the same "Run workflow" page.

## Every ~60 days
Instagram tokens expire after about 60 days. GitHub emails you when the daily sync fails.
Then repeat **Step 3 (generate token)** and **Step 4 (update the secret)**.

## Files

| File | What it does |
|---|---|
| `.github/workflows/sync.yml` | Daily job that runs the sync on GitHub |
| `instagram.py` | Talks to the Instagram Graph API |
| `sync.py` | Pulls data into `data/ig_data.db` and writes `docs/data.json` |
| `demo_data.py` | Sample data used until the token is added |
| `docs/index.html` | The dashboard |
| `app.py` | Optional local server, not needed on GitHub |

## Metrics
- **Engagement rate** = (likes + comments + saves + shares) ÷ reach
- **Avg watch time**: Reels only
- Older posts may not return some insights; those show as "—".

## Privacy note
On a free GitHub account, Pages only works for **public** repos, so anyone who has the link can see these numbers.
Followers, likes and comments are already public on Instagram; reach, views, saves and shares are normally private.
