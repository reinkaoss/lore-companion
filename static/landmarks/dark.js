/* Landmarks of the Enemy and other grim places. Original low-poly designs made from the books' descriptions.
   See core.js for the contract. Camera looks from the south-east (+X, +Z), so fronts point to +Z and a little +X. */
(() => {
  const L = window.LANDMARKS, PI = Math.PI;
  const FACE = 0.603; // rotation.y that turns a local +Z front straight at the camera
  const hash = (a, b, c, s) => { const v = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719 + s * 4.1414) * 43758.5453; return v - Math.floor(v); };

  function tools(T, kit) {
    // colours are given as they should look on screen (the renderer outputs sRGB)
    const lin = (hex) => new T.Color(hex).convertSRGBToLinear();
    const M = (hex, o) => kit.mat(lin(hex), o);
    const G = (hex, o) => new T.MeshBasicMaterial(Object.assign({ color: lin(hex) }, o));
    const halo = (hex, opacity = 0.3) => G(hex, { transparent: true, opacity, depthWrite: false });

    // move every vertex a little, the same way for vertices that share a position; the bottom stays on the ground
    const jitter = (geo, amt, seed = 1, ay = amt * 0.5) => {
      geo.computeBoundingBox();
      const y0 = geo.boundingBox.min.y, p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.round(x * 40), b = Math.round(y * 40), c = Math.round(z * 40);
        const base = y - y0 < 1e-4;
        p.setXYZ(i, x + (hash(a, b, c, seed) - 0.5) * 2 * amt, base ? y : y + (hash(a, b, c, seed + 7) - 0.5) * 2 * ay, z + (hash(a, b, c, seed + 13) - 0.5) * 2 * amt);
      }
      return geo;
    };

    // a rough rocky peak standing on the ground (or on o.y); o.tip gives it a differently coloured summit
    const crag = (parent, r, h, x, z, hex, seed = 1, o = {}) => {
      const geo = jitter(new T.ConeGeometry(r, h, o.seg || 7, o.hs || 3), r * (o.j === undefined ? 0.14 : o.j), seed, h * 0.04);
      let m;
      if (o.tip) {
        const p = geo.attributes.position, col = [], c0 = lin(hex), c1 = lin(o.tip), lim = h * ((o.tipAt === undefined ? 0.7 : o.tipAt) - 0.5);
        for (let i = 0; i < p.count; i++) { const c = p.getY(i) > lim ? c1 : c0; col.push(c.r, c.g, c.b); }
        geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
        m = kit.mat(0xffffff, { vertexColors: true });
      } else m = M(hex);
      const mesh = new T.Mesh(geo, m); mesh.position.set(x, (o.y || 0) + h / 2, z); parent.add(mesh); return mesh;
    };

    const merlonRing = (parent, r, y, n, m, w = 0.36, h = 0.42, phase = 0) => {
      for (let i = 0; i < n; i++) { const a = phase + i / n * PI * 2; kit.box(parent, w, h, w * 0.7, m, Math.sin(a) * r, y + h / 2, Math.cos(a) * r).rotation.y = a; }
    };
    const merlonLine = (parent, x1, z1, x2, z2, y, n, m, w = 0.36, h = 0.42) => {
      const th = Math.atan2(-(z2 - z1), x2 - x1);
      for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; kit.box(parent, w, h, w * 0.7, m, x1 + (x2 - x1) * t, y + h / 2, z1 + (z2 - z1) * t).rotation.y = th; }
    };
    // a small flat panel (window, door) standing on a round wall at angle a
    const slit = (parent, r, a, y, w, h, m, d = 0.08) => { const b = kit.box(parent, w, h, d, m, Math.sin(a) * r, y, Math.cos(a) * r); b.rotation.y = a; return b; };

    // a hill or mountain from rings of points: rows = [[radius, y, colour], ...]. Returns the mesh and at(phi, t), a point on its surface.
    const mound = (parent, rows, segs, o = {}) => {
      const seed = o.seed || 1, wob = o.wob === undefined ? 0.08 : o.wob, pos = [], col = [], idx = [], P = [];
      rows.forEach(([r, y, hex], i) => {
        P.push([]);
        const c = lin(hex === undefined ? (o.color || 0x666666) : hex);
        for (let j = 0; j < segs; j++) {
          const a = j / segs * PI * 2;
          let rr = r * (1 + wob * Math.sin(3 * a + seed + i * 0.6) + wob * 1.6 * (hash(i, j, 0, seed) - 0.5)), yy = y;
          if (o.shape) [rr, yy] = o.shape(i, j, a, rr, yy);
          const v = [Math.sin(a) * rr, yy, Math.cos(a) * rr];
          P[i].push(v); pos.push(v[0], v[1], v[2]); col.push(c.r, c.g, c.b);
        }
      });
      for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < segs; j++) {
        const a = i * segs + j, b = i * segs + (j + 1) % segs, c = a + segs, d = b + segs;
        idx.push(a, b, c, b, d, c);
      }
      if (o.cap !== false) {
        const last = rows[rows.length - 1], c = lin(o.capColor === undefined ? last[2] : o.capColor), n = pos.length / 3, top = (rows.length - 1) * segs;
        pos.push(0, last[1] + (o.capRise || 0), 0); col.push(c.r, c.g, c.b);
        for (let j = 0; j < segs; j++) idx.push(top + j, top + (j + 1) % segs, n);
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
      geo.setIndex(idx); geo.computeVertexNormals();
      const mesh = new T.Mesh(geo, kit.mat(0xffffff, { vertexColors: true, side: T.DoubleSide }));
      parent.add(mesh);
      const mix = (A, B, k) => [A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k, A[2] + (B[2] - A[2]) * k];
      const at = (phi, t, lift = 0) => {
        const f = (((phi / (2 * PI)) % 1) + 1) % 1 * segs, j0 = Math.floor(f) % segs, j1 = (j0 + 1) % segs, u = f - Math.floor(f);
        const i0 = Math.max(0, Math.min(rows.length - 2, Math.floor(t))), v = t - i0;
        const p = mix(mix(P[i0][j0], P[i0][j1], u), mix(P[i0 + 1][j0], P[i0 + 1][j1], u), v), hr = Math.hypot(p[0], p[2]) || 1;
        return new T.Vector3(p[0] + p[0] / hr * lift, p[1] + lift * 0.6, p[2] + p[2] / hr * lift);
      };
      return { mesh, at };
    };

    // a band lying on a mound: pts = [[phi, t, width], ...]
    const ribbon = (parent, surf, pts, m, lift = 0.1) => {
      const pos = [], idx = [];
      pts.forEach(([phi, t, w], i) => {
        const c = surf(phi, t), d = w / 2 / (Math.hypot(c.x, c.z) || 1), a = surf(phi - d, t, lift), b = surf(phi + d, t, lift);
        pos.push(a.x, a.y, a.z, b.x, b.y, b.z);
        if (i) { const q = i * 2; idx.push(q - 2, q - 1, q, q - 1, q + 1, q); }
      });
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setIndex(idx);
      const mesh = new T.Mesh(geo, m); parent.add(mesh); return mesh;
    };

    // a hollow round tower with a broken, uneven top (m should be double-sided)
    const ruinTower = (parent, rt, rb, h, seg, m, x, y, z, bite, seed = 1) => {
      const geo = new T.CylinderGeometry(rt, rb, h, seg, 1, true), p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) {
        const j = Math.round((((Math.atan2(p.getX(i), p.getZ(i)) / (2 * PI)) % 1) + 1) % 1 * seg) % seg;
        p.setY(i, h / 2 - hash(j, 1, 0, seed) * bite);
      }
      const mesh = new T.Mesh(geo, m); mesh.position.set(x, y + h / 2, z); parent.add(mesh); return mesh;
    };

    const deadTree = (parent, x, y, z, h, m, seed = 1) => {
      const t = new T.Group(); t.position.set(x, y, z); t.rotation.z = (hash(seed, 5, 0, 1) - 0.5) * 0.25; parent.add(t);
      kit.cyl(t, 0.07, 0.19, h, m, 0, h / 2, 0, 5);
      for (let i = 0; i < 3; i++) {
        const piv = new T.Group(), len = h * (0.34 + hash(seed, i, 1, 2) * 0.2), tilt = 0.6 + hash(seed, i, 2, 2) * 0.5;
        piv.position.y = h * (0.45 + i * 0.2); piv.rotation.y = hash(seed, i, 3, 2) * PI * 2 + i * 2.1; t.add(piv);
        kit.cyl(piv, 0.03, 0.09, len, m, -Math.sin(tilt) * len / 2, Math.cos(tilt) * len / 2, 0, 4).rotation.z = tilt;
      }
      return t;
    };

    // a lumpy boulder or puff of smoke (faces stay joined, unlike kit.rock)
    const rockAt = (parent, r, x, y, z, hex, seed = 1, sy = 0.85) => {
      const mesh = new T.Mesh(jitter(new T.IcosahedronGeometry(r, 1), r * 0.17, seed, r * 0.17), M(hex));
      mesh.position.set(x, y, z); mesh.scale.y = sy; parent.add(mesh); return mesh;
    };
    // an irregular patch of ground so the model does not float
    const ground = (parent, r, hex, seed = 1, sx = 1, sz = 1, x = 0, z = 0) => {
      const mesh = new T.Mesh(jitter(new T.CylinderGeometry(r, r * 1.04, 0.25, 12), r * 0.06, seed, 0), M(hex));
      mesh.position.set(x, 0.125, z); mesh.scale.set(sx, 1, sz); parent.add(mesh); return mesh;
    };
    return { lin, M, G, halo, jitter, crag, merlonRing, merlonLine, slit, mound, ribbon, ruinTower, deadTree, rockAt, ground };
  }

  /* ------------------------------------------------------------------ Barad-dur */
  L.define('barad-dur', { size: 70, build(T, kit) {
    const k = tools(T, kit), g = new T.Group();
    const iron = k.M(0x3c3b47, { roughness: 0.6, metalness: 0.2 }), black = k.M(0x25242b, { roughness: 0.65, metalness: 0.2 }), trim = k.M(0x5d5b6a, { roughness: 0.55, metalness: 0.25 });
    // the dark rock it grows from
    k.crag(g, 5.6, 4.4, 0, 0, 0x3d3633, 3, { seg: 9, hs: 2 });
    k.crag(g, 2.3, 3.8, -3.7, 1.9, 0x342f2d, 5);
    k.crag(g, 2.1, 3.0, 3.9, 1.2, 0x3d3633, 8);
    k.crag(g, 2.5, 5.0, 2.6, -3.4, 0x2f2a29, 11);
    k.crag(g, 2.6, 5.6, -3.0, -3.0, 0x342f2d, 14);
    k.crag(g, 1.5, 1.8, 1.6, 4.4, 0x3d3633, 17);
    // tier upon tier
    const tier = (yb, h, rb, rt, rot, body) => {
      kit.cyl(g, rt, rb, h, body, 0, yb + h / 2, 0, 8).rotation.y = rot;
      kit.cyl(g, rt + 0.34, rt, 0.5, trim, 0, yb + h - 0.1, 0, 8).rotation.y = rot;
      k.merlonRing(g, rt + 0.2, yb + h + 0.15, 16, black, 0.2 + rt * 0.12, 0.5, rot);
    };
    tier(1.4, 4.6, 3.6, 3.0, PI / 8, iron);
    tier(6.0, 4.2, 2.6, 2.15, 0, black);
    tier(10.2, 3.8, 1.9, 1.55, PI / 8, iron);
    tier(14.0, 3.4, 1.35, 1.1, 0, black);
    // spiked turrets clinging to the lower tiers
    for (const a of [PI / 4, 3 * PI / 4, -PI / 4, -3 * PI / 4]) {
      const x = Math.sin(a) * 3.45, z = Math.cos(a) * 3.45;
      kit.cyl(g, 0.55, 0.8, 7.0, black, x, 4.4, z, 6);
      kit.cyl(g, 0.8, 0.55, 0.4, trim, x, 8.0, z, 6);
      kit.cone(g, 0.62, 2.3, black, x, 9.35, z, 6);
    }
    for (const a of [0, PI / 2, PI, -PI / 2]) {
      const x = Math.sin(a) * 2.3, z = Math.cos(a) * 2.3;
      kit.cyl(g, 0.36, 0.5, 6.0, iron, x, 9.0, z, 5);
      kit.cone(g, 0.5, 2.0, black, x, 13.0, z, 5);
    }
    // ember-lit slits
    const ember = k.G(0xc2401a);
    for (const a of [0, PI / 4, PI / 2]) k.slit(g, 3.08, a, 4.2, 0.26, 0.85, ember);
    for (const a of [PI / 8, 3 * PI / 8]) k.slit(g, 2.2, a, 8.4, 0.22, 0.7, ember);
    // gate and the iron bridge
    const front = new T.Group(); front.rotation.y = -0.35; g.add(front);
    kit.box(front, 1.7, 2.5, 1.2, black, 0, 2.5, 3.2);
    kit.box(front, 0.8, 1.5, 0.1, k.M(0x08070a), 0, 2.2, 3.82);
    kit.box(front, 1.1, 0.28, 4.0, trim, 0, 1.3, 5.6);
    kit.box(front, 0.5, 1.2, 0.5, black, 0, 0.6, 5.6);
    kit.box(front, 0.5, 1.2, 0.5, black, 0, 0.6, 7.2);
    // crown: two horns and the Eye between them
    const top = new T.Group(); top.position.y = 17.4; top.rotation.y = FACE; top.scale.setScalar(1.35); g.add(top);
    kit.cyl(top, 1.75, 0.85, 0.9, trim, 0, 0.35, 0, 8);
    for (const s of [-1, 1]) {
      kit.cyl(top, 0.3, 0.52, 1.9, black, s * 1.2, 1.6, 0, 5).rotation.z = -s * 0.22;
      kit.cone(top, 0.31, 1.9, black, s * 1.163, 3.445, 0, 5).rotation.z = s * 0.26;
    }
    const eye = (sx, sy, sz, m) => kit.ball(top, 1, m, 0, 2.2, 0, 2).scale.set(sx, sy, sz);
    eye(1.3, 0.8, 0.3, k.halo(0xff5a10, 0.26));
    eye(0.86, 0.45, 0.24, k.G(0xff6412));
    eye(0.5, 0.36, 0.28, k.G(0xffc23d));
    eye(0.1, 0.36, 0.32, k.G(0x160604));
    return g;
  } });

  /* ------------------------------------------------------------------ Mount Doom */
  L.define('mount-doom', { size: 80, build(T, kit) {
    const k = tools(T, kit), g = new T.Group();
    const lava = k.G(0xff7a18, { side: T.DoubleSide }), hot = k.G(0xffd04a, { side: T.DoubleSide });
    const m = k.mound(g, [[6.6, 0, 0x625c57], [5.3, 1.0, 0x6f6963], [4.0, 2.6, 0x77706a], [3.0, 4.5, 0x6a635e], [2.3, 6.4, 0x57504c], [1.85, 7.9, 0x473f3c], [1.7, 8.6, 0x3b3331], [1.25, 8.0, 0x6a2c16]], 12, {
      seed: 4, wob: 0.07, cap: false,
      shape: (i, j, a, r, y) => i === 6 ? [r, y + (hash(j, 3, 0, 9) - 0.5) * 0.5 - 0.5 * Math.max(0, Math.cos(a - 0.45))] : [r, y],
    });
    // the crater
    kit.cyl(g, 1.35, 1.35, 0.1, lava, 0, 8.08, 0, 10);
    kit.ball(g, 0.8, hot, 0, 8.1, 0).scale.y = 0.4;
    // lava down the south side
    const main = [], branch = [], second = [];
    for (let t = 6.5; t >= 0.2; t -= 0.25) main.push([0.22 + 0.16 * Math.sin(t * 1.4 + 0.5), t, 0.5 + (6.5 - t) * 0.08]);
    for (let t = 3.5; t >= 0.2; t -= 0.25) branch.push([0.097 - (3.5 - t) * 0.21, t, 0.3 + (3.5 - t) * 0.07]);
    for (let t = 6.4; t >= 4.2; t -= 0.2) second.push([1.0 + 0.1 * Math.sin(t * 2), t, 0.12 + (t - 4.2) * 0.12]);
    k.ribbon(g, m.at, main, lava); k.ribbon(g, m.at, branch, lava); k.ribbon(g, m.at, second, lava);
    k.ribbon(g, m.at, main.slice(0, 14).map(([p, t, w]) => [p, t, w * 0.4]), hot, 0.14);
    // Sammath Naur, the door in the east flank
    const door = new T.Group(); door.position.copy(m.at(1.45, 3.4)); door.rotation.y = 1.45; g.add(door);
    kit.box(door, 1.25, 1.45, 1.3, k.M(0x2e2826), 0, 0.5, -0.4);
    kit.box(door, 1.6, 0.28, 1.45, k.M(0x3b3432), 0, 1.3, -0.35);
    kit.box(door, 0.66, 0.98, 0.1, k.G(0xff4a12), 0, 0.42, 0.26);
    kit.box(door, 1.7, 0.22, 1.5, k.M(0x4b4441), 0, -0.2, -0.1);
    // smoke
    for (const [r, x, y, z, hex] of [[0.8, 0.1, 9.5, 0, 0x7a3f2a], [1.1, -0.3, 10.5, -0.1, 0x3c3836], [0.9, 0.7, 11.0, -0.5, 0x35312f], [1.35, -1.2, 11.5, -0.3, 0x2f2c2b], [1.0, -2.5, 12.2, -0.5, 0x383433], [0.7, -3.5, 12.6, -0.6, 0x423e3c]])
      kit.ball(g, r, k.M(hex), x, y, z, 1).scale.y = 0.85;
    // cinders at the foot
    k.rockAt(g, 0.7, 5.4, 0.3, 3.0, 0x47413e, 3); k.rockAt(g, 0.5, -5.0, 0.25, 3.8, 0x4d4743, 5); k.rockAt(g, 0.6, 3.2, 0.3, 5.3, 0x47413e, 8);
    return g;
  } });

  /* ------------------------------------------------------------------ Minas Morgul */
  L.define('minas-morgul', { size: 55, build(T, kit) {
    const k = tools(T, kit), g = new T.Group(), s = new T.Group(); s.rotation.y = 0.3; g.add(s);
    const pale = k.M(0xd3e2cb), pale2 = k.M(0xb7cbb2), shade = k.M(0x8fa590), hole = k.M(0x0d120e), sick = k.G(0x9dff86);
    k.ground(s, 6.1, 0x34383a, 4, 1, 1, 0, 0.5);
    // the cleft in the Mountains of Shadow
    k.crag(s, 3.0, 10.5, -3.6, -3.0, 0x3a3e47, 2);
    k.crag(s, 3.2, 9.5, 3.5, -3.4, 0x33373f, 5);
    k.crag(s, 3.0, 7.5, 0, -4.6, 0x2c3037, 9);
    k.crag(s, 2.1, 5.5, -4.7, 0.3, 0x33373f, 12);
    k.crag(s, 2.1, 5.0, 4.8, -0.4, 0x3a3e47, 15);
    kit.cyl(s, 3.5, 4.2, 1.2, k.M(0x41454b), 0, 0.6, -0.4, 8).rotation.y = PI / 8;
    // walls
    const c = new T.Group(); c.position.set(0, 1.2, -0.4); s.add(c);
    kit.cyl(c, 2.9, 3.05, 1.8, pale, 0, 0.9, 0, 8).rotation.y = PI / 8;
    k.merlonRing(c, 2.82, 1.8, 16, pale, 0.42, 0.42, 0);
    kit.cyl(c, 2.0, 2.15, 1.7, pale2, 0, 2.65, 0, 8).rotation.y = PI / 8;
    k.merlonRing(c, 1.95, 3.5, 12, pale2, 0.36, 0.38, 0);
    for (const a of [-PI / 4, PI / 4, PI / 2]) k.slit(c, 1.96, a, 2.75, 0.22, 0.6, hole);
    // gate
    kit.box(c, 1.3, 2.1, 0.6, pale2, 0, 1.05, 2.75);
    kit.box(c, 0.66, 1.2, 0.1, hole, 0, 0.62, 3.03);
    // the tower and its glowing topmost course
    kit.cyl(c, 0.78, 1.05, 6.4, pale, 0, 6.7, 0, 8);
    for (const [a, y] of [[0.4, 5.4], [0.4, 7.4], [1.2, 6.4], [-0.4, 6.4]]) k.slit(c, 0.9, a, y, 0.18, 0.55, hole);
    kit.cyl(c, 1.12, 1.12, 0.9, sick, 0, 10.3, 0, 8);
    kit.cyl(c, 1.55, 1.55, 1.4, k.halo(0x9dff86, 0.22), 0, 10.3, 0, 10);
    kit.cyl(c, 1.25, 1.1, 0.35, pale, 0, 10.9, 0, 8);
    k.merlonRing(c, 1.12, 11.05, 8, pale, 0.3, 0.36, 0);
    kit.cone(c, 0.7, 1.8, shade, 0, 11.95, 0, 8);
    // the white bridge over the Morgulduin
    kit.box(s, 9.6, 0.06, 1.2, k.M(0x2b4a45, { roughness: 0.4 }), 0, 0.28, 4.4);
    kit.box(s, 0.95, 0.2, 3.9, pale, 0, 1.2, 4.2);
    kit.box(s, 0.6, 1.0, 0.45, pale2, 0, 0.6, 3.65);
    kit.box(s, 0.6, 1.0, 0.45, pale2, 0, 0.6, 5.2);
    kit.box(s, 1.5, 1.1, 0.9, k.M(0x41454b), 0, 0.55, 6.3);
    kit.box(s, 0.22, 0.6, 0.22, pale, -0.42, 1.55, 6.05); kit.box(s, 0.22, 0.6, 0.22, pale, 0.42, 1.55, 6.05);
    return g;
  } });

  /* ------------------------------------------------------------------ The Black Gate */
  L.define('black-gate', { size: 70, build(T, kit) {
    const k = tools(T, kit), g = new T.Group(), s = new T.Group(); s.rotation.y = 0.3; g.add(s);
    const stone = k.M(0x4a4952), stone2 = k.M(0x383740), iron = k.M(0x1b1b20, { roughness: 0.5, metalness: 0.3 }), rust = k.M(0x8a4a26), red = k.G(0xff3a1a);
    k.ground(s, 7.0, 0x504a45, 3, 1, 0.66);
    kit.box(s, 2.4, 0.06, 4.0, k.M(0x6f665c), 0, 0.3, 2.6);
    // the two mountain-walls closing in
    k.crag(s, 2.3, 7.6, -5.2, -1.6, 0x403b38, 2); k.crag(s, 2.2, 6.0, -3.4, -2.8, 0x4a4541, 4); k.crag(s, 1.5, 3.0, -6.0, 1.2, 0x4a4541, 6);
    k.crag(s, 2.4, 8.4, 5.3, -1.8, 0x4a4541, 3); k.crag(s, 2.1, 5.6, 3.3, -2.9, 0x403b38, 7); k.crag(s, 1.5, 2.8, 6.0, 1.0, 0x403b38, 9);
    // the rampart
    kit.box(s, 7.8, 3.4, 1.4, stone, 0, 1.7, 0);
    kit.box(s, 7.8, 0.3, 1.8, stone2, 0, 3.5, 0);
    k.merlonLine(s, -3.6, 0.76, -2.2, 0.76, 3.65, 2, stone2, 0.46, 0.5); k.merlonLine(s, 2.2, 0.76, 3.6, 0.76, 3.65, 2, stone2, 0.46, 0.5);
    k.merlonLine(s, -3.6, -0.76, 3.6, -0.76, 3.65, 9, stone2, 0.46, 0.5);
    // the gatehouse and the great iron doors
    kit.box(s, 4.2, 5.0, 2.0, stone2, 0, 2.5, 0);
    kit.box(s, 4.6, 0.4, 2.4, stone, 0, 5.1, 0);
    for (let i = 0; i < 6; i++) kit.cone(s, 0.22, 1.0, iron, -1.75 + i * 0.7, 5.8, 0.9, 4);
    kit.box(s, 3.0, 3.2, 0.2, iron, 0, 1.9, 1.0);
    kit.cyl(s, 0.9, 0.9, 0.2, iron, 0, 3.95, 1.0, 3).rotation.set(-PI / 2, 0, 0);
    s.children[s.children.length - 1].scale.x = 1.9;
    for (const y of [1.0, 2.1, 3.2]) kit.box(s, 3.06, 0.22, 0.3, rust, 0, y, 1.02);
    kit.box(s, 0.14, 3.3, 0.32, rust, 0, 1.95, 1.02);
    // the Towers of the Teeth
    for (const sx of [-1, 1]) {
      const t = new T.Group(); t.position.set(sx * 4.3, 0, 0.2); s.add(t);
      kit.cyl(t, 0.8, 1.25, 7.8, stone, 0, 3.9, 0, 4).rotation.y = PI / 4;
      kit.box(t, 1.8, 0.45, 1.8, stone2, 0, 7.95, 0);
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) kit.cone(t, 0.28, 1.3, iron, x * 0.68, 8.8, z * 0.68, 4);
      kit.cone(t, 0.5, 2.3, iron, 0, 9.3, 0, 4).rotation.y = PI / 4;
      kit.box(t, 0.24, 0.7, 0.08, red, -0.2, 6.3, 0.64); kit.box(t, 0.24, 0.7, 0.08, red, 0.2, 6.3, 0.64);
      kit.box(t, 0.08, 0.7, 0.24, red, 0.64, 6.3, -0.2); kit.box(t, 0.08, 0.7, 0.24, red, 0.64, 6.3, 0.2);
      k.rockAt(t, 1.2, sx * 0.7, 0.5, 0.9, 0x4a4541, 5 + sx);
    }
    return g;
  } });

  /* ------------------------------------------------------------------ Dol Guldur */
  L.define('dol-guldur', { size: 55, build(T, kit) {
    const k = tools(T, kit), g = new T.Group();
    const dark = k.M(0x34323a), dark2 = k.M(0x2a282f, { side: T.DoubleSide }), wood = k.M(0x2b2420);
    const hill = k.mound(g, [[5.8, 0, 0x4c5140], [5.0, 0.9, 0x5c5a4c], [4.0, 2.3, 0x6a6459], [3.3, 3.3, 0x6e685d], [2.9, 3.8, 0x625c52]], 10, { seed: 6, wob: 0.08 });
    const f = new T.Group(); f.position.y = 3.75; f.rotation.y = 0.35; f.scale.setScalar(1.25); g.add(f);
    // the broken keep
    kit.box(f, 2.6, 1.8, 2.0, dark, -0.5, 0.9, 0);
    kit.box(f, 1.0, 1.6, 2.0, dark, -1.3, 2.6, 0);
    kit.box(f, 0.9, 0.8, 0.8, dark, 0.2, 2.2, -0.6);
    kit.box(f, 0.5, 2.6, 0.5, dark, -1.55, 4.3, -0.75);
    kit.box(f, 0.7, 1.0, 0.08, k.M(0x0b0a0d), -0.3, 0.5, 1.01);
    // the Necromancer's tower, its top fallen in, and a lesser one
    k.ruinTower(f, 0.8, 1.05, 5.6, 7, dark2, 1.2, 0, 0.3, 2.3, 4);
    k.ruinTower(f, 0.5, 0.65, 2.4, 6, dark2, -1.7, 0, 1.3, 1.2, 9);
    const tw = new T.Group(); tw.position.set(1.2, 0, 0.3); f.add(tw);
    k.slit(tw, 0.96, FACE - 0.35, 2.7, 0.3, 0.8, k.G(0xa58cff));
    // what is left of the outer wall
    [1.3, 0.7, 0, 1.5, 0.9, 0, 1.1, 0.5, 1.4, 0, 0.8].forEach((h, i) => {
      if (!h) return;
      const a = i / 11 * PI * 2 + 0.3, p = hill.at(a, 3.2), b = kit.box(g, 1.75, h, 0.4, dark, p.x, p.y + h / 2 - 0.25, p.z);
      b.rotation.y = a; b.rotation.z = (hash(i, 1, 1, 3) - 0.5) * 0.2;
    });
    // dead trees and stones
    for (const [a, t, h, sd] of [[0.1, 0.5, 2.5, 1], [0.9, 0.3, 2.1, 2], [1.6, 0.6, 2.7, 3], [-0.7, 0.4, 2.3, 4], [-1.5, 0.3, 2.0, 5], [2.5, 0.5, 2.4, 6], [3.6, 0.4, 2.2, 7], [0.5, 1.4, 1.9, 8]]) {
      const p = hill.at(a, t); k.deadTree(g, p.x, p.y - 0.1, p.z, h, wood, sd);
    }
    k.rockAt(g, 0.55, 3.4, 1.5, 2.4, 0x57524a, 2); k.rockAt(g, 0.5, -2.9, 1.8, 2.9, 0x5d584f, 5); k.rockAt(g, 0.45, 4.9, 0.6, -1.2, 0x57524a, 8);
    return g;
  } });

  /* ------------------------------------------------------------------ Isengard */
  L.define('isengard', { size: 60, build(T, kit) {
    const k = tools(T, kit), g = new T.Group(), s = new T.Group(); s.rotation.y = 0.35; g.add(s);
    const wall = k.M(0x4b4844, { side: T.DoubleSide }), wall2 = k.M(0x3b3833), black = k.M(0x1d1d24, { roughness: 0.5, metalness: 0.15 }), pier = k.M(0x4b4b5a, { roughness: 0.45, metalness: 0.15 });
    kit.cyl(s, 5.75, 5.95, 0.2, k.M(0x57523f), 0, 0.1, 0, 20);
    kit.cyl(s, 5.05, 5.05, 0.06, k.M(0x4a463b), 0, 0.23, 0, 20);
    // the ring-wall, running out from the mountain's feet and back to it
    s.add(new T.Mesh(new T.LatheGeometry([new T.Vector2(4.95, 0.1), new T.Vector2(5.0, 1.3), new T.Vector2(5.5, 1.3), new T.Vector2(5.7, 0.1)], 20), wall));
    k.crag(s, 2.3, 4.4, -1.9, -5.4, 0x4e4a47, 3); k.crag(s, 2.5, 5.6, 1.3, -5.8, 0x454240, 6); k.crag(s, 1.8, 3.2, 3.9, -4.5, 0x4e4a47, 9); k.crag(s, 1.7, 2.8, -4.2, -4.2, 0x454240, 12);
    // the gate in the south wall and the road to the tower
    kit.box(s, 2.0, 2.1, 1.3, wall2, 0, 1.05, 5.3);
    kit.box(s, 0.95, 1.3, 0.1, k.M(0x0c0c0e), 0, 0.75, 5.96);
    k.merlonLine(s, -1.0, 5.72, 1.0, 5.72, 2.1, 3, wall2, 0.42, 0.4);
    kit.box(s, 0.85, 0.05, 3.2, k.M(0x7d7765), 0, 0.28, 3.3);
    // the pits and forges
    const vent = k.G(0xff7a2a), pit = k.M(0x1c1a19);
    for (const [x, z] of [[-2.9, 1.8], [3.0, 1.3], [-3.4, -1.5], [2.7, -2.5], [-1.5, 3.6], [1.8, 3.7], [-1.2, -3.4]]) { kit.cyl(s, 0.5, 0.56, 0.2, pit, x, 0.33, z, 7); kit.cyl(s, 0.33, 0.33, 0.06, vent, x, 0.43, z, 7); }
    // Orthanc: four piers welded into one, opening into four horns
    kit.cyl(g, 1.8, 2.4, 1.2, pier, 0, 0.8, 0, 4).rotation.y = PI / 4;
    kit.box(g, 0.9, 0.5, 0.9, pier, 0, 0.45, 1.85);
    kit.box(g, 0.9, 0.9, 0.5, pier, 0, 0.65, 1.55);
    kit.cyl(g, 0.9, 1.25, 11.0, black, 0, 6.9, 0, 4).rotation.y = PI / 4;
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      kit.cyl(g, 0.5, 0.82, 11.2, pier, sx * 0.82, 7.0, sz * 0.82, 4);
      kit.cone(g, 0.5, 3.0, pier, sx * 1.02, 14.0, sz * 1.02, 4).rotation.set(sz * 0.2, 0, -sx * 0.2);
    }
    kit.box(g, 1.1, 0.15, 1.1, k.M(0x9a99a6), 0, 12.6, 0);
    return g;
  } });

  /* ------------------------------------------------------------------ Moria, the West-gate */
  L.define('moria', { size: 55, build(T, kit) {
    const k = tools(T, kit), g = new T.Group();
    const cliff = k.M(0x85878f), panel = k.M(0x6b6d77), ith = k.G(0xd4eeff), leaf = k.M(0x1e4a30), bark = k.M(0x3b2b20);
    k.ground(g, 6.0, 0x5c5e55, 2, 1, 0.9, 0, 0.8);
    // Celebdil's flank
    k.crag(g, 3.4, 12.5, -2.3, -4.2, 0x5a5d68, 2, { tip: 0xe6ebf0 });
    k.crag(g, 3.6, 14.0, 2.0, -4.6, 0x52555f, 5, { tip: 0xe6ebf0 });
    k.crag(g, 2.3, 7.5, -4.5, -2.6, 0x62656f, 8);
    k.crag(g, 2.3, 8.0, 4.5, -2.8, 0x5a5d68, 11);
    // the smooth wall, ragged along its top
    kit.box(g, 8.6, 6.6, 2.6, cliff, 0, 3.3, -2.0);
    k.crag(g, 1.8, 3.4, -2.7, -2.7, 0x7b7d86, 3, { y: 5.2, seg: 6 });
    k.crag(g, 2.0, 4.0, 0.3, -2.8, 0x74767f, 6, { y: 5.2, seg: 6 });
    k.crag(g, 1.7, 3.0, 3.0, -2.6, 0x7b7d86, 9, { y: 5.2, seg: 6 });
    // the Doors of Durin, traced in ithildin
    const z = -0.68;
    kit.box(g, 2.3, 3.0, 0.06, panel, 0, 1.8, z);
    kit.cyl(g, 1.15, 1.15, 0.06, panel, 0, 3.3, z, 14).rotation.x = PI / 2;
    kit.box(g, 3.3, 4.7, 0.02, k.halo(0xbfe4ff, 0.16), 0, 2.5, z + 0.05);
    kit.box(g, 0.18, 3.0, 0.1, ith, -1.15, 1.8, z + 0.06); kit.box(g, 0.18, 3.0, 0.1, ith, 1.15, 1.8, z + 0.06);
    const arch = new T.Mesh(new T.TorusGeometry(1.15, 0.1, 4, 10, PI), ith); arch.position.set(0, 3.3, z + 0.06); g.add(arch);
    kit.ball(g, 0.24, ith, 0, 3.55, z + 0.08, 0);
    kit.box(g, 0.08, 2.4, 0.08, k.G(0xa6c9e6), 0, 1.5, z + 0.06);
    // the two hollies
    for (const sx of [-1, 1]) {
      kit.cyl(g, 0.14, 0.2, 1.0, bark, sx * 2.3, 0.75, 0.4, 5);
      kit.ball(g, 0.8, leaf, sx * 2.3, 2.5, 0.4, 1).scale.y = 1.9;
    }
    // the dark pool
    kit.cyl(g, 2.3, 2.3, 0.06, k.M(0x15232c, { roughness: 0.25 }), 0.4, 0.28, 3.7, 12).scale.set(1.75, 1, 0.9);
    kit.cyl(g, 1.2, 1.2, 0.06, k.M(0x22353f, { roughness: 0.25 }), 1.4, 0.3, 3.5, 9).scale.set(1.5, 1, 0.6);
    k.rockAt(g, 0.45, -3.9, 0.4, 1.6, 0x6a6c72, 3); k.rockAt(g, 0.35, 4.4, 0.4, 1.3, 0x6a6c72, 6);
    return g;
  } });

  /* ------------------------------------------------------------------ The Tower of Cirith Ungol */
  L.define('cirith-ungol', { size: 45, build(T, kit) {
    const k = tools(T, kit), g = new T.Group(), s = new T.Group(); s.rotation.y = 0.25; g.add(s);
    const stone = k.M(0x45424a), stone2 = k.M(0x2f2d33), step = k.M(0x756c65), red = k.G(0xff3a1c);
    k.ground(s, 5.5, 0x3f3a37, 5, 1, 1, 0, 0.3);
    // the cliff behind and the shelf
    k.crag(s, 3.3, 12.5, -1.4, -3.4, 0x45403e, 2);
    k.crag(s, 3.0, 10.5, 2.4, -3.7, 0x3b3735, 5);
    k.crag(s, 2.4, 8.0, -4.0, -1.6, 0x3b3735, 8);
    const shelf = new T.Mesh(k.jitter(new T.CylinderGeometry(3.5, 4.5, 3.0, 7, 2), 0.3, 4, 0.1), k.M(0x4a4542)); shelf.position.set(0, 1.5, -0.3); s.add(shelf);
    // three tiers of pointed bastions, one above the other
    let y = 3.0;
    for (const [r, h, z] of [[2.7, 2.5, -0.5], [2.0, 2.3, -1.1], [1.35, 2.1, -1.6]]) {
      kit.cyl(s, r * 0.94, r, h, stone, 0, y + h / 2, z, 4);
      kit.cyl(s, r, r * 0.94, 0.3, stone2, 0, y + h, z, 4);
      const rt = r * 0.97;
      k.merlonLine(s, -rt, z, 0, z + rt, y + h + 0.15, Math.round(r * 2), stone2, 0.38, 0.42);
      k.merlonLine(s, 0, z + rt, rt, z, y + h + 0.15, Math.round(r * 2), stone2, 0.38, 0.42);
      y += h;
    }
    // the turret with its red-lit window
    kit.cyl(s, 0.58, 0.66, 2.3, stone, 0, y + 1.15, -1.8, 8);
    kit.cyl(s, 0.8, 0.6, 0.3, stone2, 0, y + 2.4, -1.8, 8);
    kit.cone(s, 0.72, 1.5, stone2, 0, y + 3.3, -1.8, 8);
    const w = new T.Group(); w.position.set(0, y + 1.45, -1.8); s.add(w);
    k.slit(w, 0.63, FACE - 0.25, 0, 0.44, 0.66, red);
    k.slit(w, 0.66, FACE - 0.25, 0, 0.95, 1.15, k.halo(0xff3a1c, 0.3), 0.02);
    // gate and the stair coming up from the pass
    kit.box(s, 0.9, 1.3, 0.1, k.M(0x0b0a0c), 0.96, 3.65, 0.76).rotation.y = PI / 4;
    for (let i = 0; i < 6; i++) { const h = 2.9 - i * 0.5; kit.box(s, 1.3, h, 0.75, step, 2.3 + i * 0.42, h / 2, 2.1 + i * 0.62).rotation.y = 0.55; }
    return g;
  } });

  /* ------------------------------------------------------------------ Mount Gundabad */
  L.define('gundabad', { size: 55, build(T, kit) {
    const k = tools(T, kit), g = new T.Group();
    const iron = k.M(0x1f1d21), wood = k.M(0x2f2824), snow = 0xdfe4ec;
    k.ground(g, 6.0, 0x4c4d4d, 6, 1, 0.95, 0, 0.3);
    k.crag(g, 4.2, 12.5, 0, -1.3, 0x4d505b, 2, { seg: 6, j: 0.2, tip: snow });
    k.crag(g, 3.0, 8.5, -2.9, -0.4, 0x444752, 5, { seg: 6, j: 0.2, tip: snow });
    k.crag(g, 3.0, 9.8, 2.9, -1.5, 0x3d404a, 8, { seg: 6, j: 0.2, tip: snow });
    k.crag(g, 2.8, 10.5, 0.6, -3.4, 0x444752, 11, { seg: 6, j: 0.2, tip: snow });
    k.crag(g, 2.0, 5.0, -4.3, 1.0, 0x4d505b, 14, { seg: 6, j: 0.18 });
    k.crag(g, 2.1, 5.6, 4.3, 0.4, 0x444752, 17, { seg: 6, j: 0.18 });
    // the orc-hold gate
    const gate = new T.Group(); gate.position.set(1.2, 0.2, 1.9); gate.rotation.y = FACE; g.add(gate);
    kit.box(gate, 2.6, 2.6, 1.8, k.M(0x34363d), 0, 1.3, 0);
    kit.box(gate, 1.15, 1.7, 0.1, k.G(0xe2481c), 0, 0.85, 0.92);
    kit.box(gate, 0.4, 2.3, 0.4, iron, -0.82, 1.1, 0.95).rotation.z = -0.12;
    kit.box(gate, 0.4, 2.3, 0.4, iron, 0.82, 1.1, 0.95).rotation.z = 0.12;
    kit.box(gate, 2.3, 0.45, 0.45, iron, 0, 2.2, 0.95);
    for (let i = 0; i < 4; i++) kit.cone(gate, 0.2, 0.9, iron, -0.84 + i * 0.56, 2.8, 0.95, 4).rotation.z = (i - 1.5) * -0.14;
    kit.box(gate, 1.5, 0.05, 2.2, k.M(0x6a6660), 0, 0.08, 1.9);
    // crude watch-towers
    for (const [x, z, h, lean, sd] of [[-3.3, 3.1, 4.2, 0.07, 3], [4.6, 2.6, 3.6, -0.08, 7]]) {
      k.rockAt(g, 1.1, x, 0.5, z, 0x41434a, sd);
      const t = new T.Group(); t.position.set(x, 0.9, z); t.rotation.set(0, 0.5, lean); g.add(t);
      kit.cyl(t, 0.34, 0.6, h, wood, 0, h / 2, 0, 5);
      kit.box(t, 1.4, 0.22, 1.4, iron, 0, h, 0);
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) kit.cone(t, 0.16, 1.0, iron, a * 0.6, h + 0.55, b * 0.6, 4).rotation.set(b * 0.25, 0, -a * 0.25);
      kit.cone(t, 0.62, 0.9, wood, 0, h + 0.75, 0, 5);
      kit.box(t, 0.9, 0.34, 0.9, k.M(0x0c0b0c), 0, h + 0.2, 0);
    }
    return g;
  } });

  /* ------------------------------------------------------------------ Weathertop */
  L.define('weathertop', { size: 50, build(T, kit) {
    const k = tools(T, kit), g = new T.Group();
    const hill = k.mound(g, [[6.0, 0, 0x848a57], [5.2, 0.8, 0x8c8c5c], [4.2, 2.4, 0x938e63], [3.4, 4.0, 0x9a926c], [2.9, 5.3, 0x9d9672], [2.7, 5.9, 0xa39c7a]], 11, { seed: 3, wob: 0.06, capColor: 0xaaa384 });
    // the path winding up from the Road
    const path = [];
    for (let t = 0.05; t <= 4.95; t += 0.1) path.push([2.3 - t * 0.42, t, 0.4]);
    k.ribbon(g, hill.at, path, k.M(0xc3b88f, { side: T.DoubleSide }), 0.06);
    // the broken ring of Amon Sul
    const mats = [k.M(0xc6c0b1), k.M(0xaca697), k.M(0x979184)];
    [1.3, 0.7, 0, 1.6, 1.0, 0.4, 0, 1.2, 1.8, 0, 0.6, 1.4].forEach((h, i) => {
      if (!h) return;
      const a = i / 12 * PI * 2 + 0.2, b = kit.box(g, 1.02, h, 0.5, mats[i % 3], Math.sin(a) * 2.0, 5.85 + h / 2, Math.cos(a) * 2.0);
      b.rotation.y = a; b.rotation.z = (hash(i, 2, 0, 5) - 0.5) * 0.12;
    });
    // the cairn in the middle, and fallen stones
    k.rockAt(g, 0.5, 0, 6.05, 0, 0x4e4a45, 3);
    kit.box(g, 0.8, 0.4, 0.45, mats[2], 2.6, 4.6, 2.6).rotation.set(0.5, 0.7, 0.3);
    kit.box(g, 0.7, 0.4, 0.45, mats[1], -1.4, 4.2, 3.4).rotation.set(0.6, -0.3, -0.2);
    k.rockAt(g, 0.6, 4.6, 0.5, 3.4, 0x8f8a78, 2); k.rockAt(g, 0.45, -4.9, 0.4, 2.6, 0x8f8a78, 5); k.rockAt(g, 0.5, 1.2, 0.4, 5.7, 0x9a9583, 9);
    return g;
  } });

  /* ------------------------------------------------------------------ Osgiliath */
  L.define('osgiliath', { size: 50, build(T, kit) {
    const k = tools(T, kit), g = new T.Group();
    const s1 = k.M(0xc6beae), s2 = k.M(0xaaa293), s3 = k.M(0x8f887b), inside = k.M(0x3b3833), bank = k.M(0x8a8667);
    // the Anduin between its two banks
    kit.box(g, 4.8, 0.2, 11.2, k.M(0x4d81ad, { roughness: 0.35 }), 0, 0.1, 0);
    kit.box(g, 3.8, 0.55, 10.2, bank, -4.1, 0.275, 0); kit.box(g, 3.8, 0.55, 10.2, bank, 4.1, 0.275, 0);
    kit.box(g, 0.35, 0.7, 10.2, s3, -2.2, 0.35, 0); kit.box(g, 0.35, 0.7, 10.2, s3, 2.2, 0.35, 0);
    // roofless houses
    const ruin = (x, z, w, d, h, m, sd) => {
      kit.box(g, w, h * 0.55, d, m, x, 0.55 + h * 0.275, z);
      kit.box(g, w * 0.72, 0.05, d * 0.72, inside, x, 0.55 + h * 0.55 + 0.03, z);
      const cx = hash(sd, 1, 0, 2) > 0.5 ? 1 : -1, cz = hash(sd, 2, 0, 2) > 0.5 ? 1 : -1;
      kit.box(g, w * 0.34, h, d * 0.34, m, x + cx * w * 0.33, 0.55 + h / 2, z + cz * d * 0.33);
      kit.box(g, w * 0.2, h * 0.8, d * 0.9, m, x - cx * w * 0.4, 0.55 + h * 0.4, z);
    };
    ruin(-4.9, 1.0, 1.6, 1.6, 2.3, s2, 1); ruin(-3.3, 0.5, 1.1, 1.3, 1.5, s1, 2); ruin(-4.8, 4.1, 1.7, 1.5, 1.9, s3, 3); ruin(-3.4, -4.4, 1.4, 1.2, 2.4, s2, 4);
    ruin(4.6, -0.6, 1.6, 1.6, 2.2, s1, 5); ruin(3.3, -2.4, 1.3, 1.5, 2.9, s2, 6); ruin(4.9, -3.9, 1.5, 1.7, 2.0, s3, 7); ruin(3.2, -4.4, 1.1, 1.1, 1.4, s1, 9); ruin(5.0, 4.3, 1.4, 1.2, 1.1, s3, 8);
    // the shattered Dome of Stars
    kit.cyl(g, 1.6, 1.7, 1.7, s1, -4.0, 1.4, -2.2, 10);
    const dome = new T.Mesh(new T.SphereGeometry(1.6, 10, 4, 3.3, PI * 2 * 0.7, 0, PI / 2), k.M(0x7f97a6, { side: T.DoubleSide })); dome.position.set(-4.0, 2.25, -2.2); g.add(dome);
    kit.cyl(g, 1.45, 1.45, 0.05, inside, -4.0, 2.28, -2.2, 10);
    kit.box(g, 0.7, 0.4, 0.5, s2, -2.6, 0.8, -0.9).rotation.set(0.3, 0.5, 0.4);
    // the broken bridge
    const bz = 2.9;
    kit.box(g, 2.6, 0.32, 1.3, s1, -1.9, 1.5, bz); kit.box(g, 1.9, 0.32, 1.3, s1, 2.25, 1.5, bz);
    kit.box(g, 0.55, 1.4, 1.4, s3, -1.0, 0.7, bz); kit.box(g, 0.55, 1.4, 1.4, s3, 1.55, 0.7, bz);
    kit.box(g, 0.5, 0.5, 1.3, s3, 0.35, 0.3, bz);
    kit.box(g, 0.9, 0.26, 1.1, s2, -0.35, 0.3, bz + 0.1).rotation.z = -0.35;
    for (const sz of [-1, 1]) { kit.box(g, 0.4, 0.9 + (sz > 0 ? 0.7 : 0), 0.4, s2, -2.9, 2.1 + (sz > 0 ? 0.35 : 0), bz + sz * 0.55); kit.box(g, 0.4, 0.8 + (sz < 0 ? 0.6 : 0), 0.4, s2, 2.9, 2.05 + (sz < 0 ? 0.3 : 0), bz + sz * 0.55); }
    // a broken tower on the east bank
    k.ruinTower(g, 0.8, 0.9, 3.2, 7, k.M(0xaaa293, { side: T.DoubleSide }), 4.6, 0.55, 1.6, 1.5, 3);
    return g;
  } });
})();
