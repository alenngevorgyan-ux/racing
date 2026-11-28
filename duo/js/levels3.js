// Book III: Trouble. Fifteen rooms where things fight back.
// Every room here has flags.action: hearts, fists, throws, creatures. She is quicker, he is stronger.
// tip: a sticky note shown when the room starts; {punch} {act} {jump} {hand} become the right keys.
(() => {
  const make = LEVELS.make;
  const room = (name, note, par, tip, fn) => {
    const d = make(name, note, par, (a) => { a.flag('action', true); fn(a); });
    d.tip = tip;
    return d;
  };

  LEVELS.push(
    // 30 — the first dog. Punch, grab, throw; the dog is a fine weight for a plate.
    room('Good Boy', 'A good boy, they said. Somebody has to keep that plate down, and it will not be one of you.', 50,
      '<b>New:</b> {punch} punch (three in a row: the big one) · {act} by a dizzy dog: pick it up · {act} again: drop it in front of you, or throw it far while running',
      (a) => {
        a.solid(13, 15, 1, 30);
        a.clear(13, 15, 16, 17); a.solid(16, 16, 16, 17, 'G');          // the ditch
        a.clear(13, 15, 19, 20); a.set(15, 19, 'p'); a.set(15, 20, 'p');  // the pen
        a.solid(1, 8, 24, 24);                                           // the fence
        a.obj({ type: 'gate', x: 24, y: 9, w: 1, h: 4, by: ['p'] });
        a.solid(11, 11, 4, 8);
        a.set(12, 2, '1'); a.set(12, 3, '2');
        a.obj({ type: 'dog', x: 12.5, y: 13, sleep: true });
        a.set(12, 10, 'h');
        a.set(9, 5, 'e'); a.set(9, 7, 't'); a.set(9, 17, 'e'); a.set(9, 20, 't'); a.set(10, 26, 'e'); a.set(10, 30, 't');
        a.set(11, 22, 's');
        a.set(12, 27, 'E'); a.set(12, 29, 'T');
      }),
  );
})();
