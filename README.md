# Vitrua: Kugo's trip around the world 🦆

**Vitrua.top**: a Windows-98-style website where **Kugo the duckling** travels city to city, starting from Venice. Visitors vote on the next stop and send cheers that speed him up. Supporters appear in **the Pond** automatically, and Kugo goes TURBO to thank them.

```
newwebsite/
├─ src/
│  ├─ config.ts            ← THE file to edit: API url, support links, YouTube, Turnstile key
│  ├─ data/characters.ts   ← characters on the map (sprites, colours)
│  ├─ data/guests.ts       ← guests from the videos
│  ├─ data/facts.json      ← hand-written city facts (by GeoNames id)
│  ├─ content/drops/       ← surveys, news, downloads… one Markdown file each
│  ├─ components/          ← Window (Win98 chrome), Journey (map + vote + cheers), Videos, Guests, Drops, Support
│  ├─ pages/               ← index, supporters (the Pond), admin, privacy, 404
│  └─ scripts/             ← browser code (map, voting, cheers, desktop/taskbar)
├─ public/                 ← sprites, images, favicon, CNAME (vitrua.top)
├─ worker/                 ← the API: Cloudflare Worker + D1 database
│  ├─ src/travelers.js     ← who travels and from where
│  ├─ src/land-data.js     ← world land/water map (to choose walk / swim / fly)
│  └─ wrangler.toml        ← speeds, boost settings, database id
└─ .github/workflows/      ← auto-deploy site (and optionally the Worker)
```

**How it fits together:** GitHub Pages serves the static site (free, rebuilt on every push and every 6 hours for new YouTube videos). A Cloudflare Worker + D1 database (free tier, on a `*.workers.dev` address, so no DNS changes) runs the journey, votes, cheers and the Pond. Until the Worker is connected, the site runs in **demo mode**.

---

## 1. Run it on your PC

Requires Node.js 22+ (https://nodejs.org).

```powershell
cd C:\Users\jacka\projects\newwebsite
npm install
npm run dev        # → http://localhost:4321
```

To also run the API locally: in a second terminal, `cd worker`, `npm install`, create `worker\.dev.vars` with `ADMIN_TOKEN="some-long-test-token"` and `VOTE_SALT="anything"`, then `npm run db:migrate:local` and `npm run dev` (→ http://localhost:8787). Put `http://localhost:8787` in `apiUrl` while testing.

## 2. Publish (replacing the old site)

Your new code goes to **github.com/Vitrua/newwebsite**. The old site keeps running until step 2.5, so there is almost no downtime.

**2.1 Tidy up and move the deploy workflows** (PowerShell, inside `C:\Users\jacka\projects\newwebsite`):
```powershell
Remove-Item src\components\Guestbook.astro, src\scripts\guestbook.ts, worker\src\comments.js, public\img\duck-big.webp, public\img\duck-small.webp -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force .github\workflows | Out-Null
Move-Item setup\github-workflows\*.yml .github\workflows\ -Force
Remove-Item -Recurse setup
```

**2.2 Check it builds:** `npm install` then `npm run build` (should end with "Complete!").

**2.3 Push:**
```powershell
git add -A
git commit -m "New Vitrua.top site"
git push -u origin main
```

**2.4 Turn on Pages for the new repo:** github.com/Vitrua/newwebsite → **Settings → Pages → Build and deployment → Source: GitHub Actions**. Then **Actions** tab → "Deploy site to GitHub Pages" → **Run workflow**. Wait for the green tick.

**2.5 Move the domain:**
1. Old repo → **Settings → Pages** → under *Custom domain* click **Remove**. (Optionally set *Source* to **None** to unpublish it.)
2. New repo → **Settings → Pages → Custom domain** → type `vitrua.top` → **Save**. Wait for "DNS check successful" (minutes up to an hour). Your DNS records don't change.
3. Tick **Enforce HTTPS** once it becomes clickable.
4. Visit https://vitrua.top: you'll see the new site in demo mode (yellow banner).

**2.6 Archive the old repo** when you're happy: old repo → Settings → General → *Archive this repository*.

## 3. Cloudflare (the API), always on the free plan

The database `kugo` already exists in your Cloudflare account with all its tables. In PowerShell:
```powershell
cd C:\Users\jacka\projects\newwebsite\worker
npm install
npx wrangler login                       # browser opens → Allow
npx wrangler deploy                      # first time: choose a workers.dev subdomain
```
Note the printed URL, e.g. `https://kugo-api.<you>.workers.dev`. Open `<that URL>/api/state`: you should see Kugo walking from Venice to Treviso.

Secrets (generate random strings with `-join ((48..57)+(65..90)+(97..122) | Get-Random -Count 40 | % {[char]$_})`):
```powershell
npx wrangler secret put ADMIN_TOKEN      # your /admin password, keep it safe
npx wrangler secret put VOTE_SALT        # random, never change it later
```
Then put the URL in `src/config.ts` → `apiUrl: 'https://kugo-api.<you>.workers.dev'`, commit and push. The demo banner disappears and the real trip starts.

**Turnstile (bot check):** Cloudflare dashboard → *Turnstile → Add widget* → hostnames `vitrua.top` and `localhost`, mode *Managed*. Site key → `src/config.ts` → `turnstileSiteKey`; secret → `npx wrangler secret put TURNSTILE_SECRET`. Push.

**Admin:** https://vitrua.top/admin with your `ADMIN_TOKEN`.

## 4. Payments: Ko-fi + GitHub Sponsors

Supporters appear in the Pond automatically, and each new one gives Kugo a TURBO boost and a thank-you.

### Ko-fi (one-off breadcrumbs + monthly small/big breadcrumbs)
1. Sign up at https://ko-fi.com (page name e.g. `vitrua`). **Settings → Payments**: connect **Stripe** (cheapest for cards: 1.5% + €0.25 on standard EU cards) and also PayPal if you like.
2. **Memberships → Set up tiers**: e.g. *Small breadcrumb* €3/month and *Big breadcrumb* €5/month. (Ko-fi takes 5% on memberships on its free plan, 0% on one-off tips.)
3. **Settings → API → Webhooks**: URL `https://kugo-api.<you>.workers.dev/api/webhooks/kofi` → Update. Open **Advanced**, copy the **Verification Token**:
   `npx wrangler secret put KOFI_VERIFICATION_TOKEN`
   Then click **Send Test** on that page; a test supporter should appear in the Pond (hide it in /admin).
4. In `src/config.ts` → `support`: `kofi-tip` url `https://ko-fi.com/vitrua`, `kofi-small` and `kofi-big` url `https://ko-fi.com/vitrua/tiers`. Adjust the prices in their `blurb` to match.

### GitHub Sponsors (one-off or monthly; monthly gets the game downloads)
1. https://github.com/sponsors → **Get sponsored** → choose the account (your personal one, or the Vitrua organization). Fill the profile, connect payouts (Stripe), tax form (W-8BEN), enable 2FA, submit. Approval can take a few days.
2. **Tiers:** add monthly tiers (e.g. $3, $5) and one-time tiers (e.g. $5, $10).
3. **Game downloads (later):** create a **private repo owned by the Vitrua organization** (e.g. `Vitrua/kugo-game`, put builds in its Releases), then in each monthly tier → *Add repository*. GitHub invites sponsors and removes them on cancel.
4. **Webhook:** Sponsors dashboard → **Webhooks → Add webhook**: URL `https://kugo-api.<you>.workers.dev/api/webhooks/github`, content type `application/json`, secret = a random string. Then:
   `npx wrangler secret put GITHUB_WEBHOOK_SECRET` (same string). GitHub sends a "ping"; it should show a green tick.
5. In `src/config.ts` → `support` → `github` url `https://github.com/sponsors/<account>`.

Push after editing `config.ts`. To add someone by hand (bank transfer, a friend…): /admin → Supporters.

> Tax note (Italy): this is income; ask a commercialista (occasional income vs partita IVA, VAT on memberships). I'm not a tax advisor.

## 4b. Staying inside Cloudflare's free limits

On the free plan you can never be charged: if a limit is hit, the API answers with errors until midnight UTC and the site shows "Kugo is napping". The website itself (GitHub Pages) keeps working.

| Free limit | How the site uses it |
|---|---|
| 100,000 Worker requests/day | 1 request per minute per visible tab, 1 per 5 min if the visitor is idle, none in hidden tabs; cheers ride along in the same request; cron every minute = 1,440/day. ≈ 1,550 hours of active viewing per day. |
| 10 ms CPU per request | Map/route maths is cached; picking new cities runs only when a leg ends (~3 ms). |
| 5 M D1 rows read/day | Past trip and cheers are cached in memory; a normal refresh reads ~15 rows. The Pond is cached by version. |
| Street routes | One request to a free OpenStreetMap routing service per leg (when the votes close), not per visitor. Stored in D1 with street-level detail (≤ 2,500 points; the trip so far ≤ 250 per leg, sent to browsers only when it changes). If the service is down: straight line. |
| 100,000 D1 rows written/day | Only votes, cheers (1 per person per 10 min), supporters and the visitor counter write. |

Check usage anytime: Cloudflare dashboard → *Workers & Pages → kugo-api → Metrics* and *D1 → kugo → Metrics*.

## 5. Everyday tasks

**Post a survey, news, anything:** add `src/content/drops/2026-12-01-my-survey.md`:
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

**Add a guest:** put a transparent portrait in `public/img/` and add an entry in `src/data/guests.ts`.

**Add a city fact:** `src/data/facts.json`, keyed by GeoNames id (shown in /admin's city search). Other cities show a short Wikipedia summary.

**Add a new character (e.g. the blue duckling):**
1. Sprites in `public/sprites/<id>/` (`idle/walk/run/fly/swim.webp`, 8 frames in a row, plus `icon.png`). The blue one is already there as `kugo-blue`.
2. Uncomment/add it in `src/data/characters.ts` (name, route colour).
3. Add it to `worker/src/travelers.js` with its start city, then `npx wrangler deploy`.
It gets its own journey, own polls and own marker; tabs appear above the map automatically.

**Moderate cheers:** cheers are public immediately (bad words masked). Set `COMMENTS_MODERATION = "true"` in `wrangler.toml` (and deploy) to approve each one in /admin first. You can hide any cheer in /admin anytime.

**Tune the journey:** `worker/wrangler.toml` `[vars]`, then `npx wrangler deploy`:

| var | default | meaning |
|---|---|---|
| `WALK_KMH` | `4.8` | waddling speed on land |
| `SWIM_KMH` | `2.5` | short water (rivers, lagoons, bays) |
| `FLY_KMH` | `35` | open sea |
| `FLY_MIN_WATER_KM` | `25` | water longer than this is flown, shorter is swum |
| `MAX_CROSSING_KM` | `450` | how far an "across the sea" option may be |
| `BOOST_MINUTES` / `MAX_BOOST_SHARE` | `5` / `0.25` | boost per cheer / max share of a trip from cheers |
| `SUPPORT_BOOST_MINUTES_TIP` / `_MEMBER` | `30` / `60` | boost for a new supporter (up to 50% of a trip) |
| `SUPPORT_BOOST_WINDOW_MIN` | `10` | how long TURBO lasts on the map |
| `START_WAIT_HOURS` | `24` | wait in the start city, only if a traveler has no `firstDestinationId` (Kugo goes straight to Treviso) |
| `MIN_HOP_KM` / `MAX_HOP_KM` | `20` / `120` | candidate distance range (widens automatically) |
| `BACK_CONE_DEG` | `60` | no candidates within ±60° of the direction he came from |
| `ROUTERS` | `osrm,valhalla,ors` | free street-routing services, tried in order (straight line if none answers) |
| `ROUTE_LOCK_MIN` | `3` | votes close this many minutes before arrival, so the street route can be planned |
| `MAX_ROUTE_RATIO` | `2.5` | a street route longer than 2.5× the straight line is ignored |

How the options are chosen: cities with 30,000+ inhabitants (GeoNames), never already visited, one per direction "sector", preferring big and near ones. When the current city is on the coast, at least one option is **across the sea** (Kugo flies). Routes are straight lines; a world land/water map (Natural Earth, ~4 km resolution) decides walk / swim / fly per stretch. Keep `boostMinutes` in `src/config.ts` equal to `BOOST_MINUTES`.

**Pond stickers:** `public/img/pond/chick-1…8.webp` and `turtle-1…8.webp`. Each supporter always gets the same one (picked from their id).

## 6. Notes

- **Map tiles** come from the free OpenStreetMap servers, which is fine for a personal site. If traffic gets big, switch `map.tiles` in `config.ts` to another free provider.
- **Your home server** isn't needed. If you ever self-host something, expose it with a Cloudflare Tunnel (`cloudflared` container, no router ports opened) on its own Docker network.
- Data: cities © GeoNames (CC-BY 4.0), land © Natural Earth (public domain), map © OpenStreetMap contributors.
