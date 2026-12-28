// What an engine setup is, and everything that changes one. No screen or sound code here.
export type Unit = [deg: number, bank: number, header: number];
export type Build = { base: number; v: number[]; u: Unit[]; cut: number[] };
export type Spec = {
  name: string; blurb: string; v: number[]; kind: 0 | 1 | 2; prop: number; flap: number; diesel: number; gears: number; vmax: number;
  cyl: [number, number, number, number][]; pipes: [number, number][]; x: number[];
};
export const S: Spec[] = [];
export const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
export const near = (a: number, b: number) => Math.abs(a - b) < 1e-4 * (1 + Math.abs(b));

// The first 25 match enum Param in engine/bridge.cpp, the next two are done here, and the rest match enum Extra.
export const K = { litres: 0, idle: 1, redline: 2, inertia: 3, comp: 4, burn: 5, breath: 6, cam: 7, hdrDia: 8, pipeLen: 9, pipeDia: 10, open: 11, cross: 12, steep: 13, crackle: 14, hiss: 15, blown: 16, boost: 17, spool: 18, whistle: 19, bov: 20, ex: 21, intake: 22, mech: 23, gear: 24, hdrLen: 25, hdrOdd: 26,
  gears: 27, vmax: 28, spread: 29, shift: 30, mass: 31, grip: 32, squeal: 33, bore: 34, fric: 35, walls: 36, burnDur: 37, runner: 38, airbox: 39, duct: 40, idleHiss: 41, intakeHiss: 42, turboHiss: 43, treble: 44, deep: 45, topRasp: 46, cat: 47, chatter: 48, dryClutch: 49, startLoud: 50, propLevel: 51, propBlades: 52, brakes: 53, revWhine: 54, flutVol: 55, flutRate: 56, flutLen: 57, valveVol: 58, valveLen: 59 } as const;
const SHARED = 27;                                                      // how many of them the web studio's sound codes list one by one
export type Key = keyof typeof K;
export type Tab = 'mods' | 'fire' | 'engine' | 'pipes' | 'boost' | 'drive' | 'mix';
export const TABS: [Tab, string][] = [['mods', 'Mods'], ['fire', 'Cylinders'], ['engine', 'Engine'], ['pipes', 'Exhaust'], ['boost', 'Boost'], ['drive', 'Drive'], ['mix', 'Mix']];

const pct = (x: number) => Math.round(x * 100) + '%', mul = (x: number) => '× ' + x.toFixed(2);
export type Slider = { key: Key; tab: Tab; name: string; hint: string; min: number; max: number; log: boolean; show: (x: number) => string; more?: boolean; whole?: boolean; when?: (b: Build) => boolean };
const sl = (key: Key, tab: Tab, name: string, hint: string, min: number, max: number, log: 0 | 1, show: (x: number) => string): Slider => ({ key, tab, name, hint, min, max, log: !!log, show });
export const SLIDERS: Slider[] = [
  sl('litres', 'engine', 'Size', 'Bigger is deeper and slower', .05, 40, 1, x => x < 1 ? Math.round(x * 1000) + ' cc' : x.toFixed(1) + ' L'),
  sl('redline', 'engine', 'Redline', 'How high it screams', 1500, 20000, 1, x => Math.round(x / 50) * 50 + ' rpm'),
  sl('idle', 'engine', 'Idle speed', '', 350, 4500, 1, x => Math.round(x / 10) * 10 + ' rpm'),
  sl('inertia', 'engine', 'Flywheel', 'Light snaps up and down, heavy swings', .004, 14, 1, x => x < .1 ? x.toFixed(3) : x.toFixed(2)),
  sl('cam', 'engine', 'Cam overlap', 'Lopes and shakes at idle', 0, 30, 0, x => Math.round(x) + '°'),
  sl('burn', 'engine', 'Rough running', 'How much each bang differs', 0, .4, 0, pct),
  sl('breath', 'engine', 'Valve size', 'How freely it breathes', .5, 2.2, 0, mul),
  sl('comp', 'engine', 'Compression', '', 6, 20, 0, x => x.toFixed(1) + ' : 1'),
  sl('open', 'pipes', 'Muffler', 'Left is quiet and dull, right is a straight pipe', .2, 3, 1, x => x < .6 ? 'Quiet' : x < .9 ? 'Muffled' : x < 1.15 ? 'Stock' : x < 1.9 ? 'Sporty' : 'Open'),
  sl('steep', 'pipes', 'Rasp', 'Sharpens loud pulses into a tearing edge', 0, 2, 0, pct),
  sl('crackle', 'pipes', 'Pops and bangs', 'Rev it, then let go of the gas', 0, 1, 0, pct),
  sl('pipeLen', 'pipes', 'Pipe length', 'Long is low, short is nasal', .3, 3, 1, mul),
  sl('pipeDia', 'pipes', 'Pipe width', '', .5, 1.8, 0, mul),
  sl('hdrLen', 'pipes', 'Header length', '', .3, 3, 1, mul),
  sl('hdrOdd', 'pipes', 'Uneven headers', 'The off-beat boxer rumble', 0, 1.5, 0, pct),
  sl('cross', 'pipes', 'X-pipe', 'Blends the two banks together', 0, 1, 0, pct),
  sl('hiss', 'pipes', 'Exhaust hiss', '', 0, 2, 0, pct),
  sl('boost', 'boost', 'Boost', '', .1, 2.5, 0, x => x.toFixed(1) + ' bar'),
  sl('spool', 'boost', 'Spool time', 'Small and quick, or big and lazy', .3, 3, 1, mul),
  sl('whistle', 'boost', 'Whistle', '', 0, 3, 0, pct),
  sl('ex', 'mix', 'Exhaust', '', 0, 2, 0, pct), sl('intake', 'mix', 'Intake growl', '', 0, 1.5, 0, pct),
  sl('mech', 'mix', 'Valves and block', '', 0, 1.5, 0, pct), sl('gear', 'mix', 'Gear whine', 'Heard when driving in gear', 0, 1.5, 0, pct),
  // the car
  { ...sl('gears', 'drive', 'Gears', '', 1, 10, 0, x => String(x)), whole: true },
  sl('vmax', 'drive', 'Top speed', 'Sets how tall top gear is', 40, 600, 1, x => Math.round(x) + ' km/h'),
  sl('spread', 'drive', 'Gear spread', 'More makes 1st shorter', 1.2, 10, 1, x => x.toFixed(1) + ' : 1'),
  sl('shift', 'drive', 'Shift time', '', .02, 1, 1, x => x.toFixed(2) + ' s'),
  sl('mass', 'drive', 'Weight', '', 50, 20000, 1, x => x < 1000 ? Math.round(x) + ' kg' : (x / 1000).toFixed(2) + ' t'),
  sl('grip', 'drive', 'Tyre grip', '', .3, 3, 1, x => x.toFixed(2) + ' g'),
  sl('brakes', 'drive', 'Brakes', '', .2, 1, 0, pct),
  sl('squeal', 'drive', 'Tyre squeal', '', 0, 3, 0, pct),
  sl('revWhine', 'drive', 'Reverse whine', '', 0, 3, 0, x => Math.round(x * 50) + '%'),
  // the finer points, behind "More settings"
  ...[
    sl('bore', 'engine', 'Bore to stroke', 'Wide and short revs freely', .5, 2.5, 1, x => x.toFixed(2) + ' : 1'), sl('fric', 'engine', 'Friction', '', .2, 3, 1, mul), sl('walls', 'engine', 'Heat loss', '', 0, 2, 0, pct),
    sl('burnDur', 'engine', 'Burn time', 'Short is a sharp knock', 20, 100, 0, x => Math.round(x) + '°'), sl('runner', 'engine', 'Intake runners', 'Long pulls low down', .05, 1.5, 1, x => Math.round(x * 100) + ' cm'),
    sl('airbox', 'engine', 'Intake volume', '', .1, 20, 1, x => x.toFixed(1) + ' L'), sl('duct', 'engine', 'Air duct', '', .1, 3, 1, x => Math.round(x * 100) + ' cm'), sl('intakeHiss', 'engine', 'Intake hiss', '', 0, 3, 0, pct),
    sl('chatter', 'engine', 'Chain rattle', '', 0, .1, 0, x => Math.round(x * 1000) + '%'), sl('dryClutch', 'engine', 'Dry clutch rattle', '', 0, 1.5, 0, pct), sl('startLoud', 'engine', 'Starter volume', '', 0, 6, 0, x => x.toFixed(1)),
    { ...sl('propLevel', 'engine', 'Propeller volume', '', 0, 2, 0, pct), when: (b: Build) => !!S[b.base].prop }, { ...sl('propBlades', 'engine', 'Propeller blades', '', 1, 8, 0, x => String(x)), whole: true, when: (b: Build) => !!S[b.base].prop },
    sl('deep', 'pipes', 'Bass', '', 0, 3, 0, pct), sl('topRasp', 'pipes', 'Rasp at redline', '', 0, 1.5, 0, pct), sl('cat', 'pipes', 'Catalyst', 'Eats fuel, so fewer pops', 0, 1, 0, pct), sl('idleHiss', 'pipes', 'Hiss at idle', '', 0, 2, 0, pct),
    sl('turboHiss', 'boost', 'Air rush', '', 0, 3, 0, pct),
    ...([['flutVol', 'Flutter volume', 0, 3], ['flutRate', 'Flutter speed', .4, 2.5], ['flutLen', 'Flutter length', .3, 2.5]] as const).map(([k, n, a, z]) => ({ ...sl(k, 'boost', n, '', a, z, 0, pct), when: (b: Build) => b.v[K.blown] === 1 && b.v[K.bov] === 2 })),
    ...([['valveVol', 'Blow-off volume', 0, 3], ['valveLen', 'Blow-off length', .3, 2.5]] as const).map(([k, n, a, z]) => ({ ...sl(k, 'boost', n, '', a, z, 0, pct), when: (b: Build) => b.v[K.blown] === 1 && b.v[K.bov] === 1 })),
    sl('treble', 'mix', 'Treble', 'Less sounds further away', 300, 16000, 1, x => (x / 1000).toFixed(1) + ' kHz'),
  ].map(s => ({ ...s, more: true })),
];
export const toPos = (s: Slider, v: number) => s.log ? Math.log(v / s.min) / Math.log(s.max / s.min) : (v - s.min) / (s.max - s.min);
export const toVal = (s: Slider, p: number) => s.log ? s.min * Math.pow(s.max / s.min, p) : s.whole ? Math.round(s.min + (s.max - s.min) * p) : s.min + (s.max - s.min) * p;

type Named = Record<Key, number>;
type Change = Partial<Named>;
export const MODS: [name: string, what: string, make: (s: Named) => Change][] = [
  ['Straight pipe', 'No mufflers at all', s => ({ open: 2.8, steep: s.steep + .35, hiss: Math.max(s.hiss, 1.3) })],
  ['Pops and bangs', 'Lift off to hear it', () => ({ crackle: 1 })],
  ['Lumpy cam', 'Shaky, loping idle', s => ({ cam: 22, burn: Math.max(.14, s.burn), idle: s.idle * 1.08 })],
  ['Big turbo', 'Whistle and whoosh', () => ({ blown: 1, boost: 1.4, spool: 1.3, whistle: 1.8, bov: 1 })],
  ['Turbo flutter', 'Stu-tu-tu on lift', () => ({ blown: 1, boost: 1.6, spool: .8, whistle: 1.4, bov: 2 })],
  ['Supercharger', 'Whines with the revs', s => ({ blown: 2, boost: .8, whistle: 1.8, intake: Math.max(.55, s.intake) })],
  ['Off-beat rumble', 'Unequal headers', () => ({ hdrOdd: 1 })],
  ['Race flywheel', 'Revs snap up and down', s => ({ inertia: s.inertia * .35 })],
  ['Screamer', 'Redline 35% higher', s => ({ redline: Math.min(20000, s.redline * 1.35), breath: Math.min(2.2, s.breath * 1.25) })],
  ['Monster size', 'Four times bigger', s => ({ litres: Math.min(40, s.litres * 4), redline: s.redline * .6, inertia: Math.min(14, s.inertia * 4), idle: Math.max(350, s.idle * .75) })],
  ['Pocket size', 'A fifth of the size', s => ({ litres: Math.max(.05, s.litres * .2), redline: Math.min(20000, s.redline * 1.3), inertia: s.inertia * .25 })],
  ['Night mode', 'Quiet and polite', s => ({ open: .35, steep: s.steep * .5, crackle: 0, hiss: s.hiss * .5 })],
];

const unitsOf = (s: Spec): Unit[] => {
  if (s.kind !== 2) return s.cyl.map(c => [c[0], c[1], c[2]]);
  const r: Record<number, Unit> = {};                                   // a rotor fires from each of its three faces
  for (const c of s.cyl) if (!r[c[3]] || c[0] < r[c[3]][0]) r[c[3]] = [c[0], c[1], c[2]];
  return Object.values(r);
};
export const fresh = (i: number): Build => ({ base: i, v: [...S[i].v, 1, 0, ...S[i].x], u: unitsOf(S[i]), cut: [] });
export const copy = (b: Build): Build => ({ base: b.base, v: [...b.v], u: b.u.map(u => [...u] as Unit), cut: [...b.cut] });
export const cycleOf = (s: Spec) => s.kind === 0 ? 720 : 360;
const named = (v: number[]) => Object.fromEntries((Object.keys(K) as Key[]).map(k => [k, v[K[k]]])) as Named;
export const isStock = (b: Build) => { const f = fresh(b.base); return f.v.every((x, i) => near(b.v[i], x)) && JSON.stringify(f.u) === JSON.stringify(b.u); };
export const changeOf = (b: Build, mod: number) => MODS[mod][2](named(fresh(b.base).v));
export const hasMod = (b: Build, mod: number) => { const o = changeOf(b, mod); return (Object.keys(o) as Key[]).every(k => near(b.v[K[k]], o[k]!)); };
export function setMod(b: Build, mod: number, on: boolean) {
  const o = changeOf(b, mod), f = fresh(b.base).v;
  for (const k of Object.keys(o) as Key[]) b.v[K[k]] = on ? o[k]! : f[K[k]];
}

/** The numbers the simulation takes: see RevCore.hpp. */
export function setupOf(b: Build): number[] {
  const s = S[b.base], f = fresh(b.base), lit = (i: number) => b.cut.includes(i) ? 0 : 1, rot = s.kind === 2;
  const stock = JSON.stringify(f.u) === JSON.stringify(b.u) && near(b.v[K.hdrLen], 1) && near(b.v[K.hdrOdd], 0);
  const n = b.u.length, len = (u: Unit, i: number) => clamp(u[2] * b.v[K.hdrLen] * (1 + b.v[K.hdrOdd] * 1.5 * (i % 4 > 1 || (n < 4 && i % 2) ? 1 : 0)), .03, 4);
  const cyl = stock ? s.cyl.map((_, i) => [0, 0, 0, -1, lit(rot ? Math.floor(i / 3) : i)])
    : rot ? b.u.flatMap((u, r) => [0, 1, 2].map(k => [u[0] + k * 360, u[1], len(u, r), r, lit(r)]))
      : b.u.map((u, i) => [u[0], u[1], len(u, i), n === s.cyl.length ? s.cyl[i][3] : -1, lit(i)]);
  return [b.base, ...b.v.slice(0, 25), cyl.length, ...cyl.flat(), ...b.v.slice(SHARED)];
}

export const PATTERNS: [string, string][] = [['Even', 'Smooth and singing'], ['Cross-plane', 'V8 burble'], ['Odd-fire', 'Long, short, long, short'], ['Twin pulse', 'Fires in pairs'], ['Big bang', 'All at once, then a gap'], ['Random', 'Roll again']];
export function pattern(b: Build, i: number) {
  const n = b.u.length, s = S[b.base], c = cycleOf(s), lens = fresh(b.base).u.map(u => u[2]), even = (j: number) => j * c / n;
  const tm = (j: number) => { let x = 0; while (j) { x ^= j & 1; j >>= 1; } return x; };
  const two = n > 1 && s.kind === 0, alt = (j: number) => two ? j % 2 : 0;
  const f: ((j: number) => [number, number])[] = [
    j => [even(j), alt(j)], j => [even(j), two ? (n === 8 ? [0, 1, 1, 0, 1, 0, 0, 1][j] : tm(j)) : 0], j => [even(j) + (j % 2 ? c / n * .32 : 0), alt(j)],
    j => [Math.floor(j / 2) * c / Math.ceil(n / 2) + (j % 2 ? c / n * .12 : 0), alt(j)], j => [j * c * .3 / n, alt(j)],
    () => [Math.floor(Math.random() * c / 5) * 5, two && Math.random() > .5 ? 1 : 0]];
  b.u = b.u.map((_, j): Unit => { const [a, k] = f[i](j); return [(Math.round(a * 10) / 10) % c, k, lens[j % lens.length]]; }).sort((x, y) => x[0] - y[0]);
  if (new Set(b.u.map(u => u[1])).size === 1) b.u.forEach(u => u[1] = 0);
  b.cut = [];
}
export const cylMax = (b: Build) => S[b.base].kind === 2 ? 6 : 16;
export const cylWord = (b: Build, n: number) => (S[b.base].kind === 2 ? 'rotor' : 'cylinder') + (n === 1 ? '' : 's');

// Cylinder numbers in firing order, as each engine's workshop manual counts them.
const V8 = [1, 8, 4, 3, 6, 5, 7, 2], V10 = [1, 6, 5, 10, 2, 7, 3, 8, 4, 9], V12 = [1, 7, 5, 11, 3, 9, 6, 12, 2, 8, 4, 10], V6 = [1, 2, 3, 4, 5, 6];
const ORDER: Record<string, number[]> = { 'Muscle V8': V8, 'Supercharged V8': V8, 'Flat-plane V8': [1, 5, 3, 7, 4, 8, 2, 6], 'Exotic V10': V10, 'Grand Prix V10': V10, 'Lexus LFA 1LR': V10, 'Grand Tourer V12': V12, 'Fighter-plane V12': V12, 'Cosworth GMA V12': V12, 'Air-cooled Flat-six': [1, 6, 2, 4, 3, 5], 'Boxer Four Turbo': [1, 3, 2, 4], 'VW Type 1 Flat-four': [1, 4, 3, 2], 'VQ35 Trumpet V6': V6, 'GT-R R35 VR38': V6, 'Rally Five-cylinder': [1, 2, 4, 5, 3], 'Superbike Four': [1, 2, 4, 3], 'Radial Aircraft': [1, 3, 5, 7, 9, 2, 4, 6, 8], 'Cruiser V-twin': [1, 2], 'Ducati Monster 900': [1, 2] };
const INLINE = new Set(['Rally Five-cylinder', 'Superbike Four', 'Radial Aircraft']);
export function numbersOf(b: Build): number[] {
  const n = b.u.length, s = S[b.base], own = ORDER[s.name], count = b.u.map((_, i) => i + 1);
  if (s.kind === 2) return count;
  if (own?.length === n) return own;
  if (own && !INLINE.has(s.name) && n > 1) {
    const k = b.u.map(u => u[1]); let odd = 1, even = 2;
    if (new Set(k).size === 2) { const lo = Math.min(...k), d = 2 * k.filter(x => x === lo).length - n; if (d === 0 || d === 1) return k.map(x => x === lo ? (odd += 2) - 2 : (even += 2) - 2); }
    return count;
  }
  return n === 4 ? [1, 3, 4, 2] : n === 6 ? [1, 5, 3, 6, 2, 4] : n === 5 ? [1, 2, 4, 5, 3] : count;
}

// ---------- saving and sharing. Same format as the web studio, so its codes work here ----------
// "x" holds the settings the web studio has no sliders for, and only the ones that were changed.
type Packed = { e: string; v: number[]; u: Unit[]; c: number[]; x?: Record<string, number> };
export const pack = (b: Build): Packed => {
  const f = fresh(b.base).v, x: Record<string, number> = {};
  for (const k of Object.keys(K) as Key[]) if (K[k] >= SHARED && !near(b.v[K[k]], f[K[k]])) x[k] = +b.v[K[k]].toPrecision(6);
  return { e: S[b.base].name, v: b.v.slice(0, SHARED).map(x => +x.toPrecision(6)), u: b.u, c: b.cut, ...(Object.keys(x).length ? { x } : {}) };
};
export function clean(o: any): Build | null {
  const i = S.findIndex(s => s.name === o?.e);
  if (i < 0 || !Array.isArray(o.v) || o.v.length !== 27 || !Array.isArray(o.u) || !o.u.length || o.u.length > 16) return null;
  const f = fresh(i), c = cycleOf(S[i]);
  f.v = f.v.map((d, k) => { const s = SLIDERS.find(s => K[s.key] === k), x = k < SHARED ? +o.v[k] : +(o.x?.[s!.key] ?? d); return !isFinite(x) ? d : near(x, d) ? d : s ? clamp(s.whole ? Math.round(x) : x, s.min, s.max) : clamp(Math.round(x), 0, 2); });
  const u: Unit[] = o.u.slice(0, cylMax(f)).map((a: any): Unit => [clamp(+a?.[0] || 0, 0, c - .1), clamp(Math.round(+a?.[1] || 0), 0, 15), clamp(+a?.[2] || .5, .03, 3)]);
  if (JSON.stringify(u) !== JSON.stringify(f.u)) f.u = u;
  f.cut = (Array.isArray(o.c) ? o.c : []).map(Number).filter((n: number) => Number.isInteger(n) && n >= 0 && n < u.length);
  return f;
}
export const codeOf = (b: Build) => 'FO1.' + btoa(JSON.stringify(pack(b)));
export function fromCode(t: string): Build | null { try { return clean(JSON.parse(atob(t.trim().replace(/^FO1\./, '')))); } catch { return null; } }
