// Tingkat akun yang sedang masuk (diisi saat login)
export const session: { role: string; unit: string | null } = { role: 'KARYAWAN', unit: null };
export const ROLE_LABEL: Record<string, string> = { KARYAWAN: 'Karyawan', KEPALA_UNIT: 'Kepala unit', ADMIN: 'Admin', MANAGER: 'Manager' };
export const stageText = (s: string) => (({ MENUNGGU: 'Menunggu admin', DITERUSKAN: 'Diteruskan ke manager', DISETUJUI: 'Disetujui', DITOLAK: 'Ditolak' }) as any)[s] ?? s;
export const stageColor = (s: string) => (s === 'DISETUJUI' ? '#17724F' : s === 'DITOLAK' ? '#C62828' : '#8A5300');
