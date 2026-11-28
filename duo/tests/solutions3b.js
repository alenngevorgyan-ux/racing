// Book III bot runs, rooms 31–35 (see run3.js). E = Asya (she), T = Alen (he).
'use strict';
const E = 'ember', T = 'tide';
const S = {};

// ---- bars: move along a bar to x, hop up off a bar and catch it again
function* shimmy(b, role, x) {
  for (let n = 0; n < b.FPS * 12; n++) {
    const p = b.P(role), d = x - p.x;
    if (p.hang == null) throw new Error(`${role} is not hanging (shimmy to ${x})`);
    if (Math.abs(d) < 0.15 && Math.abs(p.vx) < 0.4) return;
    const stop = (p.vx * p.vx) / (2 * 30) + 0.05;
    const inp = Math.abs(d) > stop ? (d > 0 ? { right: true } : { left: true }) : {};
    yield { [role]: inp };
  }
  throw new Error(`${role} could not shimmy to ${x}`);
}
function* hopUp(b, role) {
  yield { [role]: { jump: true } }; yield { [role]: { jump: true } };
  yield* b.until(() => b.P(role).hang == null, 1, 'off the bar');
  for (let n = 0; n < b.FPS * 2; n++) { if (b.P(role).hang != null) return; yield { [role]: { jump: true } }; }
  throw new Error(`${role} did not catch the bar again`);
}
// leap from one bar to another one to the side
function* barLeap(b, role, tx) {
  let left = false;
  yield* b.jump(role, { air: true, tx, until: (p) => { if (p.hang == null) left = true; return left && p.hang != null; }, maxS: 3 });
}
// in the air: steer toward tx (closed loop) until cond
function* steer(b, role, tx, cond, maxS = 3) {
  for (let n = 0; n < b.FPS * maxS; n++) {
    const p = b.P(role);
    if (cond(p)) return;
    const d = tx - p.x, stop = (p.vx * p.vx) / (2 * 42) + 0.05;
    yield { [role]: Math.abs(d) > stop ? (d > 0 ? { right: true } : { left: true }) : Math.abs(p.vx) > 0.5 ? (p.vx > 0 ? { left: true } : { right: true }) : {} };
  }
  throw new Error(`${role} steer to ${tx}: never landed`);
}
function* catchBar(b, role, tx) { yield* b.jump(role, { tx, until: (p) => p.hang != null, maxS: 3 }); }
void E; void T;
S['Babushka'] = function* (b) {
  yield* b.wait(0.2);
  // the bench by the door: a gem each
  yield* b.jump(E, { tx: 4.6 });
  yield* b.jump(E, { tx: 4.5 });
  // bench, kiosk, balcony
  yield* b.par(
    (function* () { yield* b.walk(E, 7.2); yield* b.jump(E, { tx: 8.6 }); yield* b.jump(E, { tx: 10.8 }); yield* b.walk(E, 11.4); yield* b.jump(E, { tx: 12.9 }); yield* b.walk(E, 17.4); yield* b.walk(E, 15.3); })(),
    (function* () { yield* b.wait(0.3); yield* b.jump(T, { tx: 5.4 }); yield* b.jump(T, { tx: 5.5 }); yield* b.walk(T, 7.2); yield* b.wait(0.6); yield* b.jump(T, { tx: 8.5 }); yield* b.jump(T, { tx: 10.7 }); yield* b.walk(T, 11.4); yield* b.jump(T, { tx: 13.5 }); yield* b.walk(T, 15.6); })(),
  );
  yield* b.jump(E, { tx: 15.4 });                                    // the secret, with him beside her
  // he goes down, takes Grandma off the ground and puts her in the sandbox
  const g1 = b.mobs('granny').find((m) => m.hy > 15);
  yield* b.walk(T, 18.4);
  yield* b.until(() => b.P(T).onGround, 2, 'down');
  const inBox = () => g1.onGround && g1.x > 18.9 && g1.x < 21.1 && g1.y > 16.5 && g1.state !== 'held';
  for (let k = 0; k < 4 && !inBox(); k++) {
    yield* b.beat(T, g1);
    yield* b.grab(T, g1);
    yield* b.walk(T, 17.6, 0.15);
    yield* b.toss(T, 1, false);
    for (let n = 0; n < 2 * b.FPS && !inBox(); n++) yield {};
  }
  yield* b.until(inBox, 1, 'Grandma in the sandbox');
  yield* b.until(() => b.L().gates[0].open > 0.9, 4, 'the gate opens');
  // the last gems, through the gate
  yield* b.par(
    (function* () { yield* b.walk(E, 18.6); yield* b.until(() => b.P(E).onGround, 2, 'down'); yield* b.walk(E, 23.5); yield* b.jump(E, { tx: 23.5 }); yield* b.walk(E, 27.5); })(),
    (function* () { yield* b.walk(T, 22.5); yield* b.jump(T, { tx: 22.5 }); yield* b.walk(T, 29.5); })(),
  );
};

S['Acid Rain'] = function* (b) {
  yield* b.wait(0.2);
  // she takes the gem in the street, he climbs the crate onto the awning
  yield* b.par(
    (function* () { yield* b.jump(E, { tx: 6.4 }); yield* b.walk(E, 10.8); })(),
    (function* () { yield* b.wait(0.4); yield* b.jump(T, { tx: 6.5 }); yield* b.jump(T, { tx: 8.4 }); yield* b.walk(T, 11.0); })(),
  );
  // the vent carries them both up past the gems and the secret
  yield* b.par(b.walk(E, 12.5, 0.15, { air: true }), b.walk(T, 12.5, 0.15, { air: true }));
  // hold jump and the wind takes you
  yield* b.par(b.hold(E, { jump: true }, () => b.P(E).y < 2.8, 6), b.hold(T, { jump: true }, () => b.P(T).y < 2.8, 6));
  yield* b.par(b.hold(E, { jump: true }, () => b.P(E).y < 2.6 && b.L().gems.find((g) => g.kind === 's').taken, 3), b.hold(T, { jump: true }, () => b.L().gems.find((g) => g.kind === 's').taken, 3));
  // out of the wind, onto the rooftop
  yield* b.par(
    (function* () { yield* b.run(E, 1, (p) => p.x > 13.6, { jump: true }); yield* b.until(() => b.P(E).onGround, 3, 'she lands'); yield* b.walk(E, 16.5); })(),
    (function* () { for (let n = 0; n < Math.round(0.3 * b.FPS); n++) yield { [T]: { jump: true } }; yield* b.run(T, 1, (p) => p.x > 13.6, { jump: true }); yield* b.until(() => b.P(T).onGround, 3, 'he lands'); yield* b.walk(T, 14.5); })(),
  );
  // over the building, onto the bus stop, down to the doors
  yield* b.par(
    (function* () { yield* b.run(E, 1, (p) => p.onGround && p.y > 10.5 && p.x > 22.3); yield* b.walk(E, 22.5); yield* b.walk(E, 28.5); })(),
    (function* () { yield* b.wait(0.5); yield* b.run(T, 1, (p) => p.onGround && p.y > 10.5 && p.x > 24.3); yield* b.walk(T, 24.5); yield* b.walk(T, 30.5); })(),
  );
};

S['The Floor Is Lava'] = function* (b) {
  yield* b.wait(0.2);
  // the floor gems first, while the floor is still a floor
  yield* b.par(
    (function* () { yield* b.walk(E, 7.5); yield* b.walk(E, 2.6); })(),
    (function* () { yield* b.walk(T, 10.5); yield* b.walk(T, 4.6); })(),
  );
  // the pup has opinions: she knocks it dizzy and drops it by the lever
  const pup = b.mobs('pup')[0];
  yield* b.beat(E, pup);
  // he hangs on first; she pulls the lever and jumps for the bar
  yield* b.walk(E, 2.6);
  yield* catchBar(b, T, 4.6);
  yield* b.tap(E, 'act');
  yield* catchBar(b, E, 2.6);
  yield* b.par(
    (function* () { yield* shimmy(b, E, 5.5); yield* hopUp(b, E); yield* shimmy(b, E, 16.5); })(),
    (function* () { yield* shimmy(b, T, 11.5); yield* hopUp(b, T); yield* shimmy(b, T, 16.9); })(),
  );
  yield* hopUp(b, E);                                                // the secret, both hanging there
  // she drops into the amber (it does not hurt her) for her gems and the lever; he stays up
  yield* b.par(
    (function* () {
      yield* shimmy(b, E, 20.6); yield* b.tap(E, 'act'); yield* b.until(() => b.P(E).onGround, 2, 'she lands');
      yield* b.walk(E, 21.5); yield* b.walk(E, 23.5); yield* b.tap(E, 'act'); yield* b.walk(E, 25.5);
      yield* catchBar(b, E, 25.5); yield* shimmy(b, E, 27.3); yield* b.jump(E, { air: true, tx: 29.5 });
    })(),
    (function* () {
      yield* shimmy(b, T, 19.5); yield* hopUp(b, T); yield* shimmy(b, T, 21.4);
      yield* barLeap(b, T, 24.6);
      yield* shimmy(b, T, 26.5); yield* hopUp(b, T); yield* shimmy(b, T, 27.3);
      yield* b.until(() => b.L().gates[1].open > 0.8, 15, 'the way out opens');
      yield* b.jump(T, { air: true, tx: 30.5 });
    })(),
  );
  yield* b.par(b.walk(E, 29.5), b.walk(T, 30.5));
};

// he lifts her (a quick tap of act, facing her)
function* lift(b) {
  for (let k = 0; k < 4; k++) {
    if (b.P(E).carriedBy) return;
    const d = b.P(E).x - b.P(T).x;
    if (Math.abs(d) > 0.9) yield* b.walk(T, b.P(E).x - Math.sign(d || 1) * 0.6, 0.12);
    yield* b.face(T, Math.sign(b.P(E).x - b.P(T).x) || 1);
    yield* b.tap(T, 'act');
    yield* b.wait(0.1);
  }
  if (!b.P(E).carriedBy) throw new Error('he could not lift her');
}
S['Throw Me'] = function* (b) {
  yield* b.wait(0.3);
  // straight up for the high gem
  yield* lift(b);
  yield* b.walk(T, 4.5, 0.12);
  yield* b.wait(0.15);
  yield* b.toss(T, 1, false);
  yield* b.until(() => b.P(E).onGround && !b.P(E).carriedBy, 3, 'she lands');
  // and then over the lava
  yield* lift(b);
  yield* b.walk(T, 4.8, 0.15);
  yield* b.run(T, 1, (p) => p.x > 7.5);
  yield* b.toss(T, 1, true);
  yield* b.par(
    b.walk(T, 7.2),
    b.hold(E, { right: true }, () => b.P(E).onGround && b.P(E).x > 18.4, 3),
  );
  // the dog has been waiting for her: she knocks it dizzy and sends it into the lava (it comes out again, smoking)
  const dog = b.mobs('dog')[0];
  yield* b.beat(E, dog);
  yield* b.grab(E, dog);
  yield* b.walk(E, 19.2, 0.15);
  yield* b.toss(E, -1, true);
  // she lowers the drawbridge; he walks over for his gems
  yield* b.walk(E, 19.5);
  yield* b.tap(E, 'act');
  yield* b.until(() => b.L().movers[0].t > 0.98, 5, 'the bridge is out');
  yield* b.walk(T, 12.5); yield* b.walk(T, 16.5); yield* b.walk(T, 21.0);
  // he throws her up onto the shelf; she stands on the plate and the lift takes him up
  yield* b.walk(E, 20.6, 0.12);
  yield* lift(b);
  yield* b.walk(T, 21.2, 0.1);
  yield* b.wait(0.15);
  yield* b.toss(T, 1, false);
  yield* b.par(
    (function* () { yield* b.wait(0.15); yield* steer(b, E, 23.3, (p) => p.onGround && !p.carriedBy && p.y < 10.5); })(),
    b.walk(T, 25.7, 0.12),
  );
  yield* b.walk(E, 23.4); yield* b.walk(E, 22.5);
  yield* b.until(() => b.L().movers[1].t > 0.98, 4, 'the lift is up');
  yield* b.jump(T, { tx: 27.6 });
  yield* b.walk(E, 24.4); yield* b.jump(E, { tx: 27.4 });
  yield* b.par(b.walk(E, 28.3), b.walk(T, 28.9));
  yield* b.jump(E, { tx: 28.4 });                                    // the secret
  yield* b.par(b.walk(E, 28.5), b.walk(T, 30.5));
};

// knock a creature dizzy, carry it to standX (facing dir) and lob it into the pit; again if it missed
function* pitIt(b, role, m, standX, dir, inPit) {
  for (let k = 0; k < 6 && !inPit(); k++) {
    try {
      yield* b.beat(role, m);
      yield* b.grab(role, m);
    } catch (e) { yield* b.wait(0.3); continue; }
    yield* b.walk(role, standX, 0.1);
    yield* b.wait(0.1);
    yield* b.toss(role, dir, false);
    for (let n = 0; n < 2 * b.FPS && !inPit(); n++) yield {};
  }
  yield* b.until(inPit, 1, `the ${m.kind} in the pit`);
}
S['Pack'] = function* (b) {
  yield* b.wait(0.2);
  // tiptoe through the tunnel, past three sleeping dogs
  yield* b.par(
    b.hold(E, { act: true, right: true }, () => b.P(E).x > 12.4, 12),
    (function* () { yield* b.wait(0.6); yield* b.hold(T, { right: true }, () => b.P(T).vx > 0.6, 1); yield* b.hold(T, { act: true, right: true }, () => b.P(T).x > 11.6, 12); })(),
  );
  yield* b.wait(0.1);
  // a pup for the first pit
  const pups = b.mobs('pup');
  const pup = pups.reduce((a, q) => (Math.abs(q.x - b.P(E).x) < Math.abs(a.x - b.P(E).x) ? q : a));
  const in1 = () => pup.onGround && pup.x > 14 && pup.x < 16 && pup.y > 14.5 && pup.state !== 'held';
  yield* pitIt(b, E, pup, 13.5, 1, in1);
  yield* b.until(() => b.L().gates[0].open > 0.9, 4, 'the first gate opens');
  yield* b.walk(E, 13.5); yield* b.jump(E, { tx: 16.6, via: 14.5 });
  yield* b.walk(T, 13.5); yield* b.jump(T, { tx: 16.6 });
  yield* b.par(
    (function* () { yield* b.walk(E, 19.5); yield* b.walk(E, 20.2); })(),
    (function* () { yield* b.walk(T, 17.6); yield* b.jump(T, { tx: 18.5 }); yield* b.walk(T, 21.0); })(),
  );
  // Barbos: only he can lift him
  const big = b.mobs('bigdog')[0];
  const in2 = () => big.onGround && big.x > 24.3 && big.x < 25.7 && big.y > 14.5 && big.state !== 'held';
  // he sleeps across the doorway: one punch to wake him, then into his own pit
  yield* pitIt(b, T, big, 23.2, 1, in2);
  yield* b.until(() => b.L().gates[1].open > 0.9, 4, 'the second gate opens');
  // over Barbos, onto his house for the last gems and the secret
  yield* b.walk(E, 23.3); yield* b.jump(E, { tx: 23.2, via: 24.4 });   // up for the gem over the pit, and back
  yield* b.jump(E, { tx: 26.7 });
  yield* b.walk(T, 23.5); yield* b.walk(T, 23.3); yield* b.jump(T, { tx: 26.4 });
  yield* b.jump(T, { tx: 26.5 });
  yield* b.par(b.walk(E, 27.5), b.walk(T, 26.9));
  yield* b.jump(E, { tx: 27.5 });                                    // the secret
  yield* b.par(b.walk(E, 29.5), b.walk(T, 30.5));
};

module.exports = S;
