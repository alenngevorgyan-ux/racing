// Two kinds of paper for the same drawing. Day: graphite and gouache on warm paper.
// Night: white pencil and chalk on black card, the gouache glows a little.
// Each player picks one on their own screen; nothing here is ever sent to the partner.
const Settings = (() => {
  const KEY = 'duo.settings';
  const DEF = { theme: 'auto', volume: 0.7, shake: 1, hints: true };
  let s = DEF;
  try { s = Object.assign({}, DEF, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (_) { s = Object.assign({}, DEF); }
  const subs = [];
  return {
    get: (k) => s[k],
    set(k, v) { s[k] = v; try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (_) {} subs.forEach((f) => f(k, v)); },
    on: (f) => subs.push(f),
  };
})();

const THEMES = {
  light: {
    name: 'light',
    paper: '#E4DAC6', pencil: '#4A4A48', ink: '#211F1D',
    bgTop: '#CFC4AF', bgBot: '#B9AD97', window: 'rgba(236,230,214,.55)',
    wall: '#7E7A72', wallTop: '#A79C88', wallBot: '#5E5A54',
    slabTop: '#A79C88', gate: '#5B5650', mover: '#8A8F94',
    crate: '#9A6B42', crateTop: '#B98A5A',
    ember: '#A2452F', tide: '#3E5C7A', emberGem: '#C9902F', tideGem: '#3E5C7A', rust: '#A2452F',
    liq: { L: ['#C9902F', '#E2B866'], W: ['#3E5C7A', '#6F8FAE'], G: ['#2E2C34', '#4C4955'], M: ['#B8401F', '#F0913A'] },
    ice: '#BCD3DE', iceHi: '#E4EEF2', frost: '#D7E6EC', drop: '#9FB8C8',
    goo: '#2E2C34', gooHi: '#4C4955',
    shine: '#F4EFE5', bubble: '#FFF8EC', islandEdge: 'rgba(42,36,29,0.12)', fade: 'rgba(40,36,30,.2)',
    shadow: '18,14,11', grain: [60, 50, 38], grainA: 30, vignette: '228,218,198', vignetteA: 0.85,
    glow: 0, scrap: '#F3ECDD', night: 0,
  },
  dark: {
    name: 'dark',
    paper: '#1C1B20', pencil: '#D8D0BE', ink: '#EDE5D4',
    bgTop: '#2B2932', bgBot: '#1E1D23', window: 'rgba(120,150,200,.16)',
    wall: '#3A3840', wallTop: '#5C5862', wallBot: '#25232A',
    slabTop: '#6A6670', gate: '#4D4954', mover: '#5D6470',
    crate: '#7A5435', crateTop: '#9C7148',
    ember: '#E27A5C', tide: '#86ADD4', emberGem: '#E7A94A', tideGem: '#6E9DCB', rust: '#E27A5C',
    liq: { L: ['#D9972F', '#F3C46E'], W: ['#41688F', '#7FA6CF'], G: ['#08070B', '#5B4D7E'], M: ['#D2481F', '#FFB04A'] },
    ice: '#7FA4B8', iceHi: '#CFE3EE', frost: '#B9D3E0', drop: '#9FC6DC',
    goo: '#0A090D', gooHi: '#5B4D7E',
    shine: '#FFF6E4', bubble: '#2A2830', islandEdge: 'rgba(0,0,0,0.35)', fade: 'rgba(0,0,0,.35)',
    shadow: '0,0,0', grain: [235, 226, 205], grainA: 16, vignette: '18,17,22', vignetteA: 0.9,
    glow: 1, scrap: '#3A3741', night: 1,
  },
};

const Theme = (() => {
  const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
  const pick = () => {
    const t = Settings.get('theme');
    return t === 'dark' || (t === 'auto' && mq && mq.matches) ? THEMES.dark : THEMES.light;
  };
  let cur = pick();
  const subs = [];
  const apply = () => {
    cur = pick();
    if (typeof document !== 'undefined' && document.documentElement && document.documentElement.setAttribute) document.documentElement.setAttribute('data-theme', cur.name);
    subs.forEach((f) => f(cur));
  };
  Settings.on((k) => { if (k === 'theme') apply(); });
  if (mq && mq.addEventListener) mq.addEventListener('change', apply);
  apply();
  return { get cur() { return cur; }, on: (f) => subs.push(f) };
})();
