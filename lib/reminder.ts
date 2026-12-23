import { Platform } from 'react-native';
const AT: Record<string, [number, number]> = { BIRUNI: [8, 55], BASC: [7, 55], IDSUCON: [7, 55] }; // 15 menit sebelum jam masuk
// modul notifikasi dimuat saat dibutuhkan (dengan penjagaan) supaya kegagalan modul tidak menutup aplikasi
const N = (): any => { try { return require('expo-notifications'); } catch { return null; } };
export async function scheduleReminder(unit: string) {
  if (Platform.OS === 'web') return;
  try {
    const n = N(); if (!n) return;
    n.setNotificationHandler({ handleNotification: async () => ({ shouldShowAlert: true, shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }) });
    await n.cancelAllScheduledNotificationsAsync(); const t = AT[unit]; if (!t) return;
    const p = await n.requestPermissionsAsync(); if (!p.granted) return;
    await n.setNotificationChannelAsync('absen', { name: 'Pengingat absen', importance: n.AndroidImportance.HIGH });
    for (const weekday of [2, 3, 4, 5, 6, 7]) // Senin-Sabtu (1 = Minggu)
      await n.scheduleNotificationAsync({ content: { title: 'Waktunya absen', body: `Jangan lupa absen masuk unit ${unit}.` }, trigger: { type: 'weekly', weekday, hour: t[0], minute: t[1], channelId: 'absen' } });
  } catch {}
}
