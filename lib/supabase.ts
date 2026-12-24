import 'react-native-url-polyfill/auto';
import { Platform } from 'react-native';
import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { toast, friendly } from './ui';

const web = Platform.OS === 'web';
const kv = {
  get: async (k: string) => (web ? localStorage.getItem(k) : SecureStore.getItemAsync(k)),
  set: async (k: string, v: string) => { if (web) localStorage.setItem(k, v); else await SecureStore.setItemAsync(k, v); },
  del: async (k: string) => { if (web) localStorage.removeItem(k); else await SecureStore.deleteItemAsync(k); },
};
const store = { getItem: kv.get, setItem: kv.set, removeItem: kv.del };

export let DEVICE_ID = '';
export async function initDevice() {
  let id = await kv.get('device_id');
  if (!id) { id = Math.random().toString(36).slice(2) + Date.now().toString(36) + Math.random().toString(36).slice(2); await kv.set('device_id', id); }
  DEVICE_ID = id;
}
const OK: [RegExp, string][] = [
  [/functions\/v1\/create-employee/, 'Karyawan berhasil ditambahkan'], [/functions\/v1\/delete-employee/, 'Karyawan berhasil dihapus'],
  [/rpc\/record_attendance/, 'Absen berhasil dicatat'], [/rpc\/record_group/, 'Absen kelompok berhasil dicatat'],
  [/rest\/v1\/periods/, 'Periode berhasil disimpan'], [/rest\/v1\/holidays/, 'Kalender berhasil disimpan'], [/rest\/v1\/advances/, 'Transaksi panjar tercatat'],
  [/rest\/v1\/announcements/, 'Pengumuman berhasil disimpan'], [/rest\/v1\/locations/, 'Lokasi berhasil disimpan'], [/rest\/v1\/day_status/, 'Status berhasil disimpan'],
  [/rpc\/request_correction/, 'Koreksi terkirim'], [/rpc\/decide_/, 'Keputusan tersimpan'], [/rpc\/head_recommend/, 'Rekomendasi terkirim'], [/rpc\/set_avatar/, 'Foto profil berhasil diperbarui'], [/rpc\/request_leave/, 'Pengajuan terkirim, menunggu persetujuan admin'], [/rest\/v1\/cuti_adjust/, 'Penyesuaian cuti tersimpan'], [/rest\/v1\/fine_ledger/, 'Catatan denda tersimpan'], [/rest\/v1\/warning_letters/, 'Surat peringatan diperbarui'], [/rest\/v1\/devices/, 'Perangkat diperbarui'], [/rest\/v1\/settings/, 'Pengaturan berhasil disimpan'], [/rest\/v1\/saved_reports/, 'Laporan berhasil disimpan'],
  [/rest\/v1\/profiles/, 'Data karyawan diperbarui'], [/rest\/v1\/attendance/, 'Data absensi diperbarui']];
const QUIET = /rpc\/(register_device|group_roster|run_period_scheduler|rejection_log)|push_tokens/;
// Setiap penyimpanan otomatis menampilkan pesan berhasil (hijau) atau gagal (merah) beserta alasannya
const withDevice = async (url: any, opts: any = {}) => {
  const h = new Headers(opts.headers); h.set('x-device-id', DEVICE_ID);
  const res = await fetch(url, { ...opts, headers: h });
  const method = String(opts.method ?? 'GET').toUpperCase(), u = String(url);
  if (method !== 'GET' && method !== 'HEAD' && !QUIET.test(u) && /\/(rest|functions)\/v1\//.test(u)) {
    if (res.ok) {
      const m = OK.find(([r]) => r.test(u));
      toast(/leave_requests/.test(u) ? (method === 'POST' ? 'Pengajuan terkirim, menunggu persetujuan admin' : 'Keputusan tersimpan') : method === 'DELETE' ? 'Berhasil dihapus' : m ? m[1] : 'Berhasil disimpan', 'ok');
    } else {
      let msg = 'Terjadi kesalahan'; try { const j = await res.clone().json(); msg = j.message ?? j.error ?? msg; } catch {}
      if (!String(msg).includes('ALASAN_WAJIB')) toast('Gagal: ' + friendly(String(msg)), 'err');
    }
  }
  return res;
};
const URL_ = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '', KEY_ = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '', APPK_ = process.env.EXPO_PUBLIC_APP_KEY ?? '';
// Jika pengaturan di eas.json belum diisi, aplikasi menampilkan pesan (bukan langsung tertutup)
export const CONFIG_ERROR = !/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(URL_) ? 'Alamat Supabase belum diisi atau salah di eas.json (EXPO_PUBLIC_SUPABASE_URL). Contoh benar: https://abcdxyz.supabase.co (tanpa garis miring di ujung).'
  : KEY_.length < 20 || KEY_.startsWith('GANTI') ? 'Anon key belum diisi di eas.json (EXPO_PUBLIC_SUPABASE_ANON_KEY).' : APPK_.length < 6 || APPK_.startsWith('GANTI') ? 'APP_KEY belum diisi di eas.json (EXPO_PUBLIC_APP_KEY).' : '';
export const supabase = createClient(CONFIG_ERROR ? 'https://invalid.supabase.co' : URL_, CONFIG_ERROR ? 'invalid-key-placeholder-000000' : KEY_, {
  global: { fetch: withDevice as any },
  auth: { storage: store, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
});
export const APP_KEY = APPK_;
