// Tempel seluruh isi file ini di Supabase > Edge Functions > create-employee, lalu Deploy
import { createClient } from 'npm:@supabase/supabase-js@2';
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-device-id', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const J = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: { user } } = await sb.auth.getUser((req.headers.get('Authorization') ?? '').replace('Bearer ', ''));
    const { data: me } = await sb.from('profiles').select('role').eq('id', user?.id ?? '').maybeSingle();
    if (!me || !['ADMIN', 'MANAGER'].includes(me.role)) return J({ error: 'Hanya admin atau manager' }, 403);
    const b = await req.json(); const name = String(b.username ?? '').trim().toLowerCase(); const role = b.role ?? 'KARYAWAN';
    if (!name || !b.full_name) return J({ error: 'Username dan nama wajib diisi' }, 400);
    if (!['KARYAWAN', 'KEPALA_UNIT', 'ADMIN', 'MANAGER'].includes(role)) return J({ error: 'Tingkat akun tidak valid' }, 400);
    const staff = role === 'ADMIN' || role === 'MANAGER';
    if (staff && me.role !== 'MANAGER') return J({ error: 'Hanya manager yang dapat membuat akun admin atau manager' }, 403);
    let password = Deno.env.get('APP_KEY') ?? '';
    if (staff) { password = String(b.password ?? ''); if (password.length < 6) return J({ error: 'Password minimal 6 karakter' }, 400); }
    else if (!password) return J({ error: 'Rahasia APP_KEY belum diisi di Edge Functions > Secrets' }, 400);
    else if (!b.unit) return J({ error: 'Unit wajib dipilih' }, 400);
    const { data, error } = await sb.auth.admin.createUser({ email: `${name}@idsu.local`, password, email_confirm: true });
    if (error) return J({ error: error.message }, 400);
    const { error: e2 } = await sb.from('profiles').insert({ id: data.user.id, username: name, full_name: b.full_name, unit: staff ? null : b.unit, role });
    if (e2) { await sb.auth.admin.deleteUser(data.user.id); return J({ error: e2.message }, 400); }
    return J({ ok: true });
  } catch (e) { return J({ error: String(e) }, 500); }
});
