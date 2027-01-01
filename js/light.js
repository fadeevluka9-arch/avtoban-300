// Об'ємне світло: промені фар і світіння ліхтарів у дрібній мряці та світло неба, що пробивається крізь ліс.
// Рахується в маленькому кадрі кроками вздовж погляду до першої перешкоди, потім розмито лягає на картинку.
const Haze = (() => {
  const T = THREE, { N, lamps, kind } = Reflect3;
  const mat = new T.ShaderMaterial({ depthTest: false, depthWrite: false, defines: { N, STEPS: 14 },
    uniforms: { t: { value: null }, dp: { value: null }, lens: { value: new T.Vector2() }, rot: { value: new T.Matrix3() }, eye: { value: new T.Vector3() }, lamps: { value: lamps }, kind: { value: kind }, sun: { value: new T.Vector3() }, s: { value: 0 }, n: { value: 0 }, sky: { value: 1 } },
    vertexShader: 'varying vec2 u; void main(){u=uv; gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `varying vec2 u; uniform sampler2D t,dp; uniform vec2 lens; uniform mat3 rot; uniform vec3 eye,sun; uniform vec4 lamps[N],kind[N]; uniform float s,n,sky;
      float zAt(vec2 q){ return 540./(1800.-texture2D(dp,q).x*1799.7); }
      float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){
        float j=fract(52.9829189*fract(dot(gl_FragCoord.xy+n*5.588,vec2(.06711056,.00583715)))), z=zAt(u), far=min(z,130.);
        vec3 rd=rot*vec3((u*2.-1.)*lens,-1.), sum=vec3(0.);
        for(int i=0;i<STEPS;i++){
          float a=(float(i)+j)/float(STEPS), d=pow(far+1.,a)-1.; vec3 p=eye+rd*d; if(p.y<0.) break;
          float w=(d+1.)*log(far+1.)/float(STEPS), mist=(.45+1.1*vn(vec2(p.x*.33+p.y*.4,(s-p.z)*.11)))*exp(-max(p.y,0.)*.28);
          for(int k=0;k<N;k++){ if(kind[k].x<=0.) continue; vec3 v=p-lamps[k].xyz; float q=dot(v,v)+.12, l=sqrt(q);
            if(kind[k].y>.5){ float c=dot(v,vec3(0.,-.035,-1.))/l; sum+=vec3(.80,.90,1.)*kind[k].x*mist*w*(smoothstep(.93,.998,c)*2.4/(9.+q*.10)+.05/(q+.5)); }   // конус фар
            else sum+=vec3(1.,.07,.04)*kind[k].x*mist*w*.05/(q+.25)*exp(-l*.35); }                                                                                       // червоне світіння
        }
        // Світло неба: ідемо до світлої плями в хмарах і рахуємо, скільки її видно між гілками
        vec3 sv=sun*rot; float shaft=0.; if(sv.z<-.05){ vec2 c=sv.xy/-sv.z/lens*.5+.5, st=(c-u)/20.; vec2 q=u+st*j;
          for(int i=0;i<20;i++){ vec2 g=clamp(q,.002,.998); shaft+=step(400.,zAt(g))*dot(texture2D(t,g).rgb,vec3(.33))*(1.-float(i)/24.); q+=st; }
          shaft*=.05; float open=step(400.,z); shaft*=exp(-length((c-u)*vec2(lens.x/lens.y,1.))*1.5)*mix(1.,.35,open)*sky; }
        sum=sum*.62/(1.+dot(sum,vec3(.5,.6,.5))*1.7); gl_FragColor=vec4(sqrt(clamp(sum+vec3(.92,.96,1.)*shaft*SHAFT,0.,1.)),1.); }` });
  mat.defines.SHAFT = '.30';
  const ps = new T.Scene(), pc = new T.Camera(), quad = new T.Mesh(new T.PlaneGeometry(2, 2), mat); quad.frustumCulled = false; ps.add(quad);
  let rt; const vol = { value: null }, vpx = { value: new T.Vector2() };
  function resize(w, h, div) { if (rt) rt.dispose(); w = Math.max(8, Math.round(w / div)); h = Math.max(8, Math.round(h / div)); rt = new T.WebGLRenderTarget(w, h, { depthBuffer: false }); vol.value = rt.texture; vpx.value.set(1 / w, 1 / h); }
  function render(renderer, scene, cam, S, dim, tm) {
    const u = mat.uniforms;
    u.t.value = scene.texture; u.dp.value = scene.depthTexture; const ty = Math.tan(cam.fov / 114.5916); u.lens.value.set(ty * cam.aspect, ty);
    cam.updateMatrixWorld(); u.rot.value.setFromMatrix4(cam.matrixWorld); u.eye.value.copy(cam.position); u.s.value = S.s % 4000; u.n.value = tm % 7; u.sky.value = 1 - dim * 1.6 < 0 ? 0 : 1 - dim * 1.6;
    u.sun.value.set(-.10, .15, -1).normalize();
    renderer.setRenderTarget(rt); renderer.render(ps, pc);
  }
  return { mat, vol, vpx, resize, render };
})();
