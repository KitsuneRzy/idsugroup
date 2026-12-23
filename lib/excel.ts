import { Platform } from 'react-native';
import * as XLSX from 'xlsx';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { buildAll } from './report';
const MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const widths = (head: any[], rows: any[][]) => head.map((h, i) => ({ wch: Math.min(40, Math.max(String(h).length, ...rows.map(r => String(r[i] ?? '').length)) + 2) }));
const filter = (head: any[], n: number) => XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(n, 1), c: head.length - 1 } });
// File .xlsx: per unit ada sheet "Rekap" dan "Harian" (tabel dengan filter), plus sheet "Info".
// Di HP: dibagikan lewat menu Android. Di browser: langsung diunduh.
export async function exportExcel(units: string[], a: string, b: string) {
  const { data } = await buildAll(units, a, b);
  if (!data.length || data.every((d: any) => !d.rekap.length)) throw new Error('Tidak ada karyawan aktif pada unit yang dipilih, jadi tidak ada yang bisa diekspor');
  const wb = XLSX.utils.book_new();
  data.forEach((d: any) => {
    const r = XLSX.utils.aoa_to_sheet([d.rekapHead, ...d.rekap]); r['!cols'] = widths(d.rekapHead, d.rekap); r['!autofilter'] = { ref: filter(d.rekapHead, d.rekap.length) };
    XLSX.utils.book_append_sheet(wb, r, `Rekap ${d.unit}`);
    const x = XLSX.utils.aoa_to_sheet([d.detailHead, ...(d.detail.length ? d.detail : [['Tidak ada data pada rentang ini']])]); x['!cols'] = widths(d.detailHead, d.detail); x['!autofilter'] = { ref: filter(d.detailHead, d.detail.length) };
    XLSX.utils.book_append_sheet(wb, x, `Harian ${d.unit}`);
  });
  const info = XLSX.utils.aoa_to_sheet([['Laporan Absensi IdsuGroup'], ['Unit', units.length > 1 ? 'Semua unit' : units[0]], ['Periode', `${a} s/d ${b}`], ['Dibuat', new Date().toISOString().slice(0, 10)]]);
  info['!cols'] = [{ wch: 28 }, { wch: 30 }]; XLSX.utils.book_append_sheet(wb, info, 'Info');
  const name = `Laporan-${units.length > 1 ? 'Semua' : units[0]}-${a}-${b}.xlsx`;
  if (Platform.OS === 'web') {
    const blob = new Blob([XLSX.write(wb, { type: 'array', bookType: 'xlsx' })], { type: MIME }), url = URL.createObjectURL(blob), el = document.createElement('a');
    el.href = url; el.download = name; document.body.appendChild(el); el.click(); el.remove(); setTimeout(() => URL.revokeObjectURL(url), 3000); return;
  }
  const uri = (FileSystem.cacheDirectory ?? '') + name;
  await FileSystem.writeAsStringAsync(uri, XLSX.write(wb, { type: 'base64', bookType: 'xlsx' }), { encoding: FileSystem.EncodingType.Base64 });
  const info2: any = await FileSystem.getInfoAsync(uri); if (!info2.exists || info2.size < 1000) throw new Error('File Excel gagal dibuat, coba lagi');
  await Sharing.shareAsync(uri, { mimeType: MIME, dialogTitle: 'Simpan laporan Excel', UTI: 'org.openxmlformats.spreadsheetml.sheet' });
}
