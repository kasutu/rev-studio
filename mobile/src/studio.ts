// The running studio: which engine, what the pedals do, and the numbers on the dash. Screens read it with useStudio().
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { useSyncExternalStore } from 'react';
import { AccessibilityInfo } from 'react-native';
import { makeMutable } from 'react-native-reanimated';
import engine from '../modules/rev-engine/src';
import { Build, clamp, clean, copy, cycleOf, cylMax, cylWord, fresh, hasMod, isStock, K, MODS, near, pack, pattern, PATTERNS, S, setMod, setupOf, Slider, SLIDERS, Tab, toPos, toVal } from './engine';
import { GROUPS, nameOf } from './names';

export type Mode = 'rev' | 'auto' | 'paddle' | 'manual' | 'demo';
export type Saved = { name: string; b: Build };
export type Tone = '' | 'hot' | 'go';
export type Tile = { v: string; n: string; tone: Tone };
export type Sheet = null | 'engines' | 'save' | 'about' | { wav: string; sec: number };
const TILES = ['Nm', 'G-force', 'Slip %', 'Air %', 'Warm %', 'Shift s', '0–100', 'Best', 'Top', 'Max kW', 'Max Nm', 'Max bar'];
const LO = .88, HI = .97;                                                // measured: every engine pulls best to just before the limiter
const CMD = { pedals: 1, opts: 2, mic: 3, fire: 4, shift: 5, neutral: 6, gear: 7, power: 8, cold: 9, volume: 10 };
const EVENT = { tooFast: 1, refusedSpeed: 2, refusedClutch: 3, failed: 4, loaded: 5 };

const first = {
  loaded: false, started: false, on: false, b: { base: 0, v: [], u: [], cut: [] } as Build, stock: true, showStock: false, canUndo: false,
  mode: 'rev' as Mode, tune: false, tab: 'mods' as Tab, sheet: null as Sheet, saved: [] as Saved[], holding: false, recording: false,
  mix: { mic: 0, vol: .8, even: 1, blip: 1, real: 0, stick: 0 },
  say: '', tone: '' as Tone, rpm: 0, kmh: 0, bar: '0.0', kw: 0, db: '−48 dB', gear: 'N', gearTone: '' as Tone, lights: '......', firing: -1,
  tiles: TILES.map(n => ({ v: '–', n, tone: '' as Tone })) as Tile[],
  clutchIn: false, picking: false, lever: 0, bad: false, calm: false,
};
export type State = typeof first;
let st: State = first;
const subs = new Set<() => void>();
const put = (p: Partial<State>) => { let ch = false; for (const k in p) if (!Object.is(st[k as keyof State], p[k as keyof State])) ch = true; if (!ch) return; st = { ...st, ...p }; subs.forEach(f => f()); };
export const now = () => st;
export const useStudio = <T,>(pick: (s: State) => T): T => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f); }; }, () => pick(st), () => pick(st));

/** What moves every frame. The gauges read these without redrawing the screen. */
export const live = {
  rpm: makeMutable(0), speed: makeMutable(0), boost: makeMutable(0), hot: makeMutable(0),
  level: [makeMutable(0), makeMutable(0)], peak: [makeMutable(0), makeMutable(0)],
  gas: makeMutable(0), brake: makeMutable(0), clutch: makeMutable(0),
};
export const dialOf = (b: Build) => { const s = S[b.base]; return { rpmTop: b.v[K.redline] * 1.1, vTop: Math.ceil((s?.vmax || 200) * 1.08 / 20) * 20, barTop: Math.max(1, Math.ceil(b.v[K.boost] * 1.2 * 2) / 2) }; };

let T: number[] = new Array(33).fill(0);
let gas = 0, brake = 0, clutch = 0, latched = false, clutchOut = false, picked = false, clutchDownAt = 0, clutchWas = false;
let sayUntil = 0, sweep = 0, gearT = 0, dragging = false, nope = false, hist: string[] = [], best: Record<string, number> = {};
let blipT: any, pickT: any, saveT: any, badT: any;
const soft = (s: string) => /^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s;
const time = () => performance.now();
const spec = () => S[st.b.base];
const keep = (k: string, v: unknown) => { AsyncStorage.setItem(k, JSON.stringify(v)).catch(() => {}); };
export const buzz = (hard = false) => { (hard ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium) : Haptics.selectionAsync()).catch(() => {}); };
export const say = (s: string, ms = 3500, tone: Tone = '') => { sayUntil = time() + ms; put({ say: s, tone }); };
const send = (k: keyof typeof CMD, ...a: number[]) => { if (st.started) engine.command(CMD[k], a); };
const volume = () => engine.command(CMD.volume, [st.mix.vol * st.mix.vol * 1.6]);
const playing = () => st.showStock ? { ...fresh(st.b.base), cut: [] } : st.b;
const persist = () => { clearTimeout(saveT); saveT = setTimeout(() => keep('last', { b: pack(st.b), mix: st.mix }), 400); };
const set = (b: Build) => put({ b, stock: isStock(b), canUndo: hist.length > 0 });
const snap = () => { const j = JSON.stringify(st.b); if (hist.at(-1) !== j) { hist.push(j); if (hist.length > 60) hist.shift(); } };
const opts = () => send('opts', st.mode === 'auto' ? 1 : 0, 1, st.mode === 'manual' ? st.mix.real : 0, st.mode === 'demo' ? 1 : 0);

// ---------- starting up ----------
export async function boot() {
  await engine.ready;
  S.push(...JSON.parse(engine.specs()));
  const [last, saved, times, calm] = await Promise.all([...['last', 'saved', 'best'].map(k => AsyncStorage.getItem(k).then(x => x ? JSON.parse(x) : null).catch(() => null)), AccessibilityInfo.isReduceMotionEnabled().catch(() => false)]);
  AccessibilityInfo.addEventListener('reduceMotionChanged', calm => put({ calm }));
  best = times && typeof times === 'object' ? times : {};
  const mix = { ...first.mix };
  for (const k of Object.keys(mix) as (keyof typeof mix)[]) if (isFinite(last?.mix?.[k])) mix[k] = clamp(+last.mix[k], 0, k === 'mic' ? 2 : 1);
  const b = clean(last?.b) ?? fresh(S.findIndex(s => s.name === 'Supra Mk4 2JZ'));
  const mine = (Array.isArray(saved) ? saved : []).map((s: any) => ({ name: String(s?.name), b: clean(s?.b) })).filter((s): s is Saved => !!s.b);
  put({ mix, saved: mine, calm, loaded: true }); set(b);
  say('Press start, then the gas', 1e9);
  requestAnimationFrame(frame);
}
export function start() {
  if (st.started || !st.loaded) return;
  sayUntil = 0; if (!st.calm) sweep = time() + 1000;
  put({ started: true, say: '' });
  volume(); opts(); send('mic', st.mix.mic, st.mix.even); send('pedals', gas, brake, clutch);
  engine.load(setupOf(playing()), 0);
  engine.start().catch(() => say('The sound could not start', 1e9, 'hot'));
}
export function power() {
  if (!st.started) { start(); buzz(true); return; }
  send('power'); buzz(true); if (!T[18] && !st.calm) sweep = time() + 1000;
}

// ---------- pedals ----------
function pedals() {
  live.gas.value = gas; live.brake.value = brake; live.clutch.value = clutch;
  put({ clutchIn: clutch > .3, picking: st.mode === 'manual' && st.mix.stick === 1 && clutch > .5 && !clutchOut && !picked && !gas });
  if ((gas || brake) && st.mode === 'demo') setMode('rev');
  send('pedals', gas, brake, clutch);
}
export const setGas = (v: number, down = false) => {
  if (down) { clearTimeout(blipT); start(); if (st.started && T[11] !== undefined && !T[18] && loadedOnce && !(st.mode === 'manual' && st.mix.real)) send('power'); }
  gas = v; pedals();
};
export const gasUp = () => { if (!st.holding) setGas(0); };
export const setBrake = (v: number, down = false) => { if (down) start(); brake = v; pedals(); };
// Clutch: hold it, or tap it once and it lets itself out after you pick a gear.
export function clutchDown() { start(); clutchDownAt = time(); clutchWas = latched; clutchOut = latched = false; clutch = 1; if (!clutchWas) picked = false; sayUntil = 0; buzz(); pedals(); }
export const clutchMove = (dy: number) => { clutch = clamp(1.2 - dy / 90, 0, 1); pedals(); };
const letOut = () => { latched = false; clutchOut = true; pedals(); };
export function clutchUp(tap: boolean) { if (tap && time() - clutchDownAt < 250 && !clutchWas && clutch === 1) { latched = true; return; } letOut(); }
export function hold() { const holding = !st.holding; put({ holding }); if (!holding) { gas = 0; pedals(); } else say('Gas stays where you leave it'); }
/** A short stab of gas after a change, so you hear it without reaching for the pedal. */
function blip() {
  if (!st.mix.blip || !st.started || st.mode !== 'rev' || gas || brake || !T[18]) return;
  clearTimeout(blipT); gas = .8; pedals(); blipT = setTimeout(() => { gas = 0; pedals(); }, spec().prop ? 1500 : spec().diesel ? 650 : 380);
}

// ---------- gears ----------
export function setMode(mode: Mode, stick?: number) {
  const was = st.mode; if (stick !== undefined) { put({ mix: { ...st.mix, stick } }); persist(); }
  if (mode !== 'rev' && st.holding) { put({ holding: false }); gas = 0; }
  latched = clutchOut = picked = false; clutch = 0;
  put({ mode, ...(was === 'demo' || mode === 'rev' ? { lever: 0 } : {}) }); pedals();
  if (mode === 'rev') send('neutral'); opts(); if (mode === 'rev') send('neutral');
}
export function pickMode(m: Mode, stick?: number) {
  start(); buzz(); setMode(m, stick);
  say({ rev: 'Neutral: just rev it', auto: 'Automatic: hold the gas', paddle: 'Tap + and − to shift', manual: st.mix.stick ? 'Clutch in to pick a gear' : 'Clutch in, pull for 1st', demo: 'Sit back and listen' }[m]);
}
const gearNow = () => time() < gearT ? st.lever : T[8] || 0;
export function engage(q: number) {
  if (q === st.lever) return;
  start(); clearTimeout(pickT); nope = false; sayUntil = 0; gearT = time() + 900; put({ lever: q, bad: false }); buzz();
  send('pedals', gas, brake, clutch); send('gear', q, st.mix.stick ? 1 : 2);
}
export const leverDrag = (on: boolean) => { dragging = on; if (on) nope = false; };
export function pickedGear(ms = 170) { if (nope) return; clearTimeout(pickT); pickT = setTimeout(() => { picked = true; pedals(); if (latched) letOut(); }, ms); }
function refused(clutchNeeded: boolean) {
  nope = true; clearTimeout(pickT); put({ lever: T[8] || 0, bad: true }); clearTimeout(badT); badT = setTimeout(() => put({ bad: false }), 350);
  say(clutchNeeded ? st.mix.stick ? 'Press the clutch first' : 'Clutch in for 1st' : 'Too fast for that gear');
}
export function shift(d: 1 | -1) {
  if (spec().prop) return; start();
  if (st.mode === 'manual') {
    nope = false; const g = gearNow();
    if (!st.mix.stick && d < 0 && g === 1 && T[3] > 8) { say('Already in 1st'); return; }
    engage(clamp(g + d, 0, spec().gears)); return;
  }
  if (st.mode !== 'paddle') setMode('paddle');
  buzz(); send('shift', d);
}

// ---------- changing the engine ----------
export const ORDER = () => GROUPS.flatMap(g => g[2]).map(e => S.findIndex(s => s.name === e[0]));
export function choose(i: number, own?: Build) {
  snap(); const b = own ? copy(own) : fresh(i); put({ showStock: false }); set(b); persist(); peak = null;
  if (S[b.base].prop && st.mode !== 'rev' && st.mode !== 'demo') setMode('rev');
  if (st.started) { gas = st.holding ? gas : 0; pedals(); engine.load(setupOf(b), 0); } else start();
}
export const step = (d: number) => { const o = ORDER(), i = o.indexOf(st.b.base); buzz(); choose(o[(i + d + o.length) % o.length]); };
/** Changes a copy of the setup and lets the running engine follow. */
function change(f: (b: Build) => void, o: { undo?: boolean; blip?: boolean; say?: string } = {}) {
  if (o.undo !== false) snap();
  const b = copy(st.b); f(b); put({ showStock: false }); set(b); persist();
  if (st.started) engine.morph(setupOf(b)); else if (o.blip) start();
  if (o.say) say(o.say); if (o.blip) { buzz(); blip(); }
}
export const toggleMod = (i: number) => { const on = !hasMod(st.b, i); change(b => setMod(b, i, on), { blip: true, say: MODS[i][0] + (on ? ': ' + soft(MODS[i][1]) : ' off') }); };
export function dice() {
  const b = fresh(Math.floor(Math.random() * S.length));
  for (let k = 0, left = MODS.map((_, i) => i); k < 3; ++k) setMod(b, left.splice(Math.floor(Math.random() * left.length), 1)[0], true);
  buzz(); choose(0, b);
}
export const reset = () => change(b => Object.assign(b, fresh(b.base)), { blip: true, say: 'Back to stock' });
export function cylinders(d: number) {
  const n = st.b.u.length + d; if (n < 1 || n > cylMax(st.b)) return;
  change(b => { b.v[0] = clamp(b.v[0] * n / b.u.length, .05, 40); b.u = Array.from({ length: n }, (_, i) => b.u[i] ?? [0, 0, 1]); pattern(b, 0); }, { blip: true });
}
export const setPattern = (i: number) => change(b => pattern(b, i), { blip: true, say: PATTERNS[i][0] + ': ' + soft(PATTERNS[i][1]) });
export const retime = (i: number, deg: number, firstMove: boolean) => { const c = cycleOf(spec()), a = clamp(Math.round(deg / 5) * 5, 0, c - 5); if (firstMove) snap(); if (a !== st.b.u[i][0]) change(b => { b.u[i][0] = a; }, { undo: false }); };
export const cutCylinder = (i: number) => { const off = !st.b.cut.includes(i); change(b => { b.cut = off ? [...b.cut, i] : b.cut.filter(x => x !== i); }, { say: (off ? 'Cut ' : 'Back on: ') + cylWord(st.b, 1) + ' ' + (i + 1) }); buzz(); };
export const setKind = (k: 'blown' | 'bov', i: number) => change(b => { b.v[K[k]] = i; if (k === 'blown' && i && b.v[K.boost] < .1) b.v[K.boost] = i === 1 ? 1.2 : .7; }, { blip: true });
export const stockPos = (s: Slider) => clamp(toPos(s, fresh(st.b.base).v[K[s.key]]), 0, 1);
export function slide(s: Slider, p: number, firstMove: boolean) {
  p = clamp(p, 0, 1); const stock = fresh(st.b.base).v[K[s.key]], v = Math.abs(p - toPos(s, stock)) < .015 ? stock : toVal(s, p);
  if (firstMove) snap(); if (near(v, st.b.v[K[s.key]])) return;
  change(b => { b.v[K[s.key]] = v; }, { undo: false, say: s.name + ': ' + s.show(v) + (s.hint ? '. ' + s.hint : '') });
}
export const slideDone = () => blip();
export const sliderHome = (s: Slider) => { snap(); slide(s, stockPos(s), false); buzz(); blip(); };
export function undo() {
  const j = hist.pop(); if (!j) return; const b: Build = JSON.parse(j), same = b.base === st.b.base; put({ showStock: false }); set(b); persist(); buzz();
  if (st.started) { if (same) { engine.morph(setupOf(b)); blip(); } else engine.load(setupOf(b), 0); }
}
export function compare() { put({ showStock: !st.showStock }); if (st.started) engine.morph(setupOf(playing())); say(st.showStock ? 'This is stock' : 'This is yours'); buzz(); blip(); }
export function setMix(k: keyof State['mix'], v: number) {
  put({ mix: { ...st.mix, [k]: v } }); persist();
  if (k === 'vol') volume(); else { buzz(); if (k === 'mic' || k === 'even') send('mic', st.mix.mic, st.mix.even); else if (k === 'real') { opts(); say(v ? 'Manual can stall now' : 'It will not stall'); } else if (k === 'blip') blip(); }
}
export const coldStart = () => { buzz(true); if (!st.started) { start(); return; } if (st.mode === 'demo') setMode('rev'); send('cold'); };

// ---------- the rest ----------
export const open = (sheet: Sheet) => put({ sheet });
export const toggleTune = () => { buzz(); put({ tune: !st.tune }); };
export const setTab = (tab: Tab) => put({ tab });
const keepSaved = () => keep('saved', st.saved.map(s => ({ name: s.name, b: pack(s.b) })));
export const saveBuild = (name: string) => { put({ saved: [{ name: name.trim() || 'My ' + nameOf(spec().name), b: copy(st.b) }, ...st.saved], sheet: null }); keepSaved(); buzz(); say('Saved'); };
export const forget = (i: number) => { put({ saved: st.saved.filter((_, k) => k !== i) }); keepSaved(); };
export async function record() {
  if (!st.started) { start(); say('Starting. Tap again to record'); return; }
  buzz(true);
  if (!st.recording) { engine.record(); put({ recording: true }); say('Recording, up to 2 minutes'); return; }
  put({ recording: false }); const sec = T[35] ?? 0;
  try { const wav = await engine.saveRecording('engine.wav'); if (wav) put({ sheet: { wav, sec } }); else say('Nothing was recorded'); } catch { say('The recording could not be saved', 5000, 'hot'); }
}
export const clearPeaks = () => { peak = null; ran = 0; buzz(); say('Peaks cleared'); };

// ---------- every frame ----------
let last = 0, count = 0, phase = 0, loadedOnce = false, wasUp = false, tries = 0;
let shown = 0, sshown = 0, bshown = 0; const lvl = [-48, -48], top = [-48, -48], topT = [0, 0];
let peak: null | { k: number; w: number; n: number; b: number; g: number; d: number } = null, peakOf = '', peakT = 0, ran = 0, ranT = 0, limT = 0;
const signed = (v: number, n: number) => { const a = Math.abs(v).toFixed(n); return (v < 0 && +a ? '−' : '') + a; };
export const barPos = (v: number, topBar: number) => clamp((v + 1) / (topBar + 1), 0, 1);

function events(list: number[]) {
  for (const e of list) {
    if (e === EVENT.tooFast) say('Too fast for that gear');
    else if (e === EVENT.refusedSpeed || e === EVENT.refusedClutch) refused(e === EVENT.refusedClutch);
    else if (e === EVENT.loaded) loadedOnce = true;
    else if (e === EVENT.failed) {
      // That mix ran away. Step back to the last setup that played, or to stock if that one fails as well.
      const j = tries++ < 2 ? hist.pop() : undefined; const b: Build = j ? JSON.parse(j) : fresh(st.b.base);
      put({ showStock: false }); set(b); persist(); engine.load(setupOf(b), 0); say('That mix was too wild, going back');
    }
  }
}
function tiles(t: number, d: number[], on: boolean): Tile[] {
  const name = spec().name, blown = st.b.v[K.blown] > 0, out: Tile[] = [];
  if (name !== peakOf) { peakOf = name; peakT = t; peak = null; ran = 0; } if (t - peakT < 1200) peak = null;
  peak ??= { k: 0, w: 0, n: 0, b: 0, g: 0, d: d[31] };
  if (on) { peak.k = Math.max(peak.k, d[3]); peak.w = Math.max(peak.w, d[4]); peak.n = Math.max(peak.n, d[5]); peak.b = Math.max(peak.b, (d[6] - 1) * 1.013); peak.g = Math.max(peak.g, d[29]); }
  if (d[31] > 0 && d[31] !== peak.d) { peak.d = ran = d[31]; ranT = t; if (!best[name] || ran < best[name]) { best[name] = ran; keep('best', best); } say('0 to 100 in ' + ran.toFixed(2) + ' s'); }
  const slip = on && Math.abs(d[17] - d[16]) > .5 ? clamp(d[10] * 100, -100, 100) : 0; if (d[13]) limT = t; const lim = t - limT < 250 && on;
  const add = (v: string, n = TILES[out.length], tone: Tone = '') => { const w = st.tiles[out.length]; out.push(w.v === v && w.n === n && w.tone === tone ? w : { v, n, tone }); };
  add(on ? signed(Math.round(d[5]), 0) : '0', d[14] ? 'Launch' : lim ? 'Limiter' : undefined, d[14] ? 'go' : lim ? 'hot' : '');
  add(signed(on || d[3] > 1 ? d[29] : 0, 1)); add(signed(slip, 0), d[15] ? 'TC on' : undefined, Math.abs(slip) > 30 && d[3] > 1 ? 'hot' : '');
  add(on ? String(Math.round(d[27] * 100)) : '0'); add(on ? String(Math.round(clamp(d[28], 0, 1) * 100)) : '–'); add(d[32] > 0 ? d[32].toFixed(2) : '–');
  add(d[30] >= 0 && on ? d[30].toFixed(1) : ran ? ran.toFixed(2) : '–', undefined, d[30] < 0 && ran && t - ranT < 4000 ? 'go' : ''); add(best[name] ? best[name].toFixed(2) : '–');
  add(String(Math.round(peak.k))); add(String(Math.round(peak.w))); add(String(Math.round(peak.n))); if (blown) add(peak.b.toFixed(1)); else add(peak.g.toFixed(1), 'Max G');
  return out.every((x, i) => x === st.tiles[i]) ? st.tiles : out;
}
function frame() {
  requestAnimationFrame(frame);
  const t = time(), dt = Math.min(.1, (t - last) / 1000); last = t; ++count;
  if (st.started) { T = engine.poll(); if (T.length > 36) events(T.slice(36)); }
  const d = T, b = st.b, s = spec(), on = st.started && d[18] > 0, rpm = d[0], red = b.v[K.redline], top_ = dialOf(b), test = t < sweep, wave = Math.sin((1 - (sweep - t) / 1000) * Math.PI);
  if (on && rpm > b.v[K.idle] * .8 && count % 600 === 0) tries = 0;

  // needles: the lamp test on start sweeps them all once
  shown += (rpm / top_.rpmTop - shown) * Math.min(1, dt * 45); const f = clamp(test ? Math.max(shown, wave) : shown, 0, 1); live.rpm.value = f;
  live.hot.value = rpm > red * HI && !(d[13] && !st.calm && (t / 60 | 0) % 2) ? 1 : 0;
  sshown += (clamp(test ? f : d[3] / top_.vTop, 0, 1) - sshown) * Math.min(1, dt * 20); live.speed.value = sshown;
  bshown += ((on ? clamp((d[6] - 1) * 1.013, -1, top_.barTop) : 0) - bshown) * Math.min(1, dt * 12); live.boost.value = test ? f : barPos(bshown, top_.barTop);
  // sound meter, left over right, with a mark that holds the last peak
  for (let i = 0; i < 2; i++) {
    const db = st.started ? clamp(d[33 + i] ?? -48, -48, 0) : -48;
    lvl[i] = db > lvl[i] ? lvl[i] + (db - lvl[i]) * Math.min(1, dt * 40) : Math.max(db, lvl[i] - dt * 40);
    if (lvl[i] >= top[i]) { top[i] = lvl[i]; topT[i] = t; } else if (t - topT[i] > 900) top[i] = Math.max(lvl[i], top[i] - dt * 20);
    live.level[i].value = (lvl[i] + 48) / 48; live.peak[i].value = (top[i] + 48) / 48;
  }
  if (clutchOut) { clutch = Math.max(0, clutch - dt / .3); if (!clutch) clutchOut = false; pedals(); }

  // shift lights: six white, three green in the sweet spot, one red
  const q = test ? wave : rpm / red, n = q < LO ? clamp((q - .5) / (LO - .5), 0, 1) * 6 : q < HI ? 7 + Math.floor((q - LO) / (HI - LO) * 2) : 10, dark = !test && q >= HI && !st.calm && (t / 70 | 0) % 2;
  let lights = ''; for (let i = 0; i < 10; i++) lights += dark ? '.' : i < n - .5 ? (i > 8 ? 'z' : i > 5 ? 'g' : 'a') : i > 5 && i < 9 ? 's' : '.';
  // the firing order in slow motion, so the eye can follow
  const c = cycleOf(s), turn = s.kind === 2 ? 1080 : c; let firing = -1, near_ = 1e9;
  phase = (phase + Math.min(1, rpm / 300) * (30 + Math.min(300, rpm / 26)) * 6 * dt * (s.kind === 2 ? 1 : c / 720)) % turn;
  if (on && rpm > 30 && !st.calm) b.u.forEach((u, i) => { const a = (phase - u[0] + 2 * turn) % turn; if (a < near_ && !b.cut.includes(i)) { near_ = a; firing = i; } });
  put({ lights, firing });
  if (count % 4) return;

  const g = d[8] || 0, own = st.mode === 'paddle' || st.mode === 'manual', up = own && on && gas > .1 && g > 0 && g < s.gears && rpm > red * LO, late = up && rpm > red * HI, low = own && on && g > 1 && !up && rpm < red * .24 && gas > .4;
  if (up && !wasUp) buzz(); wasUp = up;
  const db = Math.round(Math.max(lvl[0], lvl[1]));
  const p: Partial<State> = { on, rpm: Math.round(rpm / 10) * 10, kmh: Math.round(d[3]), kw: Math.round(d[4]), bar: signed(Math.round(bshown * 10) / 10, 1), db: (db < 0 ? '−' : '') + Math.abs(db) + ' dB', gear: s.prop ? 'P' : g ? String(g) : 'N', gearTone: late ? 'hot' : up ? 'go' : '', tiles: tiles(t, d, on) };
  if (st.mode === 'manual' && !dragging && t > gearT && st.lever !== g) p.lever = g;
  if (st.recording && d[35] >= 120) record();
  put(p);
  if (t > sayUntil || up || low) {
    const slip = Math.abs(d[10]) > .3 && d[3] > 1, man = st.mode === 'manual', stick = st.mix.stick;
    put({ tone: late || low || d[13] || slip ? 'hot' : up ? 'go' : '',
      say: !st.started ? '' : late ? 'Shift up!' : up ? 'Sweet spot: shift to ' + (g + 1) : low ? 'Shift down to ' + (g - 1) : man && clutch > .5 ? (picked ? 'Let the clutch out' : stick ? 'Pick a gear' : g ? 'Pull for up, push for down' : 'Pull for 1st')
        : !loadedOnce ? 'Starting' : !d[18] ? (man && st.mix.real && g ? 'Stalled: clutch in, restart' : 'Engine off') : d[12] ? 'Starting' : d[14] ? 'Launch: let go of the brake' : d[13] ? 'Limiter' : slip ? (d[10] > 0 ? 'Wheelspin' : 'Wheels locking') : man && !g ? (stick ? 'Clutch in to pick a gear' : 'Clutch in, pull for 1st') : '' });
  }
}
/** For tests in a browser. */
if (typeof document !== 'undefined') (globalThis as any).__rev = () => ({ ...st, T });
export { SLIDERS };
