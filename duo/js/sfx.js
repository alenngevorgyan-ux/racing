// Every sound is made on the spot with WebAudio: no files to load, and it all stays a little rough,
// like the drawing. Sfx.play(name, opts) — opts.x (tiles) pans it, opts.v scales it.
const Sfx = (() => {
  let ac = null, master = null, noiseBuf = null;
  const loops = {};
  function init() {
    if (ac) return ac;
    const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!AC) return null;
    try { ac = new AC(); } catch (_) { return null; }
    master = ac.createGain();
    master.gain.value = Settings.get('volume');
    const comp = ac.createDynamicsCompressor();
    master.connect(comp); comp.connect(ac.destination);
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return ac;
  }
  Settings.on((k, v) => { if (k === 'volume' && master) master.gain.value = v; });
  // the first key or click unlocks audio (browsers keep it muted until then)
  const unlock = () => { init(); if (ac && ac.state === 'suspended') ac.resume(); };
  if (typeof addEventListener === 'function') { addEventListener('keydown', unlock); addEventListener('pointerdown', unlock); }

  function out(x, v = 1) {
    const g = ac.createGain();
    g.gain.value = v;
    if (x != null && ac.createStereoPanner) {
      const p = ac.createStereoPanner();
      p.pan.value = Math.max(-0.8, Math.min(0.8, (x - 16) / 18));
      g.connect(p); p.connect(master);
    } else g.connect(master);
    return g;
  }
  function tone(dst, type, f0, f1, t0, dur, vol, attack = 0.005) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t0);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(dst);
    o.start(t0); o.stop(t0 + dur + 0.05);
    return o;
  }
  function noise(dst, t0, dur, vol, type = 'lowpass', f0 = 2000, f1 = f0, q = 0.8) {
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noiseBuf; s.loop = true;
    f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t0);
    if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f); f.connect(g); g.connect(dst);
    s.start(t0, Math.random()); s.stop(t0 + dur + 0.05);
  }
  const R = (a, b) => a + Math.random() * (b - a);

  const S = {
    jump(d, t) { tone(d, 'sine', 260, 520, t, 0.12, 0.18); },
    land(d, t) { noise(d, t, 0.08, 0.25, 'lowpass', 400, 150); },
    step(d, t) { noise(d, t, 0.03, 0.06, 'bandpass', R(900, 1400), 600, 2); },
    punch(d, t) { noise(d, t, 0.09, 0.6, 'lowpass', 1800, 300); tone(d, 'sine', 160, 55, t, 0.14, 0.7); },
    heavy(d, t) { noise(d, t, 0.16, 0.8, 'lowpass', 1200, 120); tone(d, 'sine', 120, 38, t, 0.22, 0.9); tone(d, 'square', 90, 40, t, 0.08, 0.12); },
    whiff(d, t) { noise(d, t, 0.12, 0.18, 'bandpass', 600, 2400, 1.2); },
    throw(d, t) { noise(d, t, 0.3, 0.3, 'bandpass', 400, 2600, 1.5); },
    hurt(d, t) { tone(d, 'triangle', 900, 420, t, 0.18, 0.35); tone(d, 'square', 300, 160, t + 0.02, 0.12, 0.06); },
    ko(d, t) { tone(d, 'triangle', 700, 120, t, 0.7, 0.35); tone(d, 'sine', 400, 80, t + 0.1, 0.8, 0.2); },
    revive(d, t) { [523, 659, 784, 1046].forEach((f, i) => tone(d, 'triangle', f, f, t + i * 0.07, 0.25, 0.22)); },
    gem(d, t) { tone(d, 'sine', 1318, 1318, t, 0.35, 0.22); tone(d, 'sine', 1975, 1975, t + 0.06, 0.4, 0.14); },
    heal(d, t) { [660, 880, 1320].forEach((f, i) => tone(d, 'sine', f, f * 1.01, t + i * 0.06, 0.3, 0.2)); },
    woof(d, t) {
      const f = R(170, 220);
      tone(d, 'sawtooth', f * 1.6, f, t, 0.13, 0.32, 0.01); noise(d, t, 0.1, 0.25, 'bandpass', 900, 500, 3);
      tone(d, 'sawtooth', f * 1.5, f * 0.9, t + 0.17, 0.12, 0.26, 0.01); noise(d, t + 0.17, 0.09, 0.2, 'bandpass', 800, 450, 3);
    },
    yap(d, t) { const f = R(480, 620); tone(d, 'square', f * 1.3, f, t, 0.07, 0.18); tone(d, 'square', f * 1.35, f, t + 0.1, 0.07, 0.16); },
    yelp(d, t) { tone(d, 'sawtooth', 900, 1500, t, 0.08, 0.2); tone(d, 'sawtooth', 1500, 600, t + 0.08, 0.25, 0.2); },
    growl(d, t) { const o = tone(d, 'sawtooth', 70, 60, t, 0.5, 0.12, 0.05); const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 23; lg.gain.value = 14; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + 0.55); },
    granny(d, t) {
      // a cracked, wobbling "ah-ah-ah" that is clearly scolding someone
      for (let i = 0; i < 3; i++) {
        const t0 = t + i * 0.13, f = R(380, 470);
        const o = tone(d, 'sawtooth', f, f * 0.82, t0, 0.11, 0.14, 0.01);
        const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 9; lg.gain.value = 22; l.connect(lg); lg.connect(o.frequency); l.start(t0); l.stop(t0 + 0.15);
      }
    },
    bonk(d, t) { tone(d, 'sine', 520, 180, t, 0.16, 0.45); noise(d, t, 0.05, 0.3, 'highpass', 2500, 2500); },
    slipper(d, t) { noise(d, t, 0.06, 0.4, 'highpass', 1800, 1800); tone(d, 'sine', 300, 200, t, 0.05, 0.2); },
    shot(d, t) { noise(d, t, 0.07, 0.55, 'highpass', 900, 400); tone(d, 'square', 220, 60, t, 0.06, 0.15); },
    ricochet(d, t) { tone(d, 'sine', 2400, 900, t, 0.22, 0.08); },
    splat(d, t) { noise(d, t, 0.12, 0.3, 'lowpass', 700, 200); },
    boom(d, t) { noise(d, t, 1.2, 0.9, 'lowpass', 900, 60); tone(d, 'sine', 90, 28, t, 0.9, 0.9); },
    cannon(d, t) { noise(d, t, 0.5, 0.8, 'lowpass', 1400, 90); tone(d, 'sine', 110, 35, t, 0.45, 0.9); },
    piano(d, t) { [98, 116.5, 138.6, 155.6, 185, 207.7, 247].forEach((f) => tone(d, 'triangle', f * R(0.98, 1.03), f * 0.97, t + R(0, 0.03), 1.4, 0.12)); noise(d, t, 0.25, 0.7, 'lowpass', 1500, 200); },
    whistle(d, t) { tone(d, 'sine', 1900, 500, t, 1.0, 0.09, 0.05); },
    slip(d, t) { tone(d, 'sine', 300, 1400, t, 0.25, 0.22); tone(d, 'sine', 1400, 200, t + 0.25, 0.25, 0.15); },
    sizzle(d, t) { noise(d, t, 0.35, 0.22, 'highpass', 3500, 5000); },
    splash(d, t) { noise(d, t, 0.35, 0.4, 'bandpass', 1200, 300, 0.8); },
    lever(d, t) { noise(d, t, 0.04, 0.4, 'bandpass', 2000, 2000, 4); tone(d, 'square', 140, 120, t + 0.03, 0.05, 0.1); },
    flood(d, t) { noise(d, t, 1.6, 0.5, 'lowpass', 300, 900); tone(d, 'sine', 60, 45, t, 1.6, 0.4, 0.2); },
    grab(d, t) { noise(d, t, 0.05, 0.25, 'bandpass', 1500, 900, 2); },
    alarm(d, t) { for (let i = 0; i < 3; i++) tone(d, 'square', 880, 880, t + i * 0.18, 0.09, 0.08); },
    win(d, t) { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(d, 'triangle', f, f, t + i * 0.09, 0.45, 0.2)); },
    click(d, t) { noise(d, t, 0.02, 0.2, 'bandpass', 3000, 3000, 3); },
    page(d, t) { noise(d, t, 0.25, 0.18, 'bandpass', 1800, 4200, 0.7); },
    chime(d, t) { tone(d, 'sine', 880, 880, t, 0.6, 0.12); tone(d, 'sine', 1320, 1320, t + 0.1, 0.6, 0.1); },
  };

  // continuous sounds: the helicopter, the rain, the lava. level 0..1, set every frame
  const LOOPS = {
    heli: (d) => { // rotor chop: noise through a filter, amplitude-modulated at the blade rate
      const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
      const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420;
      const am = ac.createGain(); am.gain.value = 0.5;
      const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 13; lg.gain.value = 0.5; l.connect(lg); lg.connect(am.gain);
      s.connect(f); f.connect(am); am.connect(d); s.start(); l.start();
      return [s, l];
    },
    rain: (d) => { const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const f = ac.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 2600; s.connect(f); f.connect(d); s.start(); return [s]; },
    lava: (d) => { const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 160; f.Q.value = 6; s.connect(f); f.connect(d); s.start(); return [s]; },
  };

  return {
    play(name, o = {}) {
      if (!ac || ac.state !== 'running' || !S[name]) return;
      try { S[name](out(o.x, o.v == null ? 1 : o.v), ac.currentTime + (o.delay || 0)); } catch (_) {}
    },
    loop(name, level) {
      if (!ac || ac.state !== 'running' || !LOOPS[name]) return;
      let l = loops[name];
      if (!l && level > 0.01) { const g = ac.createGain(); g.gain.value = 0; g.connect(master); l = loops[name] = { g, nodes: LOOPS[name](g) }; }
      if (l) l.g.gain.setTargetAtTime(Math.max(0, level) * 0.35, ac.currentTime, 0.12);
    },
    stopLoops() { for (const k in loops) { try { loops[k].g.gain.setTargetAtTime(0, ac.currentTime, 0.05); } catch (_) {} } },
    unlock,
  };
})();
