// node tests/fuzz.js [seconds] — random key mashing for both players on every Book III room (and a few old ones),
// looking for exceptions and NaNs. Not about winning: about nothing breaking.
'use strict';
const { boot, KEYS } = require('./sim');
const secs = +process.argv[2] || 20;
const LEVELS = boot().LEVELS;
let bad = 0, runs = 0;
const finite = (o, keys) => keys.every((k) => Number.isFinite(o[k]));
LEVELS.forEach((lv, i) => {
  if (!lv.flags.action && i % 7) return;
  for (const seed of [1, 2]) {
    runs++;
    let s = seed * 7919 + i;
    const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
    const w = boot();
    try {
      w.duo.startLevel(i);
      const down = {};
      for (let f = 0; f < secs * 60; f++) {
        if (f % 6 === 0) for (const role of ['ember', 'tide']) for (const k in KEYS[role]) {
          const want = rnd() < (k === 'right' || k === 'left' ? 0.35 : k === 'jump' ? 0.25 : 0.12);
          const c = KEYS[role][k];
          if (want && !down[c]) { w.keyDown(c); down[c] = true; } else if (!want && down[c]) { w.keyUp(c); down[c] = false; }
        }
        w.frame(1000 / 60);
        const L = w.duo.L;
        for (const r of ['ember', 'tide']) if (!finite(w.duo.players[r], ['x', 'y', 'vx', 'vy'])) throw new Error(`${r} NaN at frame ${f}`);
        if (w.duo.TR.S) for (const m of w.duo.TR.S.mobs) if (!finite(m, ['x', 'y', 'vx', 'vy'])) throw new Error(`${m.kind} NaN at frame ${f}`);
        if (L.won) break;
      }
    } catch (e) {
      bad++;
      console.log(`FAIL ${i + 1} ${lv.name} seed ${seed}: ${e.stack.split('\n').slice(0, 3).join(' | ')}`);
    }
  }
});
console.log(`${runs - bad}/${runs} fuzz runs clean (${secs}s each)`);
process.exit(bad ? 1 : 0);
