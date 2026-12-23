import { useCallback, useEffect, useState } from 'react';
import { View, Text, Pressable, ScrollView } from 'react-native';
import { supabase } from './supabase';
import { Ask, Card, C, today, wib } from './ui';
const ST: Record<string, [string, string, string]> = { HADIR: ['H', '#DDF2E8', '#17724F'], IZIN: ['I', '#FCEFD2', '#8A5300'], SAKIT: ['S', '#DDF0F7', '#0B5C7A'], CUTI: ['C', '#EAE3F8', '#5B3FA0'] };
export default function BasfView({ me }: { me: any }) {
  const [day, setDay] = useState(today()); const [rows, setRows] = useState<any[]>([]); const [marks, setMarks] = useState<Record<string, any>>({});
  const [hol, setHol] = useState<string | null>(null); const [ask, setAsk] = useState<{ id: string; st: string } | null>(null);
  const n = wib().getUTCDate(), ym = today().slice(0, 8), days = Array.from({ length: n }, (_, i) => ym + String(i + 1).padStart(2, '0'));
  const load = useCallback(async () => {
    const { data: p } = me.is_head ? await supabase.from('profiles').select('id,full_name').eq('unit', 'BASF').eq('active', true).order('full_name') : { data: [{ id: me.id, full_name: me.full_name }] };
    setRows(p ?? []);
    const { data: m } = await supabase.from('day_status').select('*').eq('work_date', day); setMarks(Object.fromEntries((m ?? []).map(x => [x.user_id, x])));
    const { data: h } = await supabase.from('holidays').select('reason').eq('day', day).maybeSingle();
    setHol(new Date(day + 'T00:00:00Z').getUTCDay() === 0 ? 'Hari Minggu' : h?.reason ?? null);
  }, [day]);
  useEffect(() => { load(); }, [load]);
  async function set(id: string, status: string, note?: string) {
    await supabase.from('day_status').upsert({ user_id: id, work_date: day, status, note: note ?? null, set_by: me.id }); load();
  }
  return (
    <View style={{ gap: 10 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}><View style={{ flexDirection: 'row', gap: 6 }}>
        {days.map(d => <Pressable key={d} onPress={() => setDay(d)} style={{ padding: 10, borderRadius: 10, backgroundColor: d === day ? C.pri : C.soft }}>
          <Text style={{ color: d === day ? '#fff' : C.pri, fontWeight: '700' }}>{+d.slice(8)}</Text></Pressable>)}</View></ScrollView>
      {hol ? <Text style={{ backgroundColor: '#DDF0F7', padding: 14, borderRadius: 12 }}>Libur: {hol}</Text> :
        <ScrollView style={{ maxHeight: 420 }}>{rows.map(r => <Card key={r.id}>
          <Text style={{ fontWeight: '700' }}>{r.full_name}</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>{Object.entries(ST).map(([k, [l, bg, fg]]) => {
            const on = marks[r.id]?.status === k;
            return <Pressable key={k} disabled={!me.is_head} onPress={() => k === 'IZIN' || k === 'SAKIT' ? setAsk({ id: r.id, st: k }) : set(r.id, k)}
              style={{ flex: 1, padding: 12, borderRadius: 10, alignItems: 'center', backgroundColor: on ? bg : '#F3F5F7', borderWidth: on ? 2 : 0, borderColor: fg }}>
              <Text style={{ fontWeight: '800', color: on ? fg : C.mut }}>{l}</Text></Pressable>; })}</View>
          {!!marks[r.id]?.note && <Text style={{ color: C.mut }}>Alasan: {marks[r.id].note}</Text>}</Card>)}</ScrollView>}
      <Text style={{ color: C.mut }}>H hadir · I izin · S sakit · C cuti{me.is_head ? '' : ' · hanya kepala unit yang mengisi'}</Text>
      {ask && <Ask title={ask.st === 'IZIN' ? 'Alasan izin' : 'Alasan sakit'} fields={[{ k: 'r', label: 'Alasan' }]} onClose={() => setAsk(null)}
        onOk={v => { if (!v.r.trim()) return; set(ask.id, ask.st, v.r.trim()); setAsk(null); }} />}
    </View>);
}
