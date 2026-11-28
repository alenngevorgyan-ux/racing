// Ember & Tide — a two-player co-op platformer, drawn like a remembered room:
// a pencil drawing on paper, with gouache showing only where attention is.
// Book III ("Trouble") adds fists, throws, creatures and weather: see trouble.js.
(() => {
  const $ = (id) => document.getElementById(id);
  const COLS = 32, ROWS = 18;
  const GRAV = 38, RUN = 7.2, JUMP = 15.2, SPRING = 24, WIND = 72, WIND_MAX = 8.5;
  const PW = 0.56, PH = 0.92, COYOTE = 0.1, BUFFER = 0.13;
  const LIQ = 0.35; // liquids sit this far below the tile top
  const SIG_COL = { p: '#A5442E', q: '#4B6A86', r: '#C58A3E', k: '#6E7D3C', m: '#7A5A8A', b: '#A5442E' };
  let TH = Theme.cur;
  // She (player 1, Asya) and he (player 2, Alen) from the sheet "Двое". Amber pools are hers, blue ones are his,
  // the shadow and the lava take both.
  const ROLE = {
    ember: { name: 'Asya', pron: 'she', c: 1, safe: 'L', gem: 'e', door: 'E' },
    tide: { name: 'Alen', pron: 'he', c: 2, safe: 'W', gem: 't', door: 'T' },
  };
  // she is quick, he is strong
  const STATS = {
    ember: { run: 8.5, climb: 4.9, pow: 1, punchCd: 0.15, punchT: 0.11, throwV: 10.5, hp: 3 },
    tide: { run: RUN, climb: 3.4, pow: 1.8, punchCd: 0.34, punchT: 0.17, throwV: 15, hp: 4 },
  };
  const inkOf = (role) => (role === 'ember' ? TH.ember : TH.tide);
  const gemCol = (k) => (k === 'e' ? TH.emberGem : k === 't' ? TH.tideGem : TH.rust);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const approach = (v, t, d) => (v < t ? Math.min(t, v + d) : Math.max(t, v - d));
  const pick = (a) => a[Math.floor(Math.random() * a.length)];

  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} },
  };
  const progress = store.get('duo.progress', { unlocked: 1, stars: {}, best: {} });
  progress.best = progress.best || {};
  let myName = store.get('duo.name', '');

  // ---------------------------------------------------------------- state
  let screen = 'menu';          // menu | chapters | lobby | play | result
  let net = 'local';            // local | online
  let isHost = true, myRole = 'ember', levelIdx = 0;
  let L = null;                 // running level
  const players = {};
  let other = { name: '', present: false, ready: false, role: 'tide', where: 'lobby' };
  let myReady = false, roomCode = '';

  // ---------------------------------------------------------------- input
  const keys = {}, pressed = {};
  const typing = () => ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement && document.activeElement.tagName) && document.activeElement.type !== 'range';
  const GAME_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Slash', 'Quote', 'Period', 'ShiftRight', 'ControlRight', 'Enter'];
  addEventListener('keydown', (e) => {
    if (typing()) return;
    if (!keys[e.code]) pressed[e.code] = true;
    keys[e.code] = true;
    if (screen === 'play' && GAME_KEYS.includes(e.code)) e.preventDefault();
    if (screen === 'play' && e.code === 'KeyR' && !paused) restartLevel(true);
    if (e.code === 'Escape') { if (!$('settings').classList.contains('hidden')) closeSettings(); else if (screen === 'play') togglePause(); }
    const emo = { Digit1: '❤️', Digit2: '😘', Digit3: '😂', Digit4: '😤' }[e.code];
    if (emo && screen === 'play') emote(myRole, emo, true);
  });
  addEventListener('keyup', (e) => { keys[e.code] = false; });
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
  const any = (codes) => codes.some((c) => keys[c]);
  const tap = (codes) => codes.some((c) => pressed[c]);
  const KEYSET = {
    ember: { l: ['KeyA'], r: ['KeyD'], j: ['KeyW'], a: ['KeyS'], h: ['KeyQ'], p: ['Space', 'KeyE', 'KeyF'] },
    tide: { l: ['ArrowLeft'], r: ['ArrowRight'], j: ['ArrowUp'], a: ['ArrowDown'], h: ['Enter', 'NumpadEnter'], p: ['ShiftRight', 'Slash', 'Period', 'Numpad0', 'ControlRight'] },
    online: { l: ['KeyA', 'ArrowLeft'], r: ['KeyD', 'ArrowRight'], j: ['KeyW', 'ArrowUp', 'Space'], a: ['KeyS', 'ArrowDown'], h: ['KeyQ', 'KeyE'], p: ['KeyF', 'KeyJ', 'KeyX', 'ShiftLeft', 'ShiftRight'] },
  };
  // gamepads: in one-keyboard mode the first pad is hers, the second his; online any pad is yours
  const NOPAD = {};
  const padPrev = [{}, {}], padState = [null, null];
  function pollPads() {
    let list = [];
    try { if (navigator.getGamepads) list = Array.from(navigator.getGamepads() || []).filter((g) => g && g.connected !== false && g.buttons); } catch (_) { list = []; }
    for (let i = 0; i < 2; i++) {
      const gp = list[i];
      if (!gp) { padState[i] = null; continue; }
      const b = (k) => !!(gp.buttons[k] && gp.buttons[k].pressed);
      const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
      const cur = { left: ax < -0.35 || b(14), right: ax > 0.35 || b(15), jump: b(0) || b(12), act: b(1) || b(13) || ay > 0.65, punch: b(2) || b(7) || b(6), hand: b(3) || b(4) || b(5), pause: b(9) };
      const prev = padPrev[i];
      padState[i] = Object.assign({}, cur, { jumpTap: cur.jump && !prev.jump, actTap: cur.act && !prev.act, punchTap: cur.punch && !prev.punch, handTap: cur.hand && !prev.hand, pauseTap: cur.pause && !prev.pause });
      padPrev[i] = cur;
      if (padState[i].pauseTap && screen === 'play') togglePause();
    }
  }
  const padFor = (role) => padState[net === 'local' ? (role === 'ember' ? 0 : 1) : 0] || NOPAD;
  function inputFor(role) {
    // one keyboard: Asya = WASD, Alen = arrows. Online: either set drives your character.
    const set = net === 'local' ? KEYSET[role] : KEYSET.online;
    const pad = padFor(role);
    const jumpHeld = any(set.j) || !!pad.jump;
    return {
      left: any(set.l) || !!pad.left, right: any(set.r) || !!pad.right, jumpHeld, jump: tap(set.j) || !!pad.jumpTap,
      hand: tap(set.h) || !!pad.handTap, action: tap(set.a) || !!pad.actTap, actHeld: any(set.a) || !!pad.act, up: jumpHeld,
      punch: tap(set.p) || !!pad.punchTap,
    };
  }

  // ---------------------------------------------------------------- the action layer
  const drawCtx = { get ctx() { return ctx; }, X: (x) => X(x), Y: (y) => Y(y), get K() { return K; }, get DPR() { return DPR; }, get TH() { return TH; } };
  const TR = Trouble({
    COLS, ROWS, PH, GRAV, LIQ,
    get L() { return L; }, players, get net() { return net; }, get isHost() { return isHost; }, get myRole() { return myRole; }, get TH() { return TH; },
    tileAt: (c, r) => tileAt(c, r), isLiquid: (ch) => isLiquid(ch), frozen: (c, r) => frozen(c, r),
    solids: (a, b, c, d, e) => solids(a, b, c, d, e), sweep: (a, b, c, d, e) => sweep(a, b, c, d, e), boxOf: (p) => boxOf(p), center: (p) => center(p),
    gateRect: (g) => gateRect(g), moverRect: (m) => moverRect(m), wave: (a, b) => wave(a, b), inWindAt: (x, y) => inWindAt(x, y),
    hurt: (p, d, x, o) => hurt(p, d, x, o), die: (p, c) => die(p, c), hint: (t) => hint(t),
    fx: (f) => { if (L && L.fx.length < 500) L.fx.push(f); }, burst: (a, b, c, d) => burst(a, b, c, d), scraps: (a, b, c, d) => scraps(a, b, c, d),
    shake: (m) => shake(m), hitstop: (s) => hitstop(s),
    sfx: (n, o) => Sfx.play(n, o), sfxLoop: (n, v) => Sfx.loop(n, v), send: (m) => { if (net === 'online') Net.send(m); }, now: () => performance.now(),
    draw: drawCtx,
  });

  // ---------------------------------------------------------------- level
  function loadLevel(i) {
    const def = LEVELS[i];
    const tiles = def.map.map((r) => r.split(''));
    const lv = {
      i, def, tiles, gems: [], crates: [], springs: [], pads: [], stones: [], plates: [], levers: [], fans: [], portals: [],
      gates: [], movers: [], saws: [], doors: {}, starts: {}, frozen: new Map(), melt: new Map(), sig: {},
      t: 0, deaths: (L && L.i === i ? L.deaths : 0), dead: 0, won: false, fx: [], dirty: true,
      tether: def.flags.tether || 0, rising: def.flags.rising || null, gooY: ROWS + 1, note: def.note, noteT: 6,
      action: !!def.flags.action, shake: 0, stopT: 0, hurtFlash: 0, stats: { punches: 0, hits: 0, hurt: 0, kos: 0, revives: 0, flights: 0 },
    };
    const portalEnds = {};
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const ch = tiles[r][c];
      const keep = '#LWGIM='.includes(ch) || 'dDognhub'.includes(ch);   // creatures and items go to the action layer
      if (ch === 'e' || ch === 't' || ch === 's') lv.gems.push({ x: c + 0.5, y: r + 0.5, kind: ch, taken: false });
      else if (ch === '1') lv.starts.ember = { x: c + 0.5, y: r + 1 };
      else if (ch === '2') lv.starts.tide = { x: c + 0.5, y: r + 1 };
      else if (ch === 'E') lv.doors.ember = { c, r };
      else if (ch === 'T') lv.doors.tide = { c, r };
      else if (ch === 'C') lv.crates.push({ x: c, y: r, vx: 0, vy: 0, push: 0 });
      else if (ch === 'J') lv.springs.push({ c, r, t: 0 });
      else if (ch === 'v') lv.pads.push({ c, r, t: 0 });
      else if (ch === 'X') lv.stones.push({ c, r });
      else if ('pqr'.includes(ch)) lv.plates.push({ c, r, id: ch, down: 0 });
      else if ('km'.includes(ch)) lv.levers.push({ c, r, id: ch, on: false });
      else if (ch === 'f') lv.fans.push({ c, r, by: null });
      else if ('OQPR'.includes(ch)) portalEnds[ch] = { x: c + 0.5, y: r + 0.5 };
      if (!keep) tiles[r][c] = ' ';
    }
    if (portalEnds.O && portalEnds.Q) lv.portals.push({ a: portalEnds.O, b: portalEnds.Q, col: '#C58A3E' });
    if (portalEnds.P && portalEnds.R) lv.portals.push({ a: portalEnds.P, b: portalEnds.R, col: '#4E8A8A' });
    for (const o of def.objs) {
      if (o.type === 'gate') lv.gates.push(Object.assign({ open: 0 }, o));
      if (o.type === 'mover') lv.movers.push(Object.assign({ t: 0, px: o.x, py: o.y }, o));
      if (o.type === 'fan') lv.fans.push({ c: o.x, r: o.y, by: o.by });
      if (o.type === 'saw') lv.saws.push(Object.assign({ r: 0.42, phase: 0 }, o));
    }
    // the wind column above each fan reaches up to the first solid tile
    for (const f of lv.fans) { let r = f.r - 1; while (r > 0 && tiles[r][f.c] !== '#') r--; f.top = r + 1; }
    TR.load(lv);
    return lv;
  }

  function spawnPlayers() {
    for (const role of ['ember', 'tide']) {
      const s = L.starts[role];
      players[role] = Object.assign(players[role] || {}, {
        role, label: net === 'online' ? (role === myRole ? (myName || ROLE[role].name) : (other.name || ROLE[role].name)) : ROLE[role].name, x: s.x, y: s.y, vx: 0, vy: 0, g: 1, onGround: false, coyote: 0, jumpBuf: 0, face: 1, run: 0,
        portalCd: 0, padCd: 0, inDoor: false, local: net === 'local' || role === myRole, snaps: [], emo: null, say: null, alive: true,
        hp: STATS[role].hp, maxHp: STATS[role].hp, inv: 0, down: 0, carry: null, carriedBy: null, hang: null, stunT: 0, slipT: 0, flatT: 0, flyT: 0,
        punchT: 0, punchCd: 0, combo: 0, comboT: 0, throwT: 0, strainT: 0, liftPend: 0, regrab: 0, hidden: false, inCannon: null, acid: 0, sneak: false,
        glide: false, punches: 0, fiveT: 0, boostT: 0, landT: 0, pushT: 0, useT: 0, waveT: 0, crouch: false,
      });
    }
  }

  function startLevel(i) {
    levelIdx = i;
    L = loadLevel(i);
    spawnPlayers();
    screen = 'play';
    paused = false;
    showOnly('hud');
    $('lvKicker').textContent = `LEVEL ${i + 1} OF ${LEVELS.length}`;
    $('lvName').textContent = L.def.name;
    $('lvNote').textContent = L.note;
    $('lvNote').classList.remove('fade');
    clearTimeout(noteTimer); noteTimer = setTimeout(() => $('lvNote').classList.add('fade'), 7000);
    $('nameE').textContent = players.ember.label.toUpperCase(); $('nameT').textContent = players.tide.label.toUpperCase();
    hpShown = { ember: -1, tide: -1 };
    document.body.classList.toggle('action', L.action);
    updateKeysHint();
    showBanner(i);
    showTip(L.def.tip);
    Sfx.play('page');
    if (net === 'online') Net.send({ t: 'where', v: 'play' });
  }
  let noteTimer = 0;

  function restartLevel(announce) {
    if (!L) return;
    const deaths = L.deaths;
    L = loadLevel(levelIdx);
    L.deaths = deaths;
    spawnPlayers();
    hpShown = { ember: -1, tide: -1 };
    if (announce && net === 'online') Net.send({ t: 'restart' });
  }

  // ---------------------------------------------------------------- world queries
  const tileAt = (c, r) => (r < 0 || r >= ROWS || c < 0 || c >= COLS ? '#' : L.tiles[r][c]);
  const isLiquid = (ch) => ch === 'L' || ch === 'W' || ch === 'G' || ch === 'M';
  const frozen = (c, r) => (L.frozen.get(c + ',' + r) || 0) > L.t;
  // auto movers and saws swing back and forth on the level clock (same on both screens)
  const wave = (period, phase = 0) => (1 - Math.cos((L.t / period + phase) * Math.PI * 2)) / 2;
  function sawPos(sw) { const k = wave(sw.period, sw.phase); return { x: sw.x + sw.dx * k, y: sw.y + sw.dy * k }; }
  function gateRect(g) { return { x: g.x, y: g.y, w: g.w, h: Math.max(0.12, g.h * (1 - 0.94 * g.open)) }; }
  function moverRect(m) { return { x: m.x + m.dx * m.t, y: m.y + m.dy * m.t, w: m.w, h: m.h }; }
  function solids(l, t, r, b, skipCrate) {
    const out = [];
    for (let row = Math.floor(t) - 1; row <= Math.floor(b) + 1; row++) for (let c = Math.floor(l) - 1; c <= Math.floor(r) + 1; c++) {
      const ch = tileAt(c, row);
      if (ch === '#' || ch === 'I') out.push({ x: c, y: row, w: 1, h: 1 });
      else if (isLiquid(ch)) {
        // floor liquids sit low in their tile; ceiling liquids hang from the top
        out.push(row === 0 ? { x: c, y: row, w: 1, h: 1 - LIQ } : { x: c, y: row + LIQ, w: 1, h: 1 - LIQ });
      }
    }
    for (const g of L.gates) out.push(gateRect(g));
    for (const m of L.movers) out.push(Object.assign(moverRect(m), { mover: m }));
    for (const cr of L.crates) if (cr !== skipCrate && !cr.held) out.push({ x: cr.x, y: cr.y, w: 1, h: 1, crate: cr });
    for (const q of TR.pianoRects()) out.push(q);
    return out;
  }
  const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  // for collisions: touching is not overlapping (rounding after a flip or a push leaves boxes 1e-15 inside each other,
  // and the sideways pass would then shove you through a whole tile)
  const EPS = 1e-6;
  const hits = (a, b) => a.x < b.x + b.w - EPS && a.x + a.w > b.x + EPS && a.y < b.y + b.h - EPS && a.y + a.h > b.y + EPS;
  const boxOf = (p) => ({ x: p.x - PW / 2, y: p.g > 0 ? p.y - PH : p.y, w: PW, h: PH });
  const center = (p) => ({ x: p.x, y: p.g > 0 ? p.y - PH / 2 : p.y + PH / 2 });

  function sweep(box, dx, dy, rects, onHitX) {
    let hitDown = false, hitUp = false, hitX = 0;
    box.x += dx;
    for (const r of rects) if (hits(box, r)) {
      if (dx > 0) box.x = r.x - box.w; else if (dx < 0) box.x = r.x + r.w;
      hitX = Math.sign(dx);
      if (onHitX) onHitX(r, hitX);
    }
    box.y += dy;
    let standOn = null;
    for (const r of rects) if (hits(box, r)) {
      if (dy > 0) { box.y = r.y - box.h; hitDown = true; standOn = r; } else if (dy < 0) { box.y = r.y + r.h; hitUp = true; standOn = r; }
    }
    return { hitDown, hitUp, hitX, standOn };
  }

  // ---------------------------------------------------------------- signals, mechanisms
  function bodiesForPlates() {
    const list = [];
    for (const role of ['ember', 'tide']) { const p = players[role]; if (p && p.alive && !p.hidden) list.push({ box: boxOf(p), ground: p.onGround || p.down > 0 }); }
    for (const cr of L.crates) if (!cr.held) list.push({ box: { x: cr.x + 0.05, y: cr.y, w: 0.9, h: 1 }, ground: true });
    for (const b of TR.plateBodies()) list.push(b);   // a dizzy granny on a plate holds it down too
    return list;
  }
  function plateZone(pl) {
    // a plate lies on the floor (or hangs from a ceiling)
    const ceil = tileAt(pl.c, pl.r - 1) === '#' && tileAt(pl.c, pl.r + 1) !== '#';
    return ceil ? { x: pl.c + 0.1, y: pl.r - 0.02, w: 0.8, h: 0.25 } : { x: pl.c + 0.1, y: pl.r + 0.77, w: 0.8, h: 0.25 };
  }
  function updateSignals(dt) {
    const bodies = bodiesForPlates();
    const sig = {};
    for (const pl of L.plates) {
      const z = plateZone(pl);
      const on = bodies.some((b) => b.ground && overlap(b.box, z));
      if (on && pl.down < 0.1) Sfx.play('click', { x: pl.c, v: 0.6 });
      pl.down = approach(pl.down, on ? 1 : 0, dt * 8);
      if (on) sig[pl.id] = true;
    }
    for (const lv of L.levers) if (lv.on) sig[lv.id] = true;
    if (TR.bossDown) sig.b = true;
    L.sig = sig;
    const isOn = (by) => !by || by.some((id) => sig[id]);
    for (const g of L.gates) g.open = approach(g.open, isOn(g.by) ? 1 : 0, dt * 1.6);
    for (const m of L.movers) {
      const before = moverRect(m);
      if (m.auto) m.t = wave(m.auto, m.phase);
      else m.t = approach(m.t, isOn(m.by) ? 1 : 0, dt * (4 / Math.max(1, Math.hypot(m.dx, m.dy))));
      const after = moverRect(m);
      const ddx = after.x - before.x, ddy = after.y - before.y;
      if (ddx || ddy) carry(before, ddx, ddy);
    }
    for (const f of L.fans) f.on = isOn(f.by);
  }
  // things standing on a moving platform ride along
  function carry(r, dx, dy) {
    for (const role of ['ember', 'tide']) {
      const p = players[role];
      if (!p || !p.local || !p.alive || p.carriedBy || p.hang != null) continue;
      const b = boxOf(p);
      const onTop = p.g > 0 ? Math.abs(b.y + b.h - r.y) < 0.08 : Math.abs(b.y - (r.y + r.h)) < 0.08;
      if (onTop && b.x + b.w > r.x && b.x < r.x + r.w) { p.x += dx; p.y += dy; }
    }
    for (const cr of L.crates) if (!cr.held && Math.abs(cr.y + 1 - r.y) < 0.08 && cr.x + 1 > r.x && cr.x < r.x + r.w) { cr.x += dx; cr.y += dy; }
    TR.carry(r, dx, dy);
  }
  function inWindAt(x, y) {
    for (const f of L.fans) if (f.on && Math.abs(x - (f.c + 0.5)) < 0.65 && y < f.r + 1 && y > f.top) return true;
    return false;
  }
  const inWind = (p) => { const c = center(p); return inWindAt(c.x, c.y); };

  // ---------------------------------------------------------------- player physics
  const TIMERS = ['landT', 'pushT', 'useT', 'fiveT', 'boostT', 'waveT', 'noCut', 'inv', 'stunT', 'slipT', 'flatT', 'flyT', 'punchT', 'punchCd', 'comboT', 'throwT', 'strainT', 'regrab', 'liftPend'];
  function carrySlow(p) {
    if (!p.carry) return 1;
    if (p.carry.kind === 'partner') return 0.72;
    if (p.carry.kind === 'crate') return 0.8;
    const m = TR.mobById(p.carry.id);
    if (!m) return 1;
    if (m.kind === 'granny') return p.role === 'ember' ? 0.42 : 0.82;
    if (m.kind === 'bigdog') return 0.6;
    return 0.9;
  }
  function stepPlayer(p, inp, dt) {
    if (!p.alive) return;
    const st = STATS[p.role];
    for (const k of TIMERS) if (p[k] > 0) p[k] -= dt;
    p.jumpBuf -= dt; p.coyote -= dt; p.portalCd -= dt; p.padCd -= dt;
    if (p.down > 0) return stepDown(p, dt);
    if (p.carriedBy) return stepCarried(p, inp, dt);
    if (p.inCannon) {
      p.cannonT -= dt; p.vx = 0; p.vy = 0; p.x = p.inCannon.x; p.y = p.inCannon.y + 0.45;
      if (p.cannonT <= 0 || inp.jump) { TR.fireCannonWith(p, p.inCannon); L.stats.flights++; }
      return;
    }
    if (inp.hand) toggleHand(p, true);
    p.holdDir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);   // a throw on the run goes far, a throw standing still goes up
    // his act: a quick tap lifts her, holding it is the old crouch
    if (p.liftPend > 0 && !inp.actHeld) { p.liftPend = 0; liftPartner(p); }
    if (inp.punch) { if (p.carry) doThrow(p); else punch(p); }
    const locked = p.stunT > 0 || p.slipT > 0 || p.flatT > 0;
    // in Book III she is quicker than him; the older rooms were drawn for the same pace
    let run = (L.action ? st.run : RUN) * carrySlow(p);
    p.sneak = L.action && inp.actHeld && (inp.left || inp.right) && p.onGround && !L.hand && !p.carry && !locked;
    if (p.sneak) run = 2.6;
    let target = locked ? 0 : ((inp.right ? 1 : 0) - (inp.left ? 1 : 0)) * run;
    // holding hands: the leader drags the other one along, unless they dig in (hold down)
    p.resist = false;
    const lead = L.hand && L.hand !== p.role ? partnerOf(p) : null;
    if (lead && lead.alive && !locked) {
      const d = lead.x - p.x;
      if (Math.abs(d) > 2.4 || Math.abs(lead.y - p.y) > 2.2) breakHand(true, inp.actHeld);
      else if (inp.actHeld && p.onGround) { p.resist = true; target = 0; }
      else if (Math.abs(d) > 0.8 && !target) target = Math.sign(d) * RUN * Math.min(1.1, (Math.abs(d) - 0.6) * 1.6);
    }
    if (target) p.face = Math.sign(target);
    if (p.hang != null) { stepHang(p, inp, dt, st); interact(p, inp, dt); return; }
    if (p.flyT > 0) { /* launched: the arc is not yours to steer */ }
    else if (p.slipT > 0 || p.flatT > 0) p.vx = approach(p.vx, 0, (p.onGround ? 6 : 2) * dt);
    else if (p.stunT > 0 && !p.onGround) { /* knocked back: keep the momentum */ }
    else if (!p.onGround && target && Math.sign(target) === Math.sign(p.vx) && Math.abs(p.vx) > Math.abs(target)) p.vx = approach(p.vx, target, 5 * dt);   // thrown or fired: keep the speed
    else p.vx = approach(p.vx, target, (p.onGround ? 70 : 42) * dt);
    if (p.resist) p.vx = 0;
    // he crouches (hold act, standing still) so she can jump off his hands
    p.crouch = p.role === 'tide' && !p.resist && p.onGround && inp.actHeld && Math.abs(p.vx) < 0.5 && !p.carry && !locked && !(L.action && (inp.left || inp.right));   // act + a direction is a sneak, not a crouch
    if (p.crouch) p.vx = 0;
    if (inp.jump && !locked) p.jumpBuf = BUFFER;
    if (p.jumpBuf > 0 && p.coyote > 0) {
      const q = partnerOf(p);
      const boosted = p.role === 'ember' && q && q.alive && q.crouch && Math.abs(q.x - p.x) < 0.8 && Math.abs(q.y - p.y) < 0.6 && q.g === p.g;
      p.vy = -JUMP * p.g * (boosted ? 1.5 : 1); p.jumpBuf = 0; p.coyote = 0; p.onGround = false; puff(p, 4);
      Sfx.play('jump', { x: p.x, v: 0.5 });
      if (boosted) { q.boostT = 0.5; ring(q.x, q.y - 0.4 * q.g, TH.ember); }
    }
    p.vy += GRAV * p.g * dt;
    if (!inp.jumpHeld && p.vy * p.g < 0 && !(p.flyT > 0) && !(p.noCut > 0)) p.vy += GRAV * p.g * dt * 1.4;   // short hop when jump is released (not when thrown)
    const umb = L.action && TR.umbrellaOf(p.role);
    if (inWind(p)) { const w = umb ? 1.5 : 1; p.vy -= WIND * w * dt; if (p.vy < -WIND_MAX * w) p.vy = -WIND_MAX * w; }
    // an open umbrella: hold jump while falling and you float down
    p.glide = !!umb && !p.onGround && inp.jumpHeld && p.vy * p.g > 2.4;
    if (p.glide) p.vy = 2.4 * p.g;
    p.vy = clamp(p.vy, -24, 24);
    const handsBefore = handsY(p);

    const steps = Math.ceil(Math.max(Math.abs(p.vx), Math.abs(p.vy)) * dt / 0.3) || 1;
    let grounded = false;
    for (let s = 0; s < steps; s++) {
      const box = boxOf(p);
      const rects = solids(box.x - 1, box.y - 1, box.x + box.w + 1, box.y + box.h + 1);
      const res = sweep(box, (p.vx * dt) / steps, (p.vy * dt) / steps, rects, (r, dir) => {
        if (r.crate && p.onGround) { r.crate.push = dir; p.pushT = 0.15; }   // pushing a crate
      });
      p.x = box.x + PW / 2; p.y = p.g > 0 ? box.y + PH : box.y;
      if (res.hitX) { if (p.flyT > 0 || (p.stunT > 0 && !p.onGround)) { p.vx = -p.vx * 0.3; p.flyT = 0; } else p.vx = 0; }
      const landed = p.g > 0 ? res.hitDown : res.hitUp;
      const bonk = p.g > 0 ? res.hitUp : res.hitDown;
      if (landed) { if (!p.onGround && Math.abs(p.vy) > 10) { puff(p, 3); p.landT = 0.14; Sfx.play('land', { x: p.x, v: 0.5 }); } grounded = true; p.vy = 0; p.flyT = 0; }
      if (bonk && p.vy * p.g < 0) p.vy = 0;
    }
    p.onGround = grounded;
    if (grounded) { p.coyote = COYOTE; p.airPunch = false; }
    p.run = p.onGround ? p.run + Math.abs(p.vx) * dt * 1.6 : p.run;
    // a bar on the way past: grab it
    if (!p.onGround && p.g > 0 && p.regrab <= 0 && !p.carry && !inp.actHeld && !locked) tryHang(p, handsBefore);

    // tether: the rope holds you when you fall, and lets you climb back
    if (L.tether) {
      const q = partnerOf(p);
      if (q && q.alive) {
        const a = center(p), b = center(q);
        const dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy);
        const anchored = p.onGround && !q.onGround;
        if (d > L.tether && !anchored) {
          const nx = dx / d, ny = dy / d;
          const box = boxOf(p);
          sweep(box, b.x + nx * L.tether - a.x, 0, solids(box.x - 2, box.y - 2, box.x + 3, box.y + 3));
          sweep(box, 0, b.y + ny * L.tether - a.y, solids(box.x - 2, box.y - 2, box.x + 3, box.y + 3));
          p.x = box.x + PW / 2; p.y = p.g > 0 ? box.y + PH : box.y;
          const vr = p.vx * nx + p.vy * ny;
          if (vr > 0) { p.vx -= nx * vr; p.vy -= ny * vr; }
        }
        if (inp.up && !p.onGround && d > L.tether - 0.3) { p.x -= (dx / d) * 3 * dt; p.y -= (dy / d) * 3 * dt; p.vy = Math.min(p.vy, 0); }
      }
    }
    interact(p, inp, dt);
  }
  const partnerOf = (p) => players[p.role === 'ember' ? 'tide' : 'ember'];

  // ---- bars you hang from
  const handsY = (p) => p.y - PH - 0.3;
  const railAt = (c, r) => tileAt(c, r) === '=';
  function tryHang(p, before) {
    const now = handsY(p);
    const lo = Math.min(before, now) - 0.12, hi = Math.max(before, now) + 0.12;
    const c = Math.floor(p.x);
    for (let r = Math.floor(lo); r <= Math.floor(hi); r++) {
      const bar = r + 0.12;
      if (bar < lo || bar > hi || !railAt(c, r)) continue;
      p.hang = r; p.vy = 0; p.vx *= 0.3; p.y = bar + 0.3 + PH; p.onGround = false;
      Sfx.play('grab', { x: p.x, v: 0.6 });
      return true;
    }
    return false;
  }
  function stepHang(p, inp, dt, st) {
    const r = p.hang, dir = p.stunT > 0 ? 0 : (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    if (dir) p.face = dir;
    p.vx = approach(p.vx, dir * st.climb, 30 * dt);
    let dx = p.vx * dt;
    // the bar ends: stop at its last tile
    if (dx && !railAt(Math.floor(p.x + dx + Math.sign(dx) * 0.12), r)) { dx = 0; p.vx = 0; }
    const box = boxOf(p);
    sweep(box, dx, 0, solids(box.x - 1, box.y - 1, box.x + box.w + 1, box.y + box.h + 1));
    p.x = box.x + PW / 2;
    p.y = r + 0.12 + 0.3 + PH; p.vy = 0; p.onGround = false;
    p.run += Math.abs(p.vx) * dt * 2.4;
    if (inp.jump) { p.hang = null; p.vy = -JUMP * 0.85; p.regrab = 0.2; Sfx.play('jump', { x: p.x, v: 0.5 }); }
    else if (inp.action || p.stunT > 0 || !railAt(Math.floor(p.x), r)) { p.hang = null; p.vy = 1; p.regrab = 0.35; inp.action = false; }
  }
  // ---- knocked out: lying there until the other one helps
  function stepDown(p, dt) {
    p.down -= dt;
    p.vx = approach(p.vx, 0, 18 * dt);
    p.vy = clamp(p.vy + GRAV * p.g * dt, -24, 24);
    const box = boxOf(p);
    const res = sweep(box, p.vx * dt, p.vy * dt, solids(box.x - 1, box.y - 1, box.x + box.w + 1, box.y + box.h + 1));
    p.x = box.x + PW / 2; p.y = p.g > 0 ? box.y + PH : box.y;
    if (res.hitDown || res.hitUp) p.vy = 0;
    p.onGround = p.g > 0 ? res.hitDown : res.hitUp;
    interact(p, {}, dt, true);
    if (p.alive && p.down <= 0) { p.down = 0; die(p, 'KO'); }
  }
  // ---- carried over his head
  function stepCarried(p, inp, dt) {
    const q = players[p.carriedBy];
    if (!q || !q.alive || q.down > 0) { p.carriedBy = null; return; }
    p.g = q.g; p.x = q.x; p.y = q.g > 0 ? q.y - PH * 1.08 - 0.04 : q.y + PH * 1.08 + 0.04;
    p.vx = q.vx || 0; p.vy = 0; p.onGround = false; p.face = q.face;
    if (inp.jump) {   // wriggles free
      p.carriedBy = null; p.vy = -JUMP * 0.7 * p.g; p.regrab = 0.2;
      if (q.local) q.carry = null; else Net.send({ t: 'unlift' });
    }
    interact(p, {}, dt, true);
  }

  // touching the world: hazards, gems, springs, pads, portals, levers, ice, swap, doors
  function interact(p, inp, dt, passive) {
    const R = ROLE[p.role];
    const box = boxOf(p), c = center(p);
    // hazards
    const probe = { x: box.x + 0.08, y: box.y - 0.06, w: box.w - 0.16, h: box.h + 0.12 };
    for (let r = Math.floor(probe.y); r <= Math.floor(probe.y + probe.h); r++) for (let col = Math.floor(probe.x); col <= Math.floor(probe.x + probe.w); col++) {
      const ch = tileAt(col, r);
      if (!isLiquid(ch) || ch === R.safe || (ch === 'W' && frozen(col, r))) continue;
      const lr = r === 0 ? { x: col, y: r, w: 1, h: 1 - LIQ } : { x: col, y: r + LIQ, w: 1, h: 1 - LIQ };
      if (overlap(probe, lr)) return die(p, ch);
    }
    for (const sw of L.saws) { const q = sawPos(sw); if (Math.hypot(q.x - c.x, q.y - c.y) < sw.r + 0.3) return die(p, 'S'); }
    if (L.rising && box.y + box.h > L.gooY + 0.2) return die(p, 'G');
    if (p.y > ROWS + 2 || p.y < -3 || p.x < -1 || p.x > COLS + 1) return die(p, 'G');
    if (p.local) TR.checkPlayer(p, dt);
    if (!p.alive) return;

    // gems
    L.gems.forEach((gm, i) => {
      if (gm.taken || Math.hypot(gm.x - c.x, gm.y - c.y) > 0.65) return;
      if (gm.kind === 's') {
        const q = partnerOf(p), qc = q && center(q);
        if (!qc || Math.hypot(gm.x - qc.x, gm.y - qc.y) > 2.2) { hint('Bring your partner close — this one needs both of you'); return; }
      } else if (gm.kind !== R.gem) return;
      takeGem(i, true);
    });
    if (passive) return;
    // springs
    for (const s of L.springs) {
      if (p.vy * p.g >= 0 && overlap(box, { x: s.c + 0.15, y: s.r + 0.55, w: 0.7, h: 0.45 })) { p.vy = -SPRING * p.g; s.t = 0.25; p.onGround = false; Sfx.play('jump', { x: p.x }); }
    }
    // gravity pads
    for (const pad of L.pads) {
      if (p.padCd <= 0 && p.onGround && overlap(box, { x: pad.c + 0.15, y: pad.r - 0.1, w: 0.7, h: 1.2 })) flipGravity(p, pad);
    }
    // portals
    if (p.portalCd <= 0) for (const pt of L.portals) for (const [from, to] of [[pt.a, pt.b], [pt.b, pt.a]]) {
      if (Math.hypot(from.x - c.x, from.y - c.y) < 0.55) {
        p.x = to.x; p.y = p.g > 0 ? to.y + PH / 2 : to.y - PH / 2; p.portalCd = 0.6;
        ring(from.x, from.y, pt.col); ring(to.x, to.y, pt.col);
        return;
      }
    }
    // ice walls melt under Ember
    if (p.role === 'ember') {
      const z = { x: box.x - 0.1, y: box.y + 0.05, w: box.w + 0.2, h: box.h - 0.1 };
      for (let r = Math.floor(z.y); r <= Math.floor(z.y + z.h); r++) for (let col = Math.floor(z.x); col <= Math.floor(z.x + z.w); col++) {
        if (tileAt(col, r) !== 'I') continue;
        const k = col + ',' + r, v = (L.melt.get(k) || 0) + dt;
        L.melt.set(k, v);
        if (v > 0.35) { meltIce(col, r, true); }
      }
    }
    if (inp.action) actionBy(p);
    // doors
    const d = L.doors[p.role];
    p.inDoor = !!d && p.g > 0 && p.onGround && Math.abs(p.x - (d.c + 0.5)) < 0.5 && Math.abs(p.y - (d.r + 1)) < 0.2;
  }

  function actionBy(p) {
    const box = boxOf(p), c = center(p);
    if (p.carry) { doThrow(p); return; }
    const q = partnerOf(p);
    // the other one is down: helping them up comes before anything else
    if (q && q.alive && q.down > 0 && Math.abs(q.x - p.x) < 1.5 && Math.abs(q.y - p.y) < 1.2) { revive(q, true); return; }
    // levers
    for (const lv of L.levers) if (overlap(box, { x: lv.c, y: lv.r, w: 1, h: 1 })) { setLever(lv, !lv.on, true); p.useT = 0.4; return; }
    // swap stones: both standing on stones
    const onStone = (pp) => pp && pp.alive && L.stones.some((s) => Math.abs(pp.x - (s.c + 0.5)) < 0.6 && Math.abs(pp.y - (s.r + 1)) < 0.25);
    if (L.stones.length && onStone(p) && onStone(q)) { doSwap(true); return; }
    if (L.stones.length && onStone(p)) { hint('Both of you need to stand on the stones'); return; }
    if (L.action) {
      const cn = TR.cannonNear(p);
      if (cn) { p.inCannon = cn; p.cannonT = 0.6; p.hidden = true; p.vx = 0; p.vy = 0; dropUmbrella(p); Sfx.play('grab', { x: p.x }); hint('In the cannon… (jump to fire now)'); return; }
      const umb = TR.umbrellaOf(p.role);
      const it = TR.itemNear(p, 'umb');
      if (it && !umb) { TR.takeItem(it.id, p.role, true); Sfx.play('grab', { x: p.x }); if (!L.umbHint) { L.umbHint = 1; hint('An umbrella. In the air, hold jump to float down'); } return; }
      const m = TR.grab(p);
      if (m === 'heavy') return;
      if (m) { dropUmbrella(p); p.carry = { kind: 'mob', id: m.id }; p.useT = 0.2; return; }
      if (p.role === 'tide') {
        const ci = crateInFront(p);
        if (ci >= 0 && p.onGround) { liftCrate(p, ci); return; }
        if (q && q.alive && !q.carriedBy && !q.carry && q.down <= 0 && Math.abs(q.x - p.x) < 1.15 && Math.abs(q.y - p.y) < 0.5 && q.g === p.g) { p.liftPend = 0.2; return; }
      }
    }
    // Tide freezes water around him
    if (p.role === 'tide') {
      const cells = [];
      for (let r = 0; r < ROWS; r++) for (let col = 0; col < COLS; col++) {
        if (tileAt(col, r) === 'W' && Math.hypot(col + 0.5 - c.x, r + 0.5 - c.y) < 3.4) cells.push([col, r]);
      }
      if (cells.length) { freeze(cells, true); return; }
    }
    if (L.action && TR.umbrellaOf(p.role)) { dropUmbrella(p); return; }
    if (q && q.alive && Math.abs(q.x - p.x) < 1.3 && Math.abs(center(q).y - c.y) < 0.8) highFive(true);
  }
  function dropUmbrella(p) { const u = TR.umbrellaOf(p.role); if (u) TR.dropItem(u.id, p.x, p.y, true); }

  // ---- fists
  const JAB = ['ТЫЦ!', 'ПАФ!', 'ТЫЩ!', 'ХЛОП!', 'ТУК!'], HEAVY = ['БАЦ!', 'ХРЯСЬ!', 'БДЫЩ!', 'БУМ!', 'ТРАХ!'];
  function punch(p) {
    if (p.punchCd > 0 || p.stunT > 0 || p.slipT > 0 || p.flatT > 0) return;
    const st = STATS[p.role];
    p.combo = p.comboT > 0 ? (p.combo % 3) + 1 : 1;
    const big = p.combo === 3;
    p.comboT = 0.55; p.punchCd = st.punchCd * (big ? 1.7 : 1); p.punchT = st.punchT * (big ? 1.6 : 1);
    L.stats.punches++; p.punches = (p.punches || 0) + 1;
    const mobs = TR.punchHits(p);
    for (const m of mobs) TR.hitMob(m, p.role, p.face, st.pow, big);
    // the partner: no harm done, just a word about it
    const q = partnerOf(p);
    const zone = { x: p.face > 0 ? p.x : p.x - 0.9, y: boxOf(p).y, w: 0.9, h: PH };
    if (!mobs.length && q && q.alive && !q.carriedBy && q.down <= 0 && overlap(zone, boxOf(q))) poke(q, p.face, true);
    if (mobs.length) {
      const strong = p.role === 'tide' || big;
      hitstop(strong ? 0.085 : 0.045); shake(strong ? 0.45 : 0.18);
      Sfx.play(strong ? 'heavy' : 'punch', { x: p.x });
      const m = mobs[0];
      burst(big ? (p.role === 'tide' ? 'АППЕРКОТ!' : 'ВЖУХ!') : pick(p.role === 'tide' ? HEAVY : JAB), (p.x + m.x) / 2, m.y - m.h - 0.3, { size: strong ? 1.05 : 0.8, col: inkOf(p.role) });
      for (let i = 0; i < (strong ? 5 : 3); i++) L.fx.push({ kind: 'spark', x: m.x - p.face * 0.2, y: m.y - m.h * 0.6, vx: p.face * (2 + Math.random() * 5), vy: (Math.random() - 0.7) * 6, t: 0 });
      L.stats.hits++;
    } else Sfx.play('whiff', { x: p.x, v: 0.6 });
    if (!p.onGround && p.vy * p.g > 0 && !p.airPunch) { p.vy *= 0.4; p.airPunch = true; }   // the first punch in a jump hangs you there for a moment
  }
  function poke(q, dir, send) {
    q.say = { text: pick(['ЭЙ!', 'ЗА ЧТО?!', 'НУ ТЫ ЧЕГО', 'АЙ!', 'ЩЕКОТНО']), t: 1.4 };
    if (q.local) q.vx += dir * 4;
    else if (send) Net.send({ t: 'poke', dir });
  }
  // ---- lifting and throwing
  function doThrow(p) {
    const c = p.carry;
    if (!c) return false;
    p.carry = null; p.throwT = 0.3;
    const st = STATS[p.role];
    const far = !!p.holdDir;
    if (c.kind === 'mob') {
      const m = TR.mobById(c.id);
      const heavy = m && ((m.kind === 'granny' && p.role === 'ember') || m.kind === 'bigdog');
      if (far) TR.throwMob(p, c.id, p.face * st.throwV * (heavy ? 0.55 : 1) + p.vx * 0.35, -7.5 * p.g);
      else TR.throwMob(p, c.id, p.face * 3.2, -7 * p.g);   // a lob: it lands just in front
    } else if (c.kind === 'crate') { if (far) throwCrate(p, c.i, p.face * 11 + p.vx * 0.3, -6.5 * p.g); else throwCrate(p, c.i, p.face * 3, -5 * p.g); Sfx.play('throw', { x: p.x }); }
    else if (c.kind === 'partner') { if (far) tossPartner(p, p.face * 15 + p.vx * 0.3, -12 * p.g); else tossPartner(p, p.face * 2.5, -15.5 * p.g); L.stats.flights++; }
    return true;
  }
  function dropCarry(p) {
    if (!p.carry) return;
    const c = p.carry;
    p.carry = null;
    if (c.kind === 'mob') TR.throwMob(p, c.id, p.face * 2, -3 * p.g);
    else if (c.kind === 'crate') throwCrate(p, c.i, p.face * 1.5, -2 * p.g);
    else if (c.kind === 'partner') tossPartner(p, p.face * 2, -4 * p.g);
  }
  function liftPartner(p) {
    const q = partnerOf(p);
    if (!q || !q.alive || q.down > 0 || q.carriedBy || q.carry || p.carry) return false;
    if (Math.abs(q.x - p.x) > 1.2 || Math.abs(q.y - p.y) > 0.6 || q.g !== p.g) return false;
    p.carry = { kind: 'partner' }; p.liftAt = performance.now();
    if (q.local) q.carriedBy = p.role; else Net.send({ t: 'lift' });
    q.say = { text: pick(['ОЙ!', 'ЭЙ, ПОСТАВЬ!', 'ВЫШЕ!', 'ХИ-ХИ']), t: 1.3 };
    Sfx.play('grab', { x: p.x });
    if (!L.liftHint) { L.liftHint = 1; hint(`${p.label} lifted ${q.label}. Punch or act: throw her!`); }
    return true;
  }
  function tossPartner(p, vx, vy) {
    const q = partnerOf(p);
    if (!q) return;
    if (q.local) applyToss(q, vx, vy); else Net.send({ t: 'toss', vx, vy });
    Sfx.play('throw', { x: p.x });
  }
  function applyToss(q, vx, vy) {
    if (!q.carriedBy) return;
    q.carriedBy = null; q.vx = vx; q.vy = vy; q.flyT = Math.abs(vx) > 4 ? 0.5 : 0; q.noCut = 0.7; q.onGround = false; q.regrab = 0.15;
    if (Math.abs(vx) > 4) q.say = { text: pick(['ВИИИИ!', 'ААААА!', 'ЛЕЧУУУ!', 'МАМОЧКИ!']), t: 1.4 };
  }
  function crateInFront(p) {
    for (let i = 0; i < L.crates.length; i++) {
      const cr = L.crates[i], cx = cr.x + 0.5;
      if (cr.held || cr.fly) continue;
      if (Math.abs(cr.y + 1 - p.y) < 0.3 && Math.sign(cx - p.x) === p.face && Math.abs(cx - p.x) < 1.2) return i;
    }
    return -1;
  }
  function liftCrate(p, i) {
    const cr = L.crates[i];
    if (net === 'online' && !isHost) Net.send({ t: 'liftc', i, role: p.role });
    cr.held = p.role; cr.fly = false; cr.liftAt = performance.now(); p.carry = { kind: 'crate', i };
    Sfx.play('grab', { x: p.x });
    if (!L.crateHint) { L.crateHint = 1; hint(`${p.label} can carry crates. Act or punch to throw`); }
  }
  function throwCrate(p, i, vx, vy) {
    const cr = L.crates[i];
    if (!cr) return;
    const x = p.x - 0.5 + p.face * 0.25, y = p.g > 0 ? p.y - PH - 1.05 : p.y + PH + 0.05;
    if (net === 'online' && !isHost) Net.send({ t: 'throwc', i, x, y, vx, vy });
    Object.assign(cr, { held: null, x, y, vx, vy, fly: true });
  }

  // ---- hearts, knock-outs, help
  let god = false;   // tests only: the bot checks that a room can be crossed, not that it can dodge
  function hurt(p, dmg, fromX, o = {}) {
    if (!p || !p.local || !p.alive || p.down > 0 || p.inv > 0 || !L || L.won || p.hidden) return false;
    if (god) { L.stats.hurt++; return false; }
    p.hp -= dmg; p.inv = 1.3;
    L.hurtFlash = 1; L.stats.hurt++;
    const dir = fromX == null ? 0 : Math.sign(p.x - fromX) || -p.face;
    if (o.vx != null) { p.vx = o.vx; p.vy = o.vy * p.g; }
    else if (o.kb) { p.vx = dir * o.kb; p.vy = -Math.min(9, 4 + o.kb * 0.4) * p.g; }
    if (o.kb || o.vx != null) { p.stunT = 0.3; p.onGround = false; p.hang = null; p.regrab = 0.3; }
    dropCarry(p);
    if (p.carriedBy) { const q = players[p.carriedBy]; p.carriedBy = null; if (q && q.local) q.carry = null; else Net.send({ t: 'unlift' }); }
    shake(0.4); hitstop(0.06);
    Sfx.play('hurt', { x: p.x });
    if (Math.random() < 0.5) p.say = { text: pick(p.role === 'ember' ? ['АЙ!', 'ОЙ!', 'НУ ВСЁ!'] : ['УХ!', 'ОЙ!', 'НОРМ…']), t: 1 };
    if (p.hp <= 0) knockout(p);
    return true;
  }
  function knockout(p) {
    p.hp = 0; p.down = 6.5; p.hang = null; p.vx *= 0.3; L.stats.kos++;
    Sfx.play('ko', { x: p.x });
    const q = partnerOf(p);
    burst('НОКАУТ!', p.x, p.y - 1.6, { size: 1.1, col: TH.rust });
    if (!q || !q.alive || q.down > 0) { p.down = 0; return die(p, 'KO'); }
    hint(`${p.label} is down! ${q.label}: stand next to ${ROLE[p.role].pron === 'she' ? 'her' : 'him'} and press act`);
  }
  function revive(q, send) {
    if (q.local) { q.down = 0; q.hp = Math.ceil(q.maxHp / 2); q.inv = 2; q.vy = -6 * q.g; }
    else if (send) Net.send({ t: 'revive' });
    L.stats.revives++;
    burst(pick(['ВСТАВАЙ!', 'ПОДЪЁМ!', 'Я ТУТ!']), q.x, q.y - 1.6, { size: 1, col: TH.rust });
    for (let i = 0; i < 6; i++) L.fx.push({ kind: 'heartpop', x: q.x + (Math.random() - 0.5), y: q.y - 0.5, t: -i * 0.05 });
    Sfx.play('revive', { x: q.x });
  }

  function toggleHand(p, send) {
    const q = partnerOf(p);
    if (L.hand) { L.hand = null; hint('Hands let go'); }
    else if (q && q.alive && Math.abs(q.x - p.x) < 1.8 && Math.abs(center(q).y - center(p).y) < 0.9) {
      L.hand = p.role; ring((p.x + q.x) / 2, center(p).y, TH.ember);
      hint(`${p.label || ROLE[p.role].name} takes ${q.label || ROLE[q.role].name} by the hand`);
    } else return;
    if (send && net === 'online') Net.send({ t: 'hand', v: L.hand });
  }
  function breakHand(send, resisted) {
    if (!L.hand) return;
    const lead = players[L.hand], q = partnerOf(lead);
    L.hand = null;
    if (q) q.emo = { e: resisted ? '😤' : '💔', t: 1.6 };
    hint(resisted ? `${q.label || ROLE[q.role].name} refused to go!` : 'The hands slipped apart');
    if (send && net === 'online') Net.send({ t: 'handbreak', r: !!resisted });
  }
  function highFive(send) {
    const e = players.ember, t = players.tide;
    if (!L || L.fiveCd > L.t) return;
    L.fiveCd = L.t + 1; L.fives = (L.fives || 0) + 1;
    for (const p of [e, t]) { p.fiveT = 0.8; p.face = Math.sign((partnerOf(p).x - p.x) || 1); }
    ring((e.x + t.x) / 2, Math.min(center(e).y, center(t).y) - 0.4, TH.ember);
    burst(pick(['ДАЙ ПЯТЬ!', 'ХЛОП!', 'ЕСТЬ!']), (e.x + t.x) / 2, Math.min(e.y, t.y) - 1.8, { size: 0.7, col: TH.rust });
    Sfx.play('punch', { x: (e.x + t.x) / 2, v: 0.4 });
    if (send && net === 'online') Net.send({ t: 'five' });
  }

  function flipGravity(p, pad) {
    const box = boxOf(p);
    p.g = -p.g;
    p.y = p.g > 0 ? box.y + PH : box.y;
    p.vy = -3 * p.g; p.padCd = 0.6; p.onGround = false;
    pad.t = 0.4;
    ring(pad.c + 0.5, pad.r + 0.5, '#7A5A8A');
  }

  // ---------------------------------------------------------------- shared events
  function takeGem(i, send) {
    const gm = L.gems[i];
    if (!gm || gm.taken) return;
    gm.taken = true;
    ring(gm.x, gm.y, gemCol(gm.kind));
    for (let k = 0; k < 6; k++) L.fx.push({ kind: 'spark', x: gm.x, y: gm.y, vx: Math.cos(k) * 4, vy: Math.sin(k) * 4 - 2, t: 0, col: gemCol(gm.kind) });
    Sfx.play('gem', { x: gm.x });
    if (send && net === 'online') Net.send({ t: 'gem', i });
  }
  function setLever(lv, on, send) {
    lv.on = on;
    ring(lv.c + 0.5, lv.r + 0.6, SIG_COL[lv.id] || TH.pencil);
    Sfx.play('lever', { x: lv.c });
    if (send && net === 'online') Net.send({ t: 'lever', c: lv.c, r: lv.r, on });
  }
  function meltIce(col, r, send) {
    if (tileAt(col, r) !== 'I') return;
    L.tiles[r][col] = ' ';
    L.dirty = true;
    for (let i = 0; i < 6; i++) L.fx.push({ kind: 'drop', x: col + Math.random(), y: r + Math.random(), vy: -2 - Math.random() * 3, t: 0 });
    Sfx.play('splash', { x: col, v: 0.4 });
    if (send && net === 'online') Net.send({ t: 'melt', c: col, r });
  }
  function freeze(cells, send) {
    for (const [col, r] of cells) L.frozen.set(col + ',' + r, L.t + 10);
    const mid = cells[Math.floor(cells.length / 2)];
    ring(mid[0] + 0.5, mid[1] + 0.3, '#9FB8C8');
    Sfx.play('chime', { x: mid[0], v: 0.5 });
    if (send && net === 'online') Net.send({ t: 'freeze', cells });
  }
  function doSwap(send) {
    const e = players.ember, t = players.tide;
    if (net === 'local') {
      const a = { x: e.x, y: e.y, g: e.g };
      e.x = t.x; e.y = t.y; e.g = t.g; t.x = a.x; t.y = a.y; t.g = a.g;
    } else {
      const me = players[myRole], q = partnerOf(me);
      if (send) Net.send({ t: 'swap', x: me.x, y: me.y, g: me.g });
      me.x = q.x; me.y = q.y; me.g = q.g;
    }
    for (const s of L.stones) ring(s.c + 0.5, s.r + 0.5, '#7A5A8A');
  }
  function die(p, cause) {
    if (L.dead > 0) return;
    p.alive = false;
    L.dead = 1.3; L.deaths++;
    scribble(center(p).x, center(p).y);
    hint(deathText(p.role, cause));
    taunt(p.role);
    Sfx.play(cause === 'M' || cause === 'L' ? 'sizzle' : 'ko', { x: p.x });
    shake(0.5);
    if (net === 'online' && p.local) Net.send({ t: 'die', role: p.role, cause });
  }
  function deathText(role, cause) {
    const who = (players[role] && players[role].label) || ROLE[role].name;
    return cause === 'G' ? `${who} stepped into the shadow` : cause === 'L' ? `${who} slipped into the amber` : cause === 'S' ? `${who} met the saw`
      : cause === 'M' ? `${who} fell into the lava` : cause === 'KO' ? `${who} stayed down. Again, together` : `${who} slipped into the blue`;
  }
  // when Alen messes up, Asya has words for him
  const TAUNTS = ['EZI GLUKH', 'HAMBAL', 'LOX'];
  const isAlen = (p) => !!p && /^\s*(alen|ален|алён)/i.test(p.label || '');
  function taunt(role) {
    const p = players[role], q = partnerOf(p);
    if (!p || !q) return;
    const named = isAlen(players.ember) || isAlen(players.tide);
    if (named ? !isAlen(p) : role !== 'tide') return;
    q.say = { text: TAUNTS[(L.deaths * 7 + levelIdx) % 3], t: 2.4 };
  }
  function emote(role, e, send) {
    const p = players[role];
    if (p) { p.emo = { e, t: 2.2 }; p.waveT = 1.1; }
    if (send && net === 'online') Net.send({ t: 'emo', e });
  }

  // ---------------------------------------------------------------- crates (host simulates)
  function stepCrates(dt) {
    if (net === 'online' && !isHost) { for (const cr of L.crates) cr.push = 0; return; }
    // the remote partner can push too
    if (net === 'online') {
      const q = players[myRole === 'ember' ? 'tide' : 'ember'];
      if (q && q.alive && q.onGround && Math.abs(q.vx) > 0.5) {
        const b = boxOf(q);
        for (const cr of L.crates) {
          if (cr.held) continue;
          const touching = b.y + b.h > cr.y + 0.1 && b.y < cr.y + 1 - 0.1;
          if (touching && q.vx > 0 && Math.abs(b.x + b.w - cr.x) < 0.12) cr.push = 1;
          if (touching && q.vx < 0 && Math.abs(b.x - (cr.x + 1)) < 0.12) cr.push = -1;
        }
      }
    }
    for (const cr of L.crates) {
      if (cr.held) {
        const p = players[cr.held];
        if (!p || !p.alive || p.down > 0) { cr.held = null; }
        else { cr.x = p.x - 0.5; cr.y = p.g > 0 ? p.y - PH - 1.04 : p.y + PH + 0.04; cr.vx = 0; cr.vy = 0; cr.push = 0; continue; }
      }
      if (!cr.fly) cr.vx = cr.push ? cr.push * 3.4 : approach(cr.vx, 0, dt * 30);
      cr.push = 0;
      cr.vy = clamp(cr.vy + GRAV * dt, -20, 20);
      const box = { x: cr.x, y: cr.y, w: 1, h: 1 };
      const rects = solids(cr.x - 1, cr.y - 1, cr.x + 2, cr.y + 2, cr);
      const res = sweep(box, cr.vx * dt, cr.vy * dt, rects);
      cr.x = box.x; cr.y = box.y;
      if (cr.fly) {
        const hit = TR.S && TR.S.mobs.find((m) => !['held', 'thrown'].includes(m.state) && overlap({ x: cr.x, y: cr.y, w: 1, h: 1 }, { x: m.x - m.w / 2, y: m.y - m.h, w: m.w, h: m.h }));
        if (hit) { hit.state = 'stun'; hit.st = 2; hit.vx = Math.sign(cr.vx) * 5; hit.vy = -6; burst('БДЫЩ!', hit.x, hit.y - 1.1, { size: 0.9 }); Sfx.play('heavy', { x: hit.x }); cr.vx *= 0.3; }
      }
      if (res.hitDown || res.hitUp) { if (cr.fly && res.hitDown) { cr.fly = false; cr.vx *= 0.2; puff({ x: cr.x + 0.5, y: cr.y + 1 }, 4); Sfx.play('land', { x: cr.x }); shake(0.15); } cr.vy = 0; }
      if (res.hitX) { cr.vx = cr.fly ? -cr.vx * 0.3 : 0; }
    }
  }

  // ---------------------------------------------------------------- remote player
  function updateRemote(now) {
    if (net !== 'online') return;
    const q = players[myRole === 'ember' ? 'tide' : 'ember'];
    if (!q || !q.snaps.length) return;
    const s = q.snaps, rt = now - 100;
    while (s.length > 2 && s[1].t <= rt) s.shift();
    const a = s[0], b = s[1];
    if (b && a.t <= rt && rt <= b.t) {
      const k = (rt - a.t) / (b.t - a.t || 1);
      q.x = lerp(a.x, b.x, k); q.y = a.g === b.g ? lerp(a.y, b.y, k) : b.y;
    } else { const l = s[s.length - 1]; q.x = l.x; q.y = l.y; }
    const l = s[s.length - 1];
    q.vx = l.vx; q.vy = l.vy; q.g = l.g; q.face = l.f; q.onGround = l.og; q.run = l.run; q.alive = l.al !== 0;
    q.inDoor = l.d; q.pz = l.pz; q.crouch = l.pz === 'boost|S';
    if (l.hp != null) {
      if (l.hp < q.hp && L) { burst(pick(['АЙ!', 'ОЙ!']), q.x, q.y - 1.5, { size: 0.6 }); }
      q.hp = l.hp; q.maxHp = l.mh; q.inv = l.iv ? 0.2 : 0; q.down = l.dn || 0; q.hidden = !!l.hid; q.flatT = l.fl ? 0.2 : 0; q.slipT = l.sl ? 0.2 : 0;
      q.hang = l.hg ? 1 : null; q.carriedBy = l.cb || null; q.punches = l.pc || 0;
    }
    // she rides on my hands: draw her there, not where her last packet says
    if (q.carriedBy && players[q.carriedBy] && players[q.carriedBy].local) {
      const c = players[q.carriedBy];
      q.x = c.x; q.y = c.g > 0 ? c.y - PH * 1.08 - 0.04 : c.y + PH * 1.08 + 0.04;
    }
    // I lifted her but she says she is not carried any more: let go
    const me = players[myRole];
    if (me.carry && me.carry.kind === 'partner' && !q.carriedBy && me.liftAt && now - me.liftAt > 600) me.carry = null;
  }

  // ---------------------------------------------------------------- tick
  let last = performance.now(), sendT = 0, snapT = 0, paused = false, winT = 0;
  function tick(now) {
    const dt = Math.min(0.033, (now - last) / 1000);
    last = now;
    pollPads();
    if (screen === 'play' && L && !paused) {
      if (L.won) { L.arriveT = Math.max(0, (L.arriveT || 0) - dt); kissStep(dt); for (const k in pressed) delete pressed[k]; render(now / 1000, dt); requestAnimationFrame(tick); return; }
      L.shake = (L.shake || 0) * Math.exp(-dt * 7);
      L.hurtFlash = Math.max(0, (L.hurtFlash || 0) - dt * 2.2);
      // a hit freezes the world for a few frames, so it lands
      if (L.stopT > 0) { L.stopT -= dt; updateRemote(now); render(now / 1000, dt); requestAnimationFrame(tick); return; }
      L.t += dt;
      if (L.rising) L.gooY = ROWS + 0.6 - Math.max(0, L.t - L.rising.start) * L.rising.speed;
      updateRemote(now);
      updateSignals(dt);
      for (const role of ['ember', 'tide']) {
        const p = players[role];
        if (p.local && L.dead <= 0) stepPlayer(p, inputFor(role), dt);
        if (p.emo) { p.emo.t -= dt; if (p.emo.t <= 0) p.emo = null; }
        if (p.say) { p.say.t -= dt; if (p.say.t <= 0) p.say = null; }
      }
      stepCrates(dt);
      TR.step(dt);
      for (const s of L.springs) s.t = Math.max(0, s.t - dt);
      for (const pd of L.pads) pd.t = Math.max(0, pd.t - dt);
      if (L.dead > 0) { L.dead -= dt; if (L.dead <= 0) restartLevel(false); }
      // both at their doors
      if (!L.won && L.dead <= 0 && players.ember.inDoor && players.tide.inDoor) {
        if (net === 'local' || isHost) {
          winT += dt;
          if (winT > 0.35) win(true);
        }
      } else winT = 0;
      // network
      if (net === 'online' && now - sendT > 50) {
        sendT = now;
        const p = players[myRole];
        Net.send({ t: 'p', pz: poseOf(p).join('|'), x: +p.x.toFixed(3), y: +p.y.toFixed(3), vx: +p.vx.toFixed(2), vy: +p.vy.toFixed(2), g: p.g, f: p.face, og: p.onGround, run: +p.run.toFixed(2), al: p.alive ? 1 : 0, d: p.inDoor,
          hp: p.hp, mh: p.maxHp, iv: p.inv > 0 ? 1 : 0, dn: p.down > 0 ? +p.down.toFixed(1) : 0, hid: p.hidden ? 1 : 0, fl: p.flatT > 0 ? 1 : 0, sl: p.slipT > 0 ? 1 : 0, hg: p.hang != null ? 1 : 0, cb: p.carriedBy || 0, pc: p.punches || 0 });
        if (isHost && L.crates.length) Net.send({ t: 'crates', c: L.crates.map((c) => [+c.x.toFixed(3), +c.y.toFixed(3), c.held === 'ember' ? 1 : c.held === 'tide' ? 2 : 0]) });
      }
      if (net === 'online' && isHost && TR.S && (TR.S.mobs.length || TR.S.heli || TR.S.cannons.length) && now - snapT > 50) { snapT = now; Net.send(TR.snapshot()); }
      updateHud(dt);
      for (const k in pressed) delete pressed[k];
    } else for (const k in pressed) delete pressed[k];
    if (screen !== 'play' || paused) Sfx.stopLoops();
    render(now / 1000, dt);
    requestAnimationFrame(tick);
  }

  // ---------------------------------------------------------------- the kiss after every level
  const KISS = 2.6;
  function kissStep(dt) {
    const e = players.ember, t = players.tide;
    if (!e || !t) return;
    for (const p of [e, t]) p.alive = true;
    if (L.fx.length < 300 && Math.random() < dt * 30) L.fx.push({ kind: 'scrap', x: (e.x + t.x) / 2 + (Math.random() - 0.5) * 10, y: -0.5 + Math.random(), vx: (Math.random() - 0.5) * 2, vy: 1 + Math.random() * 2, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 8, w: 0.14, h: 0.1, col: pick(CONFETTI), t: 0, life: 3 });
    if (Math.abs(e.y - t.y) > 0.3 || e.g !== t.g) return;
    const mid = (e.x + t.x) / 2, side = e.x <= t.x ? -1 : 1;
    for (const [p, s] of [[e, side], [t, -side]]) {
      const goal = mid + s * 0.3;
      p.kissWalk = Math.abs(p.x - goal) > 0.05;
      p.x = approach(p.x, goal, dt * 4);
      p.face = -s; p.run += dt * 6;
    }
  }
  // ---------------------------------------------------------------- result
  function win(send) {
    if (L.won) return;
    L.won = true;
    L.arriveT = KISS;
    Sfx.stopLoops(); Sfx.play('win');
    for (const role of ['ember', 'tide']) { const p = players[role]; p.carry = null; p.carriedBy = null; p.hang = null; p.down = 0; }
    const gemsE = L.gems.filter((g) => g.kind === 'e'), gemsT = L.gems.filter((g) => g.kind === 't'), sec = L.gems.find((g) => g.kind === 's');
    const allGems = gemsE.every((g) => g.taken) && gemsT.every((g) => g.taken);
    const stars = 1 + (allGems ? 1 : 0) + (L.t <= L.def.par ? 1 : 0);
    const ts = TR.stats;
    const punches = (players.ember.punches || 0) + (players.tide.punches || 0);
    const res = { i: levelIdx, time: L.t, deaths: L.deaths, stars, gems: [gemsE.filter((g) => g.taken).length + gemsT.filter((g) => g.taken).length, gemsE.length + gemsT.length], secret: sec ? sec.taken : null,
      act: L.action ? { punches, thrown: ts.thrown || 0, dogs: ts.dogs || 0, grannies: ts.grannies || 0, parries: ts.parries || 0, pies: ts.pies || 0, boss: ts.bosshits || 0, hurt: L.stats.hurt, kos: L.stats.kos, revives: L.stats.revives, flights: L.stats.flights } : null };
    if (send && net === 'online') Net.send({ t: 'win', res });
    setTimeout(() => showResult(res), KISS * 1000 + 300);
  }
  function awardsFor(res) {
    const a = res.act, out = [];
    if (!a) return out;
    if (a.boss) out.push(['Chopper down', 'You knocked a helicopter out of the sky. With a dog.']);
    if (a.grannies >= 2) out.push(["Grandma's least favourite", `${a.grannies} grannies thrown. She will tell everyone.`]);
    if (a.dogs >= 3) out.push(['Dog juggler', `${a.dogs} dogs went flying. They had fun. Probably.`]);
    if (a.parries) out.push(['Return to sender', 'A slipper went back to where it came from.']);
    if (a.flights >= 2) out.push(['Frequent flyer', `${a.flights} flights, no tickets.`]);
    if (a.revives) out.push(['Never alone', 'One of you went down, the other one came back for them.']);
    if (a.pies) out.push(['Ate the evidence', `${a.pies} of her pies. Still warm.`]);
    if (!a.hurt && res.deaths === 0) out.push(['Untouchable', 'Not a single scratch.']);
    if (a.punches >= 40) out.push(['Paper fists', `${a.punches} punches thrown.`]);
    return out.slice(0, 3);
  }
  function showResult(res) {
    screen = 'result';
    progress.unlocked = Math.max(progress.unlocked, Math.min(LEVELS.length, res.i + 2));
    progress.stars[res.i] = Math.max(progress.stars[res.i] || 0, res.stars);
    progress.best[res.i] = Math.min(progress.best[res.i] || 1e9, Math.round(res.time * 10) / 10);
    store.set('duo.progress', progress);
    $('resKicker').textContent = `LEVEL ${res.i + 1} · ${LEVELS[res.i].name.toUpperCase()}`;
    $('resTitle').textContent = res.stars === 3 ? 'Perfect, the two of you' : res.deaths === 0 ? 'Through the doors' : 'Through the doors, eventually';
    const st = $('resStars');
    st.innerHTML = '';
    for (let k = 0; k < 3; k++) { const s = document.createElement('i'); s.className = k < res.stars ? 'on' : ''; s.style.animationDelay = `${0.35 + k * 0.28}s`; s.textContent = '★'; st.appendChild(s); }
    if (res.stars) [0, 1, 2].slice(0, res.stars).forEach((k) => setTimeout(() => Sfx.play('punch', { v: 0.35 }), 350 + k * 280));
    $('resTime').textContent = fmt(res.time);
    $('resGems').textContent = `${res.gems[0]} / ${res.gems[1]}` + (res.secret === true ? ' + secret' : '');
    $('resDeaths').textContent = String(res.deaths);
    $('resPar').textContent = `par ${fmt(LEVELS[res.i].par)}`;
    const act = $('resAction');
    act.classList.toggle('hidden', !res.act);
    if (res.act) {
      $('resPunches').textContent = res.act.punches; $('resThrown').textContent = res.act.thrown; $('resHurt').textContent = res.act.hurt;
    }
    const aw = $('resAwards');
    aw.innerHTML = '';
    awardsFor(res).forEach(([t, d], k) => { const el = document.createElement('div'); el.className = 'award'; el.style.animationDelay = `${1.2 + k * 0.25}s`; el.innerHTML = '<b></b><span></span>'; el.querySelector('b').textContent = t; el.querySelector('span').textContent = d; aw.appendChild(el); });
    $('nextBtn').classList.toggle('hidden', res.i + 1 >= LEVELS.length);
    showOnly('result');
  }
  const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

  // ---------------------------------------------------------------- HUD
  let hpShown = { ember: -1, tide: -1 }, hudT = 0;
  const HEART_SVG = '<svg viewBox="-12 -12 24 24"><path d="M0 9 C-14 0 -8 -11 0 -4 C8 -11 14 0 0 9Z"/></svg>';
  function updateHud(dt) {
    $('clock').textContent = fmt(L.t);
    const cnt = (k) => `${L.gems.filter((g) => g.kind === k && g.taken).length}/${L.gems.filter((g) => g.kind === k).length}`;
    $('gemE').textContent = cnt('e');
    $('gemT').textContent = cnt('t');
    $('deaths').textContent = L.deaths;
    for (const [role, id] of [['ember', 'hpE'], ['tide', 'hpT']]) {
      const p = players[role];
      const key = L.action ? p.hp * 10 + p.maxHp + (p.down > 0 ? 100 : 0) : -2;
      if (hpShown[role] === key) continue;
      const box = $(id);
      if (hpShown[role] > key && L.action) { box.classList.remove('ouch'); void box.offsetWidth; box.classList.add('ouch'); }
      hpShown[role] = key;
      box.innerHTML = L.action ? Array.from({ length: p.maxHp }, (_, k) => `<i class="${k < p.hp ? 'on' : ''}">${HEART_SVG}</i>`).join('') : '';
    }
    hudT -= dt;
    if (hudT > 0) return;
    hudT = 0.1;
    const h = TR.hud();
    const boss = h && h.boss;
    $('boss').classList.toggle('hidden', !boss);
    if (boss) { $('bossName').textContent = boss.name; $('bossFill').style.width = `${(boss.hp / boss.max) * 100}%`; }
    const w = h && h.rain;
    $('weather').classList.toggle('hidden', !w);
    if (w) {
      const el = $('weather');
      const txt = w.on > 0.3 ? 'ACID RAIN — get under something' : w.warn > 0 ? `ACID RAIN IN ${Math.ceil(w.left)}` : `clear · rain in ${Math.ceil(w.left)}s`;
      if (el.textContent !== txt) el.textContent = txt;
      el.classList.toggle('alarm', w.on > 0.3 || w.warn > 0);
    }
  }
  let hintTimer = 0;
  function hint(text) {
    $('hint').textContent = text;
    $('hint').classList.add('on');
    clearTimeout(hintTimer); hintTimer = setTimeout(() => $('hint').classList.remove('on'), 2800);
  }
  function togglePause() {
    paused = !paused;
    $('pause').classList.toggle('hidden', !paused);
    Sfx.play('page');
  }
  // a strip of paper with the level's name slides in when it starts
  let bannerTimer = 0;
  function showBanner(i) {
    const b = $('banner');
    $('bnKicker').textContent = `${bookOf(i).title.toUpperCase()} · LEVEL ${i + 1}`;
    $('bnName').textContent = LEVELS[i].name;
    b.classList.remove('on'); void b.offsetWidth; b.classList.add('on');
    clearTimeout(bannerTimer); bannerTimer = setTimeout(() => b.classList.remove('on'), 2600);
  }
  // a sticky note with the new moves, written for the keys you actually have
  function keyCaps(action, who) {
    const fmtk = (c) => `<kbd>${{ Space: 'Space', ShiftRight: 'Shift', ShiftLeft: 'Shift', Slash: '/', Enter: 'Enter', ArrowDown: '↓', ArrowUp: '↑', ArrowLeft: '←', ArrowRight: '→' }[c] || c.replace('Key', '')}</kbd>`;
    const k = { punch: 'p', act: 'a', jump: 'j', hand: 'h' }[action];
    if (net === 'local' && who) return fmtk(KEYSET[who][k][0]);
    if (net === 'local') return `<span class="ember-ink">${players.ember.label}</span> ${fmtk(KEYSET.ember[k][0])} · <span class="tide-ink">${players.tide.label}</span> ${fmtk(KEYSET.tide[k][0])}`;
    return fmtk(KEYSET.online[k][0]);
  }
  let tipTimer = 0;
  function showTip(tip) {
    const el = $('tip');
    clearTimeout(tipTimer);
    if (!tip || !Settings.get('hints')) { el.classList.add('hidden'); return; }
    el.innerHTML = tip.replace(/\{(\w+)(?:\.(ember|tide))?\}/g, (_, a, who) => keyCaps(a, who));   // {act} both keys, {act.tide} only his
    el.classList.remove('hidden');
    tipTimer = setTimeout(() => el.classList.add('hidden'), 11000);
  }
  function updateKeysHint() {
    const show = Settings.get('hints');
    $('keysHint').classList.toggle('hidden', !show);
    const act = L && L.action;
    $('keysHint').innerHTML = net === 'local'
      ? `<span class="ember-ink">${players.ember.label}</span> <kbd>A</kbd><kbd>D</kbd> <kbd>W</kbd> jump <kbd>S</kbd> act${act ? ' <kbd>Space</kbd> punch' : ''} <kbd>Q</kbd> hand · <span class="tide-ink">${players.tide.label}</span> <kbd>←</kbd><kbd>→</kbd> <kbd>↑</kbd> <kbd>↓</kbd> act${act ? ' <kbd>/</kbd> punch' : ''} <kbd>Enter</kbd> hand · <kbd>R</kbd> restart · <kbd>Esc</kbd>`
      : `<kbd>A</kbd><kbd>D</kbd> move · <kbd>W</kbd> jump · <kbd>S</kbd> act${act ? ' · <kbd>F</kbd> punch' : ''} · <kbd>Q</kbd> hand` + (myRole === 'tide' ? ' (hold <kbd>S</kbd>: crouch for her)' : '') + ' · <kbd>R</kbd> restart · <kbd>1</kbd>–<kbd>4</kbd>';
  }

  // ---------------------------------------------------------------- effects
  const CONFETTI = ['#A5442E', '#C9902F', '#3E5C7A', '#6E7D3C', '#7A5A8A', '#E2B866', '#F3ECDD'];
  function ring(x, y, col) { L.fx.push({ kind: 'ring', x, y, col, t: 0 }); }
  function scribble(x, y) { L.fx.push({ kind: 'scribble', x, y, t: 0, seed: Math.random() * 1000 }); }
  function puff(p, n) { for (let i = 0; i < n; i++) L.fx.push({ kind: 'dust', x: p.x + (Math.random() - 0.5) * 0.5, y: p.y, vx: (Math.random() - 0.5) * 2, t: 0 }); }
  function burst(text, x, y, o = {}) { if (L && L.fx.length < 500) L.fx.push({ kind: 'burst', text, x, y, col: o.col || null, size: o.size || 1, rot: (Math.random() - 0.5) * 0.45, seed: Math.random() * 1000, t: 0 }); }
  function scraps(x, y, n, colorful) {
    for (let i = 0; i < n && L && L.fx.length < 500; i++) L.fx.push({ kind: 'scrap', x, y, vx: (Math.random() - 0.5) * 9, vy: -3 - Math.random() * 6, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 14, w: 0.1 + Math.random() * 0.14, h: 0.07 + Math.random() * 0.1, col: colorful ? pick(CONFETTI) : null, t: 0, life: 1.1 + Math.random() * 0.9 });
  }
  function shake(m) { if (L) L.shake = Math.max(L.shake || 0, m); }
  function hitstop(s) { if (L) L.stopT = Math.max(L.stopT || 0, Math.min(0.12, s)); }

  // ---------------------------------------------------------------- rendering
  const canvas = $('stage'), ctx = canvas.getContext('2d');
  const overlay = $('overlay'), octx = overlay.getContext('2d');
  let W = 0, H = 0, DPR = 1, K = 30, OX = 0, OY = 0;
  // camera: frames both of you, leans in when you are close (up to ZMAX), shows the whole room when apart
  let K0 = 30, KS = 30, camX = COLS / 2, camY = ROWS / 2, zoom = 1;
  const ZMAX = 1.8;
  function resize() {
    DPR = Math.min(2, devicePixelRatio || 1);
    W = Math.round(innerWidth * DPR); H = Math.round(innerHeight * DPR);
    canvas.width = W; canvas.height = H; overlay.width = W; overlay.height = H;
    K0 = Math.min(W / (COLS + 1), (H - 150 * DPR) / (ROWS + 0.5));
    KS = Math.ceil(K0 * ZMAX);
    K = K0;
    makeOverlay();
    if (L) L.dirty = true;
  }
  addEventListener('resize', resize);
  Theme.on((th) => { TH = th; makeOverlay(); if (L) L.dirty = true; thumbs.clear(); if (screen === 'chapters') renderChapters(); });

  function mulberry(a) {
    return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  // irregular wash outlines (low harmonics shape the wash, high ones make the dry edge)
  function blob(seed, amp, n = 110) {
    const rnd = mulberry(seed);
    const harm = Array.from({ length: 10 }, (_, i) => ({ k: 2 + i * 2 + Math.floor(rnd() * 2), a: amp * (0.9 / (i + 1)) * (0.55 + rnd() * 0.7), ph: rnd() * Math.PI * 2 }));
    const out = [];
    for (let i = 0; i < n; i++) {
      const t = (i / n) * Math.PI * 2;
      let r = 1;
      for (const h of harm) r += h.a * Math.sin(h.k * t + h.ph);
      r += (rnd() - 0.5) * amp * 0.35;
      out.push([Math.cos(t) * r, Math.sin(t) * r]);
    }
    return out;
  }
  const ISLANDS = Array.from({ length: 8 }, (_, i) => ({ outer: blob(101 + i * 17, 0.12), core: blob(307 + i * 11, 0.085) }));
  const SPLATS = Array.from({ length: 6 }, (_, i) => blob(901 + i * 37, 0.32, 40));
  function islandPath(pts, cx, cy, rx, ry) {
    const p = new Path2D();
    pts.forEach((q, i) => (i ? p.lineTo(cx + q[0] * rx, cy + q[1] * ry) : p.moveTo(cx + q[0] * rx, cy + q[1] * ry)));
    p.closePath();
    return p;
  }

  // the level exists twice: a pencil drawing and a gouache painting
  const graphite = document.createElement('canvas'), paint = document.createElement('canvas');
  function buildStatic() {
    const K = KS;   // the room is drawn once at the closest zoom, then scaled
    const w = COLS * K, h = ROWS * K;
    graphite.width = paint.width = w; graphite.height = paint.height = h;
    const g = graphite.getContext('2d'), p = paint.getContext('2d');
    const rnd = mulberry(levelIdx * 97 + 13);
    const S = (v) => v * K;
    const solidAt = (c, r) => tileAt(c, r) === '#';
    const liq = (ch) => isLiquid(ch);
    const sky = L.def.flags.rain;

    // ---- paint
    const bg = p.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, TH.bgTop); bg.addColorStop(1, TH.bgBot);
    p.fillStyle = bg; p.fillRect(0, 0, w, h);
    // a window of light high on the back wall (at night: moonlight)
    p.fillStyle = TH.window;
    for (let i = 0; i < 3; i++) p.fillRect(S(5 + i * 9), S(2), S(3), S(4));
    if (TH.night) { p.fillStyle = 'rgba(236,226,200,.5)'; p.beginPath(); p.arc(S(15.2), S(3.1), S(0.55), 0, 7); p.fill(); }
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const ch = tileAt(c, r);
      if (ch === '#') {
        p.fillStyle = TH.wall; p.fillRect(S(c), S(r), K + 1, K + 1);
        if (!solidAt(c, r - 1) && !liq(tileAt(c, r - 1))) { p.fillStyle = TH.wallTop; p.fillRect(S(c), S(r), K + 1, S(0.18)); }
        if (!solidAt(c, r + 1)) { p.fillStyle = TH.wallBot; p.fillRect(S(c), S(r + 0.85), K + 1, S(0.15)); }
      } else if (liq(ch)) {
        const col = TH.liq[ch];
        p.fillStyle = TH.wall; p.fillRect(S(c), S(r), K + 1, K + 1);
        if (r === 0) { p.fillStyle = col[0]; p.fillRect(S(c), S(r), K + 1, S(1 - LIQ)); p.fillStyle = col[1]; p.fillRect(S(c), S(1 - LIQ - 0.12), K + 1, S(0.12)); }
        else { p.fillStyle = col[0]; p.fillRect(S(c), S(r + LIQ), K + 1, S(1 - LIQ)); p.fillStyle = col[1]; p.fillRect(S(c), S(r + LIQ), K + 1, S(0.12)); }
      }
    }
    for (const role of ['ember', 'tide']) {
      const d = L.doors[role];
      if (!d) continue;
      p.fillStyle = inkOf(role);
      doorPath(p, S(d.c + 0.08), S(d.r - 0.95), S(0.84), S(1.95)); p.fill();
      p.fillStyle = TH.night ? '#0D0C10' : '#2E2925';
      doorPath(p, S(d.c + 0.2), S(d.r - 0.78), S(0.6), S(1.78)); p.fill();
    }
    const fade = p.createLinearGradient(0, 0, 0, S(1.4));
    fade.addColorStop(0, TH.fade); fade.addColorStop(1, 'rgba(0,0,0,0)');
    p.fillStyle = fade; p.fillRect(0, S(1), w, S(1.4));

    // ---- graphite
    g.fillStyle = TH.paper; g.fillRect(0, 0, w, h);
    g.strokeStyle = TH.pencil; g.lineCap = 'round';
    const line = (x0, y0, x1, y1, lw, a) => {
      g.globalAlpha = a * (TH.night ? 0.85 : 1); g.lineWidth = lw * DPR;
      g.beginPath(); g.moveTo(x0, y0);
      g.quadraticCurveTo((x0 + x1) / 2 + (rnd() - 0.5) * 1.6 * DPR, (y0 + y1) / 2 + (rnd() - 0.5) * 1.6 * DPR, x1, y1);
      g.stroke();
    };
    for (let c = 0; c <= COLS; c += 2) line(S(c), 0, S(c), h, 0.6, 0.1);
    for (let r = 0; r <= ROWS; r += 2) line(0, S(r), w, S(r), 0.6, 0.1);
    for (let i = 0; i < 3; i++) { const x = S(5 + i * 9), y = S(2); line(x, y, x + S(3), y, 0.9, 0.4); line(x + S(3), y, x + S(3), y + S(4), 0.9, 0.4); line(x + S(3), y + S(4), x, y + S(4), 0.9, 0.4); line(x, y + S(4), x, y, 0.9, 0.4); line(x + S(1.5), y, x + S(1.5), y + S(4), 0.7, 0.25); }
    if (TH.night) { for (let i = 0; i < 40; i++) { const x = rnd() * w, y = rnd() * S(1.6) + S(0.3); g.globalAlpha = 0.3 + rnd() * 0.4; g.fillStyle = TH.pencil; g.fillRect(x, y, DPR * 1.5, DPR * 1.5); } }
    if (sky) { // the roof has holes in it: that is where the rain comes from
      for (let c = 1; c < COLS - 1; c++) if (tileAt(c, 0) !== '#') { for (let k = 0; k < 3; k++) line(S(c) + S(rnd()), S(0.1), S(c) + S(rnd()), S(0.9), 0.7, 0.25); }
    }
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const ch = tileAt(c, r);
      if (ch !== '#' && !liq(ch)) continue;
      const x = S(c), y = S(r);
      const top = r === 0 || liq(ch) ? false : !solidAt(c, r - 1);
      if (!solidAt(c, r - 1) && !(liq(ch) && r === 0)) line(x, y + (liq(ch) && r > 0 ? S(LIQ) : 0), x + K, y + (liq(ch) && r > 0 ? S(LIQ) : 0), top ? 1.2 : 1, 0.75);
      if (!solidAt(c, r + 1) && !liq(tileAt(c, r + 1))) line(x, y + K, x + K, y + K, 1, 0.6);
      if (!solidAt(c - 1, r) && !liq(tileAt(c - 1, r))) line(x, y, x, y + K, 1, 0.6);
      if (!solidAt(c + 1, r) && !liq(tileAt(c + 1, r))) line(x + K, y, x + K, y + K, 1, 0.6);
      // hatching inside the masses
      for (let k = 0.2; k < 1; k += 0.32) line(x + S(k), y + K - S(0.05), x + S(k) + S(0.18), y + S(0.55), 0.6, 0.18);
      if (liq(ch) && r > 0) {
        for (let k = 0; k < 2; k++) { const yy = y + S(LIQ + 0.18 + k * 0.2); g.globalAlpha = 0.35; g.lineWidth = 0.7 * DPR; g.beginPath(); for (let u = 0; u <= 1.001; u += 0.25) g.lineTo(x + S(u), yy + Math.sin(u * 6 + c) * S(0.04)); g.stroke(); }
      }
      // lava is always in colour: you must see it from anywhere
      if (ch === 'M') { g.globalAlpha = 0.85; g.fillStyle = TH.liq.M[0]; g.fillRect(x, y + S(LIQ), K, S(1 - LIQ)); g.fillStyle = TH.liq.M[1]; g.fillRect(x, y + S(LIQ), K, S(0.1)); }
    }
    for (const role of ['ember', 'tide']) {
      const d = L.doors[role];
      if (!d) continue;
      g.globalAlpha = 0.75; g.lineWidth = 1.1 * DPR; doorPath(g, S(d.c + 0.08), S(d.r - 0.95), S(0.84), S(1.95)); g.stroke();
      g.globalAlpha = 0.5; doorPath(g, S(d.c + 0.2), S(d.r - 0.78), S(0.6), S(1.78)); g.stroke();
      g.globalAlpha = 0.8; g.fillStyle = inkOf(role);
      g.font = `600 ${Math.round(K * 0.32)}px "IBM Plex Mono", monospace`; g.textAlign = 'center';
      g.fillText(role === 'ember' ? 'SHE' : 'HE', S(d.c + 0.5), S(d.r - 1.1));
    }
    g.globalAlpha = 1;
    L.dirty = false;
  }
  function doorPath(c, x, y, w, h) {
    c.beginPath(); c.moveTo(x, y + h); c.lineTo(x, y + w / 2); c.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0); c.lineTo(x + w, y + h); c.closePath();
  }

  function makeOverlay() {
    if (!W || !H) return;
    const id = octx.createImageData(W, H);
    const [gr, gg, gb] = TH.grain;
    for (let i = 0; i < id.data.length; i += 4) { const n = Math.random(); id.data[i] = gr; id.data[i + 1] = gg; id.data[i + 2] = gb; id.data[i + 3] = n < 0.5 ? n * TH.grainA : 0; }
    octx.putImageData(id, 0, 0);
    const vg = octx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.45, W / 2, H / 2, Math.max(W, H) * 0.75);
    vg.addColorStop(0, `rgba(${TH.vignette},0)`); vg.addColorStop(1, `rgba(${TH.vignette},${TH.vignetteA})`);
    octx.fillStyle = vg; octx.fillRect(0, 0, W, H);
  }

  const X = (x) => OX + x * K, Y = (y) => OY + y * K;
  let camLast = 0;
  function updateCamera() {
    const now = performance.now(), dt = Math.min(0.05, (now - camLast) / 1000 || 0.016);
    camLast = now;
    const ps = ['ember', 'tide'].map((r) => players[r]).filter(Boolean);
    let x0 = COLS, x1 = 0, y0 = ROWS, y1 = 0;
    for (const p of ps) { const c = center(p); x0 = Math.min(x0, c.x); x1 = Math.max(x1, c.x); y0 = Math.min(y0, c.y); y1 = Math.max(y1, c.y); }
    // a boss or a helicopter wants the whole room in view
    const wide = TR.S && TR.S.heli && TR.S.heli.state !== 'gone';
    const viewH = H - 120 * DPR;
    const zFit = Math.min(W / ((x1 - x0 + 14) * K0), viewH / ((y1 - y0 + 8) * K0));
    const zt = wide ? 1 : clamp(zFit, 1, ZMAX);
    zoom = lerp(zoom, zt, 1 - Math.exp(-2.5 * dt));
    K = K0 * zoom;
    const halfW = W / 2 / K, halfH = viewH / 2 / K;
    const tx = clamp((x0 + x1) / 2, Math.min(halfW, COLS / 2), Math.max(COLS - halfW, COLS / 2));
    const ty = clamp((y0 + y1) / 2, Math.min(halfH - 0.5, ROWS / 2), Math.max(ROWS - halfH + 0.5, ROWS / 2));
    camX = lerp(camX, tx, 1 - Math.exp(-4 * dt)); camY = lerp(camY, ty, 1 - Math.exp(-4 * dt));
    OX = W / 2 - camX * K; OY = 50 * DPR + viewH / 2 - camY * K;
    const sh = (L.shake || 0) * Settings.get('shake');
    if (sh > 0.01) { OX += (Math.sin(now * 0.091) + Math.sin(now * 0.157)) * sh * K * 0.16; OY += (Math.cos(now * 0.083) + Math.sin(now * 0.131)) * sh * K * 0.16; }
  }
  function render(t, dt = 1 / 60) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = TH.paper; ctx.fillRect(0, 0, W, H);
    if (!L || screen === 'menu' || screen === 'chapters' || (screen === 'lobby' && !L)) { drawMenuScene(t, dt); return; }
    if (L.dirty || graphite.width !== COLS * KS) buildStatic();
    updateCamera();
    ctx.drawImage(graphite, OX, OY, COLS * K, ROWS * K);

    // attention islands: around both of you, your doors, and whatever is working right now
    const isl = [];
    const ce = players.ember && center(players.ember), ct = players.tide && center(players.tide);
    if (ce && ct && Math.hypot(ce.x - ct.x, ce.y - ct.y) < 1.8) isl.push({ x: (ce.x + ct.x) / 2, y: (ce.y + ct.y) / 2, rx: 5.6, ry: 4, seed: 0 });   // together: the light is shared
    else for (const role of ['ember', 'tide']) { const p = players[role]; if (p) { const c = center(p); isl.push({ x: c.x, y: c.y, rx: 4.3, ry: 3.4, seed: role === 'ember' ? 0 : 1 }); } }
    for (const role of ['ember', 'tide']) { const d = L.doors[role]; if (d) isl.push({ x: d.c + 0.5, y: d.r, rx: players[role] && players[role].inDoor ? 2.4 : 1.5, ry: 1.9, seed: role === 'ember' ? 2 : 3 }); }
    for (const pl of L.plates) if (pl.down > 0.5) isl.push({ x: pl.c + 0.5, y: pl.r + 0.6, rx: 1.4, ry: 1.1, seed: 4 });
    for (const g of L.gates) if (g.open > 0.05) isl.push({ x: g.x + g.w / 2, y: g.y + g.h / 2, rx: 1.6, ry: g.h * 0.6 + 0.8, seed: 5 });
    for (const m of L.movers) if (m.t > 0.02 && m.t < 0.98) { const r = moverRect(m); isl.push({ x: r.x + r.w / 2, y: r.y, rx: r.w * 0.6 + 0.8, ry: 1.4, seed: 6 }); }
    for (const lv of L.levers) if (lv.on) isl.push({ x: lv.c + 0.5, y: lv.r + 0.5, rx: 1.3, ry: 1.1, seed: 7 });
    if (TR.S) for (const m of TR.S.mobs) if (m.state === 'chase' || m.state === 'aim' || m.state === 'windup') isl.push({ x: m.x, y: m.y - m.h / 2, rx: 1.4, ry: 1.1, seed: m.id % 8 });
    const ell = isl.map((e) => ({ cx: X(e.x), cy: Y(e.y), rx: e.rx * K, ry: e.ry * K, seed: e.seed }));
    const paintClip = (paths, alpha) => {
      ctx.save();
      const u = new Path2D();
      for (const pp of paths) u.addPath(pp);
      ctx.clip(u);
      ctx.globalAlpha = alpha;
      ctx.drawImage(paint, OX, OY, COLS * K, ROWS * K);
      ctx.restore();
    };
    const outers = ell.map((e) => islandPath(ISLANDS[e.seed % 8].outer, e.cx, e.cy, e.rx * 1.08, e.ry * 1.08));
    const cores = ell.map((e) => islandPath(ISLANDS[e.seed % 8].core, e.cx, e.cy, e.rx * 0.94, e.ry * 0.94));
    paintClip(outers, 0.45);
    paintClip(cores, 1);
    ctx.save();
    ctx.strokeStyle = TH.islandEdge; ctx.lineWidth = Math.max(3, K * 0.11); ctx.lineJoin = 'round';
    for (const c of cores) { ctx.save(); ctx.clip(c); ctx.stroke(c); ctx.restore(); }
    ctx.restore();
    const paintAt = (x, y) => {
      const sx = X(x), sy = Y(y);
      let best = 0;
      for (const e of ell) { const d = Math.hypot((sx - e.cx) / e.rx, (sy - e.cy) / e.ry); best = Math.max(best, 1 - Math.min(1, Math.max(0, (d - 0.55) / 0.4))); }
      return best;
    };

    drawLiquids(t);
    drawFrozen(t);
    drawIce(paintAt);
    for (const f of L.fans) drawFan(f, t, paintAt);
    for (const pt of L.portals) { drawPortal(pt.a, pt.col, t); drawPortal(pt.b, pt.col, t); }
    for (const pl of L.plates) drawPlate(pl, paintAt);
    for (const lv of L.levers) drawLever(lv, paintAt);
    for (const s of L.springs) drawSpring(s, paintAt);
    for (const pd of L.pads) drawPad(pd, t);
    for (const s of L.stones) drawStone(s, paintAt);
    for (const g of L.gates) drawSlab(gateRect(g), TH.gate, paintAt, g.by, true);
    for (const m of L.movers) drawSlab(moverRect(m), TH.mover, paintAt, m.by, false);
    TR.drawBack(t);
    for (const cr of L.crates) if (!cr.held) drawCrate(cr, paintAt);
    for (const sw of L.saws) drawSaw(sw, t);
    L.gems.forEach((gm) => { if (!gm.taken) drawGem(gm, t); });
    TR.drawMid(t);
    if (L.tether) drawRope();
    if (L.hand && players.ember && players.tide && !L.won) {
      const a = center(players.ember), b = center(players.tide), hy = (y) => y + 0.05;
      ctx.strokeStyle = TH.ember; ctx.lineWidth = 3 * DPR; ctx.lineCap = 'round'; ctx.globalAlpha = 0.9;
      ctx.beginPath(); ctx.moveTo(X(a.x), Y(hy(a.y))); ctx.quadraticCurveTo(X((a.x + b.x) / 2), Y(Math.max(a.y, b.y) + 0.35), X(b.x), Y(hy(b.y))); ctx.stroke();
      ctx.font = `${Math.round(K * 0.3)}px serif`; ctx.textAlign = 'center'; ctx.fillStyle = TH.ember;
      ctx.fillText('♥', X((a.x + b.x) / 2), Y(Math.max(a.y, b.y) + 0.25)); ctx.globalAlpha = 1;
    }
    for (const role of ['tide', 'ember']) if (players[role]) drawFigure(players[role], t);
    for (const cr of L.crates) if (cr.held) drawCrate(cr, paintAt);
    TR.drawFront(t);
    if (L.rising) drawGoo(t);
    drawFx(t, dt);
    // a red edge when you get hurt
    if (L.hurtFlash > 0) {
      const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.7);
      v.addColorStop(0, 'rgba(165,68,46,0)'); v.addColorStop(1, `rgba(165,68,46,${0.45 * L.hurtFlash})`);
      ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
    }
  }

  function pencil(lw = 1, a = 0.7) { ctx.strokeStyle = TH.pencil; ctx.globalAlpha = a; ctx.lineWidth = lw * DPR; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; }
  function wash(col, a) { ctx.globalAlpha = a; ctx.fillStyle = col; }

  function drawSlab(r, col, paintAt, by, gate) {
    const x = X(r.x), y = Y(r.y), w = r.w * K, h = r.h * K;
    const pa = 0.25 + 0.75 * paintAt(r.x + r.w / 2, r.y + r.h / 2);
    wash(col, pa); ctx.fillRect(x, y, w, h);
    wash(TH.slabTop, pa); ctx.fillRect(x, y, w, Math.min(h, K * 0.12));
    pencil(1.1, 0.8); ctx.strokeRect(x, y, w, h);
    if (gate) { pencil(0.8, 0.4); for (let k = 0.3; k < r.w; k += 0.35) { ctx.beginPath(); ctx.moveTo(x + k * K, y + 2); ctx.lineTo(x + k * K, y + h - 2); ctx.stroke(); } }
    if (by) by.forEach((id, i) => { ctx.globalAlpha = 1; ctx.fillStyle = SIG_COL[id] || TH.pencil; ctx.beginPath(); ctx.arc(x + w / 2 + (i - (by.length - 1) / 2) * K * 0.3, y + Math.min(h, K) * 0.5, K * 0.09, 0, 7); ctx.fill(); });
    ctx.globalAlpha = 1;
  }
  function drawSaw(sw, t) {
    const q = sawPos(sw), cx = X(q.x), cy = Y(q.y), R = sw.r * K, n = 10, rot = t * 9;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot);
    ctx.beginPath();
    for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * Math.PI * 2, rr = i % 2 ? R * 0.78 : R * 1.08; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    ctx.closePath();
    wash('#A9ADB2', 0.95); ctx.fill(); pencil(1.4, 0.9); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, R * 0.22, 0, 7); wash('#A2452F', 0.9); ctx.fill(); pencil(1, 0.8); ctx.stroke();
    ctx.restore(); ctx.globalAlpha = 1;
  }
  function drawCrate(cr, paintAt) {
    let cx = cr.x, cy = cr.y;
    // a crate in my hands sits on my hands, whatever the last packet said
    if (cr.held && players[cr.held] && players[cr.held].local) { const p = players[cr.held]; cx = p.x - 0.5; cy = p.g > 0 ? p.y - PH - 1.04 : p.y + PH + 0.04; }
    const x = X(cx), y = Y(cy);
    const pa = cr.held ? 1 : 0.3 + 0.7 * paintAt(cx + 0.5, cy + 0.5);
    wash(TH.crate, pa); ctx.fillRect(x + 1, y + 1, K - 2, K - 2);
    wash(TH.crateTop, pa); ctx.fillRect(x + 1, y + 1, K - 2, K * 0.14);
    pencil(1.1, 0.85); ctx.strokeRect(x + 1, y + 1, K - 2, K - 2);
    pencil(0.9, 0.55); ctx.beginPath(); ctx.moveTo(x + K * 0.12, y + K * 0.12); ctx.lineTo(x + K * 0.88, y + K * 0.88); ctx.moveTo(x + K * 0.88, y + K * 0.12); ctx.lineTo(x + K * 0.12, y + K * 0.88); ctx.stroke();
    ctx.globalAlpha = 1;
  }
  function drawPlate(pl, paintAt) {
    const z = plateZone(pl);
    const ceil = z.y < pl.r + 0.5;
    const hh = K * (0.16 - 0.1 * pl.down);
    const x = X(pl.c + 0.12), w = K * 0.76;
    const y = ceil ? Y(pl.r) : Y(pl.r + 1) - hh;
    wash(SIG_COL[pl.id], 0.35 + 0.65 * Math.max(pl.down, paintAt(pl.c + 0.5, pl.r + 0.8)));
    ctx.fillRect(x, y, w, hh);
    pencil(1, 0.8); ctx.strokeRect(x, y, w, hh);
    ctx.globalAlpha = 1;
  }
  function drawLever(lv, paintAt) {
    const bx = X(lv.c + 0.5), by = Y(lv.r + 1);
    const a = (lv.on ? 0.6 : -0.6);
    wash(TH.gate, 0.5 + 0.5 * paintAt(lv.c + 0.5, lv.r + 0.5));
    ctx.beginPath(); ctx.arc(bx, by, K * 0.26, Math.PI, 0); ctx.fill();
    pencil(1.6, 0.85); ctx.beginPath(); ctx.moveTo(bx, by - K * 0.1); ctx.lineTo(bx + Math.sin(a) * K * 0.7, by - Math.cos(a) * K * 0.7); ctx.stroke();
    ctx.globalAlpha = 1; ctx.fillStyle = SIG_COL[lv.id]; ctx.beginPath(); ctx.arc(bx + Math.sin(a) * K * 0.72, by - Math.cos(a) * K * 0.72, K * 0.12, 0, 7); ctx.fill();
    pencil(1, 0.7); ctx.beginPath(); ctx.arc(bx, by, K * 0.26, Math.PI, 0); ctx.stroke(); ctx.globalAlpha = 1;
  }
  function drawSpring(s, paintAt) {
    const x = X(s.c + 0.5), y = Y(s.r + 1);
    const hh = K * (0.45 - 0.25 * Math.sin((s.t / 0.25) * Math.PI));
    pencil(1.2, 0.8); ctx.beginPath();
    for (let i = 0; i <= 6; i++) ctx.lineTo(x + (i % 2 ? 0.25 : -0.25) * K, y - (i / 6) * hh);
    ctx.stroke();
    wash('#C58A3E', 0.4 + 0.6 * paintAt(s.c + 0.5, s.r + 0.5)); ctx.fillRect(x - K * 0.35, y - hh - K * 0.1, K * 0.7, K * 0.12);
    pencil(1, 0.8); ctx.strokeRect(x - K * 0.35, y - hh - K * 0.1, K * 0.7, K * 0.12); ctx.globalAlpha = 1;
  }
  function drawPad(pd, t) {
    const ceil = tileAt(pd.c, pd.r - 1) === '#' && tileAt(pd.c, pd.r + 1) !== '#';
    const x = X(pd.c + 0.5), y = ceil ? Y(pd.r) : Y(pd.r + 1);
    wash('#7A5A8A', 0.85); ctx.beginPath(); ctx.ellipse(x, y, K * 0.42, K * 0.12, 0, 0, 7); ctx.fill();
    pencil(1, 0.7); ctx.stroke();
    // arrows hint which way you'll fall
    pencil(1.2, 0.55 + 0.3 * Math.sin(t * 4));
    const dir = ceil ? 1 : -1;
    for (const k of [0.4, 0.75]) { ctx.beginPath(); ctx.moveTo(x - K * 0.15, y + dir * K * (k - 0.1)); ctx.lineTo(x, y + dir * K * k); ctx.lineTo(x + K * 0.15, y + dir * K * (k - 0.1)); ctx.stroke(); }
    ctx.globalAlpha = 1;
  }
  function drawStone(s, paintAt) {
    const x = X(s.c + 0.5), y = Y(s.r + 1);
    wash('#9A93A8', 0.4 + 0.6 * paintAt(s.c + 0.5, s.r + 0.5)); ctx.beginPath(); ctx.ellipse(x, y - K * 0.08, K * 0.45, K * 0.14, 0, 0, 7); ctx.fill();
    pencil(1, 0.75); ctx.stroke();
    pencil(1, 0.6); ctx.beginPath(); ctx.moveTo(x - K * 0.15, y - K * 0.08); ctx.lineTo(x + K * 0.15, y - K * 0.08); ctx.moveTo(x, y - K * 0.16); ctx.lineTo(x, y); ctx.stroke(); ctx.globalAlpha = 1;
  }
  function drawPortal(pt, col, t) {
    const x = X(pt.x), y = Y(pt.y);
    for (let i = 0; i < 3; i++) {
      wash(col, 0.25 + i * 0.12); ctx.beginPath(); ctx.ellipse(x, y, K * (0.5 - i * 0.12), K * (0.75 - i * 0.16), 0, 0, 7); ctx.fill();
    }
    pencil(1, 0.7);
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(x, y, K * (0.52 - i * 0.13), K * (0.78 - i * 0.18), 0, t * (1.5 + i) , t * (1.5 + i) + 4.5); ctx.stroke(); }
    ctx.globalAlpha = 1;
  }
  function drawFan(f, t, paintAt) {
    const x = X(f.c + 0.5), y = Y(f.r + 1);
    wash(TH.gate, 0.5 + 0.5 * paintAt(f.c + 0.5, f.r + 0.5)); ctx.fillRect(x - K * 0.45, y - K * 0.25, K * 0.9, K * 0.25);
    pencil(1, 0.8); ctx.strokeRect(x - K * 0.45, y - K * 0.25, K * 0.9, K * 0.25);
    if (f.by) { ctx.globalAlpha = 1; ctx.fillStyle = SIG_COL[f.by[0]]; ctx.beginPath(); ctx.arc(x, y - K * 0.12, K * 0.08, 0, 7); ctx.fill(); }
    if (!f.on) { ctx.globalAlpha = 1; return; }
    // wind: pencil streaks rising up the column
    for (let i = 0; i < 7; i++) {
      const ph = (t * 1.6 + i / 7) % 1;
      const yy = lerp(f.r + 0.6, f.top, ph), xx = f.c + 0.5 + Math.sin(i * 2.3 + t * 3) * 0.32;
      pencil(0.9, 0.45 * Math.sin(ph * Math.PI));
      ctx.beginPath(); ctx.moveTo(X(xx), Y(yy)); ctx.lineTo(X(xx), Y(yy - 0.6)); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  function drawIce(paintAt) {
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      if (tileAt(c, r) !== 'I') continue;
      const m = L.melt.get(c + ',' + r) || 0;
      const x = X(c), y = Y(r);
      wash(TH.ice, (0.55 + 0.45 * paintAt(c + 0.5, r + 0.5)) * (1 - m * 1.5)); ctx.fillRect(x, y, K, K);
      wash(TH.iceHi, 0.6); ctx.fillRect(x + K * 0.1, y + K * 0.1, K * 0.18, K * 0.5);
      pencil(1, 0.7); ctx.strokeRect(x, y, K, K);
      pencil(0.8, 0.45); ctx.beginPath(); ctx.moveTo(x + K * 0.6, y); ctx.lineTo(x + K * 0.45, y + K * 0.45); ctx.lineTo(x + K * 0.75, y + K * 0.7); ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
  // pools are always shown in colour: you must see which one is yours
  function drawLiquids(t) {
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const ch = tileAt(c, r);
      if (!isLiquid(ch) || (ch === 'W' && frozen(c, r))) continue;
      const col = TH.liq[ch];
      const top = r === 0 ? r : r + LIQ, h = 1 - LIQ;
      wash(col[0], 0.78); ctx.fillRect(X(c), Y(top), K + 1, h * K);
      wash(col[1], 0.9);
      ctx.beginPath(); ctx.moveTo(X(c), Y(r === 0 ? top + h : top));
      for (let u = 0; u <= 1.001; u += 0.25) ctx.lineTo(X(c + u), Y((r === 0 ? top + h : top) + Math.sin(t * 2.2 + (c + u) * 3) * 0.035));
      ctx.lineTo(X(c + 1), Y(r === 0 ? top + h - 0.1 : top + 0.1)); ctx.lineTo(X(c), Y(r === 0 ? top + h - 0.1 : top + 0.1)); ctx.closePath(); ctx.fill();
      if (TH.glow && ch !== 'G') { ctx.globalCompositeOperation = 'lighter'; wash(col[1], 0.06); ctx.fillRect(X(c), Y(top - 0.6), K + 1, K * 0.6); ctx.globalCompositeOperation = 'source-over'; }
    }
    ctx.globalAlpha = 1;
  }
  function drawFrozen(t) {
    for (const [k, until] of L.frozen) {
      if (until <= L.t) continue;
      const [c, r] = k.split(',').map(Number);
      const left = until - L.t;
      const flick = left < 2 ? 0.5 + 0.5 * Math.sin(t * 20) : 1;
      wash(TH.frost, 0.9 * flick); ctx.fillRect(X(c), Y(r + LIQ - 0.05), K + 1, K * 0.3);
      pencil(0.8, 0.6 * flick); ctx.beginPath(); ctx.moveTo(X(c), Y(r + LIQ - 0.05)); ctx.lineTo(X(c + 1), Y(r + LIQ - 0.05)); ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
  function drawGem(gm, t) {
    const x = X(gm.x), y = Y(gm.y) + Math.sin(t * 2.4 + gm.x) * K * 0.06;
    const col = gemCol(gm.kind);
    const s = K * (gm.kind === 's' ? 0.3 : 0.24);
    if (TH.glow) { ctx.globalCompositeOperation = 'lighter'; const gr = ctx.createRadialGradient(x, y, 0, x, y, s * 2.4); gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)'); ctx.globalAlpha = 0.35; ctx.fillStyle = gr; ctx.fillRect(x - s * 2.4, y - s * 2.4, s * 4.8, s * 4.8); ctx.globalCompositeOperation = 'source-over'; }
    wash(col, 0.95); ctx.beginPath(); ctx.moveTo(x, y - s); ctx.lineTo(x + s * 0.8, y); ctx.lineTo(x, y + s); ctx.lineTo(x - s * 0.8, y); ctx.closePath(); ctx.fill();
    wash(TH.shine, 0.6); ctx.beginPath(); ctx.moveTo(x - s * 0.2, y - s * 0.55); ctx.lineTo(x + s * 0.15, y - s * 0.1); ctx.lineTo(x - s * 0.35, y); ctx.closePath(); ctx.fill();
    pencil(1, 0.8); ctx.beginPath(); ctx.moveTo(x, y - s); ctx.lineTo(x + s * 0.8, y); ctx.lineTo(x, y + s); ctx.lineTo(x - s * 0.8, y); ctx.closePath(); ctx.stroke();
    if (gm.kind === 's') { pencil(0.8, 0.4 + 0.3 * Math.sin(t * 3)); ctx.beginPath(); ctx.arc(x, y, s * 1.7, 0, 7); ctx.stroke(); }
    ctx.globalAlpha = 1;
  }
  function drawRope() {
    const a = center(players.ember), b = center(players.tide);
    const d = Math.hypot(a.x - b.x, a.y - b.y), sag = Math.max(0, L.tether - d) * 0.5;
    ctx.beginPath(); ctx.moveTo(X(a.x), Y(a.y)); ctx.quadraticCurveTo(X((a.x + b.x) / 2), Y((a.y + b.y) / 2 + sag), X(b.x), Y(b.y));
    pencil(1.4, 0.7); ctx.stroke();
    ctx.strokeStyle = TH.rust; ctx.globalAlpha = 0.6; ctx.lineWidth = 0.8 * DPR; ctx.stroke(); ctx.globalAlpha = 1;
  }
  function drawGoo(t) {
    const y = Y(L.gooY);
    if (y > OY + ROWS * K) return;
    ctx.save(); ctx.beginPath(); ctx.rect(OX, OY, COLS * K, ROWS * K); ctx.clip();
    ctx.beginPath(); ctx.moveTo(OX, OY + ROWS * K);
    for (let u = 0; u <= COLS; u += 0.5) ctx.lineTo(X(u), y + Math.sin(u * 1.3 + t * 2) * K * 0.08);
    ctx.lineTo(OX + COLS * K, OY + ROWS * K); ctx.closePath();
    wash(TH.goo, 0.92); ctx.fill();
    pencil(1.2, 0.7); ctx.stroke();
    for (let i = 0; i < 8; i++) { const bx = X((i * 4.3 + t * 0.7) % COLS), by = y + K * (0.4 + (i % 3) * 0.3); wash(TH.gooHi, 0.6); ctx.beginPath(); ctx.arc(bx, by, K * 0.08, 0, 7); ctx.fill(); }
    ctx.restore(); ctx.globalAlpha = 1;
  }

  // which frame of the sheet fits what the character is doing right now
  function poseOf(p) {
    if (!p.alive) return ['hurt', 'F'];
    if (L && L.won) return p.kissWalk ? ['walk' + (1 + (Math.floor(p.run) % 4)), 'S'] : ['five', 'S'];
    if (p.down > 0) return ['hurt', 'S'];
    if (p.carriedBy) return ['carried', 'S'];
    if (p.hang != null) return [p.punchT > 0 ? 'kick' : Math.floor(p.run) % 2 ? 'hang1' : 'hang2', 'S'];
    if (p.flatT > 0 || p.slipT > 0 || (p.stunT > 0 && !p.onGround)) return ['fall', 'S'];
    if (p.strainT > 0) return ['strain', 'S'];
    if (p.punchT > 0) return [p.combo === 3 ? (p.role === 'tide' ? 'upper' : 'kick') : p.combo === 2 ? 'punch2' : 'punch1', 'S'];
    if (p.throwT > 0) return ['throw', 'S'];
    if (p.fiveT > 0) return ['five', 'S'];
    if (p.crouch || p.boostT > 0) return ['boost', 'S'];
    const umb = L && L.action && TR.umbrellaOf(p.role);
    const suf = p.carry ? '_c' : umb ? '_u' : '';
    if (!p.onGround) {
      if (p.glide) return ['glide', 'S'];
      if (L && L.tether && !suf) {
        const q = partnerOf(p), a = center(p), b = q && center(q);
        if (b && Math.hypot(a.x - b.x, a.y - b.y) > L.tether - 0.3 && (a.y - b.y) * p.g > 0.5) return ['reach', 'S'];
      }
      return [(p.vy * p.g < 0 ? 'jump' : 'fall') + suf, 'S'];
    }
    if (p.landT > 0) return ['land' + suf, 'S'];
    if (!suf) {
      if (p.pushT > 0) return ['push', 'S'];
      if (p.useT > 0) return ['use', 'S'];
      if (p.waveT > 0) return ['wave', 'F'];
    }
    const sp = Math.abs(p.vx);
    if (p.sneak && sp > 0.4) return [(Math.floor(p.run * 1.4) % 2 ? 'sneak1' : 'sneak2') + suf, 'S'];
    if (sp > 0.4) return sp > 5.2 ? [(Math.floor(p.run * 0.55) % 2 ? 'run2' : 'run1') + suf, 'S'] : ['walk' + (1 + (Math.floor(p.run * 1.25) % 4)) + suf, 'S'];
    if (suf) return ['idle' + suf, 'S'];
    if (p.inDoor) return ['idle', 'B'];
    if (L && L.plates.some((pl) => Math.abs(p.x - (pl.c + 0.5)) < 0.6 && Math.abs(p.y - (pl.r + 1)) < 0.3)) return ['wait', 'F'];
    return ['idle', 'F'];
  }

  // the characters from the sheet, drawn through their own rig
  function drawFigure(p, t) {
    if (p.hidden) return;
    const R = ROLE[p.role];
    const [pose, view] = p.local || !p.pz || L.won ? poseOf(p) : p.pz.split('|');
    const fx = X(p.x), fy = Y(p.y);
    let alpha = p.alive ? 1 : Math.max(0, (L.dead || 0) / 1.3);
    if (p.inv > 0 && p.alive && !L.won && Math.floor(t * 16) % 2) alpha *= 0.35;
    if (p.onGround && p.alive) {
      const gr = ctx.createRadialGradient(fx, fy, 0, fx, fy, K * 0.5);
      gr.addColorStop(0, `rgba(${TH.shadow},0.3)`); gr.addColorStop(1, `rgba(${TH.shadow},0)`);
      ctx.fillStyle = gr; ctx.beginPath(); ctx.ellipse(fx, fy, K * 0.5, K * 0.11, 0, 0, 7); ctx.fill();
    }
    // the open umbrella goes behind the figure
    const umb = L.action && TR.umbrellaOf(p.role);
    const rs = L.action ? TR.rainState() : null;
    const open = umb && (p.glide || !p.onGround || (rs && (rs.on > 0 || rs.warn > 0)) || inWind(p));
    if (umb && open) TR.drawUmbrella(p.x + p.face * 0.22, p.y, true, t, 1, p.face);
    if (TH.night) { ctx.save(); ctx.shadowColor = 'rgba(255,240,215,0.75)'; ctx.shadowBlur = Math.max(3, K * 0.09); }
    // lying down, slipping, flattened: the sprite is turned or squashed
    let rot = 0, sx = 1, sy = 1;
    if (p.down > 0 || (!p.alive && false)) rot = -Math.PI / 2 * p.face;
    else if (p.slipT > 0) rot = -p.face * Math.min(1.4, (0.9 - p.slipT) * 6);
    else if (p.flatT > 0) { sx = 1.5; sy = 0.28; }
    else if (p.carriedBy) rot = Math.sin(t * 8) * 0.08;
    else if (p.stunT > 0 && !p.onGround) rot = -p.face * 0.4;
    // at night the sprite goes down twice: the first pass only leaves its light outline on the black paper
    for (let pass = TH.night ? 0 : 1; pass < 2; pass++) {
      if (rot || sx !== 1 || sy !== 1) {
        ctx.save(); ctx.translate(fx, fy - (rot ? K * 0.2 * (p.down > 0 ? 0.5 : 1) : 0)); ctx.rotate(rot); ctx.scale(sx, sy);
        Rig.draw(ctx, R.c, pose, view, 0, rot ? K * 0.2 : 0, K * 0.98, view === 'S' ? p.face : 1, p.g, alpha);
        ctx.restore();
      } else Rig.draw(ctx, R.c, pose, view, fx, fy, K * 0.98, view === 'S' ? p.face : 1, p.g, alpha);
    }
    if (TH.night) ctx.restore();
    if (umb && !open) TR.drawUmbrella(p.x + p.face * 0.32, p.y - 0.42, false, t, 0.9, p.face);
    const top = K * 1.1 * Rig.height(R.c);
    const ny = p.down > 0 ? fy - K * 0.9 : p.g > 0 ? fy - top - K * 0.12 : fy + top + K * 0.3;
    ctx.globalAlpha = 0.85; ctx.fillStyle = inkOf(p.role);
    ctx.font = `600 ${Math.round(K * 0.22)}px "IBM Plex Mono", monospace`; ctx.textAlign = 'center';
    ctx.fillText((p.label || R.name).toUpperCase(), fx, ny - (p.carry ? K * 1.1 : 0));
    if (p.down > 0) {
      // stars, and a ring running out: get to them before it closes
      TR.drawStars(p.x, p.y - 0.75, t);
      ctx.globalAlpha = 0.9; ctx.strokeStyle = TH.rust; ctx.lineWidth = 3 * DPR;
      ctx.beginPath(); ctx.arc(fx, fy - K * 0.4, K * 0.75, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (p.down / 6.5)); ctx.stroke();
      TR.drawSay(p.x, p.y - 1.9, p.role === 'ember' ? 'ПОМОГИ!' : 'ПОДНИМИ…', 1, inkOf(p.role));
    }
    if (p.emo) { ctx.globalAlpha = Math.min(1, p.emo.t * 2); ctx.font = `${Math.round(K * 0.6)}px serif`; ctx.fillText(p.emo.e, fx, ny - K * 0.3); }
    if (p.say && p.down <= 0) TR.drawSay(p.x, (ny - K * 0.95) / K - OY / K, p.say.text, p.say.t, inkOf(p.role));
    if (L.won && (L.arriveT || 0) > 0 && p.role === 'ember') {
      const e = players.ember, q = players.tide, mx = (X(e.x) + X(q.x)) / 2, k = KISS - L.arriveT;
      ctx.globalAlpha = Math.min(1, L.arriveT); ctx.fillStyle = TH.ember;
      for (let i = 0; i < 5; i++) { const a = (k * 0.9 + i * 0.37) % 1.6; ctx.font = `${Math.round(K * (0.3 + 0.15 * (i % 3)))}px serif`; ctx.fillText('♥', mx + Math.sin(i * 2.1 + k * 2) * K * 0.6, ny - K * 0.2 - a * K * 1.2); }
      if (!e.kissWalk && !q.kissWalk) { ctx.font = `${Math.round(K * 0.6)}px serif`; ctx.fillText('💋', mx, ny + K * 0.35); }
    }
    ctx.globalAlpha = 1;
  }

  // ---- comic bursts, paper scraps, smoke, ink: every effect is cut from the same paper
  function starPath(r, n, seed, jag = 0.42) {
    const rnd = mulberry(seed | 0);
    const p = new Path2D();
    for (let i = 0; i < n * 2; i++) {
      const a = (i / (n * 2)) * Math.PI * 2, rr = i % 2 ? r * (1 - jag) * (0.85 + rnd() * 0.3) : r * (0.85 + rnd() * 0.35);
      i ? p.lineTo(Math.cos(a) * rr * 1.25, Math.sin(a) * rr * 0.8) : p.moveTo(Math.cos(a) * rr * 1.25, Math.sin(a) * rr * 0.8);
    }
    p.closePath();
    return p;
  }
  function drawFx(t, dt) {
    const step = Math.min(dt, 0.05);
    for (let i = L.fx.length - 1; i >= 0; i--) {
      const f = L.fx[i];
      f.t += step;
      if (f.t < 0) continue;
      if (f.kind === 'ring') {
        if (f.t > 0.8) { L.fx.splice(i, 1); continue; }
        ctx.strokeStyle = f.col; ctx.globalAlpha = 1 - f.t / 0.8; ctx.lineWidth = 1.5 * DPR;
        ctx.beginPath(); ctx.ellipse(X(f.x), Y(f.y), K * (0.3 + f.t * 1.4), K * (0.22 + f.t), 0, 0, 7); ctx.stroke();
      } else if (f.kind === 'scribble') {
        if (f.t > 1.3) { L.fx.splice(i, 1); continue; }
        const rnd = mulberry(f.seed | 0);
        pencil(1.3, 0.8 * (1 - f.t / 1.3)); ctx.beginPath();
        for (let k = 0; k < 26; k++) ctx.lineTo(X(f.x + (rnd() - 0.5) * 1.2 * Math.min(1, f.t * 4)), Y(f.y + (rnd() - 0.5) * 1.2 * Math.min(1, f.t * 4)));
        ctx.stroke();
      } else if (f.kind === 'dust') {
        if (f.t > 0.4) { L.fx.splice(i, 1); continue; }
        pencil(0.8, 0.5 * (1 - f.t / 0.4)); ctx.beginPath(); ctx.arc(X(f.x + f.vx * f.t), Y(f.y - f.t * 0.4), K * (0.05 + f.t * 0.3), 0, 7); ctx.stroke();
      } else if (f.kind === 'drop') {
        if (f.t > 0.7) { L.fx.splice(i, 1); continue; }
        f.y += f.vy * step; f.vy += GRAV * step;
        wash(TH.drop, 1 - f.t / 0.7); ctx.beginPath(); ctx.arc(X(f.x), Y(f.y), K * 0.06, 0, 7); ctx.fill();
      } else if (f.kind === 'burst') {
        const life = 0.9;
        if (f.t > life) { L.fx.splice(i, 1); continue; }
        const pop = f.t < 0.14 ? 0.3 + 0.95 * Math.sin((f.t / 0.14) * Math.PI / 2) * 1.12 : 1 + 0.04 * Math.sin(f.t * 30) * Math.max(0, 0.3 - f.t);
        const a = f.t > life - 0.25 ? (life - f.t) / 0.25 : 1;
        const s = K * 0.62 * f.size * pop;
        ctx.save(); ctx.translate(X(f.x), Y(f.y - f.t * 0.5)); ctx.rotate(f.rot); ctx.globalAlpha = a;
        ctx.font = `700 ${Math.round(s * 0.95)}px Caveat, 'IBM Plex Mono', cursive`;
        const tw = ctx.measureText(f.text).width;
        const sh = starPath(1, 9, f.seed, 0.32);
        ctx.save(); ctx.scale((tw * 0.62 + s * 0.55) / 1.25, s * 0.95);
        ctx.fillStyle = TH.night ? '#000' : '#3A2E22'; ctx.globalAlpha = 0.2 * a; ctx.translate(0.04, 0.07); ctx.fill(sh); ctx.translate(-0.04, -0.07);
        ctx.globalAlpha = a; ctx.fillStyle = TH.bubble; ctx.fill(sh);
        ctx.restore();
        ctx.save(); ctx.scale((tw * 0.62 + s * 0.55) / 1.25, s * 0.95); ctx.lineWidth = 1.6 * DPR / (s * 0.95); ctx.strokeStyle = TH.pencil; ctx.stroke(sh); ctx.restore();
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = TH.rust; ctx.globalAlpha = 0.35 * a; ctx.fillText(f.text, s * 0.05, s * 0.07);
        ctx.globalAlpha = a; ctx.fillStyle = f.col || TH.ink; ctx.fillText(f.text, 0, 0);
        ctx.textBaseline = 'alphabetic'; ctx.restore();
      } else if (f.kind === 'scrap') {
        if (f.t > f.life) { L.fx.splice(i, 1); continue; }
        f.vy += GRAV * 0.32 * step; f.vx *= Math.pow(0.4, step); f.vy = Math.min(f.vy, 3.2);
        f.x += (f.vx + Math.sin(f.t * 6 + f.rot) * 0.8) * step; f.y += f.vy * step; f.rot += f.vr * step;
        ctx.save(); ctx.translate(X(f.x), Y(f.y)); ctx.rotate(f.rot); ctx.scale(1, Math.abs(Math.cos(f.t * 5 + f.rot)) * 0.8 + 0.2);
        ctx.globalAlpha = Math.min(1, (f.life - f.t) * 3);
        ctx.fillStyle = f.col || TH.scrap; ctx.fillRect(-K * f.w / 2, -K * f.h / 2, K * f.w, K * f.h);
        ctx.strokeStyle = TH.pencil; ctx.lineWidth = 0.7 * DPR; ctx.globalAlpha *= 0.7; ctx.strokeRect(-K * f.w / 2, -K * f.h / 2, K * f.w, K * f.h);
        ctx.restore();
      } else if (f.kind === 'smoke') {
        const life = 1.1;
        if (f.t > life) { L.fx.splice(i, 1); continue; }
        const r = K * (f.r || 0.3) * (0.6 + f.t * 1.4), k = f.t / life;
        ctx.globalAlpha = 0.35 * (1 - k); ctx.fillStyle = f.acid ? '#9DBA3A' : TH.night ? '#7A7682' : '#8E887E';
        ctx.beginPath(); ctx.arc(X(f.x + Math.sin(f.t * 3) * 0.1), Y(f.y - f.t * 1.1), r, 0, 7); ctx.fill();
        pencil(0.8, 0.3 * (1 - k)); ctx.beginPath(); ctx.arc(X(f.x + Math.sin(f.t * 3) * 0.1), Y(f.y - f.t * 1.1), r, 0.4, 2.6); ctx.stroke();
      } else if (f.kind === 'splat') {
        const life = f.life || 4;
        if (f.t > life) { L.fx.splice(i, 1); continue; }
        const pts = SPLATS[(f.seed | 0) % SPLATS.length];
        ctx.globalAlpha = 0.55 * Math.min(1, (life - f.t) * 2);
        ctx.fillStyle = f.col || TH.pencil;
        ctx.fill(islandPath(pts, X(f.x), Y(f.y), K * 0.16 * Math.min(1, f.t * 12), K * 0.13 * Math.min(1, f.t * 12)));
      } else if (f.kind === 'flash') {
        const life = f.big ? 0.16 : 0.08;
        if (f.t > life) { L.fx.splice(i, 1); continue; }
        ctx.save(); ctx.translate(X(f.x), Y(f.y)); ctx.rotate(f.ang || 0);
        const s = K * (f.big ? 0.8 : 0.32) * (1 - f.t / life * 0.4);
        ctx.globalAlpha = 1; ctx.fillStyle = '#FFE08A'; ctx.save(); ctx.scale(s * 1.4, s); ctx.fill(starPath(1, 6, 7, 0.5)); ctx.restore();
        ctx.fillStyle = '#F0913A'; ctx.save(); ctx.scale(s * 0.7, s * 0.5); ctx.fill(starPath(1, 6, 9, 0.5)); ctx.restore();
        ctx.restore();
      } else if (f.kind === 'pop') {
        if (f.t > 0.45) { L.fx.splice(i, 1); continue; }
        const k = f.t / 0.45;
        for (let n = 0; n < 8; n++) { const a = n * Math.PI / 4; ctx.globalAlpha = 0.6 * (1 - k); ctx.fillStyle = TH.scrap; ctx.beginPath(); ctx.arc(X(f.x + Math.cos(a) * k * 0.9), Y(f.y + Math.sin(a) * k * 0.7), K * 0.16 * (1 - k * 0.5), 0, 7); ctx.fill(); pencil(0.8, 0.5 * (1 - k)); ctx.stroke(); }
      } else if (f.kind === 'splash') {
        if (f.t > 0.6) { L.fx.splice(i, 1); continue; }
        ctx.fillStyle = f.col; ctx.globalAlpha = 1 - f.t / 0.6;
        for (let n = 0; n < 7; n++) { const vx = (n - 3) * 1.6, vy = -7 + Math.abs(n - 3) * 1.2; ctx.beginPath(); ctx.arc(X(f.x + vx * f.t), Y(f.y + vy * f.t + 0.5 * GRAV * f.t * f.t), K * 0.07, 0, 7); ctx.fill(); }
      } else if (f.kind === 'boom') {
        const life = 0.75;
        if (f.t > life) { L.fx.splice(i, 1); continue; }
        const k = f.t / life, grow = Math.sin(Math.min(1, k * 2.2) * Math.PI / 2);
        ctx.save(); ctx.translate(X(f.x), Y(f.y));
        [['#F3ECDD', 1.15], ['#F0913A', 0.95], ['#E2B866', 0.7], ['#A5442E', 0.45]].forEach(([col, s], n) => {
          ctx.save(); ctx.rotate(n * 0.4 + k); const r = K * f.r * s * grow * (1 - k * 0.35); ctx.scale(r, r);
          ctx.globalAlpha = 1 - k * 0.8; ctx.fillStyle = col; ctx.fill(starPath(1, 11, 3 + n, 0.35)); ctx.lineWidth = 1.2 * DPR / r; ctx.strokeStyle = TH.pencil; ctx.stroke(starPath(1, 11, 3 + n, 0.35)); ctx.restore();
        });
        ctx.restore();
      } else if (f.kind === 'key') {
        if (f.t > 1.3) { L.fx.splice(i, 1); continue; }
        f.vy += GRAV * step; f.x += f.vx * step; f.y += f.vy * step;
        ctx.save(); ctx.translate(X(f.x), Y(f.y)); ctx.rotate(f.spin + f.t * 9); ctx.globalAlpha = Math.min(1, (1.3 - f.t) * 3);
        ctx.fillStyle = f.black ? '#1B1210' : '#F3ECDD'; ctx.fillRect(-K * 0.06, -K * 0.25, K * 0.12, K * 0.5); pencil(0.8, 0.8); ctx.strokeRect(-K * 0.06, -K * 0.25, K * 0.12, K * 0.5);
        ctx.restore();
      } else if (f.kind === 'heartpop') {
        if (f.t > 0.9) { L.fx.splice(i, 1); continue; }
        ctx.save(); ctx.translate(X(f.x + Math.sin(f.t * 8) * 0.15), Y(f.y - f.t * 1.6)); ctx.globalAlpha = 1 - f.t / 0.9;
        ctx.fillStyle = '#B8322A'; ctx.fill(TR.heartPath(K * 0.16)); ctx.restore();
      } else if (f.kind === 'spark') {
        if (f.t > 0.35) { L.fx.splice(i, 1); continue; }
        const k = f.t / 0.35;
        ctx.strokeStyle = f.col || TH.pencil; ctx.globalAlpha = 1 - k; ctx.lineWidth = 1.6 * DPR;
        const x = f.x + f.vx * f.t, y = f.y + f.vy * f.t;
        ctx.beginPath(); ctx.moveTo(X(x), Y(y)); ctx.lineTo(X(x - f.vx * 0.05), Y(y - f.vy * 0.05)); ctx.stroke();
      } else if (f.kind === 'slipperFall') {
        if (f.t > 1.2) { L.fx.splice(i, 1); continue; }
        f.vy += GRAV * 0.8 * step; f.x += f.vx * step; f.y += f.vy * step;
        ctx.save(); ctx.translate(X(f.x), Y(f.y)); ctx.rotate(f.spin + f.t * 10); ctx.globalAlpha = Math.min(1, (1.2 - f.t) * 3);
        ctx.fillStyle = '#7D3A31'; ctx.beginPath(); ctx.ellipse(0, 0, K * 0.2, K * 0.09, 0, 0, 7); ctx.fill(); pencil(1, 0.7); ctx.stroke(); ctx.restore();
      } else L.fx.splice(i, 1);
    }
    ctx.globalAlpha = 1;
  }
  function shade(hex, t) {
    const n = parseInt(hex.slice(1), 16);
    let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    const m = t < 0 ? 0 : 255, k = Math.abs(t);
    return `rgb(${Math.round(r + (m - r) * k)},${Math.round(g + (m - g) * k)},${Math.round(b + (m - b) * k)})`;
  }
  void shade;

  // ---- the title screen is a little scene: the two of them, and a dog that will not leave them alone
  const menuDog = { id: 1, kind: 'dog', x: 21, y: 9, vx: 3, vy: 0, w: 0.8, h: 0.56, face: 1, onGround: true, state: 'chase', st: 0, run: 0, spin: 0, say: null, burnt: 0, slipper: 1 };
  let menuBark = 3;
  function drawMenuScene(t, dt) {
    const narrow = W < 900 * DPR;
    K = Math.min(H / (narrow ? 9 : 6.4), W / (narrow ? 8 : 15));
    const gx = narrow ? 5.5 : 15.2, gy = 8.6;
    OX = narrow ? W / 2 - gx * K : W * 0.7 - gx * K; OY = (narrow ? H * 0.3 : H * 0.7) - gy * K;
    ctx.globalAlpha = 1;
    // ground line, a little hatching, the moon or the window
    pencil(1.4, 0.65); ctx.beginPath(); ctx.moveTo(X(gx - 12), Y(gy)); ctx.quadraticCurveTo(X(gx), Y(gy + 0.05), X(gx + 12), Y(gy)); ctx.stroke();
    pencil(0.7, 0.18); for (let i = 0; i < 26; i++) { const x = gx - 8.5 + i * 0.68; ctx.beginPath(); ctx.moveTo(X(x), Y(gy + 0.15)); ctx.lineTo(X(x + 0.3), Y(gy + 0.6)); ctx.stroke(); }
    if (TH.night) { ctx.fillStyle = 'rgba(236,226,200,.85)'; ctx.beginPath(); ctx.arc(X(gx - 3.2), Y(gy - 5.2), K * 0.45, 0, 7); ctx.fill(); ctx.fillStyle = TH.paper; ctx.beginPath(); ctx.arc(X(gx - 3.0), Y(gy - 5.32), K * 0.4, 0, 7); ctx.fill(); }
    else { pencil(0.9, 0.35); ctx.strokeRect(X(gx - 4), Y(gy - 6), K * 1.8, K * 2.4); ctx.beginPath(); ctx.moveTo(X(gx - 3.1), Y(gy - 6)); ctx.lineTo(X(gx - 3.1), Y(gy - 3.6)); ctx.stroke(); wash(TH.window, 1); ctx.fillRect(X(gx - 4), Y(gy - 6), K * 1.8, K * 2.4); }
    // the two of them, holding hands
    const breathe = Math.sin(t * 1.6) * 0.012;
    const ex = gx - 0.45, tx = gx + 0.45;
    ctx.save();
    if (TH.night) { ctx.shadowColor = 'rgba(255,240,215,0.7)'; ctx.shadowBlur = Math.max(3, K * 0.08); }
    for (let pass = TH.night ? 0 : 1; pass < 2; pass++) {
      Rig.draw(ctx, 2, Math.floor(t / 4) % 3 === 2 ? 'wave' : 'idle', 'F', X(tx), Y(gy), K * 1.0 * (1 + breathe), 1, 1, 1);
      Rig.draw(ctx, 1, 'idle', 'F', X(ex), Y(gy), K * 1.0 * (1 - breathe), 1, 1, 1);
    }
    ctx.restore();
    ctx.strokeStyle = TH.ember; ctx.lineWidth = 2.4 * DPR; ctx.globalAlpha = 0.85; ctx.beginPath(); ctx.moveTo(X(ex + 0.2), Y(gy - 0.42)); ctx.quadraticCurveTo(X(gx), Y(gy - 0.2), X(tx - 0.22), Y(gy - 0.42)); ctx.stroke();
    ctx.fillStyle = TH.ember; ctx.font = `${Math.round(K * 0.3)}px serif`; ctx.textAlign = 'center'; ctx.fillText('♥', X(gx), Y(gy - 0.22 + Math.sin(t * 3) * 0.04));
    ctx.globalAlpha = 0.85; ctx.font = `600 ${Math.round(K * 0.2)}px "IBM Plex Mono", monospace`;
    ctx.fillStyle = TH.ember; ctx.fillText('ASYA', X(ex), Y(gy - 1.25)); ctx.fillStyle = TH.tide; ctx.fillText('ALEN', X(tx), Y(gy - 1.35));
    ctx.globalAlpha = 1;
    // the dog runs circles around them and barks
    const d = menuDog;
    d.x += d.vx * dt; d.run += Math.abs(d.vx) * dt * 3;
    if (d.x > gx + 4.2) { d.vx = -Math.abs(d.vx); } if (d.x < gx - 4.2) { d.vx = Math.abs(d.vx); }
    d.face = Math.sign(d.vx); d.y = gy;
    menuBark -= dt;
    if (menuBark < 0) { d.say = { text: pick(['ГАВ!', 'ГАВ-ГАВ!', 'РРР!']), t: 1.2 }; menuBark = 2.5 + Math.random() * 3; }
    if (d.say) { d.say.t -= dt; if (d.say.t <= 0) d.say = null; }
    const LL = L; L = LL || { fx: [], t };
    try { TR.drawMobDirect && TR.drawMobDirect(d, t); } catch (_) {}
    L = LL;
    // paper falling, slowly
    if (!menuScraps.length) for (let i = 0; i < 18; i++) menuScraps.push({ x: Math.random() * 40 - 4, y: Math.random() * 14 - 4, r: Math.random() * 6, v: 0.3 + Math.random() * 0.5, col: pick(CONFETTI) });
    for (const s of menuScraps) {
      s.y += s.v * dt; s.r += dt; if (s.y > 12) { s.y = -4; s.x = Math.random() * 40 - 4; }
      ctx.save(); ctx.translate(OX + (s.x - 4) * K * 0.5 + Math.sin(s.r) * K * 0.3, Y(s.y)); ctx.rotate(s.r); ctx.scale(1, Math.abs(Math.cos(s.r * 1.3)));
      ctx.globalAlpha = 0.55; ctx.fillStyle = s.col; ctx.fillRect(-K * 0.07, -K * 0.05, K * 0.14, K * 0.1); ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
  const menuScraps = [];

  // ---------------------------------------------------------------- UI
  const BOOKS = [
    { title: 'Book I', name: 'Doors', from: 0, to: 14, blurb: 'Plates and doors, amber and blue. Learning to need each other.' },
    { title: 'Book II', name: 'Second Book', from: 15, to: 28, blurb: 'Piggybacks, mirrors, saws and the shadow coming up behind you.' },
    { title: 'Book III', name: 'Trouble', from: 29, to: 99, blurb: 'Fists, dogs, grannies with slippers, acid rain, lava and a helicopter. She is quick, he is strong.', isNew: true },
  ];
  const bookOf = (i) => BOOKS.find((b) => i >= b.from && i <= b.to) || BOOKS[0];
  let bookSel = 2;
  function showOnly(id) {
    for (const s of ['menu', 'chapters', 'lobby', 'hud', 'result']) $(s).classList.toggle('hidden', s !== id);
    $('pause').classList.add('hidden');
    document.body.dataset.screen = id;
  }
  // tiny pencil maps of the rooms for the level cards
  const thumbs = new Map();
  function thumbOf(i) {
    if (thumbs.has(i)) return thumbs.get(i);
    const cv = document.createElement('canvas');
    const s = 6, w = COLS * s, h = ROWS * s;
    cv.width = w; cv.height = h;
    const g = cv.getContext('2d');
    if (!g || !g.fillRect) return cv;
    g.fillStyle = TH.bgTop; g.fillRect(0, 0, w, h);
    const map = LEVELS[i].map;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const ch = map[r][c];
      if (ch === '#') { g.fillStyle = TH.wall; g.fillRect(c * s, r * s, s, s); }
      else if ('LWGM'.includes(ch)) { g.fillStyle = TH.liq[ch][0]; g.fillRect(c * s, r * s + 2, s, s - 2); }
      else if (ch === 'E' || ch === 'T') { g.fillStyle = ch === 'E' ? TH.ember : TH.tide; g.fillRect(c * s + 1, r * s - s, s - 2, s * 2); }
      else if ('et'.includes(ch)) { g.fillStyle = ch === 'e' ? TH.emberGem : TH.tideGem; g.fillRect(c * s + 2, r * s + 2, 2, 2); }
      else if ('dDog'.includes(ch)) { g.fillStyle = TH.rust; g.beginPath(); g.arc(c * s + 3, r * s + 3, 2.4, 0, 7); g.fill(); }
      else if (ch === '=') { g.fillStyle = TH.pencil; g.fillRect(c * s, r * s + 1, s, 1); }
      else if (ch === 'C') { g.fillStyle = TH.crate; g.fillRect(c * s, r * s, s, s); }
    }
    for (const o of LEVELS[i].objs) {
      if (o.type === 'gate' || o.type === 'mover') { g.fillStyle = TH.gate; g.fillRect(o.x * s, o.y * s, o.w * s, Math.max(2, o.h * s)); }
      if (o.type === 'flood') { g.fillStyle = TH.liq[o.kind || 'M'][0]; g.globalAlpha = 0.45; g.fillRect(o.x0 * s, o.y1 * s, (o.x1 - o.x0 + 1) * s, (17 - o.y1) * s); g.globalAlpha = 1; }
      if (o.type === 'heli') { g.fillStyle = TH.rust; g.fillRect(o.path[0][0] * s - 8, o.path[0][1] * s - 3, 16, 6); }
      if (['dog', 'pup', 'bigdog', 'granny', 'goon'].includes(o.type)) { g.fillStyle = TH.rust; g.beginPath(); g.arc(o.x * s, o.y * s - 3, 2.4, 0, 7); g.fill(); }
    }
    g.strokeStyle = TH.pencil; g.globalAlpha = 0.4; g.lineWidth = 1; g.strokeRect(0.5, 0.5, w - 1, h - 1);
    thumbs.set(i, cv);
    return cv;
  }
  function levelCard(i, onPick, selected, compact) {
    const lv = LEVELS[i];
    const b = document.createElement('button');
    const st = progress.stars[i] || 0;
    b.className = 'lv' + (i === selected ? ' sel' : '') + (compact ? ' compact' : '') + (lv.flags.action ? ' act' : '');
    b.innerHTML = `${compact ? '' : '<span class="th"></span>'}<span class="n"></span><span class="nm"></span><span class="st"></span>`;
    b.querySelector('.n').textContent = String(i + 1).padStart(2, '0') + (lv.flags.action ? ' · TROUBLE' : '');
    b.querySelector('.nm').textContent = lv.name;
    b.querySelector('.st').textContent = st ? '★'.repeat(st) + '☆'.repeat(3 - st) + (progress.best[i] ? `  ${fmt(progress.best[i])}` : '') : '';
    if (!compact) { const th = thumbOf(i); if (th && th.nodeType) b.querySelector('.th').appendChild(th.cloneNode ? cloneCanvas(th) : th); }
    b.onclick = () => { Sfx.play('click'); onPick(i); };
    return b;
  }
  function cloneCanvas(c) { const n = document.createElement('canvas'); n.width = c.width; n.height = c.height; const g = n.getContext('2d'); if (g && g.drawImage) g.drawImage(c, 0, 0); return n; }
  function bookTabs(box, onTab) {
    box.innerHTML = '';
    BOOKS.forEach((bk, k) => {
      const t = document.createElement('button');
      t.className = 'tab' + (k === bookSel ? ' on' : '') + (bk.isNew ? ' new' : '');
      t.innerHTML = '<span class="kicker"></span><span class="tn"></span>';
      t.querySelector('.kicker').textContent = bk.title;
      t.querySelector('.tn').textContent = bk.name;
      t.onclick = () => { bookSel = k; Sfx.play('page'); onTab(); };
      box.appendChild(t);
    });
  }
  function levelGrid(box, onPick, selected, compact) {
    box.innerHTML = '';
    const bk = BOOKS[bookSel];
    for (let i = bk.from; i <= Math.min(bk.to, LEVELS.length - 1); i++) box.appendChild(levelCard(i, onPick, selected, compact));
  }
  const pickLocal = (i) => { net = 'local'; isHost = true; myRole = 'ember'; startLevel(i); };
  function renderChapters() {
    bookTabs($('bookTabs'), renderChapters);
    const bk = BOOKS[bookSel];
    $('bookIntro').innerHTML = '<span class="kicker"></span><h2></h2><p></p>';
    $('bookIntro').querySelector('.kicker').textContent = `${bk.title} · levels ${bk.from + 1}–${Math.min(bk.to, LEVELS.length - 1) + 1}`;
    $('bookIntro').querySelector('h2').textContent = bk.name;
    $('bookIntro').querySelector('p').textContent = bk.blurb;
    levelGrid($('levelCards'), pickLocal, -1, false);
  }
  function openChapters() { screen = 'chapters'; showOnly('chapters'); renderChapters(); Sfx.play('page'); }
  // where "Continue" takes you: the first level without stars (the new book first, if you have not been there)
  function continueTarget() {
    for (let i = BOOKS[2].from; i < LEVELS.length; i++) if (!progress.stars[i]) return i;
    for (let i = 0; i < LEVELS.length; i++) if (!progress.stars[i]) return i;
    return LEVELS.length - 1;
  }
  function refreshMenu() {
    const i = continueTarget();
    $('continueSub').textContent = `Level ${i + 1} · ${LEVELS[i].name}`;
    let done = 0; for (let k = 0; k < LEVELS.length; k++) if (progress.stars[k]) done++;
    $('menuProgress').textContent = `${done} of ${LEVELS.length} rooms done · ${Object.values(progress.stars).reduce((a, b) => a + b, 0)} stars`;
  }
  $('nameInput').value = myName;
  $('nameInput').addEventListener('input', () => { myName = $('nameInput').value.trim(); store.set('duo.name', myName); });
  $('continueBtn').onclick = () => { Sfx.play('click'); pickLocal(continueTarget()); };
  $('localBtn').onclick = () => { Sfx.play('click'); openChapters(); };
  $('chaptersBtn').onclick = () => openChapters();
  $('chBack').onclick = () => { Sfx.play('click'); goMenu(); };
  $('hostBtn').onclick = () => {
    if (typeof Peer === 'undefined' && typeof mqtt === 'undefined') return hint('Network library did not load. Reload the page.');
    net = 'online'; isHost = true; myRole = 'ember';
    $('hostBtn').disabled = true; $('hostBtn').textContent = 'Opening a room…';
    Net.host((code) => { $('hostBtn').disabled = false; $('hostBtn').textContent = 'Play online'; enterLobby(code); });
  };
  const joinRoom = (code) => {
    if (!code) return;
    if (typeof Peer === 'undefined' && typeof mqtt === 'undefined') return hint('Network library did not load. Reload the page.');
    net = 'online'; isHost = false; myRole = 'tide';
    enterLobby(code);
    Net.join(code);
  };
  $('joinBtn').onclick = () => joinRoom($('codeInput').value.trim().toUpperCase());
  const invite = (new URLSearchParams(location.search).get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (invite) { $('inviteBlock').classList.remove('hidden'); $('inviteCode').textContent = invite; $('acceptBtn').onclick = () => joinRoom(invite); }

  // ---- settings: only ever about this screen
  let settingsFrom = null;
  function openSettings() {
    settingsFrom = screen;
    if (screen === 'play' && !paused) togglePause();
    $('settings').classList.remove('hidden');
    syncSettings();
    renderControls();
    Sfx.play('page');
  }
  function closeSettings() { $('settings').classList.add('hidden'); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); updateKeysHintSafe(); }
  function updateKeysHintSafe() { if (L && players.ember) updateKeysHint(); }
  function syncSettings() {
    document.querySelectorAll('#settings .seg').forEach((seg) => {
      const k = seg.dataset.k, v = String(Settings.get(k));
      seg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === v));
    });
    $('volRange').value = Settings.get('volume');
  }
  document.querySelectorAll('#settings .seg').forEach((seg) => seg.querySelectorAll('button').forEach((b) => {
    b.onclick = () => {
      const k = seg.dataset.k, raw = b.dataset.v;
      Settings.set(k, raw === 'true' ? true : raw === 'false' ? false : isNaN(+raw) ? raw : +raw);
      syncSettings(); Sfx.play('click');
      if (k === 'shake' && +raw > 0 && L) shake(0.6);
    };
  }));
  $('volRange').addEventListener('input', () => { Settings.set('volume', +$('volRange').value); });
  $('volRange').addEventListener('change', () => Sfx.play('punch'));
  $('setClose').onclick = closeSettings;
  document.querySelectorAll('[data-open="settings"]').forEach((b) => (b.onclick = openSettings));
  function renderControls() {
    const row = (label, a, b) => `<tr><td>${label}</td><td>${a}</td><td>${b}</td></tr>`;
    const k = (...ks) => ks.map((x) => `<kbd>${x}</kbd>`).join('');
    $('controlsRef').innerHTML = `<table><thead><tr><th></th><th class="ember-ink">Asya · keyboard left</th><th class="tide-ink">Alen · keyboard right</th></tr></thead><tbody>` +
      row('Move', k('A', 'D'), k('←', '→')) + row('Jump', k('W'), k('↑')) + row('Punch / throw', k('Space'), k('/') + ' or ' + k('Shift')) +
      row('Act: grab, lever, help up', k('S'), k('↓')) + row('Hold hands', k('Q'), k('Enter')) + row('Sneak', 'hold ' + k('S') + ' + move', 'hold ' + k('↓') + ' + move') +
      `</tbody></table><p class="dim">Online, you use either set (punch: ${k('F')}). Gamepads work too: A jump, X punch, B act, Y hand. ${k('R')} restarts, ${k('Esc')} pauses.</p>`;
  }

  // ---- online lobby
  function enterLobby(code) {
    roomCode = code || roomCode;
    screen = 'lobby'; myReady = false;
    showOnly('lobby');
    $('roomCode').textContent = roomCode;
    $('shareLink').value = location.origin + location.pathname + '?room=' + roomCode;
    $('shareRow').classList.toggle('hidden', !isHost);
    if (net === 'online' && Net.connected()) { Net.send({ t: 'where', v: 'lobby' }); Net.send({ t: 'ready', v: false }); }
    bookSel = bookOf(levelIdx) === BOOKS[2] ? 2 : BOOKS.indexOf(bookOf(levelIdx));
    renderLobby();
  }
  function renderLobby() {
    if (screen !== 'lobby') return;
    const trait = { ember: ['Asya', 'quick: runs and punches fast, light on her feet'], tide: ['Alen', 'strong: hits hard, lifts crates, grannies and Asya'] };
    const slot = (role) => {
      const mine = role === myRole;
      const ready = mine ? myReady : other.ready;
      return `<div class="slot ${role}${ready ? ' ready' : ''}"><span class="kicker">${trait[role][0]} · player ${role === 'ember' ? 1 : 2}</span><span class="who"></span><span class="trait">${trait[role][1]}</span><span class="state">${ready ? 'ready' : mine || other.present ? 'choosing' : ''}</span></div>`;
    };
    $('slots').innerHTML = slot('ember') + slot('tide');
    const whos = $('slots').querySelectorAll('.who');
    whos[0].textContent = myRole === 'ember' ? (myName || 'You') + ' (you)' : other.present ? other.name : 'waiting…';
    whos[1].textContent = myRole === 'tide' ? (myName || 'You') + ' (you)' : other.present ? other.name : 'waiting…';
    bookTabs($('lobbyTabs'), renderLobby);
    levelGrid($('lobbyLevels'), (i) => { levelIdx = i; Net.send({ t: 'lvl', i }); resetReady(); renderLobby(); }, levelIdx, true);
    $('readyBtn').disabled = !other.present;
    $('readyBtn').textContent = myReady ? 'Waiting for your partner…' : 'Ready';
    $('lobbyStatus').textContent = !other.present ? (isHost ? 'Send the link to your partner.' : 'Connecting…')
      : myReady && other.ready ? 'Here we go.' : other.ready ? `${other.name} is ready.` : `Level ${levelIdx + 1}: ${LEVELS[levelIdx].name}. Both press Ready.`;
  }
  function resetReady() { if (myReady) Net.send({ t: 'ready', v: false }); myReady = false; other.ready = false; renderLobby(); }
  $('swapRoles').onclick = () => { myRole = myRole === 'ember' ? 'tide' : 'ember'; Net.send({ t: 'role', v: myRole }); resetReady(); };
  $('readyBtn').onclick = () => { myReady = !myReady; Net.send({ t: 'ready', v: myReady }); renderLobby(); checkGo(); };
  $('copyBtn').onclick = async () => { try { await navigator.clipboard.writeText($('shareLink').value); } catch (_) { $('shareLink').select(); document.execCommand('copy'); } hint('Link copied'); };
  $('leaveBtn').onclick = () => { Net.destroy(); goMenu(); };
  function checkGo() {
    if (isHost && myReady && other.ready && other.where === 'lobby') { Net.send({ t: 'go', i: levelIdx, from: myRole }); startLevel(levelIdx); }
  }
  function goMenu() {
    screen = 'menu'; net = 'local'; L = null; other.present = false;
    Sfx.stopLoops();
    refreshMenu();
    showOnly('menu');
  }

  $('nextBtn').onclick = () => {
    const n = levelIdx + 1;
    if (net === 'online') Net.send({ t: 'go', i: n, from: myRole });
    startLevel(n);
  };
  $('replayBtn').onclick = () => { if (net === 'online') Net.send({ t: 'go', i: levelIdx, from: myRole }); startLevel(levelIdx); };
  $('levelsBtn').onclick = () => { if (net === 'online') enterLobby(); else { bookSel = BOOKS.indexOf(bookOf(levelIdx)); openChapters(); } };
  $('resumeBtn').onclick = togglePause;
  $('restartBtn').onclick = () => { togglePause(); restartLevel(true); };
  $('quitBtn').onclick = () => { paused = false; if (net === 'online') enterLobby(); else { bookSel = BOOKS.indexOf(bookOf(levelIdx)); openChapters(); } };
  document.querySelectorAll('[data-emo]').forEach((b) => b.addEventListener('click', () => emote(myRole, b.dataset.emo, true)));

  // ---------------------------------------------------------------- network
  Net.on('connected', () => {
    Net.send({ t: 'hello', name: myName || ROLE[myRole].name, role: myRole });
    if (isHost) Net.send({ t: 'lvl', i: levelIdx });
    Net.send({ t: 'where', v: screen === 'lobby' ? 'lobby' : 'play' });
    hint('Connected');
  });
  Net.on('message', (m) => {
    const now = performance.now();
    if (L && TR.message(m)) return;
    switch (m.t) {
      case 'hello':
        other.name = String(m.name || 'Partner').slice(0, 16); other.present = true;
        for (const r of ['ember', 'tide']) if (players[r] && r !== myRole) players[r].label = other.name;
        if (m.role === myRole) { myRole = isHost ? myRole : (m.role === 'ember' ? 'tide' : 'ember'); }
        renderLobby(); break;
      case 'role': myRole = m.v === 'ember' ? 'tide' : 'ember'; resetReady(); break;
      case 'lvl': levelIdx = m.i; myReady = false; other.ready = false; bookSel = BOOKS.indexOf(bookOf(m.i)); renderLobby(); break;
      case 'ready': other.ready = !!m.v; renderLobby(); checkGo(); break;
      case 'where': other.where = m.v; if (m.v !== 'lobby') other.ready = false; renderLobby(); checkGo(); break;
      case 'go': myRole = m.from === 'ember' ? 'tide' : 'ember'; other.where = 'play'; startLevel(m.i); break;
      case 'p': {
        const q = players[myRole === 'ember' ? 'tide' : 'ember'];
        if (!q) break;
        q.snaps.push(Object.assign({ t: now }, m)); if (q.snaps.length > 30) q.snaps.shift();
        break;
      }
      case 'crates': if (L && !isHost) m.c.forEach(([x, y, h], i) => { const cr = L.crates[i]; if (!cr) return; const held = h === 1 ? 'ember' : h === 2 ? 'tide' : null; if (!(cr.held === myRole && held !== myRole && cr.liftAt && now - cr.liftAt < 400)) cr.held = held; cr.x = x; cr.y = y; }); break;
      case 'liftc': if (L && isHost) { const cr = L.crates[m.i]; if (cr && !cr.held) cr.held = m.role; } break;
      case 'throwc': if (L && isHost) { const cr = L.crates[m.i]; if (cr) Object.assign(cr, { held: null, x: m.x, y: m.y, vx: m.vx, vy: m.vy, fly: true }); } break;
      case 'gem': if (L) takeGem(m.i, false); break;
      case 'lever': if (L) { const lv = L.levers.find((l) => l.c === m.c && l.r === m.r); if (lv) setLever(lv, m.on, false); } break;
      case 'melt': if (L) meltIce(m.c, m.r, false); break;
      case 'freeze': if (L) freeze(m.cells, false); break;
      case 'swap': if (L) { const me = players[myRole]; me.x = m.x; me.y = m.y; me.g = m.g; for (const s of L.stones) ring(s.c + 0.5, s.r + 0.5, '#7A5A8A'); } break;
      case 'die': if (L && L.dead <= 0) { const q = players[m.role]; if (q) { q.alive = false; } L.dead = 1.3; L.deaths++; if (q) scribble(center(q).x, center(q).y); hint(deathText(m.role, m.cause)); taunt(m.role); Sfx.play('ko'); } break;
      case 'restart': if (L) restartLevel(false); break;
      case 'win': if (L && !L.won) { L.won = true; L.arriveT = KISS; Sfx.stopLoops(); Sfx.play('win'); setTimeout(() => showResult(m.res), KISS * 1000 + 300); } break;
      case 'emo': emote(myRole === 'ember' ? 'tide' : 'ember', m.e, false); break;
      case 'five': if (L) highFive(false); break;
      case 'hand': if (L) { L.hand = m.v; if (m.v) ring(players.ember.x, center(players.ember).y, TH.ember); hint(m.v ? 'Holding hands' : 'Hands let go'); } break;
      case 'handbreak': if (L) breakHand(false, m.r); break;
      // the two of you, directly
      case 'lift': if (L) { const me = players[myRole]; if (me.alive && me.down <= 0 && !me.carry) { me.carriedBy = myRole === 'ember' ? 'tide' : 'ember'; me.hang = null; } else Net.send({ t: 'unlift' }); } break;
      case 'toss': if (L) applyToss(players[myRole], m.vx, m.vy); break;
      case 'unlift': if (L) { const me = players[myRole]; if (me.carry && me.carry.kind === 'partner') me.carry = null; } break;
      case 'revive': if (L) { const me = players[myRole]; if (me.down > 0) revive(me, false); } break;
      case 'poke': if (L) poke(players[myRole], m.dir, false); break;
      case 'full': hint('That room already has two players'); goMenu(); break;
    }
  });
  Net.on('status', (m) => { if (m === 'relay') hint('Direct link is blocked by the network — using a relay'); });
  Net.on('closed', () => { if (screen !== 'menu') { hint('Your partner disconnected'); goMenu(); } });
  Net.on('error', (e) => { hint(e && e.type === 'peer-unavailable' ? 'Room not found. Ask for a new link.' : 'Connection problem: ' + ((e && e.type) || e)); if (screen === 'lobby' && !Net.connected()) goMenu(); });

  resize();
  refreshMenu();
  showOnly('menu');
  Rig.load().then(() => { if (L) L.dirty = true; });
  requestAnimationFrame(tick);
  window.__duo = { players, get L() { return L; }, set god(v) { god = !!v; }, netTest: (host, role, name) => { net = 'online'; isHost = host; myRole = role; myName = name || ''; other.present = true; }, startLevel, keys, win: () => win(true), TR, hurt: (p, d, x, o) => hurt(p, d, x, o), restart: () => restartLevel(false), get screen() { return screen; }, openSettings, openChapters, goMenu };
})();
