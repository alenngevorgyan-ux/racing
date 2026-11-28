// Book III bot runs (see run3.js). E = Asya (she), T = Alen (he).
'use strict';
const E = 'ember', T = 'tide';
const S = {};

S['Good Boy'] = function* (b) {
  yield* b.wait(0.2);
  // the porch: both hop up for the first two gems
  yield* b.walk(E, 2.9);
  yield* b.jump(E, { tx: 5.5 });
  yield* b.jump(E, { tx: 5.5 });
  yield* b.par(
    (function* () { yield* b.walk(E, 7.6); yield* b.jump(E, { tx: 9.6 }); })(),
    (function* () { yield* b.walk(T, 2.9); yield* b.jump(T, { tx: 7.4 }); yield* b.jump(T, { tx: 7.5 }); yield* b.walk(T, 8.6); yield* b.jump(T, { tx: 10.4 }); })(),
  );
  // she wakes the dog, knocks it dizzy and carries it to the pen
  yield* b.walk(E, 9.4);
  const dog = b.mobs('dog')[0];
  yield* b.until(() => dog.state !== 'sleep', 4, 'the dog wakes');
  yield* b.beat(E, dog);
  yield* b.grab(E, dog);
  yield* b.walk(E, 15.6, 0.15);
  yield* b.jump(E, { tx: 18.45, via: 17.5 });
  yield* b.toss(E, 1, false);                                    // a lob, into the pen
  yield* b.until(() => dog.onGround && dog.x > 19 && dog.x < 21 && dog.y > 15.5, 4, 'the dog in the pen');
  yield* b.until(() => b.L().gates[0].open > 0.9, 4, 'the gate opens');
  // over the ditch and the pen, through the gate
  yield* b.walk(T, 15.6);
  yield* b.jump(T, { tx: 18.5, via: 17.5 });
  yield* b.jump(T, { tx: 21.6, via: 20.5 });
  yield* b.jump(E, { tx: 21.4 });
  yield* b.par(b.walk(E, 21.6), b.walk(T, 22.6));
  yield* b.jump(E, { tx: 22.4 });                                   // the secret, with him right there
  yield* b.par(
    (function* () { yield* b.walk(E, 25.8); yield* b.jump(E, { tx: 26.5 }); yield* b.walk(E, 27.5); })(),
    (function* () { yield* b.walk(T, 29.4); yield* b.jump(T, { tx: 30.5 }); yield* b.walk(T, 29.5); })(),
  );
};

module.exports = S;
