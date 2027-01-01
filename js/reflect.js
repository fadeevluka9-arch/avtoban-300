// Живі відображення для PBR-матеріалів. Для кожного пікселя рахуємо, куди відбивається погляд, і питаємо, що там:
// хмари, ліс (він пробігає повз разом із дорогою), відбійник, асфальт із розміткою чи ліхтарі сусідніх машин.
const Reflect3 = (() => {
  const T = THREE, N = 7, lamps = Array.from({ length: N }, () => new T.Vector4()), kind = Array.from({ length: N }, () => new T.Vector4());
  const U = { rfCam: { value: new T.Matrix3() }, rfEye: { value: new T.Vector3() }, rfS: { value: 0 }, rfDim: { value: 0 }, lamps: { value: lamps }, kind: { value: kind } };
  const GLSL = `uniform mat3 rfCam; uniform vec3 rfEye; uniform float rfS,rfDim; uniform vec4 lamps[${N}],kind[${N}];
    float rh(float p){ return fract(sin(p*127.1)*43758.5453); }
    float rn(float p){ float i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(rh(i),rh(i+1.),f); }
    float rn2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); float a=i.x+i.y*57.; return mix(mix(rh(a),rh(a+1.),f.x),mix(rh(a+57.),rh(a+58.),f.x),f.y); }
    vec3 around(vec3 o, vec3 d, float r){
      float up=max(d.y,0.); vec2 q=d.xz/(up+.22); float cl=rn2(q*1.3+3.)*.6+rn2(q*3.1)*.4;
      vec3 c=mix(vec3(.60,.61,.64),vec3(.42,.43,.47),up)*(.30+1.25*mix(smoothstep(.2,.8,cl),.5,r)); c+=vec3(.25,.24,.23)*pow(max(0.,dot(d,normalize(vec3(-.35,.45,-.85)))),6.);
      float sx=d.x<0.?-15.:16.5, t=(sx-o.x)/(abs(d.x)<.004?.004*sign(sx):d.x), p=rfS-(o.z+d.z*t), y=o.y+d.y*t, w=.35+r*r*14.+t*.012;
      float h=(d.x<0.?6.:9.)+9.*rn(p*.06)+4.*rn(p*.23)+1.5*(rn(p*1.7)-.5)*(1.-r);
      c=mix(c,vec3(.020,.021,.026),smoothstep(w,-w,y-h));
      float g=d.y<-.003?-o.y/d.y:1e5; if(g<t){ vec3 e=o+d*g; float P=rfS-e.z, b=.05+r*r*1.6+g*.02, x=abs(e.x);
        c=mix(vec3(.050,.052,.064),vec3(.055,.060,.042),smoothstep(7.1-b,7.1+b,x));
        float line=smoothstep(.10+b,.0,abs(x-5.62))+smoothstep(.09+b,.0,abs(x-1.875))*mix(step(mod(P,12.),4.5),.4,r); c+=vec3(.34)*line*.12/(.12+b*.6); }
      float rx=d.x<0.?-7.9:10.2, tr=(rx-o.x)/(abs(d.x)<.004?.004*sign(rx):d.x), yr=o.y+d.y*tr, rw=.03+r*r*1.2+tr*.004; if(tr>0.) c=mix(c,vec3(.26,.27,.30),smoothstep(.17+rw,.17,abs(yr-.60))*.8/(1.+rw*4.));
      c*=1.-rfDim;
      for(int i=0;i<${N};i++){ if(kind[i].x<=0.||kind[i].z>.5) continue; vec3 v=lamps[i].xyz-o; float l=length(v)+.3, a=max(0.,dot(d,v/l)); c+=(kind[i].y>.5?vec3(.5,.55,.65)*.25:vec3(1.,.09,.05))*pow(a,mix(700.,14.,sqrt(r)))*mix(3.,.35,sqrt(r))/(1.+l*l*.012); }
      return c; }`;
  let id = 0;
  // coat: сила лакового шару; rough: множник шорсткості; bump: наскільки відблиск ламається на рельєфі; f0: відбиття прямо в лоб
  function on(m, o = {}) {
    const f = m.onBeforeCompile, u = { rfK: { value: new T.Vector4(o.coat ?? 1, o.rough ?? 1, o.bump ?? .25, o.f0 ?? .05) } }, key = 'rf' + (o.group || id++);
    m.customProgramCacheKey = () => key;
    m.onBeforeCompile = s => {
      if (f) f(s); Object.assign(s.uniforms, U, u);
      s.fragmentShader = GLSL + '\nuniform vec4 rfK;\n' + s.fragmentShader.replace('#include <output_fragment>', `{
        vec3 rN=normalize(mix(geometryNormal,normal,rfK.z)), rV=normalize(vViewPosition); if(dot(rN,rV)<0.) rN=-rN; float nv=max(dot(rN,rV),0.), rr=clamp(roughnessFactor*rfK.y,.02,1.);
        float fr=rfK.w+(1.-rfK.w)*pow(1.-nv,5.)*(1.-rr*.65); vec3 tn=mix(vec3(1.),clamp(diffuseColor.rgb*3.2,0.,1.2),metalnessFactor);
        outgoingLight+=around(rfEye-rfCam*vViewPosition,rfCam*reflect(-rV,rN),rr)*fr*rfK.x*tn; if(diffuseColor.a<1.) diffuseColor.a=min(1.,diffuseColor.a+fr*rfK.x*.8); }
        #include <output_fragment>`);
    };
    return m;
  }
  // Щокадру: де камера, де ми на дорозі й де ліхтарі найближчих машин
  function update(cam, S, cars, dim) {
    cam.updateMatrixWorld(); U.rfCam.value.setFromMatrix4(cam.matrixWorld); U.rfEye.value.copy(cam.position); U.rfS.value = S.s % 5000; U.rfDim.value = Math.min(1, dim * 1.5);
    const b = World.bend, off = d => { d = Math.max(0, d); return [(b.uK.value * .5 + b.uK1.value * d / 6) * d * d, b.uH.value * .5 * d * d]; };
    let i = 0; lamps[i].set(S.x, .85, -1.1, 0); kind[i++].set(.07, 1, 1, 0);                 // власна фара (z = 1: у відблисках її не показуємо)
    const near = cars.map(c => [c, c.s - S.s]).filter(q => q[1] > -8 && q[1] < 110).sort((p, q) => p[1] - q[1]).slice(0, 3);
    for (const [c, d] of near) for (const front of [1, 0]) { const z = d + (front ? 1 : -1) * c.d.l / 2, o = off(z); lamps[i].set(c.x + o[0], .75 + o[1], -z, 0); kind[i++].set(front ? .05 : c.acc < -1.1 ? 2.2 : 1, front, 0, 0); }
    for (; i < N; i++) kind[i].set(0, 0, 0, 0);
  }
  on(World.steel, { group: 'rail', coat: .8, rough: .5, bump: .3, f0: .25 });
  return { on, update, U, GLSL, lamps, kind, N };
})();
