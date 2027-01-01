// Увесь звук гри синтезується тут: двигун, перемикання, вітер, проліт повз машини.
const Sound = (() => {
  let ctx, master, engineBus, loops = [], wind, windF, windG, whine, whineG, noiseBuf, tyreG, cutG, rainG, tick = 0, load = 0, muted = false, open = 0;
  const BASE = [1500, 2900, 4800, 7200, 10000, 13000];

  // Петля рядної четвірки: чотири спалахи на два оберти колінвала, кожен циліндр трохи інший.
  function engineLoop(rpm, onLoad) {
    const sr = ctx.sampleRate, spc = sr * 120 / rpm;
    const cycles = Math.max(8, Math.round(0.9 * rpm / 120)), N = Math.round(cycles * spc);
    const x = new Float32Array(N);
    const amp = [1, .84, .95, .77], shift = [0, .006, -.005, .008];
    const tau = Math.max(sr * .0006, spc * (onLoad ? .03 : .055));
    const len = Math.floor(Math.min(spc * .6, tau * 7));
    for (let c = 0; c < cycles; c++) for (let i = 0; i < 4; i++) {
      const at = (c + i / 4 + shift[i] + (Math.random() - .5) * .004) * spc;
      const a = amp[i] * (1 + (Math.random() - .5) * (onLoad ? .16 : .4));
      let lp = 0;
      for (let k = 0; k < len; k++) {
        const e = Math.exp(-k / tau), att = Math.min(1, k / (tau * .12));
        lp += ((Math.random() * 2 - 1) - lp) * (onLoad ? .6 : .25);
        const body = e * Math.cos(k / tau * 1.5);
        const j = ((Math.floor(at) + k) % N + N) % N;
        x[j] += a * att * (body + lp * e * (onLoad ? .55 : .3));
      }
    }
    // Резонанси випускної труби; два проходи, щоб петля замикалась без клацання.
    const out = new Float32Array(N);
    const res = onLoad ? [[118, .9, 5], [310, .8, 6], [720, .7, 5], [1650, .5, 4], [3300, .28, 3]]
                       : [[105, 1, 5], [260, .8, 6], [560, .5, 5], [1200, .2, 4]];
    for (const [f, g, q] of res) {
      const w = 2 * Math.PI * f / sr, al = Math.sin(w) / (2 * q), a0 = 1 + al;
      const b0 = al / a0, a1 = -2 * Math.cos(w) / a0, a2 = (1 - al) / a0;
      let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
      for (let pass = 0; pass < 2; pass++) for (let n = 0; n < N; n++) {
        const y = b0 * (x[n] - x2) - a1 * y1 - a2 * y2;
        x2 = x1; x1 = x[n]; y2 = y1; y1 = y;
        if (pass) out[n] += y * g * 2.2;
      }
    }
    let mean = 0, sq = 0;
    for (let n = 0; n < N; n++) { out[n] += x[n] * (onLoad ? .42 : .2); mean += out[n]; }
    mean /= N;
    for (let n = 0; n < N; n++) { out[n] -= mean; sq += out[n] * out[n]; }
    const k = (onLoad ? .62 : .45) / Math.sqrt(sq / N);
    const b = ctx.createBuffer(1, N, sr), d = b.getChannelData(0);
    for (let n = 0; n < N; n++) d[n] = Math.tanh(out[n] * k * 1.25) * .75;
    return b;
  }

  const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
  const filt = (type, f, q, to, g = 0) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.gain.value = g; b.connect(to); return b; };
  const noise = (to, rate = 1) => { const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.playbackRate.value = rate; s.connect(to); s.start(0, Math.random() * 2); return s; };

  function init(C) {
    if (ctx) { ctx.resume(); return; }
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
    ctx = C || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.resume) ctx.resume();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = .004; comp.release.value = .16;
    comp.connect(ctx.destination);
    master = gain(muted ? 0 : .85, comp);

    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    cutG = gain(.62, master);
    const top = filt('lowpass', 9000, .5, cutG);
    const bite = filt('peaking', 2300, 1, top, 4);
    const low = filt('peaking', 135, .9, bite, 6);
    engineBus = { in: low, top };
    for (const rpm of BASE) {
      const set = { rpm };
      for (const on of [1, 0]) {
        const s = ctx.createBufferSource(); s.buffer = engineLoop(rpm, on); s.loop = true;
        const g = gain(0, low); s.connect(g); s.start();
        set[on ? 'on' : 'off'] = { s, g };
      }
      loops.push(set);
    }
    // Тонкий спів шестерень коробки
    whineG = gain(0, master); whine = ctx.createOscillator(); whine.type = 'triangle'; whine.connect(whineG); whine.start();
    // Вітер у шоломі та шум шин
    windG = gain(0, master); windF = filt('bandpass', 500, .5, windG); wind = noise(windF, .8);
    tyreG = gain(0, master); noise(filt('lowpass', 210, .7, tyreG), .6);
    // Дощ: рівний м'який шелест і поодинокі краплі по шолому
    rainG = gain(0, master); noise(filt('highpass', 2600, .4, filt('lowpass', 7500, .5, rainG)), 1.1);
  }

  const set = (p, v, t = .03) => p.setTargetAtTime(v, ctx.currentTime, t);

  function update(rpm, throttle, speed, cut, running) {
    if (!ctx) return;
    set(rainG.gain, running ? .022 + .02 * open : .012, .3);
    if (running && ctx.currentTime > tick) { tick = ctx.currentTime + .05 + Math.random() * .22; hit(1400 + Math.random() * 2400, 5, .05 + Math.random() * .07, .018); }
    load += (throttle - load) * .3;
    const r = Math.max(900, rpm);
    let i = 0; while (i < BASE.length - 2 && r > BASE[i + 1]) i++;
    const m = Math.min(1, Math.max(0, (r - BASE[i]) / (BASE[i + 1] - BASE[i])));
    loops.forEach((L, k) => {
      const w = k === i ? Math.cos(m * Math.PI / 2) : k === i + 1 ? Math.sin(m * Math.PI / 2) : 0;
      for (const n of ['on', 'off']) {
        const lw = n === 'on' ? Math.sin(load * Math.PI / 2) : Math.cos(load * Math.PI / 2) * .6;
        set(L[n].g.gain, w * lw, .02);
        set(L[n].s.playbackRate, r / L.rpm, .012);
      }
    });
    const hi = r / 14000;
    set(cutG.gain, !running ? 0 : cut ? .1 : .34 + .22 * load + .2 * hi, cut ? .006 : .02);
    set(engineBus.top.frequency, 1600 + 5200 * load + 4500 * hi, .04);
    set(whine.frequency, 300 + r * .115, .02); set(whineG.gain, running ? .012 * hi : 0);
    const v = speed / 83;
    set(windG.gain, (.42 + .5 * open) * v * v, .1); set(windF.frequency, 230 + 900 * v + 500 * open * v, .1);
    set(tyreG.gain, .5 * v, .1);
  }

  // Один короткий удар шуму: основа для клацання коробки, пострілів, удару.
  function hit(f, q, vol, dur, type = 'bandpass', delay = 0) {
    const t = ctx.currentTime + delay, g = ctx.createGain(), s = ctx.createBufferSource();
    s.buffer = noiseBuf; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0008, t + dur);
    s.connect(filt(type, f, q, g)); g.connect(master); s.start(t, Math.random() * 2, dur + .02);
  }
  function thump(f0, f1, vol, dur, delay = 0) {
    const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0008, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + .02);
  }
  function shift(up, hard) {
    if (!ctx) return;
    hit(2400, 3, .5, .03); thump(190, 70, .5, .07); hit(900, 2, .6, .05, 'bandpass', .045);   // «клац-клац» коробки
    if (up && hard) { hit(700, .8, 1.5, .1, 'bandpass', .05); hit(2600, .7, .7, .06, 'bandpass', .05); thump(130, 48, .9, .13, .05); } // постріл вихлопу
  }
  function pop() { if (ctx) { const v = .25 + Math.random() * .5; hit(500 + Math.random() * 900, 1, v, .05); thump(150, 60, v * .6, .06); } }
  function clutch() { if (ctx) hit(3200, 4, .12, .025); }

  // Проліт повз машину: шум повітря й шин, тон падає в мить, коли вона порівнялась із вами (Доплер).
  function pass(side, rel, dist, big, lead) {
    if (!ctx) return;
    const t = ctx.currentTime, tp = t + lead, v = Math.min(1, Math.abs(rel) / 60);
    const near = 1 / (1 + Math.max(0, dist - 1.5) * .28), vol = (big ? 1.7 : 1.15) * near * (.3 + .9 * v);
    const tail = (big ? .75 : .38) + .35 * (1 - v), end = tp + tail, body = big ? .16 : 0;
    const out = ctx.createGain(), pan = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain();
    out.connect(pan); pan.connect(master);
    if (pan.pan) { pan.pan.setValueAtTime(side * .15, t); pan.pan.linearRampToValueAtTime(side * .95, tp); pan.pan.linearRampToValueAtTime(side * .6, end); }
    out.gain.setValueAtTime(.0008, t); out.gain.exponentialRampToValueAtTime(vol, tp);
    out.gain.setValueAtTime(vol, tp + body); out.gain.exponentialRampToValueAtTime(.0008, end);
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = .8;
    const hi = (big ? 620 : 1150) * (1 + v * .7);
    f.frequency.setValueAtTime(hi, t); f.frequency.setValueAtTime(hi, tp - .03); f.frequency.exponentialRampToValueAtTime(hi * .32, tp + .14);
    s.connect(f); f.connect(out); s.start(t, Math.random() * 2); s.stop(end + .05);
    const o = ctx.createOscillator(), og = ctx.createGain(), c = 340, d = Math.min(.8, Math.abs(rel) / c);
    o.type = 'sawtooth'; og.gain.value = big ? .3 : .16; const base = big ? 68 : 128;
    o.frequency.setValueAtTime(base * (1 + d), t); o.frequency.setValueAtTime(base * (1 + d), tp - .03); o.frequency.exponentialRampToValueAtTime(base * (1 - d * .8), tp + .09);
    o.connect(og); og.connect(out); o.start(t); o.stop(end + .05);
    if (dist < 2.6 && v > .35) thump(95, 38, .7 * v, .22, lead);
  }
  function horn(side) {
    if (!ctx) return;
    const t = ctx.currentTime, g = ctx.createGain(), p = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain();
    if (p.pan) p.pan.value = side * .7;
    g.gain.setValueAtTime(.0008, t); g.gain.linearRampToValueAtTime(.16, t + .03); g.gain.setValueAtTime(.16, t + .3); g.gain.exponentialRampToValueAtTime(.0008, t + .75);
    g.connect(p); p.connect(master);
    for (const f of [392, 494]) { const o = ctx.createOscillator(); o.type = 'square'; o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * .86, t + .6); const l = filt('lowpass', 1700, .7, g); o.connect(l); o.start(t); o.stop(t + .8); }
  }
  function bump(p) { if (ctx) { thump(85, 40, .55 * p, .09); hit(240, .8, .5 * p, .06, 'lowpass'); } }
  function splash(p) { if (ctx) { hit(1100, .5, .5 * p, .28); hit(4200, .6, .28 * p, .4, 'bandpass', .03); hit(260, .7, .7 * p, .12, 'lowpass'); } }
  function scrape() { if (ctx) { hit(3000, 1.5, .5, .16); hit(420, 1, .5, .12); } }
  function crash() { if (ctx) { hit(900, .4, 2, .9, 'lowpass'); hit(3500, .8, 1, .5); thump(110, 28, 1.6, .7); for (let i = 1; i < 7; i++) hit(700 + Math.random() * 2600, 2, .7 / i, .2, 'bandpass', i * .17); } }
  function mute(m) { muted = m; if (ctx) set(master.gain, m ? 0 : .85); }
  function pause(p) { if (ctx) p ? ctx.suspend() : ctx.resume(); }
  return { visor: v => { open = v ? 1 : 0; }, init, update, shift, bump, pop, clutch, pass, horn, scrape, splash, crash, mute, pause };
})();
