// Book III, "Trouble": everything in the room that is not a wall and not one of you two.
// Angry dogs, grannies with slippers, goons with guns, a helicopter, acid rain, lava floods,
// falling pianos, cannons, wrecking balls, banana peels, umbrellas, hearts and pies.
//
// Who decides what: the host simulates every creature and sends snapshots (20 Hz); the guest only
// draws them (interpolated) and sends its punches, grabs and throws to the host. Everything that runs
// on the level clock (rain, helicopter path, pianos, cannons, wrecking balls, timed floods) is computed
// on both screens from the same formula. Damage to a player is always decided by that player's own screen.
const Trouble = (core) => {
  const { COLS, ROWS, PH, GRAV, LIQ } = core;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const approach = (v, t, d) => (v < t ? Math.min(t, v + d) : Math.max(t, v - d));
  const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  let rnd = Math.random;
  const pick = (a) => a[Math.floor(rnd() * a.length) % a.length];
  const ROLES = ['ember', 'tide'];

  // ------------------------------------------------------------------ creatures
  const KIND = {
    dog: { w: 0.8, h: 0.56, walk: 2.2, chase: 6.1, jump: 12.5, aggro: 9, heavy: false, escape: 2.6, col: '#8B5E3C', bark: 'woof', mass: 1 },
    pup: { w: 0.56, h: 0.42, walk: 2.8, chase: 7.3, jump: 11.5, aggro: 8, heavy: false, escape: 3.4, col: '#C9A27A', bark: 'yap', mass: 0.6 },
    bigdog: { w: 1.3, h: 0.92, walk: 1.6, chase: 4.6, jump: 10, aggro: 11, heavy: true, escape: 1.8, col: '#8E8478', bark: 'woof', mass: 2.2 },
    granny: { w: 0.62, h: 0.98, walk: 1.2, chase: 2.3, jump: 0, aggro: 11, heavy: false, escape: 2.4, col: '#8A3B3B', bark: 'granny', mass: 1.4 },
    goon: { w: 0.62, h: 0.98, walk: 1.0, chase: 0, jump: 0, aggro: 17, heavy: false, escape: 2.2, col: '#2E2C30', bark: null, mass: 1.2 },
  };
  const KCODE = Object.keys(KIND);
  const SAY = {
    dog: ['ГАВ!', 'ГАВ-ГАВ!', 'РРРР!', 'ГАВ!!'],
    pup: ['ТЯВ!', 'ТЯВ-ТЯВ!', 'ТЯВ!!'],
    bigdog: ['ГАВ.', 'РРРРРР', 'ГАВ!!!'],
    granny: ['ХУЛИГАНЫ!', 'А НУ СТОЯТЬ!', 'ШАПКУ НАДЕНЬ!', 'ВОТ Я ВАМ!', 'БЕССОВЕСТНЫЕ!', 'ПОЕШЬ СНАЧАЛА!', 'Я ВСЁ РАССКАЖУ!', 'В МОЁ ВРЕМЯ…'],
    goon: ['ВОТ ОНИ!', 'СТОЯТЬ!', 'ЦЕЛЬСЯ!', 'ЭЙ, ВЫ!'],
    thrown: { dog: 'ЙИИИ!', pup: 'ЙИП!', bigdog: 'ГАВ?!', granny: 'ПОЛОЖИ МЕНЯ!', goon: 'ААААА!' },
    burnt: { dog: 'АУУУ!', pup: 'ЙИЙ!', bigdog: 'АУУУУ!', granny: 'ГОРЯЧО!', goon: 'ОЙ-ОЙ!' },
    up: { granny: 'НУ ВСЁ!', goon: 'ЭЭЭ…', dog: 'РРР…', pup: 'тяв?', bigdog: 'РРРР' },
  };

  let S = null;   // this level's trouble state
  const R = () => core.L;

  function load(lv) {
    // creatures' dice are seeded by the room's name, so adding a room before it changes nothing
    let seed = 7919;
    for (const ch of lv.def.name) seed = (seed * 31 + ch.charCodeAt(0)) & 0x7fffffff;
    rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    S = { mobs: [], shots: [], items: [], floods: [], drops: [], cannons: [], balls: [], heli: null, rain: lv.def.flags.rain || null,
      nextId: 1, nextShot: 1, nextItem: 500, snaps: [], strike: 0, stats: { punches: 0, thrown: 0, grannies: 0, dogs: 0, parries: 0, pies: 0, bosshits: 0 },
      sayT: 0, bossDown: false, action: !!lv.def.flags.action };
    const T = lv.tiles;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const ch = T[r][c];
      const mk = { d: 'dog', o: 'pup', D: 'bigdog', g: 'granny', n: 'goon' }[ch];
      if (mk) { addMob(mk, c + 0.5, r + 1); T[r][c] = ' '; }
      else if (ch === 'h') { addItem('heart', c + 0.5, r + 0.6, true); T[r][c] = ' '; }
      else if (ch === 'u') { addItem('umb', c + 0.5, r + 1, true); T[r][c] = ' '; }
      else if (ch === 'b') { addItem('peel', c + 0.5, r + 1, true); T[r][c] = ' '; }
    }
    for (const o of lv.def.objs) {
      if (KIND[o.type]) { const m = addMob(o.type, o.x, o.y); Object.assign(m, o.opts || {}); if (o.sleep) m.state = 'sleep'; if (o.range) m.range = o.range; }
      else if (o.type === 'flood') S.floods.push(Object.assign({ y0: 17, kind: 'M', rise: 1.2, drain: 1.0, hold: 4, level: o.y0 == null ? 17 : o.y0, phase: 'idle', pt: 0, was: false, bottom: 17 }, o, { level: o.y0 == null ? 17 : o.y0 }));
      else if (o.type === 'drop') S.drops.push(Object.assign({ kind: 'piano', every: 6, phase: 0, warn: 1.3, stay: 7, n: -1, fall: null, landed: [], was: false }, o));
      else if (o.type === 'cannon') S.cannons.push(Object.assign({ ang: -45, power: 19, load: null, t: 0, cd: 0 }, o));
      else if (o.type === 'ball') S.balls.push(Object.assign({ len: 4, amp: 60, period: 3, phase: 0, r: 0.75 }, o));
      else if (o.type === 'heli') S.heli = Object.assign({ x: o.path[0][0], y: o.path[0][1], face: 1, hp: o.hp || 0, maxHp: o.hp || 0, state: 'fly', st: 0, aim: null, aimT: 0, ax: 16, ay: 10, cd: 2.5, burst: 0, bt: 0, dropT: (o.drop && o.drop.first) || 5, inv: 0, smoke: 0 }, o);
    }
    return S;
  }
  function addMob(kind, x, y, id) {
    const K = KIND[kind];
    const m = { id: id || S.nextId++, kind, x, y, vx: 0, vy: 0, w: K.w, h: K.h, face: rnd() < 0.5 ? -1 : 1, onGround: false, state: 'walk', st: 0,
      hx: x, hy: y, range: 3, target: null, lose: 0, cd: 0, daze: 0, bounces: 0, bounceT: 0, sayT: 1 + rnd() * 3, say: null, by: null, spin: 0,
      run: 0, pies: 0, burnt: 0, wet: 0, slipper: 1, anger: 0, ix: x, iy: y };
    S.mobs.push(m);
    return m;
  }
  function addItem(kind, x, y, stat, id) {
    const it = { id: id || (stat ? S.items.length : S.nextItem++), kind, x, y, vx: 0, vy: 0, by: null, gone: false, t: rnd() * 6 };
    S.items.push(it);
    return it;
  }
  const mobBox = (m) => ({ x: m.x - m.w / 2, y: m.y - m.h, w: m.w, h: m.h });
  const mobById = (id) => S && S.mobs.find((m) => m.id === id);
  const authority = () => core.net !== 'online' || core.isHost;
  const local = (p) => p && p.local;

  // ------------------------------------------------------------------ world queries
  const solidTile = (ch) => ch === '#' || ch === 'I';
  function los(ax, ay, bx, by) {
    const d = Math.hypot(bx - ax, by - ay), n = Math.ceil(d / 0.25);
    for (let i = 1; i < n; i++) {
      const x = lerp(ax, bx, i / n), y = lerp(ay, by, i / n);
      if (solidTile(core.tileAt(Math.floor(x), Math.floor(y)))) return false;
      for (const g of R().gates) { const r = core.gateRect(g); if (x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h) return false; }
    }
    return true;
  }
  // which deadly liquid does this box touch? (tiles, then floods)
  function liquidIn(box) {
    for (let r = Math.floor(box.y); r <= Math.floor(box.y + box.h); r++) for (let c = Math.floor(box.x); c <= Math.floor(box.x + box.w); c++) {
      const ch = core.tileAt(c, r);
      if (!core.isLiquid(ch) || (ch === 'W' && core.frozen(c, r))) continue;
      const lr = r === 0 ? { x: c, y: r, w: 1, h: 1 - LIQ } : { x: c, y: r + LIQ, w: 1, h: 1 - LIQ };
      if (overlap(box, lr)) return ch;
    }
    for (const f of S.floods) if (box.y + box.h > f.level + 0.15 && box.x + box.w > f.x0 && box.x < f.x1 + 1) return f.kind;
    return null;
  }
  function groundAt(x, y) {
    const probe = { x: x - 0.05, y: y + 0.02, w: 0.1, h: 0.35 };
    const ch = core.tileAt(Math.floor(x), Math.floor(y + 0.1));
    if (core.isLiquid(ch)) return false;
    return core.solids(probe.x, probe.y, probe.x + probe.w, probe.y + probe.h).some((r) => overlap(probe, r));
  }
  function wallAt(x, y0, y1) {
    const probe = { x: x - 0.04, y: y0, w: 0.08, h: y1 - y0 };
    return core.solids(probe.x, probe.y, probe.x + probe.w, probe.y + probe.h).some((r) => overlap(probe, r) && !r.crate);
  }
  function floodAt(x, y) { for (const f of S.floods) if (x >= f.x0 && x <= f.x1 + 1 && y > f.level) return f; return null; }

  // ------------------------------------------------------------------ helpers for the host
  function targets(m) {
    const out = [];
    for (const role of ROLES) {
      const p = core.players[role];
      if (!p || !p.alive || p.down > 0 || p.hidden) continue;
      const pc = core.center(p);
      const dx = pc.x - m.x, dy = pc.y - (m.y - m.h / 2);
      if (Math.abs(dx) > KIND[m.kind].aggro || Math.abs(dy) > (m.kind === 'goon' ? 12 : 3.2)) continue;
      if (!los(m.x, m.y - m.h * 0.6, pc.x, pc.y)) continue;
      out.push({ p, role, d: Math.hypot(dx, dy), dx, dy });
    }
    out.sort((a, b) => a.d - b.d);
    return out[0] || null;
  }
  function say(m, text, t = 1.6) { m.say = { text, t }; }
  function sfxAt(name, x, v) { core.sfx(name, { x, v }); }

  // ------------------------------------------------------------------ the host runs the creatures
  function stepMobs(dt) {
    for (const m of S.mobs) {
      const K = KIND[m.kind];
      m.cd -= dt; m.sayT -= dt; m.bounceT -= dt;
      if (m.say) { m.say.t -= dt; if (m.say.t <= 0) m.say = null; }
      if (m.burnt > 0) m.burnt -= dt;
      if (m.state === 'held') { holdMob(m, dt); continue; }
      const tg = ['walk', 'chase', 'idle'].includes(m.state) ? targets(m) : null;
      let want = 0;
      m.st -= dt;
      switch (m.state) {
        case 'sleep': {
          for (const role of ROLES) {
            const p = core.players[role];
            if (!p || !p.alive) continue;
            const d = Math.hypot(p.x - m.x, p.y - m.y);
            const loud = (Math.abs(p.vx) > 4.5 && p.onGround && !p.sneak) || p.landT > 0.1 || p.punchT > 0;
            if ((d < 1.6 && !p.sneak) || (loud && d < 3.2) || (p.punchT > 0 && d < 6)) { wake(m); break; }
          }
          m.vx = 0;
          break;
        }
        case 'walk': case 'idle': {
          if (tg && m.kind !== 'goon') { m.state = 'chase'; m.target = tg.role; m.lose = 0; if (K.bark) { say(m, pick(SAY[m.kind])); sfxAt(K.bark, m.x); } break; }
          if (m.kind === 'goon' && tg) { m.state = 'aim'; m.target = tg.role; m.st = 0.95; if (rnd() < 0.5) say(m, pick(SAY.goon)); break; }
          // patrol around home
          if (m.st <= 0) { m.st = 1.5 + rnd() * 2.5; m.patrol = rnd() < 0.3 ? 0 : (m.x < m.hx ? 1 : -1) * (rnd() < 0.7 ? 1 : -1); }
          want = (m.patrol || 0) * K.walk;
          if (Math.abs(m.x + want * 0.4 - m.hx) > m.range) want = Math.sign(m.hx - m.x) * K.walk;
          if (want && !safeAhead(m, Math.sign(want))) { want = 0; m.patrol = -(m.patrol || 1); }
          break;
        }
        case 'chase': {
          const p = core.players[m.target];
          if (!tg) { m.lose += dt; if (m.lose > 2.5) { m.state = 'walk'; m.target = null; } }
          else { m.target = tg.role; m.lose = 0; }
          if (!p || !p.alive || p.down > 0) { m.state = 'walk'; m.target = null; break; }
          const dx = p.x - m.x;
          if (m.kind === 'granny') { grannyBrain(m, p, dx, dt); want = m.want || 0; break; }
          const dir = Math.sign(dx) || m.face;
          want = Math.abs(dx) > 0.25 ? dir * K.chase : 0;
          if (m.onGround) {
            const ahead = m.x + dir * (m.w / 2 + 0.18);
            const blocked = wallAt(ahead, m.y - m.h + 0.08, m.y - 0.08);
            const above = p.y < m.y - 1.2 && Math.abs(dx) < 2.6;
            if (blocked) {
              const stepFree = !wallAt(ahead, m.y - m.h - 1.02, m.y - 1.02);
              if (stepFree) { m.vy = -K.jump; m.onGround = false; }
              else want = 0;
            } else if (above && m.kind !== 'bigdog') { m.vy = -K.jump; m.onGround = false; }
            else if (!safeAhead(m, dir)) {
              // a gap or a pool ahead: leap if there's ground within reach, else stop and bark at them
              const gap = leapTarget(m, dir);
              if (gap && Math.abs(dx) > 1.2) { m.vy = -K.jump * 0.88; m.vx = dir * K.chase * 1.05; m.onGround = false; }
              else { want = 0; if (m.sayT < 0) { say(m, pick(SAY[m.kind])); sfxAt(K.bark, m.x, 0.7); m.sayT = 1.6 + rnd() * 1.5; } }
            }
          }
          if (m.sayT < 0 && K.bark) { say(m, pick(SAY[m.kind])); sfxAt(K.bark, m.x, 0.8); m.sayT = 2.2 + rnd() * 2.5; }
          break;
        }
        case 'aim': {   // goon: sight on the target, then a burst
          const p = core.players[m.target];
          if (!p || !p.alive || p.down > 0) { m.state = 'walk'; break; }
          const pc = core.center(p);
          m.face = Math.sign(pc.x - m.x) || m.face;
          m.ax = lerp(m.ax || pc.x, pc.x, 1 - Math.exp(-dt * 6)); m.ay = lerp(m.ay || pc.y, pc.y, 1 - Math.exp(-dt * 6));
          if (m.st <= 0) { m.state = 'fire'; m.st = 0; m.burst = 3; }
          break;
        }
        case 'fire': {
          if (m.st <= 0) {
            if (m.burst-- > 0) { const g = gunOf(m); shoot('bullet', g.x, g.y, m.ax, m.ay, 15, m.id); m.st = 0.13; }
            else { m.state = 'reload'; m.st = 1.5 + rnd() * 0.6; }
          }
          break;
        }
        case 'reload': if (m.st <= 0) m.state = 'walk'; break;
        case 'windup': if (m.st <= 0) { m.state = 'swing'; m.st = 0.24; sfxAt('whiff', m.x); } break;
        case 'swing': if (m.st <= 0) { m.state = 'recover'; m.st = 0.55; } break;
        case 'toss': if (m.st <= 0) { const p = core.players[m.target]; if (p) { const pc = core.center(p); lob('slipper', m.x + m.face * 0.3, m.y - 0.8, pc.x, pc.y, m.id); m.slipper = 0; } m.state = 'recover'; m.st = 0.5; } break;
        case 'recover': case 'hit': case 'recoil': if (m.st <= 0) { m.state = m.target ? 'chase' : 'walk'; } break;
        case 'flee': {   // a goon who has been knocked dizzy has had enough
          want = (m.fleeDir || 1) * 4.2;
          if (m.onGround && !safeAhead(m, m.fleeDir || 1)) m.fleeDir = -(m.fleeDir || 1);
          if (m.st <= 0) { core.fx({ kind: 'pop', x: m.x, y: m.y - 0.5, t: 0 }); m.gone = true; }
          break;
        }
        case 'stun': if (m.st <= 0 && m.kind === 'goon') { m.state = 'flee'; m.st = 2.2; const r = nearestRole(m), p = r && core.players[r]; m.fleeDir = p ? (Math.sign(m.x - p.x) || 1) : 1; say(m, pick(['Я УВОЛЬНЯЮСЬ!', 'МАМА!', 'НУ ВАС!', 'ВСЁ, Я ДОМОЙ']), 2); break; }
          if (m.st <= 0) { m.state = 'chase'; m.lose = 0; if (rnd() < 0.7 && SAY.up[m.kind]) say(m, SAY.up[m.kind]); m.target = m.target || 'ember'; } break;
        case 'panic': want = (m.panicDir || 1) * KIND[m.kind].chase * 1.2; if (m.st <= 0) m.state = 'walk'; if (!safeAhead(m, m.panicDir || 1) && m.onGround) m.panicDir = -(m.panicDir || 1); break;
        case 'flat': if (m.st <= 0) { m.state = 'stun'; m.st = 0.6; m.vy = -5; core.fx({ kind: 'pop', x: m.x, y: m.y - m.h / 2, t: 0 }); } break;
        case 'slip': if (m.st <= 0) { m.state = 'stun'; m.st = 0.5; } break;
        case 'chute': break;
        case 'thrown': break;
      }
      // the granny's slipper comes back to her foot after a while
      if (m.kind === 'granny' && m.slipper < 1) m.slipper = Math.min(1, m.slipper + dt / 5);
      const ctrl = ['walk', 'idle', 'chase', 'panic', 'sleep', 'flee'].includes(m.state);
      if (ctrl) {
        const acc = m.onGround ? 40 : 14;
        m.vx = approach(m.vx, want, acc * dt);
        if (Math.abs(want) > 0.1) m.face = Math.sign(want);
      } else if (['stun', 'hit', 'recoil', 'windup', 'swing', 'recover', 'aim', 'fire', 'reload', 'toss', 'flat', 'slip'].includes(m.state) && m.onGround) m.vx = approach(m.vx, 0, (m.state === 'slip' ? 6 : 22) * dt);
      physMob(m, dt);
      m.run += Math.abs(m.vx) * dt * 3;
      // landing from a throw: dizzy
      if (m.state === 'thrown') {
        m.spin += dt * 13 * Math.sign(m.vx || 1);
        hitOthers(m);
        if (m.onGround && m.vy >= 0) landThrown(m);
      }
      if (m.state === 'chute' && m.onGround) { m.state = 'chase'; m.target = 'ember'; core.fx({ kind: 'dust', x: m.x, y: m.y, vx: 0, t: 0 }); }
      // banana peels
      if (m.onGround && Math.abs(m.vx) > 2 && m.state !== 'slip') for (const it of S.items) if (it.kind === 'peel' && !it.gone && Math.abs(it.x - m.x) < 0.4 && Math.abs(it.y - m.y) < 0.3) { m.state = 'slip'; m.st = 1.1; m.vx *= 1.4; m.vy = -4; core.burst('ОП!', m.x, m.y - 1, { col: '#C9A23A', size: 0.7 }); sfxAt('slip', m.x); }
      // liquids: out they jump, smoking
      const liq = liquidIn(mobBox(m));
      if (liq) bounceOut(m, liq);
      if (m.y > ROWS + 2 || m.x < -1 || m.x > COLS + 1) poofHome(m);
      // bumping into a player (the dog's bite is decided by the player's own screen)
      if (m.kind === 'granny' && m.state === 'chase' && m.cd <= 0) {
        // nothing: her attacks are wind-up swings and slippers
      }
    }
    S.mobs = S.mobs.filter((m) => !m.gone);
    // a strike counter for bowling with creatures
    if (S.strike > 0) S.strikeT = (S.strikeT || 0) - dt;
  }
  function wake(m) { m.state = 'chase'; m.target = nearestRole(m); say(m, pick(SAY[m.kind])); sfxAt(KIND[m.kind].bark || 'woof', m.x); core.burst('!', m.x, m.y - m.h - 0.6, { col: core.TH.rust, size: 0.8 }); }
  function nearestRole(m) { let best = null, bd = 1e9; for (const role of ROLES) { const p = core.players[role]; if (p && p.alive) { const d = Math.abs(p.x - m.x); if (d < bd) { bd = d; best = role; } } } return best; }
  function safeAhead(m, dir) {
    const x = m.x + dir * (m.w / 2 + 0.2);
    if (groundAt(x, m.y)) return true;
    // a step down of a tile or two is fine
    for (let k = 1; k <= 2; k++) if (groundAt(x, m.y + k)) return !liquidIn({ x: x - 0.1, y: m.y + k - 0.5, w: 0.2, h: 0.4 });
    return false;
  }
  function leapTarget(m, dir) {
    for (let d = 1.2; d <= 3.4; d += 0.4) {
      const x = m.x + dir * (m.w / 2 + d);
      if (x < 1 || x > COLS - 1) return null;
      for (const dy of [0, -1, 1]) if (groundAt(x, m.y + dy) && !wallAt(x, m.y + dy - m.h, m.y + dy - 0.1)) return { x, y: m.y + dy };
    }
    return null;
  }
  function grannyBrain(m, p, dx, dt) {
    const K = KIND.granny, d = Math.abs(dx), pc = core.center(p);
    m.face = Math.sign(dx) || m.face;
    m.want = 0;
    if (d < 1.25 && Math.abs(p.y - m.y) < 1.2 && m.cd <= 0) { m.state = 'windup'; m.st = 0.5; m.cd = 1.3; sfxAt('granny', m.x, 0.9); return; }
    if (d > 2.4 && d < 9.5 && m.slipper >= 1 && m.cd <= 0 && m.onGround) { m.state = 'toss'; m.st = 0.38; m.cd = 2.6 + rnd(); m.target = p.role; return; }
    if (m.sayT < 0) { say(m, pick(SAY.granny), 1.8); sfxAt('granny', m.x, 0.7); m.sayT = 3 + rnd() * 3; }
    m.want = d > 0.9 ? Math.sign(dx) * K.chase : 0;
    if (m.want && !safeAhead(m, Math.sign(dx))) m.want = 0;
    void pc; void dt;
  }
  function gunOf(m) { return { x: m.x + m.face * 0.45, y: m.y - m.h * 0.58 }; }
  function physMob(m, dt) {
    const chute = m.state === 'chute';
    m.vy += GRAV * dt * (chute ? 0.06 : 1);
    if (chute) m.vy = Math.min(m.vy, 2.2);
    if (core.inWindAt(m.x, m.y - m.h / 2)) { m.vy -= 72 * dt; if (m.vy < -8) m.vy = -8; }
    m.vy = clamp(m.vy, -24, 24);
    const steps = Math.ceil(Math.max(Math.abs(m.vx), Math.abs(m.vy)) * dt / 0.3) || 1;
    let grounded = false;
    for (let s = 0; s < steps; s++) {
      const box = mobBox(m);
      const rects = core.solids(box.x - 1, box.y - 1, box.x + box.w + 1, box.y + box.h + 1).concat(pianoRects());
      const res = core.sweep(box, (m.vx * dt) / steps, (m.vy * dt) / steps, rects);
      m.x = box.x + m.w / 2; m.y = box.y + m.h;
      if (res.hitX) { if (m.state === 'thrown') { m.vx = -m.vx * 0.35; core.burst('БУМ!', m.x, m.y - m.h, { size: 0.55 }); sfxAt('bonk', m.x, 0.6); } else m.vx = 0; }
      if (res.hitDown) { grounded = true; m.vy = 0; }
      if (res.hitUp && m.vy < 0) m.vy = 0;
    }
    m.onGround = grounded;
  }
  function holdMob(m, dt) {
    const p = core.players[m.by];
    if (!p || !p.alive || p.down > 0) { release(m, 0, -4); return; }
    m.st -= dt;
    m.x = p.x; m.y = p.g > 0 ? p.y - PH - 0.12 : p.y + PH + m.h + 0.12; m.vx = 0; m.vy = 0;
    m.face = p.face; m.run += dt * 30;
    if (m.sayT < 0) { say(m, m.kind === 'granny' ? pick(['ПОСТАВЬ МЕНЯ!', 'ХУЛИГАН!', 'ПОЛИЦИЯ!']) : SAY.thrown[m.kind], 1.2); m.sayT = 1.4; }
    if (m.st <= 0) {   // wriggled free
      release(m, -p.face * 3, -7);
      m.state = 'recoil'; m.st = 0.5; m.target = p.role;
      m.escaped = (m.escaped || 0) + 1;
      if (m.kind === 'dog' || m.kind === 'pup' || m.kind === 'bigdog') { m.bitBy = p.role; m.biteN = (m.biteN || 0) + 1; }
    }
  }
  function release(m, vx, vy) { m.state = 'stun'; m.st = 0.4; m.by = null; m.vx = vx; m.vy = vy; }
  function landThrown(m) {
    m.state = 'stun'; m.st = m.kind === 'bigdog' ? 1.2 : m.kind === 'granny' ? 2.3 : 1.7; m.spin = 0; m.vx *= 0.3;
    core.burst(pick(['ШМЯК!', 'БАМ!', 'ПЛЮХ!']), m.x, m.y - 0.6, { size: 0.75, col: '#7A5A8A' });
    core.scraps(m.x, m.y - 0.2, 6);
    core.shake(0.25);
    sfxAt('heavy', m.x, 0.6);
    if (m.kind === 'granny' && m.pies < 2) {   // she always has a pie on her, and it falls out
      m.pies++;
      const it = addItem('pie', m.x, m.y - 0.8, false);
      it.vy = -6; it.vx = (rnd() - 0.5) * 3;
      if (core.net === 'online') core.send({ t: 'item+', id: it.id, k: 'pie', x: it.x, y: it.y, vx: it.vx, vy: it.vy });
    }
    if (S.strike >= 2) { core.burst(S.strike >= 3 ? 'СТРАЙК!!!' : 'ДУБЛЬ!', m.x, m.y - 2, { size: 1.2, col: core.TH.rust }); sfxAt('chime', m.x); }
    S.strike = 0;
  }
  function hitOthers(m) {
    const b = mobBox(m);
    for (const o of S.mobs) {
      if (o === m || ['held', 'thrown', 'flat'].includes(o.state) || o.hitBy === m.id) continue;
      if (!overlap(b, mobBox(o))) continue;
      o.hitBy = m.id;
      const dir = Math.sign(m.vx) || 1;
      o.state = 'thrown'; o.vx = dir * 6 / KIND[o.kind].mass; o.vy = -8; o.spin = 0; o.thrower = m.thrower;
      if (!S.strike) S.strike = 1;
      S.strike++;
      m.vx *= 0.6;
      core.burst(pick(['БАЦ!', 'БДЫЩ!']), (m.x + o.x) / 2, o.y - o.h, { size: 0.8 });
      sfxAt('punch', o.x);
      setTimeout0(() => { o.hitBy = null; }, 0.6);
    }
  }
  // a tiny timer queue on the level clock (setTimeout is not part of the simulation)
  const timers = [];
  function setTimeout0(fn, s) { timers.push({ at: (R() ? R().t : 0) + s, fn }); }
  function bounceOut(m, liq) {
    if (m.state === 'held') return;
    m.vy = -15; m.vx = (m.x < m.hx ? 1 : -1) * 4.5;
    m.state = 'panic'; m.st = 1.5; m.panicDir = Math.sign(m.vx);
    m.burnt = liq === 'M' || liq === 'L' ? 2.5 : 0; m.wet = liq === 'W' ? 2.5 : 0;
    if (m.bounceT > 0) m.bounces++; else m.bounces = 1;
    m.bounceT = 6;
    say(m, (liq === 'W' ? { dog: 'БУЛЬ!', pup: 'БУЛЬ!', bigdog: 'БУЛЬ!', granny: 'МОКРО!', goon: 'БУЛЬ!' } : SAY.burnt)[m.kind], 1.2);
    sfxAt(m.kind === 'granny' ? 'granny' : m.kind === 'goon' ? 'hurt' : 'yelp', m.x);
    core.fx({ kind: 'splash', x: m.x, y: m.y, col: (core.TH.liq[liq] || core.TH.liq.M)[1], t: 0 });
    if (m.bounces >= 4) poofHome(m);
  }
  // the nearest bit of dry floor below (x, y): solid tile, open above, no liquid in the way
  function safeFloor(x, y) {
    for (let d = 0; d < COLS; d++) for (const sgn of [1, -1]) {
      const c = Math.floor(x) + d * sgn;
      if (c < 1 || c > COLS - 2) continue;
      for (let r = Math.max(1, Math.floor(y)); r < ROWS; r++) {
        const ch = core.tileAt(c, r);
        if (core.isLiquid(ch)) break;
        if (solidTile(ch)) { if (!solidTile(core.tileAt(c, r - 1))) return { x: c + 0.5, y: r }; break; }
      }
    }
    return { x: clamp(x, 2, COLS - 2), y: ROWS - 2 };
  }
  function poofHome(m) {
    core.fx({ kind: 'pop', x: m.x, y: clamp(m.y, 1, ROWS - 1), t: 0 });
    m.x = m.hx; m.y = m.hy; m.vx = 0; m.vy = 0; m.state = 'stun'; m.st = 1; m.bounces = 0; m.by = null;
    core.fx({ kind: 'pop', x: m.x, y: m.y - 0.5, t: 0 });
  }

  // ------------------------------------------------------------------ what the players do to them
  // power: she 1, he 1.8. combo 3 is the big one.
  function punchHits(p) {
    const reach = p.role === 'tide' ? 1.0 : 0.85;
    const hang = p.hang != null;
    const box = core.boxOf(p);
    const zone = hang
      ? { x: p.x - 0.6, y: box.y + box.h * 0.4, w: 1.2, h: box.h * 0.9 }
      : { x: p.face > 0 ? p.x - 0.1 : p.x - reach + 0.1, y: box.y + 0.05, w: reach, h: box.h * 0.85 };
    const out = [];
    for (const m of S.mobs) {
      if (m.state === 'held' || m.state === 'flat') continue;
      if (overlap(zone, mobBox(m))) out.push(m);
    }
    // parry: punch a flying slipper back where it came from
    for (const s of S.shots) if (s.kind === 'slipper' && !s.back && overlap(zone, { x: s.x - 0.25, y: s.y - 0.25, w: 0.5, h: 0.5 })) {
      const owner = mobById(s.owner);
      const tx = owner ? owner.x : s.x - Math.sign(s.vx) * 8, ty = owner ? owner.y - 0.6 : s.y;
      aimShot(s, tx, ty, 13); s.back = true; s.owner = -1;
      S.stats.parries++;
      core.burst('ОТБИЛ!', s.x, s.y - 0.5, { size: 0.9, col: core.TH.rust });
      core.hitstop(0.07); sfxAt('slipper', s.x);
      if (core.net === 'online') core.send({ t: 'parry', id: s.id, x: s.x, y: s.y, vx: s.vx, vy: s.vy });
    }
    return out;
  }
  function hitMob(m, role, dir, pow, big) {
    if (!m || m.state === 'held' || m.state === 'flat') return;
    if (!authority()) { core.send({ t: 'hit', id: m.id, dir, pow, big: !!big, role }); return; }
    const strong = pow >= 1.5;
    const k = pow * (big ? 1.6 : 1);
    if (m.state === 'sleep') wake(m);
    m.target = role;
    if (m.kind === 'bigdog' && !strong) {
      m.vx = dir * 2.2; m.state = 'hit'; m.st = 0.15;
      if (rnd() < 0.5) say(m, 'РРР?', 0.9);
      sfxAt('growl', m.x);
      return;
    }
    if (m.kind === 'granny') {
      m.daze += strong ? 2 : 1;
      m.vx = dir * 3 * k; m.vy = -3.5;
      if (m.daze >= 3 || (big && strong)) { m.state = 'stun'; m.st = 2.4; m.daze = 0; say(m, 'ОХ…', 1.2); }
      else { m.state = 'hit'; m.st = 0.32; if (rnd() < 0.5) say(m, pick(['АЙ!', 'ОЙ!', 'ХАМЛО!', 'ВОТ ТЕБЕ!']), 1); }
      return;
    }
    if (big) { m.state = 'thrown'; m.vx = dir * 9 * k / KIND[m.kind].mass; m.vy = -9; m.thrower = role; S.strike = 1; say(m, SAY.thrown[m.kind], 1.1); return; }
    m.state = 'stun'; m.st = (strong ? 1.5 : 0.85) * (m.kind === 'bigdog' ? 0.8 : 1);
    m.vx = dir * 6 * k / KIND[m.kind].mass; m.vy = -4.5;
    if (m.kind !== 'goon') sfxAt('yelp', m.x, 0.6);
  }
  function grabTarget(p) {
    const box = core.boxOf(p);
    const zone = { x: p.face > 0 ? p.x - 0.3 : p.x - 1.05, y: box.y - 0.1, w: 1.35, h: box.h + 0.3 };
    let best = null;
    for (const m of S.mobs) {
      if (['held', 'thrown', 'chute', 'flat'].includes(m.state)) continue;
      // tiptoeing past: leave sleeping dogs (and anything not dizzy) where they are
      if (m.state === 'sleep' || (p.sneak && m.state !== 'stun')) continue;
      if (overlap(zone, mobBox(m)) && (!best || Math.abs(m.x - p.x) < Math.abs(best.x - p.x))) best = m;
    }
    return best;
  }
  function grab(p) {
    const m = grabTarget(p);
    if (!m) return null;
    if (m.kind === 'bigdog' && p.role !== 'tide') {
      p.strainT = 1.1;
      core.burst('ТЯЖЁЛЫЙ!', p.x, p.y - 1.8, { size: 0.7 });
      return 'heavy';
    }
    if (authority()) startHold(m, p.role);
    else { core.send({ t: 'grab', id: m.id, role: p.role }); m.state = 'held'; m.by = p.role; }
    if (m.kind === 'granny' && p.role === 'ember') say(m, 'НАДОРВЁШЬСЯ!', 1.4);
    else if (m.kind === 'granny') say(m, 'ПОСТАВЬ НА МЕСТО!', 1.4);
    sfxAt('grab', m.x);
    return m;
  }
  function startHold(m, role) {
    const K = KIND[m.kind];
    m.state = 'held'; m.by = role; m.st = K.escape * (role === 'tide' ? 1.25 : 1); m.sayT = 0.2; m.spin = 0;
  }
  function throwMob(p, id, vx, vy) {
    const m = mobById(id);
    if (!m) return;
    S.stats.thrown++;
    if (m.kind === 'granny') S.stats.grannies++; else if (m.kind !== 'goon') S.stats.dogs++;
    const x = p.x + p.face * 0.35, y = p.g > 0 ? p.y - PH - 0.1 : p.y + PH + 0.1;
    if (authority()) applyThrow(m, x, y, vx, vy, p.role);
    else { core.send({ t: 'throw', id, x, y, vx, vy, role: p.role }); applyThrow(m, x, y, vx, vy, p.role); }
    sfxAt('throw', p.x);
  }
  function applyThrow(m, x, y, vx, vy, role) {
    m.state = 'thrown'; m.by = null; m.x = x; m.y = y; m.vx = vx; m.vy = vy; m.thrower = role; m.spin = 0; m.hitBy = null;
    S.strike = 1;
    say(m, SAY.thrown[m.kind], 1.1);
  }
  function heldBy(role) { return S ? S.mobs.find((m) => m.state === 'held' && m.by === role) : null; }

  // ------------------------------------------------------------------ shots: bullets and slippers
  function shoot(kind, x, y, tx, ty, speed, owner) {
    const d = Math.hypot(tx - x, ty - y) || 1;
    const s = { id: S.nextShot++, kind, x, y, vx: (tx - x) / d * speed, vy: (ty - y) / d * speed, g: 0, t: 0, owner, spin: 0 };
    S.shots.push(s);
    sfxAt('shot', x, 0.7);
    core.fx({ kind: 'flash', x, y, ang: Math.atan2(s.vy, s.vx), t: 0 });
    if (core.net === 'online' && core.isHost) core.send({ t: 'shot', s: [s.id, kind, +x.toFixed(2), +y.toFixed(2), +s.vx.toFixed(2), +s.vy.toFixed(2), 0, owner] });
    return s;
  }
  function lob(kind, x, y, tx, ty, owner) {
    const g = GRAV * 0.45, dx = tx - x, T = clamp(Math.abs(dx) / 9, 0.45, 1.1);
    const s = { id: S.nextShot++, kind, x, y, vx: dx / T, vy: (ty - y) / T - 0.5 * g * T, g, t: 0, owner, spin: 0 };
    S.shots.push(s);
    sfxAt('whiff', x);
    if (core.net === 'online' && core.isHost) core.send({ t: 'shot', s: [s.id, kind, +x.toFixed(2), +y.toFixed(2), +s.vx.toFixed(2), +s.vy.toFixed(2), g, owner] });
    return s;
  }
  function aimShot(s, tx, ty, speed) {
    const g = GRAV * 0.25, dx = tx - s.x, T = clamp(Math.abs(dx) / speed, 0.25, 1);
    s.vx = dx / T; s.vy = (ty - s.y) / T - 0.5 * g * T; s.g = g; s.t = 0;
  }
  function stepShots(dt) {
    for (let i = S.shots.length - 1; i >= 0; i--) {
      const s = S.shots[i];
      s.t += dt; s.vy += s.g * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.spin += dt * 16;
      let gone = s.t > 4 || s.x < 0 || s.x > COLS || s.y < 0 || s.y > ROWS;
      const ch = core.tileAt(Math.floor(s.x), Math.floor(s.y));
      if (!gone && (solidTile(ch) || core.isLiquid(ch) && s.y - Math.floor(s.y) > LIQ)) {
        gone = true;
        if (s.kind === 'bullet') { core.fx({ kind: 'splat', x: s.x - s.vx * dt, y: s.y - s.vy * dt, t: 0, seed: s.id * 13, col: core.TH.pencil, life: 5 }); sfxAt('ricochet', s.x, 0.4); }
        else { core.burst('ШЛЁП!', s.x, s.y - 0.4, { size: 0.5 }); sfxAt('slipper', s.x, 0.6); dropSlipper(s); }
      }
      if (!gone && authority()) {
        // a slipper sent back hits the creatures; stray bullets make the dogs yelp
        for (const m of S.mobs) {
          if (m.id === s.owner || m.state === 'held') continue;
          if (!overlap(mobBox(m), { x: s.x - 0.15, y: s.y - 0.15, w: 0.3, h: 0.3 })) continue;
          if (s.kind === 'slipper' && s.back) { m.state = 'stun'; m.st = 2.6; m.vx = Math.sign(s.vx) * 4; m.vy = -5; say(m, m.kind === 'granny' ? 'МОЙ ТАПОК?!' : SAY.thrown[m.kind], 1.5); core.burst('БУМЦ!', m.x, m.y - 1, { size: 0.9, col: core.TH.rust }); sfxAt('bonk', m.x); gone = true; if (core.net === 'online') core.send({ t: 'shot-', id: s.id }); break; }
          if (s.kind === 'bullet' && m.kind !== 'goon' && m.state !== 'thrown') { m.state = 'hit'; m.st = 0.3; m.vx = Math.sign(s.vx) * 3; m.vy = -3; gone = true; if (core.net === 'online') core.send({ t: 'shot-', id: s.id }); break; }
        }
      }
      if (gone) S.shots.splice(i, 1);
    }
  }
  function dropSlipper(s) { core.fx({ kind: 'slipperFall', x: s.x, y: s.y, vx: -s.vx * 0.15, vy: -3, t: 0, spin: s.spin }); }

  // ------------------------------------------------------------------ items: hearts, pies, umbrellas, peels
  function stepItems(dt) {
    for (const it of S.items) {
      if (it.gone) continue;
      it.t += dt;
      if (it.by) {
        const p = core.players[it.by];
        if (!p || !p.alive) { it.by = null; continue; }
        it.x = p.x; it.y = p.y;
        continue;
      }
      if (it.kind === 'heart') continue;   // hearts float where they are drawn
      if (it.vx || it.vy || !it.rest) {
        it.vy = Math.min(14, it.vy + GRAV * 0.7 * dt);
        const box = { x: it.x - 0.2, y: it.y - 0.3, w: 0.4, h: 0.3 };
        const res = core.sweep(box, it.vx * dt, it.vy * dt, core.solids(box.x - 1, box.y - 1, box.x + 2, box.y + 2));
        it.x = box.x + 0.2; it.y = box.y + 0.3;
        if (res.hitX) it.vx = -it.vx * 0.4;
        if (res.hitDown) { it.vy = 0; it.vx *= 0.6; if (Math.abs(it.vx) < 0.2) { it.vx = 0; it.rest = true; } } else it.rest = false;
        if (it.y > ROWS + 1) it.gone = true;
      }
    }
  }
  function takeItem(id, role, send) {
    const it = S.items.find((q) => q.id === id);
    if (!it || it.gone) return;
    if (it.kind === 'umb') { it.by = role; }
    else { it.gone = true; core.fx({ kind: 'heartpop', x: it.x, y: it.y - 0.3, t: 0 }); }
    if (send && core.net === 'online') core.send({ t: 'item', id, role, op: 'take' });
  }
  function dropItem(id, x, y, send) {
    const it = S.items.find((q) => q.id === id);
    if (!it) return;
    it.by = null; it.x = x; it.y = y - 0.2; it.vy = -2; it.vx = 0; it.rest = false;
    if (send && core.net === 'online') core.send({ t: 'item', id, op: 'drop', x, y });
  }
  const umbrellaOf = (role) => S && S.items.find((it) => it.kind === 'umb' && it.by === role && !it.gone);
  function itemNear(p, kind) {
    for (const it of S.items) if (!it.gone && !it.by && it.kind === kind && Math.abs(it.x - p.x) < 1.1 && Math.abs(it.y - p.y) < 1) return it;
    return null;
  }

  // ------------------------------------------------------------------ floods
  function stepFloods(dt) {
    const t = R().t;
    for (const f of S.floods) {
      const top = f.y1, rest = f.y0;
      if (f.auto) {
        // a timed cycle on the level clock: rest, rise, hold, drain
        const up = (rest - top) / f.rise, down = (rest - top) / f.drain;
        const per = f.auto, ph = ((t + (f.phase0 || 0)) % per + per) % per;
        const idle = per - up - f.hold - down;
        let lv;
        if (ph < idle) lv = rest;
        else if (ph < idle + up) lv = rest - (ph - idle) * f.rise;
        else if (ph < idle + up + f.hold) lv = top;
        else lv = top + (ph - idle - up - f.hold) * f.drain;
        f.warn = ph > idle - 2.2 && ph < idle;
        if (lv < f.level - 0.01 && f.level >= rest - 0.01) sfxAt('flood', (f.x0 + f.x1) / 2);
        f.level = lv;
        continue;
      }
      const on = !f.by || f.by.some((id) => R().sig[id]);
      if (on && !f.was && f.phase === 'idle') { f.phase = 'rise'; sfxAt('flood', (f.x0 + f.x1) / 2); core.shake(0.3); }
      f.was = on;
      if (f.phase === 'rise') { f.level = Math.max(top, f.level - f.rise * dt); if (f.level <= top) { f.phase = 'hold'; f.pt = f.hold; } }
      else if (f.phase === 'hold') { f.pt -= dt; if (f.pt <= 0) f.phase = f.stay ? 'hold' : 'drain'; }
      else if (f.phase === 'drain') { f.level = Math.min(rest, f.level + f.drain * dt); if (f.level >= rest) f.phase = 'idle'; }
    }
  }
  // crates float on a flood (the host moves crates)
  function floatCrates() {
    for (const cr of R().crates) {
      if (cr.held) continue;
      for (const f of S.floods) if (cr.x + 1 > f.x0 && cr.x < f.x1 + 1 && cr.y + 1 > f.level + 0.3) { cr.y = f.level + 0.3 - 1; cr.vy = Math.min(0, cr.vy); cr.fly = false; cr.vx *= 0.9; }
    }
  }

  // ------------------------------------------------------------------ acid rain (level clock)
  function rainState() {
    const rn = S.rain;
    if (!rn) return { on: 0, warn: 0, left: 0 };
    if (rn.always) return { on: 1, warn: 0, left: 0 };
    const t = R().t + (rn.phase || 0);
    const per = rn.period, ph = ((t % per) + per) % per;
    const clear = per - rn.dur - rn.warn;
    if (ph < clear) return { on: 0, warn: 0, left: clear - ph + rn.warn };
    if (ph < clear + rn.warn) return { on: 0, warn: (ph - clear) / rn.warn, left: clear + rn.warn - ph };
    const k = ph - clear - rn.warn;
    return { on: Math.min(1, k / 0.6, (rn.dur - k) / 0.6), warn: 0, left: 0, stopIn: rn.dur - k };
  }
  // is there something over this point, all the way up? (tiles, gates, movers, crates, pianos, the umbrella)
  function covered(x, y, who) {
    for (let r = Math.floor(y) - 1; r >= 0; r--) {
      const ch = core.tileAt(Math.floor(x), r);
      if (solidTile(ch) || ch === '=') return true;
      if (r === 0 && ch === '#') return true;
    }
    for (const g of R().gates) { const q = core.gateRect(g); if (x > q.x && x < q.x + q.w && q.y + q.h <= y + 0.1) return true; }
    for (const m of R().movers) { const q = core.moverRect(m); if (x > q.x && x < q.x + q.w && q.y + q.h <= y + 0.1) return true; }
    for (const cr of R().crates) if (x > cr.x && x < cr.x + 1 && cr.y + 1 <= y + 0.1) return true;
    for (const q of pianoRects()) if (x > q.x && x < q.x + q.w && q.y + q.h <= y + 0.1) return true;
    for (const role of ROLES) {
      const u = umbrellaOf(role), p = core.players[role];
      if (u && p && Math.abs(x - p.x) < 0.9 && y > p.y - PH - 0.9) return true;
    }
    void who;
    return false;
  }
  // the top of the open sky over each column (for drawing the drops)
  function rainFloor(x) {
    const c = Math.floor(x);
    for (let r = 1; r < ROWS; r++) { const ch = core.tileAt(c, r); if (solidTile(ch) || core.isLiquid(ch) || ch === '=') return r + (core.isLiquid(ch) ? LIQ : 0); }
    return ROWS;
  }

  // ------------------------------------------------------------------ the helicopter
  function heliPos(h, t) {
    const pts = h.path, n = pts.length;
    if (n === 1) return { x: pts[0][0], y: pts[0][1] + Math.sin(t * 2.1) * 0.2, vx: 0 };
    const seg = h.seg || 6;   // seconds per leg
    const total = (n - 1) * 2 * seg;
    let k = ((t % total) + total) % total;
    let fwd = true;
    if (k >= (n - 1) * seg) { k = total - k; fwd = false; }
    const i = Math.min(n - 2, Math.floor(k / seg)), u = (k - i * seg) / seg;
    const e = u * u * (3 - 2 * u);
    const a = pts[i], b = pts[i + 1];
    const x = lerp(a[0], b[0], e), y = lerp(a[1], b[1], e) + Math.sin(t * 2.1) * 0.2;
    const vx = (b[0] - a[0]) * (fwd ? 1 : -1);
    return { x, y, vx };
  }
  function heliRect(h) { return { x: h.x - 1.3, y: h.y - 0.55, w: 2.6, h: 1.2 }; }
  function stepHeli(dt) {
    const h = S.heli;
    if (!h) return;
    const t = R().t;
    if (h.state === 'crash') {
      h.st += dt; h.x += h.face * 2.5 * dt; h.y += (2 + h.st * 4) * dt; h.spinA = (h.spinA || 0) + dt * 7;
      if (h.st > 0.08 && Math.random() < 0.5) core.fx({ kind: 'smoke', x: h.x, y: h.y - 0.3, t: 0, r: 0.4 });
      if (h.y > ROWS - 2 && h.state !== 'gone') { h.state = 'gone'; explode(h.x, h.y, 2.2); S.bossDown = true; core.hint('The helicopter is down. The doors are open!'); }
      return;
    }
    if (h.state === 'gone') return;
    const pos = heliPos(h, t);
    h.x = pos.x; h.y = pos.y;
    if (Math.abs(pos.vx) > 0.01) h.face = Math.sign(pos.vx);
    h.inv -= dt;
    if (h.maxHp && h.hp < h.maxHp && Math.random() < (h.maxHp - h.hp) / h.maxHp * 0.25) core.fx({ kind: 'smoke', x: h.x - h.face * 0.8, y: h.y - 0.5, t: 0, r: 0.25 });
    if (!authority()) return;
    // aim, then a burst
    const fire = h.fire || { every: 3, burst: 4, aim: 1.1 };
    if (h.aim) {
      const p = core.players[h.aim];
      if (!p || !p.alive || p.down > 0) { h.aim = null; h.cd = 1; }
      else {
        const pc = core.center(p);
        h.ax = lerp(h.ax, pc.x, 1 - Math.exp(-dt * 3.2)); h.ay = lerp(h.ay, pc.y, 1 - Math.exp(-dt * 3.2));
        h.aimT -= dt;
        if (h.aimT <= 0) { h.aim = null; h.burst = fire.burst; h.bt = 0; h.cd = fire.every; }
      }
    } else if (h.burst > 0) {
      h.bt -= dt;
      if (h.bt <= 0) { const g = heliGun(h); shoot('bullet', g.x, g.y, h.ax + (rnd() - 0.5) * 0.6, h.ay + (rnd() - 0.5) * 0.4, 16, 0); h.burst--; h.bt = 0.11; }
    } else {
      h.cd -= dt;
      if (h.cd <= 0) {
        const g = heliGun(h);
        let best = null, bd = 1e9;
        for (const role of ROLES) {
          const p = core.players[role];
          if (!p || !p.alive || p.down > 0 || p.hidden) continue;
          const pc = core.center(p);
          if (!los(g.x, g.y, pc.x, pc.y)) continue;
          const d = Math.hypot(pc.x - g.x, pc.y - g.y);
          if (d < bd) { bd = d; best = role; }
        }
        if (best) { h.aim = best; h.aimT = fire.aim; const pc = core.center(core.players[best]); h.ax = pc.x + (rnd() - 0.5) * 3; h.ay = pc.y - 2; sfxAt('alarm', h.x, 0.5); }
        else h.cd = 0.5;
      }
    }
    // paratroopers
    if (h.drop) {
      h.dropT -= dt;
      const kind = h.drop.kinds ? h.drop.kinds[(h.dropN || 0) % h.drop.kinds.length] : h.drop.kind || 'dog';
      const alive = S.mobs.filter((m) => m.para).length;
      if (h.dropT <= 0 && alive < (h.drop.max || 3) && h.x > 2 && h.x < COLS - 2) {
        const m = addMob(kind, h.x, h.y + 1.2);
        m.state = 'chute'; m.para = true; m.vy = 1;
        const home = safeFloor(h.x, h.y + 1.5); m.hx = home.x; m.hy = home.y;
        h.dropN = (h.dropN || 0) + 1; h.dropT = h.drop.every || 8;
        core.hint(kind === 'granny' ? 'A granny on an umbrella. Of course.' : 'Dogs. With parachutes.');
      } else if (h.dropT <= 0) h.dropT = 2;
    }
    // things thrown up at it
    if (h.maxHp && h.inv <= 0) {
      const hr = heliRect(h);
      const hit = (x, y, w, hh) => overlap(hr, { x, y, w, h: hh });
      for (const m of S.mobs) if (m.state === 'thrown' && m.vy < 6 && hit(m.x - m.w / 2, m.y - m.h, m.w, m.h)) { damageHeli(m.x, m.y - m.h / 2); m.vx = -m.vx * 0.5; m.vy = 2; break; }
      for (const cr of R().crates) if (cr.fly && hit(cr.x, cr.y, 1, 1)) { damageHeli(cr.x + 0.5, cr.y); cr.vx = -cr.vx * 0.4; cr.vy = 2; break; }
    }
  }
  function damageHeli(x, y) {
    const h = S.heli;
    h.hp--; h.inv = 1.2; S.stats.bosshits++;
    core.burst(h.hp <= 0 ? 'КА-БУМ!' : pick(['ДЗЫНЬ!', 'БАМ!', 'КЛАНГ!']), x, y, { size: 1.3, col: core.TH.rust });
    core.scraps(x, y, 12); core.shake(0.6); core.hitstop(0.1); sfxAt('heavy', x);
    if (h.hp <= 0) { h.state = 'crash'; h.st = 0; core.send({ t: 'heli', state: 'crash', x: h.x, y: h.y }); }
    else if (core.net === 'online') core.send({ t: 'heli', hp: h.hp });
  }
  function heliGun(h) { return { x: h.x + h.face * 0.15, y: h.y + 0.45 }; }
  function explode(x, y, r) {
    core.fx({ kind: 'boom', x, y, r, t: 0 });
    core.scraps(x, y, 26, true);
    for (let i = 0; i < 6; i++) core.fx({ kind: 'smoke', x: x + (Math.random() - 0.5) * r, y: y - Math.random() * r * 0.5, t: -i * 0.06, r: 0.5 + Math.random() * 0.4 });
    core.burst('БА-БАХ!', x, y - r, { size: 1.6, col: core.TH.rust });
    core.shake(1.2); core.hitstop(0.12); sfxAt('boom', x);
  }

  // ------------------------------------------------------------------ pianos from above
  const PIANO = { piano: { w: 1.7, h: 1.3 }, anvil: { w: 0.9, h: 0.6 }, safe: { w: 1.1, h: 1.1 } };
  function landY(d) {
    const P = PIANO[d.kind];
    for (let r = 1; r < ROWS; r++) {
      for (let c = Math.floor(d.x - P.w / 2 + 0.05); c <= Math.floor(d.x + P.w / 2 - 0.05); c++) {
        const ch = core.tileAt(c, r);
        if (solidTile(ch) || core.isLiquid(ch)) return r + (core.isLiquid(ch) ? LIQ : 0);
      }
      for (const q of pianoRects()) if (d.x + P.w / 2 > q.x && d.x - P.w / 2 < q.x + q.w && r >= q.y) return q.y;
    }
    return ROWS;
  }
  function pianoRects() {
    const out = [];
    if (!S) return out;
    for (const d of S.drops) for (const l of d.landed) if (!l.crumble) out.push({ x: l.x - PIANO[d.kind].w / 2, y: l.y - PIANO[d.kind].h, w: PIANO[d.kind].w, h: PIANO[d.kind].h, piano: true });
    return out;
  }
  function stepDrops(dt) {
    const t = R().t;
    for (const d of S.drops) {
      const P = PIANO[d.kind];
      // when is the next one?
      let start = null;
      if (d.by) {
        const on = d.by.some((id) => R().sig[id]);
        if (on && !d.was && !d.fall) start = t;
        d.was = on;
      } else {
        const n = Math.floor((t - d.phase) / d.every);
        if (n > d.n && t >= d.phase) { d.n = n; start = d.phase + n * d.every; }
      }
      if (start != null && !d.fall) {
        d.fall = { t0: start, y: -1.5, vy: 0, ly: landY(d), whistled: false };
        if (d.by) d.fall.t0 = start - d.warn + 0.4;
      }
      if (d.fall) {
        const f = d.fall, k = t - f.t0;
        if (k >= d.warn) {
          if (!f.whistled) { f.whistled = true; sfxAt('whistle', d.x, 0.7); }
          f.vy += GRAV * 1.1 * dt; f.y += f.vy * dt;
          if (f.y >= f.ly) { land(d, f.ly); d.fall = null; }
        }
      }
      for (const l of d.landed) {
        if (d.stay && t - l.t > d.stay && !l.crumble) { l.crumble = t; core.scraps(l.x, l.y - P.h / 2, 10); core.fx({ kind: 'pop', x: l.x, y: l.y - P.h / 2, t: 0 }); }
      }
      d.landed = d.landed.filter((l) => !l.crumble || t - l.crumble < 0.5);
      if (d.landed.length > 4) d.landed.shift();
    }
  }
  function land(d, y) {
    const P = PIANO[d.kind], t = R().t;
    const rect = { x: d.x - P.w / 2, y: y - P.h, w: P.w, h: P.h };
    d.landed.push({ x: d.x, y, t });
    core.shake(0.8); sfxAt(d.kind === 'piano' ? 'piano' : 'heavy', d.x);
    core.burst(d.kind === 'piano' ? pick(['ДЗИНЬ-БУМ!', 'ТРЫНЬ!', 'БРЯМС!']) : 'БУМ!', d.x, y - P.h - 0.6, { size: 1.1 });
    core.scraps(d.x, y - 0.2, 10);
    for (let i = 0; i < 6; i++) core.fx({ kind: 'dust', x: d.x + (Math.random() - 0.5) * P.w, y, vx: (Math.random() - 0.5) * 4, t: 0 });
    if (d.kind === 'piano') for (let i = 0; i < 5; i++) core.fx({ kind: 'key', x: d.x + (Math.random() - 0.5), y: y - 0.6, vx: (Math.random() - 0.5) * 7, vy: -5 - Math.random() * 5, t: 0, spin: Math.random() * 6, black: i % 3 === 0 });
    // flatten whatever was under it
    for (const role of ROLES) {
      const p = core.players[role];
      if (!local(p) || !p.alive) continue;
      const b = core.boxOf(p);
      if (overlap(b, rect)) {
        p.flatT = 1.1;
        p.x = p.x < d.x ? rect.x - 0.32 : rect.x + rect.w + 0.32;
        core.hurt(p, 1, d.x, { kb: 0, kind: 'piano' });
      }
    }
    if (authority()) for (const m of S.mobs) if (m.state !== 'held' && overlap(mobBox(m), rect)) {
      m.state = 'flat'; m.st = 3.2; m.y = y; m.x = m.x < d.x ? rect.x - m.w / 2 - 0.05 : rect.x + rect.w + m.w / 2 + 0.05; m.vx = 0;
      say(m, m.kind === 'granny' ? 'ОХ, МОЯ СПИНА…' : 'пф…', 1.6);
    }
  }

  // ------------------------------------------------------------------ cannons
  function cannonAng(c) { return c.sweep ? lerp(c.sweep[0], c.sweep[1], core.wave(c.period || 3, c.phase || 0)) : c.ang; }
  function muzzle(c) { const a = cannonAng(c) * Math.PI / 180; return { x: c.x + Math.cos(a) * 1.0, y: c.y + Math.sin(a) * 1.0, a }; }
  function stepCannons(dt) {
    for (const c of S.cannons) {
      c.cd -= dt;
      if (c.load && c.load.kind === 'mob' && authority()) {
        c.t -= dt;
        const m = mobById(c.load.id);
        if (!m) { c.load = null; continue; }
        m.x = c.x; m.y = c.y + 0.3; m.vx = 0; m.vy = 0;
        if (c.t <= 0) {
          const mz = muzzle(c);
          m.x = mz.x; m.y = mz.y + m.h / 2; m.state = 'thrown'; m.vx = Math.cos(mz.a) * c.power; m.vy = Math.sin(mz.a) * c.power; m.spin = 0;
          say(m, SAY.thrown[m.kind], 1.2);
          c.load = null; c.cd = 0.8; boomCannon(c);
          if (core.net === 'online') core.send({ t: 'cannon', i: S.cannons.indexOf(c) });
        }
      }
      if (!c.load && c.cd <= 0 && authority()) for (const m of S.mobs) {
        if (m.state === 'thrown' && Math.hypot(m.x - c.x, m.y - m.h / 2 - c.y) < 0.9) { c.load = { kind: 'mob', id: m.id }; c.t = 0.5; m.state = 'stun'; m.st = 3; core.burst('ЗАРЯЖЕНО!', c.x, c.y - 1.2, { size: 0.6 }); break; }
      }
    }
  }
  function boomCannon(c) {
    const mz = muzzle(c);
    core.fx({ kind: 'flash', x: mz.x, y: mz.y, ang: mz.a, t: 0, big: true });
    for (let i = 0; i < 4; i++) core.fx({ kind: 'smoke', x: mz.x, y: mz.y, t: -i * 0.04, r: 0.35 + i * 0.1 });
    core.burst('БАБАХ!', mz.x, mz.y - 0.8, { size: 0.9, col: core.TH.rust });
    core.shake(0.5); sfxAt('cannon', c.x);
  }
  // a player climbs in (act next to it); the screen of that player fires it
  function cannonNear(p) { for (let i = 0; i < S.cannons.length; i++) { const c = S.cannons[i]; if (!c.load && Math.hypot(p.x - c.x, p.y - 0.4 - c.y) < 1.1) return c; } return null; }
  function fireCannonWith(p, c) {
    const mz = muzzle(c);
    p.x = mz.x; p.y = p.g > 0 ? mz.y + PH / 2 : mz.y - PH / 2;
    p.vx = Math.cos(mz.a) * c.power; p.vy = Math.sin(mz.a) * c.power;
    p.flyT = 0.75; p.noCut = 1; p.onGround = false; p.hidden = false; p.inCannon = null;
    boomCannon(c);
    if (core.net === 'online') core.send({ t: 'cannonfx', i: S.cannons.indexOf(c) });
  }

  // ------------------------------------------------------------------ wrecking balls
  function ballPos(b, t) {
    const w = Math.PI * 2 / b.period, a = b.amp * Math.PI / 180 * Math.sin(w * t + b.phase * Math.PI * 2);
    const av = b.amp * Math.PI / 180 * w * Math.cos(w * t + b.phase * Math.PI * 2);
    return { x: b.x + Math.sin(a) * b.len, y: b.y + Math.cos(a) * b.len, vx: Math.cos(a) * b.len * av, vy: -Math.sin(a) * b.len * av, a };
  }
  function stepBalls() {
    const t = R().t;
    for (const b of S.balls) {
      const q = ballPos(b, t);
      b.q = q;
      if (!authority()) continue;
      for (const m of S.mobs) {
        if (['held', 'thrown'].includes(m.state)) continue;
        if (Math.hypot(m.x - q.x, m.y - m.h / 2 - q.y) < b.r + m.w / 2) {
          m.state = 'thrown'; m.vx = Math.sign(q.vx || 1) * Math.max(8, Math.abs(q.vx)) / KIND[m.kind].mass; m.vy = -9; m.spin = 0;
          say(m, SAY.thrown[m.kind], 1); core.burst('БОНГ!', m.x, m.y - 1, { size: 0.9 }); sfxAt('bonk', m.x);
        }
      }
    }
  }

  // ------------------------------------------------------------------ the local player's dangers
  // called once per frame for each player this screen controls
  function checkPlayer(p, dt) {
    if (!S || !p.alive || p.down > 0) return;
    const box = core.boxOf(p), c = core.center(p);
    // dogs bite
    for (const m of S.mobs) {
      const K = KIND[m.kind];
      if (m.kind === 'granny' && m.state === 'swing') {
        const zone = { x: m.face > 0 ? m.x : m.x - 1.35, y: m.y - m.h - 0.2, w: 1.35, h: m.h + 0.1 };
        if (overlap(box, zone)) { core.hurt(p, 1, m.x, { kb: 8.5, kind: 'bonk' }); core.burst(pick(['БОНК!', 'ТРЕСЬ!', 'НА!']), p.x, p.y - 1.4, { size: 0.9, col: core.TH.rust }); }
      }
      if (!['chase', 'panic'].includes(m.state) || m.kind === 'granny' || m.kind === 'goon') continue;
      const mb = mobBox(m);
      mb.x += 0.1; mb.w -= 0.2; mb.y += 0.1; mb.h -= 0.1;
      if (overlap(box, mb) && p.inv <= 0) {
        core.hurt(p, 1, m.x, { kb: K.heavy ? 13 : 8.5, kind: 'bite' });
        core.burst(pick(['КУСЬ!', 'ЦАП!', 'ГРЫЗЬ!']), (p.x + m.x) / 2, p.y - 1.2, { size: 0.85, col: core.TH.rust });
        if (authority()) bit(m); else core.send({ t: 'bit', id: m.id });
      }
    }
    // the dog that wriggled out of your hands bites on its way out
    for (const m of S.mobs) if (m.bitBy === p.role && m.biteN > (m.biteSeen || 0)) { m.biteSeen = m.biteN; core.hurt(p, 1, m.x, { kb: 6, kind: 'bite' }); core.burst('КУСЬ!', p.x, p.y - 1.4, { size: 0.8, col: core.TH.rust }); }
    // bullets and slippers
    for (let i = S.shots.length - 1; i >= 0; i--) {
      const s = S.shots[i];
      if (s.back) continue;
      if (overlap(box, { x: s.x - 0.12, y: s.y - 0.12, w: 0.24, h: 0.24 })) {
        if (p.inv > 0) continue;
        S.shots.splice(i, 1);
        if (core.net === 'online') core.send({ t: 'shot-', id: s.id });
        core.hurt(p, 1, s.x - s.vx, { kb: s.kind === 'slipper' ? 7 : 5, kind: s.kind });
        core.burst(s.kind === 'slipper' ? pick(['ШЛЁП!', 'ТАПКОМ!', 'ХЛОП!']) : pick(['ПАФ!', 'ВЖИК!']), p.x, p.y - 1.3, { size: 0.8 });
        if (s.kind === 'slipper') dropSlipper(s);
      }
    }
    // wrecking balls
    for (const b of S.balls) {
      const q = b.q || ballPos(b, R().t);
      if (Math.hypot(c.x - q.x, c.y - q.y) < b.r + 0.35 && p.inv <= 0) {
        core.hurt(p, 1, q.x, { kb: 0, kind: 'ball', vx: Math.sign(q.vx || (c.x - q.x)) * 14, vy: -9 });
        core.burst('БОНГ!', c.x, c.y - 0.8, { size: 1, col: core.TH.rust });
      }
    }
    // floods
    for (const f of S.floods) {
      if (c.x < f.x0 || c.x > f.x1 + 1 || p.y < f.level + 0.2) continue;
      if (f.kind === 'M' || f.kind === 'G' || (f.kind === 'L' && p.role === 'tide') || (f.kind === 'W' && p.role === 'ember')) return core.die(p, f.kind === 'M' ? 'M' : f.kind);
    }
    // acid rain
    const rs = rainState();
    p.wetT = Math.max(0, (p.wetT || 0) - dt);
    if (rs.on > 0.5 && !covered(c.x, box.y + 0.05, p)) {
      p.acid = (p.acid || 0) + dt;
      p.wetT = 0.3;
      if (Math.random() < dt * 8) core.fx({ kind: 'smoke', x: c.x + (Math.random() - 0.5) * 0.4, y: box.y, t: 0, r: 0.12, acid: true });
      if (p.acid > 0.6) { p.acid = 0; core.hurt(p, 1, null, { kb: 0, kind: 'acid' }); core.burst('ШШШ!', c.x, box.y - 0.4, { size: 0.7, col: '#8FA83A' }); sfxAt('sizzle', c.x); }
    } else p.acid = Math.max(0, (p.acid || 0) - dt * 0.5);
    // hearts and pies
    for (const it of S.items) {
      if (it.gone || it.by || (it.kind !== 'heart' && it.kind !== 'pie')) continue;
      if (Math.hypot(it.x - c.x, it.y - 0.2 - c.y) > 0.7) continue;
      if (p.hp >= p.maxHp) { if (!p.fullT || p.fullT < R().t) { p.fullT = R().t + 2; core.burst('ВСЁ ЕСТЬ', it.x, it.y - 0.8, { size: 0.5 }); } continue; }
      takeItem(it.id, p.role, true);
      p.hp = Math.min(p.maxHp, p.hp + 1);
      if (it.kind === 'pie') { S.stats.pies++; core.burst(pick(['НЯМ!', 'ВКУСНО!', 'С КАПУСТОЙ!']), c.x, c.y - 1.2, { size: 0.8, col: '#C58A3E' }); }
      else core.burst('+1', c.x, c.y - 1.2, { size: 0.8, col: '#B8322A' });
      sfxAt('heal', c.x);
    }
    // banana peels
    if (p.onGround && Math.abs(p.vx) > 3 && !(p.slipT > 0)) for (const it of S.items) if (it.kind === 'peel' && Math.abs(it.x - p.x) < 0.35 && Math.abs(it.y - p.y) < 0.3) {
      p.slipT = 0.9; p.vy = -5 * p.g; p.vx *= 1.3;
      core.burst(pick(['УПС!', 'ОПА!', 'ВЖУХ!']), p.x, p.y - 1.5, { size: 0.8, col: '#C9A23A' });
      sfxAt('slip', p.x);
    }
  }
  function bit(m) { if (!m) return; m.state = 'recoil'; m.st = 0.7; m.vx = -m.face * 4; m.vy = -3; }

  // ------------------------------------------------------------------ main step
  function step(dt) {
    if (!S) return;
    const L = R();
    for (let i = timers.length - 1; i >= 0; i--) if (timers[i].at <= L.t) { const f = timers[i].fn; timers.splice(i, 1); f(); }
    stepFloods(dt);
    if (authority()) { stepMobs(dt); floatCrates(); }
    else interpMobs();
    stepShots(dt);
    stepItems(dt);
    stepDrops(dt);
    stepCannons(dt);
    stepBalls();
    stepHeli(dt);
    // looping sounds
    const rs = rainState();
    core.sfxLoop('rain', S.rain ? Math.max(rs.on, rs.warn * 0.25) * 0.8 : 0);
    core.sfxLoop('heli', S.heli && S.heli.state !== 'gone' ? 0.8 : 0);
    const lava = S.floods.some((f) => f.kind === 'M' && f.level < f.y0 - 0.3) || L.tiles.some((r) => r.includes('M'));
    core.sfxLoop('lava', lava ? 0.6 : 0);
  }

  // ------------------------------------------------------------------ network
  const ST = ['walk', 'idle', 'chase', 'sleep', 'aim', 'fire', 'reload', 'windup', 'swing', 'toss', 'recover', 'hit', 'recoil', 'stun', 'panic', 'flat', 'slip', 'chute', 'thrown', 'held', 'flee'];
  function snapshot() {
    const m = S.mobs.map((q) => [q.id, KCODE.indexOf(q.kind), +q.x.toFixed(2), +q.y.toFixed(2), q.face, ST.indexOf(q.state), q.by === 'ember' ? 1 : q.by === 'tide' ? 2 : 0, +q.spin.toFixed(2), q.say ? q.say.text : 0, q.burnt > 0 ? 1 : 0, +(q.ax || 0).toFixed(1), +(q.ay || 0).toFixed(1), q.slipper < 1 ? 0 : 1, q.para ? 1 : 0, q.bitBy === 'ember' ? 1 : q.bitBy === 'tide' ? 2 : 0, q.biteN || 0]);
    const h = S.heli;
    return { t: 'mobs', m, h: h ? [h.aim === 'ember' ? 1 : h.aim === 'tide' ? 2 : 0, +h.aimT.toFixed(2), +h.ax.toFixed(1), +h.ay.toFixed(1), h.hp, h.state === 'crash' ? 1 : h.state === 'gone' ? 2 : 0] : 0, c: S.cannons.map((c) => (c.load ? c.load.id : 0)) };
  }
  function applySnapshot(msg, now) {
    S.snaps.push({ t: now, m: msg.m });
    if (S.snaps.length > 6) S.snaps.shift();
    const seen = new Set();
    for (const a of msg.m) {
      seen.add(a[0]);
      let m = mobById(a[0]);
      if (!m) { m = addMob(KCODE[a[1]], a[2], a[3], a[0]); S.nextId = Math.max(S.nextId, a[0] + 1); }
      m.face = a[4]; m.state = ST[a[5]] || 'walk'; m.by = a[6] === 1 ? 'ember' : a[6] === 2 ? 'tide' : null; m.spin = a[7];
      if (a[8] && (!m.say || m.say.text !== a[8])) m.say = { text: a[8], t: 1.4 };
      if (!a[8] && m.say && m.say.t > 1.4) m.say = null;
      m.burnt = a[9] ? 1 : 0; m.ax = a[10]; m.ay = a[11]; m.slipper = a[12]; m.para = !!a[13];
      m.bitBy = a[14] === 1 ? 'ember' : a[14] === 2 ? 'tide' : null; m.biteN = a[15];
      if (m.biteSeen == null) m.biteSeen = m.biteN;   // bites from before we joined do not count
    }
    S.mobs = S.mobs.filter((m) => seen.has(m.id));
    if (msg.h && S.heli) {
      const h = S.heli, a = msg.h;
      h.aim = a[0] === 1 ? 'ember' : a[0] === 2 ? 'tide' : null; h.aimT = a[1]; h.ax = a[2]; h.ay = a[3];
      if (a[4] < h.hp) { h.inv = 1.2; core.scraps(h.x, h.y, 10); core.shake(0.5); }
      h.hp = a[4];
      if (a[5] === 1 && h.state === 'fly') { h.state = 'crash'; h.st = 0; }
      if (a[5] === 2) { if (h.state !== 'gone') { h.state = 'gone'; S.bossDown = true; } }
    }
    if (msg.c) msg.c.forEach((id, i) => { if (S.cannons[i]) S.cannons[i].load = id ? { kind: 'mob', id } : null; });
  }
  function interpMobs() {
    const s = S.snaps;
    if (s.length < 1) return;
    const rt = core.now() - 110;
    let a = s[0], b = s[s.length - 1];
    for (let i = 0; i < s.length - 1; i++) if (s[i].t <= rt && s[i + 1].t >= rt) { a = s[i]; b = s[i + 1]; break; }
    const k = b.t === a.t ? 1 : clamp((rt - a.t) / (b.t - a.t), 0, 1);
    const at = new Map(a.m.map((q) => [q[0], q]));
    for (const q of b.m) {
      const m = mobById(q[0]);
      if (!m) continue;
      if (m.state === 'held' && m.by && core.players[m.by] && core.players[m.by].local) {
        const p = core.players[m.by];
        m.x = p.x; m.y = p.g > 0 ? p.y - PH - 0.12 : p.y + PH + m.h + 0.12; m.run = (m.run || 0) + 0.5;
        continue;
      }
      const p0 = at.get(q[0]) || q;
      const nx = lerp(p0[2], q[2], k), ny = lerp(p0[3], q[3], k);
      m.run = (m.run || 0) + Math.abs(nx - m.x) * 3;
      m.vx = (nx - m.x) * 60; m.x = nx; m.y = ny;
      m.onGround = !['thrown', 'chute'].includes(m.state);
    }
  }
  function message(m) {
    if (!S) return false;
    switch (m.t) {
      case 'mobs': if (!core.isHost) applySnapshot(m, core.now()); return true;
      case 'hit': if (core.isHost) hitMob(mobById(m.id), m.role, m.dir, m.pow, m.big); return true;
      case 'grab': if (core.isHost) { const q = mobById(m.id); if (q && !['held', 'thrown', 'flat'].includes(q.state)) startHold(q, m.role); } return true;
      case 'throw': if (core.isHost) { const q = mobById(m.id); if (q) applyThrow(q, m.x, m.y, m.vx, m.vy, m.role); } return true;
      case 'bit': if (core.isHost) bit(mobById(m.id)); return true;
      case 'shot': {
        const a = m.s;
        if (!S.shots.some((q) => q.id === a[0])) { S.shots.push({ id: a[0], kind: a[1], x: a[2], y: a[3], vx: a[4], vy: a[5], g: a[6], owner: a[7], t: 0, spin: 0 }); if (a[1] === 'bullet') { core.fx({ kind: 'flash', x: a[2], y: a[3], ang: Math.atan2(a[5], a[4]), t: 0 }); sfxAt('shot', a[2], 0.7); } }
        return true;
      }
      case 'shot-': { const i = S.shots.findIndex((q) => q.id === m.id); if (i >= 0) S.shots.splice(i, 1); return true; }
      case 'parry': { const s = S.shots.find((q) => q.id === m.id); if (s) { s.x = m.x; s.y = m.y; s.vx = m.vx; s.vy = m.vy; s.g = GRAV * 0.25; s.back = true; s.owner = -1; } core.burst('ОТБИЛ!', m.x, m.y - 0.5, { size: 0.9 }); return true; }
      case 'item': {
        if (m.op === 'take') takeItem(m.id, m.role, false);
        else if (m.op === 'drop') dropItem(m.id, m.x, m.y, false);
        return true;
      }
      case 'item+': { if (!S.items.some((q) => q.id === m.id)) { const it = addItem(m.k, m.x, m.y, false, m.id); it.vx = m.vx; it.vy = m.vy; } return true; }
      case 'heli': if (S.heli) { if (m.hp != null) S.heli.hp = m.hp; if (m.state === 'crash' && S.heli.state === 'fly') { S.heli.state = 'crash'; S.heli.st = 0; S.heli.x = m.x; S.heli.y = m.y; } } return true;
      case 'cannon': { const c = S.cannons[m.i]; if (c) { c.load = null; boomCannon(c); } return true; }
      case 'cannonfx': { const c = S.cannons[m.i]; if (c) boomCannon(c); return true; }
    }
    return false;
  }

  // ------------------------------------------------------------------ drawing
  const D = () => core.draw;   // { ctx, X, Y, K, DPR, TH, pencil, wash }
  function sketch(ctx, pts, close, seed = 1) {
    const g = D();
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const [x, y] = pts[i];
      if (!i) { ctx.moveTo(x, y); continue; }
      const [px, py] = pts[i - 1];
      const j = Math.sin(seed * 12.9 + i * 78.2) * 0.9 * g.DPR;
      ctx.quadraticCurveTo((px + x) / 2 + j, (py + y) / 2 - j, x, y);
    }
    if (close) ctx.closePath();
  }
  // the creature's own little paper cut-out: a darker offset copy first, then the colour, then the pencil
  // CU: inside a creature's own scaled drawing, sizes are in tiles rather than pixels
  let CU = null;
  function cutout(ctx, path, col, a = 1) {
    const g = D();
    const u = CU ? CU.u : g.K, lw = CU ? CU.lw : 1.2 * g.DPR;
    ctx.save();
    ctx.translate(u * 0.04, u * 0.05);
    ctx.globalAlpha = 0.18 * a; ctx.fillStyle = g.TH.night ? '#000' : '#3A2E22'; ctx.fill(path);
    ctx.restore();
    ctx.globalAlpha = a; ctx.fillStyle = col; ctx.fill(path);
    ctx.globalAlpha = 0.85 * a; ctx.strokeStyle = g.TH.pencil; ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.stroke(path);
    ctx.globalAlpha = 1;
  }
  function ell(cx, cy, rx, ry, rot = 0) { const p = new Path2D(); p.ellipse(cx, cy, Math.abs(rx), Math.abs(ry), rot, 0, Math.PI * 2); return p; }
  function poly(pts) { const p = new Path2D(); pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); p.closePath(); return p; }

  function drawDog(m, t) {
    const g = D(), ctx = g.ctx, K = g.K;
    const big = m.kind === 'bigdog', pup = m.kind === 'pup';
    const s = big ? 1.55 : pup ? 0.72 : 1;
    const col = m.burnt > 0 ? '#5A4032' : KIND[m.kind].col;
    ctx.save();
    ctx.translate(g.X(m.x), g.Y(m.y));
    let rot = 0, sy = 1, sx = 1;
    if (m.state === 'thrown') rot = m.spin;
    if (m.state === 'held') rot = Math.sin(t * 22) * 0.15 - 0.2 * m.face;
    if (m.state === 'flat') { sy = 0.16; sx = 1.5; }
    if (m.state === 'slip') rot = -1.3 * m.face;
    if (m.state === 'stun' || m.state === 'recoil') rot = Math.sin(t * 6) * 0.08;
    ctx.translate(0, -K * 0.3 * s);
    ctx.rotate(rot);
    ctx.scale(m.face * sx * s * K, sy * s * K);
    ctx.translate(0, 0.3);
    ctx.lineCap = 'round';
    const lw = 1.2 * g.DPR / (s * K);
    CU = { u: 1, lw };
    const moving = Math.abs(m.vx) > 0.3 || m.state === 'held' || m.state === 'chute';
    const ph = m.state === 'held' ? t * 30 : m.run * 2.2;
    const sleep = m.state === 'sleep';
    // legs
    const legCol = shadeHex(col, -0.25);
    const legs = [[0.22, 0], [0.13, 1.6], [-0.22, 3.1], [-0.3, 4.7]];
    for (const [lx, off] of legs) {
      const a = sleep ? 1.35 : moving ? Math.sin(ph + off) * 0.7 : m.state === 'chute' ? 0.4 : 0;
      ctx.strokeStyle = legCol; ctx.globalAlpha = 1; ctx.lineWidth = 0.085;
      ctx.beginPath(); ctx.moveTo(lx, -0.25); ctx.lineTo(lx + Math.sin(a) * 0.22, -0.25 + Math.cos(a) * 0.22); ctx.stroke();
    }
    // tail
    const wag = m.state === 'chase' ? Math.sin(t * 4) * 0.15 : m.state === 'stun' ? -0.6 : Math.sin(t * 9) * 0.5;
    ctx.strokeStyle = col; ctx.lineWidth = 0.07;
    ctx.beginPath(); ctx.moveTo(-0.3, -0.33); ctx.quadraticCurveTo(-0.45, -0.45, -0.46 + wag * 0.1, -0.6 + Math.abs(wag) * 0.1); ctx.stroke();
    if (m.burnt > 0) { ctx.fillStyle = '#F0913A'; ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * 30); ctx.beginPath(); ctx.arc(-0.46, -0.62, 0.06 + 0.03 * Math.sin(t * 40), 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
    // body + head
    const body = new Path2D();
    body.ellipse(0, sleep ? -0.2 : -0.33, 0.34, big ? 0.19 : 0.15, 0, 0, Math.PI * 2);
    const hy = sleep ? -0.25 : -0.45 + (m.state === 'chase' ? Math.sin(m.run * 2.2) * 0.02 : 0);
    body.moveTo(0.48, hy); body.ellipse(0.34, hy, 0.14, big ? 0.15 : 0.13, 0, 0, Math.PI * 2);
    const sn = new Path2D(); sn.ellipse(0.48, hy + 0.04, 0.11, big ? 0.08 : 0.065, 0.1, 0, Math.PI * 2);
    ctx.lineWidth = lw;
    cutout(ctx, body, col);
    cutout(ctx, sn, shadeHex(col, 0.25));
    if (big) { cutout(ctx, ell(0.44, hy + 0.13, 0.1, 0.06), shadeHex(col, 0.15)); }
    // spots
    if (!pup) { ctx.fillStyle = shadeHex(col, -0.3); ctx.globalAlpha = 0.6; ctx.beginPath(); ctx.ellipse(-0.08, -0.38, 0.09, 0.05, 0.3, 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
    // ear
    const ear = poly([[0.28, hy - 0.08], [0.2, hy - 0.2 + (moving ? Math.sin(ph) * 0.03 : 0)], [0.33, hy - 0.12]]);
    cutout(ctx, ear, shadeHex(col, -0.2));
    // collar with studs
    ctx.strokeStyle = '#A5442E'; ctx.lineWidth = 0.05; ctx.beginPath(); ctx.moveTo(0.22, hy - 0.06); ctx.lineTo(0.25, hy + 0.12); ctx.stroke();
    ctx.fillStyle = '#E8E2D4'; for (const k of [0, 0.07, 0.14]) { ctx.beginPath(); ctx.arc(0.225 + k * 0.2, hy - 0.04 + k, 0.014, 0, 7); ctx.fill(); }
    // nose
    ctx.fillStyle = '#1B1715'; ctx.beginPath(); ctx.arc(0.585, hy + 0.025, 0.03, 0, 7); ctx.fill();
    // eye and brow
    const dizzy = m.state === 'stun' || m.state === 'flat';
    ctx.strokeStyle = '#1B1715'; ctx.lineWidth = 0.025;
    if (dizzy || sleep) {
      ctx.beginPath();
      if (sleep) { ctx.moveTo(0.33, hy - 0.03); ctx.quadraticCurveTo(0.37, hy, 0.41, hy - 0.03); }
      else { ctx.moveTo(0.34, hy - 0.06); ctx.lineTo(0.4, hy); ctx.moveTo(0.4, hy - 0.06); ctx.lineTo(0.34, hy); }
      ctx.stroke();
    } else {
      ctx.fillStyle = '#1B1715'; ctx.beginPath(); ctx.arc(0.38, hy - 0.035, 0.022, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.moveTo(0.31, hy - 0.1); ctx.lineTo(0.43, hy - 0.06); ctx.stroke();
    }
    // mouth: open and toothy when barking / chasing
    if (m.say || m.state === 'chase') {
      ctx.fillStyle = '#5A1E1A'; ctx.beginPath(); ctx.moveTo(0.4, hy + 0.08); ctx.lineTo(0.58, hy + 0.08); ctx.lineTo(0.52, hy + 0.15); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#FFF8EC'; ctx.beginPath(); for (let i = 0; i < 4; i++) { const x = 0.43 + i * 0.035; ctx.moveTo(x, hy + 0.08); ctx.lineTo(x + 0.017, hy + 0.11); ctx.lineTo(x + 0.034, hy + 0.08); } ctx.fill();
    }
    if (dizzy && m.state === 'stun') { ctx.fillStyle = '#C8645A'; ctx.beginPath(); ctx.ellipse(0.5, hy + 0.13, 0.03, 0.06, 0.3, 0, 7); ctx.fill(); }
    ctx.restore(); CU = null;
    if (m.state === 'chute') drawChute(m, t);
    if (sleep) drawZzz(m, t);
  }
  function drawGranny(m, t) {
    const g = D(), ctx = g.ctx, K = g.K;
    ctx.save();
    ctx.translate(g.X(m.x), g.Y(m.y));
    let rot = 0, sy = 1, sx = 1;
    if (m.state === 'thrown') rot = m.spin;
    if (m.state === 'held') rot = Math.sin(t * 16) * 0.12;
    if (m.state === 'flat') { sy = 0.2; sx = 1.4; }
    if (m.state === 'slip') rot = -1.2 * m.face;
    if (m.state === 'stun') rot = Math.sin(t * 5) * 0.12;
    ctx.translate(0, -K * 0.5);
    ctx.rotate(rot);
    ctx.scale(m.face * sx * K, sy * K);
    ctx.translate(0, 0.5);
    const lw = 1.2 * g.DPR / K;
    CU = { u: 1, lw };
    ctx.lineWidth = lw; ctx.lineCap = 'round';
    const walk = Math.abs(m.vx) > 0.2 ? Math.sin(m.run * 2.6) : 0;
    const kick = m.state === 'held' ? Math.sin(t * 24) : 0;
    // legs in thick stockings, slippers
    for (const [lx, k] of [[-0.08, 1], [0.08, -1]]) {
      const a = (walk * 0.35 + kick * 0.6) * k;
      ctx.strokeStyle = '#C9AE8C'; ctx.lineWidth = 0.085;
      ctx.beginPath(); ctx.moveTo(lx, -0.3); ctx.lineTo(lx + Math.sin(a) * 0.3, -0.3 + Math.cos(a) * 0.28); ctx.stroke();
      const fx = lx + Math.sin(a) * 0.3, fy = -0.3 + Math.cos(a) * 0.28;
      if (k > 0 || m.slipper >= 1) { ctx.lineWidth = lw; cutout(ctx, ell(fx + 0.05, fy + 0.02, 0.1, 0.045), '#7D3A31'); }
    }
    // skirt
    const skirt = poly([[-0.24, -0.27], [0.25, -0.27], [0.18, -0.6], [-0.17, -0.6]]);
    cutout(ctx, skirt, m.id % 2 ? '#5B4B7A' : '#4F6B4A');
    // cardigan, hunched forward
    const coat = new Path2D(); coat.moveTo(-0.2, -0.56); coat.quadraticCurveTo(-0.22, -0.86, 0.02, -0.9); coat.quadraticCurveTo(0.2, -0.86, 0.2, -0.56); coat.closePath();
    cutout(ctx, coat, KIND.granny.col);
    ctx.strokeStyle = '#E8DCC4'; ctx.lineWidth = 0.012; for (const y of [-0.62, -0.7, -0.78]) { ctx.beginPath(); ctx.arc(0.11, y, 0.012, 0, 7); ctx.stroke(); }
    // head: face, glasses, headscarf with dots
    const hx = 0.07, hy = -0.98;
    cutout(ctx, ell(hx, hy, 0.13, 0.135), '#E8C9B0');
    const scarf = new Path2D(); scarf.moveTo(hx - 0.17, hy + 0.06); scarf.quadraticCurveTo(hx - 0.2, hy - 0.2, hx, hy - 0.17); scarf.quadraticCurveTo(hx + 0.14, hy - 0.16, hx + 0.12, hy - 0.06); scarf.quadraticCurveTo(hx - 0.02, hy - 0.1, hx - 0.08, hy + 0.02); scarf.lineTo(hx - 0.04, hy + 0.16); scarf.lineTo(hx - 0.16, hy + 0.1); scarf.closePath();
    cutout(ctx, scarf, '#B8322A');
    ctx.fillStyle = '#F3E6C8'; for (const [dx, dy] of [[-0.1, -0.08], [-0.02, -0.13], [0.06, -0.12], [-0.12, 0.02], [-0.06, -0.03]]) { ctx.beginPath(); ctx.arc(hx + dx, hy + dy, 0.016, 0, 7); ctx.fill(); }
    ctx.strokeStyle = '#2B2523'; ctx.lineWidth = 0.018;
    const dizzy = m.state === 'stun' || m.state === 'flat';
    ctx.beginPath(); ctx.arc(hx + 0.07, hy - 0.01, 0.04, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(hx + 0.03, hy - 0.01); ctx.lineTo(hx - 0.02, hy - 0.02); ctx.stroke();
    if (dizzy) { ctx.beginPath(); ctx.moveTo(hx + 0.05, hy - 0.03); ctx.lineTo(hx + 0.09, hy + 0.01); ctx.moveTo(hx + 0.09, hy - 0.03); ctx.lineTo(hx + 0.05, hy + 0.01); ctx.stroke(); }
    else { ctx.fillStyle = '#2B2523'; ctx.beginPath(); ctx.arc(hx + 0.075, hy - 0.005, 0.012, 0, 7); ctx.fill(); ctx.beginPath(); ctx.moveTo(hx + 0.02, hy - 0.07); ctx.lineTo(hx + 0.12, hy - 0.045); ctx.stroke(); }
    // mouth: shouting or a thin line
    if (m.say) { ctx.fillStyle = '#5A1E1A'; ctx.beginPath(); ctx.ellipse(hx + 0.08, hy + 0.07, 0.03, 0.025 + 0.012 * Math.sin(t * 30), 0, 0, 7); ctx.fill(); }
    else { ctx.beginPath(); ctx.moveTo(hx + 0.05, hy + 0.07); ctx.lineTo(hx + 0.11, hy + 0.065); ctx.stroke(); }
    // the arm and the handbag (or the slipper, about to fly)
    let ang = 0.35 + walk * 0.15;
    if (m.state === 'windup') ang = -2.6 - Math.sin(t * 20) * 0.08;
    if (m.state === 'swing') ang = -0.9 + (1 - Math.max(0, m.st) / 0.24) * 1.6;
    if (m.state === 'toss') ang = -2.2;
    if (m.state === 'held') ang = -2.4 + Math.sin(t * 20) * 0.5;
    const sx0 = 0.05, sy0 = -0.84, ex = sx0 + Math.sin(ang) * 0.34, ey = sy0 + Math.cos(ang) * 0.34;
    ctx.strokeStyle = KIND.granny.col; ctx.lineWidth = 0.08; ctx.beginPath(); ctx.moveTo(sx0, sy0); ctx.lineTo(ex, ey); ctx.stroke();
    if (m.state === 'toss') { ctx.lineWidth = lw; cutout(ctx, ell(ex, ey - 0.03, 0.1, 0.045, 0.6), '#7D3A31'); }
    else {
      ctx.strokeStyle = '#3B2A20'; ctx.lineWidth = 0.02; ctx.beginPath(); ctx.moveTo(ex - 0.06, ey + 0.03); ctx.quadraticCurveTo(ex, ey - 0.06, ex + 0.06, ey + 0.03); ctx.stroke();
      ctx.lineWidth = lw; cutout(ctx, poly([[ex - 0.12, ey + 0.03], [ex + 0.12, ey + 0.03], [ex + 0.15, ey + 0.22], [ex - 0.15, ey + 0.22]]), '#3B2A20');
      ctx.fillStyle = '#D4AF37'; ctx.beginPath(); ctx.arc(ex, ey + 0.06, 0.02, 0, 7); ctx.fill();
    }
    if (m.state === 'swing') { ctx.strokeStyle = g.TH.pencil; ctx.globalAlpha = 0.5; ctx.lineWidth = 0.02; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(sx0, sy0, 0.42 + i * 0.07, -1.9, -0.2); ctx.stroke(); } ctx.globalAlpha = 1; }
    ctx.restore(); CU = null;
    if (m.state === 'windup') { ctx.font = `700 ${Math.round(K * 0.6)}px Caveat, cursive`; ctx.fillStyle = g.TH.rust; ctx.textAlign = 'center'; ctx.fillText('!', g.X(m.x), g.Y(m.y - 1.45) + Math.sin(t * 30) * 2); }
    if (m.state === 'chute') drawChute(m, t, true);
  }
  function drawGoon(m, t) {
    const g = D(), ctx = g.ctx, K = g.K;
    ctx.save();
    ctx.translate(g.X(m.x), g.Y(m.y));
    let rot = 0;
    if (m.state === 'thrown') rot = m.spin;
    if (m.state === 'held') rot = Math.sin(t * 16) * 0.12;
    if (m.state === 'stun') rot = Math.sin(t * 5) * 0.12;
    ctx.translate(0, -K * 0.5); ctx.rotate(rot); ctx.scale(m.face * K, (m.state === 'flat' ? 0.2 : 1) * K); ctx.translate(0, 0.5);
    const lw = 1.2 * g.DPR / K;
    CU = { u: 1, lw };
    ctx.lineCap = 'round';
    const walk = Math.abs(m.vx) > 0.2 ? Math.sin(m.run * 2.6) : m.state === 'held' ? Math.sin(t * 24) : 0;
    for (const [lx, k] of [[-0.07, 1], [0.07, -1]]) { const a = walk * 0.4 * k; ctx.strokeStyle = '#26252A'; ctx.lineWidth = 0.1; ctx.beginPath(); ctx.moveTo(lx, -0.42); ctx.lineTo(lx + Math.sin(a) * 0.4, -0.42 + Math.cos(a) * 0.4); ctx.stroke(); }
    // striped jumper
    const torso = new Path2D(); torso.moveTo(-0.17, -0.42); torso.lineTo(-0.19, -0.84); torso.quadraticCurveTo(0, -0.92, 0.19, -0.84); torso.lineTo(0.17, -0.42); torso.closePath();
    ctx.lineWidth = lw; cutout(ctx, torso, '#E9E3D6');
    ctx.save(); ctx.clip(torso); ctx.fillStyle = '#26252A'; for (let y = -0.88; y < -0.42; y += 0.09) ctx.fillRect(-0.3, y, 0.6, 0.045); ctx.restore();
    ctx.strokeStyle = g.TH.pencil; ctx.globalAlpha = 0.8; ctx.stroke(torso); ctx.globalAlpha = 1;
    // head, beanie, mask
    cutout(ctx, ell(0.02, -1.0, 0.12, 0.125), '#E3BFA2');
    cutout(ctx, poly([[-0.12, -1.02], [-0.1, -1.16], [0.04, -1.2], [0.14, -1.1], [0.14, -1.03]]), '#26252A');
    ctx.fillStyle = '#26252A'; ctx.fillRect(-0.04, -1.03, 0.18, 0.05);
    ctx.fillStyle = '#F4EFE5'; ctx.beginPath(); ctx.arc(0.08, -1.005, 0.015, 0, 7); ctx.fill();
    if (m.state === 'stun') { ctx.strokeStyle = '#26252A'; ctx.lineWidth = 0.015; ctx.beginPath(); ctx.arc(0.05, -0.93, 0.03, 0, Math.PI, true); ctx.stroke(); }
    // the gun
    const aiming = m.state === 'aim' || m.state === 'fire';
    const ga = aiming ? Math.atan2((m.ay || m.y) - (m.y - m.h * 0.58), Math.abs((m.ax || m.x + m.face) - m.x)) : 0.5;
    ctx.save(); ctx.translate(0.05, -0.66); ctx.rotate(ga);
    ctx.fillStyle = '#3A3236'; ctx.fillRect(-0.05, -0.04, 0.55, 0.07); ctx.fillStyle = '#6B4A32'; ctx.fillRect(-0.18, -0.03, 0.16, 0.1);
    ctx.strokeStyle = g.TH.pencil; ctx.lineWidth = lw; ctx.strokeRect(-0.05, -0.04, 0.55, 0.07);
    ctx.restore();
    ctx.restore(); CU = null;
    if (m.state === 'aim') drawSight(g.X(gunOf(m).x), g.Y(gunOf(m).y), g.X(m.ax), g.Y(m.ay), 1 - Math.max(0, m.st) / 0.95, t);
  }
  function drawSight(x0, y0, x1, y1, k, t) {
    const g = D(), ctx = g.ctx, K = g.K;
    ctx.save();
    ctx.strokeStyle = g.TH.rust; ctx.globalAlpha = 0.35 + 0.45 * k; ctx.lineWidth = 1.2 * g.DPR;
    ctx.setLineDash([4 * g.DPR, 5 * g.DPR]); ctx.lineDashOffset = -t * 40;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    ctx.setLineDash([]);
    const r = K * (0.9 - 0.55 * k);
    ctx.lineWidth = 1.6 * g.DPR; ctx.beginPath(); ctx.arc(x1, y1, r, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x1 - r * 1.4, y1); ctx.lineTo(x1 - r * 0.5, y1); ctx.moveTo(x1 + r * 0.5, y1); ctx.lineTo(x1 + r * 1.4, y1); ctx.moveTo(x1, y1 - r * 1.4); ctx.lineTo(x1, y1 - r * 0.5); ctx.moveTo(x1, y1 + r * 0.5); ctx.lineTo(x1, y1 + r * 1.4); ctx.stroke();
    ctx.restore();
  }
  function drawChute(m, t, umbrella) {
    const g = D(), ctx = g.ctx, K = g.K;
    const x = g.X(m.x), y = g.Y(m.y - m.h - (umbrella ? 0.45 : 1.1)), sw = Math.sin(t * 2.2 + m.id) * 0.12;
    ctx.save(); ctx.translate(x, y); ctx.rotate(sw);
    const r = K * (umbrella ? 0.62 : 0.95);
    const canopy = new Path2D(); canopy.arc(0, 0, r, Math.PI, 0); for (let i = 4; i >= 0; i--) { const a = Math.PI + (i / 4) * Math.PI; canopy.quadraticCurveTo(Math.cos(a + 0.4) * r, Math.sin(a) * r * 0.1 + r * 0.12, Math.cos(a) * r, 0); }
    canopy.closePath();
    ctx.lineWidth = 1.2 * g.DPR;
    cutout(ctx, canopy, umbrella ? '#2E2C34' : '#C9B79A');
    if (!umbrella) { ctx.fillStyle = '#A5442E'; ctx.globalAlpha = 0.8; for (let i = 0; i < 4; i += 2) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, r, Math.PI + i * Math.PI / 4, Math.PI + (i + 1) * Math.PI / 4); ctx.closePath(); ctx.fill(); } ctx.globalAlpha = 1; }
    ctx.strokeStyle = g.TH.pencil; ctx.globalAlpha = 0.6; ctx.lineWidth = 0.8 * g.DPR;
    if (umbrella) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, K * 0.5); ctx.stroke(); }
    else for (const k of [-1, -0.4, 0.4, 1]) { ctx.beginPath(); ctx.moveTo(k * r * 0.95, 0); ctx.lineTo(0, K * 1.05); ctx.stroke(); }
    ctx.restore(); ctx.globalAlpha = 1;
  }
  function drawZzz(m, t) {
    const g = D(), ctx = g.ctx, K = g.K;
    ctx.fillStyle = g.TH.pencil; ctx.textAlign = 'center';
    for (let i = 0; i < 3; i++) {
      const k = (t * 0.6 + i / 3) % 1;
      ctx.globalAlpha = Math.sin(k * Math.PI) * 0.8;
      ctx.font = `700 ${Math.round(K * (0.25 + k * 0.25))}px Caveat, cursive`;
      ctx.fillText('z', g.X(m.x + 0.3 * m.face + k * 0.5), g.Y(m.y - 0.6 - k * 1.1));
    }
    ctx.globalAlpha = 1;
  }
  function drawStars(x, y, t, n = 3) {
    const g = D(), ctx = g.ctx, K = g.K;
    for (let i = 0; i < n; i++) {
      const a = t * 4 + i * Math.PI * 2 / n;
      const sx = g.X(x + Math.cos(a) * 0.38), sy = g.Y(y + Math.sin(a) * 0.12);
      ctx.save(); ctx.translate(sx, sy); ctx.rotate(t * 3 + i);
      const r = K * 0.09;
      ctx.beginPath(); for (let k = 0; k < 10; k++) { const rr = k % 2 ? r * 0.45 : r; ctx.lineTo(Math.cos(k * Math.PI / 5) * rr, Math.sin(k * Math.PI / 5) * rr); } ctx.closePath();
      ctx.fillStyle = '#E2B866'; ctx.globalAlpha = 0.95; ctx.fill(); ctx.strokeStyle = g.TH.pencil; ctx.lineWidth = 0.8 * g.DPR; ctx.stroke();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
  function drawSay(x, y, text, t, col) {
    const g = D(), ctx = g.ctx, K = g.K;
    ctx.font = `700 ${Math.round(K * 0.36)}px Caveat, 'IBM Plex Mono', cursive`;
    const tw = ctx.measureText(text).width, bw = tw + K * 0.4, bh = K * 0.5;
    const bx = g.X(x), by = g.Y(y);
    ctx.save(); ctx.translate(bx, by); ctx.rotate(Math.sin(t * 3 + x) * 0.04);
    ctx.globalAlpha = Math.min(1, t * 6);
    ctx.fillStyle = g.TH.bubble; ctx.strokeStyle = g.TH.pencil; ctx.lineWidth = 1.5 * g.DPR;
    ctx.beginPath(); ctx.roundRect(-bw / 2, -bh / 2, bw, bh, K * 0.18); ctx.moveTo(-K * 0.08, bh / 2); ctx.lineTo(-K * 0.12, bh / 2 + K * 0.18); ctx.lineTo(K * 0.08, bh / 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = col || g.TH.rust; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, 0, K * 0.02); ctx.textBaseline = 'alphabetic';
    ctx.restore(); ctx.globalAlpha = 1;
  }
  function drawMob(m, t) {
    const g = D(), ctx = g.ctx, K = g.K;
    // a soft shadow on the floor
    if (m.onGround && !['held', 'thrown', 'chute'].includes(m.state)) {
      ctx.fillStyle = `rgba(${g.TH.shadow},0.25)`; ctx.beginPath(); ctx.ellipse(g.X(m.x), g.Y(m.y), K * m.w * 0.55, K * 0.08, 0, 0, 7); ctx.fill();
    }
    if (m.state === 'thrown') { // speed lines
      ctx.strokeStyle = g.TH.pencil; ctx.globalAlpha = 0.45; ctx.lineWidth = 1 * g.DPR;
      const sp = Math.hypot(m.vx, m.vy) || 1;
      for (let i = -1; i <= 1; i++) { const ox = -m.vx / sp, oy = -m.vy / sp; ctx.beginPath(); ctx.moveTo(g.X(m.x + ox * 0.6 - oy * i * 0.2), g.Y(m.y - m.h / 2 + oy * 0.6 + ox * i * 0.2)); ctx.lineTo(g.X(m.x + ox * 1.4 - oy * i * 0.2), g.Y(m.y - m.h / 2 + oy * 1.4 + ox * i * 0.2)); ctx.stroke(); }
      ctx.globalAlpha = 1;
    }
    // about to wriggle free: it shakes, and a "!" says throw it now
    const escaping = m.state === 'held' && authority() && m.st < 0.9;
    if (escaping) { ctx.save(); ctx.translate(Math.sin(t * 70) * K * 0.06, 0); }
    if (m.kind === 'granny') drawGranny(m, t);
    else if (m.kind === 'goon') drawGoon(m, t);
    else drawDog(m, t);
    if (escaping) {
      ctx.restore();
      ctx.font = `700 ${Math.round(K * 0.55)}px Caveat, cursive`; ctx.fillStyle = g.TH.rust; ctx.textAlign = 'center';
      ctx.globalAlpha = 0.6 + 0.4 * Math.sin(t * 25); ctx.fillText('!', g.X(m.x + 0.5), g.Y(m.y - m.h - 0.2)); ctx.globalAlpha = 1;
    }
    if (m.state === 'stun') drawStars(m.x, m.y - m.h - 0.2, t);
    if (m.burnt > 0 && Math.random() < 0.3) core.fx({ kind: 'smoke', x: m.x, y: m.y - m.h, t: 0, r: 0.15 });
    if (m.say) drawSay(m.x, m.y - m.h - 0.75, m.say.text, m.say.t, m.kind === 'granny' ? (g.TH.night ? '#EE9A86' : '#8A3B3B') : null);
  }

  function drawShots(t) {
    const g = D(), ctx = g.ctx, K = g.K;
    for (const s of S.shots) {
      const x = g.X(s.x), y = g.Y(s.y);
      if (s.kind === 'bullet') {
        const sp = Math.hypot(s.vx, s.vy) || 1;
        ctx.strokeStyle = g.TH.night ? '#FFD27A' : '#2B2523'; ctx.lineWidth = 2.2 * g.DPR; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - s.vx / sp * K * 0.5, y - s.vy / sp * K * 0.5); ctx.stroke();
        ctx.strokeStyle = g.TH.rust; ctx.globalAlpha = 0.5; ctx.lineWidth = 1 * g.DPR; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - s.vx / sp * K * 1.1, y - s.vy / sp * K * 1.1); ctx.stroke(); ctx.globalAlpha = 1;
      } else {
        ctx.save(); ctx.translate(x, y); ctx.rotate(s.spin);
        ctx.lineWidth = 1.2 * g.DPR;
        cutout(ctx, ell(0, 0, K * 0.2, K * 0.09), s.back ? '#A5442E' : '#7D3A31');
        ctx.fillStyle = '#E8DCC4'; ctx.globalAlpha = 0.8; ctx.fillRect(-K * 0.05, -K * 0.08, K * 0.1, K * 0.16); ctx.globalAlpha = 1;
        ctx.restore();
        if (s.back) { ctx.strokeStyle = g.TH.rust; ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.arc(x, y, K * 0.35, 0, 7); ctx.stroke(); ctx.globalAlpha = 1; }
      }
    }
  }
  function drawItems(t) {
    const g = D(), ctx = g.ctx, K = g.K;
    for (const it of S.items) {
      if (it.gone) continue;
      if (it.by) continue;   // umbrellas in hand are drawn with the player
      const x = g.X(it.x);
      if (it.kind === 'heart') {
        const y = g.Y(it.y) + Math.sin(t * 2.6 + it.t) * K * 0.07, s = K * 0.22 * (1 + Math.sin(t * 5) * 0.05);
        ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(t * 1.7 + it.t) * 0.15);
        ctx.lineWidth = 1.2 * g.DPR; cutout(ctx, heartPath(s), '#B8322A');
        ctx.fillStyle = '#F4C8BC'; ctx.globalAlpha = 0.7; ctx.beginPath(); ctx.ellipse(-s * 0.35, -s * 0.3, s * 0.15, s * 0.1, -0.6, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
        ctx.restore();
      } else if (it.kind === 'pie') {
        const y = g.Y(it.y);
        ctx.lineWidth = 1.2 * g.DPR; cutout(ctx, ell(x, y - K * 0.1, K * 0.24, K * 0.12), '#C98A3E');
        ctx.strokeStyle = '#8A5A22'; ctx.lineWidth = 1 * g.DPR; ctx.beginPath(); for (let i = -2; i <= 2; i++) { ctx.moveTo(x + i * K * 0.07, y - K * 0.17); ctx.lineTo(x + i * K * 0.07 + K * 0.03, y - K * 0.04); } ctx.stroke();
        ctx.strokeStyle = g.TH.pencil; ctx.globalAlpha = 0.4; for (let i = 0; i < 2; i++) { ctx.beginPath(); ctx.moveTo(x + (i - 0.5) * K * 0.12, y - K * 0.28); ctx.quadraticCurveTo(x + (i - 0.5) * K * 0.12 + Math.sin(t * 3 + i) * K * 0.08, y - K * 0.45, x + (i - 0.5) * K * 0.12, y - K * 0.6); ctx.stroke(); } ctx.globalAlpha = 1;
      } else if (it.kind === 'umb') {
        drawUmbrella(it.x, it.y, false, t, 0.6);
      } else if (it.kind === 'peel') {
        const y = g.Y(it.y);
        ctx.lineWidth = 1 * g.DPR;
        cutout(ctx, poly([[x - K * 0.22, y], [x - K * 0.05, y - K * 0.12], [x, y - K * 0.02], [x + K * 0.06, y - K * 0.14], [x + K * 0.24, y], [x, y - K * 0.05]]), '#E3C24A');
        ctx.fillStyle = '#5A4520'; ctx.beginPath(); ctx.arc(x - K * 0.22, y, K * 0.025, 0, 7); ctx.arc(x + K * 0.24, y, K * 0.025, 0, 7); ctx.fill();
      }
    }
  }
  function heartPath(s) {
    const p = new Path2D();
    p.moveTo(0, s * 0.85); p.bezierCurveTo(-s * 1.2, 0, -s * 0.7, -s * 0.95, 0, -s * 0.35); p.bezierCurveTo(s * 0.7, -s * 0.95, s * 1.2, 0, 0, s * 0.85); p.closePath();
    return p;
  }
  // open: a canopy over the head; closed: a furled umbrella. (x, y) is where the handle ends
  function drawUmbrella(x, y, open, t, scale = 1, face = 1) {
    const g = D(), ctx = g.ctx, K = g.K;
    ctx.save(); ctx.translate(g.X(x), g.Y(y));
    ctx.lineWidth = 1.2 * g.DPR;
    if (open) {
      const r = K * 0.75 * scale, top = -K * 2.05;
      ctx.strokeStyle = g.TH.pencil; ctx.lineWidth = 1.6 * g.DPR; ctx.beginPath(); ctx.moveTo(0, -K * 0.9); ctx.lineTo(0, top); ctx.stroke();
      const c = new Path2D(); c.moveTo(-r, top + K * 0.12); c.quadraticCurveTo(-r * 0.9, top - r * 0.75, 0, top - r * 0.62); c.quadraticCurveTo(r * 0.9, top - r * 0.75, r, top + K * 0.12);
      for (let i = 3; i >= 0; i--) { const xa = -r + (i / 4) * 2 * r; c.quadraticCurveTo(xa + r / 4, top - K * 0.02, xa, top + K * 0.12); }
      c.closePath();
      ctx.lineWidth = 1.2 * g.DPR; cutout(ctx, c, '#A5442E');
      ctx.fillStyle = '#E2B866'; ctx.globalAlpha = 0.85;
      ctx.beginPath(); ctx.moveTo(0, top - r * 0.62); ctx.quadraticCurveTo(-r * 0.25, top - r * 0.3, -r * 0.5, top + K * 0.1); ctx.lineTo(-r * 0.05, top + K * 0.06); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(0, top - r * 0.62); ctx.quadraticCurveTo(r * 0.45, top - r * 0.35, r * 0.75, top + K * 0.12); ctx.lineTo(r * 0.45, top + K * 0.06); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
    } else {
      ctx.rotate(0.35 * face);
      const fur = poly([[-K * 0.08, -K * 0.25], [K * 0.08, -K * 0.25], [K * 0.02, -K * 1.0 * scale], [-K * 0.02, -K * 1.0 * scale]]);
      cutout(ctx, fur, '#A5442E');
      ctx.strokeStyle = g.TH.pencil; ctx.lineWidth = 1.5 * g.DPR; ctx.beginPath(); ctx.moveTo(0, -K * 0.25); ctx.lineTo(0, 0); ctx.arc(-K * 0.07, 0, K * 0.07, 0, Math.PI); ctx.stroke();
    }
    ctx.restore(); ctx.globalAlpha = 1;
  }

  function drawFloods(t) {
    const g = D(), ctx = g.ctx, K = g.K;
    for (const f of S.floods) {
      const col = g.TH.liq[f.kind] || g.TH.liq.M;
      const y0 = f.level, bottom = f.bottom;
      if (y0 >= bottom - 0.05) { if (f.warn || f.phase === 'idle') drawFloodWarn(f, t); continue; }
      const x0 = g.X(f.x0), x1 = g.X(f.x1 + 1);
      ctx.save();
      if (g.TH.glow && f.kind === 'M') { ctx.globalCompositeOperation = 'lighter'; const gr = ctx.createLinearGradient(0, g.Y(y0) - K * 2.5, 0, g.Y(y0)); gr.addColorStop(0, 'rgba(255,120,40,0)'); gr.addColorStop(1, 'rgba(255,120,40,0.22)'); ctx.fillStyle = gr; ctx.fillRect(x0, g.Y(y0) - K * 2.5, x1 - x0, K * 2.5); ctx.globalCompositeOperation = 'source-over'; }
      ctx.beginPath(); ctx.moveTo(x0, g.Y(bottom));
      for (let u = f.x0; u <= f.x1 + 1.001; u += 0.25) ctx.lineTo(g.X(u), g.Y(y0 + Math.sin(t * 2.4 + u * 2.1) * 0.06 + Math.sin(t * 1.3 + u * 0.7) * 0.04));
      ctx.lineTo(x1, g.Y(bottom)); ctx.closePath();
      ctx.globalAlpha = 0.93; ctx.fillStyle = col[0]; ctx.fill();
      ctx.globalAlpha = 0.9; ctx.strokeStyle = col[1]; ctx.lineWidth = K * 0.1; ctx.stroke();
      ctx.globalAlpha = 0.75; ctx.strokeStyle = g.TH.pencil; ctx.lineWidth = 1.2 * g.DPR; ctx.stroke();
      // bubbles and embers
      ctx.globalAlpha = 1;
      for (let i = 0; i < Math.ceil((f.x1 - f.x0 + 1) * 0.8); i++) {
        const bx = f.x0 + ((i * 2.71 + 0.3) % (f.x1 - f.x0 + 1));
        const k = (t * 0.8 + i * 0.37) % 1;
        const by = y0 + 0.15 + (1 - k) * Math.min(1.5, bottom - y0 - 0.2);
        ctx.fillStyle = col[1]; ctx.globalAlpha = 0.7 * Math.sin(k * Math.PI);
        ctx.beginPath(); ctx.arc(g.X(bx), g.Y(by), K * 0.06 * (0.5 + k), 0, 7); ctx.fill();
        if (f.kind === 'M') {
          const ek = (t * 0.55 + i * 0.29) % 1, ex = bx + Math.sin(t * 2 + i) * 0.3;
          ctx.fillStyle = '#FFB04A'; ctx.globalAlpha = (1 - ek) * 0.85;
          ctx.beginPath(); ctx.arc(g.X(ex), g.Y(y0 - ek * 2.2), K * 0.035, 0, 7); ctx.fill();
        }
      }
      ctx.restore(); ctx.globalAlpha = 1;
    }
  }
  function drawFloodWarn(f, t) {
    const g = D(), ctx = g.ctx, K = g.K;
    if (!f.warn) return;
    ctx.fillStyle = g.TH.rust; ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * 14); ctx.textAlign = 'center';
    ctx.font = `700 ${Math.round(K * 0.55)}px Caveat, cursive`;
    ctx.fillText('ЛАВА ИДЁТ!', g.X((f.x0 + f.x1 + 1) / 2), g.Y(f.bottom - 1.2));
    ctx.globalAlpha = 1;
  }
  function drawLavaTiles(t) {
    // 'M' tiles: lava that is always there (the colours are in the static painting; this is the life on top)
    const g = D(), ctx = g.ctx, K = g.K, L = R();
    for (let r = 1; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      if (L.tiles[r][c] !== 'M') continue;
      const k = (t * 0.6 + c * 0.37) % 1;
      ctx.fillStyle = '#FFB04A'; ctx.globalAlpha = (1 - k) * 0.8;
      ctx.beginPath(); ctx.arc(g.X(c + 0.5 + Math.sin(t * 2 + c) * 0.3), g.Y(r + LIQ - k * 1.6), K * 0.035, 0, 7); ctx.fill();
      if (g.TH.glow) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.18; const gr = ctx.createRadialGradient(g.X(c + 0.5), g.Y(r + LIQ), 0, g.X(c + 0.5), g.Y(r + LIQ), K * 1.6); gr.addColorStop(0, 'rgba(255,120,40,1)'); gr.addColorStop(1, 'rgba(255,120,40,0)'); ctx.fillStyle = gr; ctx.fillRect(g.X(c - 1.2), g.Y(r - 1.2), K * 3.4, K * 3); ctx.globalCompositeOperation = 'source-over'; }
    }
    ctx.globalAlpha = 1;
  }
  function drawRails() {
    const g = D(), ctx = g.ctx, K = g.K, L = R();
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      if (L.tiles[r][c] !== '=') continue;
      const x = g.X(c), y = g.Y(r + 0.12);
      // hanging ropes at the ends of each run of bars
      const lft = L.tiles[r][c - 1] !== '=', rgt = L.tiles[r][c + 1] !== '=';
      for (const [is, xx] of [[lft, c + 0.12], [rgt, c + 0.88]]) {
        if (!is) continue;
        let top = r; while (top > 0 && L.tiles[top - 1][c] !== '#') top--;
        ctx.strokeStyle = g.TH.pencil; ctx.globalAlpha = 0.7; ctx.lineWidth = 1 * g.DPR; ctx.setLineDash([3 * g.DPR, 2 * g.DPR]);
        ctx.beginPath(); ctx.moveTo(g.X(xx), g.Y(top)); ctx.lineTo(g.X(xx), y); ctx.stroke(); ctx.setLineDash([]);
      }
      ctx.globalAlpha = 1; ctx.fillStyle = g.TH.night ? '#8A8F98' : '#6E737A'; ctx.fillRect(x - 1, y - K * 0.05, K + 2, K * 0.1);
      ctx.fillStyle = g.TH.night ? '#C9CED6' : '#A9ADB2'; ctx.fillRect(x - 1, y - K * 0.05, K + 2, K * 0.03);
      ctx.strokeStyle = g.TH.pencil; ctx.globalAlpha = 0.8; ctx.lineWidth = 1 * g.DPR; ctx.strokeRect(x, y - K * 0.05, K, K * 0.1);
      ctx.globalAlpha = 1;
    }
  }
  function drawRain(t) {
    const g = D(), ctx = g.ctx, K = g.K;
    if (!S.rain) return;
    const rs = rainState();
    const k = Math.max(rs.on, rs.warn * 0.5);
    // the cloud band across the top
    const lvl = Math.max(0.25, k);
    ctx.save();
    for (let i = 0; i < 14; i++) {
      const cx = (i * 2.5 + Math.sin(t * 0.2 + i) * 0.6) % (COLS + 2) - 1, cy = 0.6 + Math.sin(i * 1.7) * 0.35;
      ctx.globalAlpha = 0.55 * lvl; ctx.fillStyle = g.TH.night ? '#3E4A30' : '#8E9775';
      ctx.beginPath(); ctx.ellipse(g.X(cx), g.Y(cy), K * (1.6 + (i % 3) * 0.4), K * (0.7 + (i % 2) * 0.2), 0, 0, 7); ctx.fill();
      ctx.globalAlpha = 0.35 * lvl; ctx.strokeStyle = g.TH.pencil; ctx.lineWidth = 1 * g.DPR; ctx.stroke();
    }
    if (rs.warn > 0) { // lightning-ish flicker of the cloud edge and the first drops
      ctx.globalAlpha = 0.25 * rs.warn * (0.5 + 0.5 * Math.sin(t * 9)); ctx.fillStyle = '#B5D14A'; ctx.fillRect(g.X(0), g.Y(0), K * COLS, K * 1.6);
    }
    if (k > 0.02) {
      const col = g.TH.night ? '#C6F25A' : '#7E9A28';
      ctx.strokeStyle = col; ctx.lineWidth = 1.3 * g.DPR; ctx.lineCap = 'round';
      const n = Math.round(260 * Math.max(rs.on, rs.warn * 0.15));
      for (let i = 0; i < n; i++) {
        const x = ((i * 7.31 + Math.floor(i / 13) * 0.53) % COLS) + 0.2;
        if (solidTile(core.tileAt(Math.floor(x), 0))) continue;   // the rain only comes in where the roof is open
        const fl = rainFloor(x);
        const y = (((t * 14 + i * 3.17) % (ROWS + 2)) + ROWS + 2) % (ROWS + 2) - 1;
        if (y > fl || y < 0.6) continue;
        ctx.globalAlpha = 0.55 + 0.3 * ((i * 13) % 7) / 7;
        ctx.beginPath(); ctx.moveTo(g.X(x), g.Y(y)); ctx.lineTo(g.X(x - 0.08), g.Y(y + 0.5)); ctx.stroke();
      }
      // splashes and wisps of smoke where it lands
      ctx.globalAlpha = 0.7 * rs.on;
      for (let i = 0; i < 40; i++) {
        const x = (i * 0.83 + Math.floor(t * 6 + i) * 0.37) % COLS;
        const fl = rainFloor(x), ph = (t * 6 + i * 0.37) % 1;
        if (fl >= ROWS || solidTile(core.tileAt(Math.floor(x), 0))) continue;
        ctx.beginPath(); ctx.moveTo(g.X(x - 0.12 * ph), g.Y(fl - 0.12 * ph)); ctx.lineTo(g.X(x), g.Y(fl)); ctx.lineTo(g.X(x + 0.12 * ph), g.Y(fl - 0.12 * ph)); ctx.stroke();
      }
      ctx.globalAlpha = 0.07 * rs.on; ctx.fillStyle = col; ctx.fillRect(g.X(0), g.Y(0), K * COLS, K * ROWS);
    }
    ctx.restore(); ctx.globalAlpha = 1;
  }
  function drawDrops(t) {
    const g = D(), ctx = g.ctx, K = g.K;
    for (const d of S.drops) {
      const P = PIANO[d.kind];
      if (d.fall) {
        const f = d.fall, k = clamp((R().t - f.t0) / d.warn, 0, 1);
        // the shadow grows where it will land
        ctx.fillStyle = `rgba(${g.TH.shadow},${0.15 + 0.35 * k})`;
        ctx.beginPath(); ctx.ellipse(g.X(d.x), g.Y(f.ly), K * P.w * 0.55 * (0.4 + 0.6 * k), K * 0.12, 0, 0, 7); ctx.fill();
        if (k < 1) { ctx.fillStyle = g.TH.rust; ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * 16); ctx.font = `700 ${Math.round(K * 0.5)}px Caveat, cursive`; ctx.textAlign = 'center'; ctx.fillText('!', g.X(d.x), g.Y(f.ly - 0.4)); ctx.globalAlpha = 1; }
        if (f.y > -1.4) drawPiano(d.kind, d.x, f.y, t, true);
      }
      for (const l of d.landed) {
        const a = l.crumble ? 1 - (R().t - l.crumble) / 0.5 : 1;
        if (a > 0) drawPiano(d.kind, l.x, l.y, t, false, a);
      }
    }
  }
  function drawPiano(kind, x, y, t, falling, a = 1) {
    const g = D(), ctx = g.ctx, K = g.K, P = PIANO[kind];
    const x0 = g.X(x - P.w / 2), y0 = g.Y(y - P.h), w = P.w * K, h = P.h * K;
    ctx.save(); ctx.globalAlpha = a; ctx.lineWidth = 1.3 * g.DPR;
    if (falling) { ctx.strokeStyle = g.TH.pencil; ctx.globalAlpha = 0.5 * a; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(x0 + w * (0.2 + i * 0.3), y0 - K * 0.2); ctx.lineTo(x0 + w * (0.2 + i * 0.3), y0 - K * 1.2); ctx.stroke(); } ctx.globalAlpha = a; }
    if (kind === 'piano') {
      cutout(ctx, poly([[x0, y0 + h], [x0, y0 + h * 0.08], [x0 + w * 0.05, y0], [x0 + w * 0.95, y0], [x0 + w, y0 + h * 0.08], [x0 + w, y0 + h]]), '#3A2618', a);
      ctx.fillStyle = '#F3ECDD'; ctx.fillRect(x0 + w * 0.06, y0 + h * 0.42, w * 0.88, h * 0.14);
      ctx.fillStyle = '#1B1210'; for (let i = 0; i < 12; i++) if (i % 7 !== 2 && i % 7 !== 6) ctx.fillRect(x0 + w * (0.08 + i * 0.072), y0 + h * 0.42, w * 0.035, h * 0.08);
      ctx.strokeStyle = '#8A6A3E'; ctx.lineWidth = 1 * g.DPR; ctx.strokeRect(x0 + w * 0.12, y0 + h * 0.62, w * 0.76, h * 0.3);
      ctx.fillStyle = '#D4AF37'; ctx.beginPath(); ctx.arc(x0 + w * 0.3, y0 + h * 0.2, K * 0.05, 0, 7); ctx.arc(x0 + w * 0.7, y0 + h * 0.2, K * 0.05, 0, 7); ctx.fill();
    } else if (kind === 'anvil') {
      cutout(ctx, poly([[x0 + w * 0.2, y0 + h], [x0 + w * 0.3, y0 + h * 0.5], [x0, y0 + h * 0.3], [x0, y0], [x0 + w, y0], [x0 + w * 0.85, y0 + h * 0.4], [x0 + w * 0.75, y0 + h], [x0 + w * 0.2, y0 + h]]), '#3E4146', a);
      ctx.fillStyle = 'rgba(255,255,255,.2)'; ctx.fillRect(x0 + w * 0.05, y0 + h * 0.05, w * 0.9, h * 0.1);
      ctx.fillStyle = '#F3ECDD'; ctx.font = `700 ${Math.round(K * 0.3)}px 'IBM Plex Mono', monospace`; ctx.textAlign = 'center'; ctx.fillText('100', x0 + w * 0.5, y0 + h * 0.75);
    } else {
      cutout(ctx, poly([[x0, y0], [x0 + w, y0], [x0 + w, y0 + h], [x0, y0 + h]]), '#4A5560', a);
      ctx.strokeStyle = '#C9CED6'; ctx.lineWidth = 2 * g.DPR; ctx.beginPath(); ctx.arc(x0 + w * 0.5, y0 + h * 0.5, K * 0.22, 0, 7); ctx.stroke();
    }
    ctx.restore(); ctx.globalAlpha = 1;
  }
  function drawCannons(t) {
    const g = D(), ctx = g.ctx, K = g.K;
    for (const c of S.cannons) {
      const a = cannonAng(c) * Math.PI / 180;
      const x = g.X(c.x), y = g.Y(c.y);
      ctx.save(); ctx.translate(x, y); ctx.rotate(a);
      ctx.lineWidth = 1.3 * g.DPR;
      const barrel = new Path2D(); barrel.moveTo(-K * 0.5, -K * 0.3); barrel.lineTo(K * 1.05, -K * 0.24); barrel.lineTo(K * 1.05, K * 0.24); barrel.lineTo(-K * 0.5, K * 0.3); barrel.arc(-K * 0.5, 0, K * 0.3, Math.PI / 2, -Math.PI / 2);
      cutout(ctx, barrel, '#2F3136');
      ctx.fillStyle = '#A5442E'; ctx.fillRect(K * 0.15, -K * 0.28, K * 0.1, K * 0.56); ctx.fillRect(K * 0.85, -K * 0.26, K * 0.1, K * 0.52);
      ctx.fillStyle = '#0E0D10'; ctx.beginPath(); ctx.ellipse(K * 1.05, 0, K * 0.07, K * 0.2, 0, 0, 7); ctx.fill();
      ctx.restore();
      // wheel
      ctx.lineWidth = 1.2 * g.DPR; cutout(ctx, ell(x, y + K * 0.2, K * 0.32, K * 0.32), '#7A5435');
      ctx.strokeStyle = g.TH.pencil; ctx.globalAlpha = 0.7; ctx.beginPath(); for (let i = 0; i < 4; i++) { const q = i * Math.PI / 4 + t * 0.2; ctx.moveTo(x + Math.cos(q) * K * 0.3, y + K * 0.2 + Math.sin(q) * K * 0.3); ctx.lineTo(x - Math.cos(q) * K * 0.3, y + K * 0.2 - Math.sin(q) * K * 0.3); } ctx.stroke(); ctx.globalAlpha = 1;
      if (c.load) { ctx.fillStyle = '#F0913A'; ctx.globalAlpha = 0.6 + 0.4 * Math.sin(t * 30); ctx.beginPath(); ctx.arc(x - K * 0.4, y - K * 0.35, K * 0.08, 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
      // aiming arc preview
      if (c.sweep) {
        ctx.strokeStyle = g.TH.rust; ctx.globalAlpha = 0.3; ctx.setLineDash([2 * g.DPR, 4 * g.DPR]); ctx.lineWidth = 1 * g.DPR;
        const mz = muzzle(c); let px = mz.x, py = mz.y, vx = Math.cos(mz.a) * c.power, vy = Math.sin(mz.a) * c.power;
        ctx.beginPath(); ctx.moveTo(g.X(px), g.Y(py));
        for (let i = 0; i < 14; i++) { vy += GRAV * 0.05; px += vx * 0.05; py += vy * 0.05; ctx.lineTo(g.X(px), g.Y(py)); }
        ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
      }
    }
  }
  function drawBalls(t) {
    const g = D(), ctx = g.ctx, K = g.K;
    for (const b of S.balls) {
      const q = b.q || ballPos(b, R().t);
      // chain links
      ctx.strokeStyle = g.TH.pencil; ctx.lineWidth = 1.2 * g.DPR; ctx.globalAlpha = 0.85;
      const n = Math.ceil(b.len / 0.3);
      for (let i = 0; i < n; i++) { const u = i / n; const x = lerp(b.x, q.x, u), y = lerp(b.y, q.y, u); ctx.beginPath(); ctx.ellipse(g.X(x), g.Y(y), K * 0.07, K * 0.11, q.a, 0, 7); ctx.stroke(); }
      ctx.globalAlpha = 1;
      ctx.fillStyle = g.TH.pencil; ctx.beginPath(); ctx.arc(g.X(b.x), g.Y(b.y), K * 0.1, 0, 7); ctx.fill();
      // motion arcs
      const sp = Math.hypot(q.vx, q.vy);
      if (sp > 4) { ctx.strokeStyle = g.TH.pencil; ctx.globalAlpha = Math.min(0.5, sp / 30); for (let i = 1; i <= 3; i++) { ctx.beginPath(); ctx.arc(g.X(b.x), g.Y(b.y), K * b.len, Math.PI / 2 - q.a - Math.sign(q.vx) * 0.05 * i, Math.PI / 2 - q.a - Math.sign(q.vx) * 0.05 * (i + 1), Math.sign(q.vx) > 0); ctx.stroke(); } ctx.globalAlpha = 1; }
      ctx.lineWidth = 1.4 * g.DPR; cutout(ctx, ell(g.X(q.x), g.Y(q.y), K * b.r, K * b.r), '#34363B');
      ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.beginPath(); ctx.ellipse(g.X(q.x - b.r * 0.35), g.Y(q.y - b.r * 0.35), K * b.r * 0.3, K * b.r * 0.18, -0.7, 0, 7); ctx.fill();
    }
  }
  function drawHeli(t) {
    const h = S.heli;
    if (!h || h.state === 'gone') return;
    const g = D(), ctx = g.ctx, K = g.K;
    const x = g.X(h.x), y = g.Y(h.y);
    // aim first (under the helicopter)
    if (h.aim && h.aimT > 0) { const gp = heliGun(h); drawSight(g.X(gp.x), g.Y(gp.y), g.X(h.ax), g.Y(h.ay), 1 - h.aimT / ((h.fire && h.fire.aim) || 1.1), t); }
    // downwash dust when low
    const floor = rainFloor(h.x);
    if (floor - h.y < 5) { ctx.fillStyle = g.TH.pencil; for (let i = 0; i < 6; i++) { const k = (t * 2 + i / 6) % 1; ctx.globalAlpha = 0.3 * (1 - k); ctx.beginPath(); ctx.arc(g.X(h.x + (i % 2 ? 1 : -1) * k * 2.4), g.Y(floor - 0.1 - k * 0.3), K * (0.08 + k * 0.15), 0, 7); ctx.fill(); } ctx.globalAlpha = 1; }
    ctx.save(); ctx.translate(x, y);
    if (h.state === 'crash') ctx.rotate(Math.sin(h.spinA || 0) * 0.6 + (h.spinA || 0) * 0.15);
    else ctx.rotate(Math.sin(t * 1.3) * 0.04 + h.face * 0.06);
    ctx.scale(h.face, 1);
    const flash = h.inv > 0 && Math.floor(t * 20) % 2;
    const col = flash ? '#F3ECDD' : (h.maxHp ? '#8A3324' : '#5F6B3A');
    ctx.lineWidth = 1.4 * g.DPR;
    // tail boom, fin, tail rotor
    cutout(ctx, poly([[-K * 0.9, -K * 0.2], [-K * 2.5, -K * 0.12], [-K * 2.5, K * 0.06], [-K * 0.9, K * 0.18]]), col);
    cutout(ctx, poly([[-K * 2.3, -K * 0.1], [-K * 2.6, -K * 0.62], [-K * 2.45, -K * 0.62], [-K * 2.15, -K * 0.1]]), col);
    ctx.strokeStyle = g.TH.pencil; ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.ellipse(-K * 2.5, -K * 0.28, K * 0.06, K * 0.34, 0, 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
    // body
    const body = new Path2D(); body.moveTo(-K * 1.05, -K * 0.35); body.quadraticCurveTo(-K * 0.4, -K * 0.62, K * 0.45, -K * 0.58); body.quadraticCurveTo(K * 1.25, -K * 0.5, K * 1.3, K * 0.05); body.quadraticCurveTo(K * 1.2, K * 0.48, K * 0.4, K * 0.5); body.lineTo(-K * 0.9, K * 0.42); body.quadraticCurveTo(-K * 1.2, K * 0.1, -K * 1.05, -K * 0.35); body.closePath();
    cutout(ctx, body, col);
    // hatching on the belly
    ctx.save(); ctx.clip(body); ctx.strokeStyle = g.TH.pencil; ctx.globalAlpha = 0.25; ctx.lineWidth = 1 * g.DPR; for (let i = -10; i < 14; i++) { ctx.beginPath(); ctx.moveTo(i * K * 0.12, K * 0.55); ctx.lineTo(i * K * 0.12 + K * 0.3, K * 0.18); ctx.stroke(); } ctx.restore();
    // cockpit glass
    const glass = new Path2D(); glass.moveTo(K * 0.5, -K * 0.5); glass.quadraticCurveTo(K * 1.15, -K * 0.42, K * 1.22, K * 0.02); glass.lineTo(K * 0.55, K * 0.02); glass.closePath();
    cutout(ctx, glass, g.TH.night ? '#7FA6CF' : '#AFC7D6');
    ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.moveTo(K * 0.7, -K * 0.42); ctx.lineTo(K * 0.85, -K * 0.42); ctx.lineTo(K * 0.68, -K * 0.08); ctx.lineTo(K * 0.6, -K * 0.08); ctx.closePath(); ctx.fill();
    // pilot in sunglasses
    ctx.fillStyle = '#26252A'; ctx.beginPath(); ctx.arc(K * 0.8, -K * 0.2, K * 0.13, 0, 7); ctx.fill(); ctx.fillStyle = '#E3BFA2'; ctx.beginPath(); ctx.arc(K * 0.84, -K * 0.16, K * 0.09, 0, 7); ctx.fill(); ctx.fillStyle = '#111'; ctx.fillRect(K * 0.82, -K * 0.2, K * 0.12, K * 0.04);
    // the open door and the gunner
    ctx.fillStyle = '#17161A'; ctx.fillRect(-K * 0.35, -K * 0.32, K * 0.6, K * 0.68);
    ctx.fillStyle = '#E3BFA2'; ctx.beginPath(); ctx.arc(-K * 0.02, -K * 0.08, K * 0.12, 0, 7); ctx.fill();
    ctx.fillStyle = '#26252A'; ctx.fillRect(-K * 0.14, -K * 0.2, K * 0.25, K * 0.08);
    ctx.fillStyle = '#E9E3D6'; ctx.fillRect(-K * 0.14, K * 0.05, K * 0.26, K * 0.24); ctx.fillStyle = '#26252A'; ctx.fillRect(-K * 0.14, K * 0.1, K * 0.26, K * 0.05); ctx.fillRect(-K * 0.14, K * 0.2, K * 0.26, K * 0.05);
    // gun barrel toward the aim
    const ga = Math.atan2(h.ay - (h.y + 0.45), (h.ax - h.x) * h.face);
    ctx.save(); ctx.translate(K * 0.15, K * 0.45); ctx.rotate(h.aim || h.burst ? ga : 0.6); ctx.fillStyle = '#2A2A2E'; ctx.fillRect(0, -K * 0.04, K * 0.55, K * 0.08); ctx.restore();
    // skids
    ctx.strokeStyle = g.TH.pencil; ctx.lineWidth = 1.6 * g.DPR; ctx.globalAlpha = 0.9;
    ctx.beginPath(); ctx.moveTo(-K * 0.9, K * 0.75); ctx.lineTo(K * 0.8, K * 0.75); ctx.quadraticCurveTo(K * 1.05, K * 0.74, K * 1.1, K * 0.6); ctx.moveTo(-K * 0.5, K * 0.48); ctx.lineTo(-K * 0.55, K * 0.75); ctx.moveTo(K * 0.4, K * 0.5); ctx.lineTo(K * 0.45, K * 0.75); ctx.stroke();
    // mast and the rotor blur
    ctx.beginPath(); ctx.moveTo(0, -K * 0.58); ctx.lineTo(0, -K * 0.78); ctx.stroke();
    const rk = (t * 23) % (Math.PI * 2);
    ctx.globalAlpha = 0.28; ctx.fillStyle = g.TH.pencil; ctx.beginPath(); ctx.ellipse(0, -K * 0.8, K * 2.3, K * 0.1, 0, 0, 7); ctx.fill();
    ctx.globalAlpha = 0.9; ctx.lineWidth = 2.4 * g.DPR; ctx.beginPath(); ctx.moveTo(-Math.cos(rk) * K * 2.3, -K * 0.8); ctx.lineTo(Math.cos(rk) * K * 2.3, -K * 0.8); ctx.stroke();
    ctx.globalAlpha = 0.4; ctx.lineWidth = 1 * g.DPR; for (const k of [0.3, 0.6]) { ctx.beginPath(); ctx.moveTo(-Math.cos(rk - k) * K * 2.3, -K * 0.82); ctx.lineTo(Math.cos(rk - k) * K * 2.3, -K * 0.82); ctx.stroke(); }
    ctx.restore(); ctx.globalAlpha = 1;
    // number on the tail for the boss: hp as painted dashes
    if (h.maxHp && h.state === 'fly') {
      for (let i = 0; i < h.maxHp; i++) { ctx.fillStyle = i < h.hp ? g.TH.rust : 'rgba(0,0,0,.15)'; ctx.fillRect(x - K * 0.6 + i * K * 0.42, y - K * 1.25, K * 0.32, K * 0.1); }
    }
  }

  function drawBack(t) {
    if (!S) return;
    drawRails();
    drawLavaTiles(t);
    drawCannons(t);
    drawItems(t);
  }
  function drawMid(t) {
    if (!S) return;
    drawDrops(t);
    for (const m of S.mobs) if (m.state !== 'held') drawMob(m, t);
    drawBalls(t);
  }
  function drawFront(t) {
    if (!S) return;
    for (const m of S.mobs) if (m.state === 'held') drawMob(m, t);
    drawShots(t);
    drawFloods(t);
    drawHeli(t);
    drawRain(t);
  }

  // ------------------------------------------------------------------ for the HUD and the plates
  function plateBodies() {
    const out = [];
    if (!S) return out;
    for (const m of S.mobs) if (m.onGround && !['held', 'thrown', 'chute'].includes(m.state)) out.push({ box: mobBox(m), ground: true });
    return out;
  }
  function carry(r, dx, dy) {
    if (!S || !authority()) return;
    for (const m of S.mobs) if (m.onGround && Math.abs(m.y - r.y) < 0.08 && m.x + m.w / 2 > r.x && m.x - m.w / 2 < r.x + r.w) { m.x += dx; m.y += dy; }
  }
  function hud() {
    if (!S) return null;
    const rs = rainState();
    return { rain: S.rain ? rs : null, boss: S.heli && S.heli.maxHp ? { hp: Math.max(0, S.heli.hp), max: S.heli.maxHp, name: S.heli.name || 'THE HELICOPTER' } : null, flood: S.floods.find((f) => f.warn) ? 1 : 0 };
  }

  return {
    load, step, checkPlayer, punchHits, hitMob, grab, throwMob, heldBy, itemNear, takeItem, dropItem, umbrellaOf, drawUmbrella,
    cannonNear, fireCannonWith, snapshot, message, drawBack, drawMid, drawFront, plateBodies, carry, hud, covered, rainState,
    pianoRects, mobById, drawStars, drawSay, heartPath, cutout, drawMobDirect: (m, t) => drawMob(m, t),
    get S() { return S; }, get stats() { return S ? S.stats : {}; }, get bossDown() { return !!(S && S.bossDown); },
    get active() { return !!(S && S.action); },
  };
};
function shadeHex(hex, t) {
  const n = parseInt(hex.slice(1), 16);
  const r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const m = t < 0 ? 0 : 255, k = Math.abs(t);
  return `rgb(${Math.round(r + (m - r) * k)},${Math.round(g + (m - g) * k)},${Math.round(b + (m - b) * k)})`;
}
