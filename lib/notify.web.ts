import { supabase } from './supabase';
import { toast } from './ui';
let ch: any = null;
// Web: realtime toast selama tab terbuka; push/background notification tetap khusus aplikasi native.
export async function startNotify(me: { id: string; is_admin: boolean }) {
  stopNotify();
  ch = supabase.channel('leave-' + me.id)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'leave_requests' }, async (e: any) => {
      if (!me.is_admin) return;
      const { data } = await supabase.from('profiles').select('full_name').eq('id', e.new.user_id).maybeSingle();
      const t = 'Pengajuan baru: ' + String(e.new.type).replace('_', ' ').toLowerCase(), b = `${data?.full_name ?? 'Karyawan'} · ${e.new.day}`;
      toast(`${t} dari ${b}`);
    })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'leave_requests' }, (e: any) => {
      if (me.is_admin || e.new.user_id !== me.id || !['DISETUJUI', 'DITOLAK'].includes(e.new.status)) return;
      const ok = e.new.status === 'DISETUJUI', t = ok ? 'Pengajuan disetujui' : 'Pengajuan ditolak';
      const b = ok ? `Tanggal ${e.new.day} disetujui.` : `Ditolak: ${e.new.reject_reason ?? '-'}. Dihitung alfa.`;
      toast(`${t}. ${b}`, ok ? 'ok' : 'err');
    }).subscribe();
}
export function stopNotify() { if (ch) { supabase.removeChannel(ch); ch = null; } }
