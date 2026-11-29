// Turns a Notion record into what the site's pages read. Used by scripts/sync.mjs.

// Where each category lives on the site. Listings keep the address they had on the old WordPress
// site (Notion "Old Path") so Google rankings carry over; new listings get the matching prefix.
export const CATEGORIES = {
  Shop: { prefix: '/business/', section: '/shop/' },
  Restaurant: { prefix: '/restaurants/', section: '/eat/' },
  'Wine & Drinks': { prefix: '/restaurants/', section: '/eat/' },
  Lodging: { prefix: '/lodging/', section: '/stay/' },
  'RV Park': { prefix: '/lodging/', section: '/stay/' },
  Landmark: { prefix: '/place/', section: '/see/' },
  Museum: { prefix: '/place/', section: '/see/' },
  'Tour & Experience': { prefix: '/place/', section: '/see/' },
};

export function slugify(text = '') {
  return text
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/&/g, ' and ').replace(/['’!]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

// For matching names across sites: "Salud! de Mesilla" = "Salud de Mesilla"
export const normalName = (text = '') => slugify(text).replace(/-(and|the)-/g, '-');

function cleanUrl(url) {
  const u = String(url ?? '').trim();
  if (/^(null|undefined)$/i.test(u)) return '';
  if (!u) return '';
  return /^https?:\/\//i.test(u) ? u : `https://${u}`;
}

export function shapePlace(raw) {
  const slug = raw.slug || slugify(raw.name);
  const cat = CATEGORIES[raw.category] || CATEGORIES.Shop;
  const oldPath = (raw.oldPath || '').trim();
  const path = /^\/[a-z0-9/-]+\/$/.test(oldPath) ? oldPath : `${cat.prefix}${slug}/`;
  return {
    id: raw.id,
    name: raw.name,
    slug,
    path,
    category: raw.category,
    area: raw.area || '',
    featured: raw.tier === 'Featured',
    description: (raw.description || '').trim(),
    address: String(raw.address ?? '').trim(),
    phone: (raw.phone || '').trim(),
    website: cleanUrl(raw.website),
    facebook: cleanUrl(raw.facebook),
    instagram: cleanUrl(raw.instagram),
    hours: (raw.hours || '').trim(),
    notice: (raw.notice || '').trim(),
    photo: '',
    photoAlt: (raw.photoAlt || '').trim(),
    photoCredit: (raw.photoCredit || '').trim(),
    // Map pin (Notion Latitude / Longitude). Places without both stay off the map.
    lat: typeof raw.lat === 'number' ? raw.lat : null,
    lng: typeof raw.lng === 'number' ? raw.lng : null,
  };
}
