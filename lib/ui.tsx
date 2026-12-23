import { useEffect, useRef, useState } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { View, Text, Pressable, TextInput, Modal, ScrollView, StyleSheet, TextInputProps, Alert, Platform, Animated, Dimensions, Image } from 'react-native';
export const G = ['#2B3FD6', '#4338CA', '#0E8F86'] as const;
export const C = { pri: '#2B3FD6', bg: '#F1F4FB', line: '#D8DEE5', mut: '#5B6773', red: '#C62828', ok: '#17724F', soft: '#E8ECFF' };
export let TZ_OFFSET = 9; // WIT; diatur Super Admin > Pengaturan
export const setOffset = (n: number) => { TZ_OFFSET = n; };
// Pesan dan konfirmasi yang jalan di HP maupun di browser (Alert.alert tidak muncul di browser)
export const notify = (t: string, m?: string) => { if (Platform.OS === 'web') window.alert(m ? `${t}\n${m}` : t); else Alert.alert(t, m); };
export const ask = (t: string, m: string, onYes: () => void, yes = 'Lanjut') => {
  if (Platform.OS === 'web') { if (window.confirm(`${t}\n${m}`)) onYes(); }
  else Alert.alert(t, m, [{ text: 'Batal', style: 'cancel' }, { text: yes, style: 'destructive', onPress: onYes }]);
};
export const wib = () => new Date(Date.now() + TZ_OFFSET * 3600e3);
export const hm = (iso: string) => new Date(new Date(iso).getTime() + TZ_OFFSET * 3600e3).toISOString().slice(11, 16).replace(':', '.');
export const today = () => wib().toISOString().slice(0, 10);
export const rp = (n: number) => 'Rp ' + n.toLocaleString('id-ID');
// Tombol 3D: ada "tepi" tebal di bawah wajah tombol; saat ditekan wajah turun menutupi tepi
export const Btn = ({ t, onPress, soft, red, disabled }: any) => {
  const p = useRef(new Animated.Value(0)).current;
  const to = (v: number) => Animated.spring(p, { toValue: v, useNativeDriver: true, speed: 60, bounciness: 0 }).start();
  const edge = disabled ? '#A9B2BC' : soft ? '#B7C2F2' : red ? '#8E1B1B' : '#1B2A9E';
  return (
    <Pressable disabled={disabled} onPress={onPress} onPressIn={() => to(1)} onPressOut={() => to(0)}>
      <View style={{ borderRadius: 18, backgroundColor: edge, paddingBottom: 5 }}>
        <Animated.View style={{ transform: [{ translateY: p.interpolate({ inputRange: [0, 1], outputRange: [0, 4] }) }] }}>
          {soft || disabled ? <View style={[u.b, { backgroundColor: disabled ? '#C9D0D8' : C.soft, borderRadius: 18 }]}><Text style={[u.bt, { color: disabled ? '#5B6773' : C.pri }]}>{t}</Text></View>
            : <LinearGradient colors={red ? ['#E4572E', '#C62828'] : [...G]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[u.b, { borderRadius: 18 }]}>
              <View pointerEvents="none" style={{ position: 'absolute', top: 2, left: 14, right: 14, height: 3, borderRadius: 3, backgroundColor: '#ffffff40' }} />
              <Text style={u.bt}>{t}</Text></LinearGradient>}
        </Animated.View>
      </View>
    </Pressable>);
};
// Pulau melayang: bilah navigasi mengambang dengan penanda yang meluncur
export function Island({ items, active, onPress }: { items: { k: string; icon: string; label: string }[]; active: string; onPress: (k: string) => void }) {
  const sw = Dimensions.get('window').width, W = Math.min(sw - 28, items.length * 78 + 16), iw = (W - 16) / items.length, idx = Math.max(0, items.findIndex(i => i.k === active));
  const x = useRef(new Animated.Value(idx)).current, enter = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.spring(x, { toValue: idx, useNativeDriver: true, bounciness: 10 }).start(); }, [idx]);
  useEffect(() => { Animated.spring(enter, { toValue: 1, useNativeDriver: true, bounciness: 8 }).start(); }, []);
  return (
    <Animated.View style={{ position: 'absolute', bottom: 18, left: (sw - W) / 2, width: W, backgroundColor: '#12183A', borderRadius: 32, padding: 8, flexDirection: 'row', elevation: 18, shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 18, shadowOffset: { width: 0, height: 10 },
      opacity: enter, transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [90, 0] }) }] }}>
      <Animated.View style={{ position: 'absolute', left: 8, top: 8, bottom: 8, width: iw, transform: [{ translateX: x.interpolate({ inputRange: [0, items.length], outputRange: [0, items.length * iw] }) }] }}>
        <LinearGradient colors={[...G]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1, borderRadius: 24 }} /></Animated.View>
      {items.map(it => <Pressable key={it.k} onPress={() => onPress(it.k)} style={{ width: iw, alignItems: 'center', paddingVertical: 8 }}>
        <Text style={{ fontSize: 20 }}>{it.icon}</Text><Text style={{ color: it.k === active ? '#fff' : '#9AA3D4', fontSize: 11, fontWeight: '700' }}>{it.label}</Text></Pressable>)}
    </Animated.View>);
}
function Drift() {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => { const l = Animated.loop(Animated.sequence([Animated.timing(a, { toValue: 1, duration: 7000, useNativeDriver: true }), Animated.timing(a, { toValue: 0, duration: 7000, useNativeDriver: true })])); l.start(); return () => l.stop(); }, []);
  const mv = (px: number, py: number) => ({ transform: [{ translateX: a.interpolate({ inputRange: [0, 1], outputRange: [0, px] }) }, { translateY: a.interpolate({ inputRange: [0, 1], outputRange: [0, py] }) }] });
  return (<><Animated.View pointerEvents="none" style={[{ position: 'absolute', right: -60, top: -80, width: 220, height: 220, borderRadius: 110, backgroundColor: '#ffffff18' }, mv(-26, 22)]} />
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: -50, bottom: -70, width: 150, height: 150, borderRadius: 75, backgroundColor: '#ffffff12' }, mv(30, -18)]} /></>);
}
// Angka yang menghitung naik, kartu KPI, kerangka pemuatan, dan bilah progres beranimasi
export function CountUp({ to, style, duration = 1800 }: any) {
  const a = useRef(new Animated.Value(0)).current; const [v, setV] = useState(0);
  useEffect(() => { a.setValue(0); const id = a.addListener(({ value }) => setV(Math.round(value))); Animated.timing(a, { toValue: Number(to) || 0, duration, useNativeDriver: false }).start(); return () => a.removeListener(id); }, [to]);
  return <Text style={style}>{v}</Text>;
}
export function Kpi({ n, label, color, delay = 0 }: any) { return <Card delay={delay}><CountUp to={n} style={{ fontSize: 32, fontWeight: '800', color }} /><Text style={{ color: C.mut, fontSize: 12 }}>{label}</Text></Card>; }
export function Skeleton({ h = 70 }: { h?: number }) {
  const a = useRef(new Animated.Value(0.4)).current;
  useEffect(() => { const l = Animated.loop(Animated.sequence([Animated.timing(a, { toValue: 1, duration: 1200, useNativeDriver: true }), Animated.timing(a, { toValue: 0.4, duration: 1200, useNativeDriver: true })])); l.start(); return () => l.stop(); }, []);
  return <Animated.View style={{ height: h, borderRadius: 22, backgroundColor: '#DDE3F2', opacity: a }} />;
}
export function Bar({ pct, color = C.pri }: any) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.timing(a, { toValue: Math.max(0, Math.min(100, pct || 0)), duration: 1500, useNativeDriver: false }).start(); }, [pct]);
  return <View style={{ height: 10, backgroundColor: '#E3E8F5', borderRadius: 8, overflow: 'hidden' }}><Animated.View style={{ height: 10, borderRadius: 8, backgroundColor: color, width: a.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] }) }} /></View>;
}
export function Reveal({ children, delay = 0 }: any) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.timing(a, { toValue: 1, duration: 900, delay, useNativeDriver: true }).start(); }, []);
  return <Animated.View style={{ gap: 10, opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }] }}>{children}</Animated.View>;
}
// Tombol utama berdenyut pelan saat siap ditekan
export function Pulse({ on, children }: any) {
  const a = useRef(new Animated.Value(1)).current;
  useEffect(() => { if (!on) { a.setValue(1); return; } const l = Animated.loop(Animated.sequence([Animated.timing(a, { toValue: 1.03, duration: 1500, useNativeDriver: true }), Animated.timing(a, { toValue: 1, duration: 1500, useNativeDriver: true })])); l.start(); return () => l.stop(); }, [on]);
  return <Animated.View style={{ transform: [{ scale: a }] }}>{children}</Animated.View>;
}
// Pesan berhasil (hijau) / gagal (merah) yang meluncur dari atas
type TT = { m: string; k: 'ok' | 'err'; id: number };
let sub: ((t: TT) => void) | null = null, last = { m: '', t: 0 };
export function toast(m: string, k: 'ok' | 'err' = 'ok') { const n = Date.now(); if (m === last.m && n - last.t < 2500) return; last = { m, t: n }; sub?.({ m, k, id: n }); }
export const friendly = (m: string) => /duplicate key|already (exists|registered)/i.test(m) ? 'Data sudah ada atau username sudah dipakai'
  : /exclusion|overlap/i.test(m) ? 'Jadwal bertumpang tindih dengan periode lain' : /row-level security|permission denied/i.test(m) ? 'Anda tidak punya izin untuk tindakan ini'
  : /foreign key/i.test(m) ? 'Data masih dipakai sehingga tidak bisa dihapus' : /Failed to (send|fetch)|Network request failed/i.test(m) ? 'Koneksi bermasalah, periksa internet' : m;
export function ToastHost() {
  const [t, setT] = useState<TT | null>(null); const y = useRef(new Animated.Value(-140)).current;
  useEffect(() => {
    sub = (x) => { setT(x); y.setValue(-140); Animated.spring(y, { toValue: 0, useNativeDriver: true, bounciness: 8 }).start();
      setTimeout(() => Animated.timing(y, { toValue: -140, duration: 450, useNativeDriver: true }).start(() => setT(c => (c?.id === x.id ? null : c))), 3300); };
    return () => { sub = null; };
  }, []);
  if (!t) return null;
  return (<Animated.View pointerEvents="none" style={{ position: 'absolute', top: 46, left: 14, right: 14, zIndex: 999, elevation: 30, transform: [{ translateY: y }] }}>
    <View style={{ backgroundColor: t.k === 'ok' ? '#17724F' : '#C62828', borderRadius: 18, padding: 14, flexDirection: 'row', gap: 10, alignItems: 'center' }}>
      <Text style={{ color: '#fff', fontSize: 18, fontWeight: '800' }}>{t.k === 'ok' ? '✓' : '✕'}</Text><Text style={{ color: '#fff', fontWeight: '700', flex: 1 }}>{t.m}</Text></View></Animated.View>);
}
export function Hero({ name, sub, clock, onOut, outLabel = 'Keluar', bleed = 0, avatarUri }: any) {
  const h = wib().getUTCHours(), g = h < 11 ? 'Selamat pagi' : h < 15 ? 'Selamat siang' : h < 18 ? 'Selamat sore' : 'Selamat malam';
  let d = today(); try { d = wib().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }); } catch {}
  return (<LinearGradient colors={[...G]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[u.hero, { marginHorizontal: -bleed }]}><Drift />
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={u.av}>{avatarUri ? <Image source={{ uri: avatarUri }} style={{ width: 46, height: 46, borderRadius: 16 }} /> : <Text style={{ color: '#fff', fontSize: 20, fontWeight: '800' }}>{String(name)[0]}</Text>}</View>
      <View style={{ flex: 1 }}><Text style={{ color: '#fffc', fontSize: 13 }}>{g}</Text><Text style={{ color: '#fff', fontSize: 18, fontWeight: '800' }}>{name}</Text></View>
      <Pressable onPress={onOut} style={u.out}><Text style={{ color: '#fff', fontWeight: '700' }}>{outLabel}</Text></Pressable></View>
    <View style={u.pill}><Text style={{ color: '#fff', fontWeight: '700', fontSize: 12 }}>{sub}</Text></View>
    {!!clock && <Text style={u.clock}>{clock}</Text>}<Text style={{ color: '#fffc' }}>{d}</Text></LinearGradient>);
}
export const Card = ({ children, delay = 0 }: any) => {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.timing(a, { toValue: 1, duration: 800, delay, useNativeDriver: true }).start(); }, []);
  return <Animated.View style={[u.card, { opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }]}>{children}</Animated.View>;
};
export const H = ({ t }: { t: string }) => <Text style={u.h}>{t}</Text>;
export const In = ({ label, ...p }: TextInputProps & { label?: string }) => (
  <View>{!!label && <Text style={u.l}>{label}</Text>}<TextInput autoCapitalize="none" {...p} style={u.i} /></View>);
export const Chips = ({ opts, v, set }: { opts: string[]; v: string; set: (s: string) => void }) => (
  <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"><View style={{ flexDirection: 'row', gap: 6 }}>
    {opts.map(o => <Pressable key={o} onPress={() => set(o)} style={[u.chip, v === o && { backgroundColor: C.pri }]}>
      <Text style={{ color: v === o ? '#fff' : C.pri, fontWeight: '600' }}>{o}</Text></Pressable>)}</View></ScrollView>);
export function Ask({ title, fields, onOk, onClose }: { title: string; fields: { k: string; label: string; def?: string }[]; onOk: (v: Record<string, string>) => void; onClose: () => void }) {
  const [v, setV] = useState<Record<string, string>>(Object.fromEntries(fields.map(f => [f.k, f.def ?? ''])));
  return (<Modal transparent animationType="fade" onRequestClose={onClose}><View style={u.ov}><View style={u.sheet}><Text style={u.h}>{title}</Text>
    {fields.map(f => <In key={f.k} label={f.label} value={v[f.k]} onChangeText={t => setV({ ...v, [f.k]: t })} />)}
    <Btn t="Simpan" onPress={() => onOk(v)} /><Btn t="Batal" soft onPress={onClose} /></View></View></Modal>);
}
export function Pick({ title, items, locked = [], onOk, onClose }: { title: string; items: { id: string; name: string }[]; locked?: string[]; onOk: (ids: string[]) => void; onClose: () => void }) {
  const [s, setS] = useState<string[]>([]);
  return (<Modal animationType="slide" onRequestClose={onClose}><View style={{ flex: 1, padding: 20, paddingTop: 56, backgroundColor: C.bg, gap: 8 }}><Text style={u.h}>{title}</Text>
    <ScrollView>{items.map(it => { const lk = locked.includes(it.id), on = s.includes(it.id);
      return <Pressable key={it.id} disabled={lk} onPress={() => setS(on ? s.filter(x => x !== it.id) : [...s, it.id])}
        style={[u.row, lk && { backgroundColor: '#E6E9ED' }, on && { backgroundColor: C.soft }]}>
        <Text style={{ fontSize: 16, color: lk ? C.mut : '#15202B' }}>{lk || on ? '☑ ' : '☐ '}{it.name}{lk ? ' · sudah tercatat' : ''}</Text></Pressable>; })}</ScrollView>
    <Btn t={`Simpan (${s.length})`} onPress={() => onOk(s)} /><Btn t="Batal" soft onPress={onClose} /></View></Modal>);
}
const u = StyleSheet.create({ hero: { paddingTop: 54, paddingBottom: 26, paddingHorizontal: 20, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, gap: 8, overflow: 'hidden' },
  av: { width: 46, height: 46, borderRadius: 16, backgroundColor: '#fff3', alignItems: 'center', justifyContent: 'center' },
  out: { backgroundColor: '#fff3', borderRadius: 12, paddingVertical: 8, paddingHorizontal: 14 }, pill: { alignSelf: 'flex-start', backgroundColor: '#fff3', borderRadius: 99, paddingVertical: 4, paddingHorizontal: 13 },
  clock: { color: '#fff', fontSize: 58, fontWeight: '800', letterSpacing: -2, marginTop: 6 }, b: { backgroundColor: C.pri, borderRadius: 16, padding: 15, alignItems: 'center' }, bt: { color: '#fff', fontWeight: '700', fontSize: 16 },
  card: { backgroundColor: '#fff', borderRadius: 22, padding: 16, elevation: 3, shadowColor: '#1e2a5a', shadowOpacity: 0.1, shadowRadius: 12, gap: 8, borderWidth: 1, borderColor: C.line }, h: { fontSize: 18, fontWeight: '800' },
  l: { fontSize: 13, fontWeight: '600', marginBottom: 4 }, i: { backgroundColor: C.bg, borderRadius: 10, padding: 12, fontSize: 16, borderWidth: 1, borderColor: C.line },
  chip: { backgroundColor: C.soft, borderRadius: 99, paddingVertical: 8, paddingHorizontal: 14 }, row: { padding: 14, borderRadius: 10, backgroundColor: '#fff', marginBottom: 6 },
  ov: { flex: 1, backgroundColor: '#0008', justifyContent: 'flex-end' }, sheet: { backgroundColor: '#fff', padding: 20, gap: 10, borderTopLeftRadius: 18, borderTopRightRadius: 18 } });
