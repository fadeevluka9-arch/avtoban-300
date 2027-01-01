// Трафік: різні машини, що тримають дистанцію, перестроюються з поворотником і гальмують.
const Traffic = (() => {
  const T = THREE, { scene, bent, tex, canvas } = World, LANE = [-3.75, 0, 3.75];
  const R = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.random() * a.length | 0];
  // Кузовна фарба з лаком, пластик, гума й хром в одному матеріалі: шорсткість і метал лежать у вершинах (rm)
  const paint = World.pbr(PBR.get('paint'), { vertexColors: true, side: T.DoubleSide, envMapIntensity: .8 }, .7);
  { const bendIt = paint.onBeforeCompile; paint.onBeforeCompile = s => { bendIt(s); s.vertexShader = 'attribute vec2 rm; varying vec2 vRM;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vRM = rm;');
    s.fragmentShader = 'varying vec2 vRM;\n' + s.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor * vRM.x, .06, 1.);').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = vRM.y;'); }; }
  Reflect3.on(paint, { group: 'paint', coat: 1, rough: .32, bump: .06, f0: .055 });
  // Дорожній бруд: густий унизу й ззаду, з патьоками від дощу, а на мокрому лаку лежать краплі
  { const f = paint.onBeforeCompile; paint.onBeforeCompile = s => { f(s); s.uniforms.cloud = PBR.cloud; s.vertexShader = 'varying vec3 vOp,vOn;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vOp=position; vOn=normal;');
    s.fragmentShader = `varying vec3 vOp,vOn; float dh(vec2 p){ return fract(sin(dot(p,vec2(41.37,289.1)))*45758.54); } uniform sampler2D cloud; float dn(vec2 p){ return texture2D(cloud,p/64.).r; } float dBead=0.;\n` + s.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 a=abs(vOn); vec2 q=a.y>a.x&&a.y>a.z?vOp.xz:a.x>a.z?vOp.zy:vOp.xy; float back=smoothstep(.5,.9,vOn.z), n=texture2D(cloud,q*.05+.11).g, run=dn(vec2(q.x*26.,q.y*1.7)), lo=smoothstep(1.05,.18,vOp.y);
        float g=clamp(lo*(.35+.95*n)+back*(.18+.55*n)*smoothstep(2.9,.5,vOp.y)+smoothstep(.55,.9,run)*(1.-a.y)*.20,0.,.92)*step(.02,vRM.x);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.100,.092,.082)*(.75+.5*n),g*.72); roughnessFactor=mix(roughnessFactor,.95,g*.85); metalnessFactor*=1.-g*.8;
        float far=length(vViewPosition); if(far<16.){ vec2 c=q*26., i=floor(c), o=fract(c)-.5-(vec2(dh(i+3.),dh(i+8.))-.5)*.5; float R=.10+.20*dh(i+5.), l=length(o)/R; if(dh(i)<.55&&l<1.){ dBead=smoothstep(1.,.7,l)*smoothstep(16.,7.,far)*(1.-g*.6); diffuseColor.rgb*=1.-.28*dBead; dBead*=.25+smoothstep(.55,.1,length(o/R-vec2(-.2,.4))); } } }`)
      .replace('#include <output_fragment>', 'outgoingLight+=vec3(.20,.21,.23)*dBead;\n#include <output_fragment>'); }; }
  const METAL = new Set([0x8b8d94, 0x70737c, 0x55585f, 0x7f828a, 0x8f939c, 0x5d616a]);
  const lamp = bent(new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }));
  // Скло вікон: віддзеркалює небо (карту неба дає Bike.env) і пропускає погляд у салон
  const glassM = bent(new T.MeshStandardMaterial({ color: 0x10151c, roughness: .06, metalness: .1, envMapIntensity: 1.5, transparent: true, opacity: .46, side: T.DoubleSide, depthWrite: false }));
  const lensR = bent(new T.MeshStandardMaterial({ color: 0xb01008, roughness: .1, envMapIntensity: 1.2, transparent: true, opacity: .38, depthWrite: false, side: T.DoubleSide })), lensW = bent(new T.MeshStandardMaterial({ color: 0xcfd8e6, roughness: .05, envMapIntensity: 1.6, transparent: true, opacity: .22, depthWrite: false, side: T.DoubleSide }));
  const glowTex = tex(canvas(64, 64, g => { const q = g.createRadialGradient(32, 32, 1, 32, 32, 32); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(.2, 'rgba(255,255,255,.45)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); }));
  const glow = (c, o) => bent(new T.MeshBasicMaterial({ map: glowTex, color: c, opacity: o, transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false, side: T.DoubleSide }));
  const tailM = glow(0xff0c08, .5), brakeM = glow(0xff1009, 1), blinkM = glow(0xff9a20, .95), headM = glow(0xe6eeff, 1);
  const shadowM = bent(new T.MeshBasicMaterial({ map: tex(canvas(64, 64, g => { g.filter = 'none'; const q = g.createRadialGradient(32, 32, 8, 32, 32, 32); q.addColorStop(0, 'rgba(0,0,0,.85)'); q.addColorStop(.6, 'rgba(0,0,0,.6)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); })), transparent: true, depthWrite: false }));

  // Для розмиття камери: альфа кадру зберігає швидкість машин відносно мотоцикла, прозорі шари її не чіпають
  const own = { value: 0 };
  for (const m of [paint, lamp]) { const f = m.onBeforeCompile; m.onBeforeCompile = s => { f(s); s.uniforms.uOwn = own; s.fragmentShader = 'uniform float uOwn;\n' + s.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n gl_FragColor.a = uOwn;'); }; }
  for (const m of [glassM, lensR, lensW, tailM, brakeM, blinkM, headM]) Object.assign(m, { blendSrc: T.SrcAlphaFactor, blendDst: m.blending === T.AdditiveBlending ? T.OneFactor : T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor, blending: T.CustomBlending });
  const speed = v => own.value = Math.min(1, Math.max(0, (v - 34) / Math.max(v, 1)));

  Reflect3.on(glassM, { group: 'glass', coat: 1.1, rough: .3, bump: 0, f0: .05 }); Reflect3.on(lensR, { group: 'lens', coat: .8, rough: .5, bump: 0 }); Reflect3.on(lensW, { group: 'lens', coat: .9, rough: .5, bump: 0 });

  // Збирає деталі в одну сітку. Індексована геометрія отримує згладжені нормалі, решта гранчасті.
  // glass: true бере лише скляні грані, false решту
  function merge(parts, glass = false, matte = false, far = 0) {
    const P = [], N = [], C = [], RM = [], c = new T.Color();
    for (const [geo, col, lod] of parts) {
      if (lod === (far ? 1 : 2)) continue; if (far && !geo.userData.faces && !lod && col !== 0xd9dbe0) { geo.computeBoundingSphere(); if (geo.boundingSphere.radius < .2) continue; }
      const faces = geo.userData.faces; let g = geo;
      if (faces) { geo.computeVertexNormals(); g = geo.toNonIndexed(); } else { g = geo.index ? geo.toNonIndexed() : geo; if (!geo.userData.smooth) g.computeVertexNormals(); }
      const p = g.attributes.position.array, n = g.attributes.normal.array; for (let i = 0; i < g.attributes.position.count; i++) { const q = faces ? faces[Math.floor(i / 6)] : col; if ((q === GLASS) !== glass) continue; c.set(q); C.push(c.r, c.g, c.b); const lum = c.r + c.g + c.b; RM.push(...(METAL.has(q) ? [.45, .85] : lum < .2 ? [1.25, 0] : matte ? [1.05, 0] : [.5, .3])); for (let k = 0; k < 3; k++) { P.push(p[i * 3 + k]); N.push(n[i * 3 + k]); } }
    }
    const g = new T.BufferGeometry();
    for (const [n, a] of [['position', P], ['normal', N], ['color', C]]) g.setAttribute(n, new T.Float32BufferAttribute(a, 3));
    g.setAttribute('rm', new T.Float32BufferAttribute(RM, 2)); return PBR.boxUV(g, .55);
  }
  const box = (w, h, d, x, y, z) => new T.BoxGeometry(w, h, d).translate(x, y, z);
  const wheel = (r, w, x, z) => new T.CylinderGeometry(r, r, w, 16).rotateZ(Math.PI / 2).translate(x, r, z);
  const GLASS = 0x10131a, DARK = 0x0c0d10, lerp = (a, b, t) => a + (b - a) * t;
  // Кузов натягується на перерізи вздовж машини: rings[i] = {z, pts:[[x,y]..]}, paintAt(i, j) дає колір грані
  function loft(rings, paintAt) {
    const pos = [], idx = [], faces = [], m = rings[0].pts.length;
    for (const r of rings) for (const [x, y, z] of r.pts) pos.push(x, y, z ?? r.z);
    for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j, b = a + m; idx.push(a, b, a + 1, b, b + 1, a + 1); faces.push(paintAt(i, j)); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.userData.faces = faces; return g;
  }
  function cap(ring, bulge) {                                            // закриває ніс або корму
    const pos = [], n = ring.pts.length; let cy = 0; for (const p of ring.pts) cy += p[1] / n;
    for (let j = 0; j < n; j++) { const a = ring.pts[j], b = ring.pts[(j + 1) % n]; pos.push(a[0], a[1], ring.z, b[0], b[1], ring.z, 0, cy, ring.z + bulge); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); return g;
  }
  const curve = (keys, z) => { for (let i = 1; i < keys.length; i++) if (z <= keys[i][0]) { const [a, b] = keys[i - 1], [c, d] = keys[i], t = (z - a) / (c - a); return lerp(b, d, t * t * (3 - 2 * t)); } return keys[keys.length - 1][1]; };
  // Колесо: точений профіль шини із заокругленим плечем, обід із полицею, спиці, що звужуються, гальмівний диск
  const turned = (prof, n, s, x, r, z) => new T.LatheGeometry(prof.map(p => new T.Vector2(p[0], p[1])), n).rotateZ(-Math.PI / 2 * s).translate(x, r, z);
  function rim(x, r, z, s, parts, wide = .11, seg = 26) {
    const at = parts.length; parts.push([turned([[r * .66, -wide], [r * .93, -wide], [r * .985, -wide * .8], [r, -wide * .5], [r, wide * .5], [r * .985, wide * .82], [r * .93, wide * 1.02], [r * .80, wide * 1.08], [r * .69, wide * .98], [r * .66, wide * .85]], seg, s, x, r, z), DARK], [turned([[r * .69, wide * .97], [r * .665, wide * 1.0], [r * .64, wide * .9], [r * .62, wide * .2]], seg, s, x, r, z), 0x70737c], [turned([[0, wide * .22], [r * .62, wide * .22]], 20, s, x, r, z), 0x101115], [turned([[r * .16, wide * .3], [r * .46, wide * .3], [r * .46, wide * .2]], 24, s, x, r, z), 0x55585f]); for (const p of parts.slice(at)) p[2] = 1;
    parts.push([turned([[0, wide * .3], [r * .64, wide * .3]], 10, s, x, r, z), 0x55585f, 2], [turned([[r * .64, wide * .9], [r, wide * .8], [r, -wide]], 12, s, x, r, z), DARK, 2]);
  }
  function spokes(x, r, z, s, n, parts, wide = .11) {
    for (let i = 0; i < n; i++) { const g = new T.BoxGeometry(.03, r * .56, .06, 1, 3, 1), p = g.attributes.position; for (let k = 0; k < p.count; k++) { const t = p.getY(k) / (r * .56) + .5; p.setZ(k, p.getZ(k) * lerp(1.15, .72, t)); p.setX(k, p.getX(k) * lerp(1.2, .7, t) - .018 * Math.sin(t * 3.14) * s); } parts.push([g.translate(0, r * .36, 0).rotateX(i / n * 6.283).translate(x + s * wide * .80, r, z), 0x70737c, 1]); }
    parts.push([turned([[0, wide * 1.02], [r * .09, wide * 1.0], [r * .15, wide * .86], [r * .16, wide * .5]], 16, s, x, r, z), 0x8b8d94, 1]);
  }

  // Ліхтар із начинкою. Задній: темний корпус, ряди світлодіодів, поворотник, задній хід, червоне скло.
  function tailLamp(L, x, y, z, w, h, s, look) {
    const { lights, lens } = L, tall = h > w; lights.push([box(w, h, .02, x, y, z - .03), 0x1d0403], [box(w + .025, h + .025, .012, x, y, z - .038), 0x08080a]);
    if (look === 'round') { lights.push([new T.TorusGeometry(w * .36, .011, 6, 18).translate(x, y, z - .012), 0xff2413], [new T.CylinderGeometry(w * .17, w * .17, .012, 12).rotateX(Math.PI / 2).translate(x, y, z - .014), 0xd81a0e]); lens.push([new T.CylinderGeometry(w * .5, w * .5, .03, 18).rotateX(Math.PI / 2).translate(x, y, z), 0]); return; }
    const n = tall ? 7 : 8, a = tall ? h : w; for (let i = 0; i < n; i++) { const o = (i + .5) / n * a - a / 2, part = tall ? i / n : s > 0 ? i / n : 1 - (i + 1) / n, c = part < .14 ? 0xb9bcc4 : part < .3 ? 0xb8600e : 0xf02a16, q = a / n * .72;   // світлодіоди сегментами
      lights.push([tall ? box(w * .62, q, .014, x, y + o, z - .014) : box(q, h * .34, .014, x + o, y + h * .17, z - .014), c]); if (!tall) lights.push([box(q, h * .14, .012, x + o, y - h * .22, z - .014), part < .3 ? 0x4a1208 : 0xc51c10]); }
    lens.push([box(w, h, .022, x, y, z + .002), 0]);
  }
  // Передня фара: хромований відбивач, лінза-прожектор, лампа, денна смужка, прозоре скло
  function headLamp(L, x, y, z, w, h, s) {
    const { lights, clear } = L; lights.push([box(w, h, .02, x, y, z + .03), 0x121317]);
    for (const [k, r] of [[-.24, .42], [.22, .34]]) { const q = h * r, X = x + k * w * s; lights.push([new T.LatheGeometry([[q * .3, 0], [q * .75, .008], [q, .026]].map(p => new T.Vector2(...p)), 16).rotateX(-Math.PI / 2).translate(X, y, z + .02), 0x9aa1ae], [new T.SphereGeometry(q * .42, 10, 8).translate(X, y, z + .012), 0xffffff]); }
    lights.push([box(w * .92, h * .1, .012, x, y - h * .4, z + .004), 0xf4f7ff]); clear.push([box(w, h, .03, x, y, z), 0]);
  }
  // Ставить ліхтар на викривлений кузов: повертає всі його деталі разом
  function place(L, make, x, y, z, turn) { const k = { lights: [], lens: [], clear: [] }; make(k); for (const n in k) for (const [g, c] of k[n]) L[n].push([g.rotateY(turn).translate(x, y, z), c]); }

  // Кузов: перерізи з округленим профілем, справжні вирізи колісних арок, заокруглені в плані ніс і корма.
  // o: f, r, hw, low, top(z), plan(z), wheels, wr, prof (точки [ширина, частка висоти]), nose, tail (вигин у плані), nz
  function hull(o) {
    const { f, r, hw, wheels, wr } = o, Ra = wr * 1.17, zs = [], K = o.prof.length;
    for (let i = 0; i <= o.nz; i++) { const t = i / o.nz; zs.push(f + (r - f) * (t - .045 * Math.sin(t * 12.566))); }
    for (const c of wheels) for (let i = 0; i <= 10; i++) zs.push(c - Ra * Math.cos(i / 10 * Math.PI)); zs.push(...(o.cuts || []));
    zs.sort((a, b) => a - b); const Z = zs.filter((z, i) => !i || z - zs[i - 1] > .012);
    const crown = (z, x) => { const q = Math.min(1, Math.abs(x) / hw) ** 2.7; return z + q * (o.nose * ss3((f + 1.1 - z) / 1.1) - o.tail * ss3((z - r + .8) / .8)); };
    const half = z => { const W = o.plan(z), t = o.top(z); let y0 = o.low + .10 * ss3(1 - Math.min(z - f, r - z) / .5), fl = 0; for (const c of wheels) { const d = Math.abs(z - c); if (d < Ra) y0 = Math.max(y0, wr + Math.sqrt(Ra * Ra - d * d)); fl = Math.max(fl, .022 * ss3(1 - (d - Ra * .7) / .3)); }
      return o.prof.map(([w, h]) => { const x = W * w + fl * Math.max(0, 1 - Math.abs(h - .35) / .6), y = lerp(y0, t, h); return [x, y]; }); };
    const ring = z => { const h = half(z), pts = [...h.map(p => [-p[0], p[1], crown(z, p[0])]), ...h.slice(0, -1).reverse().map(p => [p[0], p[1], crown(z, p[0])])]; return { z, pts }; };
    return { Z, rings: Z.map(ring), ring, crown, half, m: K * 2 - 1 };
  }
  const ss3 = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
  // Торець: сітка поперек машини, тому ніс і корма гладкі, а не віялом
  function face(h, z, dir, bulge, paintAt) {
    const rows = h.half(z), nx = 14, pos = [], idx = [], faces = [], y0 = rows[0][1], y1 = rows[rows.length - 1][1];
    for (const [W, y] of rows) for (let i = 0; i <= nx; i++) { const x = (i / nx * 2 - 1) * W, v = (y - y0) / (y1 - y0); pos.push(x, y, h.crown(z, x) + dir * bulge * Math.sin(Math.PI * Math.min(1, Math.max(0, v))) * (1 - (x / (rows[2][0] + .01)) ** 4)); }
    for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); faces.push(paintAt((rows[j][1] + rows[j + 1][1]) / 2, Math.abs((i + .5) / nx * 2 - 1))); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.userData.faces = faces; return g;
  }
  // Тонка щілина на кузові (двері, капот, багажник): смужка, що лежить на поверхні
  function gap(h, za, zb, ja, jb, parts, side) { const A = h.ring(za).pts, B = h.ring(zb).pts, m = h.m, pos = [], idx = []; for (let j = ja; j <= jb; j++) { const k = side < 0 ? j : m - 1 - j; for (const P of [A, B]) { const p = P[k]; pos.push(p[0] + side * .003, p[1] + .002, p[2]); } } for (let j = 0; j < jb - ja; j++) idx.push(j * 2, j * 2 + 1, j * 2 + 2, j * 2 + 1, j * 2 + 3, j * 2 + 2); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); parts.push([g, 0x050506]); }

  // Салон: сидіння, підголівники, кермо, водій
  function cabinIn(parts, x, seat, z0, z1, busy) {
    const D1 = 0x15161a, D2 = 0x1f2127; for (const s of [-1, 1]) parts.push([box(.46, .6, .12, s * x, seat, z0), D2], [box(.24, .16, .09, s * x, seat + .4, z0 + .02), D1]);
    if (z1) parts.push([box(x * 2 + .5, .5, .14, 0, seat - .04, z1), D1], ...[-1, 1].map(s => [box(.22, .12, .08, s * x, seat + .27, z1), D1]));
    parts.push([box(x * 2 + .7, .14, .3, 0, seat - .02, z0 - .85), D1], [new T.TorusGeometry(.18, .018, 6, 16).rotateX(-.4).translate(-x, seat + .1, z0 - .55), D1]);
    // Люди в салоні: волосся, обличчя, шия, плечі; у водія руки лежать на кермі
    const who = s => { const skin = pick([0xa87f68, 0x8f6a54, 0x6a4a3a, 0xb08c78]), hair = pick([0x2a2019, 0x18151a, 0x5a4630, 0x6e6a66, 0x3a2a20]), coat = pick([0x2b3140, 0x5a2a2a, 0x4a5058, 0x5e5646, 0x24382e, 0x70727a]), X = s * x, Z = z0 - .14, tilt = R(-.06, .06);
      parts.push([new T.SphereGeometry(.098, 12, 9).scale(.86, 1.18, 1).translate(X + tilt, seat + .41, Z), skin], [new T.SphereGeometry(.108, 12, 8, 0, 6.3, 0, 1.75).scale(.92, 1.12, 1.05).rotateX(.45).translate(X + tilt, seat + .43, Z + .012), hair], [new T.CylinderGeometry(.045, .055, .12, 8).translate(X + tilt * .5, seat + .29, Z + .01), skin]);
      parts.push([new T.SphereGeometry(.23, 12, 9).scale(1, .62, .55).translate(X, seat + .15, Z), coat], [new T.CylinderGeometry(.19, .17, .42, 10).scale(1, 1, .62).translate(X, seat - .05, Z), coat]);
      for (const k of [-1, 1]) parts.push([new T.SphereGeometry(.018, 6, 5).translate(X + tilt + k * .083, seat + .40, Z), skin]);
      if (s < 0) for (const k of [-1, 1]) { const a = new T.Vector3(X + k * .20, seat + .13, Z - .02), b = new T.Vector3(X + k * .14, seat + .13, z0 - .54), d = b.clone().sub(a), g = new T.CylinderGeometry(.036, .05, d.length(), 7); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.clone().normalize())); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); parts.push([g, coat], [new T.SphereGeometry(.036, 7, 6).translate(b.x, b.y, b.z), skin]); } };
    who(-1); if (busy) who(1);
  }

  // Легковик: розміри, форма даху, корми, ліхтарів і дисків щоразу випадкові в межах свого класу
  function car(kind, col) {
    const base = { sedan: [1.83, 4.75, 1.45, .95], wagon: [1.84, 4.8, 1.49, .97], hatch: [1.77, 4.15, 1.48, .96], suv: [1.93, 4.65, 1.72, 1.13], coupe: [1.88, 4.45, 1.3, .89], mini: [1.66, 3.6, 1.5, .98] }[kind];
    const w = base[0] * R(.97, 1.03), l = base[1] * R(.95, 1.06), h = base[2] * R(.97, 1.04), belt = base[3] * R(.97, 1.03), r = l / 2, f = -r, hw = w / 2, parts = [], lights = [], lens = [], clear = [], L = { lights, lens, clear };
    const hoodL = l * (kind === 'mini' ? .2 : kind === 'suv' ? .25 : R(.27, .31)), cowl = f + hoodL, low = kind === 'suv' ? .32 : .24, wr = kind === 'suv' ? .37 : kind === 'mini' ? .29 : .33;
    const boot = kind === 'sedan' ? R(.62, .85) : kind === 'coupe' ? R(.3, .5) : .06, rake = { sedan: R(.7, .95), coupe: R(1.1, 1.5), wagon: R(.3, .5), hatch: R(.45, .7), suv: R(.28, .55), mini: R(.25, .4) }[kind], flare = R(.015, .05);
    const deck = [[f, .66], [f + .12, .74], [f + .5, belt - R(.16, .22)], [cowl, belt - .02], [r - boot - .1, belt], [r - .1, belt - (boot > .2 ? R(-.02, .05) : .02)], [r, belt - .1]];
    const plan = [[f, hw * .8], [f + .22, hw * .93], [f + .8, hw], [r - .8, hw], [r - .2, hw * .955], [r, hw * .89]];
    const wz = [f + .84, r - .84], suv = kind === 'suv', crease = R(.60, .70);
    const H = hull({ f, r, hw, low, wheels: wz, wr, nz: 30, nose: kind === 'mini' ? .2 : .27, tail: boot > .2 ? .16 : .12, top: z => curve(deck, z), plan: z => curve(plan, z),
      prof: [[.92, 0], [.972, .05], [.990, .16], [.998, .34], [1, crease - .12], [1.004, crease], [.988, crease + .06], [.968, .86], [.925, .955], [.84, .992], [.66, 1.012], [.36, 1.028], [0, 1.034]] });
    const clad = suv ? DARK : col, n = H.m; parts.push([loft(H.rings, (i, j) => { const e = Math.min(j, n - 2 - j); return e === 0 ? DARK : e < 2 ? clad : col; }), 0]);
    parts.push([face(H, H.Z[0], -1, .05, (y, x) => y < .34 ? DARK : y < .50 && x < .62 ? DARK : col), 0], [face(H, H.Z[H.Z.length - 1], 1, .045, y => y < .37 ? DARK : col), 0]);
    for (const c of wz) for (const s of [-1, 1]) parts.push([new T.CylinderGeometry(wr * 1.15, wr * 1.15, .34, 18, 1, true).rotateZ(Math.PI / 2).translate(s * (hw - .20), wr, c), DARK], [new T.CircleGeometry(wr * 1.15, 18).rotateY(s * Math.PI / 2).translate(s * (hw - .37), wr, c), DARK]);
    parts.push([box(hw * 1.5, .03, l * .9, 0, low + .06, 0), DARK]);
    const zp = cowl + .16, mid = lerp(zp, r - boot - .2, .47); for (const s of [-1, 1]) for (const z of kind === 'coupe' || kind === 'mini' ? [zp, zp + 1.25] : [zp, mid, Math.min(r - .84 - wr * .6, mid + .95)]) gap(H, z - .004, z + .004, 1, 8, parts, s);
    gap(H, cowl - .05, cowl - .042, 8, 12, parts, -1); gap(H, cowl - .05, cowl - .042, 8, 12, parts, 1); if (boot > .2) for (const s of [-1, 1]) gap(H, r - boot - .03, r - boot - .022, 8, 12, parts, s);
    // Скло й дах: лінія даху плавна, боки завалені всередину, скло трохи опукле
    const g0 = cowl - .04, g3 = r - boot - .04, g1 = g0 + R(.75, .95), g2 = g3 - rake, tw = R(.74, .8), pB = lerp(g1, g2, .36), pC = lerp(g1, g2, .74), rowsZ = [], tag = [];
    const addZ = (a, b, k, t) => { for (let i = 0; i < k; i++) { rowsZ.push(lerp(a, b, i / k)); tag.push(t); } }; addZ(g0, g1, 6, 'front'); addZ(g1, pB - .035, 3, 'win'); addZ(pB - .035, pB + .035, 1, 'post'); addZ(pB + .035, pC - .03, 3, 'win'); addZ(pC - .03, pC + .03, 1, 'post'); addZ(pC + .03, g2, 2, 'win'); addZ(g2, g3, 6, 'rear'); rowsZ.push(g3); tag.push('rear');
    const roofY = z => { const up = z < g1 ? 1 - (1 - (z - g0) / (g1 - g0)) ** 1.45 : z > g2 ? 1 - ((z - g2) / (g3 - g2)) ** 1.6 : 1, sag = z >= g1 && z <= g2 ? .028 * Math.sin((z - g1) / (g2 - g1) * 3.14) : 0; return lerp(belt - .015, h - .03, up) + sag; };
    const bow = (z, x) => z + (z < g1 ? .17 * (1 - (z - g0) / (g1 - g0) * .5) : z > g2 ? -.10 * (z - g2) / (g3 - g2) : 0) * (Math.min(1, Math.abs(x) / hw) ** 2.2);
    const cabin = rowsZ.map(z => { const y = roofY(z), k = Math.max(0, (y - belt) / (h - .03 - belt)), W = Math.min(hw * .945, curve(plan, z) * .945), xt = lerp(W * .97, hw * tw, k), yt = y - .085 * k, at = q => [lerp(W * .985, xt, q) + .022 * Math.sin(q * 3.14) * k, lerp(belt - .005, yt, q)];
      const half = [[W, belt - .06], at(.02), at(.35), at(.7), at(1), [xt - .035 * k - .01, y - .038 * k], [xt - .10, y - .012 * k], [xt * .55, y + .010], [0, y + .016]]; return { z, pts: [...half.map(p => [-p[0], p[1], bow(z, p[0])]), ...half.slice(0, -1).reverse().map(p => [p[0], p[1], bow(z, p[0])])] }; });
    const m = cabin[0].pts.length, black = Math.random() < .25 ? DARK : col;
    parts.push([loft(cabin, (i, j) => { const e = Math.min(j, m - 2 - j), t = tag[i], slope = t === 'front' || t === 'rear'; if (e === 0) return DARK; if (e < 4) return t === 'post' ? DARK : t === 'rear' && kind !== 'coupe' ? col : t === 'front' && i < 2 ? DARK : GLASS; if (e < 6) return slope ? (t === 'front' ? black : col) : black; return slope ? GLASS : black; }), 0]);
    // Ліхтарі: чотири різні малюнки
    const style = pick(boot > .2 ? ['wide', 'bar', 'round', 'wide'] : ['tall', 'wide', 'bar', 'tall', 'round']), ty = belt - R(.19, .26), X = hw * .89, zr = r + .012, lx = X - .2, back = x => H.crown(r, x) + .022, fore = x => H.crown(f, x) - .006;
    for (const s of [-1, 1]) {
      if (style === 'tall') place(L, k => tailLamp(k, 0, 0, 0, .15, .42, s), s * (X - .11), ty - .02, back(X - .11) + .012, s * .22);
      else if (style === 'round') for (const o of [.14, .34]) place(L, k => tailLamp(k, 0, 0, 0, .17, .17, s, 'round'), s * (X - o), ty, back(X - o) + .012, s * .18);
      else place(L, k => tailLamp(k, 0, 0, 0, .40, .14, s), s * (X - .23), ty, back(X - .23) + .012, s * .20);
      place(L, k => headLamp(k, 0, 0, 0, .36, .13, s), s * (hw * .8 - .19), .60, fore(hw * .8 - .19) - .02, -s * .36);
      for (const z of wz) { rim(s * (hw - .125), wr, z, s, parts); spokes(s * (hw - .125), wr, z, s, 5 + (r * 10 | 0) % 3 * 2, parts); }
      parts.push([new T.SphereGeometry(.105, 12, 8).scale(1, .68, .62).translate(s * (hw + .08), belt + .10, g0 + .52), black], [box(.07, .05, .05, s * (hw - .02), belt + .04, g0 + .5), DARK]);
      parts.push([new T.CylinderGeometry(.045, .045, .12, 10).rotateX(Math.PI / 2).translate(s * (hw - .42), .3, r - .03), 0x8b8d94], ...[mid - .12, mid + .78].slice(0, kind === 'coupe' || kind === 'mini' ? 1 : 2).map(z => [new T.CapsuleGeometry(.013, .15, 3, 8).rotateX(Math.PI / 2).translate(s * (hw * .985 + .008), belt - .17, z), 0x55585f]));
      if (kind === 'wagon' || kind === 'suv') parts.push([box(.035, .035, g2 - g1 - .1, s * (hw * tw - .04), h + .015, (g1 + g2) / 2), 0x55585f]);
    }
    if (style === 'bar') lights.push([box(X * 2 - .3, .035, .05, 0, ty + .02, zr + .02), 0xa01410]);
    lights.push([box(.3, .025, .04, 0, h - .07, g2 + .06), 0x5c0f0d]);
    const py = boot > .2 && Math.random() < .5 ? belt - .32 : .56;
    parts.push([box(.54, .12, .02, 0, py, r + .058), 0xd9dbe0], [box(.045, .12, .024, -.265, py, r + .058), 0x1c49a8], [box(.60, .16, .02, 0, py, r + .048), 0x17181c]);
    if (kind === 'coupe' && Math.random() < .5) parts.push([box(w * .8, .025, .22, 0, belt + .15, r - .16), DARK], [box(.03, .15, .1, -.5, belt + .07, r - .16), DARK], [box(.03, .15, .1, .5, belt + .07, r - .16), DARK]);
    if (boot < .2) parts.push([box(hw * tw * 1.7, .025, .2, 0, h - .03, g2 + .08), black]);
    if (kind !== 'coupe' && Math.random() < .13) parts.push([loft([0, .02, .12, .5, .85, .98, 1].map((t, i) => { const q = [.02, .5, .85, 1, .95, .7, .02][i]; return { z: lerp(g1 + .05, g2, t), pts: [[-.36 * q, h + .05], [-.4 * q, h + .17], [-.3 * q, h + .05 + .28 * q], [0, h + .06 + .3 * q], [.3 * q, h + .05 + .28 * q], [.4 * q, h + .17], [.36 * q, h + .05]] }; }), () => 0x1b1d22), 0]);
    if (col === TAXI) lights.push([box(.42, .13, .16, 0, h + .09, (g1 + g2) / 2), 0xd8b23c]);
    parts.push([box(hw * 1.72, .02, (g3 - g0) * .97, 0, belt + .012, (g0 + g3) / 2), 0x101115]); cabinIn(parts, hw * .42, Math.min(belt - .08, h - .63), lerp(g1, g2, kind === 'coupe' ? .45 : .34), kind === 'coupe' ? 0 : lerp(g1, g2, .84), Math.random() < .4);
    parts.push([new T.TorusGeometry(.05, .012, 6, 14).translate(0, ty - .02, r + .055), 0x8b8d94], [box(.62, .02, .04, 0, py + .095, r + .05), 0x26282e], [box(1.0, .10, .02, 0, .42, f - .035), 0x0a0b0d], ...[0, 1, 2].map(i => [box(.96, .010, .02, 0, .385 + i * .034, f - .046), 0x55585f]), [box(.5, .11, .02, 0, .30, f - .05), 0xd9dbe0]);
    return { hx: hw * .8 - .19, hy: .61, lens, clear, parts, lights, tl: ty, lx, w, l, h, r };
  }
  // Фургон: той самий гладкий низ, що й у легковиків, зверху високий кузов із заокругленим дахом
  function van(col) {
    const w = R(1.94, 2.06), l = R(4.95, 6.6), h = R(1.98, 2.72), r = l / 2, f = -r, hw = w / 2, belt = R(1.12, 1.2), low = .30, wr = .345, parts = [], lights = [], lens = [], clear = [], L = { lights, lens, clear }, glass = Math.random() < .45, clad = Math.random() < .5 ? DARK : col;
    const cowl = f + R(.62, .85), wz = [f + .92, r - 1.02], deck = [[f, .72], [f + .10, .88], [cowl, belt - .05], [cowl + .5, belt], [r, belt]], plan = [[f, hw * .85], [f + .22, hw * .95], [f + .75, hw], [r - .25, hw], [r, hw * .985]];
    const H = hull({ f, r, hw, low, wheels: wz, wr, nz: 26, nose: .25, tail: .05, top: z => curve(deck, z), plan: z => curve(plan, z), prof: [[.95, 0], [.985, .05], [.996, .16], [1, .30], [1, .50], [1.004, .55], [.996, .62], [.988, .86], [.976, .95], [.90, .985], [.66, 1.0], [.36, 1.012], [0, 1.016]] }), n = H.m;
    parts.push([loft(H.rings, (i, j) => { const e = Math.min(j, n - 2 - j); return e === 0 ? DARK : e < 2 || e === 4 ? clad : col; }), 0], [face(H, H.Z[0], -1, .05, (y, x) => y < .50 ? DARK : y < .66 && x < .6 ? DARK : col), 0], [face(H, H.Z[H.Z.length - 1], 1, .02, y => y < .50 ? DARK : col), 0]);
    const g0 = cowl - .04, g1 = g0 + R(.72, .92), cabEnd = g0 + 1.72, tw = R(.90, .93);
    const roofY = z => { const up = z < g1 ? 1 - (1 - (z - g0) / (g1 - g0)) ** 1.35 : 1, rise = ss3((z - g1) / .7); return lerp(belt - .015, h - .10 + .07 * rise - .03 * ss3((z - r + .35) / .35), up); };
    const half = z => { const y = roofY(z), k = Math.min(1, Math.max(0, (y - belt) / (h - .1 - belt))), W = curve(plan, z) * .985, xt = lerp(W * .97, hw * tw, k), yt = y - .10 * k, at = q => [lerp(W, xt, q) + .016 * Math.sin(q * 3.14) * k, lerp(belt - .005, yt, q)];
      return [[W, belt - .06], at(0), at(.07), at(.34), at(.62), at(.82), at(1), [xt - .030 * k - .01, y - .045 * k], [xt - .10, y - .010 * k], [xt * .55, y + .012], [0, y + .018]]; };
    const bow = (z, x) => z + (z < g1 ? .20 * (1 - (z - g0) / (g1 - g0) * .55) : 0) * Math.min(1, Math.abs(x) / hw) ** 2.2, ring = z => { const q = half(z); return { z, pts: [...q.map(p => [-p[0], p[1], bow(z, p[0])]), ...q.slice(0, -1).reverse().map(p => [p[0], p[1], bow(z, p[0])])] }; };
    const zs = [], tag = [], put = (a, b, k, t) => { for (let i = 0; i < k; i++) { zs.push(lerp(a, b, i / k)); tag.push(t); } };
    put(g0, g1, 7, 'front'); put(g1, cabEnd, 3, 'win'); put(cabEnd, cabEnd + .12, 1, 'body'); { const a = cabEnd + .12, b = r - .28, k = Math.max(1, Math.round((b - a) / 1.15)); for (let i = 0; i < k; i++) { const p = lerp(a, b, i / k), q = lerp(a, b, (i + 1) / k); put(p, q - .07, 2, glass ? 'win' : 'body'); put(q - .07, q, 1, 'body'); } put(b, r, 3, 'body'); } zs.push(r);
    const cabin = zs.map(ring), m = cabin[0].pts.length, C = { m, ring };
    parts.push([loft(cabin, (i, j) => { const e = Math.min(j, m - 2 - j), t = tag[i]; if (e === 0) return clad === DARK ? DARK : col; if (t === 'front') return e < 5 ? (i < 2 ? DARK : e < 2 ? DARK : GLASS) : e < 7 ? col : GLASS; return t === 'win' && (e === 2 || e === 3) ? GLASS : t === 'win' && (e === 1 || e === 4) && glass ? DARK : col; }), 0]);
    parts.push([face({ half, crown: z => z }, r, 1, .018, (y, x) => glass && y > belt + .05 && y < belt + (h - belt) * .60 && x > .12 && x < .88 ? GLASS : col), 0]);
    // Двері: шви йдуть по самому кузову, праворуч зсувні з рейкою
    for (const s of [-1, 1]) for (const z of s > 0 ? [cowl + .28, cabEnd + .04, cabEnd + 1.24] : [cowl + .28, cabEnd + .04]) { gap(H, z - .005, z + .005, 1, 8, parts, s); if (z > g1) gap(C, z - .005, z + .005, 1, 6, parts, s); }
    parts.push([box(.025, .035, Math.min(1.7, r - cabEnd - 1.4), hw + .004, belt - .10, cabEnd + 1.25 + Math.min(1.7, r - cabEnd - 1.4) / 2), DARK], [box(.012, h - .72, .012, 0, (h + .55) / 2 - .02, r + .022), 0x050506], [box(w * .97, .15, .15, 0, .40, r + .04), DARK], [box(w * .5, .02, .16, 0, .485, r + .05), 0x26282e], [box(.54, .12, .02, -.40, .74, r + .042), 0xd9dbe0], [box(.045, .12, .024, -.665, .74, r + .042), 0x1c49a8], [box(.60, .16, .02, -.40, .74, r + .032), 0x17181c], [box(.05, .20, .05, .09, 1.04, r + .035), DARK], [box(.36, .03, .04, 0, h - .16, r + .02), 0x5c0f0d]);
    const X = hw * .985, ty = 1.02, fore = x => H.crown(f, x) - .006;
    for (const s of [-1, 1]) {
      for (const y of [.66, 1.25, h - .42]) parts.push([new T.CapsuleGeometry(.018, .07, 3, 8).translate(s * (X - .005), y, r + .006), DARK]);
      place(L, k => tailLamp(k, 0, 0, 0, .13, .54, s), s * (X - .10), ty, H.crown(r, X - .1) + .034, s * .12); place(L, k => headLamp(k, 0, 0, 0, .36, .20, s), s * (hw * .85 - .20), .76, fore(hw * .85 - .2) - .02, -s * .38);
      for (const z of wz) { rim(s * (hw - .12), wr, z, s, parts); spokes(s * (hw - .12), wr, z, s, 6, parts); parts.push([new T.CylinderGeometry(wr * 1.15, wr * 1.15, .34, 18, 1, true).rotateZ(Math.PI / 2).translate(s * (hw - .20), wr, z), DARK], [new T.CircleGeometry(wr * 1.15, 18).rotateY(s * Math.PI / 2).translate(s * (hw - .37), wr, z), DARK]); }
      parts.push([new T.SphereGeometry(.12, 12, 10).scale(.72, 1.35, .55).translate(s * (hw + .12), belt + .30, g0 + .50), DARK], [box(.10, .05, .05, s * (hw + .01), belt + .16, g0 + .5), DARK], [new T.CapsuleGeometry(.014, .16, 3, 8).rotateX(Math.PI / 2).translate(s * (hw + .010), belt - .19, cabEnd - .14), DARK]);
    }
    parts.push([box(hw * 1.5, .03, l * .9, 0, low + .06, 0), DARK], [box(hw * 1.7, .02, g1 + 1.2 - g0, 0, belt - .02, (g0 + g1 + 1.2) / 2), 0x101115], [new T.TorusGeometry(.06, .013, 6, 14).translate(0, .84, f - .035), 0x8b8d94], ...[0, 1, 2].map(i => [box(.98, .012, .02, 0, .52 + i * .045, f - .040), 0x55585f]), [box(.5, .11, .02, 0, .36, f - .05), 0xd9dbe0]);
    if (Math.random() < .3) { for (const x of [-.62, .62]) parts.push([box(.04, .04, 2.6, x, h + .11, .6), 0x8b8d94]); for (let i = 0; i < 4; i++) parts.push([box(1.3, .03, .05, 0, h + .10, -.6 + i * .8), 0x8b8d94]); parts.push([box(.36, .06, 2.9, -.3, h + .16, .6), 0x8b8d94]); }
    cabinIn(parts, hw * .46, 1.24, g1 + .42, 0, Math.random() < .5); if (glass) for (let z = cabEnd + .7; z < r - .6; z += 1) parts.push([box(w * .74, .62, .12, 0, 1.22, z), 0x1b1c21]); else parts.push([box(w * .88, h - .75, .04, 0, h / 2 + .24, cabEnd + .02), 0x16171b]);
    return { hx: hw * .85 - .2, hy: .76, lens, clear, parts, lights, tl: ty, lx: X - .1, w, l, h, r };
  }

  // Тягач: кабіна складена з перерізів за висотою, із заокругленими кутами, похилим склом і обтічником
  function cabOver(parts, L, f, w, h, col) {
    const hw = w / 2 * .97, back = f + 2.22, ring = ([y, df, k]) => { const W = hw * k, F = f + df, rc = .20, pts = []; for (let i = 0; i <= 5; i++) pts.push([-W, y, lerp(back, F + rc, [0, .30, .42, .60, .90, 1][i])]); for (let i = 1; i <= 4; i++) { const a = i / 4 * 1.5708; pts.push([-W + rc * (1 - Math.cos(a)), y, F + rc * (1 - Math.sin(a))]); } for (let i = 1; i < 4; i++) { const x = lerp(-W + rc, 0, i / 4); pts.push([x, y, F - .05 * (1 - (x / (W - rc)) ** 2)]); } const mir = pts.map(p => [-p[0], p[1], p[2]]).reverse(); return { pts: [...pts, [0, y, F - .05], ...mir] }; };
    const lev = [[1.02, .02, .99], [1.10, 0, 1], [1.62, 0, 1], [1.72, .01, 1], [1.78, .02, 1], [2.20, .09, .995], [2.62, .17, .985], [2.70, .19, .98], [2.95, .27, .975], [h - .55, .50, .965], [h - .22, .82, .95], [h - .06, 1.15, .92], [h, 1.55, .80], [h + .01, 1.9, .30]], m = 27;
    parts.push([loft(lev.map(ring), (i, j) => { const e = Math.min(j, m - 1 - j); if (i === 0) return DARK; if (i === 4 || i === 5) return e >= 8 ? GLASS : e >= 2 && e <= 3 ? GLASS : e === 7 || e === 1 ? DARK : col; return (i === 3 || i === 6) && e >= 8 ? DARK : (i === 1 || i === 2) && e >= 10 ? DARK : col; }), 0], [box(hw * 1.9, h - 1.3, .05, 0, h / 2 + .4, back - .02), DARK], [box(hw * 1.9, .05, 2.0, 0, 1.03, f + 1.2), DARK]);
    // Бампер, решітка, козирок, двірники
    parts.push([loft([[.34, .10, .95], [.42, .02, .985], [.72, -.01, 1], [1.0, .01, .995]].map(([y, df, k]) => { const q = ring([y, df, k]); return { pts: q.pts.slice(4, -4).map((p, i, a) => i === 0 || i === a.length - 1 ? [p[0], p[1], f + .64] : p) }; }), i => i === 0 ? DARK : col), 0], [box(1.5, .16, .03, 0, .56, f - .055), DARK], ...[0, 1, 2, 3, 4].map(i => [box(1.42, .022, .03, 0, 1.18 + i * .10, f - .055), 0x55585f]), [box(hw * 1.7, .16, .03, 0, 2.80, f + .10).rotateX(0), 0x101115], ...[-.5, .35].map(x => [box(.6, .015, .015, x, 1.83, f - .035), DARK]));
    for (const s of [-1, 1]) {
      place(L, k => headLamp(k, 0, 0, 0, .40, .20, s), s * (hw - .36), .74, f - .005, -s * .22);
      parts.push([box(.02, 1.55, .012, s * (hw + .001), 1.85, f + .42), 0x050506], [box(.02, 1.55, .012, s * (hw + .001), 1.85, f + 1.50), 0x050506], [new T.CapsuleGeometry(.018, .16, 3, 8).rotateX(Math.PI / 2).translate(s * (hw + .015), 1.55, f + 1.34), DARK]);
      parts.push([new T.CylinderGeometry(.57, .57, .30, 20, 1, true, -Math.PI / 2, Math.PI).rotateZ(Math.PI / 2).translate(s * (hw - .13), .5, f + 1.2), DARK], [box(.34, .56, .46, s * (hw - .17), .70, f + 1.96), DARK], [box(.10, .03, .42, s * (hw + .01), .55, f + 1.96), 0x55585f]);
      parts.push([new T.SphereGeometry(.15, 12, 10).scale(.62, 1.9, .55).translate(s * (hw + .24), 2.22, f + .18), DARK], [box(.30, .035, .04, s * (hw + .1), 2.46, f + .24), DARK], [box(.30, .035, .04, s * (hw + .1), 1.98, f + .24), DARK]);
      parts.push([loft([0, 1].map(i => ({ pts: [[s * hw, 1.05, back + i * .62], [s * hw, 2.4, back + i * .62], [s * hw * .985, h - .15, back + i * .58]] })), () => col), 0]);   // бічний обтічник за кабіною
    }
    cabinIn(parts, .62, 1.92, f + 1.35, 0, false);
  }
  function truck() {
    const w = 2.55, l = R(15.2, 16.8), h = R(3.75, 4), r = l / 2, f = -r, tl = l - 3.0, a0 = r - tl, tz = r - tl / 2, parts = [], lights = [], lens = [], clear = [], L = { lights, lens, clear }, type = pick(['tarp', 'tarp', 'tarp', 'box', 'tank', 'container']), hw = w / 2, D0 = 1.12;
    const col = pick([0x9a9da5, 0x22365c, 0x2f5a45, 0x6a2320, 0x8a7434, 0x3b3e46, 0xa8abb2]), st = pick([0xb6b9c0, 0x9c2b22, 0x29426f, 0xb88a2b]), cab = pick([0x7b2a24, 0x2b3f66, 0xa3a6ad, 0x2e3036, 0x3f5d4d]), ALU = 0x7f828a, RED = 0x8f1f18;
    if (type === 'tank') {
      const R0 = 1.17, y = 2.36, prof = [[0, 0], [R0 * .5, .06], [R0 * .82, .18], [R0 * .96, .34], [R0, .55], [R0, tl - .75], [R0 * .96, tl - .54], [R0 * .82, tl - .38], [R0 * .5, tl - .26], [0, tl - .2]].map(p => new T.Vector2(...p));
      { const g = new T.LatheGeometry(prof, 32).rotateX(Math.PI / 2).translate(0, y, a0 + .1); g.userData.smooth = true; parts.push([g, 0x8f939c]); } for (let i = 0; i < 6; i++) parts.push([new T.TorusGeometry(R0 + .008, .022, 6, 32).translate(0, y, a0 + .75 + i * (tl - 1.5) / 5), 0x5d616a]);
      parts.push([box(.55, .05, tl - 1.6, 0, y + R0 + .05, tz), 0x4a4d55], [box(.40, .30, .03, .62, 1.42, r + .02), 0xc26a1c], [box(.40, .012, .034, .62, 1.42, r + .022), DARK]);
      for (const s of [-1, 1]) { parts.push([box(.03, .03, tl - 1.6, s * .30, y + R0 + .38, tz), ALU], [box(.035, 2.1, .035, -.62 + s * .19, 2.35, r + .02), ALU], [new T.CylinderGeometry(.09, .09, tl * .62, 12).rotateX(Math.PI / 2).translate(s * 1.06, 1.12, tz), 0x5d616a], [box(.18, .5, .6, s * 1.02, 1.55, a0 + 1), 0x55585f]); for (let i = 0; i < 7; i++) parts.push([box(.02, .32, .02, s * .30, y + R0 + .22, a0 + 1 + i * (tl - 2) / 6), ALU]); }
      for (let i = 0; i < 7; i++) parts.push([box(.38, .03, .04, -.62, 1.45 + i * .29, r + .02), ALU]);
    } else {
      // Бік: тент лежить хвилями між стійками, контейнер гофрований, фургон гладкий
      const y1 = R(1.7, 2.2), y2 = y1 + R(.45, .9), Y = [D0 + .10, D0 + .28, y1, y2, h - .32, h - .12], nz = type === 'container' ? 128 : type === 'tarp' ? 84 : 8, bay = tl / 7, ph = R(0, 6);
      const rip = (z, y) => type === 'container' ? .022 * Math.max(-1, Math.min(1, 2.2 * Math.sin(z * 22))) : type === 'tarp' ? (.013 * Math.sin(z * 9.3 + ph) + .008 * Math.sin(z * 17.1 + 1) + .010 * Math.sin(z * 4.1 + y * 1.3)) * (1 - .55 * Math.abs((y - D0) / (h - D0) * 2 - 1)) + .016 * Math.max(0, 1 - Math.abs((z % bay + bay) % bay - bay / 2) / .12) : 0;
      for (const s of [-1, 1]) parts.push([loft(Array.from({ length: nz + 1 }, (_, i) => { const q = i / nz * (tl - .22), z = a0 + .10 + q; return { z, pts: Y.map(y => [s * (hw - .035 + rip(q, y)), y]) }; }), (i, j) => j === 2 && type !== 'container' ? st : col), 0]);
      // Рама: стійки, пороги, дах із заокругленим краєм
      const fr = type === 'container' ? col : ALU; for (const s of [-1, 1]) { for (const z of [a0 + .06, r - .06]) parts.push([box(.12, h - D0 - .04, .12, s * (hw - .06), (h + D0) / 2, z), fr]); parts.push([box(.07, .13, tl, s * (hw - .035), D0 + .035, tz), fr], [box(.07, .13, tl, s * (hw - .035), h - .075, tz), fr]); }
      parts.push([loft([a0, r].map(z => ({ z, pts: [[-hw, h - .06], [-hw + .03, h - .01], [-hw + .1, h + .01], [0, h + .03], [hw - .1, h + .01], [hw - .03, h - .01], [hw, h - .06]] })), () => type === 'tarp' ? 0x7d8089 : col), 0], [box(w - .1, h - D0, .05, 0, (h + D0) / 2, a0 + .03), type === 'tarp' ? 0x7d8089 : col], [box(w, .12, .1, 0, h - .06, r - .05), fr], [box(w, .10, .1, 0, D0 + .03, r - .05), fr], [box(w - .1, .05, tl, 0, D0, tz), DARK]);
      // Задні двері: дві стулки, ущільнювач, чотири штанги із замками, завіси
      const dh = h - D0 - .24, dy = (h + D0) / 2, door = type === 'container' ? col : 0x8b8e97, dw = hw - .15;
      for (const s of [-1, 1]) {
        parts.push([type === 'container' ? loft(Array.from({ length: 9 }, (_, i) => ({ pts: [0, 1].map(q => [s * (.02 + q * dw), D0 + .12 + dh * i / 8 , r - .02 + .02 * (i % 2)]) })), () => door) : box(dw, dh, .04, s * (.015 + dw / 2), dy, r - .035), door], [box(.014, dh, .03, s * (dw + .02), dy, r - .02), DARK]);
        for (const x of [.28, .84]) { parts.push([new T.CylinderGeometry(.018, .018, dh + .06, 8).translate(s * x, dy, r + .015), 0x8b8d94], [box(.30, .03, .02, s * (x + (x < .5 ? .10 : -.10)), 1.75, r + .035), 0x8b8d94]); for (const y of [D0 + .25, dy, h - .38]) parts.push([box(.07, .05, .04, s * x, y, r + .012), 0x55585f]); }
        for (let i = 0; i < 4; i++) parts.push([box(.16, .05, .03, s * (hw - .12), D0 + .35 + i * (dh - .45) / 3, r + .008), 0x55585f]);
        if (type === 'tarp') for (let i = 0; i < 20; i++) parts.push([box(.012, .20, .035, s * (hw - .012), D0 + .12, a0 + .4 + i * (tl - .8) / 19), DARK]);
      }
      parts.push([box(.012, dh, .012, 0, dy, r - .008), 0x050506]);
      if (type !== 'container') { parts.push([box(.9, .34, .012, s2(type) * .56, 2.62, r - .008), st]); }
    }
    // Шасі: балки, опори, бічний захист, бризковики, задній бампер зі світловідбивачами
    parts.push([box(.14, .30, l - 2.6, -.42, .92, tz - .2), DARK], [box(.14, .30, l - 2.6, .42, .92, tz - .2), DARK], [box(w * .96, .15, .10, 0, .52, r - .10), 0x55585f], [box(w * .92, .30, .06, 0, .86, r - .02), 0x101115], [box(.54, .12, .02, 0, .87, r + .025), 0xd9dbe0], [box(.045, .12, .024, -.265, .87, r + .025), 0x1c49a8]);
    for (const x of [-.8, -.27, .27, .8]) parts.push([box(.26, .10, .012, x, .52, r - .044), x * x > .5 ? RED : 0xb6b9c0]);
    parts.push([new T.CylinderGeometry(.13, .13, .012, 18).rotateX(Math.PI / 2).translate(-.78, 1.46, r + .055), 0xd9dbe0], [new T.TorusGeometry(.125, .012, 6, 20).translate(-.78, 1.46, r + .06), DARK], [box(.05, .10, .01, -.815, 1.46, r + .066), DARK], [box(.05, .10, .01, -.745, 1.46, r + .066), DARK]);
    const wz = [r - 1.7, r - 3.02, r - 4.34], ta = f + 4.15;
    for (const s of [-1, 1]) {
      for (const y of [.62, .86]) parts.push([box(.04, .11, wz[2] - a0 - 4.0, s * (hw - .06), y, (wz[2] - .75 + a0 + 3.25) / 2), ALU]); for (let i = 0; i < 4; i++) parts.push([box(.05, .55, .07, s * (hw - .09), .82, lerp(a0 + 3.4, wz[2] - .9, i / 3)), 0x55585f]);
      for (let i = 0; i < 9; i++) parts.push([box(.012, .05, .30, s * (hw + .003), D0 + .035, a0 + .9 + i * (tl - 1.8) / 8), i % 2 ? 0xb88a2b : 0xb6b9c0]);
      parts.push([box(.12, .72, .12, s * .78, .55, a0 + 2.9), 0x55585f], [box(.26, .04, .26, s * .78, .18, a0 + 2.9), 0x55585f], [box(.50, .52, .025, s * .98, .50, r - .98), DARK], [box(.50, .45, .025, s * .98, .50, ta + .72), DARK]);
      parts.push([new T.CylinderGeometry(.30, .30, 1.0, 18).rotateX(Math.PI / 2).translate(s * (hw - .34), .68, f + 2.95), 0x8b8d94], [new T.CylinderGeometry(.58, .58, .34, 16, 1, true, -1.35, 2.7).rotateZ(Math.PI / 2).translate(s * (hw - .20), .50, ta), DARK]);
      for (const z of [...wz, f + 1.2, ta]) { rim(s * (hw - .19), .5, z, s, parts, .15, 20); parts.push([turned([[0, .10], [.13, .10], [.16, .07], [.30, .055]], 16, s, s * (hw - .19), .5, z), 0x7f828a]); }
      tailLamp(L, s * (hw - .30), .86, r + .03, .46, .14, s); if (type !== 'tank') lights.push([box(.10, .04, .02, s * (hw - .12), h - .05, r + .012), 0xb01a10]); for (let i = 0; i < 4; i++) lights.push([box(.012, .04, .09, s * (hw + .004), D0 - .02, a0 + 1.4 + i * (tl - 2.8) / 3), 0xb8600e]);
    }
    cabOver(parts, L, f, w, h, cab);
    return { hx: hw - .4, hy: .74, lens, clear, parts, lights, tl: .86, lx: hw - .30, w, l, h, r };
  }
  const s2 = () => Math.random() < .5 ? -1 : 1;
  const TAXI = 0xa89a72, COL = [0x8d9098, 0x17181c, 0x34373f, 0xb6b9c0, 0x1d2c52, 0x6b1a1c, 0x4a4e57, 0x24362c, 0x6d6457, 0x23425e, 0x7c4a22], paintJob = () => new T.Color(pick(COL)).offsetHSL(R(-.02, .02), R(-.05, .05), R(-.03, .03)).getHex();
  // Щоразу інший парк машин: кожна запис генерує власну модель, коли вперше виїжджає
  const TYPES = [
    ...['sedan', 'sedan', 'sedan', 'sedan', 'wagon', 'wagon', 'wagon', 'wagon', 'hatch', 'hatch', 'hatch', 'hatch', 'suv', 'suv', 'suv', 'suv', 'coupe', 'coupe', 'coupe', 'mini', 'mini'].map(kind => ({ kind, make: () => car(kind, paintJob()) })),
    { kind: 'sedan', make: () => car('sedan', TAXI) }, { kind: 'wagon', make: () => car('wagon', TAXI) },
    ...Array.from({ length: 6 }, () => ({ kind: 'van', make: () => van(pick([0xaeb1b8, 0xaeb1b8, 0x2a3348, 0xa88a2b, 0x5b1f1d, 0x3b3e46])) })), ...Array.from({ length: 7 }, () => ({ kind: 'truck', make: truck })),
  ];
  // Водії: як швидко їдуть, яку дистанцію тримають, як часто міняють смугу, як рівно тримають кермо
  const DRIVERS = {
    calm: { sp: .88, gap: 1.6, acc: 1.1, lane: .25, side: 1.2, weave: .08, vary: .03, tap: .02 },
    normal: { sp: 1, gap: 1.1, acc: 1.6, lane: .6, side: 1.7, weave: .1, vary: .04, tap: .03 },
    hurry: { sp: 1.17, gap: .6, acc: 2.8, lane: 1.6, side: 2.7, weave: .1, vary: .05, tap: .05 },
    racer: { sp: 1.45, gap: .45, acc: 4.2, lane: 2.2, side: 3.4, weave: .07, vary: .06, tap: .02 },
    nervous: { sp: .97, gap: 1.4, acc: 2.2, lane: .8, side: 1.5, weave: .2, vary: .13, tap: .22 },
    sleepy: { sp: .92, gap: 1.2, acc: 1.1, lane: .2, side: 1, weave: .42, vary: .09, tap: 0 },
  };
  const pool = TYPES.map(t => ({ ...t, free: [] }));
  function model(t) {
    if (!t.geo) { const d = t.make(); t.d = d; t.geo = merge(d.parts, false, t.kind === 'truck'); t.fg = merge(d.parts, false, t.kind === 'truck', 1); t.lg = merge(d.lights); t.wg = merge(d.parts, true); t.rg = merge(d.lens); t.cg = merge(d.clear); }
  }
  const warm = () => { const t = pool.find(t => !t.geo); if (t) model(t); };   // поки відкрите меню, готуємо моделі по одній, щоб у дорозі не було ривків
  function build(t) {
    model(t);
    const g = new T.Group(), tilt = new T.Group(), d = t.d, q = (s, w, h, m, y = d.tl) => { const k = new T.Mesh(new T.PlaneGeometry(w, h), m); k.position.set(s * d.lx, y, d.r + .16); tilt.add(k); return k; };
    const body = new T.Mesh(t.geo, paint), wall = new T.Mesh(t.wg, glassM), fine = [new T.Mesh(t.rg, lensR), new T.Mesh(t.cg, lensW)]; tilt.add(body, new T.Mesh(t.lg, lamp), wall, ...fine); g.add(tilt);
    const head = [-1, 1].map(s => { const k = new T.Mesh(new T.PlaneGeometry(2.1, 2.1), headM); k.position.set(s * d.hx, d.hy, -d.r - .3); k.visible = false; tilt.add(k); return k; }); tilt.rotation.order = 'YXZ';
    const sh = new T.Mesh(new T.PlaneGeometry(d.w + 1, d.l + 1.2, 1, 3), shadowM); sh.rotation.x = -Math.PI / 2; sh.position.y = .025; g.add(sh);
    const c = { body, wall, sh, fine, head, g, tilt, t, d, tail: [q(-1, 1.5, 1.1, tailM), q(1, 1.5, 1.1, tailM)], bl: [q(-1, 1.2, .9, blinkM), q(1, 1.2, .9, blinkM)] };
    g.traverse(o => o.frustumCulled = false); scene.add(g); return c;
  }
  const cars = [], clear = (c, to) => cars.every(o => o === c || (o.lane !== to && o.to !== to) || Math.abs(o.s - c.s) > 9 + (o.d.l + c.d.l) / 2 + Math.max(0, o.s < c.s ? o.v - c.v : c.v - o.v) * 2.2);
  const free = (c, to, P) => { const back = c.s - P.s; return clear(c, to) && (Math.abs(P.x - LANE[to]) > 3 || back < -30 || back > Math.max(28, (P.v - c.v) * 4)); };
  function drop(c) { c.g.visible = false; c.t.free.push(c); cars.splice(cars.indexOf(c), 1); }
  function add(s, lane, faster) {
    const u = Math.random(), kind = lane === 2 ? (u < .4 ? 'truck' : u < .56 ? 'van' : 0) : lane === 1 ? (u < .12 ? 'van' : 0) : 0;
    const t = pick(pool.filter(p => kind ? p.kind === kind : p.kind !== 'truck' && p.kind !== 'van')), c = t.free.pop() || build(t), truck = t.kind === 'truck';
    const mood = truck ? pick(['normal', 'normal', 'calm', 'hurry', 'sleepy']) : pick([['hurry', 'normal', 'racer', 'hurry', 'nervous'], ['normal', 'normal', 'hurry', 'nervous', 'calm', 'sleepy'], ['calm', 'calm', 'normal', 'sleepy', 'nervous', 'hurry']][lane]), D = DRIVERS[mood];
    const kmh = truck ? R(80, 86) * (mood === 'hurry' ? 1.07 : mood === 'calm' ? .95 : 1) : (lane === 2 ? R(96, 116) : lane === 1 ? R(116, 142) : R(142, 172)) * D.sp * (t.kind === 'van' ? .93 : t.kind === 'coupe' ? 1.12 : 1);
    for (const o of cars) if (o.lane === lane && Math.abs(o.s - s) < 26 + (o.d.l + c.d.l) / 2) { t.free.push(c); c.g.visible = false; return; }
    Object.assign(c, { s, lane, to: lane, bx: LANE[lane] + R(-.25, .25), off: R(-.25, .25), x: LANE[lane], base: kmh / 3.6 * (faster ? 1.08 : 1), want: 0, v: kmh / 3.6, mood, D, ph: R(0, 60), think: R(2, 11), sig: 0, sigT: 0, tapT: 0, lat: 0, tr: 0, tp: 0, passed: false, sounded: false, near: false, acc: 0 });
    c.x = c.bx; c.want = c.base; c.g.position.set(c.x, 0, -1e4); c.g.visible = true; cars.push(c);   // справжнє місце дасть найближчий update
  }
  function reset(s) { while (cars.length) drop(cars[0]); for (let z = 90; z < 850; z += R(35, 85)) add(s + z, pick([0, 1, 1, 2, 2])); }
  let clock = 0;
  function update(dt, P) {                                               // P: {s, x, v}
    clock += dt;
    for (const c of [...cars]) {
      const D = c.D, truck = c.t.kind === 'truck', tm = clock + c.ph; let gap = 1e9, lv = 0;
      for (const o of cars) if (o !== c && o.s > c.s && Math.abs(o.x - c.x) < 1.9) { const g = o.s - c.s - (o.d.l + c.d.l) / 2; if (g < gap) { gap = g; lv = o.v; } }
      if (P.s > c.s && Math.abs(P.x - c.x) < 1.6) { const g = P.s - c.s - c.d.l / 2 - 1; if (g < gap) { gap = g; lv = P.v; } }
      // Ніхто не тримає швидкість ідеально: вона повільно плаває, нервові ще й торкаються гальм
      c.want = c.base * (1 + D.vary * (Math.sin(tm * .31) + .6 * Math.sin(tm * .83 + 2)));
      c.tapT -= dt; if (c.tapT < -1.5 && Math.random() < D.tap * dt) c.tapT = R(.35, .9);
      const des = 4 + c.v * D.gap + Math.max(0, c.v * (c.v - lv) / (2 * Math.sqrt(D.acc * 4)));
      let a = D.acc * (truck ? .45 : 1) * (1 - Math.pow(c.v / c.want, 4) - (gap < 400 ? (des / Math.max(gap, 1)) ** 2 : 0)); if (c.tapT > 0) a = Math.min(a, -2.6);
      a = Math.max(-9, a); c.acc += (a - c.acc) * Math.min(1, dt * 8); c.v = Math.max(0, c.v + a * dt); c.s += c.v * dt; c.think -= dt * D.lane;
      let lat = 0;
      if (c.sig) {
        const waiting = c.sigT > 0; c.sigT -= dt;
        if (waiting && c.sigT <= 0 && !free(c, c.to, P)) { c.to = c.lane; c.sig = 0; c.think = R(1, 4); }   // хтось уже там: передумав
        if (c.sig && c.sigT <= 0) { c.lane = c.to; const dx = LANE[c.to] + c.off - c.bx; lat = Math.sign(dx) * Math.min(D.side * (truck ? .6 : 1), Math.abs(dx) * 2.2 + .12); if (Math.abs(dx) < .06) { c.sig = 0; c.think = R(3, 9); } }
      } else if (c.think < 0) {
        c.think = R(.8, 2.5); const slow = gap < 25 + c.v * 1.5 && lv < c.want - 2; let to = -1;
        if (slow && c.lane > (truck ? 1 : 0)) to = c.lane - 1; else if (!slow && c.lane < 2 && Math.random() < .4) to = c.lane + 1;
        if (to >= 0) { if (free(c, to, P)) { c.to = to; c.sig = Math.sign(to - c.lane); c.sigT = D.lane > 1.5 ? .6 : 1.3; } }
      }
      const old = c.lat; c.lat += (lat - c.lat) * Math.min(1, dt * 3.5); c.bx += c.lat * dt;
      const w = D.weave * (truck ? .7 : 1); c.x = c.bx + w * (Math.sin(tm * .7) + .5 * Math.sin(tm * 1.63 + 1)) * .67;
      const dz = c.s - P.s; if (dz < -190 || dz > 1000) { drop(c); continue; }
      c.g.position.set(c.x, 0, -dz); c.g.visible = dz > -c.d.l / 2 - 4; { const far = dz > 120; c.body.geometry = far ? c.t.fg : c.t.geo; for (const o of c.fine) o.visible = !far; }   // далекі машини простіші, а ті, що позаду, не малюємо
      // Кузов кивається на гальмах, хилиться в перестроюванні й дрібно підстрибує
      const soft = truck ? .5 : 1, jig = Math.min(1, c.v / 40) * .007; c.tp += (-c.acc * .006 * soft - c.tp) * Math.min(1, dt * 7); c.tr += ((c.lat - old) / Math.max(dt, .001) * .014 - c.tr) * Math.min(1, dt * 6);
      c.tilt.rotation.set(c.tp + Math.sin(tm * 17) * jig * .25, -(c.lat + w * Math.cos(tm * .7) * .47) / Math.max(12, c.v), c.tr + Math.sin(tm * 11 + 2) * jig * .5); c.tilt.position.y = Math.sin(tm * 14) * jig + jig;
      const br = c.acc < -1.1; for (const t of c.tail) t.material = br ? brakeM : tailM;
      const on = c.sig !== 0 && clock % .7 < .38; c.bl[0].visible = on && c.sig < 0; c.bl[1].visible = on && c.sig > 0;
    }
    const want = P.s < 300 ? 15 : 23;
    if (cars.length < want && Math.random() < dt * 5) {
      if (P.v > 34 || Math.random() < .3) add(P.s + R(780, 960), pick([0, 1, 1, 2, 2, 2]));
      else add(P.s - R(120, 180), pick([0, 0, 1]), true);
    }
  }
  // Для дзеркал: машини позаду ставимо перед камерою дзеркала, фарами до неї
  function rear(P, draw) {
    const keep = cars.map(c => [c, c.g.position.z, c.bl.map(b => b.visible)]);
    for (const c of cars) { const dz = c.s - P.s; c.g.visible = dz < -3; c.g.position.z = dz; c.g.scale.z = -1; for (const o of [...c.tail, ...c.bl]) o.visible = false; for (const o of c.head) o.visible = true; }
    draw(); for (const [c, z, b] of keep) { c.g.visible = true; c.g.position.z = z; c.g.scale.z = 1; c.tail.forEach(o => o.visible = true); c.bl.forEach((o, i) => o.visible = b[i]); for (const o of c.head) o.visible = false; }
  }
  return { warm, rear, speed, cars, update, reset, LANE, pool, build };
})();
