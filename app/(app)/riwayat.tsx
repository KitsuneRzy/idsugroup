import { useEffect, useState } from 'react';
import { View, Text, ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import { supabase } from '../../lib/supabase';
import { EmpIsland } from '../../lib/Nav';
import { stageColor, stageText } from '../../lib/session';
import { Card, C, H, Hero, hm, today, rp } from '../../lib/ui';
const NAME: any = { HADIR: 'Hadir', IZIN: 'Izin', SAKIT: 'Sakit', CUTI: 'Cuti', ALFA: 'Alfa', PULANG_AWAL: 'Pulang lebih awal' };
const KIND: any = { CHECK_IN: 'Masuk', MIDDAY: 'Siang', CHECK_OUT: 'Pulang' }, Q: any = { BIRUNI: [2, 1], BASC: [2, 2] };
export default function Riwayat() {
  const router = useRouter(); const [d, setD] = useState<any>(null);
  useEffect(() => { (async () => {
    const { data: { user } } = await supabase.auth.getUser();
    const { data: me } = await supabase.from('profiles').select('*').eq('id', user!.id).single();
    const { data: per } = await supabase.from('periods').select('*').eq('unit', me.unit).eq('status', 'OPEN').maybeSingle();
    if (!per) return setD({ me, per: null });
    const [a, s, h] = await Promise.all([
      supabase.from('attendance').select('*').eq('user_id', me.id).gte('work_date', per.starts_on).lte('work_date', per.ends_on),
      supabase.from('day_status').select('*').eq('user_id', me.id).gte('work_date', per.starts_on).lte('work_date', per.ends_on),
      supabase.from('holidays').select('day,reason')]);
    const { data: lr } = await supabase.from('leave_requests').select('*').eq('user_id', me.id).order('created_at', { ascending: false }).limit(20);
    const { data: fb } = await supabase.from('fine_balance').select('*').eq('user_id', me.id).maybeSingle();
    const { data: cb } = await supabase.from('cuti_balance').select('*').eq('user_id', me.id).maybeSingle();
    const { data: cr } = await supabase.from('attendance_correction_requests').select('*').eq('user_id', me.id).order('submitted_at', { ascending: false }).limit(15);
    const { data: spl } = await supabase.from('warning_letters').select('*').eq('user_id', me.id).order('issued_at', { ascending: false });
    setD({ me, per, att: a.data ?? [], ds: s.data ?? [], hol: h.data ?? [], lr: lr ?? [], fb, cb, cr: cr ?? [], sp: spl ?? [] });
  })(); }, []);
  const sum: any = { hadir: 0, late: 0, izin: 0, sakit: 0, cuti: 0, alfa: 0, a1: 0, a2: 0, lem: 0, fine: 0 }, rows: any[] = [];
  if (d?.per) {
    const end = today() < d.per.ends_on ? today() : d.per.ends_on;
    for (let x = new Date(d.per.starts_on + 'T00:00:00Z'); x.toISOString().slice(0, 10) <= end; x = new Date(x.getTime() + 864e5)) {
      const day = x.toISOString().slice(0, 10), dw = x.getUTCDay(), hol = d.hol.find((h: any) => h.day === day);
      const at = d.att.filter((r: any) => r.work_date === day).sort((p: any, q: any) => p.captured_at < q.captured_at ? -1 : 1);
      const st = d.ds.find((r: any) => r.work_date === day), ci = at.find((r: any) => r.kind === 'CHECK_IN');
      if ((dw === 0 || hol) && !st) continue;
      let label = '', color = C.ok;
      if (st) { label = NAME[st.status] + (st.note ? ' · ' + st.note : ''); color = st.status === 'ALFA' ? C.red : '#8A5300';
        if (['HADIR', 'PULANG_AWAL'].includes(st.status)) sum.hadir++; else if (st.status === 'IZIN') sum.izin++; else if (st.status === 'SAKIT') sum.sakit++; else if (st.status === 'CUTI') sum.cuti++; else if (st.status === 'ALFA') sum.alfa++; }
      else if (ci) { sum.hadir++; label = 'Hadir'; if (ci.allowance === 'A1') { sum.a1++; label += ' · allowance 1'; color = '#8A5300'; } else if (ci.allowance === 'A2') { sum.a2++; label += ' · allowance 2'; color = '#8A5300'; } else if (ci.allowance === 'LATE') { sum.late++; sum.fine += Number(ci.fine ?? 0); label += ' · terlambat' + (Number(ci.fine) > 0 ? ' · denda ' + rp(Number(ci.fine)) : ''); color = C.red; } }
      else if (d.me.unit !== 'BASF') { sum.alfa++; label = 'Alfa (tidak ada absen)'; color = C.red; } else continue;
      sum.lem += at.reduce((s: number, r: any) => s + (r.overtime_hours ?? 0), 0);
      rows.push({ day, label, color, times: at.map((r: any) => `${KIND[r.kind]} ${hm(r.captured_at)}`).join(' · ') });
    }
  }
  const q = d?.me && Q[d.me.unit], T = (n: any, l: string, c?: string) => <View key={l} style={{ flex: 1, minWidth: '30%', backgroundColor: '#fff', borderRadius: 18, padding: 14 }}><Text style={{ fontSize: 26, fontWeight: '800', color: c }}>{n}</Text><Text style={{ color: C.mut, fontSize: 12 }}>{l}</Text></View>;
  return (
    <><ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ gap: 12, paddingBottom: 130 }}>
      <Hero name={d?.me?.full_name ?? ' '} sub={d?.per ? `Periode ${d.per.starts_on} s/d ${d.per.ends_on}` : 'Riwayat & rekap'} onOut={() => router.replace('/(app)/absen')} outLabel="Kembali" />
      <View style={{ paddingHorizontal: 16, gap: 12 }}>
        {d && !d.per && <Card><Text>Belum ada periode yang OPEN untuk unit Anda.</Text></Card>}
        {d?.per && <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{T(sum.hadir, 'Hadir', C.ok)}{T(sum.late, 'Terlambat', C.red)}{T(sum.izin, 'Izin')}{T(sum.sakit, 'Sakit')}{T(sum.cuti, 'Cuti')}{T(sum.alfa, 'Alfa', C.red)}{d.me.unit === 'IDSUCON' && T(sum.lem, 'Jam lembur')}{d.me.unit === 'BIRUNI' && T(rp(sum.fine), 'Total denda', C.red)}</View>
          {q && <Card><H t="Sisa allowance periode ini" /><Text>Allowance 1: {q[0] - sum.a1} dari {q[0]}</Text><Text>Allowance 2: {q[1] - sum.a2} dari {q[1]}</Text><Text style={{ color: C.mut }}>Kuota penuh lagi saat periode baru dimulai.</Text></Card>}
          {d.cb && <Card><H t={`Cuti tahunan ${d.cb.year}`} /><Text>Jatah: {d.cb.jatah} hari kerja · Terpakai: {d.cb.terpakai} · Menunggu: {d.cb.menunggu}</Text>
            <Text style={{ fontWeight: '800', color: C.pri }}>Sisa cuti: {d.cb.jatah - d.cb.terpakai - d.cb.menunggu} hari</Text></Card>}
          {d.fb && <Card><H t="Denda keterlambatan" /><Text>Total denda: {rp(Number(d.fb.total_denda))}</Text><Text>Sudah dibayar: {rp(Number(d.fb.total_bayar))}</Text>
            <Text style={{ fontWeight: '800', color: C.red }}>Sisa yang harus dibayar: {rp(Number(d.fb.total_denda) - Number(d.fb.total_bayar))}</Text></Card>}
          {!!d.sp?.length && <Card><H t="Surat peringatan" />{d.sp.map((x: any) => <Text key={x.id} style={{ color: C.red, fontWeight: '700' }}>SP-{x.level} · tanggal {x.work_date}</Text>)}</Card>}
          {!!d.lr?.length && <Card><H t="Pengajuan saya" />{d.lr.map((x: any) => <View key={x.id} style={{ borderTopWidth: 1, borderColor: C.line, paddingTop: 8 }}>
            <Text style={{ fontWeight: '700' }}>{({ IZIN: 'Izin', SAKIT: 'Sakit', PULANG_AWAL: 'Pulang lebih awal', CUTI: 'Cuti' } as any)[x.type]} · {x.day}</Text>
            <Text style={{ fontWeight: '700', color: x.status === 'DITOLAK' ? C.red : x.status === 'DISETUJUI' ? C.ok : '#8A5300' }}>{stageText(x.status)}{x.status === 'DITOLAK' ? ', dihitung alfa' : ''}</Text>
            {x.status === 'DITOLAK' && <Text style={{ color: C.red }}>Alasan penolakan: {x.reject_reason}</Text>}{!!x.head_rec && <Text style={{ color: C.mut }}>Kepala unit {x.head_rec === 'MENDUKUNG' ? 'mendukung' : 'tidak mendukung'}{x.head_note ? ': ' + x.head_note : ''}</Text>}</View>)}</Card>}
          {!!d.cr?.length && <Card><H t="Koreksi absensi saya" />{d.cr.map((x: any) => {
            const p = x.proposed_snapshot ?? {};
            return <View key={x.id} style={{ borderTopWidth: 1, borderColor: C.line, paddingTop: 8 }}>
              <Text style={{ fontWeight: '700' }}>{p.work_date ?? '-'} · {p.kind ?? 'Absensi'} · {p.captured_at ? hm(p.captured_at) : '-'}</Text>
              <Text style={{ fontWeight: '700', color: stageColor(x.workflow_status) }}>{stageText(x.workflow_status)}</Text>
              <Text style={{ color: C.mut }}>Alasan: {x.request_note ?? '-'}</Text>
              {x.workflow_status === 'REJECTED' && <Text style={{ color: C.red }}>Alasan penolakan: {x.decision_note ?? '-'}</Text>}
            </View>;
          })}</Card>}
          <Card><H t="Riwayat harian" />{!rows.length && <Text style={{ color: C.mut }}>Belum ada data.</Text>}
            {[...rows].reverse().map(r => <View key={r.day} style={{ borderTopWidth: 1, borderColor: C.line, paddingTop: 8 }}><Text style={{ fontWeight: '700' }}>{r.day}</Text><Text style={{ color: r.color, fontWeight: '600' }}>{r.label}</Text>{!!r.times && <Text style={{ color: C.mut }}>{r.times}</Text>}</View>)}</Card></>}
      </View>
    </ScrollView><EmpIsland active="riwayat" /></>);
}
