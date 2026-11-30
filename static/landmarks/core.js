/* 3D landmarks: small low-poly models built with three.js, rendered once to an image and placed on the map.

     LANDMARKS.define('barad-dur', { size: 60, build(T, kit) { const g = new T.Group(); ...; return g; } })
   - the id is the id of a place in world.js.
   - size    how wide the picture is drawn on the map, in map units (the whole map is 3000 wide).
   - build   returns a THREE.Object3D. Y is up, the ground is y = 0, the model is centred on the origin and faces +Z
             (its "front" should point towards +Z and slightly +X, because the camera looks from the south-east).
             Keep it within roughly 12 x 12 units of ground and up to about 20 high; the camera frames it automatically.
   kit: mat(color, opts) flat-shaded material; glow(color) unlit bright material; box, cyl, cone, ball helpers that
        create a mesh and add it to a parent; rock(parent, r, x, y, z, color) a lumpy boulder; rand(seed) repeatable random.
   LANDMARKS.render(id, px) -> Promise<canvas> (transparent background, soft shadow on the ground). */
window.LANDMARKS = (() => {
  const models = {};
  const define = (id, def) => { models[id] = Object.assign({ size: 50 }, def); };
  function makeKit(T) {
    const mat = (color, o = {}) => new T.MeshStandardMaterial(Object.assign({ color, flatShading: true, roughness: 0.9, metalness: 0 }, o));
    const glow = (color) => new T.MeshBasicMaterial({ color });
    const put = (parent, geo, m, x = 0, y = 0, z = 0) => { const mesh = new T.Mesh(geo, typeof m === 'number' ? mat(m) : m); mesh.position.set(x, y, z); parent.add(mesh); return mesh; };
    const rand = (seed) => () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
    return {
      mat, glow, rand,
      box: (parent, w, h, d, m, x, y, z) => put(parent, new T.BoxGeometry(w, h, d), m, x, y, z),
      cyl: (parent, rTop, rBottom, h, m, x, y, z, seg = 10) => put(parent, new T.CylinderGeometry(rTop, rBottom, h, seg), m, x, y, z),
      cone: (parent, r, h, m, x, y, z, seg = 8) => put(parent, new T.ConeGeometry(r, h, seg), m, x, y, z),
      ball: (parent, r, m, x, y, z, detail = 1) => put(parent, new T.IcosahedronGeometry(r, detail), m, x, y, z),
      rock(parent, r, x, y, z, color = 0x6b6257, seed = 7) {
        const g = new T.IcosahedronGeometry(r, 1), p = g.attributes.position, rnd = rand(seed);
        for (let i = 0; i < p.count; i++) { const k = 0.8 + rnd() * 0.4; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.9, p.getZ(i) * k); }
        g.computeVertexNormals();
        return put(parent, g, mat(color), x, y, z);
      },
    };
  }
  let renderer = null;
  function render(id, px = 512) {
    const T = window.THREE, def = models[id];
    if (!T || !def) return Promise.resolve(null);
    renderer = renderer || new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1); renderer.setSize(px, px); renderer.setClearColor(0x000000, 0);
    if (T.sRGBEncoding) renderer.outputEncoding = T.sRGBEncoding;
    const scene = new T.Scene(), model = def.build(T, makeKit(T));
    scene.add(model);
    scene.add(new T.HemisphereLight(0xfff4dc, 0x4a3c2c, 0.75));
    const sun = new T.DirectionalLight(0xfff1d6, 1.0); sun.position.set(-6, 12, 7); scene.add(sun);
    const fill = new T.DirectionalLight(0x9db4d6, 0.3); fill.position.set(8, 4, -6); scene.add(fill);
    const b = new T.Box3().setFromObject(model), size = b.getSize(new T.Vector3()), mid = b.getCenter(new T.Vector3());
    // soft shadow under the model
    const sc = document.createElement('canvas'); sc.width = sc.height = 128;
    const g = sc.getContext('2d'), grad = g.createRadialGradient(64, 64, 6, 64, 64, 64);
    grad.addColorStop(0, 'rgba(20,12,4,.55)'); grad.addColorStop(1, 'rgba(20,12,4,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
    const shadow = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: new T.CanvasTexture(sc), transparent: true, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2; shadow.scale.set(size.x * 1.7, size.z * 1.7, 1); shadow.position.set(mid.x + size.x * 0.12, 0.02, mid.z + size.z * 0.1);
    scene.add(shadow);
    // orthographic camera from the south-east, looking down at about 35 degrees
    const reach = Math.max(size.x, size.z) * 0.78 + size.y * 0.5, cam = new T.OrthographicCamera(-reach, reach, reach, -reach, 0.1, 400);
    const dir = new T.Vector3(0.62, 0.62, 0.9).normalize();
    cam.position.copy(mid).addScaledVector(dir, 120); cam.lookAt(mid.x, mid.y * 0.9, mid.z);
    renderer.render(scene, cam);
    const full = document.createElement('canvas'); full.width = full.height = px;
    const fc = full.getContext('2d'); fc.drawImage(renderer.domElement, 0, 0);
    // trim the empty margin, and note where the middle of the model's footprint ended up (out.anchor, as fractions)
    const a = fc.getImageData(0, 0, px, px).data;
    let x0 = px, y0 = px, x1 = 0, y1 = 0;
    for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) if (a[(y * px + x) * 4 + 3] > 2) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < x0) { x0 = y0 = 0; x1 = y1 = px - 1; }
    x0 = Math.max(0, x0 - 2); y0 = Math.max(0, y0 - 2); x1 = Math.min(px - 1, x1 + 2); y1 = Math.min(px - 1, y1 + 2);
    const out = document.createElement('canvas'); out.width = x1 - x0 + 1; out.height = y1 - y0 + 1;
    out.getContext('2d').drawImage(full, -x0, -y0);
    const foot = new T.Vector3(mid.x, 0, mid.z).project(cam);
    out.anchor = [((foot.x + 1) / 2 * px - x0) / out.width, ((1 - foot.y) / 2 * px - y0) / out.height];
    return Promise.resolve(out);
  }
  return { models, define, render };
})();
