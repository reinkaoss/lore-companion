/* Battles: two hosts of sprites that really fight, steered by a short script so the day goes the way the books say.

   A battle is a list of timed steps, [seconds, action, ...]:
     say    text                         the caption under the map
     spawn  side, units, where           units: [[sprite, count, { mount, ranged, hero, immortal }]]
                                         where: { at: [x, y], spread: [w, h], from: [x, y], stance: 'hold' | 'go' }
     charge side                         everyone holding a line goes over to the attack
     rout   side                         that side breaks and runs
     slay   victim, by, text             a named blow that always lands
     remove sprite, how                  takes a unit off the field ('fall', 'burn')
     fx     fire | flood | quake, {...}
     prop   sprite, [x, y], size         scenery, such as ships
   Positions are in screen pixels at the battle's zoom, measured from the place it happened: x to the east, y to the south.
   `winner` is the side that must not be wiped out; the other side is routed by the script. */
(() => {
'use strict';
const LORE = window.LORE = window.LORE || {};

const BASE = { hp: 10, atk: 3.2, r: 6, reach: 9, spd: 36, rate: 0.95 };
const KIND = {
  hobbit: { hp: 7, atk: 2.4 }, goblin: { hp: 7, atk: 2.6, spd: 42 }, uruk: { hp: 13, atk: 4 }, dwarf: { hp: 14, atk: 4, spd: 30 }, 'dead-man': { hp: 30, atk: 5 },
  warg: { hp: 12, atk: 4, spd: 74, r: 8 }, nazgul: { hp: 60, atk: 5, spd: 30 }, 'witch-king': { hp: 90, atk: 8, spd: 30 },
  troll: { hp: 60, atk: 9, r: 13, reach: 16, splash: 18, spd: 26, big: 1 }, olog: { hp: 72, atk: 10, r: 13, reach: 16, splash: 18, spd: 28, big: 1 },
  ent: { hp: 110, atk: 12, r: 14, reach: 18, splash: 20, spd: 30, big: 1 }, mumak: { hp: 150, atk: 12, r: 24, reach: 24, splash: 34, spd: 34, big: 1 },
  balrog: { hp: 400, atk: 16, r: 18, reach: 24, splash: 26, spd: 22, big: 1 }, 'beorn-bear': { hp: 220, atk: 16, r: 13, reach: 16, splash: 18, spd: 64, big: 1 },
  eagle: { hp: 70, atk: 9, fly: 1, spd: 125, reach: 24, big: 1 }, dragon: { hp: 500, atk: 9, fly: 1, spd: 115, reach: 50, splash: 46, big: 1, fire: 1 },
};
const EDGE_X = 400, EDGE_Y = 320;

LORE.battle = function (def, origin, hooks) {
  const Z0 = def.zoom || 5, loser = def.winner == null ? -1 : 1 - def.winner;
  const script = def.script.slice().sort((a, b) => a[0] - b[0]);
  // the moment the losing side's fate is sealed: its rout, or the blow or flood that ends it
  const routAt = (script.find((s) => (s[1] === 'rout' && s[2] === loser) || s[1] === 'slay' || (s[1] === 'fx' && s[2] === 'flood')) || script[script.length - 1])[0];
  const lastSpawn = Math.max(0, ...script.filter((s) => s[1] === 'spawn').map((s) => s[0]));
  const self = { def, t: 0, playing: true, speed: 1, over: false, length: script[script.length - 1][0] + 4 };
  let seed = 7, units, shots, fx, props, cursor, spawned, routed, uid, acc, shake, tallyAt;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };

  function reset() {
    seed = 7; units = []; shots = []; fx = []; props = []; cursor = 0; spawned = [0, 0]; routed = [false, false]; uid = 0; acc = 0; shake = 0; tallyAt = 0;
    self.t = 0; self.over = false;
  }

  function spawn(side, list, o = {}) {
    const all = [], heroes = [];
    for (const [id, n = 1, x = {}] of list) for (let i = 0; i < n; i++) (x.hero ? heroes : all).push([id, x]);
    const [cx, cy] = o.at || o.from, total = all.length;
    const [w, h] = o.spread || [Math.sqrt(total) * 24 + 24, Math.sqrt(total) * 17 + 14];
    const cols = Math.max(1, Math.round(Math.sqrt(total * w / h))), rows = Math.max(1, Math.ceil(total / cols));
    const off = o.at && o.from ? [o.from[0] - o.at[0], o.from[1] - o.at[1]] : [0, 0];
    const make = ([id, x], fx_, fy_) => {
      const K = Object.assign({}, BASE, KIND[id]), ranged = !!x.ranged || /archer/.test(id), m = x.mount || null;
      const u = { n: uid++, side, id, mount: m, name: typeof x.hero === 'string' ? x.hero : null, hero: !!x.hero, immortal: !!x.immortal,
        x: fx_ + off[0], y: fy_ + off[1], hx: fx_, hy: fy_, stance: o.stance || 'go', aggro: ranged ? 190 : 75,
        hp: K.hp, atk: K.atk, r: K.r, reach: K.reach, spd: K.spd, rate: K.rate, splash: K.splash || 0, big: !!K.big, fly: !!K.fly || /fell-beast|eagle/.test(m || ''), fire: !!K.fire,
        range: ranged ? 165 : 0, cd: rnd() * 1.2, re: 0, tg: null, alive: true, flip: side === 1, move: false, lunge: 0, away: 0, vx: 0, vy: 0,
        ex: o.from ? o.from[0] : fx_ + (side ? 1 : -1) * 500, ey: o.from ? o.from[1] : fy_ };
      if (m && !u.fly) { u.spd = 80; u.hp *= 1.4; u.atk *= 1.15; u.r = 9; u.reach = 12; }
      if (u.fly && m) { u.spd = 115; u.reach = 26; u.big = true; }
      if (ranged) { u.atk *= 0.75; u.rate = 1.7; }
      if (u.hero) { u.hp = Math.max(u.hp * 7, 70); u.atk *= 2.2; }
      if (x.hp) u.hp = x.hp;
      u.max = u.hp;
      units.push(u); spawned[side]++;
      return u;
    };
    all.forEach((e, i) => {
      const c = i % cols, r = Math.floor(i / cols);
      make(e, cx + (cols > 1 ? (c / (cols - 1) - 0.5) * w : 0) + (rnd() - 0.5) * 9, cy + (rows > 1 ? (r / (rows - 1) - 0.5) * h : 0) + (rnd() - 0.5) * 9);
    });
    heroes.forEach((e, i) => make(e, cx + (i - (heroes.length - 1) / 2) * Math.min(46, (w + 60) / heroes.length) + (rnd() - 0.5) * 6, cy + ((i % 2) - 0.5) * 22 + (rnd() - 0.5) * 8));
  }

  const find = (name) => units.find((u) => u.alive && (u.id === name || u.name === name || u.mount === name));
  function act(s) {
    const [, what, a, b, c] = s;
    if (what === 'say') hooks.say(a);
    else if (what === 'spawn') spawn(a, b, c);
    else if (what === 'charge') { for (const u of units) if (u.side === a) u.stance = 'go'; }
    else if (what === 'rout') {
      routed[a] = true;
      for (const u of units) { if (u.side === a) { u.flee = true; u.tg = null; } else u.stance = 'go'; }
    } else if (what === 'slay') {
      const v = find(a), by = find(b);
      if (c) hooks.say(c);
      if (v && by) shots.push({ x0: by.x, y0: by.y, tg: v, u: 0, dur: Math.max(0.35, Math.hypot(v.x - by.x, v.y - by.y) / 420), dmg: 1e6, force: true, bold: true });
      else if (v) hurt(v, 1e6, true);
    } else if (what === 'remove') {
      for (const u of units) if (u.alive && (u.id === a || u.mount === a || u.name === a)) { u.alive = false; u.gone = b || 'fall'; u.dead = 0; }
    } else if (what === 'fx') {
      if (a === 'quake') shake = 2.2;
      else fx.push(Object.assign({ kind: a, t: 0, at: [0, 0], life: a === 'flood' ? 60 : 9, r: 60 }, b));
      if (a === 'flood') for (const u of units) if (u.side === (b.drowns == null ? 1 : b.drowns) && u.alive) { u.doom = 1.5 + rnd() * 5; }
    } else if (what === 'prop') props.push({ id: a, at: b, size: c || 1 });
  }

  function hurt(e, dmg, force) {
    if (!e.alive) return;
    fx.push({ kind: 'spark', t: 0, life: 0.16, at: [e.x + (rnd() - 0.5) * 6, e.y - 10 - rnd() * 8], fly: e.fly });
    if (e.immortal && !force) return;
    if (e.side === loser && self.shield) dmg *= 0.12;
    e.hp -= dmg;
    if (e.hp > 0) return;
    const guarded = !force && (e.side === def.winner && (e.hero || self.safe));
    if (guarded) { e.hp = e.max * 0.15; return; }
    e.alive = false; e.dead = 0; e.hp = 0;
  }
  function nearest(u, live) {
    let best = null, bd = Infinity;
    for (const e of live) {
      if (e.side === u.side || !e.alive) continue;
      if (e.fly && !(u.range || u.fly || u.hero)) continue;
      let d = Math.hypot(e.x - u.x, e.y - u.y);
      if (e.flee) d += 90;
      if (u.fly && e.big) d -= 120;
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }
  function think(u, live, dt) {
    u.cd -= dt; u.lunge = Math.max(0, u.lunge - dt); u.move = false;
    if (u.doom != null && (u.doom -= dt) <= 0) { u.alive = false; u.dead = 0; return; }
    const walk = (tx, ty, speed) => {
      const dx = tx - u.x, dy = ty - u.y, d = Math.hypot(dx, dy);
      if (d < 2) return false;
      u.x += dx / d * speed * dt; u.y += dy / d * speed * dt; u.move = true; u.flip = dx < 0;
      return true;
    };
    if (u.flee) {
      walk(u.ex + (u.ex > 0 ? 200 : -200), u.ey, u.spd * 1.35);
      if (Math.abs(u.x) > EDGE_X + 40 || Math.abs(u.y) > EDGE_Y + 40) { u.alive = false; u.gone = 'fled'; u.dead = 9; }
      return;
    }
    if (--u.re <= 0 || !u.tg || !u.tg.alive) { u.tg = nearest(u, live); u.re = 10 + (u.n % 9); }
    const tg = u.tg;
    if (!tg) { if (u.stance === 'hold' || u.fly) walk(u.hx, u.hy, u.spd); return; }
    const dx = tg.x - u.x, dy = tg.y - u.y, d = Math.hypot(dx, dy) || 1, reach = u.reach + tg.r;
    if (u.fly) {   // swoop, strike, fly on, come round again
      if (u.away > 0) { u.away -= dt; u.x += u.vx * dt; u.y += u.vy * dt; u.move = true; return; }
      u.vx = dx / d * u.spd; u.vy = dy / d * u.spd; u.flip = dx < 0; u.move = true;
      if (d > reach) { u.x += u.vx * dt; u.y += u.vy * dt; return; }
      strike(u, tg, live); u.away = 0.9 + rnd() * 0.8;
      const turn = (rnd() - 0.5) * 1.6, cs = Math.cos(turn), sn = Math.sin(turn), vx = u.vx;
      u.vx = vx * cs - u.vy * sn; u.vy = vx * sn + u.vy * cs;
      return;
    }
    if (d <= reach) { u.flip = dx < 0; if (u.cd <= 0) { strike(u, tg, live); u.cd = u.rate * (0.8 + rnd() * 0.4); u.lunge = 0.16; } return; }
    if (u.range && d < u.range) {
      u.flip = dx < 0;
      if (u.cd <= 0) { shots.push({ x0: u.x, y0: u.y, tg, u: 0, dur: 0.25 + d / 330, dmg: u.atk * (0.7 + rnd() * 0.7), by: u }); u.cd = u.rate * (0.8 + rnd() * 0.5); u.lunge = 0.1; }
      return;
    }
    if (u.stance === 'hold' && d > u.aggro) { walk(u.hx, u.hy, u.spd); return; }
    walk(tg.x, tg.y, u.spd);
  }
  function strike(u, tg, live) {
    const dmg = u.atk * (0.6 + rnd() * 0.8);
    hurt(tg, dmg);
    if (u.splash) for (const e of live) if (e !== tg && e.side !== u.side && e.alive && !e.fly && Math.hypot(e.x - tg.x, e.y - tg.y) < u.splash) hurt(e, dmg * 0.6);
    if (u.fire) fx.push({ kind: 'fire', t: 0, life: 5, at: [tg.x, tg.y], r: 34 });
  }

  function tick(dt) {
    self.t += dt;
    while (cursor < script.length && script[cursor][0] <= self.t) act(script[cursor++]);
    const live = units.filter((u) => u.alive), n = [0, 0];
    for (const u of live) n[u.side]++;
    self.safe = def.winner != null && n[def.winner] <= Math.ceil(spawned[def.winner] * (def.floor || 0.45));
    // The side that will lose must still be standing when its cue to break comes: it is spared while it runs ahead of the story.
    self.shield = loser >= 0 && !routed[loser] && self.t < routAt && spawned[loser] > 3 && n[loser] <= spawned[loser] * (0.22 + 0.5 * Math.max(0, 1 - self.t / routAt));
    if (loser >= 0 && !routed[loser] && self.t > lastSpawn + 2 && self.t < routAt - 1.5 && spawned[loser] > 0 && n[loser] === 0) self.t = routAt - 1.5;
    for (const u of live) think(u, live, dt);
    for (let i = 0; i < live.length; i++) {   // nobody stands inside anybody else
      const a = live[i];
      if (a.fly || a.flee) continue;
      for (let j = i + 1; j < live.length; j++) {
        const b = live[j];
        if (b.fly || b.flee) continue;
        const dx = b.x - a.x, dy = b.y - a.y, min = (a.r + b.r) * (a.side === b.side ? 1 : 0.8);
        if (Math.abs(dx) > min || Math.abs(dy) > min) continue;
        const d = Math.hypot(dx, dy) || 0.01;
        if (d >= min) continue;
        const push = (min - d) / 2, px = dx / d * push, py = dy / d * push, wa = a.big ? 0.25 : 1, wb = b.big ? 0.25 : 1;
        a.x -= px * wa; a.y -= py * wa; b.x += px * wb; b.y += py * wb;
      }
    }
    for (const u of live) if (!u.flee) { u.x = Math.max(-EDGE_X, Math.min(EDGE_X, u.x)); u.y = Math.max(-EDGE_Y, Math.min(EDGE_Y, u.y)); }
    for (const s of shots) { s.u += dt / s.dur; if (s.u >= 1) { s.done = true; hurt(s.tg, s.dmg, s.force); } }
    shots = shots.filter((s) => !s.done);
    for (const f of fx) f.t += dt;
    fx = fx.filter((f) => f.t < f.life);
    for (const u of units) if (!u.alive) u.dead += dt;
    units = units.filter((u) => u.alive || u.dead < 7);
    shake = Math.max(0, shake - dt);
    if (self.t >= tallyAt) { tallyAt = self.t + 0.3; hooks.tally(n, spawned); }
    if (!self.over && cursor >= script.length && self.t >= self.length) { self.over = true; self.playing = false; hooks.tally(n, spawned); hooks.over(); }
  }

  self.step = (dt) => {
    if (!self.playing || self.over) return;
    acc += dt * self.speed;
    let guard = 0;
    while (acc >= 1 / 30 && guard++ < 12) { tick(1 / 30); acc -= 1 / 30; }
    if (guard >= 12) acc = 0;
  };
  self.restart = () => { reset(); self.playing = true; hooks.tally([0, 0], [1, 1]); };
  self.skip = (seconds) => { for (let i = 0; i < seconds * 30 && !self.over; i++) tick(1 / 30); };

  self.paint = (view) => {
    const s = Math.pow(2, view.zoom - Z0), px = view.man * (def.scale || 1), c = view.ctx;
    const jx = shake ? (Math.sin(view.now * 61) * 3) * Math.min(1, shake) : 0, jy = shake ? (Math.cos(view.now * 53) * 2) * Math.min(1, shake) : 0;
    const X = (ax) => view.sx(origin[0]) + ax * s + jx, Y = (ay) => view.sy(origin[1]) + ay * s + jy;
    for (const f of fx) if (f.kind === 'flood') {   // under everything
      const r = Math.min(f.r, f.t * 45) * s, g = c.createRadialGradient(X(f.at[0]), Y(f.at[1]), r * 0.2, X(f.at[0]), Y(f.at[1]), r);
      g.addColorStop(0, 'rgba(70,120,150,.62)'); g.addColorStop(0.85, 'rgba(70,120,150,.5)'); g.addColorStop(1, 'rgba(70,120,150,0)');
      c.fillStyle = g; c.beginPath(); c.ellipse(X(f.at[0]), Y(f.at[1]), r, r * 0.62, 0, 0, 6.3); c.fill();
    }
    for (const p of props) view.unit(p.id, X(p.at[0]), Y(p.at[1]), px * p.size, { noShadow: true, flip: p.at[0] > 0 });
    const beat = Math.floor(view.now * 7);
    for (const u of units) {
      const x = X(u.x), y = Y(u.y), col = def.colors[u.side];
      if (!view.seen(x, y, 120)) continue;
      const o = { flip: u.flip, mount: u.mount, team: col, fly: u.fly, color: col };
      if (!u.alive) {
        if (u.gone === 'fled') continue;
        if (u.gone === 'fall' || u.gone === 'burn') { const k = Math.max(0, 1 - u.dead / 1.3); if (!k) continue; o.alpha = k; view.unit(u.id, x, y + (u.gone === 'fall' ? (1 - k) * 26 : 0), px * (0.4 + 0.6 * k), o); continue; }
        o.alpha = Math.max(0, Math.min(1, (6.5 - u.dead) / 3)); o.team = null;
        if (u.fly) { const k = Math.min(1, u.dead / 0.7); o.lift = 0.9 * (1 - k); o.down = k >= 1; } else o.down = true;
        view.unit(u.id, x, y, px, o);
        continue;
      }
      o.frame = u.move || u.lunge > 0 ? beat + u.n : 0;
      if (u.hero) o.ring = '#f1d48a';
      if (u.hero || u.big) { o.hp = u.hp / u.max; o.bar = col; }
      const lx = u.lunge > 0 ? (u.flip ? -1 : 1) * 3.5 * s : 0;
      view.unit(u.id, x + lx, y, px, o);
      if (u.name && view.zoom > Z0 - 0.8) {
        const top = y - (u.fly ? px * 0.9 : 0) - window.SPRITES.heightOf(u.mount || u.id, px) - (u.mount && !u.fly ? px * 0.55 : 0) - 14;
        view.label(u.name, x, top, col, 9.5);
      }
    }
    view.top((cx) => {
      cx.lineCap = 'round';
      for (const sh of shots) {
        const tx = sh.tg.x, ty = sh.tg.y - (sh.tg.fly ? 22 : 8), u = Math.min(1, sh.u), arc = Math.hypot(tx - sh.x0, ty - sh.y0) * 0.16;
        const at = (q) => [X(sh.x0 + (tx - sh.x0) * q), Y(sh.y0 - 10 + (ty - sh.y0 + 10) * q) - Math.sin(Math.PI * q) * arc * s];
        const a = at(Math.max(0, u - 0.07)), b = at(u);
        cx.strokeStyle = sh.bold ? '#111' : 'rgba(40,26,12,.9)'; cx.lineWidth = sh.bold ? 3 : 1.4;
        cx.beginPath(); cx.moveTo(a[0], a[1]); cx.lineTo(b[0], b[1]); cx.stroke();
      }
      for (const f of fx) {
        const x = X(f.at[0]), y = Y(f.at[1]);
        if (f.kind === 'spark') {
          const k = 1 - f.t / f.life; cx.strokeStyle = `rgba(255,236,170,${k})`; cx.lineWidth = 1.6;
          cx.beginPath(); cx.moveTo(x - 4, y - 4 - (f.fly ? px * 0.9 : 0)); cx.lineTo(x + 4, y + 4 - (f.fly ? px * 0.9 : 0)); cx.moveTo(x + 4, y - 4 - (f.fly ? px * 0.9 : 0)); cx.lineTo(x - 4, y + 4 - (f.fly ? px * 0.9 : 0)); cx.stroke();
        } else if (f.kind === 'fire') {
          const fade = Math.min(1, f.t * 3, (f.life - f.t) * 1.2), r = f.r * s;
          for (let i = 0; i < 6; i++) {
            const ph = view.now * (5 + i) + i * 2.1, fx_ = x + Math.sin(ph) * r * 0.45 + (i - 2.5) * r * 0.18, fy_ = y - Math.abs(Math.sin(ph * 0.7)) * r * 0.7, fr = r * (0.28 + 0.14 * Math.sin(ph * 1.3));
            const g = cx.createRadialGradient(fx_, fy_, 0, fx_, fy_, fr);
            g.addColorStop(0, `rgba(255,232,150,${0.85 * fade})`); g.addColorStop(0.45, `rgba(244,130,40,${0.6 * fade})`); g.addColorStop(1, 'rgba(180,40,10,0)');
            cx.fillStyle = g; cx.beginPath(); cx.arc(fx_, fy_, fr, 0, 6.3); cx.fill();
          }
        }
      }
    });
  };

  // have every picture this battle needs ready before the first blow
  const cast = new Set();
  for (const s of script) if (s[1] === 'spawn') for (const [id, , x] of s[3]) { cast.add(id); if (x && x.mount) cast.add(x.mount); }
  if (window.SPRITES.warm) window.SPRITES.warm([...cast], 30);
  reset();
  return self;
};

// ---------- the battles ----------
const H = (name) => ({ hero: name || true });
const RIDER = { mount: 'horse' }, BOW = { ranged: true };
const GOOD = '#d9c27a', EVIL = '#b3402a';
LORE.BATTLES = {
  'battle-of-the-hornburg': { sides: ['Rohan', 'Isengard'], colors: ['#5e9a48', '#c9c3b4'], winner: 0, script: [
    [0, 'say', 'Night, 3 March 3019. Saruman’s whole strength comes up the Deeping-coomb: ten thousand Uruk-hai, and the wild men of Dunland.'],
    [0, 'spawn', 0, [['rohan-warrior', 22], ['rohan-warrior', 10, BOW], ['aragorn', 1, H('Aragorn')], ['legolas', 1, { hero: 'Legolas', ranged: true }], ['gimli', 1, H('Gimli')], ['theoden', 1, H('Théoden')]], { at: [-10, 78], spread: [270, 54], stance: 'hold' }],
    [0.5, 'spawn', 1, [['uruk', 44], ['orc-archer', 10], ['dunlending', 14]], { from: [380, 190], spread: [200, 200] }],
    [9, 'say', 'Blasting-fire from Orthanc tears a hole in the Deeping Wall. The Uruks pour through.'],
    [9, 'fx', 'fire', { at: [90, 60], r: 50, life: 7 }],
    [9.5, 'spawn', 1, [['uruk', 26]], { from: [390, 40], spread: [120, 150] }],
    [17, 'say', 'Aragorn and Éomer hold the breach. Gimli’s axe keeps count against Legolas’s bow.'],
    [24, 'say', 'Dawn. The horn of Helm sounds in the Deep, and Théoden rides out.'],
    [24, 'spawn', 0, [['rohan-warrior', 12, RIDER]], { from: [-60, 40], spread: [70, 40] }],
    [24.5, 'charge', 0],
    [29, 'say', 'On the ridge stands a White Rider. Gandalf and Erkenbrand come down the hill with a thousand men.'],
    [29, 'spawn', 0, [['gandalf-white', 1, { hero: 'Gandalf', mount: 'horse-white' }], ['rohan-warrior', 22]], { from: [-390, -80], spread: [90, 150] }],
    [34, 'rout', 1],
    [34, 'say', 'The host of Isengard breaks and runs, into a forest that was not there the night before.'],
    [34, 'spawn', 0, [['ent', 7]], { at: [330, 120], spread: [90, 260], stance: 'hold' }],
    [42, 'say', 'Victory for Rohan. No Orc comes out from under those trees.'],
  ] },
  'battle-of-the-pelennor': { sides: ['Gondor and Rohan', 'Mordor'], colors: [GOOD, EVIL], winner: 0, script: [
    [0, 'say', '15 March 3019, dawn. The gate of Minas Tirith is broken, and the hosts of Mordor fill the Pelennor from the wall to the river.'],
    [0, 'spawn', 0, [['gondor-soldier', 18], ['gondor-soldier', 7, BOW], ['gandalf-white', 1, { hero: 'Gandalf', mount: 'horse-white' }]], { at: [-80, 70], spread: [110, 90], stance: 'hold' }],
    [0, 'spawn', 1, [['orc', 44], ['orc-archer', 8], ['troll', 3], ['easterling', 10]], { at: [130, 50], spread: [230, 190] }],
    [0, 'spawn', 1, [['witch-king', 1, { hero: 'The Witch-king', mount: 'fell-beast', immortal: true }]], { from: [240, -200] }],
    [1, 'spawn', 1, [['haradrim', 16], ['mumak', 3]], { from: [300, 260], spread: [160, 80] }],
    [7, 'say', 'Horns in the north. Rohan has come: six thousand riders charge out of the sunrise.'],
    [7, 'spawn', 0, [['theoden', 1, { hero: 'Théoden', mount: 'horse-white' }], ['eowyn', 1, { hero: 'Éowyn', mount: 'horse' }], ['rohan-warrior', 34, RIDER]], { from: [-150, -330], spread: [230, 70] }],
    [15, 'say', 'The Witch-king stoops on Théoden, and the King’s horse falls on him. Between them stands a young rider, and a hobbit.'],
    [19.5, 'slay', 'witch-king', 'Éowyn', '“No living man am I!” Merry stabs from behind, Éowyn strikes, and the Lord of the Nazgûl is no more.'],
    [23, 'say', 'The Mûmakil scatter the horses, and fresh strength pours out of Osgiliath.'],
    [23, 'spawn', 1, [['easterling', 14], ['orc', 20]], { from: [390, -30], spread: [70, 160] }],
    [29, 'prop', 'ship-corsair', [40, 300], 1.5], [29, 'prop', 'ship-corsair', [120, 316], 1.5],
    [29, 'say', 'Black sails on the Anduin. Then the standard of the King breaks from the mast: Aragorn has come.'],
    [29.5, 'spawn', 0, [['aragorn', 1, H('Aragorn')], ['legolas', 1, { hero: 'Legolas', ranged: true }], ['gimli', 1, H('Gimli')], ['ranger', 10], ['gondor-soldier', 22]], { from: [80, 280], spread: [170, 50] }],
    [36, 'rout', 1],
    [36, 'say', 'Caught between the riders and the river, the armies of Mordor are destroyed.'],
    [44, 'say', 'Victory, at a bitter price. Théoden King lies dead on the field.'],
  ] },
  'battle-of-the-morannon': { sides: ['Host of the West', 'Mordor'], colors: [GOOD, EVIL], winner: 0, floor: 0.5, script: [
    [0, 'say', '25 March 3019. Seven thousand stand on two hills of slag before the Black Gate. They cannot win; they are here to hold the Eye.'],
    [0, 'spawn', 0, [['gondor-soldier', 20], ['aragorn', 1, H('Aragorn')], ['gandalf-white', 1, H('Gandalf')], ['pippin', 1, H('Pippin')]], { at: [-120, 170], spread: [130, 70], stance: 'hold' }],
    [0, 'spawn', 0, [['rohan-warrior', 14], ['legolas', 1, { hero: 'Legolas', ranged: true }], ['gimli', 1, H('Gimli')]], { at: [120, 180], spread: [110, 60], stance: 'hold' }],
    [3.5, 'say', 'The Mouth of Sauron holds up Frodo’s mithril-coat. Gandalf takes it from him, and refuses the terms.'],
    [7, 'say', 'The Gate swings open.'],
    [7, 'spawn', 1, [['orc', 50], ['uruk', 12]], { from: [0, 40], spread: [150, 60] }],
    [8, 'spawn', 1, [['easterling', 18]], { from: [-390, 70], spread: [60, 150] }],
    [8, 'spawn', 1, [['olog', 5]], { from: [390, 90], spread: [50, 130] }],
    [9, 'spawn', 1, [['nazgul', 3, { mount: 'fell-beast', immortal: true }]], { from: [0, -300], spread: [240, 30] }],
    [15, 'say', 'Hill-trolls wade into the men of Gondor. Pippin stabs one, and goes down underneath it.'],
    [20, 'say', '“The Eagles are coming!”'],
    [20, 'spawn', 0, [['eagle', 6]], { from: [-390, -260], spread: [120, 80] }],
    [25, 'fx', 'quake'],
    [25, 'say', 'The Ring goes into the Fire. Barad-dûr falls, and the Nazgûl go out like sparks.'],
    [25, 'remove', 'fell-beast', 'burn'],
    [25.5, 'rout', 1],
    [33, 'say', 'The realm of Sauron is ended.'],
  ] },
  'battle-of-five-armies': { sides: ['Elves, Men and Dwarves', 'Goblins and Wargs'], colors: [GOOD, EVIL], winner: 0, script: [
    [0, 'say', 'Autumn 2941. Dwarves, Elves and Men are about to fight over the dragon’s gold when the sky turns black with bats.'],
    [0, 'spawn', 0, [['elf', 14], ['elf-archer', 10], ['elf', 1, H('Thranduil')]], { at: [-170, 110], spread: [120, 90], stance: 'hold' }],
    [0, 'spawn', 0, [['man', 14], ['dwarf', 16], ['man', 1, { hero: 'Bard', ranged: true }], ['dwarf', 1, H('Dáin')], ['gandalf', 1, H('Gandalf')]], { at: [160, 120], spread: [130, 90], stance: 'hold' }],
    [3, 'spawn', 1, [['goblin', 44], ['orc', 14], ['goblin', 12, { mount: 'warg' }], ['warg', 8], ['uruk', 1, H('Bolg')]], { from: [0, 380], spread: [330, 90] }],
    [9, 'say', 'Bolg’s army pours into the valley. Goblins scale the Mountain and come down on the defenders from above.'],
    [9, 'spawn', 1, [['goblin', 18]], { from: [-40, -60], spread: [200, 30] }],
    [16, 'say', 'The Gate bursts open. Thorin and his twelve charge out in shining armour: “To me! To me!”'],
    [16, 'spawn', 0, [['thorin', 1, H('Thorin')], ['dwarf', 12]], { from: [0, 30], spread: [70, 30] }],
    [16.5, 'charge', 0],
    [23, 'say', '“The Eagles! The Eagles are coming!”'],
    [23, 'spawn', 0, [['eagle', 6]], { from: [-390, -230], spread: [120, 80] }],
    [27, 'say', 'And last, alone and in bear’s shape, comes Beorn.'],
    [27, 'spawn', 0, [['beorn-bear', 1, H('Beorn')]], { from: [390, -40] }],
    [30.5, 'slay', 'Bolg', 'Beorn', 'Beorn scatters the bodyguard, and crushes Bolg.'],
    [32, 'rout', 1],
    [40, 'say', 'Victory. But Thorin is mortally wounded, and Fíli and Kíli have fallen defending him.'],
  ] },
  'fall-of-isengard': { sides: ['Ents', 'Isengard'], colors: ['#7a9a3a', '#c9c3b4'], winner: 0, floor: 0.8, script: [
    [0, 'say', '2 March 3019. Saruman has emptied Isengard to make war on Rohan. At dusk, the trees arrive.'],
    [0, 'spawn', 1, [['uruk', 12], ['orc', 18], ['orc-archer', 8]], { at: [0, 100], spread: [230, 60], stance: 'hold' }],
    [2, 'spawn', 0, [['ent', 6], ['ent', 1, H('Treebeard')], ['merry', 1, H('Merry')], ['pippin', 1, H('Pippin')]], { from: [-390, 110], spread: [70, 150] }],
    [3, 'spawn', 0, [['ent', 6]], { from: [390, 130], spread: [70, 150] }],
    [8, 'say', 'The Ents tear down the gates and crumble the ring-wall like bread-crust.'],
    [14, 'say', 'Saruman opens his furnaces. Beechbone is caught in liquid fire, and the Ents go mad with rage.'],
    [14, 'fx', 'fire', { at: [-60, 70], r: 46, life: 8 }], [15, 'fx', 'fire', { at: [80, 90], r: 40, life: 7 }],
    [21, 'say', 'They break the dams, and turn the river Isen into the ring.'],
    [21, 'fx', 'flood', { at: [0, 40], r: 250, drowns: 1 }],
    [30, 'say', 'Isengard is drowned. Orthanc stands alone above the water, with Saruman shut inside.'],
  ] },
  'attack-on-weathertop': { sides: ['Strider and the hobbits', 'The Nine'], colors: [GOOD, '#6a5a8a'], winner: 0, floor: 1, script: [
    [0, 'say', '6 October 3018, night. Five shadows climb the hill toward a small fire in the dell.'],
    [0, 'spawn', 0, [['frodo', 1, H('Frodo')], ['sam', 1, H('Sam')], ['merry', 1, H('Merry')], ['pippin', 1, H('Pippin')]], { at: [0, 70], spread: [60, 20], stance: 'hold' }],
    [0, 'spawn', 0, [['aragorn', 1, H('Strider')]], { at: [-70, 90], stance: 'hold' }],
    [2, 'spawn', 1, [['witch-king', 1, { hero: 'The Witch-king', immortal: true }], ['nazgul', 4, { immortal: true }]], { from: [300, 230], spread: [90, 50] }],
    [10, 'say', 'Frodo puts on the Ring. The pale king springs forward, and stabs him in the shoulder with a Morgul-knife.'],
    [14, 'say', 'Strider leaps out of the dark with a flaming brand in either hand.'],
    [14, 'fx', 'fire', { at: [-20, 78], r: 26, life: 6 }],
    [14.5, 'charge', 0],
    [17, 'rout', 1],
    [23, 'say', 'The Riders draw off to wait. The wound will do their work for them, and Rivendell is a fortnight away.'],
  ] },
  'bridge-of-khazad-dum': { sides: ['The Company', 'Moria'], colors: [GOOD, EVIL], winner: 0, floor: 1, script: [
    [0, 'say', '15 January 3019. Drums in the deep. The Company runs for the Bridge with Orcs behind them, and something worse.'],
    [0, 'spawn', 0, [['aragorn', 1, H('Aragorn')], ['boromir', 1, H('Boromir')], ['legolas', 1, { hero: 'Legolas', ranged: true }], ['gimli', 1, H('Gimli')], ['frodo', 1, H('Frodo')], ['sam', 1, H()], ['merry', 1, H()], ['pippin', 1, H()]], { at: [150, 50], spread: [80, 40], stance: 'hold' }],
    [0, 'spawn', 0, [['gandalf', 1, H('Gandalf')]], { at: [30, 50], stance: 'hold' }],
    [1, 'spawn', 1, [['orc', 24], ['orc-archer', 8], ['troll', 2]], { from: [-390, 50], spread: [80, 130] }],
    [7, 'say', 'The Orcs fall back. A shape of shadow and flame strides over the burning chasm.'],
    [7, 'spawn', 1, [['balrog', 1, { hero: 'Durin’s Bane', immortal: true }]], { from: [-380, 40] }],
    [14, 'say', '“You cannot pass!” Gandalf stands alone in the middle of the narrow span.'],
    [20, 'say', 'The staff breaks the bridge. The Balrog falls, and its whip takes Gandalf with it. “Fly, you fools!”'],
    [20, 'fx', 'fire', { at: [-10, 50], r: 40, life: 3 }],
    [20, 'remove', 'balrog', 'fall'], [20.6, 'remove', 'gandalf', 'fall'],
    [22, 'rout', 0],
    [28, 'say', 'The Company escapes into the sunlight of the Dimrill Dale, without its guide.'],
  ] },
  'scouring-of-the-shire': { sides: ['Hobbits', 'Ruffians'], colors: ['#8ab04a', '#9a8a6a'], winner: 0, script: [
    [0, 'say', '3 November 3019. A hundred ruffians march down the Bywater Road, into a lane with high banks and hobbits behind every hedge.'],
    [0, 'spawn', 0, [['hobbit', 20], ['hobbit', 12, BOW], ['merry', 1, { hero: 'Merry', mount: 'pony' }], ['pippin', 1, H('Pippin')], ['sam', 1, H('Sam')], ['frodo', 1, H('Frodo')]], { at: [-20, 80], spread: [270, 60], stance: 'hold' }],
    [2, 'spawn', 1, [['dunlending', 22], ['man', 8]], { from: [390, 60], spread: [80, 120] }],
    [9, 'say', 'Merry blows the Horn of Rohan. Wagons roll across the road behind the ruffians, and they are shut in.'],
    [9.5, 'charge', 0],
    [15, 'say', 'Merry kills the squint-eyed leader. Pippin brings the Tooks over the hill.'],
    [15, 'spawn', 0, [['hobbit', 16]], { from: [-390, -40], spread: [60, 120] }],
    [22, 'rout', 1],
    [29, 'say', 'Nearly seventy ruffians and nineteen hobbits fall. It is the last battle of the War of the Ring.'],
  ] },
  'death-of-smaug': { sides: ['Lake-town', 'Smaug'], colors: [GOOD, '#c0392b'], winner: 0, floor: 0.55, script: [
    [0, 'say', 'Autumn 2941. A spark of fire in the north, growing: the dragon is coming down the lake.'],
    [0, 'spawn', 0, [['man', 16, BOW], ['man', 1, { hero: 'Bard', ranged: true }]], { at: [0, 80], spread: [220, 40], stance: 'hold' }],
    [2, 'spawn', 1, [['dragon', 1, { hero: 'Smaug', immortal: true }]], { from: [-140, -330] }],
    [8, 'say', 'Smaug sweeps over the town and the thatch goes up. Arrows rattle off his jewelled belly.'],
    [16, 'say', 'A thrush lands on Bard’s shoulder, and tells him where to aim: the hollow of the left breast.'],
    [21, 'slay', 'dragon', 'Bard', 'Bard looses the Black Arrow. Smaug crashes down on the town, and the lake takes him.'],
    [28, 'say', 'The dragon is dead. The news will bring five armies to the Mountain.'],
  ] },
  'battle-of-dagorlad': { sides: ['The Last Alliance', 'Mordor'], colors: ['#8fb7d8', EVIL], winner: 0, script: [
    [0, 'say', 'S.A. 3434. The Last Alliance of Elves and Men comes down out of the north onto the plain before the Black Gate.'],
    [0, 'spawn', 0, [['elf', 18], ['elf-archer', 12], ['elf', 1, H('Gil-galad')], ['elrond', 1, H('Elrond')]], { at: [-230, 20], spread: [100, 170], stance: 'hold' }],
    [0, 'spawn', 0, [['gondor-soldier', 26], ['gondor-soldier', 1, H('Elendil')], ['gondor-soldier', 1, H('Isildur')]], { at: [-220, 190], spread: [110, 130], stance: 'hold' }],
    [0, 'spawn', 1, [['orc', 60], ['orc-archer', 10], ['troll', 4], ['easterling', 12], ['haradrim', 10]], { at: [200, 100], spread: [220, 300], stance: 'hold' }],
    [3.5, 'charge', 0], [3.5, 'charge', 1],
    [11, 'say', 'The Wood-elves charge before the signal and are cut off. Oropher falls, and Amdír of Lórien is driven into the marshes.'],
    [19, 'say', 'Nothing can stand against Aeglos, the spear of Gil-galad, or Narsil, the sword of Elendil.'],
    [19, 'spawn', 1, [['orc', 24], ['uruk', 8]], { from: [390, 120], spread: [60, 200] }],
    [28, 'rout', 1],
    [36, 'say', 'Sauron’s host is broken. The siege of Barad-dûr will last seven years.'],
  ] },
};
})();
