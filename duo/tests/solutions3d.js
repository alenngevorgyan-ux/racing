// Book III bot runs, rooms 41–44 (see run3.js). E = Asya (she), T = Alen (he).
'use strict';
const E = 'ember', T = 'tide';
const S = {};

// in a real run one of them can be knocked out: the other drops what they are doing and helps them up
function* reviveRun(b, r, q) {
  for (let n = 0; n < b.FPS * 6 && b.P(q).down > 0; n++) {
    const p = b.P(r), dx = b.P(q).x - p.x, dy = b.P(q).y - p.y;
    // whoever is standing over them gets punched first
    const foe = b.mobs().find((m) => ['chase', 'windup', 'swing', 'recover', 'recoil', 'toss'].includes(m.state) && !(r === E && m.kind === 'bigdog') && Math.abs(m.x - p.x) < 1.3 && Math.abs(m.y - p.y) < 1.2);
    if (foe && p.onGround) {
      const dir = Math.sign(foe.x - p.x) || 1;
      if (p.face !== dir) { yield { [r]: dir > 0 ? { right: true } : { left: true } }; continue; }
      yield* b.tap(r, 'punch'); continue;
    }
    if (dy < -0.5 && dy > -3.2 && Math.abs(dx) < 4 && p.onGround && p.hang == null) { yield* b.jump(r, { tx: b.P(q).x - Math.sign(dx || 1) * 0.6 }); continue; }
    if (dy > 0.5 && dy < 3.5 && Math.abs(dx) > 0.9 && Math.abs(dx) < 6 && p.hang == null) { yield { [r]: dx > 0 ? { right: true } : { left: true } }; continue; }   // they are below: step down
    if (Math.abs(dy) > 1.3 || Math.abs(dx) > 9 || p.hang != null || !p.onGround) { yield {}; continue; }
    if (Math.abs(dx) > 0.9) {
      if (Math.abs(p.vx) < 0.3 && n % 20 === 19) { yield* b.jump(r, { tx: b.P(q).x }); continue; }   // something in the way: over it
      yield { [r]: dx > 0 ? { right: true } : { left: true } }; continue;
    }
    yield* b.tap(r, 'act');
  }
}
function medic(fn) {
  return function* (b) {
    const g = fn(b);
    for (;;) {
      for (const [r, q] of [[E, T], [T, E]]) if (b.P(q).down > 0 && b.P(r).down <= 0 && b.P(r).alive) yield* reviveRun(b, r, q);
      const n = g.next();
      if (n.done) return;
      yield n.value;
    }
  };
}

// jump over a creature that is coming at you: wait until it is close enough, then hop past it
function* hopOver(b, role, m, land, dir = 1) {
  yield* b.until(() => (m.x - b.P(role).x) * dir < 3.2 || ['stun', 'flat'].includes(m.state), 6, 'it comes close');
  yield* b.jump(role, { tx: land });
}

// stand your ground until cond(): punch whatever comes close (she leaves big dogs alone, her fists only annoy them)
function* guard(b, role, cond, maxS = 12) {
  for (let n = 0; n < b.FPS * maxS; n++) {
    if (cond()) return;
    const p = b.P(role), q = b.P(role === E ? T : E);
    if (q.down > 0) {   // the other one is down: go and help them up
      if (Math.abs(q.x - p.x) > 1) { yield { [role]: q.x > p.x ? { right: true } : { left: true } }; continue; }
      yield* b.tap(role, 'act'); continue;
    }
    const m = b.mobs().filter((q) => ['chase', 'recoil', 'walk'].includes(q.state) && !(role === E && q.kind === 'bigdog') && Math.abs(q.y - p.y) < 1.2 && Math.abs(q.x - p.x) < 1.5)
      .sort((x, y) => Math.abs(x.x - p.x) - Math.abs(y.x - p.x))[0];
    if (!m) { yield {}; continue; }
    const dir = Math.sign(m.x - p.x) || 1;
    if (p.face !== dir) { yield { [role]: dir > 0 ? { right: true } : { left: true } }; continue; }
    yield* b.tap(role, 'punch');
  }
  throw new Error(`${role} guard: condition never met`);
}

S['Bad Dog Day'] = function* (b) {
  yield* b.wait(0.2);
  const [big1, big2] = b.mobs('bigdog');
  // her gem on the porch; then she wakes the big one and runs: over it, over the pen, and it follows her in.
  // he stays by the porch and deals with the small one.
  yield* b.walk(E, 3.6);
  yield* b.jump(E, { tx: 4.5 });
  const inPen = () => b.L().gates[0].open > 0.9;
  yield* b.par(
    (function* () {
      yield* b.walk(E, 10.4);
      yield* hopOver(b, E, big1, Math.min(14.6, big1.x + 3));
      yield* b.run(E, 1, (p) => p.x > 15.0 && p.onGround);   // no stopping at the edge: it is right behind her
      yield* b.jump(E, { tx: 19.6, via: 17.5 });
      yield* guard(b, E, inPen);
    })(),
    (function* () { yield* b.walk(T, 4.0); yield* guard(b, T, inPen, 20); })(),
  );
  // now he follows: two gems on the way, over the pen
  yield* b.walk(T, 10.0); yield* b.jump(T, { tx: 10.5 });
  yield* b.walk(T, 13.6); yield* b.jump(T, { tx: 14.5 });
  yield* b.walk(T, 15.3, 0.15);
  yield* b.jump(T, { tx: 18.5 });
  // through the gate: she takes the far lever, he the near one; the pianos stack up between them
  yield* b.walk(E, 21.0);
  yield* hopOver(b, E, big2, 26.6);
  yield* b.walk(E, 26.5);
  yield* b.tap(E, 'act');
  yield* b.walk(T, 21.4);
  yield* b.until(() => b.S().drops[1].landed.length > 0, 4, 'piano one');
  yield* b.tap(T, 'act');
  yield* b.until(() => b.S().drops[0].landed.length > 0, 4, 'piano two');
  // her gem under the porch; then both up the pianos from either side (the secret), his gem, the porch, the doors
  yield* b.walk(E, 28.5);
  yield* b.jump(E, { tx: 28.5 });
  yield* b.walk(E, 26.6);
  yield* b.walk(T, 22.4);
  yield* b.par(b.jump(T, { tx: 24.0 }), b.jump(E, { tx: 25.0 }));
  yield* b.until(() => b.L().gems.find((g) => g.kind === 's').taken, 3, 'the secret');
  yield* b.jump(T, { tx: 24.4, via: 25.5 });
  yield* b.jump(E, { tx: 28.4 });
  yield* b.jump(T, { tx: 28.0 });
  yield* b.par(b.walk(E, 28.5), b.walk(T, 30.5));
};

// the timed flood: where are we in its cycle (seconds), and is the basin floor safe for a while
const flood = (b, i = 0) => b.S().floods[i];
const cyc = (b, f) => ((b.L().t + (f.phase0 || 0)) % f.auto + f.auto) % f.auto;

// ride a fan column up: steer to its middle and hold jump until above y
function* ride(b, role, cx, y) {
  for (let n = 0; n < b.FPS * 8; n++) {
    const p = b.P(role);
    if (p.y < y) return;
    const d = cx - p.x, inp = { jump: n > 1 };
    const stop = (p.vx * p.vx) / (2 * 42) + 0.05;   // brake early: the column is only a tile wide
    if (Math.abs(d) > stop) inp[d > 0 ? 'right' : 'left'] = true;
    else if (Math.abs(p.vx) > 0.6) inp[p.vx > 0 ? 'left' : 'right'] = true;
    yield { [role]: inp };
  }
  throw new Error(`${role} the fan never lifted (at ${b.P(role).x.toFixed(2)},${b.P(role).y.toFixed(2)})`);
}

S['Meltdown'] = function* (b) {
  yield* b.wait(0.2);
  const f = flood(b);
  // he takes the umbrella; both wait at the edge for the lava to go down
  yield* b.walk(T, 5.4);
  yield* b.tap(T, 'act');
  yield* b.par(b.walk(E, 6.2), b.walk(T, 5.6));
  yield* b.until(() => { const k = cyc(b, f); return k > 8.25 || k < 0.4; }, 12, 'the lava drains');
  // down into the basin: her gem on the floor, then both up onto the island (under the tin roof): two more gems
  yield* b.par(
    (function* () { yield* b.walk(E, 10.5); yield* b.walk(E, 13.5); yield* b.jump(E, { tx: 14.4 }); yield* b.jump(E, { tx: 15.4 }); yield* b.jump(E, { tx: 15.5 }); })(),
    (function* () { yield* b.wait(0.15); yield* b.walk(T, 13.5); yield* b.jump(T, { tx: 14.5 }); yield* b.jump(T, { tx: 16.3 }); yield* b.jump(T, { tx: 16.5 }); })(),
  );
  // next low tide: down the far side, his gem, up onto the bars and across to the right
  yield* b.until(() => { const k = cyc(b, f); return k > 8.25 || k < 0.4; }, 12, 'the lava drains again');
  yield* b.par(
    (function* () {
      yield* b.walk(T, 17.4); yield* b.jump(T, { tx: 19.5, hold: 0.05, until: (p, t) => p.hang != null || (t > 0.15 && p.onGround) });
      if (b.P(T).hang != null) { yield* b.tap(T, 'act'); yield* b.until(() => b.P(T).onGround, 2, 'down off the bar'); }   // caught the bar too soon: drop
      yield* b.walk(T, 20.5); yield* grabBar(b, T, 20.5);
    })(),
    (function* () {
      yield* b.wait(0.4); yield* b.walk(E, 17.4); yield* b.jump(E, { tx: 18.6, hold: 0.05, until: (p, t) => p.hang != null || (t > 0.15 && p.onGround) });
      if (b.P(E).hang == null) { yield* b.walk(E, 19.5); yield* grabBar(b, E, 19.5); }
    })(),
  );
  // shimmy to the end of the bars and jump onto the plateau
  yield* b.par(
    (function* () { yield* b.run(T, 1, (p) => p.x > 21.4, {}); yield* b.jump(T, { tx: 25.4, air: true }); })(),
    (function* () { yield* b.wait(0.2); yield* b.run(E, 1, (p) => p.x > 21.4, {}); yield* b.jump(E, { tx: 25.2, air: true }); })(),
  );
  // the fan: up through the column (two gems), across onto the high ledge (the secret), down to the doors
  const onLedge = (role) => b.P(role).onGround && b.P(role).y < 4.5 && b.P(role).x > 27.8;
  for (const [role, x] of [[E, 29.4], [T, 30.4]]) {
    for (let k = 0; k < 4 && !onLedge(role); k++) {   // up the fan, across to the ledge; if it goes wrong, round again
      if (!b.P(role).onGround) yield* b.until(() => b.P(role).onGround, 4, 'landed');
      if (onLedge(role)) break;
      yield* b.walk(role, 25.6, 0.3);
      yield* ride(b, role, 26.5, 2.6);
      yield* b.run(role, 1, (p) => p.x > x - 0.25, { jump: true });
      yield* b.until(() => b.P(role).onGround, 4, 'onto the ledge');
    }
    yield* b.walk(role, x);
  }
  yield* b.until(() => b.L().gems.find((g) => g.kind === 's').taken, 3, 'the secret');
  for (const role of [T, E]) {   // step off the ledge gently, away from the fan's wind
    yield* b.walk(role, 27.5, 0.15, { air: true });
    yield* b.until(() => b.P(role).onGround && b.P(role).y > 11, 4, 'down');
  }
  yield* b.par(b.walk(E, 28.5), b.walk(T, 30.5));
};

S['Babushka Brigade'] = function* (b) {
  yield* b.wait(0.2);
  const gs = b.mobs('granny');
  const sandA = () => gs.filter((g) => g.x > 11 && g.x < 13 && g.y > 16.5).length;
  // her gem above the left balcony
  yield* b.walk(E, 3.1);
  yield* b.jump(E, { tx: 4.8 });
  yield* b.jump(E, { tx: 5.5 });
  yield* b.walk(E, 7.6);
  yield* b.jump(E, { tx: 9.6 });
  // both wait left of the first sandbox: the patrol walks straight in and stays there
  yield* b.walk(T, 9.4);
  yield* b.par(guard(b, E, () => b.L().gates[0].open > 0.9, 20), guard(b, T, () => b.L().gates[0].open > 0.9, 20));
  // over the sandbox (her gem), along the yard, over the second sandbox (his gem): the rest of the committee follows
  yield* b.walk(E, 10.6);
  yield* b.jump(E, { tx: 14.0, via: 12.5 });
  yield* b.walk(T, 10.6);
  yield* b.jump(T, { tx: 14.6 });
  yield* b.walk(T, 16.6);
  yield* b.jump(T, { tx: 20.4, via: 18.5 });
  yield* b.walk(E, 16.6);
  yield* b.jump(E, { tx: 20.6 });
  // wait under the balcony, out of reach of whoever ends up in the sandbox (her handbag reaches a tile and a bit)
  yield* b.par(b.walk(E, 22.4), b.walk(T, 21.7));
  const open2 = () => b.L().gates[1].open > 0.9;
  yield* b.par(guard(b, E, () => open2() || b.L().t > 22, 25), guard(b, T, () => open2() || b.L().t > 22, 25));
  if (!open2()) {   // nobody followed: he fetches a granny and lobs her in
    const free = gs.filter((g) => g.y < 16.5).sort((x, y) => Math.abs(x.x - 20) - Math.abs(y.x - 20))[0];
    yield* b.beat(T, free);
    yield* b.grab(T, free);
    yield* b.walk(T, 20.4, 0.1);
    yield* b.toss(T, -1, false);
    yield* b.until(open2, 5, 'the second sandbox is occupied');
  }
  yield* b.walk(T, 20.4);
  yield* b.jump(T, { tx: 22.0, via: 20.6 });
  // his gem over the balcony, then both onto the shed roof: the secret, her gem
  yield* b.walk(T, 22.5);
  yield* b.jump(T, { tx: 22.5 });
  yield* b.walk(E, 20.4);
  yield* b.jump(E, { tx: 21.8, via: 20.6 });
  // both up onto the shed roof (the secret), however they got scattered on the way
  function* climbShed(role, x) {
    for (let k = 0; k < 6; k++) {
      const p = b.P(role);
      if (p.onGround && p.y < 12.3 && p.x > 22.9) { yield* b.walk(role, x, 0.2); return; }
      if (p.y > 15) { yield* b.walk(role, 20.4, 0.2); yield* b.jump(role, { tx: 21.8, via: 20.6 }); continue; }
      yield* b.walk(role, 21.6, 0.2); yield* b.jump(role, { tx: x });
    }
    throw new Error(`${role} never got onto the shed roof`);
  }
  yield* b.par(climbShed(T, 24.0), (function* () { yield* b.wait(0.3); yield* climbShed(E, 24.9); })());
  yield* b.until(() => b.L().gems.find((g) => g.kind === 's').taken, 3, 'the secret');
  yield* b.jump(E, { tx: 24.5 });
  // down, through both gates, his last gem between them, the doors
  for (const role of [T, E]) { yield* b.run(role, -1, (p) => !p.onGround); yield* b.until(() => b.P(role).onGround, 3, 'down'); }
  yield* b.par(b.walk(E, 25.5), b.walk(T, 24.6));
  yield* b.run(E, 1, (p) => p.x > 27.3 && p.onGround);
  yield* b.walk(E, 29.5);
  yield* b.run(T, 1, (p) => p.x > 27.2 && p.onGround);
  yield* b.walk(T, 27.5);
  yield* b.jump(T, { tx: 27.5 });
  yield* b.walk(T, 30.5);
};

// shimmy along a bar to x (holding the direction)
function* shimmy(b, role, x) {
  for (let n = 0; n < b.FPS * 8; n++) {
    const p = b.P(role);
    if (p.hang == null) throw new Error(`${role} fell off the bar at ${p.x.toFixed(2)}`);
    if (Math.abs(p.x - x) < 0.15) return;
    yield { [role]: x > p.x ? { right: true } : { left: true } };
  }
  throw new Error(`${role} shimmy never got to ${x}`);
}
// jump off a bar and land near tx; if a hit knocks you back onto the bar, let go of jump and try again
function* leap(b, role, tx) {
  let released = true;
  for (let n = 0; n < b.FPS * 6; n++) {
    const p = b.P(role);
    if (n > 8 && p.onGround) return;
    const inp = {};
    const d = tx - p.x;
    if (Math.abs(d) > 0.2) inp[d > 0 ? 'right' : 'left'] = true;
    if (p.hang != null && !released) { released = true; yield { [role]: inp }; continue; }
    inp.jump = true; released = false;
    yield { [role]: inp };
  }
  throw new Error(`${role} leap to ${tx} never landed (at ${b.P(role).x.toFixed(2)},${b.P(role).y.toFixed(2)})`);
}

// up onto a bar from below (or from beside it)
function* grabBar(b, role, x) {
  for (let k = 0; k < 4 && b.P(role).hang == null; k++) yield* b.jump(role, { tx: x, until: (p, t) => p.hang != null || (t > 0.3 && p.onGround) });
  if (b.P(role).hang == null) throw new Error(`${role} missed the bar near ${x}`);
}

// go to a creature wherever it is on the mesa (down a tier or up one) and pick it up
function* fetch(b, role, m) {
  for (let n = 0; n < b.FPS * 10; n++) {
    if (m.state === 'held' && m.by === role) return;
    const p = b.P(role), dx = m.x - p.x, dy = m.y - p.y;
    // both on the lower tier but the top tier between them: go over it
    if (Math.abs(dy) < 0.5 && p.y > 13 && ((p.x < 14 && m.x > 18) || (p.x > 18 && m.x < 14))) { yield* acrossMesa(b, role, m.x < 14 ? 13.3 : 18.7); continue; }
    if (['thrown', 'chute'].includes(m.state)) { yield {}; continue; }
    if (dy < -0.5 && p.onGround) {   // it is up on the top tier: climb from a spot with no roof overhead
      const from = p.x < 16 ? 13.4 : 18.6;
      if (Math.abs(p.x - from) > 0.3) { yield* b.walk(role, from, 0.2); continue; }
      yield* b.jump(role, { tx: Math.max(14.6, Math.min(17.4, m.x)) }); continue;
    }
    if (Math.abs(dy) < 0.5 && Math.abs(dx) < 0.95 && p.onGround) {
      const dir = Math.sign(dx) || p.face;
      if (p.face !== dir) { yield { [role]: dir > 0 ? { right: true } : { left: true } }; continue; }
      yield* b.tap(role, 'act');
      continue;
    }
    yield { [role]: dx > 0 ? { right: true } : { left: true } };
  }
  throw new Error(`${role} could not fetch the ${m.kind} (at ${m.x.toFixed(1)},${m.y.toFixed(1)} ${m.state})`);
}

// on the mesa: get to x on tier one, climbing over the top tier if it is in the way
function* acrossMesa(b, role, x) {
  const p = b.P(role);
  if ((p.x < 14 && x > 18) || (p.x > 18 && x < 14)) {
    if (p.y > 12.5) { yield* b.walk(role, p.x < 14 ? 13.4 : 18.6, 0.2); yield* b.jump(role, { tx: p.x < 14 ? 14.8 : 17.2 }); }
    yield* b.walk(role, x < 14 ? 14.3 : 17.7, 0.2);
    yield* b.walk(role, x < 14 ? 13.3 : 18.7, 0.2, { air: true });   // step down gently, not onto the lip
    yield* b.until(() => b.P(role).onGround, 3, 'down a tier');
  }
  yield* b.walk(role, x, 0.2);
}

S['Everything Everywhere'] = function* (b) {
  const H = () => b.S().heli;
  yield* b.wait(0.2);
  // her gem on the left; both swing across the left lava on the bars and climb the mesa
  yield* b.walk(E, 3.5); yield* b.jump(E, { tx: 3.5 });
  yield* b.par(
    (function* () {
      yield* b.walk(E, 5.4); yield* grabBar(b, E, 6.6);
      yield* shimmy(b, E, 8.5); yield* b.jump(E, { tx: 8.5, air: true, until: (p, t) => t > 0.2 && p.hang != null });
      yield* shimmy(b, E, 9.6); yield* leap(b, E, 11.6);
    })(),
    (function* () {
      yield* b.wait(0.6);
      yield* b.walk(T, 5.4); yield* grabBar(b, T, 6.6);
      yield* shimmy(b, T, 9.6); yield* leap(b, T, 12.0);
    })(),
  );
  // the rain comes early: wait it out under the tin roofs, then up to the top of the mesa (the secret, a gem each)
  const wet = () => { const rn = b.S().rain, per = rn.period, ph = (((b.L().t + (rn.phase || 0)) % per) + per) % per; return ph >= per - rn.dur - rn.warn - 0.5; };
  yield* b.par(b.walk(E, 12.0), acrossMesa(b, T, 19.9));
  yield* b.par(guard(b, E, () => !wet(), 14), guard(b, T, () => !wet(), 14));
  yield* acrossMesa(b, T, 12.5);   // his gem on the lower tier
  yield* b.walk(T, 13.2); yield* b.jump(T, { tx: 16.5 });
  yield* b.walk(E, 13.3); yield* b.jump(E, { tx: 15.4 });
  for (let k = 0; k < 4 && !b.L().gems.find((g) => g.kind === 's').taken; k++) {   // both of them up there, next to it
    if (b.P(T).y > 12.5) { yield* acrossMesa(b, T, 13.4); yield* b.jump(T, { tx: 16.5 }); }
    if (b.P(E).y > 12.5) { yield* acrossMesa(b, E, 13.4); yield* b.jump(E, { tx: 15.4 }); }
    yield* b.wait(0.3);
  }
  yield* b.jump(E, { tx: 15.5 }); yield* b.jump(T, { tx: 16.5 });
  // she waits under the left tin roof; he shelters under the right one between swoops
  yield* b.walk(E, 14.3);
  yield* b.walk(E, 12.0);
  // three times: when it swoops low over the mesa, he lobs whatever it dropped right back up into it (she keeps the rest busy)
  yield* b.race((function* () {
  for (let k = 0; k < 16 && H().state === 'fly' && H().hp > 0; k++) {   // a throw can miss or be shot down: try again next swoop
    const hp0 = H().hp;
    const near = () => b.mobs().filter((m) => !['held', 'thrown', 'chute'].includes(m.state) && m.y <= 14.1 && m.x > 11 && m.x < 21)
      .sort((x, y) => Math.hypot(x.x - b.P(T).x, x.y - b.P(T).y) - Math.hypot(y.x - b.P(T).x, y.y - b.P(T).y))[0];
    // anything can go wrong (it wriggles free, a punch from her bumps him): put it down and try the next swoop
    try {
      yield* b.until(() => near(), 20, 'something on the mesa to throw');
      let tSw = 4.5; while (tSw < b.L().t + 2.6) tSw += 9;
      if (b.L().t < tSw - 4) yield* acrossMesa(b, T, 19.9);
      yield* guard(b, T, () => b.L().t > tSw - 2.4, 12);
      let m = null;
      for (let n = 0; n < b.FPS * 6 && !(m = near()); n++) yield {};
      if (!m) continue;
      yield* fetch(b, T, m);
      if (b.P(T).y > 12.5) yield* b.jump(T, { tx: 15.0 });
      yield* b.walk(T, 15.0, 0.12);
      yield* b.face(T, 1);
      let tNext = 4.5; while (tNext < b.L().t - 0.4) tNext += 9;
      if (tNext - b.L().t > 2.4) { yield* b.toss(T, 1, false); continue; }   // too late for this swoop
      for (let n = 0; n < b.FPS * 3.2 && !(Math.abs(H().x - 15.75) < 0.55 && H().y > 9.2); n++) yield {};
      yield* b.toss(T, 1, false);
      for (let n = 0; n < b.FPS * 1.5 && H().hp >= hp0; n++) yield {};
    } catch (e) {
      if (b.P(T).carry) yield* b.toss(T, 1, false);
    }
  }
  })(), guard(b, E, () => false, 200));
  if (H().hp > 0) throw new Error(`the helicopter still has ${H().hp} hp`);
  yield* b.until(() => b.L().gates[0].open > 0.9, 8, 'the helicopter down, the gate open');
  // down the right side: his bars (and a gem off them), her long jump; both into the booth
  if (b.P(E).hang == null) { yield* acrossMesa(b, E, 20.5); if (b.P(E).hang == null) yield* grabBar(b, E, 22.5); }
  yield* shimmy(b, E, 25.8); yield* leap(b, E, 27.4);
  yield* b.walk(E, 29.5);
  if (b.P(T).hang == null) { yield* acrossMesa(b, T, 20.5); if (b.P(T).hang == null) yield* grabBar(b, T, 22.5); }
  yield* shimmy(b, T, 23.5); yield* b.jump(T, { tx: 23.5, air: true, until: (p, t) => t > 0.2 && p.hang != null });
  yield* shimmy(b, T, 25.8); yield* leap(b, T, 26.8);
  yield* b.walk(T, 26.6);
  yield* b.jump(T, { tx: 26.6, until: (p, t) => p.hang != null || (t > 0.2 && p.onGround) });
  if (b.P(T).hang != null) { yield* b.tap(T, 'act'); yield* b.until(() => b.P(T).onGround, 2, 'off the bar'); }
  yield* b.walk(T, 30.5);
};

for (const k of Object.keys(S)) S[k] = medic(S[k]);
module.exports = S;
