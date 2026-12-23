# IDSU Absensi — Web + Android

## Upload ke GitHub
Upload isi folder proyek ini ke repository (jangan upload folder pembungkus `idsu-absensi-web-github`).

## Siapkan dependency
Jalankan sekali setelah clone/download:
```powershell
npm install
npx expo install --check
```
`package-lock.json` akan dibuat ulang sesuai dependency web yang ditambahkan.

## Konfigurasi environment
Salin `.env.example` menjadi `.env` untuk pengujian lokal, lalu isi:
- EXPO_PUBLIC_SUPABASE_URL
- EXPO_PUBLIC_SUPABASE_ANON_KEY
- EXPO_PUBLIC_APP_KEY

Jangan commit `.env`. Gunakan Supabase anon/publishable key dan aktifkan RLS pada semua tabel. Jangan pernah menaruh service_role key di aplikasi.

## Jalankan web lokal
```powershell
npm run web
```

## Build web
```powershell
npm run build:web
```
Hasil static export berada di `dist/`.

## Deploy Vercel
Import repository GitHub di Vercel. Build command: `npm run build:web`; Output Directory: `dist`.
Tambahkan ketiga environment variable EXPO_PUBLIC_* di Project Settings > Environment Variables, lalu redeploy.

## Catatan kompatibilitas
Fitur kamera dan lokasi web memerlukan HTTPS dan izin browser. Biometrik serta notifikasi lokal Android tidak tersedia dengan perilaku identik di browser. Uji alur absensi di browser sebelum dipakai operasional.
