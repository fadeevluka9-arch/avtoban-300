// Дорога після дощу: асфальт із камінців, калюжі та дзеркало під ними.
// Калюжі лежать у карті 16 × 480 м: її читають і шейдер (де вода), і процесор (де бризкає колесо).
const Wet = (() => {
  const T = THREE, P = 480, X0 = -6.9, W = 16, NX = 160, NZ = 4096, R = (a, b) => a + Math.random() * (b - a), ss = PBR.ss;
  const tex = (buf, w, h, f) => { const t = new T.DataTexture(buf, w, h, f); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; };

  // ---- Щебінь у бітумі: r висота, g світлість камінця, b і a нахил поверхні. Одна плитка це 0,96 м
  const chip = (() => {
    const n = 512, H = new Float32Array(n * n), G = new Float32Array(n * n), buf = new Uint8Array(n * n * 4);
    // Кожен камінець окремий: опуклий багатокутник зі своїм кольором; дрібні заповнюють щілини між великими
    const layer = (cells, fill, low) => {
      const px = new Float32Array(cells * cells), py = new Float32Array(cells * cells), sz = new Float32Array(cells * cells), cg = new Float32Array(cells * cells), tilt = new Float32Array(cells * cells);
      for (let i = 0; i < px.length; i++) { px[i] = Math.random(); py[i] = Math.random(); sz[i] = Math.random() < fill ? R(.75, 1) : 0; cg[i] = Math.random() < .09 ? R(.75, 1) : R(.26, .62); tilt[i] = R(-.3, .3); }
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const u = x / n * cells, v = y / n * cells, i = Math.floor(u), j = Math.floor(v); let a = 9, b = 9, id = 0, ox = 0;
        for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const k = (i + p + cells) % cells + (j + q + cells) % cells * cells, dx = i + p + px[k] - u, dy = j + q + py[k] - v, d = dx * dx + dy * dy; if (d < a) { b = a; a = d; id = k; ox = dx; } else if (d < b) b = d; }
        const edge = Math.sqrt(b) - Math.sqrt(a), h = sz[id] ? ss(.02, .30, edge * sz[id]) * (.82 + tilt[id] * ox) : 0, o = y * n + x; if (h * low > H[o]) { H[o] = h * low; G[o] = lerp(.17, cg[id], ss(.05, .5, h)); }
      }
    }, lerp = (a, b, t) => a + (b - a) * t;
    G.fill(.17); layer(110, .8, .55); layer(58, .62, 1);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const o = y * n + x, k = o * 4, g = Math.random() * .06; buf[k] = Math.min(255, H[o] * 235); buf[k + 1] = Math.min(255, (G[o] + g) * 255); buf[k + 2] = 127.5 + Math.max(-127, Math.min(127, (H[y * n + (x + 1) % n] - H[y * n + (x + n - 1) % n]) * 150)); buf[k + 3] = 127.5 + Math.max(-127, Math.min(127, (H[(y + 1) % n * n + x] - H[(y + n - 1) % n * n + x]) * 150)); }
    return tex(buf, n, n, T.RGBAFormat);
  })();

  // ---- Калюжі: у коліях, у просіданнях біля узбіччя й кілька широких
  const field = new Float32Array(NX * NZ), wob = Array.from({ length: 6 }, () => [R(1, 5), R(.5, 2.2), R(0, 6.3)]);
  function puddle(x, z, rx, rz) {
    const sd = R(0, 9), a = Math.ceil((rz * 1.7) / P * NZ), c = Math.round(z / P * NZ);
    for (let j = c - a; j <= c + a; j++) for (let i = 0; i < NX; i++) {
      const X = X0 + (i + .5) / NX * W - x, Z = (j / NZ * P - z); if (Math.abs(X) > rx * 1.8) continue; const t = Math.atan2(Z / rz, X / rx); let k = 1; wob.forEach(([f, , p], q) => k += .10 * Math.sin(Math.round(f) * t + p * 3 + sd * (q + 1)));
      const w = 1 + .34 * Math.sin(Z * 1.25 + sd) + .22 * Math.sin(Z * 2.9 + sd * 3) + .10 * Math.sin(Z * 6.7 + X * 5), d = Math.hypot((X + .16 * Math.sin(Z * .8 + sd * 2)) / (rx * w), Z / rz) / k + .07 * Math.sin(X * 6 + sd) * Math.sin(Z * 2.3 + sd * 2), v = Math.max(0, 1 - d * .5), o = ((j % NZ + NZ) % NZ) * NX + i; field[o] = Math.max(field[o], v);
    }
  }
  for (let z = 6; z < P; z += R(5, 13)) {
    const u = Math.random(), lane = [-3.75, 0, 3.75][Math.random() * 3 | 0];
    if (u < .55) puddle(lane + (Math.random() < .5 ? -.85 : .85) + R(-.12, .12), z, R(.28, .55), R(1.4, 5.5));
    else if (u < .78) puddle(lane + R(-.5, .5), z, R(.6, 1.35), R(1.2, 3.2));
    else if (u < .92) puddle(R(6.6, 8.3), z, R(.6, 1.3), R(2, 7));
    else puddle(-6.2 + R(-.3, .3), z, R(.35, .6), R(2, 6));
  }
  const pool = tex(Uint8Array.from(field, v => Math.min(255, v * 255)), NX, NZ, T.RedFormat); pool.wrapS = T.ClampToEdgeWrapping; pool.unpackAlignment = 1; pool.needsUpdate = true;
  // Глибина води під точкою (x, s): 0 сухо, 1 середина калюжі
  const depth = (x, s) => { const i = Math.floor((x - X0) / W * NX), j = Math.floor(((s % P + P) % P) / P * NZ); return i < 0 || i >= NX ? 0 : Math.max(0, field[j * NX + i] - .5) * 2; };

  const U = { chip: { value: chip }, pool: { value: pool }, mir: { value: null }, res: { value: new T.Vector2(1, 1) }, uRd: { value: 0 }, uRain: { value: 0 }, uBx: { value: 0 }, lamps: { value: null }, kind: { value: null }, uMir: { value: 1 } };
  const GLSL = `uniform sampler2D chip,pool,mir; uniform vec2 res; uniform float uRd,uRain,uMir,uBx; uniform vec4 lamps[7],kind[7]; varying vec3 vRd; float wet=0., damp=0., g_=0.; vec3 wNor=vec3(0.,1.,0.);
    float wh(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
    // Кола від крапель: у кожній клітинці час від часу падає одна
    vec2 rings(vec2 p, float n){ vec2 g=vec2(0.); for(int k=0;k<2;k++){ vec2 q=p*n+float(k)*vec2(3.7,8.1), c=floor(q); float t=uRain*1.5+wh(c)*9., i=floor(t), f=t-i; vec2 o=fract(q)-.5-(vec2(wh(c+i),wh(c+i+5.))-.5)*.45; float d=length(o), a=(1.-f)*(1.-f)*smoothstep(.055,.0,abs(d-f*.46))*smoothstep(.5,.35,d); g+=o/(d+.01)*a*sin((d-f*.46)*70.); } return g; }`;
  // Матеріал дороги: камінці замість гладкої плівки, вода там, де карта калюж вища за камінці
  function on(m, patch) {
    const f = m.onBeforeCompile; if (patch) m.defines = { ...m.defines, PATCH: 1 };
    m.customProgramCacheKey = () => 'wet' + (patch ? 1 : 0);
    m.onBeforeCompile = s => {
      f(s); Object.assign(s.uniforms, U);
      s.vertexShader = 'varying vec3 vRd;\n' + s.vertexShader.replace('float bd =', 'vRd = wp.xyz; float bd =');
      s.fragmentShader = GLSL + '\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
          vec2 rp=vec2(vRd.x,uRd-vRd.z); float far=length(vRd.xz), tar=0., paint=smoothstep(.40,.56,diffuseColor.r);
          #ifdef PATCH
            tar=step(vColor.r,.03); vec4 A=texture2D(chip,rp/2.+.31), B=texture2D(chip,rp.yx/4.8); float g=mix(A.g,B.g,.15); diffuseColor.rgb*=mix(mix(.22,2.9,g)*1.1,1.,tar);
          #else
            vec4 A=texture2D(chip,rp/1.2), B=texture2D(chip,rp.yx/4.8+.37); float g=mix(A.g,B.g,.22); diffuseColor.rgb*=mix(mix(.30,2.35,g),mix(.86,1.12,A.r),paint);
            float m1=texture2D(chip,rp/vec2(19.,60.)).g, m2=texture2D(chip,rp/vec2(7.,24.)).r; diffuseColor.rgb*=.84+.30*m1+.10*m2;                              // великі світліші й темніші плями
          #endif
          g_=g; float pf=texture2D(pool,vec2((vRd.x+6.9)/16.,rp.y/480.)).r, h=A.r*(1.-tar), soft=.030+far*.0011, gr=texture2D(chip,rp/vec2(2.6,3.4)).g-.4;
          pf+=gr*.05;
          wet=smoothstep(-soft,soft,pf-.5-h*.035+.012); damp=smoothstep(.16,.50,pf+gr*.16); damp*=damp*(3.-2.*damp);
          diffuseColor.rgb*=mix(1.,.60,damp); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.42,wet);
          vec2 sl=(A.ba-.5)*mix(2.2,.4,smoothstep(3.,40.,far))*(1.-tar*.8); wNor=normalize(vec3(-sl.x,1.,sl.y)); `)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(mix(.97,.80,damp),.25,wet);')
        .replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(mix(wNor,vec3(0.,1.,0.),wet),0.)).xyz);')
        .replace('#include <output_fragment>', `if(wet>.002&&uMir>.0){
            vec2 wv=vec2(wh(floor(rp*3.)),0.)*0.; vec2 rip=(rings(rp,2.2)+.7*rings(rp+5.3,4.1))*smoothstep(30.,5.,far); wv=rip*.034+vec2(sin(rp.y*3.1+rp.x*5.+uRain*2.),sin(rp.x*4.3-rp.y*2.+uRain*1.6))*.0016;
            vec3 V=normalize(vViewPosition); float c=max(0.,dot(V,normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz))), F=min(1.,.22+.85*pow(1.-c,2.3));
            vec3 r=texture2D(mir,clamp(gl_FragCoord.xy/res+wv,.002,.998)).rgb; r*=1.+dot(rip,vec2(.55,-.8)); r=max(r,0.); outgoingLight=mix(outgoingLight,r*vec3(1.12,1.14,1.17),wet*F*uMir); }

          // Світло ліхтарів тягнеться мокрою плівкою асфальту довгими м'якими смугами до нас
          { float film=(.20+.55*damp)*(1.-wet)*(.35+.9*g_); if(film>.03) for(int i=2;i<7;i+=2){ if(kind[i].x<=0.) continue; vec3 L=lamps[i].xyz; float ez=cameraPosition.y/(cameraPosition.y+L.y), mz=L.z*ez, mx=mix(cameraPosition.x,L.x,ez); float back=(vRd.z-L.z)/max(1.,-L.z); if(kind[i].y>.5||back<0.) continue; float t=clamp(vRd.z/L.z,0.,1.), ax=mix(cameraPosition.x,L.x,t), w=.55+.02*far, dx=min(abs(vRd.x-ax-.62*t),abs(vRd.x-ax+.62*t)), dz=(vRd.z-mz)/(1.5+abs(mz)*.45); outgoingLight+=vec3(1.,.075,.04)*kind[i].x*film*exp(-dx*dx/(w*w*.35))*exp(-dz*dz)*.34; } }
          // М'яка тінь під мотоциклом
          { vec2 e=(vec2(vRd.x-uBx,vRd.z+.35))/vec2(.62,1.5); outgoingLight*=1.-.55*exp(-dot(e,e)*1.3); }
          #include <output_fragment>`);
    };
    return m;
  }

  // ---- Дзеркало: той самий світ, перевернутий відносно полотна дороги й знятий тією ж камерою в малий кадр
  let rt, tick = 0; const hide = [], live = { level: 0 };
  function resize(w, h, l) { live.level = l; if (rt) rt.dispose(); const d = l > 2 ? 4 : 3; rt = new T.WebGLRenderTarget(Math.max(8, Math.round(w / d)), Math.max(8, Math.round(h / d))); U.mir.value = rt.texture; U.res.value.set(w, h); }
  function render(renderer, scene, cam, S, cars) {
    U.uRd.value = S.s % P; U.uRain.value = S.t % 600; U.uBx.value = S.x; U.lamps.value = Reflect3.lamps; U.kind.value = Reflect3.kind;
    if (live.level > 2 && tick++ % 2) return;                             // на слабкому телефоні оновлюємо через кадр
    const was = hide.map(o => o.visible), sw = []; for (const o of hide) o.visible = false;
    for (const c of cars) { sw.push([c.body.geometry, c.wall.visible, c.fine.map(o => o.visible)]); c.body.geometry = c.t.fg; c.wall.visible = c.sh.visible = false; for (const o of c.fine) o.visible = false; }
    Land.mirror(true); scene.scale.y = -1; scene.updateMatrixWorld(true);
    renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam);
    scene.scale.y = 1; scene.updateMatrixWorld(true); Land.mirror(false);
    hide.forEach((o, i) => o.visible = was[i]); cars.forEach((c, i) => { [c.body.geometry, c.wall.visible] = sw[i]; c.sh.visible = true; c.fine.forEach((o, k) => o.visible = sw[i][2][k]); });
  }
  return { on, depth, render, resize, hide, U, P };
})();
