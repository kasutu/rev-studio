// Pedals and shifters. They read raw touches, so every thumb works at the same time.
import { Canvas, Path, Skia } from '@shopify/react-native-skia';
import { useMemo, useRef, useState } from 'react';
import { GestureResponderEvent, StyleProp, View, ViewStyle } from 'react-native';
import Animated, { SharedValue, useAnimatedStyle } from 'react-native-reanimated';
import { clamp, S } from '../engine';
import * as studio from '../studio';
import { live, useStudio } from '../studio';
import { Button, Txt, useColors } from './kit';

type P = { x: number; y: number; dx: number; dy: number; w: number; h: number };
/** Follows the first finger that lands on a view, whatever the others are doing. */
function useFinger(on: { down?: (p: P) => void; move?: (p: P) => void; up?: (p: P, lifted: boolean) => void }) {
  const f = useRef<{ id: string; x: number; y: number; px: number; py: number } | null>(null), box = useRef({ w: 1, h: 1 }), cb = useRef(on); cb.current = on;
  return useMemo(() => {
    const at = (t: { pageX: number; pageY: number }): P => { const s = f.current!, dx = t.pageX - s.px, dy = t.pageY - s.py; return { x: s.x + dx, y: s.y + dy, dx, dy, ...box.current }; };
    const mine = (e: GestureResponderEvent) => Array.from(e.nativeEvent.changedTouches).find(t => f.current && String(t.identifier) === f.current.id);
    const end = (lifted: boolean) => (e: GestureResponderEvent) => { const t = mine(e); if (!t) return; const p = at(t); f.current = null; cb.current.up?.(p, lifted); };
    return {
      onLayout: (e: { nativeEvent: { layout: { width: number; height: number } } }) => { box.current = { w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height }; },
      onTouchStart: (e: GestureResponderEvent) => { if (f.current) return; const t = e.nativeEvent.changedTouches[0] ?? e.nativeEvent, web = t.locationY === undefined ? (e.currentTarget as unknown as HTMLElement).getBoundingClientRect() : null;
        f.current = { id: String(t.identifier), x: web ? t.pageX - web.left : t.locationX, y: web ? t.pageY - web.top : t.locationY, px: t.pageX, py: t.pageY }; cb.current.down?.(at(t)); },
      onTouchMove: (e: GestureResponderEvent) => { const t = mine(e); if (t) cb.current.move?.(at(t)); },
      onTouchEnd: end(true), onTouchCancel: end(false),
    };
  }, []);
}

function Pad({ name, value, fill, ink, on, style, finger, press }: { name: string; value: SharedValue<number>; fill: string; ink: string; on: boolean; style?: StyleProp<ViewStyle>; finger: ReturnType<typeof useFinger>; press: (down: boolean) => void }) {
  const c = useColors(), level = useAnimatedStyle(() => ({ height: `${value.value * 100}%` as const }));
  return <View {...finger} accessible accessibilityRole="button" accessibilityLabel={name} accessibilityActions={[{ name: 'activate' }]} onAccessibilityAction={() => { press(true); setTimeout(() => press(false), 900); }} style={[{ flex: 1, borderRadius: 18, backgroundColor: c.s1, overflow: 'hidden', alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 12 }, style]}>
    <View pointerEvents="none" style={{ position: 'absolute', inset: 0, justifyContent: 'flex-end' }}><Animated.View style={[{ backgroundColor: fill }, level]} /></View>
    <Txt pointerEvents="none" color={on ? ink : c.ink}>{name}</Txt></View>;
}
const reach = (p: P) => clamp((p.h - p.y) / (p.h * .75), .08, 1);
function Gas({ flex }: { flex: number }) {
  const c = useColors(), [on, set] = useState(false);
  const finger = useFinger({ down: p => { set(true); studio.setGas(reach(p), true); }, move: p => studio.setGas(reach(p)), up: () => { set(false); studio.gasUp(); } }), held = useStudio(s => s.holding);
  return <Pad name="Gas" value={live.gas} fill={c.hot} ink={c.onhot} on={on || held} style={{ flex }} finger={finger} press={d => d ? studio.setGas(1, true) : studio.gasUp()} />;
}
function Brake({ flex }: { flex: number }) {
  const c = useColors(), at = (p: P) => clamp(.75 - p.dy / 110, 0, 1), finger = useFinger({ down: p => studio.setBrake(at(p), true), move: p => studio.setBrake(at(p)), up: () => studio.setBrake(0) });
  return <Pad name="Brake" value={live.brake} fill={c.s2} ink={c.ink} on={false} style={{ flex }} finger={finger} press={d => studio.setBrake(d ? .8 : 0, d)} />;
}
function Clutch({ flex }: { flex: number }) {
  const c = useColors(), on = useStudio(s => s.clutchIn), finger = useFinger({ down: studio.clutchDown, move: p => studio.clutchMove(p.dy), up: (_, lifted) => studio.clutchUp(lifted) });
  return <Pad name="Clutch" value={live.clutch} fill={c.ink} ink={c.bg} on={on} style={{ flex }} finger={finger} press={d => d ? studio.clutchDown() : studio.clutchUp(false)} />;
}
function Paddle({ d }: { d: 1 | -1 }) {
  const c = useColors(), [on, set] = useState(false), finger = useFinger({ down: () => { set(true); studio.shift(d); }, up: () => set(false) });
  return <View {...finger} accessible accessibilityRole="button" accessibilityLabel={d > 0 ? 'Gear up' : 'Gear down'} accessibilityActions={[{ name: 'activate' }]} onAccessibilityAction={() => studio.shift(d)} style={{ flex: 1, borderRadius: 18, backgroundColor: on ? c.s2 : c.s1, alignItems: 'center', justifyContent: 'center' }}><Txt pointerEvents="none" size={30} style={{ lineHeight: 34 }}>{d > 0 ? '+' : '−'}</Txt></View>;
}
/** Sequential, rally style: pull back for up, push forward for down. One gear per throw. A tap on either end works too. */
function Stick() {
  const c = useColors(), [y, setY] = useState(0), lever = useStudio(s => s.lever), bad = useStudio(s => s.bad), t = useRef({ armed: true, hit: false }).current;
  const go = (d: 1 | -1) => { t.hit = true; studio.shift(d); };
  const finger = useFinger({
    down: () => { t.armed = true; t.hit = false; },
    move: p => { const m = Math.max(30, p.h / 2 - 31), v = clamp(p.dy, -m, m); setY(v); if (t.armed && Math.abs(v) > 24) { t.armed = false; go(v > 0 ? 1 : -1); } else if (Math.abs(v) < 10) t.armed = true; },
    up: (p, lifted) => { if (lifted && !t.hit) { const d = p.y < p.h / 2 ? -1 : 1; go(d); setY(d * 26); setTimeout(() => setY(0), 110); } else setY(0); if (t.hit) studio.pickedGear(380); },
  });
  return <View {...finger} accessible accessibilityLabel={'Gear stick, ' + (lever || 'neutral')} accessibilityRole="adjustable" accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={e => go(e.nativeEvent.actionName === 'increment' ? 1 : -1)} style={{ flex: 1.15, borderRadius: 18, backgroundColor: c.s1, alignItems: 'center', justifyContent: 'space-between', paddingVertical: 7 }}>
    <Txt pointerEvents="none" size={14} color={c.dim}>− push</Txt><View pointerEvents="none" style={{ position: 'absolute', top: '24%', bottom: '24%', width: 8, borderRadius: 4, backgroundColor: c.s2 }} /><Txt pointerEvents="none" size={14} color={c.dim}>+ pull</Txt>
    <View pointerEvents="none" style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' }}><View style={{ width: 58, height: 58, borderRadius: 29, backgroundColor: bad ? c.hot : c.ink, alignItems: 'center', justifyContent: 'center', transform: [{ translateY: y }] }}><Txt allowFontScaling={false} size={25} color={bad ? c.onhot : c.bg}>{lever || 'N'}</Txt></View></View>
  </View>;
}
/** H-pattern: tap a gear, or drag through neutral like the real thing. */
function Gate({ flex }: { flex: number }) {
  const c = useColors(), n = useStudio(s => S[s.b.base].gears), lever = useStudio(s => s.lever), bad = useStudio(s => s.bad), [box, setBox] = useState({ w: 0, h: 0 }), col = useRef(0);
  const cols = Math.ceil(n / 2), grid = (w: number, h: number) => { const m = Math.min(34, w / cols / 2); return { x: (i: number) => cols === 1 ? w / 2 : m + (w - 2 * m) * i / (cols - 1), y: [26, h / 2, h - 26] }; };
  const slot = (g: ReturnType<typeof grid>, q: number) => q ? [g.x((q - 1) >> 1), g.y[q % 2 ? 0 : 2]] : [g.x(Math.min(1, cols - 1) / (cols > 2 ? 1 : 2)), g.y[1]];
  const at = (p: P, first: boolean) => {
    const g = grid(p.w, p.h), lane = Math.abs(p.y - g.y[1]) < p.h * .15, gap = cols > 1 ? g.x(1) - g.x(0) : 99; let best = 0;
    for (let i = 1; i < cols; i++) if (Math.abs(g.x(i) - p.x) < Math.abs(g.x(best) - p.x)) best = i;
    if (first || lane || Math.abs(p.x - g.x(col.current)) > gap * .7) col.current = best;
    const q = lane ? 0 : col.current * 2 + (p.y < g.y[1] ? 1 : 2); if (q <= n) studio.engage(q);
  };
  const finger = useFinger({ down: p => { studio.leverDrag(true); at(p, true); }, move: p => at(p, false), up: (_, lifted) => { studio.leverDrag(false); if (lifted) studio.pickedGear(); } });
  const g = grid(box.w, box.h), [kx, ky] = slot(g, lever), r = Math.min(24, box.w / cols / 2 + 2);
  const path = useMemo(() => { let d = `M${g.x(0)} ${g.y[1]}H${g.x(cols - 1)}`; for (let q = 1; q <= n; q++) { const [x, y] = slot(g, q); d += `M${x} ${g.y[1]}V${y}`; } return Skia.Path.MakeFromSVGString(d); }, [box.w, box.h, n]);
  return <View {...finger} onLayout={e => { finger.onLayout(e); const { width, height } = e.nativeEvent.layout; setBox({ w: width, h: height }); }} accessibilityLabel="Gear lever" style={{ flex, borderRadius: 18, backgroundColor: c.s1 }}>
    {box.w > 0 && <View pointerEvents="none" style={{ position: 'absolute', inset: 0 }}><Canvas style={{ flex: 1 }}>{path && <Path path={path} style="stroke" strokeWidth={7} strokeCap="round" color={c.s2} />}</Canvas>
      {Array.from({ length: n }, (_, i) => { const [x, y] = slot(g, i + 1); return <View key={i} style={{ position: 'absolute', left: x - 13, top: y - 13, width: 26, height: 26, backgroundColor: c.s1, alignItems: 'center', justifyContent: 'center' }}><Txt allowFontScaling={false} color={c.dim}>{i + 1}</Txt></View>; })}
      <View style={{ position: 'absolute', left: kx - r, top: ky - r, width: 2 * r, height: 2 * r, borderRadius: r, backgroundColor: bad ? c.hot : c.ink, alignItems: 'center', justifyContent: 'center' }}><Txt allowFontScaling={false} size={19} color={bad ? c.onhot : c.bg}>{lever || 'N'}</Txt></View></View>}
  </View>;
}

export function Dock({ height }: { height?: number }) {
  const mode = useStudio(s => s.mode), seq = useStudio(s => s.mix.stick === 0), picking = useStudio(s => s.picking), held = useStudio(s => s.holding), man = mode === 'manual', drive = man || mode === 'auto' || mode === 'paddle';
  return <View style={{ flexDirection: 'row', gap: 8, height, flex: height ? undefined : 1 }}>
    {!drive && <Button label={held ? 'Let go of the gas' : 'Hold the gas'} on={held} text={held ? 'Let\ngo' : 'Hold\ngas'} onPress={studio.hold} style={{ width: 74, borderRadius: 18 }} />}
    {man && <Clutch flex={seq ? .8 : 1} />}
    {drive && <Brake flex={man && seq ? .8 : 1} />}
    {mode === 'paddle' && <View style={{ flex: 1, gap: 8 }}><Paddle d={1} /><Paddle d={-1} /></View>}
    {man && seq && <Stick />}
    {man && picking ? <Gate flex={2.1} /> : <Gas flex={man ? seq ? 1.6 : 2.1 : mode === 'auto' ? 1.7 : mode === 'paddle' ? 1.5 : 1} />}
  </View>;
}
