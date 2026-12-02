// Notion Places helpers for the admin pages (review queue and listing editor).
// Plain functions, no Worker APIs except fetch, so tests/admin.test.mjs can run them in Node.

import { CATEGORIES, slugify, shapePlace } from '../../scripts/lib/shape.mjs';

export const PLACES_DB = '42754e00081a8183b383df2dd721270d'; // Discover Mesilla > Places (same as scripts/sync.mjs)

// The fields Charlie can change from the admin pages, in the order they show.
// Slug and Old Path are left out on purpose: they are the page's web address.
export const FIELDS = [
  { key: 'Name', type: 'title', label: 'Name' },
  { key: 'Category', type: 'select', label: 'Category', options: Object.keys(CATEGORIES) },
  { key: 'Area', type: 'select', label: 'Area', options: ['Mesilla Plaza', 'Old Mesilla', 'Avenida de Mesilla', 'Las Cruces'] },
  { key: 'Address', type: 'rich_text', label: 'Address' },
  { key: 'Latitude', type: 'number', label: 'Latitude' },
  { key: 'Longitude', type: 'number', label: 'Longitude' },
  { key: 'Description', type: 'rich_text', label: 'Description', long: true },
  { key: 'Hours', type: 'rich_text', label: 'Hours', long: true },
  { key: 'Notice', type: 'rich_text', label: 'Notice (short alert on the page)' },
  { key: 'Phone', type: 'phone_number', label: 'Phone' },
  { key: 'Website', type: 'url', label: 'Website' },
  { key: 'Instagram', type: 'url', label: 'Instagram' },
  { key: 'Facebook', type: 'url', label: 'Facebook' },
  { key: 'Photo Description', type: 'rich_text', label: 'Photo description (for screen readers)' },
  { key: 'Photo Rights', type: 'select', label: 'Photo rights', options: ['Ours', 'Owner provided', 'Google Maps photo', 'Unknown'] },
  { key: 'Listing Tier', type: 'select', label: 'Listing tier', options: ['Free', 'Featured'] },
];
// What a claim can copy onto the listing it claims (photos are copied by hand in Notion).
export const CLAIM_FIELDS = ['Name', 'Category', 'Address', 'Description', 'Hours', 'Phone', 'Website', 'Instagram', 'Facebook'];
export const OWNER_FIELDS = ['Owner Name', 'Owner Email', 'Owner Role'];

export async function notion(env, pathname, method = 'GET', body) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch(`https://api.notion.com/v1/${pathname}`, {
      method,
      headers: { Authorization: `Bearer ${env.NOTION_TOKEN}`, 'Notion-Version': '2022-06-28', 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    if ((res.status === 429 || res.status >= 500) && attempt < 3) { await new Promise((r) => setTimeout(r, attempt * 1000)); continue; }
    if (!res.ok) throw new Error(`Notion answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
    return res.json();
  }
}

export async function allPlaces(env) {
  const pages = [];
  let cursor;
  do {
    const data = await notion(env, `databases/${PLACES_DB}/query`, 'POST', { start_cursor: cursor, page_size: 100 });
    pages.push(...data.results);
    cursor = data.has_more ? data.next_cursor : undefined;
  } while (cursor);
  return pages.map(read);
}

export async function getPlace(env, id) {
  const page = await notion(env, `pages/${cleanId(id)}`);
  const parent = (page.parent?.database_id || '').replace(/-/g, '');
  if (parent !== PLACES_DB) throw new Error('That page is not in Discover Mesilla > Places.');
  return read(page);
}

export const cleanId = (id = '') => {
  const s = String(id).replace(/-/g, '').toLowerCase();
  if (!/^[0-9a-f]{32}$/.test(s)) throw new Error('Not a Notion page id.');
  return s;
};

// A Notion page as a flat object: { id, url, 'Site Status': 'Approved', Name: '…', Photo: [urls], … }
export function read(page) {
  const out = { id: page.id.replace(/-/g, ''), url: page.url, created: page.created_time };
  for (const [name, x] of Object.entries(page.properties || {})) {
    if (x.type === 'title') out[name] = x.title.map((t) => t.plain_text).join('').trim();
    else if (x.type === 'rich_text') out[name] = x.rich_text.map((t) => t.plain_text).join('').trim();
    else if (x.type === 'select') out[name] = x.select?.name || '';
    else if (x.type === 'number') out[name] = x.number ?? '';
    else if (x.type === 'url') out[name] = x.url || '';
    else if (x.type === 'email') out[name] = x.email || '';
    else if (x.type === 'phone_number') out[name] = x.phone_number || '';
    else if (x.type === 'checkbox') out[name] = !!x.checkbox;
    else if (x.type === 'date') out[name] = x.date?.start || '';
    else if (x.type === 'files') out[name] = (x.files || []).map((f) => (f.type === 'external' ? f.external.url : f.file?.url)).filter(Boolean);
  }
  return out;
}

// Rows waiting for Charlie: no Site Status yet, or Submitted / In Review.
export const isWaiting = (p) => !p['Site Status'] || p['Site Status'] === 'Submitted' || p['Site Status'] === 'In Review';
export const isClaim = (p) => p.Request === 'Claim or update my listing';

// Notion property values from form text. Empty text clears the field.
export function toProps(values) {
  const props = {};
  for (const f of FIELDS) {
    if (!(f.key in values)) continue;
    const v = String(values[f.key] ?? '').trim();
    if (f.type === 'title') props[f.key] = { title: chunks(v) };
    else if (f.type === 'rich_text') props[f.key] = { rich_text: chunks(v) };
    else if (f.type === 'select') {
      if (v && !f.options.includes(v)) throw new Error(`${f.label}: "${v}" isn't one of the choices.`);
      props[f.key] = { select: v ? { name: v } : null };
    } else if (f.type === 'number') {
      const n = v === '' ? null : Number(v);
      if (n !== null && !Number.isFinite(n)) throw new Error(`${f.label} must be a number, like 32.2787.`);
      props[f.key] = { number: n };
    } else if (f.type === 'url') props[f.key] = { url: v ? (/^https?:\/\//i.test(v) ? v : `https://${v}`) : null };
    else if (f.type === 'phone_number') props[f.key] = { phone_number: v || null };
  }
  return props;
}
// Notion takes at most 2,000 characters per text piece.
function chunks(text) {
  const out = [];
  for (let i = 0; i < text.length; i += 2000) out.push({ type: 'text', text: { content: text.slice(i, i + 2000) } });
  return out;
}

// The web address a row has (or will have) on the site, same rule as the build (shapePlace).
export const pathOf = (p) => shapePlace({ name: p.Name, category: p.Category, slug: p.Slug, oldPath: p['Old Path'] }).path;

// A Slug for a new listing that no other listing uses. Two Airbnbs both called "Mesilla Casita"
// would otherwise get the same page. Tries the name, then the name + street number, then -2, -3…
export function uniqueSlug(place, others) {
  const prefix = (CATEGORIES[place.Category] || CATEGORIES.Shop).prefix;
  const taken = new Set();
  for (const o of others) {
    if (o.id === place.id) continue;
    if (o['Site Status'] === 'Approved' || o.Slug) taken.add(pathOf(o));
  }
  const base = slugify(place.Name) || 'listing';
  const number = (String(place.Address || '').match(/^\s*(\d+)/) || [])[1];
  const tries = [base, number && `${base}-${number}`, ...[2, 3, 4, 5, 6, 7, 8, 9].map((n) => `${base}-${n}`)].filter(Boolean);
  return tries.find((s) => !taken.has(`${prefix}${s}/`)) || `${base}-${Date.now().toString(36)}`;
}

// The live listing a claim is about ("Claims Listing" holds its slug from the Claim link).
export function claimTarget(claim, places) {
  const want = String(claim['Claims Listing'] || '').trim().replace(/^\/|\/$/g, '').split('/').pop();
  if (!want) return null;
  return places.find((p) => p.id !== claim.id && p['Site Status'] === 'Approved' && (p.Slug === want || slugify(p.Name) === want || pathOf(p).endsWith(`/${want}/`))) || null;
}

// What approving a new sign-up writes besides the fields on the card.
export function approveProps(place, edited, places) {
  const merged = { ...place, ...edited };
  if (!merged.Name) throw new Error('It needs a name.');
  if (!merged.Category) throw new Error('Pick a category first, so it lands in the right section.');
  const props = { ...toProps(edited), 'Site Status': { select: { name: 'Approved' } } };
  if (!place.Slug) props.Slug = { rich_text: chunks(uniqueSlug(merged, places)) };
  if (place.Request && !place['Description Status'] && merged.Description) props['Description Status'] = { select: { name: 'Owner provided' } };
  // The owner ticked "I own this photo": publish it with their credit line.
  if (place['Photo Permission'] && (place.Photo || []).length && !merged['Photo Rights']) props['Photo Rights'] = { select: { name: 'Owner provided' } };
  return props;
}

// Copy a claim's ticked fields (and the owner's contact details) onto the listing it claims.
export function claimProps(claim, fields) {
  const values = {};
  for (const k of fields) if (CLAIM_FIELDS.includes(k) && claim[k] !== '' && claim[k] != null) values[k] = claim[k];
  const props = toProps(values);
  if (claim['Owner Name']) props['Owner Name'] = { rich_text: chunks(claim['Owner Name']) };
  if (claim['Owner Role']) props['Owner Role'] = { rich_text: chunks(claim['Owner Role']) };
  if (claim['Owner Email']) props['Owner Email'] = { email: claim['Owner Email'] };
  if (values.Description) props['Description Status'] = { select: { name: 'Owner provided' } };
  return props;
}

export const setProps = (env, id, properties) => notion(env, `pages/${cleanId(id)}`, 'PATCH', { properties });
