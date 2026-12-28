import { useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, ScrollView, ScrollViewInstance, View } from 'react-native';
import { clamp, cycleOf, cylWord, hasMod, K, MODS, near, numbersOf, PATTERNS, S, Slider, SLIDERS, TABS, toPos, fresh } from '../engine';
import * as studio from '../studio';
import { now, useStudio } from '../studio';
import { Button, Choice, Txt, useColors } from './kit';

/** Drag sideways to change, double-tap to put it back. Up and down still scrolls the list. */
function Bar({ name, at, home, text, changed, onSlide, onDone, onHome }: { name: string; at: number; home: number; text: string; changed: boolean; onSlide: (p: number, first: boolean) => void; onDone: () => void; onHome: () => void }) {
  const c = useColors(), cb = useRef({ at, onSlide, onDone, onHome }), w = useRef(1), g = useRef({ from: 0, moved: false, tapped: 0 }).current; cb.current = { at, onSlide, onDone, onHome };
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true, onMoveShouldSetPanResponder: (_, m) => Math.abs(m.dx) > 5 && Math.abs(m.dx) > Math.abs(m.dy),
    onPanResponderTerminationRequest: () => !g.moved,
    onPanResponderGrant: () => { g.from = cb.current.at; g.moved = false; },
    onPanResponderMove: (_, m) => { if (!g.moved && Math.abs(m.dx) < 5) return; const first = !g.moved; g.moved = true; cb.current.onSlide(g.from + (m.dx - 5 * Math.sign(m.dx)) / w.current, first); },
    onPanResponderRelease: () => { if (g.moved) { g.tapped = 0; cb.current.onDone(); return; } const t = Date.now(); if (t - g.tapped < 400) { g.tapped = 0; cb.current.onHome(); } else g.tapped = t; },
    onPanResponderTerminate: () => { if (g.moved) cb.current.onDone(); },
  }), []);
  return <View {...pan.panHandlers} onLayout={e => { w.current = e.nativeEvent.layout.width || 1; }} accessible accessibilityRole="adjustable" accessibilityLabel={name} accessibilityValue={{ text }} accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
    onAccessibilityAction={e => { onSlide(at + (e.nativeEvent.actionName === 'increment' ? .05 : -.05), true); onDone(); }}
    style={{ width: '49%', height: 46, borderRadius: 12, overflow: 'hidden', backgroundColor: c.s1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 11 }}>
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${at * 100}%`, backgroundColor: changed ? c.hot : c.s2, opacity: changed ? .38 : 1 }} />
    <View pointerEvents="none" style={{ position: 'absolute', left: `${home * 99}%`, bottom: 0, width: 2, height: 7, backgroundColor: c.dim }} />
    <Txt pointerEvents="none" medium size={14} numberOfLines={1} style={{ flexShrink: 1 }}>{name}</Txt><Txt pointerEvents="none" size={14} numberOfLines={1}>{text}</Txt>
  </View>;
}
function SliderBar({ s }: { s: Slider }) {
  const v = useStudio(x => x.b.v[K[s.key]]), base = useStudio(x => x.b.base);
  return <Bar name={s.name} at={clamp(toPos(s, v), 0, 1)} home={studio.stockPos(s)} text={s.show(v)} changed={!near(v, fresh(base).v[K[s.key]])} onSlide={(p, f) => studio.slide(s, p, f)} onDone={studio.slideDone} onHome={() => studio.sliderHome(s)} />;
}
const Wrap = ({ children }: { children: React.ReactNode }) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 6 }}>{children}</View>;
function Count({ s }: { s: Slider }) {
  const c = useColors(), v = useStudio(x => x.b.v[K[s.key]]), base = useStudio(x => x.b.base), to = (d: number) => studio.nudge(s, d);
  return <View style={{ width: '49%', height: 46, borderRadius: 12, backgroundColor: c.s1, flexDirection: 'row', alignItems: 'center' }}>
    <Button label={'Fewer: ' + s.name} text="−" size={22} off={v <= s.min} onPress={() => to(-1)} style={{ width: 40, backgroundColor: 'transparent' }} /><View style={{ flex: 1, alignItems: 'center' }}><Txt size={14} numberOfLines={1} color={near(v, fresh(base).v[K[s.key]]) ? c.ink : c.hot}>{s.show(v)} {s.name.toLowerCase()}</Txt></View><Button label={'More: ' + s.name} text="+" size={22} off={v >= s.max} onPress={() => to(1)} style={{ width: 40, backgroundColor: 'transparent' }} /></View>;
}
const Bars = ({ tab, more = false }: { tab: string; more?: boolean }) => { const b = useStudio(s => s.b); return <>{SLIDERS.filter(s => s.tab === tab && !s.more === !more && (!s.when || s.when(b))).map(s => s.whole ? <Count key={s.key} s={s} /> : <SliderBar key={s.key} s={s} />)}</>; };
/** The finer points of a tab, out of the way until asked for. */
function More({ tab }: { tab: string }) {
  const [open, set] = useState(false);
  return open ? <Wrap><Bars tab={tab} more /></Wrap> : <Button label="More settings" line onPress={() => set(true)} style={{ minHeight: 46 }} />;
}
const Option = ({ name, children }: { name: string; children: React.ReactNode }) => <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Txt style={{ width: 78 }}>{name}</Txt>{children}</View>;
const Note = ({ children }: { children: string }) => { const c = useColors(); return <Txt medium color={c.dim} style={{ lineHeight: 20, marginHorizontal: 2 }}>{children}</Txt>; };

function Mods() {
  const c = useColors(), b = useStudio(s => s.b), stock = useStudio(s => s.stock), cell = { width: '32.3%', minHeight: 46 } as const;
  return <>{!!S[b.base].flap && <Note>This engine is a loose flap, so most mods barely change it.</Note>}<Wrap>
    {MODS.map((m, i) => <Button key={m[0]} label={m[0]} size={14.5} on={hasMod(b, i)} tone={c.hot} ink={c.onhot} onPress={() => studio.toggleMod(i)} style={cell} />)}
    <Button label="Surprise me" line onPress={studio.dice} style={cell} /><Button label="Reset all" line off={stock} onPress={studio.reset} style={cell} /><View style={{ width: '32.3%' }} />
  </Wrap></>;
}
function Cylinders() {
  const c = useColors(), b = useStudio(s => s.b), [w, setW] = useState(0), n = b.u.length, cycle = cycleOf(S[b.base]), num = numbersOf(b), banks = [...new Set(b.u.map(u => u[1]))].sort((x, y) => x - y), two = banks.length === 2, X = (d: number) => 16 + (w - 32) * d / cycle;
  const Y = (i: number) => two ? b.u[i][1] === banks[0] ? 20 : 54 : n > 8 ? i % 2 ? 54 : 20 : 37;
  const t = useRef({ i: -1, from: 0, moved: false, w: 0, cycle: 720 }).current; t.w = w; t.cycle = cycle; const spot = useRef({ X, Y }); spot.current = { X, Y };
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true, onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: e => { const { locationX: x, locationY: y } = e.nativeEvent, u = now().b.u; let best = 40; t.i = -1; t.moved = false; u.forEach((k, i) => { const d = Math.hypot(spot.current.X(k[0]) - x, spot.current.Y(i) - y); if (d < best) { best = d; t.i = i; } }); if (t.i >= 0) t.from = u[t.i][0]; },
    onPanResponderMove: (_, m) => { if (t.i < 0 || (!t.moved && Math.abs(m.dx) < 6)) return; const first = !t.moved; t.moved = true; studio.retime(t.i, t.from + m.dx / (t.w - 32) * t.cycle, first); },
    onPanResponderRelease: () => { if (t.i >= 0) t.moved ? studio.slideDone() : studio.cutCylinder(t.i); },
  }), []);
  return <>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Button label={'Fewer ' + cylWord(b, 2)} text="−" size={22} onPress={() => studio.cylinders(-1)} style={{ width: 46 }} /><Txt style={{ minWidth: 104, textAlign: 'center' }}>{n} {cylWord(b, n)}</Txt><Button label={'More ' + cylWord(b, 2)} text="+" size={22} onPress={() => studio.cylinders(1)} style={{ width: 46 }} />
      <Txt medium size={13} color={c.dim} style={{ flex: 1, textAlign: 'right', lineHeight: 16 }}>Drag to retime, tap to cut</Txt></View>
    <View {...pan.panHandlers} onLayout={e => setW(e.nativeEvent.layout.width)} style={{ height: 88 }} accessibilityLabel="Firing order">
      {w > 0 && <View pointerEvents="none" style={{ position: 'absolute', inset: 0 }}>
        {[0, 1, 2, 3, 4].map(i => <View key={i} style={{ position: 'absolute', left: X(cycle * i / 4), top: 4, width: 1, height: 66, backgroundColor: c.s2 }} />)}
        {[0, 1, 2, 3, 4].map(i => <Txt key={i} medium size={12} allowFontScaling={false} color={c.dim} style={{ position: 'absolute', top: 72, width: 44, left: i === 4 ? w - 60 : X(cycle * i / 4) - (i ? 22 : 0), textAlign: i === 4 ? 'right' : i ? 'center' : 'left' }}>{cycle * i / 4}°</Txt>)}
        {b.u.map((u, i) => <View key={i} style={{ position: 'absolute', left: X(u[0]) - 13, top: Y(i) - 13, width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: b.cut.includes(i) ? c.dim : two && u[1] !== banks[0] ? c.hot : c.ink }}><Txt allowFontScaling={false} size={13} color={c.bg}>{num[i]}</Txt></View>)}
      </View>}</View>
    <Wrap>{PATTERNS.map((p, i) => <Button key={p[0]} label={p[0]} size={14.5} onPress={() => studio.setPattern(i)} style={{ width: '32.3%', minHeight: 46 }} />)}</Wrap>
  </>;
}
function BoostTab() {
  const type = useStudio(s => s.b.v[K.blown]), valve = useStudio(s => s.b.v[K.bov]);
  return <><Option name="Type"><Choice label="Type" options={['None', 'Turbo', 'Blower']} value={type} onPick={i => studio.setKind('blown', i)} /></Option>
    {type === 1 && <Option name="Lift-off"><Choice label="Lift-off" options={['Nothing', 'Blow-off', 'Flutter']} value={valve} onPick={i => studio.setKind('bov', i)} /></Option>}
    {type ? <><Wrap><Bars tab="boost" /></Wrap><More tab="boost" /></> : <Note>Add a turbo for whistle and whoosh, or a blower for whine.</Note>}</>;
}
type Mix = ReturnType<typeof now>['mix'];
const useMix = () => {
  const mix = useStudio(s => s.mix);
  return {
    mix, pick: (name: string, key: keyof Mix, options: string[]) => <Option name={name}><Choice label={name} options={options} value={mix[key]} onPick={i => studio.setMix(key, i)} /></Option>,
    bar: (name: string, key: keyof Mix, min: number, max: number, home: number, show: (x: number) => string) => <Bar name={name} at={clamp((mix[key] - min) / (max - min), 0, 1)} home={(home - min) / (max - min)} text={show(mix[key])} changed={!near(mix[key], home)} onSlide={p => studio.setMix(key, min + (max - min) * clamp(p, 0, 1))} onDone={() => {}} onHome={() => studio.setMix(key, home)} />,
  };
};
const pct = (x: number) => Math.round(x * 100) + '%';
function DriveTab() {
  const { pick, bar } = useMix();
  return <><Wrap><Bars tab="drive" />{bar('Shift light', 'lo', .5, .98, .88, pct)}{bar('Shift now', 'hi', .6, 1, .97, pct)}{bar('Clutch let-out', 'let', .05, 1.5, .3, x => x.toFixed(2) + ' s')}</Wrap>
    {pick('Controls', 'joy', ['Pedals', 'Joystick'])}{pick('Traction', 'tc', ['No help', 'Control on'])}{pick('Stalling', 'real', ['Off', 'On'])}</>;
}
function MixTab() {
  const { mix, pick } = useMix();
  return <>{pick('Listen', 'mic', ['Outside', 'Engine', 'Cabin'])}
    <Wrap><Bar name="Volume" at={mix.vol} home={.8} text={Math.round(mix.vol * 100) + '%'} changed={false} onSlide={p => studio.setMix('vol', clamp(p, 0, 1))} onDone={() => {}} onHome={() => studio.setMix('vol', .8)} /><Bars tab="mix" /></Wrap>
    {pick('Loudness', 'even', ['Natural', 'Evened out'])}{pick('Auto rev', 'blip', ['Off', 'After changes'])}<More tab="mix" />
    <Wrap><Button label="Cold start" onPress={studio.coldStart} style={{ width: '49%' }} /><Button label="About" onPress={() => studio.open('about')} style={{ width: '49%' }} /></Wrap>
    <Note>Drag a bar to change it, double-tap to put it back.</Note></>;
}

export function Tune() {
  const c = useColors(), tab = useStudio(s => s.tab), list = useRef<ScrollViewInstance>(null);
  useEffect(() => { list.current?.scrollTo({ y: 0, animated: false }); }, [tab]);
  return <View style={{ flex: 1, minHeight: 0 }}>
    <View style={{ flexDirection: 'row' }} accessibilityRole="tablist">{TABS.map(([k, name]) => <Button key={k} role="tab" label={name} on={false} onPress={() => studio.setTab(k)} style={{ flexGrow: 1, minHeight: 42, borderRadius: 0, paddingHorizontal: 1, backgroundColor: 'transparent', borderBottomWidth: 2, borderColor: tab === k ? c.hot : 'transparent' }}><Txt size={14} maxFontSizeMultiplier={1.05} numberOfLines={1} color={tab === k ? c.ink : c.dim} style={{ letterSpacing: -.2 }}>{name}</Txt></Button>)}</View>
    <ScrollView ref={list} style={{ flex: 1 }} contentContainerStyle={{ paddingVertical: 8, gap: 6 }} showsVerticalScrollIndicator={false}>
      {tab === 'mods' ? <Mods /> : tab === 'fire' ? <Cylinders /> : tab === 'boost' ? <BoostTab /> : tab === 'mix' ? <MixTab /> : tab === 'drive' ? <DriveTab /> : <><Wrap><Bars tab={tab} /></Wrap><More key={tab} tab={tab} /></>}
    </ScrollView></View>;
}
