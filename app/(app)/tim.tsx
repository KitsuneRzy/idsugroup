import { useCallback, useEffect, useState } from 'react';
import { View, Text, ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import { supabase } from '../../lib/supabase';
import { EmpIsland } from '../../lib/Nav';
import CorrectionForm from '../../lib/CorrectionForm';
import { Avatar, avatarUrl } from '../../lib/media';
import { stageColor, stageText } from '../../lib/session';
import { Ask, Btn, Card, C, H, Hero, hm, today } from '../../lib/ui';
const TYPE: any = { IZIN: 'Izin', SAKIT: 'Sakit', PULANG_AWAL: 'Pulang lebih awal', CUTI: 'Cuti' };
const KIND = (x: any) => (x.kind === 'STATUS' ? `ubah status ke ${x.value}` : x.kind === 'LEMBUR' ? `lembur ${x.value} jam` : 'bebaskan denda');
// Layar kepala unit: memantau tim, memberi rekomendasi (tidak menentukan), dan melihat status persetujuan
export default function Tim() {
  const router = useRouter(); const [me, setMe] = useState<any>(null); const [team, setTeam] = useState<any[]>([]); const [lv, setLv] = useState<any[]>([]); const [cr, setCr] = useState<any[]>([]);
  const [att, setAtt] = useState<any[]>([]); const [ds, setDs] = useState<any[]>([]); const [rec, setRec] = useState<any>(null); const [corr, setCorr] = useState(false);
  const load = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser(); const { data: m } = await supabase.from('profiles').select('*').eq('id', user!.id).single(); setMe(m);
    const { data: t } = await supabase.from('profiles').select('id,full_name,unit,avatar_path,role').eq('unit', m.unit).eq('active', true).order('full_name'); setTeam(t ?? []);
    const d = today();
    const [a, s, l, c] = await Promise.all([supabase.from('attendance').select('user_id,kind,captured_at,allowance').eq('work_date', d), supabase.from('day_status').select('user_id,status').eq('work_date', d),
      supabase.from('leave_requests').select('*').order('created_at', { ascending: false }).limit(40), supabase.from('correction_requests').select('*').order('created_at', { ascending: false }).limit(40)]);
    setAtt(a.data ?? []); setDs(s.data ?? []); setLv(l.data ?? []); setCr(c.data ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);
  const name = (id: string) => team.find(t => t.id === id)?.full_name ?? 'Karyawan';
  const all = [...lv.map(x => ({ ...x, k: 'LEAVE' })), ...cr.map(x => ({ ...x, k: 'CORR' }))].sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  const need = all.filter(x => x.user_id !== me?.id && !x.head_rec && (x.status === 'MENUNGGU' || x.status === 'DITERUSKAN'));
  const desc = (x: any) => (x.k === 'LEAVE' ? `${TYPE[x.type]} · ${x.day}` : `Koreksi ${x.work_date}: ${KIND(x)}`);
  const today_ = (id: string) => { const ci = att.find(a => a.user_id === id && a.kind === 'CHECK_IN'), s = ds.find(x => x.user_id === id); return s ? s.status : ci ? `Masuk ${hm(ci.captured_at)}${ci.allowance === 'LATE' ? ' (terlambat)' : ''}` : 'Belum absen'; };
  return (
    <><ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ gap: 12, paddingBottom: 130 }}>
      <Hero name={me?.full_name ?? ' '} sub={`Kepala unit ${me?.unit ?? ''}`} avatarUri={avatarUrl(me?.avatar_path)} onOut={() => router.replace('/(app)/absen')} outLabel="Kembali" />
      <View style={{ paddingHorizontal: 16, gap: 12 }}>
        <Card><H t="Perlu rekomendasi Anda" /><Text style={{ color: C.mut }}>Rekomendasi Anda membantu admin dan manager memutuskan. Pengajuan tetap diproses walaupun tanpa rekomendasi.</Text>
          {!need.length && <Text style={{ color: C.mut }}>Tidak ada pengajuan yang menunggu.</Text>}
          {need.map(x => <View key={x.k + x.id} style={{ borderTopWidth: 1, borderColor: C.line, paddingTop: 8, gap: 6 }}><Text style={{ fontWeight: '800' }}>{name(x.user_id)}</Text><Text>{desc(x)}</Text><Text style={{ color: C.mut }}>Alasan: {x.reason}</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}><View style={{ flex: 1 }}><Btn t="Mendukung" onPress={() => setRec({ x, r: 'MENDUKUNG' })} /></View><View style={{ flex: 1 }}><Btn red t="Tidak mendukung" onPress={() => setRec({ x, r: 'TIDAK_MENDUKUNG' })} /></View></View></View>)}</Card>
        <Card><H t="Status pengajuan di unit Anda" />{!all.length && <Text style={{ color: C.mut }}>Belum ada pengajuan.</Text>}
          {all.slice(0, 15).map(x => <View key={x.k + x.id} style={{ borderTopWidth: 1, borderColor: C.line, paddingTop: 8 }}><Text style={{ fontWeight: '700' }}>{name(x.user_id)} · {desc(x)}</Text>
            <Text style={{ fontWeight: '700', color: stageColor(x.status) }}>{stageText(x.status)}</Text>
            {!!x.head_rec && <Text style={{ color: C.mut }}>Rekomendasi Anda: {x.head_rec === 'MENDUKUNG' ? 'mendukung' : 'tidak mendukung'}</Text>}
            {x.status === 'DITOLAK' && <Text style={{ color: C.red }}>Alasan penolakan: {x.reject_reason}</Text>}</View>)}</Card>
        <Card><H t="Anggota tim hari ini" />{team.filter(t => t.id !== me?.id).map(t => <View key={t.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderColor: C.line, paddingTop: 8 }}>
          <Avatar path={t.avatar_path} name={t.full_name} /><View style={{ flex: 1 }}><Text style={{ fontWeight: '700' }}>{t.full_name}</Text><Text style={{ color: C.mut }}>{today_(t.id)}</Text></View></View>)}
          <Btn soft t="Ajukan koreksi absensi untuk anggota tim" onPress={() => setCorr(true)} /></Card>
      </View></ScrollView><EmpIsland active="tim" />
      {rec && <Ask title={rec.r === 'MENDUKUNG' ? 'Mendukung pengajuan' : 'Tidak mendukung pengajuan'} fields={[{ k: 'n', label: 'Catatan untuk admin dan manager (boleh kosong)' }]} onClose={() => setRec(null)}
        onOk={async v => { const { error } = await supabase.rpc('head_recommend', { p_kind: rec.x.k, p_id: rec.x.id, p_rec: rec.r, p_note: v.n || null }); setRec(null); if (!error) load(); }} />}
      {corr && me && <CorrectionForm role="KEPALA_UNIT" targets={team.map(t => ({ id: t.id, name: t.full_name }))} onClose={() => setCorr(false)} onDone={() => { setCorr(false); load(); }} />}</>);
}
