import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { supabase } from './supabase';
import { toast } from './ui';
// Ganti foto profil (dikecilkan 400 px). Mengembalikan true jika berhasil.
export async function changeAvatar(me: any, cam: boolean): Promise<boolean> {
  const p = cam ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!p.granted) { toast('Izin kamera/galeri diperlukan', 'err'); return false; }
  const r = cam ? await ImagePicker.launchCameraAsync({ allowsEditing: true, aspect: [1, 1], quality: 0.8 }) : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.8 });
  if (r.canceled) return false;
  const m = await ImageManipulator.manipulateAsync(r.assets[0].uri, [{ resize: { width: 400 } }], { compress: 0.7, format: ImageManipulator.SaveFormat.JPEG });
  const path = `${me.id}/avatar-${Date.now()}.jpg`;
  const { error: e1 } = await supabase.storage.from('avatars').upload(path, await (await fetch(m.uri)).arrayBuffer(), { contentType: 'image/jpeg', upsert: true });
  if (e1) { toast('Gagal mengunggah foto: ' + e1.message, 'err'); return false; }
  const { error } = await supabase.rpc('set_avatar', { p_path: path });
  if (!error && me.avatar_path) await supabase.storage.from('avatars').remove([me.avatar_path]);
  return !error;
}
