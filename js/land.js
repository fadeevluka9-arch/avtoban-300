// Процедурна природа: рельєф, 3D-дерева, кущі, трава й латки асфальту. Щоразу під час запуску ліс виростає інший.
const Land = (() => {
  const T = THREE, { bent, scene, loop } = World, R = (a, b) => a + Math.random() * (b - a), P = 480, V = (x, y, z) => new T.Vector3(x, y, z);
  const SUN = V(-.45, .75, .5).normalize();

  // ---- Рельєф обабіч: сума хвиль, що замикається кожні 480 м
  const waves = [3, 5, 8, 13, 21].map(k => ({ k, a: R(.5, 1) / Math.sqrt(k), p: R(0, 6.3), q: R(.05, .3) }));
  function height(x, z) {
    const right = x > 0, d = right ? x - 11 : -x - 9.2; if (d <= 0) return right ? -.04 + Math.max(0, x - 9.1) * .02 : (-6.9 - x) * .02 - .02;
    let h = 0; for (const w of waves) h += w.a * Math.sin(z / P * 6.28318 * w.k + w.p + x * w.q);
    const t = Math.min(1, d / 7); return (right ? 1.5 : .8) * t * t * (3 - 2 * t) + h * .75 * t;
  }
  const ground = loop(P);
  function terrain(x0, x1, nu) {
    const nz = 260, L = 1530, pos = [], uv = [], idx = [], cl = [];
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, x = x0 + (x1 - x0) * u, z = 36 - j / nz * L; pos.push(x, height(x, z), z); uv.push(x / 5, z / 6); const ax = x > 0 ? x - 9.1 : -x - 6.9, k = 1.15 * (1 - .4 * PBR.ss(5, 14, ax)) * (.80 + .25 * Math.sin(z / P * 6.28318 * 9 + x * .5) * Math.sin(z / P * 6.28318 * 4)), e = PBR.ss(1.1, 0, ax); cl.push(k * (1 - .1 * e), k * (1 - .22 * e), k * (1 - .1 * e)); }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new T.Float32BufferAttribute(cl, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new T.Mesh(g, World.grassMat); m.frustumCulled = false; ground.add(m); Wet.hide.push(m);
  }
  terrain(-36, -6.9, 14); terrain(9.1, 40, 14);
  // Глибина лісу: ряди стовбурів і гілок, намальовані в кілька планів, дальші тонуть у тумані
  const depthTex = (lit, dense) => { const w = 1024, h = 512, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.lineCap = 'round';
    for (let p = 0; p < 3; p++) { const k = [1.75, 1.25, .9][p] * lit, col = `rgb(${34 * k | 0},${36 * k | 0},${41 * k | 0})`, n = [34, 26, 18][p] * dense; g.strokeStyle = g.fillStyle = col;
      for (let i = 0; i < n; i++) { const x0 = (i + R(-.4, .4)) / n * w, H = h * R(.62, .96) * (1 - p * .08), br = (x, y, a, l, r, d) => { const X = x + Math.sin(a) * l, Y = y - Math.cos(a) * l; for (const o of [-w, 0, w]) { g.lineWidth = r; g.beginPath(); g.moveTo(x + o, y); g.quadraticCurveTo(x + o + Math.sin(a) * l * .5 + R(-2, 2), y - Math.cos(a) * l * .5, X + o, Y); g.stroke(); } if (d) for (let q = 0; q < (d > 3 ? 3 : 2); q++) br(X, Y, a + R(-.62, .62), l * R(.6, .82), Math.max(.7, r * .62), d - 1); };
        br(x0, h + 4, R(-.06, .06), H * .32, R(4, 9), 5); }
      for (let i = 0; i < 60; i++) { const x = R(0, w), r = R(14, 44); for (const o of [-w, 0, w]) for (let q = 0; q < 14; q++) { g.lineWidth = R(.7, 2); g.beginPath(); g.moveTo(x + o + R(-6, 6), h); g.lineTo(x + o + R(-r, r), h - R(.3, 1) * r * 1.5); g.stroke(); } } g.fillRect(0, h - 26 + p * 6, w, 30); }
    const t = new T.CanvasTexture(c); t.wrapS = T.RepeatWrapping; t.anisotropy = 4; return t; };
  for (const [x, hi, lit, dense, k] of [[-27, 8.5, 1, 1, 1], [-34, 12, 1.7, 1, 1], [30, 13, 1, 1, 1], [37, 17, 1.7, 1, 1]]) {
    const pos = [], uv = [], idx = [], n = 510, W = hi * 2.2, rep = Math.round(P / W);
    for (let i = 0; i <= n; i++) { const z = 36 - i * 3, y = height(x, z) - .6, t = hi * (.92 + .10 * Math.sin(z / P * 6.28318 * 7 + x)); pos.push(x, y, z, x, y + t, z); uv.push(-z / P * rep, 0, -z / P * rep, 1); }
    for (let i = 0; i < n; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const m = new T.Mesh(g, World.misty(bent(new T.MeshBasicMaterial({ map: depthTex(lit, dense), alphaTest: .35, side: T.DoubleSide })), k)); m.frustumCulled = false; ground.add(m);
  }

  // ---- Будівник геометрії: трикутники з готовою світлотінню у кольорі вершин
  class Geo {
    constructor() { this.p = []; this.c = []; this.t = []; }
    v(a, s, u = 0, w = 0) { this.p.push(a.x, a.y, a.z); this.c.push(s, s, s); this.t.push(u, w); }
    tri(a, b, c, s, s2 = s, t = [0, 0, .3, 0, .15, .8]) { this.v(a, s, t[0], t[1]); this.v(b, s, t[2], t[3]); this.v(c, s2, t[4], t[5]); }
    limb(a, b, r0, r1, n) {
      const d = b.clone().sub(a).normalize(), u = V(d.y, -d.x, .01).cross(d).normalize(), w = d.clone().cross(u), ring = (o, r, i) => { const q = i / n * 6.28318; return o.clone().addScaledVector(u, Math.cos(q) * r).addScaledVector(w, Math.sin(q) * r); };
      for (let i = 0; i < n; i++) { const q = (i + .5) / n * 6.28318, s = .5 + .5 * Math.max(0, u.clone().multiplyScalar(Math.cos(q)).addScaledVector(w, Math.sin(q)).dot(SUN)), a0 = ring(a, r0, i), a1 = ring(a, r0, i + 1), b0 = ring(b, r1, i), b1 = ring(b, r1, i + 1); const u0 = i / n, u1 = (i + 1) / n, y0 = a.y * .7, y1 = y0 + a.distanceTo(b) * .7; this.tri(a0, a1, b0, s, s, [u0, y0, u1, y0, u0, y1]); this.tri(b0, a1, b1, s, s, [u0, y1, u1, y0, u1, y1]); }
    }
    twig(a, b, r) { const s = R(.45, .8), k = V(R(-1, 1), R(-.3, .3), R(-1, 1)).normalize().multiplyScalar(r); this.tri(a.clone().add(k), a.clone().sub(k), b, s); }
    done() {                                                             // висота 1, основа в нулі
      let h = 0, w = 0; for (let i = 0; i < this.p.length; i += 3) { h = Math.max(h, this.p[i + 1]); w = Math.max(w, Math.abs(this.p[i]), Math.abs(this.p[i + 2])); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(this.p.map(v => v / h), 3)); g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(this.t, 2)); g.computeVertexNormals(); g.userData.w = w / h; return g;
    }
  }
  // Листяне дерево взимку: рекурсивні гілки з випадковими кутами, довжинами й кількістю
  function leafless(o) {
    const g = new Geo();
    const grow = (a, d, l, r, n) => {
      const mid = a.clone().addScaledVector(d, l * .5).add(V(R(-1, 1), 0, R(-1, 1)).multiplyScalar(l * o.crook)), b = mid.clone().addScaledVector(d, l * .5), sides = n > 4 ? 6 : n > 2 ? 4 : 3;
      if (n <= 0) return g.twig(a, b, r * 1.3);
      if (n > 3) { g.limb(a, mid, r, r * .86, sides); g.limb(mid, b, r * .86, r * .7, sides); } else g.limb(a, b, r, r * .62, sides);
      const k = n === 5 ? o.fork : 2 + (Math.random() < o.dense ? 1 : 0), turn = R(0, 6.3);
      for (let i = 0; i < k; i++) {
        const q = turn + i / k * 6.283 + R(-.4, .4), t = R(o.open * .6, o.open * 1.25), side = V(d.y + .01, -d.x, 0).normalize(), oth = d.clone().cross(side);
        const nd = d.clone().multiplyScalar(Math.cos(t)).addScaledVector(side, Math.sin(t) * Math.cos(q)).addScaledVector(oth, Math.sin(t) * Math.sin(q)); nd.y += o.up; nd.normalize();
        grow(b, nd, l * R(.62, .86), r * .6, n - 1);
      }
      if (n < 4) for (let i = 0; i < 3; i++) { const s = a.clone().lerp(b, R(.3, 1)); g.twig(s, s.clone().add(V(R(-1, 1), R(-.2, 1), R(-1, 1)).multiplyScalar(l * .6)), r * .75); }
    };
    grow(V(0, 0, 0), V(R(-.05, .05), 1, 0).normalize(), 1, o.trunk, 5); return g.done();
  }
  // Ялина: стовбур і яруси опущених лап
  function spruce() {
    const g = new Geo(); g.limb(V(0, 0, 0), V(0, 5, 0), .1, .01, 5);
    for (let i = 0; i < 20; i++) { const t = i / 20, y = .55 + t * 4.3, len = (1 - t) * 1.25 + .1, n = 10, o = R(0, 6);
      for (let k = 0; k < n; k++) { const q = o + k / n * 6.283 + R(-.2, .2), l = len * R(.7, 1.15), d = V(Math.cos(q), 0, Math.sin(q)), s = V(-d.z, 0, d.x), a = V(0, y + .12, 0), m = d.clone().multiplyScalar(l * .55).setY(y - l * .1), e = d.clone().multiplyScalar(l).setY(y - l * .3), c = .42 + .4 * Math.max(0, d.dot(SUN)) + R(0, .12);
        g.tri(a, m.clone().addScaledVector(s, l * .24), e, c, c * .8); g.tri(a, e, m.clone().addScaledVector(s, -l * .24), c * .8); } }
    return g.done();
  }
  function shrub(leafy) {
    const g = new Geo();
    for (let i = 0; i < 34; i++) { const q = R(0, 6.283), sp = R(.1, 1.1), a = V(Math.cos(q) * .25, 0, Math.sin(q) * .25), b = V(Math.cos(q) * sp, R(.6, 1.5), Math.sin(q) * sp); g.limb(a, b, .025, .008, 3);
      for (let k = 0; k < 5; k++) { const s = a.clone().lerp(b, R(.35, 1)); g.twig(s, s.clone().add(V(R(-.4, .4), R(.05, .5), R(-.4, .4))), .014); }
      for (let k = 0; k < leafy; k++) { const s = a.clone().lerp(b, R(.1, 1)).add(V(R(-.2, .2), R(-.15, .15), R(-.2, .2))), r = R(.03, .085); g.tri(s.clone().add(V(R(-r, r), r, R(-r, r))), s.clone().add(V(-r, R(-r, 0), R(-r, r))), s.clone().add(V(r, R(-r, 0), R(-r, r))), R(.42, .8)); } }
    return g.done();
  }
  const oak = () => ({ trunk: .085, crook: .09, fork: 4, dense: .6, open: .62, up: .1 }), beech = () => ({ trunk: .06, crook: .04, fork: 3, dense: .55, open: .42, up: .22 }), birch = () => ({ trunk: .04, crook: .05, fork: 3, dense: .5, open: .36, up: .3 });
  const kinds = [leafless(oak()), leafless(beech()), leafless(beech()), leafless(birch()), spruce(), shrub(16), shrub(26)].map((geo, i) => ({ geo, list: [], tree: true, tint: [[.92, .93, .98], [1, 1, 1.02], [.96, .99, .98], [1.5, 1.5, 1.5], [.62, .86, .68], [.98, .84, .58], [.80, .80, .52]][i] }));
  const pick = () => { const u = Math.random(); return kinds[u < .36 ? 0 : u < .64 ? 1 : u < .84 ? 2 : u < .965 ? 3 : 4]; };
  for (let z = 0; z < P; z += 3.4) for (const s of [-1, 1]) for (let row = 0; row < 3; row++) {
    const x = s * ((s > 0 ? 18 : 15) + row * 4.6 + R(-1.7, 1.7)), zz = z + R(-1.6, 1.6);
    if (Math.random() < .86) pick().list.push([x, zz, s > 0 ? 11.5 + 4.5 * Math.sin(z / P * 25.13) + R(-2, 2.5) : 6.6 + 1.2 * Math.sin(z / P * 18.85 + 1) + R(-1.2, 1.4), [1, .55, .3][row]]);
    kinds[Math.random() < .5 ? 5 : 6].list.push([s > 0 ? Math.max(16.6, x + R(-3, 2)) : x + R(-2, 2), z + R(-1.7, 1.7), R(2.4, s > 0 ? 5 : 4), [.6, .3, .16][row]]);
  }

  // Поблизу стоять справжні 3D-моделі, далі ті самі дерева, зняті на картинку один раз під час запуску
  const wood = new T.Group(); scene.add(wood); const m4 = new T.Matrix4(), qt = new T.Quaternion(), UP = V(0, 1, 0), col = new T.Color(), FAR = 760; let NEAR = 105;
  function prepare(renderer) {
    const live = ['bark', 'needles'].map(n => World.misty(World.pbr(PBR.get(n), { vertexColors: true, side: T.DoubleSide, envMapIntensity: .3 }, 1.6))), flats = ['bark', 'needles'].map(n => new T.MeshBasicMaterial({ vertexColors: true, map: PBR.get(n).map, side: T.DoubleSide })), sc = new T.Scene();
    for (const k of kinds) {
      const w = k.geo.userData.w, cam = new T.OrthographicCamera(-w, w, 1, 0, -9, 9), rt = new T.WebGLRenderTarget(Math.min(512, 2 ** Math.round(Math.log2(1024 * w))), 512, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, samples: 4 }), me = new T.Mesh(k.geo, flats[k === kinds[4] ? 1 : 0]);
      sc.add(me); renderer.setClearColor(0x999999, 0); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(sc, cam); sc.remove(me);
      const q = new T.PlaneGeometry(2 * w, 1).translate(0, .5, 0), n = k.list.length;
      k.hi = new T.InstancedMesh(k.geo, live[k === kinds[4] ? 1 : 0], n); k.lo = new T.InstancedMesh(q, World.misty(bent(new T.MeshBasicMaterial({ map: rt.texture, alphaTest: .25, side: T.DoubleSide }))), n * 2);
      for (const m of [k.hi, k.lo]) { m.frustumCulled = false; m.setColorAt(0, col); m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.instanceColor.setUsage(T.DynamicDrawUsage); wood.add(m); }
      k.list = k.list.map(([x, z, h, keep]) => { const y = height(x, -z) - .15, v = R(.26, .46); return { z, v, keep, hi: m4.compose(V(x, y, 0), qt.setFromAxisAngle(UP, R(0, 6.3)), V(h * R(.85, 1.15), h, h * R(.85, 1.15))).clone(), lo: m4.compose(V(x, y, 0), qt.identity(), V(h * (Math.random() < .5 ? -1 : 1), h, h)).clone() }; });
    }
    renderer.setRenderTarget(null); renderer.setClearColor(0, 1); base = null;
  }
  let base = null;
  function update(s) {
    const b = Math.floor(s / 35) * 35; wood.position.z = s - b;
    if (b === base) return; base = b;
    for (const k of kinds) {
      let a = 0, c = 0;
      for (const p of k.list) for (let d = ((p.z - b) % P + P) % P - (((p.z - b) % P + P) % P > P - 24 ? P : 0); d < FAR; d += P) {
        const near = d < NEAR * p.keep, m = near ? k.hi : k.lo, i = near ? a++ : c++, M = near ? p.hi : p.lo; if (i >= m.instanceMatrix.count) continue;
        M.elements[14] = -d; m.setMatrixAt(i, M); m.setColorAt(i, col.setRGB(p.v * k.tint[0], p.v * k.tint[1], p.v * k.tint[2]));
      }
      k.hi.count = Math.min(a, k.hi.instanceMatrix.count); k.far = k.lo.count = Math.min(c, k.lo.instanceMatrix.count);
      for (const p of k.list) { const d = ((p.z - b) % P + P) % P; if (d < NEAR * p.keep && c < k.lo.instanceMatrix.count) { p.lo.elements[14] = -d; k.lo.setMatrixAt(c, p.lo); k.lo.setColorAt(c++, col.setRGB(p.v * k.tint[0], p.v * k.tint[1], p.v * k.tint[2])); } } k.all = Math.min(c, k.lo.instanceMatrix.count);   // плоскі двійники ближніх дерев лише для дзеркала калюж
      for (const m of [k.hi, k.lo]) { m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; }
    }
  }

  // ---- Трава біля асфальту
  let blades;
  {
    // Кущик: вигнуті стеблинки, темні біля землі й світлі на кінчиках
    const g = new Geo(); for (let i = 0; i < 15; i++) { const q = R(0, 6.3), r = R(0, .2), a = V(Math.cos(q) * r, 0, Math.sin(q) * r), o = R(.1, .55), h = R(.5, 1), e = V(a.x + Math.cos(q) * o, h, a.z + Math.sin(q) * o), m = V(a.x + Math.cos(q) * o * .3, h * .6, a.z + Math.sin(q) * o * .3), s = V(-Math.sin(q), 0, Math.cos(q)).multiplyScalar(.022), c = R(.7, 1.1), [a0, a1, m0, m1] = [a.clone().add(s), a.clone().sub(s), m.clone().addScaledVector(s, .8), m.clone().addScaledVector(s, -.8)];
      for (const [A, B, C, x, y] of [[a0, a1, m0, .3, .8], [m0, a1, m1, .3, .8], [m0, m1, e, .8, 1.25]]) { g.v(A, A.y > .05 ? .8 * c : x * c); g.v(B, B.y > .05 ? .8 * c : x * c); g.v(C, y * c); } }
    const t = loop(40), geo = g.done(), n = 2600, nn = geo.attributes.normal; for (let i = 0; i < nn.count; i++) nn.setXYZ(i, nn.getX(i) * .25, 1, nn.getZ(i) * .25); const m = new T.InstancedMesh(geo, World.misty(World.pbr({}, { vertexColors: true, side: T.DoubleSide, roughness: .7, envMapIntensity: .3 })), n); blades = m;
    for (let i = 0; i < n; i += 2) { const right = Math.random() < .5, d = Math.pow(Math.random(), 1.1) * 7, x = right ? 9.35 + d : -7.15 - d, z = -R(0, 40), h = R(.10, .30) * (1 + .9 * PBR.ss(.8, 3, d)), c = R(.32, .58), dry = Math.random(); for (let j = 0; j < 2; j++) { m4.compose(V(x, height(x, z) - .02, z + 4 - j * 40), qt.setFromAxisAngle(UP, R(0, 6)), V(h * 1.2, h, h * 1.2)); m.setMatrixAt(i + j, m4); m.setColorAt(i + j, col.setRGB(c * (.82 + .45 * dry), c * (.96 + .12 * dry), c * (.50 + .16 * dry))); } }
    m.frustumCulled = false; t.add(m); Wet.hide.push(m);
  }

  // ---- Латки й шви на асфальті: їх видно, і на них мотоцикл підкидає
  const bumps = [], pg = [], pc = [], pt = [], pn = [], road = loop(P);
  // Ремонт: свіжий темніший асфальт із великими камінцями, по краю бітумний шов; часом залатано цілу смугу
  const quad = (a, b, c, d, y, k) => { for (const o of [-P, 0, P, 2 * P]) for (const p of [a, b, c, c, b, d]) { pg.push(p[0], y, -p[1] - o); pc.push(k, k * 1.02, k * 1.13); pt.push(0, 0); pn.push(0, 1, 0); } };
  let big = 0;
  for (let z = 25; z < P - 50; z += R(14, 40)) {
    const u = Math.random(), seam = u < .22, full = u > .86 && big < 4 && big++ >= 0, lane = [-3.75, 0, 3.75][Math.random() * 3 | 0], w = seam ? 5.35 : full ? 1.72 : R(.6, 1.45), x = seam ? 0 : full ? lane : lane + R(-.3, .3) * (1.7 - w), len = seam ? R(.25, .5) : full ? R(16, 32) : R(1.4, 7), k = seam ? R(.4, .7) : R(.45, 1), n = seam ? 1 : full ? 12 : 6, sh = R(.13, .19);
    bumps.push({ z, x, w, k, len }); const jit = () => seam ? 0 : R(-.05, .05), row = Array.from({ length: n + 1 }, (_, i) => { const q = z + len * i / n; return [x - w + jit(), x + w + jit(), q]; });
    for (let i = 0; i < n; i++) { const [a, b, q] = row[i], [c, d, r] = row[i + 1]; quad([a, q], [b, q], [c, r], [d, r], .012, sh); for (const [e, f] of [[a, c], [b, d]]) quad([e - .035, q], [e + .035, q], [f - .035, r], [f + .035, r], .015, .008); }
    for (const [a, b, q] of [row[0], row[n]]) quad([a - .03, q - .035], [b + .03, q - .035], [a - .03, q + .035], [b + .03, q + .035], .015, .008);
    if (full) z += len;
  }
  // Залиті бітумом тріщини петляють уздовж смуг і впоперек
  for (let i = 0; i < 34; i++) { const cross = Math.random() < .3; let x = R(-5.2, 7.5), z = R(0, P), dir = cross ? 1.45 : R(-.12, .12), p = null; const n = R(14, 40) | 0;
    for (let k = 0; k < n; k++) { const w = R(.009, .019), nx = Math.cos(dir), nz = -Math.sin(dir), q = [[x - nx * w, z - nz * w], [x + nx * w, z + nz * w]]; if (p) quad(p[0], p[1], q[0], q[1], .014, .009); p = q; const st = R(.15, .35); x = Math.max(-5.4, Math.min(8.6, x + Math.sin(dir) * st)); z += Math.cos(dir) * st; dir += R(-.22, .22) + ((cross ? 1.45 : 0) - dir) * .3; } }
  const rg = new T.BufferGeometry(); rg.setAttribute('position', new T.Float32BufferAttribute(pg, 3)); rg.setAttribute('color', new T.Float32BufferAttribute(pc, 3)); rg.setAttribute('uv', new T.Float32BufferAttribute(pt, 2)); rg.setAttribute('normal', new T.Float32BufferAttribute(pn, 3));
  const rm = new T.Mesh(rg, Wet.on(World.pbr({}, { vertexColors: true, envMapIntensity: .22, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), true)); rm.frustumCulled = false; road.add(rm); Wet.hide.push(rm);
  // Чи переїхало колесо край латки між s0 і s1; повертає силу удару
  function bump(s0, s1, x) { const a = s0 % P, d = s1 - s0; for (const b of bumps) if (Math.abs(x - b.x) < b.w) for (const z of b.len > .5 ? [b.z, b.z + b.len] : [b.z]) { const q = (z - a + P) % P; if (q > 0 && q <= d) return b.k; } return 0; }
  // Поздовжні хвилі дороги, метри
  const roll = s => .5 * Math.sin(s / 3.7) * Math.sin(s / 29 + 1) + .32 * Math.sin(s / 7.9 + 2) + .18 * Math.sin(s / 1.9);
  // У калюжах ближні дерева теж плоскі: так дешевше, а різниці не видно
  function mirror(on) { for (const k of kinds) { k.hi.visible = !on; k.lo.count = on ? k.all : k.far; } }
  return { bumps, mirror, wood, detail: d => { NEAR = d; base = null; blades.count = Math.round(2600 * Math.min(1, (d / 100) ** 1.5) / 2) * 2; }, prepare, update, bump, roll, stats: () => kinds.map(k => [k.geo.attributes.position.count / 3, k.hi.count, k.lo.count]) };
})();
