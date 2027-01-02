import { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet, Modal, Alert, ActivityIndicator, ScrollView } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Location from 'expo-location';
import { supabase } from '../../lib/supabase';
import { useRouter } from 'expo-router';
import BasfView from '../../lib/BasfView';
import { Ask, Pick, Btn, Hero, wib, today, hm, notify, toast, Pulse, Reveal, Bar, ask as confirmBox } from '../../lib/ui';
import LeaveForm from '../../lib/LeaveForm';
import CorrectionForm from '../../lib/CorrectionForm';
import { avatarUrl } from '../../lib/media';
import * as ImageManipulator from 'expo-image-manipulator';
import { EmpIsland } from '../../lib/Nav';
import { toUiRole } from '../../lib/session';
import Ann from '../../lib/Ann';
import { unlock } from '../../lib/auth';
import { scheduleReminder } from '../../lib/reminder';

type Kind = 'CHECK_IN' | 'MIDDAY' | 'CHECK_OUT';
const LABEL: Record<Kind, string> = { CHECK_IN: 'Absen masuk', MIDDAY: 'Absen siang', CHECK_OUT: 'Absen pulang' };
const REASONS = ['Sedang ada orderan', 'Ke bengkel', 'Isi solar', 'Ke kantor'];
const rp = (n: number) => 'Rp ' + n.toLocaleString('id-ID');

export default function Absen() {
  const [me, setMe] = useState<any>(null); const [done, setDone] = useState<any[]>([]); const [holiday, setHoliday] = useState<string | null>(null);
  const [saldo, setSaldo] = useState(0); const [cam, setCam] = useState(false); const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<any>(null); const router = useRouter(); const [ask2, setAsk2] = useState(false);
  const [grp, setGrp] = useState<null | Kind>(null); const [roster, setRoster] = useState<any[] | null>(null); const [shotG, setShotG] = useState<any>(null);
  const [more, setMore] = useState(false); const [corr, setCorr] = useState(false); const [, tick] = useState(0);
  const [cuti, setCuti] = useState<any>(null); const [quota, setQuota] = useState<any>(null); const [fineBal, setFineBal] = useState<any>(null); const [sp, setSp] = useState<any>(null); const [fineCfg, setFineCfg] = useState({ t1: 10000, t2: 25000, t3: 50000 });
  useEffect(() => { const i = setInterval(() => tick(x => x + 1), 15000); return () => clearInterval(i); }, []); const [ask, setAsk] = useState<null | 'izin' | 'sakit' | 'awal' | 'cuti' | 'keluar'>(null); const [perm, askPerm] = useCameraPermissions(); const ref = useRef<CameraView>(null);

  const load = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    const { data: p } = await supabase.from('profiles').select('*').eq('id', user!.id).single(); setMe(p);
    const { data: a } = await supabase.from('attendance').select('*').eq('user_id', user!.id).eq('work_date', today()); setDone(a ?? []);
    const { data: h } = await supabase.from('holidays').select('reason').eq('day', today()).maybeSingle(); setHoliday(h?.reason ?? null);
    const { data: b } = await supabase.from('advance_balance').select('saldo').eq('user_id', user!.id).maybeSingle(); setSaldo(Number(b?.saldo ?? 0));
    const { data: per } = await supabase.from('periods').select('starts_on,ends_on').eq('unit', p.unit).eq('status', 'OPEN').maybeSingle();
    if (per && (p.unit === 'BIRUNI' || p.unit === 'BASC')) { const { data: q } = await supabase.from('attendance').select('allowance').eq('user_id', user!.id).eq('kind', 'CHECK_IN').gte('work_date', per.starts_on).lte('work_date', per.ends_on); setQuota({ a1: (q ?? []).filter((x: any) => x.allowance === 'A1').length, a2: (q ?? []).filter((x: any) => x.allowance === 'A2').length }); }
    if (p.unit === 'BIRUNI') {
      const { data: fb } = await supabase.from('fine_balance').select('*').eq('user_id', user!.id).maybeSingle(); setFineBal(fb);
      const { data: cb } = await supabase.from('cuti_balance').select('*').eq('user_id', user!.id).maybeSingle(); setCuti(cb);
      const { data: st } = await supabase.from('settings').select('*').in('key', ['fine_biruni_t1', 'fine_biruni_t2', 'fine_biruni_t3']);
      const g = (k: string, d: number) => Number(st?.find((x: any) => x.key === k)?.value ?? d); setFineCfg({ t1: g('fine_biruni_t1', 10000), t2: g('fine_biruni_t2', 25000), t3: g('fine_biruni_t3', 50000) });
    }
    const { data: w } = await supabase.from('warning_letters').select('*').eq('user_id', user!.id).order('issued_at', { ascending: false }).limit(1).maybeSingle(); setSp(w);
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (me?.role === 'manager') router.replace('/(app)/admin'); }, [me]);
  useEffect(() => { if (me && me.role !== 'manager') scheduleReminder(me.unit); }, [me?.unit, me?.role]);
  if (!me) return <ActivityIndicator style={{ flex: 1 }} />;

  const dw = wib().getUTCDay();
  const flow: Kind[] = me.unit === 'BIRUNI' ? ['CHECK_IN'] : me.unit === 'BASC' ? (dw === 6 ? ['CHECK_IN', 'CHECK_OUT'] : ['CHECK_IN', 'MIDDAY', 'CHECK_OUT']) : ['CHECK_IN', 'CHECK_OUT'];
  const next = flow.find(k => !done.some(d => d.kind === k));
  const QT: any = { BIRUNI: [2, 1], BASC: [2, 2] }, qt = QT[me.unit];
  const left1 = qt && quota ? qt[0] - quota.a1 : null, left2 = qt && quota ? qt[1] - quota.a2 : null;
  const warnHard = me.unit === 'BASC' && !!quota && left1 === 0 && left2 === 0;
  const needGps = !!grp || me.unit === 'IDSUCON' || (me.unit === 'BASC' && next === 'MIDDAY');

  async function send(shot: { uri: string; at: Date; lat?: number; lng?: number }, kind: Kind, reason?: string) {
    setBusy(true);
    try {
      const path = `${me.id}/${today()}-${kind}.jpg`;
      const buf = await (await fetch(shot.uri)).arrayBuffer();
      await supabase.storage.from('photos').upload(path, buf, { contentType: 'image/jpeg', upsert: true });
      const { error } = await supabase.rpc('record_attendance', { p_kind: kind, p_captured: shot.at.toISOString(), p_photo: path, p_lat: shot.lat ?? null, p_lng: shot.lng ?? null, p_reason: reason ?? null });
      if (error) { if (error.message.includes('ALASAN_WAJIB')) { setPending({ shot, kind }); return; } throw error; }
      setPending(null); await load();
    } catch (e: any) { notify('Gagal', e.message ?? 'Coba lagi'); } finally { setBusy(false); }
  }
  async function start() { if (!(await unlock())) return; if (!perm?.granted) await askPerm(); setCam(true); }
  async function snap() {
    if (!next && !grp) return;
    const at = new Date(); // waktu absen = saat tombol jepret ditekan
    const pic = await ref.current?.takePictureAsync({ quality: 0.5 }); setCam(false); if (!pic) return;
    const small = await ImageManipulator.manipulateAsync(pic.uri, [{ resize: { width: 720 } }], { compress: 0.6, format: ImageManipulator.SaveFormat.JPEG }); // foto dikecilkan agar hemat penyimpanan
    let lat, lng;
    if (needGps) {
      const ok = await Location.requestForegroundPermissionsAsync(); if (ok.status !== 'granted') return notify('GPS wajib', 'Izinkan lokasi untuk absen.');
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }); if ((pos as any).mocked) return notify('Lokasi palsu terdeteksi', 'Matikan aplikasi lokasi palsu lalu coba lagi.'); lat = pos.coords.latitude; lng = pos.coords.longitude;
    }
    if (grp) { const { data } = await supabase.rpc('group_roster', { p_kind: grp }); setShotG({ uri: small.uri, at, lat, lng }); setRoster(data ?? []); return; }
    send({ uri: small.uri, at, lat, lng }, next!);
  }

  return (
    <><ScrollView style={{ flex: 1, backgroundColor: '#F1F4FB' }} contentContainerStyle={[s.c, { paddingBottom: 130 }]} keyboardShouldPersistTaps="handled">
      <Hero bleed={20} avatarUri={avatarUrl(me.avatar_path)} name={me.full_name} sub={me.unit + (me.is_head ? ' · Kepala unit' : '')} clock={wib().toISOString().slice(11, 16).replace(':', '.')} onOut={() => supabase.auth.signOut()} />
      {me.role === 'admin' && <Pressable onPress={() => router.replace('/(app)/admin')} style={{ backgroundColor: '#2B3FD6', paddingVertical: 13, paddingHorizontal: 16, borderRadius: 14, alignItems: 'center' }}><Text style={{ color: '#fff', fontWeight: '800' }}>🛠️ Kembali ke Panel Admin</Text></Pressable>}
      <Ann />
      <Reveal>
      {sp && sp.work_date === today() && <View style={s.sp}><Text style={s.spt}>⚠️ SURAT PERINGATAN SP-{sp.level} DITERBITKAN</Text><Text style={{ color: '#fff' }}>Anda terlambat setelah semua allowance habis. Hubungi Admin.</Text></View>}
      {warnHard && <View style={s.sp}><Text style={s.spt}>⚠️ PERINGATAN KERAS</Text><Text style={{ color: '#fff' }}>Seluruh allowance keterlambatan Anda sudah HABIS. Jika masih terlambat, Anda akan diberikan SURAT PERINGATAN.</Text></View>}
      {qt && quota && <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <Text style={s.chip}>Allowance {me.unit === 'BIRUNI' ? '09.10' : '08.10'}: sisa {left1}/{qt[0]}</Text><Text style={s.chip}>Allowance {me.unit === 'BIRUNI' ? '09.30' : '08.30'}: sisa {left2}/{qt[1]}</Text></View>}
      {me.unit === 'BASC' && quota && !warnHard && left1! + left2! <= 1 && <View style={[s.sp, { backgroundColor: '#B26A00' }]}><Text style={s.spt}>⚠️ Allowance hampir habis</Text><Text style={{ color: '#fff' }}>Jika semua allowance habis dan Anda masih terlambat, Anda akan menerima Surat Peringatan.</Text></View>}
      {me.unit === 'BIRUNI' && <View style={s.info}><Text style={{ fontWeight: '800' }}>Denda keterlambatan (jika allowance tidak menutup)</Text>
        <Text>09.11–09.15: {rp(fineCfg.t1)} · 09.16–09.30: {rp(fineCfg.t2)} · setelah 09.30: {rp(fineCfg.t3)}</Text>
        {fineBal && <Text style={{ fontWeight: '800', color: '#C62828' }}>Denda belum dibayar: {rp(Number(fineBal.total_denda) - Number(fineBal.total_bayar))}</Text>}
        {cuti && <Text style={{ fontWeight: '800', color: '#2B3FD6' }}>Sisa cuti {cuti.year}: {cuti.jatah - cuti.terpakai - cuti.menunggu} dari {cuti.jatah} hari kerja{cuti.menunggu > 0 ? ` (${cuti.menunggu} menunggu persetujuan)` : ''}</Text>}</View>}
      {me.unit === 'BASF' ? <BasfView me={me} />
        : holiday ? <Text style={s.info}>Hari libur: {holiday}</Text>
        : me.exempt && me.unit === 'IDSUCON' ? <Text style={s.info}>Anda dibebaskan dari absensi harian.</Text>
        : <>
            {flow.length > 0 && <View style={s.info}><Text style={{ fontWeight: '800' }}>Progres absen hari ini: {done.length} dari {flow.length}</Text><Bar pct={(done.length / flow.length) * 100} color={done.length === flow.length ? '#17724F' : '#2B3FD6'} /></View>}
            {done.map(d => <Text key={d.id} style={[s.done, d.allowance === 'LATE' && { color: '#C62828' }]}>
              {LABEL[d.kind as Kind]} {hm(d.captured_at)}
              {d.allowance === 'A1' ? ' · allowance 1' : d.allowance === 'A2' ? ' · allowance 2' : d.allowance === 'LATE' ? ' · terlambat' : ''}{Number(d.fine) > 0 ? ` · denda ${rp(Number(d.fine))}` : ''}
              {d.overtime_hours ? ` · lembur ${d.overtime_hours} jam` : ''}</Text>)}
            {me.unit !== 'IDSUCON' && <Pulse on={!!next && !busy}><Pressable disabled={!next || busy} style={[s.btn, (!next || busy) && { backgroundColor: '#C9D0D8' }]}
              onPress={() => (warnHard && next === 'CHECK_IN') ? confirmBox('⚠️ PERINGATAN KERAS', 'Seluruh allowance keterlambatan Anda sudah HABIS. Jika Anda masih terlambat hari ini, Anda akan diberikan SURAT PERINGATAN.', start, 'Saya mengerti, lanjut') : start()}>
              <Text style={s.bt}>{next ? LABEL[next] : 'Absensi hari ini selesai'}</Text></Pressable></Pulse>}
            {me.unit === 'IDSUCON' && (['CHECK_IN', 'CHECK_OUT'] as Kind[]).map(k => <Btn key={k} disabled={done.some(d => d.kind === k)} t={k === 'CHECK_IN' ? 'Absen masuk' : 'Absen pulang'} onPress={async () => { if (!(await unlock())) return; if (!perm?.granted) await askPerm(); setGrp(k); setCam(true); }} />)}
            <Btn soft t="Izin / sakit / pulang awal" onPress={() => setMore(true)} />
          </>}
      <Pressable style={s.saldo} onPress={() => router.push('/(app)/catatan')}><Text>📋 Catatan pengajuan ditolak</Text></Pressable>
      <Pressable style={s.saldo} onPress={() => router.push('/(app)/riwayat')}><Text>📅 Riwayat & rekap saya</Text></Pressable>
      <Pressable style={s.saldo} onPress={() => router.push('/(app)/panjar')}><Text>💳 Saldo panjar · lihat riwayat</Text><Text style={{ fontWeight: '700' }}>{rp(saldo)}</Text></Pressable>
      <Pressable onPress={() => supabase.auth.signOut()}><Text style={{ color: '#5B6773', textAlign: 'center' }}>Keluar</Text></Pressable>

      </Reveal>
      <Modal visible={cam} animationType="slide" onRequestClose={() => { setCam(false); setGrp(null); }}><View style={{ flex: 1, backgroundColor: '#000' }}>
        <CameraView ref={ref} style={{ flex: 1 }} facing={grp ? 'back' : 'front'} />
        <Pressable onPress={() => { setCam(false); setGrp(null); }} style={{ position: 'absolute', top: 48, left: 16, backgroundColor: '#0009', borderRadius: 14, paddingVertical: 10, paddingHorizontal: 16 }}><Text style={{ color: '#fff', fontWeight: '700' }}>← Kembali</Text></Pressable>
        <Pressable style={s.shutter} onPress={snap}><Text style={s.bt}>Jepret foto</Text></Pressable></View></Modal>
      <Modal visible={!!pending} transparent animationType="fade"><View style={s.ov}><View style={s.sheet}>
        <Text style={{ fontSize: 18, fontWeight: '700' }}>Anda di luar radius 50 m. Pilih alasan:</Text>
        {REASONS.map(r => <Pressable key={r} style={s.r} onPress={() => send(pending.shot, pending.kind, r)}><Text>{r}</Text></Pressable>)}
        <Pressable style={s.r} onPress={() => setAsk2(true)}><Text>Lainnya (tulis keterangan)</Text></Pressable>
      </View></View></Modal>
      {ask2 && <Ask title="Lainnya" fields={[{ k: 'r', label: 'Keterangan' }]} onClose={() => setAsk2(false)} onOk={v => { setAsk2(false); if (v.r.trim()) send(pending.shot, pending.kind, 'Lainnya: ' + v.r.trim()); }} />}
      {roster && <Pick title="Siapa yang hadir?" items={roster.map(r => ({ id: r.id, name: r.full_name }))} locked={roster.filter(r => r.done).map(r => r.id)}
        onClose={() => { setRoster(null); setGrp(null); }}
        onOk={async ids => { try { const path = `${me.id}/${today()}-GROUP-${grp}.jpg`;
          await supabase.storage.from('photos').upload(path, await (await fetch(shotG.uri)).arrayBuffer(), { contentType: 'image/jpeg', upsert: true });
          const { error } = await supabase.rpc('record_group', { p_kind: grp, p_captured: shotG.at.toISOString(), p_photo: path, p_lat: shotG.lat, p_lng: shotG.lng, p_ids: ids });
          if (error) throw error; setRoster(null); setGrp(null); load(); } catch (e: any) { notify('Gagal', e.message); } }} />}
      <Modal visible={more} transparent animationType="fade"><View style={s.ov}><View style={s.sheet}>
        <Btn soft t="Ajukan izin" onPress={() => { setMore(false); setAsk('izin'); }} /><Btn soft t="Ajukan izin keluar kantor · selfie + GPS wajib" onPress={() => { setMore(false); setAsk('keluar'); }} />{me.unit === 'BIRUNI' && <Btn soft t="Ajukan cuti" onPress={() => { setMore(false); setAsk('cuti'); }} />}<Btn soft t="Ajukan sakit" onPress={() => { setMore(false); setAsk('sakit'); }} />
        <Btn soft t="Ajukan pulang lebih awal" onPress={() => { setMore(false); setAsk('awal'); }} /><Btn soft t="Ajukan koreksi absensi" onPress={() => { setMore(false); setCorr(true); }} /><Btn t="Tutup" onPress={() => setMore(false)} /></View></View></Modal>
      {corr && <CorrectionForm role={toUiRole(me.role)} targets={[{ id: me.id, name: me.full_name }]} onClose={() => setCorr(false)} onDone={() => { setCorr(false); load(); }} />}
      {ask && <LeaveForm kind={ask} onClose={() => setAsk(null)} onDone={() => { setAsk(null); load(); }} />}
    </ScrollView>
      <EmpIsland active="absen" />
    </>
  );
}
const s = StyleSheet.create({ sp: { backgroundColor: '#C62828', borderRadius: 18, padding: 14, gap: 4 }, spt: { color: '#fff', fontWeight: '800', fontSize: 16 }, chip: { backgroundColor: '#E8ECFF', color: '#2B3FD6', fontWeight: '700', borderRadius: 99, paddingVertical: 6, paddingHorizontal: 12, overflow: 'hidden' }, c: { flexGrow: 1, padding: 20, paddingTop: 0, gap: 10, backgroundColor: '#F1F4FB' }, n: { fontSize: 20, fontWeight: '800' }, u: { color: '#5B6773' },
  clock: { fontSize: 64, fontWeight: '800', marginVertical: 8 }, info: { fontSize: 17, backgroundColor: '#DDF0F7', padding: 14, borderRadius: 12 }, done: { fontSize: 16, fontWeight: '600', color: '#17724F' },
  btn: { backgroundColor: '#2B3FD6', borderRadius: 16, padding: 24, alignItems: 'center', marginTop: 8 }, bt: { color: '#fff', fontSize: 20, fontWeight: '800' },
  saldo: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: '#fff', borderRadius: 14, padding: 16, marginTop: 12 },
  shutter: { backgroundColor: '#2B3FD6', padding: 22, alignItems: 'center', margin: 20, borderRadius: 16 },
  ov: { flex: 1, backgroundColor: '#0008', justifyContent: 'flex-end' }, sheet: { backgroundColor: '#fff', padding: 20, gap: 8, borderTopLeftRadius: 18, borderTopRightRadius: 18 },
  r: { backgroundColor: '#E8ECFF', padding: 16, borderRadius: 12 } });
