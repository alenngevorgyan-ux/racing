# Kart Duo

A retro PS1-style kart racer for two players online, in the browser. No server and no install: the two browsers connect directly (WebRTC via PeerJS).

## How to play

1. Open the game, enter a name, pick a racer and press **Create room**.
2. Copy the link and send it to your partner. They open it and press **JOIN!**
3. In the room each player picks a racer; track, mode (EASY / HARD) and laps are chosen together. Both press **READY!** and the race starts.
4. After the race **BACK TO ROOM** returns you both to the same room.

Controls: arrows / WASD to steer, gas and brake. **SPACE** drifts (hold while turning, release for a turbo: blue sparks = TURBO, orange = SUPER TURBO). **SHIFT** fires nitro (blue cans on the track). 1–4 send emojis. Phones get on-screen buttons.

## Tracks

Red Canyon, Sunny Coast, Sunset Forest, Night Pass, Neon City, Volcano Rush, Jungle Ruins, Sky Road. Tunnels, bridges over water, lava fields, ice, rainbow arches, ramps, boost pads, oil and mud, rolling obstacles. **HARD** adds more obstacles, faster movers and narrow road sections.

## Characters

Fox, Bunny, Bulldog, Raccoon: sprites in `assets/chars` (source sheet in `assets/src`).

## Run locally

```
python3 -m http.server 8000
```
Then open http://localhost:8000

## Code

- `js/chars.js`: character frames, size normalisation, frame choice by steering angle
- `js/sprites.js`: procedural scenery and obstacles
- `js/tracks.js`: the 8 tracks (layout, zones, obstacles, EASY/HARD, textures, backdrops, minimap)
- `js/game.js`: 2.5D renderer, physics (steering, drift, jumps), HUD, lobby, sync
- `js/net.js`: the two-player connection

## Двое (`duo/`)

A co-op platformer for two drawn like a pencil sketch on paper, with gouache only where attention is. Asya (she, player 1) and Alen (he, player 2). One keyboard or online (same connection code as the racer). 44 rooms in three books:

- **Book I · Doors** (1–15) and **Book II · Second Book** (16–29): plates, amber and blue, swap stones, gravity, tethers, saws, the rising shadow.
- **Book III · Trouble** (30–44): the rooms fight back. Angry dogs, a big dog only Alen can lift, grannies who throw slippers, goons with guns, a helicopter, acid rain, lava you release yourself, bars to hang from, falling pianos, cannons, wrecking balls, banana peels, umbrellas, hearts and pies. In Book III she is quick (runs faster, punches faster, shimmies faster) and he is strong (hits harder, throws farther, lifts crates, grannies, the big dog and her).

### Controls

| | Asya (left hand) | Alen (right hand) | Online (either set) |
|---|---|---|---|
| Move | A D | ← → | A D / ← → |
| Jump | W | ↑ | W / ↑ / Space |
| Punch, or throw what you hold | Space | / or Right Shift | F |
| Act: grab, throw, lever, help up, umbrella | S | ↓ | S / ↓ |
| Hold hands | Q | Enter | Q |

Three punches in a row make the big one. Throwing while running sends it far; throwing while standing still is a lob (and lifts her straight up). Hold act and walk to sneak past a sleeping dog. When one of you is knocked out, the other has a few seconds to come over and press act. Gamepads work too (A jump, X punch, B act, Y hand). R restarts, Esc pauses.

### Settings (per screen)

Day paper / Night paper / like the system, sound volume, screen shake, key hints. They live in `localStorage` on each device, so each of you can play on the paper you like.

### Code

- `duo/js/game.js`: physics, fists and throws, hearts, rendering, menus, network messages
- `duo/js/trouble.js`: Book III — creatures (host-simulated, sent as snapshots), shots, items, floods, rain, helicopter, pianos, cannons, wrecking balls
- `duo/js/theme.js`: settings and the two papers; `duo/js/sfx.js`: every sound, made with WebAudio on the spot
- `duo/js/levels.js` (1–29), `duo/js/levels3*.js` (30–44); `duo/js/rig.js`: the characters' poses

### Checks

```
node duo/tests/run.js            # Books I–II: a bot plays rooms 16–29 at several frame rates, no falls allowed
node duo/tests/run3.js           # Book III: a bot plays every room (and once "for real" to see how much it hurts)
node duo/tests/trouble.js        # Book III mechanics, one small room each
node duo/tests/online.js         # two copies of the game over a fake network: creatures, fists, lifts, crates, help-ups
node duo/tests/render_smoke.js   # every room through the renderer, looking for errors
```

### Books I–II level checks

Levels 16–29 come with scripted runs: a bot plays each level with both characters, through the real `levels.js` and `game.js` in Node (no browser), and must reach both doors with every gem and the secret, without a single fall. Each level is played at 60, 30 and 144 fps and six more times with random key delays of up to 4 frames.

```
node duo/tests/run.js            # all scripted levels
node duo/tests/run.js sawmill    # one level
node duo/tests/render_smoke.js   # every level through the renderer, looking for errors
```

Medium: 16 Piggyback, 17 Thin Ice, 18 Ferry, 19 Mirror Hall, 20 Post Office, 21 Swap Meet, 22 Cable Car. Hard: 23 Shadow Ladder, 24 Sawmill, 25 Crawlspace, 26 Gravity Well, 27 Parcel, 28 Pistons, 29 Both of Us.
