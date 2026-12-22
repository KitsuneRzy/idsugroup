import { useEffect, useState } from 'react';
import { View, Text, ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import { supabase } from '../../lib/supabase';
import { EmpIsland } from '../../lib/Nav';
import { Btn, Card, C, H, Hero, rp } from '../../lib/ui';
export default function Panjar() {
  const router = useRouter(); const [b, setB] = useState<any>(null); const [r, setR] = useState<any[]>([]); const [me, setMe] = useState<any>(null);
  useEffect(() => { (async () => {
    const { data: { user } } = await supabase.auth.getUser();
    const { data: p } = await supabase.from('profiles').select('full_name,unit').eq('id', user!.id).single(); setMe(p);
    const { data: x } = await supabase.from('advance_balance').select('*').eq('user_id', user!.id).maybeSingle(); setB(x);
    const { data: h } = await supabase.from('advances').select('*').eq('user_id', user!.id).order('created_at', { ascending: false }); setR(h ?? []);
  })(); }, []);
  return (
    <><ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ gap: 12, paddingBottom: 130 }}>
      <Hero name={me?.full_name ?? ' '} sub={`Saldo panjar · ${me?.unit ?? ''}`} onOut={() => router.replace('/(app)/absen')} outLabel="Kembali" />
      <View style={{ paddingHorizontal: 16, gap: 12 }}>
        <Card><Text style={{ color: C.mut }}>Sisa saldo</Text><Text style={{ fontSize: 34, fontWeight: '800' }}>{rp(Number(b?.saldo ?? 0))}</Text>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text>Total panjar masuk</Text><Text style={{ color: C.ok, fontWeight: '700' }}>{rp(Number(b?.total_masuk ?? 0))}</Text></View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text>Total potongan</Text><Text style={{ color: C.red, fontWeight: '700' }}>{rp(Number(b?.total_keluar ?? 0))}</Text></View></Card>
        <Card><H t="Riwayat" />{!r.length && <Text style={{ color: C.mut }}>Belum ada transaksi.</Text>}
          {r.map(x => <View key={x.id} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={{ flex: 1 }}>{x.created_at.slice(0, 10)} · {x.note ?? '-'}</Text>
            <Text style={{ fontWeight: '700', color: x.kind === 'MASUK' ? C.ok : C.red }}>{x.kind === 'MASUK' ? '+' : '−'} {rp(Number(x.amount))}</Text></View>)}
          <Text style={{ color: C.mut }}>Permintaan panjar dilakukan di luar aplikasi. Hanya Super Admin yang mencatat.</Text></Card>
      </View>
    </ScrollView><EmpIsland active="panjar" /></>);
}
