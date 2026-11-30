/* Landmarks of the Free Peoples: original low-poly miniatures modelled from the books' descriptions.
   One LANDMARKS.define(id, { size, build }) per place; see core.js for the contract.
   Conventions in this file: every helper takes y as the BOTTOM of the shape (not its centre), and colours are
   written as they should look on screen (sRGB) and converted to the renderer's linear space by M(). */
(() => {
  const L = window.LANDMARKS;
  if (!L) return;
  let T, kit;
  const mats = new Map(), PI = Math.PI;

  const def = (id, size, fn) => L.define(id, { size, build(t, k) { T = t; kit = k; const g = new T.Group(); fn(g); return g; } });

  // ---------- materials ----------
  const lin = (c) => new T.Color(c).convertSRGBToLinear();
  const M = (c, o) => {
    const key = (c.isColor ? c.getHex() : c) + (o ? JSON.stringify(o) : '');
    let m = mats.get(key);
    if (!m) { m = kit.mat(lin(c), o); mats.set(key, m); }
    return m;
  };
  const mix = (a, b, q) => new T.Color(a).lerp(new T.Color(b), q);

  // ---------- primitives (y = bottom) ----------
  const grp = (p, x = 0, y = 0, z = 0, ry = 0) => { const g = new T.Group(); g.position.set(x, y, z); g.rotation.y = ry; p.add(g); return g; };
  const spin = (m, ry) => { if (ry) m.rotation.y = ry; return m; };
  const box = (p, w, h, d, c, x = 0, y = 0, z = 0, ry = 0) => spin(kit.box(p, w, h, d, M(c), x, y + h / 2, z), ry);
  const cyl = (p, rt, rb, h, c, x = 0, y = 0, z = 0, seg = 10) => kit.cyl(p, rt, rb, h, M(c), x, y + h / 2, z, seg);
  const cone = (p, r, h, c, x = 0, y = 0, z = 0, seg = 8) => kit.cone(p, r, h, M(c), x, y + h / 2, z, seg);
  const ball = (p, r, c, x, y, z, detail = 1) => kit.ball(p, r, M(c), x, y, z, detail);
  const glowBox = (p, w, h, d, c, x, y, z, ry = 0) => spin(kit.box(p, w, h, d, kit.glow(lin(c)), x, y + h / 2, z), ry);
  const glowBall = (p, r, c, x, y, z) => kit.ball(p, r, kit.glow(lin(c)), x, y, z, 0);
  const disc = (p, r, h, c, x = 0, y = 0, z = 0, seg = 18) => cyl(p, r * 0.965, r, h, c, x, y, z, seg);

  // a disc standing on edge, its face looking along the horizontal direction `a` (0 = +Z, towards +X)
  function disk(p, r, th, c, x, y, z, a, seg = 12, lit = false) {
    const m = kit.cyl(p, r, r, th, lit ? kit.glow(lin(c)) : M(c), x, y, z, seg);
    m.rotation.order = 'YXZ'; m.rotation.set(PI / 2, a, 0);
    return m;
  }

  // a lumpy ball (tree crowns, bushes, boulders)
  function lump(p, r, c, x, y, z, seed = 1, sy = 0.9, detail = 1) {
    const geo = new T.IcosahedronGeometry(r, detail), a = geo.attributes.position;
    for (let i = 0; i < a.count; i++) {
      const X = a.getX(i) / r, Y = a.getY(i) / r, Z = a.getZ(i) / r;
      const k = 1 + 0.17 * Math.sin(X * 3.1 + seed) * Math.cos(Z * 2.7 + seed * 1.7) + 0.1 * Math.sin(Y * 3.7 + seed * 0.6);
      a.setXYZ(i, X * r * k, Y * r * k * sy, Z * r * k);
    }
    geo.computeVertexNormals();
    const m = new T.Mesh(geo, M(c)); m.position.set(x, y, z); p.add(m); return m;
  }

  // free-form triangles with a colour per face; colour may be fn(centreY, normalY, centreX, centreZ)
  function mesher() {
    const pos = [], col = [];
    const A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3();
    const api = {
      tri(a, b, c, color) {
        A.fromArray(a); B.fromArray(b).sub(A); C.fromArray(c).sub(A); B.cross(C).normalize();
        let k = typeof color === 'function' ? color((a[1] + b[1] + c[1]) / 3, B.y, (a[0] + b[0] + c[0]) / 3, (a[2] + b[2] + c[2]) / 3) : color;
        k = lin(k);
        pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
        for (let i = 0; i < 3; i++) col.push(k.r, k.g, k.b);
        return api;
      },
      quad(a, b, c, d, color) { api.tri(a, b, c, color); api.tri(a, c, d, color); return api; },
      add(p, x = 0, y = 0, z = 0) {
        const geo = new T.BufferGeometry();
        geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
        geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
        geo.computeVertexNormals();
        const m = new T.Mesh(geo, M(0xffffff, { vertexColors: true, side: T.DoubleSide }));
        m.position.set(x, y, z); p.add(m); return m;
      },
    };
    return api;
  }

  /* a hill, peak or plateau: rings of jittered vertices from the ground up.
     o: h, r, x y z, sx sz (ellipse), rings, seg, noise, seed, rot,
        prof(u) -> [radius factor, height factor] (default a peak with exponent o.pow),
        mod(angle, u) -> radius multiplier (spurs), color: hex or fn(u, normalY, random, y). */
  function massif(p, o) {
    const { h, r, x = 0, y = 0, z = 0, rings = 5, seg = 12, sx = 1, sz = 1, noise = 0.1, seed = 3, rot = 0.2 } = o;
    const prof = o.prof || ((u) => [Math.pow(1 - u, o.pow || 1.2), u]);
    const mod = o.mod || (() => 1);
    const rnd = kit.rand(seed * 7919 + 13), rc = kit.rand(seed * 104729 + 7);
    const flat = prof(1)[0] > 0.02, n = flat ? rings : rings - 1, V = [];
    for (let i = 0; i <= n; i++) {
      const u = i / rings, pr = prof(u), row = [];
      for (let j = 0; j < seg; j++) {
        const a = rot + (j / seg) * PI * 2, k = 1 + noise * (rnd() * 2 - 1);
        const rad = r * pr[0] * mod(a, u) * k;
        const dy = i > 0 && !(flat && i === n) ? noise * h * 0.25 * (rnd() - 0.5) : 0;
        row.push([Math.cos(a) * rad * sx, h * pr[1] + dy, Math.sin(a) * rad * sz]);
      }
      V.push(row);
    }
    const top = [0, h * prof(1)[1], 0];
    const colour = typeof o.color === 'function' ? (cy, ny) => o.color(cy / h, ny, rc(), cy) : o.color;
    const m = mesher();
    for (let i = 0; i < n; i++) for (let j = 0; j < seg; j++) {
      const j2 = (j + 1) % seg, a = V[i][j], b = V[i][j2], c = V[i + 1][j], d = V[i + 1][j2];
      m.tri(a, c, b, colour); m.tri(b, c, d, colour);
    }
    for (let j = 0; j < seg; j++) m.tri(V[n][j], top, V[n][(j + 1) % seg], colour);
    return m.add(p, x, y, z);
  }
  const dome = (u) => [Math.cos(u * PI / 2), Math.sin(u * PI / 2)];

  // gabled roof: a triangular prism with its ridge along local Z
  function gable(p, w, h, d, c, x = 0, y = 0, z = 0, ry = 0) {
    const a = w / 2, b = d / 2;
    const v = [-a, 0, b, a, 0, b, 0, h, b, a, 0, -b, -a, 0, -b, 0, h, -b,
      a, 0, b, a, 0, -b, 0, h, -b, a, 0, b, 0, h, -b, 0, h, b,
      -a, 0, -b, -a, 0, b, 0, h, b, -a, 0, -b, 0, h, b, 0, h, -b];
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(v, 3));
    geo.computeVertexNormals();
    const m = new T.Mesh(geo, M(c, { side: T.DoubleSide }));
    m.position.set(x, y, z); m.rotation.y = ry; p.add(m); return m;
  }
  // four-sided pyramid roof
  function hip(p, w, h, d, c, x = 0, y = 0, z = 0, ry = 0) {
    const geo = new T.ConeGeometry(w / Math.SQRT2, h, 4, 1); geo.rotateY(PI / 4); geo.scale(1, 1, d / w);
    const m = new T.Mesh(geo, M(c)); m.position.set(x, y + h / 2, z); m.rotation.y = ry; p.add(m); return m;
  }
  // a house: walls and a gabled roof whose gable ends face local +Z and -Z. Returns its group.
  function house(p, w, h, d, wall, roof, x, y, z, ry = 0, rh = w * 0.6, ov = 0.12) {
    const g = grp(p, x, y, z, ry);
    box(g, w, h, d, wall);
    gable(g, w, rh * 0.98, d, wall, 0, h, 0);
    gable(g, w + ov * 2, rh + ov * 0.6, d + ov * 2, roof, 0, h + 0.02, 0);
    return g;
  }
  // a bar from point a to point b (its width stays level)
  function beam(p, a, b, w, h, c) {
    const A = new T.Vector3(a[0], a[1], a[2]), B = new T.Vector3(b[0], b[1], b[2]);
    const m = kit.box(p, w, h, A.distanceTo(B), M(c), (A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
    m.quaternion.setFromRotationMatrix(new T.Matrix4().lookAt(B, A, new T.Vector3(0, 1, 0)));
    return m;
  }
  // a flat road or stream through [x, z] points
  function ribbon(p, pts, w, y, c, h = 0.06) {
    for (let i = 0; i < pts.length - 1; i++) beam(p, [pts[i][0], y + h / 2, pts[i][1]], [pts[i + 1][0], y + h / 2, pts[i + 1][1]], w, h, c);
    for (let i = 1; i < pts.length - 1; i++) cyl(p, w / 2, w / 2, h, c, pts[i][0], y, pts[i][1], 8);
  }
  // a ring of wall with a walkway on top
  function ringWall(p, r, h, th, c, x = 0, y = 0, z = 0, seg = 16) {
    const m = M(c, { side: T.DoubleSide }), g = grp(p, x, y, z);
    for (const rr of [r, r - th]) { const w = new T.Mesh(new T.CylinderGeometry(rr, rr, h, seg, 1, true), m); w.position.y = h / 2; g.add(w); }
    const top = new T.Mesh(new T.RingGeometry(r - th, r, seg, 1).rotateX(-PI / 2), m); top.position.y = h; g.add(top);
    return g;
  }
  // a solid ramp: its top runs from a to b, its sides fall to y = yb
  function ramp(p, a, b, w, c, yb = 0) {
    const dx = b[0] - a[0], dz = b[2] - a[2], len = Math.hypot(dx, dz) || 1, px = (dz / len) * w / 2, pz = (-dx / len) * w / 2;
    const aL = [a[0] + px, a[1], a[2] + pz], aR = [a[0] - px, a[1], a[2] - pz], bL = [b[0] + px, b[1], b[2] + pz], bR = [b[0] - px, b[1], b[2] - pz];
    const lo = (v) => [v[0], yb, v[2]];
    return mesher().quad(aL, bL, bR, aR, c).quad(aL, lo(aL), lo(bL), bL, c).quad(aR, bR, lo(bR), lo(aR), c)
      .quad(aL, aR, lo(aR), lo(aL), c).quad(bL, lo(bL), lo(bR), bR, c).add(p);
  }
  // a boat hull, bow towards local +X. Returns its group.
  function hull(p, len, wid, hgt, c, x, y, z, ry = 0, sheer = 0.25, inside = c) {
    const g = grp(p, x, y, z, ry), m = mesher(), l = len / 2, w = wid / 2;
    const deck = [[-l, hgt + sheer * 0.8, 0], [-l * 0.55, hgt, w * 0.9], [l * 0.2, hgt, w], [l, hgt + sheer, 0], [l * 0.2, hgt, -w], [-l * 0.55, hgt, -w * 0.9]];
    const keel = deck.map((v) => [v[0] * 0.72, 0, v[2] * 0.45]), mid = [0, hgt * 0.8, 0];
    for (let i = 0; i < 6; i++) { const j = (i + 1) % 6; m.quad(deck[i], deck[j], keel[j], keel[i], c); m.tri(deck[i], mid, deck[j], inside); }
    m.add(g); return g;
  }
  function pine(p, x, y, z, s = 1, c = 0x3f6b3c) {
    cyl(p, 0.07 * s, 0.1 * s, 0.5 * s, 0x5b4630, x, y, z, 5);
    cone(p, 0.52 * s, 1.0 * s, c, x, y + 0.35 * s, z, 6);
    cone(p, 0.4 * s, 0.85 * s, c, x, y + 0.9 * s, z, 6);
    cone(p, 0.26 * s, 0.7 * s, c, x, y + 1.4 * s, z, 6);
  }
  function tree(p, x, y, z, s = 1, c = 0x4f8a3c, trunk = 0x6b5138, seed = 1) {
    cyl(p, 0.09 * s, 0.14 * s, 1.0 * s, trunk, x, y, z, 5);
    lump(p, 0.7 * s, c, x, y + 1.35 * s, z, seed + x * 3 + z, 1.05);
  }
  // a dark doorway with a round head, facing local +Z
  function arch(p, w, h, c, x, y, z, ry = 0, d = 0.12) {
    const g = grp(p, x, y, z, ry);
    box(g, w, h - w / 2, d, c);
    disk(g, w / 2, d, c, 0, h - w / 2, 0, 0, 10);
    return g;
  }
  const polar = (a, r) => [Math.sin(a) * r, Math.cos(a) * r];   // angle from +Z towards +X

  // =====================================================================================================
  // MINAS TIRITH: seven white circles on the Hill of Guard, the keel of rock, the White Tower, Mindolluin behind
  def('minas-tirith', 75, (g) => {
    const WHITE = 0xf8f6f0, PALE = 0xddd8ca, PAVE = 0xb5ac98, SLATE = 0x76828f, rnd = kit.rand(41);
    disc(g, 6.3, 0.22, 0x869a50, 0.2, 0, 0.6, 20);
    const peak = (u, ny, q, y) => (y > 7.3 + q * 1.5 ? 0xf4f4f0 : y < 1.2 + q * 1.1 ? 0x7c8c58 : mix(0x6c6876, 0x8a8591, q));
    massif(g, { x: 1.7, z: -4.0, r: 4.4, h: 11.6, sx: 1.15, sz: 0.8, rings: 6, seg: 11, noise: 0.13, seed: 5, pow: 1.12, color: peak });
    massif(g, { x: -3.4, z: -3.2, r: 3.2, h: 5.6, sx: 1.1, rings: 4, seg: 9, noise: 0.13, seed: 6, color: peak });
    massif(g, { x: 4.7, z: -1.9, r: 2.2, h: 5.2, rings: 4, seg: 9, noise: 0.13, seed: 7, color: peak });

    const city = grp(g, 0.4, 0.2, 1.4, 0.16), th = 0.74;
    for (let i = 0; i < 7; i++) {
      const r = 4.2 - i * 0.5, y = i * th;
      cyl(city, r, r * 1.025, th, i ? WHITE : PALE, 0, y, 0, 24);
      cyl(city, r - 0.09, r - 0.09, 0.05, PAVE, 0, y + th, 0, 24);
      if (i === 6) break;
      const n = 11 - i;
      for (let k = 0; k < n; k++) {
        const a = -2.0 + (k / (n - 1)) * 4.0 + (rnd() - 0.5) * 0.12, hh = 0.2 + rnd() * 0.24, pale = rnd() < 0.4;
        if (Math.abs(a) < 0.32) continue;
        const [hx, hz] = polar(a, r - 0.29);
        box(city, 0.34, hh, 0.22, pale ? PALE : WHITE, hx, y + th + 0.05, hz, a);
        box(city, 0.37, 0.05, 0.25, SLATE, hx, y + th + 0.05 + hh, hz, a);
      }
    }
    // the keel: a prow of rock from behind the Gate up to the level of the Citadel
    const top = 7 * th, KEEL = 0xb7b1a3;
    const bl = [-0.85, th, 0.6], br = [0.85, th, 0.6], bt = [0, th, 4.15], tl = [-0.7, top, 0.6], tr = [0.7, top, 0.6], tt = [0, top, 3.45];
    mesher().quad(br, bt, tt, tr, KEEL).quad(bt, bl, tl, tt, KEEL).tri(tl, tt, tr, WHITE).add(city);
    // the Citadel and the White Tower
    house(city, 0.7, 0.4, 1.0, WHITE, SLATE, -0.55, top, 0.25, 0, 0.3, 0.06);
    cyl(city, 0.27, 0.38, 3.4, 0xf6f4ec, 0, top, -0.15, 10);
    cyl(city, 0.42, 0.32, 0.14, WHITE, 0, top + 3.4, -0.15, 10);
    cyl(city, 0.22, 0.26, 0.5, 0xf6f4ec, 0, top + 3.54, -0.15, 10);
    cone(city, 0.28, 1.0, 0xdde5ea, 0, top + 4.04, -0.15, 8);
    cyl(city, 0.02, 0.02, 0.6, 0x4a4036, 0, top + 5.0, -0.15, 4);
    box(city, 0.8, 0.4, 0.03, 0xffffff, 0.42, top + 5.2, -0.15);
    // the Great Gate
    for (const s of [-1, 1]) cyl(city, 0.25, 0.27, th + 0.4, PALE, s * 0.52, 0, 4.22, 8);
    arch(city, 0.5, 0.6, 0x3a332c, 0, 0, 4.3, 0, 0.12);
    ribbon(city, [[0, 4.4], [0.25, 5.3], [0.1, 6.3]], 0.32, 0.03, 0xdacfa9);
  });

  // =====================================================================================================
  // HELM'S DEEP: the Deeping Wall across the gorge mouth, the Hornburg on its spur, the causeway and the stream
  def('helms-deep', 60, (g) => {
    const STONE = 0xc0bbae, STONE2 = 0x9d988c, DARK = 0x2e2924, GRASS = 0x7d9550;
    disc(g, 6.3, 0.22, GRASS, 0.1, 0, 0.3, 18);
    const crag = (u, ny, q, y) => (y > 6.9 + q ? 0xf0f0ec : y < 1.2 + q * 1.3 ? mix(0x6f8a48, 0x86a055, q) : mix(0x6d6860, 0x8b867b, q));
    massif(g, { x: -4.1, z: -2.6, r: 3.0, h: 6.6, sz: 1.15, rings: 5, seg: 10, noise: 0.13, seed: 11, pow: 1.35, color: crag });
    massif(g, { x: 4.3, z: -2.3, r: 2.9, h: 5.8, sz: 1.15, rings: 5, seg: 10, noise: 0.13, seed: 12, pow: 1.35, color: crag });
    massif(g, { x: 0.3, z: -4.6, r: 3.0, h: 8.6, rings: 5, seg: 10, noise: 0.13, seed: 13, pow: 1.3, color: crag });
    // the Deeping-stream, out of the Deep and under the wall
    ribbon(g, [[0.3, -2.6], [0.9, -0.6], [1.27, 1.13], [1.7, 3.0], [2.7, 5.4]], 0.45, 0.22, 0x5d93bd);
    // the Deeping Wall
    const wall = grp(g, -1.0, 0.2, 1.5, 0.162), len = 4.97;
    box(wall, len, 1.6, 0.55, STONE, len / 2, 0, 0);
    box(wall, len, 0.12, 0.7, STONE2, len / 2, 1.5, 0);
    for (let k = 0; k <= 10; k++) box(wall, 0.26, 0.24, 0.2, STONE, 0.22 + (k * (len - 0.44)) / 10, 1.62, 0.24);
    arch(wall, 0.55, 0.55, DARK, 2.3, 0, 0, 0, 0.64);
    // the Hornburg on its heel of rock
    const hb = grp(g, -2.7, 0, 1.3);
    massif(hb, { r: 2.0, h: 1.7, prof: (u) => [1 - 0.28 * u, u], rings: 2, seg: 10, noise: 0.07, seed: 21, color: (u, ny, q) => (ny > 0.8 ? STONE2 : mix(0x6d6860, 0x857f74, q)) });
    ringWall(hb, 1.55, 0.95, 0.25, STONE, 0, 1.65, 0, 16);
    cyl(hb, 1.32, 1.32, 0.3, STONE2, 0, 1.65, 0, 16);
    for (let k = 0; k < 12; k++) { const [mx, mz] = polar((k / 12) * PI * 2 + 0.26, 1.45); box(hb, 0.28, 0.22, 0.24, STONE, mx, 2.6, mz, (k / 12) * PI * 2 + 0.26); }
    cyl(hb, 0.78, 0.9, 2.9, STONE, -0.15, 1.65, -0.25, 10);
    cyl(hb, 0.95, 0.78, 0.28, STONE2, -0.15, 4.55, -0.25, 10);
    for (let k = 0; k < 8; k++) { const [mx, mz] = polar((k / 8) * PI * 2, 0.82); box(hb, 0.24, 0.22, 0.2, STONE, -0.15 + mx, 4.83, -0.25 + mz, (k / 8) * PI * 2); }
    cyl(hb, 0.025, 0.025, 1.0, 0x4a4036, -0.15, 4.83, -0.25, 4);
    box(hb, 0.55, 0.32, 0.03, 0x3d8048, 0.14, 5.45, -0.25);
    // the gate and the causeway
    const ga = 0.75, [gx, gz] = polar(ga, 1.56), [ex, ez] = polar(ga, 4.9);
    arch(hb, 0.5, 0.7, DARK, gx, 1.65, gz, ga, 0.1);
    ramp(g, [-2.7 + gx, 1.67, 1.3 + gz], [-2.7 + ex, 0.24, 1.3 + ez], 0.8, STONE, 0.2);
  });

  // =====================================================================================================
  // EDORAS: the green hill, dike and wall, thatched houses, and Meduseld with its golden roof
  def('edoras', 55, (g) => {
    const THATCH = 0xcaa24c, GOLD = 0xf0b91e, ROAD = 0xdccfa8, rnd = kit.rand(17);
    disc(g, 6.3, 0.2, 0x97a858, 0, 0, 0, 20);
    cyl(g, 5.5, 5.7, 0.1, 0x6c7a44, 0, 0.2, 0, 20);
    ringWall(g, 5.0, 0.75, 0.3, 0xb8b09e, 0, 0.2, 0, 20);
    const R = 4.85, H = 3.5, rf = (u) => 1 - 0.63 * Math.pow(u, 0.85);
    massif(g, { r: R, h: H, y: 0.2, prof: (u) => [rf(u), u], rings: 4, seg: 14, noise: 0.04, seed: 3, color: (u, ny, q) => mix(0x7f9c4a, 0x99b25a, q) });
    cyl(g, 1.75, 1.9, 0.32, 0xbdb7a7, 0, 3.6, 0, 12);
    // the Golden Hall
    const hall = house(g, 1.5, 0.75, 2.5, 0xb39361, GOLD, 0, 3.92, -0.15, 0.3, 1.0, 0.16);
    box(hall, 0.36, 0.5, 0.06, 0x4a3520, 0, 0, 1.25);
    for (const s of [-1, 1]) cyl(hall, 0.06, 0.06, 0.75, 0xe9d28a, s * 0.6, 0, 1.36, 5);
    cyl(g, 0.03, 0.03, 1.3, 0x4a4036, 1.15, 3.92, 0.9, 4);
    box(g, 0.5, 0.3, 0.03, 0x2f8040, 1.42, 4.85, 0.9);
    // the stair and road down to the gate
    const a0 = 0.5, [tx, tz] = polar(a0, 1.85), [bx, bz] = polar(a0, 5.05), [ox, oz] = polar(a0, 6.15);
    beam(g, [tx, 3.9, tz], [bx, 0.32, bz], 0.46, 0.1, ROAD);
    ribbon(g, [[bx, bz], [ox, oz]], 0.46, 0.2, ROAD);
    const gate = grp(g, bx, 0.2, bz, a0);
    for (const s of [-1, 1]) box(gate, 0.3, 1.15, 0.5, 0xb8b09e, s * 0.42, 0, 0);
    box(gate, 1.14, 0.2, 0.5, 0x7a5a3a, 0, 1.0, 0);
    // thatched houses on the slopes
    for (const [a, u] of [[-0.25, 0.2], [-1.0, 0.24], [1.25, 0.22], [1.9, 0.3], [-0.15, 0.55], [1.2, 0.56], [-0.85, 0.6], [2.2, 0.62], [2.8, 0.3], [-1.8, 0.36], [-2.5, 0.25], [0.95, 0.38]]) {
      const [hx, hz] = polar(a, R * rf(u) + 0.05);
      house(g, 0.62, 0.36, 0.85, rnd() < 0.5 ? 0x8a6a45 : 0xd9ccaa, THATCH, hx, 0.2 + H * u - 0.1, hz, a, 0.45, 0.1);
    }
    // the barrows of the kings beside the road
    for (const da of [-0.36, -0.2, 0.2, 0.36]) { const [mx, mz] = polar(a0 + da, 5.75); ball(g, 0.36, 0x7d9a4a, mx, 0.2, mz, 1); }
  });

  // =====================================================================================================
  // RIVENDELL: the Last Homely House in its cloven valley, the falls, the stream and the narrow bridge
  def('rivendell', 50, (g) => {
    const CREAM = 0xe9dfc4, SLATE = 0x5f7286, SLATE2 = 0x71849a, WATER = 0x5f96bd, FOAM = 0xe4f0f5, STONE = 0xbfb8a6;
    disc(g, 6.2, 0.25, 0x74954f, 0, 0, 0.3, 20);
    const moor = (u, ny, q) => (ny > 0.8 ? mix(0x7d9a52, 0x8faa5c, q) : mix(0x7b7a74, 0x97958c, q));
    massif(g, { x: 0, z: -4.6, r: 3.2, sx: 1.95, sz: 0.85, h: 6.2, prof: (u) => [1 - 0.35 * u, u], rings: 4, seg: 14, noise: 0.06, seed: 31, color: moor });
    massif(g, { x: -4.7, z: 0, r: 2.0, sz: 1.9, h: 4.8, prof: (u) => [1 - 0.35 * u, u], rings: 3, seg: 10, noise: 0.07, seed: 32, color: moor });
    massif(g, { x: 4.9, z: -1.2, r: 1.6, sz: 1.5, h: 2.4, prof: (u) => [1 - 0.4 * u, u], rings: 2, seg: 9, noise: 0.08, seed: 33, color: moor });
    // the falls and the Bruinen
    ribbon(g, [[1.3, -5.6], [1.0, -3.3]], 0.6, 6.2, WATER);
    beam(g, [1.0, 6.2, -3.05], [1.05, 0.3, -1.6], 0.75, 0.16, FOAM);
    beam(g, [1.25, 6.0, -3.0], [1.3, 2.6, -2.1], 0.3, 0.2, WATER);
    cyl(g, 0.95, 0.95, 0.07, WATER, 1.1, 0.25, -1.0, 10);
    lump(g, 0.42, FOAM, 1.05, 0.35, -1.45, 3, 0.6);
    ribbon(g, [[1.1, -1.0], [1.7, 0.8], [1.5, 2.6], [2.1, 4.2], [2.4, 5.9]], 0.75, 0.25, WATER, 0.07);
    // the terrace and the house of many gables
    box(g, 4.4, 0.6, 3.5, STONE, -1.5, 0.2, 0.8);
    house(g, 1.5, 1.2, 2.9, CREAM, SLATE, -1.9, 0.8, -0.1, PI / 2, 0.85);
    house(g, 1.2, 1.4, 1.8, CREAM, SLATE, -0.6, 0.8, 0.9, 0, 0.85);
    house(g, 0.95, 1.75, 1.0, CREAM, SLATE2, -1.95, 0.8, 0.55, 0, 0.7);
    house(g, 1.0, 0.95, 1.5, CREAM, SLATE, -3.1, 0.8, 1.0, 0, 0.7);
    box(g, 0.8, 2.6, 0.8, CREAM, -3.0, 0.8, -0.6);
    hip(g, 1.1, 1.1, 1.1, SLATE2, -3.0, 3.4, -0.6);
    // pillared porch along the front
    box(g, 3.6, 0.1, 0.6, SLATE2, -1.75, 1.6, 2.1);
    for (let k = 0; k < 7; k++) cyl(g, 0.055, 0.055, 0.8, 0xf6f2e6, -3.45 + k * 0.565, 0.8, 2.3, 5);
    for (const [wx, wy, wz] of [[-0.6, 1.3, 1.81], [-1.95, 1.7, 1.06], [-3.1, 1.05, 1.76]]) glowBox(g, 0.26, 0.4, 0.03, 0xffe08a, wx, wy, wz);
    // the narrow bridge without a parapet
    beam(g, [0.55, 0.3, 3.2], [1.2, 0.72, 3.3], 0.4, 0.1, STONE);
    beam(g, [1.2, 0.72, 3.3], [2.5, 0.72, 3.5], 0.4, 0.1, STONE);
    beam(g, [2.5, 0.72, 3.5], [3.15, 0.3, 3.6], 0.4, 0.1, STONE);
    for (const [px, py, pz, s] of [[3.5, 0.25, -0.2, 1.3], [4.3, 0.25, 1.4, 1.0], [3.6, 0.25, 2.5, 1.15], [4.5, 0.25, 3.3, 0.9], [-3.0, 0.25, 3.7, 1.2], [-1.6, 0.25, 4.5, 1.0],
      [-4.3, 0.25, 3.0, 1.0], [0.3, 0.25, 4.9, 0.85], [-3.2, 6.2, -4.3, 1.0], [-1.3, 6.2, -4.9, 1.2], [3.4, 6.2, -4.5, 1.0], [4.6, 6.2, -5.0, 0.8], [-4.9, 4.8, -0.7, 1.0], [-4.5, 4.8, 0.9, 0.9], [4.9, 2.4, -1.2, 1.1]]) pine(g, px, py, pz, s);
  });

  // =====================================================================================================
  // HOBBITON: The Hill, the round green door of Bag End, the tree above it, hedge, gate and garden path
  def('hobbiton', 42, (g) => {
    const cx = -0.4, cz = -0.9, R = 3.5, H = 2.9, a0 = 0.42, FRAME = 0xe3d3a6, GLASS = 0xffe07a;
    const at = (a, r) => { const [x, z] = polar(a, r); return [cx + x, cz + z]; };
    disc(g, 5.3, 0.2, 0x86a84e, 0, 0, 0, 20);
    massif(g, { x: cx, y: 0.15, z: cz, r: R, h: H, prof: dome, rings: 5, seg: 14, noise: 0.025, seed: 4, color: (u, ny, q) => mix(0x6c9c41, 0x86b34f, q) });
    // the door: a round porch let into the hillside, green door, brass knob in the exact middle
    const [fx, fz] = at(a0, 2.95), [dx, dz] = at(a0, 3.43), [kx, kz] = at(a0, 3.53), [sx, sz] = at(a0, 3.6);
    disk(g, 0.8, 0.9, FRAME, fx, 0.95, fz, a0, 14);
    disk(g, 0.62, 0.12, 0x2f8a3a, dx, 0.95, dz, a0, 14);
    ball(g, 0.075, 0xf2c838, kx, 0.95, kz, 0);
    box(g, 0.8, 0.1, 0.4, 0xbdb7a7, sx, 0.2, sz, a0);
    for (const [da, r] of [[-0.52, 0.36], [0.5, 0.36], [0.95, 0.3]]) {
      const [wx, wz] = at(a0 + da, 2.95), [gx, gz] = at(a0 + da, 3.4);
      disk(g, r + 0.11, 0.86, FRAME, wx, 1.0, wz, a0 + da, 12);
      disk(g, r, 0.1, GLASS, gx, 1.0, gz, a0 + da, 12, true);
    }
    // chimneys
    box(g, 0.3, 0.75, 0.3, 0xb5694a, cx + 1.0, 2.7, cz + 0.3);
    box(g, 0.28, 0.7, 0.28, 0xb5694a, cx - 1.4, 2.45, cz + 0.5);
    // the tree on top of The Hill
    const tx = cx - 0.15, tz = cz - 0.35, ty = 2.95;
    cyl(g, 0.22, 0.38, 1.7, 0x6b5138, tx, ty, tz, 6);
    lump(g, 1.5, 0x4f8f3a, tx, ty + 2.5, tz, 2);
    lump(g, 1.05, 0x5fa044, tx - 1.0, ty + 2.0, tz + 0.35, 5);
    lump(g, 1.1, 0x457f35, tx + 1.0, ty + 2.1, tz - 0.2, 8);
    lump(g, 0.95, 0x5fa044, tx + 0.2, ty + 3.4, tz + 0.1, 11);
    // hedge, gate and garden path
    for (let k = 0; k < 6; k++) for (const s of [-1, 1]) {
      const a = a0 + s * (0.2 + k * 0.2), [hx, hz] = at(a, 4.6);
      lump(g, 0.52, k % 2 ? 0x3f6f35 : 0x4a7a3a, hx, 0.42, hz, k + s, 0.8, 0);
    }
    for (const s of [-1, 1]) { const [px, pz] = at(a0 + s * 0.085, 4.6); cyl(g, 0.06, 0.06, 0.6, 0xe6d8b0, px, 0.2, pz, 5); }
    { const [px, pz] = at(a0, 4.6); box(g, 0.66, 0.3, 0.05, 0xe6d8b0, px, 0.3, pz, a0); }
    const perp = [Math.cos(a0), -Math.sin(a0)], P = (r, t) => { const [x, z] = at(a0, r); return [x + perp[0] * t, z + perp[1] * t]; };
    ribbon(g, [P(3.5, 0), P(4.05, 0.12), P(4.6, 0), P(5.3, -0.25), P(6.0, -0.2)], 0.4, 0.2, 0xe4d19c);
    const fl = [0xf0d84a, 0xd9534a, 0xffffff, 0xe58a3a], rnd = kit.rand(9);
    for (let k = 0; k < 12; k++) { const [x, z] = at(a0 + (k % 2 ? 1 : -1) * (0.25 + rnd() * 0.8), 3.8 + rnd() * 0.45); ball(g, 0.1, fl[k % 4], x, 0.28, z, 0); }
  });

  // =====================================================================================================
  // BREE: the inn and its sign, a few houses under Bree-hill, the hedge and the gate
  def('bree', 42, (g) => {
    const WOOD = 0x6b4a2e, PLASTER = 0xe8dab4, STONE = 0xaaa393, ROOF = 0x80543a, THATCH = 0xb8934f, ROAD = 0xdbc99c, DARK = 0x2e2620;
    const hx0 = -0.8, hz0 = -3.2, HR = 3.6, HH = 4.2;
    const hillY = (x, z) => { const d = Math.hypot((x - hx0) / 1.35, (z - hz0) / 0.8) / HR; return d >= 1 ? 0.2 : Math.max(0.2, HH * Math.sqrt(1 - d * d)); };
    disc(g, 5.4, 0.2, 0x8a9f55, 0, 0, 0, 20);
    massif(g, { x: hx0, z: hz0, r: HR, sx: 1.35, sz: 0.8, h: HH, prof: dome, rings: 4, seg: 14, noise: 0.04, seed: 8, color: (u, ny, q) => mix(0x789648, 0x90a956, q) });
    for (const [x, z, s] of [[-1.6, -3.4, 1.3], [0.3, -3.6, 1.1], [-3.4, -3.1, 1.0], [2.0, -3.3, 1.0]]) tree(g, x, hillY(x, z) - 0.1, z, s, 0x4f8038);
    // The Prancing Pony: three storeys, a gabled bay and an arch into the yard
    const inn = grp(g, -0.9, 0.2, 0.3, 0.12);
    box(inn, 3.2, 0.7, 1.5, STONE);
    box(inn, 3.36, 0.1, 1.7, WOOD, 0, 0.66, 0);
    box(inn, 3.3, 0.95, 1.64, PLASTER, 0, 0.74, 0);
    gable(inn, 1.64, 0.95, 3.3, PLASTER, 0, 1.69, 0, PI / 2);
    gable(inn, 1.95, 1.1, 3.6, ROOF, 0, 1.69, 0, PI / 2);
    box(inn, 1.1, 1.95, 0.7, PLASTER, -0.85, 0, 0.95);
    gable(inn, 1.1, 0.7, 0.7, PLASTER, -0.85, 1.95, 0.95);
    gable(inn, 1.34, 0.8, 0.95, ROOF, -0.85, 1.96, 0.95);
    for (const s of [-1, 0, 1]) box(inn, 0.07, 1.95, 0.07, WOOD, -0.85 + s * 0.53, 0, 1.31);
    box(inn, 1.14, 0.07, 0.07, WOOD, -0.85, 1.0, 1.31);
    arch(inn, 0.6, 0.62, DARK, 0.75, 0, 0.76, 0, 0.06);
    for (const wx of [0.1, 0.75, 1.35]) glowBox(inn, 0.24, 0.26, 0.04, 0xffd978, wx, 1.05, 0.83);
    for (const wx of [-1.1, -0.6]) glowBox(inn, 0.2, 0.26, 0.04, 0xffd978, wx, 1.3, 1.31);
    box(inn, 0.32, 0.9, 0.32, STONE, 1.1, 2.1, -0.25);
    // the inn sign
    cyl(g, 0.06, 0.08, 2.3, WOOD, 1.9, 0.2, 2.5, 5);
    box(g, 0.95, 0.09, 0.09, WOOD, 2.25, 2.35, 2.5);
    box(g, 0.66, 0.62, 0.05, WOOD, 2.4, 1.7, 2.5);
    box(g, 0.52, 0.48, 0.08, 0xfbf7e8, 2.4, 1.77, 2.5);
    // other houses
    house(g, 1.0, 0.7, 1.4, PLASTER, THATCH, 2.7, 0.2, 0.3, 0.5, 0.62);
    house(g, 0.9, 0.6, 1.2, STONE, ROOF, 3.5, 0.2, -1.5, -0.3, 0.55);
    house(g, 0.9, 0.62, 1.3, PLASTER, ROOF, -3.5, 0.2, 0.9, 0.3, 0.55);
    house(g, 0.8, 0.55, 1.1, STONE, THATCH, 1.7, hillY(1.7, -1.0) - 0.25, -1.0, 0.2, 0.5);
    house(g, 0.8, 0.55, 1.1, PLASTER, ROOF, -3.0, hillY(-3.0, -1.0) - 0.25, -1.0, -0.2, 0.5);
    house(g, 0.6, 0.45, 0.7, STONE, ROOF, 2.45, 0.2, 3.3, 0.3, 0.4);
    // hedge, gate and road
    const ag = 0.3, hc = -0.6;
    for (let k = -8; k <= 8; k++) {
      const a = ag + k * 0.2; if (k === 0 || a < -1.45 || a > 1.6) continue;
      const [x, z] = polar(a, 4.9); lump(g, 0.55, k % 2 ? 0x44703a : 0x4f7d40, x, 0.42, hc + z, k, 0.85, 0);
    }
    for (const s of [-1, 1]) { const [x, z] = polar(ag + s * 0.1, 4.9); cyl(g, 0.08, 0.08, 0.85, WOOD, x, 0.2, hc + z, 5); }
    { const [x, z] = polar(ag, 4.9); box(g, 0.9, 0.08, 0.06, 0xd8c08c, x, 0.5, hc + z, ag); box(g, 0.9, 0.08, 0.06, 0xd8c08c, x, 0.78, hc + z, ag); }
    ribbon(g, [[1.75, 4.9], [1.45, 4.08], [1.0, 2.7], [0.1, 1.9], [-2.4, 2.2], [-4.4, 1.6]], 0.45, 0.2, ROAD);
  });

  // =====================================================================================================
  // LOTHLORIEN: mallorns with silver boles and golden crowns, flets among the branches, a white stair
  def('lothlorien', 55, (g) => {
    const BARK = 0xb4babd, GOLD = [0xe4b532, 0xd69f2a, 0xf0cb58, 0xcdb445], FLET = 0xf6f1e2;
    const gy = (x, z) => 0.8 * Math.sqrt(Math.max(0, 1 - (x * x + z * z) / 26)) - 0.08;
    massif(g, { r: 5.1, h: 0.8, prof: dome, rings: 3, seg: 16, noise: 0.03, seed: 9, color: (u, ny, q) => mix(0x66964a, 0x82ab52, q) });
    function mallorn(x, z, H, s, seed, flets, stair) {
      const y0 = gy(x, z);
      cyl(g, 0.52 * s, 1.05 * s, 0.9 * s, BARK, x, y0, z, 8);
      cyl(g, 0.36 * s, 0.58 * s, H, BARK, x, y0, z, 8);
      for (let k = 0; k < 5; k++) {
        const a = k * 1.257 + seed, c = Math.cos(a), sn = Math.sin(a);
        beam(g, [x, y0 + H * 0.8, z], [x + c * 1.7 * s, y0 + H + 0.3 * s, z + sn * 1.7 * s], 0.24 * s, 0.24 * s, BARK);
        lump(g, 1.6 * s, GOLD[(k + seed) % 4], x + c * 1.8 * s, y0 + H + (0.7 + (k % 2) * 0.6) * s, z + sn * 1.8 * s, seed + k, 0.75);
      }
      lump(g, 2.1 * s, GOLD[seed % 4], x, y0 + H + 1.7 * s, z, seed * 3, 0.75);
      for (const f of flets) {
        const fy = y0 + H * f, fr = 1.25 * s;
        cyl(g, fr, fr * 0.92, 0.1, FLET, x, fy, z, 10);
        for (let k = 0; k < 4; k++) { const a = k * PI / 2 + 0.6; beam(g, [x + Math.cos(a) * 0.4 * s, fy - 0.8, z + Math.sin(a) * 0.4 * s], [x + Math.cos(a) * fr * 0.9, fy, z + Math.sin(a) * fr * 0.9], 0.1, 0.1, BARK); }
        for (let k = 0; k < 3; k++) { const a = k * 2.1 + seed; glowBall(g, 0.12, 0xfff2a8, x + Math.cos(a) * fr * 0.9, fy + 0.32, z + Math.sin(a) * fr * 0.9); }
      }
      if (stair) {
        const n = 18, fy = y0 + H * flets[flets.length - 1];
        for (let i = 0; i < n; i++) { const a = 0.6 + i * 0.5, [px, pz] = polar(a, 0.85 * s); box(g, 0.66, 0.1, 0.32, 0xffffff, x + px, y0 + 0.3 + (i * (fy - y0 - 0.4)) / (n - 1), z + pz, a - PI / 2); }
      }
    }
    mallorn(-0.9, -3.3, 8.8, 1.0, 3, [], false);
    mallorn(3.0, -1.5, 6.6, 0.92, 1, [0.6], false);
    mallorn(0, 0.3, 7.4, 1.15, 0, [0.4, 0.66], true);
    mallorn(-3.1, 1.8, 5.2, 0.8, 2, [0.6], false);
    const rnd = kit.rand(23);
    for (let k = 0; k < 14; k++) { const a = rnd() * PI * 2, r = 1.6 + rnd() * 3.0, x = Math.cos(a) * r, z = Math.sin(a) * r; cyl(g, 0.16, 0.16, 0.04, GOLD[k % 3], x, gy(x, z) + 0.1, z, 5); }
  });

  // =====================================================================================================
  // EREBOR: the Lonely Mountain, its six spurs, the Front Gate between the southern arms and the River Running
  def('erebor', 80, (g) => {
    const R = 4.3, H = 10.4, D = PI / 180;
    const spurs = [[30, 1.0], [120, 1.0], [180, 0.72], [225, 0.62], [285, 0.66], [330, 0.8]];   // degrees from +X towards +Z, relative length
    const ridge = (a) => {
      let best = 0;
      for (const [sa, len] of spurs) { const d = Math.abs((((a / D - sa) % 360) + 540) % 360 - 180), v = len * Math.pow(Math.max(0, 1 - d / 22), 1.3); if (v > best) best = v; }
      return best;
    };
    disc(g, 7.2, 0.2, 0x959a68, 0, 0, 0, 22);
    massif(g, {
      r: R, h: H, y: 0.1, rings: 6, seg: 24, rot: 0, noise: 0.09, seed: 2, pow: 0.95,
      mod: (a, u) => 1 + 0.7 * Math.pow(1 - u, 1.5) * ridge(a),
      color: (u, ny, q, y) => (y > 5.6 + q * 1.8 ? 0xf3f5f6 : y < 1.0 + q * 1.3 ? mix(0x80795a, 0x8c8f5c, q) : mix(0x5f5b5c, 0x89837c, q)),
    });
    // the Front Gate at the head of the valley between the southern arms, and the river leaping out of it
    const ag = 15 * D, d = [Math.sin(ag), Math.cos(ag)], e = [Math.cos(ag), -Math.sin(ag)];
    const P = (r, t) => [d[0] * r + e[0] * t, d[1] * r + e[1] * t];
    const gate = grp(g, d[0] * 3.75, 0.2, d[1] * 3.75, ag);
    box(gate, 1.8, 2.2, 1.6, 0xaeae9f);
    box(gate, 2.05, 0.26, 1.75, 0x8f8f82, 0, 2.2, 0);
    for (const s of [-1, 1]) box(gate, 0.3, 2.2, 0.3, 0xc2c2b2, s * 0.68, 0, 0.75);
    arch(gate, 0.8, 1.55, 0x191614, 0, 0, 0.81, 0, 0.06);
    ribbon(g, [P(4.6, 0), P(5.4, 0.1), P(6.2, 0.5), P(7.1, 1.2)], 0.6, 0.2, 0x5d9bcc, 0.08);
    lump(g, 0.36, 0xe4f0f5, P(4.75, 0)[0], 0.3, P(4.75, 0)[1], 2, 0.6, 0);
    // the old watch-post on Ravenhill at the end of the southern spur
    const rv = [Math.cos(120 * D) * 6.3, Math.sin(120 * D) * 6.3];
    cyl(g, 0.26, 0.32, 1.3, 0xaeae9f, rv[0], 0.3, rv[1], 6);
    cone(g, 0.34, 0.45, 0x6f6a66, rv[0], 1.6, rv[1], 6);
  });

  // =====================================================================================================
  // LAKE-TOWN: a wooden town on piles in the Long Lake, with its long bridge to the shore
  def('lake-town', 50, (g) => {
    const DECK = 0x93724a, PILE = 0x4a3826, WALLS = [0xa9814f, 0xc6a372, 0x8f6c44], ROOFS = [0x5e4731, 0x9a5038, 0x74583a, 0xa8643c], rnd = kit.rand(77);
    cyl(g, 5.6, 5.6, 0.18, 0x4f87b3, 0.6, 0, 0.4, 24);
    massif(g, { x: -4.8, z: 0.9, r: 1.8, sz: 1.5, h: 1.0, prof: (u) => [1 - 0.42 * u, u], rings: 2, seg: 10, noise: 0.06, seed: 51, color: (u, ny, q) => (ny > 0.8 ? mix(0x7d9650, 0x8ea65a, q) : 0x9a8f72) });
    pine(g, -5.3, 1.0, 0.2, 0.9); pine(g, -5.0, 1.0, 1.7, 1.1);
    const tx = 2.1, tz = 0.4, TR = 2.4, ty = 0.95;
    cyl(g, TR, TR, 0.14, DECK, tx, ty, tz, 8);
    for (let k = 0; k < 12; k++) { const a = (k / 12) * PI * 2 + 0.2, r = TR - 0.2; cyl(g, 0.09, 0.09, ty - 0.1, PILE, tx + Math.cos(a) * r, 0.15, tz + Math.sin(a) * r, 5); }
    for (let k = 0; k < 4; k++) { const a = k * PI / 2 + 0.7; cyl(g, 0.09, 0.09, ty - 0.1, PILE, tx + Math.cos(a) * 1.1, 0.15, tz + Math.sin(a) * 1.1, 5); }
    const top = ty + 0.14;
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * PI * 2 + 0.35, [hx, hz] = polar(a, 1.6);
      house(g, 0.8, 0.5 + rnd() * 0.35, 1.05, WALLS[k % 3], ROOFS[k % 4], tx + hx, top, tz + hz, a, 0.58, 0.1);
    }
    house(g, 1.0, 1.0, 1.35, 0xb58d5c, 0x9a5038, tx, top, tz, 0.6, 0.85, 0.12);
    box(g, 0.4, 2.1, 0.4, 0xa9814f, tx - 0.4, top, tz - 0.45);
    hip(g, 0.6, 0.6, 0.6, 0x5e4731, tx - 0.4, top + 2.1, tz - 0.45);
    // the long bridge
    const sa = [-4.1, ty + 0.07, 1.0], bl = Math.hypot(sa[0] - tx, sa[2] - tz), bd = [(sa[0] - tx) / bl, (sa[2] - tz) / bl];
    const sb = [tx + bd[0] * (TR - 0.15), ty + 0.07, tz + bd[1] * (TR - 0.15)];
    beam(g, sa, sb, 0.55, 0.1, DECK);
    for (let k = 1; k < 7; k++) for (const s of [-1, 1]) {
      const q = k / 7.3, x = sa[0] + (sb[0] - sa[0]) * q, z = sa[2] + (sb[2] - sa[2]) * q;
      cyl(g, 0.07, 0.07, ty + 0.3, PILE, x - s * bd[1] * 0.27, 0.15, z + s * bd[0] * 0.27, 5);
    }
    hull(g, 1.0, 0.36, 0.16, 0x6b4a2e, 3.6, 0.18, 4.4, 0.6, 0.1, 0x8f6c44);
    hull(g, 0.9, 0.34, 0.16, 0x6b4a2e, -1.2, 0.18, 3.4, -0.4, 0.1, 0x8f6c44);
    hull(g, 0.9, 0.34, 0.16, 0x6b4a2e, -0.8, 0.18, -2.9, 0.3, 0.1, 0x8f6c44);
  });

  // =====================================================================================================
  // DALE: a small walled town of bell-towers and tiled roofs in a loop of the river
  def('dale', 40, (g) => {
    const WALL = 0xd3c6a4, CREAM = 0xeadcb8, TILES = [0xb8573a, 0xc86d44, 0xa64b34], GOLD = 0xf0b91e, rnd = kit.rand(61);
    disc(g, 4.9, 0.2, 0x8fa558, 0, 0, 0, 18);
    const loop = []; for (let a = -0.9; a <= 2.5; a += 0.34) loop.push(polar(a, 4.2));
    ribbon(g, loop, 0.6, 0.2, 0x5d93bd);
    ringWall(g, 3.3, 0.9, 0.26, WALL, 0, 0.2, 0, 16);
    cyl(g, 3.1, 3.1, 0.35, 0xbfb291, 0, 0.2, 0, 16);
    for (let k = 0; k < 6; k++) { const [x, z] = polar((k / 6) * PI * 2 + 1.5, 3.2); cyl(g, 0.4, 0.44, 1.35, WALL, x, 0.2, z, 8); cone(g, 0.52, 0.6, TILES[0], x, 1.55, z, 8); }
    const ag = 0.45, [gx, gz] = polar(ag, 3.25), gate = grp(g, gx, 0.2, gz, ag);
    box(gate, 0.95, 1.25, 0.6, WALL); arch(gate, 0.46, 0.75, 0x2e2620, 0, 0, 0.3, 0, 0.06); gable(gate, 1.1, 0.45, 0.75, TILES[2], 0, 1.25, 0);
    for (const [x, z] of [[-1.5, 1.2], [0.1, 2.0], [1.7, 1.0], [2.1, -0.6], [0.7, -2.1], [-1.0, -1.9], [-2.2, -0.4], [0.5, 0.5], [-0.5, 1.1], [1.0, -0.8], [-1.0, -0.3]]) {
      house(g, 0.75, 0.6 + rnd() * 0.3, 1.0, CREAM, TILES[Math.floor(rnd() * 3)], x, 0.55, z, rnd() * PI, 0.5, 0.08);
    }
    const bell = (x, z, h, w) => {
      box(g, w, h, w, CREAM, x, 0.55, z);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.1, 0.46, 0.1, CREAM, x + sx * (w / 2 - 0.05), 0.55 + h, z + sz * (w / 2 - 0.05));
      ball(g, 0.17, GOLD, x, 0.55 + h + 0.22, z, 0);
      box(g, w + 0.12, 0.08, w + 0.12, WALL, x, 0.55 + h + 0.46, z);
      hip(g, w + 0.22, 0.75, w + 0.22, TILES[0], x, 0.55 + h + 0.54, z);
    };
    bell(-0.4, -0.7, 3.0, 0.6); bell(1.3, 0.1, 2.2, 0.55); bell(-1.5, 0.3, 1.9, 0.5);
  });

  // =====================================================================================================
  // THRANDUIL'S HALLS: great stone doors in a wooded hill, the bridge over the dark Forest River, beeches
  def('thranduils-halls', 48, (g) => {
    const cx = -0.6, cz = -1.6, R = 4.2, H = 4.8, STONE = 0xb5b0a1, rf = (u) => 1 - 0.55 * Math.pow(u, 1.4);
    const ag = 0.262, d = [Math.sin(ag), Math.cos(ag)], Q = (r) => [cx + d[0] * r, cz + d[1] * r];
    disc(g, 5.8, 0.2, 0x66823f, 0, 0, 0.4, 20);
    massif(g, { x: cx, z: cz, r: R, h: H, prof: (u) => [rf(u), u], rings: 4, seg: 13, noise: 0.07, seed: 71, color: (u, ny, q) => (ny < 0.3 && q < 0.45 ? 0x8a877a : mix(0x557f38, 0x6c9645, q)) });
    ribbon(g, [[-5.3, 1.7], [-2.6, 3.3], [Q(5.45)[0], Q(5.45)[1]], [3.5, 2.5], [5.4, 0.2]], 0.95, 0.2, 0x2c4558, 0.07);
    // the doors
    const door = grp(g, Q(3.8)[0], 0.2, Q(3.8)[1], ag);
    box(door, 2.3, 2.9, 1.2, STONE, 0, 0, -0.4);
    gable(door, 2.7, 0.75, 1.4, 0x9a9588, 0, 2.9, -0.4);
    arch(door, 1.3, 2.4, 0x4e5f48, 0, 0, 0.2, 0, 0.1);
    box(door, 0.06, 2.3, 0.14, 0x26301f, 0, 0, 0.2);
    for (const s of [-1, 1]) { cyl(door, 0.17, 0.2, 2.7, 0xcfcabb, s * 0.92, 0, 0.3, 6); glowBall(door, 0.13, 0xffd36a, s * 0.92, 2.9, 0.3); }
    // the bridge
    const b0 = Q(4.25), b1 = Q(4.95), b2 = Q(5.95), b3 = Q(6.65);
    beam(g, [b0[0], 0.25, b0[1]], [b1[0], 0.72, b1[1]], 0.62, 0.14, STONE);
    beam(g, [b1[0], 0.72, b1[1]], [b2[0], 0.72, b2[1]], 0.62, 0.14, STONE);
    beam(g, [b2[0], 0.72, b2[1]], [b3[0], 0.25, b3[1]], 0.62, 0.14, STONE);
    // beeches: smooth grey boles
    const LEAF = [0x4f8038, 0x5f9040, 0x6a9a3a, 0xc08a34, 0x477535];
    const beech = (x, y, z, s, k) => tree(g, x, y, z, s, LEAF[k % 5], 0xa9a59b, k);
    [[0, 0, 1.6], [-1.1, 0.5, 1.25], [1.0, -0.5, 1.35], [0.1, -1.2, 1.2], [0.9, 0.8, 1.1], [-1.2, -0.8, 1.3]].forEach(([x, z, s], k) => beech(cx + x, H - 0.1, cz + z, s, k));
    [[2.6, 0.5], [3.5, 0.45], [-0.2, 0.5], [-1.0, 0.55], [1.9, 0.6]].forEach(([a, u], k) => { const r = R * rf(u); beech(cx + Math.cos(a) * r, H * u - 0.2, cz + Math.sin(a) * r, 1.1, k + 2); });
    [[-3.9, 2.4, 1.2], [-4.9, 0.2, 1.1], [3.7, 0.9, 1.2], [4.5, -1.5, 1.0], [2.9, 4.2, 1.0], [-1.5, 4.9, 1.0], [-3.3, 4.3, 0.9], [4.6, 2.9, 0.9]].forEach(([x, z, s], k) => beech(x, 0.2, z, s, k + 1));
  });

  // =====================================================================================================
  // THE GREY HAVENS: stone quays and two slender towers on the firth of Lune, a white ship at the quay
  def('grey-havens', 50, (g) => {
    const STONE = 0xb4b0a4, WHITE = 0xe9e6dd, SLATE = 0x5f7a92, SHIP = 0xfbfaf6;
    cyl(g, 6.0, 6.0, 0.18, 0x4a82b0, 0, 0, 0.3, 24);
    massif(g, { x: -0.6, z: -4.5, r: 3.0, sx: 1.8, sz: 0.85, h: 1.0, prof: (u) => [1 - 0.25 * u, u], rings: 2, seg: 12, noise: 0.06, seed: 81, color: (u, ny, q) => (ny > 0.8 ? mix(0x7d9a58, 0x90a862, q) : 0x9d998c) });
    box(g, 7.4, 0.75, 1.3, STONE, -0.3, 0.15, -1.9);
    box(g, 1.15, 0.75, 4.3, STONE, -3.4, 0.15, 0.5);
    for (const x of [-2.2, -0.9, 0.4, 1.7]) box(g, 0.14, 0.2, 0.14, 0x8f8b80, x, 0.9, -1.4);
    const tower = (x, z, h) => {
      cyl(g, 0.3, 0.44, h, WHITE, x, 0.9, z, 8);
      cyl(g, 0.5, 0.34, 0.2, STONE, x, 0.9 + h, z, 8);
      cyl(g, 0.27, 0.3, 0.6, WHITE, x, 1.1 + h, z, 8);
      cone(g, 0.42, 1.3, SLATE, x, 1.7 + h, z, 8);
      glowBall(g, 0.09, 0xfff6c8, x, 3.05 + h, z);
    };
    tower(-3.4, 2.0, 3.6); tower(2.8, -1.9, 5.0);
    house(g, 1.3, 0.8, 2.4, 0xdcd7c9, SLATE, -1.6, 1.0, -3.7, PI / 2, 0.7);
    house(g, 1.1, 0.7, 1.4, 0xdcd7c9, SLATE, 0.8, 1.0, -3.6, 0, 0.6);
    pine(g, -4.4, 1.0, -4.3, 0.9, 0x4a7446); pine(g, 3.6, 1.0, -4.5, 0.8, 0x4a7446);
    // the white ship
    const ship = hull(g, 4.2, 1.2, 0.62, SHIP, 0.7, 0.16, 1.4, 0.25, 0.35, 0xe2d8bc);
    beam(ship, [2.0, 0.9, 0], [2.5, 1.7, 0], 0.17, 0.17, SHIP);
    beam(ship, [2.5, 1.65, 0], [2.3, 2.3, 0], 0.15, 0.15, SHIP);
    beam(ship, [2.25, 2.3, 0], [2.75, 2.15, 0], 0.14, 0.14, SHIP);
    beam(ship, [-2.0, 0.85, 0], [-2.4, 1.6, 0], 0.15, 0.15, SHIP);
    cyl(ship, 0.05, 0.06, 3.2, 0xb09a6c, 0.1, 0.45, 0, 5);
    box(ship, 0.08, 0.08, 2.1, 0xb09a6c, 0.1, 3.35, 0, -0.85);
    glowBox(ship, 0.05, 1.95, 1.9, 0xfbf9f1, 0.18, 1.4, 0.05, -0.85);
  });

  // =====================================================================================================
  // THE ARGONATH: the Pillars of the Kings, left hand raised palm outward, an axe in the right
  def('argonath', 55, (g) => {
    const ST = 0xcdc6b7, ST2 = 0xaba494;
    cyl(g, 6.5, 6.5, 0.18, 0x4a82b0, 0, 0, 0, 24).scale.x = 0.62;
    const cliff = (u, ny, q) => (ny > 0.8 ? mix(0x5f8040, 0x73934a, q) : mix(0x5b5750, 0x7d776d, q));
    massif(g, { x: -4.2, z: -2.6, r: 2.2, sz: 1.7, h: 4.8, prof: (u) => [1 - 0.4 * u, u], rings: 3, seg: 11, noise: 0.09, seed: 91, color: cliff });
    massif(g, { x: 4.2, z: -2.6, r: 2.2, sz: 1.7, h: 4.2, prof: (u) => [1 - 0.4 * u, u], rings: 3, seg: 11, noise: 0.09, seed: 92, color: cliff });
    for (const [x, y, z, s] of [[-4.6, 4.8, -3.4, 0.8], [-4.0, 4.8, -1.8, 0.7], [4.4, 4.2, -3.6, 0.8], [4.6, 4.2, -2.0, 0.7]]) pine(g, x, y, z, s);
    const king = (x, z) => {
      const k = grp(g, x, 0, z); k.scale.setScalar(1.2);
      box(k, 1.9, 1.8, 1.9, ST2);
      box(k, 2.15, 0.22, 2.15, ST, 0, 1.8, 0);
      box(k, 1.7, 4.6, 0.45, ST2, 0, 2.0, -0.6);                 // cloak
      cyl(k, 0.62, 0.95, 3.0, ST, 0, 2.02, 0, 6);                // robe
      box(k, 1.5, 1.8, 0.95, ST, 0, 5.02, 0);                    // body
      box(k, 2.05, 0.45, 1.05, ST, 0, 6.4, 0);                   // shoulders
      cyl(k, 0.42, 0.46, 0.8, ST, 0, 6.85, 0, 6);                // head
      box(k, 0.5, 0.5, 0.3, ST2, 0, 6.6, 0.42);                  // beard
      cyl(k, 0.62, 0.52, 0.22, ST2, 0, 7.5, 0, 6);               // crown
      cyl(k, 0.34, 0.52, 0.45, ST, 0, 7.7, 0, 6);                // helm
      cone(k, 0.16, 0.3, ST2, 0, 8.12, 0, 5);
      beam(k, [0.9, 6.55, 0.1], [2.0, 6.2, 0.45], 0.5, 0.5, ST);          // left arm, raised in warning
      beam(k, [2.0, 6.1, 0.45], [2.35, 7.5, 0.7], 0.44, 0.44, ST);
      box(k, 0.7, 0.95, 0.22, ST, 2.38, 7.4, 0.82);
      beam(k, [-1.0, 6.55, 0], [-1.25, 4.5, 0.5], 0.48, 0.48, ST);        // right arm on the axe
      cyl(k, 0.1, 0.1, 3.5, ST2, -1.3, 2.02, 0.65, 5);
      box(k, 0.16, 1.0, 0.85, ST2, -1.3, 4.7, 1.1);
    };
    king(-2.35, 2.4); king(2.35, 2.4);
    for (const [x, z] of [[-0.3, -3.0], [0.3, -1.2], [-0.1, 0.7]]) hull(g, 0.8, 0.26, 0.12, 0x8f8f86, x, 0.18, z, -PI / 2 + 0.1, 0.08);
  });

  // =====================================================================================================
  // DUNHARROW: the Stair of the Hold up the cliff, the Firienfeld, the standing stones and the Dark Door
  def('dunharrow', 45, (g) => {
    const ROAD = 0xdccfa6, pz0 = 0.6, PR = 5.0, PH = 4.0, rnd = kit.rand(13);
    const face = (x, y) => pz0 + 0.85 * Math.sqrt(Math.max(0, Math.pow(PR * (1 - 0.3 * (y / PH)), 2) - x * x));
    disc(g, 5.9, 0.2, 0x7d9a50, 0, 0, 0.9, 20);
    massif(g, { x: 0.3, z: -4.3, r: 4.0, sx: 1.35, sz: 0.85, h: 10.2, rings: 6, seg: 11, noise: 0.12, seed: 101, pow: 1.1, color: (u, ny, q, y) => (y > 8.5 + q ? 0xe9e9e6 : mix(0x4d4a50, 0x68646a, q)) });
    massif(g, { z: pz0, r: PR, sz: 0.85, h: PH, prof: (u) => [1 - 0.3 * u, u], rings: 3, seg: 14, noise: 0.05, seed: 102, color: (u, ny, q) => (ny > 0.8 ? mix(0x7a9a4e, 0x8ba958, q) : mix(0x7b766c, 0x979185, q)) });
    // the zig-zag road
    const pts = [];
    for (let k = 0; k <= 5; k++) { const y = 0.22 + k * 0.76, x = (k % 2 ? -1 : 1) * 2.2 * (k === 5 ? 0.3 : 1); pts.push([x, y, face(x, y) + 0.2]); }
    for (let k = 0; k < 5; k++) beam(g, pts[k], pts[k + 1], 0.6, 0.3, ROAD);
    for (let k = 1; k < 5; k++) lump(g, 0.24, 0x77726a, pts[k][0] + (k % 2 ? -0.3 : 0.3), pts[k][1] + 0.3, pts[k][2], k, 1.0, 0);
    ribbon(g, [[2.2, face(2.2, 0.2) + 0.2], [2.9, 6.3]], 0.6, 0.2, ROAD);
    // the double row of standing stones across the Firienfeld
    for (let k = 0; k < 7; k++) for (const s of [-1, 1]) {
      const z = 2.9 - k * 0.72, hh = 0.5 + rnd() * 0.3;
      box(g, 0.24, hh, 0.2, 0x55514d, 0.2 + s * 0.5 - (2.9 - z) * 0.02, PH, z, rnd());
    }
    // the Dark Door under the Haunted Mountain, and the black firs of the Dimholt
    box(g, 1.7, 1.9, 1.0, 0x6a666a, 0.2, PH, -2.3);
    arch(g, 0.8, 1.4, 0x0e0c0e, 0.2, PH, -1.79, 0, 0.06);
    for (const [x, z, s] of [[-1.4, -1.7, 1.0], [-2.3, -1.2, 0.85], [1.8, -1.8, 1.0], [2.7, -1.4, 0.9], [-3.1, -0.6, 0.8], [3.4, -0.7, 0.8]]) pine(g, x, PH, z, s, 0x2f4a33);
  });
})();
