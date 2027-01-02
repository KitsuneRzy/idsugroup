import { supabase } from './supabase';
import { TZ_OFFSET } from './ui';
const DN = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const LB: Record<string, string> = { hadir: 'Hadir', ok: 'Tepat waktu', a1: 'Allow. 1', a2: 'Allow. 2', late: 'Terlambat', izin: 'Izin', sakit: 'Sakit', cuti: 'Cuti', alfa: 'Alfa', early: 'Pulang awal', lem: 'Lembur (jam)', fine: 'Denda (Rp)' };
const LATE5 = ['hadir', 'ok', 'a1', 'a2', 'late', 'izin', 'sakit', 'alfa', 'early'];
const COLS: Record<string, string[]> = { BIRUNI: [...LATE5, 'cuti', 'fine'], BASC: LATE5, BASF: ['hadir', 'izin', 'sakit', 'cuti'], IDSUCON: ['hadir', 'ok', 'late', 'izin', 'sakit', 'alfa', 'early', 'lem'] };
const NAME: Record<string, string> = { HADIR: 'Hadir', IZIN: 'Izin', SAKIT: 'Sakit', CUTI: 'Cuti', ALFA: 'Alfa', PULANG_AWAL: 'Pulang lebih awal', MENUNGGU: 'Menunggu persetujuan' };
const hm = (iso?: string) => iso ? new Date(new Date(iso).getTime() + TZ_OFFSET * 3600e3).toISOString().slice(11, 16).replace(':', '.') : '-';
const rp = (n: number) => 'Rp ' + n.toLocaleString('id-ID');
export async function buildAll(units: string[], a: string, b: string) {
  let lastCsv = ''; const lastData: any[] = [];
  const td = new Date(Date.now() + TZ_OFFSET * 3600e3).toISOString().slice(0, 10), end = b > td ? td : b;
  const q = (t: string) => supabase.from(t).select('*').range(0, 9999);
  const [pf, at, ds, ad, hl, lv] = await Promise.all([
    supabase.from('profiles').select('*').in('unit', units).eq('active', true).in('role', ['employee', 'unit_head', 'admin']).order('full_name'),
    q('attendance').gte('work_date', a).lte('work_date', end), q('day_status').gte('work_date', a).lte('work_date', end), q('advances'), q('holidays'), q('leave_requests').gte('day', a).lte('day', end)]);
  const hol = new Set((hl.data ?? []).map((h: any) => h.day)), dates: string[] = [];
  for (let d = new Date(a + 'T00:00:00Z'); d.toISOString().slice(0, 10) <= end; d = new Date(d.getTime() + 864e5)) dates.push(d.toISOString().slice(0, 10));
  let h = `<html><head><meta charset="utf-8"><style>body{font-family:sans-serif;font-size:11px;color:#000}table{border-collapse:collapse;width:100%;margin:6px 0}
th,td{border:1px solid #888;padding:3px 5px}th{background:#eee}.n{text-align:right}.red{color:#b00;font-weight:700}.am{color:#850}.pb{page-break-before:always}</style></head><body>
<h2 style="margin:0">Laporan Absensi IdsuGroup</h2><div>Unit: ${units.length > 1 ? 'Semua unit' : units[0]} · Periode: ${a} s/d ${b} · Dicetak: ${td}</div>
<div>Merah: terlambat. Kuning: memakai allowance. Hari Minggu dan hari libur tidak dihitung.</div>`;
  units.forEach((unit, ui) => {
    const cols = COLS[unit], users = (pf.data ?? []).filter((p: any) => p.unit === unit && !(unit === 'IDSUCON' && p.is_head && p.exempt));
    const rec: any = {}, rows: string[] = [], drows: any[][] = [];
    users.forEach((u: any) => { rec[u.id] = { hadir: 0, ok: 0, a1: 0, a2: 0, late: 0, izin: 0, sakit: 0, cuti: 0, alfa: 0, early: 0, lem: 0, fine: 0 }; });
    dates.forEach(d => {
      const dw = new Date(d + 'T00:00:00Z').getUTCDay();
      users.forEach((u: any) => {
        const s = (ds.data ?? []).find((x: any) => x.user_id === u.id && x.work_date === d), on = (k: string) => (at.data ?? []).find((x: any) => x.user_id === u.id && x.work_date === d && x.kind === k);
        if (dw === 0 || (hol.has(d) && !s)) return;
        const ci = on('CHECK_IN'), mid = on('MIDDAY'), co = on('CHECK_OUT'), R = rec[u.id];
        const pend = (lv.data ?? []).some((x: any) => x.user_id === u.id && x.day === d && x.status === 'MENUNGGU' && (!ci || x.type !== 'PULANG_AWAL'));
        let st = s?.status ?? (pend ? 'MENUNGGU' : unit === 'BASF' ? 'BELUM' : ci ? 'HADIR' : 'ALFA');
        if (st === 'HADIR' || st === 'PULANG_AWAL') R.hadir++;
        else if (st === 'IZIN') R.izin++; else if (st === 'SAKIT') R.sakit++; else if (st === 'CUTI') R.cuti++; else if (st === 'ALFA') R.alfa++;
        if (st === 'PULANG_AWAL') R.early++;
        let ket = s?.note ?? '';
        if (ci) { const al = ci.allowance; if (al === 'NONE') R.ok++; else if (al === 'A1') { R.a1++; ket += ' Allowance 1'; } else if (al === 'A2') { R.a2++; ket += ' Allowance 2'; } else { R.late++; ket += ' Terlambat' + (Number(ci.fine) > 0 ? ' · denda Rp ' + Number(ci.fine).toLocaleString('id-ID') : ''); } }
        if (mid && mid.in_radius === false) ket += ` Luar radius: ${mid.reason ?? ''}`;
        if (co?.overtime_hours) R.lem += co.overtime_hours;
        R.fine += Number(ci?.fine ?? 0);
        const cls = ci?.allowance === 'LATE' ? 'red' : ci?.allowance === 'A1' || ci?.allowance === 'A2' ? 'am' : '';
        drows.push([`${DN[dw]} ${d.slice(8)}/${d.slice(5, 7)}`, u.full_name, ...(unit === 'BASF' ? [] : [hm(ci?.captured_at)]), ...(unit === 'BASC' ? [hm(mid?.captured_at)] : []), ...(unit === 'BASC' || unit === 'IDSUCON' ? [hm(co?.captured_at)] : []), ...(unit === 'IDSUCON' ? [co?.overtime_hours ?? 0] : []), NAME[st] ?? '-', ket.trim()]);
        rows.push(`<tr><td>${DN[dw]} ${d.slice(8)}/${d.slice(5, 7)}</td><td>${u.full_name}</td>${unit === 'BASF' ? '' : `<td class="${cls}">${hm(ci?.captured_at)}</td>`}${unit === 'BASC' ? `<td>${hm(mid?.captured_at)}</td>` : ''}${unit === 'BASC' || unit === 'IDSUCON' ? `<td>${hm(co?.captured_at)}</td>` : ''}${unit === 'IDSUCON' ? `<td>${co?.overtime_hours ?? 0} jam</td>` : ''}<td>${NAME[st] ?? '-'}</td><td>${ket.trim()}</td></tr>`);
      });
    });
    const pj = (id: string, k: string, ranged: boolean) => (ad.data ?? []).filter((x: any) => x.user_id === id && x.kind === k && (!ranged || (x.created_at.slice(0, 10) >= a && x.created_at.slice(0, 10) <= b))).reduce((s: number, x: any) => s + Number(x.amount), 0);
    const tot = (k: string) => users.reduce((s: number, u: any) => s + rec[u.id][k], 0);
    lastCsv += `Unit ${unit}\nNama,${cols.map(k => LB[k]).join(',')},Panjar masuk,Potongan,Saldo\n` + users.map((u: any) => [`"${u.full_name}"`, ...cols.map(k => rec[u.id][k]), pj(u.id, 'MASUK', true), pj(u.id, 'KELUAR', true), pj(u.id, 'MASUK', false) - pj(u.id, 'KELUAR', false)].join(',')).join('\n') + '\n\n';
    lastData.push({ unit, rekapHead: ['No', 'Nama', ...cols.map(k => LB[k]), 'Panjar masuk', 'Potongan', 'Saldo'], rekap: [...users.map((u: any, i: number) => [i + 1, u.full_name, ...cols.map(k => rec[u.id][k]), pj(u.id, 'MASUK', true), pj(u.id, 'KELUAR', true), pj(u.id, 'MASUK', false) - pj(u.id, 'KELUAR', false)]), ['', 'TOTAL', ...cols.map(k => tot(k)), '', '', '']], detailHead: ['Tanggal', 'Nama', ...(unit === 'BASF' ? [] : ['Masuk']), ...(unit === 'BASC' ? ['Siang'] : []), ...(unit === 'BASC' || unit === 'IDSUCON' ? ['Pulang'] : []), ...(unit === 'IDSUCON' ? ['Lembur (jam)'] : []), 'Status', 'Keterangan'], detail: drows });
    h += `<div class="${ui ? 'pb' : ''}"><h3>Unit ${unit}</h3><b>Rekapan per karyawan</b><table><tr><th>No</th><th>Nama</th>${cols.map(k => `<th>${LB[k]}</th>`).join('')}<th>Panjar masuk</th><th>Potongan</th><th>Saldo</th></tr>
${users.map((u: any, i: number) => `<tr><td>${i + 1}</td><td>${u.full_name}</td>${cols.map(k => `<td class="n">${rec[u.id][k]}</td>`).join('')}<td class="n">${rp(pj(u.id, 'MASUK', true))}</td><td class="n">${rp(pj(u.id, 'KELUAR', true))}</td><td class="n">${rp(pj(u.id, 'MASUK', false) - pj(u.id, 'KELUAR', false))}</td></tr>`).join('')}
<tr><th></th><th>Total</th>${cols.map(k => `<th class="n">${tot(k)}</th>`).join('')}<th></th><th></th><th></th></tr></table>
<b>Tabel absensi harian</b><table><tr><th>Tanggal</th><th>Nama</th>${unit === 'BASF' ? '' : '<th>Masuk</th>'}${unit === 'BASC' ? '<th>Siang</th>' : ''}${unit === 'BASC' || unit === 'IDSUCON' ? '<th>Pulang</th>' : ''}${unit === 'IDSUCON' ? '<th>Lembur</th>' : ''}<th>Status</th><th>Keterangan</th></tr>${rows.join('') || '<tr><td colspan="8">Tidak ada data.</td></tr>'}</table></div>`;
  });
  const html = h + `<div style="margin-top:40px;text-align:right">Admin<br><br><br><br>(__________________)</div></body></html>`;
  return { html, csv: lastCsv, data: lastData };
}
export async function buildReport(units: string[], a: string, b: string) { return (await buildAll(units, a, b)).html; }
