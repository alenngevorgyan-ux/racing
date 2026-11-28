// Book III bot runs, rooms 36–40 (see run3.js). E = Asya (she), T = Alen (he).
'use strict';
const E = 'ember', T = 'tide';
const S = {};

// jump up onto a ledge (top ty) at tx; if a hit knocks you off, walk back to `from` and try again
function* climb(b, role, tx, ty, from = null, tries = 6) {
  for (let i = 0; i < tries; i++) {
    if (from != null && i > 0) yield* b.walk(role, from, 0.15);
    yield* b.jump(role, { tx });
    const p = b.P(role);
    if (p.onGround && Math.abs(p.y - ty) < 0.06) { if (Math.abs(p.x - tx) > 0.2) yield* b.walk(role, tx, 0.15); return; }
    yield* b.wait(0.15);
  }
  throw new Error(`${role} could not climb to ${tx},${ty} (at ${b.P(role).x.toFixed(2)},${b.P(role).y.toFixed(2)})`);
}
// wait until a goon is busy reloading (or knocked out), the moment to go up to him
function* reloading(b, m, maxS = 6) { yield* b.until(() => ['reload', 'stun', 'chase', 'thrown', 'flat'].includes(m.state) || (m.state === 'walk' && m.cd < -0.3), maxS, 'goon reloading'); }
// the goon standing nearest to x
const goonAt = (b, x) => b.mobs('goon').reduce((best, m) => (!best || Math.abs(m.x - x) < Math.abs(best.x - x) ? m : best), null);

// up onto roof 2: from the kiosk roof over the parapet, or (knocked down into the alley) by the steps
function* roof2(b, role) {
  for (let k = 0; k < 4; k++) {
    const p = b.P(role);
    if (p.onGround && Math.abs(p.y - 11) < 0.06 && p.x > 18.9) { yield* b.walk(role, 19.6); return; }
    if (p.y < 12.5 && p.x < 16.2) { yield* climb(b, role, 15.5, 10, 14.2); yield* b.jump(role, { tx: 19.6 }); continue; }
    yield* b.walk(role, 16.6);
    yield* climb(b, role, 17.5, 15, 16.6);
    yield* climb(b, role, 18.5, 13, 17.5);
    yield* climb(b, role, 19.5, 11, 18.5);
  }
  throw new Error(`${role} could not get up onto roof 2`);
}
S['Sniper Alley'] = function* (b) {
  yield* b.wait(0.2);
  const g1 = goonAt(b, 10.6), g2 = goonAt(b, 20.2), g3 = goonAt(b, 26.2), g4 = goonAt(b, 29.5);
  // she goes up first and knocks the first one off his roof (while he reloads); he waits under the shelter
  yield* b.walk(E, 7.3);
  yield* climb(b, E, 8.5, 14, 7.3);
  yield* reloading(b, g1);
  yield* climb(b, E, 9.4, 12, 8.5);
  yield* b.beat(E, g1);
  yield* b.walk(E, 10.5);
  yield* b.jump(E, { tx: 10.5 });                                  // e over roof 1
  yield* b.walk(T, 7.3);
  yield* climb(b, T, 8.5, 14, 7.3);
  yield* climb(b, T, 9.6, 12, 8.5);
  // over the parapet into the trench on the kiosk roof; he goes on, down into the kiosk for a t and a heart
  yield* climb(b, T, 12.5, 10, 11.3);
  yield* climb(b, E, 12.5, 10, 11.3);
  yield* b.par(b.walk(T, 14.2), b.walk(E, 13.5));
  yield* climb(b, T, 15.5, 10, 14.2);
  yield* b.jump(T, { tx: 16.6 });
  yield* b.walk(T, 12.6);
  yield* b.walk(T, 16.6);
  // roof 2: she jumps across while the second one reloads; he takes the steps (t on the way)
  yield* reloading(b, g2);
  yield* roof2(b, E);
  yield* b.beat(E, g2);
  yield* b.walk(E, 20.4);
  yield* b.jump(E, { tx: 20.5 });                                  // e over roof 2
  yield* roof2(b, T);
  // over the parapet, down into the gap, then up the steps to roof 3
  yield* climb(b, E, 21.5, 9, 20.3);
  yield* b.jump(E, { tx: 22.5 });
  yield* b.jump(E, { tx: 22.5 });                                  // e in the gap
  yield* climb(b, E, 23.5, 14, 22.5);
  yield* climb(b, E, 24.5, 12, 23.5);
  yield* reloading(b, g3);
  yield* climb(b, E, 25.5, 10, 24.5);
  yield* b.beat(E, g3);
  yield* climb(b, T, 21.5, 9, 20.3);
  yield* b.jump(T, { tx: 22.5 });
  yield* climb(b, T, 23.5, 14, 22.5);
  yield* climb(b, T, 24.5, 12, 23.5);
  yield* climb(b, T, 25.5, 10, 24.5);
  yield* b.par(b.walk(T, 25.5), b.walk(E, 26.4));
  yield* b.jump(E, { tx: 26.4 });                                  // the secret, with him right there
  // the last roof: the doors, and the fourth one between them
  yield* reloading(b, g4);
  yield* climb(b, E, 27.6, 8, 26.4);
  yield* b.beat(E, g4);
  yield* climb(b, T, 27.6, 8, 26.4);
  yield* b.par(b.walk(E, 28.5), b.walk(T, 30.5));
};

// a piano (or anvil, or safe) that has landed at x and still has `left` seconds before it crumbles
const dropper = (b, x) => b.S().drops.find((d) => Math.abs(d.x - x) < 0.01);
const landed = (b, x, left = 0) => { const d = dropper(b, x); return d.landed.some((l) => !l.crumble && (!d.stay || d.stay - (b.L().t - l.t) > left)); };
const clearOf = (b, x) => { const d = dropper(b, x); return !d.fall; };   // nothing on its way down there right now
const free = (b, x) => clearOf(b, x) && !landed(b, x);

S['Piano Movers'] = function* (b) {
  yield* b.wait(0.2);
  // she pulls the lever: a piano for a step (and, with luck, for the dog)
  yield* b.walk(E, 1.5);
  yield* b.tap(E, 'act');
  yield* b.until(() => landed(b, 5.5), 4, 'the lever piano lands');
  // both up onto it, then onto the shelf for the first two gems
  yield* climb(b, T, 5.0, 14.7, 3.5);
  yield* climb(b, E, 5.6, 14.7, 3.5);
  yield* climb(b, T, 3.4, 12, 5.0);
  yield* climb(b, E, 1.6, 12, 5.0);
  // down and through the tunnel into the storeroom: one gem each, under the anvil and the safe
  yield* b.par(b.walk(E, 7.4), b.walk(T, 6.8));
  yield* b.until(() => clearOf(b, 9) && !landed(b, 9), 8, 'P1 gone');
  yield* b.par(b.walk(E, 17.5), b.walk(T, 16.8));
  yield* b.par(b.walk(E, 18.6, 0.1, { act: true }), b.walk(T, 18.0, 0.1, { act: true }));
  // tiptoe past the sleeping guard
  yield* b.walk(E, 22.5, 0.1, { act: true });
  yield* b.jump(E, { tx: 22.5 });                                  // e in the storeroom
  yield* b.walk(T, 29.5, 0.1, { act: true });                      // t at the back
  yield* b.par(b.walk(E, 18.5, 0.1, { act: true }), b.walk(T, 19.0, 0.1, { act: true }));
  yield* b.par(b.walk(E, 7.2), b.walk(T, 6.8));
  // ride the wave: the first piano, the first landing, the second piano, the second landing
  yield* b.until(() => landed(b, 9, 1.4), 8, 'P1 landed');
  yield* b.par(
    (function* () { yield* climb(b, E, 9.4, 14.7, 7.2); yield* b.jump(E, { tx: 9.4 }); yield* climb(b, E, 13.6, 12, 9.4); })(),   // e over the first piano
    (function* () { yield* climb(b, T, 8.8, 14.7, 6.8); yield* climb(b, T, 13.4, 12, 8.8); })(),                                  // t on the first landing
  );
  yield* b.until(() => landed(b, 12.2, 1.4), 8, 'P2 landed');
  yield* b.par(climb(b, E, 12.5, 10.7, 13.6), climb(b, T, 11.9, 10.7, 13.5));
  yield* b.par(climb(b, E, 18.4, 8, 12.5), (function* () { yield* b.wait(0.2); yield* climb(b, T, 17.9, 8, 12.5); })());   // e on the second landing
  yield* b.until(() => landed(b, 16.5, 1.4), 8, 'P3 landed');
  yield* b.par(climb(b, T, 16.9, 6.7, 18.2), climb(b, E, 16.3, 6.7, 18.4));
  yield* b.par(
    (function* () { yield* b.jump(E, { tx: 16.4 }); yield* b.walk(E, 17.2); yield* climb(b, E, 20.2, 4, 17.2); })(),   // the secret, both on the piano
    (function* () { yield* b.wait(0.3); yield* b.walk(T, 17.3); yield* climb(b, T, 20.2, 4, 17.3); })(),
  );
  // under the crane on the top floor: wait for the anvil and the safe
  yield* b.until(() => free(b, 22), 6, 'no anvil');
  yield* b.par(b.walk(E, 23.3), b.walk(T, 23.3));
  yield* b.until(() => free(b, 24.6), 6, 'no safe');
  yield* b.par(b.walk(E, 27.5), b.walk(T, 29.5));
};

// stand your ground: face the creature and punch the moment it comes into reach (until it is dizzy)
function* fend(b, role, m, maxS = 6) {
  for (let n = 0; n < b.FPS * maxS; n++) {
    if (['stun', 'flat', 'thrown', 'held'].includes(m.state)) return;
    const p = b.P(role), d = m.x - p.x, dir = Math.sign(d) || 1;
    if (p.face !== dir) { yield { [role]: dir > 0 ? { right: true } : { left: true } }; continue; }
    if (Math.abs(d) < 1.12 && p.punchCd <= 0 && p.stunT <= 0) { yield* b.tap(role, 'punch'); continue; }
    if (Math.abs(d) > 4 && m.state !== 'chase') return;
    yield {};
  }
}
// climb into the cannon next to you and ride it until you land
function* fire(b, role, maxS = 4) {
  yield* b.tap(role, 'act');
  yield* b.until(() => b.P(role).inCannon, 1, `${role} in the cannon`);
  yield* b.until(() => !b.P(role).inCannon && b.P(role).onGround, maxS, `${role} lands`);
}

S['Slapstick'] = function* (b) {
  yield* b.wait(0.2);
  // hop over the bananas (running onto one is the joke, not the plan); his t is between them
  yield* b.walk(T, 3.9);
  yield* b.jump(T, { tx: 5.5 });
  yield* b.jump(T, { tx: 8.0 });
  yield* b.walk(T, 8.1);
  yield* b.walk(E, 3.6);
  yield* b.jump(E, { tx: 7.4 });
  // the first cannon: he goes first (there is a dog over there), then she does; a gem each on the way
  yield* fire(b, T);
  const dog = b.mobs('dog')[0];
  yield* b.walk(E, 8.0);
  yield* b.par(fire(b, E), fend(b, T, dog));
  // he goes straight up with the second cannon; she grabs the e in the granny's corner first
  yield* b.walk(T, 26.2);
  yield* fire(b, T);
  yield* b.walk(E, 26.8);
  yield* b.jump(E, { tx: 30.4 });
  yield* b.walk(E, 30.4);
  yield* b.jump(E, { tx: 30.5 });
  yield* b.walk(E, 26.4);
  yield* fire(b, E);
  yield* b.par(b.walk(E, 16.3), b.walk(T, 17.2));
  yield* b.jump(E, { tx: 16.5 });                                  // the secret, both up on the stand
  yield* b.par(b.walk(E, 14.5), b.walk(T, 18.5));
};

S['Chopper'] = function* (b) {
  yield* b.wait(0.2);
  // out of the shed to the first hut; he lifts her and throws her straight up onto its roof
  yield* b.par(b.walk(T, 7.9), b.walk(E, 8.5));
  yield* b.face(T, 1);
  yield* b.tap(T, 'act');
  yield* b.until(() => b.P(E).carriedBy === T, 1, 'he lifts her');
  yield* b.tap(T, 'punch');                                         // standing still: straight up
  // she steers onto the roof: right until she is over it, then let it settle
  for (let n = 0; n < b.FPS * 3 && !(b.P(E).onGround && b.P(E).y < 13.1); n++) {
    const p = b.P(E);
    yield { [E]: p.x < 10.6 ? { right: true } : p.vx > 0.8 ? { left: true } : {} };
  }
  // over the roofs: three e's and the lever on the garage
  yield* b.walk(E, 13.6);
  yield* b.jump(E, { tx: 19.5 });
  yield* b.walk(E, 20.6);
  yield* b.jump(E, { tx: 25.8 });
  yield* b.walk(E, 26.5);
  yield* b.walk(E, 29.5);
  yield* b.tap(E, 'act');
  yield* b.until(() => b.L().gates[0].open > 0.9, 4, 'the garage door opens');
  yield* b.walk(E, 24.3);
  yield* b.run(E, -1, (p) => p.x < 23.7);
  yield* b.walk(E, 23.2);
  // he goes along the ground, hut to hut
  yield* b.walk(T, 10.4);
  yield* b.walk(T, 15.5);
  yield* b.walk(T, 19.4);
  yield* b.walk(T, 22.5);
  yield* b.par(b.walk(T, 27.9), b.walk(E, 28.6));
  yield* b.jump(E, { tx: 28.5 });                                   // the secret, both in the garage
  yield* b.par(b.walk(E, 27.5), b.walk(T, 29.5));
};

// hanging from a bar: move along it until x (it stops at the bar's end by itself)
function* shimmy(b, role, x, maxS = 6) {
  for (let n = 0; n < b.FPS * maxS; n++) {
    const p = b.P(role);
    if (p.hang == null) throw new Error(`${role} let go of the bar (at ${p.x.toFixed(2)},${p.y.toFixed(2)})`);
    if (Math.abs(p.x - x) < 0.12) return;
    yield { [role]: p.x < x ? { right: true } : { left: true } };
  }
  throw new Error(`${role} shimmy to ${x} never finished`);
}
// jump from where you are (ground or bar) and catch the bar ahead; dir: which way to lean
function* catchBar(b, role, dir, row, maxS = 2) {
  let n = 0;
  for (; n < 3 && b.P(role).hang != null; n++) yield {};     // let go of the jump key first
  let left = b.P(role).hang == null;
  for (n = 0; n < b.FPS * maxS; n++) {
    const p = b.P(role);
    if (p.hang == null) left = true;
    if (left && n > 3 && p.hang === row) return;
    if (n > 3 && p.onGround) throw new Error(`${role} missed the bar at row ${row} (at ${p.x.toFixed(2)},${p.y.toFixed(2)})`);
    yield { [role]: Object.assign({ jump: n > 0 }, dir > 0 ? { right: true } : dir < 0 ? { left: true } : {}) };
  }
  throw new Error(`${role} never caught the bar at row ${row}`);
}

// wait for the wrecking ball i to be on the far side of its swing from x (and on its way further)
function* ballAway(b, i, x, maxS = 5) {
  yield* b.until(() => { const q = b.S().balls[i].q; return q && Math.abs(q.x - x) > 2.2 && Math.sign(q.x - x) === Math.sign(q.vx || 1); }, maxS, 'the ball swings away');
}

S['Wrecking Crew'] = function* (b) {
  yield* b.wait(0.2);
  // the yard: one gem each where the first ball sweeps (go when it swings away)
  yield* b.par(
    (function* () { yield* b.walk(E, 6.5); yield* ballAway(b, 0, 6.5); yield* b.jump(E, { tx: 6.5 }); })(),
    (function* () { yield* b.walk(T, 8.5); })(),
  );
  const dog = b.mobs('dog')[0];
  // up the step onto the wall, then over the lava on the bars
  for (const role of [E, T]) {
    yield* ballAway(b, 0, 9.5);
    yield* climb(b, role, 10.5, 15, 9.4);
    yield* climb(b, role, 11.5, 13, 10.5);
    yield* catchBar(b, role, 1, 10);
    yield* shimmy(b, role, 15.6);
    yield* catchBar(b, role, 1, 8);                                 // t in the gap (his)
    if (role === E) { yield* shimmy(b, E, 18.5); yield* catchBar(b, E, 0, 8); }   // straight up for her e and back onto the bar
    yield* shimmy(b, role, 20.6);
    yield* b.jump(role, { tx: 22.4, air: true, until: (p) => p.onGround });
    yield* fend(b, role, dog, 4);                                   // the dog on the girder comes to say hello
  }
  // the girder: her e and the heart under the second ball, his t, the secret, then the doors
  yield* b.par(b.walk(E, 24.5), b.walk(T, 22.6));
  yield* b.par(
    (function* () { yield* b.walk(E, 29.4); yield* b.jump(E, { tx: 29.5 }); })(),   // the secret, with him at his door
    (function* () { yield* b.walk(T, 27.5); yield* b.jump(T, { tx: 27.5 }); yield* b.walk(T, 30.5); })(),
  );
  yield* b.par(b.walk(E, 29.5), b.walk(T, 30.5));
};

module.exports = S;
