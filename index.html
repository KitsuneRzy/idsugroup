import { useState } from 'react';
import { View, Text, TextInput, StyleSheet, Image } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { supabase, APP_KEY } from '../lib/supabase';
import { Btn, G } from '../lib/ui';
export default function Login() {
  const [u, setU] = useState(''); const [pw, setPw] = useState(''); const [askPw, setAskPw] = useState(false); const [err, setErr] = useState('');
  async function go() {
    const name = u.trim().toLowerCase(); if (!name) return;
    if (name === 'admin' && !askPw) { setAskPw(true); return; } // Super Admin wajib password
    const { error } = await supabase.auth.signInWithPassword({ email: `${name}@idsu.local`, password: name === 'admin' ? pw : APP_KEY });
    if (error) setErr('Username tidak ditemukan atau akses ditolak.');
  }
  return (
    <View style={{ flex: 1, backgroundColor: '#F1F4FB' }}>
      <LinearGradient colors={[...G]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.hero}>
        <Image source={require('../assets/logo.webp')} style={{ width: 96, height: 96, marginBottom: 6 }} />
        <Text style={s.h}>Absensi{'\n'}IdsuGroup</Text><Text style={{ color: '#fffc' }}>BIRUNI · BASF · BASC · IDSUCON</Text>
      </LinearGradient>
      <View style={s.card}>
        <TextInput style={s.i} placeholder="Username" autoCapitalize="none" value={u} onChangeText={setU} />
        {askPw && <TextInput style={s.i} placeholder="Password Super Admin" secureTextEntry value={pw} onChangeText={setPw} />}
        {!!err && <Text style={{ color: '#C62828' }}>{err}</Text>}
        <Btn t="Masuk" onPress={go} />
      </View>
    </View>
  );
}
const s = StyleSheet.create({ hero: { padding: 28, paddingTop: 90, paddingBottom: 96, borderBottomLeftRadius: 40, borderBottomRightRadius: 40, gap: 8 },
  logo: { width: 60, height: 60, borderRadius: 20, backgroundColor: '#fff3', alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  h: { color: '#fff', fontSize: 36, fontWeight: '800', lineHeight: 40 },
  card: { marginHorizontal: 18, marginTop: -58, backgroundColor: '#fff', borderRadius: 24, padding: 20, gap: 12, elevation: 6 },
  i: { backgroundColor: '#F1F4FB', borderRadius: 14, padding: 14, fontSize: 17, borderWidth: 1, borderColor: '#D8DEE5' } });
