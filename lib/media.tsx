import { useEffect, useState } from 'react';
import { View, Text, Image, Modal, Pressable } from 'react-native';
import { supabase } from './supabase';
import { C } from './ui';
// Foto profil disimpan di bucket publik "avatars"
export const avatarUrl = (p?: string | null) => (p ? `${process.env.EXPO_PUBLIC_SUPABASE_URL}/storage/v1/object/public/avatars/${p}` : null);
export function Avatar({ path, name, size = 44 }: { path?: string | null; name?: string; size?: number }) {
  const u = avatarUrl(path), r = size * 0.34;
  return u ? <Image source={{ uri: u }} style={{ width: size, height: size, borderRadius: r, backgroundColor: C.soft }} />
    : <View style={{ width: size, height: size, borderRadius: r, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: C.pri, fontWeight: '800', fontSize: size * 0.42 }}>{String(name ?? '?')[0]}</Text></View>;
}
// Mengambil tautan sementara untuk banyak foto sekaligus (agar semua thumbnail langsung tampil)
export function useSignedUrls(bucket: string, paths: (string | null | undefined)[]) {
  const [m, setM] = useState<Record<string, string>>({}); const key = paths.join('|');
  useEffect(() => {
    const uniq = Array.from(new Set(paths.filter(Boolean) as string[])); if (!uniq.length) { setM({}); return; }
    supabase.storage.from(bucket).createSignedUrls(uniq, 900).then(({ data }) => setM(Object.fromEntries((data ?? []).filter((x: any) => x.signedUrl).map((x: any) => [x.path, x.signedUrl]))));
  }, [key]);
  return m;
}
export function Viewer({ uri, onClose }: { uri: string | null; onClose: () => void }) {
  return <Modal visible={!!uri} onRequestClose={onClose}><Pressable style={{ flex: 1, backgroundColor: '#000' }} onPress={onClose}>{uri && <Image source={{ uri }} style={{ flex: 1 }} resizeMode="contain" />}</Pressable></Modal>;
}
export function SignedImg({ bucket, path, size = 90 }: { bucket: string; path: string; size?: number }) {
  const u = useSignedUrls(bucket, [path])[path]; const [open, setOpen] = useState(false);
  return (<><Pressable onPress={() => u && setOpen(true)}>{u ? <Image source={{ uri: u }} style={{ width: size, height: size, borderRadius: 16, backgroundColor: C.soft }} />
    : <View style={{ width: size, height: size, borderRadius: 16, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}><Text>📎</Text></View>}</Pressable>
    <Viewer uri={open ? u : null} onClose={() => setOpen(false)} /></>);
}
