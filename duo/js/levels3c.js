// Book III: Trouble, rooms 36–40. (Same tools as levels3.js.)
(() => {
  const make = LEVELS.make;
  const room = (name, note, par, tip, fn) => {
    const d = make(name, note, par, (a) => { a.flag('action', true); fn(a); });
    d.tip = tip;
    return d;
  };

  LEVELS.push(
    // 36 — goons on rooftops. Kiosks for cover, run while they reload, climb up and punch them off.
    room('Sniper Alley', 'Four men in striped jumpers, four rooftops, one alley. They aim for a long breath, then they don\'t miss. Count to three, run.', 55,
      'A dotted line means a gun is aiming at you: get under a roof or behind a wall. Climb up and {punch} them off their roof.',
      (a) => {
        a.solid(12, 12, 1, 5); a.solid(12, 14, 5, 5);                  // the start shelter (walk out under the post)
        a.solid(12, 15, 9, 11); a.solid(14, 15, 8, 8);                 // roof 1 and its step
        a.solid(12, 12, 12, 15); a.solid(12, 14, 15, 15);              // a kiosk next to it
        a.solid(15, 15, 17, 17); a.solid(13, 15, 18, 18);              // steps up to roof 2
        a.solid(11, 15, 19, 21);
        a.solid(14, 15, 23, 23); a.solid(12, 15, 24, 24);              // steps up to roof 3
        a.solid(10, 15, 25, 27);
        a.solid(8, 15, 28, 30);                                        // the last roof, with the doors
        a.solid(10, 11, 12, 12); a.solid(10, 11, 15, 15); a.solid(9, 10, 21, 21); a.solid(8, 9, 27, 27);   // parapets: cover from the next roof
        a.set(15, 2, '1'); a.set(15, 3, '2');
        a.set(7, 28, 'E'); a.set(7, 30, 'T');
        a.obj({ type: 'goon', x: 10.6, y: 12, range: 1.2 });
        a.obj({ type: 'goon', x: 20.2, y: 11, range: 0.6 });
        a.obj({ type: 'goon', x: 26.2, y: 10, range: 0.6 });
        a.obj({ type: 'goon', x: 29.5, y: 8, range: 0.6 });
        a.set(15, 12, 'h'); a.set(15, 22, 'h');
        a.set(9, 10, 'e'); a.set(8, 20, 'e'); a.set(14, 22, 'e');
        a.set(15, 13, 't'); a.set(12, 18, 't'); a.set(13, 23, 't');
        a.set(8, 26, 's');
      }),

    // 37 — moving day. The crane drops a piano wherever it likes; ride the wave of pianos up to the doors.
    room('Piano Movers', 'Moving day at the music shop. The crane drops whatever it is holding, on a schedule nobody wrote down. Stand on what falls, not under it.', 80,
      'A shadow and a <b>!</b> on the floor: something is coming down there. A piano that has landed is a step, for a few seconds. Hold {act} and walk to tiptoe past a sleeping dog.',
      (a) => {
        a.solid(12, 12, 1, 3);                                         // a shelf over the door you came in by
        a.solid(12, 14, 11, 14);                                       // first landing (the tunnel under it stays open)
        a.solid(8, 14, 14, 18);                                        // second landing
        a.solid(4, 4, 19, 30);                                         // the top floor, with the doors; the storeroom below
        a.set(15, 1, 'k'); a.set(15, 2, '1'); a.set(15, 3, '2');
        a.set(3, 27, 'E'); a.set(3, 29, 'T');
        a.obj({ type: 'drop', x: 5.5, kind: 'piano', by: ['k'], warn: 1.3, stay: 0 });          // the lever lets one go (stays)
        // the wave: one after the other, up the stairs, every four and a half seconds
        a.obj({ type: 'drop', x: 9, kind: 'piano', every: 5.2, phase: 0, warn: 1.2, stay: 3 });
        a.obj({ type: 'drop', x: 12.2, kind: 'piano', every: 5.2, phase: 1.7, warn: 1.2, stay: 3 });
        a.obj({ type: 'drop', x: 16.5, kind: 'piano', every: 5.2, phase: 3.4, warn: 1.2, stay: 3 });
        // and on the top floor, on the way to the doors, whatever else the crane is holding
        a.obj({ type: 'drop', x: 22, kind: 'anvil', every: 3.5, phase: 0.5, warn: 1, stay: 0.8 });
        a.obj({ type: 'drop', x: 24.6, kind: 'safe', every: 3.5, phase: 2.2, warn: 1, stay: 0.8 });
        a.obj({ type: 'dog', x: 27.2, y: 16, sleep: true, range: 2 });   // the storeroom has a guard. A sleeping one
        a.set(11, 1, 'e'); a.set(11, 3, 't');
        a.set(12, 9, 'e'); a.set(11, 13, 't'); a.set(7, 18, 'e'); a.set(13, 22, 'e'); a.set(15, 29, 't');
        a.set(4, 16, 's');
        a.set(15, 20, 'h');
      }),

    // 38 — the circus. Banana peels, two cannons, a granny, a dog that chases you onto the peels.
    room('Slapstick', 'Somebody left a circus here. Two cannons, a lot of bananas and a granny who did not buy a ticket. Get in the cannon. Yes, you.', 40,
      '{act} next to a cannon: climb in. It fires by itself (or {jump}). Bananas: running onto one is a bad idea, for dogs too.',
      (a) => {
        a.solid(16, 16, 10, 20, 'M');                                  // the lava under the big top
        a.solid(9, 9, 12, 19); a.solid(5, 8, 12, 12);                  // the high stand with the doors (and a back wall to land against)
        a.set(15, 2, '1'); a.set(15, 3, '2');
        a.set(8, 14, 'E'); a.set(8, 18, 'T');
        a.obj({ type: 'cannon', x: 8.2, y: 15.1, ang: -45, power: 24, sweep: [-46, -44], period: 2.2 });
        a.obj({ type: 'cannon', x: 26.2, y: 15.1, ang: -118, power: 26, sweep: [-120, -116], period: 2.6 });
        a.solid(15, 15, 9, 9); a.solid(14, 15, 21, 21);                // fences at the edge of the lava: a slide (or a slap) stops here
        a.set(15, 4, 'b'); a.set(15, 6, 'b'); a.set(15, 22, 'b'); a.set(15, 28, 'b');
        a.obj({ type: 'granny', x: 30.2, y: 16, range: 0.4 });
        a.obj({ type: 'dog', x: 29.5, y: 16, range: 1 });
        a.set(10, 16, 'e'); a.set(12, 21, 't');                        // on the first cannon's way
        a.set(12, 24, 'e'); a.set(8, 21, 't');                         // on the second one's
        a.set(15, 5, 't'); a.set(12, 30, 'e');
        a.set(7, 16, 's');
        a.set(14, 27, 'h');
      }),

    // 39 — a helicopter over the junkyard: it aims, it fires, it drops dogs. Hut to hut, and someone has to go over the roofs.
    room('Chopper', 'A helicopter has been circling the junkyard all morning. It drops dogs. On parachutes. The keys to the garage are on its roof, of course.', 30,
      'When the dotted line finds you, get under a roof. The lever for the garage is up top: Alen, {act.tide} next to Asya lifts her; {act.tide} again standing still throws her up.',
      (a) => {
        a.solid(11, 11, 1, 5); a.solid(12, 14, 5, 5);                  // the shed you start in
        a.solid(13, 13, 9, 13); a.solid(14, 14, 9, 9); a.solid(14, 14, 13, 13);     // hut one (walk in under the posts)
        a.solid(13, 13, 17, 21); a.solid(14, 14, 17, 17); a.solid(14, 14, 21, 21);  // hut two
        a.solid(11, 11, 24, 30);                                       // the garage roof
        a.obj({ type: 'gate', x: 24, y: 12, w: 1, h: 4, by: ['k'] });   // and its door
        a.set(10, 29, 'k');                                            // and the lever, up on its roof
        a.set(15, 2, '1'); a.set(15, 3, '2');
        a.set(15, 27, 'E'); a.set(15, 29, 'T');
        a.obj({ type: 'heli', path: [[5, 3.2], [27, 3.2]], seg: 7, fire: { every: 2.8, burst: 4, aim: 1.1 }, drop: { kinds: ['dog', 'pup'], every: 9, max: 2, first: 6 } });
        a.set(12, 11, 'e'); a.set(12, 19, 'e'); a.set(10, 26, 'e');    // over the roofs
        a.set(15, 11, 't'); a.set(15, 15, 't'); a.set(15, 22, 't');    // through the huts and the open ground
        a.set(13, 28, 's');
        a.set(15, 10, 'h'); a.set(15, 19, 'h');
      }),

    // 40 — the demolition site. Iron balls on chains sweep the floor and the girder; bars over the lava between them.
    room('Wrecking Crew', 'They are taking the old building down today, with you still in it. The balls swing on a beat. Learn the beat.', 35,
      'A wrecking ball knocks you a long way: the walls are your friends. Over the lava, hang from the bars ({jump} up to the higher ones).',
      (a) => {
        a.solid(16, 16, 12, 20, 'M');                                  // the cellar is on fire
        a.solid(15, 15, 10, 10); a.solid(13, 15, 11, 11);              // the wall at the end of the yard (and a step)
        a.solid(10, 10, 12, 15, '='); a.solid(8, 8, 17, 20, '=');      // bars over the lava, the second pair higher
        a.solid(11, 15, 21, 30);                                       // the last girder, the doors at its end
        a.solid(8, 10, 21, 21);                                        // a bumper where the bars end: a ball sends you into it, not back
        a.set(15, 2, '1'); a.set(15, 3, '2');
        a.set(10, 29, 'E'); a.set(10, 30, 'T');
        a.obj({ type: 'ball', x: 7, y: 8, len: 5.4, amp: 40, period: 2.6, phase: 0 });          // it passes just over your head: don't jump into it
        a.obj({ type: 'ball', x: 25.5, y: 3, len: 7, amp: 30, period: 2.4, phase: 0.25 });     // sweeps the girder, never the bars
        a.obj({ type: 'dog', x: 25, y: 11, range: 2.5 });
        a.set(14, 6, 'e'); a.set(15, 8, 't');                          // in the yard, where the first ball sweeps
        a.set(9, 16, 't'); a.set(7, 18, 'e');                          // between the bars, over the bars
        a.set(10, 24, 'e'); a.set(8, 27, 't');                         // on the girder, under the second ball
        a.set(8, 29, 's');
        a.set(14, 4, 'h'); a.set(10, 22, 'h');
      }),
  );
})();
