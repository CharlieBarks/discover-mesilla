# Discover Mesilla

Site-specific rules. The shared rules are in [AGENTS.md](AGENTS.md). Read the `README.md` too: it's the operations manual (Notion, keys, going live).

## What it is

A local's visitor guide to Old Mesilla and the plaza: where to shop, eat and stay, what to see, the galleries and live music nearby, and the plaza's history. Rebuilt from the old WordPress site (Nov 2026). The discovery brief is in [discovery/brief.md](discovery/brief.md).

**Primary goal: Live Love Las Cruces newsletter signups.** Secondary: send visitors to the Las Cruces Art Trail and Las Cruces Live. Live Love Las Cruces is the presenting sponsor (logo in the top bar and footer).

- Live: https://discovermesilla.com
- New site before cutover: the `discover-mesilla` Worker's workers.dev address (kept out of Google by `public/_headers`)
- Live on discovermesilla.com since Nov 29, 2026 (domain in the LLLC Cloudflare account, email forwarded to charlie@livelovelascruces.com).
- **Add / claim a business (light version, Nov 29, 2026):** `/add-your-business/` embeds the Tally form "Add or update your Mesilla business" (`6DN55O`). Every listing page links to it as "Claim or update this listing" with `?listing=<slug>&business=<name>`, passed on to the form's hidden fields. Tally sends each answer into Notion Places (Request = Add my business / Claim or update my listing, owner fields filled, Site Status left empty; Tally's Notion connection can't set a select from a fixed value) and emails Charlie. Charlie approves from the Review queue (below), or in Notion and presses Publish (README "Add your business"). No preview site, private edit links or Trusted Editors (that's the full Las Cruces Live version, if it's ever needed). **Links to it (Dec 2, 2026, Charlie asked for it to be easy to find):** the top bar, the footer, a `ListYourBusiness` callout on the homepage and at the bottom of each section page (per-section copy: `addLink`, `addHeading`, `addText` in `SECTIONS`), a link next to "See them all on the map" on each section page, and the map page. Airbnbs and vacation rentals go in as **Lodging**, one form per rental; the form says a general area is fine for the address.
- **Map (Nov 29, 2026, Charlie chose option 1):** `/map/` shows every approved place with Notion **Latitude** and **Longitude**, plus the Mesilla galleries from the Art Trail (their Latitude/Longitude), as pins colored by section, with buttons: All, or one kind at a time (the map zooms to fit it; clicking it again shows All). Leaflet (npm `leaflet`, bundled, loaded only on that page) with OpenStreetMap tiles (attribution shown; mentioned on the privacy page). `/map/?show=eat` shows one section (linked from each section page); `/map/?place=<slug>` zooms to one place (linked as "See it on the map" from each listing). A place without coordinates stays off the map, so new listings need Latitude and Longitude in Notion. OpenStreetMap's free tiles are fine for this traffic; if the map gets heavy use, switch to a paid tile service.
- **Review queue and admin bar (Dec 2, 2026, Charlie: "the same review queue as the Events Calendar and the Art Trail, and admin controls on the site pages"):** `/admin/` on the live Worker (`workers/site/`, `main` + `run_worker_first: ["/admin", "/admin/*"]` in `wrangler.jsonc`; every other address is still a static file). Reads Notion Places live (no preview site or rebuild needed to see new sign-ups), so a submission shows the moment Tally puts it in Notion. Approve / Hide / Copy to their listing / Save on a live listing write to Notion and call `DEPLOY_HOOK`. Login: Cloudflare Access app "Discover Mesilla admin (Charlie only)", and the Worker checks the signed token itself (`accessUser`, copied from the Events Calendar's `intake.js`); POSTs must come from the page's own origin with a JSON body. The admin bar (`AdminBar.astro`, in `Layout.astro`; listing pages pass `adminPlace`) is per-browser shortcuts like the Events Calendar's (`?admin=on` / `?admin=off`, localStorage `dm-admin`), shown on every page. Approving gives a new listing a Slug no other listing uses (`uniqueSlug` in `workers/site/places.js`: name, then name + street number, then -2…); `scripts/sync.mjs` also renames a duplicate address at build time with a warning, for listings approved straight in Notion. Tests: `npm test`.
- **Restaurants and bars with live music get their own listing here** (Charlie, Nov 29, 2026), with "See who's playing on Las Cruces Live" for the schedule. The homepage's live-music spots link to their Discover Mesilla page when there is one, otherwise to Las Cruces Live.

## Data

| Data | Source | Edit by hand? |
|---|---|---|
| `src/data/places.json` | Notion **Discover Mesilla > Places**, via `scripts/sync.mjs` | **No**, generated each build when `NOTION_TOKEN` is set |
| `src/data/galleries.json` | Notion **Art Showcase > Art Venues** (the Art Trail's), City = Mesilla or Area = Mesilla Plaza, Approved | **No**, generated each build |
| `src/data/music.json` | https://lascruceslive.com/directory.json | **No**, generated each build |
| History articles | `src/content/articles/*.md` (file name = page address) | Yes. Never rename a published one |
| Section copy (Shop, Eat, Stay, See) | `SECTIONS` in `src/lib/site.js` | Yes |
| Homepage live-music list | `MESILLA_MUSIC` in `src/lib/site.js` (Las Cruces Live venue keys) | Yes |
| Sponsor | `SPONSOR` in `src/lib/site.js` | Yes |
| Old-site redirects | `public/_redirects` | Yes, carefully |

- **Listings keep their old WordPress addresses** (`/business/…`, `/restaurants/…`, `/lodging/…`, `/place/…`) from the Notion **Old Path** field, so Google rankings carry over. New listings get the matching prefix by Category (`CATEGORIES` in `scripts/lib/shape.mjs`). Don't change a live listing's Slug or Old Path; if you must, add the old address to `public/_redirects`.
- **Galleries are never copied into Places.** Each gallery has one page, on the Art Trail; Discover Mesilla links to it. Galeri Azul and Mesilla Valley Fine Arts Gallery had old Discover Mesilla pages; those redirect to their Art Trail pages.
- **Photos:** only Notion **Photo Rights** = Ours or Owner provided are published. Only *Owner provided* photos show a "Photo:" credit (Notion **Photo Credit**); Charlie's own are covered by the footer line. Nov 29, 2026: Charlie confirmed he took the old site's listing photos, all set to Ours. Photos credited "Rio Bravo Media" are his too (his company). Google Maps photos belong to the people who took them and are never used. A listing without a photo shows a dark name card. The Christmas Eve luminarias photo (`mesilla-christmas-luminarias.jpg`) was shared by the Town of Mesilla on Facebook; Charlie OK'd using it with a "Photo: Town of Mesilla" credit (Nov 29, 2026). `LOCAL_PHOTOS` in `src/lib/site.js` gives two landmarks Charlie's own photos from `public/img/`. Dec 9, 2026 (PageSpeed): each Notion photo is saved as a 1600px JPEG (used for share images) plus WebP copies at 240, 480, 720 and 960px; list thumbnails and listing pages pick the smallest that fits (`photoSrcset` in `src/lib/site.js`). If a WebP fails the build logs `! Couldn't make WebP` and the page uses the JPEG.
- **Live music link:** a place whose name matches a Las Cruces Live venue (`normalName` in `scripts/lib/shape.mjs`) gets "Live music here" linking to its Las Cruces Live page. Use the same name in both Notion databases, or set the Notion Slug to the Las Cruces Live venue key (NM Vintage keeps Slug nm-vintage-wines for its page address). Nov 29, 2026: Las Cruces Live renamed it "NM Vintage Wines, Beers, Spirits & Cigars", which changed its key; the homepage list (`MESILLA_MUSIC`) and the Notion name were updated to match. If a Las Cruces Live venue is renamed, update both.
- **Descriptions** marked *Old site text* in Notion were machine-written on the old site. Rewrite them in Charlie's voice and set Description Status to Rewritten. Owner-provided text is never rewritten without asking (brand-voice.md).
- The sync stops the build if fewer than 15 approved places come back from Notion, so the last good site stays live. Galleries and music are extras: if they fail, the build keeps the saved JSON and logs a warning.

## Brand

Modern with a touch of history: plaster walls, adobe, viga beams, the blue of Mesilla's window trim, a red chile accent. Approved Nov 29, 2026 (homepage design: https://claude.ai/artifact/4UsvR2Mq8Qq4MEysqarSor). Its own look, not the LLLC family look (Charlie).

| Role | Token | Value | ACSS role (proposed) |
|---|---|---|---|
| Page background (plaster) | `--dm-plaster` | `#f6f0e6` | `bg-ultra-light` |
| Tinted sections (adobe) | `--dm-adobe` | `#eadfcd` | `bg-light` |
| Text, dark sections (viga) | `--dm-ink` | `#2a1e17` | **base** / `bg-dark` |
| Body copy | `--dm-ink-soft` | `#4a3b30` | `text-dark-muted` |
| Captions | `--dm-muted` | `#5e4e42` | |
| Mesilla blue (primary, signup) | `--dm-blue` | `#1f4e8c` | **primary** |
| Red chile (eyebrows, seasonal) | `--dm-chile` | `#a8361e` | **secondary** |
| Sun gold (on dark only) | `--dm-sun` | `#e2a14a` | **accent** |

Fonts: **Young Serif** (display, wood-type feel) and **Atkinson Hyperlegible Next** (text, built for readability), self-hosted via `@fontsource`. Tokens are prefixed `--dm-` so they never collide with ACSS names.

Signature details: the double rule under the header, the dotted-leader "ledger" lists (instead of card grids), the year timeline, 20px radius, the hero photo's 120px bottom-right corner.

## Design status

- Homepage: approved Nov 29, 2026 and built.
- Section pages, listing pages, articles, galleries, history, plan-a-visit, about: built in the same system without separate design approval (needed to keep the old addresses live). Charlie to review.
- ACSS: not yet. Same checklist as Las Cruces Live (agent-docs/acss-workflow.md) when it's time.

## Feature answers (AGENTS.md "Before a feature is done")

0. **Add / claim form:** (1) a submission is in Notion and Charlie's inbox right away; it shows on the site only after he approves it and the site rebuilds (Publish). (2) No schedule. (3) Tally emails every submission to Charlie, so nothing sits unseen; if the Tally to Notion connection breaks, the emails still arrive. (4) Nothing else depends on it. (5) No keys in the repo; the Tally to Notion connection lives in Tally's Integrations tab.
1. **When does the live site show a Notion change?** On the next build. Cloudflare builds on every push to `main`. For Notion edits, use the Cloudflare deploy hook (README "Keys and tokens") or push any change. No scheduled rebuild yet.
2. **Late schedules:** none yet. If listings start changing often, add a daily Worker cron that calls the deploy hook, like Las Cruces Live's intake Worker.
3. **Failures:** a failed Notion sync fails the build, and Cloudflare keeps the last good version. Not yet in the daily health check: add it.
4. **Other sites:** reads the Art Trail's Art Venues (Notion) and Las Cruces Live's `/directory.json`. Neither site reads anything from here.
5. **Keys:** see README.
6. **Review queue / admin bar:** (1) Approve, Hide, Copy to their listing, Save on a live listing and Publish now rebuild the live site through `DEPLOY_HOOK`: live in about 2 minutes. The queue itself reads Notion directly, so it's never behind. (2) No schedule. (3) A failed Notion save or a refused deploy hook shows in red on the card; a failed build (bad Notion data) keeps the last good site, same as before, and isn't in the daily health check yet. Worker logs (Cloudflare > discover-mesilla > Logs) list each admin action with the page id. (4) Nothing else depends on it. (5) New: Worker secrets `NOTION_TOKEN` and `DEPLOY_HOOK`, vars `ACCESS_TEAM` / `ACCESS_AUD`, the Access app and a deploy hook, all in the README's Keys and tokens.

## Site-specific rules

- History must be accurate. Check dates and claims against a reliable source before publishing. The old WordPress articles had errors (fixed Nov 29, 2026): the 1848 treaty did not make Mesilla American (the Gadsden Purchase did, 1853–54), La Posta was never "the Billy the Kid Jail", and the Blazer's Mill fight was April 4, 1878, not April 1.
- Never claim hours, prices or event times we haven't confirmed. Send "what's on" to the events calendar and the newsletter.
- Every link to another LLLC site uses `utm()` or `subscribeLink()`; every link to a business uses `out()`.
