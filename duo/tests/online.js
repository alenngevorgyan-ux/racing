// node tests/online.js — two copies of the game joined by an in-memory network (with a little lag),
// host = Asya, guest = Alen, to check that creatures, fists, throws and lifts agree on both screens.
'use strict';
const vm = require('vm'), fs = require('fs'), path = require('path');
const { FILES, room } = require('./sim');

function inert(overrides = {}) {
  let p;
  p = new Proxy(function () {}, {
    get(t, k) { if (k in overrides) return overrides[k]; if (k === Symbol.toPrimitive) return () => 0; if (k === 'then') return undefined; if (k === 'length') return 0; return p; },
    set() { return true; }, apply() { return p; }, construct() { return p; },
  });
  return p;
}
const clock = { now: 1000 };
function client(name) {
  const dir = path.join(__dirname, '..', 'js');
  let src = FILES.map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n;\n');
  src = src.replace('function render(', 'function render() {}\n  function __unusedRender(');
  src += '\n;globalThis.__LEVELS = LEVELS;';
  const listeners = {}, handlers = {};
  let raf = null;
  const out = [];
  const Net = { on: (ev, cb) => { handlers[ev] = cb; }, send: (m) => out.push(JSON.parse(JSON.stringify(m))), connected: () => true, host() {}, join() {}, destroy() {} };
  const sb = {
    console, Math, JSON, Map, Set, Array, Object, Number, String, Promise, URLSearchParams, Symbol, Error,
    innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1, location: { search: '', origin: 'http://x', pathname: '/' },
    localStorage: { getItem: () => null, setItem() {} }, performance: { now: () => clock.now },
    requestAnimationFrame: (cb) => { raf = cb; }, setTimeout: () => 0, clearTimeout() {},
    addEventListener: (type, fn) => { (listeners[type] = listeners[type] || []).push(fn); },
    document: inert({ activeElement: { tagName: 'BODY' }, querySelectorAll: () => [] }), navigator: inert(), Path2D: inert(), Image: inert(),
    Rig: inert({ load: () => ({ then() {} }) }), Net,
  };
  sb.window = sb; sb.globalThis = sb;
  vm.createContext(sb);
  vm.runInContext(src, sb, { filename: name + '.js' });
  const fire = (type, code) => (listeners[type] || []).forEach((fn) => fn({ code, preventDefault() {} }));
  return { name, duo: sb.__duo, LEVELS: sb.__LEVELS, out, deliver: (m) => handlers.message && handlers.message(m), frame: () => raf(clock.now), down: (c) => fire('keydown', c), up: (c) => fire('keyup', c) };
}

const host = client('host'), guest = client('guest');
const LAG = 3;   // frames each way
const wire = [];
function step(n = 1) {
  for (let i = 0; i < n; i++) {
    clock.now += 1000 / 60;
    host.frame(); guest.frame();
    for (const [from, to] of [[host, guest], [guest, host]]) while (from.out.length) wire.push({ at: i + LAG, to, m: from.out.shift(), born: stepN });
    for (let k = wire.length - 1; k >= 0; k--) if (stepN - wire[k].born >= LAG) { const w = wire.splice(k, 1)[0]; w.to.deliver(w.m); }
    stepN++;
  }
}
let stepN = 0;
const sec = (s) => step(Math.round(s * 60));
const tap = (c, code) => { c.down(code); sec(1 / 30); c.up(code); sec(1 / 30); };

let fails = 0, count = 0;
function check(name, cond, info = '') { count++; if (!cond) fails++; console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${info ? '  — ' + info : ''}`); }

const def = room((a) => {
  a.set(15, 3, '1'); a.set(15, 12, '2'); a.set(15, 29, 'T'); a.set(15, 26, 'E');
  a.set(15, 16, 'C');
  a.set(15, 6, 'k');
  a.obj({ type: 'gate', x: 22, y: 12, w: 1, h: 4, by: ['k'] });
  a.obj({ type: 'dog', x: 9.5, y: 16, sleep: true });
}, { action: true });
for (const c of [host, guest]) { c.LEVELS.push(def); }
host.duo.netTest(true, 'ember', 'Asya'); guest.duo.netTest(false, 'tide', 'Alen');
const lv = host.LEVELS.length - 1;
host.duo.startLevel(lv); guest.duo.startLevel(lv);
sec(0.5);
const H = host.duo, G = guest.duo;
check('the guest sees the host\'s dog', G.TR.S.mobs.length === 1 && Math.abs(G.TR.S.mobs[0].x - H.TR.S.mobs[0].x) < 0.3, `${G.TR.S.mobs.length} mobs`);

// Alen (guest) walks left toward the dog and wakes it
guest.down('ArrowLeft'); sec(0.6); guest.up('ArrowLeft'); sec(0.3);
check('the host sees Alen where he is', Math.abs(H.players.tide.x - G.players.tide.x) < 0.6 && G.players.tide.x < 12.4, `host sees ${H.players.tide.x.toFixed(2)}, guest at ${G.players.tide.x.toFixed(2)}`);
const hd = H.TR.S.mobs[0];
for (let i = 0; i < 120 && hd.state === 'sleep'; i++) step();
check('the dog woke up (host decides)', hd.state !== 'sleep', hd.state);
// make it dizzy right in front of him and let him grab and throw it, from the guest's screen
hd.state = 'stun'; hd.st = 3; hd.x = G.players.tide.x - 0.8; hd.y = 16; hd.vx = 0; hd.onGround = true;
sec(0.3);
G.players.tide.face = -1;
tap(guest, 'ArrowDown');
sec(0.2);
check('Alen grabs the dog on his screen, the host agrees', hd.state === 'held' && hd.by === 'tide', `${hd.state} by ${hd.by}`);
guest.down('ArrowLeft'); tap(guest, 'ShiftRight'); guest.up('ArrowLeft');
sec(0.2);
check('his throw reaches the host', hd.state === 'thrown' || (hd.state === 'stun' && hd.x < G.players.tide.x - 2), `${hd.state} x ${hd.x.toFixed(2)}`);
sec(2.5);
const gd = G.TR.S.mobs[0];
check('both screens put the dog in the same place', Math.abs(gd.x - hd.x) < 0.8, `host ${hd.x.toFixed(2)} guest ${gd.x.toFixed(2)}`);

// a punch from the guest stuns the host's dog
hd.state = 'chase'; hd.x = G.players.tide.x - 0.85; hd.vx = 0; hd.cd = 9;
sec(0.25);
G.players.tide.face = Math.sign(gd.x - G.players.tide.x) || -1;
tap(guest, 'ShiftRight');
sec(0.25);
check('his punch lands on the host', ['stun', 'thrown', 'recoil', 'hit'].includes(hd.state), hd.state);

// Alen lifts Asya and throws her (she is on the host)
const he = H.players.ember, gt = G.players.tide;
hd.x = 28; hd.y = 16; hd.state = 'stun'; hd.st = 9; he.x = gt.x - 0.6; he.y = gt.y; he.vx = 0; sec(0.4);
gt.face = -1;
console.log('   before lift: she (guest view)', G.players.ember.x.toFixed(2), G.players.ember.y.toFixed(2), 'he', gt.x.toFixed(2), gt.y.toFixed(2), 'dog', gd.x.toFixed(2), gd.state, 'crate', G.L.crates[0].x.toFixed(2));
tap(guest, 'ArrowDown');
sec(0.3);
console.log('   after: liftPend', gt.liftPend, 'carry', JSON.stringify(gt.carry), 'dog', gd.state, gd.by);
check('he lifts her across the wire', he.carriedBy === 'tide' && gt.carry && gt.carry.kind === 'partner', `cb ${he.carriedBy}`);
guest.down('ArrowRight'); sec(0.3);
tap(guest, 'ShiftRight'); guest.up('ArrowRight');
sec(0.2);
check('and throws her: she flies on her own screen', !he.carriedBy && Math.abs(he.vx) > 4, `vx ${he.vx.toFixed(2)} cb ${he.carriedBy}`);
sec(1.5);

// a lever on one screen opens the gate on both
he.x = 6.5; he.y = 16; he.vx = 0; sec(0.3);
tap(host, 'KeyS');
sec(1.2);
check('her lever opens the gate on his screen too', G.L.gates[0].open > 0.5, `guest gate ${G.L.gates[0].open.toFixed(2)}`);

// Alen lifts the crate: the host simulates crates
gt.x = 15.4; gt.face = 1; sec(0.4);
const hc = H.L.crates[0];
tap(guest, 'ArrowDown');
sec(0.3);
check('his crate lift reaches the host', hc.held === 'tide', `held ${hc.held}`);
guest.down('ArrowRight'); tap(guest, 'ShiftRight'); guest.up('ArrowRight');
sec(1.5);
check('his crate throw reaches the host', !hc.held && hc.x > 18, `x ${hc.x.toFixed(2)} held ${hc.held}`);

// knocked out on the host, helped up by the guest
for (let k = 0; k < 3; k++) { he.inv = 0; H.hurt(he, 1, he.x + 1, { kb: 0 }); }
check('she is down on her screen', he.down > 0);
sec(0.3);
check('he sees her down', G.players.ember.down > 0, `down ${G.players.ember.down}`);
gt.x = G.players.ember.x + 0.7; sec(0.3);
console.log('   revive: he', gt.x.toFixed(2), gt.y.toFixed(2), 'sees her', G.players.ember.x.toFixed(2), G.players.ember.y.toFixed(2), 'down', G.players.ember.down, 'carry', JSON.stringify(gt.carry));
tap(guest, 'ArrowDown');
sec(0.3);
check('his act brings her back up', he.down === 0 && he.hp >= 1, `down ${he.down} hp ${he.hp}`);

console.log(`\n${count - fails}/${count} online checks pass`);
process.exit(fails ? 1 : 0);
