import { useEffect, useState } from 'react';
import { View, Text } from 'react-native';
import { supabase } from './supabase';
import { C } from './ui';
export default function Ann() {
  const [l, setL] = useState<any[]>([]);
  useEffect(() => { supabase.from('announcements').select('*').order('created_at', { ascending: false }).limit(3).then(({ data }) => setL(data ?? [])); }, []);
  return <>{l.map(a => <View key={a.id} style={{ backgroundColor: '#fff', borderRadius: 18, padding: 14, marginTop: 10, borderLeftWidth: 5, borderLeftColor: C.pri }}>
    <Text style={{ fontWeight: '800' }}>📢 {a.title}</Text>{!!a.body && <Text style={{ color: C.mut }}>{a.body}</Text>}</View>)}</>;
}
