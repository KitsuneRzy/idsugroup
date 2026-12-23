import { useEffect, useState } from 'react';
import { View, Text, ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { supabase } from '../../lib/supabase';
import { EmpIsland } from '../../lib/Nav';
import { Avatar, avatarUrl } from '../../lib/media';
import { Btn, Card, C, H, Hero, In, toast } from '../../lib/ui';
export default function Profil() {
  const router = useRouter(); const [me, setMe] = useState<any>(null); const [busy, setBusy] = useState(false); const [hasPassword, setHasPassword] = useState(false); const [pw, setPw] = useState({ next: '', confirm: '' }); const [pwBusy, setPwBusy] = useState(false);
  const load = async () => { const { data: { user } } = await supabase.auth.getUser(); if (!user) return; const { data } = await supabase.from('profiles').select('*').eq('id', user.id).single(); setMe(data); setHasPassword((user.identities ?? []).some((x: any) => x.provider === 'email') || (user.app_metadata?.providers ?? []).includes('email')); };
  useEffect(() => { load(); }, []);
  async function savePassword() { const next = pw.next; if (next.length < 6) return toast('Password minimal 6 karakter', 'err'); if (next !== pw.confirm) return toast('Konfirmasi password tidak sama', 'err'); setPwBusy(true); try { const { error } = await supabase.auth.updateUser({ password: next }); if (error) return toast('Gagal mengubah password: ' + error.message, 'err'); setPw({ next: '', confirm: '' }); toast('Password berhasil diperbarui', 'ok'); } finally { setPwBusy(false); } }
  async function change(cam: boolean) {
    const p = cam ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!p.granted) return toast('Izin kamera/galeri diperlukan', 'err');
    const r = cam ? await ImagePicker.launchCameraAsync({ allowsEditing: true, aspect: [1, 1], quality: 0.8 }) : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.8 });
    if (r.canceled) return; setBusy(true);
    try {
      const m = await ImageManipulator.manipulateAsync(r.assets[0].uri, [{ resize: { width: 400 } }], { compress: 0.7, format: ImageManipulator.SaveFormat.JPEG });
      const path = `${me.id}/avatar-${Date.now()}.jpg`;
      const { error: e1 } = await supabase.storage.from('avatars').upload(path, await (await fetch(m.uri)).arrayBuffer(), { contentType: 'image/jpeg', upsert: true });
      if (e1) return toast('Gagal mengunggah foto: ' + e1.message, 'err');
      const { error } = await supabase.rpc('set_avatar', { p_path: path });
      if (!error && me.avatar_path) await supabase.storage.from('avatars').remove([me.avatar_path]);
      await load();
    } finally { setBusy(false); }
  }
  return (
    <><ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ gap: 12, paddingBottom: 130 }}>
      <Hero name={me?.full_name ?? ' '} sub="Pengaturan profil" avatarUri={avatarUrl(me?.avatar_path)} onOut={() => router.replace('/(app)/absen')} outLabel="Kembali" />
      <View style={{ paddingHorizontal: 16, gap: 12 }}>
        <Card><View style={{ alignItems: 'center', gap: 10 }}><Avatar path={me?.avatar_path} name={me?.full_name} size={120} />
          <Text style={{ fontSize: 20, fontWeight: '800' }}>{me?.full_name}</Text><Text style={{ color: C.mut }}>@{me?.username} · Unit {me?.unit}</Text></View></Card>
        <Card><H t="Foto profil" /><Text style={{ color: C.mut }}>Upload foto profil.</Text>
          <Btn disabled={busy} t={busy ? 'Mengunggah…' : '📷 Ambil foto dengan kamera'} onPress={() => change(true)} /><Btn disabled={busy} soft t="🖼️ Pilih dari galeri" onPress={() => change(false)} /></Card>
        {hasPassword && <Card><H t="Ubah password" /><Text style={{ color: C.mut }}>Gunakan password minimal 6 karakter. Password baru berlaku saat login berikutnya.</Text><In label="Password baru" secureTextEntry value={pw.next} onChangeText={next => setPw({ ...pw, next })} /><In label="Ulangi password baru" secureTextEntry value={pw.confirm} onChangeText={confirm => setPw({ ...pw, confirm })} /><Btn disabled={pwBusy || !pw.next || !pw.confirm} t={pwBusy ? 'Menyimpan…' : 'Simpan password baru'} onPress={savePassword} /></Card>}\n        <Card><H t="Akun" /><Btn red t="Keluar dari aplikasi" onPress={() => supabase.auth.signOut()} /></Card>
      </View></ScrollView><EmpIsland active="profil" /></>);
}
