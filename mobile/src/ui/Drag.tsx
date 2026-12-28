// The drag strip: a Christmas tree, how far down the track you are, and the time slip.
import { useState } from 'react';
import { TextInput, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, withTiming } from 'react-native-reanimated';
import * as studio from '../studio';
import { EIGHTH, live, QUARTER, THOUSAND, useStudio } from '../studio';
import { Cell } from './Dash';
import { Button, Choice, Icon, Txt, useColors } from './kit';

export const DISTANCES: [number, string, string][] = [[EIGHTH, '201 m', '1/8 mile'], [THOUSAND, '305 m', '1000 ft'], [QUARTER, '402 m', '1/4 mile'], [1000, '1000 m', 'Standing km']];
const AMBER = '#ffb000';
/** Two rows of small stage lights, three ambers, green and red, as on a real strip. */
export function Tree({ wide }: { wide?: boolean }) {
  const c = useColors(), t = useStudio(s => s.tree), foul = useStudio(s => s.foul), pro = useStudio(s => s.mix.start === 2), [h, setH] = useState(0);
  const gap = 4, big = Math.max(12, Math.min(44, (h - 16 - 6 * gap) / 6.1)), small = big * .55, amber = (n: number) => pro ? t === 5 : t === n;
  const bulb = (key: string, d: number, on: boolean, color: string) => <View key={key} style={{ width: d, height: d, borderRadius: d / 2, backgroundColor: on ? color : c.s2 }} />;
  const name = foul ? 'Red light' : t === 0 ? 'Off' : t === 1 ? 'Pre-stage' : t === 2 ? 'Staged' : t < 6 ? 'Amber' : 'Green';
  return <View onLayout={e => setH(e.nativeEvent.layout.height)} accessible accessibilityRole="image" accessibilityLabel={'Starting lights: ' + name} style={{ width: wide ? 76 : 70, alignSelf: 'stretch', borderRadius: 18, backgroundColor: c.s1, alignItems: 'center', justifyContent: 'center', gap }}>
    {h > 0 && <>{[1, 2].map(k => <View key={k} style={{ flexDirection: 'row', gap: 5 }}>{bulb('a', small, t >= k && t < 6, AMBER)}{bulb('b', small, t >= k && t < 6, AMBER)}</View>)}
      {[3, 4, 5].map(k => bulb('y' + k, big, amber(k), AMBER))}{bulb('g', big, t >= 6 && !foul, c.go)}{bulb('r', big, foul, c.hot)}</>}
  </View>;
}
/** The Formula 1 start: one board, five lights. They go red a second apart, then all out. Folded away until the driver is ready, and again after the start. */
export function Gantry({ short, gap }: { short?: boolean; gap: number }) {
  const t = useStudio(s => s.tree), foul = useStudio(s => s.foul), [w, setW] = useState(0), lit = t >= 3 && t < 6 && !foul ? Math.round((t - 3) * 10) + 1 : 0, d = Math.min(short ? 40 : 54, (w - 60) / 5), high = short ? 56 : 78;
  const up = useStudio(s => s.board), still = useReducedMotion(), fold = useAnimatedStyle(() => { const to = (v: number) => withTiming(v, { duration: still ? 0 : 260 }); return { height: to(up ? high : 0), marginBottom: to(up ? 0 : -gap), opacity: to(up ? 1 : 0) }; });
  return <Animated.View onLayout={e => setW(e.nativeEvent.layout.width)} accessibilityElementsHidden={!up} importantForAccessibility={up ? 'yes' : 'no-hide-descendants'} accessible={up} accessibilityRole="image" accessibilityLabel={foul ? 'Jump start' : lit ? `${lit} red lights` : t >= 6 ? 'Lights out' : 'Starting lights off'} style={[{ borderRadius: 18, backgroundColor: '#000', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-evenly', overflow: 'hidden' }, fold]}>
    {w > 0 && [1, 2, 3, 4, 5].map(n => <View key={n} style={{ width: d, height: d, borderRadius: d / 2, backgroundColor: n <= lit ? '#ff1a12' : '#26282a' }} />)}
  </Animated.View>;
}
export function Track() {
  const c = useColors(), far = useAnimatedStyle(() => ({ width: `${live.track.value * 100}%` as const }));
  return <View style={{ height: 10, borderRadius: 5, backgroundColor: c.s2, overflow: 'hidden' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><Animated.View style={[{ height: 10, borderRadius: 5, backgroundColor: c.ink }, far]} /></View>;
}
export function Slip() {
  const c = useColors(), slip = useStudio(s => s.slip);
  return <View accessibilityLabel="Time slip" style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 4 }}>{slip.map(t => <Cell key={t.n} t={t.v ? t : { ...t, v: '–' }} width="24.2%" faint={!t.v ? c.s2 : undefined} />)}</View>;
}
export function StripBar() {
  const c = useColors(), dist = useStudio(s => s.mix.dist), done = useStudio(s => s.tree === 7 || s.foul), ready = useStudio(s => s.ready), d = DISTANCES.find(x => Math.abs(x[0] - dist) < .5);
  return <View style={{ flexDirection: 'row', gap: 8 }}>
    <Button label="Distance and lights" onPress={() => studio.open('distance')} style={{ flex: 1.2 }}><Txt numberOfLines={1}>{d ? `${d[1]}, ${d[2]}` : Math.round(dist) + ' m'}</Txt></Button>
    <Button label={done ? 'Race again' : ready ? 'Back to the line' : 'I’m ready'} on={done || !ready} tone={c.go} ink={c.ongo} onPress={() => { if (!ready && !done) { studio.ready(); return; } studio.buzz(); studio.stage(); }} style={{ flex: 1 }} />
    <Button label="Leave the drag strip" onPress={studio.leaveStrip} style={{ width: 46 }}><Icon name="close" color={c.ink} /></Button>
  </View>;
}
export function DistanceBody() {
  const c = useColors(), dist = useStudio(s => s.mix.dist), start = useStudio(s => s.mix.start), beep = useStudio(s => s.mix.beep), at = DISTANCES.findIndex(x => Math.abs(x[0] - dist) < .5), [own, setOwn] = useState(at < 0 ? String(Math.round(dist)) : ''), m = parseFloat(own.replace(',', '.'));
  return <View style={{ gap: 16, padding: 4, paddingBottom: 16 }}>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{DISTANCES.map(([d, a, b], i) => <Button key={a} label={`${a}, ${b}`} on={i === at} onPress={() => { studio.setDistance(d); studio.open(null); }} style={{ width: '48.5%', minHeight: 58, borderRadius: 14 }}>
      <Txt size={18} color={i === at ? c.bg : c.ink}>{a}</Txt><Txt medium size={14} color={i === at ? c.bg : c.dim}>{b}</Txt></Button>)}</View>
    <View style={{ gap: 6 }}><Txt>Your own distance, in metres</Txt><View style={{ flexDirection: 'row', gap: 8 }}>
      <TextInput value={own} onChangeText={t => setOwn(t.replace(/[^\d.,]/g, '').slice(0, 6))} keyboardType="decimal-pad" inputMode="decimal" placeholder="10 to 5000" placeholderTextColor={c.dim} accessibilityLabel="Your own distance, in metres" style={{ flex: 1, height: 48, borderRadius: 12, borderWidth: 2, borderColor: c.s2, paddingHorizontal: 12, fontSize: 16, color: c.ink, fontFamily: 'Saira_500Medium' }} />
      <Button label="Set" on off={!(m >= 10 && m <= 5000)} onPress={() => { studio.setDistance(m); studio.open(null); }} style={{ paddingHorizontal: 22, minHeight: 48 }} /></View></View>
    <View style={{ gap: 6 }}><Txt>Lights</Txt><View style={{ flexDirection: 'row' }}><Choice label="Lights" options={['F1', 'One by one', 'All at once']} value={start} onPick={studio.setTree} /></View>
      <Txt medium size={14} color={c.dim} style={{ lineHeight: 19 }}>{['Formula 1: five red lights, one a second. Go when they all go out, 0.2 to 3 s later.', 'Drag tree: an amber every half second, then green.', 'Pro drag tree: three ambers together, green 0.4 s later.'][start]}</Txt></View>
    {start === 0 && <View style={{ gap: 6 }}><Txt>Beeps</Txt><View style={{ flexDirection: 'row' }}><Choice label="Beeps" options={['Off', 'On']} value={beep} onPick={v => { studio.setMix('beep', v); studio.stage(); }} /></View></View>}
  </View>;
}
