// Charlie's admin pages on discovermesilla.com/admin/ (built Dec 2, 2026):
//
//   /admin/             Review queue: new "Add my business" sign-ups and "Claim or update" requests
//                       from the Tally form, read straight from Notion Places. Approve & publish,
//                       Save, Hide, or (claims) copy the owner's changes onto their listing.
//   /admin/edit/?id=…   Edit any listing (the admin bar on listing pages links here).
//   /admin/api/…        What the buttons call. POST only, JSON only, from this site's own pages.
//
// Every request must carry Cloudflare Access's signed login token for the "Discover Mesilla admin
// (Charlie only)" app (ACCESS_TEAM / ACCESS_AUD in wrangler.jsonc). Saving writes to Notion with the
// NOTION_TOKEN Worker secret; publishing calls the DEPLOY_HOOK Worker secret (a Cloudflare deploy
// hook), so the live site rebuilds in about 2 minutes. See README "Review queue and admin bar".

import {
  FIELDS, CLAIM_FIELDS, allPlaces, getPlace, isWaiting, isClaim, claimTarget, approveProps, claimProps,
  toProps, setProps, pathOf, cleanId,
} from './places.js';
import { slugify } from '../../scripts/lib/shape.mjs';

const SITE = 'https://discovermesilla.com';

export async function admin(request, env, url) {
  const who = await accessUser(request, env);
  if (!who) return text('Not allowed. Sign in at https://discovermesilla.com/admin/ with Charlie\'s login.', 403);
  if (!env.NOTION_TOKEN) return text('The admin pages need the NOTION_TOKEN secret on the discover-mesilla Worker (README "Keys and tokens").', 500);

  const path = url.pathname;
  try {
    if (request.method === 'GET') {
      if (path === '/admin') return Response.redirect(`${url.origin}/admin/`, 301);
      if (path === '/admin/') return html(await queuePage(env, url));
      if (path === '/admin/edit/') return html(await editPage(env, url));
      if (path === '/admin/api/count') {
        const places = await allPlaces(env);
        return json({ waiting: places.filter(isWaiting).length });
      }
      return text('Not found', 404);
    }
    if (request.method !== 'POST') return text('Not allowed', 405);
    // Changes only from this site's own admin pages: same origin, JSON body.
    if (request.headers.get('origin') !== url.origin || !(request.headers.get('content-type') || '').includes('application/json')) {
      return json({ error: 'Not allowed' }, 403);
    }
    const body = await request.json();
    const act = path.replace(/^\/admin\/api\//, '');
    console.log(JSON.stringify({ admin: act, id: body.id || null, by: who }));
    if (act === 'publish') return json(await publish(env));
    if (act === 'approve') return json(await approve(env, body));
    if (act === 'save') return json(await save(env, body));
    if (act === 'hide') return json(await hide(env, body));
    if (act === 'claim') return json(await applyClaim(env, body));
    return json({ error: 'Unknown action' }, 404);
  } catch (err) {
    console.log('admin error', path, err.message);
    if (request.method === 'GET') return html(shell('Something went wrong', `<p class="msg msg--bad">${esc(err.message)}</p><p><a href="/admin/">Back to the review queue</a></p>`), 500);
    return json({ error: err.message }, 400);
  }
}

// ---------- Actions ----------

async function publish(env) {
  if (!env.DEPLOY_HOOK) return { ok: true, published: false, note: 'Saved in Notion, but automatic publishing isn\'t set up yet (DEPLOY_HOOK secret). Rebuild in Cloudflare to put it live.' };
  const res = await fetch(env.DEPLOY_HOOK, { method: 'POST' });
  if (!res.ok) throw new Error(`Saved in Notion, but Cloudflare didn't start the rebuild (HTTP ${res.status}). Try Publish now again, or Retry build in Cloudflare.`);
  return { ok: true, published: true, note: 'Publishing now. It\'s live in about 2 minutes.' };
}

async function approve(env, { id, values = {} }) {
  const places = await allPlaces(env);
  const place = places.find((p) => p.id === cleanId(id));
  if (!place) throw new Error('That listing isn\'t in Notion Places any more.');
  if (isClaim(place)) throw new Error('This is a claim on an existing listing: use "Copy to their listing" instead.');
  await setProps(env, place.id, approveProps(place, pick(values), places));
  const fresh = await getPlace(env, place.id);
  const done = await publish(env);
  return { ...done, path: pathOf(fresh), note: `Approved. ${done.note}` };
}

async function save(env, { id, values = {}, status }) {
  const place = await getPlace(env, id);
  const props = toProps(pick(values));
  if (status !== undefined) {
    if (!['Approved', 'Hidden', 'In Review', ''].includes(status)) throw new Error('Unknown status.');
    if (status === 'Approved' && !place.Slug) throw new Error('Approve new listings from the review queue, so they get their own web address.');
    props['Site Status'] = { select: status ? { name: status } : null };
  }
  await setProps(env, place.id, props);
  // Only a listing that is (or just stopped being) live changes the site.
  const live = place['Site Status'] === 'Approved' || status === 'Approved';
  if (!live) return { ok: true, note: 'Saved in Notion.' };
  const done = await publish(env);
  return { ...done, note: `Saved. ${done.note}` };
}

async function hide(env, { id }) {
  const place = await getPlace(env, id);
  await setProps(env, place.id, { 'Site Status': { select: { name: 'Hidden' } } });
  if (place['Site Status'] !== 'Approved') return { ok: true, note: 'Hidden. It stays in Notion if you need it later.' };
  const done = await publish(env);
  return { ...done, note: `Hidden. ${done.note}` };
}

async function applyClaim(env, { id, fields = [] }) {
  const places = await allPlaces(env);
  const claim = places.find((p) => p.id === cleanId(id));
  if (!claim || !isClaim(claim)) throw new Error('That claim isn\'t in Notion Places any more.');
  const target = claimTarget(claim, places);
  if (!target) throw new Error(`Couldn't find the live listing "${claim['Claims Listing']}". Copy the changes by hand in Notion.`);
  await setProps(env, target.id, claimProps(claim, fields));
  await setProps(env, claim.id, { 'Site Status': { select: { name: 'Hidden' } } });
  const done = await publish(env);
  return { ...done, note: `Copied onto ${target.Name}, and the request is hidden. ${done.note}` };
}

const pick = (values) => Object.fromEntries(Object.entries(values).filter(([k]) => FIELDS.some((f) => f.key === k)));

// ---------- Pages ----------

async function queuePage(env, url) {
  const places = await allPlaces(env);
  const waiting = places.filter(isWaiting).sort((a, b) => String(a.created).localeCompare(String(b.created)));
  const live = places.filter((p) => p['Site Status'] === 'Approved').sort((a, b) => a.Name.localeCompare(b.Name));
  const cards = waiting.map((p) => (isClaim(p) ? claimCard(p, claimTarget(p, places)) : newCard(p, places))).join('');
  const publishBox = url.searchParams.get('act') === 'publish'
    ? `<section class="box box--hi" id="publish-box"><p>Rebuild the live site now, so recent Notion edits show? It takes about 2 minutes.</p><button class="btn" data-publish>Publish now</button><p class="msg" role="status"></p></section>`
    : '';
  const body = `
    <header class="top">
      <h1>Review queue</h1>
      <p>${waiting.length ? `${waiting.length} waiting for you.` : 'Nothing waiting. Nice.'} New sign-ups and claims from the <a href="${SITE}/add-your-business/">Add your business</a> form land here.</p>
      <div class="row"><button class="btn btn--line" data-publish>Publish now</button>
      <form class="find" action="/admin/edit/"><label for="find">Edit a live listing</label>
        <input id="find" list="live" placeholder="Start typing a name" autocomplete="off" data-find>
        <datalist id="live">${live.map((p) => `<option value="${esc(p.Name)}" data-id="${p.id}"></option>`).join('')}</datalist>
        <input type="hidden" name="id"><button class="btn btn--line">Edit</button></form></div>
      <p class="msg" role="status" data-top-msg></p>
    </header>
    ${publishBox}
    ${cards || ''}`;
  return shell('Review queue', body);
}

function newCard(p, places) {
  const same = places.filter((o) => o.id !== p.id && o.Name && slugify(o.Name) === slugify(p.Name));
  const photo = (p.Photo || [])[0];
  const maps = p.Address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${p.Address}, Mesilla, NM`)}` : '';
  const warn = [];
  if (same.length) warn.push(`Same name as ${same.map((o) => `<a href="${esc(o.url)}" target="_blank" rel="noopener">${esc(o.Name)}</a> (${esc(o['Site Status'] || 'no status')}${o.Address ? `, ${esc(o.Address)}` : ''})`).join(', ')}. If they're different places, approving gives this one its own web address. If it's the same place, Hide this one.`);
  if (p.Latitude === '' || p.Longitude === '') warn.push('No map pin yet: add Latitude and Longitude or it stays off the map. In Google Maps, right-click the spot and click the numbers to copy them.');
  if (photo && !p['Photo Permission']) warn.push('They didn\'t confirm they own the photo, so it won\'t be published.');
  return `
  <article class="card" data-id="${p.id}">
    <p class="tag">${esc(p.Request || 'Added in Notion')} · ${esc(fmtDate(p.created))}</p>
    <h2>${esc(p.Name || '(no name)')}</h2>
    <p class="who">${owner(p)}</p>
    ${p['Owner Note'] ? `<p class="note"><b>Their note (never shown on the site):</b> ${esc(p['Owner Note'])}</p>` : ''}
    ${warn.map((w) => `<p class="warn">${w}</p>`).join('')}
    <div class="split">
      ${photo ? `<figure><img src="${esc(photo)}" alt="Photo they sent" loading="lazy"><figcaption>${p['Photo Permission'] ? 'They own this photo and said we can use it.' : 'Photo permission not given.'}</figcaption></figure>` : '<p class="muted">No photo sent.</p>'}
      <form data-form>${fields(p)}${maps ? `<p class="hint"><a href="${maps}" target="_blank" rel="noopener">Find the address in Google Maps</a> to copy the pin.</p>` : ''}</form>
    </div>
    <div class="row">
      <button class="btn" data-act="approve">Approve &amp; publish</button>
      <button class="btn btn--line" data-act="save">Save without approving</button>
      <button class="btn btn--line btn--bad" data-act="hide">Hide</button>
      <a class="btn btn--line" href="${esc(p.url)}" target="_blank" rel="noopener">Open in Notion</a>
    </div>
    <p class="msg" role="status"></p>
  </article>`;
}

function claimCard(p, target) {
  const head = `
    <p class="tag">Claim or update · ${esc(fmtDate(p.created))}</p>
    <h2>${esc(target ? target.Name : p.Name || '(no name)')}</h2>
    <p class="who">${owner(p)}</p>
    ${p['Owner Note'] ? `<p class="note"><b>Their note:</b> ${esc(p['Owner Note'])}</p>` : ''}`;
  if (!target) {
    return `<article class="card" data-id="${p.id}">${head}
      <p class="warn">Couldn't find the live listing "${esc(p['Claims Listing'] || '')}". Copy the changes by hand in Notion, then Hide this request.</p>
      <div class="row"><button class="btn btn--line btn--bad" data-act="hide">Hide request</button><a class="btn btn--line" href="${esc(p.url)}" target="_blank" rel="noopener">Open in Notion</a></div>
      <p class="msg" role="status"></p></article>`;
  }
  const rows = CLAIM_FIELDS.filter((k) => p[k] !== '' && p[k] != null).map((k) => {
    const changed = String(p[k]).trim() !== String(target[k] ?? '').trim();
    return `<tr class="${changed ? 'changed' : ''}"><td><label><input type="checkbox" name="${esc(k)}" ${changed ? 'checked' : ''}> ${esc(k)}</label></td>
      <td>${esc(target[k] ?? '') || '<span class="muted">(empty)</span>'}</td><td>${esc(p[k])}</td></tr>`;
  }).join('');
  const photo = (p.Photo || [])[0];
  return `
  <article class="card" data-id="${p.id}">${head}
    <p><a href="${SITE}${pathOf(target)}" target="_blank" rel="noopener">See their page now</a></p>
    <form data-claim><table><thead><tr><th>Use</th><th>On the page now</th><th>Their change</th></tr></thead><tbody>${rows || '<tr><td colspan="3">They didn\'t send any changes, only their contact details.</td></tr>'}</tbody></table></form>
    ${photo ? `<p class="warn">They sent a new photo${p['Photo Permission'] ? ' and own it' : ' (permission not given)'}: <a href="${esc(photo)}" target="_blank" rel="noopener">see it</a>. Photos are copied by hand in Notion.</p>` : ''}
    <p class="hint">"Copy to their listing" copies the ticked lines plus their name and email onto the listing, hides this request and publishes.</p>
    <div class="row">
      <button class="btn" data-act="claim">Copy to their listing &amp; publish</button>
      <button class="btn btn--line btn--bad" data-act="hide">Hide request</button>
      <a class="btn btn--line" href="${esc(p.url)}" target="_blank" rel="noopener">Open in Notion</a>
    </div>
    <p class="msg" role="status"></p>
  </article>`;
}

async function editPage(env, url) {
  const p = await getPlace(env, url.searchParams.get('id'));
  const hiding = url.searchParams.get('act') === 'hide';
  const status = p['Site Status'];
  const body = `
    <p><a href="/admin/">Review queue</a>${status === 'Approved' ? ` · <a href="${SITE}${pathOf(p)}">See the page</a>` : ''} · <a href="${esc(p.url)}" target="_blank" rel="noopener">Open in Notion</a></p>
    <article class="card" data-id="${p.id}">
      <h1>${esc(p.Name)}</h1>
      ${hiding ? '<p class="warn">Hide this listing? Set Show on site to Hidden and press Save. It stays in Notion, and you can bring it back the same way.</p>' : ''}
      <form data-form>
        <label>Show on site <select name="_status">${['Approved', 'Hidden', 'In Review', ''].map((s) => `<option value="${s}" ${(hiding ? 'Hidden' : status) === s ? 'selected' : ''}>${s || '(not decided)'}</option>`).join('')}</select></label>
        ${fields(p)}
      </form>
      <p class="hint">The web address (${esc(pathOf(p))}) never changes from here. Photos are changed in Notion.</p>
      <div class="row"><button class="btn" data-act="save" ${hiding ? 'autofocus' : ''}>Save${status === 'Approved' || hiding ? ' &amp; publish' : ''}</button></div>
      <p class="msg" role="status"></p>
    </article>`;
  return shell(`Edit ${p.Name}`, body);
}

function fields(p) {
  return FIELDS.map((f) => {
    const v = p[f.key] ?? '';
    const id = `${p.id}-${slugify(f.key)}`;
    let input;
    if (f.type === 'select') input = `<select id="${id}" name="${esc(f.key)}"><option value="">(none)</option>${f.options.map((o) => `<option ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
    else if (f.long) input = `<textarea id="${id}" name="${esc(f.key)}" rows="${f.key === 'Description' ? 6 : 3}">${esc(v)}</textarea>`;
    else input = `<input id="${id}" name="${esc(f.key)}" value="${esc(v)}" ${f.type === 'number' ? 'inputmode="decimal"' : ''}>`;
    return `<p class="field"><label for="${id}">${esc(f.label)}</label>${input}</p>`;
  }).join('');
}

const owner = (p) => [esc(p['Owner Name']), esc(p['Owner Role']), p['Owner Email'] && `<a href="mailto:${esc(p['Owner Email'])}">${esc(p['Owner Email'])}</a>`]
  .filter(Boolean).join(' · ') || '<span class="muted">No contact details</span>';
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('en-US', { timeZone: 'America/Denver', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '');

function shell(title, body) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>${esc(title)} | Discover Mesilla admin</title><link rel="icon" href="/favicon.svg" type="image/svg+xml">
<style>
:root{--plaster:#f6f0e6;--adobe:#eadfcd;--line:#c9b89f;--ink:#2a1e17;--soft:#4a3b30;--muted:#5e4e42;--blue:#1f4e8c;--chile:#a8361e;--ok:#2f6b3a}
*{box-sizing:border-box}body{margin:0;background:var(--plaster);color:var(--ink);font:16px/1.5 system-ui,sans-serif;padding:16px}
main{max-width:960px;margin:0 auto}h1,h2{font-family:Georgia,serif;font-weight:400;line-height:1.15;margin:0 0 8px}h1{font-size:2rem}h2{font-size:1.5rem}
a{color:var(--blue)}.top{margin-bottom:24px}.row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:12px}
.btn{font:inherit;font-weight:700;border:2px solid var(--blue);background:var(--blue);color:#fff;border-radius:999px;padding:8px 18px;cursor:pointer;text-decoration:none;display:inline-block;min-height:44px}
.btn--line{background:transparent;color:var(--blue)}.btn--bad{border-color:var(--chile);color:var(--chile)}.btn:disabled{opacity:.5;cursor:wait}
.card,.box{background:#fff;border:1px solid var(--line);border-radius:20px;padding:20px;margin:0 0 20px}.box--hi,.card.hi{outline:3px solid var(--chile)}
.card.done{opacity:.55}.tag{font-size:.8rem;letter-spacing:.12em;text-transform:uppercase;font-weight:700;color:var(--chile);margin:0 0 4px}
.who,.muted,.hint{color:var(--muted)}.hint{font-size:.9rem}.note{background:var(--adobe);border-radius:12px;padding:8px 12px}
.warn{background:#fff3d6;border-left:4px solid #c98a1a;border-radius:8px;padding:8px 12px}
.split{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,2fr);gap:20px;align-items:start}@media(max-width:700px){.split{grid-template-columns:1fr}}
figure{margin:0}figure img{width:100%;border-radius:12px}figcaption{font-size:.85rem;color:var(--muted)}
.field{margin:0 0 10px}.field label,form>label{display:block;font-weight:700;font-size:.9rem}input,select,textarea{font:inherit;width:100%;padding:8px 10px;border:1px solid var(--line);border-radius:8px;background:#fff;color:var(--ink)}
table{width:100%;border-collapse:collapse;font-size:.95rem}th,td{text-align:left;vertical-align:top;padding:8px;border-bottom:1px solid var(--adobe);white-space:pre-line}td:first-child{white-space:nowrap}tr.changed td{background:#f3f8ee}
td input{width:auto}.msg{font-weight:700;min-height:1.5em}.msg--ok{color:var(--ok)}.msg--bad{color:var(--chile)}
.find{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.find label{font-weight:700}.find input{width:16rem}
</style></head><body><main>${body}</main>
<script>
(function(){
  function post(act, data){return fetch('/admin/api/'+act,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)}).then(function(r){return r.json().then(function(j){if(!r.ok||j.error)throw new Error(j.error||('HTTP '+r.status));return j})})}
  function say(el,text,ok){if(!el)return;el.textContent=text;el.className='msg '+(ok?'msg--ok':'msg--bad')}
  function values(form){var v={};if(!form)return v;Array.prototype.forEach.call(form.elements,function(e){if(e.name&&e.name.charAt(0)!=='_'&&e.type!=='checkbox')v[e.name]=e.value});return v}
  document.querySelectorAll('[data-publish]').forEach(function(b){b.addEventListener('click',function(){
    var msg=(b.closest('section')||document).querySelector('.msg');b.disabled=true;
    post('publish',{}).then(function(j){say(msg,j.note,true)}).catch(function(e){say(msg,e.message,false)}).finally(function(){b.disabled=false})})});
  document.querySelectorAll('[data-act]').forEach(function(b){b.addEventListener('click',function(){
    var card=b.closest('[data-id]'),act=b.dataset.act,msg=card.querySelector('.msg'),form=card.querySelector('[data-form]'),data={id:card.dataset.id};
    if(act==='approve'||act==='save')data.values=values(form);
    if(form&&form.elements._status)data.status=form.elements._status.value;
    if(act==='claim')data.fields=Array.prototype.filter.call(card.querySelectorAll('[data-claim] input[type=checkbox]'),function(c){return c.checked}).map(function(c){return c.name});
    if(act==='hide'&&!confirm('Hide this? It stays in Notion.'))return;
    card.querySelectorAll('button').forEach(function(x){x.disabled=true});say(msg,'Saving…',true);
    post(act,data).then(function(j){say(msg,j.note,true);if(act!=='save'){card.classList.add('done')}else{card.querySelectorAll('button').forEach(function(x){x.disabled=false})}})
      .catch(function(e){say(msg,e.message,false);card.querySelectorAll('button').forEach(function(x){x.disabled=false})})})});
  var find=document.querySelector('[data-find]');
  if(find)find.form.addEventListener('submit',function(e){var o=Array.prototype.find.call(document.querySelectorAll('#live option'),function(o){return o.value.toLowerCase()===find.value.trim().toLowerCase()});
    if(!o){e.preventDefault();say(document.querySelector('[data-top-msg]'),'Pick a listing from the list.',false);return}find.form.elements.id.value=o.dataset.id});
})();
</script></body></html>`;
}

// ---------- Helpers ----------

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const NO_STORE = { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' };
const html = (s, status = 200) => new Response(s, { status, headers: { 'content-type': 'text/html; charset=utf-8', ...NO_STORE } });
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', ...NO_STORE } });
const text = (s, status) => new Response(s, { status, headers: { 'content-type': 'text/plain; charset=utf-8', ...NO_STORE } });

// ---------- Cloudflare Access login check ----------
// Same check as the Events Calendar's review pages (accessUser in lc-events-calendar/intake.js):
// Access puts a signed token on every request it lets through. We check its signature against
// Access's public keys, its audience (this app's AUD tag), issuer and expiry. Anything missing or
// wrong returns '' and the page answers "Not allowed".
let accessKeys = { at: 0, keys: [] };
const b64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
async function accessCerts(env, fresh) {
  if (!fresh && accessKeys.keys.length && Date.now() - accessKeys.at < 3600e3) return accessKeys.keys;
  const res = await fetch(`https://${env.ACCESS_TEAM}/cdn-cgi/access/certs`);
  if (!res.ok) return accessKeys.keys;
  accessKeys = { at: Date.now(), keys: (await res.json()).keys || [] };
  return accessKeys.keys;
}
export async function accessUser(request, env) {
  if (!env.ACCESS_TEAM || !env.ACCESS_AUD) return '';
  const token = request.headers.get('cf-access-jwt-assertion') || '';
  const parts = token.split('.');
  if (parts.length !== 3) return '';
  try {
    const decode = (s) => JSON.parse(new TextDecoder().decode(b64u(s)));
    const head = decode(parts[0]);
    const claims = decode(parts[1]);
    if (head.alg !== 'RS256') return '';
    let jwk = (await accessCerts(env)).find((k) => k.kid === head.kid);
    if (!jwk) jwk = (await accessCerts(env, true)).find((k) => k.kid === head.kid);
    if (!jwk) return '';
    const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64u(parts[2]), new TextEncoder().encode(parts[0] + '.' + parts[1]));
    if (!ok) return '';
    const now = Date.now() / 1000;
    const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (!aud.includes(env.ACCESS_AUD)) return '';
    if (claims.iss !== `https://${env.ACCESS_TEAM}`) return '';
    if (!(claims.exp > now) || (claims.nbf && claims.nbf > now + 60)) return '';
    return String(claims.email || '').toLowerCase();
  } catch (err) {
    console.log('Access token not valid', err.message);
    return '';
  }
}
