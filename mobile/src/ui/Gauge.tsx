// One round gauge. The face is drawn once; only the needle and the arc behind it move.
import { Canvas, Group, Path, Skia, Text as SkText, useFont } from '@shopify/react-native-skia';
import { Saira_600SemiBold } from '@expo-google-fonts/saira/600SemiBold';
import { memo, useMemo } from 'react';
import { View } from 'react-native';
import { SharedValue, useDerivedValue } from 'react-native-reanimated';
import { Txt, useColors } from './kit';

const R = 86, A1 = 2.3;                                                  // radius, and how far the scale runs either side of the top
const pt = (r: number, a: number) => `${(100 + r * Math.sin(a)).toFixed(1)} ${(100 - r * Math.cos(a)).toFixed(1)}`;
const arc = (r: number, a: number, b: number) => `M${pt(r, a)}A${r} ${r} 0 ${b - a > Math.PI ? 1 : 0} 1 ${pt(r, b)}`;
const svg = (d: string) => Skia.Path.MakeFromSVGString(d)!;
const FULL = svg(arc(R, -A1, A1)), NEEDLE = svg('M97 40L99 9H101L103 40Z');
export type Mark = { at: number; big: boolean; hot: boolean; text?: string };
export type Face = { marks: Mark[]; red?: number; green?: [number, number]; zero?: number };

export const Gauge = memo(function Gauge({ size, face, at, hot, value, unit, extra, foot, small, label }: { size: number; face: Face; at: SharedValue<number>; hot?: SharedValue<number>; value: string; unit: string; extra?: string; foot?: string; small?: boolean; label: string }) {
  const c = useColors(), k = size / 200, font = useFont(Saira_600SemiBold, 14.5), zero = face.zero ?? 0;
  const A = (p: number) => -A1 + 2 * A1 * Math.min(1, Math.max(0, p));
  const art = useMemo(() => {
    const line = (list: Mark[]) => svg(list.map(m => `M${pt(R - 13, A(m.at))}L${pt(R - (m.big ? 19 : 16), A(m.at))}`).join('') || 'M0 0');
    return {
      big: line(face.marks.filter(m => m.big && !m.hot)), little: line(face.marks.filter(m => !m.big && !m.hot)), hot: line(face.marks.filter(m => m.hot)),
      red: face.red !== undefined ? svg(arc(R, A(face.red), A1)) : null, green: face.green ? svg(arc(R - 9, A(face.green[0]), A(face.green[1]))) : null,
      zero: zero ? svg(`M${pt(R + 4, A(zero))}L${pt(R - 24, A(zero))}`) : null,
    };
  }, [face]);
  const from = useDerivedValue(() => Math.min(at.value, zero)), to = useDerivedValue(() => Math.max(at.value, zero));
  const turn = useDerivedValue(() => [{ rotate: -A1 + 2 * A1 * at.value }]), ink = c.ink, red = c.hot, color = useDerivedValue(() => hot?.value ? red : ink);
  return <View style={{ width: size, height: size * .86 }} accessible accessibilityRole="image" accessibilityLabel={`${label}: ${value} ${unit}`}>
    <Canvas style={{ position: 'absolute', width: size, height: size * .86 }} pointerEvents="none">
      <Group transform={[{ scale: k }]}>
        <Path path={FULL} style="stroke" strokeWidth={9} color={c.s2} />
        {art.red && <Path path={art.red} style="stroke" strokeWidth={9} color={c.hot} />}
        {art.green && <Path path={art.green} style="stroke" strokeWidth={7} color={c.go} />}
        <Path path={FULL} style="stroke" strokeWidth={9} color={color} start={from} end={to} />
        {art.zero && <Path path={art.zero} style="stroke" strokeWidth={4} color={c.ink} />}
        <Path path={art.big} style="stroke" strokeWidth={2.5} color={c.ink} /><Path path={art.little} style="stroke" strokeWidth={1.5} color={c.dim} /><Path path={art.hot} style="stroke" strokeWidth={2.5} color={c.hot} />
        {!small && font && face.marks.map(m => { if (!m.text) return null; const [x, y] = pt(R - 30, A(m.at)).split(' ').map(Number); return <SkText key={m.text} font={font} text={m.text} color={c.ink} x={x - font.measureText(m.text).width / 2} y={y + 5} />; })}
        <Group origin={{ x: 100, y: 100 }} transform={turn}><Path path={NEEDLE} color={c.hot} /></Group>
      </Group>
    </Canvas>
    <View style={{ position: 'absolute', top: size * (small ? .36 : .39), left: 0, right: 0, alignItems: 'center' }} pointerEvents="none">
      <Txt allowFontScaling={false} size={k * (small ? 47 : value.length > 4 ? 33 : value.length > 3 ? 38 : 41)} style={{ letterSpacing: -k, lineHeight: k * (small ? 50 : 44) }}>{value}</Txt>
      <Txt allowFontScaling={false} medium size={Math.max(12, k * (small ? 25 : 14))} color={c.dim} style={{ lineHeight: Math.max(14, k * (small ? 27 : 18)) }}>{unit}</Txt>
      {!small && !!extra && <Txt allowFontScaling={false} size={k * 15} style={{ lineHeight: k * 20 }}>{extra}</Txt>}
      {!small && !!foot && <Txt allowFontScaling={false} medium size={k * 13} color={c.dim} style={{ lineHeight: k * 17 }}>{foot}</Txt>}
    </View>
  </View>;
});
