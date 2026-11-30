/* The stage: one canvas laid over the map. Everything that moves is drawn here, as sprites sorted from back to front:
   travelling parties, the dwellers of each land, and the armies in a battle.

     const stage = LORE.Stage(map);
     stage.add((view) => { view.unit('frodo', x, y, view.man, { flip, frame }); });   // called every frame

   view.sx(x) / view.sy(y) turn map units into screen pixels. view.man is the on-screen height of a Man at this zoom. */
(() => {
'use strict';
const LORE = window.LORE = window.LORE || {};
const NONE = {};

LORE.Stage = function (map) {
  const canvas = document.getElementById('stage'), ctx = canvas.getContext('2d');
  const painters = [], hits = [], rects = [];
  let dpr = 1, W = 0, H = 0, last = performance.now();
  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1); W = innerWidth; H = innerHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  }
  addEventListener('resize', resize); resize();
  // A wheel or button zoom is a CSS animation of the map; the stage steps aside for that quarter of a second.
  map.on('zoomanim', () => canvas.classList.add('away'));
  map.on('zoomend', () => canvas.classList.remove('away'));

  const view = {
    ctx, now: 0, dt: 0, zoom: 2, k: 0.25, ox: 0, oy: 0, man: 16, W: 0, H: 0, items: [], tops: [],
    sx: (x) => view.ox + x * view.k, sy: (y) => view.oy + y * view.k,
    seen: (x, y, m = 80) => x > -m && y > -m && x < view.W + m && y < view.H + m,
    unit(id, x, y, px, o) { view.items.push({ id, x, y, px, o: o || NONE }); },
    draw(y, fn) { view.items.push({ y, fn }); },      // anything else that needs depth-sorting
    top(fn) { view.tops.push(fn); },                  // labels and effects, drawn last
    hit(x, y, r, data) { hits.push({ x, y, r, data }); },
    label(text, x, y, color, size = 11) {
      // labels that would land on top of one another step upwards instead
      ctx.font = `700 ${size}px Cinzel, Georgia, serif`;
      const w = ctx.measureText(text).width + 12, h = size + 7;
      if (rects.some((r) => r.text === text && Math.hypot(r.x - x, r.y - y) < 120)) return;   // said once is enough
      for (let tries = 0; tries < 7 && rects.some((r) => Math.abs(r.x - x) < (r.w + w) / 2 && Math.abs(r.y - y) < (r.h + h) / 2 + 1); tries++) y -= h + 2;
      rects.push({ x, y, w, h, text });
      view.tops.push((c) => {
        c.font = `700 ${size}px Cinzel, Georgia, serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillStyle = 'rgba(21,16,11,.86)'; c.beginPath(); c.roundRect(x - w / 2, y - h / 2, w, h, h / 2); c.fill();
        c.strokeStyle = color || 'rgba(201,164,92,.7)'; c.lineWidth = 1.2; c.stroke();
        c.fillStyle = '#efe3c8'; c.fillText(text, x, y + 0.5);
      });
    },
  };

  function pawn(c, x, y, px, o) {   // stand-in for a sprite that does not exist
    c.fillStyle = o.color || '#5a4630'; c.strokeStyle = '#1a120a'; c.lineWidth = 1;
    c.beginPath(); c.ellipse(x, y - px * 0.3, px * 0.2, px * 0.3, 0, 0, 6.3); c.fill(); c.stroke();
    c.beginPath(); c.arc(x, y - px * 0.72, px * 0.15, 0, 6.3); c.fill(); c.stroke();
  }
  function paint(it) {
    const { id, x, y, px, o } = it, sp = window.SPRITES, def = sp && sp.defs[id], mdef = o.mount && sp && sp.defs[o.mount];
    const fly = o.fly != null ? o.fly : !!((def && def.fly) || (mdef && mdef.fly));
    const lift = fly ? px * (o.lift != null ? o.lift : 0.9) : 0, a = o.alpha == null ? 1 : o.alpha;
    const bulk = Math.max(0.6, mdef ? mdef.size * 1.25 : def ? def.size * (def.box[0] / def.box[1] > 1.2 ? 1.5 : 1) : 1);
    if (!o.noShadow) {
      const rw = px * 0.27 * bulk;
      ctx.fillStyle = `rgba(20,12,4,${(fly ? 0.15 : 0.3) * a})`;
      ctx.beginPath(); ctx.ellipse(x, y, rw, rw * 0.4, 0, 0, 6.3); ctx.fill();
      if (o.team) { ctx.globalAlpha = 0.75 * a; ctx.strokeStyle = o.team; ctx.lineWidth = 1.6; ctx.stroke(); ctx.globalAlpha = 1; }   // which side it fights for
    }
    if (o.ring) {
      const rw = px * 0.36 * bulk;
      ctx.strokeStyle = o.ring; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, y, rw, rw * 0.42, 0, 0, 6.3); ctx.stroke();
    }
    if (!def) { if (a !== 1) ctx.globalAlpha = a; pawn(ctx, x, y - lift, px, o); ctx.globalAlpha = 1; return; }
    if (o.down) {   // fallen: lying where it fell
      ctx.save(); ctx.translate(x, y - px * 0.08); ctx.rotate(o.flip ? -1.4 : 1.4);
      sp.draw(ctx, id, 0, 0, px, { flip: o.flip, alpha: a }); ctx.restore();
      return;
    }
    sp.draw(ctx, id, x, y - lift, px, o);
    if (o.hp != null && o.hp < 1) {   // a thin health bar, for heroes and monsters
      const w = px * 0.5 * bulk, top = y - lift - sp.heightOf(o.mount || id, px) - 6;
      ctx.fillStyle = 'rgba(15,10,6,.75)'; ctx.fillRect(x - w / 2, top, w, 3);
      ctx.fillStyle = o.bar || '#c9a45c'; ctx.fillRect(x - w / 2, top, w * Math.max(0, o.hp), 3);
    }
  }

  function frame(t) {
    view.dt = Math.min(0.1, (t - last) / 1000); last = t; view.now = t / 1000;
    const z = map.getZoom(), o = map.latLngToContainerPoint([0, 0]);
    view.zoom = z; view.k = Math.pow(2, z) / 16; view.ox = o.x; view.oy = o.y; view.W = W; view.H = H;
    view.man = Math.max(11, Math.min(40, 12.5 * Math.pow(2, (z - 2) * 0.4)));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    view.items.length = 0; view.tops.length = 0; hits.length = 0; rects.length = 0;
    for (const p of painters) p(view);
    view.items.sort((a, b) => a.y - b.y);
    for (const it of view.items) it.fn ? it.fn(ctx) : paint(it);
    for (const f of view.tops) f(ctx);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  return {
    view, canvas,
    add(fn) { painters.push(fn); return fn; },
    // what is under this point of the screen? (the nearest thing that asked to be clickable this frame)
    pick(x, y) {
      let best = null, bd = Infinity;
      for (const h of hits) { const d = Math.hypot(h.x - x, h.y - y); if (d < h.r && d - h.r * 0.2 < bd) { bd = d; best = h; } }
      return best && best.data;
    },
  };
};

// ---------- a travelling party ----------
// P: { at(d) -> { x, y, tx, ty } on the route, d, moving, members: [sprite ids], troops: [[sprite, n, mount]],
//      mode: walk | ride | boat | eagle ..., mount, vessel, color, name, label, data }
const SMALL = /^(frodo|sam|merry|pippin|bilbo|hobbit|gimli|thorin|dwarf|gollum)$/;
const OWN = { 'gandalf-white': 'horse-white', gandalf: 'horse-white', nazgul: 'horse-black', 'witch-king': 'horse-black' };
const steed = (id, wish) => OWN[id] || (SMALL.test(id) ? 'pony' : wish && !/white|pony/.test(wish) ? wish : 'horse');

LORE.party = function (view, P) {
  const sp = window.SPRITES, px = view.man * (P.scale || 1.25), k = view.k, a = P.alpha == null ? 1 : P.alpha;
  const head = P.at(P.d), hx = view.sx(head.x), hy = view.sy(head.y);
  if (!view.seen(hx, hy, 260)) return;
  const beat = Math.floor(view.now * 6);
  const slots = [];
  const riding = P.mode === 'ride', flying = P.mode === 'eagle';
  const vessel = P.mode === 'boat' ? (P.vessel || 'elven-boat') : null, vdef = vessel && sp && sp.defs[vessel];

  if (vessel && !(vdef && vdef.seat)) {
    // ships: the company is aboard and out of sight
    const crowd = (P.troops || []).reduce((n, t) => n + t[1], 0), ships = Math.min(5, 1 + Math.floor(crowd / 9));
    for (let i = 0; i < ships; i++) slots.push({ id: vessel, back: i * px * 2.3, side: (i % 2 ? 1 : -1) * (i ? px * 0.8 : 0), lead: !i, ship: true });
  } else if (vessel) {
    // small boats, three to a boat
    const boats = Math.ceil(P.members.length / 3);
    for (let b = 0; b < boats; b++) slots.push({ boat: P.members.slice(b * 3, b * 3 + 3), back: b * px * 1.9, side: 0, lead: !b });
  } else {
    const two = P.members.length > 4, gap = px * (riding || flying ? 1.05 : 0.6);
    P.members.forEach((id, i) => slots.push({ id, back: (two ? Math.floor(i / 2) : i) * gap, side: two ? (i % 2 ? 1 : -1) * px * 0.3 : 0, lead: !i,
      mount: flying ? 'eagle' : riding ? steed(id, P.mount) : null }));
    let back = (two ? Math.ceil(P.members.length / 2) : P.members.length) * gap + px * 0.25;
    // an army is far too long to draw to scale, so fewer of them are shown from far away
    const far = Math.max(0.28, Math.min(1, (view.zoom - 1.6) / 2.8));
    for (const [id, n, mount] of P.troops || []) {
      const shown = Math.max(Math.min(n, 3), Math.round(n * far)), cols = shown > 18 ? 4 : shown > 5 ? 3 : 2;
      const m = flying ? 'eagle' : mount || (riding ? steed(id, P.mount) : null), rg = px * (m ? 0.92 : 0.52), cg = px * (m ? 0.62 : 0.44);
      for (let i = 0; i < shown; i++) slots.push({ id, mount: m, back: back + Math.floor(i / cols) * rg, side: ((i % cols) - (cols - 1) / 2) * cg + ((Math.floor(i / cols) % 2) ? cg * 0.3 : 0) });
      back += Math.ceil(shown / cols) * rg + px * 0.3;
    }
  }

  slots.forEach((s, i) => {
    const p = P.at(P.d - s.back / k), x = view.sx(p.x) - p.ty * s.side, y = view.sy(p.y) + p.tx * s.side;
    const flip = Math.abs(p.tx) < 0.12 ? head.tx < 0 : p.tx < 0, frame = P.moving ? beat + i : 0;
    const bob = P.moving && !vessel ? Math.abs(Math.sin(view.now * 9 + i * 1.7)) * px * 0.035 : 0;
    const ring = s.lead ? P.color : null;
    if (s.boat) {
      const bw = px * vdef.size * vdef.box[0] / vdef.box[1], kk = px * vdef.size / vdef.box[1];
      const sx = (vdef.seat[0] - vdef.box[0] / 2) * kk * (flip ? -1 : 1), sy = (vdef.box[1] - vdef.seat[1]) * kk, n = s.boat.length;
      const rock = P.moving ? Math.sin(view.now * 3 + i) * px * 0.03 : 0;
      view.draw(y, (c) => {
        c.fillStyle = `rgba(20,12,4,${0.22 * a})`; c.beginPath(); c.ellipse(x, y, bw * 0.46, px * 0.12, 0, 0, 6.3); c.fill();
        s.boat.forEach((id, j) => sp.draw(c, id, x + sx + (j - (n - 1) / 2) * bw * 0.25, y - sy + rock, px, { flip, alpha: a }));
        sp.draw(c, vessel, x, y + rock, px, { flip, frame: P.moving ? beat : 0, alpha: a });
      });
    } else {
      view.unit(s.id, x, y - bob, px, { flip, frame, mount: s.mount, alpha: a, ring, noShadow: s.ship, color: P.color });
    }
    if (s.lead) {
      view.hit(x, y - px * 0.5, px * 1.6 + 14, P.data);
      if (P.label) view.label(P.name, x, y - px * (flying ? 2.5 : riding ? 1.75 : s.ship ? 2.4 : 1.25) - 10, P.color);
    }
  });
};
})();
