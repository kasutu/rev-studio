import * as Sharing from 'expo-sharing';
import { ReactNode, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, ScrollViewInstance, Share, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { codeOf, fromCode, S } from '../engine';
import { LICENCES } from '../licences';
import { badgeOf, GROUPS, nameOf } from '../names';
import * as studio from '../studio';
import { now, useStudio } from '../studio';
import { Badge } from './Dash';
import { DistanceBody } from './Drag';
import { Button, Icon, Txt, useColors } from './kit';

const close = () => studio.open(null);
function Frame({ title, children }: { title: string; children: ReactNode }) {
  const c = useColors(), pad = useSafeAreaInsets(), calm = useStudio(s => s.calm);
  return <Modal transparent animationType={calm ? 'none' : 'slide'} onRequestClose={close} supportedOrientations={['portrait', 'landscape']} statusBarTranslucent navigationBarTranslucent>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, justifyContent: 'flex-end', paddingTop: pad.top + 24 }}>
      <Pressable accessibilityLabel="Close" onPress={close} style={{ position: 'absolute', inset: 0, backgroundColor: '#0000008c' }} />
      <View style={{ backgroundColor: c.bg, borderTopLeftRadius: 22, borderTopRightRadius: 22, maxHeight: '100%', width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 12, paddingBottom: pad.bottom + 8 }} accessibilityViewIsModal>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 10, paddingLeft: 4 }}><Txt size={20} accessibilityRole="header">{title}</Txt><Button label="Close" onPress={close} style={{ width: 46, height: 46, backgroundColor: 'transparent' }}><Icon name="close" color={c.ink} /></Button></View>
        {children}
      </View></KeyboardAvoidingView></Modal>;
}

function Line({ title, sub, badge, on, onPress, children }: { title: string; sub: string; badge: string; on: boolean; onPress: () => void; children?: ReactNode }) {
  const c = useColors();
  return <View style={{ flexDirection: 'row', gap: 6, marginBottom: 6 }}>
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} style={({ pressed }) => ({ flex: 1, minHeight: 62, borderRadius: 14, paddingVertical: 9, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: on ? c.ink : pressed ? c.s2 : c.s1 })}>
      <View style={{ flex: 1 }}><Txt size={17} color={on ? c.bg : c.ink}>{title}</Txt><Txt medium size={14} color={on ? c.bg : c.dim} style={{ lineHeight: 18 }}>{sub}</Txt></View>
      <View style={on && { backgroundColor: c.bg, borderRadius: 7 }}><Badge text={badge} on={on} /></View></Pressable>{children}</View>;
}
function Engines() {
  const c = useColors(), base = useStudio(s => s.b.base), saved = useStudio(s => s.saved), list = useRef<ScrollViewInstance>(null), at = useRef<number[]>([]), tall = useRef(0), placed = useRef(false), [near, setNear] = useState(0);
  const groups: [string, string, ReactNode][] = [
    ...(saved.length ? [['My builds', 'Mine', saved.map((s, i) => <Line key={i} title={s.name} sub={'Built on ' + nameOf(S[s.b.base].name)} badge={badgeOf(S[s.b.base].name)} on={false} onPress={() => { close(); studio.choose(0, s.b); }}><Button label={'Delete ' + s.name} onPress={() => studio.forget(i)} style={{ width: 52, height: '100%' }}><Icon name="close" color={c.dim} size={18} /></Button></Line>)] as [string, string, ReactNode]] : []),
    ...GROUPS.map(([title, short, all]): [string, string, ReactNode] => [title, short, all.map(([id, , badge, blurb]) => { const i = S.findIndex(s => s.name === id); return i < 0 ? null : <Line key={id} title={nameOf(id)} sub={blurb} badge={badge} on={i === base} onPress={() => { close(); studio.choose(i); }} />; })])];
  const here = GROUPS.findIndex(g => g[2].some(e => e[0] === S[base].name)) + (saved.length ? 1 : 0);
  const chips = useRef<ScrollViewInstance>(null), chipAt = useRef<number[]>([]);
  useEffect(() => { chips.current?.scrollTo({ x: Math.max(0, (chipAt.current[near] ?? 0) - 60), animated: false }); }, [near]);
  return <Frame title="Pick an engine">
    <ScrollView ref={chips} horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={{ gap: 6, paddingBottom: 10 }}>{groups.map((g, i) => <View key={g[0]} onLayout={e => { chipAt.current[i] = e.nativeEvent.layout.x; }}><Button label={g[1]} on={i === near} onPress={() => { list.current?.scrollTo({ y: at.current[i] ?? 0, animated: !now().calm }); }} style={{ paddingHorizontal: 14 }} /></View>)}</ScrollView>
    <ScrollView ref={list} style={{ flexShrink: 1 }} scrollEventThrottle={50} onLayout={e => { tall.current = e.nativeEvent.layout.height; }}
      onScroll={e => { const { contentOffset: { y }, contentSize } = e.nativeEvent; let k = 0; at.current.forEach((v, i) => { if (v <= y + 60) k = i; }); setNear(y + tall.current > contentSize.height - 4 && y > 10 ? groups.length - 1 : k); }}>
      {groups.map(([title, , body], i) => <View key={title} onLayout={e => { at.current[i] = e.nativeEvent.layout.y; if (i === here && !placed.current) { placed.current = true; if (here) list.current?.scrollTo({ y: e.nativeEvent.layout.y, animated: false }); } }}><Txt color={c.dim} style={{ marginTop: i ? 14 : 2, marginBottom: 6, marginLeft: 4 }} accessibilityRole="header">{title}</Txt>{body}</View>)}
    </ScrollView></Frame>;
}

function Field({ value, onChange, hint, label, action, onAction }: { value: string; onChange: (t: string) => void; hint?: string; label: string; action: string; onAction: () => void }) {
  const c = useColors();
  return <View style={{ gap: 6 }}><Txt>{label}</Txt><View style={{ flexDirection: 'row', gap: 8 }}><TextInput value={value} onChangeText={onChange} placeholder={hint} placeholderTextColor={c.dim} accessibilityLabel={label} autoCorrect={false} autoCapitalize="none" style={{ flex: 1, height: 48, borderRadius: 12, borderWidth: 2, borderColor: c.s2, paddingHorizontal: 12, fontSize: 16, color: c.ink, fontFamily: 'Saira_500Medium' }} /><Button label={action} on onPress={onAction} style={{ paddingHorizontal: 18, minHeight: 48 }} /></View></View>;
}
function Save() {
  const c = useColors(), [name, setName] = useState('My ' + nameOf(S[now().b.base].name)), [code, setCode] = useState(''), [msg, setMsg] = useState('');
  return <Frame title="Save and share"><ScrollView keyboardShouldPersistTaps="handled" style={{ flexShrink: 1 }} contentContainerStyle={{ gap: 18, padding: 4, paddingBottom: 16 }}>
    <Field label="Name" value={name} onChange={t => setName(t.slice(0, 40))} action="Save" onAction={() => studio.saveBuild(name)} />
    <View style={{ gap: 6 }}><Txt>Send it to someone</Txt><Button label="Share sound code" on onPress={() => { Share.share({ message: codeOf(now().b) }).catch(() => setMsg('That could not be shared.')); }} style={{ minHeight: 48 }} /></View>
    <Field label="Got a code?" hint="FO1…" value={code} onChange={setCode} action="Load" onAction={() => { const b = fromCode(code); if (!b) { setMsg("That code doesn't work. Check that all of it was copied."); return; } close(); studio.choose(0, b); }} />
    {!!msg && <Txt medium color={c.hot} accessibilityLiveRegion="polite">{msg}</Txt>}
  </ScrollView></Frame>;
}
function Recording({ wav, sec }: { wav: string; sec: number }) {
  const [msg, setMsg] = useState('');
  return <Frame title="Your recording"><View style={{ gap: 12, padding: 4, paddingBottom: 16 }}><Txt medium>{Math.max(1, Math.round(sec))} seconds of engine sound.</Txt>
    <Button label="Save or send" on onPress={() => { Sharing.shareAsync(wav, { mimeType: 'audio/wav', UTI: 'com.microsoft.waveform-audio' }).catch(() => setMsg('That could not be shared.')); }} style={{ minHeight: 48 }} />{!!msg && <Txt medium>{msg}</Txt>}</View></Frame>;
}
function About() {
  const c = useColors();
  return <Frame title="About"><ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ gap: 14, padding: 4, paddingBottom: 16 }}>
    <Txt medium style={{ lineHeight: 21 }}>Every sound is simulated live on your phone. Nothing is recorded, and nothing about you is collected or sent anywhere.</Txt>
    <Txt medium style={{ lineHeight: 21 }}>The engine simulation is Firing Order by Meenic. Engine codes only describe the engine being simulated. This app is not made or approved by any car maker.</Txt>
    <Button label="Firing Order on GitHub" onPress={() => { Linking.openURL('https://github.com/Meenic/firing-order').catch(() => {}); }} style={{ minHeight: 48 }} />
    {LICENCES.map(([name, text]) => <View key={name} style={{ gap: 4 }}><Txt>{name}</Txt><Txt medium size={13} color={c.dim} style={{ lineHeight: 17 }}>{text}</Txt></View>)}
  </ScrollView></Frame>;
}
export function Sheets() {
  const s = useStudio(x => x.sheet);
  return s === 'engines' ? <Engines /> : s === 'save' ? <Save /> : s === 'about' ? <About /> : s === 'distance' ? <Frame title="Distance and lights"><ScrollView keyboardShouldPersistTaps="handled" style={{ flexShrink: 1 }}><DistanceBody /></ScrollView></Frame> : s ? <Recording {...s} /> : null;
}
