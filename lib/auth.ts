// Verifikasi sidik jari / wajah / PIN sebelum absen (mencegah titip absen). Jika tidak tersedia, dilewati.
export async function unlock() {
  try {
    const LA = require('expo-local-authentication');
    const has = await LA.hasHardwareAsync(), en = await LA.isEnrolledAsync(); if (!has || !en) return true;
    const r = await LA.authenticateAsync({ promptMessage: 'Verifikasi sebelum absen', cancelLabel: 'Batal' }); return !!r.success;
  } catch { return true; }
}
