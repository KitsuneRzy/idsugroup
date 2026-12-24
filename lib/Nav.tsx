import { useRouter } from 'expo-router';
import { Island } from './ui';
import { session } from './session';
const BASE = [{ k: 'absen', icon: '🏠', label: 'Beranda' }, { k: 'riwayat', icon: '📅', label: 'Riwayat' }, { k: 'panjar', icon: '💳', label: 'Panjar' }, { k: 'profil', icon: '👤', label: 'Profil' }];
export function EmpIsland({ active }: { active: string }) {
  const router = useRouter();
  const items = session.role === 'KEPALA_UNIT'
    ? [BASE[0], { k: 'tim', icon: '👥', label: 'Tim' }, ...BASE.slice(1)]
    : session.role === 'ADMIN'
      ? [{ k: 'admin', icon: '🛠️', label: 'Panel admin' }, ...BASE]
      : BASE;
  return <Island items={items} active={active} onPress={k => {
    if (k === 'admin') router.replace('/(app)/admin');
    else if (k !== active) router.replace(`/(app)/${k}` as any);
  }} />;
}
