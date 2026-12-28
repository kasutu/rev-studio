import { Saira_500Medium } from '@expo-google-fonts/saira/500Medium';
import { Saira_600SemiBold } from '@expo-google-fonts/saira/600SemiBold';
import { useFonts } from 'expo-font';
import { useKeepAwake } from 'expo-keep-awake';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform, Settings, useWindowDimensions, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { boot, open, openStrip, pickMode, setMix, toggleTune, useStudio } from './src/studio';
import { Cluster, FiringOrder, Meter, Modes, Numbers, ShiftLights, Tools, Top } from './src/ui/Dash';
import { Dock } from './src/ui/Dock';
import { Gantry, Slip, StripBar, Track, Tree } from './src/ui/Drag';
import { useColors } from './src/ui/kit';
import { Sheets } from './src/ui/Sheets';
import { Tune } from './src/ui/Tune';

SplashScreen.preventAutoHideAsync().catch(() => {});
const started = boot();
const Awake = () => { useKeepAwake(); return null; };

function Studio() {
  const c = useColors(), pad = useSafeAreaInsets(), { width, height } = useWindowDimensions(), tune = useStudio(s => s.tune), on = useStudio(s => s.on), man = useStudio(s => s.mode === 'manual' || s.mode === 'paddle' || (s.mix.joy === 1 && s.mode === 'auto')), stick = useStudio(s => s.mix.joy === 1 && (s.mode === 'manual' || s.mode === 'paddle' || s.mode === 'auto')), drag = useStudio(s => s.drag), f1 = useStudio(s => s.mix.start === 0), lights = useStudio(s => s.board);
  const h = height - pad.top - pad.bottom, side = width > height, short = h < 700;
  const edge = { paddingTop: pad.top + (side ? 6 : 4), paddingBottom: Math.max(pad.bottom, 10), paddingLeft: Math.max(pad.left, 12), paddingRight: Math.max(pad.right, 12) };
  const bar = <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Meter tight={tune || (!side && width < 400)} /><Tools tune={tune} /></View>;
  return <View style={{ flex: 1, backgroundColor: c.bg, ...edge }}>
    <StatusBar style="auto" hidden={side} />{on && <Awake />}
    {drag ? side ? <View style={{ flex: 1, flexDirection: 'row', gap: 12 }}>{!f1 && lights && <Tree wide />}
      <View style={{ flex: 1.2, gap: 6 }}><Top short /><ShiftLights /><View style={{ flex: 1, justifyContent: 'center' }}><Cluster flat /></View><Track /><Slip /><StripBar /><Modes /></View>
      <View style={{ flex: 1, gap: 8 }}>{f1 && <Gantry short gap={8} />}<Dock /></View></View>
      : <View style={{ flex: 1, gap: short ? 6 : 8 }}><Top short={short} /><ShiftLights />
        {f1 && <Gantry short={short} gap={short ? 6 : 8} />}
        <View style={{ flex: 1, minHeight: 0, flexDirection: 'row', gap: 10 }}>{!f1 && lights && <Tree />}<View style={{ flex: 1, justifyContent: 'center' }}><Cluster flat={f1 && short} /></View></View>
        <Track /><Slip /><StripBar /><Modes /><Dock height={Math.min(230, Math.max(150, h * .25))} /></View>
      : side ? <View style={{ flex: 1, flexDirection: 'row', gap: 12 }}>
      <View style={{ flex: 1.35, gap: 6 }}><Top short /><ShiftLights /><View style={{ flex: 1, justifyContent: 'center' }}><Cluster flat /></View>{h > 330 && <Numbers />}{bar}<Modes /></View>
      <View style={{ flex: 1, gap: 8 }}>{tune && <Tune />}<Dock height={tune ? 116 : undefined} /></View></View>
      : <View style={{ flex: 1, gap: short ? 6 : 8 }}>
        <Top short={short} /><ShiftLights /><Cluster flat={tune} />
        {!tune && !(short && man) && <FiringOrder />}{!tune && <Numbers />}
        {bar}<Modes />{tune && <Tune />}
        <Dock height={tune ? Math.min(150, Math.max(108, h * .17)) : man || stick ? Math.min(stick ? 230 : 210, Math.max(stick ? 176 : 150, h * .24)) : Math.min(230, Math.max(112, h * .25))} /></View>}
    <Sheets />
  </View>;
}
export default function App() {
  const [fonts, failed] = useFonts({ Saira_500Medium, Saira_600SemiBold }), loaded = useStudio(s => s.loaded), ok = loaded && (fonts || !!failed);
  useEffect(() => { if (ok) SplashScreen.hideAsync().catch(() => {}); }, [ok]);
  // For the automated check: `simctl launch <device> com.kasutu.revstudio -revShow drive` (or tune, engines, drag, joy) goes there by itself.
  useEffect(() => {
    const show = ok && Platform.OS === 'ios' && Settings.get('revShow');
    if (!show) return;
    const t = setTimeout(() => { if (show === 'drag') { openStrip(); return; } if (show === 'joy') { setMix('joy', 1); pickMode('manual', 1); return; } setMix('joy', 0); pickMode('demo'); if (show === 'tune') toggleTune(); if (show === 'engines') open('engines'); }, 1000);
    return () => clearTimeout(t);
  }, [ok]);
  useEffect(() => { started.catch(e => console.error('Rev Studio could not start', e)); }, []);
  return <SafeAreaProvider>{ok ? <Studio /> : null}</SafeAreaProvider>;
}
