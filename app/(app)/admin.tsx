import { useCallback, useEffect, useState } from 'react';
import { useRouter, Link } from 'expo-router';
import { View, Text, ScrollView, Switch, Alert, Pressable, Modal, Image, Linking, Platform } from 'react-native';
import * as Location from 'expo-location';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { supabase } from '../../lib/supabase';
import { buildAll } from '../../lib/report';
import { Avatar, SignedImg, avatarUrl, useSignedUrls, Viewer } from '../../lib/media';
import PasswordCard from '../../lib/PasswordCard';
import ProfileSettings from '../../lib/ProfileSettings';
import { changeAvatar } from '../../lib/avatar';
import { ROLE_LABEL, stageColor, stageText, toUiRole, toDbRole } from '../../lib/session';
import { Btn, Card, Ask, Chips, H, Hero, In, Island, Kpi, Skeleton, Bar, Pick, C, today, rp, hm, wib, setOffset, TZ_OFFSET, notify, ask, toast, friendly } from '../../lib/ui';
import { exportExcel } from '../../lib/excel';
const UNITS = ['BIRUNI', 'BASF', 'BASC', 'IDSUCON'];
const TABS = ['Ringkasan', 'Karyawan', 'Periode', 'Kalender', 'Panjar', 'Izin', 'Laporan', 'Koreksi', 'Pengumuman', 'Perangkat', 'Lokasi', 'Pengaturan'];
const err = (e: any) => toast('Gagal: ' + friendly(String(e?.message ?? e)), 'err');

const MAIN = [{ k: 'Ringkasan', icon: '📊', label: 'Ringkasan' }, { k: 'Pengajuan', icon: '✅', label: 'Pengajuan' }, { k: 'Karyawan', icon: '👥', label: 'Karyawan' }, { k: 'Laporan', icon: '📄', label: 'Laporan' }, { k: '__more', icon: '⋯', label: 'Lainnya' }];
const MORE = [['Pencarian', '🔎'], ['Arsip Dokumen', '🗂️'], ['Absensi saya', '🕘'], ['Periode', '🗓️'], ['Kalender', '🎌'], ['Panjar', '💰'], ['Denda', '🧾'], ['Cuti', '🏖️'], ['Surat', '⚠️'], ['Koreksi', '🛠️'], ['Pengumuman', '📢'], ['Perangkat', '📱'], ['Lokasi', '📍'], ['Pengaturan', '⚙️'], ['Riwayat Aktivitas', '📋'], ['Profil', '👤']];
export default function Admin() {
  const router = useRouter();
  const [t, setT] = useState('Ringkasan'); const [more, setMore] = useState(false); const [me, setMe] = useState<any>(null);
  useEffect(() => {
    let alive = true;
    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) { router.replace('/'); return; }
      const { data } = await supabase.from('profiles').select('*').eq('id', user.id).single();
      if (!data || !['admin', 'manager'].includes(data.role)) { router.replace('/(app)/absen'); return; }
      if (alive) setMe(data);
    });
    return () => { alive = false; };
  }, [router]);
  const role = toUiRole(me?.role ?? 'admin');
  if (!me) return <View style={{ flex: 1, backgroundColor: C.bg, padding: 24 }}><Skeleton /></View>;
  const mainItems = role === 'MANAGER'\n    ? [{ k: 'Ringkasan', icon: '📊', label: 'Ringkasan' }, { k: 'Pengajuan', icon: '✅', label: 'Pengajuan' }, { k: 'Absensi', icon: '🕘', label: 'Absensi' }, { k: 'Karyawan', icon: '👥', label: 'Karyawan' }, { k: 'Laporan', icon: '📄', label: 'Laporan' }, { k: '__more', icon: '⋯', label: 'Lainnya' }]\n    : [{ k: 'Ringkasan', icon: '🛠️', label: t === 'Ringkasan' ? 'Absensi saya' : 'Panel Admin' }, { k: 'Absensi', icon: '🕘', label: 'Absensi' }, ...MAIN.filter(x => !['Ringkasan', '__more'].includes(x.k)), { k: '__more', icon: '⋯', label: 'Lainnya' }];
  // Manager hanya mendapat menu pengawasan, pelaporan, dan keputusan akhir.
  const managerAllowed = ['Absensi', 'Monitoring Absensi', 'Pencarian', 'Arsip Dokumen', 'Surat', 'Riwayat Aktivitas', 'Profil'];
  const menu = role === 'MANAGER' ? MORE.filter(([k]) => managerAllowed.includes(k)) : MORE;
  const managerTabs = ['Ringkasan', 'Pengajuan', 'Karyawan', 'Laporan', 'Absensi', ...managerAllowed];
  const setTab = (next: string) => {
    if (role === 'MANAGER' && !managerTabs.includes(next)) return;
    setT(next);
  };
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Hero name={me?.full_name ?? 'Akun'} avatarUri={avatarUrl(me?.avatar_path)} sub={`${ROLE_LABEL[role]} · semua unit · ${t}`} onOut={() => supabase.auth.signOut()} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 130 }}>
        {t === 'Ringkasan' && role === 'ADMIN' && <AdminReminders onOpen={() => setT('Pengajuan')} />}{t === 'Ringkasan' && (role === 'MANAGER' ? <ManagerDashboard /> : <Ringkasan />)}{t === 'Pengajuan' && <Pengajuan role={role} />}{t === 'Karyawan' && <Karyawan role={role} />}{t === 'Laporan' && <Laporan role={role} />}
        {role === 'ADMIN' && t === 'Periode' && <Periode />}{role === 'ADMIN' && t === 'Kalender' && <Kalender />}{role === 'ADMIN' && t === 'Panjar' && <Panjar />}{role === 'ADMIN' && t === 'Denda' && <Denda />}{role === 'ADMIN' && t === 'Cuti' && <CutiAdmin />}{t === 'Surat' && <Surat role={role} />}
        {role === 'ADMIN' && t === 'Koreksi' && <Koreksi role={role} />}{role === 'ADMIN' && t === 'Pengumuman' && <Pengumuman />}{role === 'ADMIN' && t === 'Perangkat' && <Perangkat />}{role === 'ADMIN' && t === 'Lokasi' && <Lokasi />}{role === 'ADMIN' && t === 'Pengaturan' && <Pengaturan />}
        {role === 'MANAGER' && (t === 'Absensi' || t === 'Monitoring Absensi') && <MonitoringAbsensi />}{t === 'Riwayat Aktivitas' && <Aktivitas />}{t === 'Pencarian' && <PencarianGlobal />}{t === 'Arsip Dokumen' && <ArsipDokumen />}{t === 'Profil' && <ProfilStaff />}
      </ScrollView>
      <Island items={mainItems} active={mainItems.some(x => x.k === t) ? t : '__more'} onPress={k => { if (k === '__more') setMore(true); else if (role === 'ADMIN' && k === 'Ringkasan' && t === 'Ringkasan') router.push('/(app)/absen'); else setTab(k); }} />
      <Modal visible={more} transparent animationType="fade" onRequestClose={() => setMore(false)}>
        <Pressable style={{ flex: 1, backgroundColor: '#0008', justifyContent: 'flex-end' }} onPress={() => setMore(false)}>
          <View style={{ backgroundColor: '#fff', borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 18, gap: 10 }}>
            <H t="Menu lainnya" />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{menu.map(([k, ic]) => <Pressable key={k} onPress={() => { setMore(false); if (k === 'Absensi saya') router.replace('/(app)/absen'); else setTab(k); }} style={{ width: '30%', flexGrow: 1, backgroundColor: C.soft, borderRadius: 18, padding: 14, alignItems: 'center' }}>
              <Text style={{ fontSize: 26 }}>{ic}</Text><Text style={{ color: C.pri, fontWeight: '700', fontSize: 12 }}>{k}</Text></Pressable>)}</View>
            <Btn soft t="Tutup" onPress={() => setMore(false)} /></View></Pressable></Modal>
    </View>);
}
function useList(table: string, sel = '*', order = 'created_at') {
  const [l, setL] = useState<any[]>([]);
  const load = useCallback(async () => {
    const { data, error } = await supabase.from(table).select(sel).order(order, { ascending: false });
    if (error) { err(error); return; }
    setL(data ?? []);
  }, [table, sel, order]);
  useEffect(() => {
    let alive = true;
    const refresh = async () => { if (alive) await load(); };
    void refresh();
    // Keep the admin/manager queue current while the panel stays open.
    const timer = setInterval(refresh, 30000);
    return () => { alive = false; clearInterval(timer); };
  }, [load]);
  return [l, load] as const;
}
const ROLES = ['KARYAWAN', 'ADMIN', 'MANAGER'];
function Karyawan({ role }: { role: string }) {
  const [l, setL] = useState<any[]>([]);
  const [unitMap, setUnitMap] = useState<Record<string, string[]>>({});
  const [f, setF] = useState({ username: '', full_name: '', unit_codes: ['BIRUNI'], role: 'KARYAWAN', password: '', employment_start_date: '' });
  const [hireDates, setHireDates] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    const [{ data: profiles, error: profileError }, { data: access, error: accessError }] = await Promise.all([
      supabase.from('profiles').select('*').order('full_name'),
      supabase.from('user_unit_access').select('user_id,unit_code'),
    ]);
    if (profileError) return err(profileError);
    if (accessError) return err(accessError);
    const rows = profiles ?? [];
    setL(rows);
    setHireDates(Object.fromEntries(rows.map((p: any) => [p.id, p.employment_start_date ?? ''])));
    const map: Record<string, string[]> = {};
    rows.forEach((p: any) => {
      const assigned = (access ?? []).filter((a: any) => a.user_id === p.id).map((a: any) => a.unit_code);
      map[p.id] = assigned.length ? assigned : [p.unit];
    });
    setUnitMap(map);
  }, []);
  useEffect(() => { load(); }, [load]);

  const upd = async (id: string, patch: any) => {
    const args: any = {
      p_user_id: id,
      p_full_name: patch.full_name ?? null,
      p_active: patch.active ?? null,
      p_exempt: patch.exempt ?? null,
      p_device_revoked: patch.device_revoked ?? null,
      p_unit_codes: patch.unit_codes ?? (patch.unit ? [patch.unit] : null),
      p_role: patch.role ? toDbRole(patch.role) : null,
    };
    const { error } = await supabase.rpc('admin_update_employee', args);
    if (error) return err(error);
    await load();
  };

  const toggleAssignedUnit = async (p: any, code: string) => {
    const current = unitMap[p.id] ?? [p.unit];
    const next = current.includes(code) ? current.filter(x => x !== code) : [...current, code];
    if (!next.length) return notify('Minimal satu unit harus dipilih');
    await upd(p.id, { unit_codes: next });
  };

  const toggleCreateUnit = (code: string) => setF(prev => {
    const next = prev.unit_codes.includes(code)
      ? prev.unit_codes.filter(x => x !== code)
      : [...prev.unit_codes, code];
    return next.length ? { ...prev, unit_codes: next } : prev;
  });

  const rm = (p: any) => ask(
    'Hapus permanen ' + p.full_name + '?',
    'Penghapusan hanya tersedia jika akun belum memiliki riwayat. Jika sudah ada riwayat, nonaktifkan akun agar data tetap utuh.',
    async () => {
      const { data, error } = await supabase.functions.invoke('delete-employee', { body: { id: p.id } });
      if (error) return err(error);
      if (data?.error) return toast(data.error, 'err');
      await load();
    },
    'Hapus'
  );

  return (<>
    {role === 'ADMIN' && <Card>
      <H t="Tambah akun" />
      <In label="Username (huruf kecil, tanpa spasi)" value={f.username} onChangeText={v => setF({ ...f, username: v })} />
      <In label="Nama lengkap" autoCapitalize="words" value={f.full_name} onChangeText={v => setF({ ...f, full_name: v })} />
      <Text style={{ fontWeight: '700' }}>Tingkat akun</Text>
      <Chips opts={ROLES.map(r => ROLE_LABEL[r])} v={ROLE_LABEL[f.role]} set={x => setF({ ...f, role: ROLES.find(r => ROLE_LABEL[r] === x)! })} />
      {f.role === 'KARYAWAN' && <In label="Tanggal pertama masuk kerja (YYYY-MM-DD) · wajib untuk karyawan" placeholder="2024-10-01" value={f.employment_start_date} onChangeText={employment_start_date => setF({ ...f, employment_start_date })} />}
      {f.role === 'MANAGER' ? <Text style={{ color: C.mut }}>Unit akun: MANAGER (tanpa absensi dan allowance).</Text> : <>
      <Text style={{ fontWeight: '700' }}>{f.role === 'ADMIN' ? 'Unit absensi admin' : 'Unit yang ditugaskan'}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {UNITS.map(code => {
          const selected = f.unit_codes.includes(code);
          return <Pressable key={code} onPress={() => toggleCreateUnit(code)} style={{ paddingVertical: 9, paddingHorizontal: 12, borderRadius: 14, backgroundColor: selected ? C.pri : C.soft }}>
            <Text style={{ color: selected ? '#fff' : C.pri, fontWeight: '700' }}>{selected ? '✓ ' : ''}{code}</Text>
          </Pressable>;
        })}
      </View></>}
      {(f.role === 'ADMIN' || f.role === 'MANAGER') && <In label="Password awal (minimal 6 karakter)" secureTextEntry value={f.password} onChangeText={password => setF({ ...f, password })} />}
      <Btn t="Simpan akun" onPress={async () => {
        if (!f.username.trim() || !f.full_name.trim()) return notify('Lengkapi dulu', 'Username dan nama lengkap wajib diisi.');
        if (f.role !== 'MANAGER' && !f.unit_codes.length) return notify('Pilih minimal satu unit');
        if (f.role === 'KARYAWAN' && !/^\d{4}-\d{2}-\d{2}$/.test(f.employment_start_date)) return notify('Tanggal pertama masuk kerja wajib diisi dengan format YYYY-MM-DD.');
        if (f.role === 'KARYAWAN' && f.employment_start_date > today()) return notify('Tanggal masuk kerja tidak boleh di masa depan.');
        if ((f.role === 'ADMIN' || f.role === 'MANAGER') && f.password.length < 6) return notify('Password akun admin/manager minimal 6 karakter');
        const { data, error } = await supabase.functions.invoke('create-employee', { body: f });
        if (error) return err(error);
        if (data?.error) return toast(data.error, 'err');
        setF({ username: '', full_name: '', unit_codes: ['BIRUNI'], role: 'KARYAWAN', password: '', employment_start_date: '' });
        await load();
      }} />
      <Text style={{ color: C.mut }}>Karyawan menggunakan akun karyawan. Admin memverifikasi pengajuan dan meneruskannya kepada manager untuk keputusan akhir.</Text>
    </Card>}
    {l.map(p => {
      const uiRole = toUiRole(p.role);
      const protectedRole = uiRole === 'ADMIN' || uiRole === 'MANAGER';
      const canEdit = role === 'ADMIN' && !protectedRole;
      const assigned = unitMap[p.id] ?? [p.unit];
      return (
        <Card key={p.id}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Avatar path={p.avatar_path} name={p.full_name} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '700' }}>{p.full_name}{p.active ? '' : ' · NONAKTIF'}</Text>
              <Text style={{ color: C.mut }}>@{p.username} · {ROLE_LABEL[uiRole]} · {assigned.join(', ')}</Text>
              {uiRole === 'KARYAWAN' && <Text style={{ color: C.mut, fontSize: 12 }}>Mulai bekerja: {p.employment_start_date ?? 'Belum diisi'}</Text>}
            </View>
          </View>
          {!canEdit ? <Text style={{ color: C.mut }}>{role === 'MANAGER' ? 'Mode manager: data akun dapat dilihat, tetapi penambahan dan perubahan akun tetap melalui Admin.' : `Akun dengan tingkat ${ROLE_LABEL[uiRole]} dilindungi dari perubahan melalui menu karyawan.`}</Text> : <>
            <In label="Tanggal pertama masuk kerja (YYYY-MM-DD)" value={hireDates[p.id] ?? ''} onChangeText={v => setHireDates(prev => ({ ...prev, [p.id]: v }))} />
            <Btn soft disabled={!/^\d{4}-\d{2}-\d{2}$/.test(hireDates[p.id] ?? '') || (hireDates[p.id] ?? '') > today()} t="Simpan tanggal masuk kerja" onPress={async () => { const { error } = await supabase.rpc('admin_set_employment_start_date', { p_user_id: p.id, p_date: hireDates[p.id] || null }); if (error) return err(error); await load(); notify('Tanggal masuk kerja disimpan.'); }} />
            <Text style={{ fontWeight: '700' }}>Penugasan unit (bisa lebih dari satu)</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {UNITS.map(code => {
                const selected = assigned.includes(code);
                return <Pressable key={code} onPress={() => toggleAssignedUnit(p, code)} style={{ paddingVertical: 9, paddingHorizontal: 12, borderRadius: 14, backgroundColor: selected ? C.pri : C.soft }}>
                  <Text style={{ color: selected ? '#fff' : C.pri, fontWeight: '700' }}>{selected ? '✓ ' : ''}{code}</Text>
                </Pressable>;
              })}
            </View>
            <Chips opts={ROLES.map(r => ROLE_LABEL[r])} v={ROLE_LABEL[uiRole]} set={x => upd(p.id, { role: ROLES.find(r => ROLE_LABEL[r] === x) })} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text>Akun aktif</Text><Switch value={p.active} onValueChange={v => upd(p.id, { active: v })} /></View>
            
            <Btn soft t="Hapus akun" onPress={() => rm(p)} />
            <Btn soft={p.device_revoked} red={!p.device_revoked} t={p.device_revoked ? 'Pulihkan akses perangkat' : 'Cabut akses perangkat'} onPress={() => upd(p.id, { device_revoked: !p.device_revoked })} />
          </>}
        </Card>
      );
    })}
  </>);
}
const iso = (s: string) => { const t = s.trim().replace(' ', 'T'), o = TZ_OFFSET; return `${t.length === 10 ? t + 'T00:00' : t}:00${o < 0 ? '-' : '+'}${String(Math.abs(o)).padStart(2, '0')}:00`; };
const fdt = (v: string) => new Date(new Date(v).getTime() + TZ_OFFSET * 3600e3).toISOString().slice(0, 16).replace('T', ' ');
function Periode() {
  const [l, load] = useList('periods', '*', 'opens_at'); const [f, setF] = useState({ unit: 'BIRUNI', a: today().slice(0, 8) + '01 00:00', b: today().slice(0, 8) + '28 23:59' });
  return (<>
    <Card><H t="Periode baru" /><Chips opts={UNITS} v={f.unit} set={u => setF({ ...f, unit: u })} />
      <In label="Buka otomatis (YYYY-MM-DD JJ:MM)" value={f.a} onChangeText={a => setF({ ...f, a })} /><In label="Tutup otomatis (YYYY-MM-DD JJ:MM)" value={f.b} onChangeText={b => setF({ ...f, b })} />
      <Btn t="Simpan periode" onPress={async () => { let o, c; try { o = iso(f.a); c = iso(f.b); new Date(o).toISOString(); new Date(c).toISOString(); } catch { return notify('Format salah', 'Contoh: 2026-12-01 00:00'); }
        const { error } = await supabase.from('periods').insert({ unit: f.unit, opens_at: o, closes_at: c }); if (error) return err(error); await supabase.rpc('run_period_scheduler'); load(); }} />
      <Text style={{ color: C.mut }}>Jam mengikuti zona waktu perusahaan (Pengaturan). Sistem memeriksa tiap menit: periode otomatis OPEN saat jam buka tiba dan otomatis CLOSED saat jam tutup lewat. Contoh: 2026-12-01 00:00 sampai 2026-12-31 23:59.</Text></Card>
    {l.map(p => <Card key={p.id}><Text style={{ fontWeight: '700' }}>{p.unit} · {p.status}</Text><Text>{fdt(p.opens_at)}  s/d  {fdt(p.closes_at)}</Text>
      {p.status === 'OPEN' && <Btn red t="Tutup periode sekarang" onPress={() => ask('Tutup periode?', 'Tindakan ini tidak bisa dibatalkan.', async () => { await supabase.from('periods').update({ status: 'CLOSED', closes_at: new Date().toISOString() }).eq('id', p.id); load(); }, 'Tutup')} />}</Card>)}</>);
}
function Kalender() {
  const [l, load] = useList('holidays', '*', 'day'); const [f, setF] = useState({ day: today(), reason: '', kind: 'LIBUR' }); const [ev, setEv] = useState<any>(null); const [pr, setPr] = useState<any[]>([]);
  const [leaveRows, setLeaveRows] = useState<any[]>([]);
  const loadLeave = useCallback(async () => {
    const start = today().slice(0, 8) + '01';
    const endDate = new Date(today() + 'T12:00:00'); endDate.setMonth(endDate.getMonth() + 2);
    const end = endDate.toISOString().slice(0, 10);
    const { data, error } = await supabase.from('leave_requests').select('id,day,type,workflow_status,reason,profiles!leave_requests_user_id_fkey(full_name,unit)').gte('day', start).lte('day', end).order('day');
    if (error) err(error); else setLeaveRows(data ?? []);
  }, []);
  useEffect(() => {
    void loadLeave();
    const ch = supabase.channel('leave-calendar-live').on('postgres_changes', { event: '*', schema: 'public', table: 'leave_requests' }, () => { void loadLeave(); }).subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [loadLeave]);
  return (<>
    <Card><H t="Tambah hari libur / acara" /><In label="Tanggal (YYYY-MM-DD)" value={f.day} onChangeText={day => setF({ ...f, day })} /><In label="Alasan (wajib, tampil di aplikasi)" value={f.reason} onChangeText={reason => setF({ ...f, reason })} />
      <Chips opts={['LIBUR', 'ACARA']} v={f.kind} set={kind => setF({ ...f, kind })} />
      <Btn t="Simpan" onPress={async () => { if (!f.reason.trim()) return notify('Alasan wajib diisi'); const { error } = await supabase.from('holidays').upsert(f); if (error) return err(error); load(); }} />
      <Text style={{ color: C.mut }}>Hari Minggu otomatis libur. ACARA = acara wajib di hari libur; peserta dicatat di sini.</Text></Card>
    <Card><H t="Kalender izin dan cuti" /><Text style={{ color: C.mut }}>Menampilkan pengajuan berjalan dan yang telah disetujui dalam rentang bulan ini hingga dua bulan ke depan.</Text>
      {!leaveRows.length && <Text style={{ color: C.mut }}>Belum ada pengajuan pada rentang kalender.</Text>}
      {leaveRows.map(x => <View key={x.id} style={{ borderTopWidth: 1, borderColor: C.line, paddingTop: 8, gap: 3 }}>
        <Text style={{ fontWeight: '800' }}>{x.day} · {TYPE[x.type] ?? x.type}</Text>
        <Text>{x.profiles?.full_name ?? 'Karyawan'} · {x.profiles?.unit ?? '-'}</Text>
        <Text style={{ color: x.workflow_status === 'APPROVED' ? C.ok : C.mut }}>{x.workflow_status}</Text>
      </View>)}
    </Card>
    {l.map(h => <Card key={h.day}><Text style={{ fontWeight: '700' }}>{h.day} · {h.kind}</Text><Text>{h.reason}</Text>
      {h.kind === 'ACARA' && <Btn soft t="Catat peserta acara" onPress={async () => { const { data } = await supabase.from('profiles').select('id,full_name').eq('active', true).order('full_name'); setPr(data ?? []); setEv(h); }} />}
      <Btn soft t="Hapus" onPress={async () => { await supabase.from('holidays').delete().eq('day', h.day); load(); }} /></Card>)}
    {ev && <Pick title={`Peserta: ${ev.reason}`} items={pr.map(p => ({ id: p.id, name: p.full_name }))} onClose={() => setEv(null)}
      onOk={async ids => { const { data: { user } } = await supabase.auth.getUser(); const { error } = await supabase.from('day_status').upsert(ids.map(id => ({ user_id: id, work_date: ev.day, status: 'HADIR', note: 'Acara: ' + ev.reason, set_by: user!.id }))); if (error) err(error); setEv(null); }} />}</>);
}
function Panjar() {
  const [pf] = useList('profiles', 'id,full_name,unit', 'full_name'); const [bal, setBal] = useState<Record<string, number>>({});
  const [who, setWho] = useState(''); const [k, setK] = useState('MASUK'); const [amt, setAmt] = useState(''); const [note, setNote] = useState('');
  const load = useCallback(async () => { const { data } = await supabase.from('advance_balance').select('*'); setBal(Object.fromEntries((data ?? []).map((x: any) => [x.user_id, Number(x.saldo)]))); }, []);
  useEffect(() => { load(); }, [load]);
  const sel = pf.find(p => p.full_name + ' (' + p.unit + ')' === who);
  return (<><Card><H t="Catat panjar" /><Text style={{ color: C.mut }}>Permintaan panjar dilakukan di luar aplikasi. Hanya Admin yang mencatat.</Text>
    <Chips opts={pf.map(p => p.full_name + ' (' + p.unit + ')')} v={who} set={setWho} /><Chips opts={['MASUK', 'KELUAR']} v={k} set={setK} />
    <In label={k === 'MASUK' ? 'Jumlah panjar (Rp)' : 'Jumlah potongan (Rp)'} keyboardType="numeric" value={amt} onChangeText={setAmt} /><In label="Catatan" value={note} onChangeText={setNote} />
    <Btn disabled={!sel || !+amt} t="Simpan transaksi" onPress={async () => { const { error } = await supabase.from('advances').insert({ user_id: sel.id, kind: k, amount: +amt, note }); if (error) return err(error); setAmt(''); setNote(''); load(); }} /></Card>
    <Card><H t="Saldo panjar" />{pf.map(p => <View key={p.id} style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text>{p.full_name}</Text><Text style={{ fontWeight: '700' }}>{rp(bal[p.id] ?? 0)}</Text></View>)}</Card></>);
}
const TYPE: any = { IZIN: 'Izin', SAKIT: 'Sakit', PULANG_AWAL: 'Pulang lebih awal', CUTI: 'Cuti', IZIN_KELUAR_KANTOR: 'Izin keluar kantor' };
const CKIND = (x: any) => (x.kind === 'STATUS' ? `ubah status ke ${x.value}` : x.kind === 'LEMBUR' ? `lembur ${x.value} jam` : 'bebaskan denda');
// Antrean persetujuan: admin meneruskan atau menolak; manager menyetujui atau menolak
function Pengajuan({ role }: { role: string }) {
  const [lv, loadL] = useList('leave_requests', '*, profiles!leave_requests_user_id_fkey(full_name,unit)', 'created_at');
  const [cr, loadC] = useList('attendance_correction_requests', '*, profiles!attendance_correction_requests_user_id_fkey(full_name,unit)', 'submitted_at');
  const [rej, setRej] = useState<any>(null);
  const [flt, setFlt] = useState('Perlu keputusan');
  const items = [
    ...lv.map(x => ({ ...x, k: 'LEAVE' })),
    ...cr.map(x => ({ ...x, k: 'CORR' })),
  ].sort((a, b) => String(b.created_at ?? b.submitted_at).localeCompare(String(a.created_at ?? a.submitted_at)));

  const workflow = (x: any) => x.workflow_status ?? 'PENDING_ADMIN';
  const needsDecision = (x: any) => role === 'MANAGER'
    ? workflow(x) === 'PENDING_MANAGER'
    : workflow(x) === 'PENDING_ADMIN';
  const shown = flt === 'Perlu keputusan' ? items.filter(needsDecision) : items;

  const act = async (x: any, action: 'FORWARD' | 'APPROVE' | 'REJECT', note?: string) => {
    let result: any;
    if (x.k === 'LEAVE') {
      result = role === 'ADMIN'
        ? await supabase.rpc('admin_verify_leave', { p_leave_request_id: x.id, p_note: note ?? null })
        : await supabase.rpc('manager_decide_leave', { p_leave_request_id: x.id, p_decision: action, p_note: note ?? null });
    } else {
      result = role === 'ADMIN'
        ? await supabase.rpc('admin_forward_attendance_correction', { p_request_id: x.id, p_note: note ?? null })
        : await supabase.rpc('manager_decide_attendance_correction', { p_request_id: x.id, p_decision: action, p_note: note ?? null });
    }
    if (result?.error) return err(result.error);
    await Promise.all([loadL(), loadC()]);
  };

  const desc = (x: any) => {
    if (x.k === 'LEAVE') return `${TYPE[x.type] ?? x.type} · tanggal ${x.day}`;
    const s = x.proposed_snapshot ?? {};
    return `Koreksi ${s.work_date ?? '-'} · ${KIND_LABEL[s.kind] ?? s.kind ?? 'absensi'}`;
  };
  const reason = (x: any) => x.k === 'LEAVE' ? x.reason : x.request_note;
  const submitted = (x: any) => x.created_at ?? x.submitted_at;

  return (<>
    <Card>
      <H t={role === 'MANAGER' ? 'Persetujuan akhir manager' : 'Verifikasi admin'} />
      <Text style={{ color: C.mut }}>
        {role === 'MANAGER'
          ? 'Manager hanya dapat menyetujui atau menolak pengajuan yang sudah diverifikasi admin.'
          : 'Admin memverifikasi dan meneruskan pengajuan ke manager. Keputusan akhir tetap berada pada manager.'}
      </Text>
      <Chips opts={['Perlu keputusan', 'Semua']} v={flt} set={setFlt} />
    </Card>
    {!shown.length && <Card><Text>Tidak ada pengajuan.</Text></Card>}
    {shown.map((x, i) => {
      const status = workflow(x);
      const canAct = role === 'ADMIN' ? status === 'PENDING_ADMIN' : status === 'PENDING_MANAGER';
      return <Card key={x.k + x.id} delay={Math.min(i, 8) * 50}>
        <Text style={{ fontWeight: '800' }}>{x.profiles?.full_name ?? 'Karyawan'} · {x.profiles?.unit ?? x.unit_code ?? '-'}</Text>
        <Text>{desc(x)}</Text>
        <Text style={{ color: C.mut }}>Alasan: {reason(x) ?? '-'}</Text>
        {!!x.attachment_path && <SignedImg bucket="attachments" path={x.attachment_path} size={120} />}
        {x.type === 'IZIN_KELUAR_KANTOR' && x.location_lat != null && x.location_lng != null && <View style={{ backgroundColor: '#E7F5EC', borderRadius: 12, padding: 12, gap: 5 }}>
          <Text style={{ fontWeight: '800', color: '#17724F' }}>📍 Lokasi selfie izin keluar kantor</Text>
          <Text>Latitude: {Number(x.location_lat).toFixed(6)} · Longitude: {Number(x.location_lng).toFixed(6)}</Text>
          {!!x.location_captured_at && <Text style={{ color: C.mut, fontSize: 12 }}>GPS direkam: {String(x.location_captured_at).replace('T', ' ').slice(0, 19)}</Text>}
          <Link href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${x.location_lat},${x.location_lng}`)}`} asChild>
            <Pressable accessibilityRole="link" accessibilityLabel="Buka lokasi selfie di Google Maps" style={{ minHeight: 44, justifyContent: 'center', paddingVertical: 8 }}>
              <Text style={{ color: C.pri, fontWeight: '800', textDecorationLine: 'underline' }}>Buka lokasi di Google Maps ↗</Text>
            </Pressable>
          </Link>
        </View>}
        <Text style={{ color: C.mut, fontSize: 12 }}>Diajukan {String(submitted(x) ?? '').slice(0, 16).replace('T', ' ')}</Text>
        <Text style={{ fontWeight: '700', color: stageColor(status) }}>{stageText(status)}</Text>
        {status === 'REJECTED' && <Text style={{ color: C.red }}>Alasan penolakan: {x.manager_decision_note ?? x.decision_note ?? x.reject_reason ?? '-'}</Text>}
        {canAct && role === 'ADMIN' && <Btn t="Verifikasi dan teruskan ke manager" onPress={() => act(x, 'FORWARD')} />}
        {canAct && role === 'MANAGER' && <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}><Btn t="Setujui" onPress={() => act(x, 'APPROVE')} /></View>
          <View style={{ flex: 1 }}><Btn red t="Tolak" onPress={() => setRej(x)} /></View>
        </View>}
        {!canAct && <Text style={{ color: C.mut }}>
          {status === 'PENDING_HEAD' ? 'Menunggu rekomendasi kepala unit.' :
           status === 'PENDING_ADMIN' && role === 'MANAGER' ? 'Menunggu verifikasi admin.' :
           status === 'PENDING_MANAGER' && role === 'ADMIN' ? 'Menunggu keputusan manager.' : 'Tidak ada tindakan yang diperlukan.'}
        </Text>}
      </Card>;
    })}
    {rej && <Ask title="Alasan penolakan" fields={[{ k: 'r', label: 'Tulis alasan (wajib, terlihat oleh karyawan)' }]}
      onClose={() => setRej(null)}
      onOk={v => {
        if (!v.r.trim()) return toast('Alasan penolakan wajib diisi', 'err');
        act(rej, 'REJECT', v.r.trim());
        setRej(null);
      }} />}
  </>);
}
const KIND_LABEL: Record<string, string> = { CHECK_IN: 'Absen masuk', MIDDAY: 'Absen siang', CHECK_OUT: 'Absen pulang' };
function Laporan({ role }: { role: string }) {
  const [u, setU] = useState('ALL'); const [a, setA] = useState(today().slice(0, 8) + '01'); const [b, setB] = useState(today()); const [busy, setBusy] = useState(false);
  const [l, load] = useList('saved_reports', 'id,name,created_at,html'); const [savedSearch, setSavedSearch] = useState('');
  const units = () => u === 'ALL' ? UNITS : [u];
  // Cetak melalui iframe pada tab aktif agar tidak bergantung pada izin pop-up browser.
  const prepareBrowserPrint = (html: string) => {
    if (typeof document === 'undefined') throw new Error('Fitur cetak hanya tersedia di browser.');
    const frame = document.createElement('iframe');
    frame.setAttribute('title', 'Pratinjau cetak laporan IDSU Group');
    frame.style.position = 'fixed';
    frame.style.right = '0';
    frame.style.bottom = '0';
    frame.style.width = '1px';
    frame.style.height = '1px';
    frame.style.opacity = '0';
    frame.style.border = '0';
    document.body.appendChild(frame);
    const doc = frame.contentDocument;
    const win = frame.contentWindow;
    if (!doc || !win) { frame.remove(); throw new Error('Browser tidak dapat menyiapkan dokumen cetak.'); }
    doc.open();
    doc.write(html);
    doc.close();
    win.focus();
    win.setTimeout(() => {
      try { win.print(); }
      catch (e) { frame.remove(); err(e); }
      win.setTimeout(() => frame.remove(), 1200);
    }, 500);
  };
  async function make() {
    setBusy(true);
    try {
      if (a > b) throw new Error('Tanggal awal tidak boleh melewati tanggal akhir.');
      const html = (await buildAll(units(), a, b)).html;
      if (role === 'ADMIN') {
        const { error } = await supabase.from('saved_reports').insert({ name: (u === 'ALL' ? 'Semua unit' : u) + ' ' + a + ' s/d ' + b, html });
        if (error) throw error;
        await load();
      }
      if (Platform.OS === 'web') prepareBrowserPrint(html);
      else await Print.printAsync({ html });
    } catch (e: any) { err(e); }
    finally { setBusy(false); }
  }
  async function xl() {
    setBusy(true);
    try { await exportExcel(units(), a, b); }
    catch (e: any) { err(e); }
    finally { setBusy(false); }
  }
  const pdf = async (html: string, reportName = 'Laporan Absensi IDSU Group') => {
    setBusy(true);
    try {
      if (!html?.trim()) throw new Error('Isi laporan kosong atau tidak tersedia. Buat ulang laporan terlebih dahulu.');
      if (Platform.OS === 'web') {
        // Generate a real PDF file in the browser and download it directly.
        const mod: any = await import('html2pdf.js');
        const html2pdf = mod.default || mod;
        const parsed = new DOMParser().parseFromString(html, 'text/html');
        const wrapper = document.createElement('div');
        wrapper.style.width = '190mm';
        wrapper.style.padding = '0';
        parsed.head.querySelectorAll('style').forEach(s => wrapper.appendChild(s.cloneNode(true)));
        Array.from(parsed.body.childNodes).forEach(n => wrapper.appendChild(n.cloneNode(true)));
        document.body.appendChild(wrapper);
        try {
          const filename = (reportName || 'Laporan Absensi IDSU Group')
            .replace(/[^a-z0-9-_ ]/gi, '').trim().replace(/\\s+/g, '_') + '.pdf';
          await html2pdf().set({
            margin: 8,
            filename,
            image: { type: 'jpeg', quality: 0.98 },
            html2canvas: { scale: 2, useCORS: true, logging: false },
            jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
            pagebreak: { mode: ['css', 'legacy'] }
          }).from(wrapper).save();
        } finally {
          wrapper.remove();
        }
      } else {
        const { uri } = await Print.printToFileAsync({ html });
        await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: 'Simpan atau bagikan laporan PDF' });
      }
    } catch (e: any) { err(e); }
    finally { setBusy(false); }
  };
  const printSaved = async (html: string) => {
    setBusy(true);
    try {
      if (!html?.trim()) throw new Error('Isi laporan kosong atau tidak tersedia. Buat ulang laporan terlebih dahulu.');
      if (Platform.OS === 'web') prepareBrowserPrint(html);
      else await Print.printAsync({ html });
    } catch (e: any) { err(e); }
    finally { setBusy(false); }
  };
  return (<><Card><H t="Laporan periode" /><Chips opts={['ALL', ...UNITS]} v={u} set={setU} />
    <In label="Dari (YYYY-MM-DD)" value={a} onChangeText={setA} /><In label="Sampai (YYYY-MM-DD)" value={b} onChangeText={setB} />
    <Btn disabled={busy} t={busy ? 'Menyusun…' : role === 'ADMIN' ? 'Buat, simpan, dan cetak' : 'Buat dan cetak laporan'} onPress={make} />
    <Btn disabled={busy} t="Ekspor ke Excel (.xlsx)" onPress={xl} /></Card>
    <Card><H t="Laporan tersimpan" /><In label="Cari nama laporan" value={savedSearch} onChangeText={setSavedSearch} />{!l.length && <Text>Belum ada.</Text>}{l.filter(r => String(r.name ?? '').toLowerCase().includes(savedSearch.toLowerCase())).map(r => <View key={r.id} style={{ gap: 6, borderTopWidth: 1, borderColor: C.line, paddingTop: 8 }}>
      <Text style={{ fontWeight: '600' }}>{r.name}</Text><Text style={{ color: C.mut }}>Disimpan {String(r.created_at).slice(0, 10)}</Text>
      <View style={{ flexDirection: 'row', gap: 8 }}><View style={{ flex: 1 }}><Btn disabled={busy} t="Cetak" onPress={() => printSaved(r.html)} /></View><View style={{ flex: 1 }}><Btn disabled={busy} soft t="Simpan PDF" onPress={() => pdf(r.html, r.name)} /></View>
        {role === 'ADMIN' && <Pressable onPress={async () => { const { error } = await supabase.from('saved_reports').delete().eq('id', r.id); if (error) return err(error); await load(); }} style={{ justifyContent: 'center' }}><Text style={{ color: C.red }}>Hapus</Text></Pressable>}</View></View>)}</Card><AnalisisDisiplin /></>);
}
function MonitoringAbsensi() {
  const [rows, setRows] = useState<any[]>([]);
  const [profiles, setProfiles] = useState<Record<string, any>>({});
  const [from, setFrom] = useState(today().slice(0, 8) + '01');
  const [to, setTo] = useState(today());
  const [unit, setUnit] = useState('ALL');
  const [employee, setEmployee] = useState('ALL');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const photoUrls = useSignedUrls('photos', rows.map(x => x.photo_path));
  const load = async () => {
    if (from > to) return notify('Tanggal awal tidak boleh melewati tanggal akhir.');
    setBusy(true);
    const [p, a] = await Promise.all([
      supabase.from('profiles').select('id,full_name,unit,role').eq('active', true).in('role', ['employee', 'unit_head', 'admin']).order('full_name'),
      supabase.from('attendance').select('id,user_id,work_date,kind,captured_at,photo_path,lat,lng,in_radius,reason,allowance,overtime_hours,fine').gte('work_date', from).lte('work_date', to).order('captured_at', { ascending: false }).limit(1000)
    ]);
    const error = p.error ?? a.error;
    if (error) { err(error); setBusy(false); return; }
    const map = Object.fromEntries((p.data ?? []).map(x => [x.id, x]));
    setProfiles(map);
    setRows((a.data ?? []).filter(x => !!map[x.user_id]));
    setBusy(false);
  };
  useEffect(() => { void load(); }, []);
  const employees = Object.values(profiles).filter((p: any) => unit === 'ALL' || p.unit === unit).sort((a: any, b: any) => a.full_name.localeCompare(b.full_name));
  const shown = rows.filter(x => {
    const p = profiles[x.user_id];
    return (unit === 'ALL' || p?.unit === unit) &&
      (employee === 'ALL' || x.user_id === employee) &&
      [p?.full_name, p?.unit, x.work_date, x.kind, x.reason].join(' ').toLowerCase().includes(search.toLowerCase());
  });
  const grouped: Record<string, any[]> = {};
  shown.forEach(x => { (grouped[x.user_id] ??= []).push(x); });
  const label: any = { CHECK_IN: 'Absen masuk', MIDDAY: 'Absen siang', CHECK_OUT: 'Absen pulang' };
  const openPhoto = (path: string) => { const uri = photoUrls[path]; if (uri) setPhoto(uri); };
  return (<>
    <Card><H t="Absensi per karyawan" /><Text style={{ color: C.mut }}>Pilih unit untuk memisahkan daftar karyawan. Setiap karyawan ditampilkan dalam kelompok tersendiri, lengkap dengan thumbnail foto absensi yang dapat dibuka ukuran penuh. Termasuk karyawan dan Admin yang wajib melakukan absensi.</Text>
      <Text style={{ fontWeight: '700' }}>Filter unit</Text><Chips opts={['ALL', ...UNITS]} v={unit} set={v => { setUnit(v); setEmployee('ALL'); }} />
      <Text style={{ fontWeight: '700' }}>Filter karyawan</Text><Chips opts={['ALL', ...employees.map((p: any) => p.full_name)]} v={employee === 'ALL' ? 'ALL' : (profiles[employee]?.full_name ?? 'ALL')} set={v => setEmployee(v === 'ALL' ? 'ALL' : (employees.find((p: any) => p.full_name === v) as any)?.id ?? 'ALL')} />
      <In label="Dari tanggal (YYYY-MM-DD)" value={from} onChangeText={setFrom} />
      <In label="Sampai tanggal (YYYY-MM-DD)" value={to} onChangeText={setTo} />
      <In label="Cari nama, unit, tanggal, atau jenis absensi" value={search} onChangeText={setSearch} />
      <Btn disabled={busy} t={busy ? 'Memuat…' : 'Terapkan filter'} onPress={load} />
      <Text style={{ color: C.mut, fontSize: 12 }}>Maksimal 1.000 catatan per pencarian. Foto dibuka dari thumbnail dan tautannya bersifat privat sementara.</Text>
    </Card>
    <Card><H t={`Hasil monitoring · ${shown.length} catatan`} />
      {!shown.length && <Text style={{ color: C.mut }}>Tidak ada catatan pada filter ini.</Text>}
      {Object.entries(grouped).map(([userId, records]) => {
        const p = profiles[userId] ?? {};
        return <View key={userId} style={{ borderTopWidth: 1, borderColor: C.line, paddingTop: 12, paddingBottom: 8, gap: 8 }}>
          <Text style={{ fontWeight: '800', fontSize: 16 }}>{p.full_name ?? 'Karyawan'}</Text>
          <Text style={{ color: C.mut }}>{p.unit ?? '-'} · {records.length} catatan absensi</Text>
          {records.map(x => <View key={x.id} style={{ backgroundColor: C.soft, borderRadius: 14, padding: 10, gap: 6 }}>
            <Text style={{ fontWeight: '700' }}>{x.work_date} · {label[x.kind] ?? x.kind}</Text>
            <Text style={{ color: C.mut, fontSize: 12 }}>Waktu: {x.captured_at ? String(x.captured_at).replace('T', ' ').slice(0, 19) : '-'} · Allowance: {x.allowance ?? '-'}</Text>
            {!!x.reason && <Text style={{ color: C.mut }}>Catatan: {x.reason}</Text>}
            {x.in_radius != null && <Text style={{ color: x.in_radius ? C.ok : C.red, fontWeight: '700' }}>{x.in_radius ? 'Dalam radius lokasi' : 'Di luar radius lokasi'}</Text>}
            {!!x.photo_path && <Pressable onPress={() => openPhoto(x.photo_path)} accessibilityRole="button" accessibilityLabel="Buka foto absensi">
              {photoUrls[x.photo_path] ? <Image source={{ uri: photoUrls[x.photo_path] }} style={{ width: 116, height: 116, borderRadius: 14, backgroundColor: C.line }} /> : <View style={{ width: 116, height: 116, borderRadius: 14, backgroundColor: C.line, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: C.mut }}>Memuat foto…</Text></View>}
              <Text style={{ color: C.pri, fontWeight: '700' }}>Buka foto ukuran penuh ↗</Text>
            </Pressable>}
            {x.lat != null && x.lng != null && <Pressable onPress={() => Linking.openURL(`https://www.google.com/maps?q=${x.lat},${x.lng}`)}>
              <Text style={{ color: C.pri, fontWeight: '800' }}>📍 Lihat GPS di Google Maps</Text>
            </Pressable>}
          </View>)}
        </View>;
      })}
    </Card>
    <Viewer uri={photo} onClose={() => setPhoto(null)} />
  </>);
}

function ManagerDisciplinePanel() {
  const [periods, setPeriods] = useState<any[]>([]);
  const [profiles, setProfiles] = useState<any[]>([]);
  const [attendance, setAttendance] = useState<any[]>([]);
  const [leaves, setLeaves] = useState<any[]>([]);
  const [holidays, setHolidays] = useState<string[]>([]);
  const [busy, setBusy] = useState(true);
  const [errorText, setErrorText] = useState('');
  const load = useCallback(async () => {
    setBusy(true); setErrorText('');
    const now = today();
    const { data: active, error: pe } = await supabase.from('periods').select('unit,starts_on,ends_on').eq('status','OPEN').lte('starts_on',now).gte('ends_on',now);
    if (pe) { setErrorText(pe.message); setBusy(false); return; }
    const ps = active ?? []; setPeriods(ps);
    if (!ps.length) { setProfiles([]); setAttendance([]); setLeaves([]); setHolidays([]); setBusy(false); return; }
    const start = ps.map(x => x.starts_on).sort()[0];
    const [p,a,l,h] = await Promise.all([
      supabase.from('profiles').select('id,full_name,unit,role,active,is_head,exempt,employment_start_date').eq('active',true).in('role',['employee','unit_head','admin']),
      supabase.from('attendance').select('user_id,work_date,kind,allowance').gte('work_date',start).lte('work_date',now),
      supabase.from('leave_requests').select('user_id,day').eq('workflow_status','APPROVED').gte('day',start).lte('day',now),
      supabase.from('holidays').select('day').gte('day',start).lte('day',now)
    ]);
    const failed = p.error || a.error || l.error || h.error;
    if (failed) setErrorText(failed.message);
    setProfiles(p.data ?? []); setAttendance(a.data ?? []); setLeaves(l.data ?? []);
    setHolidays((h.data ?? []).map((x:any) => x.day)); setBusy(false);
  }, []);
  useEffect(() => {
    void load();
    const timer = setInterval(() => { void load(); }, 60000);
    const ch = supabase.channel('manager-discipline-live')
      .on('postgres_changes',{event:'*',schema:'public',table:'attendance'},() => { void load(); })
      .on('postgres_changes',{event:'*',schema:'public',table:'leave_requests'},() => { void load(); })
      .on('postgres_changes',{event:'*',schema:'public',table:'periods'},() => { void load(); })
      .on('postgres_changes',{event:'*',schema:'public',table:'holidays'},() => { void load(); }).subscribe();
    return () => { clearInterval(timer); supabase.removeChannel(ch); };
  },[load]);
  const current = periods.filter(x => x.starts_on <= today() && x.ends_on >= today());
  const byUnit: Record<string,any> = Object.fromEntries(current.map(x => [x.unit,x]));
  const holidaySet = new Set(holidays);
  const leaveSet = new Set(leaves.map(x => x.user_id + '|' + x.day));
  const people = profiles.filter(x => byUnit[x.unit] && !(x.unit === 'IDSUCON' && x.is_head && x.exempt));
  const dueSet = new Set<string>();
  people.forEach(person => {
    const period = byUnit[person.unit];
    const start = person.employment_start_date && person.employment_start_date > period.starts_on ? person.employment_start_date : period.starts_on;
    const end = period.ends_on < today() ? period.ends_on : today();
    const d = new Date(start + 'T12:00:00'), last = new Date(end + 'T12:00:00');
    while (d <= last) {
      const day = d.toISOString().slice(0,10);
      if (d.getDay() !== 0 && !holidaySet.has(day) && !leaveSet.has(person.id + '|' + day)) dueSet.add(person.id + '|' + day);
      d.setDate(d.getDate()+1);
    }
  });
  const checks = attendance.filter(x => x.kind === 'CHECK_IN' && dueSet.has(x.user_id + '|' + x.work_date));
  const attendedSet = new Set(checks.map(x => x.user_id + '|' + x.work_date));
  const lateSet = new Set(checks.filter(x => x.allowance === 'LATE').map(x => x.user_id + '|' + x.work_date));
  const rate = dueSet.size ? Math.min(100,Math.round(attendedSet.size/dueSet.size*100)) : 0;
  const punctual = attendedSet.size ? Math.round((attendedSet.size-lateSet.size)/attendedSet.size*100) : 0;
  const units = [...new Set(people.map(x => x.unit))].sort().map(unit => {
    const ids = new Set(people.filter(x => x.unit === unit).map(x => x.id));
    const due = [...dueSet].filter(k => ids.has(k.split('|')[0])).length;
    const done = [...attendedSet].filter(k => ids.has(k.split('|')[0])).length;
    return {unit,due,done,rate:due?Math.min(100,Math.round(done/due*100)):0};
  }).sort((x,y) => y.rate-x.rate);
  const from = current.map(x => x.starts_on).sort()[0];
  const until = current.map(x => x.ends_on).sort().slice(-1)[0];
  return <Card>
    <View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'center'}}><H t="Analisis kedisiplinan periode berjalan"/><Text style={{color:C.mut,fontSize:11}}>{busy?'Memperbarui…':'Live'}</Text></View>
    {!current.length ? <Text style={{color:C.mut}}>Belum ada periode OPEN yang sedang berjalan. Analisis aktif otomatis setelah periode dibuka.</Text> : <>
      <Text style={{color:C.mut,fontSize:12}}>Periode aktif: {from} — {until}. Diperbarui otomatis setiap menit dan saat data berubah.</Text>
      <View style={{flexDirection:'row',flexWrap:'wrap',gap:9}}>
        <View style={{flexBasis:'47%',flexGrow:1}}><Kpi n={rate+'%'} label="Kepatuhan kehadiran" color={rate>=90?C.ok:rate>=75?'#A66B00':C.red}/></View>
        <View style={{flexBasis:'47%',flexGrow:1}}><Kpi n={punctual+'%'} label="Ketepatan waktu" color={punctual>=90?C.ok:punctual>=75?'#A66B00':C.red}/></View>
        <View style={{flexBasis:'47%',flexGrow:1}}><Kpi n={lateSet.size} label="Hari terlambat" color={C.red}/></View>
        <View style={{flexBasis:'47%',flexGrow:1}}><Kpi n={people.length} label="Karyawan terpantau" color={C.pri}/></View>
      </View>
      <Text style={{color:C.mut,fontSize:11}}>Kepatuhan = hari hadir ÷ hari kerja wajib. Minggu, hari libur, dan izin/sakit disetujui tidak dihitung sebagai kewajiban hadir. Ketepatan waktu = hari hadir tanpa status LATE ÷ seluruh hari hadir. A1/A2 tidak dianggap terlambat.</Text>
      <Text style={{fontWeight:'800',color:C.ink,marginTop:5}}>Kepatuhan kehadiran per unit</Text>
      {!units.length && <Text style={{color:C.mut}}>Belum ada karyawan pada periode aktif.</Text>}
      {units.map(u => <View key={u.unit} style={{gap:5,paddingVertical:5}}>
        <View style={{flexDirection:'row',justifyContent:'space-between'}}><Text style={{fontWeight:'700',color:C.ink}}>{u.unit}</Text><Text style={{color:C.mut,fontSize:12}}>{u.done}/{u.due} hari · {u.rate}%</Text></View>
        <View style={{height:10,backgroundColor:C.soft,borderRadius:10,overflow:'hidden'}}><View style={{height:10,width:u.rate+'%',backgroundColor:u.rate>=90?'#159B83':u.rate>=75?'#D59A28':'#D65B5B',borderRadius:10}}/></View>
      </View>)}
      <Text style={{color:C.mut,fontSize:11}}>Unit tanpa periode OPEN tidak dimasukkan. Ketidakhadiran belum otomatis dianggap alfa; status perlu ditinjau melalui jadwal dan pengajuan.</Text>
    </>}
    {!!errorText && <Text style={{color:C.red,fontSize:12}}>Gagal memuat analisis: {errorText}</Text>}
    <Btn soft t="Perbarui analisis" onPress={load}/>
  </Card>;
}

function ManagerDashboard() {
  const [profiles, setProfiles] = useState<any[]>([]);
  const [attendance, setAttendance] = useState<any[]>([]);
  const [leaveToday, setLeaveToday] = useState<any[]>([]);
  const [pending, setPending] = useState(0);
  const [loading, setLoading] = useState(true);
  const [errorText, setErrorText] = useState('');
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(today() + 'T12:00:00');
    d.setDate(d.getDate() - (6 - i));
    return d.toISOString().slice(0, 10);
  });
  const load = useCallback(async () => {
    setLoading(true); setErrorText('');
    const [p, a, lvToday, lvPending, cr] = await Promise.all([
      supabase.from('profiles').select('id,full_name,unit,role,active,is_head,exempt').eq('active', true).in('role', ['employee', 'unit_head', 'admin']),
      supabase.from('attendance').select('user_id,work_date,kind,allowance').gte('work_date', days[0]).lte('work_date', days[6]),
      supabase.from('leave_requests').select('id,user_id,type,workflow_status').eq('day', today()).eq('workflow_status', 'APPROVED'),
      supabase.from('leave_requests').select('id').eq('workflow_status', 'PENDING_MANAGER'),
      supabase.from('attendance_correction_requests').select('id').eq('workflow_status', 'PENDING_MANAGER')
    ]);
    const failed = [p.error, a.error, lvToday.error, lvPending.error, cr.error].find(Boolean);
    if (failed) setErrorText(failed.message);
    setProfiles(p.data ?? []); setAttendance(a.data ?? []); setLeaveToday(lvToday.data ?? []);
    setPending((lvPending.data?.length ?? 0) + (cr.data?.length ?? 0));
    setLoading(false);
  }, [days.join('|')]);
  useEffect(() => { void load(); }, [load]);
  const eligible = profiles.filter(x => !(x.unit === 'IDSUCON' && x.is_head && x.exempt));
  const todayRows = attendance.filter(x => x.work_date === today() && x.kind === 'CHECK_IN');
  const presentIds = new Set(todayRows.map(x => x.user_id));
  const approvedLeave = leaveToday.filter(x => ['IZIN', 'SAKIT'].includes(String(x.type ?? '').toUpperCase()));
  const izinIds = new Set(approvedLeave.filter(x => String(x.type).toUpperCase() === 'IZIN').map(x => x.user_id));
  const sakitIds = new Set(approvedLeave.filter(x => String(x.type).toUpperCase() === 'SAKIT').map(x => x.user_id));
  const present = presentIds.size;
  const late = new Set(todayRows.filter(x => x.allowance === 'LATE').map(x => x.user_id)).size;
  const pct = eligible.length ? Math.round(present / eligible.length * 100) : 0;
  const trend = days.map(day => {
    const ids = new Set(attendance.filter(x => x.work_date === day && x.kind === 'CHECK_IN').map(x => x.user_id));
    return { day, value: eligible.length ? Math.round(ids.size / eligible.length * 100) : 0, count: ids.size };
  });
  const units = [...new Set(eligible.map(x => x.unit).filter(Boolean))].sort().map(unit => {
    const members = eligible.filter(x => x.unit === unit);
    const count = new Set(todayRows.filter(x => members.some(p => p.id === x.user_id)).map(x => x.user_id)).size;
    return { unit, total: members.length, count, rate: members.length ? Math.round(count / members.length * 100) : 0 };
  });
  const maxTrend = Math.max(10, ...trend.map(x => x.value));
  const notPresent = Math.max(0, eligible.length - present);
  const notPresentExplained = Math.min(notPresent, izinIds.size + sakitIds.size);
  const unexplained = Math.max(0, notPresent - notPresentExplained);
  return (<>
    <View style={{ backgroundColor: '#101A43', borderRadius: 26, padding: 20, gap: 12, overflow: 'hidden' }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <View style={{ flex: 1, gap: 4 }}><Text style={{ color: '#AAB8F5', fontSize: 11, fontWeight: '800', letterSpacing: 1.4 }}>EXECUTIVE OVERVIEW</Text><Text style={{ color: '#fff', fontSize: 23, fontWeight: '900' }}>Dashboard Manager</Text><Text style={{ color: '#C5CFF0', fontSize: 12 }}>{today()} · Pemantauan seluruh unit</Text></View>
        <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: '#FFFFFF18', alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontSize: 25 }}>📈</Text></View>
      </View>
      <View style={{ height: 1, backgroundColor: '#FFFFFF24' }} />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <View><Text style={{ color: '#B8C4EA', fontSize: 12 }}>Kehadiran hari ini</Text><Text style={{ color: '#fff', fontSize: 38, fontWeight: '900' }}>{loading ? '—' : pct + '%'}</Text></View>
        <View style={{ alignItems: 'flex-end' }}><Text style={{ color: '#B8C4EA', fontSize: 11 }}>Karyawan hadir</Text><Text style={{ color: '#fff', fontSize: 18, fontWeight: '800' }}>{present} / {eligible.length}</Text></View>
      </View>
      <View style={{ height: 9, backgroundColor: '#FFFFFF24', borderRadius: 9, overflow: 'hidden' }}><View style={{ width: pct + '%', height: 9, borderRadius: 9, backgroundColor: '#53D6B1' }} /></View>
    </View>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      <View style={{ flexBasis: '47%', flexGrow: 1 }}><Kpi n={eligible.length} label="Total karyawan aktif" color={C.pri} /></View>
      <View style={{ flexBasis: '47%', flexGrow: 1 }}><Kpi n={present} label="Sudah absen masuk" color={C.ok} /></View>
      <View style={{ flexBasis: '47%', flexGrow: 1 }}><Kpi n={izinIds.size} label="Izin disetujui hari ini" color="#A66B00" /></View>
      <View style={{ flexBasis: '47%', flexGrow: 1 }}><Kpi n={sakitIds.size} label="Sakit disetujui hari ini" color="#A66B00" /></View>
      <View style={{ flexBasis: '47%', flexGrow: 1 }}><Kpi n={late} label="Terlambat hari ini" color={C.red} /></View>
      <View style={{ flexBasis: '47%', flexGrow: 1 }}><Kpi n={unexplained} label="Belum absen / belum ada izin" color="#A66B00" /></View>
      <View style={{ flexBasis: '47%', flexGrow: 1 }}><Kpi n={pending} label="Menunggu keputusan manager" color={C.red} /></View>
    </View>
    <ManagerDisciplinePanel />
    <Card><View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><H t="Tren kehadiran 7 hari" /><Text style={{ color: C.mut, fontSize: 11 }}>Persentase</Text></View>
      <View style={{ height: 150, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-around', gap: 7, paddingTop: 12 }}>
        {trend.map((x, i) => <View key={x.day} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%', gap: 5 }}>
          <Text style={{ color: C.mut, fontSize: 10, fontWeight: '700' }}>{x.value}%</Text>
          <View style={{ width: '72%', height: Math.max(5, x.value / maxTrend * 92) + '%', minHeight: 5, backgroundColor: i === 6 ? '#159B83' : '#6378D8', borderRadius: 7 }} />
          <Text style={{ color: C.mut, fontSize: 10 }}>{x.day.slice(8)}</Text>
        </View>)}
      </View>
      <Text style={{ color: C.mut, fontSize: 11 }}>Jumlah karyawan yang melakukan absen masuk dibandingkan total karyawan operasional aktif.</Text>
    </Card>
    <Card><H t="Performa kehadiran per unit" />
      {!units.length && <Text style={{ color: C.mut }}>Belum ada data unit.</Text>}
      {units.map(u => <View key={u.unit} style={{ gap: 6, paddingVertical: 9, borderTopWidth: 1, borderColor: C.line }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={{ color: '#18213A', fontWeight: '800' }}>{u.unit}</Text><Text style={{ color: C.mut, fontSize: 12 }}>{u.count}/{u.total} · {u.rate}%</Text></View>
        <View style={{ height: 9, backgroundColor: C.soft, borderRadius: 9, overflow: 'hidden' }}><View style={{ height: 9, width: u.rate + '%', backgroundColor: u.rate >= 90 ? '#159B83' : u.rate >= 70 ? '#D59A28' : '#D65B5B', borderRadius: 9 }} /></View>
      </View>)}
    </Card>
    <Card><H t="Ringkasan operasional" />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8 }}><Text style={{ color: C.mut }}>Total unit terpantau</Text><Text style={{ fontWeight: '800' }}>{units.length}</Text></View>
      <View style={{ height: 1, backgroundColor: C.line }} />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8 }}><Text style={{ color: C.mut }}>Pengajuan menunggu manager</Text><Text style={{ color: pending ? C.red : C.ok, fontWeight: '800' }}>{pending}</Text></View>
      <Text style={{ color: C.mut, fontSize: 11 }}>Angka belum absen adalah indikasi pemantauan, bukan otomatis dinyatakan alfa.</Text>
    </Card>
    {!!errorText && <Card><Text style={{ color: C.red }}>Sebagian data tidak berhasil dimuat: {errorText}</Text></Card>}
    <Btn soft t="Muat ulang dashboard" onPress={load} />
  </>);
}

function Ringkasan() {
  const [l, setL] = useState<any[]>([]); const [miss, setMiss] = useState<any[]>([]); const [elig, setElig] = useState(0); const [off, setOff] = useState<string | null>(null); const [loading, setLoading] = useState(true); const [img, setImg] = useState<string | null>(null);
  const load = useCallback(async () => {
    setLoading(true); const day = today();
    const [a, p, s, h] = await Promise.all([supabase.from('attendance').select('*, profiles(full_name,unit,avatar_path)').eq('work_date', day).order('captured_at', { ascending: false }),
      supabase.from('profiles').select('id,full_name,unit,is_head,exempt').eq('active', true).neq('role', 'manager').neq('unit', 'BASF'),
      supabase.from('day_status').select('user_id').eq('work_date', day), supabase.from('holidays').select('reason').eq('day', day).maybeSingle()]);
    setL(a.data ?? []); setOff(h.data?.reason ?? (wib().getUTCDay() === 0 ? 'Hari Minggu' : null));
    const has = new Set([...(a.data ?? []).filter((r: any) => r.kind === 'CHECK_IN').map((r: any) => r.user_id), ...(s.data ?? []).map((r: any) => r.user_id)]);
    const el = (p.data ?? []).filter((x: any) => !(x.unit === 'IDSUCON' && x.is_head && x.exempt)); setElig(el.length); setMiss(el.filter((x: any) => !has.has(x.id))); setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);
  const urls = useSignedUrls('photos', l.map(r => r.photo_path));   // semua thumbnail dimuat sekaligus
  const col = (a: string) => a === 'LATE' ? C.red : a === 'A1' || a === 'A2' ? '#8A5300' : C.ok;
  const ins = new Set(l.filter(r => r.kind === 'CHECK_IN').map(r => r.user_id)).size, late = l.filter(r => r.kind === 'CHECK_IN' && r.allowance === 'LATE').length;
  return (<>
    <Btn soft t="Muat ulang" onPress={load} />
    {loading ? <><Skeleton h={90} /><Skeleton h={90} /><Skeleton h={120} /></> : <>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <View style={{ flexBasis: '47%', flexGrow: 1 }}><Kpi n={ins} label="Sudah absen" color={C.ok} /></View><View style={{ flexBasis: '47%', flexGrow: 1 }}><Kpi n={late} label="Terlambat" color={C.red} delay={60} /></View>
        <View style={{ flexBasis: '47%', flexGrow: 1 }}><Kpi n={miss.length} label="Belum absen" color="#8A5300" delay={120} /></View><View style={{ flexBasis: '47%', flexGrow: 1 }}><Kpi n={elig} label="Karyawan wajib absen" color={C.pri} delay={180} /></View></View>
      <Card><Text style={{ fontWeight: '800' }}>Kehadiran hari ini: {elig ? Math.round((ins / elig) * 100) : 0}%</Text><Bar pct={elig ? (ins / elig) * 100 : 0} color={C.ok} /></Card>
      {off ? <Card><Text>Hari libur: {off}</Text></Card> : <Card><H t={`Belum absen (${miss.length})`} />{!miss.length && <Text style={{ color: C.ok }}>Semua sudah absen.</Text>}{miss.map(x => <Text key={x.id}>• {x.full_name} · {x.unit}</Text>)}</Card>}
      {!l.length && <Text>Belum ada absensi hari ini.</Text>}
      {l.map((r, i) => <Pressable key={r.id} onPress={() => urls[r.photo_path] && setImg(urls[r.photo_path])}>
        <Card delay={Math.min(i, 8) * 50}><View style={{ flexDirection: 'row', gap: 12 }}>
          {urls[r.photo_path] ? <Image source={{ uri: urls[r.photo_path] }} style={{ width: 76, height: 76, borderRadius: 18, backgroundColor: C.soft }} />
            : <View style={{ width: 76, height: 76, borderRadius: 18, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontSize: 22 }}>📷</Text></View>}
          <View style={{ flex: 1, gap: 2 }}><Text style={{ fontWeight: '800' }}>{r.profiles?.full_name} · {r.profiles?.unit}</Text>
            <Text style={{ color: col(r.allowance), fontWeight: '600' }}>{({ CHECK_IN: 'Masuk', MIDDAY: 'Siang', CHECK_OUT: 'Pulang' } as any)[r.kind]} {hm(r.captured_at)}{r.allowance === 'A1' ? ' · allowance 1' : r.allowance === 'A2' ? ' · allowance 2' : r.allowance === 'LATE' ? ' · terlambat' : ''}</Text>
            {r.in_radius === false && <Text style={{ color: C.mut }}>Luar radius: {r.reason}</Text>}{Number(r.fine) > 0 && <Text style={{ color: C.red, fontWeight: '700' }}>Denda {rp(Number(r.fine))}</Text>}{!!r.overtime_hours && <Text style={{ color: C.mut }}>Lembur {r.overtime_hours} jam</Text>}</View></View></Card></Pressable>)}</>}
    <Viewer uri={img} onClose={() => setImg(null)} /></>);
}
function Perangkat() {
  const [l, load] = useList('devices', '*, profiles(full_name,unit)', 'last_seen');
  const set = async (id: number, status: string) => { await supabase.from('devices').update({ status }).eq('id', id); load(); };
  return (<><Card><Text style={{ color: C.mut }}>Perangkat pertama karyawan otomatis disetujui. Perangkat tambahan menunggu persetujuan di sini. Cabut akses jika HP hilang.</Text></Card>
    {!l.length && <Text>Belum ada perangkat.</Text>}{l.map(d => <Card key={d.id}><Text style={{ fontWeight: '700' }}>{d.profiles?.full_name} · {d.label}</Text>
      <Text style={{ fontWeight: '700', color: d.status === 'APPROVED' ? C.ok : d.status === 'PENDING' ? '#8A5300' : C.red }}>{d.status === 'PENDING' ? 'MENUNGGU PERSETUJUAN' : d.status}</Text>
      <Text style={{ color: C.mut }}>Terakhir aktif {String(d.last_seen).slice(0, 16).replace('T', ' ')}</Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>{d.status !== 'APPROVED' && <View style={{ flex: 1 }}><Btn t="Setujui" onPress={() => set(d.id, 'APPROVED')} /></View>}{d.status !== 'REVOKED' && <View style={{ flex: 1 }}><Btn red t="Cabut akses" onPress={() => set(d.id, 'REVOKED')} /></View>}</View></Card>)}</>);
}
function Lokasi() {
  const [l, load] = useList('locations', '*', 'unit'); const [f, setF] = useState({ unit: 'BASC', name: '', lat: '', lng: '', radius: '50' });
  const here = async () => { const p = await Location.requestForegroundPermissionsAsync(); if (p.status !== 'granted') return; const x = await Location.getCurrentPositionAsync({}); setF({ ...f, lat: String(x.coords.latitude), lng: String(x.coords.longitude) }); };
  return (<><Card><H t="Titik lokasi unit" /><Text style={{ color: C.mut }}>Dipakai untuk radius GPS (BASC absen siang, IDSUCON). Berdirilah di lokasi lalu ketuk tombol lokasi.</Text>
    <Chips opts={UNITS} v={f.unit} set={unit => setF({ ...f, unit })} /><In label="Nama lokasi" value={f.name} onChangeText={name => setF({ ...f, name })} />
    <Btn soft t="Pakai lokasi saya sekarang" onPress={here} /><In label="Latitude" value={f.lat} onChangeText={lat => setF({ ...f, lat })} /><In label="Longitude" value={f.lng} onChangeText={lng => setF({ ...f, lng })} />
    <In label="Radius (meter)" keyboardType="numeric" value={f.radius} onChangeText={radius => setF({ ...f, radius })} />
    <Btn disabled={!f.lat || !f.lng} t="Simpan lokasi" onPress={async () => { const { error } = await supabase.from('locations').insert({ unit: f.unit, name: f.name || f.unit, lat: +f.lat, lng: +f.lng, radius_m: +f.radius || 50 }); if (error) return err(error); load(); }} /></Card>
    {l.map((x, i) => <Card key={i}><Text style={{ fontWeight: '700' }}>{x.unit} · {x.name}</Text><Text>{x.lat}, {x.lng} · radius {x.radius_m} m</Text>
      <Btn soft t="Hapus" onPress={async () => { await supabase.from('locations').delete().match({ unit: x.unit, name: x.name, lat: x.lat, lng: x.lng }); load(); }} /></Card>)}</>);
}
function Koreksi({ role }: { role: string }) {
  const [cr] = useList('attendance_correction_requests', '*, profiles(full_name,unit)', 'submitted_at');
  return (<>
    <Card><H t="Riwayat koreksi absensi" /><Text style={{ color: C.mut }}>Pengajuan koreksi diproses melalui kepala unit, admin, lalu keputusan akhir manager.</Text></Card>
    {!cr.length && <Card><Text style={{ color: C.mut }}>Belum ada pengajuan koreksi.</Text></Card>}
    {cr.map(x => {
      const s = x.proposed_snapshot ?? {};
      return <Card key={x.id}>
        <Text style={{ fontWeight: '700' }}>{x.profiles?.full_name ?? 'Karyawan'} · {x.profiles?.unit ?? x.unit_code}</Text>
        <Text>{s.work_date ?? '-'} · {KIND_LABEL[s.kind] ?? s.kind ?? 'Absensi'} · {s.captured_at ? String(s.captured_at).slice(11,16) : '-'}</Text>
        <Text style={{ color: C.mut }}>Alasan: {x.request_note ?? '-'}</Text>
        <Text style={{ fontWeight: '700', color: stageColor(x.workflow_status) }}>{stageText(x.workflow_status)}</Text>
        {!!x.decision_note && <Text style={{ color: C.red }}>Catatan keputusan: {x.decision_note}</Text>}
      </Card>;
    })}
  </>);
}

function Pengumuman() {
  const [l, load] = useList('announcements'); const [f, setF] = useState({ title: '', body: '', unit: 'Semua' });
  return (<><Card><H t="Kirim pengumuman" /><Chips opts={['Semua', ...UNITS]} v={f.unit} set={unit => setF({ ...f, unit })} /><In label="Judul" value={f.title} onChangeText={title => setF({ ...f, title })} />
    <In label="Isi" multiline value={f.body} onChangeText={body => setF({ ...f, body })} />
    <Btn disabled={!f.title} t="Kirim pengumuman" onPress={async () => { const { error } = await supabase.from('announcements').insert({ title: f.title, body: f.body, unit: f.unit === 'Semua' ? null : f.unit }); if (error) return err(error); setF({ ...f, title: '', body: '' }); load(); }} /></Card>
    {l.map(a => <Card key={a.id}><Text style={{ fontWeight: '700' }}>{a.title} · {a.unit ?? 'Semua unit'}</Text><Text>{a.body}</Text><Btn soft t="Hapus" onPress={async () => { await supabase.from('announcements').delete().eq('id', a.id); load(); }} /></Card>)}</>);
}
const TZS: any = { WIB: ['Asia/Jakarta', '7'], WITA: ['Asia/Makassar', '8'], WIT: ['Asia/Jayapura', '9'] };
function Pengaturan() {
  const [z, setZ] = useState('WIT'); const [f, setF] = useState({ t1: '10000', t2: '25000', t3: '50000' }); 
  useEffect(() => { supabase.from('settings').select('*').then(({ data }) => { const g = (k: string, d: string) => data?.find((x: any) => x.key === k)?.value ?? d; const o = g('tz_offset', '9');
    setZ(o === '7' ? 'WIB' : o === '8' ? 'WITA' : 'WIT'); setF({ t1: g('fine_biruni_t1', '10000'), t2: g('fine_biruni_t2', '25000'), t3: g('fine_biruni_t3', '50000') }); }); }, []);
  const save = async (k: string) => { const { error } = await supabase.from('settings').upsert([{ key: 'tz', value: TZS[k][0] }, { key: 'tz_offset', value: TZS[k][1] }]); if (error) return; setZ(k); setOffset(+TZS[k][1]); notify('Zona waktu disimpan', 'Karyawan memakai zona ini setelah membuka ulang aplikasi.'); };
  return (<><Card><H t="Zona waktu perusahaan" /><Text style={{ color: C.mut }}>Semua jam masuk, siang, pulang, dan pergantian periode dihitung dalam zona waktu ini. Pastikan sesuai lokasi kantor.</Text><Chips opts={['WIB', 'WITA', 'WIT']} v={z} set={save} /></Card>
    <Card><H t="Denda keterlambatan BIRUNI" /><Text style={{ color: C.mut }}>Denda hanya untuk unit BIRUNI dan hanya saat allowance tidak menutup (jam merah). 09.11–09.15 tarif 1, 09.16–09.30 tarif 2, 09.31 dan seterusnya tarif 3.</Text>
      <In label="Tarif 1 (Rp)" keyboardType="numeric" value={f.t1} onChangeText={t1 => setF({ ...f, t1 })} /><In label="Tarif 2 (Rp)" keyboardType="numeric" value={f.t2} onChangeText={t2 => setF({ ...f, t2 })} /><In label="Tarif 3 (Rp)" keyboardType="numeric" value={f.t3} onChangeText={t3 => setF({ ...f, t3 })} />
      <Btn t="Simpan tarif denda" onPress={async () => { await supabase.from('settings').upsert([{ key: 'fine_biruni_t1', value: String(+f.t1 || 0) }, { key: 'fine_biruni_t2', value: String(+f.t2 || 0) }, { key: 'fine_biruni_t3', value: String(+f.t3 || 0) }]); }} /></Card></>);
}
function Denda() {
  const [pf] = useList('profiles', 'id,full_name,unit', 'full_name'); const [bal, setBal] = useState<any[]>([]); const [hist, setHist] = useState<any[]>([]);
  const [who, setWho] = useState(''); const [k, setK] = useState('Pembayaran masuk'); const [amt, setAmt] = useState(''); const [note, setNote] = useState(''); const [day, setDay] = useState(today());
  const emp = pf.filter(p => p.unit === 'BIRUNI'), sel = emp.find(p => p.full_name === who);
  const load = useCallback(async () => {
    const { data: b } = await supabase.from('fine_balance').select('*'); setBal(b ?? []);
    const { data: h } = await supabase.from('fine_ledger').select('*, profiles(full_name)').order('created_at', { ascending: false }).limit(30); setHist(h ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);
  return (<><Card><H t="Catat denda / pembayaran masuk" /><Text style={{ color: C.mut }}>Denda otomatis tercatat saat karyawan BIRUNI terlambat. Di sini admin mencatat pembayaran yang masuk, atau denda manual.</Text>
    <Chips opts={emp.map(p => p.full_name)} v={who} set={setWho} /><Chips opts={['Pembayaran masuk', 'Denda manual']} v={k} set={setK} />
    <In label="Jumlah (Rp)" keyboardType="numeric" value={amt} onChangeText={setAmt} /><In label="Tanggal (YYYY-MM-DD)" value={day} onChangeText={setDay} /><In label="Catatan" value={note} onChangeText={setNote} />
    <Btn disabled={!sel || !+amt} t="Simpan" onPress={async () => { const { error } = await supabase.from('fine_ledger').insert({ user_id: sel.id, kind: k === 'Pembayaran masuk' ? 'BAYAR' : 'DENDA', amount: +amt, note, entry_date: day }); if (error) return; setAmt(''); setNote(''); load(); }} /></Card>
    <Card><H t="Saldo denda karyawan BIRUNI" />{emp.map(p => { const b = bal.find(x => x.user_id === p.id), sisa = Number(b?.total_denda ?? 0) - Number(b?.total_bayar ?? 0);
      return <View key={p.id} style={{ borderTopWidth: 1, borderColor: C.line, paddingTop: 8 }}><Text style={{ fontWeight: '700' }}>{p.full_name}</Text>
        <Text style={{ color: C.mut }}>Denda {rp(Number(b?.total_denda ?? 0))} · Dibayar {rp(Number(b?.total_bayar ?? 0))}</Text><Text style={{ fontWeight: '800', color: sisa > 0 ? C.red : C.ok }}>Sisa {rp(sisa)}</Text></View>; })}</Card>
    <Card><H t="Riwayat catatan terbaru" />{!hist.length && <Text style={{ color: C.mut }}>Belum ada.</Text>}{hist.map(h => <Text key={h.id}>{h.entry_date} · {h.profiles?.full_name} · {h.kind === 'BAYAR' ? 'Bayar' : 'Denda'} {rp(Number(h.amount))}{h.note ? ' · ' + h.note : ''}</Text>)}</Card></>);
}
const suratHtml = (x: any) => `<html><body style="font-family:serif;padding:44px;font-size:14px;line-height:1.6"><h2 style="margin:0">IDSU GROUP</h2><div>Surat Peringatan</div><hr>
<p>Nomor: SP-${x.level}/${String(x.work_date).replace(/-/g, '')}/${x.id}</p><p>Kepada Yth.<br><b>${x.profiles?.full_name}</b><br>Unit ${x.profiles?.unit}</p>
<p>Berdasarkan catatan absensi, pada tanggal <b>${x.work_date}</b> Saudara/i terlambat melakukan absen masuk setelah seluruh kuota allowance keterlambatan pada periode berjalan habis.</p>
<p>Dengan ini Saudara/i diberikan <b>Surat Peringatan ke-${x.level}</b>. Mohon untuk menjaga kedisiplinan waktu kerja. Pelanggaran berulang dapat dikenai sanksi sesuai ketentuan perusahaan.</p>
<div style="float:right;text-align:center;margin-top:30px">Mengetahui,<br><br><br><br>(__________________)<br>Super Admin</div></body></html>`;
function Surat({ role = 'ADMIN' }: { role?: string }) {
  const [l, load] = useList('warning_letters', '*, profiles(full_name,unit)', 'issued_at');
  return (<><Card><Text style={{ color: C.mut }}>Surat peringatan terbit otomatis untuk karyawan BASC yang terlambat setelah semua allowance (2 kali + 2 kali) habis dalam satu periode.</Text></Card>
    {!l.length && <Card><Text>Belum ada surat peringatan.</Text></Card>}
    {l.map(x => <Card key={x.id}><Text style={{ fontWeight: '800' }}>{x.profiles?.full_name} · {x.profiles?.unit}</Text><Text>SP-{x.level} · tanggal {x.work_date}</Text><Text style={{ color: C.mut }}>{x.reason}</Text>
      <Text style={{ fontWeight: '700', color: x.status === 'BARU' ? C.red : C.ok }}>{x.status === 'BARU' ? 'BARU, belum diserahkan' : 'Sudah diserahkan'}</Text>
      <Btn t="Cetak surat" onPress={() => Print.printAsync({ html: suratHtml(x) })} />
      {role === 'ADMIN' && x.status === 'BARU' && <Btn soft t="Tandai sudah diserahkan" onPress={async () => { await supabase.from('warning_letters').update({ status: 'DISERAHKAN' }).eq('id', x.id); load(); }} />}</Card>)}</>);
}

function CutiAdmin() {
  const [pf] = useList('profiles', 'id,full_name,unit', 'full_name'); const [rows, setRows] = useState<any[]>([]); const [who, setWho] = useState(''); const [delta, setDelta] = useState(''); const [note, setNote] = useState('');
  const emp = pf.filter(p => p.unit === 'BIRUNI'), sel = emp.find(p => p.full_name === who);
  const load = useCallback(async () => { const { data } = await supabase.from('cuti_balance').select('*'); setRows(data ?? []); }, []);
  useEffect(() => { load(); }, [load]);
  return (<><Card><H t="Cuti tahunan karyawan BIRUNI" /><Text style={{ color: C.mut }}>Hak cuti mulai terbentuk setelah genap 1 tahun bekerja, bertambah 1 hari per bulan sampai maksimal 12. Pada 1 Januari, karyawan yang sudah melewati 1 tahun masa kerja sebelum pergantian tahun mendapat kuota baru 12 hari. Sisa tahun sebelumnya hangus. Penyesuaian manual admin tetap berlaku.</Text>
    {emp.map(p => { const b = rows.find(x => x.user_id === p.id); const sisa = b ? b.jatah - b.terpakai - b.menunggu : 0;
      return <View key={p.id} style={{ borderTopWidth: 1, borderColor: C.line, paddingTop: 8 }}><Text style={{ fontWeight: '700' }}>{p.full_name}</Text>
        <Text style={{ color: C.mut }}>Jatah {b?.jatah ?? 0} · Terpakai {b?.terpakai ?? 0} · Menunggu {b?.menunggu ?? 0}</Text><Text style={{ fontWeight: '800', color: sisa > 0 ? C.ok : C.red }}>Sisa {sisa} hari</Text></View>; })}</Card>
    <Card><H t="Sesuaikan jatah cuti" /><Text style={{ color: C.mut }}>Misalnya karyawan baru masuk di tengah tahun (isi minus) atau ada tambahan jatah (isi plus). Berlaku untuk tahun ini.</Text>
      <Chips opts={emp.map(p => p.full_name)} v={who} set={setWho} /><In label="Tambah/kurangi hari (contoh 3 atau -4)" keyboardType="numbers-and-punctuation" value={delta} onChangeText={setDelta} /><In label="Catatan" value={note} onChangeText={setNote} />
      <Btn disabled={!sel || !+delta} t="Simpan penyesuaian" onPress={async () => { const { error } = await supabase.from('cuti_adjust').insert({ user_id: sel.id, year: wib().getUTCFullYear(), delta: Math.trunc(+delta), note }); if (error) return; setDelta(''); setNote(''); load(); }} /></Card></>);
}

const TBL: any = { attendance_correction_requests: 'koreksi absensi', leave_requests: 'pengajuan', correction_requests: 'koreksi absensi', day_status: 'status harian', attendance: 'data absensi', periods: 'periode', holidays: 'kalender', advances: 'panjar', fine_ledger: 'catatan denda', cuti_adjust: 'jatah cuti', settings: 'pengaturan', locations: 'lokasi', announcements: 'pengumuman', devices: 'perangkat', profiles: 'akun', warning_letters: 'surat peringatan', saved_reports: 'laporan tersimpan', user_unit_access: 'penugasan unit', attendance_correction_logs: 'riwayat koreksi', leave_approval_logs: 'riwayat persetujuan' };
const VERB: any = { INSERT: 'menambahkan', UPDATE: 'memperbarui', DELETE: 'menghapus' };
const FIELD_LABEL: any = { full_name: 'nama lengkap', username: 'username', unit: 'unit kerja', active: 'status akun', role: 'hak akses', work_date: 'tanggal kerja', kind: 'jenis absensi', allowance: 'allowance', amount: 'jumlah', note: 'catatan', reason: 'alasan', status: 'status', title: 'judul', body: 'isi pengumuman', attachment_path: 'dokumen lampiran', day: 'tanggal', workflow_status: 'tahap persetujuan' };
function Aktivitas() {
  const [l, setL] = useState<any[]>([]);
  const [pf] = useList('profiles', 'id,full_name', 'full_name');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase.from('activity_log').select('*').order('created_at', { ascending: false }).limit(300);
    if (error) {
      setL([]);
      setLoadError(error.message || 'Tidak dapat mengambil riwayat aktivitas.');
    } else {
      setL(data ?? []);
      setLoadError('');
    }
    setLoading(false);
  }, []);
  useEffect(() => {
    void load();
    const timer = setInterval(() => { void load(); }, 30000);
    const channel = supabase.channel('activity-live-admin').on('postgres_changes', { event: '*', schema: 'public', table: 'activity_log' }, () => { void load(); }).subscribe();
    return () => { clearInterval(timer); supabase.removeChannel(channel); };
  }, [load]);
  const [search, setSearch] = useState('');
  const visible = l.filter(x => { const [op, tb] = String(x.action ?? '').split(' '); const actor = pf.find(p => p.id === x.actor)?.full_name ?? ''; const q = search.toLowerCase(); return !q || [actor, x.detail, TBL[tb], VERB[op], x.role].join(' ').toLowerCase().includes(q); });
  return (<>
    <In label="Cari aktivitas, nama, atau jenis perubahan" value={search} onChangeText={setSearch} />
    <Btn soft t="Muat ulang" onPress={load} />
    {loading ? <><Skeleton h={70} /><Skeleton h={70} /></> : loadError
      ? <Card><H t="Riwayat aktivitas" /><Text style={{ color: C.red }}>Gagal memuat aktivitas: {loadError}</Text><Btn t="Coba lagi" onPress={load} /></Card>
      : <Card><H t="Riwayat aktivitas admin dan karyawan" />
        {!visible.length && <Text style={{ color: C.mut }}>{search ? 'Tidak ada aktivitas yang cocok.' : 'Belum ada aktivitas yang tercatat.'} Aktivitas baru akan muncul otomatis saat data dibuat, diubah, atau dihapus.</Text>}
        {visible.map(x => {
          const [op, tb] = String(x.action ?? '').split(' ');
          const actor = pf.find(p => p.id === x.actor)?.full_name ?? (x.actor ? 'Akun' : 'Sistem');
          const role = ROLE_LABEL[x.role] ?? x.role ?? 'Sistem';
          return <View key={x.id} style={{ borderTopWidth: 1, borderColor: C.line, paddingTop: 8, paddingBottom: 4, gap: 3 }}>
            <Text style={{ fontWeight: '700' }}>{actor} ({role}) {VERB[op] ?? op ?? 'melakukan aktivitas'} {TBL[tb] ?? tb ?? ''}</Text>
            <Text style={{ color: C.mut, fontSize: 12 }}>{x.created_at ? fdt(x.created_at) : '-'} · {String(x.detail ?? '-').replace(/kolom: ([^·]+)/, (_m: string, fields: string) => 'perubahan: ' + fields.split(',').map((v: string) => FIELD_LABEL[v.trim()] ?? v.trim()).join(', ')).slice(0, 180)}</Text>
          </View>;
        })}
      </Card>}
  </>);
}

function AdminReminders({ onOpen }: { onOpen: () => void }) {
  const [counts, setCounts] = useState({ leave: 0, correction: 0 });
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const [a, b] = await Promise.all([
      supabase.from('leave_requests').select('id', { count: 'exact', head: true }).eq('workflow_status', 'PENDING_ADMIN'),
      supabase.from('attendance_correction_requests').select('id', { count: 'exact', head: true }).eq('workflow_status', 'PENDING_ADMIN')
    ]);
    setCounts({ leave: a.count ?? 0, correction: b.count ?? 0 });
  }, []);
  useEffect(() => {
    void load();
    const timer = setInterval(() => { void load(); }, 60000);
    const ch = supabase.channel('admin-reminders').on('postgres_changes', { event: '*', schema: 'public', table: 'leave_requests' }, () => { void load(); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'attendance_correction_requests' }, () => { void load(); }).subscribe();
    return () => { clearInterval(timer); supabase.removeChannel(ch); };
  }, [load]);
  const total = counts.leave + counts.correction;
  return <Card><View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><H t="Pengingat admin" /><Text style={{ color: total ? C.red : C.ok, fontWeight: '800' }}>{total} perlu ditangani</Text></View>
    <Text style={{ color: C.mut }}>Antrean yang belum diverifikasi admin akan diperbarui otomatis.</Text>
    <View style={{ flexDirection: 'row', gap: 8 }}><View style={{ flex: 1 }}><Text style={{ fontWeight: '800', fontSize: 22 }}>{counts.leave}</Text><Text style={{ color: C.mut, fontSize: 12 }}>Izin / sakit / cuti</Text></View><View style={{ flex: 1 }}><Text style={{ fontWeight: '800', fontSize: 22 }}>{counts.correction}</Text><Text style={{ color: C.mut, fontSize: 12 }}>Koreksi absensi</Text></View></View><Btn soft t="Buka antrean pengajuan" onPress={onOpen} />
  </Card>;
}
function PencarianGlobal() {
  const [q, setQ] = useState(''); const [busy, setBusy] = useState(false); const [rows, setRows] = useState<any[]>([]);
  const run = async () => {
    const term = q.trim().replace(/[%,()]/g, ' ').replace(/\s+/g, ' ');
    if (term.length < 2) return notify('Ketik minimal 2 karakter');
    setBusy(true);
    try {
      const pat = '%' + term + '%';
      const [p, a, l, h] = await Promise.all([
        supabase.from('profiles').select('id,full_name,username,unit,role,active').or('full_name.ilike.' + pat + ',username.ilike.' + pat).limit(30),
        supabase.from('announcements').select('id,title,body,unit,created_at').or('title.ilike.' + pat + ',body.ilike.' + pat).limit(20),
        supabase.from('leave_requests').select('id,day,type,reason,workflow_status,user_id,profiles!leave_requests_user_id_fkey(full_name,unit)').or('reason.ilike.' + pat + ',type.ilike.' + pat).limit(30),
        supabase.from('activity_log').select('id,action,detail,created_at').ilike('detail', pat).limit(20)
      ]);
      const error = [p.error,a.error,l.error,h.error].find(Boolean); if (error) throw error;
      const personIds = (p.data ?? []).map(x => x.id);
      const att = personIds.length ? await supabase.from('attendance').select('id,user_id,work_date,kind,allowance').in('user_id', personIds).order('work_date',{ascending:false}).limit(50) : { data: [], error: null };
      if (att.error) throw att.error;
      const names = Object.fromEntries((p.data ?? []).map(x => [x.id, x.full_name]));
      setRows([
        ...(p.data ?? []).map(x => ({ key:'p'+x.id, kind:'Karyawan', title:x.full_name, sub:'@'+x.username+' · '+x.unit+' · '+x.role+(x.active?'':' · Nonaktif') })),
        ...(a.data ?? []).map(x => ({ key:'a'+x.id, kind:'Pengumuman', title:x.title, sub:(x.unit ?? 'Semua unit')+' · '+String(x.created_at).slice(0,10) })),
        ...(l.data ?? []).map(x => ({ key:'l'+x.id, kind:'Pengajuan', title:(x.profiles?.full_name ?? 'Karyawan')+' · '+x.type+' · '+x.day, sub:x.workflow_status+' · '+(x.reason ?? '') })),
        ...(att.data ?? []).map(x => ({ key:'t'+x.id, kind:'Absensi', title:(names[x.user_id] ?? 'Karyawan')+' · '+x.work_date, sub:x.kind+' · '+(x.allowance ?? '-') })),
        ...(h.data ?? []).map(x => ({ key:'h'+x.id, kind:'Aktivitas', title:x.action, sub:x.detail+' · '+String(x.created_at).slice(0,16) }))
      ]);
    } catch(e:any) { err(e); } finally { setBusy(false); }
  };
  return <><Card><H t="Pencarian cepat seluruh data" /><In label="Nama, username, pengumuman, alasan pengajuan, atau aktivitas" value={q} onChangeText={setQ} onSubmitEditing={run} returnKeyType="search" /><Btn disabled={busy} t={busy?'Mencari…':'Cari sekarang'} onPress={run} /><Text style={{ color:C.mut,fontSize:12 }}>Hasil mengikuti hak akses akun Anda. Data sensitif seperti password tidak pernah ditampilkan.</Text></Card>
    {rows.map(x=><Card key={x.key}><Text style={{ color:C.pri,fontSize:11,fontWeight:'800' }}>{x.kind}</Text><Text style={{ fontWeight:'800' }}>{x.title}</Text><Text style={{ color:C.mut }}>{x.sub}</Text></Card>)}
    {!!q && !busy && !rows.length && <Card><Text>Tidak ada hasil yang cocok.</Text></Card>}
  </>;
}
function ArsipDokumen() {
  const [rows,setRows] = useState<any[]>([]); const [busy,setBusy] = useState(true); const [q,setQ] = useState('');
  const load = useCallback(async () => {
    setBusy(true);
    const { data,error } = await supabase.from('leave_requests').select('id,user_id,day,type,reason,attachment_path,workflow_status,profiles!leave_requests_user_id_fkey(full_name,unit)').not('attachment_path','is',null).order('created_at',{ascending:false}).limit(200);
    if(error) err(error); else setRows(data ?? []); setBusy(false);
  },[]);
  useEffect(()=>{void load();},[load]);
  const open = async (path:string) => {
    const {data,error}=await supabase.storage.from('attachments').createSignedUrl(path,3600);
    if(error || !data?.signedUrl) return err(error ?? new Error('Dokumen tidak tersedia'));
    Linking.openURL(data.signedUrl);
  };
  const shown=rows.filter(x=>[x.profiles?.full_name,x.profiles?.unit,x.type,x.reason,x.day].join(' ').toLowerCase().includes(q.toLowerCase()));
  return <><Card><H t="Arsip dokumen pengajuan" /><Text style={{ color:C.mut }}>Dokumen tersimpan privat di bucket attachments. Tautan hanya berlaku sementara dan mengikuti izin akun.</Text><In label="Cari nama, unit, jenis, atau tanggal" value={q} onChangeText={setQ}/><Btn soft t="Muat ulang arsip" onPress={load}/></Card>
    {busy && <Card><Text>Memuat arsip…</Text></Card>}{shown.map(x=><Card key={x.id}><Text style={{fontWeight:'800'}}>{x.profiles?.full_name ?? 'Karyawan'} · {x.profiles?.unit ?? '-'}</Text><Text>{x.type} · {x.day} · {x.workflow_status}</Text><Text style={{color:C.mut}}>{x.reason ?? ''}</Text><Btn t="Buka dokumen" onPress={()=>open(x.attachment_path)}/></Card>)}
    {!busy && !shown.length && <Card><Text>Belum ada dokumen yang cocok.</Text></Card>}
  </>;
}
function AnalisisDisiplin() {
  const [unit,setUnit]=useState('ALL'); const [a,setA]=useState(today().slice(0,8)+'01'); const [b,setB]=useState(today()); const [rows,setRows]=useState<any[]>([]); const [busy,setBusy]=useState(false);
  const load=async()=>{
    if(a>b) return notify('Tanggal awal tidak boleh melewati tanggal akhir');
    setBusy(true);
    const [p,at]=await Promise.all([
      supabase.from('profiles').select('id,full_name,unit,role,active,is_head,exempt').eq('active',true).in('role',['employee','unit_head','admin']).order('full_name'),
      supabase.from('attendance').select('user_id,work_date,allowance').eq('kind','CHECK_IN').gte('work_date',a).lte('work_date',b)
    ]);
    const e=p.error ?? at.error; if(e){err(e);setBusy(false);return;}
    const members=(p.data ?? []).filter(x=>(unit==='ALL'||x.unit===unit)&&!(x.unit==='IDSUCON'&&x.is_head&&x.exempt));
    setRows(members.map(x=>{const rec=(at.data ?? []).filter(y=>y.user_id===x.id);const late=rec.filter(y=>y.allowance==='LATE').length;const a1=rec.filter(y=>y.allowance==='A1').length;const a2=rec.filter(y=>y.allowance==='A2').length;return {...x,total:rec.length,late,a1,a2,punctual:rec.length?Math.round((rec.length-late)/rec.length*100):0};}).sort((x,y)=>y.late-x.late));
    setBusy(false);
  };
  useEffect(()=>{void load();},[]);
  return <><Card><H t="Analisis kedisiplinan seluruh karyawan (termasuk Admin)" /><Text style={{color:C.mut}}>Mengukur kedisiplinan seluruh karyawan yang wajib melakukan absensi, termasuk Admin. Perbedaan role hanya menentukan kewenangan aplikasi, bukan mengecualikan Admin dari analisis. Hari tanpa jadwal tidak otomatis dianggap alfa.</Text><Chips opts={['ALL',...UNITS]} v={unit} set={setUnit}/><In label="Dari (YYYY-MM-DD)" value={a} onChangeText={setA}/><In label="Sampai (YYYY-MM-DD)" value={b} onChangeText={setB}/><Btn disabled={busy} t={busy?'Menghitung…':'Terapkan analisis'} onPress={load}/></Card>
    {rows.map(x=><Card key={x.id}><View style={{flexDirection:'row',justifyContent:'space-between'}}><Text style={{fontWeight:'800',flex:1}}>{x.full_name}</Text><Text style={{fontWeight:'800',color:x.late?C.red:C.ok}}>{x.punctual}% tepat waktu</Text></View><Text style={{color:C.mut}}>{x.unit} · {x.total} kali absen masuk · terlambat {x.late} · allowance A1 {x.a1} · A2 {x.a2}</Text></Card>)}
    {!busy&&!rows.length&&<Card><Text>Tidak ada data pada periode ini.</Text></Card>}
  </>;
}

function ProfilStaff() {
  const [me, setMe] = useState<any>(null); const [busy, setBusy] = useState(false);
  const load = async () => { const { data: { user } } = await supabase.auth.getUser(); const { data } = await supabase.from('profiles').select('*').eq('id', user!.id).single(); setMe(data); };
  useEffect(() => { load(); }, []);
  const change = async (cam: boolean) => { setBusy(true); try { if (await changeAvatar(me, cam)) await load(); } finally { setBusy(false); } };
  return (<><Card><View style={{ alignItems: 'center', gap: 8 }}><Avatar path={me?.avatar_path} name={me?.full_name} size={110} /><Text style={{ fontSize: 20, fontWeight: '800' }}>{me?.full_name}</Text><Text style={{ color: C.mut }}>@{me?.username} · {ROLE_LABEL[toUiRole(me?.role)] ?? ''}</Text></View>
    <Btn disabled={busy} t="📷 Ambil foto dengan kamera" onPress={() => change(true)} /><Btn disabled={busy} soft t="🖼️ Pilih dari galeri" onPress={() => change(false)} /></Card><ProfileSettings role={me?.role ?? 'admin'} /></>);
}
