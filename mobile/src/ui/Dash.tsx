import { Canvas, Group, Path, rect, Skia } from '@shopify/react-native-skia';
import { memo, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { SharedValue, useDerivedValue } from 'react-native-reanimated';
import { Build, K, numbersOf, S } from '../engine';
import { badgeOf, nameOf } from '../names';
import * as studio from '../studio';
import { live, now, ORDER, useStudio } from '../studio';
import { Face, Gauge, Mark } from './Gauge';
import { Button, Choice, Icon, Txt, useColors } from './kit';

export const Badge = ({ text, on }: { text: string; on?: boolean }) => { const c = useColors(); return !text ? null : <View style={{ minWidth: 34, height: 22, borderRadius: 7, paddingHorizontal: 6, backgroundColor: on ? c.bg : c.s2, alignItems: 'center', justifyContent: 'center' }}><Txt allowFontScaling={false} size={13}>{text}</Txt></View>; };

export function Top({ short }: { short?: boolean }) {
  const c = useColors(), base = useStudio(s => s.b.base), text = useStudio(s => s.say), tone = useStudio(s => s.tone), h = short ? 46 : 52, name = S[base].name, all = ORDER();
  const side = { width: h, height: h, borderRadius: 14 } as const;
  return <View style={{ flexDirection: 'row', gap: 8 }}>
    <Button label="Previous engine" onPress={() => studio.step(-1)} style={side}><Icon name="prev" color={c.ink} /></Button>
    <Pressable onPress={() => studio.open('engines')} accessibilityRole="button" accessibilityLabel={`${nameOf(name)}. All engines`} style={({ pressed }) => ({ flex: 1, height: h, borderRadius: 14, backgroundColor: pressed ? c.s2 : c.s1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 })}>
      <Txt size={short ? 17 : 19} numberOfLines={1} style={{ lineHeight: 23 }}>{nameOf(name)}</Txt>
      <View style={{ height: 22, maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: 8 }} accessibilityLiveRegion="polite">
        {text ? <Txt size={14} numberOfLines={1} style={{ flexShrink: 1 }} color={tone === 'hot' ? c.hot : tone === 'go' ? c.go : c.ink}>{text}</Txt> : <><Txt medium size={13} color={c.dim}>{all.indexOf(base) + 1} of {all.length}</Txt><Badge text={badgeOf(name)} /></>}
      </View>
    </Pressable>
    <Button label="Next engine" onPress={() => studio.step(1)} style={side}><Icon name="next" color={c.ink} /></Button>
  </View>;
}

export function ShiftLights() {
  const c = useColors(), lights = useStudio(s => s.lights);
  const color = { a: c.ink, g: c.go, z: c.hot } as Record<string, string>;
  return <View style={{ flexDirection: 'row', gap: 5, height: 12, marginHorizontal: 2 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    {[...lights].map((l, i) => <View key={i} style={{ flex: 1, borderRadius: 6, backgroundColor: color[l] ?? c.s2, borderWidth: l === 's' ? 2 : 0, borderColor: c.go }} />)}
  </View>;
}

const nice = (list: number[], ok: (k: number) => boolean, or: number) => list.find(ok) ?? or;
function rpmFace(b: Build, lo: number, hi: number): [Face, string] {
  const red = b.v[K.redline], top = red * 1.1, st = nice([250, 500, 1000, 2000, 4000], k => top / k <= 9, 5000), marks: Mark[] = [];
  for (let i = 0; i * st / 2 <= top; i++) { const v = i * st / 2, big = i % 2 === 0; marks.push({ at: v / top, big, hot: v >= red, text: big ? String(st >= 1000 ? v / 1000 : v / 100) : undefined }); }
  return [{ marks, red: red / top, green: S[b.base].prop ? undefined : [red * lo / top, red * Math.max(lo + .01, hi) / top] }, st >= 1000 ? '× 1000' : '× 100'];
}
function speedFace(top: number): Face {
  const st = nice([10, 20, 40, 50, 60], k => top / k <= 6.6, 60), marks: Mark[] = [];
  for (let i = 0; i * st / 2 <= top; i++) marks.push({ at: i * st / 2 / top, big: i % 2 === 0, hot: false, text: i % 2 ? undefined : String(i * st / 2) });
  return { marks };
}
function boostFace(set: number, top: number): Face {
  const marks: Mark[] = []; for (let v = -1; v <= top + .01; v += .5) marks.push({ at: studio.barPos(v, top), big: v % 1 === 0, hot: v > set + .01 });
  return { marks, red: studio.barPos(set * 1.06, top), zero: studio.barPos(0, top) };
}
function Rpm({ size, small }: { size: number; small?: boolean }) { const b = useStudio(s => s.b), v = useStudio(s => s.rpm), kw = useStudio(s => s.kw), lo = useStudio(s => s.mix.lo), hi = useStudio(s => s.mix.hi), [face, foot] = useMemo(() => rpmFace(b, lo, hi), [b.base, b.v[K.redline], lo, hi]); return <Gauge label="Rev counter" size={size} small={small} face={face} at={live.rpm} hot={live.hot} value={String(v)} unit="rpm" extra={kw + ' kW'} foot={foot} />; }
function Speed({ size, small }: { size: number; small?: boolean }) { const b = useStudio(s => s.b), v = useStudio(s => s.kmh), kw = useStudio(s => s.kw), top = studio.dialOf(b).vTop, face = useMemo(() => speedFace(top), [top]); return <Gauge label="Speedometer" size={size} small={small} face={face} at={live.speed} value={String(v)} unit="km/h" extra={kw + ' kW'} />; }
function Boost({ size }: { size: number }) { const set = useStudio(s => s.b.v[K.boost]), v = useStudio(s => s.bar), top = studio.dialOf(now().b).barTop, face = useMemo(() => boostFace(set, top), [set, top]); return <Gauge label="Boost" size={size} small face={face} at={live.boost} value={v} unit="bar" />; }
function Gear({ size, row, style }: { size: number; row?: boolean; style?: object }) {
  const c = useColors(), g = useStudio(s => s.gear), tone = useStudio(s => s.gearTone), n = useStudio(studio.gearsOf), ink = tone === 'go' ? c.ongo : tone === 'hot' ? c.onhot : c.ink;
  return <View accessible accessibilityLabel={'Gear ' + (g === 'N' ? 'neutral' : g === 'R' ? 'reverse' : g)} style={[{ backgroundColor: tone === 'go' ? c.go : tone === 'hot' ? c.hot : c.s1, borderRadius: 20, alignItems: 'center', justifyContent: 'center', flexDirection: row ? 'row' : 'column', gap: row ? 9 : 0 }, style]}>
    <Txt allowFontScaling={false} size={size} color={ink} style={{ lineHeight: size * 1.02 }}>{g}</Txt>{g !== 'P' && <Txt allowFontScaling={false} medium size={14} color={tone ? ink : c.dim}>of {n}</Txt>}
  </View>;
}

/** Speed is the big dial, except in Rev, where the car stands still. */
export function Cluster({ flat }: { flat?: boolean }) {
  const [box, setBox] = useState({ w: 0, h: 0 }), rev = useStudio(s => s.mode === 'rev'), blown = useStudio(s => s.b.v[K.blown] > 0), { w, h } = box;
  const Big = rev ? Rpm : Speed, Small = rev ? Speed : Rpm, small = blown ? 2 : 1;
  let body = null;
  if (w && flat) {
    const gap = 8, big = Math.min((w - gap * (small + 1)) * (blown ? .33 : .42), h / .86), little = Math.min((w - gap * (small + 1) - big) * (blown ? .37 : .56), h / .86), gear = w - big - little * small - gap * (small + 1);
    body = <><Big size={big} small={big < 150} /><Gear size={Math.min(gear * .8, big * .5)} style={{ width: gear, height: Math.min(h, big * .86) }} /><Small size={little} small />{blown && <Boost size={little} />}</>;
  } else if (w) {
    const big = Math.min(w * .62, h / .86), col = w - big - 12, tall = Math.min(h, Math.max(big * .86, Math.min(col, 170) * .86 * small + 84)), gear = Math.min(blown ? tall * .24 : tall * .45, 130);
    const little = Math.min(col, (tall - gear - 6 * small) / small / .86);
    body = <><Big size={big} /><View style={{ width: col, height: tall, alignItems: 'center', justifyContent: 'space-between' }}><Gear size={Math.min(gear * .8, 84)} row style={{ width: col, height: gear }} /><Small size={little} small />{blown && <Boost size={little} />}</View></>;
  }
  return <View onLayout={e => { const { width, height } = e.nativeEvent.layout; if (Math.abs(width - w) > 1 || Math.abs(height - h) > 1) setBox({ w: width, h: height }); }} style={{ flex: flat ? undefined : 1, height: flat ? 96 : undefined, minHeight: 0 }}>
    <View style={{ position: 'absolute', inset: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>{body}</View></View>;
}

export function FiringOrder() {
  const c = useColors(), b = useStudio(s => s.b), at = useStudio(s => s.firing), num = useMemo(() => numbersOf(b), [b]), list = useMemo(() => b.u.map((_, i) => i).sort((x, y) => b.u[x][0] - b.u[y][0]), [b]), many = list.length > 12;
  if (list.length < 2) return null;
  return <View accessible accessibilityRole="image" accessibilityLabel={'Firing order ' + list.map(i => num[i]).join(' ')} style={{ flexDirection: 'row', justifyContent: 'center', gap: many ? 2 : 4 }}>
    {list.map(i => <View key={i} style={{ flex: 1, maxWidth: 46, height: 30, borderRadius: 9, backgroundColor: i === at ? c.ink : c.s1, alignItems: 'center', justifyContent: 'center', opacity: b.cut.includes(i) ? .35 : 1 }}><Txt allowFontScaling={false} size={many ? 13 : 16} color={i === at ? c.bg : c.dim}>{num[i]}</Txt></View>)}
  </View>;
}

export const Cell = memo(function Cell({ t, width, faint }: { t: studio.Tile; width: `${number}%`; faint?: string }) {
  const c = useColors(), ink = t.tone === 'go' ? c.ongo : t.tone === 'hot' ? c.onhot : null;
  return <View style={{ width, height: 36, borderRadius: 9, backgroundColor: t.tone === 'go' ? c.go : t.tone === 'hot' ? c.hot : c.s1, alignItems: 'center', justifyContent: 'center' }}>
    <Txt allowFontScaling={false} size={16} color={ink ?? faint ?? c.ink} style={{ lineHeight: 17 }}>{t.v}</Txt><Txt allowFontScaling={false} medium size={12.5} numberOfLines={1} color={ink ?? c.dim} style={{ lineHeight: 15, letterSpacing: -.2 }}>{t.n}</Txt></View>;
});
export function Numbers({ wide = false }: { wide?: boolean }) {
  const tiles = useStudio(s => s.tiles);
  return <Pressable onPress={studio.clearPeaks} accessibilityRole="button" accessibilityLabel="Live numbers. Tap to clear the peaks" style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 4 }}>{tiles.map((t, i) => <Cell key={i} t={t} width={wide ? '7.6%' : '16%'} />)}</Pressable>;
}

const N = 32;
function Row({ y, w, h, level, peak }: { y: number; w: number; h: number; level: SharedValue<number>; peak: SharedValue<number> }) {
  const c = useColors(), s = w / N;
  const cells = useMemo(() => { const part = (a: number, b: number) => { let d = ''; for (let i = a; i < b; i++) d += `M${i * s} ${y}h${s - 2}v${h}h${2 - s}z`; return Skia.Path.MakeFromSVGString(d)!; }; return { all: part(0, N), ink: part(0, 18), go: part(18, 29), hot: part(29, N) }; }, [y, s, h]);
  const lit = useDerivedValue(() => rect(0, y, Math.floor(level.value * N + .7) * s, h)), hold = useDerivedValue(() => { const k = Math.round(peak.value * N) - 1; return rect(k * s, y, k > 0 ? s : 0, h); });
  const paint = <><Path path={cells.ink} color={c.ink} /><Path path={cells.go} color={c.go} /><Path path={cells.hot} color={c.hot} /></>;
  return <><Path path={cells.all} color={c.s2} /><Group clip={lit}>{paint}</Group><Group clip={hold}>{paint}</Group></>;
}
export function Meter({ tight }: { tight?: boolean }) {
  const c = useColors(), db = useStudio(s => s.db), [w, setW] = useState(0);
  return <View accessible accessibilityLabel={'Sound level ' + db} style={{ flex: 1, height: 44, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
    <Icon name="sound" color={c.dim} size={20} />
    <View style={{ flex: 1, height: 18 }} onLayout={e => setW(e.nativeEvent.layout.width)}>{w > 0 && <Canvas style={{ width: w, height: 18 }} pointerEvents="none"><Row y={0} w={w} h={8} level={live.level[0]} peak={live.peak[0]} /><Row y={10} w={w} h={8} level={live.level[1]} peak={live.peak[1]} /></Canvas>}</View>
    {!tight && <Txt allowFontScaling={false} size={14} style={{ width: 52, textAlign: 'right' }}>{db}</Txt>}
  </View>;
}

const MODES: [string, studio.Mode, number?][] = [['Rev', 'rev'], ['Auto', 'auto'], ['Paddle', 'paddle'], ['Seq', 'manual', 0], ['H-gate', 'manual', 1], ['Demo', 'demo']];
export function Modes() {
  const c = useColors(), on = useStudio(s => s.on), mode = useStudio(s => s.mode), stick = useStudio(s => s.mix.stick), prop = useStudio(s => !!S[s.b.base].prop), drag = useStudio(s => s.drag), list = drag ? MODES.filter(m => studio.drives(m[1])) : MODES;
  return <View style={{ flexDirection: 'row', gap: 8 }}>
    <Button label={on ? 'Stop engine' : 'Start engine'} onPress={studio.power} style={{ width: 46, height: 46, borderRadius: 14, backgroundColor: on ? c.s1 : c.hot }}><Icon name="power" color={on ? c.hot : c.onhot} /></Button>
    <Choice label="Driving mode" options={list.map(m => m[0])} value={list.findIndex(m => m[1] === mode && (m[2] === undefined || m[2] === stick))} onPick={i => studio.pickMode(list[i][1], list[i][2])} off={i => prop && studio.drives(list[i][1])} />
  </View>;
}

export function Tools({ tune }: { tune: boolean }) {
  const c = useColors(), stock = useStudio(s => s.stock), show = useStudio(s => s.showStock), canUndo = useStudio(s => s.canUndo), rec = useStudio(s => s.recording), joy = useStudio(s => s.mix.joy === 1), prop = useStudio(s => !!S[s.b.base].prop), b = { width: 44, height: 44, backgroundColor: 'transparent' } as const;
  if (!tune) return <View style={{ flexDirection: 'row', gap: 6 }}>
    <Button label={joy ? 'Use pedals' : 'Use a joystick'} onPress={() => { studio.setMix('joy', joy ? 0 : 1); studio.say(joy ? 'Pedals' : 'Joystick: up is gas, right is brake'); }} style={{ width: 44 }}><Icon name={joy ? 'pedals' : 'joy'} color={c.ink} /></Button>
    <Button label="Drag strip" off={prop} onPress={studio.openStrip} style={{ flexDirection: 'row', gap: 5, paddingHorizontal: 11 }}><Icon name="flag" size={19} color={c.ink} /><Txt>Drag</Txt></Button>
    <Button label="Tune the engine" onPress={studio.toggleTune} style={{ flexDirection: 'row', gap: 6, paddingHorizontal: 11 }}><Icon name="tune" size={20} color={c.ink} /><Txt>Tune</Txt></Button></View>;
  return <View style={{ flexDirection: 'row', alignItems: 'center' }}>
    {(!stock || show) && <Button label="Compare with stock" text="Stock" size={14} on={show} onPress={studio.compare} style={{ paddingHorizontal: 10, backgroundColor: show ? c.ink : 'transparent' }} />}
    <Button label="Undo" off={!canUndo} onPress={studio.undo} style={b}><Icon name="undo" color={c.ink} /></Button>
    <Button label="Save and share" onPress={() => studio.open('save')} style={b}><Icon name="save" color={c.ink} /></Button>
    <Button label={rec ? 'Stop recording' : 'Record'} onPress={studio.record} style={[b, rec && { backgroundColor: c.hot }]}><View style={{ width: 13, height: 13, borderRadius: rec ? 2 : 7, backgroundColor: rec ? c.onhot : c.hot }} /></Button>
    <Button label="Close tuning" on onPress={studio.toggleTune} style={{ width: 44, marginLeft: 4 }}><Icon name="tune" color={c.bg} /></Button>
  </View>;
}
