# Discover Mesilla

A local's guide to Old Mesilla and the plaza. A Live Love Las Cruces project.
Built with [Astro](https://astro.build), hosted on Cloudflare, same setup as the Las Cruces Art Trail and Las Cruces Live.

Rules for anyone (or any AI) working on this repo: [AGENTS.md](AGENTS.md) and [SITE.md](SITE.md).

## How updates go live

Every change pushed to `main` is rebuilt and published by Cloudflare automatically (about 1 to 2 minutes).

## Where to edit

**Listings live in Notion:** *Discover Mesilla* page > **Places** database.

- **Site Status:** only Approved shows on the site.
- **Category:** decides the section (Shop, Eat & drink, Stay, See) and the address prefix for new listings. RV Park shows under Stay in its own "RV parks & RV parking" group.
- **Area:** Mesilla Plaza, Old Mesilla, Avenida de Mesilla or Las Cruces. Section pages group by it.
- **Listing Tier:** Featured listings sort first and get a "Featured" label.
- **Description:** blank lines start new paragraphs.
- **Photo** + **Photo Rights:** a photo shows only when Photo Rights is *Ours* or *Owner provided*. Add **Photo Description** (what's in the picture, for screen readers and Google).
- **Hours:** free text, one line per day. **Notice:** a short alert shown on the page (e.g. "Closed for repairs until March").
- **Slug** / **Old Path:** the page address. Don't change these on a live listing.

**Galleries** come from the Art Trail's *Art Venues* database (City = Mesilla or Area = Mesilla Plaza, Approved). Edit them there.

**History articles** are Markdown files in `src/content/articles/`. The file name is the address.

## Add your business (owner submissions)

Owners use https://discovermesilla.com/add-your-business/ (or "Claim or update this listing" on any listing page). It's the Tally form **Add or update your Mesilla business** (https://tally.so/forms/6DN55O). Each submission:

- emails you (Tally notification), and
- lands in Notion **Places** with **Request** set and **Site Status** empty. Nothing shows on the site until you set it to Approved. (Tally can only fill text fields from a fixed value, so it can't set Site Status itself.) Filter Places by Request is not empty to see what's waiting.

To approve:

- **Add my business:** check the row (fix the Category, pick an Area, add Latitude/Longitude so it shows on the map: right-click the spot in Google Maps and click the numbers to copy them, tidy the description, keep it the owner's words), set Photo Rights to *Owner provided* only if Photo Permission is ticked, then set **Site Status = Approved**.
- **Claim or update my listing:** **Claims Listing** says which listing (its Slug). Copy the changes and the Owner Name / Owner Email onto that listing, then set the submission row to **Hidden**.
- Then **publish**: Cloudflare > Workers & Pages > discover-mesilla > Deployments > the top build's ••• > Retry build (or ask Claude). The site updates in about a minute.

The easier way since Dec 2, 2026 is the **Review queue** below: it does all of the above with buttons.

## Review queue and admin bar

**Review queue: https://discovermesilla.com/admin/** (Charlie only: Cloudflare Access asks for a code sent to cjbarks@gmail.com the first time on each browser, then remembers you for 30 days).

- Shows every Places row waiting for you (Site Status empty, Submitted or In Review), oldest first, straight from Notion, so a new form answer is there as soon as it's in Notion.
- **Add my business** cards: their photo, their note, warnings (same name as another listing, no map pin, no photo permission), and the listing's fields to tidy (pick an Area, paste Latitude/Longitude from Google Maps). **Approve & publish** saves your edits, sets Site Status = Approved, gives it its own web address (two listings with the same name get the street number added, e.g. `/lodging/mesilla-casita-2550/`), marks an owner's photo *Owner provided* when they confirmed they own it, and rebuilds the live site. **Save without approving** keeps your edits for later. **Hide** sets Hidden.
- **Claim or update** cards: what's on their page now next to their change, with a tick on every line that's different. **Copy to their listing & publish** copies the ticked lines plus their name, role and email onto the listing, hides the request and rebuilds. New photos are copied by hand in Notion (the card links to it).
- **Publish now** rebuilds the live site (for edits made straight in Notion). **Edit a live listing** finds any listing by name.

**Admin bar on the site:** open any page with `?admin=on` (for example https://discovermesilla.com/?admin=on) on each browser you use. A dark strip appears at the top of every page with Review queue (it says how many are waiting once you've signed in), Publish now, and on listing pages Edit listing, Hide listing and Open in Notion. `?admin=off` or **Turn off** removes it. It's only shortcuts: every button opens a page under /admin/, which is behind your login, so it's useless to anyone else. Visits with the bar on aren't counted in the traffic report.

**Editing from the site** (`/admin/edit/`) changes the text fields only. The web address never changes from there, and photos are still changed in Notion. Text formatting (bold, links) inside a Notion text field is flattened if you save that field from the site.

The Tally to Notion connection is set in the form's Integrations tab (https://tally.so/forms/6DN55O/integrations). If it ever breaks, the emails still arrive.

## Keys and tokens (Cloudflare > Workers & Pages > discover-mesilla > Settings > Build > Variables and secrets)

- `NOTION_TOKEN`: a Notion integration that can read the **Discover Mesilla** page (Places) and the **Art Showcase (Las Cruces & Mesilla)** page (Art Venues). In Notion, open each page > ••• > Connections > add the integration. Without it, builds use the JSON saved in `src/data/`. You can reuse the Las Cruces Live integration: just connect it to the Discover Mesilla page too.
- **Deploy hook** (optional, recommended): Settings > Build > Deploy hooks > create one called "Notion changes". Opening that URL (POST) rebuilds the site, so Notion edits go live without a code push. Store it with your other deploy hooks.

Review queue and admin pages (Dec 2, 2026). These are **Worker** secrets, a different list from the build ones above: Workers & Pages > discover-mesilla > Settings > **Variables and Secrets**.

| Where | Name | What it's for / what breaks without it |
|---|---|---|
| Worker secret | `NOTION_TOKEN` | Same value as the build one. Lets /admin/ read and change Places. The Notion integration needs edit access to the Discover Mesilla page (••• > Connections). Without it /admin/ says so and nothing else breaks. |
| Worker secret | `DEPLOY_HOOK` | The full address of a deploy hook (Settings > Build > Deploy hooks, branch `main`, e.g. "Review queue and admin edits"). Approve, Hide, Copy to their listing and Publish now call it to rebuild the live site. Without it changes are saved in Notion and the page says to rebuild by hand. |
| `wrangler.jsonc` vars | `ACCESS_TEAM`, `ACCESS_AUD` | Cloudflare Zero Trust > Access > Applications > **"Discover Mesilla admin (Charlie only)"** (discovermesilla.com/admin and www, policy: cjbarks@gmail.com, created Dec 2, 2026). The Worker checks Access's signed login on every /admin request. If the app is recreated, put its new AUD tag in `ACCESS_AUD`, or /admin/ answers "Not allowed". |

`NOTION_TOKEN` is now in two places on this Worker (build and Worker secret): rotating it means updating both.

## Set up the Cloudflare build (once)

1. Cloudflare dashboard (Live Love Las Cruces account) > Workers & Pages > Create > Import a repository > `CharlieBarks/discover-mesilla`.
2. Build command: `npm run build`. Deploy command: `npx wrangler deploy`. Root: `/`.
3. Add `NOTION_TOKEN` under Variables and secrets (above).
4. It deploys to `discover-mesilla.<your-subdomain>.workers.dev`. That address is hidden from Google. The old WordPress site keeps serving discovermesilla.com until you go live.

## Going live (cutover)

1. **Move the domain into the Live Love Las Cruces Cloudflare account** (Add a site > discovermesilla.com, then point the nameservers at your registrar to the two Cloudflare gives you). Check every DNS record carries over, especially email (MX) records.
2. In `wrangler.jsonc`, swap `"previews": {}` for the `routes` block shown in the comment, and push. Cloudflare attaches discovermesilla.com and www to the new site.
3. Visit the site and a few old addresses (e.g. `/business/thunderbird-de-la-mesilla/`, `/billy-the-kid-and-his-time-in-mesilla-nm-outlaws-brief-haven/`, `/business/galeri-azul-inc/`).
4. Search Console (cjbarks@gmail.com, property `https://discovermesilla.com/`): Sitemaps > submit `sitemap-index.xml`. Remove the old WordPress sitemaps. Watch Pages for two weeks.
5. Back up the WordPress site, then turn it off (keep the backup).
6. Ask Claude to add `discovermesilla.com` to the shared analytics on the Art Trail's live Worker so page views count (`src/components/Track.astro`).

## Working on your own computer

```
npm install
npm run dev
```

Without `NOTION_TOKEN` it uses the saved data in `src/data/`.
