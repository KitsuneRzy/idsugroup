import { useCallback, useEffect, useState } from 'react';
import { ScrollView, Text, View, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { supabase } from '../../lib/supabase';
import { Btn, Card, H, Hero, C, toast } from '../../lib/ui';
import { SignedImg } from '../../lib/media';

const TYPE: any = { IZIN: 'Izin', SAKIT: 'Sakit', PULANG_AWAL: 'Pulang lebih awal', CUTI: 'Cuti' };

export default function KepalaUnit() {
  const router = useRouter();
  const [me, setMe] = useState<any>(null);
  const [units, setUnits] = useState<string[]>([]);
  const [leaves, setLeaves] = useState<any[]>([]);
  const [corrections, setCorrections] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const [{ data: profile }, { data: access }, { data: lr }, { data: cr }] = await Promise.all([
      supabase.from('profiles').select('full_name,role').eq('id', user.id).single(),
      supabase.from('user_unit_access').select('unit_code').eq('user_id', user.id),
      supabase.from('leave_requests').select('id,user_id,day,type,reason,attachment_path,workflow_status,created_at,profiles(full_name,unit)').eq('workflow_status','PENDING_HEAD').order('created_at',{ascending:false}),
      supabase.from('attendance_correction_requests').select('id,user_id,unit_code,attendance_id,original_snapshot,proposed_snapshot,request_note,workflow_status,submitted_at,profiles(full_name,unit)').eq('workflow_status','PENDING_HEAD').order('submitted_at',{ascending:false})
    ]);
    setMe(profile);
    setUnits((access ?? []).map((x: any) => x.unit_code));
    setLeaves(lr ?? []);
    setCorrections(cr ?? []);
  }, []);

  useEffect(() => { load(); }, [load]);

  async function recommendLeave(id: number, recommendation: string) {
    setBusy(true);
    const { error } = await supabase.rpc('head_recommend_leave', {
      p_leave_request_id: id, p_recommendation: recommendation, p_note: null
    });
    setBusy(false);
    if (error) return toast('Gagal: ' + error.message, 'err');
    toast('Rekomendasi dikirim ke admin', 'ok');
    load();
  }

  async function forwardCorrection(id: number, recommendation: string) {
    setBusy(true);
    const { error } = await supabase.rpc('head_forward_attendance_correction', {
      p_request_id: id, p_recommendation: recommendation, p_note: null
    });
    setBusy(false);
    if (error) return toast('Gagal: ' + error.message, 'err');
    toast('Koreksi diteruskan ke admin', 'ok');
    load();
  }

  if (!me) return <View style={{ flex: 1, justifyContent: 'center' }}><Text style={{ textAlign: 'center' }}>Memuat tugas…</Text></View>;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 40 }}>
      <Hero name={me.full_name} sub="Panel kepala unit" onOut={() => router.replace('/(app)/absen')} outLabel="Kembali ke absensi" />
      <Card>
        <H t="Unit yang ditangani" />
        <Text>{units.length ? units.join(' · ') : 'Belum ada unit yang ditetapkan.'}</Text>
        <Btn soft t="Muat ulang" onPress={load} />
      </Card>
      <Card>
        <H t={`Rekomendasi izin (${leaves.length})`} />
        <Text style={{ color: C.mut }}>Peran kepala unit hanya memberi rekomendasi. Keputusan akhir tetap berada pada manager.</Text>
      </Card>
      {!leaves.length && <Text style={{ color: C.mut }}>Tidak ada pengajuan izin yang menunggu rekomendasi.</Text>}
      {leaves.map(r => <Card key={'l'+r.id}>
        <Text style={{ fontWeight: '800' }}>{r.profiles?.full_name} · {r.profiles?.unit}</Text>
        <Text>{TYPE[r.type] ?? r.type} · {r.day}</Text>
        <Text>Alasan: {r.reason}</Text>
        {!!r.attachment_path && <SignedImg bucket="attachments" path={r.attachment_path} size={110} />}
        <View style={{ gap: 8 }}>
          <Btn disabled={busy} t="Rekomendasikan mendukung" onPress={() => recommendLeave(r.id,'SUPPORT')} />
          <Btn disabled={busy} soft t="Tidak mendukung" onPress={() => recommendLeave(r.id,'NOT_SUPPORT')} />
          <Btn disabled={busy} soft t="Lewati rekomendasi" onPress={() => recommendLeave(r.id,'SKIP')} />
        </View>
      </Card>)}
      <Card>
        <H t={`Koreksi absensi (${corrections.length})`} />
        <Text style={{ color: C.mut }}>Periksa permohonan koreksi. Setelah diteruskan, admin memverifikasi dan manager memutuskan.</Text>
      </Card>
      {!corrections.length && <Text style={{ color: C.mut }}>Tidak ada koreksi yang menunggu rekomendasi.</Text>}
      {corrections.map(r => <Card key={'c'+r.id}>
        <Text style={{ fontWeight: '800' }}>{r.profiles?.full_name} · {r.unit_code}</Text>
        <Text>Absensi #{r.attendance_id}</Text>
        <Text>Alasan: {r.request_note}</Text>
        <Text style={{ color: C.mut }}>Data usulan: {JSON.stringify(r.proposed_snapshot)}</Text>
        <View style={{ gap: 8 }}>
          <Btn disabled={busy} t="Rekomendasikan mendukung" onPress={() => forwardCorrection(r.id,'SUPPORT')} />
          <Btn disabled={busy} soft t="Tidak mendukung" onPress={() => forwardCorrection(r.id,'NOT_SUPPORT')} />
          <Btn disabled={busy} soft t="Lewati rekomendasi" onPress={() => forwardCorrection(r.id,'SKIP')} />
        </View>
      </Card>)}
    </ScrollView>
  );
}
