import { AppState, Platform } from 'react-native';
import Constants from 'expo-constants';
import { supabase } from './supabase';
import { toast } from './ui';
const Notifications: any = (() => { try { return require('expo-notifications'); } catch { return null; } })();
let ch: any = null, hasPush = false;
// notifikasi sistem hanya jika app tidak sedang dibuka dan push jarak jauh belum aktif (agar tidak ganda)
const local = (title: string, body: string) => { if (Platform.OS !== 'web' && Notifications && !hasPush && AppState.currentState !== 'active') Notifications.scheduleNotificationAsync({ content: { title, body }, trigger: null }).catch(() => {}); };
const TYPE: any = { IZIN: 'izin', SAKIT: 'sakit', PULANG_AWAL: 'pulang lebih awal', CUTI: 'cuti' };
export async function startNotify(me: { id: string; role: string; unit?: string | null }) {
  stopNotify();
  if (Platform.OS !== 'web' && Notifications) try {
    const projectId = (Constants.expoConfig as any)?.extra?.eas?.projectId; const p = await Notifications.requestPermissionsAsync();
    if (p.granted && projectId) { const t = await Notifications.getExpoPushTokenAsync({ projectId }); await supabase.from('push_tokens').upsert({ user_id: me.id, token: t.data, updated_at: new Date().toISOString() }); hasPush = true; }
  } catch {}
  const emp = async (id: string) => (await supabase.from('profiles').select('full_name,unit').eq('id', id).maybeSingle()).data;
  const label = (kind: string, r: any) => (kind === 'leave' ? `pengajuan ${TYPE[r.type] ?? ''}` : 'koreksi absensi');
  const say = (t: string, b: string, ok = true) => { toast(`${t}: ${b}`, ok ? 'ok' : 'err'); local(t, b); };
  const onNew = (kind: string) => async (e: any) => {
    const r = e.new, p = await emp(r.user_id), nm = p?.full_name ?? 'Karyawan', day = r.day ?? r.work_date;
    if (r.status === 'MENUNGGU' && (me.role === 'ADMIN' || (me.role === 'KEPALA_UNIT' && p?.unit === me.unit && r.user_id !== me.id))) say('Baru', `${label(kind, r)} dari ${nm} (${day})${me.role === 'KEPALA_UNIT' ? ', beri rekomendasi' : ''}`);
    if (r.status === 'DITERUSKAN' && me.role === 'MANAGER') say('Menunggu persetujuan Anda', `${label(kind, r)} ${nm} (${day})`);
  };
  const onUpd = (kind: string) => async (e: any) => {
    const r = e.new, p = await emp(r.user_id), nm = p?.full_name ?? 'Karyawan', day = r.day ?? r.work_date, mine = r.user_id === me.id || r.requester === me.id, myHead = me.role === 'KEPALA_UNIT' && p?.unit === me.unit;
    if (r.status === 'DITERUSKAN') { if (me.role === 'MANAGER') say('Menunggu persetujuan Anda', `${label(kind, r)} ${nm} (${day})`); else if (mine || myHead) say('Diteruskan ke manager', `${label(kind, r)} ${mine ? 'Anda' : nm} (${day})`); }
    else if (r.status === 'DISETUJUI' || r.status === 'DITOLAK') {
      if (mine || myHead || me.role === 'ADMIN') { const ok = r.status === 'DISETUJUI'; say(ok ? 'Disetujui' : 'Ditolak', `${label(kind, r)} ${mine ? 'Anda' : nm} (${day})${ok ? '' : `. Alasan: ${r.reject_reason ?? '-'}${kind === 'leave' ? '. Dihitung alfa.' : ''}`}`, ok); }
    }
  };
  ch = supabase.channel('flow-' + me.id)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'leave_requests' }, onNew('leave'))
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'leave_requests' }, onUpd('leave'))
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'correction_requests' }, onNew('corr'))
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'correction_requests' }, onUpd('corr'))
    .subscribe();
}
export function stopNotify() { if (ch) { supabase.removeChannel(ch); ch = null; } }
