import { useRouter } from 'expo-router';
import { Island } from './ui';
const ITEMS = [{ k: 'absen', icon: '🏠', label: 'Beranda' }, { k: 'riwayat', icon: '📅', label: 'Riwayat' }, { k: 'panjar', icon: '💳', label: 'Panjar' }, { k: 'catatan', icon: '📋', label: 'Catatan' }, { k: 'profil', icon: '👤', label: 'Profil' }];
export function EmpIsland({ active }: { active: string }) {
  const router = useRouter();
  return <Island items={ITEMS} active={active} onPress={k => { if (k !== active) router.replace(`/(app)/${k}` as any); }} />;
}
