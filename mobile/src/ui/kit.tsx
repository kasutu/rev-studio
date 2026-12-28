// Colours, text and small parts shared by every screen.
import { Canvas, Group, Path, Skia } from '@shopify/react-native-skia';
import { ReactNode, useMemo } from 'react';
import { ColorValue, Platform, Pressable, StyleProp, StyleSheet, Text as RNText, TextProps, useColorScheme, View, ViewStyle } from 'react-native';

const dark = { bg: '#0e0f10', s1: '#1c1e20', s2: '#383c3f', ink: '#f4f5f5', dim: '#a3a9ad', hot: '#ff4a42', onhot: '#180403', go: '#35d483', ongo: '#03180b' };
const light: typeof dark = { bg: '#eff1f1', s1: '#ffffff', s2: '#d3d8da', ink: '#101112', dim: '#565c60', hot: '#d4202a', onhot: '#ffffff', go: '#0a7f42', ongo: '#ffffff' };
export type Colors = typeof dark;
export const useColors = () => useColorScheme() === 'light' ? light : dark;

export function Txt({ size = 15, color, medium, style, ...p }: TextProps & { size?: number; color?: ColorValue; medium?: boolean }) {
  const c = useColors(), line = StyleSheet.flatten(style)?.lineHeight, over = Platform.OS === 'ios' && line ? (size * 1.574 - line) / 2 : 0;
  // iOS lifts and clips text whose lines are tighter than the font's own. One line keeps its natural height and pulls its neighbours in.
  const one = p.allowFontScaling === false || p.numberOfLines === 1;
  return <RNText maxFontSizeMultiplier={1.15} {...p} style={[{ fontFamily: medium ? 'Saira_500Medium' : 'Saira_600SemiBold', fontSize: size, color: color ?? c.ink, fontVariant: ['tabular-nums'], includeFontPadding: false }, over > .5 && !one && { transform: [{ translateY: over }] }, style, over > .5 && one && { lineHeight: size * 1.574, marginVertical: -over }]} />;
}

const ICONS = {
  flag: 'M5 21V4M5 4h14l-3 4.500 3 4.500H5', joy: 'M12 12m-8.500 0a8.500 8.500 0 1 0 17 0a8.500 8.500 0 1 0-17 0M12 12m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0', pedals: 'M5 5h4v12H5zM14 5h5v14h-5z',
  prev: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', close: 'M6 6l12 12M18 6L6 18', undo: 'M9 5L4 10l5 5M4 10h10a6 6 0 010 11h-3', save: 'M6 3h12v18l-6-5-6 5z',
  power: 'M12 3v9M6.5 6.5a8 8 0 1011 0', sound: 'M3 9v5h3.5L11 18V5L6.5 9zM14 9a4 4 0 010 5', tune: 'M4 7h9M19 7h1M4 17h1M11 17h9M13.4 7a2.6 2.6 0 105.2 0a2.6 2.6 0 10-5.2 0M5.4 17a2.6 2.6 0 105.2 0a2.6 2.6 0 10-5.2 0',
};
export function Icon({ name, color, size = 22 }: { name: keyof typeof ICONS; color: string; size?: number }) {
  const path = useMemo(() => Skia.Path.MakeFromSVGString(ICONS[name])!, [name]);
  return <Canvas style={{ width: size, height: size }} pointerEvents="none"><Group transform={[{ scale: size / 24 }]}><Path path={path} style="stroke" strokeWidth={1.9} strokeCap="round" strokeJoin="round" color={color} /></Group></Canvas>;
}

type Btn = { onPress: () => void; label: string; children?: ReactNode; text?: string; size?: number; on?: boolean; off?: boolean; tone?: string; ink?: string; line?: boolean; style?: StyleProp<ViewStyle>; role?: 'button' | 'tab' };
export function Button({ onPress, label, children, text, size = 15, on, off, tone, ink, line, style, role = 'button' }: Btn) {
  const c = useColors();
  return <Pressable onPress={onPress} disabled={off} accessibilityRole={role} accessibilityLabel={label} accessibilityState={{ selected: on, disabled: off }} hitSlop={2}
    style={({ pressed }) => [{ minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, backgroundColor: line ? 'transparent' : on ? tone ?? c.ink : pressed ? c.s2 : c.s1, borderWidth: line ? 1.5 : 0, borderColor: c.s2, opacity: off ? .4 : 1 }, style]}>
    {children ?? <Txt size={size} color={on ? ink ?? c.bg : c.ink} style={{ textAlign: 'center', lineHeight: Math.round(size * 1.12) }}>{text ?? label}</Txt>}
  </Pressable>;
}

/** A row of choices, one of them on. */
export function Choice({ options, value, onPick, label, size = 15, off, style }: { options: string[]; value: number; onPick: (i: number) => void; label: string; size?: number; off?: (i: number) => boolean; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  return <View accessibilityLabel={label} style={[{ flexDirection: 'row', backgroundColor: c.s1, borderRadius: 14, padding: 3, flex: 1 }, style]}>
    {options.map((o, i) => <Button key={o} label={o} on={i === value} off={off?.(i)} onPress={() => onPick(i)} style={{ flexGrow: 1, flexShrink: 1, minHeight: 40, borderRadius: 11, paddingHorizontal: 2 }}>
      <Txt size={size} numberOfLines={1} color={i === value ? c.bg : c.dim}>{o}</Txt></Button>)}
  </View>;
}
