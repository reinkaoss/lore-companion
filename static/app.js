/* Lore Companion: the map, the cards, the command bar, and everything that plays on the map.
   Data lives in world.js (places, people, events, journeys) and atlas.js (ages, creatures, who lives where). */
(() => {
'use strict';
// The base map is LotrProject's map of Middle-earth, loaded live from their site (3000 x 3000 units, five zoom levels).
// To use another map, change TILES and re-enter the positions in world.js.
if (!window.L) {
  const p = document.createElement('p'); p.style.cssText = 'position:fixed;inset:40% 10% auto;z-index:2000;text-align:center;font:18px/1.5 Georgia,serif;color:#e8dcc0';
  p.textContent = 'The map library (Leaflet) could not be loaded from unpkg.com. Check the internet connection and reload the page.';
  document.body.append(p); return;
}
// On an https site (Netlify) the tiles come through the site's own /tiles/ proxy, since LotrProject has no https.
const TILES = location.protocol === 'https:' ? '/tiles' : 'http://lotrproject.com/map/meincludes/tiles';
const THREE_JS = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js';
const W = window.WORLD, ART = window.ART || {}, A = window.ATLAS, LORE = window.LORE, SP = window.SPRITES;
const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
// Phones and tablets held upright stack the card above the map, and zoom out a little to fit the narrow screen.
// A phone held sideways puts the card on the right, like a desktop.
const sideways = () => innerHeight < 520 && innerWidth > innerHeight;
const small = () => innerWidth < 900 && !sideways();
const stacked = small;
const fold = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’‘`´ʼ′]/g, "'").replace(/&/g, ' and ').replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();
const rgba = (hex, a) => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})`;
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// ---------- map ----------
// Map units: lng = x, lat = -y. Tiles are counted from the bottom-left corner, so pixel y runs from -3000 (top) to 0.
const crs = L.extend({}, L.CRS.Simple, { transformation: new L.Transformation(1 / 16, 0, -1 / 16, -187.5) });
const ll = (at) => L.latLng(-at[1], at[0]);
const map = L.map('map', { crs, zoomSnap: 0.25, zoomDelta: 0.5, wheelPxPerZoomLevel: 100, minZoom: 1.25, maxZoom: 5.5, zoomControl: false,
  maxBounds: [[-3450, -450], [50, 3450]], maxBoundsViscosity: 0.7 });
L.control.zoom({ position: 'bottomright' }).addTo(map);
map.attributionControl.setPrefix(false);
const TOP = 394;
const Tiles = L.TileLayer.extend({ getTileUrl(c) { return `${TILES}/${c.z}/${c.x}/${-c.y - 1}.jpg`; } });
new Tiles('', { minZoom: 0, maxNativeZoom: 4, maxZoom: 6, bounds: [[-3000, 0], [-TOP, 3000]], keepBuffer: 4, referrerPolicy: 'no-referrer',
  attribution: 'Map © <a href="http://lotrproject.com/map/" target="_blank" rel="noopener">LotrProject</a> · Art via <a href="https://commons.wikimedia.org" target="_blank" rel="noopener">Wikimedia Commons</a>' }).addTo(map);
// The artwork fills x 0-3000 and y TOP-3000; beyond that the tiles are blank white.
// Lay a parchment sheet under the tiles, cover everything outside it with the desk colour, and frame it.
map.createPane('under').style.zIndex = 150;
map.createPane('mask').style.zIndex = 250;
const SHEET = [[-3000, 0], [-3000, 3000], [-TOP, 3000], [-TOP, 0]];
L.polygon(SHEET, { pane: 'under', renderer: L.svg({ pane: 'under', padding: 1.5 }), stroke: false, fillColor: '#efe6c9', fillOpacity: 1, interactive: false }).addTo(map);
L.polygon([[[-12000, -9000], [-12000, 12000], [9000, 12000], [9000, -9000]], SHEET], { pane: 'mask', renderer: L.svg({ pane: 'mask', padding: 1.5 }), stroke: false, fillColor: '#1b140d', fillOpacity: 1, interactive: false }).addTo(map);
L.polygon(SHEET, { pane: 'mask', fill: false, color: '#8a6d34', weight: 2, interactive: false }).addTo(map);
const HOME = [[-3000, 0], [-TOP, 3000]];
const between = () => map.getContainer().classList.toggle('between', map.getZoom() % 1 !== 0);
map.on('zoomend', between);
map.fitBounds(HOME);
// A phone held upright would show the whole sheet as a thin strip: fill the screen with it instead.
if (innerHeight > innerWidth && innerWidth < 900) map.setView(L.latLngBounds(HOME).getCenter(), map.getBoundsZoom(HOME, true), { animate: false });
between();

const byId = Object.fromEntries(W.places.map((p) => [p.id, p]));
const spot = (at) => (typeof at === 'string' ? byId[at].at : at);
const KIND = { region: 'Region', mountains: 'Mountains', forest: 'Forest', river: 'River', marsh: 'Marsh', site: 'Landmark', town: 'Settlement', fortress: 'Stronghold', mountain: 'Mountain', ruin: 'Ruin' };
const ZOOM = { region: 2.8, mountains: 2.8, river: 2.8, forest: 3.6, marsh: 4, site: 4.3, town: 4.4, fortress: 4.4, mountain: 4.3, ruin: 4.3 };
const zoomFor = (p) => (p.zoom || ZOOM[p.kind] || 4) - (small() ? 0.6 : 0);
const wideSpot = (p) => ['region', 'mountains', 'river'].includes(p.kind);

// Keep the subject clear of the panels: aim the map centre so the point lands in the free part of the screen.
// `carded`: leave room for the card even if it is not open yet (a journey opens its first card a moment after it is framed)
function insets(carded) {
  const wide = !stacked(), card = $('card'), side = $('side'), open = !card.hidden;
  return { l: wide && !side.hidden ? side.offsetWidth + 14 : 0, r: wide && (open || carded) ? (card.offsetWidth || 390) + 14 : 0,
    t: wide ? 60 : (open ? card.offsetHeight + 76 : carded ? Math.min(innerHeight * 0.3, 200) + 76 : 72), b: $('dock').offsetHeight + 16 };
}
function centreFor(latlng, zoom) {
  const i = insets();
  return map.unproject(map.project(latlng, zoom).add([(i.r - i.l) / 2, (i.b - i.t) / 2]), zoom);
}
function fly(latlng, zoom) {
  if (calm) map.setView(centreFor(latlng, zoom), zoom, { animate: false });
  else map.flyTo(centreFor(latlng, zoom), zoom, { duration: 0.9, easeLinearity: 0.3 });
}
function flyAll(points, maxZoom, carded) {
  const i = insets(carded), size = map.getSize();
  // on a small window the panels can leave no room at all; give some back so there is always something to fit into
  for (const [a, b, len] of [['l', 'r', size.x], ['t', 'b', size.y]]) {
    const room = Math.max(0, len - 240);
    if (i[a] + i[b] > room) { const f = room / (i[a] + i[b]); i[a] *= f; i[b] *= f; }
  }
  const o = { paddingTopLeft: [i.l + 50, i.t + 50], paddingBottomRight: [i.r + 50, i.b + 50], maxZoom: maxZoom || 4.2 };
  if (calm) map.fitBounds(L.latLngBounds(points), Object.assign(o, { animate: false }));
  else map.flyToBounds(L.latLngBounds(points), Object.assign(o, { duration: 0.9 }));
}

// Small gold dots for everything that is a single spot; the map itself already carries the labels.
const dots = L.canvas({ padding: 0.3 });
for (const p of W.places) {
  if (wideSpot(p)) continue;
  L.circleMarker(ll(p.at), { renderer: dots, radius: 4.5, weight: 1.5, color: '#2b1d0e', fillColor: '#d8b260', fillOpacity: 1, bubblingMouseEvents: false })
    .bindTooltip(p.name, { className: 'tip', direction: 'top', offset: [0, -5] }).on('click', () => run({ type: 'place', item: p })).addTo(map);
}
const marks = L.layerGroup().addTo(map);
function pulse(at, big) {
  L.marker(ll(at), { interactive: false, keyboard: false, icon: L.divIcon({ className: '', iconSize: [0, 0], html: `<div class="pulse${big ? ' big' : ''}"><i></i><i></i><i></i></div>` }) }).addTo(marks);
}

// ---------- the stage, and small sprite pictures for the panels ----------
const stage = LORE.Stage(map);
const anims = [];
let tick = 0;
setInterval(() => { tick++; for (let i = anims.length - 1; i >= 0; i--) if (!anims[i](tick, true)) anims.splice(i, 1); }, 240);
// Draw one or more sprites into a canvas, sized to fit, and keep their feet moving.
function sprites(canvas, list, w, h, still) {
  const draw = (f, check) => {
    if (check && !canvas.isConnected) return false;
    const d = Math.min(2, window.devicePixelRatio || 1), cw = canvas.clientWidth || w, ch = canvas.clientHeight || h;
    if (canvas.width !== Math.round(cw * d)) { canvas.width = Math.round(cw * d); canvas.height = Math.round(ch * d); }
    const c = canvas.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, cw, ch);
    for (const s of list) {
      const def = SP.defs[s.id], m = s.mount && SP.defs[s.mount];
      if (!def) continue;
      const hu = m ? Math.max(m.size, (m.box[1] - m.seat[1]) / m.box[1] * m.size + def.size) : def.size, wu = m ? m.size * m.box[0] / m.box[1] : def.size * def.box[0] / def.box[1];
      const px = Math.min((ch - 6) * (s.k || 1) / hu, (cw * (s.span || 1) - 4) / wu);
      SP.draw(c, s.id, cw * (s.x == null ? 0.5 : s.x), ch - 3, px, { frame: still ? 0 : f, mount: s.mount });
    }
    return true;
  };
  canvas._draw = draw; anims.push((f, check) => canvas._draw === draw && draw(f, check)); draw(0, false);
  return canvas;
}
const thumb = (id, mount) => sprites(el('canvas'), [{ id, mount }], 26, 26, true);
const spriteOf = (person) => A.spriteOf[person.id] || (SP.has(person.id) ? person.id : null);

// ---------- ages of the world ----------
const ERA = Object.fromEntries(A.eras.map((e) => [e.id, e]));
const SHORT = { sa: '2ND AGE', kings: 'KINGDOMS', watch: 'THE WATCH', hobbit: 'EREBOR', war: 'WAR OF THE RING', fa: '4TH AGE' };
const GROUPS = [['free', 'FREE', '#d9c27a', 'Free peoples'], ['enemy', 'SHADOW', '#c0503a', 'Servants of the Shadow'], ['wild', 'WILD', '#86a860', 'Wild and ancient things']];
const showing = { free: true, enemy: true, wild: true };
let era = 'war', current = null;   // current: re-opens the card that is showing, after the age changes
let capTimer = 0;
function caption(head, text, ms) {
  const c = $('caption'); clearTimeout(capTimer);
  if (!text) { c.hidden = true; return; }
  c.textContent = ''; if (head) c.append(el('b', 'caps', head)); c.append(text); c.hidden = false;
  if (ms) capTimer = setTimeout(() => { c.hidden = true; }, ms);
}
// Keep the chosen age in view when the age bar is too narrow to show them all.
function showEra() {
  const bar = $('eras'), b = bar.querySelector('[data-era][aria-pressed="true"]');
  if (b && bar.scrollWidth > bar.clientWidth) bar.scrollLeft = Math.max(0, b.offsetLeft - (bar.clientWidth - b.offsetWidth) / 2);
}
function setEra(id, say) {
  if (!ERA[id]) return;
  const changed = id !== era; era = id;
  for (const b of $('eras').querySelectorAll('[data-era]')) b.setAttribute('aria-pressed', b.dataset.era === era);
  showEra();
  layoutLandmarks();
  if (say) caption(`${ERA[era].name} · ${ERA[era].span}`, ERA[era].blurb, 8000);
  if (changed && current && !$('card').hidden) current();
}
for (const e of A.eras) {
  const b = el('button', 'caps', SHORT[e.id]); b.type = 'button'; b.dataset.era = e.id; b.title = `${e.name} (${e.span}): ${e.blurb}`;
  b.setAttribute('aria-pressed', e.id === era); b.onclick = () => setEra(e.id, true); $('eras').append(b);
}
$('eras').append(el('span', 'sep'));
for (const [id, label, color, long] of GROUPS) {
  const b = el('button', 'caps dw', label); b.type = 'button'; b.style.setProperty('--c', color); b.title = `Show where they live: ${long}`;
  b.setAttribute('aria-pressed', 'true');
  b.onclick = () => { showing[id] = !showing[id]; b.setAttribute('aria-pressed', showing[id]); };
  $('eras').append(b);
}

// ---------- who lives where ----------
const CRE = Object.fromEntries(A.creatures.map((c) => [c.id, c]));
A.hotspots.forEach((h, i) => {
  h.p = spot(h.at); h.c = CRE[h.creature];
  h.pts = Array.from({ length: 7 }, (_, j) => { const r = Math.sqrt((j + 0.4) / 7) * 0.74, a = j * 2.4 + i * 1.3; return [Math.cos(a) * r, Math.sin(a) * r * 0.82, Math.cos(a) < 0]; });
});
const MIX = { elves: 1, orcs: 1 };
stage.add((v) => {
  if (B) return;
  const dim = ACTIVE.length ? 0.4 : 1, c = v.ctx;
  A.hotspots.forEach((h, i) => {
    if (!h.eras.includes(era) || !showing[h.c.group]) return;
    const x = v.sx(h.p[0]), y = v.sy(h.p[1]), R = Math.max(15, h.r * v.k);
    if (!v.seen(x, y, R + 40)) return;
    const g = c.createRadialGradient(x, y, R * 0.1, x, y, R);
    g.addColorStop(0, rgba(h.c.color, 0.36 * dim)); g.addColorStop(0.72, rgba(h.c.color, 0.2 * dim)); g.addColorStop(1, rgba(h.c.color, 0));
    c.fillStyle = g; c.beginPath(); c.arc(x, y, R, 0, 6.3); c.fill();
    const def = SP.defs[h.sprite || h.c.sprite], px = v.man * 0.95;
    const n = Math.max(1, Math.min(def && def.size > 1.6 ? 2 : 7, Math.round(R / 16))), alts = !h.sprite && MIX[h.creature] ? h.c.alt : null;
    for (let j = 0; j < n; j++) {
      const p = n === 1 ? [0, 0, false] : h.pts[j];
      v.unit(alts && j % 3 === 2 ? alts[(j + i) % alts.length] : h.sprite || h.c.sprite, x + p[0] * R, y + p[1] * R, px,
        { flip: p[2], frame: Math.floor(v.now * 1.3 + j * 0.7 + i) % 2, mount: h.c.mount && j % 2 === 0 ? h.c.mount : null, alpha: dim });
    }
    if (dim === 1) {
      v.hit(x, y, Math.max(R * 0.85, 22), { type: 'hot', h });
      if (v.zoom >= 3.3) v.label(h.label, x, y + Math.min(R * 0.8, 90) + 12, h.c.color, 9.5);
    }
  });
});
map.on('click', (e) => {
  const hit = stage.pick(e.containerPoint.x, e.containerPoint.y);
  if (!hit) return;
  if (hit.type === 'hot') showCreature(hit.h.c, hit.h);
  else if (hit.type === 'party') setFocus(hit.id);
});
map.on('mousemove', (e) => { map.getContainer().style.cursor = stage.pick(e.containerPoint.x, e.containerPoint.y) ? 'pointer' : ''; });

// ---------- 3D landmarks ----------
// Each model in static/landmarks is rendered once with three.js into a small picture and stood on the map.
const LM = {};
const LM_ORDER = ['barad-dur', 'minas-tirith', 'isengard', 'erebor', 'rivendell', 'hobbiton', 'moria', 'lothlorien', 'helms-deep', 'edoras', 'mount-doom', 'grey-havens',
  'minas-morgul', 'black-gate', 'dol-guldur', 'thranduils-halls', 'gundabad', 'weathertop', 'bree', 'lake-town', 'argonath', 'dale', 'osgiliath', 'cirith-ungol', 'dunharrow'];
function layoutLandmarks() {
  const k = Math.pow(2, map.getZoom()) / 16, shown = [];
  for (const id of LM_ORDER) {
    const m = LM[id];
    if (!m) continue;
    // during a battle only the place being fought over stands, and it stands tall
    const site = B && far(m.p.at, B.origin) < 30;
    const D = Math.max(46, Math.min(290, m.size * (0.62 + k * 0.9))) * (site ? 1.5 : 1), w = m.ar >= 1 ? D : D * m.ar, h = w / m.ar, pt = [m.p.at[0] * k, m.p.at[1] * k];
    const gone = (A.absent[id] || []).includes(era) || (B && !site) || shown.some((o) => far(o.pt, pt) < (o.D + D) * 0.3);
    if (!gone) shown.push({ pt, D });
    if (gone === m.on) { m.on = !gone; if (gone) map.removeLayer(m.marker); else m.marker.addTo(map); }
    const img = !gone && m.marker.getElement() && m.marker.getElement().firstChild;
    if (img) Object.assign(img.style, { width: w + 'px', height: h + 'px', left: -m.ax * w + 'px', top: -m.ay * h + 'px' });
  }
}
map.on('zoom zoomend', layoutLandmarks);
function loadLandmarks() {
  const LMK = window.LANDMARKS;
  if (!LMK || !Object.keys(LMK.models).length) return;
  for (const id of Object.keys(LMK.models)) if (!LM_ORDER.includes(id)) LM_ORDER.push(id);
  const s = document.createElement('script'); s.src = THREE_JS; s.crossOrigin = 'anonymous';
  s.onload = async () => {
    for (const id of LM_ORDER) {
      const p = byId[id];
      if (!p || !LMK.models[id]) continue;
      let c = null;
      try { c = await LMK.render(id, 440); } catch (err) { console.warn('landmark', id, err); }
      if (!c) continue;
      const src = c.toDataURL();
      const marker = L.marker(ll(p.at), { keyboard: false, icon: L.divIcon({ className: 'lm', iconSize: [0, 0], html: `<img alt="" draggable="false" src="${src}">` }) })
        .bindTooltip(p.name, { className: 'tip', direction: 'top', sticky: true, offset: [0, -12] }).on('click', () => run({ type: 'place', item: p }));
      LM[id] = { p, marker, src, on: false, ar: c.width / c.height, ax: c.anchor[0], ay: c.anchor[1], size: LMK.models[id].size };
      layoutLandmarks();
      await new Promise((r) => setTimeout(r, 0));
    }
    if (current && !$('card').hidden && $('fig').hidden) current();
  };
  document.head.append(s);
}

// ---------- card ----------
const broken = new Set();
function artFor(keys) {
  for (const k of [].concat(keys)) {
    const a = k && ART[k];
    if (!a) continue;
    const f = encodeURIComponent(a.file.replace(/ /g, '_')), src = `https://commons.wikimedia.org/wiki/Special:FilePath/${f}?width=${a.w || 760}`;
    if (!broken.has(src)) return { src, page: `https://commons.wikimedia.org/wiki/File:${f}`, credit: `${a.artist} · ${a.license}`, alt: a.what || '' };
  }
  return null;
}
let lastCard = null;
function chip({ label, sprite, mount, run: go, primary }) {
  const b = el('button', 'btn' + (sprite && SP.has(sprite) ? ' pic' : '') + (primary ? ' go' : '')); b.type = 'button';
  if (sprite && SP.has(sprite)) b.append(thumb(sprite, mount));
  b.append(label); b.onclick = go;
  return b;
}
// rows: [[label, value]]   note: { head, text }   groups: [[title, [chips]]]   portrait: [{ id, mount, x, k }]   mini: sprite id
function showCard(card) {
  const { kicker, title, text, art, model, portrait, mini, rows, note, groups, foot, acts, wait } = lastCard = card;
  $('kicker').textContent = kicker || '';
  $('title').textContent = title || '';
  $('text').textContent = text || '';
  $('text').classList.toggle('wait', !!wait);
  $('foot').hidden = !foot; $('foot').textContent = foot || '';
  $('marks').hidden = true; $('marks').textContent = '';
  const more = $('more'); more.textContent = '';
  if (rows && rows.length) { const dl = el('dl'); for (const [k, v] of rows) dl.append(el('dt', null, k), el('dd', null, v)); more.append(dl); }
  if (note) { const n = el('p', 'era'); n.append(el('b', 'caps', note.head), note.text); more.append(n); }
  for (const [head, chips, empty] of groups || []) {
    if (!chips.length && !empty) continue;
    more.append(el('h3', 'caps', head));
    if (!chips.length) { more.append(el('p', 'era', empty)); continue; }
    const row = el('div', 'chips'); for (const c of chips) row.append(chip(c)); more.append(row);
  }
  const a = $('acts'); a.textContent = ''; a.hidden = !(acts && acts.length);
  for (const act of acts || []) a.append(chip({ label: act.label, run: act.run, primary: act.go }));
  // the picture: an illustration if there is one, else the 3D model of the place, else a line-up of sprites
  let pic = artFor(art); const img = $('img'), fig = $('fig');
  const lm = !pic && model && LM[model];
  if (lm) pic = { src: lm.src, page: '', credit: '', alt: '' };
  fig.hidden = !pic; fig.classList.toggle('model', !!lm);
  if (pic && img.dataset.src !== pic.src) {
    img.classList.remove('on'); img.dataset.src = pic.src; img.alt = pic.alt;
    img.onload = () => img.classList.add('on');
    img.onerror = () => {   // show the next best thing straight away: another picture, the 3D model, or the sprites
      broken.add(pic.src);
      const showing = !$('card').hidden && !fig.hidden && img.dataset.src === pic.src;
      fig.hidden = true;
      if (showing && lastCard === card) { const y = $('cardBody').scrollTop; showCard(card); $('cardBody').scrollTop = y; }
    };
    img.src = pic.src;
  }
  if (pic) { $('credit').textContent = pic.credit; $('credit').href = pic.page; $('credit').parentNode.hidden = !pic.credit; }
  const big = $('portrait'), list = (portrait || []).filter((s) => SP.has(s.id));
  big.hidden = !!pic || !list.length;
  if ($('card').hidden) setMin(false);   // a card that opens afresh opens in full
  $('card').hidden = false; document.body.classList.add('carded');
  if (!big.hidden) sprites(big, list, 390, 170);
  const mn = $('mini'); mn.hidden = !(mini && SP.has(mini.id)) || !big.hidden;
  if (!mn.hidden) sprites(mn, [mini], 58, 58);
  $('cardBody').scrollTop = 0;
  $('live').textContent = title || '';
}
function hideCard() { $('card').hidden = true; document.body.classList.remove('carded'); current = null; stopAsking(); }
$('closeCard').onclick = hideCard;
// On a phone the card can shrink to its title, to see the map (a battle, say) behind it.
function setMin(on) {
  $('card').classList.toggle('min', on);
  $('minCard').setAttribute('aria-expanded', !on); $('minCard').setAttribute('aria-label', on ? 'Show the whole card' : 'Shrink the card');
}
$('minCard').onclick = () => setMin(!$('card').classList.contains('min'));
$('title').onclick = () => { if ($('card').classList.contains('min')) setMin(false); };

// ---------- showing things ----------
const cap = (s) => s.replace(/(^|[ -])([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/ (Of|The|In|And) /g, (m) => m.toLowerCase());
const isBattle = (e) => !!LORE.BATTLES[e.id];
const eraOfEvent = (e) => (/S\.A\./.test(e.date) ? 'sa' : /29\d\d/.test(e.date) ? 'hobbit' : 'war');
function journeysAt(p) {
  const out = [];
  for (const j of W.journeys) {
    const beats = j.stops.filter((s) => s.text), k = beats.findIndex((s) => s.at === p.id || s.place === p.id || far(spot(s.at), p.at) < 10);
    if (k >= 0) out.push([j, k]);
  }
  return out;
}
function dwellersAt(p) {
  const reach = wideSpot(p) ? 70 : 20, seen = new Set(), out = [];
  for (const h of A.hotspots) if (h.eras.includes(era) && !seen.has(h.creature) && far(h.p, p.at) <= h.r + reach) { seen.add(h.creature); out.push(h); }
  return out;
}
const eventChip = (e) => ({ label: (isBattle(e) ? '⚔ ' : '') + e.name, run: () => run({ type: 'event', item: e }) });
const creatureChip = (c, h) => ({ label: c.name, sprite: (h && h.sprite) || c.sprite, run: () => showCreature(c, h) });
function reset() { endJourneys(); endBattle(); marks.clearLayers(); stopAsking(); caption(); }

function showPlace(p, stay) {
  if (!stay) reset();
  current = () => showPlace(p, true);
  const f = A.facts[p.id], rows = f ? f.rows.slice() : [];
  if (!f && p.aka.length) rows.push(['Also called', p.aka.map(cap).join(', ')]);
  const when = f && f.eras[era];
  showCard({ kicker: KIND[p.kind] || 'Place', title: p.name, text: p.blurb, art: p.id, model: p.id, rows,
    note: when ? { head: `${ERA[era].name} · ${ERA[era].span}`, text: when } : null,
    groups: [
      [`WHO IS FOUND HERE · ${SHORT[era]}`, dwellersAt(p).map((h) => creatureChip(h.c, h))],
      ['PEOPLE OF THIS PLACE', W.people.filter((x) => x.at === p.id).map((x) => ({ label: x.name, sprite: spriteOf(x), run: () => run({ type: 'person', item: x }) }))],
      ['WHAT HAPPENED HERE', W.events.filter((e) => e.at === p.id || far(spot(e.at), p.at) < 14).map(eventChip)],
      ['JOURNEYS THROUGH HERE', journeysAt(p).map(([j, k]) => ({ label: '▸ ' + j.name, run: () => play([j], k) }))],
    ],
    acts: [{ label: 'Ask the books', run: () => askBooks(`What happens at ${p.name}?`) }] });
  if (stay) return;
  fly(ll(p.at), zoomFor(p)); pulse(p.at, wideSpot(p));
}
function showCreature(c, h, stay) {
  if (!stay) reset();
  current = () => showCreature(c, h && h.eras.includes(era) ? h : null, true);
  const here = A.hotspots.filter((x) => x.creature === c.id && x.eras.includes(era));
  const ages = A.eras.filter((e) => e.id !== era && A.hotspots.some((x) => x.creature === c.id && x.eras.includes(e.id)));
  const group = GROUPS.find((g) => g[0] === c.group);
  const line = [{ id: c.sprite, mount: c.mount, x: 0.5, span: 0.5 }];
  (c.alt || []).slice(0, 2).forEach((id, i) => line.push({ id, x: i ? 0.84 : 0.16, k: 0.8, span: 0.28 }));
  showCard({ kicker: group[3], title: c.name, text: c.blurb, portrait: line, rows: c.traits,
    note: h && h.note ? { head: h.label, text: h.note } : null,
    groups: [
      [`WHERE THEY ARE · ${SHORT[era]}`, here.map((x) => ({ label: x.label, run: () => showCreature(c, x) })), 'Not found anywhere in Middle-earth in this age.'],
      ['IN OTHER AGES', ages.map((e) => ({ label: e.name, run: () => { setEra(e.id); showCreature(c); } }))],
      ['NOTABLE', (c.people || []).map((id) => W.people.find((p) => p.id === id)).filter(Boolean).map((p) => ({ label: p.name, sprite: spriteOf(p), run: () => run({ type: 'person', item: p }) }))],
    ],
    acts: [{ label: 'Ask the books', run: () => askBooks(`What do the books say about ${c.name}?`) }] });
  if (!showing[c.group]) { showing[c.group] = true; for (const b of $('eras').querySelectorAll('.dw')) if (b.textContent === group[1]) b.setAttribute('aria-pressed', 'true'); }
  if (stay) return;
  const pts = (h ? [h] : here).flatMap((x) => { pulse(x.p, x.r > 60); return [ll([x.p[0] - x.r, x.p[1] - x.r]), ll([x.p[0] + x.r, x.p[1] + x.r])]; });
  if (pts.length) flyAll(pts, 4.4);
}
function showEvent(e) {
  reset();
  setEra(eraOfEvent(e));
  if (isBattle(e)) return startBattle(e);
  const at = spot(e.at), where = typeof e.at === 'string' ? byId[e.at] : null;
  current = () => showCard({ kicker: e.date, title: e.name, text: e.blurb, art: [e.id, where && where.id], model: where && where.id,
    groups: [['WHERE', where ? [{ label: where.name, run: () => showPlace(where) }] : []]],
    acts: [{ label: 'Ask the books', run: () => askBooks(`What happened at ${e.name}?`) }] });
  current();
  fly(ll(at), 4.3 - (small() ? 0.6 : 0)); pulse(at);
}
function showPerson(p) {
  reset();
  current = null;
  const j = W.journeys.find((x) => x.id === p.journey), home = byId[p.at], kin = CRE[A.kin[p.id]], sp = spriteOf(p);
  const acts = [];
  if (j) acts.push({ label: '▸ Play the journey', go: true, run: () => play([j]) });
  acts.push({ label: 'Ask the books', run: () => askBooks(`Who is ${p.name}?`) });
  showCard({ kicker: 'Character', title: p.name, text: p.blurb, art: p.id, mini: sp && { id: sp }, portrait: sp ? [{ id: sp, x: 0.5, span: 0.5 }] : null,
    groups: [['ONE OF THE', kin ? [creatureChip(kin)] : []], ['SHOWN AT', home ? [{ label: home.name, run: () => showPlace(home) }] : []]], acts });
  if (home) { fly(ll(home.at), Math.min(zoomFor(home), 3.8)); pulse(home.at); }
}

// ---------- journeys ----------
// Several journeys can be on the map at once. They share one calendar, so everybody is where they were on that day.
// Centripetal Catmull-Rom through the stops, so a route bends through each one without overshooting.
function spline(pts) {
  const out = [], idx = [], n = pts.length, at = (i) => pts[Math.max(0, Math.min(n - 1, i))];
  const gap = (a, b) => Math.max(0.01, Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])));
  const mix = (a, b, ta, tb, t) => [((tb - t) * a[0] + (t - ta) * b[0]) / (tb - ta), ((tb - t) * a[1] + (t - ta) * b[1]) / (tb - ta)];
  for (let i = 0; i < n - 1; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    const t1 = gap(p0, p1), t2 = t1 + gap(p1, p2), t3 = t2 + gap(p2, p3);
    const steps = Math.max(1, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 5));
    idx.push(out.length);
    for (let s = 0; s < steps; s++) {
      const t = t1 + (t2 - t1) * (s / steps);
      const a1 = mix(p0, p1, 0, t1, t), a2 = mix(p1, p2, t1, t2, t), a3 = mix(p2, p3, t2, t3, t);
      out.push(mix(mix(a1, a2, 0, t2, t), mix(a2, a3, t1, t3, t), t1, t2, t));
    }
  }
  idx.push(out.length); out.push(pts[n - 1]);
  return { out, idx };
}
// Dates are in Shire Reckoning, where every month has 30 days ("30 February" is a real date).
const MONTH = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const SEASON = { midsummer: 181, yule: 360, spring: 91, summer: 181, autumn: 271, winter: 345 };
function readDate(text, last, year) {   // -> [arrive, leave, year] as day numbers; `last` and `year` carry on from the stop before
  const parts = String(text).split(/\s*[–-]\s*/).map((s) => {
    const o = { y: null, m: null, d: null, doy: null };
    for (const w of fold(s).split(' ')) {
      if (/^\d{4}$/.test(w)) o.y = +w; else if (/^\d{1,2}$/.test(w)) o.d = +w;
      else if (MONTH.includes(w)) o.m = MONTH.indexOf(w); else if (SEASON[w]) o.doy = SEASON[w];
    }
    return o;
  });
  const a = parts[0], b = parts[parts.length - 1];
  if (a.m == null && a.doy == null && a.d != null) a.m = b.m;
  const day = (o, first) => (o.doy != null ? o.doy : o.m != null ? o.m * 30 + (o.d || 15) : first ? 1 : 200);
  let y = a.y || (parts.length > 1 && a.d == null && a.m == null ? null : b.y) || year;
  if (y == null) return [NaN, NaN, year];
  let da = y * 365 + day(a, true);
  if (!a.y && !b.y && da < last - 40) { y++; da += 365; }
  let yb = b.y || y, db = yb * 365 + day(b, parts.length === 1);
  if (db < da) db += b.y ? 0 : 365;
  return [da, Math.max(da, db), b.y || y];
}
function showDate(D) {
  const y = Math.floor(D / 365), doy = Math.max(1, Math.round(D - y * 365)), m = Math.min(11, Math.floor((doy - 1) / 30));
  return `${Math.min(30, doy - m * 30)} ${cap(MONTH[m])} ${y}`;
}
function build(j) {
  // geometry: every stop, with repeats of the same spot folded together
  const geo = [], at = [];
  for (const s of j.stops) {
    const p = spot(s.at), prev = geo[geo.length - 1];
    if (!prev || prev[0] !== p[0] || prev[1] !== p[1]) geo.push(p);
    at.push(geo.length - 1);
  }
  const { out, idx } = spline(geo);
  const cum = [0];
  for (let i = 1; i < out.length; i++) cum.push(cum[i - 1] + far(out[i], out[i - 1]));
  // one leg between each pair of story beats; who is travelling and how is whatever the last stop said
  const beats = [], knots = [], legs = [], arr = [], dep = [];
  let mode = 'walk', party = ['man'], troops = [], last = -Infinity, year = null;
  j.stops.forEach((s, i) => {
    if (s.token && !s.text) mode = s.token;
    if (!s.text) return;
    if (s.token) mode = s.token;
    if (s.party) party = s.party;
    if (s.troops) troops = s.troops;
    beats.push(s); knots.push(cum[idx[at[i]]]);
    legs.push({ mode, party, troops, mount: s.mount, vessel: s.vessel });
    let [a, b, y] = readDate(s.date, last, year);
    if (!(a > last)) a = (last === -Infinity ? 0 : last) + (a === a ? 0.25 : 1);
    if (!(b >= a)) b = a;
    arr.push(a); dep.push(b + 0.05); last = b + 0.05; year = y;
  });
  const total = cum[cum.length - 1];
  if (total - knots[knots.length - 1] > 1) { knots.push(total); arr.push(last + 3); dep.push(last + 3); legs.push(legs[legs.length - 1]); }
  const J = { j, id: j.id, pts: out, lls: out.map(ll), cum, beats, knots, legs, arr, dep, total, beat: -1, dist: -1, pos: null, quiet: true };
  J.at = (d) => {
    if (d <= 0 || out.length < 2) {
      const a = out[0], b = out[Math.min(1, out.length - 1)], n = far(a, b) || 1, tx = (b[0] - a[0]) / n, ty = (b[1] - a[1]) / n;
      return { x: a[0] + tx * d, y: a[1] + ty * d, tx: tx || 1, ty };
    }
    d = Math.min(d, total);
    let lo = 0, hi = cum.length - 1;
    while (lo < hi - 1) { const mid = (lo + hi) >> 1; if (cum[mid] <= d) lo = mid; else hi = mid; }
    const span = cum[hi] - cum[lo] || 1, f = Math.min(1, (d - cum[lo]) / span), a = out[lo], b = out[hi];
    return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, tx: (b[0] - a[0]) / span, ty: (b[1] - a[1]) / span, lo };
  };
  return J;
}
// Where is this journey on day D?
function where(J, D) {
  const n = J.arr.length;
  let k = n - 1;
  while (k > 0 && J.arr[k] > D) k--;
  if (D < J.arr[0]) return { dist: J.knots[0], k: 0, moving: false, state: -1 };
  if (D <= J.dep[k] || k === n - 1) return { dist: J.knots[k], k, moving: false, state: k === n - 1 && D > J.dep[k] + 0.5 ? 1 : 0 };
  const u = (D - J.dep[k]) / (J.arr[k + 1] - J.dep[k]);
  return { dist: J.knots[k] + (J.knots[k + 1] - J.knots[k]) * u, k, moving: true, state: 0 };
}

const ACTIVE = [], SPEED = 210, SPEEDS = [1, 2, 4, 8];
const CL = { t: 0, length: 1, segs: [], playing: false, ready: false, speed: 1, follow: false };
let focusId = null, zooming = false, seeking = false, playId = 0;
const focus = () => ACTIVE.find((J) => J.id === focusId) || ACTIVE[0];
map.on('zoomstart', () => { zooming = true; }).on('zoomend', () => { zooming = false; });
map.on('dragstart', () => { if (ACTIVE.length) setFollow(false); });

// Lay everybody's dated stops on one timeline. Days when somebody travels take as long as the longest stretch covered;
// a stop of the journey in focus lasts long enough to read its card; days when nothing happens are skipped.
function retime() {
  const F = focus(), days = new Set();
  for (const J of ACTIVE) { J.arr.forEach((d) => days.add(d)); J.dep.forEach((d) => days.add(d)); }
  const ds = [...days].sort((a, b) => a - b), segs = [];
  let t = 0;
  for (let i = 0; i < ds.length - 1; i++) {
    const d0 = ds[i], d1 = ds[i + 1];
    let reach = 0, dwell = 0;
    for (const J of ACTIVE) {
      reach = Math.max(reach, where(J, d1).dist - where(J, d0).dist);
      const k = J.arr.indexOf(d0);
      if (k >= 0 && k < J.beats.length) dwell = Math.max(dwell, J === F ? Math.max(2, Math.min(6, 0.6 + J.beats[k].text.split(' ').length / 4.2)) : 0.4);
    }
    const dur = (reach > 0.5 ? Math.max(reach / SPEED, 0.35) : dwell ? 0 : 0.25) + dwell;
    segs.push({ d0, d1, t0: t, t1: t += dur });
  }
  CL.segs = segs; CL.length = t || 1;
}
function dayAt(t) {
  const s = CL.segs;
  if (!s.length) return 0;
  if (t <= 0) return s[0].d0;
  if (t >= CL.length) return s[s.length - 1].d1;
  let lo = 0, hi = s.length - 1;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (s[mid].t1 <= t) lo = mid + 1; else hi = mid; }
  const g = s[lo];
  return g.d0 + (g.d1 - g.d0) * ((t - g.t0) / (g.t1 - g.t0 || 1));
}
function timeOf(D) {
  const s = CL.segs;
  if (!s.length || D <= s[0].d0) return 0;
  for (const g of s) if (D <= g.d1) return g.t0 + (g.t1 - g.t0) * ((D - g.d0) / (g.d1 - g.d0 || 1));
  return CL.length;
}

function addJourney(j) {
  const J = build(j), group = L.layerGroup().addTo(map);
  L.polyline(J.lls, { color: j.color, weight: 3, opacity: 0.6, dashArray: '1 8', lineCap: 'round', interactive: false }).addTo(group);
  J.casing = L.polyline([], { color: '#1a120a', weight: 8, opacity: 0.3, lineCap: 'round', interactive: false }).addTo(group);
  J.trail = L.polyline([], { color: j.color, weight: 4.5, lineCap: 'round', interactive: false }).addTo(group);
  J.beats.forEach((s, k) => L.circleMarker(ll(spot(s.at)), { radius: 5, weight: 2.5, color: j.color, fillColor: '#efe3c8', fillOpacity: 1, bubblingMouseEvents: false })
    .bindTooltip(s.title, { className: 'tip', direction: 'top', offset: [0, -6] }).on('click', () => { setFocus(j.id); jump(k); }).addTo(group));
  J.group = group;
  ACTIVE.push(J);
  return J;
}
function syncRoutes() {
  const box = $('routes'), F = focus(); box.textContent = '';
  for (const J of ACTIVE) {
    const b = el('button', J === F ? 'on' : ''); b.type = 'button'; b.title = 'Show this journey’s story cards';
    const sw = el('i', 'sw'); sw.style.setProperty('--c', J.j.color);
    const x = el('i', 'x', '×'); x.title = 'Take this route off the map';
    x.onclick = (ev) => { ev.stopPropagation(); toggleJourney(J.j); };
    b.append(sw, J.j.name.toUpperCase(), x); b.onclick = () => setFocus(J.id);
    box.append(b);
  }
  const plus = el('button', 'plus', '+ ADD A ROUTE'); plus.type = 'button'; plus.onclick = () => { openSide(true); fill('journeys'); };
  box.append(plus);
  if (!$('side').hidden && $('tabs').querySelector('[aria-selected="true"]').dataset.tab === 'journeys') fill('journeys');
}
function fitRoutes() { if (ACTIVE.length) flyAll(ACTIVE.flatMap((J) => [J.lls[0], ...J.lls.filter((_, i) => i % 6 === 0), J.lls[J.lls.length - 1]]), 4.2, true); }
// Start afresh with these journeys.
function play(list, fromBeat) {
  reset(); closeSuggest(); current = null;
  for (const j of list) addJourney(j);
  focusId = list[0].id; retime();
  CL.t = fromBeat > 0 ? timeOf(ACTIVE[0].arr[fromBeat]) + 0.01 : -1.1; CL.playing = true; CL.ready = false; CL.follow = false;
  setEra(list[0].era || 'war');
  $('player').hidden = false; $('chips').hidden = true;
  syncRoutes(); syncPlay(); setFollow(false);
  const run = ++playId, go = () => { map.off('moveend', go); if (run === playId) CL.ready = true; };
  map.once('moveend', go); fitRoutes(); setTimeout(go, 1400);
}
// Add a journey to the ones already on the map, or take it off.
function toggleJourney(j) {
  const i = ACTIVE.findIndex((J) => J.id === j.id);
  if (!ACTIVE.length) return play([j]);
  const D = dayAt(Math.max(0, CL.t));
  if (i >= 0) {
    map.removeLayer(ACTIVE[i].group); ACTIVE.splice(i, 1);
    if (!ACTIVE.length) { endJourneys(); hideCard(); return; }
    if (focusId === j.id) { focusId = ACTIVE[0].id; ACTIVE[0].beat = -1; }
  } else addJourney(j);
  retime(); CL.t = Math.max(0, timeOf(D)); fitRoutes(); syncRoutes(); syncPlay();
}
function setFocus(id) {
  if (!ACTIVE.some((J) => J.id === id)) return;
  const D = dayAt(Math.max(0, CL.t));
  focusId = id; retime(); CL.t = timeOf(D);
  const F = focus(); F.beat = -1; F.quiet = false;
  syncRoutes(); syncPlay();
}
function endJourneys() {
  if (!ACTIVE.length) return;
  for (const J of ACTIVE) map.removeLayer(J.group);
  ACTIVE.length = 0; CL.playing = false;
  $('player').hidden = true; $('chips').hidden = false;
  if (!$('side').hidden) fill($('tabs').querySelector('[aria-selected="true"]').dataset.tab);
}
const stopArt = (s) => [s.art, typeof s.at === 'string' ? s.at : null];
// a battle that this stop of a journey is part of: same place, same days
function battleNear(J, k) {
  const s = J.beats[k];
  return W.events.find((e) => {
    if (!isBattle(e) || far(spot(e.at), spot(s.at)) > 24) return false;
    const [a, b] = readDate(e.date, -Infinity, null);
    return a - 2 <= J.dep[k] && J.arr[k] <= b + 2;
  });
}

stage.add((v) => {
  if (!ACTIVE.length) return;
  if (CL.playing && CL.ready) {
    CL.t += v.dt * CL.speed;
    if (CL.t >= CL.length) { CL.t = CL.length; CL.playing = false; syncPlay(); }
  }
  const D = dayAt(Math.max(0, CL.t)), F = focus(), many = ACTIVE.length > 1;
  const order = [F, ...ACTIVE.filter((J) => J !== F)], taken = [], shown = [];
  for (const J of order) {
    const w = where(J, D), p = J.at(w.dist);
    J.pos = p; J.w = w;
    if (Math.abs(w.dist - J.dist) > 0.4) {
      J.dist = w.dist;
      const line = J.lls.slice(0, (p.lo == null ? 0 : p.lo) + 1); line.push(ll([p.x, p.y]));
      J.trail.setLatLngs(line); J.casing.setLatLngs(line);
    }
    const beat = Math.min(w.k, J.beats.length - 1);
    if (beat !== J.beat) {
      J.beat = beat;
      const s = J.beats[beat];
      if (J === F) {
        const fight = battleNear(J, beat);
        const who = J.legs[beat].party.filter((id) => SP.has(id)).slice(0, 6);
        current = () => showCard({ kicker: s.date, title: s.title, text: s.text, art: stopArt(s), model: s.place || (typeof s.at === 'string' ? s.at : null),
          portrait: who.map((id, i) => ({ id, x: (i + 0.5) / who.length, span: 0.9 / who.length })),
          foot: `${J.j.name} · stop ${beat + 1} of ${J.beats.length}`, acts: fight ? [eventChip(fight)] : null });
        current();
        const next = J.beats[beat + 1], pic = next && artFor(stopArt(next));
        if (pic) new Image().src = pic.src;
      } else if (!J.quiet && w.state === 0) J.toast = { text: s.title, until: v.now + 2.6 };
      J.quiet = false;
    }
    // somebody who is in two of the journeys is drawn once
    const leg = J.legs[w.k], members = leg.party.filter((id) => !taken.some((t) => t.id === id && far(t.at, [p.x, p.y]) < 16));
    members.forEach((id) => taken.push({ id, at: [p.x, p.y] }));
    const twin = !members.length && shown.find((o) => far([o.J.pos.x, o.J.pos.y], [p.x, p.y]) < 16);
    if (twin) { twin.names.push(J.j.name); continue; }
    shown.push({ J, members: members.length ? members : leg.party.slice(0, 1), names: [J.j.name] });
  }
  for (const { J, members, names } of shown) {
    const w = J.w, leg = J.legs[w.k], before = J.legs[w.k - 1];
    let mode = leg.mode;
    if (!w.moving && (mode === 'eagle' || (mode === 'boat' && !(before && before.mode === 'boat')))) mode = 'walk';
    const toast = J.toast && J.toast.until > v.now ? J.toast.text : null;
    LORE.party(v, { at: J.at, d: w.dist, moving: w.moving && CL.playing && CL.ready, members, troops: leg.troops, mode, mount: leg.mount, vessel: leg.vessel,
      color: J.j.color, name: (names.length > 3 ? names.slice(0, 3).join(' · ') + ' +' + (names.length - 3) : names.join(' · ')) + (toast ? ': ' + toast : ''),
      label: many || !!toast, alpha: w.state ? 0.5 : 1, scale: 1.25 + Math.max(0, 3.4 - v.zoom) * 0.45, data: { type: 'party', id: J.id } });
  }
  if (!seeking) $('seek').value = Math.round(1000 * Math.max(0, CL.t) / CL.length);
  const label = showDate(D);
  if ($('pDate').textContent !== label) $('pDate').textContent = label;
  if (CL.follow && CL.ready && !zooming && F.pos) {
    const z = map.getZoom(), want = centreFor(ll([F.pos.x, F.pos.y]), z), c = map.getCenter(), g = 1 - Math.pow(0.015, v.dt);
    map.setView([c.lat + (want.lat - c.lat) * g, c.lng + (want.lng - c.lng) * g], z, { animate: false });
  }
});
function jump(k) {
  const F = focus();
  if (!F) return;
  k = Math.max(0, Math.min(F.beats.length - 1, k));
  CL.t = Math.min(CL.length - 0.01, timeOf(F.arr[k]) + 0.01);
  for (const J of ACTIVE) { J.quiet = J !== F; if (J === F) J.beat = -1; }
  syncPlay();
}
const PLAY = '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>', PAUSE = '<svg viewBox="0 0 24 24"><path d="M7 5h3.6v14H7zM13.4 5H17v14h-3.6z"/></svg>',
  AGAIN = '<svg viewBox="0 0 24 24"><path d="M12 5V2L7 6l5 4V7a5 5 0 1 1-5 5H5a7 7 0 1 0 7-7z"/></svg>';
function syncPlay() {
  const done = ACTIVE.length && CL.t >= CL.length;
  $('pPlay').innerHTML = done ? AGAIN : CL.playing ? PAUSE : PLAY;
  $('pPlay').setAttribute('aria-label', done ? 'Play again' : CL.playing ? 'Pause' : 'Play');
}
function setFollow(on) {
  CL.follow = on; $('pFollow').classList.toggle('on', on); $('pFollow').setAttribute('aria-pressed', on);
  const F = focus();
  if (on && F && F.pos) fly(ll([F.pos.x, F.pos.y]), Math.max(map.getZoom(), 4 - (small() ? 0.75 : 0)));
}
function toggle() {
  if (B) { if (B.over) B.restart(); else B.playing = !B.playing; syncBattle(); return; }
  if (!ACTIVE.length) return;
  if (CL.t >= CL.length) { CL.t = -0.6; for (const J of ACTIVE) { J.beat = -1; J.quiet = true; } CL.playing = true; } else CL.playing = !CL.playing;
  syncPlay();
}
$('pPlay').onclick = toggle;
$('pPrev').onclick = () => { const F = focus(); if (F) jump(CL.t - timeOf(F.arr[F.beat]) > 1 ? F.beat : F.beat - 1); };
$('pNext').onclick = () => {
  const F = focus();
  if (!F) return;
  if (F.beat < F.beats.length - 1) return jump(F.beat + 1);
  CL.t = Math.max(CL.t, Math.min(CL.length - 0.01, timeOf(F.arr[F.arr.length - 1])));   // on the last stretch: on to its end, never back
};
$('pClose').onclick = () => { endJourneys(); hideCard(); };
$('pFollow').onclick = () => setFollow(!CL.follow);
$('pFit').onclick = () => { setFollow(false); fitRoutes(); };
$('seek').onpointerdown = () => { seeking = true; };
$('seek').onchange = () => { seeking = false; };
$('seek').onpointerup = $('seek').onpointercancel = () => { seeking = false; $('seek').blur(); };
$('seek').oninput = (e) => { CL.t = e.target.value / 1000 * CL.length; for (const J of ACTIVE) { J.quiet = J !== focus(); } syncPlay(); };
$('speed').onclick = () => { CL.speed = SPEEDS[(SPEEDS.indexOf(CL.speed) + 1) % SPEEDS.length]; $('speed').textContent = CL.speed + '×'; $('speed').setAttribute('aria-label', `Playback speed ${CL.speed}×`); };

// ---------- battles ----------
let B = null;
function startBattle(e) {
  const def = LORE.BATTLES[e.id], at = spot(e.at), where_ = typeof e.at === 'string' ? byId[e.at] : null;
  current = () => showCard({ kicker: e.date, title: e.name, text: e.blurb, art: [e.id, where_ && where_.id], model: where_ && where_.id,
    rows: [['Sides', def.sides.join(' against ')]],
    groups: [['WHERE', where_ ? [{ label: where_.name, run: () => showPlace(where_) }] : []]],
    acts: [{ label: 'Ask the books', run: () => askBooks(`What happened at ${e.name}?`) }] });
  current();
  const side = $('tally').querySelectorAll('.s');
  def.sides.forEach((name, i) => { side[i].querySelector('b').textContent = name.toUpperCase(); side[i].querySelector('i').style.setProperty('--c', def.colors[i]); });
  B = LORE.battle(def, at, {
    say: (text) => caption(e.name, text),
    tally: (n, of) => side.forEach((s, i) => { s.querySelector('span').textContent = n[i]; s.querySelector('u').style.width = Math.round(100 * n[i] / Math.max(1, of[i])) + '%'; }),
    over: syncBattle,
  });
  B.speed = bSpeed; B.ready = false; B.origin = at; layoutLandmarks();
  $('battle').hidden = false; $('chips').hidden = true; syncBattle();
  const me = B, go = () => { map.off('moveend', go); if (B === me) B.ready = true; };
  map.once('moveend', go); fly(ll(at), small() ? 4.2 : 5); setTimeout(go, 1500);
}
function endBattle() {
  if (!B) return;
  B = null; $('battle').hidden = true; $('chips').hidden = false; caption(); layoutLandmarks();
}
function syncBattle() {
  if (!B) return;
  $('bPlay').innerHTML = B.over ? AGAIN : B.playing ? PAUSE : PLAY;
  $('bPlay').setAttribute('aria-label', B.over ? 'Fight it again' : B.playing ? 'Pause' : 'Play');
}
let bSpeed = 1;
stage.add((v) => { if (!B) return; if (B.ready) B.step(v.dt); B.paint(v); });
$('bPlay').onclick = toggle;
$('bAgain').onclick = () => { if (B) { B.restart(); syncBattle(); } };
$('bSpeed').onclick = () => { bSpeed = bSpeed === 1 ? 2 : bSpeed === 2 ? 4 : 1; $('bSpeed').textContent = bSpeed + '×'; $('bSpeed').setAttribute('aria-label', `Battle speed ${bSpeed}×`); if (B) B.speed = bSpeed; };
$('bClose').onclick = () => { endBattle(); hideCard(); };

// ---------- understanding what was typed ----------
const ENT = [];
function know(type, item, extra = []) {
  const keys = new Set();
  for (const n of [item.name, ...(item.aka || []), ...extra]) {
    const f = fold(n);
    for (const k of [f, f.replace(/'/g, ''), f.replace(/^the /, '')]) if (k) keys.add(k);
  }
  ENT.push({ type, item, keys: [...keys] });
}
const WAR = ['frodo', 'aragorn', 'gandalf', 'merry-pippin', 'boromir', 'rohirrim', 'legolas-gimli'].map((id) => W.journeys.find((j) => j.id === id)).filter(Boolean);
const ALSO = { hobbits: ['hobbit', 'halflings', 'halfling'], elves: ['elf'], dwarves: ['dwarf', 'dwarfs'], orcs: ['orc', 'goblins', 'goblin'], trolls: ['troll', 'olog-hai', 'cave trolls'],
  nazgul: ['ringwraiths', 'ringwraith', 'black riders', 'black rider', 'the nine'], wargs: ['warg', 'wolves'], dragons: ['dragon'], spiders: ['spiders', 'spider', 'giant spiders'], ents: ['ent'],
  eagles: ['eagles', 'eagle'], wizards: ['wizard', 'istari'], rohirrim: ['riders of rohan', 'horse-lords'], gondorians: ['gondorians', 'men'], dunedain: ['rangers', 'ranger', 'dunedain'],
  'uruk-hai': ['uruks', 'uruk'], mumakil: ['oliphaunts', 'oliphaunt', 'mumak'], wights: ['barrow-wight', 'wights', 'wight'], 'the-dead': ['army of the dead', 'dead men', 'oathbreakers', 'the dead'],
  'fell-beasts': ['fell beast'], easterlings: ['easterling'], haradrim: ['southrons'], corsairs: ['corsairs', 'corsair'], northmen: ['men of dale', 'lake-men'], beornings: ['beorning'],
  watcher: ['watcher'], dunlendings: ['dunlending'] };
W.places.forEach((p) => know('place', p)); W.events.forEach((e) => know('event', e));
A.creatures.forEach((c) => know('creature', c, ALSO[c.id]));
W.people.forEach((p) => know('person', p)); W.journeys.forEach((j) => know('journey', j));
know('all', { name: 'The War of the Ring: everyone at once' }, ['war of the ring', 'the war', 'everyone', 'all journeys', 'all routes', 'all the routes', 'all the journeys']);
A.eras.forEach((e) => know('era', e, e.id === 'hobbit' ? ['the hobbit', 'erebor 2941', 'erebor'] : e.id === 'war' ? [] : [e.name.replace(/^the /i, '')]));
const LABEL = { place: 'PLACE', event: 'EVENT', person: 'CHARACTER', journey: 'JOURNEY', creature: 'CREATURE', era: 'AGE', all: 'JOURNEYS' };
const ROUTE = /\b(route|routes|journey|journeys|path|paths|trek|quest|trail|voyage|adventure|itinerary|trip|trips|ride|travels?|travell?ed|travell?ing)\b/;
const ROUTES = new RegExp(ROUTE.source, 'g');
// words that add nothing to "which way did X go": if anything else is left, it is a question for the books
const FILL = /\b(?:what|whats|which|where|is|was|were|are|s|the|a|an|of|for|by|from|did|does|do|take|takes|took|taken|go|goes|went|walk|walked|rode|sail|sailed|way|road|on|in|map|show|me|please|and|with|both|all)\b/g;
const OPENER = /^(?:(?:please|now|ok|okay|hey|so|and|then|can you|could you|would you|will you|can i|could i|can we|i want to|i would like to|i'd like to|let me|lets|let's) )+/;
const ASKS = /^(why|who|whom|whose|when|what|which|how|did|does|do|is|was|were|are|tell|explain|describe|has|have|had|should|would|could|can|will)\b/;
const PLAYV = /^(?:play|follow|track|trace|animate|replay|watch)\s+/;
const SHOWV = /^(?:show(?: me)?(?: where)?|where(?: exactly)?(?:'s| is| are| was| were|s)?|go to|take me to|bring me to|navigate to|head to|travel to|location of|fly to|jump to|zoom (?:in )?(?:to|on|into)|find|locate|open|view|see|display|centre on|center on|who(?:'s| is| was| are| were|s)|what(?:'s| is| was| are| were|s)|what happen(?:s|ed) (?:at|in|on|during)|tell me about)\s+/;
function tidy(s) {
  for (let prev = null; prev !== s;) { prev = s; s = s.replace(/\s+(?:on|in|at|upon) (?:the |a |this |that )?map$/, '').replace(/\s+(?:please|pls|now|for me|to me|again|live|exactly)$/, '').replace(/\s+(?:is |are |was )?(?:located|situated)$/, '').replace(/\s+(?:is|are)$/, '').replace(/^(?:the|a|an|me|us) /, '').replace(/\?+$/, '').trim(); }
  return s;
}
const exact = (text) => text && ENT.find((e) => e.keys.includes(text) || e.keys.includes(text.replace(/'/g, '')));
// one slip of the finger: a letter missing, added, wrong, or two swapped
function slip(a, b) {
  if (a === b || Math.abs(a.length - b.length) > 1 || a[0] !== b[0]) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  const ra = a.slice(i), rb = b.slice(i);
  return ra.slice(1) === rb.slice(1) || ra.slice(1) === rb || ra === rb.slice(1) || (ra.length > 1 && ra[0] === rb[1] && ra[1] === rb[0] && ra.slice(2) === rb.slice(2));
}
// Which journeys does the text name? Longest names first, each match blanked out, so "the fellowship of the ring"
// is one journey and not also Frodo's ("the ring"). A second traveller only counts when named alongside the first
// ("frodo and aragorn"), not in passing ("aragorn's path after gandalf fell").
const JKEYS = ENT.filter((e) => e.type === 'journey').flatMap((e) => e.keys.map((k) => [k.replace(/[^a-z0-9' ]/g, ''), e.item])).filter((x) => x[0]).sort((a, b) => b[0].length - a[0].length);
function journeysIn(q) {
  let t = ` ${q} `; const hits = [];
  for (const [k, j] of JKEYS) {
    const m = new RegExp(` ${k}${/^(?:hobbit|ring|company)$/.test(k) ? "(?:'s|')?" : "(?:'s|s'?|')?"} `).exec(t);
    if (!m) continue;
    const a = m.index + 1, b = m.index + m[0].length - 1, h = hits.find((x) => x.j === j);
    t = t.slice(0, a) + '~'.repeat(b - a) + t.slice(b);
    if (h) { h.a = Math.min(h.a, a); h.b = Math.max(h.b, b); } else hits.push({ j, a, b });
  }
  hits.sort((x, y) => x.a - y.a);
  const list = hits.slice(0, 1);
  for (let i = 1; i < hits.length && /^ (?:(?:and|with|plus|then|also|the|of|both|vs|against|~+) )*$/.test(t.slice(list[list.length - 1].b, hits[i].a)); i++) list.push(hits[i]);
  return { list: list.map((h) => h.j), rest: t };
}
function wantsRoute(q) {
  if (PLAYV.test(q)) return true;
  if (/^(?:what|which)(?:'s| is| was| were)? (?:the )?(?:route|path|journey|way|road)s?\b/.test(q)) return true;
  if (/^where (?:did|does|do) .+ (?:go|travel|walk|ride|sail|journey)\b/.test(q) || /^where .+ (?:went|goes|travell?ed)$/.test(q)) return true;
  return ROUTE.test(q) && !ASKS.test(q);
}
function understand(raw) {
  const q = fold(raw).replace(OPENER, '');
  if (!q) return null;
  if (wantsRoute(q)) {
    if (/\b(all|everyone|everybody|war of the ring)\b/.test(q)) return { type: 'all' };
    const { list: js, rest } = journeysIn(q);
    // "what was the journey of frodo like" is a question; "what is the route of frodo" is a request
    const question = /^(?:what|which|where)\b/.test(q) && /[a-z]/.test(rest.replace(ROUTES, ' ').replace(FILL, ' '));
    if (js.length > 1 && !question) return { type: 'journeys', item: js };
    if (js.length && !question) return { type: 'journey', item: js[0] };
  }
  const lives = /^(?:show (?:me )?)?where (?:(?:do|did|does|are|were|is) )?(?:the |all the |all )?(.+?)(?: (?:live|lived|dwell|come from|found|spawn|located|from))?$/.exec(tidy(q));
  if (lives) { const c = exact(lives[1]); if (c && c.type === 'creature') return c; }
  const verb = q.match(SHOWV), rest = tidy(verb ? q.slice(verb[0].length) : q);
  const asking = verb && /^(who|what|tell)/.test(verb[0]);
  // a story's own title keeps its article: "the hobbit" is Bilbo's journey, "hobbit" the people
  const title = (verb ? q.slice(verb[0].length) : q).replace(/\?+$/, '').trim();
  const titled = !asking && /^the /.test(title) && ENT.find((e) => e.type === 'journey' && e.keys.includes(title));
  if (titled) return titled;
  // "what is the ring?" is a question, not a request to play the journey nicknamed "the ring"
  const hit = [exact(rest), exact(tidy(q))].find((e) => e && !(asking && e.type === 'journey'));
  if (hit) return hit;
  if (!asking && rest.length >= 3 && (verb || rest.split(' ').length <= 3) && !ASKS.test(q)) {
    const pool = verb ? ENT.filter((e) => e.keys.some((k) => k.startsWith(rest))) : [];
    const near = pool.sort((a, b) => a.item.name.length - b.item.name.length)[0] || (rest.length >= 5 && ENT.find((e) => e.keys.some((k) => k.length >= 6 && slip(k, rest))));
    if (near) return near;
  }
  return { type: 'ask', item: raw.trim() };
}
function run(e) {
  if (!e) return;
  if (e.type === 'place') showPlace(e.item);
  else if (e.type === 'event') showEvent(e.item);
  else if (e.type === 'person') showPerson(e.item);
  else if (e.type === 'creature') showCreature(e.item);
  else if (e.type === 'journey') play([e.item]);
  else if (e.type === 'journeys') play(e.item);
  else if (e.type === 'all') play(WAR);
  else if (e.type === 'era') { reset(); hideCard(); setEra(e.item.id, true); map.flyToBounds(HOME, { duration: calm ? 0.01 : 0.8 }); }
  else askBooks(e.item);
}

// ---------- asking the books (the local model) ----------
let asking = null;
function stopAsking() { if (asking) { asking.abort(); asking = null; } }
// Which places does a piece of text talk about? Longest names first, whole words only.
const VAGUE = new Set(['hill', 'ford', 'east', 'mark', 'dale', 'the hill', 'the ford', 'the east', 'the mark', 'beorn', 'havens', 'the havens']);
const NAMES = ENT.filter((e) => e.type === 'place').flatMap((e) => e.keys.filter((k) => k.length >= 4 && !VAGUE.has(k)).map((k) => [k, e.item])).sort((a, b) => b[0].length - a[0].length);
function placesIn(text) {
  let t = ` ${fold(text).replace(/'s /g, ' ')} `; const found = [];
  for (const [k, p] of NAMES) {
    const i = t.indexOf(` ${k} `);
    if (i < 0) continue;
    if (!found.some((f) => f.p === p)) found.push({ p, i });
    t = t.split(` ${k} `).join(` ${'~'.repeat(k.length)} `);
  }
  const dale = /(^|[^l] |[^ ])\bDale\b/.exec(text.replace(/Dimrill Dale/g, ''));
  if (dale && byId.dale && !found.some((f) => f.p === byId.dale)) found.push({ p: byId.dale, i: dale.index });
  return found.sort((a, b) => a.i - b.i).map((f) => f.p).slice(0, 6);
}
async function askBooks(question) {
  reset(); current = null;
  const ctl = asking = new AbortController();
  showCard({ kicker: 'From your books', title: question, text: '', wait: true });
  let text = '', meta = null;
  try {
    const res = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question: question.slice(0, 500) }), signal: ctl.signal });
    if (res.status === 404 || res.status === 405) { text = 'Asking the books only works when the app runs on your own computer, with Ollama and your books. The map, journeys and battles all work here.'; throw new Error('no server'); }
    if (!res.ok) throw new Error(res.status);
    const reader = res.body.getReader(), dec = new TextDecoder();
    let buf = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      if (!meta) { const nl = buf.indexOf('\n'); if (nl < 0) continue; meta = JSON.parse(buf.slice(0, nl)); buf = buf.slice(nl + 1); }
      text += buf; buf = '';
      if (asking === ctl) $('text').textContent = text.trimStart();
    }
  } catch (err) {
    if (ctl.signal.aborted) return;
    if (!/^Asking the books only works/.test(text)) text = text ? text + '\n\n(The answer was cut short.)' : 'The book server did not answer. Is it still running?';
  }
  if (asking !== ctl) return;
  asking = null;
  $('text').classList.remove('wait'); $('text').textContent = text.trim();
  if (meta && meta.sources && meta.sources.length) { $('foot').hidden = false; $('foot').textContent = 'Passages from: ' + meta.sources.join(' · '); }
  const seen = placesIn(question + ' . ' + text);
  if (!seen.length) return;
  const row = $('marks'); row.hidden = false; row.textContent = '';
  for (const p of seen) { row.append(chip({ label: p.name, run: () => showPlace(p) })); pulse(p.at, wideSpot(p)); }
  if (seen.length === 1) fly(ll(seen[0].at), zoomFor(seen[0])); else flyAll(seen.map((p) => ll(p.at)), 4);
}

// ---------- command bar ----------
const q = $('q'), sug = $('suggest');
let picks = [], pick = -1, blurTimer = 0;
function closeSuggest() { sug.hidden = true; picks = []; pick = -1; q.setAttribute('aria-expanded', 'false'); q.removeAttribute('aria-activedescendant'); }
function candidates(text) {
  const f = fold(text).replace(OPENER, ''), verb = f.match(SHOWV) || f.match(PLAYV);
  let rest = (verb ? f.slice(verb[0].length) : f).replace(/^(?:the |a |an )/, '');
  const routes = ROUTE.test(f) || PLAYV.test(f);
  if (routes) rest = rest.replace(ROUTE, ' ').replace(/\b(of|the|for|by|taken|did|take|s)\b/g, ' ').replace(/'/g, ' ').replace(/\s+/g, ' ').trim();
  if (rest.length < 2 && !(routes && !rest)) return [];
  const rank = (e) => Math.min(...e.keys.map((k) => (k === rest ? -1 : k.startsWith(rest) ? 0 : k.includes(' ' + rest) ? 1 : rest.length > 2 && k.includes(rest) ? 2 : 9)));
  return ENT.filter((e) => !routes || e.type === 'journey' || e.type === 'all').map((e) => [rank(e), e]).filter((x) => x[0] < 9)
    .sort((a, b) => a[0] - b[0] || (a[1].type === 'journey') - (b[1].type === 'journey') || a[1].item.name.localeCompare(b[1].item.name)).slice(0, 6).map((x) => x[1]);
}
function suggest() {
  clearTimeout(blurTimer);
  picks = candidates(q.value);
  if (!picks.length) return closeSuggest();
  pick = -1; sug.textContent = '';
  picks.forEach((e, i) => {
    const li = el('li'); li.id = 'sug' + i; li.setAttribute('role', 'option'); li.append(el('span', null, e.item.name), el('small', 'caps', LABEL[e.type]));
    li.onmousedown = (ev) => { ev.preventDefault(); choose(i); };
    sug.append(li);
  });
  sug.hidden = false; q.setAttribute('aria-expanded', 'true');
}
function choose(i, list) { const e = (list || picks)[i]; q.value = ''; closeSuggest(); q.blur(); run(e); }
q.addEventListener('input', suggest);
q.addEventListener('focus', () => { if (q.value) suggest(); });
q.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape') { closeSuggest(); q.blur(); return; }
  if (sug.hidden || !['ArrowDown', 'ArrowUp'].includes(ev.key)) return;
  ev.preventDefault();
  if (ev.key === 'ArrowDown') pick = pick + 1 >= picks.length ? -1 : pick + 1;
  else pick = pick < 0 ? picks.length - 1 : pick - 1;
  [...sug.children].forEach((li, i) => li.setAttribute('aria-selected', i === pick));
  if (pick >= 0) q.setAttribute('aria-activedescendant', 'sug' + pick); else q.removeAttribute('aria-activedescendant');
});
q.addEventListener('blur', () => { clearTimeout(blurTimer); blurTimer = setTimeout(closeSuggest, 120); });
$('ask').querySelector('[type=submit]').onmousedown = (ev) => ev.preventDefault();   // keep the box focused, and its list open, while Go is pressed
$('ask').addEventListener('submit', (ev) => {
  ev.preventDefault();
  if (pick >= 0) return choose(pick);
  const e = understand(q.value);
  if (!e) return;
  // a half-typed name ("riven") means the first suggestion, not a question for the books
  const f = fold(q.value).replace(OPENER, ''), list = picks.length ? picks : candidates(q.value);
  if (e.type === 'ask' && list.length && f.split(' ').length <= 3 && !ASKS.test(f) && !/\?/.test(q.value)) return choose(0, list);
  q.value = ''; closeSuggest(); q.blur(); run(e);
});
const TRY = ['Show me Mordor', 'Route of Frodo', 'Battle of Helm’s Deep', 'Where do the Elves live?', 'The War of the Ring', 'Why did the Fellowship go through Moria?'];
for (const t of TRY) { const b = el('button', 'btn', t); b.type = 'button'; b.onclick = () => run(understand(t)); $('chips').append(b); }
let hint = 0;
setInterval(() => { if (document.activeElement !== q && !q.value) q.placeholder = TRY[hint = (hint + 1) % TRY.length] + '…'; }, 3800);
document.addEventListener('click', (ev) => { const b = ev.target.closest && ev.target.closest('button'); if (b && ev.detail > 0) b.blur(); });
addEventListener('keydown', (ev) => {
  if (ev.target === q || ev.metaKey || ev.ctrlKey || ev.altKey) return;
  if (ev.key === '/') { ev.preventDefault(); q.focus(); }
  else if (ev.key === ' ' && (ACTIVE.length || B) && !/^(BUTTON|INPUT|A)$/.test(ev.target.tagName)) { ev.preventDefault(); toggle(); }
  else if (ev.key === 'Escape') { reset(); hideCard(); }
});

// ---------- browse panel ----------
function fill(tab) {
  const list = $('list'); list.textContent = '';
  const row = (name, note, go, color, pic) => {
    const b = el('button'); b.type = 'button';
    if (color) { const s = el('i', 'sw'); s.style.setProperty('--c', color); b.append(s); }
    if (pic) b.append(pic);
    b.append(el('span', null, name)); if (note) b.append(el('small', null, note));
    b.onclick = () => { if (small() || sideways()) openSide(false); go(); };
    const r = el('div', 'row'); r.append(b); list.append(r);
    return r;
  };
  const az = (a, b) => a.name.replace(/^The /, '').localeCompare(b.name.replace(/^The /, ''));
  if (tab === 'journeys') {
    const all = row('⚔ The War of the Ring: everyone at once', '', () => play(WAR)); all.firstChild.classList.add('all');
    list.append(el('p', null, 'Pick one to follow it, or press + to put several on the map together. They keep to the same calendar.'));
    for (const j of W.journeys) {
      const on = ACTIVE.some((J) => J.id === j.id), r = row(j.name, j.era === 'hobbit' ? '2941' : '3018–19', () => play([j]), j.color);
      const add = el('button', 'add' + (on ? ' on' : ''), on ? '✓' : '+'); add.type = 'button';
      add.setAttribute('aria-label', on ? `Take ${j.name} off the map` : `Add ${j.name} to the map`); add.title = on ? 'Take off the map' : 'Add to the map';
      add.onclick = () => toggleJourney(j); r.append(add);
    }
  }
  if (tab === 'people') for (const p of [...W.people].sort(az)) row(p.name, '', () => showPerson(p), null, spriteOf(p) && thumb(spriteOf(p)));
  if (tab === 'events') for (const e of W.events) row((isBattle(e) ? '⚔ ' : '') + e.name, e.date.replace(/^.* /, ''), () => showEvent(e));
  if (tab === 'places') for (const [head, test] of [['LANDS', (p) => wideSpot(p) && p.id !== 'emyn-muil'], ['FORESTS, HILLS AND MARSHES', (p) => ['forest', 'marsh'].includes(p.kind) || p.id === 'emyn-muil'], ['TOWNS, STRONGHOLDS AND LANDMARKS', (p) => !wideSpot(p) && !['forest', 'marsh'].includes(p.kind)]]) {
    list.append(el('h3', 'caps', head));
    for (const p of W.places.filter(test).sort(az)) row(p.name, '', () => showPlace(p));
  }
  if (tab === 'creatures') for (const [id, , , head] of GROUPS) {
    list.append(el('h3', 'caps', head.toUpperCase()));
    for (const c of A.creatures.filter((x) => x.group === id)) row(c.name, '', () => showCreature(c), null, thumb(c.sprite, c.mount));
  }
  for (const b of $('tabs').children) b.setAttribute('aria-selected', b.dataset.tab === tab);
}
function openSide(on) { $('side').hidden = !on; $('menu').setAttribute('aria-expanded', on); document.body.classList.toggle('menu', on); }
$('tabs').onclick = (ev) => { const t = ev.target.closest('[data-tab]'); if (t) fill(t.dataset.tab); };
$('menu').onclick = () => openSide($('side').hidden);
fill('journeys');
openSide(innerWidth >= 1200);
if (innerWidth >= 1200) map.fitBounds(HOME, { paddingTopLeft: [320, 40] });
loadLandmarks();
requestAnimationFrame(showEra);
addEventListener('resize', showEra);

// Handy in the browser console, and for linking straight to something: /#q=battle of helm's deep
window.lore = { map, stage, run, understand, clock: CL, routes: ACTIVE, battle: () => B, setEra };
function fromHash() {
  const start = new URLSearchParams(location.hash.slice(1)), at = +start.get('at');
  if (start.get('era')) setEra(start.get('era'));
  if (!start.get('q')) return;
  run(understand(start.get('q')));
  if (at) setTimeout(() => { if (B) { B.ready = true; B.skip(at); } else if (ACTIVE.length) { CL.ready = true; CL.t = at; } }, 300);
}
addEventListener('hashchange', fromHash);
setTimeout(fromHash, 200);
})();
