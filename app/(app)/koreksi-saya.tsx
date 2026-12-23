import { useCallback, useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { supabase } from '../../lib/supabase';
import { Ask, Btn, Card, C, H, Hero, hm, toast, TZ_OFFSET } from '../../lib/ui';

const KIND: any = { CHECK_IN: 'Absen masuk', MIDDAY: 'Absen siang', CHECK_OUT: 'Absen pulang' };
const STATUS: any = {
  PENDING_HEAD: 'Menunggu rekomendasi kepala unit',
  PENDING_ADMIN: 'Menunggu verifikasi admin',
  PENDING_MANAGER: 'Menunggu keputusan manager',
  APPROVED: 'Disetujui',
  REJECTED: 'Ditolak'
};

export default function KoreksiSaya() {
  const router = useRouter();
  const [rows, setRows] = useState<any[]>([]);
  const [requests, setRequests] = useState<any[]>([]);
  const [selected, setSelected] = useState<any>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const [{ data: attendance }, { data: corrections }] = await Promise.all([
      supabase.from('attendance').select('*').eq('user_id',user.id).order('captured_at',{ascending:false}).limit(40),
      supabase.from('attendance_correction_requests').select('id,attendance_id,request_note,workflow_status,submitted_at,decision_note').eq('user_id',user.id).order('submitted_at',{ascending:false}).limit(30)
    ]);
    setRows(attendance ?? []);
    setRequests(corrections ?? []);
  }, []);

  useEffect(() => { load(); }, [load]);

  async function submit(v: Record<string,string>) {
    if (!selected) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v.date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(v.time)) {
      return toast('Tanggal atau waktu tidak valid', 'err');
    }
    if (!v.note.trim()) return toast('Alasan koreksi wajib diisi', 'err');
    const offset = TZ_OFFSET;
    const zone = (offset < 0 ? '-' : '+') + String(Math.abs(offset)).padStart(2,'0') + ':00';
    let captured: string;
    try { captured = new Date(v.date + 'T' + v.time + ':00' + zone).toISOString(); }
    catch { return toast('Tanggal atau waktu tidak valid', 'err'); }

    setBusy(true);
    const { error } = await supabase.from('attendance_correction_requests').insert({
      attendance_id: selected.id,
      request_note: v.note.trim(),
      proposed_snapshot: { work_date: v.date, kind: v.kind, captured_at: captured }
    });
    setBusy(false);
    if (error) return toast('Gagal mengirim koreksi: ' + error.message, 'err');
    setSelected(null);
    toast('Permohonan koreksi dikirim', 'ok');
    load();
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 40 }}>
      <Hero name="Koreksi absensi" sub="Permohonan perubahan data absensi" onOut={() => router.replace('/(app)/riwayat')} outLabel="Kembali" />
      <Card>
        <H t="Riwayat permohonan" />
        {!requests.length && <Text style={{ color: C.mut }}>Belum ada permohonan koreksi.</Text>}
        {requests.map(r => <View key={r.id} style={{ borderTopWidth: 1, borderColor: C.line, paddingTop: 8, gap: 3 }}>
          <Text style={{ fontWeight: '700' }}>Absensi #{r.attendance_id} · {r.submitted_at?.slice(0,10)}</Text>
          <Text>{STATUS[r.workflow_status] ?? r.workflow_status}</Text>
          <Text style={{ color: C.mut }}>Alasan: {r.request_note}</Text>
          {!!r.decision_note && <Text style={{ color: C.red }}>Catatan keputusan: {r.decision_note}</Text>}
        </View>)}
        <Btn soft t="Muat ulang" onPress={load} />
      </Card>
      <Card>
        <H t="Pilih catatan yang ingin dikoreksi" />
        <Text style={{ color: C.mut }}>Koreksi akan melalui rekomendasi kepala unit (jika ditugaskan), verifikasi admin, lalu keputusan akhir manager.</Text>
        {!rows.length && <Text>Belum ada catatan absensi.</Text>}
        {rows.map(r => {
          const pending = requests.some(x => x.attendance_id === r.id && ['PENDING_HEAD','PENDING_ADMIN','PENDING_MANAGER'].includes(x.workflow_status));
          return <View key={r.id} style={{ borderTopWidth: 1, borderColor: C.line, paddingTop: 8, gap: 5 }}>
            <Text style={{ fontWeight: '800' }}>{r.work_date} · {KIND[r.kind] ?? r.kind}</Text>
            <Text style={{ color: C.mut }}>{hm(r.captured_at)} · #{r.id}</Text>
            <Btn disabled={pending || busy} soft={pending} t={pending ? 'Permohonan sedang diproses' : 'Ajukan koreksi'} onPress={() => setSelected(r)} />
          </View>;
        })}
      </Card>
      {selected && <Ask title="Ajukan koreksi absensi" fields={[
        { k: 'date', label: 'Tanggal baru (YYYY-MM-DD)', def: selected.work_date },
        { k: 'kind', label: 'Jenis (CHECK_IN / MIDDAY / CHECK_OUT)', def: selected.kind },
        { k: 'time', label: 'Waktu baru (HH:MM)', def: hm(selected.captured_at) },
        { k: 'note', label: 'Alasan koreksi (wajib)' }
      ]} onClose={() => setSelected(null)} onOk={submit} />}
    </ScrollView>
  );
}
