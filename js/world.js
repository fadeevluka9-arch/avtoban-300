// Автобан: дорога, відбійники, ліс, знаки, мости, небо. Гравець стоїть у z=0, світ їде назустріч.
const World = (() => {
  const T = THREE, bend = { uK: { value: 0 }, uK1: { value: 0 }, uH: { value: 0 } };
  const scene = new T.Scene(), FOG = 0x6c6f79;
  scene.background = new T.Color(FOG); scene.fog = new T.FogExp2(FOG, .0021);
  scene.add(new T.HemisphereLight(0xb9bfd0, 0x25262a, .95));
  const sun = new T.DirectionalLight(0xc8ccdd, .45); sun.position.set(-4, 8, 6); scene.add(sun);

  // Поворот і пагорб дороги робить шейдер, однаково для всіх об'єктів світу.
  function bent(m) {
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, bend);
      s.vertexShader = 'uniform float uK,uK1,uH;\n' + s.vertexShader.replace('#include <project_vertex>', `
        vec4 wp = vec4(transformed,1.);
        #ifdef USE_INSTANCING
          wp = instanceMatrix * wp;
        #endif
        wp = modelMatrix * wp;
        float bd = max(0., -wp.z);
        wp.x += (uK*.5 + uK1*bd/6.)*bd*bd; wp.y += uH*.5*bd*bd;
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;`);
    };
    return m;
  }
  const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; };
  const tex = (c, rep) => { const t = new T.CanvasTexture(c); t.anisotropy = 8; if (rep) t.wrapS = t.wrapT = T.RepeatWrapping; return t; };
  // Туман між деревами: чим глибше в ліс і нижче до землі, тим він густіший, і пливе клубами
  const fogS = { value: 0 };
  function misty(m, k = 1) {
    const f = m.onBeforeCompile, key = 'misty' + k + (m.customProgramCacheKey && m.userData.key || ''); m.customProgramCacheKey = () => key;
    m.onBeforeCompile = s => { f(s); s.uniforms.fogS = fogS;
      s.vertexShader = 'varying vec3 vMs;\n' + s.vertexShader.replace('float bd =', 'vMs = wp.xyz; float bd =');
      s.fragmentShader = 'varying vec3 vMs; uniform float fogS;\n' + s.fragmentShader.replace('#include <fog_fragment>', `{ float ax=abs(vMs.x-.8), S=fogS-vMs.z, n=.5+.28*sin(S*.045+ax*.11)+.22*sin(S*.117+vMs.y*.35+ax*.3); float a=smoothstep(10.,32.,ax)*exp(-max(vMs.y,0.)*.085)*(.55+.75*n)*${k.toFixed(2)}; gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.355,.37,.405),clamp(a,0.,.9)); }
        #include <fog_fragment>`); };
    return m;
  }
  const pbr = (maps, o = {}, n = 1) => bent(new T.MeshStandardMaterial({ roughness: 1, metalness: 0, envMapIntensity: .35, ...maps, normalScale: new T.Vector2(n, n), ...o }));
  const R = (a, b) => a + Math.random() * (b - a);
  const loops = [];                                   // групи, що повторюються з власним періодом
  const loop = period => { const g = new T.Group(); g.userData.p = period; scene.add(g); loops.push(g); return g; };

  // ---- Дорога: 3 смуги по 3,75 м, узбіччя праворуч. Текстура 18 м: штрих 6 м, проміжок 12 м.
  const X0 = -6.9, X1 = 9.1, W = X1 - X0;
  const roadTex = tex(canvas(1024, 1024, (g, w, h) => {
    const px = x => (x - X0) / W * w;
    g.fillStyle = '#32343a'; g.fillRect(0, 0, w, h);
    for (const c of [-3.75, 0, 3.75]) for (const o of [-.85, .85]) {
      const a = px(c + o - .5), b = px(c + o + .5), l = g.createLinearGradient(a, 0, b, 0);
      l.addColorStop(0, 'rgba(16,17,22,0)'); l.addColorStop(.5, 'rgba(16,17,20,.42)'); l.addColorStop(1, 'rgba(16,17,22,0)');
      g.fillStyle = l; g.fillRect(a, 0, b - a, h);
    }
    g.fillStyle = 'rgba(60,62,70,.35)'; g.fillRect(px(5.8), 0, px(9.1) - px(5.8), h);
    g.fillStyle = 'rgba(14,15,19,.7)'; g.fillRect(px(-1.88) + 8, 0, 2, h); g.fillRect(px(1.88) + 8, 0, 2, h); g.fillRect(0, 300, w, 2);
    g.strokeStyle = 'rgba(12,13,17,.6)'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(px(2.6), 0);
    for (let y = 0; y <= h; y += 32) g.lineTo(px(2.6 + Math.sin(y / h * 6.283) * .3) + R(-3, 3), y); g.stroke();
    g.fillStyle = '#c3c5cc';
    g.fillRect(px(-5.75), 0, px(-5.45) - px(-5.75), h); g.fillRect(px(5.5), 0, px(5.8) - px(5.5), h);
    for (const x of [-1.875, 1.875]) g.fillRect(px(x - .09), h * .3, px(x + .09) - px(x - .09), h / 3);
    for (let i = 0; i < 5000; i++) { g.fillStyle = 'rgba(40,42,50,.35)'; g.fillRect(R(0, w), R(0, h), 2, 3); }
  }), true);
  function strip(x0, x1, y0, y1, mat, ru) {
    const n = 170, g = new T.PlaneGeometry(1, 1, 1, n), p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) + .5, v = p.getY(i) + .5, z = 36 - v * 1020;
      p.setXYZ(i, x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, z); uv.setXY(i, u * ru, v * 1020 / 18);
    }
    g.computeVertexNormals(); const m = new T.Mesh(g, mat); m.frustumCulled = false; return m;
  }
  const road = loop(18);
  road.add(strip(X0, X1, 0, 0, Wet.on(pbr({ map: roadTex }, { envMapIntensity: .22 })), 1)); Wet.hide.push(road);
  // Мокра осіння трава: тисячі стеблинок, опале листя й голі плями землі
  const turf = canvas(512, 512, (g, w, h) => {
    g.fillStyle = '#1d1c15'; g.fillRect(0, 0, w, h); g.lineCap = 'round';
    const pal = [[68, 72, 48], [88, 86, 60], [54, 61, 43], [114, 106, 80], [80, 72, 54]];
    for (let i = 0; i < 9000; i++) { const t = i / 9000, c = pal[Math.random() * 5 | 0], k = .5 + t * .85 * R(.7, 1.2), x = R(0, w), y = R(0, h), a = R(0, 6.28), l = R(7, 20); g.strokeStyle = `rgb(${c[0] * k | 0},${c[1] * k | 0},${c[2] * k | 0})`; g.lineWidth = R(.8, 2); for (const o of [-w, 0, w]) for (const q of [-h, 0, h]) { if (x + o < -24 || x + o > w + 24 || y + q < -24 || y + q > h + 24) continue; g.beginPath(); g.moveTo(x + o, y + q); g.quadraticCurveTo(x + o + Math.cos(a) * l * .6, y + q + Math.sin(a) * l * .6, x + o + Math.cos(a + .5) * l, y + q + Math.sin(a + .5) * l); g.stroke(); } }
    for (let i = 0; i < 260; i++) { const c = [[112, 72, 36], [92, 56, 30], [128, 96, 50]][Math.random() * 3 | 0], k = R(.6, 1.1); g.fillStyle = `rgb(${c[0] * k | 0},${c[1] * k | 0},${c[2] * k | 0})`; g.beginPath(); g.ellipse(R(8, w - 8), R(8, h - 8), R(3, 6), R(2, 3.5), R(0, 3), 0, 7); g.fill(); }
  });
  const turfT = tex(turf, true), turfN = PBR.fromCanvas(turf, 5, a => .92 - .25 * a); for (const t of [turfT, turfN.normalMap, turfN.roughnessMap]) t.repeat.set(2.4, 2.9);
  const gm = misty(pbr({ map: turfT, ...turfN }, { color: 0xffffff, emissive: 0x0a0b08, vertexColors: true }, 1.1), .8);

  // ---- Відбійники
  const steel = pbr(PBR.get('zinc'), { metalness: .55, envMapIntensity: .9, side: T.DoubleSide });
  function rail(x, side) {
    const prof = [[0, .78], [.05, .74], [.05, .67], [0, .62], [0, .58], [.05, .53], [.05, .46], [0, .42]], n = 170, pos = [], idx = [], ruv = [];
    for (let i = 0; i <= n; i++) for (const [a, y] of prof) { pos.push(x + a * side, y, 36 - i * 6); ruv.push(i * 6 / .9, y / .9 + a); }
    for (let i = 0; i < n; i++) for (let j = 0; j < prof.length - 1; j++) { const a = i * prof.length + j, b = a + prof.length; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(ruv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const m = new T.Mesh(g, steel); m.frustumCulled = false; return m;
  }
  const RAIL_L = -8.6, RAIL_R = 10.6;
  const rails = loop(4), posts = new T.InstancedMesh(new T.BoxGeometry(.1, .8, .14), steel, 240), M = new T.Matrix4();
  rails.add(rail(RAIL_L, 1), rail(RAIL_R, -1));
  for (let i = 0; i < 120; i++) { M.setPosition(RAIL_L - .08, .4, 12 - i * 4); posts.setMatrixAt(i * 2, M); M.setPosition(RAIL_R + .08, .4, 12 - i * 4); posts.setMatrixAt(i * 2 + 1, M); }
  posts.frustumCulled = false; rails.add(posts);

  // ---- Білі стовпчики з відбивачами кожні 50 м
  const lp = loop(50), white = pbr(PBR.get('concrete'), { color: 0xffffff, emissive: 0x55565c }), black = pbr({}, { color: 0x15161a, roughness: .5 }), refl = bent(new T.MeshBasicMaterial({ color: 0xe8d9a8 }));
  const inst = (geo, mat, list, parent) => { const m = new T.InstancedMesh(geo, mat, list.length); list.forEach((p, i) => { M.makeScale(p[3] || 1, p[4] || 1, 1); M.setPosition(p[0], p[1], p[2]); m.setMatrixAt(i, M); }); m.frustumCulled = false; parent.add(m); return m; };
  const at = []; for (let i = 0; i < 14; i++) for (const x of [-7.7, 9.9]) at.push([x, i]);
  inst(new T.BoxGeometry(.12, 1, .1), white, at.map(([x, i]) => [x, .5, 40 - i * 50]), lp);
  inst(new T.BoxGeometry(.13, .22, .11), black, at.map(([x, i]) => [x, .8, 40 - i * 50]), lp);
  inst(new T.BoxGeometry(.05, .16, .13), refl, at.map(([x, i]) => [x, .8, 40 - i * 50]), lp);

  // ---- Знаки
  const blue = '#123f8c';
  const plate = (w, h, draw) => tex(canvas(w, h, (g) => { g.fillStyle = blue; g.fillRect(0, 0, w, h); g.strokeStyle = '#dfe4ee'; g.lineWidth = 6; g.strokeRect(9, 9, w - 18, h - 18); g.fillStyle = '#eef1f7'; g.font = '600 46px Arial, sans-serif'; g.textBaseline = 'middle'; draw(g, w, h); }));
  const towns = [['München', 386], ['Nürnberg', 214], ['Leipzig', 121], ['Berlin', 58]];
  const distSign = plate(512, 400, (g) => { g.fillStyle = '#c7ccd8'; g.fillRect(34, 32, 104, 58); g.fillStyle = blue; g.fillText('A 9', 50, 62); g.fillStyle = '#eef1f7'; towns.forEach(([n, d], i) => { g.textAlign = 'left'; g.fillText(n, 36, 140 + i * 62); g.textAlign = 'right'; g.fillText(d, 474, 140 + i * 62); }); });
  const exitSign = plate(512, 260, (g) => { g.fillText('Ausfahrt', 120, 80); g.fillText('1000 m', 150, 180); g.lineWidth = 12; g.beginPath(); g.moveTo(60, 210); g.lineTo(60, 60); g.moveTo(60, 150); g.lineTo(98, 70); g.stroke(); });
  const parkSign = plate(300, 380, (g) => { g.font = '700 220px Arial, sans-serif'; g.textAlign = 'center'; g.fillText('P', 150, 150); g.font = '600 50px Arial, sans-serif'; g.fillText('500 m', 150, 320); });
  const freeSign = tex(canvas(256, 256, (g) => { g.clearRect(0, 0, 256, 256); g.fillStyle = '#d5d7dc'; g.beginPath(); g.arc(128, 128, 122, 0, 7); g.fill(); g.strokeStyle = '#1c1d21'; g.lineWidth = 9; for (const o of [-40, -20, 0, 20, 40]) { g.beginPath(); g.moveTo(52 + o, 204 + o * .3); g.lineTo(204 + o * .3, 52 + o); g.stroke(); } }));
  const signs = [[distSign, 5, 3.9], [exitSign, 4.4, 2.2], [freeSign, 1.7, 1.7], [parkSign, 2, 2.5]].map(([t, w, h], i) => {
    const g = new T.Group(), m = new T.Mesh(new T.PlaneGeometry(w, h), pbr({ ...PBR.get('film'), map: t }, { alphaTest: .5, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .22 }, .5));
    m.position.y = 2.1 + h / 2; g.add(m);
    for (const x of w > 3 ? [-w * .33, w * .33] : [0]) { const p = new T.Mesh(new T.CylinderGeometry(.06, .06, 2.4 + h, 6), steel); p.position.set(x, 1.1 + h / 2, -.1); g.add(p); }
    g.position.x = 11.8 + w / 2; g.userData.s = 420 + i * 640; scene.add(g); g.traverse(o => o.frustumCulled = false); return g;
  });

  // ---- Міст над автобаном
  const conc = pbr(PBR.get('concrete'), { side: T.DoubleSide }, 1.2), bridge = new T.Group();
  const box = (w, h, d, x, y, z, m = conc) => { const b = new T.Mesh(PBR.boxUV(new T.BoxGeometry(w, h, d, Math.ceil(w / 8), 1, 1), .3), m); b.position.set(x, y, z); b.frustumCulled = false; bridge.add(b); };
  box(90, 1.3, 9, 0, 6.8, 0); box(90, .9, .3, 0, 7.9, 4.4); box(90, .06, .06, 0, 8.7, 4.4, steel); box(1.2, 6.4, 7, -11.5, 3.2, 0); box(1.2, 6.4, 7, 13.2, 3.2, 0);
  bridge.userData.s = 1900; scene.add(bridge);

  // ---- Похмуре небо, далекі пагорби
  // Хмари об'ємні: густина з перекрученого шуму, світло тягнеться крізь них від просвіту над дорогою, низ важкий і темний
  const skyTex = (() => {
    const w = 768, h = 384, D = new Float32Array(w * h), buf = new Uint8Array(w * h * 4), ss = PBR.ss, N = PBR.noise;
    for (let y = 0; y < h; y++) { const e = y / h, q = 1.5 / (e + .16); for (let x = 0; x < w; x++) {
      const u = x / w, a = N(u * 6, q * .8, 6, 64, 60), b = N(u * 6 + 3, q * .8, 6, 64, 61); let s = 0, k = .5, m = 9, v = q * .95; for (let o = 0; o < 5; o++) { s += k * N(u * m + a * 1.1, v + b * 1.1, m, 512, 62 + o); k *= .52; m *= 2; v *= 2; } D[y * w + x] = s / .97 ; } }
    for (let y = 0; y < h; y++) { const e = y / h; for (let x = 0; x < w; x++) {
      const i = y * w + x, d = D[i], up = D[Math.min(h - 1, y + 5) * w + x], sd = D[y * w + (x + 7) % w], t = ss(.36, .72, d), rim = (d - up) * 1.7 + (d - sd) * .9, c = Math.max(0, Math.min(1, .82 - .29 * t + rim * .55 + .10 * ss(.44, .30, d))), hz = ss(.16, .0, e), g = (c * (1 - .16 * e) * (1 - hz)) + .62 * hz;
      buf[i * 4] = Math.min(255, g * 250); buf[i * 4 + 1] = Math.min(255, g * 252); buf[i * 4 + 2] = Math.min(255, g * 255 + 7 * t); buf[i * 4 + 3] = 255; } }
    const t = new T.DataTexture(buf, w, h, T.RGBAFormat); t.magFilter = t.minFilter = T.LinearFilter; t.wrapT = T.MirroredRepeatWrapping; t.needsUpdate = true; return t;
  })();
  skyTex.wrapS = T.RepeatWrapping; skyTex.repeat.set(2, 5000 / 1500);
  const sky = new T.Mesh(new T.CylinderGeometry(1500, 1500, 5000, 40, 1, true), new T.MeshBasicMaterial({ map: skyTex, side: T.BackSide, fog: false, depthWrite: false }));
  sky.position.y = 2480; sky.renderOrder = -2; scene.add(sky);
  const hills = new T.Mesh(new T.CylinderGeometry(1400, 1400, 130, 80, 1, true), new T.MeshBasicMaterial({ side: T.BackSide, fog: false, transparent: true, depthWrite: false, map: tex(canvas(2048, 128, (g, w, h) => {
    for (const [c, b, a] of [['#5b5f6a', 46, 20], ['#3b3e47', 78, 12]]) { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 3) { const q = x / w * 6.283; g.lineTo(x, b + a * Math.sin(q * 3) + a * .6 * Math.sin(q * 7 + 1) + R(0, 4)); } g.lineTo(w, h); g.fill(); }
  })) }));
  hills.position.y = 30; hills.renderOrder = -1; scene.add(hills);

  // Слабке світло фари на асфальті
  const beam = new T.Mesh(new T.PlaneGeometry(9, 46, 1, 12), bent(new T.MeshBasicMaterial({ transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false, map: tex(canvas(128, 256, (g, w, h) => { const q = g.createRadialGradient(64, 170, 4, 64, 150, 120); q.addColorStop(0, 'rgba(210,218,240,.34)'); q.addColorStop(.5, 'rgba(180,190,220,.1)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); })) })));
  beam.rotation.x = -Math.PI / 2; beam.position.set(0, .03, -27); beam.frustumCulled = false; scene.add(beam); Wet.hide.push(beam);

  const kAt = s => (Math.sin(s / 610) * .6 + Math.sin(s / 370 + 1.3) * .4) / 1650 * Math.min(1, s / 900);
  function update(s, dt) {
    fogS.value = s % 7200; for (const g of loops) g.position.z = s % g.userData.p;
    bend.uK.value = kAt(s); bend.uK1.value = (kAt(s + 40) - kAt(s)) / 40;
    bend.uH.value = Math.sin(s / 830) / 15000 * Math.min(1, s / 600);
    for (const g of signs) { if (g.userData.s < s - 30) g.userData.s += 2560; const d = g.userData.s - s; g.position.z = -d; g.visible = d < 800; }
    let under = false;
    if (bridge.userData.s < s - 30) { bridge.userData.s += 2700 + Math.random() * 1500; }
    const d = bridge.userData.s - s; if (bridge.visible = d < 950) bridge.position.z = -d; under = Math.abs(d) < 7;
    sky.rotation.y += kAt(s) * dt * 20; hills.rotation.y = sky.rotation.y;
    return under;
  }
  // Вид назад для дзеркал: той самий автобан, але рух і кривина обернені
  function rear(s, draw) {
    const z = loops.map(g => g.position.z), hid = [...signs, bridge, beam].map(o => [o, o.visible]), k1 = bend.uK1.value;
    for (const g of loops) g.position.z = ((-s % g.userData.p) + g.userData.p) % g.userData.p;
    for (const [o] of hid) o.visible = false; bend.uK1.value = -k1;
    draw(); loops.forEach((g, i) => g.position.z = z[i]); for (const [o, v] of hid) o.visible = v; bend.uK1.value = k1;
  }
  return { misty, bend, steel, pbr, rear, grassMat: gm, loop, scene, bent, update, kAt, beam, tex, canvas, RAIL_L, RAIL_R, resetTo: () => { signs.forEach((g, i) => g.userData.s = 420 + i * 640); bridge.userData.s = 1900; } };
})();
