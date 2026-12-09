import placesRaw from '../data/places.json';
import galleriesRaw from '../data/galleries.json';
import musicRaw from '../data/music.json';
import { CATEGORIES, normalName } from '../../scripts/lib/shape.mjs';

export const SITE = {
  name: 'Discover Mesilla',
  url: 'https://discovermesilla.com',
  tagline: "A local's guide to Old Mesilla and the plaza",
  publisher: 'Live Love Las Cruces',
  publisherUrl: 'https://livelovelascruces.com',
  subscribeUrl: 'https://livelovelascruces.com/subscribe',
  artTrailUrl: 'https://lascrucesarttrail.com',
  liveUrl: 'https://lascruceslive.com',
  eventsUrl: 'https://events.livelovelascruces.com/',
  subscribers: '10,000+',
  contactEmail: 'charlie@livelovelascruces.com',
};

// Every link to another Live Love Las Cruces site is tagged so Beehiiv and the other sites'
// analytics show what Discover Mesilla sends them.
export function utm(url, content) {
  const u = new URL(url);
  u.searchParams.set('utm_source', 'discovermesilla');
  u.searchParams.set('utm_medium', 'referral');
  u.searchParams.set('utm_campaign', 'guide');
  if (content) u.searchParams.set('utm_content', content);
  return u.toString();
}
export const subscribeLink = (content) => utm(SITE.subscribeUrl, content);

// Outgoing links to a business's own website and socials, tagged so they can see what we send them.
export function out(url, content) {
  if (!/^https?:\/\//i.test(url || '')) return url;
  try {
    const u = new URL(url);
    if (u.searchParams.has('utm_source')) return url;
    u.searchParams.set('utm_source', 'discovermesilla');
    u.searchParams.set('utm_medium', 'referral');
    u.searchParams.set('utm_campaign', 'listing');
    if (content) u.searchParams.set('utm_content', content);
    return u.toString();
  } catch {
    return url;
  }
}

// Charlie's own photos, used when a listing has no approved photo in Notion yet.
const LOCAL_PHOTOS = {
  'mesilla-plaza': { src: '/img/plaza-gazebo-basilica.jpg', alt: 'The gazebo on Mesilla Plaza, marked M 54, with the twin towers of the Basilica of San Albino behind' },
  'billy-the-kid-marker': { src: '/img/courthouse-billy-the-kid.jpg', alt: 'The old courthouse on Mesilla Plaza, now the Billy the Kid Gift Shop, with the Billy the Kid sign by the door' },
};

// Places with a Las Cruces Live page get a "Live music here" link, matched by name, or by Slug when
// the names differ (e.g. "NM Vintage Wine, Beers, Spirits & Cigars" keeps Slug nm-vintage-wines).
const musicByKey = new Map(musicRaw.venues.map((v) => [v.key || normalName(v.name), v]));

export const places = placesRaw.map((p) => {
  const local = !p.photo && LOCAL_PHOTOS[p.slug];
  return {
    ...p,
    photo: p.photo || local?.src || '',
    photoAlt: p.photoAlt || local?.alt || (p.photo ? `${p.name} in Mesilla` : ''),
    music: (musicByKey.get(normalName(p.name)) || musicByKey.get(p.slug))?.url || '',
  };
});

// srcset of the WebP copies the build made of a listing photo (see keepPhoto in scripts/sync.mjs).
// Empty when there are none (local photos, or a failed WebP), so the page just uses the JPEG.
export const photoSrcset = (place) => (place.photoWebp || [])
  .map((w) => `${place.photo.replace(/\.jpg$/, `-${w}.webp`)} ${w}w`).join(', ') || undefined;

// Sections of the site. `categories` = Notion Category values shown there.
export const SECTIONS = [
  {
    key: 'shop', path: '/shop/', label: 'Shop', title: 'Shops & gifts', categories: ['Shop'],
    h1: 'Shopping in Old Mesilla',
    intro: "The plaza's shops have been selling to travelers since the stagecoach days. Skip the souvenir aisle you've seen everywhere: this is where the jewelry, pottery and New Mexico books are.",
    meta: 'Where to shop in Old Mesilla, NM: gift shops, jewelry, boutiques and Southwest goods on and around Mesilla Plaza.',
    addLink: 'Own a shop here? List it free', addHeading: 'Run a shop in Mesilla?',
    addText: "If you sell something worth the walk, I want it on this page. Listings are free, and I usually get them up within a few days.",
  },
  {
    key: 'eat', path: '/eat/', label: 'Eat & drink', title: 'Restaurants & patios', categories: ['Restaurant', 'Wine & Drinks'],
    h1: 'Where to eat in Mesilla',
    intro: "Green chile, a patio and a margarita: that's the Mesilla afternoon. Here's where to sit down, on the plaza and a few blocks out.",
    meta: 'Restaurants in Mesilla, NM: New Mexican food, plaza patios and local favorites near Old Mesilla Plaza.',
    addLink: 'Own a restaurant or bar here? List it free', addHeading: 'Own a restaurant, bar or patio in Mesilla?',
    addText: "Get it in front of the people deciding where to eat tonight. Listings are free, and I usually get them up within a few days.",
  },
  {
    key: 'stay', path: '/stay/', label: 'Stay', title: 'Places to stay', categories: ['Lodging', 'RV Park'],
    h1: 'Where to stay near Old Mesilla',
    intro: 'Sleep on the plaza or a two-minute drive away. These are the inns, hotels and RV parks closest to Old Mesilla, plus a few in Las Cruces.',
    meta: 'Hotels, inns and RV parks near Old Mesilla, NM: boutique inns in Mesilla, hotels on Avenida de Mesilla and RV parks minutes from the plaza.',
    addLink: 'Host an Airbnb or inn here? List it free', addHeading: 'Host an Airbnb, casita or inn near the plaza?',
    addText: "Vacation rentals, B&Bs, hotels and RV parks are all welcome, and you don't have to share your exact address. Send one form per rental. Listings are free.",
  },
  {
    key: 'see', path: '/see/', label: 'See', title: 'Landmarks & walking tours', categories: ['Landmark', 'Museum', 'Tour & Experience'],
    h1: 'Things to see in Old Mesilla',
    intro: 'The plaza itself is the main attraction. Start here, then take a walking tour to hear the stories the plaques leave out.',
    meta: 'Things to see in Old Mesilla, NM: Mesilla Plaza, the Billy the Kid marker and walking tours of the historic district.',
    addLink: 'Run a tour or museum? List it free', addHeading: 'Run a tour, museum or experience in Mesilla?',
    addText: "Walking tours, ghost tours, museums and classes: if it shows people the real Mesilla, it belongs here. Listings are free.",
  },
];

export const sectionFor = (category) => SECTIONS.find((s) => s.categories.includes(category)) || SECTIONS[0];
export const inSection = (key) => {
  const s = SECTIONS.find((x) => x.key === key);
  // Featured (paid) listings first, then the plaza, then by name
  const areaRank = { 'Mesilla Plaza': 0, 'Old Mesilla': 1, 'Avenida de Mesilla': 2, 'Las Cruces': 3 };
  return places
    .filter((p) => s.categories.includes(p.category))
    .sort((a, b) => (b.featured - a.featured) || ((areaRank[a.area] ?? 9) - (areaRank[b.area] ?? 9)) || a.name.localeCompare(b.name));
};

export const galleries = galleriesRaw;

// Mesilla venues on Las Cruces Live shown on the homepage, in this order. Hand-edited.
const MESILLA_MUSIC = ['madelyns-mesilla', 'nm-vintage-wines-beers-spirits-cigars', 'la-posta-de-mesilla', 'palacio-bar', 'the-bean-at-josefinas', 'hacienda-de-mesilla'];
// Each spot links to its own Discover Mesilla page when it has one (the music schedule is linked
// from there); spots without a listing here link straight to Las Cruces Live.
export const musicVenues = MESILLA_MUSIC.map((key) => musicRaw.venues.find((v) => v.key === key))
  .filter(Boolean)
  .map((v) => {
    const place = places.find((p) => p.music === v.url);
    return { name: place?.name || v.name, href: place ? place.path : utm(v.url, 'home-music'), local: Boolean(place) };
  });

// Sponsor of the whole site (top bar and footer).
export const SPONSOR = {
  name: 'Live Love Las Cruces',
  url: SITE.publisherUrl,
  logoOnDark: '/lllc-logo-on-dark.png',
  logoOnLight: '/lllc-logo-on-light.png',
};

export { CATEGORIES };

// "+1 575-524-1823" -> "(575) 524-1823"; tel: link keeps the digits
export function prettyPhone(phone = '') {
  const d = phone.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
  return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : phone;
}
export const telLink = (phone = '') => `tel:+1${phone.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '')}`;
export const mapsLink = (place) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${place.name}, ${place.address || 'Mesilla, NM'}`)}`;

// "2410 Calle De San Albino, Mesilla, NM 88046" -> schema.org PostalAddress
export function postalAddress(address = '') {
  const m = address.match(/^(.+?),\s*([^,]+),\s*(?:NM|New Mexico),?\s*(\d{5})?/i);
  if (!m) return address ? { '@type': 'PostalAddress', streetAddress: address, addressRegion: 'NM', addressCountry: 'US' } : undefined;
  return { '@type': 'PostalAddress', streetAddress: m[1], addressLocality: m[2], addressRegion: 'NM', ...(m[3] ? { postalCode: m[3] } : {}), addressCountry: 'US' };
}

export const SCHEMA_TYPE = {
  Shop: 'Store',
  Restaurant: 'Restaurant',
  'Wine & Drinks': 'BarOrPub',
  Lodging: 'LodgingBusiness',
  'RV Park': 'RVPark',
  Landmark: 'TouristAttraction',
  Museum: 'Museum',
  'Tour & Experience': 'TouristAttraction',
};
