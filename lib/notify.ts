import { AppState, Platform } from 'react-native';
import Constants from 'expo-constants';
import { supabase } from './supabase';
import { toast } from './ui';
const Notifications: any = (() => { try { return require('expo-notifications'); } catch { return null; } })();
let ch: any = null;
const local = (title: string, body: string) => {
  if (Platform.OS !== 'web' && Notifications && AppState.currentState !== 'active') {
    Notifications.scheduleNotificationAsync({ content: { title, body }, trigger: null }).catch(() => {});
  }
};
const TYPE: any = { IZIN: 'izin', SAKIT: 'sakit', PULANG_AWAL: 'pulang lebih awal', CUTI: 'cuti', IZIN_KELUAR_KANTOR: 'izin keluar kantor' };

export async function startNotify(me: { id: string; role: string; unit?: string | null }) {
  stopNotify();
  if (Platform.OS !== 'web' && Notifications) try {
    const projectId = (Constants.expoConfig as any)?.extra?.eas?.projectId;
    const p = await Notifications.requestPermissionsAsync();
    if (p.granted && projectId) {
      const t = await Notifications.getExpoPushTokenAsync({ projectId });
      await supabase.from('push_tokens').upsert({ user_id: me.id, token: t.data, updated_at: new Date().toISOString() });
    }
  } catch {}

  const { data: access } = await supabase.from('user_unit_access').select('unit_code').eq('user_id', me.id);
  const myUnits = new Set((access ?? []).map((x: any) => x.unit_code));
  const emp = async (id: string) => (await supabase.from('profiles').select('full_name,unit').eq('id', id).maybeSingle()).data;
  const label = (kind: string, r: any) => kind === 'leave' ? `pengajuan ${TYPE[r.type] ?? ''}` : 'koreksi absensi';
  const say = (title: string, body: string, ok = true) => {
    toast(`${title}: ${body}`, ok ? 'ok' : 'err');
    local(title, body);
  };

  const onNew = (kind: string) => async (e: any) => {
    const r = e.new;
    const p = await emp(r.user_id);
    const nm = p?.full_name ?? 'Karyawan';
    const day = r.day ?? r.proposed_snapshot?.work_date ?? '-';
    const status = r.workflow_status;

    if (status === 'PENDING_ADMIN' && me.role === 'ADMIN') {
      say('Pengajuan baru', `${label(kind, r)} dari ${nm} (${day})`);
    }
    if (status === 'PENDING_HEAD' && me.role === 'KEPALA_UNIT' && myUnits.has(r.unit_code) && r.user_id !== me.id) {
      say('Perlu rekomendasi Anda', `${label(kind, r)} dari ${nm} (${day})`);
    }
    if (status === 'PENDING_MANAGER' && me.role === 'MANAGER') {
      say('Menunggu keputusan Anda', `${label(kind, r)} ${nm} (${day})`);
    }
  };

  const onUpd = (kind: string) => async (e: any) => {
    const r = e.new;
    const p = await emp(r.user_id);
    const nm = p?.full_name ?? 'Karyawan';
    const day = r.day ?? r.proposed_snapshot?.work_date ?? '-';
    const mine = r.user_id === me.id;
    const myHead = me.role === 'KEPALA_UNIT' && myUnits.has(r.unit_code) && !mine;
    const status = r.workflow_status;

    if (status === 'PENDING_ADMIN' && me.role === 'ADMIN') {
      say('Pengajuan diteruskan', `${label(kind, r)} dari ${nm} (${day})`);
    } else if (status === 'PENDING_MANAGER' && me.role === 'MANAGER') {
      say('Menunggu keputusan Anda', `${label(kind, r)} ${nm} (${day})`);
    } else if (status === 'APPROVED' || status === 'REJECTED') {
      if (mine || myHead || me.role === 'ADMIN') {
        const ok = status === 'APPROVED';
        say(ok ? 'Disetujui' : 'Ditolak',
          `${label(kind, r)} ${mine ? 'Anda' : nm} (${day})${ok ? '' : `. Alasan: ${r.manager_decision_note ?? r.decision_note ?? '-'}`}`, ok);
      }
    }
  };

  const onAnnouncement = async (e: any) => {
    const a = e.new;
    if (a?.unit && !['ADMIN', 'MANAGER'].includes(me.role) && a.unit !== me.unit && !myUnits.has(a.unit)) return;
    say('Pengumuman baru', String(a?.title ?? 'Ada pengumuman baru'));
  };

  ch = supabase.channel('flow-' + me.id)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'leave_requests' }, onNew('leave'))
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'leave_requests' }, onUpd('leave'))
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'attendance_correction_requests' }, onNew('corr'))
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'attendance_correction_requests' }, onUpd('corr'))
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'announcements' }, onAnnouncement)
    .subscribe();
}
export function stopNotify() {
  if (ch) {
    supabase.removeChannel(ch);
    ch = null;
  }
}
