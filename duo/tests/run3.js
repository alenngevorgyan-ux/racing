// node tests/run3.js [level name filter]
// Book III. The bot plays each room in "god mode" (hurt does nothing; lava, shadow and falls still kill)
// at 60, 30 and 144 fps: every gem, the secret, both doors, no deaths. Then once more for real at 60 fps,
// to see how much it hurts (the bot does not dodge, so this one is only reported).
'use strict';
const fs = require('fs'), path = require('path');
const { boot, play } = require('./sim');
const S = {};
for (const f of fs.readdirSync(__dirname).filter((f) => /^solutions3.*\.js$/.test(f)).sort()) Object.assign(S, require(path.join(__dirname, f)));
const filter = (process.argv[2] || '').toLowerCase();
const LEVELS = boot().LEVELS;
const VARIANTS = [{ fps: 60, god: true }, { fps: 30, god: true }, { fps: 144, god: true }, { fps: 60, god: true, jitter: 3, seed: 2 }];
let bad = 0, count = 0, missing = [];
LEVELS.forEach((lv, i) => {
  if (!lv.flags.action || (filter && !lv.name.toLowerCase().includes(filter))) return;
  if (!S[lv.name]) { missing.push(`${i + 1} ${lv.name}`); return; }
  count++;
  const rows = VARIANTS.map((v) => Object.assign({ v }, play(i, S[lv.name], v)));
  const ok = (r) => r.won && r.allGems && r.secret !== false && !r.error && r.deaths === 0;
  const pass = rows.every(ok);
  if (!pass) bad++;
  const real = play(i, S[lv.name], { fps: 60 });
  const ref = rows[0];
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${String(i + 1).padStart(2)} ${lv.name.padEnd(20)} bot ${ref.t.toFixed(1)}s  par ${lv.par}s   real run: ${real.won ? 'won' : 'lost'}, hits ${real.hurt}, KOs ${real.kos}, falls ${real.deaths}${real.error && !real.won ? ' (' + real.error.slice(0, 60) + ')' : ''}`);
  for (const r of rows) if (!ok(r)) console.log(`      fps ${r.v.fps}${r.v.jitter ? ` jitter ${r.v.jitter}` : ''}: ${r.error || (r.won ? '' : 'not at the doors')} gems ${r.gems} secret ${r.secret} missing [${r.missing.join(' ')}]  t=${r.t.toFixed(2)}  ${r.pos}`);
});
if (missing.length) console.log(`\nno solution yet: ${missing.join(', ')}`);
console.log(`\n${count - bad}/${count} Book III rooms pass`);
process.exit(bad ? 1 : 0);
