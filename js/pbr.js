// PBR-текстури, пораховані кодом: колір (map), мікрорельєф (normalMap) і шорсткість (roughnessMap) для кожного матеріалу.
const PBR = (() => {
  const T = THREE, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ss = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  // Безшовний шум: ґратка випадкових значень, що повторюється кожні p клітинок
  const table = new Float32Array(65536).map(() => Math.random());
  function noise(x, y, p, q = p, seed = 0) {
    const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), g = (m, n) => table[((((m % p) + p) % p) * 157 + (((n % q) + q) % q) * 2657 + seed * 7919) & 65535];
    return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b;
  }
  const fbm = (u, v, f, o, seed = 0) => { let s = 0, a = .5, n = 0; for (let k = 0; k < o; k++) { s += a * noise(u * f, v * f, f, f, seed + k); n += a; f *= 2; a *= .5; } return s / n; };
  function cells(u, v, n, seed) {                                         // відстані до двох найближчих точок (зерно шкіри, щебінь)
    const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y); let a = 9, b = 9;
    for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const m = ((i + p) % n + n) % n, k = ((j + q) % n + n) % n, h = (m * 131 + k * 3571 + seed * 977) & 65535, dx = i + p + table[h] - x, dy = j + q + table[(h + 31) & 65535] - y, d = dx * dx + dy * dy; if (d < a) { b = a; a = d; } else if (d < b) b = d; }
    return [Math.sqrt(a), Math.sqrt(b)];
  }
  function data(w, h, buf, rep) { const t = new T.DataTexture(buf, w, h, T.RGBAFormat); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; if (rep) t.repeat.set(rep[0], rep[1]); t.needsUpdate = true; return t; }
  // height(u, v) 0..1; color і rough отримують (h, u, v)
  function make(n, { height, depth = 2, color, rough, rep, m = n }) {
    const H = new Float32Array(n * m), nb = new Uint8Array(n * m * 4), rb = new Uint8Array(n * m * 4), cb = color && new Uint8Array(n * m * 4);
    for (let y = 0; y < m; y++) for (let x = 0; x < n; x++) H[y * n + x] = height(x / n, y / m);
    for (let y = 0; y < m; y++) for (let x = 0; x < n; x++) {
      const i = y * n + x, k = i * 4, h = H[i], dx = (H[y * n + (x + 1) % n] - H[y * n + (x + n - 1) % n]) * depth, dy = (H[((y + 1) % m) * n + x] - H[((y + m - 1) % m) * n + x]) * depth, l = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      nb[k] = (-dx * l * .5 + .5) * 255; nb[k + 1] = (-dy * l * .5 + .5) * 255; nb[k + 2] = (l * .5 + .5) * 255; nb[k + 3] = 255;
      rb[k] = rb[k + 1] = rb[k + 2] = clamp(rough(h, x / n, y / m)) * 255; rb[k + 3] = 255;
      if (cb) { const c = color(h, x / n, y / m); for (let q = 0; q < 3; q++) cb[k + q] = clamp(c[q]) * 255; cb[k + 3] = 255; }
    }
    const o = { normalMap: data(n, m, nb, rep), roughnessMap: data(n, m, rb, rep) }; if (cb) o.map = data(n, m, cb, rep); return o;
  }
  const grey = v => [v, v, v];
  const scratch = (u, v, seed) => { let s = 0; for (let k = 0; k < 3; k++) { const a = [[1, 3], [2, -1], [3, 2]][k], w = (u * a[0] + v * a[1]), r = noise(w * 64, (u * a[1] - v * a[0]) * 3, 64 * 4, 3 * 5, seed + k); s = Math.max(s, ss(.93, .99, r)); } return s; };
  const S = {
    grass: () => make(256, { height: (u, v) => .5 * fbm(u, v, 8, 4, 1) + .5 * noise(u * 96, v * 26, 96, 26, 2), depth: 5, color: (h, u, v) => { const d = fbm(u, v, 4, 3, 5), k = .45 + h * .85; return [.215 * k + .05 * d, .225 * k + .012 * d, .165 * k]; }, rough: h => .82 + .18 * h }),
    concrete: () => make(256, { height: (u, v) => { const p = cells(u, v, 9, 3)[0]; return .6 * fbm(u, v, 8, 5, 3) + .3 - .35 * ss(.13, .05, p); }, depth: 2.4, color: (h, u, v) => { const s = ss(.45, .75, fbm(u, v * .5, 4, 3, 9)); return grey(.24 + .13 * h - .07 * s); }, rough: h => .78 + .2 * h }),
    zinc: () => make(256, { height: (u, v) => .5 + .18 * fbm(u, v, 32, 3, 4), depth: 1.6, color: (h, u, v) => { const c = cells(u, v, 14, 5), sp = table[Math.floor(c[0] * 900) & 65535] * .05, d = ss(.5, .8, fbm(u, v, 5, 4, 6)); return [.46 + sp - .12 * d, .475 + sp - .15 * d, .51 + sp - .2 * d]; }, rough: (h, u, v) => .4 + .35 * fbm(u, v, 5, 4, 6) }),
    bark: () => make(128, { m: 256, height: (u, v) => { const w = fbm(u, v, 4, 3, 7) * .22, r = Math.abs(((u * 7 + w * 7) % 1 + 1) % 1 - .5) * 2; return .65 * Math.pow(r, .6) * (.6 + .4 * noise(u * 7, v * 22, 7, 22, 8)) + .35 * fbm(u, v, 16, 3, 9); }, depth: 4.5, color: (h, u, v) => { const g = ss(.5, .75, fbm(u, v, 3, 3, 11)); return [.55 + .5 * h - .1 * g, .55 + .45 * h + .02 * g, .54 + .42 * h - .1 * g]; }, rough: () => .95 }),
    needles: () => make(128, { height: (u, v) => { const a = (u * 18 + Math.abs(v * 6 % 1 - .5) * 3) % 1; return .75 * ss(0, .5, Math.abs(a - .5)) + .25 * fbm(u, v, 16, 2, 12); }, depth: 4, color: h => [.45 + .55 * h, .55 + .6 * h, .5 + .48 * h], rough: h => .75 + .2 * h }),
    paint: () => make(256, { height: (u, v) => .5 + .1 * fbm(u, v, 20, 2, 13) + .05 * noise(u * 128, v * 128, 128, 128, 14), depth: .8, color: (h, u, v) => { const dirt = ss(.52, .8, fbm(u, v, 4, 5, 15)); return grey(1 - .22 * dirt + .05 * noise(u * 128, v * 128, 128, 128, 16)); }, rough: (h, u, v) => .55 + .4 * ss(.45, .8, fbm(u, v, 4, 5, 15)) + .25 * scratch(u, v, 17) }),
    film: () => make(256, { height: (u, v) => { const c = cells(u, v, 40, 18); return ss(0, .16, c[1] - c[0]); }, depth: .5, rough: (h, u, v) => .42 + .3 * fbm(u, v, 5, 4, 19) }),
    plastic: () => make(256, { height: (u, v) => { const c = cells(u, v, 44, 20); return ss(0, .5, c[1] - c[0]) * .8 + .2 * fbm(u, v, 64, 2, 21); }, depth: 1.5, color: (h, u, v) => grey(.8 + .16 * h + .12 * ss(.55, .8, fbm(u, v, 4, 4, 22))), rough: (h, u, v) => .72 + .22 * h + .15 * fbm(u, v, 4, 4, 22), rep: [14, 14] }),
    satin: () => make(256, { height: (u, v) => .5 + .22 * noise(u * 128, v * 128, 128, 128, 23), depth: .9, color: (h, u, v) => grey(.88 + .2 * scratch(u, v, 24)), rough: (h, u, v) => .62 + .3 * fbm(u, v, 6, 4, 25) - .2 * scratch(u, v, 24), rep: [12, 12] }),
    brushed: () => make(256, { height: (u, v) => .6 * noise(u * 3, v * 128, 3, 128, 26) + .4 * noise(u * 9, v * 64, 9, 64, 27), depth: .9, color: (h, u, v) => grey(.82 + .2 * h - .12 * ss(.55, .85, fbm(u, v, 5, 4, 28))), rough: (h, u, v) => .55 + .35 * h + .2 * ss(.5, .8, fbm(u, v, 5, 4, 28)), rep: [9, 9] }),
    steel: () => make(128, { height: (u, v) => .5 + .5 * scratch(u, v, 29), depth: .7, rough: (h, u, v) => .5 + .45 * fbm(u, v, 5, 4, 30), rep: [10, 10] }),
    rubber: () => make(128, { height: (u, v) => fbm(u, v, 24, 3, 31), depth: 1.8, color: (h, u, v) => grey(.75 + .4 * h), rough: h => .78 + .2 * h, rep: [22, 22] }),
    carbon: () => make(128, { height: (u, v) => { const x = u * 8, y = v * 8, i = Math.floor(x), j = Math.floor(y), over = ((i + j) % 4 + 4) % 4 < 2, a = over ? x - i : y - j; return .35 + .6 * Math.sin(a * 3.1416) * (.85 + .15 * Math.sin((over ? y : x) * 44)); }, depth: 1.1, color: (h, u, v) => { const over = (((Math.floor(u * 8) + Math.floor(v * 8)) % 4) + 4) % 4 < 2; return grey((over ? .9 : .5) * (.6 + .5 * h)); }, rough: () => .55, rep: [26, 26] }),
    lacquer: () => make(256, { height: (u, v) => .5 + .12 * fbm(u, v, 12, 2, 32) + .035 * noise(u * 128, v * 128, 128, 128, 33), depth: .8, color: (h, u, v) => grey(.93 + .12 * noise(u * 128, v * 128, 128, 128, 34)), rough: (h, u, v) => .6 + .3 * fbm(u, v, 5, 5, 35) + .3 * scratch(u, v, 36), rep: [6, 6] }),
    leather: () => make(256, { height: (u, v) => { const c = cells(u, v, 15, 37), d = cells(u, v, 34, 38); return .7 * ss(0, .3, c[1] - c[0]) + .2 * ss(0, .35, d[1] - d[0]) + .1 * fbm(u, v, 32, 2, 39); }, depth: 2.2, color: (h, u, v) => grey(.7 + .32 * h + .12 * ss(.55, .8, fbm(u, v, 4, 3, 40))), rough: (h, u, v) => .95 - .3 * h * (.6 + .6 * fbm(u, v, 4, 3, 40)) }),
    cloth: () => make(128, { height: (u, v) => { const x = u * 16, y = v * 16, over = (Math.floor(x) + Math.floor(y)) % 2 === 0, a = over ? x % 1 : y % 1, b = over ? y % 1 : x % 1; return Math.sin(a * 3.1416) * (.75 + .25 * Math.sin(b * 18)) * .85 + .15 * noise(u * 64, v * 64, 64, 64, 41); }, depth: 2, color: (h, u, v) => grey(.72 + .3 * h + .1 * noise(u * 32, v * 32, 32, 32, 42)), rough: () => .96 }),
  };
  const done = {}, get = n => done[n] || (done[n] = S[n]());
  // Рельєф і шорсткість дороги знімаються з її намальованого полотна, щоб тріщини й розмітка збігались
  function fromCanvas(c, depth, rough) {
    const w = c.width, h = c.height, d = c.getContext('2d').getImageData(0, 0, w, h).data, L = new Float32Array(w * h), nb = new Uint8Array(w * h * 4), rb = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; L[(h - 1 - y) * w + x] = (d[i] + d[i + 1] + d[i + 2]) / 765; }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, k = i * 4, a = L[i], paint = a > .55, dx = clamp(L[y * w + (x + 1) % w] - L[y * w + (x + w - 1) % w], -.25, .25) * depth, dy = clamp(L[((y + 1) % h) * w + x] - L[((y + h - 1) % h) * w + x], -.25, .25) * depth, l = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      nb[k] = (-dx * l * .5 + .5) * 255; nb[k + 1] = (-dy * l * .5 + .5) * 255; nb[k + 2] = (l * .5 + .5) * 255; nb[k + 3] = 255; rb[k] = rb[k + 1] = rb[k + 2] = clamp(rough(a, x / w, y / h, paint)) * 255; rb[k + 3] = 255; }
    return { normalMap: data(w, h, nb), roughnessMap: data(w, h, rb) };
  }
  // UV «кубом»: кожен трикутник отримує проєкцію вздовж своєї головної осі, тож зерно матеріалу всюди одного масштабу
  function boxUV(geo, k = 1) {
    const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position.array, uv = new Float32Array(p.length / 3 * 2);
    for (let i = 0; i < p.length; i += 9) {
      const ax = p[i + 3] - p[i], ay = p[i + 4] - p[i + 1], az = p[i + 5] - p[i + 2], bx = p[i + 6] - p[i], by = p[i + 7] - p[i + 1], bz = p[i + 8] - p[i + 2], nx = Math.abs(ay * bz - az * by), ny = Math.abs(az * bx - ax * bz), nz = Math.abs(ax * by - ay * bx), A = nx > ny && nx > nz ? [2, 1] : ny > nz ? [0, 2] : [0, 1];
      for (let j = 0; j < 3; j++) { uv[(i / 3 + j) * 2] = p[i + j * 3 + A[0]] * k; uv[(i / 3 + j) * 2 + 1] = p[i + j * 3 + A[1]] * k; }
    }
    g.setAttribute('uv', new T.BufferAttribute(uv, 2)); return g;
  }
  // Готовий плавний шум у текстурі: у шейдерах один вибір з неї замінює десяток обчислень. Одна клітинка шуму це 4 пікселі
  const cloud = { value: (() => { const n = 256, b = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const v = noise(x / 4, y / 4, 64, 64, 90) * 255, k = (y * n + x) * 4; b[k] = v; b[k + 1] = v * .6 + noise(x, y, 256, 256, 91) * 102; b[k + 2] = v; b[k + 3] = 255; } const t = data(n, n, b); t.anisotropy = 1; return t; })() };
  return { cloud, get, make, fromCanvas, boxUV, fbm, noise, ss };
})();
