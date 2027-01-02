import { useState } from 'react';
import { Text } from 'react-native';
import { createClient } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { Btn, Card, H, In, toast, C } from './ui';
// Ubah password (hanya untuk admin dan manager, yang memakai password sendiri)
export default function PasswordCard() {
  const [o, setO] = useState(''), [n, setN] = useState(''), [c, setC] = useState(''), [busy, setBusy] = useState(false);
  async function save() {
    if (n.length < 6) return toast('Password baru minimal 6 karakter', 'err'); if (n !== c) return toast('Konfirmasi password tidak sama', 'err'); setBusy(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      const tmp = createClient(process.env.EXPO_PUBLIC_SUPABASE_URL!, process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
      const { error: e1 } = await tmp.auth.signInWithPassword({ email: user!.email!, password: o }); if (e1) return toast('Password lama salah', 'err');
      const { error } = await supabase.auth.updateUser({ password: n, data: { password_enabled: true } }); if (error) return toast('Gagal mengubah password: ' + error.message, 'err');
      toast('Password berhasil diubah'); setO(''); setN(''); setC('');
    } finally { setBusy(false); }
  }
  return (<Card><H t="Ubah password" /><Text style={{ color: C.mut }}>Ganti password sementara dengan password pribadi Anda.</Text>
    <In label="Password lama" secureTextEntry value={o} onChangeText={setO} /><In label="Password baru (minimal 6 karakter)" secureTextEntry value={n} onChangeText={setN} /><In label="Ulangi password baru" secureTextEntry value={c} onChangeText={setC} />
    <Btn disabled={busy || !o || !n} t={busy ? 'Menyimpan…' : 'Simpan password'} onPress={save} /></Card>);
}
