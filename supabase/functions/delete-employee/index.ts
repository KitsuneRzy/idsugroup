import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-device-id',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const J = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return J({ error: 'Method tidak diizinkan' }, 405);
  try {
    const sb = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    if (!token) return J({ error: 'Sesi tidak valid' }, 401);
    const { data: { user }, error: authError } = await sb.auth.getUser(token);
    if (authError || !user) return J({ error: 'Sesi tidak valid' }, 401);

    const { data: actor } = await sb.from('profiles')
      .select('role,active,device_revoked').eq('id', user.id).maybeSingle();
    if (!actor?.active || actor.device_revoked || !['admin', 'manager'].includes(actor.role)) {
      return J({ error: 'Hanya admin atau manager aktif' }, 403);
    }

    const body = await req.json();
    const id = String(body.id ?? '');
    if (!id || id === user.id) return J({ error: 'ID karyawan tidak valid' }, 400);
    const { data: target } = await sb.from('profiles')
      .select('id,role,full_name').eq('id', id).maybeSingle();
    if (!target) return J({ error: 'Karyawan tidak ditemukan' }, 404);
    if (['admin', 'manager'].includes(target.role)) {
      return J({ error: 'Akun admin atau manager tidak dapat dihapus melalui menu karyawan' }, 403);
    }
    if (actor.role === 'admin' && target.role !== 'employee' && target.role !== 'unit_head') {
      return J({ error: 'Akses ditolak' }, 403);
    }

    const tables = ['attendance', 'leave_requests', 'advances', 'fine_ledger', 'day_status', 'warning_letters'];
    let hasHistory = false;
    for (const table of tables) {
      const { count, error } = await sb.from(table).select('user_id', { head: true, count: 'exact' }).eq('user_id', id);
      if (error) return J({ error: `Gagal memeriksa riwayat ${table}: ${error.message}` }, 500);
      if ((count ?? 0) > 0) hasHistory = true;
    }

    if (hasHistory) {
      const { error: profileError } = await sb.from('profiles')
        .update({ active: false, device_revoked: true }).eq('id', id);
      if (profileError) return J({ error: profileError.message }, 500);
      await sb.from('devices').update({ status: 'REVOKED' }).eq('user_id', id);
      return J({ ok: true, deactivated: true, message: 'Karyawan memiliki riwayat. Akun dinonaktifkan, riwayat dipertahankan.' });
    }

    const { error: deleteError } = await sb.auth.admin.deleteUser(id);
    if (deleteError) return J({ error: deleteError.message }, 400);
    return J({ ok: true, deleted: true });
  } catch (e) {
    return J({ error: String(e) }, 500);
  }
});
