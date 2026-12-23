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

    const b = await req.json();
    const username = String(b.username ?? '').trim().toLowerCase();
    const full_name = String(b.full_name ?? '').trim();
    const unit = String(b.unit ?? '').trim().toUpperCase();
    const role = String(b.role ?? (b.is_head ? 'unit_head' : 'employee'));
    if (!/^[a-z0-9._-]{3,32}$/.test(username) || !full_name) {
      return J({ error: 'Username (3–32 karakter) dan nama lengkap wajib diisi' }, 400);
    }
    if (!['employee', 'unit_head', 'admin', 'manager'].includes(role)) {
      return J({ error: 'Role tidak valid' }, 400);
    }
    if (actor.role === 'admin' && ['admin', 'manager'].includes(role)) {
      return J({ error: 'Hanya manager yang dapat membuat akun admin atau manager' }, 403);
    }
    const { data: unitRow } = await sb.from('units')
      .select('code').eq('code', unit).eq('active', true).maybeSingle();
    if (!unitRow) return J({ error: 'Unit tidak ditemukan atau tidak aktif' }, 400);

    const key = Deno.env.get('APP_KEY');
    if (!key) return J({ error: 'Rahasia APP_KEY belum diisi di Edge Functions > Secrets' }, 500);

    const { data, error } = await sb.auth.admin.createUser({
      email: `${username}@idsu.local`, password: key, email_confirm: true
    });
    if (error || !data.user) return J({ error: error?.message ?? 'Gagal membuat akun' }, 400);

    const { error: profileError } = await sb.from('profiles').insert({
      id: data.user.id, username, full_name, unit, role,
      is_head: role === 'unit_head', is_admin: ['admin', 'manager'].includes(role)
    });
    if (profileError) {
      await sb.auth.admin.deleteUser(data.user.id);
      return J({ error: profileError.message }, 400);
    }

    const { error: accessError } = await sb.from('user_unit_access').insert({
      user_id: data.user.id, unit_code: unit, is_primary: true, assigned_by: user.id
    });
    if (accessError) {
      await sb.from('profiles').delete().eq('id', data.user.id);
      await sb.auth.admin.deleteUser(data.user.id);
      return J({ error: accessError.message }, 400);
    }
    return J({ ok: true, user_id: data.user.id, role, unit });
  } catch (e) {
    return J({ error: String(e) }, 500);
  }
});
