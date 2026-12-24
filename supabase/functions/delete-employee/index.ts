import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-device-id',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  try {
    const url = Deno.env.get('SUPABASE_URL');
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!url || !serviceKey) return json({ error: 'Konfigurasi server belum lengkap' }, 500);

    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    if (!token) return json({ error: 'Sesi login diperlukan' }, 401);

    const sb = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const { data: authData, error: authError } = await sb.auth.getUser(token);
    if (authError || !authData.user) return json({ error: 'Sesi login tidak valid' }, 401);

    const actorId = authData.user.id;
    const { data: actor } = await sb.from('profiles')
      .select('role,active,device_revoked').eq('id', actorId).maybeSingle();
    if (!actor || actor.role !== 'admin' || actor.active !== true || actor.device_revoked === true) {
      return json({ error: 'Hanya admin aktif yang dapat menghapus akun karyawan' }, 403);
    }

    const body = await req.json();
    const targetId = String(body.id ?? '').trim();
    if (!targetId) return json({ error: 'ID akun wajib diisi' }, 400);
    if (targetId === actorId) return json({ error: 'Tidak dapat menghapus akun sendiri' }, 400);

    const { data: target, error: targetError } = await sb.from('profiles')
      .select('role,username').eq('id', targetId).maybeSingle();
    if (targetError || !target) return json({ error: 'Akun tidak ditemukan' }, 404);
    if (!['employee', 'unit_head'].includes(target.role)) {
      return json({ error: 'Akun admin dan manager dilindungi dan tidak dapat dihapus melalui fungsi ini' }, 403);
    }

    const historyChecks: Array<[string, string]> = [
      ['attendance','user_id'],
      ['advances','user_id'],
      ['leave_requests','user_id'],
      ['fine_ledger','user_id'],
      ['warning_letters','user_id'],
      ['cuti_adjust','user_id'],
      ['day_status','user_id'],
      ['attendance_correction_requests','user_id'],
      ['attendance_correction_logs','actor_id'],
      ['leave_approval_logs','actor_id'],
      ['leave_recommendations','head_user_id'],
      ['user_unit_access','assigned_by'],
    ];
    for (const [table, column] of historyChecks) {
      const { count, error } = await sb.from(table).select('*', { count: 'exact', head: true }).eq(column, targetId);
      if (error) return json({ error: `Tidak dapat memeriksa riwayat ${table}: ${error.message}` }, 500);
      if ((count ?? 0) > 0) {
        return json({ error: 'Akun memiliki riwayat/relasi perusahaan. Nonaktifkan akun agar histori tetap utuh.', requires_deactivation: true }, 409);
      }
    }

    await sb.from('devices').delete().eq('user_id', targetId);
    await sb.from('push_tokens').delete().eq('user_id', targetId);
    await sb.from('user_unit_access').delete().eq('user_id', targetId);

    const { error: deleteError } = await sb.auth.admin.deleteUser(targetId);
    if (deleteError) return json({ error: deleteError.message }, 400);
    return json({ ok: true, deleted_username: target.username });
  } catch (error) {
    return json({ error: String(error) }, 500);
  }
});