import { useCallback, useEffect, useState } from 'react';
import { View, Text, ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import { supabase } from '../../lib/supabase';
import { EmpIsland } from '../../lib/Nav';
import { Avatar, avatarUrl } from '../../lib/media';
import { stageColor, stageText } from '../../lib/session';
import { Ask, Btn, Card, C, H, Hero, hm, today, toast } from '../../lib/ui';

const TYPE: any = { IZIN: 'Izin', SAKIT: 'Sakit', PULANG_AWAL: 'Pulang lebih awal', CUTI: 'Cuti' };
const KIND: any = { CHECK_IN: 'Absen masuk', MIDDAY: 'Absen siang', CHECK_OUT: 'Absen pulang' };

export default function Tim() {
  const router = useRouter();
  const [me, setMe] = useState<any>(null);
  const [assignedUnits, setAssignedUnits] = useState<string[]>([]);
  const [team, setTeam] = useState<any[]>([]);
  const [lv, setLv] = useState<any[]>([]);
  const [cr, setCr] = useState<any[]>([]);
  const [att, setAtt] = useState<any[]>([]);
  const [ds, setDs] = useState<any[]>([]);
  const [rec, setRec] = useState<any>(null);

  const load = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { data: m, error: meError } = await supabase.from('profiles').select('*').eq('id', user.id).single();
    if (meError || !m) return;
    if (m.role !== 'unit_head') { router.replace('/(app)/absen'); return; }
    setMe(m);

    const { data: access, error: accessError } = await supabase
      .from('user_unit_access').select('unit_code').eq('user_id', user.id);
    if (accessError) return;
    const units = [...new Set((access ?? []).map((x: any) => x.unit_code))];
    setAssignedUnits(units);

    const { data: unitMembers } = units.length
      ? await supabase.from('user_unit_access').select('user_id').in('unit_code', units)
      : { data: [] as any[] };
    const memberIds = [...new Set([user.id, ...(unitMembers ?? []).map((x: any) => x.user_id)])];

    const { data: t } = await supabase.from('profiles')
      .select('id,full_name,unit,avatar_path,role')
      .in('id', memberIds).eq('active', true).order('full_name');
    setTeam(t ?? []);

    const d = today();
    const [a, s, l, c] = await Promise.all([
      supabase.from('attendance').select('user_id,kind,captured_at,allowance').eq('work_date', d),
      supabase.from('day_status').select('user_id,status').eq('work_date', d),
      supabase.from('leave_requests').select('*, profiles(full_name,unit)').order('created_at', { ascending: false }).limit(60),
      supabase.from('attendance_correction_requests').select('*, profiles(full_name,unit)').order('submitted_at', { ascending: false }).limit(60),
    ]);
    setAtt(a.data ?? []);
    setDs(s.data ?? []);
    setLv(l.data ?? []);
    setCr(c.data ?? []);
  }, []);

  useEffect(() => { load(); }, [load]);

  const name = (id: string) => team.find(t => t.id === id)?.full_name ?? 'Karyawan';
  const all = [
    ...lv.map(x => ({ ...x, k: 'LEAVE' })),
    ...cr.map(x => ({ ...x, k: 'CORR' })),
  ].sort((a, b) => String(b.created_at ?? b.submitted_at).localeCompare(String(a.created_at ?? a.submitted_at)));

  const need = all.filter(x => x.user_id !== me?.id && x.workflow_status === 'PENDING_HEAD');
  const desc = (x: any) => {
    if (x.k === 'LEAVE') return `${TYPE[x.type] ?? x.type} · ${x.day}`;
    const p = x.proposed_snapshot ?? {};
    return `Koreksi ${p.work_date ?? '-'} · ${KIND[p.kind] ?? p.kind ?? 'Absensi'}`;
  };
  const reason = (x: any) => x.k === 'LEAVE' ? x.reason : x.request_note;
  const status = (x: any) => x.workflow_status ?? 'PENDING_ADMIN';
  const todayStatus = (id: string) => {
    const ci = att.find(a => a.user_id === id && a.kind === 'CHECK_IN');
    const s = ds.find(x => x.user_id === id);
    return s ? s.status : ci ? `Masuk ${hm(ci.captured_at)}${ci.allowance === 'LATE' ? ' (terlambat)' : ''}` : 'Belum absen';
  };

  async function recommend(x: any, recommendation: 'SUPPORT' | 'NOT_SUPPORT', note?: string | null) {
    const result = x.k === 'LEAVE'
      ? await supabase.rpc('head_recommend_leave', {
          p_leave_request_id: x.id,
          p_recommendation: recommendation,
          p_note: note,
        })
      : await supabase.rpc('head_forward_attendance_correction', {
          p_request_id: x.id,
          p_recommendation: recommendation,
          p_note: note,
        });
    if (result.error) {
      toast('Gagal mengirim rekomendasi: ' + result.error.message, 'err');
      return;
    }
    setRec(null);
    await load();
  }

  return (
    <>
      <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ gap: 12, paddingBottom: 130 }}>
        <Hero
          name={me?.full_name ?? ' '}
          sub={`Kepala unit ${assignedUnits.join(', ') || me?.unit || ''}`}
          avatarUri={avatarUrl(me?.avatar_path)}
          onOut={() => router.replace('/(app)/absen')}
          outLabel="Kembali"
        />
        <View style={{ paddingHorizontal: 16, gap: 12 }}>
          <Card>
            <H t="Perlu rekomendasi Anda" />
            <Text style={{ color: C.mut }}>Rekomendasi Anda membantu admin dan manager memutuskan. Pengajuan tetap diproses walaupun tanpa rekomendasi.</Text>
            {!need.length && <Text style={{ color: C.mut }}>Tidak ada pengajuan yang menunggu.</Text>}
            {need.map(x => (
              <View key={x.k + x.id} style={{ borderTopWidth: 1, borderColor: C.line, paddingTop: 8, gap: 6 }}>
                <Text style={{ fontWeight: '800' }}>{x.profiles?.full_name ?? name(x.user_id)}</Text>
                <Text>{desc(x)}</Text>
                <Text style={{ color: C.mut }}>Alasan: {reason(x) ?? '-'}</Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <View style={{ flex: 1 }}><Btn t="Mendukung" onPress={() => setRec({ x, recommendation: 'SUPPORT', note: null })} /></View>
                  <View style={{ flex: 1 }}><Btn red t="Tidak mendukung" onPress={() => setRec({ x, recommendation: 'NOT_SUPPORT', note: null })} /></View>
                </View>
              </View>
            ))}
          </Card>

          <Card>
            <H t="Status pengajuan unit Anda" />
            {!all.length && <Text style={{ color: C.mut }}>Belum ada pengajuan.</Text>}
            {all.slice(0, 20).map(x => (
              <View key={x.k + x.id} style={{ borderTopWidth: 1, borderColor: C.line, paddingTop: 8 }}>
                <Text style={{ fontWeight: '700' }}>{x.profiles?.full_name ?? name(x.user_id)} · {desc(x)}</Text>
                <Text style={{ fontWeight: '700', color: stageColor(status(x)) }}>{stageText(status(x))}</Text>
                {status(x) === 'REJECTED' && <Text style={{ color: C.red }}>Alasan penolakan: {x.manager_decision_note ?? x.decision_note ?? x.reject_reason ?? '-'}</Text>}
              </View>
            ))}
          </Card>

          <Card>
            <H t="Anggota tim hari ini" />
            {team.filter(t => t.id !== me?.id).map(t => (
              <View key={t.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderColor: C.line, paddingTop: 8 }}>
                <Avatar path={t.avatar_path} name={t.full_name} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: '700' }}>{t.full_name}</Text>
                  <Text style={{ color: C.mut }}>{t.unit} · {todayStatus(t.id)}</Text>
                </View>
              </View>
            ))}
          </Card>
        </View>
      </ScrollView>
      <EmpIsland active="tim" />
      {rec && <Ask
        title={rec.recommendation === 'SUPPORT' ? 'Mendukung pengajuan' : 'Tidak mendukung pengajuan'}
        fields={[{ k: 'n', label: 'Catatan untuk admin dan manager (boleh kosong)' }]}
        onClose={() => setRec(null)}
        onOk={v => { const current = rec; setRec(null); recommend(current.x, current.recommendation, v.n || null); }}
      />}
    </>
  );
}
