import { useEffect, useState } from 'react';
import { View, Text, ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import { supabase } from '../../lib/supabase';
import { EmpIsland } from '../../lib/Nav';
import { Card, C, Hero } from '../../lib/ui';
const TYPE: any = { IZIN: 'Izin', SAKIT: 'Sakit', PULANG_AWAL: 'Pulang lebih awal', CUTI: 'Cuti' };
export default function Catatan() {
  const router = useRouter(); const [l, setL] = useState<any[]>([]);
  useEffect(() => { supabase.rpc('rejection_log').then(({ data }) => setL(data ?? [])); }, []);
  return (
    <><ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ gap: 12, paddingBottom: 130 }}>
      <Hero name="Catatan penolakan" sub="Terbuka untuk semua karyawan" onOut={() => router.replace('/(app)/absen')} outLabel="Kembali" />
      <View style={{ paddingHorizontal: 16, gap: 12 }}>
        <Card><Text style={{ color: C.mut }}>Pengajuan izin, sakit, atau pulang lebih awal yang ditolak Super Admin dihitung sebagai alfa. Alasannya ditulis di sini agar semua karyawan tahu.</Text></Card>
        {!l.length && <Card><Text>Belum ada catatan penolakan.</Text></Card>}
        {l.map((x, i) => <Card key={i}><Text style={{ fontWeight: '800' }}>{x.full_name} · {x.unit}</Text><Text>{TYPE[x.type]} · tanggal {x.day}</Text>
          <Text style={{ color: C.red, fontWeight: '700' }}>Ditolak: {x.reason}</Text><Text style={{ color: C.mut }}>Dihitung alfa · diputuskan {String(x.decided_at).slice(0, 10)}</Text></Card>)}
      </View>
    </ScrollView><EmpIsland active="catatan" /></>);
}
