import { useEffect, useMemo, useState } from 'react';
import { View, Text, Modal, ScrollView, StyleSheet } from 'react-native';
import { supabase } from './supabase';
import { Btn, Chips, In, toast, C, TZ_OFFSET } from './ui';

type AttendanceRow = {
  id: number;
  work_date: string;
  kind: string;
  captured_at: string;
  photo_path: string | null;
  lat: number | null;
  lng: number | null;
  in_radius: boolean | null;
  reason: string | null;
  allowance: string;
  overtime_hours: number | null;
};

const KIND_LABEL: Record<string, string> = {
  CHECK_IN: 'Absen masuk',
  MIDDAY: 'Absen siang',
  CHECK_OUT: 'Absen pulang',
};
const localInput = (value: string) =>
  new Date(new Date(value).getTime() + TZ_OFFSET * 3600e3).toISOString().slice(0, 16);
const toIso = (day: string, time: string) => {
  const sign = TZ_OFFSET < 0 ? '-' : '+';
  const offset = String(Math.abs(TZ_OFFSET)).padStart(2, '0');
  return new Date(`${day}T${time}:00${sign}${offset}:00`).toISOString();
};

export default function CorrectionForm({ role, onClose, onDone }: {
  targets: { id: string; name: string }[];
  role: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const [rows, setRows] = useState<AttendanceRow[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [workDate, setWorkDate] = useState('');
  const [workTime, setWorkTime] = useState('');
  const [kind, setKind] = useState('CHECK_IN');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (role === 'MANAGER') return;
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) return;
      supabase.from('attendance')
      .select('id,work_date,kind,captured_at,photo_path,lat,lng,in_radius,reason,allowance,overtime_hours')
      .eq('user_id', user.id)
      .order('work_date', { ascending: false })
      .limit(45)
      .then(({ data, error }) => {
        if (error) return toast('Gagal memuat riwayat absensi: ' + error.message, 'err');
        const list = (data ?? []) as AttendanceRow[];
        setRows(list);
        if (list.length) {
          const first = list[0];
          setSelectedId(String(first.id));
          setWorkDate(first.work_date);
          setWorkTime(localInput(first.captured_at).slice(11, 16));
          setKind(first.kind);
        }
      });
    });
  }, [role]);

  const selected = useMemo(() => rows.find(x => String(x.id) === selectedId), [rows, selectedId]);
  const options = rows.map(x => `${x.work_date} · ${KIND_LABEL[x.kind] ?? x.kind} · ${localInput(x.captured_at).slice(11, 16)}`);

  async function choose(label: string) {
    const row = rows[options.indexOf(label)];
    if (!row) return;
    setSelectedId(String(row.id));
    setWorkDate(row.work_date);
    setWorkTime(localInput(row.captured_at).slice(11, 16));
    setKind(row.kind);
  }

  async function submit() {
    if (role === 'MANAGER') return toast('Manager tidak memiliki alur absensi karyawan', 'err');
    if (!selected) return toast('Pilih catatan absensi yang akan dikoreksi', 'err');
    if (!workDate.trim() || !workTime.trim() || !reason.trim()) return toast('Tanggal, jam, dan alasan wajib diisi', 'err');

    let capturedAt: string;
    try {
      capturedAt = toIso(workDate.trim(), workTime.trim());
      if (Number.isNaN(new Date(capturedAt).getTime())) throw new Error('invalid date');
    } catch {
      return toast('Format tanggal atau jam tidak valid', 'err');
    }

    const proposed_snapshot: Record<string, unknown> = {
      work_date: workDate.trim(),
      kind,
      captured_at: capturedAt,
    };
    if (selected.photo_path) proposed_snapshot.photo_path = selected.photo_path;
    if (selected.lat !== null) proposed_snapshot.lat = selected.lat;
    if (selected.lng !== null) proposed_snapshot.lng = selected.lng;
    if (selected.in_radius !== null) proposed_snapshot.in_radius = selected.in_radius;
    if (selected.reason) proposed_snapshot.reason = selected.reason;
    if (selected.allowance) proposed_snapshot.allowance = selected.allowance;
    if (selected.overtime_hours !== null) proposed_snapshot.overtime_hours = selected.overtime_hours;

    setBusy(true);
    const { error } = await supabase.from('attendance_correction_requests').insert({
      attendance_id: selected.id,
      request_note: reason.trim(),
      proposed_snapshot,
    });
    setBusy(false);
    if (error) return toast('Gagal mengirim koreksi: ' + error.message, 'err');
    onDone();
  }

  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <View style={s.ov}><View style={s.sheet}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 10 }}>
        <Text style={{ fontSize: 18, fontWeight: '800' }}>Ajukan koreksi absensi</Text>
        <Text style={{ color: C.mut }}>Pilih catatan absensi milik Anda. Pengajuan akan diperiksa admin terlebih dahulu, lalu diteruskan kepada manager untuk keputusan akhir.</Text>
        {!rows.length && <Text style={{ color: C.mut }}>Belum ada catatan absensi yang dapat dikoreksi.</Text>}
        {!!rows.length && <>
          <Text style={{ fontWeight: '700' }}>Catatan absensi</Text>
          <Chips opts={options} v={options[rows.findIndex(x => String(x.id) === selectedId)] ?? ''} set={choose} />
          <In label="Tanggal yang benar (YYYY-MM-DD)" value={workDate} onChangeText={setWorkDate} />
          <In label="Jam yang benar (HH:MM)" value={workTime} onChangeText={setWorkTime} />
          <Text style={{ fontWeight: '700' }}>Jenis absensi yang benar</Text>
          <Chips opts={Object.keys(KIND_LABEL).map(k => KIND_LABEL[k])} v={KIND_LABEL[kind]} set={label => setKind(Object.keys(KIND_LABEL).find(k => KIND_LABEL[k] === label) ?? kind)} />
          <In label="Alasan koreksi (wajib)" value={reason} onChangeText={setReason} multiline />
          <Btn disabled={busy} t={busy ? 'Mengirim…' : 'Kirim koreksi'} onPress={submit} />
        </>}
        <Btn soft t="Batal" onPress={onClose} />
      </ScrollView></View></View>
    </Modal>
  );
}
const s = StyleSheet.create({
  ov: { flex: 1, backgroundColor: '#0008', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#fff', padding: 20, borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '92%' },
});
