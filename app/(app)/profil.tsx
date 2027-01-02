import { useEffect, useState } from 'react';
import { View, Text, ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { supabase } from '../../lib/supabase';
import { EmpIsland } from '../../lib/Nav';
import { Avatar, avatarUrl } from '../../lib/media';
import { Btn, Card, C, H, Hero, toast } from '../../lib/ui';
import ProfileSettings from '../../lib/ProfileSettings';
export default function Profil() {
  const router = useRouter(); const [me, setMe] = useState<any>(null); const [busy, setBusy] = useState(false);
  const load = async () => { const { data: { user } } = await supabase.auth.getUser(); const { data } = await supabase.from('profiles').select('*').eq('id', user!.id).single(); setMe(data); };
  useEffect(() => { load(); }, []);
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
        <Card><H t="Foto profil" /><Text style={{ color: C.mut }}>Foto otomatis dikecilkan agar hemat kuota.</Text>
          <Btn disabled={busy} t={busy ? 'Mengunggah…' : '📷 Ambil foto dengan kamera'} onPress={() => change(true)} /><Btn disabled={busy} soft t="🖼️ Pilih dari galeri" onPress={() => change(false)} /></Card>
        <ProfileSettings role={me?.role ?? 'employee'} /><Card><H t="Akun" /><Btn red t="Keluar dari aplikasi" onPress={() => supabase.auth.signOut()} /></Card>
      </View></ScrollView><EmpIsland active="profil" /></>);
}
