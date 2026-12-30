import { useEffect, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { supabase } from './supabase';
import { Btn, Card, H, C, toast } from './ui';
import PasswordCard from './PasswordCard';

export default function ProfileSettings({ role }: { role: string }) {
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const isEmployee = role === 'employee' || role === 'KARYAWAN';

  useEffect(() => {
    let alive = true;
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data: profile } = await supabase.from('profiles').select('full_name,username').eq('id', user.id).single();
      if (!alive) return;
      setFullName(profile?.full_name ?? '');
      setUsername(profile?.username ?? '');
      setEnabled(user.user_metadata?.password_enabled === true);
    })();
    return () => { alive = false; };
  }, []);

  async function saveProfile() {
    if (!fullName.trim() || !username.trim()) return toast('Isi nama lengkap dan username', 'err');
    setBusy(true);
    try {
      const { error } = await supabase.rpc('update_own_profile', {
        p_full_name: fullName.trim(),
        p_username: username.trim().toLowerCase(),
      });
      if (error) return toast('Gagal menyimpan profil: ' + error.message, 'err');
      await supabase.auth.refreshSession();
      toast('Nama dan username berhasil diperbarui');
    } finally { setBusy(false); }
  }

  async function enablePassword() {
    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({
        password: '123456',
        data: { password_enabled: true },
      });
      if (error) return toast('Gagal mengaktifkan password: ' + error.message, 'err');
      setEnabled(true);
      toast('Password berhasil diaktifkan. Segera ganti password awal 123456.');
    } finally { setBusy(false); }
  }

  return <>
    <Card>
      <H t="Informasi profil" />
      <Text style={{ color: C.mut }}>Nama lengkap</Text>
      <TextInput value={fullName} onChangeText={setFullName} placeholder="Nama lengkap" autoCapitalize="words" style={field} />
      <Text style={{ color: C.mut }}>Username</Text>
      <TextInput value={username} onChangeText={setUsername} placeholder="username" autoCapitalize="none" autoCorrect={false} style={field} />
      <Text style={{ color: C.mut, fontSize: 12 }}>Username hanya boleh huruf kecil, angka, titik, garis bawah, atau tanda hubung (3–30 karakter).</Text>
      <Btn disabled={busy} t={busy ? 'Menyimpan…' : 'Simpan perubahan profil'} onPress={saveProfile} />
    </Card>
    {isEmployee ? {enabled ? <>
      <Card>
        <H t="Keamanan akun" />
        <Text style={{ color: C.mut }}>Password sudah aktif. Jika masih memakai password awal, segera ganti dengan password pribadi.</Text>
      </Card>
      <PasswordCard />
    </> : <Card>
      <H t="Keamanan akun" />
        <Text style={{ color: C.mut }}>Aktifkan password agar akun dapat masuk menggunakan password. Password awal: 123456.</Text>
        <Text style={{ color: '#A15C00', fontWeight: '700' }}>Catatan: setelah diaktifkan, segera ubah password awal 123456 melalui menu ini.</Text>
        <Btn disabled={busy} t={busy ? 'Mengaktifkan…' : 'Aktifkan password'} onPress={enablePassword} />
    </Card>} : <PasswordCard />}
  </>;
}

const field = { backgroundColor: '#F1F4FB', borderRadius: 12, padding: 13, fontSize: 16, borderWidth: 1, borderColor: '#D8DEE5', color: '#17212B' } as const;
