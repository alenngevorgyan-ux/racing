// Book III: Trouble, rooms 41–44. (Same tools as levels3.js.)
(() => {
  const make = LEVELS.make;
  const room = (name, note, par, tip, fn) => {
    const d = make(name, note, par, (a) => { a.flag('action', true); fn(a); });
    d.tip = tip;
    return d;
  };
  LEVELS.push(
    // 41 — big dogs. Only he can lift them, only she can outrun them. Pianos, on request.
    room('Bad Dog Day', 'They are not bad dogs. They are big dogs having a bad day. Run past, let them follow you into the hole, then call for the pianos.', 35,
      '<b>Big dogs:</b> her fists only annoy them; only Alen can lift one ({act.tide}). They are slow and cannot climb — lead them into the pen. The levers call down pianos.',
      (a) => {
        a.solid(14, 15, 1, 30);
        a.clear(14, 15, 16, 17); a.set(15, 16, 'p'); a.set(15, 17, 'p');   // the pen
        a.solid(1, 9, 20, 20);                                             // the fence
        a.obj({ type: 'gate', x: 20, y: 10, w: 1, h: 4, by: ['p'] });
        a.solid(9, 9, 27, 30);                                             // the high porch with the doors
        a.set(13, 1, '1'); a.set(13, 2, '2');
        // a small one on the porch steps, and the first big one, dozing by the pen
        a.obj({ type: 'dog', x: 8.6, y: 14, sleep: true });
        a.obj({ type: 'bigdog', x: 13.2, y: 14, range: 2, sleep: true });
        a.obj({ type: 'bigdog', x: 23.8, y: 14, range: 1.5, sleep: true });   // asleep right under where the pianos land
        // two levers, two pianos, one on top of the other: a staircase
        a.set(13, 21, 'k'); a.set(13, 26, 'm');
        a.obj({ type: 'drop', x: 24.5, kind: 'piano', by: ['k'], warn: 1.2, stay: 0 });
        a.obj({ type: 'drop', x: 24.5, kind: 'piano', by: ['m'], warn: 1.2, stay: 0 });
        a.set(12, 10, 'h'); a.set(12, 22, 'h'); a.set(12, 19, 'h');
        a.set(11, 4, 'e'); a.set(10, 17, 'e'); a.set(12, 28, 'e');
        a.set(11, 10, 't'); a.set(11, 14, 't'); a.set(8, 25, 't');
        a.set(10, 24, 's');
        a.set(8, 28, 'E'); a.set(8, 30, 'T');
      }),
    // 42 — the roof is gone, the floor is lava on a timer. One umbrella, two of you.
    room('Meltdown', 'The roof gave up. The rain eats paper, the floor breathes fire every nine seconds. There is one umbrella, and it is big enough for two if you stand very close.', 55,
      '<b>Acid rain</b> falls where the roof is open: get under something, or under the umbrella ({act} to pick it up; it covers whoever stands right next to you). In the air, hold {jump} to float. The fan lifts you — with the umbrella, much faster.',
      (a) => {
        a.flag('rain', { period: 11, dur: 4.5, warn: 2, phase: 0 });
        a.rows([
          '#######........................#',
          '#..............................#',
          '#.........................t....#',
          '#............................s.#',
          '#...........................####',
          '#..............................#',
          '#........###..####........e....#',
          '#..............................#',
          '#..............................#',
          '#..............................#',
          '#h.............et..............#',
          '#.12.u....................f.E.T#',
          '#######...===......===...#######',
          '#######........##........#######',
          '#######........##........#######',
          '#######...e...####..t....#######',
          '################################',
          '################################',
        ]);
        a.obj({ type: 'flood', x0: 7, x1: 24, y0: 17, y1: 14, kind: 'M', auto: 9, phase0: 0, rise: 1.5, hold: 2.5, drain: 1.5 });
      }),
    // 43 — the courtyard belongs to them. Slippers in volleys, sandboxes as prisons.
    room('Babushka Brigade', 'The courtyard has a committee. The committee has slippers. A granny cannot climb out of a sandbox, but she can still throw.', 45,
      '<b>Grannies</b> cannot climb, not even one step: a sandbox holds them. {punch} a flying slipper and it goes back to its owner. A granny who lands on her back drops a pie — it heals.',
      (a) => {
        a.rows([
          '################################',
          '#.........................#.#..#',
          '#.........................#.#..#',
          '#.........................#.#..#',
          '#.........................#.#..#',
          '#.........................#.#..#',
          '#.........................#.#..#',
          '#.........................#.#..#',
          '#.........................#.#..#',
          '#.........................#.#..#',
          '#.......................e.#.#..#',
          '#.......................s.#.#..#',
          '#....e......e.....t...t####.#..#',
          '#..........................t...#',
          '#...####.............####......#',
          '#12......h...................ET#',
          '###########pp#####qq############',
          '################################',
        ]);
        a.obj({ type: 'gate', x: 26, y: 13, w: 1, h: 3, by: ['p'] });
        a.obj({ type: 'gate', x: 28, y: 13, w: 1, h: 3, by: ['q'] });
        a.obj({ type: 'granny', x: 5.5, y: 14, range: 1 });     // the committee: two on balconies, one on patrol
        a.obj({ type: 'granny', x: 22.5, y: 14, range: 1 });
        a.obj({ type: 'granny', x: 15.5, y: 16, range: 1.5 });
        a.set(13, 15, 'h'); a.set(10, 20, 'h');
      }),
    // 44 — the finale. Everything at once, and a helicopter that thinks it owns the sky.
    room('Everything Everywhere', 'It has a helicopter. You have a grandmother, a dog and each other. When it comes down low to look at you, give it something to look at.', 90,
      '<b>The helicopter</b> only feels things thrown into it. When it swoops down over the middle, throw what it dropped on you straight back up ({act} standing still: a lob). Or feed a creature to a cannon. Three hits.',
      (a) => {
        a.flag('rain', { period: 18, dur: 4, warn: 2.5, phase: 7 });
        a.rows([
          '######....................######',
          '#...........................#..#',
          '#...........................#..#',
          '#...........................#..#',
          '#...........................#..#',
          '#...........................#..#',
          '#...........................#..#',
          '#...........................#..#',
          '#...........................#..#',
          '#..............et...........#..#',
          '#...........................#..#',
          '#.......e.......s......t....#..#',
          '#..e..====....####....====t.#..#',
          '#...........t.####.............#',
          '#.........############.........#',
          '#12uh.....############.......ET#',
          '######MMMM############MMMM######',
          '################################',
        ]);
        a.obj({ type: 'heli', path: [[4.5, 3.5], [15.75, 9.6], [27, 3.5]], seg: 4.5, hp: 3, name: 'THE HELICOPTER', cd: 8,   // it holds fire while you cross the bars
          fire: { every: 5.2, burst: 3, aim: 1.3 }, drop: { kinds: ['granny', 'dog'], every: 9, max: 2, first: 12.5 } });
        a.obj({ type: 'gate', x: 28, y: 13, w: 1, h: 3, by: ['b'] });
        a.obj({ type: 'cannon', x: 3.5, y: 15.2, power: 21, sweep: [-80, -48], period: 3.2 });
        a.obj({ type: 'cannon', x: 26.5, y: 15.2, power: 21, sweep: [-132, -100], period: 3.6, phase: 0.5 });
        a.solid(13, 13, 10, 10); a.solid(13, 13, 21, 21);   // a lip at each edge of the mesa: a slipper should not knock you into the lava
        a.set(12, 21, 'h'); a.set(14, 27, 'h');
        a.solid(9, 9, 11, 12); a.solid(9, 9, 19, 20);   // two tin roofs on the mesa: shelter from the rain and the bullets
      }),
  );
})();
