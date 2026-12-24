// Role database tetap lowercase; UI memakai label uppercase secara konsisten.
export const toUiRole = (role?: string | null) => ({
  employee: 'KARYAWAN',
  unit_head: 'KEPALA_UNIT',
  admin: 'ADMIN',
  manager: 'MANAGER',
} as Record<string, string>)[String(role ?? 'employee').toLowerCase()] ?? 'KARYAWAN';

export const toDbRole = (role?: string | null) => ({
  KARYAWAN: 'employee',
  KEPALA_UNIT: 'unit_head',
  ADMIN: 'admin',
  MANAGER: 'manager',
} as Record<string, string>)[String(role ?? '').toUpperCase()] ?? null;

export const session: { role: string; unit: string | null } = { role: 'KARYAWAN', unit: null };
export const ROLE_LABEL: Record<string, string> = {
  KARYAWAN: 'Karyawan', KEPALA_UNIT: 'Kepala unit', ADMIN: 'Admin', MANAGER: 'Manager',
  employee: 'Karyawan', unit_head: 'Kepala unit', admin: 'Admin', manager: 'Manager',
};
export const stageText = (s: string) => (({
  MENUNGGU: 'Menunggu admin',
  DITERUSKAN: 'Diteruskan ke manager',
  DISETUJUI: 'Disetujui',
  DITOLAK: 'Ditolak',
  PENDING_HEAD: 'Menunggu rekomendasi kepala unit',
  PENDING_ADMIN: 'Menunggu verifikasi admin',
  PENDING_MANAGER: 'Menunggu keputusan manager',
  APPROVED: 'Disetujui',
  REJECTED: 'Ditolak',
}) as any)[s] ?? s;
export const stageColor = (s: string) => (['DISETUJUI','APPROVED'].includes(s) ? '#17724F' : ['DITOLAK','REJECTED'].includes(s) ? '#C62828' : '#8A5300');
