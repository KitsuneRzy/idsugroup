import { useEffect, useState } from 'react';
import { Platform, View, Text } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { supabase, initDevice, CONFIG_ERROR } from '../lib/supabase';
import { setOffset, notify, ToastHost } from '../lib/ui';
import { startNotify, stopNotify } from '../lib/notify';
import { session as sess, toUiRole } from '../lib/session';
export default function Root() {
  const [ready, setReady] = useState(false); const router = useRouter();
  async function guard(session: any) {
    if (!session) { stopNotify(); router.replace('/'); return; }
    const { data: st } = await supabase.rpc('register_device', { p_label: `${Platform.OS} ${Platform.Version}` });
    const { data: p } = await supabase.from('profiles').select('active,device_revoked,role,unit').eq('id', session.user.id).single();
    if (!p?.active || p.device_revoked || st !== 'APPROVED') {
      notify('Akses ditolak', !p?.active ? 'Akun dinonaktifkan.' : p.device_revoked || st === 'REVOKED' ? 'Akses perangkat ini dicabut.' : 'Perangkat baru menunggu persetujuan Admin.');
      await supabase.auth.signOut(); return;
    }
    const { data: o } = await supabase.from('settings').select('value').eq('key', 'tz_offset').maybeSingle(); setOffset(Number(o?.value ?? 9));
    const uiRole = toUiRole(p.role);
    sess.role = uiRole; sess.unit = p.unit;
    startNotify({ id: session.user.id, role: uiRole, unit: p.unit });
    router.replace(uiRole === 'MANAGER' ? '/(app)/admin' : '/(app)/absen');
  }
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const style = document.createElement('style');
    style.id = 'idsu-interface-text-behavior';
    style.textContent = "#root *, #__next * { -webkit-user-select: none !important; user-select: none !important; cursor: default; } input, textarea, [contenteditable=true], [role=textbox] { -webkit-user-select: text !important; user-select: text !important; cursor: text !important; } button, a, [role=button] { cursor: pointer; }";
    document.head.appendChild(style);
    return () => style.remove();
  }, []);
  useEffect(() => {
    if (CONFIG_ERROR) { setReady(true); return; }
    initDevice().then(async () => { const { data } = await supabase.auth.getSession(); setReady(true); guard(data.session); });
    const { data: sub } = supabase.auth.onAuthStateChange((e, s) => { if (e === 'SIGNED_IN' || e === 'SIGNED_OUT') setTimeout(() => guard(s), 0); });
    return () => sub.subscription.unsubscribe();
  }, []);
  if (CONFIG_ERROR) return <View style={{ flex: 1, justifyContent: 'center', padding: 28, gap: 12, backgroundColor: '#F1F4FB' }}><Text style={{ fontSize: 22, fontWeight: '800' }}>⚠️ Konfigurasi belum lengkap</Text><Text style={{ fontSize: 16 }}>{CONFIG_ERROR}</Text><Text style={{ color: '#5B6773' }}>Perbaiki file eas.json, lalu build ulang aplikasi.</Text></View>;
  if (!ready) return null;
  return <><Stack screenOptions={{ headerShown: false, animation: 'fade' }} /><ToastHost /></>;
}

export function ErrorBoundary({ error, retry }: { error: Error; retry: () => void }) {
  return <View style={{ flex: 1, justifyContent: 'center', padding: 28, gap: 12, backgroundColor: '#F1F4FB' }}><Text style={{ fontSize: 22, fontWeight: '800' }}>Terjadi kesalahan</Text><Text>{String(error?.message ?? error)}</Text><Text onPress={retry} style={{ color: '#2B3FD6', fontWeight: '800', fontSize: 16 }}>Coba lagi</Text></View>;
}
