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

## 2. Put it live on vitrua.top

0. **Move the two workflow files into place** (they're in `setup/` because they couldn't be written straight into `.github`):
   ```powershell
   New-Item -ItemType Directory -Force .github\workflows | Out-Null
   Move-Item setup\github-workflows\*.yml .github\workflows\
   Remove-Item -Recurse setup
   ```
1. Push: `git add -A`, `git commit -m "New Kugo site"`, `git push`.
2. **newwebsite → Settings → Pages → Source: GitHub Actions.**
3. **Old repo → Settings → Pages:** remove the custom domain `vitrua.top`.
4. **newwebsite → Settings → Pages → Custom domain:** `vitrua.top`, wait for the DNS check, tick **Enforce HTTPS**. Your DNS records don't change.
5. Archive the old repo when you're happy.

## 3. Cloudflare setup (the API)

The **D1 database `kugo` is already created** in your Cloudflare account with all its tables (including migration 0002), and its id is in `worker/wrangler.toml`. What's left:

```powershell
cd C:\Users\jacka\projects\newwebsite\worker
npm install
npx wrangler login                       # opens the browser, click "Allow"
npx wrangler deploy                      # first time: pick a workers.dev subdomain
```
It prints a URL like `https://kugo-api.<you>.workers.dev`. Then add the secrets. Generate random strings in PowerShell with
`-join ((48..57)+(65..90)+(97..122) | Get-Random -Count 40 | % {[char]$_})`
```powershell
npx wrangler secret put ADMIN_TOKEN      # your /admin password. Keep it somewhere safe!
npx wrangler secret put VOTE_SALT        # another random string (never change it later)
```
Finally put the Worker URL in `src/config.ts` → `apiUrl`, commit and push. The demo banner disappears and Kugo starts for real: he waits 24 h in Venice for the first vote, then sets off.

Check it works: open `https://kugo-api.<you>.workers.dev/api/state` and you should see JSON with Venice.

**Admin:** `https://vitrua.top/admin` with your `ADMIN_TOKEN`. You can see votes and override the next city (any city in the world), make the traveler arrive now, show/hide cheers, and add, hide or rename supporters.

**Optional auto-deploy of the Worker:** Cloudflare → *My Profile → API Tokens → Create Token → "Edit Cloudflare Workers"* + *Account → D1 → Edit*. In GitHub → *Settings → Secrets and variables → Actions* add `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. Pushes touching `worker/` then deploy themselves.

**Free-tier limits:** 100,000 requests/day and 10 ms CPU per request. An open tab refreshes every 45 s (paused when hidden). Plenty for a personal site.

### Bot protection with Turnstile (do this before sharing the link)

1. Cloudflare dashboard → **Turnstile → Add widget**. Hostnames `vitrua.top` and `localhost`, mode **Managed**.
2. **Site key** → `src/config.ts` → `turnstileSiteKey`.
3. **Secret key** → `npx wrangler secret put TURNSTILE_SECRET`.

Votes and cheers then show a small "I'm human" check. Limits: one vote per IP per round, one cheer per IP every 10 minutes, no links, bad words (English + Italian) masked as `c****`. Add words in `worker/src/profanity.js`. IPs are only stored as salted hashes.

## 4. Payments and the Pond

**Recommendation: GitHub Sponsors for the monthly membership, Ko-fi for one-off tips.** Both add supporters to the Pond **automatically** (webhooks). Each new supporter gives Kugo a big boost (30 min off the trip for a tip, 60 for a member, spread over 10 minutes of TURBO), a "Thank you, NAME!" bubble, and a popup for everyone watching.

| | Fee on a €2.50 monthly | Notes |
|---|---|---|
| **GitHub Sponsors** | **€0**: no fee from personal accounts | Each tier can grant a **private repo** automatically (your game downloads), added on subscribe, removed on cancel. Sponsors need a GitHub account and pay by card. Not a merchant of record, so ask your commercialista about VAT. |
| Ko-fi | 0% platform fee on tips; 5% on memberships | Plus PayPal/Stripe's own card fee. Great for one-off tips. |
| Polar | 4% + 40¢ ≈ **€0.50 (20%)** | Handles EU VAT for you. Only worth it at higher prices or yearly plans (€25/yr ≈ 5.6%). Code is kept if you ever switch. |

**Game downloads for members:** don't hand out a GitHub token (it's tied to your account and can't be revoked per person). Put the game builds in a **private repository owned by a GitHub organization** (e.g. `Vitrua/kugo-game`, releases there) and attach it to your monthly tier. GitHub invites each sponsor's own account and removes them when they cancel.

### GitHub Sponsors (membership → big sticker in the Pond)

1. https://github.com/sponsors → **Get sponsored** → choose your account (or the Vitrua org). Connect payouts (Stripe), fill the tax form (W-8BEN), wait for approval.
2. Create a **monthly tier**, e.g. $3, and optionally a one-time tier. In the monthly tier, **add the private game repository** (it must belong to an organization).
3. **Sponsors dashboard → Webhooks → Add webhook:** URL `https://kugo-api.<you>.workers.dev/api/webhooks/github`, content type `application/json`, a random **secret**. Then `npx wrangler secret put GITHUB_WEBHOOK_SECRET` with the same secret.
4. Put your Sponsors URL in `config.ts` (`support` → `github`).

Names are shown only for sponsors whose sponsorship is public. Monthly sponsors stay big until they cancel.

### Ko-fi (tips → small sticker in the Pond)

1. Sign up at https://ko-fi.com, connect **PayPal and/or Stripe** in *Settings → Payments*.
2. *Settings → API → Webhooks*: URL `https://kugo-api.<you>.workers.dev/api/webhooks/kofi`. Under **Advanced** copy the **Verification Token**, then `npx wrangler secret put KOFI_VERIFICATION_TOKEN`.
3. Put your page URL in `config.ts` (`support` → `kofi`).

### Anyone else

In **/admin → Supporters** add a name, months as member (0 = one-off), and tick *thank + boost* to trigger the celebration.

Preview the thank-you in demo mode: open `http://localhost:4321/?thanks=Marco`.

> Tax note (Italy): this is income. Ask a commercialista whether occasional income is enough or you need a partita IVA. I'm not a tax advisor.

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
| `START_WAIT_HOURS` | `24` | first vote's length for a new traveler |
| `MIN_HOP_KM` / `MAX_HOP_KM` | `20` / `120` | candidate distance range (widens automatically) |
| `BACK_CONE_DEG` | `60` | no candidates within ±60° of the direction he came from |

How the options are chosen: cities with 30,000+ inhabitants (GeoNames), never already visited, one per direction "sector", preferring big and near ones. When the current city is on the coast, at least one option is **across the sea** (Kugo flies). Routes are straight lines; a world land/water map (Natural Earth, ~4 km resolution) decides walk / swim / fly per stretch. Keep `boostMinutes` in `src/config.ts` equal to `BOOST_MINUTES`.

**Pond stickers:** `public/img/pond/chick-1…8.webp` and `turtle-1…8.webp`. Each supporter always gets the same one (picked from their id).

## 6. Notes

- **Map tiles** come from the free OpenStreetMap servers, which is fine for a personal site. If traffic gets big, switch `map.tiles` in `config.ts` to another free provider.
- **Your home server** isn't needed. If you ever self-host something, expose it with a Cloudflare Tunnel (`cloudflared` container, no router ports opened) on its own Docker network.
- Data: cities © GeoNames (CC-BY 4.0), land © Natural Earth (public domain), map © OpenStreetMap contributors.
