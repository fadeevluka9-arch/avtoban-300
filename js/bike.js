let Bike_t = 0;
// Мотоцикл і руки. Кожна деталь будується кодом: перерізи вздовж кривих, оболонки з контурів, поверхня з формули об'єму.
// Координати взято зі скріншота: P(x, y, d) переводить точку кадру 923×532 на глибині d (м) у 3D.
const Bike = (() => {
  const T = THREE, scene = new T.Scene(), rig = new T.Group(), bars = new T.Group(), F = 354, V = (x, y, z) => new T.Vector3(x, y, z);
  const P = (x, y, d) => V((x - 461.5) / F * d, -(y - 266) / F * d, -d), lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const R = (a, b) => a + Math.random() * (b - a), Y = V(0, 1, 0), UPF = V(0, .82, .57).normalize();
  scene.add(rig); rig.add(bars);
  scene.add(new T.HemisphereLight(0xb9bfd2, 0x121318, .72));
  const key = new T.DirectionalLight(0xdbe0f0, 1.0); key.position.set(-.55, 1.5, -.95); scene.add(key, key.target); key.target.position.set(0, -.15, -.55);
  // М'які власні тіні: руки, дроти й дзеркала затінюють мотоцикл
  key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 5; key.shadow.normalBias = .004; key.shadow.bias = -.0006; Object.assign(key.shadow.camera, { left: -.85, right: .85, top: .75, bottom: -.75, near: .3, far: 3 });
  const fill = new T.DirectionalLight(0xaab1c6, .30); fill.position.set(.9, .7, 1); scene.add(fill);

  // PBR-матеріали: карти кольору, рельєфу й шорсткості з pbr.js
  const mat = (tx, c, r, m = 0, n = 1, o = {}) => new T.MeshStandardMaterial({ ...(tx ? PBR.get(tx) : {}), color: c, roughness: r, metalness: m, envMapIntensity: .7, side: T.DoubleSide, normalScale: new T.Vector2(n, n), ...o });
  const M = {
    black: mat('plastic', 0x15161b, .72, 0, .8), carbon: mat('carbon', 0x2b2d35, .5, .35, .7, { envMapIntensity: 1 }), gloss: mat('lacquer', 0x15161b, .4, .2, .5), satin: mat('satin', 0x1d1e25, .62, .45, .8), alu: mat('brushed', 0x747884, .62, .82, .8), dark: mat(null, 0x050506, .9), steel: mat('steel', 0xa4a7b0, .5, .92, .6), rubber: mat('rubber', 0x101013, 1, 0, 1),
    tank: mat('lacquer', 0xffffff, .62, .3, .5, { vertexColors: true, envMapIntensity: .8 }), glove: mat('leather', 0xffffff, .78, 0, 1.3, { vertexColors: true }), sleeve: mat('leather', 0xffffff, .82, 0, .7, { vertexColors: true, envMapIntensity: .9 }),
    wing: mat('plastic', 0x121318, .62, 0, .35, { envMapIntensity: .7 }), clamp: mat('satin', 0x4a4c54, .62, .55, .7, { envMapIntensity: 1 }),
    lever: mat('satin', 0x24252b, .6, .7, .6), pod: mat('satin', 0x53555d, .85, .1, .7, { envMapIntensity: .4 }),
    deep: mat('plastic', 0x0c0d11, .9, 0, .8, { envMapIntensity: .25 }),
    gold: mat('satin', 0x6e5426, .6, .7), red: mat('plastic', 0x3a0f0d, .7, 0, .5), grey: mat('plastic', 0x3a3c43, .8, 0, .6), amber: mat(null, 0x33200f, .5, 0, 1, {}), glass: mat(null, 0x59606e, .12, .85),
  };
  // Що і як відбиває світ навколо
  for (const [n, o] of Object.entries({ tank: { coat: 1, rough: .16, bump: .05, f0: .20 }, wing: { coat: 1, rough: .30, bump: .12, f0: .10 }, black: { coat: .8, rough: .35, bump: .25, f0: .07 }, gloss: { coat: 1, rough: .5, f0: .06 }, satin: { coat: .7, rough: .6, bump: .4, f0: .06 }, clamp: { coat: 1, rough: .22, bump: .1, f0: .26 }, alu: { coat: 1, rough: .4, bump: .3, f0: .45 }, steel: { coat: 1, rough: .3, bump: .15, f0: .6 }, lever: { coat: .9, rough: .5, f0: .08 }, pod: { coat: .7, rough: .45, bump: .3, f0: .06 }, gold: { coat: 1, rough: .5, f0: .4 }, deep: { coat: .35, rough: .55, bump: .3 }, red: { coat: .6, rough: .5 } })) Reflect3.on(M[n], { ...o, group: n });
  // Життя поверхні: краплі дощу, дорожній наліт, потерті до світлого ребра. UV деталей у метрах, тож розмір справжній.
  const WT = { value: 0 }, wets = [];
  function lived(m, n, { wet = 1, edge = .5, dust = .5, lift = [.34, .35, .38], uvk = 1, skin = '' }) {
    const f = m.onBeforeCompile, u = { lv: { value: new T.Vector4(wet, edge, dust, 0) }, lvC: { value: new T.Vector3(...lift) }, lvT: WT, cloud: PBR.cloud }; wets.push([u.lv.value, wet]); m.customProgramCacheKey = () => 'lived' + n;
    m.onBeforeCompile = s => { f(s); Object.assign(s.uniforms, u);
      s.vertexShader = 'varying vec2 vBu;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vBu=uv*' + uvk.toFixed(5) + ';');
      s.fragmentShader = `varying vec2 vBu; uniform vec4 lv; uniform vec3 lvC; uniform float lvT; float bdK=0.,hgt=0.,aoS=1.; vec2 bdO=vec2(0.);
        float stitch(float d, float l){ return smoothstep(.0011,.0004,abs(d))*smoothstep(.12,.28,abs(fract(l/.0042)-.5)); } float groove(float d, float w){ return smoothstep(w,0.,abs(d)); }
        float lh(vec2 p){ return fract(sin(dot(p,vec2(41.37,289.1)))*45758.54); }
        uniform sampler2D cloud; float ln(vec2 p){ return texture2D(cloud,p/64.).r; }
        // Крапля: місце, розмір і час життя свої в кожній клітинці
        void drops(vec2 p, float n, float dens){ vec2 g=p*n, c=floor(g); float t=lvT*.11+lh(c+3.)*13., i=floor(t), f=t-i; if(lh(c+i*.37)>dens) return; vec2 o=fract(g)-.5-(vec2(lh(c+i+7.),lh(c+i+11.))-.5)*.44; float R=(.12+.20*pow(lh(c+i+17.),1.6))*smoothstep(0.,.04,f)*smoothstep(1.,.86,f); o*=1.+.18*vec2(sin(lh(c)*40.),cos(lh(c)*40.)); float l=length(o)/max(R,.001); if(l<1.){ bdO=o/R; bdK=smoothstep(1.,.80,l); } }
        ` + s.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 pX=dFdx(-vViewPosition), pY=dFdy(-vViewPosition); vec2 uX=dFdx(vBu), uY=dFdy(vBu); float px=length(pX)+length(pY), cv=length(fwidth(geometryNormal))/(px+1e-5), sc=texture2D(cloud,vBu*1.5).g, film=texture2D(cloud,vBu*.22).g;
          float up=dot(geometryNormal,normalize((viewMatrix*vec4(0.,1.,.25,0.)).xyz)), eg=smoothstep(55.,260.,cv)*smoothstep(.30,.72,sc)*lv.y;
          diffuseColor.rgb=mix(diffuseColor.rgb,lvC,eg*.75); roughnessFactor=mix(roughnessFactor,.45,eg);
          float du=smoothstep(.42,.80,film)*lv.z; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.155,.15,.145),du*.16); roughnessFactor=min(1.,roughnessFactor+du*.22);
          // дрібні подряпини в різні боки
          if(lv.y>.45&&px<.004) for(int k=0;k<2;k++){ float a=k==0?.6:2.2; vec2 q=mat2(cos(a),sin(a),-sin(a),cos(a))*vBu; float w=ln(vec2(q.x*26.,q.y*1900.)+float(k)*31.); if(w>.955) diffuseColor.rgb+=lvC*smoothstep(.955,.99,w)*smoothstep(.55,.8,ln(q*33.+9.))*.28*lv.y; }
          ${skin} ${skin ? `{ vec3 R1=cross(pY,normal), R2=cross(normal,pX); float D=dot(pX,R1); normal=normalize(abs(D)*normal-sign(D)*(dFdx(hgt)*R1+dFdy(hgt)*R2)); diffuseColor.rgb*=aoS; }` : ''}
          float d=lv.x*smoothstep(-.15,.45,up); if(d>.01&&px<.006){ drops(vBu,290.,d*.34); drops(vBu+3.3,125.,d*.36); drops(vBu+7.1,70.,d*.20); }
          if(bdK>0.){ float det=uX.x*uY.y-uX.y*uY.x; vec3 S=normalize((pX*uY.y-pY*uX.y)*sign(det)), B=normalize((pY*uX.x-pX*uY.x)*sign(det)); vec3 nn=normalize(geometryNormal+(S*bdO.x+B*bdO.y)*dot(bdO,bdO)*1.5*bdK); normal=mix(normal,nn,bdK); geometryNormal=normal; roughnessFactor=mix(roughnessFactor,.07,bdK); diffuseColor.rgb*=1.-.22*bdK*smoothstep(.2,.95,length(bdO)); }
        }`).replace('#include <output_fragment>', `if(bdK>0.){ vec3 U=normalize((viewMatrix*vec4(-.25,1.,-.35,0.)).xyz); float s=dot(normal,U); outgoingLight+=bdK*(vec3(.50,.52,.56)*pow(max(s,0.),22.)*1.1+vec3(.30,.315,.35)*smoothstep(.55,-.15,s)*smoothstep(1.05,.6,length(bdO))*.55); }
        #include <output_fragment>`);
    };
  }
  for (const [n, o] of Object.entries({ tank: { wet: 1, edge: .10, dust: .35 }, wing: { wet: .5, edge: .35, dust: .55 }, black: { wet: .4, edge: .5, dust: .8 }, satin: { wet: .7, edge: .7, dust: .6 }, clamp: { wet: .8, edge: .9, dust: .5, lift: [.58, .59, .62] }, alu: { wet: .5, edge: .8, dust: .4, lift: [.7, .7, .74] }, lever: { wet: .6, edge: .9, dust: .3, lift: [.5, .51, .55] }, pod: { wet: .6, edge: .5, dust: .8, lift: [.6, .6, .63] }, steel: { wet: .3, edge: .6, dust: .3 } })) lived(M[n], n, o);
  const mesh = (g, m, p = bars) => { const o = new T.Mesh(g, m); p.add(o); return o; };

  // ================= Будівники форм =================
  function grid(nu, nv, f, m, parent, col, uvk = [1, 1]) {                // f(u, v) -> Vector3; col(u, v) -> [r,g,b]
    const pos = [], uv = [], idx = [], c = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv, p = f(u, v); pos.push(p.x, p.y, p.z); uv.push(u * uvk[0], v * uvk[1]); if (col) c.push(...col(u, v)); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); if (col) g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); g.setIndex(idx); g.computeVertexNormals();
    return mesh(g, m, parent);
  }
  // Труба змінного перерізу вздовж кривої: rad(t) -> [ширина, висота], up задає «верх» перерізу
  function sweep(pts, rad, m, parent, nt = 40, nr = 14, up = Y) {
    const c = pts.isCurve ? pts : new T.CatmullRomCurve3(pts), cap = 5, A = V(0, 0, 0), B = V(0, 0, 0);
    return grid(nr, nt + cap * 2, (u, v) => {
      const k = v * (nt + cap * 2), e = k < cap ? 1 - k / cap : k > nt + cap ? (k - nt - cap) / cap : 0, t = clamp((k - cap) / nt, 0, 1), p = c.getPointAt(t), d = c.getTangentAt(t), r = rad(t);
      A.crossVectors(d, up).normalize(); B.crossVectors(A, d).normalize(); const q = u * 6.28318, s = Math.sqrt(Math.max(0, 1 - e * e)), out = Math.min(r[0], r[1]) * .7 * e * (k < cap ? -1 : 1);
      return p.addScaledVector(A, Math.cos(q) * r[0] * s).addScaledVector(B, Math.sin(q) * r[1] * s).addScaledVector(d, out);
    }, m, parent);
  }
  const hose = (pts, r, m, parent) => sweep(pts, () => [r, r], m, parent, 46, 9);
  // Коробка зі скругленими ребрами
  function rbox(w, h, d, r, m, parent, x = 0, y = 0, z = 0) {
    const N8 = Math.max(w, h, d) > .021 ? 4 : 2, g = new T.BoxGeometry(2, 2, 2, N8 * 2, N8 * 2, N8 * 2), a = g.attributes.position, map = (v, s) => { const i = Math.round(v * N8), k = Math.abs(i), H = s / 2; return Math.sign(i) * (N8 > 2 ? [0, H - r, H - r * .62, H - r * .2, H] : [0, H - r * .45, H])[k]; }, i = V(0, 0, 0), p = V(0, 0, 0);
    for (let n = 0; n < a.count; n++) { p.set(map(a.getX(n), w), map(a.getY(n), h), map(a.getZ(n), d)); i.set(clamp(p.x, r - w / 2, w / 2 - r), clamp(p.y, r - h / 2, h / 2 - r), clamp(p.z, r - d / 2, d / 2 - r)); p.sub(i); if (p.lengthSq() > 0) p.normalize().multiplyScalar(r); p.add(i); a.setXYZ(n, p.x, p.y, p.z); }
    // нормалі зшиваємо по позиції, щоб ребра були гладкими
    g.computeVertexNormals(); const N = g.attributes.normal, seen = {}; for (let n = 0; n < a.count; n++) { const k = [a.getX(n), a.getY(n), a.getZ(n)].map(v => Math.round(v * 1e5)).join(); (seen[k] = seen[k] || []).push(n); }
    for (const l of Object.values(seen)) if (l.length > 1) { p.set(0, 0, 0); for (const n of l) p.add(i.fromBufferAttribute(N, n)); p.normalize(); for (const n of l) N.setXYZ(n, p.x, p.y, p.z); }
    const o = mesh(g, m, parent); o.position.set(x, y, z); return o;
  }
  const lathe = (prof, m, parent, n = 28) => mesh(new T.LatheGeometry(prof.map(p => new T.Vector2(p[0], p[1])), n), m, parent);
  const aim = (o, p, n = UPF) => { o.position.copy(p); o.quaternion.setFromUnitVectors(Y, n); return o; };
  // Гвинт: шайба, головка з фаскою, шестигранне гніздо
  function bolt(p, r, parent = bars, n = UPF, m = M.steel) {
    aim(lathe([[0, 0], [r * 1.5, 0], [r * 1.5, r * .25], [r, r * .3], [r, r * .95], [r * .85, r * 1.15], [r * .56, r * 1.15], [r * .56, r * .5], [0, r * .5]], m, parent, 18), p, n); aim(mesh(new T.CylinderGeometry(r * .55, r * .55, .0004, 6), M.dark, parent), p.clone().addScaledVector(n, r * .62), n);
  }
  // Оболонка з контуру: випукла, з загнутим краєм; depth(x, y) у метрах, bulge робить її об'ємною
  function shell(poly, depth, bulge, m, parent, rollBack = .03, center) {
    const c = new T.CatmullRomCurve3([...poly.map(p => V(p[0], p[1], 0))], true, 'catmullrom', .12), n = 96, ring = c.getPoints(n), cx = center ? center[0] : poly.reduce((a, p) => a + p[0], 0) / poly.length, cy = center ? center[1] : poly.reduce((a, p) => a + p[1], 0) / poly.length;
    return grid(n, 14, (u, v) => { const q = ring[Math.round(u * n) % n], k = v < .72 ? v / .72 : 1, b = v < .72 ? 0 : (v - .72) / .28, s = k * (1 - .012 * b * b), x = lerp(cx, q.x, s), y = lerp(cy, q.y, s), crease = .0035 * Math.exp(-(((k - .74) / .05) ** 2)); return P(x, y, depth(x, y) - bulge * Math.sqrt(Math.max(0, 1 - k ** 3.2)) - crease + rollBack * b * b); }, m, parent);
  }
  // Плоска фрезерована деталь: контур з отворами й фаскою
  function plate(pts, d, thick, m, parent, holes = [], bevel = 2.5) {
    const s = new T.Shape(pts.map(p => new T.Vector2(p[0], -p[1]))); holes.forEach(h => s.holes.push(new T.Path(h.map(p => new T.Vector2(p[0], -p[1])))));
    const g = new T.ExtrudeGeometry(s, { depth: thick, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 8 }), a = g.attributes.position;
    for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = -a.getY(i), v = P(x, y, d(x, y) - a.getZ(i) / F * .7); a.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); return mesh(g, m, parent);
  }
  // Згладжений замкнений контур для plate
  const smooth = (pts, k = 5, t = .35) => new T.CatmullRomCurve3(pts.map(p => V(p[0], p[1], 0)), true, 'catmullrom', t).getPoints(pts.length * k).slice(0, -1).map(p => [p.x, p.y]);
  const slot = (x, y, w, h) => { const o = []; for (let i = 0; i <= 8; i++) { const a = Math.PI + i / 8 * Math.PI; o.push([x + Math.cos(a) * w, y + Math.sin(a) * w]); } for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI; o.push([x + Math.cos(a) * w, y + h + Math.sin(a) * w]); } return o; };

  // ================= Обтічник, дзеркала, скло =================
  for (const s of [-1, 1]) {
    const fx = x => s < 0 ? x : 978 - x, f = a => a.map(p => [fx(p[0]), p[1]]);
    // Суцільне крило, як на фото: гранчастий корпус дзеркала переходить у ніжку й спускається до приладів
    shell(f([[234, 225], [247, 191], [284, 180], [322, 168], [337, 176], [366, 209], [398, 242], [432, 276], [433, 298], [415, 310], [364, 310], [359, 290], [345, 273], [320, 269], [286, 275], [250, 284], [241, 254]]), (x, y) => .82 - (y - 170) * .0005, .03, M.wing, rig, .05, [fx(338), 232]);
    // Суцільні чорні крила, обведені по фото окремо для кожного боку: праве трохи нижче
    shell(s < 0 ? [[234, 225], [247, 191], [284, 180], [322, 168], [337, 176], [366, 209], [398, 242], [432, 276], [433, 298], [415, 310], [364, 310], [359, 290], [345, 273], [320, 269], [286, 275], [250, 284], [241, 254]]
      : [[597, 303], [608, 286], [630, 285], [655, 290], [715, 305], [743, 242], [731, 215], [715, 205], [672, 196], [655, 188], [640, 194], [608, 213], [570, 250], [541, 262], [530, 280], [530, 300], [545, 312], [588, 318]], (x, y) => .82 - (y - 170) * .0005, .022, M.wing, rig, .05, s < 0 ? [338, 232] : [640, 245]);
    // Внутрішній бік обтічника з ребрами жорсткості
    const outer = y => y < 345 ? lerp(344, 306, (y - 300) / 45) : 306 - (y - 345) * .235;
    grid(18, 40, (u, v) => { const y = lerp(300, 1100, v), x = lerp(fx(424), fx(outer(y)), u); return P(x, y, .86 - v * .66 - Math.sin(u * 3.14) * .03 + .006 * Math.cos(v * 40) * ss(.1, .3, u) * ss(1, .8, u)); }, M.deep, rig);
    sweep([P(fx(326), 332, .82), P(fx(302), 400, .75), P(fx(280), 500, .66), P(fx(248), 640, .55), P(fx(140), 1100, .19)], t => [.010, .010], M.deep, rig, 30, 12);                                                        // балка рами
  }
  grid(26, 10, (u, v) => P(lerp(396, 560, u), lerp(296, 425, v), .86 - v * .12 - .02 * Math.sin(u * 3.14)), M.black, rig);
  shell([[424, 380], [440, 384], [480, 392], [520, 384], [540, 374], [562, 424], [530, 437], [480, 434], [430, 440], [398, 430]], () => .60, .012, M.black, rig, .03);                                   // кожух перед баком
  const arc = t => { const a = Math.PI * (1.03 - t * 1.06); return [478 + Math.cos(a) * 121, 236 - Math.sin(a) * 125]; };
  // Вітрове скло. Шейдер бере готовий кадр дороги, викривлює його біля країв, додає відблиск неба, відбиток приладів, пил і подряпини.
  const screen = (u, v) => { const [ax, ay] = arc(u), bx = lerp(366, 590, u), x = lerp(ax, bx, v ** 1.15), y = lerp(ay, 268, v), c = Math.cos((u - .5) * 3.14); return P(x, y, .93 + .13 * v - .055 * c * (1 - .3 * v) - .012 * Math.exp(-(((v - .5) / .2) ** 2)) * c); };
  // Розмиття як у камери: для кожного пікселя з глибини рахуємо, де ця точка була, поки затвор відкритий. Близьке змазується, далеке різке.
  // В альфа-каналі кадру лежить швидкість об'єкта відносно мотоцикла (дорога й ліс 1, машини менше).
  const GRADE = `uniform sampler2D t,dp,vol; uniform vec2 vpx; uniform vec2 c; uniform vec2 lens; uniform vec3 fw,spin; uniform float go,n,dim;
      float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233))+n)*43758.5453);}
      float zAt(vec2 u){ return 540./(1800.-texture2D(dp,u).x*1799.7); }
      vec2 way(vec2 u,float z,float k){ vec3 p=vec3((u*2.-1.)*lens,-1.)*z, q=p+fw*go*k+cross(spin,p); return q.xy/max(-q.z,.05)/lens*.5+.5-u; }
      vec3 graded(vec2 u){ float j=fract(52.9829189*fract(dot(gl_FragCoord.xy+n*5.588,vec2(.06711056,.00583715)))); vec4 o=texture2D(t,u); float z=zAt(u); vec2 m=way(u,z,o.a);
        vec2 dir=u-c; float near=z, nk=o.a;
        for(int i=0;i<8;i++){ float f=(float(i)-3.5+(j-.5)*.12)*.026*min(1.,go); vec2 q=clamp(u+dir*f,.001,.999); float y=zAt(q); if(y<near*.8){ near=y; nk=texture2D(t,q).a; } }
        vec2 w=way(u,near,nk); if(dot(w,w)>dot(m,m)) m=w; float L=length(m); m*=min(1.,.085/max(L,1e-5)); L=min(L,.085);
        vec3 k=o.rgb*.35; float W=.35;
        if(L>.0008) for(int i=0;i<TAPS;i++){ float f=(float(i)+j)/float(TAPS)-.35; vec2 q=clamp(u+m*f,.001,.999); vec4 s=texture2D(t,q); float y=zAt(q);
          float g=max(smoothstep(z*.96,z*1.04,y), smoothstep(abs(f)*L*.7,abs(f)*L*1.1+.0004,length(way(q,y,s.a)))); g=g*.98+.02; k+=s.rgb*g; W+=g; }
        k/=W;
        float l=dot(k,vec3(.3,.59,.11)); k=mix(vec3(l),k,.84); k=pow(k,vec3(1.6))*vec3(1.55,1.57,1.58); k=mix(k,1.-exp(-k*1.9),smoothstep(.6,1.1,k));                    // контраст як у відео: світле небо, майже чорний ліс
        vec2 v=u-.5; k*=1.-dot(v,v)*.95; vec3 b=vec3(0.); for(int i=0;i<4;i++){ float q=(float(i)+j)*1.5708; vec3 e=texture2D(vol,u+vec2(cos(q),sin(q))*vpx*1.1).rgb; b+=e*e; } k+=b*.25*(1.-k*.7);   // об'ємне світло
         k+=(h(gl_FragCoord.yx+7.)-.5)*.014; return k*(1.-dim); }`;
  let glass; const res = { value: new T.Vector2(1, 1) };
  function setPost(u) {
    glass.renderOrder = 6; glass.material = new T.ShaderMaterial({ side: T.DoubleSide, depthWrite: false, defines: { TAPS: 5 }, uniforms: { ...u, ...Reflect3.U, res }, vertexShader: 'varying vec3 N,p; varying vec2 q; void main(){q=uv; N=normalMatrix*normal; vec4 m=modelViewMatrix*vec4(position,1.); p=m.xyz; gl_Position=projectionMatrix*m;}',
      fragmentShader: `varying vec3 N,p; varying vec2 q; uniform vec2 res; ${Reflect3.GLSL} ${GRADE}
      float hs(vec2 x){return fract(sin(dot(x,vec2(41.3,289.1)))*45758.54);}
      void main(){ vec3 m=normalize(N), v=normalize(-p); if(dot(m,v)<0.) m=-m; float e=1.-dot(m,v); float rim=pow(1.-min(1.,min(q.y,min(q.x,1.-q.x)*2.2)/.16),2.)*step(q.y,.9);
        vec2 uv=gl_FragCoord.xy/res; vec3 k=graded(clamp(uv-m.xy*(.004+.012*rim),.002,.998));
        k=mix(k,vec3(dot(k,vec3(.33))),.10)*vec3(.82,.84,.875);                                                              // ледь помітний дим, як на фото
        k+=around(rfEye+rfCam*p,rfCam*reflect(-v,m),.12)*(.035+.5*pow(e,4.))*(1.-dim);   // справжнє відбиття хмар і лісу в склі
        vec2 g=vec2(q.x*242.+q.y*26.,q.y*125.); float a1=abs(g.x-84.-(66.-g.y)*.62), a2=abs(g.x-92.-(66.-g.y)*.62);           // подвійний відблиск ліворуч угорі
        k+=(smoothstep(3.4,.4,a1)*.085+smoothstep(2.6,.3,a2)*.05)*smoothstep(48.,56.,g.y)*smoothstep(76.,66.,g.y)*(1.-dim);
        vec2 w=q*vec2(190.,140.); k+=step(.9975,hs(floor(w)))*smoothstep(.5,.1,length(fract(w)-.5))*.05;
        gl_FragColor=vec4(k,1.); }` });
  }
  glass = grid(56, 28, screen, M.black, rig);
  const edgeM = new T.MeshStandardMaterial({ color: 0x4a4e58, roughness: .08, metalness: .1, envMapIntensity: .5, transparent: true, opacity: .22, depthWrite: false });
  sweep(Array.from({ length: 33 }, (_, i) => screen(.2 + i / 32 * .6, 0)), t => [.0013 * Math.sin(.15 + t * 2.84), .0024 * Math.sin(.15 + t * 2.84)], edgeM, rig, 90, 9);
  sweep(Array.from({ length: 17 }, (_, i) => screen(i / 16, .99)), () => [.004, .007], M.rubber, rig, 50, 9);

  // ================= Приладова панель =================
  const dc = document.createElement('canvas'); dc.width = 128; dc.height = 56; const dg = dc.getContext('2d'); dg.scale(128 / 512, 56 / 224);   // малий екран: цифри м'які, як на відео
  const dashTex = new T.CanvasTexture(dc); dashTex.anisotropy = 4;
  plate(smooth([[428, 280], [434, 273], [452, 271], [500, 271], [518, 273], [524, 280], [522, 306], [515, 312], [476, 313], [437, 312], [430, 306]], 5, .5), () => .748, 9, M.satin, rig, [[[434, 275], [518, 275], [518, 309], [434, 309]]], 3);
  plate([[431, 273], [521, 273], [521, 311], [431, 311]], () => .765, 4, M.black, rig);
  sweep([P(426, 279, .725), P(438, 270, .715), P(476, 268, .71), P(514, 270, .715), P(526, 279, .725)], () => [.003, .006], M.black, rig, 40, 10);                                                                // козирок
  const dash = mesh(new T.PlaneGeometry(82 / F * .7, 35.9 / F * .7), new T.MeshBasicMaterial({ map: dashTex }), rig); dash.position.copy(P(476, 291.5, .7));
  function drawDash(s) {
    const g = dg, w = 512, h = 224; g.fillStyle = '#07080b'; g.fillRect(0, 0, w, h);
    const n = 24, k = s.rpm / 14500 * n;
    for (let i = 0; i < n; i++) { g.fillStyle = i < k ? (i > 20 ? '#ff3a2c' : i > 16 ? '#ffb62e' : '#55e08a') : '#1b1e26'; const hh = 30 + i * 1.1; g.fillRect(14 + i * 20.2, 66 - hh, 16, hh); }
    g.fillStyle = '#eef1f8'; g.textBaseline = 'alphabetic'; g.textAlign = 'right'; g.font = '800 132px "Sofia Sans Extra Condensed", "Arial Narrow", sans-serif'; g.fillText(Math.round(s.kmh), 268, 196);
    g.font = '600 34px "Sofia Sans Extra Condensed", "Arial Narrow", sans-serif'; g.textAlign = 'left'; g.fillStyle = '#a4a9b8'; g.fillText('км/год', 280, 196);
    g.fillStyle = s.flash ? '#ff3a2c' : '#e6e8ee'; g.fillRect(384, 82, 112, 128); g.fillStyle = s.flash ? '#fff' : '#101218'; g.font = '800 136px "Sofia Sans Extra Condensed", "Arial Narrow", sans-serif'; g.textAlign = 'center'; g.fillText(s.gear, 438, 194);
    g.fillStyle = s.clutch > .4 ? '#55e08a' : '#23262f'; g.fillRect(282, 96, 70, 12); g.fillStyle = s.brake > .1 ? '#ff3a2c' : '#23262f'; g.fillRect(282, 120, 70, 12);
    dashTex.needsUpdate = true;
  }


  // ================= Траверса, вилка, замок =================
  const cd = (x, y) => .70 - (y - 300) * .00125, face = (x, y, up = 0) => P(x, y, cd(x, y) - .016 - up);
  const outline = smooth([[340, 332], [350, 314], [372, 310], [398, 312], [440, 314], [478, 314], [520, 314], [558, 312], [584, 310], [604, 314], [614, 332], [602, 348], [576, 353], [556, 354], [540, 361], [516, 374], [494, 385], [480, 388], [466, 385], [444, 372], [420, 357], [402, 346], [384, 347], [356, 348]], 4, .3);
  plate(outline, cd, 7, M.clamp, bars, [slot(474, 323, 3.4, 10), slot(489, 322, 4.6, 12), slot(506, 322, 4.4, 20), slot(523, 323, 5, 14)]);
  aim(lathe([[0, .012], [.0215, .012], [.0215, .026], [.0245, .029], [.029, .029], [.033, .026], [.034, .018], [.034, .008], [.0365, .005], [.0365, 0], [0, 0]], M.clamp, bars, 44), face(480, 362, -.004)); aim(mesh(new T.CylinderGeometry(.0208, .0208, .002, 6), M.dark, bars), face(480, 362, .0135));      // висока гайка колонки з темним отвором
  { const k = face(447, 324, .002); aim(lathe([[0, .003], [.024, .003], [.031, .001], [.033, -.003], [.034, -.012]], M.black, bars, 36), k); plate(slot(456, 334, 2.8, 10), (x, y) => cd(x, y) - .0135, .6, M.dark, bars, [], .4); }                                                                                    // круглий замок під приладами
  for (const s of [-1, 1]) {
    const x = 478 + s * 111, at = (h) => P(x, 331, .652).addScaledVector(UPF, h);
    aim(lathe([[.020, -.014], [.047, -.014], [.049, -.004], [.0485, .003], [.046, .0062], [.040, .0075], [.0385, .0100], [.0375, .0135], [.0355, .0150], [.031, .0150], [.029, .0125], [.0275, .0085], [0, .0085]], M.black, bars, 64), at(.015));   // кришка вилки одним точеним профілем
    aim(mesh(new T.CylinderGeometry(.0065, .0072, .008, 6), M.gold, bars), at(.0265)); aim(lathe([[0, .021], [.0062, .021], [.0062, .025], [.0048, .0265], [0, .0265]], M.steel, bars, 18), at(.010)); aim(rbox(.0085, .0012, .0012, .0004, M.dark, bars), at(.0365));
    for (const q of [[-.013, .006], [.012, -.007]]) aim(mesh(new T.CylinderGeometry(.0034, .0036, .006, 8), M.gold, bars), at(.0245).add(V(q[0], q[1] * .55, q[1])));
  }

  // ================= Бак: перерізи з ребрами, виїмки для колін, кришка =================
  const spline = (rows, q) => { const i = clamp(Math.floor(q), 0, rows.length - 2), t = q - i, g = j => rows[clamp(j, 0, rows.length - 1)]; return rows[i].map((_, k) => { const a = g(i - 1)[k], b = g(i)[k], d = g(i + 1)[k], e = g(i + 2)[k]; return .5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t * t * t); }); };
  const under = [[396, 62, .62, .05], [416, 84, .57, .06], [452, 118, .52, .08], [540, 170, .42, .09], [700, 232, .34, .1], [900, 278, .3, .1], [1400, 300, .21, .08], [2600, 330, .125, .06]], top = [[428, 84, .54, .012], [431, 88, .52, .014], [446, 96, .495, .018], [500, 125, .43, .026], [580, 164, .36, .04], [700, 178, .31, .07], [900, 200, .28, .08], [1400, 212, .2, .06], [2600, 230, .12, .05]];
  grid(40, 44, (u, v) => { const r = spline(under, v * (under.length - 1)), a = u * 2 - 1; return P(478 + r[1] * Math.sin(a * 1.5) / Math.sin(1.5), r[0] + 10 * a * a, r[2] + r[3] * Math.abs(a) ** 3 + .004 * Math.cos(v * 60) * ss(.55, .75, Math.abs(a))); }, M.deep, rig);
  const tankAt = (u, v, lift = 0) => { const r = spline(top, v * 6), a = u * 2 - 1, A = Math.abs(a), ridge = .004 * Math.exp(-(((A - .82) / .07) ** 2)), knee = .02 * Math.exp(-(((A - .9) / .14) ** 2)) * ss(.4, .7, v); return P(478 + r[1] * Math.sin(a * 1.5) / Math.sin(1.5) * (1 - knee * 2.2), r[0] + 10 * a * a, r[2] + r[3] * A ** 3 + (.034 * a * a - .008) * ss(.05, .25, v) - ridge + knee * .6 - lift); };
  grid(60, 60, (u, v) => tankAt(u, v * 1.3333), M.tank, rig, (u, v) => { v *= 1.3333; const A = Math.abs(u * 2 - 1), pad = ss(.33, .315, A) * ss(0, .02, v - .8 - 1.1 * A * A), side = ss(.9, .95, A); return [.115, .115, .122].map((q, i) => lerp(lerp(q, [.03, .031, .036][i], side), [.03, .031, .036][i], pad)); });
  for (let i = 0; i < 7; i++) sweep([tankAt(.39, .905 + i * .035, .002), tankAt(.5, .865 + i * .035, .003), tankAt(.61, .905 + i * .035, .002)], () => [.0022, .0018], M.rubber, rig, 18, 7);                              // гумові ребра накладки
  { const c = tankAt(.5, .67, -.002), n = V(0, .72, .69).normalize(), q = new T.Quaternion().setFromUnitVectors(Y, n); aim(lathe([[0, 0], [.036, 0], [.036, .004], [.033, .0065], [.0275, .0065], [.0265, .005], [.0255, .007], [.012, .0085], [0, .0085]], M.satin, rig, 48), c, n); for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283 + .3; bolt(c.clone().add(V(Math.cos(a) * .0302, .006, Math.sin(a) * .0302).applyQuaternion(q)), .0021, rig, n); } const k = rbox(.02, .003, .006, .0014, M.black, rig); k.quaternion.copy(q); k.position.copy(c).addScaledVector(n, .0095); }   // кришка бака

  // Бачок гальм праворуч від приладів, як на фото
  { const k = rbox(.09, .085, .05, .008, M.black, rig); k.position.copy(P(563, 288, .765)); const c = rbox(.098, .006, .054, .0025, M.alu, rig); c.position.copy(P(563, 263, .755)); }
  // Шланги й проводка
  hose([P(592, 296, .74), P(606, 300, .7), P(618, 320, .66), P(630, 333, .63), P(645, 338, .61)], .0062, M.rubber); for (const [x, y] of [[616, 345], [640, 362]]) { const k = rbox(.009, .026, .012, .003, M.alu, bars); k.position.copy(P(x, y, .6)); k.rotation.z = -.5; }
  hose([P(545, 312, .68), P(590, 305, .63), P(618, 330, .58), P(655, 372, .55)], .0034, M.rubber);

  // ================= Рука: одна суцільна поверхня з формули об'єму =================
  // Кисть, пальці, великий палець і манжета зливаються в одне поле відстаней, тож між ними немає стиків.
  // Пальці в полі випрямлені й трохи розведені, а в грі кожна вершина їде по дузі свого пальця. x<0 це бік вказівного.
  const KN = [[-.0335, .0300, .008], [-.0115, .0330, .005], [.0105, .0322, .007], [.0310, .0278, .013]], FR = [.0104, .0110, .0106, .0094], LEN = [[.045, .031, .025], [.049, .034, .026], [.045, .031, .025], [.037, .025, .022]], FAN = [-.36, -.10, .16, .44], SUM = LEN.map(l => l[0] + l[1] + l[2]);
  const hy = (a, b, c = 0) => Math.sqrt(a * a + b * b + c * c);
  const capD = (x, y, z, a, b, ra, rb) => { const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2], t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1); return hy(px - bx * t, py - by * t, pz - bz * t) - lerp(ra, rb, t); };
  const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; }, bell = (v, w) => Math.exp(-(v * v) / (w * w));
  const ell = (x, y, z, c, r) => { const k = hy((x - c[0]) / r[0], (y - c[1]) / r[1], (z - c[2]) / r[2]); return (k - 1) * Math.min(...r); };
  const bendOut = z => 1.02 * (z < .006 ? 0 : z < .03 ? (z - .006) ** 2 / .048 : z - .018);          // кисть відведена назовні, зап'ястя дивиться на передпліччя
  function fingerD(i, x, y, z) {
    const k = KN[i], l = LEN[i], L = SUM[i], s = k[2] - z, S = clamp(s, 0, L), t = S / L, dx = x - k[0] - FAN[i] * S, top = y - k[1] > 0;
    const j1 = bell(S - l[0], .0075), j2 = bell(S - l[0] - l[1], .006), pads = top ? .0009 * (ss(.010, .015, S) * ss(l[0] - .008, l[0] - .013, S) + ss(l[0] + .008, l[0] + .012, S) * ss(l[0] + l[1] - .005, l[0] + l[1] - .009, S)) : .0011 * (bell(S - l[0] * .5, .012) + bell(S - l[0] - l[1] * .5, .009) + bell(S - L + .012, .008));
    const r = FR[i] * (1.10 - .24 * t + .05 * j1 + .04 * j2) + pads - .0007 * (bell(S - l[0] - .0035, .0014) + bell(S - l[0] + .0035, .0014) + bell(S - l[0] - l[1], .0014));
    return hy(dx * .97, (y - k[1]) * (top ? 1.06 : 1), s - clamp(s, 0, L - FR[i] * .8)) - r;
  }
  function handField(X, y, z) {
    const x = X - bendOut(z); let d = 1;
    KN.forEach((k, i) => { d = smin(d, capD(x, y, z, [k[0] * .60 + .003, .0125, .080], [k[0], k[1] - .001, k[2]], .0150, FR[i] * 1.13), .013); });   // п'ясткові кістки під шкірою
    d = smin(d, ell(x, y, z, [.004, .010, .056], [.037, .019, .034]), .016);
    d = smin(d, capD(x, y, z, [-.012, .004, .072], [-.036, .010, .040], .0170, .0145), .018);                                                    // подушка великого пальця
    d = smin(d, capD(x, y, z, [.025, .003, .068], [.035, .009, .030], .0145, .0115), .014);                                                      // ребро долоні
    d = smin(d, capD(x, y, z, [.004, .008, .072], [.008, .006, .100], .0255, .0265), .018);
    KN.forEach((k, i) => { d += .0012 * bell(x - (k[0] + KN[Math.min(3, i + 1)][0]) / 2, .0035) * (i < 3 ? 1 : 0) * ss(.045, .012, z) * ss(.02, .03, y); });      // западинки між сухожиллями
    let f = 1; if (z < .03) for (let i = 0; i < 4; i++) f = smin(f, fingerD(i, X - bendOut(z), y, z), .0045); d = smin(d, f, .007);
    const th = Math.min(capD(X, y, z, [-.034, .010, .046], [-.049, .005, .036], .0140, .0120), 1), t2 = capD(X, y, z, [-.049, .005, .036], [-.051, -.016, .024], .0118, .0106), t3 = capD(X, y, z, [-.051, -.016, .024], [-.041, -.028, .001], .0104, .0088);
    d = smin(d, smin(smin(th, t2, .007), t3, .006), .013);
    d = smin(d, ell(x, y, z, [.0005, .0385, .0125], [.0400, .0052, .0088]) + .0006, .006);                                                        // м'який захист кісточок
    d = smin(d, ell(x, y, z, [.003, .0265, .050], [.021, .0055, .018]) + .0010, .006);
    d += .0011 * Math.sin(z * 430 + Math.sin(x * 80 + 1) * 1.3) * ss(.066, .074, z) * ss(.092, .084, z);                                           // складки на зап'ясті
    // Манжета з ремінцем і підшитим краєм
    const cz = z - .092, cr = .0295 + .0065 * ss(0, .045, cz) + .0022 * ss(.002, .004, cz) * ss(.020, .018, cz) + .0016 * bell(z - .134, .0022) + .0004 * Math.sin(Math.atan2(y - .005, x - .008) * 9 + z * 60) * ss(.022, .03, cz);
    d = smin(d, Math.max(hy((x - .008) * .92, y - .005) - cr, .086 - z), .008);
    d = Math.max(d, z - .1375, .0169 - hy(y, z));                                                                                          // рівний край і місце для ручки керма
    return d;
  }
  // Метод «поверхневих сіток»: у кожній комірці, де поле міняє знак, одна вершина посередині
  function surface(f, lo, hi, h) {
    const n = lo.map((l, i) => Math.ceil((hi[i] - l) / h) + 1), [nx, ny, nz] = n, at = (i, j, k) => i + nx * (j + ny * k), D = new Float32Array(nx * ny * nz), id = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = [];
    // Поле рахуємо лише біля поверхні: великий блок, далекий від неї, заповнюємо одразу
    const Q = 6; for (let k = 0; k < nz; k += Q) for (let j = 0; j < ny; j += Q) for (let i = 0; i < nx; i += Q) {
      const c = f(lo[0] + (i + 2.5) * h, lo[1] + (j + 2.5) * h, lo[2] + (k + 2.5) * h), far = Math.abs(c) > h * 9.5;
      for (let r = k; r < Math.min(nz, k + Q); r++) for (let q = j; q < Math.min(ny, j + Q); q++) for (let p = i; p < Math.min(nx, i + Q); p++) D[at(p, q, r)] = far ? c : f(lo[0] + p * h, lo[1] + q * h, lo[2] + r * h);
    }
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      let x = 0, y = 0, z = 0, m = 0; const e = (a, b, c, p, q, r) => { const u = D[at(i + a, j + b, k + c)], v = D[at(i + p, j + q, k + r)]; if (u < 0 !== v < 0) { const t = u / (u - v); x += a + (p - a) * t; y += b + (q - b) * t; z += c + (r - c) * t; m++; } };
      for (const a of [0, 1]) for (const b of [0, 1]) { e(0, a, b, 1, a, b); e(a, 0, b, a, 1, b); e(a, b, 0, a, b, 1); }
      if (m) { id[at(i, j, k)] = pos.length / 3; pos.push(lo[0] + (i + x / m) * h, lo[1] + (j + y / m) * h, lo[2] + (k + z / m) * h); }
    }
    const quad = (a, b, c, d, flip) => { if (Math.min(a, b, c, d) < 0) return; flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d); };
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const s = D[at(i, j, k)] < 0, I = (a, b, c) => id[at(i - a, j - b, k - c)];
      if (s !== D[at(i + 1, j, k)] < 0) quad(I(0, 1, 1), I(0, 0, 1), I(0, 0, 0), I(0, 1, 0), !s); if (s !== D[at(i, j + 1, k)] < 0) quad(I(1, 0, 1), I(1, 0, 0), I(0, 0, 0), I(0, 0, 1), !s); if (s !== D[at(i, j, k + 1)] < 0) quad(I(1, 1, 0), I(0, 1, 0), I(0, 0, 0), I(1, 0, 0), !s); }
    return { pos, idx };
  }
  const LEATHER = [.088, .09, .102], TIP = [.040, .040, .046], SEAM = [.03, .03, .035], mix3 = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
  const gloveL = M.glove.clone(), gloveR = M.glove.clone(), sleeveL = M.sleeve.clone(); gloveL.color.setScalar(2.1); gloveR.color.setScalar(1.1); sleeveL.color.setScalar(1.7); const soft = [M.glove, gloveL, gloveR, M.sleeve, sleeveL];
  // Шкіра рукавичок: шви з нитками, тиснені панелі, перфорація, зморшки біля кісточок. p.x упоперек кисті, p.y уздовж, метри
  const GL = `{ vec2 p=vBu; float w1=ln(vec2(p.x*60.,p.y*210.)+3.), w2=ln(vec2(p.x*140.,p.y*330.)+9.), kn=smoothstep(.035,.008,abs(p.y-.012))+.8*smoothstep(.022,.004,abs(p.y-.082))+.5*smoothstep(.02,.0,abs(p.y+.035)); float cr=pow(1.-abs(2.*w1-1.),5.)+.6*pow(1.-abs(2.*w2-1.),5.);
      hgt-=cr*.00085*clamp(kn,.12,1.); aoS*=1.-.42*cr*clamp(kn,.1,1.);
      float c=.020+.10*(p.y-.05)*(p.y-.05)*8., z=smoothstep(.020,.026,p.y)*smoothstep(.088,.082,p.y); for(int k=0;k<2;k++){ float d=abs(p.x-.003)-c*(k==0?1.:1.55); hgt-=groove(d,.0011)*.0009*z; aoS*=1.-.55*groove(d,.0012)*z; float st=max(stitch(d-.0021,p.y),stitch(d+.0021,p.y))*z; hgt+=st*.0005; diffuseColor.rgb+=vec3(.085,.085,.095)*st; }
      vec2 q=p/.0036, o=fract(q)-.5; float in_=smoothstep(c-.004,c-.006,abs(p.x-.003))*smoothstep(.036,.039,p.y)*smoothstep(.078,.075,p.y); float ho=smoothstep(.24,.14,length(o))*in_; hgt-=ho*.0006; aoS*=1.-.65*ho; }`;
  // Рукав куртки: два поздовжні шви, гармошка з ребер зовні, дрібні зморшки
  const SL = `{ vec2 p=vBu; float w1=ln(vec2(p.x*38.,p.y*110.)+5.), w2=ln(vec2(p.x*95.,p.y*190.)+1.), cr=pow(1.-abs(2.*w1-1.),4.)*.8+.5*pow(1.-abs(2.*w2-1.),4.); hgt-=cr*.0011; aoS*=1.-.30*cr;
      for(int k=0;k<2;k++){ float d=p.x-(k==0?.050:.112)-.004*sin(p.y*9.+float(k)*2.); hgt-=groove(d,.0016)*.0013; aoS*=1.-.5*groove(d,.0017); float st=max(stitch(d-.0032,p.y),stitch(d+.0032,p.y)); hgt+=st*.0006; diffuseColor.rgb+=vec3(.08,.08,.09)*st; }
      float pn=smoothstep(.054,.058,p.x)*smoothstep(.108,.104,p.x)*smoothstep(.16,.17,p.y)*smoothstep(.40,.39,p.y), rb=.5+.5*cos(p.y/.0085*6.28318); hgt+=pn*pow(rb,.6)*.0024; aoS*=1.-pn*.6*pow(1.-rb,2.); }`;
  for (const [m, n, skin, uvk] of [[gloveL, 'gl', GL, 1 / 75], [gloveR, 'gl', GL, 1 / 75], [M.sleeve, 'sl', SL, .0135], [sleeveL, 'sl', SL, .0135]]) { Reflect3.on(m, { group: 'hide', coat: .8, rough: .75, bump: .6, f0: .045 }); lived(m, n, { wet: .45, edge: 0, dust: .5, skin, uvk }); }
  const t0 = performance.now(), HAND = (() => {                                                   // спільна для обох рук: форма, нормалі, колір і прив'язка вершин до пальців
    const { pos, idx } = surface(handField, [-.112, -.042, -.124], [.178, .056, .140], .0028), n = pos.length / 3, nor = new Float32Array(n * 3), col = [], uv = [], who = new Int8Array(n).fill(-1), arc = new Float32Array(n), e = .0010;
    for (let v = 0; v < n; v++) {
      let x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2], gx, gy, gz, l;
      for (let q = 0; q < 2; q++) { gx = handField(x + e, y, z) - handField(x - e, y, z); gy = handField(x, y + e, z) - handField(x, y - e, z); gz = handField(x, y, z + e) - handField(x, y, z - e); l = hy(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l; const d = handField(x, y, z) * Math.min(1, 2 * e / l); if (Math.abs(d) < .002) { x -= gx * d; y -= gy * d; z -= gz * d; } }   // притискаємо вершину точно до поверхні
      pos[v * 3] = x; pos[v * 3 + 1] = y; pos[v * 3 + 2] = z; nor.set([gx, gy, gz], v * 3);
      let best = 1, w = -1; if (z < .03 && y > .010) for (let i = 0; i < 4; i++) { const q = fingerD(i, x - bendOut(z), y, z); if (q < best) { best = q; w = i; } }
      let c = LEATHER, s = 0;
      if (w >= 0) { s = KN[w][2] - z; if (s > -.012) { who[v] = w; arc[v] = s; c = mix3(LEATHER, TIP, ss(-.002, .016, s)); } }
      const seam = Math.max(bell(z - .0945, .0018), bell(z - .1115, .0018), bell(z - .1310, .0017)), ao = clamp(.55 + handField(x + gx * .007, y + gy * .007, z + gz * .007) / .007 * .45, .4, 1);
      col.push(...mix3(c, SEAM, seam * .8).map(q => q * ao)); uv.push(x * 75, z * 75);
    }
    return { pos: new Float32Array(pos), idx, nor, col, uv, who, arc, n };
  })();
  Bike_t = performance.now() - t0;
  // Згин зап'ястя: усе за точкою WZ плавно повертається вбік на кут k
  const WZ = .048, WX = .008 + bendOut(WZ), swing = (x, z, k, o) => { const a = k * ss(.033, .078, z), C = Math.cos(a), N = Math.sin(a), dx = x - WX, dz = z - WZ; o[0] = WX + dx * C + dz * N; o[1] = WZ - dx * N + dz * C; o[2] = C; o[3] = N; return o; };
  function handMesh(s, parent) {
    const g = new T.BufferGeometry(), P0 = new Float32Array(HAND.pos), N0 = new Float32Array(HAND.nor), ix = HAND.idx.slice(); for (let i = 0; i < P0.length; i += 3) { P0[i] *= s; N0[i] *= s; } if (s < 0) for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]];
    const uv = HAND.uv.slice(); g.setAttribute('position', new T.BufferAttribute(P0, 3)); g.setAttribute('normal', new T.BufferAttribute(N0, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new T.Float32BufferAttribute(HAND.col, 3)); g.setIndex(ix); g.attributes.position.setUsage(T.DynamicDrawUsage); g.attributes.normal.setUsage(T.DynamicDrawUsage);
    const o = mesh(g, s < 0 ? gloveL : gloveR, parent), lists = [0, 1, 2, 3].map(i => { const l = []; for (let v = 0; v < HAND.n; v++) if (HAND.who[v] === i) l.push(v); return l; }), last = [], K = 72, tw = [0, 0, 1, 0]; let wb = 0; o.frustumCulled = false;
    const cy = new Float32Array(K + 1), cz = new Float32Array(K + 1), ca = new Float32Array(K + 1);
    const wrist = k => {                                                   // згин зап'ястя: 0 як звичайно, -1 рука пряма, більше нуля лікоть назовні
      if (Math.abs(k - wb) < .004) return; wb = k; const p = HAND.pos, nn = HAND.nor;
      for (let v = 0; v < HAND.n; v++) if (p[v * 3 + 2] > .033) { swing(p[v * 3], p[v * 3 + 2], k, tw); const nx = nn[v * 3], nz = nn[v * 3 + 2]; P0[v * 3] = s * tw[0]; P0[v * 3 + 2] = tw[1]; N0[v * 3] = s * (nx * tw[2] + nz * tw[3]); N0[v * 3 + 2] = nz * tw[2] - nx * tw[3]; }
      g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
    };
    return Object.assign((i, ang) => {                                     // три кути фаланг пальця i: 0 уперед, -90° вниз
      const key = ang.map(a => a.toFixed(3)).join(); if (key === last[i]) return; last[i] = key;
      const S0 = -.012, ST = (SUM[i] + .02 - S0) / K, k = KN[i], l = LEN[i]; let y = 0, z = S0;
      for (let q = 0; q <= K; q++) { const m = S0 + q * ST, a = ang[0] * ss(-.011, .011, m) + (ang[1] - ang[0]) * ss(l[0] - .013, l[0] + .013, m) + (ang[2] - ang[1]) * ss(l[0] + l[1] - .011, l[0] + l[1] + .011, m); if (q) { y += Math.sin((a + ca[q - 1]) / 2) * ST; z += Math.cos((a + ca[q - 1]) / 2) * ST; } cy[q] = y; cz[q] = z; ca[q] = a; }
      const p = HAND.pos, nn = HAND.nor;
      for (const v of lists[i]) { const m = HAND.arc[v], f = clamp((m - S0) / ST, 0, K - .001), q = f | 0, t = f - q, a = lerp(ca[q], ca[q + 1], t), C = Math.cos(a), N = Math.sin(a), over = m - (S0 + f * ST), h = p[v * 3 + 1] - k[1], Yc = lerp(cy[q], cy[q + 1], t) + over * N, Zc = lerp(cz[q], cz[q + 1], t) + over * C, ny = nn[v * 3 + 1], nz = -nn[v * 3 + 2];
        P0[v * 3] = s * (p[v * 3] - FAN[i] * Math.max(0, m) * .93); P0[v * 3 + 1] = k[1] + Yc + h * C; P0[v * 3 + 2] = k[2] - (Zc - h * N); N0[v * 3 + 1] = ny * C + nz * N; N0[v * 3 + 2] = -(nz * C - ny * N); }
      g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
    }, { wrist });
  }
  // Рукав: тканина навколо вигнутої осі від манжети до ліктя, складки збираються на внутрішньому боці згину
  const BENT = [.118, .072, .072];                                           // де лікоть зігнутої руки відносно зап'ястя
  function sleeve(s) {
    const NU = 32, NV = 90, LEN2 = .62, f = Array.from({ length: 34 }, () => ({ t: R(.03, 1), a: R(0, 6.283), tilt: R(-.16, .16), w: R(.010, .034), d: R(.0012, .0044), sp: R(.5, 1.25) }));
    const fold = (t, a) => { let h = 0; for (const k of f) { const da = Math.atan2(Math.sin(a - k.a), Math.cos(a - k.a)), x = (t - k.t - k.tilt * da) / k.w; h += k.d * Math.exp(-(da * da) / (k.sp * k.sp)) * (Math.exp(-x * x) - .7 * Math.exp(-((x - 1.6) ** 2))); } return h; };
    const rad = [], arm = grid(NU, NV, (u, v) => { const a = u * 6.28318; rad.push(lerp(.0285, .0640, ss(.05, .75, v) ** .75) + fold(v, a) * ss(.09, .2, v)); return V(0, 0, 0); }, s < 0 ? sleeveL : M.sleeve, rig, (u, v) => { const h = fold(v, u * 6.28318) * ss(.09, .2, v), k = clamp(.95 + h * 38, .68, 1.12), seam = bell(Math.abs(u - .2), .004); return [.15, .152, .165].map(c => c * k * (1 - .5 * seam)); }, [20, 48]);
    arm.frustumCulled = false; const pos = arm.geometry.attributes.position, nor = arm.geometry.attributes.normal; pos.setUsage(T.DynamicDrawUsage); nor.setUsage(T.DynamicDrawUsage); const lw = V(9, 9, 9), la = V(0, 0, 0), A = V(0, 0, 0), B = V(0, 0, 0), c = V(0, 0, 0), d = V(0, 0, 0), e = V(0, 0, 0), UP = V(0, 1, 0);
    const path = Array.from({ length: NV + 1 }, () => V(0, 0, 0)), E = V(0, 0, 0), T0 = V(0, 0, 0), T1 = V(0, 0, 0), q1 = V(0, 0, 0); let lb = 9; const ls = V(9, 9, 9);
    return (w, ax, elbow, b, sh) => {                                      // w: зап'ястя, ax: куди дивиться манжета, elbow: лікоть; b > 0 рука зігнута, b < 0 випрямлена; sh: плече
      if (w.distanceToSquared(lw) + ax.distanceToSquared(la) + (b ? sh.distanceToSquared(ls) : 0) + (b - lb) ** 2 < 1e-9) return; lw.copy(w); la.copy(ax); ls.copy(sh); lb = b;
      const D = e.copy(elbow).sub(w).length(), p1 = w.clone().addScaledVector(ax, D * .5), p2 = elbow.clone().addScaledVector(elbow.clone().sub(p1).normalize(), LEN2 - D); let n = 0;
      E.copy(w).add(V(s * BENT[0], BENT[1], BENT[2])); T0.copy(ax).multiplyScalar(.26); T1.copy(sh).sub(w).multiplyScalar(.5); const k = Math.abs(b);
      const herm = (o, a, ta, z, tz, t) => { const t2 = t * t, t3 = t2 * t; return o.set(0, 0, 0).addScaledVector(a, 2 * t3 - 3 * t2 + 1).addScaledVector(ta, t3 - 2 * t2 + t).addScaledVector(z, 3 * t2 - 2 * t3).addScaledVector(tz, t3 - t2); };
      for (let j = 0; j <= NV; j++) { const t = j / NV, q = 1 - t; c.set(0, 0, 0).addScaledVector(w, q * q).addScaledVector(p1, 2 * q * t).addScaledVector(p2, t * t);
        if (k) { if (b > 0) { if (t < .45) herm(q1, w, T0, E, T1, t / .45); else herm(q1, E, T1, sh, T1.clone().setY(T1.y * 2), (t - .45) / .55); } else herm(q1, w, T0.clone().multiplyScalar(1.2), sh, e.copy(sh).sub(w), t); c.lerp(q1, k); }
        path[j].copy(c); }
      for (let j = 0; j <= NV; j++) { c.copy(path[j]); d.copy(path[Math.min(NV, j + 1)]).sub(path[Math.max(0, j - 1)]).normalize(); A.crossVectors(d, UP).normalize(); B.crossVectors(A, d);
        for (let i = 0; i <= NU; i++) { const a = i / NU * 6.28318, r = rad[n], C = Math.cos(a) * r * 1.05, S = Math.sin(a) * r * .96; pos.setXYZ(n++, c.x + A.x * C + B.x * S, c.y + A.y * C + B.y * S, c.z + A.z * C + B.z * S); } }
      pos.needsUpdate = true; arm.geometry.computeVertexNormals(); for (let j = 0; j <= NV; j++) { const a = j * (NU + 1), b = a + NU, x = nor.getX(a) + nor.getX(b), y = nor.getY(a) + nor.getY(b), z = nor.getZ(a) + nor.getZ(b), l = Math.hypot(x, y, z) || 1; nor.setXYZ(a, x / l, y / l, z / l); nor.setXYZ(b, x / l, y / l, z / l); }
    };
  }

  // ================= Кермо, важелі, руки. s = -1 ліва (зчеплення), +1 права (газ і гальмо) =================
  function side(s) {
    const fx = x => s < 0 ? x : 962 - x, inner = P(fx(300), 352, .585), outer = P(fx(168), 408, .475), base = new T.Group(); base.position.copy(inner);
    const ax = outer.clone().sub(inner), L = ax.length(), X = ax.clone().normalize().multiplyScalar(s), up = V(0, .86, .5), Z = X.clone().cross(up).normalize(), U = Z.clone().cross(X).normalize();
    base.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(X, U, Z)); bars.add(base);
    const x = v => v * s, along = o => { o.rotation.z = -Math.PI / 2 * s; return o; }, axisX = V(s, 0, 0);
    sweep([P(fx(367), 338, .665), P(fx(338), 341, .635), inner], t => [.0125, .0125], M.satin, bars, 24, 18); sweep([V(0, 0, 0), V(x(L), 0, 0)], () => [.0105, .0105], M.satin, base, 4, 16);
    // Пульт: дві половини корпусу, шов, клавіші
    rbox(.074, .060, .026, .009, M.pod, base, x(.030), .001, .0125); rbox(.072, .052, .024, .009, M.black, base, x(.030), .001, -.0105); rbox(.0745, .0605, .0014, .0005, M.dark, base, x(.030), .001, .0008);
    const keyAt = (a, b, w, h, m, t = 0) => { const k = rbox(w, h, .010, Math.min(w, h) * .3, m, base, x(a), b, .0255); k.rotation.x = t; return k; };
    // Дві великі клавіші в темних рамках і кільце біля ручки, як на фото
    for (const [a, b, w, h] of [[.014, .004, .026, .042], [.045, .003, .024, .036]]) { rbox(w, h, .004, .0015, M.dark, base, x(a), b, .0252); keyAt(a, b + h * .2, w * .78, h * .36, M.pod, -.2); keyAt(a, b - h * .24, w * .78, h * .32, M.pod, .1); }
    keyAt(.030, .021, .008, .006, s > 0 ? M.red : M.gold);
    along(lathe([[.0165, -.005], [.028, -.005], [.030, -.002], [.030, .003], [.028, .006], [.0165, .006]], M.pod, base, 36)).position.x = x(.073);
    for (const b of [.0165, -.0145]) bolt(V(x(.0385), b, .0238), .0019, base, V(0, 0, 1));
    // Ручка з насічкою «ромбом»
    const grip = new T.Group(); base.add(grip); const GL = L - .05;
    along(grid(40, 64, (u, v) => { const a = u * 6.28318, e = ss(.02, .05, v) * ss(.99, .95, v), kn = Math.max(Math.abs(Math.sin(a * 8 + v * 62)), Math.abs(Math.sin(a * 8 - v * 62))) ** 3, r = .0164 + .0015 * (1 - kn) * e + .0045 * ss(.03, .012, v) + .0012 * ss(.965, .98, v); return V(Math.cos(a) * r, v * GL, Math.sin(a) * r); }, M.rubber, grip)).position.x = x(.05);
    along(lathe([[0, -.004], [.0165, -.004], [.0172, 0], [.0165, .006], [.011, .008], [0, .008]], M.lever, grip)).position.x = x(L + .002);
    // Важіль: сплющений переріз, вигин під пальці, кулька, регулятор
    const lever = new T.Group(); lever.position.set(x(.02), .003, -.020); base.add(lever);
    sweep([V(0, 0, 0), V(x(.018), 0, -.024), V(x(.045), .001, -.044), V(x(.085), 0, -.050), V(x(.112), -.001, -.047), V(x(.138), -.001, -.041)], t => [lerp(.0075, .0042, ss(0, .35, t)) + .0008 * Math.sin(t * 26) * ss(.35, .45, t) * ss(.95, .85, t), lerp(.0055, .0066, ss(.1, .4, t))], M.lever, lever, 64, 14);
    lathe([[0, -.0082], [.004, -.0072], [.0072, -.004], [.0082, 0], [.0072, .004], [.004, .0072], [0, .0082]], M.lever, lever, 20).position.set(x(.142), -.001, -.0405);
    const pin = lathe([[0, -.009], [.0062, -.009], [.0062, .009], [.0048, .0105], [0, .0105]], M.satin, lever, 18); pin.position.set(0, 0, 0); const wheel = lathe([[0, -.004], [.0075, -.004], [.0085, 0], [.0075, .004], [0, .004]], s > 0 ? M.red : M.gold, lever, 24); wheel.position.set(x(.018), .0055, -.0165);
    // Кріплення важеля, гальмівна машинка з бачком праворуч, трос ліворуч
    rbox(.026, .021, .03, .006, M.satin, base, x(.008), .003, -.0165); for (const b of [.0085, -.0065]) bolt(V(x(-.001), b, .0), .0024, base, V(0, 0, 1));
    if (s > 0) {
      sweep([V(x(.004), .004, -.022), V(x(-.034), .005, -.028)], () => [.0088, .0088], M.satin, base, 10, 16); const pot = V(x(-.004), .004, -.042); sweep([V(x(.006), .004, -.024), V(x(0), .012, -.034), pot.clone().add(V(0, .004, 0))], () => [.006, .004], M.satin, base, 14, 10);
      lathe([[0, 0], [.0145, 0], [.0155, .002], [.0155, .021], [.0168, .022], [.0168, .029], [.0155, .031], [0, .031]], M.black, base, 32).position.copy(pot); lathe([[0, .0312], [.0125, .0312], [.0125, .0326], [0, .0326]], M.grey, base, 24).position.copy(pot); for (const a of [.6, 3.74]) bolt(pot.clone().add(V(Math.cos(a) * .0095, .0322, Math.sin(a) * .0095)), .0017, base, Y);
      hose([pot.clone().add(V(0, .002, 0)), V(x(-.018), .014, -.036), V(x(-.02), .010, -.028)], .0036, M.rubber, base);
    } else { sweep([V(x(.004), .003, -.024), V(x(-.02), .004, -.030)], t => [lerp(.0062, .0042, t), lerp(.0062, .0042, t)], M.steel, base, 14, 12); lathe([[0, -.004], [.0085, -.004], [.0092, 0], [.0085, .004], [0, .004]], M.satin, base, 12).position.set(x(-.006), .0035, -.0265); hose([V(x(-.02), .004, -.030), V(x(-.045), .010, -.034), V(x(-.075), .004, -.05)], .0032, M.rubber, base); }

    // Кисть обертається навколо керма разом із ручкою газу
    const hand = new T.Group(), CX = .126; hand.scale.set(1.1, 1.14, 1.1); base.add(hand); const inHand = new T.Group(); inHand.position.x = x(CX / 1.1); hand.add(inHand);
    const curl = handMesh(s, inHand), D = Math.PI / 180, closed = [-20, -84, -150], reach = [-4, -13, -98], pulled = [-8, -56, -118], ang = [0, 0, 0];
    const arm = sleeve(s), wristL = V(x(.008 + bendOut(.116)), .005, .116), axisL = V(x(.008 + bendOut(.216)), .005, .216), elbow = s < 0 ? V(-.70, -.30, -.24) : V(.70, -.28, -.28), w = V(0, 0, 0), dir = V(0, 0, 0), sh = V(0, 0, 0), tw = [0, 0, 1, 0];
    return function pose(twist, pull, ready, body, head) {                            // оберт ручки, натиск важеля 0..1, пальці на важелі 0..1
      const b = body * s, roll = twist - Math.max(0, b) * .52; hand.rotation.x = roll; grip.rotation.x = twist; lever.rotation.y = -s * pull * .2;
      const wk = (s < 0 ? .55 : .22) * (1 - Math.min(1, Math.abs(b))) + b * (b > 0 ? .28 : .55); curl.wrist(wk); swing(.008 + bendOut(.116), .116, wk, tw); wristL.set(x(tw[0]), .005, tw[1]); swing(.008 + bendOut(.216), .216, wk, tw); axisL.set(x(tw[0]), .005, tw[1]); sh.set(s * .20, -.27, .08).add(head); rig.worldToLocal(sh);
      for (let i = 0; i < 4; i++) { const on = i < 2 ? ready : 0; for (let j = 0; j < 3; j++) ang[j] = lerp(closed[j] - (i === 3 ? 4 : 0), lerp(reach[j], pulled[j], pull) + (on ? -roll / D * .7 * on : 0), on) * D; curl(i, ang); }
      bars.updateMatrixWorld(true); w.copy(wristL); inHand.localToWorld(w); rig.worldToLocal(w); dir.copy(axisL); inHand.localToWorld(dir); rig.worldToLocal(dir); dir.sub(w).normalize(); arm(w, dir, elbow, b, sh);
    };
  }
  // Нерухомі деталі зливаються в одну сітку на матеріал, щоб телефон не малював сотні окремих
  function bake(root, keep) {
    root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert(), by = new Map();
    for (const o of [...root.children]) if (o.isMesh && !keep.includes(o) && !o.geometry.attributes.color && !o.material.transparent && !o.material.isShaderMaterial) { const l = by.get(o.material) || []; l.push(o); by.set(o.material, l); }
    for (const [m, l] of by) { if (l.length < 2) continue; const pos = [], nor = [], uv = [], k = new T.Matrix4(); for (const o of l) { const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry).clone().applyMatrix4(k.multiplyMatrices(inv, o.matrixWorld)); for (const [a, n] of [[pos, 'position'], [nor, 'normal'], [uv, 'uv']]) { const b = g.attributes[n].array; for (let i = 0; i < b.length; i++) a.push(b[i]); } root.remove(o); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); mesh(g, m, root); }
  }
  // ================= Дрібниці, за якими впізнають справжній мотоцикл =================
  // onto: точка на вже готовій деталі під пікселем кадру і її нормаль
  const ray = new T.Raycaster(), onto = (x, y, lift = 0) => { rig.updateMatrixWorld(true); ray.set(V(0, 0, 0), P(x, y, 1).normalize()); ray.near = .05; const h = ray.intersectObjects(rig.children, true).find(q => q.object !== glass && !q.object.material.transparent); if (!h) return null; const n = h.face.normal.clone().transformDirection(h.object.matrixWorld); if (n.dot(ray.ray.direction) > 0) n.negate(); return { p: h.point.clone().addScaledVector(n, lift), n }; };
  const fast = (x, y, r, m = M.steel) => { const q = onto(x, y); if (q) bolt(q.p, r, rig, q.n, m); }, trail = (pts, r, m) => { const l = pts.map(p => onto(p[0], p[1], r * .25)).filter(Boolean).map(q => q.p); if (l.length > 2) sweep(l, () => [r, r], m, rig, l.length * 5, 7); };
  const along2 = (a, n) => { const c = new T.CatmullRomCurve3(a.map(p => V(p[0], p[1], 0)), false, 'catmullrom', .3); return c.getPoints(n).map(p => [p.x, p.y]); };
  const seams = [], screws = [];
  for (const s of [-1, 1]) { const fx = x => s < 0 ? x : 978 - x, dy = s < 0 ? 0 : 20, k = s < 0 ? 1 : .97;
    seams.push([along2([[fx(262), 205 + dy], [fx(252), 228 + dy], [fx(260), 262 + dy], [fx(300), 256 + dy], [fx(340), 254 + dy]], 22), .0011], [along2([[fx(345), 190 + dy], [fx(352), 220 + dy], [fx(372), 250 + dy], [fx(400), 286 + dy]], 20), .0011]);
    screws.push([fx(262), 240 + dy, .0026], [fx(330), 184 + dy, .0026], [fx(384), 262 + dy, .0024], [fx(412), 296 + dy * .5, .0024]); }
  const sp = seams.map(([a, r]) => [a.map(p => onto(p[0], p[1], r * .2)).filter(Boolean).map(q => q.p), r]), sc = screws.map(([x, y, r]) => [onto(x, y), r]);
  for (const [l, r] of sp) if (l.length > 3) sweep(l, () => [r, r], M.dark, rig, l.length * 4, 7); for (const [q, r] of sc) if (q) bolt(q.p, r, rig, q.n, M.steel);
  // Траверса: стяжні гвинти, табличка з номером, насічка від фрези навколо гайки
  for (const x of [392, 410, 548, 566]) bolt(face(x, 327, .0105), .0034, bars); for (const x of [428, 532]) bolt(face(x, 348, .0105), .0026, bars, UPF, M.black);
  // Стяжки на шлангах і затискачі проводки
  for (const [x, y, d, r] of [[606, 300, .7, .0078], [630, 333, .63, .0078], [590, 305, .63, .0046], [618, 330, .58, .0046]]) { const t = mesh(new T.TorusGeometry(r, .0011, 6, 20), M.satin, rig); t.position.copy(P(x, y, d)); t.rotation.set(1.1, .7, 0); const h = rbox(.004, .004, .005, .001, M.satin, rig); h.position.copy(P(x, y, d)).add(V(.003, r, 0)); }
  hose([P(396, 330, .70), P(372, 352, .64), P(352, 352, .60), P(330, 348, .60)], .0030, M.rubber); hose([P(402, 334, .70), P(380, 360, .64), P(356, 362, .60), P(326, 356, .59)], .0022, M.rubber);
  // Бак: вузький шов по передньому краю й хромована петля кришки
  sweep(Array.from({ length: 25 }, (_, i) => tankAt(.06 + i / 24 * .88, .028, -.0002)), () => [.0009, .0009], M.dark, rig, 90, 6);

  const L = side(-1), Rr = side(1); bake(rig, [dash, glass]); bake(bars, []); for (const g of bars.children) if (g.isGroup) bake(g, []);
  // Зерно матеріалу всюди одного розміру: перепроєктовуємо UV на всіх твердих деталях
  scene.traverse(o => { if (o.isMesh && o !== glass && o.material.isMeshStandardMaterial && o.material.normalMap && !soft.includes(o.material)) o.geometry = PBR.boxUV(o.geometry, 1); });
  scene.traverse(o => { if (o.isMesh && o.material.isMeshStandardMaterial && !o.material.transparent) o.castShadow = o.receiveShadow = true; });
  const pivot = P(478, 560, .6);
  function update(s, dt) {
    const roll = s.lean, c = Math.cos(roll), n = Math.sin(roll);         // нахил відносно точки біля сидіння
    rig.rotation.z = roll; rig.position.set(pivot.x - (pivot.x * c - pivot.y * n) + s.shx, pivot.y - (pivot.x * n + pivot.y * c) + s.shy, s.shz || 0);
    rig.rotation.x = s.dive;
    bars.position.set(0, 0, 0); bars.rotation.set(0, 0, 0); const st = P(478, 340, .68), a = s.steer;
    bars.rotation.y = a; bars.position.set(st.x - (st.x * Math.cos(a) + st.z * Math.sin(a)), 0, st.z - (-st.x * Math.sin(a) + st.z * Math.cos(a)));
    L(0, s.clutch, s.clutchReady, s.body, s.head); Rr(s.throttle * .56 - .06, s.brake, s.brakeReady, s.body, s.head);
    drawDash(s); WT.value = (WT.value + dt) % 3000;
  }
  function env(renderer) {                                               // м'які відблиски від хмарного неба
    const e = new T.Scene(), m = (c, y, h) => { const k = new T.Mesh(new T.SphereGeometry(10, 24, 12, 0, 6.3, y, h), new T.MeshBasicMaterial({ color: c, side: T.BackSide })); e.add(k); };
    m(0x9a9dab, 0, 1.1); m(0x6a6d7a, 1.1, .45); m(0x15161b, 1.55, 1.6);
    const p = new T.PMREMGenerator(renderer); scene.environment = p.fromScene(e, .04).texture; p.dispose();
  }
  return { scene, update, key, detail: l => wets.forEach(([v, w]) => v.x = l > 3 ? 0 : w), env, F, GRADE, setPost, res };
})();
