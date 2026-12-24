import { useState } from 'react';
import { View, Text, Modal, Image, ScrollView, StyleSheet } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { supabase } from './supabase';
import { Btn, In, toast, today, C } from './ui';
const TITLE: any = { izin: 'Ajukan izin', sakit: 'Ajukan sakit', awal: 'Ajukan pulang lebih awal', cuti: 'Ajukan cuti' };
const TYPE: any = { izin: 'IZIN', sakit: 'SAKIT', awal: 'PULANG_AWAL', cuti: 'CUTI' };
const HINT: any = { izin: 'Contoh lampiran: surat undangan atau bukti keperluan.', sakit: 'Contoh lampiran: foto surat dokter atau resep.', awal: 'Contoh lampiran: bukti keperluan mendesak.' };
export default function LeaveForm({ kind, onClose, onDone }: { kind: 'izin' | 'sakit' | 'awal' | 'cuti'; onClose: () => void; onDone: () => void }) {
  const [day, setDay] = useState(today()); const [to, setTo] = useState(''); const [reason, setReason] = useState(''); const [img, setImg] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  async function pick(cam: boolean) {
    const p = cam ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!p.granted) return toast('Izin kamera/galeri diperlukan untuk melampirkan foto', 'err');
    const r = cam ? await ImagePicker.launchCameraAsync({ quality: 0.7 }) : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
    if (!r.canceled) setImg(r.assets[0].uri);
  }
  async function submit() {
    if (!reason.trim()) return toast('Alasan wajib diisi', 'err'); setBusy(true);
    try {
      let path: string | null = null;
      if (img && kind !== 'cuti') {
        const { data: { user } } = await supabase.auth.getUser();
        const m = await ImageManipulator.manipulateAsync(img, [{ resize: { width: 1280 } }], { compress: 0.6, format: ImageManipulator.SaveFormat.JPEG });
        path = `${user!.id}/${Date.now()}.jpg`;
        const { error: e1 } = await supabase.storage.from('attachments').upload(path, await (await fetch(m.uri)).arrayBuffer(), { contentType: 'image/jpeg', upsert: true });
        if (e1) { toast('Gagal mengunggah foto: ' + e1.message, 'err'); return; }
      }
      const { error } = await supabase.rpc('request_leave', { p_type: TYPE[kind], p_from: day, p_to: to.trim() || null, p_reason: reason.trim(), p_attachment: path });
      if (!error) onDone();
    } finally { setBusy(false); }
  }
  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <View style={s.ov}><View style={s.sheet}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 10 }}>
        <Text style={{ fontSize: 18, fontWeight: '800' }}>{TITLE[kind]}</Text>
        <In label="Tanggal mulai (YYYY-MM-DD)" value={day} onChangeText={setDay} /><In label="Sampai tanggal (kosongkan jika 1 hari)" value={to} onChangeText={setTo} />
        <In label="Alasan (wajib)" value={reason} onChangeText={setReason} multiline />
        {kind !== 'cuti' && <View style={{ gap: 8 }}>
          <Text style={{ fontWeight: '700' }}>Lampiran foto (tidak wajib)</Text>
          <Text style={{ color: C.mut }}>Melampirkan foto membantu pengajuan lebih mudah disetujui. {HINT[kind]}</Text>
          {img && <Image source={{ uri: img }} style={{ width: '100%', height: 180, borderRadius: 16 }} resizeMode="cover" />}
          <View style={{ flexDirection: 'row', gap: 8 }}><View style={{ flex: 1 }}><Btn soft t="📷 Kamera" onPress={() => pick(true)} /></View><View style={{ flex: 1 }}><Btn soft t="🖼️ Galeri" onPress={() => pick(false)} /></View></View>
          {img && <Btn soft t="Hapus foto" onPress={() => setImg(null)} />}</View>}
        <Btn disabled={busy} t={busy ? 'Mengirim…' : 'Kirim pengajuan'} onPress={submit} /><Btn soft t="Batal" onPress={onClose} />
      </ScrollView></View></View>
    </Modal>);
}
const s = StyleSheet.create({ ov: { flex: 1, backgroundColor: '#0008', justifyContent: 'flex-end' }, sheet: { backgroundColor: '#fff', padding: 20, borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '92%' } });
