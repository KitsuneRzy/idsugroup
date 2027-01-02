import { useState } from 'react';
import { View, Text, TextInput, StyleSheet, Image } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { supabase, APP_KEY } from '../lib/supabase';
import { Btn, G } from '../lib/ui';
export default function Login() {
  const [u, setU] = useState(''); const [pw, setPw] = useState(''); const [askPw, setAskPw] = useState(false); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  async function go() {
    const name = u.trim().toLowerCase(); if (!name) return; setBusy(true); setErr(''); const email = `${name}@idsu.local`;
    try {
      if (!askPw) { // karyawan dan kepala unit masuk tanpa password; jika gagal, kemungkinan akun admin/manager yang memakai password
        const { error } = await supabase.auth.signInWithPassword({ email, password: APP_KEY });
        if (!error) return; setAskPw(true); setErr('Akun ini memakai password. Masukkan password Anda. (Jika bukan, periksa username.)'); return;
      }
      const { error } = await supabase.auth.signInWithPassword({ email, password: pw }); if (error) setErr('Username atau password salah.');
    } finally { setBusy(false); }
  }
  return (
    <View style={{ flex: 1, backgroundColor: '#F1F4FB' }}>
      <LinearGradient colors={[...G]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.hero}>
        <Image source={require('../assets/logo.webp')} style={{ width: 96, height: 96, marginBottom: 6 }} />
        <Text style={s.h}>Absensi{'\n'}IdsuGroup</Text><Text style={{ color: '#fffc' }}>BIRUNI · BASF · BASC · IDSUCON</Text>
      </LinearGradient>
      <View style={s.card}>
        <TextInput style={s.i} placeholder="Username" autoCapitalize="none" value={u} onChangeText={t => { setU(t); setAskPw(false); setErr(''); }} returnKeyType="go" onSubmitEditing={go} blurOnSubmit={false} />
        {askPw && <TextInput style={s.i} placeholder="Password" secureTextEntry value={pw} onChangeText={setPw} autoFocus returnKeyType="go" onSubmitEditing={go} />}
        {!!err && <Text style={{ color: '#C62828' }}>{err}</Text>}
        <Btn disabled={busy} t={busy ? 'Memeriksa…' : 'Masuk'} onPress={go} />
      </View>
    </View>
  );
}
const s = StyleSheet.create({ hero: { padding: 28, paddingTop: 90, paddingBottom: 96, borderBottomLeftRadius: 40, borderBottomRightRadius: 40, gap: 8 },
  h: { color: '#fff', fontSize: 36, fontWeight: '800', lineHeight: 40 },
  card: { marginHorizontal: 18, marginTop: -58, backgroundColor: '#fff', borderRadius: 24, padding: 20, gap: 12, elevation: 6 },
  i: { backgroundColor: '#F1F4FB', borderRadius: 14, padding: 14, fontSize: 17, borderWidth: 1, borderColor: '#D8DEE5' } });
