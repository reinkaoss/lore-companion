/* Sprite registry and rasteriser.

   A sprite is one or two standalone SVG strings (frames of a walk or wing-beat cycle), drawn FACING RIGHT.
     SPRITES.define({ frodo: { size: 0.62, frames: [svgA, svgB] }, horse: { size: 1.3, frames: [...], seat: [30, 26] } })
   - size   height of the whole image relative to a standing Man (Man = 1, hobbit about 0.62, troll about 1.9).
   - frames each a complete <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 W H">...</svg>. The figure fills the
            viewBox height and stands on its bottom edge; the foot point is the bottom-centre (W/2, H).
            No ground shadow, no text, no filters, no external references.
   - seat   mounts only: [x, y] in viewBox units where a rider's foot point goes. A mount is drawn IN FRONT of its
            rider, so its body hides the rider's legs.
   - fly    true for things that are drawn above the ground (eagles, fell beasts, the dragon).

   SPRITES.draw(ctx, id, x, y, px, opts) draws with the foot point at (x, y); px is the on-screen height of a Man.
   opts: { flip, frame, mount, alpha }. Returns false while the image is still loading. */
window.SPRITES = (() => {
  const defs = {}, images = new Map();
  const box = (svg) => { const m = /viewBox="\s*[-\d.]+[ ,]+[-\d.]+[ ,]+([\d.]+)[ ,]+([\d.]+)/.exec(svg); return m ? [+m[1], +m[2]] : [64, 64]; };
  function define(map) {
    for (const [id, d] of Object.entries(map)) defs[id] = Object.assign({ size: 1 }, d, { box: box(d.frames[0]) });
  }
  // Each frame is rasterised at a few fixed heights (like mip levels) and scaled down a little when drawn, so zooming
  // the map never waits for new pictures. While a level is still loading, the nearest one that is ready stands in.
  const LEVELS = [12, 16, 24, 32, 48, 64, 96, 128, 192, 256, 384];
  function level(id, f, h) {
    const d = defs[id], key = `${id}|${f}|${h}`;
    let entry = images.get(key);
    if (!entry) {
      entry = { canvas: null };
      images.set(key, entry);
      const img = new Image(), w = Math.max(1, Math.round(h * d.box[0] / d.box[1]));
      img.onload = () => {
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        c.getContext('2d').drawImage(img, 0, 0, w, h);
        entry.canvas = c;
        if (SPRITES.onload) SPRITES.onload(id);
      };
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(d.frames[f]);
    }
    return entry.canvas;
  }
  function image(id, frame, need) {
    const d = defs[id];
    if (!d) return null;
    const f = frame % d.frames.length;
    let i = LEVELS.findIndex((h) => h >= need); if (i < 0) i = LEVELS.length - 1;
    const exact = level(id, f, LEVELS[i]);
    if (exact) return exact;
    for (let k = 1; k < LEVELS.length; k++) for (const j of [i + k, i - k]) {
      const e = j >= 0 && j < LEVELS.length && images.get(`${id}|${f}|${LEVELS[j]}`);
      if (e && e.canvas) return e.canvas;
    }
    return null;
  }
  const DPR = Math.min(2, window.devicePixelRatio || 1);
  function one(ctx, id, x, y, px, flip, frame) {
    const d = defs[id];
    if (!d) return false;
    const hh = px * d.size, w = hh * d.box[0] / d.box[1], c = image(id, frame || 0, hh * DPR);
    if (!c) return false;
    if (flip) { ctx.save(); ctx.translate(x, 0); ctx.scale(-1, 1); ctx.drawImage(c, -w / 2, y - hh, w, hh); ctx.restore(); }
    else ctx.drawImage(c, x - w / 2, y - hh, w, hh);
    return true;
  }
  // Ask for these sprites ahead of time (both frames), at the size a Man of `px` pixels needs.
  function warm(ids, px) { for (const id of ids) if (defs[id]) for (let f = 0; f < defs[id].frames.length; f++) image(id, f, px * defs[id].size * DPR); }
  function draw(ctx, id, x, y, px, opts = {}) {
    const { flip = false, frame = 0, mount = null, alpha = 1 } = opts;
    if (alpha !== 1) ctx.globalAlpha = alpha;
    let ok = true;
    const m = mount && defs[mount];
    if (m && m.seat) {
      // the rider's foot point sits on the mount's seat; the mount is painted over the rider's legs
      const k = px * m.size / m.box[1], dx = (m.seat[0] - m.box[0] / 2) * k * (flip ? -1 : 1), dy = (m.box[1] - m.seat[1]) * k;
      ok = one(ctx, id, x + dx, y - dy, px, flip, 0) && ok;
      ok = one(ctx, mount, x, y, px, flip, frame) && ok;
    } else ok = one(ctx, id, x, y, px, flip, frame);
    if (alpha !== 1) ctx.globalAlpha = 1;
    return ok;
  }
  return { defs, define, draw, warm, has: (id) => !!defs[id], heightOf: (id, px) => (defs[id] ? defs[id].size * px : px), onload: null };
})();
