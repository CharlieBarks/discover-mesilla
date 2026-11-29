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

## Keys and tokens (Cloudflare > Workers & Pages > discover-mesilla > Settings > Build > Variables and secrets)

- `NOTION_TOKEN`: a Notion integration that can read the **Discover Mesilla** page (Places) and the **Art Showcase (Las Cruces & Mesilla)** page (Art Venues). In Notion, open each page > ••• > Connections > add the integration. Without it, builds use the JSON saved in `src/data/`. You can reuse the Las Cruces Live integration: just connect it to the Discover Mesilla page too.
- **Deploy hook** (optional, recommended): Settings > Build > Deploy hooks > create one called "Notion changes". Opening that URL (POST) rebuilds the site, so Notion edits go live without a code push. Store it with your other deploy hooks.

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
