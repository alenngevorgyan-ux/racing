// Book III: Trouble, rooms 31–35. (Same tools as levels3.js.)
(() => {
  const make = LEVELS.make;
  const room = (name, note, par, tip, fn) => {
    const d = make(name, note, par, (a) => { a.flag('action', true); fn(a); });
    d.tip = tip;
    return d;
  };
  void room;
  LEVELS.push(
    // 31 — the courtyard. Slippers fly; a slipper punched in flight goes back to its owner.
    // The sandbox has a plate under the sand, and a granny cannot climb out of a sandbox.
    room('Babushka', 'The courtyard has rules. Hats on, no running, and Grandma decides who goes through the gate.', 36,
      '<b>Slippers!</b> {punch} one in flight to send it back · she takes three of Asya\'s punches, two of Alen\'s · a granny in the sandbox keeps the gate open',
      (a) => {
        a.solid(14, 15, 4, 5);                                              // a bench by the door
        a.solid(14, 15, 8, 9);                                              // the long bench
        a.solid(12, 15, 10, 11);                                            // the kiosk: steps up
        a.solid(10, 10, 12, 17);                                            // the balcony
        a.clear(16, 16, 19, 20); a.set(16, 19, 'p'); a.set(16, 20, 'p');    // the sandbox, with a plate under the sand
        a.solid(1, 10, 25, 25);                                             // the house wall
        a.obj({ type: 'gate', x: 25, y: 11, w: 1, h: 5, by: ['p'] });
        a.solid(9, 9, 27, 30);                                              // a window ledge over the doors
        a.set(15, 2, '1'); a.set(15, 3, '2');
        a.obj({ type: 'granny', x: 14.5, y: 16, range: 2 });
        a.obj({ type: 'granny', x: 15.5, y: 10, range: 1.5 });
        a.obj({ type: 'granny', x: 28.5, y: 9, range: 1 });
        a.set(9, 14, 'h'); a.set(15, 23, 'h');
        a.set(12, 4, 'e'); a.set(12, 5, 't'); a.set(13, 8, 't'); a.set(11, 11, 'e');
        a.set(9, 13, 't'); a.set(9, 17, 'e'); a.set(7, 15, 's');
        a.set(13, 23, 'e'); a.set(13, 22, 't');
        a.set(15, 27, 'E'); a.set(15, 29, 'T');
      }),
    // 32 — a street with holes in the roof. The rain comes every ten seconds and it burns.
    // One umbrella, a fan that carries you over the rooftops, and a dog asleep in the only bus stop.
    room('Acid Rain', 'The forecast says green, with a chance of holes in your coat. Ten seconds of dry, then run for cover.', 24,
      '<b>Acid rain</b> falls through the holes in the roof: get under something · {act} picks up the umbrella: it covers you and whoever stands close · in the air, hold {jump} to float',
      (a) => {
        a.flag('rain', { period: 10, dur: 4, warn: 2, phase: 0 });
        a.clear(0, 0, 5, 26);                                               // the roof is gone over the street
        a.solid(14, 14, 7, 9);                                              // an awning
        a.set(15, 5, 'C');                                                  // a crate: he can hold it over his head
        a.set(15, 12, 'f');                                                 // a vent that blows straight up
        a.solid(5, 5, 13, 17);                                              // the rooftop
        a.solid(6, 15, 18, 19);                                             // the building
        a.solid(11, 11, 21, 25);                                            // the bus stop
        a.set(15, 2, '1'); a.set(15, 3, '2'); a.set(15, 4, 'u');
        a.obj({ type: 'dog', x: 23.5, y: 16, sleep: true });
        a.set(14, 22, 'h');
        a.set(15, 6, 'e'); a.set(13, 8, 't');
        a.set(8, 12, 'e'); a.set(6, 12, 't'); a.set(2, 12, 's');
        a.set(4, 14, 't'); a.set(4, 16, 'e');
        a.set(10, 22, 'e'); a.set(10, 24, 't');
        a.set(15, 28, 'E'); a.set(15, 30, 'T');
      }),
    // 33 — the boiler room. The lever that opens the way out also opens the furnace.
    // Pull it and jump for the bars; on the far side the floor fills with amber every few seconds:
    // she wades through it, he hangs above it and complains.
    room('The Floor Is Lava', 'The lever is labelled DO NOT. The door is behind the lever. You see the problem.', 32,
      'Lava! Jump at a bar to <b>hang</b> from it · {jump} from a bar to reach the next one · {act} lets go',
      (a) => {
        a.solid(12, 12, 2, 17, '=');                                        // bars over the furnace floor
        a.solid(1, 10, 15, 15);                                             // the furnace wall
        a.obj({ type: 'gate', x: 15, y: 11, w: 1, h: 5, by: ['k'] });
        a.obj({ type: 'flood', x0: 1, x1: 14, y0: 17, y1: 13.9, kind: 'M', by: ['k'], rise: 1.2, hold: 4, drain: 1 });
        a.set(15, 2, 'k');
        a.solid(12, 12, 18, 21, '='); a.solid(12, 12, 24, 27, '=');        // bars over the amber room
        a.obj({ type: 'flood', x0: 17, x1: 27, y0: 17, y1: 13.9, kind: 'L', auto: 11, phase0: 2, rise: 2, hold: 3.5, drain: 1.5 });
        a.set(15, 23, 'm');
        a.solid(12, 12, 28, 30);                                            // the way out
        a.solid(1, 8, 28, 28);
        a.obj({ type: 'gate', x: 28, y: 9, w: 1, h: 3, by: ['m'] });
        a.set(15, 4, '1'); a.set(15, 5, '2');
        a.obj({ type: 'pup', x: 9.5, y: 16, sleep: true });              // asleep while you read the note
        a.set(15, 12, 'h');
        a.set(15, 7, 'e'); a.set(15, 10, 't'); a.set(11, 5, 'e'); a.set(11, 11, 't');
        a.set(11, 16, 's');
        a.set(15, 21, 'e'); a.set(15, 25, 'e'); a.set(11, 19, 't'); a.set(11, 26, 't');
        a.set(11, 29, 'E'); a.set(11, 30, 'T');
      }),
    // 34 — a moat of lava nine tiles wide. She cannot jump it; he can throw her over it.
    // On the far side she lowers the drawbridge for him, he throws her up to the shelf, she works the lift.
    room('Throw Me', 'He has been saying it for years: "I could throw you across a river." Tonight it is lava, and she says fine.', 38,
      '<b>Alen:</b> tap {act.tide} next to Asya to lift her · throw while running: she flies far · throw standing still: she goes straight up',
      (a) => {
        a.solid(13, 15, 1, 8);                                              // this bank
        a.solid(16, 16, 9, 17, 'M');                                        // the moat
        a.solid(13, 15, 18, 30);                                            // the far bank
        a.obj({ type: 'mover', x: 18, y: 13.5, w: 9, h: 0.5, dx: -9, dy: 0, by: ['k'] });     // the drawbridge
        a.set(12, 19, 'k');
        a.solid(10, 10, 22, 24);                                            // the shelf
        a.set(9, 22, 'q');
        a.obj({ type: 'mover', x: 25, y: 13, w: 1.5, h: 0.5, dx: 0, dy: -3, by: ['q'] });     // the lift, run from the shelf
        a.solid(8, 8, 27, 30);                                              // the landing with the doors
        a.set(12, 28, 'C'); a.set(12, 29, 'C');                             // crates: for throwing at things
        a.set(12, 3, '1'); a.set(12, 2, '2');
        a.obj({ type: 'dog', x: 27.5, y: 13, range: 2 });
        a.set(12, 23, 'h');
        a.set(8, 4, 'e');                                                   // only from his hands
        a.set(9, 12, 'e'); a.set(10, 15, 'e');                              // on her way over
        a.set(12, 12, 't'); a.set(12, 16, 't');                             // on the bridge
        a.set(9, 23, 'e'); a.set(11, 25, 't'); a.set(7, 29, 't');
        a.set(5, 28, 's');
        a.set(7, 28, 'E'); a.set(7, 30, 'T');
      }),
    // 35 — the dog park. Three sleepers in the tunnel (tiptoe), the pups in the yard, and Barbos.
    // Every gate here has a plate in a pit, and the only weights around have four legs.
    room('Pack', 'Nobody walks these dogs. These dogs walk the yard. Tiptoe past the sleepers. Barbos sleeps across the doorway, and he weighs more than both of you.', 38,
      '<b>Sleeping dogs:</b> hold {act} and walk to tiptoe past · Barbos is too heavy for Asya: Alen lifts him · a thrown dog knocks the others over',
      (a) => {
        a.solid(13, 15, 1, 30);                                             // the yard
        a.solid(10, 10, 3, 10);                                             // the tunnel roof
        a.clear(13, 14, 14, 15); a.set(14, 14, 'p'); a.set(14, 15, 'p');    // the first pit (too deep for a pup)
        a.solid(1, 8, 21, 21);
        a.obj({ type: 'gate', x: 21, y: 9, w: 1, h: 4, by: ['p'] });
        a.clear(13, 14, 24, 25); a.set(14, 24, 'q'); a.set(14, 25, 'q');    // Barbos's pit
        a.solid(11, 12, 26, 27);                                            // Barbos's house
        a.solid(1, 8, 28, 28);
        a.obj({ type: 'gate', x: 28, y: 9, w: 1, h: 4, by: ['q'] });
        a.set(12, 1, '2'); a.set(12, 2, '1');
        for (const x of [5.5, 7.5, 9.5]) a.obj({ type: 'dog', x, y: 13, sleep: true });
        a.obj({ type: 'pup', x: 17.5, y: 13, range: 2 });
        a.obj({ type: 'pup', x: 19.5, y: 13, range: 2 });
        a.obj({ type: 'bigdog', x: 22.9, y: 13, sleep: true, range: 1.5 });
        a.set(12, 12, 'h'); a.set(12, 17, 'h'); a.set(12, 22, 'h');
        a.set(12, 6, 'e'); a.set(12, 8, 't');
        a.set(9, 14, 'e'); a.set(10, 18, 't'); a.set(12, 19, 'e');
        a.set(12, 23, 't'); a.set(9, 24, 'e'); a.set(9, 26, 't');
        a.set(8, 27, 's');
        a.set(12, 29, 'E'); a.set(12, 30, 'T');
      }),
  );
})();
