// Runs before every build (see "build" in package.json). Writes the JSON files in src/data/:
//
// - places.json    Shops, restaurants, lodging, landmarks and tours from the Notion "Places"
//                  database (Discover Mesilla page). Needs NOTION_TOKEN.
// - galleries.json Mesilla galleries from the Las Cruces Art Trail's "Art Venues" database
//                  (City = Mesilla or Area = Mesilla Plaza). Same token; the Notion integration
//                  must be connected to the "Art Showcase (Las Cruces & Mesilla)" page too.
// - music.json     Las Cruces Live's public venue list (lascruceslive.com/directory.json), so places
//                  that host live music link to their Las Cruces Live page.
//
// Without NOTION_TOKEN (working on your own computer) the build uses the JSON already in src/data/.
// If Notion answers but Places comes back nearly empty, the build stops on purpose so Cloudflare
// keeps the last good version online. Galleries and music are extras: if they fail, the build
// keeps the saved copies and says so in the log.

import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { shapePlace, slugify, normalName } from './lib/shape.mjs';

const TOKEN = process.env.NOTION_TOKEN;
const PLACES_DB = '42754e00081a8183b383df2dd721270d'; // Discover Mesilla > Places
const ART_VENUES_DB = 'd7f8e63ac3dd4239966e1f25a6688ab5'; // Art Showcase > Art Venues (Art Trail)
const ART_TRAIL = 'https://lascrucesarttrail.com';
const LC_LIVE_DIRECTORY = 'https://lascruceslive.com/directory.json';
const MIN_PLACES = 15; // safety net: never publish a nearly empty site
const DATA_DIR = path.resolve('src/data');
const MEDIA_DIR = path.resolve('public/media');
const PHOTO_OK = ['Ours', 'Owner provided']; // Google Maps photos and unknown ones are never published

async function notion(pathname, body) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    const res = await fetch(`https://api.notion.com/v1/${pathname}`, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: `Bearer ${TOKEN}`, 'Notion-Version': '2022-06-28', 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 429 || res.status >= 500) { await new Promise((r) => setTimeout(r, attempt * 1500)); continue; }
    if (!res.ok) throw new Error(`Notion ${res.status} on ${pathname}: ${await res.text()}`);
    return res.json();
  }
  throw new Error(`Notion kept failing on ${pathname}`);
}

async function queryAll(databaseId, filter) {
  const pages = [];
  let cursor;
  do {
    const data = await notion(`databases/${databaseId}/query`, { ...(filter ? { filter } : {}), start_cursor: cursor, page_size: 100 });
    pages.push(...data.results);
    cursor = data.has_more ? data.next_cursor : undefined;
  } while (cursor);
  return pages;
}

const prop = (page, name) => page.properties[name];
function value(page, name) {
  const x = prop(page, name);
  if (!x) return '';
  if (x.type === 'title') return x.title.map((t) => t.plain_text).join('').trim();
  if (x.type === 'rich_text') return x.rich_text.map((t) => t.plain_text).join('').trim();
  if (x.type === 'url') return x.url || '';
  if (x.type === 'phone_number') return x.phone_number || '';
  if (x.type === 'select') return x.select?.name || '';
  if (x.type === 'number') return x.number ?? '';
  if (x.type === 'date') return x.date?.start || '';
  if (x.type === 'files') return (x.files || []).map((f) => (f.type === 'external' ? f.external.url : f.file?.url)).filter(Boolean);
  return '';
}

// Photos are downloaded at build time and resized, so pages load fast and never depend on
// Notion's expiring links. `size` is the longest side in pixels. Besides the JPEG (used for
// social share images), each photo gets small WebP copies so a phone or a list thumbnail never
// downloads the full 1600px file. Returns { src, webp } where webp lists the widths written.
const PHOTO_WEBP_WIDTHS = [240, 480, 720, 960];
async function keepPhoto(src, dest, size = 1600) {
  if (!src) return { src: '', webp: [] };
  try {
    const res = await fetch(src, { redirect: 'follow' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const out = await sharp(Buffer.from(await res.arrayBuffer())).rotate()
      .resize({ width: size, height: size, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 80, mozjpeg: true }).toBuffer();
    const file = path.join(MEDIA_DIR, `${dest}.jpg`);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, out);
    const webp = [];
    try {
      const { width = 0 } = await sharp(out).metadata();
      for (const w of PHOTO_WEBP_WIDTHS) {
        if (w > width && webp.length) break; // never upscale; always keep at least the smallest
        await sharp(out).resize({ width: Math.min(w, width) }).webp({ quality: 75 })
          .toFile(path.join(MEDIA_DIR, `${dest}-${w}.webp`));
        webp.push(w);
      }
    } catch (err) {
      console.warn(`sync: ! Couldn't make WebP of photo for ${dest} (the page uses the JPEG): ${err.message}`);
      webp.length = 0;
    }
    return { src: `/media/${dest}.jpg`, webp };
  } catch (err) {
    console.warn(`sync: couldn't save a photo for ${dest}: ${err.message}`);
    return { src: '', webp: [] };
  }
}

const save = (name, data) => fs.writeFile(path.join(DATA_DIR, name), JSON.stringify(data, null, 2) + '\n');
const readSaved = async (name) => JSON.parse(await fs.readFile(path.join(DATA_DIR, name), 'utf8'));

async function syncPlaces() {
  const pages = await queryAll(PLACES_DB, { property: 'Site Status', select: { equals: 'Approved' } });
  const places = [];
  for (const page of pages) {
    const raw = {
      id: page.id.replace(/-/g, ''),
      name: value(page, 'Name'),
      category: value(page, 'Category'),
      area: value(page, 'Area'),
      tier: value(page, 'Listing Tier'),
      slug: value(page, 'Slug'),
      oldPath: value(page, 'Old Path'),
      description: value(page, 'Description'),
      address: value(page, 'Address'),
      phone: value(page, 'Phone'),
      website: value(page, 'Website'),
      facebook: value(page, 'Facebook'),
      instagram: value(page, 'Instagram'),
      hours: value(page, 'Hours'),
      notice: value(page, 'Notice'),
      photoAlt: value(page, 'Photo Description'),
      photoCredit: value(page, 'Photo Credit'),
      lat: value(page, 'Latitude'),
      lng: value(page, 'Longitude'),
    };
    if (!raw.name || !raw.category) continue;
    const place = shapePlace(raw);
    const photos = value(page, 'Photo');
    const rights = value(page, 'Photo Rights');
    if (PHOTO_OK.includes(rights) && photos.length) {
      const kept = await keepPhoto(photos[0], `places/${place.slug}`);
      place.photo = kept.src;
      if (kept.webp.length) place.photoWebp = kept.webp;
    }
    // Charlie's own photos are covered by the footer ("Photos by Charlie Barks unless noted").
    // Only owner-provided photos get a credit line on the page.
    if (rights !== 'Owner provided') place.photoCredit = '';
    places.push(place);
  }
  if (places.length < MIN_PLACES) throw new Error(`Only ${places.length} approved places came back from Notion (expected at least ${MIN_PLACES}). Stopping so the live site keeps its last good version.`);
  places.sort((a, b) => a.name.localeCompare(b.name));
  // Two listings with the same web address (two Airbnbs both named "Mesilla Casita") would make
  // one page overwrite the other. Approving from the review queue gives each its own Slug; this
  // catches ones approved straight in Notion.
  const seen = new Set();
  for (const place of places) {
    let n = 2;
    const { path: base, slug } = place;
    while (seen.has(place.path)) { place.slug = `${slug}-${n}`; place.path = base.replace(/\/[^/]+\/$/, `/${place.slug}/`); n++; }
    if (place.path !== base) console.warn(`sync: "${place.name}" has the same address as another listing (${base}); using ${place.path}. Give it its own Slug in Notion.`);
    seen.add(place.path);
  }
  await save('places.json', places);
  console.log(`sync: ${places.length} places from Notion`);
}

async function syncGalleries() {
  const filter = {
    and: [
      { property: 'Site Status', select: { equals: 'Approved' } },
      { or: [{ property: 'City', select: { equals: 'Mesilla' } }, { property: 'Area', select: { equals: 'Mesilla Plaza' } }] },
    ],
  };
  const pages = await queryAll(ART_VENUES_DB, filter);
  const galleries = pages.map((page) => {
    const name = value(page, 'Name');
    const slug = value(page, 'Slug') || slugify(name);
    const lat = value(page, 'Latitude');
    const lng = value(page, 'Longitude');
    return { name, type: value(page, 'Type'), address: value(page, 'Address'), url: `${ART_TRAIL}/galleries/${slug}/`, lat: lat === '' ? null : lat, lng: lng === '' ? null : lng };
  }).filter((g) => g.name).sort((a, b) => a.name.localeCompare(b.name));
  if (!galleries.length) throw new Error('no Mesilla galleries came back');
  await save('galleries.json', galleries);
  console.log(`sync: ${galleries.length} Mesilla galleries from the Art Trail`);
}

async function syncMusic() {
  const res = await fetch(LC_LIVE_DIRECTORY);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  const venues = (data.venues || []).filter((v) => v.name && v.url).map((v) => ({ name: v.name, key: normalName(v.name), url: v.url }));
  if (!venues.length) throw new Error('no venues in the directory');
  await save('music.json', { updated: new Date().toISOString().slice(0, 10), venues });
  console.log(`sync: ${venues.length} venues from Las Cruces Live`);
}

async function extra(label, fn, file) {
  try {
    await fn();
  } catch (err) {
    console.warn(`sync: ${label} failed (${err.message}). Keeping the saved ${file}.`);
    await readSaved(file); // throws if there is no saved copy at all
  }
}

await fs.mkdir(DATA_DIR, { recursive: true });
if (TOKEN) {
  await syncPlaces(); // required: a failure stops the build
  await extra('Art Trail galleries', syncGalleries, 'galleries.json');
} else {
  console.log('sync: no NOTION_TOKEN, using the saved places.json and galleries.json');
}
await extra('Las Cruces Live venues', syncMusic, 'music.json');
