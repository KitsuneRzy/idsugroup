import { useRef, useState } from 'react';
import { View, Text, Modal, Image, ScrollView, StyleSheet, Pressable, ActivityIndicator } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Location from 'expo-location';
import * as ImageManipulator from 'expo-image-manipulator';
import { supabase } from './supabase';
import { Btn, In, toast, today, C } from './ui';

type LeaveKind = 'izin' | 'sakit' | 'awal' | 'cuti' | 'keluar';
const TITLE: Record<LeaveKind, string> = { izin: 'Ajukan izin', sakit: 'Ajukan sakit', awal: 'Ajukan pulang lebih awal', cuti: 'Ajukan cuti', keluar: 'Izin keluar kantor' };
const TYPE: Record<LeaveKind, string> = { izin: 'IZIN', sakit: 'SAKIT', awal: 'PULANG_AWAL', cuti: 'CUTI', keluar: 'IZIN_KELUAR_KANTOR' };
const HINT: Partial<Record<LeaveKind, string>> = { izin: 'Contoh: foto bukti keperluan atau undangan.', sakit: 'Contoh: foto surat dokter atau resep.', awal: 'Contoh: foto bukti keperluan mendesak.' };

export default function LeaveForm({ kind, onClose, onDone }: { kind: LeaveKind; onClose: () => void; onDone: () => void }) {
  const [day, setDay] = useState(today()); const [to, setTo] = useState(''); const [reason, setReason] = useState('');
  const [img, setImg] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false); const [camPerm, requestCamPerm] = useCameraPermissions();
  const [gps, setGps] = useState<{ lat: number; lng: number; at: string } | null>(null);
  const [noticeAccepted, setNoticeAccepted] = useState(kind !== 'izin');
  const camera = useRef<CameraView>(null);
  const isExit = kind === 'keluar';

  async function openCamera() {
    const p = camPerm?.granted ? camPerm : await requestCamPerm();
    if (!p.granted) return toast('Izin kamera diperlukan untuk mengambil foto langsung.', 'err');
    setCameraOpen(true);
  }

  async function capture() {
    if (!camera.current || busy) return;
    setBusy(true);
    try {
      const shot = await camera.current.takePictureAsync({ quality: 0.75 });
      if (!shot?.uri) throw new Error('Kamera tidak menghasilkan foto.');
      let location: { lat: number; lng: number; at: string } | null = null;
      if (isExit) {
        const permission = await Location.requestForegroundPermissionsAsync();
        if (permission.status !== 'granted') throw new Error('GPS wajib diaktifkan untuk izin keluar kantor. Aktifkan izin lokasi lalu ambil selfie kembali.');
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
        if ((pos as any).mocked) throw new Error('Lokasi palsu terdeteksi. Matikan aplikasi lokasi palsu lalu coba kembali.');
        location = { lat: pos.coords.latitude, lng: pos.coords.longitude, at: new Date(pos.timestamp).toISOString() };
      }
      const small = await ImageManipulator.manipulateAsync(shot.uri, [{ resize: { width: 1280 } }], { compress: 0.65, format: ImageManipulator.SaveFormat.JPEG });
      setImg(small.uri); setGps(location); setCameraOpen(false);
    } catch (e: any) { toast(e?.message ?? 'Gagal mengambil foto.', 'err'); }
    finally { setBusy(false); }
  }

  async function submit() {
    if (!reason.trim()) return toast('Alasan wajib diisi', 'err');
    if (isExit && (!img || !gps)) return toast('Selfie dan GPS wajib untuk izin keluar kantor.', 'err');
    setBusy(true);
    try {
      let path: string | null = null;
      if (img && kind !== 'cuti') {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) throw new Error('Sesi login tidak ditemukan.');
        const m = await ImageManipulator.manipulateAsync(img, [{ resize: { width: 1280 } }], { compress: 0.6, format: ImageManipulator.SaveFormat.JPEG });
        path = `${user.id}/${Date.now()}.jpg`;
        const { error: uploadError } = await supabase.storage.from('attachments').upload(path, await (await fetch(m.uri)).arrayBuffer(), { contentType: 'image/jpeg', upsert: true });
        if (uploadError) throw uploadError;
      }
      let error: any = null;
      if (isExit) {
        const result = await supabase.rpc('request_leave_with_location', {
          p_from: today(), p_reason: reason.trim(), p_attachment: path,
          p_lat: gps!.lat, p_lng: gps!.lng, p_location_captured_at: gps!.at
        });
        error = result.error;
      } else {
        const result = await supabase.rpc('request_leave', { p_type: TYPE[kind], p_from: day, p_to: to.trim() || null, p_reason: reason.trim(), p_attachment: path });
        error = result.error;
      }
      if (error) throw error;
      onDone();
    } catch (e: any) { toast('Gagal mengirim: ' + (e?.message ?? 'Coba lagi.'), 'err'); }
    finally { setBusy(false); }
  }

  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <View style={s.ov}><View style={s.sheet}>
        {!noticeAccepted ? <ScrollView contentContainerStyle={{ gap: 12 }}>
          <Text style={{ fontSize: 19, fontWeight: '900', color: '#18213A' }}>⚠️ Pemberitahuan penting — izin tidak masuk kerja</Text>
          <Text style={{ color: '#374151', lineHeight: 21 }}>Sebelum mengajukan izin, karyawan wajib memahami ketentuan ketenagakerjaan mengenai alasan tidak masuk kerja yang tetap dibayar.</Text>
          <Text style={{ fontWeight: '800', color: '#18213A' }}>Ketentuan izin khusus keluarga:</Text>
          {[
            'Karyawan menikah: 3 hari.',
            'Menikahkan anak, mengkhitankan anak, atau membaptiskan anak: 2 hari.',
            'Istri melahirkan: 2 hari dan dapat diberikan paling lama 3 hari berikutnya atau sesuai kesepakatan. Istri keguguran: 2 hari.',
            'Suami/istri, orang tua/mertua, anak, atau menantu meninggal dunia: 2 hari.',
            'Anggota keluarga lain yang tinggal dalam 1 rumah meninggal dunia: 1 hari.'
          ].map((line, i) => <View key={i} style={{ flexDirection: 'row', gap: 8 }}>
            <Text style={{ fontWeight: '800', color: '#2B3FD6' }}>{i + 1}.</Text>
            <Text style={{ flex: 1, color: '#374151', lineHeight: 20 }}>{line}</Text>
          </View>)}
          <View style={{ backgroundColor: '#FFF7E6', borderRadius: 12, padding: 12, gap: 6 }}>
            <Text style={{ fontWeight: '800', color: '#92400E' }}>Penting: daftar ini bukan satu-satunya alasan ketidakhadiran yang dilindungi hukum.</Text>
            <Text style={{ color: '#78350F', lineHeight: 20, fontSize: 12 }}>Sakit, hak cuti/istirahat, kewajiban terhadap negara, ibadah wajib, dan alasan lain yang diatur peraturan ketenagakerjaan atau peraturan perusahaan harus diproses melalui jenis pengajuan yang sesuai. Pengajuan di luar kategori izin khusus keluarga akan ditinjau berdasarkan ketentuan yang berlaku; tidak otomatis dinyatakan alfa hanya karena tidak tercantum pada daftar ini.</Text>
          </View>
          <Text style={{ color: C.mut, fontSize: 11, lineHeight: 17 }}>Dasar rujukan: PP No. 36 Tahun 2021 Pasal 40–41 dan ketentuan ketenagakerjaan terbaru yang berlaku, termasuk pengaturan cuti pendampingan istri pada masa persalinan. Pelaksanaan teknis mengikuti perjanjian kerja, peraturan perusahaan, atau PKB.</Text>
          <Btn t="Saya mengerti dan setuju" onPress={() => setNoticeAccepted(true)} />
          <Btn soft t="Kembali / Batalkan" onPress={onClose} />
        </ScrollView> : <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 10 }}>
          <Text style={{ fontSize: 18, fontWeight: '800' }}>{TITLE[kind]}</Text>
          {isExit ? <>
            <Text style={{ color: C.mut }}>Izin keluar kantor hanya berlaku untuk hari ini. Ambil selfie langsung dari kamera; lokasi GPS akan direkam bersama pengajuan dan dapat dilihat admin serta manager.</Text>
            <In label="Alasan / tujuan keluar kantor (wajib)" value={reason} onChangeText={setReason} multiline />
            {img ? <Image source={{ uri: img }} style={{ width: '100%', height: 190, borderRadius: 16 }} resizeMode="cover" /> : <View style={s.empty}><Text style={{ color: C.mut }}>Selfie belum diambil</Text></View>}
            <Btn t={img ? '📷 Ambil ulang selfie' : '📷 Ambil selfie sekarang'} onPress={openCamera} />
            {gps && <View style={s.gps}><Text style={{ fontWeight: '800', color: '#17724F' }}>GPS berhasil direkam</Text><Text>Latitude: {gps.lat.toFixed(6)}</Text><Text>Longitude: {gps.lng.toFixed(6)}</Text><Text style={{ color: C.mut, fontSize: 12 }}>Waktu pengambilan lokasi: {gps.at}</Text></View>}
            {!gps && <Text style={{ color: '#B45309', fontSize: 12 }}>GPS wajib. Pengajuan tidak dapat dikirim tanpa lokasi.</Text>}
          </> : <>
            <In label="Tanggal mulai (YYYY-MM-DD)" value={day} onChangeText={setDay} />
            <In label="Sampai tanggal (kosongkan jika 1 hari)" value={to} onChangeText={setTo} />
            <In label="Alasan (wajib)" value={reason} onChangeText={setReason} multiline />
            {kind !== 'cuti' && <View style={{ gap: 8 }}>
              <Text style={{ fontWeight: '700' }}>Lampiran foto (opsional, hanya kamera)</Text>
              <Text style={{ color: C.mut }}>{HINT[kind]}</Text>
              {img && <Image source={{ uri: img }} style={{ width: '100%', height: 180, borderRadius: 16 }} resizeMode="cover" />}
              <Btn soft t={img ? '📷 Ambil ulang foto' : '📷 Ambil foto langsung'} onPress={openCamera} />
              {img && <Btn soft t="Hapus foto" onPress={() => setImg(null)} />}
            </View>}
          </>}
          <Btn disabled={busy} t={busy ? 'Mengirim…' : 'Kirim pengajuan'} onPress={submit} /><Btn soft t="Batal" onPress={onClose} />
        </ScrollView>}
      </View></View>
      <Modal visible={cameraOpen} animationType="slide" onRequestClose={() => setCameraOpen(false)}>
        <View style={{ flex: 1, backgroundColor: '#000' }}>
          <CameraView ref={camera} style={{ flex: 1 }} facing="front" />
          <Pressable onPress={() => setCameraOpen(false)} style={s.back}><Text style={{ color: '#fff', fontWeight: '700' }}>← Kembali</Text></Pressable>
          <Pressable disabled={busy} style={s.shutter} onPress={capture}>{busy ? <ActivityIndicator color="#fff" /> : <Text style={{ color: '#fff', fontWeight: '800', fontSize: 18 }}>Ambil selfie / foto</Text>}</Pressable>
        </View>
      </Modal>
    </Modal>
  );
}
const s = StyleSheet.create({
  ov: { flex: 1, backgroundColor: '#0008', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#fff', padding: 20, borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '92%' },
  empty: { height: 150, borderRadius: 16, backgroundColor: '#EEF1F7', alignItems: 'center', justifyContent: 'center' },
  gps: { padding: 12, borderRadius: 12, backgroundColor: '#E7F5EC', gap: 3 },
  back: { position: 'absolute', top: 48, left: 16, backgroundColor: '#0009', borderRadius: 14, paddingVertical: 10, paddingHorizontal: 16 },
  shutter: { backgroundColor: '#2B3FD6', padding: 22, alignItems: 'center', margin: 20, borderRadius: 16 }
});
