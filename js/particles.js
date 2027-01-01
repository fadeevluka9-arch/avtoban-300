// GPU-частинки. Процесор лише передає час, пройдену дорогу, найближчі машини та спалахи іскор,
// а місце, політ, відскоки й згасання кожної частинки відеокарта рахує сама у вершинному шейдері.
const Particles = (() => {
  const T = THREE, CARS = 6, BURSTS = 8, POOLS = 24;
  const v4 = n => Array.from({ length: n }, () => new T.Vector4()), car = v4(CARS), carB = v4(CARS), hit = v4(BURSTS), hitB = v4(BURSTS), wat = v4(POOLS), watB = v4(POOLS);
  const U = { ...World.bend, uT: { value: 0 }, uS: { value: 0 }, uV: { value: 0 }, uVx: { value: 0 }, uX: { value: 0 }, uDim: { value: 0 }, uPx: { value: .002 }, car: { value: car }, carB: { value: carB }, hit: { value: hit }, hitB: { value: hitB }, wat: { value: wat }, watB: { value: watB }, dp: { value: null }, res: { value: new T.Vector2(1, 1) } };
  const HEAD = `attribute vec4 seed; varying vec2 q; varying vec4 col; varying float dist; uniform float uK,uK1,uH,uT,uS,uV,uVx,uX,uDim,uPx; uniform vec4 car[${CARS}],carB[${CARS}],hit[${BURSTS}],hitB[${BURSTS}],wat[${POOLS}],watB[${POOLS}];
    vec4 eye(vec3 p){ float d=max(0.,-p.z); p.x+=(uK*.5+uK1*d/6.)*d*d; p.y+=uH*.5*d*d; return modelViewMatrix*vec4(p,1.); }
    // Смужка між двома точками польоту: саме так камера бачить дрібку, поки відкритий затвор
    void streak(vec3 a, vec3 b, float w, vec4 c){ vec4 A=eye(a), B=eye(b); if(A.z>-.32){ col=vec4(0.); gl_Position=vec4(0.,0.,2.,1.); return; }
      if(B.z>-.32) B=mix(A,B,(-.32-A.z)/(B.z-A.z)); vec2 d=B.xy/-B.z-A.xy/-A.z; float l=length(d); d=l>1e-5?d/l:vec2(0.,1.); vec4 P=mix(A,B,position.y+.5); float px=-P.z*uPx, W=max(w,px);
      P.xy+=vec2(-d.y,d.x)*position.x*W+d*(position.y)*W; col=vec4(c.rgb,c.a*min(1.,w/W*1.6)); dist=-P.z; gl_Position=projectionMatrix*P; gl_Position.z=gl_Position.w*.99995; }
    float lit(vec3 p){ vec3 r=p-vec3(uX,.85,-1.); float l=length(r); return smoothstep(.90,.995,-r.z/l)*30./(30.+l*l*.12); }`;
  const KIND = {
    // Морось, пил і мошки, що летять назустріч
    air: { n: 1500, front: true, add: false, frag: 'float a=smoothstep(.5,.1,abs(q.x))*smoothstep(.5,.25,abs(q.y));', vert: `
      float L=52., fly=step(.93,seed.w); vec3 p; p.z=mod(seed.z*L+uS,L)-L+1.5; p.x=uX+mod(seed.x*26.-uX,26.)-13.; p.y=.12+pow(seed.y,1.3)*5.2;
      p.x+=.25*sin(uT*(1.+seed.w*2.)+seed.z*40.); p.y+=.10*sin(uT*1.7+seed.x*50.); p.y-=fract(uT*.12+seed.w*7.)*.35*(1.-fly);
      float sh=1./85.; vec3 b=p+vec3(-uVx*sh,.0,uV*sh); float d=-p.z, k=smoothstep(L-2.,L*.55,d)*smoothstep(.4,2.2,d)*(.16+.84*smoothstep(10.,60.,uV));
      vec3 c=mix(vec3(.95,.98,1.05),vec3(.05,.05,.055),fly)*(1.+1.5*lit(p)*(1.-fly)); streak(p,b,mix(.011,.018,fly),vec4(c*(1.-uDim),k*mix(.50,.75,fly)));` },
    // Взвесь і пил із-під коліс машин: клуби ростуть, крутяться й тануть
    mist: { n: 330, add: false, frag: 'vec2 z=q*2.; float r=dot(z,z), n=.62+.38*sin(q.x*7.+col.a*60.+sin(q.y*9.)*1.5)*sin(q.y*6.+q.x*3.); float a=exp(-r*2.6)*smoothstep(1.,.55,r)*n;', vert: `
      int i=int(seed.w*${CARS}.); vec4 c=vec4(0.), e=vec4(0.); for(int k=0;k<${CARS};k++) if(k==i){ c=car[k]; e=carB[k]; }
      float life=mix(.7,1.5,seed.x), a=fract(uT/life+seed.y*7.+seed.x*3.), t=a*life, s=c.w, big=e.y, side=seed.z<.5?-1.:1., rnd=fract(seed.z*17.3), far=max(-c.z,0.);
      float back=s*(t-(1.-exp(-2.2*t))/2.2*.55); vec3 p=vec3(c.x+side*e.x*(.42+.10*rnd)+(rnd-.5)*t*1.6*big, .12+t*(.45+.8*rnd)*big, c.z+back);
      p.x+=sin(t*5.+seed.y*30.)*.22*t; float R=(.22+1.35*pow(a,.7))*mix(.8,1.25,rnd)*(.7+.4*big);
      vec4 m=eye(p); float ang=seed.y*6.28+t*(rnd-.5)*3., C=cos(ang), N=sin(ang); m.xy+=mat2(C,N,-N,C)*position.xy*R*2.;
      float k=smoothstep(0.,.12,a)*pow(1.-a,1.5)*smoothstep(9.,34.,s)*smoothstep(1.2,5.,-m.z)*smoothstep(150.,60.,far)*(.55+.45*big);
      vec3 g=vec3(.50,.52,.58)*(1.+.9*lit(p)); g=mix(g,vec3(.85,.10,.07),exp(-back*.9)*(.35+.4*e.z)); col=vec4(g*(1.-uDim),k*.50); gl_Position=k>0.?projectionMatrix*m:vec4(0.,0.,2.,1.);` },
    // Сухе листя й дрібне сміття: лежить обабіч, а поруч із машинами його підхоплює
    leaf: { n: 150, add: false, frag: 'float w=.46*sqrt(max(0.,1.-4.*q.y*q.y)); float a=smoothstep(w,w-.09,abs(q.x))*(1.-.45*smoothstep(.05,.0,abs(q.x)));', vert: `
      float L=80.; vec3 p; p.z=mod(seed.z*L+uS,L)-L+1.; float side=seed.x<.5?-1.:1., edge=fract(seed.x*13.7); p.x=mix(side<0.?-6.6-edge*2.4:7.2+edge*3., (edge-.5)*13., step(.55,seed.w));
      float wake=.25*smoothstep(15.,60.,uV)*exp(-abs(p.x-uX)*.5)*smoothstep(-6.,0.,p.z); for(int k=0;k<${CARS};k++){ float dz=p.z-car[k].z; wake+=smoothstep(15.,35.,car[k].w)*exp(-abs(p.x-car[k].x)*.55)*smoothstep(-1.,2.,dz)*exp(-max(dz,0.)*.09)*carB[k].y; }
      wake=min(wake,1.6); float ph=uT*(3.+seed.y*5.)+seed.y*60.; p.y=.03+wake*(.35+.55*seed.y)*(1.+.5*sin(ph)); p.x+=wake*.5*sin(ph*.7+seed.z*9.);
      float s=.028+.040*fract(seed.y*9.1), a=ph*wake*1.4+seed.y*6.28, b=1.45*(1.-min(1.,wake*1.5))+ph*1.1*min(1.,wake); vec2 o=mat2(cos(a),sin(a),-sin(a),cos(a))*position.xy*s*2.; p+=vec3(o.x,o.y*cos(b),o.y*sin(b));
      vec3 c=mix(vec3(.17,.10,.045),vec3(.075,.062,.05),fract(seed.y*5.3)); col=vec4(c*(1.+.9*lit(p))*(.65+.35*abs(cos(b)))*(1.-uDim),smoothstep(L,L*.6,-p.z)*.95); gl_Position=projectionMatrix*eye(p); if(p.z>-.6) gl_Position=vec4(0.,0.,2.,1.);` },
    // Іскри: летять уперед разом із мотоциклом, падають і відскакують від асфальту
    spark: { n: 1200, front: true, add: false, frag: 'float a=smoothstep(.5,.0,abs(q.x))*smoothstep(.5,.2,abs(q.y));', vert: `
      int i=int(seed.w*${BURSTS}.); vec4 h=vec4(0.), e=vec4(0.); for(int k=0;k<${BURSTS};k++) if(k==i){ h=hit[k]; e=hitB[k]; }
      float t=h.w-seed.z*.07, life=.35+.75*seed.x; if(t<0.||t>life||fract(seed.w*${BURSTS}.)>e.z){ col=vec4(0.); gl_Position=vec4(0.,0.,2.,1.); return; }
      vec3 v=vec3(e.y*(1.2+4.5*seed.y)+(seed.z-.5)*(3.+9.*e.w), (.6+4.2*fract(seed.y*11.3))*(1.+.7*e.w), -e.x*mix(.88,1.22,fract(seed.x*7.7))-2.);
      #define FLY(T) vec3(h.x+v.x*(T), abs(h.y+v.y*(T)-4.9*(T)*(T))*mix(1.,.45,step(h.y+v.y*(T)-4.9*(T)*(T),0.)), h.z+v.z*(1.-exp(-.5*(T)))/.5)
      vec3 p=FLY(t), b=FLY(max(0.,t-.030)); b.z-=uV*.030; float f=1.-t/life; streak(p,b,.011,vec4(mix(vec3(.95,.24,.04),vec3(1.05,.66,.24),f*f)*1.25,f*(1.5-.4*fract(uT*31.+seed.x*9.))));` },
    // Невеликий дощ: краплі падають, а швидкість мотоцикла кладе їх назустріч
    rain: { n: 1100, front: true, frag: 'float a=smoothstep(.5,.0,abs(q.x))*smoothstep(.5,.15,abs(q.y));', vert: `
      float L=26., H=6.; vec3 p; p.z=mod(seed.z*L+uS,L)-L+.6; p.x=uX+mod(seed.x*18.-uX,18.)-9.; p.y=mod(seed.y*H-uT*8.,H); float sh=1./46.; vec3 b=p+vec3(-uVx,-8.,uV)*sh; if(b.y<0.) b=mix(p,b,p.y/(p.y-b.y));
      float d=-p.z, k=smoothstep(L,L*.6,d)*smoothstep(.5,2.,d)*mix(.50,.30,smoothstep(20.,70.,uV)); streak(p,b,.0065,vec4(vec3(.80,.84,.92)*(1.+1.1*lit(p))*(1.-uDim),k*(1.-uDim)));` },
    // Сплески від крапель на асфальті: коротка корона в новому місці щоразу
    plop: { n: 700, front: true, frag: 'float a=smoothstep(.5,.1,abs(q.x))*smoothstep(.5,.2,abs(q.y));', vert: `
      float g=floor(seed.w*140.), k=uT*2.6+fract(g*.618)*9., i=floor(k), f=(k-i)*3., L=20.; vec2 r=fract(sin(vec2(g*12.99+i*7.23,g*78.2+i*3.71))*43758.5); vec3 p=vec3(uX+mod(r.x*14.-uX,14.)-7.,.01,mod(r.y*L+uS,L)-L+.2);
      float an=seed.x*6.283, u=f*.16; vec3 v=vec3(cos(an)*.55,1.0+.5*seed.y,sin(an)*.55), a=p+v*u-vec3(0.,4.9*u*u,0.), b=p+v*(u+.035)-vec3(0.,4.9*(u+.035)*(u+.035),0.);
      float on=f<1.&&p.x>-6.7&&p.x<9.?1.:0.; streak(a,b,.006,vec4(vec3(.78,.83,.92)*(1.-uDim),on*(1.-f)*.75*smoothstep(38.,12.,uV)));` },
    // Бризки з калюж: окремі краплі віялом і м'яка водяна завіса за колесом
    drop: { n: 3000, front: true, frag: 'float a=smoothstep(.5,.0,abs(q.x))*smoothstep(.5,.15,abs(q.y));', vert: `
      int i=int(seed.w*${POOLS}.); vec4 h=wat[i], e=watB[i]; float t=h.w-seed.z*.05, life=.30+.55*seed.x; if(t<0.||t>life||fract(seed.w*${POOLS}.)>e.z+.25){ col=vec4(0.); gl_Position=vec4(0.,0.,2.,1.); return; }
      float side=fract(seed.x*31.7)<.5+.5*e.y?1.:-1., w=fract(seed.y*17.9); vec3 v=vec3(side*(1.0+6.6*w*sqrt(w))*e.w, (1.2+4.3*fract(seed.y*7.3))*e.w, -e.x*mix(.86,1.06,fract(seed.z*23.1)));
      #define WAY(T) vec3(h.x+side*.06+v.x*(1.-exp(-1.6*(T)))/1.6, max(.01,h.y+v.y*(T)-4.9*(T)*(T)), h.z+v.z*(1.-exp(-.9*(T)))/.9)
      vec3 p=WAY(t), b=WAY(t+.020); b.z+=uV*.020; float f=1.-t/life; streak(p,b,mix(.010,.034,seed.x*seed.y),vec4(vec3(.80,.85,.93)*(1.+.8*lit(p))*(1.-uDim),min(1.,f*1.8)*.95));` },
    spray: { n: 640, front: true, frag: 'vec2 z=q*2.; float r=dot(z,z); float n=.45+.55*sin(q.x*19.+col.a*40.+sin(q.y*13.)*1.3)*sin(q.y*17.+q.x*9.); float a=exp(-r*2.4)*smoothstep(1.,.5,r)*n;', vert: `
      int i=int(seed.w*${POOLS}.); vec4 h=wat[i], e=watB[i]; float t=h.w-seed.z*.05, life=.35+.45*seed.x; col=vec4(0.); gl_Position=vec4(0.,0.,2.,1.); if(t>0.&&t<life){
      float side=fract(seed.x*31.7)<.5+.5*e.y?1.:-1.; vec3 v=vec3(side*(1.0+5.2*seed.y)*e.w,(1.0+3.0*fract(seed.y*7.3))*e.w,-e.x*mix(.80,1.02,fract(seed.z*23.1))), p=vec3(h.x+side*.08+v.x*(1.-exp(-2.*t))/2.,h.y+v.y*t-3.*t*t+.05,h.z+v.z*(1.-exp(-1.2*t))/1.2);
      vec4 m=eye(p); float a=t/life, R=(.14+.95*sqrt(a))*e.w*.85, C=cos(seed.y*6.28), N=sin(seed.y*6.28); m.xy+=mat2(C,N,-N,C)*position.xy*R*2.; dist=-m.z;
      col=vec4(vec3(.50,.54,.61)*(1.+.8*lit(p))*(1.-uDim),(1.-a)*(1.-a)*.50*(.3+.7*e.z)*smoothstep(.6,1.8,-m.z)); gl_Position=projectionMatrix*m; } gl_Position.z=gl_Position.w*.99995; if(col.a<=0.) gl_Position=vec4(0.,0.,2.,1.);` },
  };
  // Морось та іскри малюємо вже поверх розмитої дороги: вони самі смужки, вдруге розмивати їх не треба
  const front = new T.Scene(), group = new T.Group(), sets = [];
  for (const k in KIND) {
    const o = KIND[k], g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('seed', new T.InstancedBufferAttribute(Float32Array.from({ length: o.n * 4 }, () => Math.random() * .9999), 4)); g.instanceCount = o.n;
    // Альфа кадру зайнята швидкістю машин для розмиття, тому частинки змішують лише колір
    const m = new T.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.SrcAlphaFactor, blendDst: o.add ? T.OneFactor : T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
      vertexShader: HEAD + `\nvoid main(){ q=position.xy; dist=0.; ${o.vert} }`, fragmentShader: `varying vec2 q; varying vec4 col; varying float dist; uniform sampler2D dp; uniform vec2 res; void main(){ ${o.frag} ${o.front ? 'a*=smoothstep(0.,.4,540./(1800.-texture2D(dp,gl_FragCoord.xy/res).x*1799.7)-dist+.2); gl_FragColor=vec4(pow(col.rgb,vec3(1.6))*1.55,clamp(a*col.a,0.,1.));' : 'gl_FragColor=vec4(col.rgb,clamp(a*col.a,0.,1.));'} }` });
    const me = new T.Mesh(g, m); me.frustumCulled = false; me.renderOrder = k === 'mist' ? 6 : 7; (o.front ? front : group).add(me); sets.push([k, g, o.n, me]);
  }
  World.scene.add(group); Wet.hide.push(group);
  const live = Array.from({ length: BURSTS }, () => ({ t: 99 })); let next = 0;
  // x, y: де іскрить; v: швидкість; dir: куди відлітає (-1 ліворуч, 1 праворуч); power 0..1
  function burst(S, x, y, v, dir, power, wide = 0) { Object.assign(live[next], { t: 0, x, y, s: S.s + 1.7 + wide * 1.6, v, dir, power, wide }); next = (next + 1) % BURSTS; }
  // Вода з калюж. x: колесо, s: місце на дорозі, v: швидкість колеса, side: -1..1 куди більше летить, power 0..1, size: розмах
  const pools = Array.from({ length: POOLS }, () => ({ t: 99 })), cool = new WeakMap(); let turn = 0, bikeT = 0, bikeS = 0, kick = 0;
  function splash(x, s, v, side, power, size) { Object.assign(pools[turn], { t: 0, x, s, v, side, power, size }); turn = (turn + 1) % POOLS; }
  // Найглибша вода, через яку колесо проїхало за цей кадр
  const through = (x, a, b) => { let d = 0; for (let i = 0; i <= 4; i++) d = Math.max(d, Wet.depth(x, a + (b - a) * i / 4)); return d; };
  function water(S, near, dt) {
    bikeT -= dt; kick = 0; const front = S.s + 1.0;
    if (Math.abs(front - bikeS) < 12 && S.v > 2.5) { const d = through(S.x, bikeS, front); if (d > .02 && bikeT < 0) { const p = Math.min(1, S.v / 28); bikeT = .045; kick = p * (.4 + .6 * Math.min(1, d * 2)); splash(S.x, S.s + 2.3 + S.v * .012, S.v * .98, 0, .25 + .75 * p, .45 + .65 * p); } }
    bikeS = front;
    for (const [c, d] of near) { if (d > 90 || c.v < 4) continue; let w = cool.get(c); if (!w) cool.set(c, w = { t: 0, s: 0, k: 0 }); w.t -= dt; const s = c.s - c.d.l / 2 + .8, was = w.s; w.s = s; if (Math.abs(s - was) > 12 || w.t > 0) continue;
      for (const q of [-1, 1]) { const x = c.x + q * c.d.w * .41; if (through(x, was, s) > .02) { const p = Math.min(1, c.v / 28), big = c.t.kind === 'truck' ? 1.45 : c.t.kind === 'van' ? 1.2 : 1; w.t = .07; splash(x, s - .3, c.v * .74, q * .6, .3 + .7 * p, (.65 + .65 * p) * big); } } }
    let any = false; for (let i = 0; i < POOLS; i++) { const b = pools[i]; b.t += dt; if (b.t < .95) { any = true; wat[i].set(b.x, .05, -(b.s - S.s), b.t); watB[i].set(b.v, b.side, b.power, b.size); } else wat[i].w = -1; }
    sets[6][3].visible = sets[7][3].visible = any; sets[5][3].visible = S.v < 38;
  }
  let share = 1; const amount = k => { share = k; for (const [, g, n] of sets) g.instanceCount = Math.max(1, Math.round(n * k)); };
  function update(S, cars, dim, px, dt) {
    U.uT.value = S.t % 900; U.uS.value = S.s % 4160; U.uV.value = S.v; U.uVx.value = S.vx; U.uX.value = S.x; U.uDim.value = Math.min(1, dim * 1.5); U.uPx.value = px;   // 4160 ділиться і на 52, і на 80: без стрибків
    const near = cars.map(c => [c, c.s - S.s]).filter(p => p[1] > -4 && p[1] < 150).sort((a, b) => a[1] - b[1]).slice(0, CARS);
    for (let i = 0; i < CARS; i++) { const n = near[i]; if (!n) { car[i].set(0, 0, -999, 0); carB[i].set(0, 0, 0, 0); continue; } const [c, d] = n; car[i].set(c.x, 0, -(d - c.d.l / 2), c.v); carB[i].set(c.d.w, c.t.kind === 'truck' ? 1.7 : c.t.kind === 'van' ? 1.2 : .9, c.acc < -1.1 ? 1 : 0, 0); }
    water(S, near, dt);
    let any = false; for (let i = 0; i < BURSTS; i++) { const b = live[i]; b.t += dt; if (b.t < 1.1) { any = true; hit[i].set(b.x, b.y, -(b.s - S.s), b.t); hitB[i].set(b.v, b.dir, b.power, b.wide); } else hit[i].w = -1; }
    sets[3][3].visible = any;
  }
  return { front, U, update, burst, amount, group, sets, splash, get kick() { return kick; }, reset: () => { live.forEach(b => b.t = 99); pools.forEach(b => b.t = 99); }, get share() { return share; } };
})();
