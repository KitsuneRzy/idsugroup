import { useState } from 'react';
import { View, Text, Modal, ScrollView, StyleSheet } from 'react-native';
import { supabase } from './supabase';
import { Btn, Chips, In, toast, today, C } from './ui';
const ST: [string, string][] = [['Hadir', 'HADIR'], ['Izin', 'IZIN'], ['Sakit', 'SAKIT'], ['Cuti', 'CUTI'], ['Alfa', 'ALFA'], ['Pulang lebih awal', 'PULANG_AWAL']];
const INFO: any = { KARYAWAN: 'Koreksi diperiksa kepala unit (memberi rekomendasi), diteruskan admin, lalu diputuskan manager.', KEPALA_UNIT: 'Koreksi diteruskan ke admin, lalu diputuskan manager.', ADMIN: 'Koreksi langsung diteruskan ke manager untuk diputuskan.', MANAGER: 'Koreksi dari manager langsung berlaku.' };
export default function CorrectionForm({ targets, role, onClose, onDone }: { targets: { id: string; name: string }[]; role: string; onClose: () => void; onDone: () => void }) {
  const [who, setWho] = useState(targets[0]?.name ?? ''); const [day, setDay] = useState(today()); const [kind, setKind] = useState('Status harian'); const [st, setSt] = useState('Hadir'); const [val, setVal] = useState(''); const [reason, setReason] = useState(''); const [busy, setBusy] = useState(false);
  const kinds = role === 'ADMIN' || role === 'MANAGER' ? ['Status harian', 'Jam lembur', 'Bebaskan denda'] : ['Status harian'];
  async function submit() {
    const t = targets.find(x => x.name === who); if (!t) return toast('Pilih karyawan dulu', 'err'); if (!reason.trim()) return toast('Alasan wajib diisi', 'err');
    const k = kind === 'Status harian' ? 'STATUS' : kind === 'Jam lembur' ? 'LEMBUR' : 'DENDA'; const v = k === 'STATUS' ? ST.find(x => x[0] === st)![1] : k === 'LEMBUR' ? val.trim() : null;
    setBusy(true); const { error } = await supabase.rpc('request_correction', { p_user: t.id, p_date: day, p_kind: k, p_value: v, p_reason: reason.trim() }); setBusy(false); if (!error) onDone();
  }
  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}><View style={s.ov}><View style={s.sheet}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 10 }}>
      <Text style={{ fontSize: 18, fontWeight: '800' }}>Ajukan koreksi absensi</Text><Text style={{ color: C.mut }}>{INFO[role]}</Text>
      {targets.length > 1 && <><Text style={{ fontWeight: '700' }}>Karyawan</Text><Chips opts={targets.map(t => t.name)} v={who} set={setWho} /></>}
      <In label="Tanggal yang dikoreksi (YYYY-MM-DD)" value={day} onChangeText={setDay} />
      {kinds.length > 1 && <><Text style={{ fontWeight: '700' }}>Jenis koreksi</Text><Chips opts={kinds} v={kind} set={setKind} /></>}
      {kind === 'Status harian' && <><Text style={{ fontWeight: '700' }}>Status yang benar</Text><Chips opts={ST.map(x => x[0])} v={st} set={setSt} /></>}
      {kind === 'Jam lembur' && <In label="Jumlah jam lembur" keyboardType="numeric" value={val} onChangeText={setVal} />}
      {kind === 'Bebaskan denda' && <Text style={{ color: C.mut }}>Denda keterlambatan pada tanggal tersebut akan dihapus jika disetujui.</Text>}
      <In label="Alasan koreksi (wajib)" value={reason} onChangeText={setReason} multiline />
      <Btn disabled={busy} t={busy ? 'Mengirim…' : 'Kirim koreksi'} onPress={submit} /><Btn soft t="Batal" onPress={onClose} />
    </ScrollView></View></View></Modal>);
}
const s = StyleSheet.create({ ov: { flex: 1, backgroundColor: '#0008', justifyContent: 'flex-end' }, sheet: { backgroundColor: '#fff', padding: 20, borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '92%' } });
