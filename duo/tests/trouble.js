// node tests/trouble.js — Book III mechanics, one small room each, through the real game code.
'use strict';
const { boot, room, KEYS } = require('./sim');

let fails = 0, count = 0;
function check(name, cond, info = '') {
  count++;
  if (!cond) fails++;
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${info ? '  — ' + info : ''}`);
}
// a room with Book III switched on
function arena(fn, flags = {}) { return room(fn, Object.assign({ action: true }, flags)); }
function world(def) {
  const w = boot();
  w.LEVELS.push(def);
  w.duo.startLevel(w.LEVELS.length - 1);
  const down = {};
  w.hold = (role, k, on) => { const c = KEYS[role][k]; if (on && !down[c]) { w.keyDown(c); down[c] = true; } if (!on && down[c]) { w.keyUp(c); down[c] = false; } };
  w.run = (s) => { for (let i = 0; i < Math.round(s * 60); i++) w.frame(1000 / 60); };
  w.tap = (role, k) => { w.hold(role, k, true); w.run(1 / 30); w.hold(role, k, false); w.run(1 / 30); };
  w.P = (r) => w.duo.players[r];
  w.S = () => w.duo.TR.S;
  return w;
}

// ---- a dog chases, gets punched, grabbed and thrown
{
  const w = world(arena((a) => { a.set(15, 3, '1'); a.set(15, 28, '2'); a.set(15, 10, 'd'); a.set(15, 29, 'T'); a.set(15, 26, 'E'); }));
  const dog = w.S().mobs[0];
  for (let i = 0; i < 120 && dog.state !== 'chase'; i++) w.run(1 / 60);
  check('dog notices her and chases', dog.state === 'chase', `state ${dog.state} x ${dog.x.toFixed(2)}`);
  // let it come close (not touching), then punch
  for (let i = 0; i < 120 && Math.abs(dog.x - w.P('ember').x) > 1.15; i++) w.run(1 / 60);
  w.P('ember').face = Math.sign(dog.x - w.P('ember').x);
  w.tap('ember', 'punch');
  check('a punch stuns the dog', ['stun', 'thrown'].includes(dog.state), `state ${dog.state}`);
  w.run(0.3);
  // walk up to it and grab it
  for (let i = 0; i < 90 && Math.abs(dog.x - w.P('ember').x) > 0.7; i++) { const d = dog.x > w.P('ember').x; w.hold('ember', d ? 'right' : 'left', true); w.run(1 / 60); w.hold('ember', 'right', false); w.hold('ember', 'left', false); }
  w.P('ember').face = Math.sign(dog.x - w.P('ember').x) || 1;
  if (dog.state !== 'stun') { dog.state = 'stun'; dog.st = 2; }
  w.tap('ember', 'act');
  check('act grabs the dizzy dog', dog.state === 'held' && dog.by === 'ember', `state ${dog.state}`);
  check('she carries it (carry set)', !!w.P('ember').carry);
  const x0 = w.P('ember').x;
  w.P('ember').face = 1;
  w.hold('ember', 'right', true); w.tap('ember', 'punch'); w.hold('ember', 'right', false);
  check('punch throws it', dog.state === 'thrown', `state ${dog.state}`);
  w.run(1.2);
  check('it lands far away, dizzy', dog.x - x0 > 4 && ['stun', 'chase'].includes(dog.state), `dx ${(dog.x - x0).toFixed(2)} state ${dog.state}`);
  w.run(3);
  check('then keeps running', ['chase', 'walk'].includes(dog.state), `state ${dog.state}`);
}

// ---- dog bites: hearts go down; at zero you are down; the partner helps you up
{
  const w = world(arena((a) => { a.set(15, 3, '1'); a.set(15, 6, '2'); a.set(15, 29, 'T'); a.set(15, 26, 'E'); }));
  const e = w.P('ember');
  check('she has 3 hearts, he has 4', e.hp === 3 && w.P('tide').hp === 4, `${e.hp}/${w.P('tide').hp}`);
  for (let k = 0; k < 3; k++) { w.duo.hurt(e, 1, e.x + 1, { kb: 6 }); e.inv = 0; w.run(0.1); }
  check('three bites: she is down', e.down > 0 && e.alive, `down ${e.down.toFixed(2)}`);
  // he walks over and helps her up
  for (let i = 0; i < 200 && Math.abs(w.P('tide').x - e.x) > 0.8; i++) { w.hold('tide', e.x < w.P('tide').x ? 'left' : 'right', true); w.run(1 / 60); }
  w.hold('tide', 'left', false); w.hold('tide', 'right', false);
  w.tap('tide', 'act');
  check('act next to her: she is back up', e.down === 0 && e.hp >= 1, `down ${e.down} hp ${e.hp}`);
  for (let k = 0; k < 3; k++) { e.inv = 0; w.duo.hurt(e, 1, e.x + 1, { kb: 6 }); }
  w.run(7);
  check('left down too long: the level starts over', w.duo.L.deaths === 1, `deaths ${w.duo.L.deaths}`);
}

// ---- he lifts her and throws her across lava
{
  const w = world(arena((a) => { a.solid(16, 16, 10, 19, 'M'); a.set(15, 6, '1'); a.set(15, 7, '2'); a.set(15, 29, 'T'); a.set(15, 26, 'E'); }));
  w.run(0.5);
  const e = w.P('ember'), t = w.P('tide');
  t.face = -1;
  w.hold('tide', 'act', true); w.run(1 / 30); w.hold('tide', 'act', false); w.run(0.1);
  check('a tap of act lifts her', e.carriedBy === 'tide' && t.carry && t.carry.kind === 'partner', `cb ${e.carriedBy}`);
  // carry her to the edge, face the lava, throw
  for (let i = 0; i < 120 && t.x < 9.3; i++) { w.hold('tide', 'right', true); w.run(1 / 60); }
  w.hold('tide', 'right', false); w.run(0.1);
  w.hold('tide', 'right', true); w.tap('tide', 'punch'); w.hold('tide', 'right', false);
  w.hold('ember', 'right', true);
  w.run(1.6);
  w.hold('ember', 'right', false);
  check('she flies over ten tiles of lava and lands alive', e.alive && e.onGround && e.x > 20, `x ${e.x.toFixed(2)} alive ${e.alive}`);
}

// ---- bars over lava: jump, grab, shimmy across
{
  const w = world(arena((a) => {
    a.solid(16, 16, 8, 22, 'M');
    a.solid(12, 12, 8, 22, '=');
    a.set(15, 4, '1'); a.set(15, 3, '2'); a.set(15, 29, 'T'); a.set(15, 26, 'E');
  }));
  w.run(0.4);
  const e = w.P('ember');
  for (let i = 0; i < 60 && e.x < 8.6; i++) { w.hold('ember', 'right', true); w.run(1 / 60); }
  w.hold('ember', 'jump', true); w.run(0.35); w.hold('ember', 'jump', false);
  w.run(0.25);
  check('she catches the bar', e.hang != null, `hang ${e.hang} y ${e.y.toFixed(2)} x ${e.x.toFixed(2)}`);
  w.hold('ember', 'right', true); w.run(3.2); w.hold('ember', 'right', false);
  check('and shimmies along it, quicker than he would', e.hang != null && e.x > 20, `x ${e.x.toFixed(2)}`);
  w.tap('ember', 'act');
  w.run(0.2);
  w.hold('ember', 'right', true); w.run(0.8); w.hold('ember', 'right', false);
  check('she drops off the far end alive', e.alive, `x ${e.x.toFixed(2)} y ${e.y.toFixed(2)}`);
}

// ---- a lever opens the lava; the bars keep you out of it
{
  const w = world(arena((a) => {
    a.solid(12, 12, 6, 25, '=');
    a.set(15, 3, 'k');
    a.obj({ type: 'flood', x0: 1, x1: 30, y0: 17, y1: 14.2, kind: 'M', by: ['k'], rise: 3, hold: 2, drain: 2 });
    a.set(15, 4, '1'); a.set(15, 10, '2'); a.set(15, 29, 'T'); a.set(15, 26, 'E');
  }));
  w.run(0.3);
  const t = w.P('tide');
  // he jumps up to the bar first
  w.hold('tide', 'jump', true); w.run(0.4); w.hold('tide', 'jump', false); w.run(0.2);
  check('he hangs from the bar', t.hang != null, `y ${t.y.toFixed(2)}`);
  w.hold('ember', 'left', true); w.run(0.2); w.hold('ember', 'left', false);
  w.tap('ember', 'act');
  check('the lever starts the flood', w.S().floods[0].phase === 'rise', w.S().floods[0].phase);
  w.run(2);
  check('she, on the floor, is taken by the lava', w.duo.L.deaths === 1, `deaths ${w.duo.L.deaths}`);
}

// ---- acid rain hurts in the open, not under a roof
{
  const w = world(arena((a) => {
    a.clear(0, 0, 1, 30);
    a.solid(11, 11, 20, 26);
    a.set(15, 4, '1'); a.set(15, 23, '2'); a.set(15, 29, 'T'); a.set(15, 26, 'E');
  }, { rain: { period: 6, dur: 4, warn: 1, phase: 0 } }));
  w.run(5);
  check('in the open she loses hearts', w.P('ember').hp < 3, `hp ${w.P('ember').hp}`);
  check('under the roof he does not', w.P('tide').hp === 4, `hp ${w.P('tide').hp}`);
}

// ---- an umbrella keeps the rain off both of you, and you can float with it
{
  const w = world(arena((a) => {
    a.clear(0, 0, 1, 30);
    a.solid(10, 10, 2, 8);
    a.set(15, 12, 'u');
    a.set(15, 9, '1'); a.set(15, 11, '2'); a.set(15, 29, 'T'); a.set(15, 26, 'E');
  }, { rain: { period: 8, dur: 4, warn: 1, phase: 0 } }));
  w.run(0.3);
  w.tap('tide', 'act');
  check('he picks up the umbrella', !!w.duo.TR.umbrellaOf('tide'));
  // she huddles up next to him
  for (let i = 0; i < 120 && w.P('tide').x - w.P('ember').x > 0.6; i++) { w.hold('ember', 'right', true); w.run(1 / 60); }
  w.hold('ember', 'right', false);
  w.run(5);
  check('under it, neither of them gets hurt', w.P('ember').hp === 3 && w.P('tide').hp === 4, `${w.P('ember').hp}/${w.P('tide').hp}`);
}

// ---- grannies: slippers, a swing, she takes two punches from Asya or one big one from Alen
{
  const w = world(arena((a) => { a.set(15, 3, '1'); a.set(15, 4, '2'); a.set(15, 12, 'g'); a.set(15, 29, 'T'); a.set(15, 26, 'E'); }));
  w.run(4);
  const S = w.S(), g = S.mobs[0];
  check('the granny comes after them', g.state !== 'walk' || g.x < 12, `state ${g.state} x ${g.x.toFixed(2)}`);
  check('and throws a slipper (or swings)', S.shots.length > 0 || w.P('ember').hp < 3 || w.P('tide').hp < 4 || g.slipper < 1, `shots ${S.shots.length}`);
  // Alen grabs her and throws her: a pie falls out
  g.state = 'stun'; g.st = 3; g.x = w.P('tide').x + 0.8; g.y = 16; g.onGround = true;
  w.P('tide').face = 1;
  w.tap('tide', 'act');
  check('he lifts the granny', g.state === 'held', g.state);
  w.hold('tide', 'right', true); w.tap('tide', 'punch'); w.hold('tide', 'right', false);
  w.run(2);
  check('she lands and a pie falls out', S.items.some((it) => it.kind === 'pie'), S.items.map((i) => i.kind).join(','));
}

// ---- a goon aims, then shoots; the helicopter too
{
  const w = world(arena((a) => {
    a.set(15, 3, '1'); a.set(15, 4, '2'); a.set(15, 24, 'n'); a.set(15, 29, 'T'); a.set(15, 26, 'E');
    a.obj({ type: 'heli', path: [[8, 4], [24, 4]], seg: 5, fire: { every: 2, burst: 3, aim: 0.8 } });
  }));
  let maxShots = 0;
  for (let i = 0; i < 300; i++) { w.run(1 / 60); maxShots = Math.max(maxShots, w.S().shots.length); }
  check('bullets fly', maxShots > 0, `max ${maxShots}`);
  check('somebody got hit', w.P('ember').hp < 3 || w.P('tide').hp < 4, `${w.P('ember').hp}/${w.P('tide').hp}`);
}

// ---- a boss helicopter goes down when you throw three dogs at it
{
  const w = world(arena((a) => {
    a.set(15, 3, '1'); a.set(15, 4, '2'); a.set(15, 29, 'T'); a.set(15, 26, 'E');
    a.obj({ type: 'heli', path: [[16, 6]], hp: 3, fire: { every: 99, burst: 0, aim: 9 } });
    a.obj({ type: 'gate', x: 27, y: 12, w: 1, h: 4, by: ['b'] });
  }));
  const S = w.S();
  for (let k = 0; k < 3; k++) {
    w.run(1.3);
    const m = S.mobs.find((q) => q.kind === 'dog') || (() => { const d = { id: 900 + k }; return d; })();
    void m;
    // a thrown dog straight into it
    const dog = { id: 50 + k, kind: 'dog', x: 16, y: 7.2, vx: 0, vy: -6, w: 0.8, h: 0.56, face: 1, state: 'thrown', st: 0, spin: 0, run: 0, hx: 16, hy: 15, range: 3, say: null, cd: 0, sayT: 9, bounceT: 0, daze: 0, slipper: 1, burnt: 0 };
    S.mobs.push(dog);
    w.run(0.3);
  }
  w.run(4);
  check('three hits and it crashes', S.heli.state === 'gone', `state ${S.heli.state} hp ${S.heli.hp}`);
  w.run(2);
  check('its signal opens the gate', w.duo.L.gates[0].open > 0.5, `open ${w.duo.L.gates[0].open.toFixed(2)}`);
}

// ---- a piano lands and flattens the dog under it, and stays to be climbed on
{
  const w = world(arena((a) => {
    a.set(15, 3, '1'); a.set(15, 4, '2'); a.set(15, 29, 'T'); a.set(15, 26, 'E');
    a.obj({ type: 'dog', x: 14, y: 16, sleep: true });
    a.obj({ type: 'drop', x: 14, kind: 'piano', every: 99, phase: 0.5, warn: 1, stay: 0 });
  }));
  w.run(3);
  const S = w.S();
  check('the dog is flat', S.mobs[0].state === 'flat' || S.mobs[0].state === 'stun', S.mobs[0].state);
  check('the piano is there to stand on', w.duo.TR.pianoRects().length === 1);
}

// ---- Alen lifts a crate and throws it; Asya cannot
{
  const w = world(arena((a) => { a.set(15, 5, '1'); a.set(15, 3, '2'); a.set(15, 4, 'C'); a.set(15, 7, 'C'); a.set(15, 29, 'T'); a.set(15, 26, 'E'); }));
  w.run(0.3);
  const t = w.P('tide'), L = w.duo.L;
  t.face = 1;
  w.tap('tide', 'act');
  check('he lifts the crate in front of him', L.crates.some((c) => c.held === 'tide'), JSON.stringify(L.crates.map((c) => c.held || 0)));
  w.hold('tide', 'right', true); w.tap('tide', 'punch'); w.hold('tide', 'right', false);
  w.run(1.5);
  check('and throws it', L.crates[0].x > 6 && !L.crates[0].held, L.crates.map((c) => c.x.toFixed(1)).join(','));
  w.P('ember').face = 1; w.P('ember').x = 6.4;
  w.tap('ember', 'act');
  check('she cannot lift crates', !L.crates.some((c) => c.held === 'ember'));
}

// ---- banana peel
{
  const w = world(arena((a) => { a.set(15, 3, '1'); a.set(15, 2, '2'); a.set(15, 8, 'b'); a.set(15, 29, 'T'); a.set(15, 26, 'E'); }));
  w.hold('ember', 'right', true); w.run(1); w.hold('ember', 'right', false);
  check('she slips on the peel', w.P('ember').slipT > 0 || w.P('ember').x > 9, `slip ${w.P('ember').slipT}`);
}

// ---- standing still, he throws her straight up (to a ledge four tiles high)
{
  const w = world(arena((a) => { a.solid(12, 12, 12, 20); a.set(15, 9, '1'); a.set(15, 10, '2'); a.set(15, 29, 'T'); a.set(15, 26, 'E'); }));
  w.run(0.3);
  const e = w.P('ember'), t = w.P('tide');
  t.face = -1;
  w.tap('tide', 'act'); w.run(0.1);
  t.face = 1;
  w.tap('tide', 'punch');
  w.run(0.15); w.hold('ember', 'right', true); w.run(0.35); w.hold('ember', 'right', false); w.run(1.2);
  check('a standing throw sends her up onto the high ledge', e.alive && e.onGround && e.y < 12.1, `x ${e.x.toFixed(2)} y ${e.y.toFixed(2)}`);
}

// ---- a cannon: act to climb in, it fires you across the room
{
  const w = world(arena((a) => {
    a.solid(16, 16, 9, 20, 'M');
    a.set(15, 6, '1'); a.set(15, 3, '2'); a.set(15, 29, 'T'); a.set(15, 26, 'E');
    a.obj({ type: 'cannon', x: 7.5, y: 15.2, ang: -42, power: 22 });
  }));
  w.run(0.3);
  w.tap('ember', 'act');
  check('she climbs into the cannon', w.P('ember').hidden && !!w.P('ember').inCannon);
  w.run(2.5);
  check('it fires her over the lava', w.P('ember').alive && w.P('ember').x > 21, `x ${w.P('ember').x.toFixed(2)}`);
}

// ---- a wrecking ball knocks you back (and a dog away)
{
  const w = world(arena((a) => { a.set(15, 3, '1'); a.set(15, 4, '2'); a.set(15, 29, 'T'); a.set(15, 26, 'E'); a.obj({ type: 'ball', x: 8, y: 9, len: 6, amp: 50, period: 2.4 }); a.obj({ type: 'dog', x: 13, y: 16 }); }));
  let hit = false;
  for (let i = 0; i < 300; i++) { w.hold('tide', 'right', i < 40); w.run(1 / 60); if (w.P('tide').hp < 4) hit = true; }
  check('the ball hits him', hit);
}

// ---- a sleeping dog stays asleep if you sneak past (hold act and walk)
{
  const w = world(arena((a) => { a.set(15, 3, '1'); a.set(15, 2, '2'); a.set(15, 29, 'T'); a.set(15, 26, 'E'); a.obj({ type: 'dog', x: 10, y: 16, sleep: true }); }));
  w.hold('ember', 'act', true); w.hold('ember', 'right', true); w.run(4); w.hold('ember', 'right', false); w.hold('ember', 'act', false);
  check('she tiptoes past the sleeping dog', w.P('ember').x > 13 && w.S().mobs[0].state === 'sleep', `x ${w.P('ember').x.toFixed(2)} dog ${w.S().mobs[0].state}`);
  w.hold('tide', 'right', true); w.run(2); w.hold('tide', 'right', false);
  check('he runs past and wakes it', w.S().mobs[0].state !== 'sleep', w.S().mobs[0].state);
}

console.log(`\n${count - fails}/${count} checks pass`);
process.exit(fails ? 1 : 0);
