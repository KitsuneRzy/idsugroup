# Checklist aturan Absensi IdsuGroup (uji satu per satu)
Letak aturan: DB = supabase/*.sql, App = kode aplikasi.

## Umum
- [ ] Login karyawan hanya username; admin otomatis diminta password (App index.tsx)
- [ ] Hanya 1 Super Admin (DB v3 only_one_admin)
- [ ] Waktu absen = saat tombol jepret ditekan, bukan saat unggah (App absen.tsx captured_at; DB cek selisih maks 15 menit)
- [ ] Foto wajib di unit yang mewajibkan (DB trg_att_guard)
- [ ] Karyawan langsung masuk halaman absensi unitnya; tidak bisa melihat data unit lain (DB RLS)
- [ ] Akun nonaktif tidak bisa masuk; perangkat hilang dicabut; perangkat baru menunggu persetujuan (App _layout.tsx, DB devices)

## BIRUNI
- [ ] Hanya absen masuk 09.10, foto wajib, GPS tidak wajib, tanpa lembur
- [ ] Allowance 09.10 = 2 kali, 09.30 = 1 kali; 09.24 pakai A1, 09.35 pakai A2
- [ ] A1 habis, datang 09.20: terlambat (merah). Kuota penuh lagi di periode baru

## BASF
- [ ] Tanpa waktu/GPS; kepala unit mengisi H/I/S/C untuk semua termasuk dirinya
- [ ] Izin dan sakit wajib alasan (DB trg_ds_guard); hari libur/Minggu terkunci
- [ ] Saldo panjar dengan riwayat masuk/keluar (App panjar.tsx)

## BASC
- [ ] Senin-Jumat: masuk 08.10, siang 12.00-14.00 (1 kali, foto+GPS 50 m), pulang 16.00; urutan CHECK_IN, MIDDAY, CHECK_OUT
- [ ] Di luar radius wajib alasan (4 pilihan + Lainnya dengan teks)
- [ ] Sabtu: masuk lalu pulang 14.00, tanpa absen siang
- [ ] Tidak ada lembur otomatis; allowance 08.10 (2x) dan 08.30 (2x)

## IDSUCON
- [ ] Masuk 08.10, pulang 17.00, foto + GPS 50 m wajib
- [ ] Lembur jam penuh setelah 17.00 (17.59 = 0, 18.00 = 1)
- [ ] Absen satu foto untuk kelompok; yang sudah hadir abu-abu dan tidak bisa dipilih
- [ ] Pengecualian kepala unit diatur Super Admin (Karyawan > Bebas absensi harian)

## Status, libur, panjar, periode
- [ ] Status: hadir, sakit, alfa, izin, pulang lebih awal, sakit ketika bekerja (bukan otomatis alfa)
- [ ] Izin diajukan karyawan, ditinjau Super Admin, bisa ditolak akhir bulan
- [ ] Libur/acara punya alasan yang terlihat; acara wajib dicatat Super Admin
- [ ] Panjar hanya dicatat Super Admin; karyawan hanya melihat saldo dan sisa
- [ ] Periode per unit; tutup manual; scheduler tiap menit; hanya 1 OPEN per unit; tidak boleh bertumpang tindih
- [ ] Laporan periode (rekap + tabel) bisa disimpan, dicetak, dan disimpan PDF

## Fitur tambahan
- [ ] Zona waktu sesuai kantor (Super Admin > Pengaturan); jam 08.10 dan 12.00-14.00 mengikuti zona ini
- [ ] Verifikasi sidik jari/wajah/PIN sebelum membuka kamera absen
- [ ] Lokasi palsu (mock location) ditolak
- [ ] Pengingat absen harian 15 menit sebelum jam masuk (BIRUNI, BASC, IDSUCON)
- [ ] Riwayat & rekap saya: hadir, terlambat, izin, sakit, alfa, sisa allowance
- [ ] Super Admin: daftar belum absen hari ini, lihat foto absen, pengumuman, koreksi data, lembur manual BASC, ekspor CSV
- [ ] Periode buka/tutup otomatis sesuai tanggal DAN jam (v5.sql); tutup manual tetap bisa
- [ ] Pesan berhasil (hijau) / gagal (merah) muncul setiap menyimpan data
- [ ] Tombol Kembali dan tombol back HP bekerja di layar kamera
- [ ] Denda BIRUNI: atur di Pengaturan, tampil di absen, riwayat, laporan; bisa dibebaskan di Koreksi
- [ ] Izin, sakit, pulang awal harus diajukan dan disetujui; yang ditolak dihitung alfa dengan alasan, tampil di Catatan penolakan
- [ ] Notifikasi: pengajuan baru ke admin; keputusan ke karyawan
- [ ] Laporan bisa diekspor ke Excel (.xlsx) dengan sheet Rekap dan Harian
- [ ] BIRUNI denda: 09.11-09.15 Rp10.000, 09.16-09.30 Rp25.000, 09.31+ Rp50.000 (hanya saat allowance tidak menutup, kecuali diaktifkan)
- [ ] Admin: catat pembayaran denda yang masuk dan denda manual; sisa denda terlihat oleh karyawan
- [ ] BASC tanpa denda; allowance habis: peringatan keras sebelum absen; terlambat setelah semua allowance habis = Surat Peringatan (bisa dicetak)
- [ ] Tampilan: tombol 3D, navigasi pulau melayang, animasi halus
- [ ] Foto profil: Profil > ambil foto / pilih galeri; tampil di header dan daftar karyawan admin
- [ ] Pengajuan izin/sakit/pulang awal bisa melampirkan foto (tidak wajib); cuti tanpa lampiran; admin melihat thumbnail lampiran
- [ ] Admin Ringkasan: thumbnail foto absen langsung tampil, KPI beranimasi
- [ ] Ekspor Excel berisi sheet Rekap dan Harian (di HP lewat menu bagikan, di browser langsung unduh)
- [ ] 4 tingkat akun: karyawan, kepala unit, admin, manager (hak akses sesuai LANGKAH.txt)
- [ ] Izin/sakit/cuti/pulang awal: karyawan -> (rekomendasi kepala unit, opsional) -> admin meneruskan -> manager memutuskan; ditolak = alfa + alasan
- [ ] Koreksi absensi: karyawan/kepala unit -> admin -> manager; koreksi admin langsung ke manager; koreksi manager langsung berlaku
- [ ] Notifikasi di tiap tahap; manager melihat Riwayat aktivitas; admin/manager dapat ubah password di Profil
- [ ] Admin tidak bisa membuat/mengubah akun admin atau manager (hanya manager)
