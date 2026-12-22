import { AppState, Platform } from 'react-native';
const Notifications: any = (() => { try { return require('expo-notifications'); } catch { return null; } })();
import Constants from 'expo-constants';
import { supabase } from './supabase';
import { toast } from './ui';
let ch: any = null, hasPush = false;
// notifikasi sistem hanya jika app tidak sedang dibuka dan push jarak jauh belum aktif (agar tidak ganda)
const local = (title: string, body: string) => { if (Platform.OS !== 'web' && !hasPush && AppState.currentState !== 'active') Notifications?.scheduleNotificationAsync({ content: { title, body }, trigger: null }).catch(() => {}); };
export async function startNotify(me: { id: string; is_admin: boolean }) {
  stopNotify();
  if (Platform.OS !== 'web' && Notifications) try {
    const projectId = (Constants.expoConfig as any)?.extra?.eas?.projectId; const p = await Notifications.requestPermissionsAsync();
    if (p.granted && projectId) { const t = await Notifications.getExpoPushTokenAsync({ projectId }); await supabase.from('push_tokens').upsert({ user_id: me.id, token: t.data, updated_at: new Date().toISOString() }); hasPush = true; }
  } catch {}
  ch = supabase.channel('leave-' + me.id)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'leave_requests' }, async (e: any) => {
      if (!me.is_admin) return;
      const { data } = await supabase.from('profiles').select('full_name').eq('id', e.new.user_id).maybeSingle();
      const t = 'Pengajuan baru: ' + String(e.new.type).replace('_', ' ').toLowerCase(), b = `${data?.full_name ?? 'Karyawan'} · ${e.new.day}`;
      toast(`${t} dari ${b}`); local(t, b);
    })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'leave_requests' }, (e: any) => {
      if (me.is_admin || e.new.user_id !== me.id || !['DISETUJUI', 'DITOLAK'].includes(e.new.status)) return;
      const ok = e.new.status === 'DISETUJUI', t = ok ? 'Pengajuan disetujui' : 'Pengajuan ditolak',
        b = ok ? `Tanggal ${e.new.day} disetujui.` : `Ditolak: ${e.new.reject_reason ?? '-'}. Dihitung alfa.`;
      toast(`${t}. ${b}`, ok ? 'ok' : 'err'); local(t, b);
    })
    .subscribe();
}
export function stopNotify() { if (ch) { supabase.removeChannel(ch); ch = null; } }
