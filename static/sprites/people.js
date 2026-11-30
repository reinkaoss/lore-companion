/* People sprites: heroes, troops and peoples of Middle-earth, all drawn by one parametric figure generator.

   Style: "storybook miniature". Flat colour plus one darker tone on the side away from the light (upper left),
   warm dark outline, three-quarter side view FACING RIGHT, standing on the bottom edge of a 64-unit-tall viewBox.
   Every id has two frames (a two-pose walk cycle). See core.js for the contract. */
(() => {
  const OUT = '#1c130b', SW = 1.6, rad = Math.PI / 180;
  const SKIN = '#e9bf95', TAN = '#cf9c6c', DARKSKIN = '#8a5a3a', PALE = '#f1d6b6';
  const STEEL = '#b9bec2', IRON = '#5c5e64', GOLD = '#d6a936', WOOD = '#7a5230', LEATHER = '#6b4526', BONE = '#efe8d2';

  const hex2 = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  // the single darker tone of a colour (a touch warmer, as on old paper)
  function dk(c, k = 0.7) {
    const n = parseInt(c.slice(1), 16);
    return '#' + hex2((n >> 16) * k) + hex2(((n >> 8) & 255) * k * 0.97) + hex2((n & 255) * k * 0.92);
  }
  const ell = (x, y, rx, ry = rx) => `M${x - rx},${y}a${rx},${ry} 0 1 0 ${2 * rx},0a${rx},${ry} 0 1 0 ${-2 * rx},0Z`;
  const zigzag = (x0, y0, x1, y1, n, amp) => {
    let d = '';
    for (let i = 1; i <= n * 2; i++) {
      const t = i / (n * 2);
      d += `L${x0 + (x1 - x0) * t},${y0 + (y1 - y0) * t + (i % 2 ? amp : 0) * (i === n * 2 ? 0 : 1)}`;
    }
    return d;
  };

  // ---- a tiny drawing pen: collects SVG, knows the outline colour and how to rim-shade a shape -------------
  function pen(line = OUT) {
    let n = 0;
    const o = [];
    const g = {
      line,
      raw(s) { o.push(s); return g; },
      // filled shape, darker rim on the lower right, outlined
      shape(d, col, opt = {}) {
        const s = opt.s ?? 1.8, id = 'c' + (n++);
        o.push(`<clipPath id="${id}"><path d="${d}"/></clipPath><path d="${d}" fill="${opt.dark || dk(col)}"/>` +
          `<g clip-path="url(#${id})"><path d="${d}" fill="${col}" transform="translate(${-s} ${-s * 0.6})"/></g>` +
          `<path d="${d}" fill="none" stroke="${opt.line || g.line}" stroke-width="${opt.sw ?? SW}"/>`);
        return g;
      },
      flat(d, col, sw = SW) { o.push(`<path d="${d}" fill="${col}" stroke="${g.line}" stroke-width="${sw}"/>`); return g; },
      fill(d, col) { o.push(`<path d="${d}" fill="${col}"/>`); return g; },
      // an outlined thick line through points (limbs, shafts)
      limb(p, w, col) {
        const pt = p.map((q) => q[0] + ',' + q[1]).join(' ');
        o.push(`<polyline points="${pt}" fill="none" stroke="${g.line}" stroke-width="${w + SW * 2}"/><polyline points="${pt}" fill="none" stroke="${col}" stroke-width="${w}"/>`);
        return g;
      },
      cord(d, w, col) {
        o.push(`<path d="${d}" fill="none" stroke="${g.line}" stroke-width="${w + SW * 2}"/><path d="${d}" fill="none" stroke="${col}" stroke-width="${w}"/>`);
        return g;
      },
      stroke(d, col, w = 1.2) { o.push(`<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}"/>`); return g; },
      dot(x, y, r, col, outlined) { o.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="${col}"${outlined ? ` stroke="${g.line}" stroke-width="${SW}"` : ''}/>`); return g; },
      open(x, y, a = 0, extra = '') { o.push(`<g transform="translate(${x} ${y}) rotate(${a})"${extra}>`); return g; },
      close() { o.push('</g>'); return g; },
      svg(W, H = 64, attrs = '') {
        const s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" stroke-linejoin="round" stroke-linecap="round"${attrs}>${o.join('')}</svg>`;
        return s.replace(/-?\d+\.\d{3,}/g, (m) => String(+(+m).toFixed(2)));
      },
    };
    return g;
  }

  // ---- held items: drawn at the hand (origin), pointing up; +x is forward ----------------------------------
  const I = {
    sword: (o = {}) => (g) => {
      const L = o.len || 19, w = o.w || 1.8;
      g.shape(`M${-w},-2.4L${-w},${-L + 3.4}L0,${-L}L${w},${-L + 3.4}L${w},-2.4Z`, o.col || STEEL, { s: 1 });
      g.limb([[-3.6, -2.4], [3.6, -2.4]], 1.3, o.hilt || GOLD);
      g.limb([[0, -1], [0, 2.8]], 1.3, o.grip || '#4a3020');
    },
    scimitar: (o = {}) => (g) => {
      const L = o.len || 18;
      g.shape(`M-1.4,-2.4Q-3,${-L * 0.6} 3.4,${-L}Q5.6,${-L * 0.5} 2.2,-2.4Z`, o.col || STEEL, { s: 1 });
      g.limb([[-3, -2.2], [3.4, -2.2]], 1.3, o.hilt || GOLD);
      g.limb([[0, -1], [0, 2.8]], 1.3, o.grip || '#4a3020');
    },
    // crude notched orc blade
    cleaver: (o = {}) => (g) => {
      const L = o.len || 17;
      g.shape(`M-1.6,-2L-2.2,${-L + 2}L1,${-L}L4.6,${-L + 3.5}L2.6,${-L + 6}L4.2,${-L + 8.5}L1.8,-2Z`, o.col || '#8b8a84', { s: 1 });
      g.limb([[0, -1.6], [0, 2.8]], 1.5, o.grip || '#3a2a20');
    },
    axe: (o = {}) => (g) => {
      const L = o.len || 18, k = o.big || 1;
      g.limb([[0, o.down ?? 6], [0, -L]], 1.6, o.haft || WOOD);
      const blade = (m) => `M${m * 0.7},${-L + 0.6}Q${m * 4.6 * k},${-L - 2.6 * k} ${m * 8.6 * k},${-L - 3.4 * k}Q${m * 6.6 * k},${-L + 3} ${m * 8.6 * k},${-L + 9.4 * k}Q${m * 4.6 * k},${-L + 8.6 * k} ${m * 0.7},${-L + 5.4}Z`;
      if (o.double) g.shape(blade(-1), o.col || STEEL, { s: 0.8 });
      g.shape(blade(1), o.col || STEEL, { s: 1.2 });
    },
    mace: (o = {}) => (g) => {
      const L = o.len || 17, r = o.r || 4;
      g.limb([[0, o.down ?? 4], [0, -L + r]], 1.7, o.haft || IRON);
      let d = '';
      for (let i = 0; i < 16; i++) { const a = i * 22.5 * rad, k = i % 2 ? r * 0.8 : r * 1.55; d += (i ? 'L' : 'M') + (Math.cos(a) * k) + ',' + (-L + Math.sin(a) * k); }
      g.shape(d + 'Z', o.col || IRON, { s: 1 });
    },
    club: (o = {}) => (g) => {
      const L = o.len || 16;
      g.shape(`M-1.1,3L-2.8,${-L + 3}Q-3.4,${-L - 1.6} 0,${-L - 1.6}Q3.4,${-L - 1.6} 2.8,${-L + 3}L1.1,3Z`, o.col || WOOD, { s: 1.2 });
      if (o.spikes) g.stroke(`M-3,${-L + 2}l-2.2,-1.2M3,${-L + 2}l2.2,-1.2M-3,${-L + 6}l-2,-0.4M2.8,${-L + 6}l2,-0.4`, OUT, 1.3);
    },
    bow: (o = {}) => (g) => {
      const L = o.len || 30, t = o.belly || 5;
      g.stroke(`M${-t},${-L / 2}L${-t},${L / 2}`, '#f4ecd4', 0.9);
      g.cord(`M${-t},${-L / 2}C${t * 0.7},${-L * 0.32} ${t * 0.7},${L * 0.32} ${-t},${L / 2}`, 1.4, o.col || '#8a5c30');
    },
    // straight pole that reaches the ground (staff, spear, halberd); top = absolute y of its upper end
    pole: (o = {}) => (g, G, hand) => {
      const up = hand[1] - (o.top ?? 4), down = 62.4 - hand[1];
      g.limb([[0, down], [0, -up]], o.w || 1.7, o.col || WOOD);
      if (o.head) o.head(g, -up);
    },
  };
  const spearHead = (col = STEEL) => (g, y) => g.shape(`M0,${y - 7}L2.6,${y - 1}L0,${y + 1.2}L-2.6,${y - 1}Z`, col, { s: 0.9 });

  // ---- shield emblems ---------------------------------------------------------------------------------------
  const E = {
    tree: (g, x, y, r) => {
      const w = '#f3f0e6';
      g.stroke(`M${x},${y + r * 0.7}L${x},${y - r * 0.2}M${x},${y + r * 0.2}L${x - r * 0.34},${y - r * 0.12}M${x},${y + r * 0.2}L${x + r * 0.34},${y - r * 0.12}`, w, 1.4);
      g.dot(x, y - r * 0.42, r * 0.3, w).dot(x - r * 0.36, y - r * 0.22, r * 0.24, w).dot(x + r * 0.36, y - r * 0.22, r * 0.24, w);
    },
    hand: (g, x, y, r) => {
      const w = '#f1eee4';
      g.fill(ell(x, y + r * 0.28, r * 0.32, r * 0.3), w);
      g.stroke(`M${x - r * 0.26},${y + r * 0.1}L${x - r * 0.3},${y - r * 0.42}M${x - r * 0.08},${y + r * 0.05}L${x - r * 0.09},${y - r * 0.6}M${x + r * 0.1},${y + r * 0.05}L${x + r * 0.12},${y - r * 0.56}M${x + r * 0.27},${y + r * 0.12}L${x + r * 0.33},${y - r * 0.36}M${x - r * 0.28},${y + r * 0.34}L${x - r * 0.6},${y + r * 0.08}`, w, r * 0.17);
    },
    sun: (col = GOLD) => (g, x, y, r) => {
      let d = '';
      for (let i = 0; i < 8; i++) { const a = i * 45 * rad; d += `M${x + Math.cos(a) * r * 0.42 * 0.82},${y + Math.sin(a) * r * 0.42}L${x + Math.cos(a) * r * 0.72 * 0.82},${y + Math.sin(a) * r * 0.72}`; }
      g.stroke(d, col, 1.1).dot(x, y, r * 0.27, col, true);
    },
    serpent: (g, x, y, r) => g.stroke(`M${x + r * 0.05},${y - r * 0.62}Q${x - r * 0.55},${y - r * 0.45} ${x},${y - r * 0.2}Q${x + r * 0.55},${y + r * 0.02} ${x},${y + r * 0.25}Q${x - r * 0.5},${y + r * 0.45} ${x + r * 0.1},${y + r * 0.68}`, '#17120e', 1.6).dot(x + r * 0.12, y - r * 0.62, 1.3, '#17120e'),
    boss: (col = STEEL) => (g, x, y, r) => g.dot(x, y, r * 0.24, col, true),
  };

  // ---- the humanoid -----------------------------------------------------------------------------------------
  function person(p, pose) {
    const g = pen(p.line);
    const W = p.w || 48, cx = W / 2 + (p.dx || 0), s = pose ? -1 : 1;
    const top = 2 + (p.above || 0), h = (63 - top) / (p.heads || 3.3), b = p.build || 1, lean = p.lean || 0;
    const rx = h * 0.46, ry = h * 0.5, hx = cx + 1 + lean, hy = top + ry;
    const ys = top + h * (p.neck || 0.94), Lb = 63 - ys, yh = ys + Lb * (p.torso || 0.46);
    const tcx = cx + lean * 0.45, sw = h * 0.4 * b, hw = h * 0.33 * b, lw = h * 0.24 * Math.sqrt(b) * (p.legW || 1), aw = h * 0.2 * Math.sqrt(b) * (p.armW || 1);
    const La = (yh - ys) * (p.arm || 0.95), stride = p.stride ?? h * 0.3, swing = h * 0.28;
    const nsx = tcx - sw * 0.3, fsx = tcx + sw * 0.5, sy = ys + 2.8;
    const skin = p.skin || SKIN, tunic = p.tunic || '#7a6a50', sleeve = p.bareArms ? skin : (p.sleeve || tunic), legc = p.legs || '#5a4a3a';
    const feet = p.feet || { col: LEATHER }, handc = p.hand || skin;
    const P = (deg, k = 1) => [hx + k * rx * Math.cos(deg * rad), hy - k * ry * Math.sin(deg * rad)];
    const G = { g, W, cx, tcx, s, top, h, rx, ry, hx, hy, ys, yh, Lb, sw, hw, lw, aw, lean, P, skin, pose };
    if (p.alpha) g.raw(`<g opacity="${p.alpha}">`);

    // cloak, hanging behind
    if (p.cloak) {
      const c = p.cloak, yc = ys + Lb * (c.len || 0.8), k = s * 1.3, out = c.wide ?? 4.5;
      const x0 = cx - sw - out - k, x1 = cx + hw + (c.front || 0);
      g.shape(`M${tcx + sw * 0.5},${ys + 0.5}L${tcx - sw + 1},${ys + 0.5}Q${tcx - sw - out - 1.5 - k * 0.5},${(ys + yc) / 2 + 2} ${x0},${yc}` +
        (c.ragged ? zigzag(x0, yc, x1, yc - 1, 4, -3.2) : `Q${cx - 1},${yc + 3} ${x1},${yc - 2}`) + 'Z', c.col, { s: 2.2 });
    }
    if (p.back) p.back(g, G);

    // far arm
    const bob = s * 0.6;
    const arm = (sx, hand, elbow, col, w = aw) => g.limb([[sx, sy], elbow, hand], w, col);
    let farHand = null;
    if (!p.shield || p.far) {
      let hand, elbow;
      if (p.far) {
        hand = [tcx + sw + (p.far.reach ?? 6), ys + (yh - ys) * (p.far.y ?? 0.5) - bob];
        elbow = [(fsx + hand[0]) / 2, hand[1] + 3];
      } else {
        hand = [fsx + s * swing, sy + La];
        elbow = [(fsx + hand[0]) / 2 - 0.6, sy + La * 0.55];
      }
      arm(fsx, hand, elbow, dk(sleeve));
      farHand = () => {
        if (p.far && p.far.item) { g.open(hand[0], hand[1], p.far.ang || 0); p.far.item(g, G, hand); g.close(); }
        g.dot(hand[0], hand[1], aw * 0.56, dk(handc), true);
      };
      if (!p.far) { farHand(); farHand = null; }
    }

    // feet, legs, body
    const foot = (ax, far) => {
      const yT = 58.4, fl = feet.len ?? lw * 0.5 + 3.4, bk = lw / 2 + 0.4, col = feet.bare ? skin : feet.col;
      g.shape(`M${ax - bk},63L${ax - bk},${yT + 1.6}Q${ax - bk},${yT} ${ax},${yT}Q${ax + fl},${yT + 0.6} ${ax + fl + 0.4},63Z`, far ? dk(col) : col, { s: 1 });
      if (feet.hairy) g.stroke(`M${ax - 0.4},${yT + 1.3}l1.6,-1.6M${ax + 1.6},${yT + 1.6}l1.6,-1.5`, feet.hairy, 1.1);
    };
    const shoulders = `M${tcx - sw},${ys + 3.2}Q${tcx - sw},${ys} ${tcx - sw + 3.2},${ys}L${tcx + sw - 3.2},${ys}Q${tcx + sw},${ys} ${tcx + sw},${ys + 3.2}`;
    let BL, BR;   // bottom corners of the body garment
    if (p.robe) {
      const R = p.robe, rw = hw + h * (R.flare ?? 0.28), hem = R.hem ?? 61;
      if (!R.nofeet) { foot(cx + 0.5 - s * stride * 0.75, true); foot(cx + 0.5 + s * stride * 0.75, false); }
      BR = [cx + rw * 0.8 + s * 1.2, hem]; BL = [cx - rw - s * 0.8, hem - 0.6];
      g.shape(`${shoulders}L${BR}` + (R.ragged ? zigzag(BR[0], BR[1], BL[0], BL[1], 4, -3.4) : `Q${cx},${hem + 2.4} ${BL}`) + 'Z', tunic, { s: 2.6 });
    } else {
      const ank = 60.4, hipx = cx + 0.5 + lean * 0.2, cr = p.crouch || 0;
      const leg = (dx, far) => {
        const ax = hipx + dx, knee = [hipx + dx * 0.5 + cr + (dx > 0 ? 1.2 : 0.4), (yh + ank) / 2 - cr * 0.3];
        g.limb([[hipx + (far ? 0.8 : -0.8), yh - 1], knee, [ax, ank]], lw, far ? dk(legc) : legc);
        if (feet.tall) g.limb([[(knee[0] * 1.2 + ax * 0.8) / 2, (knee[1] * 1.2 + ank * 0.8) / 2], [ax, ank]], lw + 0.5, far ? dk(feet.col) : feet.col);
        foot(ax, far);
      };
      leg(-s * stride, true); leg(s * stride, false);
      const tb = yh + (p.skirt ?? Lb * 0.1), fl = p.flare ?? 0.6;
      BR = [cx + hw + fl, tb]; BL = [cx - hw - fl, tb];
      g.shape(`${shoulders}L${BR}Q${cx},${tb + 1.6} ${BL}Z`, tunic, { s: 2.4 });
      if (p.trim) g.stroke(`M${BL[0] + 1},${tb - 1.3}Q${cx},${tb + 0.3} ${BR[0] - 1},${tb - 1.3}`, p.trim, 1.5);
    }
    const edge = (y) => { const t = (y - ys - 3.2) / (BL[1] - ys - 3.2); return [tcx - sw + (BL[0] - tcx + sw) * t, tcx + sw + (BR[0] - tcx - sw) * t]; };
    G.edge = edge;
    if (p.chest) p.chest(g, G);
    if (p.belt) {
      const yb = yh - 1.4, [xl, xr] = edge(yb);
      g.raw(`<path d="M${xl + 0.7},${yb}Q${cx},${yb + 1.2} ${xr - 0.7},${yb}" fill="none" stroke="${p.belt}" stroke-width="2.2" stroke-linecap="butt"/>`);
      if (p.buckle) g.dot(cx + hw * 0.35, yb + 0.6, 1.2, p.buckle);
    }
    if (p.cloak && !p.cloak.noCollar) {
      g.cord(`M${tcx - sw + 0.6},${ys + 1.6}Q${tcx},${ys + 3.6} ${tcx + sw - 0.8},${ys + 1.8}`, 2, p.cloak.col);
      if (p.cloak.brooch) g.dot(tcx + sw * 0.5, ys + 2.6, 1.5, p.cloak.brooch, true);
    }
    if (p.mid) p.mid(g, G);

    // long hair falls down the back
    const hair = p.hair;
    if (hair && hair.len) {
      const ye = ys + hair.len * h;
      g.shape(`M${P(95, 1.07)}A${rx * 1.07},${ry * 1.07} 0 0 0 ${P(190, 1.07)}Q${hx - rx * 1.4},${(hy + ye) / 2} ${hx - rx * 1.05 - s * 0.5},${ye}Q${hx - rx * 0.5},${ye + 1.6} ${hx - rx * 0.1},${ye - 1.2}L${hx},${hy}Z`, hair.col, { s: 1.6 });
    }
    if (farHand) farHand();
    if (p.shield) shield(G, p.shield);

    // head
    const face = p.face || skin;
    if (p.earBack) p.earBack(g, G);
    if (!p.noface && !p.nonose && !p.beard) g.dot(hx + rx * 0.97, hy + ry * 0.36, h * 0.075, face, true);
    g.shape(ell(hx, hy, rx, ry), face, { s: 1.5 });
    if (hair && hair.style !== 'none') hairCap(G, hair);
    if (p.beard) { beard(G, p.beard); g.dot(hx + rx * 0.95, hy + ry * 0.36, h * 0.08, face, true); }
    if (!p.noface) {
      const er = Math.max(1.1, h * 0.068), ey = hy + ry * (p.eyeY ?? 0.12);
      g.dot(hx + rx * 0.36, ey, er, p.eye || OUT).dot(hx + rx * 0.8, ey, er * 0.92, p.eye || OUT);
    }
    if (p.ear) {
      const ec = p.ear === true ? skin : p.ear, k = p.earSize || 1;
      g.shape(`M${hx - rx * 0.05},${hy + ry * 0.3}Q${hx - rx * 0.45 * k},${hy - ry * 0.1} ${hx - rx * (0.45 + 0.5 * k)},${hy - ry * (0.1 + 0.55 * k)}Q${hx - rx * 0.1},${hy - ry * 0.35} ${hx + rx * 0.08},${hy + ry * 0.02}Z`, ec, { s: 0.8 });
    }
    if (p.hat) HAT[p.hat.type](G, p.hat);

    // near arm and what it carries
    {
      const n = p.near;
      let hand, elbow;
      if (!n) { hand = [nsx - s * swing, sy + La]; elbow = [(nsx + hand[0]) / 2 - 0.8, sy + La * 0.55]; }
      else if (n.pose === 'back') { hand = [tcx - sw - (n.reach ?? 2), yh - 2.5 + bob]; elbow = [(nsx + hand[0]) / 2 - 1, (sy + hand[1]) / 2 + 1]; }
      else if (n.pose === 'up') { hand = [hx + rx + (n.reach ?? 3), ys - 1 + (n.y || 0) + bob]; elbow = [tcx + sw * 0.55, ys + 8]; }
      else { hand = [tcx + sw + (n.reach ?? 2.5), ys + (yh - ys) * (n.y ?? 0.6) + bob]; elbow = [nsx + 0.6, hand[1] + 2.4]; }
      if (n && n.item && n.under) { g.open(hand[0], hand[1], n.ang || 0); n.item(g, G, hand); g.close(); }
      arm(nsx, hand, elbow, sleeve);
      if (n && n.item && !n.under) { g.open(hand[0], hand[1], n.ang || 0); n.item(g, G, hand); g.close(); }
      g.dot(hand[0], hand[1], aw * 0.58, handc, true);
      G.hand = hand;
    }
    if (p.front) p.front(g, G);
    if (p.alpha) g.raw('</g>');
    return g.svg(W);
  }

  function hairCap(G, hair) {
    const { g, hx, hy, rx, ry, P } = G, k = hair.k || 1.07;
    const inner = `Q${hx - rx * 0.6},${hy + ry * 0.4} ${hx - rx * 0.2},${hy + ry * 0.05}Q${hx + rx * 0.05},${hy - ry * 0.5} ${hx + rx * 0.5},${hy - ry * 0.52}Q${hx + rx * 0.72},${hy - ry * 0.6} `;
    if (hair.style === 'curly') {
      const a0 = 38, a1 = 214, n = 7;
      let d = `M${P(a0, 1.02)}`;
      for (let i = 0; i < n; i++) d += `Q${P(a0 + (a1 - a0) * (i + 0.5) / n, 1.38)} ${P(a0 + (a1 - a0) * (i + 1) / n, 1.03)}`;
      g.shape(d + inner + P(a0, 1.02) + 'Z', hair.col, { s: 1.4 });
    } else if (hair.style === 'wisps') {
      g.stroke(`M${P(120, 1)}Q${P(150, 1.25)} ${P(175, 1.2)}M${P(100, 1)}Q${P(125, 1.3)} ${P(150, 1.28)}M${P(80, 1)}Q${P(95, 1.25)} ${P(118, 1.3)}`, hair.col, 1.3);
    } else if (hair.style === 'bald') {
      /* nothing */
    } else g.shape(`M${P(46, k)}A${rx * k},${ry * k} 0 0 0 ${P(208, k)}${inner}${P(46, k)}Z`, hair.col, { s: 1.4 });
  }

  function beard(G, bd) {
    const { g, hx, hy, rx, ry, h } = G, L = (bd.len ?? 0.5) * h, yb = hy + ry + L;
    let d;
    if (bd.style === 'big') d = `M${hx - rx * 0.55},${hy + ry * 0.3}Q${hx + rx * 0.3},${hy + ry * 0.6} ${hx + rx * 1.06},${hy + ry * 0.36}Q${hx + rx * 1.55},${hy + ry * 1.3} ${hx + rx * 0.55},${yb}Q${hx - rx * 1.0},${hy + ry * 1.7} ${hx - rx * 0.55},${hy + ry * 0.3}Z`;
    else if (bd.style === 'short') d = `M${hx - rx * 0.2},${hy + ry * 0.5}Q${hx + rx * 0.3},${hy + ry * 0.86} ${hx + rx * 0.9},${hy + ry * 0.62}Q${hx + rx * 0.9},${hy + ry * 1.1} ${hx + rx * 0.3},${hy + ry * 1.1}Q${hx - rx * 0.4},${hy + ry * 1.0} ${hx - rx * 0.2},${hy + ry * 0.5}Z`;
    else d = `M${hx - rx * 0.15},${hy + ry * 0.5}Q${hx + rx * 0.45},${hy + ry * 0.78} ${hx + rx * 1.0},${hy + ry * 0.56}Q${hx + rx * 1.25},${hy + ry * 1.25} ${hx + rx * 0.5},${yb}Q${hx - rx * 0.45},${hy + ry * 1.35} ${hx - rx * 0.15},${hy + ry * 0.5}Z`;
    g.shape(d, bd.col, { s: 1.5 });
    if (bd.streak) g.stroke(`M${hx + rx * 0.45},${hy + ry * 0.8}L${hx + rx * 0.45},${yb - 2.5}`, bd.streak, 1.6);
  }

  function shield(G, o) {
    const { g, tcx, sw, ys, yh, h } = G, x = tcx + sw * (o.dx ?? 0.75), y = ys + (yh - ys) * (o.dy ?? 0.62), r = o.r || h * 0.44, ex = r * 0.82;
    const rim = o.rim || dk(o.col, 0.8);
    if (o.type === 'kite') {
      const d = (k) => `M${x - ex * k},${y - r * 0.85 * k}Q${x},${y - r * 1.25 * k} ${x + ex * k},${y - r * 0.85 * k}Q${x + ex * 1.05 * k},${y + r * 0.5 * k} ${x},${y + r * 1.5 * k}Q${x - ex * 1.05 * k},${y + r * 0.5 * k} ${x - ex * k},${y - r * 0.85 * k}Z`;
      g.shape(d(1), rim, { s: 1 }); g.fill(d(0.78), o.col);
    } else {
      g.shape(ell(x, y, ex, r), rim, { s: 1 }); g.fill(ell(x, y, ex - 1.5, r - 1.6), o.col);
    }
    if (o.emblem) o.emblem(g, x, y, r);
  }

  const HAT = {
    wizard(G, o) {
      const { g, hx, hy, rx, ry, h } = G, by = hy - ry * 0.42, ty = o.tip ?? 2.8;
      g.open(hx - 0.6, by, -7).shape(ell(0, 0, rx * 1.78, h * 0.15), o.col, { s: 1.4 }).close();
      g.shape(`M${hx - rx * 1.0},${by - 1.6}Q${hx - rx * 0.35},${ty + (by - ty) * 0.42} ${hx - rx * 0.95},${ty + 0.6}Q${hx + rx * 0.5},${ty + (by - ty) * 0.3} ${hx + rx * 0.98},${by - 3}Q${hx + rx * 0.1},${by + 1.6} ${hx - rx * 1.0},${by - 1.6}Z`, o.col, { s: 2 });
    },
    hood(G, o) {
      const { g, hx, hy, rx, ry, tcx, sw, ys, P } = G, k = o.k || 1.16;
      g.shape(`M${P(52, k)}A${rx * k},${ry * k} 0 0 0 ${P(195, k)}L${tcx - sw - 0.4},${ys + 3.6}L${hx + rx * 0.2},${ys + 4.2}Q${hx + rx * 0.8},${hy + ry * 1.1} ${hx + rx * 0.58},${hy + ry * 0.72}` +
        `Q${hx - rx * (o.deep ?? 0.2)},${hy + ry * 0.2} ${hx + rx * 0.3},${hy - ry * 0.52}Q${hx + rx * 0.62},${hy - ry * 0.82} ${P(52, k)}Z`, o.col, { s: 1.8 });
    },
    helm(G, o) {
      const { g, hx, hy, rx, ry, top, P } = G, k = 1.09, col = o.col || STEEL, crown = hy - ry * k;
      if (o.crest === 'tail') g.shape(`M${hx - 1.2},${crown + 1}Q${hx - 0.5},${top - (o.rise ?? 5)} ${hx - rx * 0.9},${top - (o.rise ?? 5) + 1}Q${hx - rx * 2.5},${hy - ry * 0.9} ${hx - rx * 1.9},${hy + ry * 1.5}Q${hx - rx * 1.3},${hy + ry * 0.2} ${hx - rx * 0.4},${hy - ry * 0.85}Z`, o.crestCol || BONE, { s: 1.3 });
      if (o.crest === 'ridge') g.shape(`M${P(40, 1.05)}Q${P(95, 1.6)} ${P(165, 1.1)}Q${P(100, 1.05)} ${P(40, 1.05)}Z`, o.crestCol || dk(col), { s: 1 });
      if (o.crest === 'spike') g.shape(`M${hx - 2},${crown + 1.5}L${hx - 0.3},${top - (o.rise ?? 5)}L${hx + 1.8},${crown + 1.5}Z`, col, { s: 0.8 });
      if (o.crest === 'fin') g.shape(`M${P(58, 1.03)}L${P(88, 1.5)}L${P(150, 1.36)}L${P(162, 1.03)}Z`, o.crestCol || col, { s: 1 });
      const back = o.neck ? `L${hx - rx * 1.15},${hy + ry * 1.0}L${hx - rx * 0.3},${hy + ry * 0.9}` : `L${hx - rx * 0.3},${hy + ry * 0.42}`;
      g.shape(`M${P(11, k)}A${rx * k},${ry * k} 0 0 0 ${P(200, k)}${back}L${hx - rx * 0.12},${hy - ry * 0.2}Z`, col, { s: 1.7 });
      if (o.cheek) g.shape(`M${hx - rx * 0.32},${hy + ry * 0.3}L${hx - rx * 0.12},${hy - ry * 0.2}L${hx + rx * 0.22},${hy - ry * 0.2}Q${hx + rx * 0.2},${hy + ry * 0.7} ${hx - rx * 0.1},${hy + ry * 0.98}Z`, col, { s: 0.9 });
      if (o.nasal) g.flat(`M${hx + rx * 0.5},${hy - ry * 0.2}l0,${ry * 0.56}l${rx * 0.2},0l0,${-ry * 0.56}Z`, col, 1.2);
      if (o.band) g.stroke(`M${hx - rx * 0.1},${hy - ry * 0.32}L${P(11, 0.98)[0]},${hy - ry * 0.32}`, o.band, 1.5);
    },
    crown(G, o) {
      const { g, hx, hy, rx, ry, h } = G, y0 = hy - ry * 0.56, x0 = hx - rx * 0.93, x1 = hx + rx * 0.96, n = o.n || 4, hg = h * (o.h || 0.3), dx = (x1 - x0) / (n - 1);
      let d = `M${x0},${y0 + 1.6}L${x0 - (o.splay || 0)},${y0 - hg}`;
      for (let i = 1; i < n; i++) d += `L${x0 + dx * (i - 0.5)},${y0 - hg * 0.3}L${x0 + dx * i + (i === n - 1 ? (o.splay || 0) : 0)},${y0 - hg * (i % 2 && o.uneven ? 1.25 : 1)}`;
      g.shape(d + `L${x1},${y0 + 1.6}Q${hx},${y0 + 3.8} ${x0},${y0 + 1.6}Z`, o.col || GOLD, { s: 1.2 });
    },
    circlet(G, o) {
      const { g, hx, hy, rx, ry } = G;
      const d = `M${hx - rx * 0.96},${hy - ry * 0.34}Q${hx},${hy - ry * 0.56} ${hx + rx * 0.88},${hy - ry * 0.52}`;
      g.stroke(d, g.line, 2.5).stroke(d, o.col || GOLD, 1.1);
      if (o.gem) g.dot(hx + rx * 0.66, hy - ry * 0.56, 1.1, o.gem, true);
    },
    cap(G, o) { hairCap(G, { col: o.col, k: o.k || 1.13 }); },
    bandana(G, o) {
      const { g, hx, hy, rx, ry, P, s } = G;
      g.shape(`M${P(170, 1.1)}Q${hx - rx * 1.9},${hy - ry * 0.1 + s} ${hx - rx * 1.7},${hy + ry * 0.75}Q${hx - rx * 1.3},${hy + ry * 0.2} ${P(185, 1.05)}Z`, o.col, { s: 1 });
      g.shape(`M${P(18, 1.08)}A${rx * 1.08},${ry * 1.08} 0 0 0 ${P(185, 1.08)}Q${hx - rx * 0.2},${hy - ry * 0.55} ${P(18, 1.08)}Z`, o.col, { s: 1.4 });
    },
    turban(G, o) {
      const { g, hx, hy, rx, ry, P, ys } = G, k = 1.22;
      g.shape(`M${P(150, 1.1)}Q${hx - rx * 1.6},${hy + ry * 0.4} ${hx - rx * 1.2},${ys + 5}L${hx - rx * 0.3},${ys + 4}L${hx - rx * 0.2},${hy}Z`, o.col, { s: 1.4 });
      g.shape(`M${P(14, k)}A${rx * k},${ry * k} 0 0 0 ${P(192, k)}Q${hx - rx * 0.3},${hy - ry * 0.05} ${hx + rx * 0.1},${hy - ry * 0.35}Q${hx + rx * 0.6},${hy - ry * 0.5} ${P(14, k)}Z`, o.col, { s: 1.8 });
      g.stroke(`M${P(150, 1.1)}Q${hx},${hy - ry * 1.0} ${P(30, 1.12)}M${P(120, 1.18)}Q${hx + rx * 0.2},${hy - ry * 1.2} ${P(50, 1.18)}`, dk(o.col), 1.1);
      if (o.gem) g.dot(hx + rx * 0.72, hy - ry * 0.62, 1.5, o.gem, true);
      if (o.veil) g.shape(`M${hx + rx * 0.05},${hy + ry * 0.36}Q${hx + rx * 0.6},${hy + ry * 0.5} ${hx + rx * 1.03},${hy + ry * 0.34}Q${hx + rx * 1.05},${hy + ry * 1.15} ${hx + rx * 0.3},${hy + ry * 1.2}Q${hx - rx * 0.2},${hy + ry * 0.9} ${hx + rx * 0.05},${hy + ry * 0.36}Z`, o.veil, { s: 1.2 });
    },
    // Tom Bombadil's battered tall hat with a long feather
    feather(G, o) {
      const { g, hx, hy, rx, ry, h, top } = G, by = hy - ry * 0.45, ty = top - (o.rise ?? 5);
      g.shape(`M${hx - rx * 0.2},${by - 3}Q${hx - rx * 1.3},${ty + 2} ${hx - rx * 2.1},${ty - 0.5}Q${hx - rx * 1.7},${ty + 7} ${hx - rx * 0.5},${by - 1}Z`, o.feather || '#3f78b0', { s: 1.2 });
      g.open(hx - 0.4, by, -5).shape(ell(0, 0, rx * 1.55, h * 0.13), o.col, { s: 1.4 }).close();
      g.shape(`M${hx - rx * 0.9},${by - 1.2}Q${hx - rx * 1.0},${ty + 2} ${hx - rx * 0.4},${ty + 2.4}Q${hx + rx * 0.3},${ty + 1} ${hx + rx * 0.7},${ty + 3.4}Q${hx + rx * 0.95},${by - 5} ${hx + rx * 0.9},${by - 2.6}Q${hx},${by + 1.4} ${hx - rx * 0.9},${by - 1.2}Z`, o.col, { s: 1.8 });
      g.stroke(`M${hx - rx * 0.9},${by - 2.6}Q${hx},${by - 0.2} ${hx + rx * 0.9},${by - 4}`, o.band || '#3a2a1c', 1.5);
    },
  };

  const make = (p) => ({ size: p.size ?? +((p.body || 1) * 61 / (61 - (p.above || 0))).toFixed(2), frames: [person(p, 0), person(p, 1)] });
  const mix = (...a) => Object.assign({}, ...a);

  // ---- body types ---------------------------------------------------------------------------------------------
  const MAN = { heads: 3.3, body: 1, feet: { col: LEATHER, tall: true } };
  const HOBBIT = { heads: 2.55, torso: 0.5, body: 0.6, above: 2, feet: { bare: true, hairy: '#5a3a22', len: 6.2 }, stride: 5 };
  const DWARF = { heads: 2.7, torso: 0.54, build: 1.28, body: 0.72, w: 60, feet: { col: '#4a3626', tall: true } };
  const ELF = { heads: 3.6, build: 0.92, body: 1.05, ear: true, feet: { col: '#6a5a3c', tall: true } };
  const ORC = { heads: 3.0, build: 1.12, lean: 3, neck: 0.84, crouch: 1.4, arm: 1.12, body: 0.88, ear: true, earSize: 1.2, eye: '#f2d95c', feet: { bare: true, len: 5 } };

  const hobbit = (o) => make(mix(HOBBIT, o));
  const D = {};

  // ---- heroes ---------------------------------------------------------------------------------------------------
  D.frodo = hobbit({
    hair: { style: 'curly', col: '#4a2e1c' }, tunic: '#8a4a34', sleeve: '#e6dcc4', legs: '#5d4a34', belt: '#3a2a1c',
    cloak: { col: '#7f8c74', brooch: '#4f8a3c', len: 0.72 },
    near: { pose: 'fwd', item: I.sword({ len: 15, col: '#c4e4ee', hilt: '#c9a23a' }), ang: 28, y: 0.55 },
  });
  D.sam = hobbit({
    build: 1.14, hair: { style: 'curly', col: '#b88a48' }, tunic: '#6f7d48', sleeve: '#d9cfb4', legs: '#7a5a38', belt: '#4a3422',
    back: (g, G) => {
      const { tcx, sw, ys, yh, s } = G, x = tcx - sw - 6.5, y = ys - 1;
      g.shape(`M${x},${y + 4}Q${x},${y + 1} ${x + 3},${y + 1}L${x + 10},${y + 1}L${x + 10},${yh - 1}L${x + 2},${yh - 1}Q${x - 0.5},${yh - 1} ${x - 0.5},${yh - 4}Z`, '#8a6a42', { s: 1.6 });
      g.limb([[x + 0.5, y - 0.5], [x + 9, y - 0.5]], 3.4, '#b8a070');
      g.cord(`M${x + 1},${yh + 2.4 + s * 0.4}l-2.6,3.6`, 1.2, IRON);
      g.dot(x + 1.2, yh + 1.4 + s * 0.4, 3.5, '#4a4a4e', true);
    },
    near: { pose: 'fwd', item: I.pole({ top: 22, col: '#8a6238', w: 1.6 }), y: 0.6, reach: 3.5 },
  });
  D.merry = hobbit({
    hair: { style: 'curly', col: '#9a6a38' }, tunic: '#cfa93e', sleeve: '#e6dcc4', legs: '#5f5140', belt: '#4a3422',
    cloak: { col: '#4f6f40', brooch: GOLD, len: 0.72 },
    front: (g, G) => { const { cx, yh, hw } = G; g.shape(`M${cx - hw + 1},${yh - 0.5}Q${cx - 1},${yh + 5} ${cx + hw + 2.5},${yh + 0.5}Q${cx + 1},${yh + 2} ${cx - hw + 0.4},${yh - 2.6}Z`, BONE, { s: 0.8 }); },
  });
  D.pippin = hobbit({
    hair: { style: 'curly', col: '#a87840' }, tunic: '#44607e', sleeve: '#44607e', legs: '#6b5a45', belt: '#2e2620',
    cloak: { col: '#8d918c', len: 0.72, noCollar: true },
    mid: (g, G) => { const { tcx, sw, ys, s } = G; g.cord(`M${tcx - sw + 1},${ys + 1.8}Q${tcx},${ys + 4} ${tcx + sw - 1},${ys + 2}`, 2.6, '#a83a30'); g.limb([[tcx - sw + 1.5, ys + 2.5], [tcx - sw - 1.5 - s, ys + 10]], 2.2, '#a83a30'); },
  });
  D.bilbo = hobbit({
    hair: { style: 'curly', col: '#6a4428' }, tunic: '#8e3028', sleeve: '#e6dcc4', legs: '#5f6b3c', belt: null,
    chest: (g, G) => { const { tcx, ys, yh } = G; for (let i = 0; i < 3; i++) g.dot(tcx + 3.2, ys + 5 + i * (yh - ys - 6) / 2.4, 1, GOLD); },
    near: { pose: 'fwd', item: I.pole({ top: 20, col: '#7a5230', w: 1.6 }), y: 0.62, reach: 3.5 },
  });

  const wizardStaff = (col, knob) => I.pole({ top: 7, col, w: 1.9, head: (g, y) => knob(g, y) });
  D.gandalf = make(mix(MAN, {
    heads: 3.35, above: 11, body: 0.95, robe: { flare: 0.3 }, tunic: '#8f9192', sleeve: '#8f9192', armW: 1.2, feet: { col: '#2c2622' }, belt: '#5a5650',
    hair: { style: 'short', col: '#cfd0cb', len: 0.45 }, beard: { style: 'long', col: '#dcdcd4', len: 0.78 },
    cloak: { col: '#74777a', len: 0.84, noCollar: true }, hat: { type: 'wizard', col: '#6c7684' },
    mid: (g, G) => { const { tcx, sw, ys } = G; g.cord(`M${tcx - sw + 1},${ys + 1.8}Q${tcx},${ys + 4} ${tcx + sw - 1},${ys + 2}`, 2.2, '#c9ccd0'); },
    near: { pose: 'fwd', y: 0.5, reach: 4, item: wizardStaff('#7a5a38', (g, y) => g.cord(`M0,${y}q-0.4,-4 2.8,-4.6q3.4,0.2 2.4,3.2`, 1.9, '#7a5a38')) },
  }));
  D['gandalf-white'] = make(mix(MAN, {
    heads: 3.35, above: 5, body: 0.98, robe: { flare: 0.3 }, tunic: '#f1ecdd', sleeve: '#f1ecdd', armW: 1.2, feet: { col: '#b9ad94' }, belt: '#c9c3ad',
    hair: { style: 'short', col: '#f7f5ee', len: 0.6 }, beard: { style: 'long', col: '#f7f5ee', len: 0.7 },
    cloak: { col: '#dcd6c4', len: 0.86 },
    near: { pose: 'fwd', y: 0.5, reach: 4, item: wizardStaff('#f1ecdd', (g, y) => g.shape(`M0,${y + 1}L-2.6,${y - 3}L0,${y - 7.4}L2.6,${y - 3}Z`, '#fdfbf0', { s: 0.8 })) },
  }));
  D.saruman = make(mix(MAN, {
    heads: 3.6, above: 5, body: 1.04, robe: { flare: 0.26 }, tunic: '#dfe0dc', sleeve: '#dfe0dc', armW: 1.2, feet: { col: '#3a3632' }, belt: '#8a8c8c',
    hair: { style: 'short', col: '#e9e9e4', len: 0.9 }, beard: { style: 'long', col: '#e9e9e4', len: 0.62, streak: '#3a3632' },
    chest: (g, G) => { const { tcx, sw, ys } = G; g.stroke(`M${tcx - sw + 2},${ys + 2}Q${tcx},${ys + 5} ${tcx + sw - 2},${ys + 2.4}`, '#3a3632', 1.6); },
    near: { pose: 'fwd', y: 0.5, reach: 4, item: wizardStaff('#26221f', (g, y) => { g.stroke(`M-2.8,${y - 5.5}L-1.6,${y}M2.8,${y - 5.5}L1.6,${y}M0,${y - 6.5}L0,${y}`, OUT, 3).stroke(`M-2.8,${y - 5.5}L-1.6,${y}M2.8,${y - 5.5}L1.6,${y}`, '#3a3632', 1.2); g.dot(0, y - 3.2, 2, '#f4f2e8', true); }) },
  }));

  D.aragorn = make(mix(MAN, {
    hair: { style: 'short', col: '#3a2a1e', len: 0.3 }, beard: { style: 'short', col: '#4a382a' }, tunic: '#4d4438', legs: '#3f352c', belt: '#2a2018', buckle: STEEL,
    cloak: { col: '#56634a', brooch: STEEL, len: 0.82 }, feet: { col: '#5a3d26', tall: true }, w: 56,
    near: { pose: 'fwd', item: I.sword({ len: 24, w: 1.9 }), ang: 32, y: 0.55 },
  }));
  D.legolas = make(mix(ELF, {
    skin: PALE, hair: { style: 'short', col: '#ecd68a', len: 0.75 }, tunic: '#6f8a4c', legs: '#6a6046', belt: '#4a3a26', w: 56,
    cloak: { col: '#8a9a80', brooch: '#4f8a3c', len: 0.7 },
    back: quiver('#7a5a36', '#f1ecdd'),
    far: { item: I.bow({ len: 34, col: '#9a6e3a' }), y: 0.5 },
  }));
  D.gimli = make(mix(DWARF, {
    hair: { style: 'short', col: '#9a4a26', len: 0.25 }, beard: { style: 'big', col: '#a8522a', len: 0.62 }, tunic: '#7a3e2c', sleeve: '#8f9498', legs: '#4f4034', belt: '#2e241c', buckle: GOLD,
    hat: { type: 'helm', col: '#8f9498', nasal: true, crest: 'ridge', crestCol: '#c9a23a', band: '#c9a23a' }, above: 2,
    near: { pose: 'fwd', item: I.axe({ len: 19, double: true, big: 1.05 }), ang: 12, y: 0.62, reach: 3 },
  }));
  D.boromir = make(mix(MAN, {
    hair: { style: 'short', col: '#8a6238', len: 0.3 }, beard: { style: 'short', col: '#8a6238' }, tunic: '#70302a', sleeve: '#3a3634', legs: '#33302e', trim: GOLD, skirt: 5,
    cloak: { col: '#3f3b3c', len: 0.8, brooch: STEEL }, w: 56,
    shield: { col: '#6a4a30', rim: STEEL, emblem: E.boss(STEEL), r: 9 },
    near: { pose: 'back', item: I.sword({ len: 22 }), ang: -14, reach: 2.5 },
    front: (g, G) => { const { cx, yh, hw } = G; g.shape(`M${cx - hw - 3},${yh - 3}Q${cx - hw - 1},${yh + 6} ${cx + 3},${yh + 4.5}Q${cx - 2},${yh + 3.6} ${cx - hw + 0.5},${yh - 4.4}Z`, BONE, { s: 0.9 }); g.stroke(`M${cx - hw - 1.6},${yh - 3.6}L${cx - 2},${G.ys + 2}`, '#2a2018', 1); },
  }));
  D.thorin = make(mix(DWARF, {
    hair: { style: 'short', col: '#2e2826', len: 0.4 }, beard: { style: 'big', col: '#34302e', len: 0.6, streak: '#8a8a88' }, tunic: '#3f5f8a', sleeve: '#8f9498', legs: '#3a342e', belt: GOLD, above: 3,
    cloak: { col: '#4a78a8', len: 0.8, brooch: GOLD }, hat: { type: 'crown', col: GOLD, n: 4, h: 0.26 },
    near: { pose: 'back', item: I.sword({ len: 19, col: '#cfe0e6' }), ang: -12, reach: 2 },
    front: (g, G) => {
      const { tcx, sw, ys, yh } = G, x = tcx + sw * 0.8, y = ys + (yh - ys) * 0.55;
      g.open(x, y, 14);
      g.shape('M-3.4,-10Q-4.4,0 -3,10Q0,11.4 3,10Q4.4,0 3.4,-10Q0,-11.4 -3.4,-10Z', '#8a6238', { s: 1.4 });
      g.stroke('M-1,-7Q-1.8,0 -0.6,7M1.6,-4Q1,1 1.8,5', '#5a3d22', 0.9);
      g.limb([[3, -5], [7, -9]], 1.4, '#6a4a2a');
      g.shape('M6,-8Q8,-14 12,-11Q11,-7 6,-8Z', '#5f8a3c', { s: 0.7 }).shape('M2.6,-10Q2,-15 6,-15.4Q7,-11.4 2.6,-10Z', '#6f9a44', { s: 0.7 });
      g.close();
    },
  }));

  D.elrond = make(mix(ELF, {
    skin: PALE, robe: { flare: 0.26 }, tunic: '#7a3f34', sleeve: '#7a3f34', armW: 1.2, belt: GOLD, feet: { col: '#4a3626' },
    hair: { style: 'short', col: '#2e2420', len: 0.7 }, hat: { type: 'circlet', col: '#d9dcdc', gem: '#8fc0d8' },
    cloak: { col: '#b08a44', len: 0.86, brooch: '#d9dcdc' },
  }));
  D.galadriel = make(mix(ELF, {
    skin: PALE, robe: { flare: 0.3 }, tunic: '#f3efe2', sleeve: '#f3efe2', armW: 1.15, belt: '#d9c98a', feet: { col: '#d9d2bc' },
    hair: { style: 'short', col: '#edc95a', len: 1.25 }, hat: { type: 'circlet', col: '#d9dcdc', gem: '#f7f5ee' },
  }));
  D.theoden = make(mix(MAN, {
    hair: { style: 'short', col: '#ebe7da', len: 0.5 }, beard: { style: 'long', col: '#ebe7da', len: 0.3 }, tunic: '#c9a23c', sleeve: '#3f6b3c', legs: '#4a4034', trim: '#3f6b3c', skirt: 6, belt: '#6a3a24', buckle: GOLD, above: 3,
    cloak: { col: '#3f6b3c', len: 0.84, brooch: GOLD }, hat: { type: 'crown', col: GOLD, n: 5, h: 0.24 }, w: 56,
    near: { pose: 'fwd', item: I.sword({ len: 23, hilt: GOLD }), ang: 26, y: 0.52 },
  }));
  D.eowyn = make(mix(MAN, {
    heads: 3.4, build: 0.9, body: 0.95, robe: { flare: 0.3 }, tunic: '#efe9d8', sleeve: '#efe9d8', feet: { col: '#6a4a30' }, belt: '#7a5230',
    hair: { style: 'short', col: '#e8cc74', len: 1.0 }, w: 56,
    chest: (g, G) => { const { tcx, sw, ys, yh, edge } = G, y = yh - 2.4, [xl, xr] = edge(y); g.shape(`M${tcx - sw + 0.6},${ys + 4}Q${tcx},${ys + 1.5} ${tcx + sw - 0.6},${ys + 4}L${xr - 0.4},${y}L${xl + 0.4},${y}Z`, '#8a6238', { s: 1.4 }); },
    cloak: { col: '#4a7040', len: 0.8, noCollar: true },
    shield: { col: '#3f6b3c', rim: '#e9e2c8', emblem: E.sun(GOLD), r: 8.2 },
    near: { pose: 'back', item: I.sword({ len: 21 }), ang: -12, reach: 2.5 },
  }));
  D.faramir = make(mix(MAN, {
    hair: { style: 'short', col: '#33261e', len: 0.3 }, tunic: '#5c5a3a', sleeve: '#5c5a3a', legs: '#4a4034', belt: '#2e241c', buckle: STEEL, w: 56,
    cloak: { col: '#567040', len: 0.84, brooch: STEEL }, back: quiver('#5a4028', '#f1ecdd'),
    far: { item: I.bow({ len: 34, col: '#6a4a2a' }), y: 0.5 },
    mid: (g, G) => { const { tcx, sw, ys } = G; g.shape(`M${tcx - sw - 1},${ys + 5}Q${tcx - sw - 3},${ys - 1.5} ${tcx - sw + 3},${ys - 1}L${tcx - 1},${ys + 1}Q${tcx - sw + 2},${ys + 4} ${tcx - sw - 1},${ys + 5}Z`, '#567040', { s: 1 }); },
  }));
  D.bombadil = make(mix(MAN, {
    heads: 2.9, build: 1.3, body: 0.82, above: 7, torso: 0.5, w: 56,
    hair: { style: 'short', col: '#7a4a26', len: 0.2 }, beard: { style: 'big', col: '#8a5228', len: 0.42 }, tunic: '#3f73b0', legs: '#6a5a3a', belt: '#3a2a1c', buckle: GOLD,
    feet: { col: '#e2b838', tall: true }, hat: { type: 'feather', col: '#7a5a38', feather: '#3f8ac8', rise: 5.5 }, skin: '#e8b088',
  }));
  D['witch-king'] = make(mix(MAN, {
    heads: 3.5, above: 8, body: 1.08, build: 1.08, robe: { flare: 0.3, ragged: true, hem: 62.5 }, tunic: '#2b282b', sleeve: '#2b282b', armW: 1.2, feet: { col: '#1a1716' }, hand: '#55585e',
    face: '#0c0a09', noface: true, hat: { type: 'hood', col: '#343036', deep: 0.35 }, cloak: { col: '#232022', len: 0.9, ragged: true, noCollar: true, wide: 6 }, w: 60,
    front: (g, G) => {
      const { hx, hy, rx, ry, top } = G, y0 = hy - ry * 0.62, x0 = hx - rx * 0.95, x1 = hx + rx * 1.05, n = 5, dx = (x1 - x0) / (n - 1);
      let d = `M${x0},${y0 + 2}L${x0 - 1.5},${top - 6}`;
      for (let i = 1; i < n; i++) d += `L${x0 + dx * (i - 0.5)},${y0 - 2}L${x0 + dx * i + (i === n - 1 ? 1.5 : 0)},${top - (i % 2 ? 7.4 : 5.4)}`;
      g.shape(d + `L${x1},${y0 + 2}Q${hx},${y0 + 4.6} ${x0},${y0 + 2}Z`, '#8a8f96', { s: 1.1 });
    },
    near: { pose: 'fwd', item: I.mace({ len: 20, r: 4.2, col: '#6a6e76', haft: '#3a3a40' }), ang: 24, y: 0.5, reach: 3.5 },
  }));
  D.nazgul = make(mix(MAN, {
    heads: 3.4, above: 2, body: 1.02, robe: { flare: 0.26, ragged: true, hem: 62.5 }, tunic: '#2b282b', sleeve: '#2b282b', armW: 1.2, feet: { col: '#1a1716' }, hand: '#55585e',
    face: '#0c0a09', noface: true, hat: { type: 'hood', col: '#343036', deep: 0.35 }, cloak: { col: '#232022', len: 0.86, ragged: true, noCollar: true, wide: 3.5 },
    near: { pose: 'fwd', item: I.sword({ len: 21, col: '#9aa0a6', hilt: '#55585e', grip: '#1a1716' }), ang: 6, y: 0.62, reach: 2 },
  }));
  D.sauron = make(mix(MAN, {
    heads: 4.3, above: 9, size: 1.5, build: 1.25, w: 64, tunic: '#2c2a2e', sleeve: '#2c2a2e', legs: '#232125', feet: { col: '#1c1a1e', tall: true }, hand: '#3a383e', skirt: 7, flare: 2, trim: '#7a2f22', belt: '#7a2f22',
    face: '#2c2a2e', noface: true, cloak: { col: '#3a1f1c', len: 0.92, ragged: true, noCollar: true, wide: 7 },
    back: (g, G) => { const { tcx, sw, ys } = G; g.shape(`M${tcx - sw - 1},${ys + 4}L${tcx - sw - 7},${ys - 6}L${tcx - sw + 3},${ys + 0.5}Z`, '#3a383e', { s: 1 }); },
    mid: (g, G) => {
      const { tcx, sw, ys } = G;
      g.shape(`M${tcx + sw - 4},${ys + 0.5}L${tcx + sw + 6},${ys - 5}L${tcx + sw + 1.5},${ys + 5}Z`, '#3a383e', { s: 1 });
      g.shape(`M${tcx - sw - 2},${ys + 6}Q${tcx - sw - 2},${ys - 1.5} ${tcx - sw + 5},${ys - 1.5}L${tcx - 1},${ys - 0.5}Q${tcx - 1},${ys + 6} ${tcx - sw - 2},${ys + 6}Z`, '#45434a', { s: 1.4 });
      g.shape(`M${tcx - sw + 0.5},${ys - 0.5}L${tcx - sw - 2.5},${ys - 8}L${tcx - sw + 5},${ys - 1.5}Z`, '#45434a', { s: 0.8 });
    },
    front: (g, G) => {
      const { hx, hy, rx, ry, top } = G, y0 = hy - ry * 0.5, x0 = hx - rx * 1.05, x1 = hx + rx * 1.1;
      g.shape(`M${x0},${y0 + 3}L${x0 - 2.4},${top - 5.4}L${hx - rx * 0.5},${y0 - 3}L${hx - rx * 0.3},${top - 8.6}L${hx + rx * 0.15},${y0 - 3.4}L${hx + rx * 0.6},${top - 7.4}L${hx + rx * 0.8},${y0 - 2}L${x1 + 2.4},${top - 3.6}L${x1},${y0 + 3}Q${hx},${y0 + 5} ${x0},${y0 + 3}Z`, '#4a484f', { s: 1.2 });
      g.fill(`M${hx + rx * 0.05},${hy + ry * 0.05}L${hx + rx * 0.95},${hy - ry * 0.05}L${hx + rx * 0.95},${hy + ry * 0.3}L${hx + rx * 0.05},${hy + ry * 0.36}Z`, '#e8742a');
      g.stroke(`M${hx + rx * 0.5},${hy + ry * 0.36}L${hx + rx * 0.5},${hy + ry * 0.98}`, '#0c0a09', 1.2);
    },
    near: { pose: 'fwd', item: I.mace({ len: 22, r: 4.6, col: '#55535a', haft: '#2c2a2e' }), ang: 30, y: 0.42, reach: 4 },
  }));

  // ---- troops and peoples ---------------------------------------------------------------------------------------
  D.hobbit = hobbit({
    hair: { style: 'curly', col: '#6b4526' }, tunic: '#a8843c', sleeve: '#ddd3b8', legs: '#6a4a30', belt: '#3a2a1c',
    mid: (g, G) => { const { tcx, sw, ys, yh } = G; g.stroke(`M${tcx - sw * 0.45},${ys + 1}L${tcx - sw * 0.3},${yh - 2}M${tcx + sw * 0.5},${ys + 1}L${tcx + sw * 0.45},${yh - 2}`, '#5a3d24', 1.5); },
  });
  D.dwarf = make(mix(DWARF, {
    hair: { style: 'short', col: '#4a3626', len: 0.25 }, beard: { style: 'big', col: '#5a4028', len: 0.55 }, tunic: '#9a9ea2', sleeve: '#9a9ea2', legs: '#4a4038', belt: '#3a2a1c', buckle: GOLD, trim: '#6f7478',
    hat: { type: 'helm', col: '#7f858a', nasal: true, crest: 'spike', rise: 3 }, above: 4,
    cloak: { col: '#5a6a4a', len: 0.74, noCollar: true },
    near: { pose: 'fwd', item: I.axe({ len: 18 }), ang: 14, y: 0.62, reach: 3 },
  }));
  D.elf = make(mix(ELF, {
    skin: PALE, robe: { flare: 0.26 }, tunic: '#9fb089', sleeve: '#9fb089', armW: 1.15, belt: '#d9dcdc', feet: { col: '#6a6046' },
    hair: { style: 'short', col: '#b48a48', len: 0.85 }, hat: { type: 'circlet', col: '#d9dcdc', gem: '#f7f5ee' }, cloak: { col: '#7f8f86', len: 0.84, brooch: '#d9dcdc' },
  }));
  D['elf-archer'] = make(mix(ELF, {
    skin: PALE, hair: { style: 'short', col: '#3a2c22', len: 0.6 }, tunic: '#4f6f52', legs: '#5a5444', belt: '#3a2e20', w: 56, above: 4,
    hat: { type: 'helm', col: '#c9a850', crest: 'spike', rise: 3.4 }, cloak: { col: '#6f7f6a', len: 0.7 },
    back: quiver('#6a5030', '#d9c98a'),
    far: { item: I.bow({ len: 36, col: '#b8905a' }), y: 0.5 },
  }));
  D.man = make(mix(MAN, {
    hair: { style: 'short', col: '#6a4a2e' }, tunic: '#9a7b52', legs: '#5a4a3a', belt: '#3a2a1c', skirt: 6, flare: 1.2, feet: { col: '#4a3626' },
    hat: { type: 'cap', col: '#7a5a3c' },
    near: { pose: 'fwd', item: I.pole({ top: 16, col: '#8a6a44', w: 1.6 }), y: 0.62, reach: 3.5 },
  }));
  D.ranger = make(mix(MAN, {
    above: 2, hair: { style: 'short', col: '#3a2a1e' }, beard: { style: 'short', col: '#4a382a' }, tunic: '#4b4a3e', legs: '#3f382e', belt: '#2a2018',
    cloak: { col: '#5f6a5c', len: 0.84, brooch: '#e6e8e8' }, hat: { type: 'hood', col: '#5f6a5c' }, w: 56, back: quiver('#4a3626', '#d9d2bc'),
    far: { item: I.bow({ len: 32, col: '#5a3d24' }), y: 0.5 },
  }));
  D['gondor-soldier'] = make(mix(MAN, {
    above: 9, hair: { style: 'none' }, tunic: '#2a282e', sleeve: STEEL, legs: '#3a3a40', skirt: 7, flare: 1.4, trim: '#8f9498', feet: { col: '#2a2420', tall: true }, w: 56,
    hat: { type: 'helm', col: '#c4c9cc', cheek: true, crest: 'spike', rise: 4.5 },
    shield: { type: 'kite', col: '#26242a', rim: '#c4c9cc', emblem: E.tree, r: 8.6, dy: 0.5 },
    near: { pose: 'back', item: I.pole({ top: 2.5 + 7, head: spearHead() }), reach: 2.5 },
  }));
  D['rohan-warrior'] = make(mix(MAN, {
    above: 9, hair: { style: 'short', col: '#dcc070', len: 0.45 }, beard: { style: 'short', col: '#c9a85a' }, tunic: '#8a5a34', sleeve: '#8f9498', legs: '#5a4a38', skirt: 5, trim: GOLD, w: 56,
    cloak: { col: '#3f6b3c', len: 0.8, brooch: GOLD }, hat: { type: 'helm', col: '#a8a48a', nasal: true, crest: 'tail', crestCol: '#f1ecdd', rise: 6, band: GOLD },
    shield: { col: '#3f6b3c', rim: '#c9a23a', emblem: E.sun('#f1ecdd'), r: 8.6 },
    near: { pose: 'back', item: I.pole({ top: 2.5 + 7, head: spearHead() }), reach: 2.5 },
  }));
  D.dunlending = make(mix(MAN, {
    build: 1.1, hair: { style: 'short', col: '#2e221a', len: 0.5, k: 1.14 }, beard: { style: 'long', col: '#4a3626', len: 0.26 }, tunic: '#6b5540', bareArms: true, legs: '#5f5244', belt: '#2a2018', skirt: 6, flare: 1.4, feet: { col: '#4a3a2a' }, w: 56, above: 1,
    cloak: { col: '#8a785e', len: 0.6, noCollar: true, wide: 5 },
    mid: (g, G) => { const { tcx, sw, ys } = G; g.shape(`M${tcx - sw - 1.5},${ys + 5.5}Q${tcx - sw - 2},${ys - 1} ${tcx - sw + 4},${ys - 1}L${tcx + sw - 2},${ys - 0.6}Q${tcx + sw + 1},${ys + 3} ${tcx + sw - 1},${ys + 5}L${tcx + 2},${ys + 4}L${tcx - 1},${ys + 7.4}L${tcx - 4},${ys + 5}Z`, '#8a785e', { s: 1.4 }); },
    near: { pose: 'up', item: I.club({ len: 15, spikes: true, col: '#6a4a2c' }), ang: 28, y: 4, reach: 3.5 },
  }));
  D.haradrim = make(mix(MAN, {
    above: 3, skin: DARKSKIN, hair: { style: 'none' }, tunic: '#a8352c', sleeve: '#a8352c', legs: '#2e2826', skirt: 8, flare: 1.6, trim: GOLD, belt: GOLD, feet: { col: '#3a2a20', tall: true }, w: 56,
    hat: { type: 'turban', col: '#b23a2e', gem: GOLD, veil: '#7a2a24' },
    shield: { col: '#b23a2e', rim: GOLD, emblem: E.serpent, r: 8.2 },
    near: { pose: 'back', item: I.scimitar({ len: 20, hilt: GOLD }), ang: -8, reach: 2.5 },
  }));
  D.easterling = make(mix(MAN, {
    above: 9, skin: TAN, hair: { style: 'none' }, beard: { style: 'short', col: '#2a2220' }, tunic: '#b08a3c', sleeve: '#5a2c38', legs: '#3a2a30', skirt: 8, flare: 1.6, trim: '#5a2c38', belt: '#5a2c38', feet: { col: '#3a2a20', tall: true }, w: 56,
    hat: { type: 'helm', col: '#b08a3c', neck: true, crest: 'spike', rise: 5 },
    chest: (g, G) => { const { tcx, sw, ys, yh } = G; g.stroke(`M${tcx - sw + 1.5},${ys + 6}L${tcx + sw - 1.5},${ys + 6}M${tcx - sw + 1.5},${ys + 10}L${tcx + sw - 1.5},${ys + 10}M${tcx - sw + 2},${yh - 5}L${tcx + sw - 2},${yh - 5}`, dk('#b08a3c'), 1.1); },
    shield: { type: 'kite', col: '#7a2c30', rim: '#b08a3c', emblem: E.boss(GOLD), r: 7.6, dy: 0.5 },
    near: { pose: 'back', reach: 2.5, item: I.pole({ top: 2.5 + 5, col: '#5a3d24', head: (g, y) => { g.shape(`M0.6,${y + 1}Q6,${y - 1} 8,${y + 4}Q6,${y + 9} 0.6,${y + 9}Z`, '#b9a36a', { s: 1 }); g.shape(`M0,${y - 5}L1.8,${y}L-1.8,${y}Z`, '#b9a36a', { s: 0.6 }); } }) },
  }));
  D.corsair = make(mix(MAN, {
    skin: TAN, hair: { style: 'short', col: '#1e1a18', len: 0.3 }, beard: { style: 'short', col: '#1e1a18' }, tunic: '#2f4a50', bareArms: true, legs: '#2a2624', belt: '#b8562a', feet: { col: '#3a2a20', tall: true }, w: 56, legW: 1.2,
    hat: { type: 'bandana', col: '#8a2c2a' },
    chest: (g, G) => { const { tcx, ys, yh } = G; g.fill(`M${tcx + 1},${ys + 1.5}L${tcx + 4.5},${ys + 1.5}L${tcx + 3},${yh - 3}Z`, G.skin); },
    front: (g, G) => { const { cx, yh, hw, s } = G; g.limb([[cx - hw + 1, yh - 1], [cx - hw - 1.5 - s * 0.6, yh + 6]], 2, '#b8562a'); },
    near: { pose: 'up', item: I.scimitar({ len: 19, hilt: '#8a6a3a' }), ang: 30, y: 4, reach: 3.5 },
  }));

  const orcRags = (g, G) => { const { tcx, sw, ys, yh } = G; g.shape(`M${tcx - sw + 0.5},${ys + 5}Q${tcx - sw},${ys - 1} ${tcx - sw + 5},${ys - 0.8}L${tcx + 1},${ys + 0.4}L${tcx - 1},${ys + 6.5}Z`, '#7a4a32', { s: 1 }); g.stroke(`M${tcx - 2},${yh - 6}l4,1.4M${tcx + 1},${ys + 9}l3.4,-0.6`, '#3a2c22', 1); };
  D.orc = make(mix(ORC, {
    skin: '#6f7650', hair: { style: 'none' }, tunic: '#5a4636', bareArms: true, legs: '#4a3c30', skirt: 5, flare: 1.4, belt: '#2a2018', w: 56, above: 2,
    hat: { type: 'helm', col: '#55524f', crest: 'spike', rise: 1.5 }, mid: orcRags,
    shield: { col: '#5a3a2a', rim: '#55524f', emblem: E.boss('#7a2f22'), r: 6.6, dx: 0.9 },
    near: { pose: 'up', item: I.cleaver({ len: 17 }), ang: 26, y: 5, reach: 3 },
  }));
  D['orc-archer'] = make(mix(ORC, {
    skin: '#767a56', hair: { style: 'short', col: '#1c1816', k: 1.04 }, tunic: '#4f4238', bareArms: true, legs: '#453a30', skirt: 5, flare: 1.4, belt: '#2a2018', w: 56, above: 1,
    back: quiver('#3a2c22', '#8a2f22'), mid: orcRags,
    far: { item: I.bow({ len: 26, col: '#3a2c22', belly: 5.5 }), y: 0.45 },
  }));
  D.uruk = make(mix(ORC, {
    heads: 3.2, build: 1.28, lean: 1.6, neck: 0.88, crouch: 0.6, body: 0.97, above: 5, skin: '#70503c', eye: '#f2c84a', tunic: '#2e2c2e', sleeve: '#2e2c2e', legs: '#2a2624', skirt: 6, flare: 1.4, trim: '#55524f', feet: { col: '#1e1a18', tall: true }, w: 60,
    hair: { style: 'none' }, hat: { type: 'helm', col: '#3a383a', crest: 'fin', nasal: true },
    shield: { col: '#232124', rim: '#55524f', emblem: E.hand, r: 9.4, dx: 0.8 },
    near: { pose: 'back', item: I.sword({ len: 20, w: 2.3, col: '#8a8a88', hilt: '#3a383a', grip: '#1e1a18' }), ang: -14, reach: 2.5 },
  }));
  D.goblin = make(mix(ORC, {
    heads: 2.45, build: 0.95, lean: 2.4, body: 0.7, above: 1, torso: 0.48, skin: '#8f9668', earSize: 1.7, hair: { style: 'none' }, tunic: '#5a4232', bareArms: true, legs: '#8f9668', skirt: 5, flare: 1.2, belt: '#2a2018', stride: 5,
    w: 56, near: { pose: 'up', item: I.club({ len: 13, col: '#5a4028', spikes: true }), ang: 30, y: 6, reach: 2.5 },
  }));
  const GHOST = '#bfdcb8';
  D['dead-man'] = make(mix(MAN, {
    line: '#2f5a48', alpha: 0.8, above: 2, skin: '#d9ecd0', eye: '#2f5a48', nonose: true, hair: { style: 'none' }, robe: { flare: 0.22, ragged: true, nofeet: true, hem: 62 }, tunic: '#a9cfa8', sleeve: '#a9cfa8', hand: '#d9ecd0', belt: '#6fa286', w: 56,
    cloak: { col: '#8fbf9a', len: 0.88, ragged: true, noCollar: true, wide: 5 }, hat: { type: 'helm', col: GHOST, crest: 'spike', rise: 1.5, cheek: true },
    shield: { col: '#8fbf9a', rim: GHOST, emblem: E.boss(GHOST), r: 7.6 },
    near: { pose: 'back', item: I.sword({ len: 20, col: '#e4f4dc', hilt: '#8fbf9a', grip: '#6fa286' }), ang: -12, reach: 2.5 },
  }));

  // ---- Gollum: his own crouching drawing --------------------------------------------------------------------
  function gollum(pose) {
    const g = pen(), s = pose ? -1 : 1, skin = '#c9ccb4', d = dk(skin, 0.74);
    const fa = pose ? [[39, 21], [41, 31], [39, 43.6]] : [[39, 21], [45, 30], [50, 43.6]];
    const na = pose ? [[36, 22], [42, 31], [48, 43.6]] : [[36, 22], [36, 32], [35, 43.6]];
    const fl = pose ? [[15, 31], [25, 31], [21, 43.4]] : [[15, 31], [20, 38], [9, 43.4]];
    const nl = pose ? [[14, 32], [18, 39], [7, 43.4]] : [[14, 32], [25, 32], [20, 43.4]];
    const paw = (p, col, len = 4.6) => g.shape(`M${p[0] - 1.6},46.2L${p[0] - 1.6},${p[1] - 0.6}Q${p[0] + len},${p[1] - 0.6} ${p[0] + len + 0.6},46.2Z`, col, { s: 0.8 });
    g.limb(fa, 2.6, d); paw(fa[2], d, 4);
    g.limb(fl, 3, d); paw(fl[2], d, 6);
    g.shape(`M40,18Q30,${8.4 + s * 0.6} 18,17Q8,24.6 11,32.6Q15,38 23.4,34.4Q32,30.4 40,25Z`, skin, { s: 2.2 });
    g.stroke('M22,14.6l1.6,-1.2M27,12.4l1.4,-1.4M17.6,18.6l1.6,-1', d, 1.1);
    g.shape('M11,30Q9,35.6 14,37.4Q21,38 24,34Q17,35 11,30Z', '#4a3a2c', { s: 1 });
    g.limb(nl, 3, skin); paw(nl[2], skin, 6);
    g.limb(na, 2.6, skin); paw(na[2], skin, 4);
    // head: big, bald, huge pale eyes
    g.shape('M36.4,13Q30,8 31.6,13.6Q33,16.6 36.6,16.6Z', skin, { s: 0.8 });
    g.shape(ell(45, 13.4, 10, 9.6), skin, { s: 1.8 });
    g.stroke('M40,4.6q-3.4,-0.6 -5.4,1.6M43.6,4q-2,-1.8 -5,-1.2M37,6.4q-3,0.6 -4.2,3', '#3a3028', 1);
    g.dot(45.4, 13, 3.3, '#eef2cf', true).dot(52.4, 13.4, 2.8, '#eef2cf', true);
    g.dot(46.4, 13.4, 1.3, OUT).dot(53.2, 13.8, 1.2, OUT);
    return g.svg(60, 48);
  }
  D.gollum = { size: 0.5, frames: [gollum(0), gollum(1)] };

  // a quiver slung on the back, feathers showing above the shoulder
  function quiver(col, fletch) {
    return (g, G) => {
      const { tcx, sw, ys } = G, x = tcx - sw + 0.5;
      g.stroke(`M${x - 5.4},${ys - 6.4}l1.8,3.4M${x - 3.2},${ys - 7.4}l1.2,3.6M${x - 7.2},${ys - 4.6}l2.2,3`, OUT, 3).stroke(`M${x - 5.4},${ys - 6.4}l1.8,3.4M${x - 3.2},${ys - 7.4}l1.2,3.6M${x - 7.2},${ys - 4.6}l2.2,3`, fletch, 1.3);
      g.limb([[x + 2.5, ys + 10], [x - 3.6, ys - 2]], 3.4, col);
    };
  }

  SPRITES.define(D);
})();
