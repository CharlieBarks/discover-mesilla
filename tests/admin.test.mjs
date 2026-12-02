// Run with: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { uniqueSlug, claimTarget, approveProps, claimProps, toProps, isWaiting, pathOf } from '../workers/site/places.js';

const live = [
  { id: 'a'.repeat(32), Name: 'La Posta de Mesilla', Category: 'Restaurant', 'Site Status': 'Approved', Slug: '', 'Old Path': '/restaurants/la-posta-de-mesilla/' },
  { id: 'b'.repeat(32), Name: 'Mesilla Casita', Category: 'Lodging', 'Site Status': 'Approved', Slug: 'mesilla-casita' },
];
const casita = (id, addr) => ({ id: id.repeat(32), Name: 'Mesilla Casita', Category: 'Lodging', Address: addr, Request: 'Add my business', 'Site Status': '', Slug: '', Description: 'Cute.', 'Photo Permission': true, Photo: ['https://x/y.jpg'], 'Photo Rights': '' });

test('same name gets its own address, using the street number first', () => {
  assert.equal(uniqueSlug(casita('c', '2558 Calle De San Albino'), live), 'mesilla-casita-2558');
  assert.equal(uniqueSlug(casita('c', 'near the plaza'), live), 'mesilla-casita-2');
  assert.equal(uniqueSlug({ ...casita('c', ''), Name: 'Brand New Shop', Category: 'Shop' }, live), 'brand-new-shop');
});

test('the second of two same-name sign-ups does not take the first one\'s address', () => {
  const first = { ...casita('c', '2558 Calle De San Albino'), 'Site Status': 'Approved', Slug: 'mesilla-casita-2558' };
  assert.equal(uniqueSlug(casita('d', '2550 Calle De San Albino'), [...live, first]), 'mesilla-casita-2550');
});

test('approve sets status, slug, owner photo and description status', () => {
  const p = casita('c', '2558 Calle De San Albino');
  const props = approveProps(p, { Area: 'Old Mesilla', Latitude: '32.27', 'Photo Rights': '' }, [...live, p]);
  assert.equal(props['Site Status'].select.name, 'Approved');
  assert.equal(props.Slug.rich_text[0].text.content, 'mesilla-casita-2558');
  assert.equal(props['Photo Rights'].select.name, 'Owner provided');
  assert.equal(props['Description Status'].select.name, 'Owner provided');
  assert.equal(props.Latitude.number, 32.27);
  assert.throws(() => approveProps({ ...p, Category: '' }, { Category: '' }, live), /category/);
});

test('form values become Notion properties, and bad ones are refused', () => {
  const props = toProps({ Website: 'example.com', Phone: '', Category: 'Shop', Description: 'x'.repeat(4500) });
  assert.equal(props.Website.url, 'https://example.com');
  assert.equal(props.Phone.phone_number, null);
  assert.equal(props.Description.rich_text.length, 3);
  assert.throws(() => toProps({ Category: 'Casino' }));
  assert.throws(() => toProps({ Latitude: 'north' }));
});

test('a claim finds its live listing by slug or old address, and copies only ticked fields', () => {
  const claim = { id: 'e'.repeat(32), Request: 'Claim or update my listing', 'Claims Listing': 'la-posta-de-mesilla', Hours: 'Daily 11-9', Phone: '575-555-0100', 'Owner Name': 'Jo', 'Owner Email': 'jo@example.com' };
  assert.equal(claimTarget(claim, live).Name, 'La Posta de Mesilla');
  assert.equal(claimTarget({ ...claim, 'Claims Listing': 'nope' }, live), null);
  const props = claimProps(claim, ['Hours']);
  assert.ok(props.Hours && !props.Phone);
  assert.equal(props['Owner Email'].email, 'jo@example.com');
});

test('waiting = no status, Submitted or In Review', () => {
  assert.ok(isWaiting({ 'Site Status': '' }) && isWaiting({ 'Site Status': 'Submitted' }));
  assert.ok(!isWaiting({ 'Site Status': 'Approved' }) && !isWaiting({ 'Site Status': 'Hidden' }));
  assert.equal(pathOf(live[0]), '/restaurants/la-posta-de-mesilla/');
});
