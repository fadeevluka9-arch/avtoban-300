{
  const T = THREE, $ = i => document.getElementById(i), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
  const touch = matchMedia('(pointer:coarse)').matches || new URLSearchParams(location.search).has('touch');
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches ? .25 : 1;
  document.body.classList.toggle('touch', touch);
  let store = {}; try { store = JSON.parse(localStorage.getItem('autobahn300') || '{}'); } catch (e) {}
  const save = () => { try { localStorage.setItem('autobahn300', JSON.stringify(store)); } catch (e) {} };

  // ================= Фізика =================
  // Літровий спортбайк: маса з водієм 275 кг, до 14 200 об/хв, електронний обмежувач 300 км/год.
  const RED = 14200, IDLE = 1350, MASS = 275, TOP = 300 / 3.6;
  const GEAR = [0, 146, 192, 230, 262, 289, 312].map(v => v / 3.6);      // швидкість кожної передачі на 14 200 об/хв
  const CURVE = [[0, 30], [2000, 56], [4000, 78], [6000, 90], [8000, 101], [9500, 111], [11000, 114], [12500, 109], [13500, 100], [14200, 86]];
  const torque = r => { for (let i = 1; i < CURVE.length; i++) if (r <= CURVE[i][0]) { const [a, b] = CURVE[i - 1], [c, d] = CURVE[i]; return b + (d - b) * (r - a) / (c - a); } return 0; };
  const LEAN = .84;                                                      // найбільший нахил у повороті, близько 48°
  const input = { steer: 0, gas: 0, brake: 0, clutch: 0 };
  let rainT = 0, S, mode = 'menu', auto = store.auto !== false, muted = !!store.muted;
  function fresh() {
    S = { s: 0, x: 7.3, v: 0, vx: 0, gear: 1, rpm: IDLE, throttle: 0, brake: 0, clutch: 1, lean: 0, leanV: 0, leanT: 0, stepT: 0, steer: 0, steerV: 0, shiftT: 0, shiftDir: 0, cd: 0, cut: false, limT: 0, pitch: 0, pitchV: 0, t: 0, shake: 0, jolt: 0, joltV: 0, ph: 0, near: 0, combo: 0, comboT: 0, top: 0, acc: 0, crash: 0, crashV: 0, popT: 0, t100: 0, t200: 0, t300: 0, run: 0, scr: 0, eye: 0, body: 0, bar: 0, barV: 0, wet: 0, splT: 0 };
    World.resetTo(); Traffic.reset(0); Particles.reset();
  }
  function shift(dir) {
    const g = S.gear + dir; if (g < 1 || g > 6 || S.shiftT > 0 || mode !== 'ride') return;
    if (dir < 0 && S.v / GEAR[g] * RED > RED + 300) { say('Зависокі оберти для ' + g + '-ї'); return; }
    S.shiftDir = dir; S.shiftT = dir > 0 ? .17 : .22; S.next = g; Sound.shift(dir > 0, S.throttle > .5 && S.rpm > 7000);
  }
  function step(dt) {
    S.t += dt; const kmh = S.v * 3.6;
    // Права рука: газ відкривається швидко, закривається ще швидше
    const gas = input.brake > .1 ? 0 : input.gas;
    S.throttle += clamp(gas - S.throttle, -9 * dt, 5.5 * dt);
    S.brake += clamp(input.brake - S.brake, -8 * dt, 6 * dt);
    // Зчеплення: рука гравця або автоматичний дотик на час перемикання
    if (S.shiftT > 0) { S.shiftT -= dt; if (S.shiftT < .09 && S.next) { S.gear = S.next; S.next = 0; S.cd = .28; } }
    S.cd -= dt;
    const launch = S.v < 6 && S.gear === 1 && input.clutch < .1 ? clamp(1 - S.throttle * 2.4 - S.v / 6, 0, 1) : 0;
    const want = Math.max(input.clutch, S.shiftT > 0 ? 1 : 0, launch), was = S.clutch;
    S.clutch += clamp(want - S.clutch, -(S.v < 4 ? 5 : 11) * dt, 16 * dt);
    if (was < .5 && S.clutch >= .5 && input.clutch) Sound.clutch();
    const cut = S.shiftT > 0 && S.shiftDir > 0; S.cut = cut;
    // Обмежувач обертів
    S.limT -= dt; if (S.rpm > RED - 40 && S.throttle > .1) S.limT = .055;
    const lim = S.limT > 0, th = cut || lim ? 0 : S.shiftT > 0 && S.shiftDir < 0 ? .55 : S.throttle;
    const locked = S.v / GEAR[S.gear] * RED, grip = clamp(1 - S.clutch * 1.25, 0, 1);
    // Двигун крутиться вільно, коли зчеплення витиснуте
    const free = S.rpm + ((th * 34000) - (S.rpm - IDLE) * (th > .05 ? .9 : 3.4)) * dt;
    const slip = Math.max(locked, grip > 0 && S.v < 16 && S.throttle > .05 ? 2600 + S.throttle * 5200 : IDLE);
    const before = S.rpm;
    S.rpm = clamp(lerp(free, lerp(S.rpm, slip, Math.min(1, dt * 26)), grip), IDLE * .9 + Math.sin(S.t * 13) * 40, RED + 120);
    // Сили
    let f = torque(S.rpm) * th * grip * (RED * 2 * Math.PI / 60) / GEAR[S.gear] * .93;
    if (kmh > 300) f *= clamp((303 - kmh) / 3, 0, 1);
    const wheelie = MASS * 9.81 * .98; if (f > wheelie) f = wheelie;
    if (grip > .3 && before > locked + 1800 && S.v > 5) f += Math.min(900, (before - locked) * .22) * (S.throttle > .1 ? 1 : 0);
    const drag = .19 * S.v * S.v + (S.v > .2 ? 55 : 0), eng = S.throttle < .05 ? grip * (120 + 430 * S.rpm / RED) * (GEAR[3] / GEAR[S.gear]) : 0;
    const stop = S.brake * MASS * 10.2 * (S.v > .3 ? 1 : S.v / .3), prev = S.v;
    S.v = Math.max(0, S.v + (f - (S.v > .05 ? drag + eng : 0) - stop) / MASS * dt); S.acc = lerp(S.acc, (S.v - prev) / dt, Math.min(1, dt * 9));
    const hit = Land.bump(S.s, S.s + S.v * dt, S.x); S.s += S.v * dt;
    if (hit && S.v > 8) { const p = hit * Math.min(1, S.v / 70); S.joltV += p * 1.5; Sound.bump(p); }   // колесо переїхало край латки
    S.joltV += (-S.jolt * 900 - S.joltV * 22) * dt; S.jolt += S.joltV * dt;
    if (S.v > .5) S.run += dt; for (const k of [100, 200, 300]) if (!S['t' + k] && S.v * 3.6 >= k - (k === 300 ? 1.5 : 0)) { S['t' + k] = S.run; say(k === 300 ? '300 км/год!' : `0–${k} за ${S.run.toFixed(1).replace('.', ',')} с`); }
    S.top = Math.max(S.top, S.v * 3.6);
    // Автомат сам натискає зчеплення й перемикає
    if (auto && !input.clutch && S.shiftT <= 0 && S.cd <= 0 && S.clutch < .2) {
      const up = lerp(6200, 13500, Math.pow(S.throttle, .8)), down = lerp(3600, 7600, Math.max(S.throttle, S.brake * .7));
      if (S.gear < 6 && S.rpm > up && locked > up - 500) shift(1);
      else if (S.gear > 1 && locked < down && S.v / GEAR[S.gear - 1] * RED < (S.throttle > .8 ? 11800 : 10500)) shift(-1);
    }
    // Постріли у випуску на скиданні газу
    S.popT -= dt; if (S.throttle < .05 && S.rpm > 6000 && grip > .5 && S.popT < 0) { S.popT = .05 + Math.random() * .4; if (Math.random() < .6) Sound.pop(); }

    // ---- Кермування ривками: ціль змінюється короткими поштовхами, підвіска недодемпфована
    S.stepT -= dt;
    if (S.stepT < 0) {
      S.stepT = .085 + Math.random() * .075; const old = S.leanT, d = input.steer - S.leanT;
      S.leanT = Math.abs(d) < .06 ? input.steer : S.leanT + d * (.5 + Math.random() * .25);
      const jerk = S.leanT - old; S.leanV += jerk * 2.2; S.steerV -= jerk * 1.7;
      if (Math.abs(S.leanT) > .3) S.leanV += (Math.random() - .5) * .5;
    }
    const sp = clamp(S.v / 22, 0, 1), k = World.kAt(S.s), curveLean = Math.atan(S.v * S.v * k / 9.81) * .55;
    const goal = S.leanT * LEAN * sp + curveLean;
    S.leanV += ((goal - S.lean) * 120 - S.leanV * 11) * dt; S.lean += S.leanV * dt;
    S.steerV += ((-S.leanT * .035 + S.leanT * .2 * (1 - sp) - S.steer) * 210 - S.steerV * 13) * dt; S.steer += S.steerV * dt;
    // Руки повертають кермо в бік повороту: на малій швидкості сильніше, на великій трохи; на прямій дрібно підрулюють
    { const k = Math.min(1, S.v / 70), to = -S.leanT * (.21 - .085 * k) + (Math.sin(S.t * 1.7) * .6 + Math.sin(S.t * 4.3 + 1) * .4) * .011 * Math.min(1, S.v / 12); S.barV += ((to - S.bar) * 130 - S.barV * 17) * dt; S.bar += S.barV * dt; }
    S.body += (clamp((S.lean + S.leanT * .25) / LEAN, -1, 1) - S.body) * Math.min(1, dt * 5.5);          // тіло йде за мотоциклом із невеликим запізненням
    const vmax = Math.min(S.v * .4, 9.5), rel = (S.lean - curveLean) / LEAN;
    S.vx += (rel * vmax - S.vx) * Math.min(1, dt * 7);
    S.x += (S.vx - S.v * S.v * k * .1) * dt;
    S.scr -= dt;
    for (const [lim2, sg] of [[World.RAIL_L + .55, -1], [World.RAIL_R - .55, 1]]) if ((S.x - lim2) * sg > 0) {
      if (S.vx * sg > 6.2 && S.v > 30) return boom(S.v * .5);
      S.x = lim2 - sg * .03; S.vx = -sg * Math.max(1.4, Math.abs(S.vx) * .4); S.v *= 1 - Math.min(.05, dt * 6); S.leanV -= sg * 2.2; S.shake = Math.max(S.shake, .8); if (S.scr < 0) { S.scr = .13; Sound.scrape(); Particles.burst(S, S.x + sg * .42, .55, S.v, -sg, clamp(.25 + S.v / 70, 0, 1)); }
    }
    const off = S.x < -6.9 || S.x > 9.2; if (off && S.v > 3) { S.shake = Math.max(S.shake, .45); if (S.v > 25) S.v -= 7 * dt; }

    // ---- Без візора після сотні вітер сушить очі: що швидше, то скоріше вони червоніють
    { const k = S.v * 3.6; if (!visorOn && k > 100) { const was = S.eye; S.eye = Math.min(1, S.eye + dt * (.015 + .07 * (k - 100) / 200)); if (was < .35 && S.eye >= .35) say('Очі печуть, опустіть візор'); } else S.eye = Math.max(0, S.eye - dt * .14); }

    // ---- Нос угору на газі, донизу на гальмі
    const lift = f >= wheelie * .97 && S.v > 3 && S.v < 38 ? .05 : 0;
    S.pitchV += ((S.acc * .0032 + lift - S.pitch) * 90 - S.pitchV * 11) * dt; S.pitch += S.pitchV * dt;
    if (cut) S.pitchV -= dt * 2.2;
    S.shake = Math.max(0, S.shake - dt * 2.4); S.comboT -= dt; if (S.comboT < 0) S.combo = 0;

    // ---- Машини: зіткнення, проліт, «впритул»
    for (const c of Traffic.cars) {
      const dz = c.s - S.s, dx = c.x - S.x, relV = S.v - c.v, side = Math.abs(dx) - c.d.w / 2, half = c.d.l / 2;
      if (Math.abs(dz) < half + .95 && side < .36) {
        if (dz > half - .6 && relV > 5) return boom(relV);
        if (relV > 5 || Math.abs(S.vx) > 5) return boom(Math.max(12, relV));
        if (dz > half - .6) { S.v = Math.max(0, c.v - 1.5); S.shake = 1; } else { S.vx = -Math.sign(dx) * 2.4; S.leanV -= Math.sign(dx) * 2; S.shake = 1; S.x -= Math.sign(dx) * .05; }
        if (S.scr < 0) { S.scr = .3; Sound.scrape(); Particles.burst(S, S.x + Math.sign(dx) * .4, .6, S.v, -Math.sign(dx), .5); }
      }
      const edge = relV > 0 ? dz - half : -dz - half, lead = edge / Math.max(3, Math.abs(relV));
      if (Math.abs(relV) > 3 && edge > 0 && lead < .34 && !c.sounded) { c.sounded = true; Sound.pass(Math.sign(dx) || 1, relV, Math.abs(dx), c.t.kind === 'truck' || c.t.kind === 'van', lead); }
      if (relV > 0 && !c.passed && dz < 0) {
        c.passed = true;
        if (Math.abs(dx) < 5) S.shake = Math.max(S.shake, clamp(relV / 60, 0, 1) * (c.t.kind === 'truck' ? 1.1 : .5) / Math.max(1, side));
        if (side < 1.15 && relV > 11) { S.near++; S.combo++; S.comboT = 4; say(S.combo > 1 ? `Впритул ×${S.combo}` : 'Впритул'); if (Math.random() < .3) Sound.horn(Math.sign(dx)); }
      }
      if (dz > 60 || dz < -60) { c.sounded = false; if (dz > 60) c.passed = false; }
    }
  }
  function boom(rel) { if (mode !== 'ride') return; mode = 'crash'; S.crash = .0001; S.crashV = S.v; S.crashDir = Math.random() < .5 ? -1 : 1; Sound.crash(); Particles.burst(S, S.x, .5, S.v, S.crashDir, 1, 1); Particles.burst(S, S.x, .5, S.v * .85, -S.crashDir, 1, 1); sparkT = .1; release(); }
  let sparkT = 0;

  // ================= Візор шолома =================
  let visorOn = store.visor !== false, visor = visorOn ? 1 : 0;
  function setVisor(v) { visorOn = v; store.visor = v; save(); $('visor').setAttribute('aria-pressed', v); $('visor').textContent = v ? 'Підняти візор' : 'Опустити візор'; Sound.visor(!v); }

  // ================= Рендер =================
  const canvas = $('view'), renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.autoClear = false; renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true; Bike.env(renderer); Land.prepare(renderer);
  const cam = new T.PerspectiveCamera(74, 1, .3, 1800), bcam = new T.PerspectiveCamera(74, 1, .04, 5); cam.rotation.order = 'ZXY';
  // Камера гравця: висота й відстань у метрах, нахил у градусах, огляд як множник
  const VIEWS = { video: { h: 0, back: 0, tilt: 0, fov: 1 }, helmet: { h: .09, back: .05, tilt: 3, fov: .92 }, tuck: { h: -.05, back: -.06, tilt: 4, fov: .95 }, wide: { h: .06, back: .1, tilt: 0, fov: 1.2 } }, LIM = { h: [-.08, .16], back: [-.1, .14], tilt: [-10, 14], fov: [.75, 1.3] };
  const view = { ...VIEWS.video, ...((store.frame === 2 && store.view) || {}) }; for (const k in LIM) view[k] = clamp(+view[k] || 0, ...LIM[k]);
  let noMSAA = false, rt, W = 1, H = 1, pr = Math.min(devicePixelRatio || 1, touch ? 1.7 : 2), vtan = .75;
  const post = new T.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { t: { value: null }, c: { value: new T.Vector2(.5, .6) }, dp: { value: null }, vol: Haze.vol, vpx: Haze.vpx, lens: { value: new T.Vector2(1, 1) }, fw: { value: new T.Vector3(0, 0, -1) }, spin: { value: new T.Vector3() }, go: { value: 0 }, n: { value: 0 }, dim: { value: 0 } },
    vertexShader: 'varying vec2 u; void main(){u=uv; gl_Position=vec4(position.xy,0.,1.);}',
    defines: { TAPS: 12 }, fragmentShader: `varying vec2 u; ${Bike.GRADE} void main(){ gl_FragColor=vec4(graded(u),1.); }`
  });
  Bike.setPost(post.uniforms);
  // Дорогу з розмиттям малюємо після мотоцикла й лише там, де він її не закриває
  const behind = new T.ShaderMaterial({ depthWrite: false, uniforms: post.uniforms, defines: post.defines, vertexShader: 'varying vec2 u; void main(){u=uv; gl_Position=vec4(position.xy,.99999,1.);}', fragmentShader: post.fragmentShader }), wall = new T.Mesh(new T.PlaneGeometry(2, 2), behind); wall.frustumCulled = false; wall.renderOrder = 5; Bike.scene.add(wall); World.scene.environment = Bike.scene.environment;
  // Фінальний прохід: м'якість об'єктива, візор, почервонілі очі й край шолома, усе поверх мотоцикла
  const cloth = PBR.get('cloth'), lens = new T.ShaderMaterial({ depthTest: false, depthWrite: false, defines: { HELMET: 1 },
    uniforms: { s: { value: null }, fab: { value: cloth.map }, fabN: { value: cloth.normalMap }, px: { value: new T.Vector2() }, a: { value: 1 }, vis: { value: 1 }, red: { value: 0 }, wet: { value: .4 }, go: { value: 0 }, rt: { value: 0 }, n: { value: 0 }, puls: { value: 0 }, dim: post.uniforms.dim },
    vertexShader: 'varying vec2 u; void main(){u=uv; gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `varying vec2 u; uniform sampler2D s,fab,fabN; uniform vec2 px; uniform float a,vis,red,n,puls,dim,wet,go,rt;
      float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      float smax(float x,float y,float k){ float q=max(k-abs(x-y),0.)/k; return max(x,y)+q*q*k*.25; }
      float port(vec2 p){ float X=abs(p.x); return smax(smax(p.y-.90+.12*X*X*X, -p.y-mix(.90,.99,smoothstep(1.3,1.8,a))+.10*X*X+.09*exp(-p.x*p.x*9.),.34), X-.99+.05*p.y*p.y,.34); }
      // Краплі на візорі: кожна з'являється, лежить і зникає, на швидкості вітер зриває її від центру до країв
      vec3 beads(vec2 p, float n, float s){ vec2 g=p*n+s*7.3, c=floor(g); float w=h(c+s), t=rt*(.22+.2*w)+w*17., i=floor(t), f=t-i; vec2 j=vec2(h(c+i*1.7+s),h(c+i*2.3+s+4.)); if(h(c+i*.7+s+9.)>wet*.62) return vec3(0.);
        vec2 dr=normalize(c+.5-s*7.3+.001)*go*f*f*.5, o=fract(g)-.5-(j-.5)*.5-dr; float R=(.07+.17*j.x*j.y)*smoothstep(0.,.03,f)*smoothstep(1.,.75,f), l=length(o*vec2(1.,.88)); return l<R?vec3(o/R,smoothstep(R,R*.72,l)):vec3(0.); }
      void main(){ vec2 p=u*2.-1.; float r=length(p*vec2(.86,.92)), edge=smoothstep(.55,1.3,r);
        float low=mix(1.02,-1.15,vis)+.10*p.x*p.x, on=smoothstep(low-.004,low+.012,p.y); vec2 U=.5+.5*p*(1.-.07+.07*(p.x*p.x*a*a+p.y*p.y)/(a*a+1.)); vec3 B=vec3(0.); if(on>.5){ vec2 g=p*vec2(a,1.); B=beads(g,5.,1.); vec3 C=beads(g,11.,2.); if(C.z>B.z) B=C; U-=B.xy*B.z*vec2(.035,.06); }
        #define u U
        vec2 o=px*(.50+edge*(.7+red*3.)+B.z*1.5), ca=(u-.5)*(.0012+.0034*edge); vec3 k=texture2D(s,u).rgb*.28+(texture2D(s,u+o*vec2(1,.6)).rgb+texture2D(s,u+o*vec2(-.6,1)).rgb+texture2D(s,u-o*vec2(1,.6)).rgb+texture2D(s,u-o*vec2(-.6,1)).rgb)*.18;
        // Матриця екшн-камери: колір грубіший за яскравість, контури підкручені різкістю, на краях лінза розводить кольори
        { vec2 w=px*2.2; vec3 c1=texture2D(s,u+w*vec2(1,.3)).rgb,c2=texture2D(s,u+w*vec2(-.3,1)).rgb,c3=texture2D(s,u-w*vec2(1,.3)).rgb,c4=texture2D(s,u-w*vec2(-.3,1)).rgb, m=(c1+c2+c3+c4)*.25; const vec3 Y=vec3(.3,.59,.11);
          float l=dot(k,Y), lm=dot(m,Y); k=vec3(max(0.,l+clamp(l-lm,-.10,.10)*.26))+mix(k-l,m-lm,.75); k.r+=(texture2D(s,u-ca).r-texture2D(s,u+ca).r)*.5; k.b+=(texture2D(s,u+ca).b-texture2D(s,u-ca).b)*.5; k=max(k,0.); }
        // Візор: димчастий, темніший у кутах; край їде вгору, коли його піднімають
        #undef u
        k*=1.-.22*B.z*smoothstep(.55,1.,length(B.xy)); k+=B.z*.10*smoothstep(.45,.0,length(B.xy-vec2(-.35,.42)));
        float corner=smoothstep(.62,1.28,length(p*vec2(.95,.88)));
        vec3 t=k*mix(vec3(.93,.94,.97),vec3(.42,.44,.50),corner);
        t+=vec3(.026,.028,.033)*(smoothstep(.10,.0,abs(p.x*.55+p.y-.78+.25*p.x*p.x))*.8+smoothstep(.5,1.1,abs(p.x))*.5)*(1.-dim);
        t+=step(.9985,h(floor(p*vec2(a,1.)*130.)))*.05; k=mix(k,t,on); k+=exp(-pow((p.y-low)/.008,2.))*.10*(1.-smoothstep(.97,1.,vis))*smoothstep(.0,.02,vis);
        // Очі червоніють від кутів, проступають судинки
        float m=smoothstep(.62,1.35,r+.05*puls)*red; vec2 q=p*vec2(a,1.)*4.5; float w=vn(q+3.*vn(q*.6)), vein=pow(1.-abs(2.*w-1.),9.)*smoothstep(.62,1.05,r);
        k=mix(k,k*vec3(.95,.42,.38)+vec3(.34,.024,.018),m*.85); k=mix(k,vec3(.55,.03,.02),vein*red*.6);
        // Корекція кольору під фото-зразок: глибші тіні з холодним відтінком, нейтральний асфальт, теплі світлі хмари
        { float l=dot(k,vec3(.3,.59,.11)), sh=1.-smoothstep(.02,.16,l), hi=smoothstep(.60,.82,l), mid=(1.-sh)*(1.-smoothstep(.28,.5,l));
          k*=mix(1.,.62,sh*sh)*(1.+.075*hi); k*=vec3(1.)+sh*vec3(-.02,.0,.05)+mid*vec3(.035,.015,-.055)+hi*vec3(.008,-.004,.014);
          l=dot(k,vec3(.3,.59,.11)); float s=max(k.r,max(k.g,k.b))-min(k.r,min(k.g,k.b)); k=max(vec3(0.),mix(vec3(l),k,1.+.22*smoothstep(.04,.2,s))); }
        // Експозиція екшн-камери: кадр трохи темніший, тіні злипаються, небо м'яко вибите, кути притемнені
        { float vg=dot(p*vec2(.80,.72),p*vec2(.80,.72)); k*=.87*(1.-.34*smoothstep(.25,1.25,vg)); k=k*(1.+.35*k)/(1.+.42*k); k=mix(k,k*k*(3.-2.*k),.30)+vec3(.008,.009,.012); }
        #if HELMET
        float d=port(p), in_=smoothstep(-.03,.055,d); vec2 fu=p*vec2(a,1.)*2.2; vec3 N=texture2D(fabN,fu).rgb*2.-1.; vec3 f=texture2D(fab,fu).rgb;
        float lip=exp(-pow((d-.055)/.028,2.)), up=smoothstep(.3,-1.,p.y), lit=(.25+.9*up)*exp(-max(d-.03,0.)*7.)*(1.+N.x*.5*sign(-p.x)+N.y*.6);
        vec3 hel=f*vec3(.075,.077,.088)*lit+vec3(.004,.004,.006)+lip*vec3(.030,.031,.036)*(.35+up); hel*=1.-dim*.6;
        k*=1.-.30*smoothstep(-.18,.02,d); k=mix(k,hel,in_);
        #endif
        { // Шум матриці: м'які зерна, більші за піксель, сильніші в темному
          float l=dot(k,vec3(.3,.59,.11)), am=mix(.020,.009,smoothstep(.02,.45,l)); vec2 q=gl_FragCoord.xy*.62+floor(n*24.)*vec2(37.3,91.7); q=mod(q,811.); float g1=vn(q)-.5, c1=vn(q*.37+50.)-.5, c2=vn(q*.37+190.)-.5; k+=g1*am+vec3(c1,-.35*(c1+c2),c2)*am*.55; } k+=(h(gl_FragCoord.xy+n*61.)-.5)*.010; gl_FragColor=vec4(k,1.); }` });
  const BARREL = .07, ps = new T.Scene(), pc = new T.Camera(); const fsq = new T.Mesh(new T.PlaneGeometry(2, 2), post); fsq.frustumCulled = false; ps.add(fsq); let out;
  function resize() {
    const r = canvas.parentElement.getBoundingClientRect(); W = Math.max(2, r.width); H = Math.max(2, r.height);
    renderer.setPixelRatio(PR * (level > 3 ? .85 : 1)); renderer.setSize(W, H, false);
    if (rt) { rt.depthTexture.dispose(); rt.dispose(); } rt = new T.WebGLRenderTarget(Math.round(W * pr), Math.round(H * pr), { samples: noMSAA ? 0 : samples }); rt.depthTexture = new T.DepthTexture(Math.round(W * pr), Math.round(H * pr), T.UnsignedIntType); post.uniforms.t.value = rt.texture; post.uniforms.dp.value = rt.depthTexture; if (out) out.dispose(); out = new T.WebGLRenderTarget(Math.round(W * pr), Math.round(H * pr), { samples: noMSAA ? 0 : samples }); lens.uniforms.s.value = out.texture; lens.uniforms.px.value.set(1 / W, 1 / H).multiplyScalar(Math.max(.8, 1 / pr)); lens.uniforms.a.value = W / H;
    Haze.resize(W * pr, H * pr, 4); Wet.resize(Math.round(W * pr), Math.round(H * pr), level);
    Particles.U.dp.value = rt.depthTexture; Particles.U.res.value.set(Math.round(W * pr), Math.round(H * pr)); Bike.res.value.set(Math.round(W * pr), Math.round(H * pr));
    const a = W / H; vtan = (a < 1.27 ? .95 / a : .75) * view.fov / (1 - BARREL); cam.aspect = bcam.aspect = a;
    bcam.fov = 2 * Math.atan(vtan * (a < 1.27 ? 1.24 : 1)) * 57.2958; bcam.updateProjectionMatrix();
  }
  let shadeN = 0; const PR = pr, SOFT = .94; pr *= SOFT; let level = 0, samples = 4;
  function quality(l) { level = l; Bike.detail(l); pr = Math.max(.5, PR * SOFT * [1, .88, .78, .68, .58][l]); samples = [4, 4, 2, 2, 0][l]; Land.detail([105, 80, 55, 42, 30][l]); Particles.amount([1, .85, .65, .45, .28][l] * (calm < 1 ? .4 : 1)); const taps = l > 2 ? 8 : l > 0 ? 11 : 14; if (post.defines.TAPS !== taps) { post.defines.TAPS = taps; behind.needsUpdate = true; } resize(); }
  // Якість сама підлаштовується під телефон: падає, коли кадр важкий, і повертається, коли є запас. Перші секунди не рахуємо
  const Q = { skip: 90, n: 0, sum: 0, good: 0, from: -1, was: 0, ban: 0, capped: false };
  function tune(dt) {
    if (Q.skip > 0) { Q.skip--; return; } Q.sum += dt; if (++Q.n < 45) return; const avg = Q.sum / Q.n; Q.n = Q.sum = 0;
    if (Q.from >= 0 && avg > Q.was * .94) { const l = Q.from; Q.from = -1; Q.capped = true; quality(l); Q.skip = 25; return; }   // легше не стало: частоту обмежує сам телефон, тож якість повертаємо
    Q.from = -1; if (Q.capped && avg > Q.was * 1.25) Q.capped = false;
    if (avg > .0235 && level < 4 && !Q.capped) { Q.ban = Math.max(Q.ban, level + 1); Q.from = level; Q.was = avg; Q.good = 0; quality(avg > .045 ? Math.min(4, level + 2) : level + 1); Q.skip = 25; }
    else if (avg < .0178 && level > Q.ban) { if (++Q.good > 4) { Q.good = 0; quality(level - 1); Q.skip = 25; } } else Q.good = 0;
  }
  new ResizeObserver(resize).observe(canvas.parentElement); resize();

  const gl = renderer.getContext(); let checked = false;
  const back = new T.Quaternion(), was = new T.Euler();
  const PITCH = -Math.atan(61 / Bike.F);
  function render(dt) {
    const v = S.v / TOP, tm = S.t;
    // Тряска залежить від швидкості: до 80 майже тиша, зі 120 дрібне дрижання, з 200 б'є вітер, біля 300 трусить усе
    const kmh = S.v * 3.6, ramp = (a, b) => { const t = clamp((kmh - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
    const road = (.12 * ramp(15, 80) + .33 * ramp(80, 190) + .55 * ramp(180, 300)) * calm, wind = ramp(170, 300) * calm, hit = S.shake * calm;
    S.ph += dt * (5 + S.v * .13); const q = S.ph, n1 = Math.sin(q * 6.28) * .6 + Math.sin(q * 10.1 + 1) * .4, n2 = Math.sin(q * 7.4 + 2) * .6 + Math.sin(q * 11.7) * .4;
    const wave = Land.roll(S.s), gust = Math.sin(tm * 8.3) * Math.sin(tm * 3.1 + 1) + .5 * Math.sin(tm * 14.7 + 2);
    const sx = n2 * (road * .0042 + hit * .011) + gust * wind * .0065, sy = n1 * (road * .0062 + hit * .012) + wave * road * .009 + S.jolt * .42 * calm, heave = wave * road * .045 + n1 * road * .006 + S.jolt * calm;
    let roll = -S.lean * .74 + sx * .9, pitch = PITCH + S.pitch * .8 + sy, h = 1.08 - Math.abs(S.lean) * .2, bl = -S.lean * .3 + clamp(gust * wind * .004 + n2 * road * .0015, -.006, .006), cr = 0;
    const body = S.body * (calm < 1 ? .45 : 1), sway = body * .15; h -= Math.abs(body) * .07;             // голова й плечі зсуваються всередину повороту й нижче
    if (S.crash) { cr = S.crash; const q = 1 - Math.exp(-cr * 3.2); roll += S.crashDir * q * 1.35 + Math.sin(cr * 21) * .14 * Math.exp(-cr * 2.5) * calm; pitch += Math.sin(cr * 9) * .16 * Math.exp(-cr * 2) * calm; h = lerp(h, .38, q); bl += S.crashDir * q * .25; }
    const under = World.update(S.s, dt);
    Land.update(S.s); cam.position.set(S.x + S.lean * .36 + sway * 2 + gust * wind * .02 + view.h * S.lean * -.5, h + heave + view.h, view.back); pitch += view.tilt / 57.2958; cam.rotation.set(pitch, S.steer * .1 - S.vx * .006 + sx * .6, roll);
    cam.fov = 2 * Math.atan(vtan * (1 + v * v * .13 * calm)) * 57.2958; cam.updateProjectionMatrix();
    bcam.position.set(sway, view.h * Math.cos(PITCH) - view.back * Math.sin(PITCH) + Math.abs(body) * .02, view.back * Math.cos(PITCH) + view.h * Math.sin(PITCH) + Math.abs(body) * .07); bcam.rotation.set(view.tilt / 57.2958 - Math.abs(body) * .07, -body * .09, 0); bcam.fov = 2 * Math.atan(vtan * (cam.aspect < 1.27 ? 1.24 : 1) * (1 + Math.abs(body) * .10)) * 57.2958; bcam.updateProjectionMatrix();   // у повороті трохи ширше, щоб було видно лікті
    World.beam.position.x = S.x + S.lean * 6;
    const u = post.uniforms, vp = new T.Vector3(0, -Math.tan(0), -1).applyEuler(new T.Euler(-pitch, 0, 0)), t2 = Math.tan(cam.fov / 114.5916), y0 = (vp.y / -vp.z) / t2;
    u.c.value.set(.5 + y0 * Math.sin(roll) * .5 / cam.aspect, .5 + y0 * Math.cos(roll) * .5); 
    // Затвор камери 1/70 с: на 300 км/год дорога пролітає трохи більше метра, змазується лише легко
    u.lens.value.set(t2 * cam.aspect, t2); u.go.value = S.v / 70 * (calm < 1 ? .3 : 1); u.fw.value.set(0, 0, -1).applyQuaternion(back.copy(cam.quaternion).invert());
    { const e = cam.rotation, w = dt > .001 ? calm * Math.min(1, S.v / 40) / 45 / dt : 0; u.spin.value.set(clamp((e.x - was.x) * w, -.004, .004), clamp((e.y - was.y) * w, -.004, .004), clamp((e.z - was.z) * w, -.014, .014)); was.copy(e); }
    Reflect3.update(cam, S, Traffic.cars, under ? .45 : 0); Traffic.speed(S.v); Particles.update(S, Traffic.cars, under ? .45 : 0, 1.3 * 2 * Math.tan(cam.fov / 114.5916) / (H * pr), dt); S.splT -= dt; S.wet = Math.max(0, S.wet - dt * .16); if (Particles.kick) { S.wet = Math.min(1, S.wet + Particles.kick * .22); if (S.splT < 0) { S.splT = .16; Sound.splash(Particles.kick); } } u.n.value = tm % 7; u.dim.value = (under ? .45 : 0) + (cr ? clamp(cr * .5 - .1, 0, .6) : 0);
    Bike.update({ body, head: bcam.position, lean: bl, steer: S.bar + S.steer * .35 + (n2 * road * .006 + gust * wind * .005), throttle: S.throttle, brake: S.brake, brakeReady: clamp(S.brake * 6, 0, 1), clutch: S.clutch, clutchReady: clamp(.0 + S.clutch * 3, 0, 1),
      shx: clamp(n2 * road * .0011 + gust * wind * .0008 + hit * n2 * .002, -.003, .003), shy: clamp(n1 * road * .0014 + S.jolt * .05 + Math.sin(tm * 160) * S.rpm / RED * .0005 * calm, -.0035, .0035), dive: S.pitch * .22, rpm: S.rpm, kmh: S.v * 3.6, gear: S.gear, flash: S.rpm > 13100 && tm % .12 < .06 }, dt);
    Wet.render(renderer, World.scene, cam, S, Traffic.cars);
    renderer.setRenderTarget(rt); if (!checked) while (gl.getError()) ; renderer.clear(); renderer.render(World.scene, cam);
    if (!checked) { checked = true; renderer.setRenderTarget(null); if (gl.getError()) { noMSAA = true; resize(); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(World.scene, cam); } }   // якщо відеочип не вміє згладжену глибину, малюємо без згладжування
    Haze.render(renderer, rt, cam, S, u.dim.value, tm);
    shadeN = (shadeN + 1) % [1, 2, 3, 5, 8][level]; if (!shadeN) renderer.shadowMap.needsUpdate = true;
    renderer.setRenderTarget(out); renderer.clear(); renderer.render(Bike.scene, bcam); renderer.render(Particles.front, cam);
    visor += ((visorOn ? 1 : 0) - visor) * Math.min(1, dt * 9); const e = lens.uniforms; e.vis.value = Math.abs(visor - +visorOn) < .004 ? +visorOn : visor; e.red.value = S.eye * S.eye * (3 - 2 * S.eye); e.wet.value = .40 + .60 * S.wet; e.go.value = clamp(S.v / 50, 0, 1); rainT = (rainT + dt * (.35 + e.go.value * .8)) % 1000; e.rt.value = rainT; e.n.value = tm % 7; e.puls.value = Math.sin(tm * 7) * calm;
    renderer.setRenderTarget(null); fsq.material = lens; renderer.render(ps, pc);
  }

  // ================= Керування =================
  const keys = new Set(), K = { left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], gas: ['ArrowUp', 'KeyW'], brake: ['ArrowDown', 'KeyS'], clutch: ['Space'] };
  const down = n => K[n].some(k => keys.has(k)), pad = { steer: null, gas: 0, brake: 0, clutch: 0 };
  function release() { keys.clear(); Object.assign(pad, { steer: null, gas: 0, brake: 0, clutch: 0 }); document.querySelectorAll('.on').forEach(e => e.classList.remove('on')); $('knob').style.transform = ''; }
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (mode === 'ride' && (e.code === 'Space' || e.code.startsWith('Arrow'))) e.preventDefault();
    if (e.repeat) return; keys.add(e.code);
    if (e.code === 'KeyE') shift(1); if (e.code === 'KeyQ') shift(-1);
    if (e.code === 'KeyM') toggleMute(); if (e.code === 'KeyH') setVisor(!visorOn); if (e.code === 'KeyT') setAuto(!auto);
    if (!$('cam').hidden) { if (['Escape', 'Enter', 'KeyC'].includes(e.code) && document.activeElement?.tagName !== 'BUTTON') camClose(); return; }
    if (e.code === 'KeyC' && mode !== 'crash') return camOpen();
    if (e.code === 'KeyV') { const n = Object.keys(VIEWS), i = n.findIndex(k => VIEWS[k].h === view.h && VIEWS[k].fov === view.fov); camSet(VIEWS[n[(i + 1) % n.length]]); }
    if (e.code === 'KeyP' || e.code === 'Escape') mode === 'ride' ? pause() : mode === 'pause' && go();
    if (e.code === 'Enter' && mode !== 'ride' && document.activeElement?.tagName !== 'BUTTON') $('go').click();
  });
  addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', release);
  function hold(id, set) {
    const el = $(id); let pid = null;
    const f = e => { const r = el.getBoundingClientRect(); set((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); };
    el.addEventListener('pointerdown', e => { e.preventDefault(); pid = e.pointerId; try { el.setPointerCapture(pid); } catch (x) {} el.classList.add('on'); f(e); });
    el.addEventListener('pointermove', e => { if (e.pointerId === pid) f(e); });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, e => { if (e.pointerId === pid) { pid = null; el.classList.remove('on'); set(null); } });
  }
  hold('steer', x => { pad.steer = x === null ? null : clamp((x - .5) * 2.6, -1, 1); $('knob').style.transform = x === null ? '' : `translateX(${pad.steer * 100}%)`; });
  hold('gas', (x, y) => pad.gas = x === null ? 0 : clamp(1.35 - y * 1.05, .3, 1));
  hold('brake', x => pad.brake = x === null ? 0 : 1);
  hold('clutch', x => pad.clutch = x === null ? 0 : 1);
  $('up').addEventListener('pointerdown', e => { e.preventDefault(); shift(1); }); $('dn').addEventListener('pointerdown', e => { e.preventDefault(); shift(-1); });
  for (const n of ['touchmove', 'contextmenu', 'gesturestart', 'dblclick']) document.addEventListener(n, e => { if (mode === 'ride') e.preventDefault(); }, { passive: false });
  function read() {
    input.steer = pad.steer !== null ? pad.steer : (down('right') ? 1 : 0) - (down('left') ? 1 : 0);
    input.gas = Math.max(pad.gas, down('gas') ? 1 : 0); input.brake = Math.max(pad.brake, down('brake') ? 1 : 0); input.clutch = Math.max(pad.clutch, down('clutch') ? 1 : 0);
  }

  // ================= Екрани =================
  let sayT = 0; function say(t) { const e = $('say'); e.textContent = t; e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop'); sayT = 1.6; }
  const km = m => (m / 1000).toFixed(1).replace('.', ',');
  function best() { $('best').textContent = store.km ? `Рекорд: ${km(store.km)} км, ${Math.round(store.top)} км/год` : 'Рекорду ще немає'; }
  function screen(title, text, btn) { $('title').textContent = title; $('text').textContent = text; $('go').textContent = btn; best(); $('menu').hidden = false; document.body.classList.remove('riding'); }
  function go() {
    Sound.init(); Sound.pause(false); Sound.mute(muted);
    if (mode === 'over' || mode === 'menu') { fresh(); if (mode === 'menu') say(touch ? 'Тримайте «Газ»' : 'Тримайте W'); }
    mode = 'ride'; release(); $('menu').hidden = true; document.body.classList.add('riding'); $('go').blur();
  }
  function pause() { mode = 'pause'; release(); Sound.pause(true); screen('Пауза', 'Мотоцикл чекає на вас.', 'Їхати далі'); }
  function over() {
    mode = 'over'; store.km = Math.max(store.km || 0, S.s); store.top = Math.max(store.top || 0, S.top); save();
    screen('Аварія', `Ви проїхали ${km(S.s)} км і розігнались до ${Math.round(S.top)} км/год. Обгонів впритул: ${S.near}.`, 'Ще раз');
  }
  function setAuto(a) { auto = a; store.auto = a; save(); $('auto').setAttribute('aria-pressed', !a); $('auto').textContent = a ? 'Передачі: автомат' : 'Передачі: вручну'; document.body.classList.toggle('manual', !a); if (mode === 'ride') say(a ? 'Автомат' : 'Вручну'); }
  function toggleMute() { muted = !muted; store.muted = muted; save(); Sound.mute(muted); $('mute').textContent = muted ? 'Звук: вимк.' : 'Звук: увімк.'; }
  // Регулятор камери
  const camShow = () => { for (const k in LIM) { $('c-' + k).value = view[k]; } $('v-h').textContent = Math.round(view.h * 100) + ' см'; $('v-back').textContent = Math.round(view.back * 100) + ' см'; $('v-tilt').textContent = Math.round(view.tilt) + '°'; $('v-fov').textContent = Math.round(view.fov * 100) + ' %'; for (const b of document.querySelectorAll('[data-view]')) b.setAttribute('aria-pressed', Object.entries(VIEWS[b.dataset.view]).every(([k, v]) => Math.abs(v - view[k]) < .004)); };
  const camSet = o => { Object.assign(view, o); store.view = { ...view }; store.frame = 2; save(); camShow(); resize(); };
  let camFrom = '';
  function camOpen() { camFrom = mode; if (mode === 'ride') { mode = 'pause'; release(); Sound.pause(true); } $('menu').hidden = true; $('cam').hidden = false; document.body.classList.add('tuning'); camShow(); }
  function camClose() { $('cam').hidden = true; document.body.classList.remove('tuning'); if (camFrom === 'ride') go(); else $('menu').hidden = false; }
  for (const k in LIM) { const e = $('c-' + k); [e.min, e.max] = LIM[k]; e.step = k === 'tilt' ? 1 : .01; e.addEventListener('input', () => camSet({ [k]: +e.value })); }
  for (const b of document.querySelectorAll('[data-view]')) b.addEventListener('click', () => camSet(VIEWS[b.dataset.view]));
  $('camera').addEventListener('click', camOpen); $('camera2').addEventListener('click', camOpen); $('camok').addEventListener('click', camClose); camShow();
  $('visor').addEventListener('click', () => { setVisor(!visorOn); $('visor').blur(); }); setVisor(visorOn); $('go').addEventListener('click', go); $('auto').addEventListener('click', () => setAuto(!auto)); $('pause').addEventListener('click', pause);
  $('mute').addEventListener('click', toggleMute); muted = !muted; toggleMute(); setAuto(auto);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (mode === 'ride') pause(); else Sound.pause(true); } });

  // ================= Цикл =================
  fresh(); best();
  let last = 0, acc = 0, hud = 0, slow = 0, frames = 0;
  function tick(now) {
    requestAnimationFrame(tick);
    const real = (now - last) / 1000, dt = clamp(real, 0, .1); last = now;
    if (mode === 'pause') { if (!$('cam').hidden) render(0); return; }
    read();
    if (mode === 'ride') { acc += dt; while (acc > 1 / 120 && mode === 'ride') { step(1 / 120); acc -= 1 / 120; } }
    else if (mode === 'crash') { S.t += dt; S.crash += dt; S.v *= Math.exp(-dt * 1.7); S.s += S.v * dt; S.rpm = lerp(S.rpm, 900, dt * 3); S.throttle = 0; S.x = clamp(S.x + S.crashDir * S.v * .04 * dt, -8, 10); sparkT -= dt; if (sparkT < 0 && S.v > 4) { sparkT = .09; Particles.burst(S, S.x + S.crashDir * .5, .08, S.v, S.crashDir * (Math.random() < .5 ? 1 : -.4), clamp(S.v / 35, .3, 1), 1); } if (S.crash > 2.3) over(); }
    else { S.t += dt; Traffic.warm(); }
    Traffic.update(dt, S);
    Sound.update(S.rpm, S.shiftT > 0 && S.shiftDir < 0 ? .7 : S.throttle, S.v, S.cut || S.limT > .02, mode === 'ride');
    render(dt);
    if ((hud += dt) > .06) { hud = 0; $('kmh').textContent = Math.round(S.v * 3.6); $('gear').textContent = S.gear; $('rpm').style.transform = `scaleX(${S.rpm / RED})`; $('rpm').className = S.rpm > 13000 ? 'hot' : ''; $('dist').textContent = km(S.s) + ' км'; $('nears').textContent = S.near ? 'впритул: ' + S.near : ''; }
    // Плавність важливіша за чіткість: якщо кадри повільні, сходинка вниз (роздільність, дзеркала, далекі дерева, згладжування)
    if (mode === 'ride' && real < .5) tune(real);
  }
  requestAnimationFrame(t => { last = t; tick(t); });
  $('load').hidden = true; $('go').disabled = false;
  window.__game = { get S() { return S; }, get mode() { return mode; }, input, step, Traffic, Land, renderer, render, lens, setVisor, quality, get level() { return level; } };
}
