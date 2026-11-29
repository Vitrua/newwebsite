# Vitrua: Kugo's trip around the world 🦆

A crayon × 90s-web site where **Kugo the duckling** travels city to city starting from Venice, and visitors vote on the next stop.

```
newwebsite/
├─ src/
│  ├─ config.ts          ← THE file to edit: API url, support links, YouTube, Turnstile key
│  ├─ data/facts.json    ← hand-written city facts (by GeoNames id)
│  ├─ data/characters.ts ← skins/characters (add new ones here)
│  ├─ content/drops/     ← surveys, news, downloads… one Markdown file each
│  ├─ components/        ← Journey (map + vote), Videos, Drops, Support
│  ├─ pages/             ← index, admin, privacy, 404
│  └─ scripts/           ← browser code (map, voting, admin)
├─ public/               ← sprites, favicon, CNAME (vitrua.top)
├─ worker/               ← the voting API (Cloudflare Worker + D1 database)
└─ .github/workflows/    ← auto-deploy site (and optionally the Worker)
```

**How it fits together**

- **GitHub Pages** serves the static site (free). It's rebuilt on every push and every 6 hours, which picks up new YouTube videos from your channel's public RSS feed. No API key needed.
- **Cloudflare Worker + D1** (free tier) handles the journey and the votes. It runs on a `*.workers.dev` address, so **you don't need to move your DNS** and nothing runs on your home server.
- Until the Worker is connected, the site runs in **demo mode** (a pretend trip, with a yellow banner).

---

## 1. Run it on your PC

Requires Node.js 22+ (https://nodejs.org).

```powershell
cd C:\Users\jacka\projects\newwebsite
npm install
npm run dev        # → http://localhost:4321
```

## 2. Put it live on vitrua.top (replacing the old site)

A custom domain can only be attached to one GitHub Pages site at a time, so:

0. **Move the two workflow files into place** (they're in `setup/` because they couldn't be written straight into `.github`). In PowerShell, inside the repo:
   ```powershell
   New-Item -ItemType Directory -Force .github\workflows | Out-Null
   Move-Item setup\github-workflows\*.yml .github\workflows\
   Remove-Item -Recurse setup
   ```
1. **Push this repo**: `git add -A && git commit -m "New Kugo site" && git push`
2. In **Vitrua/newwebsite → Settings → Pages → Build and deployment → Source**, choose **GitHub Actions**.
   The "Deploy site to GitHub Pages" workflow runs (check the **Actions** tab).
3. In the **old repo → Settings → Pages**, **remove** the custom domain `vitrua.top` (or unpublish that site).
4. In **newwebsite → Settings → Pages → Custom domain**, enter `vitrua.top`, save, wait for the DNS check, then tick **Enforce HTTPS**.
   Your DNS records don't change: they already point at GitHub Pages.
5. Archive the old repo when you're happy (Settings → Archive).

## 3. Cloudflare setup (voting server), free

All commands run in a terminal inside the `worker` folder.

1. Create a free account at https://dash.cloudflare.com/sign-up (no card needed).
2. Install and log in:
   ```powershell
   cd C:\Users\jacka\projects\newwebsite\worker
   npm install
   npx wrangler login          # opens the browser, click "Allow"
   ```
3. Create the database and **paste the printed `database_id`** into `worker/wrangler.toml`:
   ```powershell
   npx wrangler d1 create kugo
   ```
4. Create the tables:
   ```powershell
   npx wrangler d1 migrations apply kugo --remote
   ```
5. Deploy. The first time, it asks you to pick a `workers.dev` subdomain:
   ```powershell
   npx wrangler deploy
   ```
   It prints a URL like `https://kugo-api.<you>.workers.dev`. Open `…/api/state` in a browser; you should see JSON with Venice.
6. Add the two secrets. Generate random strings in PowerShell with
   `-join ((48..57)+(65..90)+(97..122) | Get-Random -Count 40 | % {[char]$_})`
   ```powershell
   npx wrangler secret put ADMIN_TOKEN   # paste one random string; this is your /admin password. Keep it!
   npx wrangler secret put VOTE_SALT     # paste another random string (never change it mid-round)
   ```
7. Put the Worker URL in `src/config.ts` → `apiUrl: 'https://kugo-api.<you>.workers.dev'`, then commit and push.
   The demo banner disappears and Kugo starts his real trip: he waits 24 h in Venice for the first vote, then sets off.

**Admin:** go to `https://vitrua.top/admin`, paste your `ADMIN_TOKEN`. There you can see votes, set an override (any city in the world), clear it, or make Kugo arrive now.

**Optional: auto-deploy the Worker from GitHub.** In Cloudflare → *My Profile → API Tokens → Create Token → "Edit Cloudflare Workers"* template, also add *Account → D1 → Edit*. Then in GitHub → *newwebsite → Settings → Secrets and variables → Actions*, add `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` (shown on the right side of the Cloudflare dashboard). After that, any push touching `worker/` deploys itself.

**Free-tier limits** (plenty for a personal site): 100,000 Worker requests/day and 10 ms of CPU per request. An open tab refreshes the journey once a minute and pauses when hidden, so that's about 1,600 hours of open tabs per day. Check the usage in the Cloudflare dashboard if the site takes off.

### Bot protection with Turnstile (recommended before you share the link)

1. Cloudflare dashboard → **Turnstile → Add widget**. Hostnames: `vitrua.top` and `localhost`. Mode: **Managed**.
2. Copy the **Site key** into `src/config.ts` → `turnstileSiteKey`.
3. Save the **Secret key** on the Worker: `npx wrangler secret put TURNSTILE_SECRET`.
4. Push. Votes now show a small "I'm human" check when needed.

Votes are also limited to one per IP per round (stored as a salted hash, never the raw IP). People sharing Wi-Fi share one vote; that's the price of not needing accounts.

## 4. Support links: setup tutorial

Paste each link into `src/config.ts → support`. Cards with an empty `url` show "coming soon". In all cases the payment happens on *their* site: you never handle card data.

**Ko-fi (main button, tips)**

1. Sign up at https://ko-fi.com and choose a page name (e.g. `vitrua`).
2. *Settings → Payments*: connect **PayPal** and/or **Stripe**. Money goes straight to those accounts.
3. In *Settings*, check which plan/mode you're on: on the free plan Ko-fi takes no fee on one-off tips (PayPal/Stripe still take their processing fee). Memberships and shop sales carry a fee unless you pay for Gold.
4. Set `url: 'https://ko-fi.com/vitrua'`.

**GitHub Sponsors (good for a tech audience)**

1. Go to https://github.com/sponsors → **Get sponsored** → choose the account (personal or the Vitrua org).
2. Fill in the profile, connect payouts via **Stripe Connect**, and complete the tax form (non-US individuals: W-8BEN).
3. Create one or two tiers (one-time and monthly), submit, and wait for approval.
4. Set `url: 'https://github.com/sponsors/Vitrua'`.

**Liberapay (non-profit, recurring)**

1. Sign up at https://liberapay.com, then *Settings → Payment processors*: connect Stripe and/or PayPal.
2. Set `url: 'https://liberapay.com/Vitrua'`.

> Tax note (Italy): tips and sponsorships are income. Ask a commercialista whether occasional income is enough or whether you need a partita IVA.

## 5. Everyday tasks

**Post a survey / news / anything** → add `src/content/drops/2026-12-01-my-survey.md`:

```md
---
title: Which city should get a special video?
date: 2026-12-01
type: survey            # survey | news | download | link | art
link: https://tally.so/r/xxxx
linkLabel: Answer the survey
# embed: https://tally.so/embed/xxxx   # or show the form inline
# expires: 2026-12-31                  # auto-hide after this date
# pinned: true
---
A few words about it.
```
Push, and it appears on the bulletin board. `draft: true` hides it.

**Add a city fact** → `src/data/facts.json`, keyed by GeoNames id (shown in the admin city search, or search on geonames.org). Cities without one show a short Wikipedia summary.

**Add a character/skin** → put `idle/walk/run/fly/swim.webp` (8 frames in a row) and `icon.png` in `public/sprites/<id>/`, then add one line in `src/data/characters.ts`.

**Tune the journey** → `worker/wrangler.toml` `[vars]`, then `npx wrangler deploy`:

| var | default | meaning |
|---|---|---|
| `SPEED_KMH` | `2` | Kugo's waddle speed (a duckling can't fly yet; adult mallards fly ~65–80 km/h) |
| `START_WAIT_HOURS` | `24` | first vote's length in Venice |
| `MIN_HOP_KM` / `MAX_HOP_KM` | `20` / `120` | candidate distance range (widens automatically over sea/empty areas) |
| `BACK_CONE_DEG` | `60` | no candidates within ±60° of the direction he came from |

Distances are straight lines between cities. Candidates are cities with 30,000+ inhabitants (GeoNames data, `npm run build:cities` in `worker/` to change that), never already visited, one per direction "sector", preferring big and near ones.

## 6. Notes

- **Map tiles** come from the free OpenStreetMap servers, which is fine for a personal site. If traffic gets big, switch `map.tiles` in `config.ts` to another free provider, e.g. a Stadia/MapTiler free key.
- **Your home server** isn't needed for any of this. If you ever add something self-hosted (guestbook, uploads), expose it with a **Cloudflare Tunnel** (`cloudflared` container, no router ports opened) on its own Docker network, separate from Navidrome/Jellyfin.
- City data © GeoNames (CC-BY 4.0). Map © OpenStreetMap contributors.
