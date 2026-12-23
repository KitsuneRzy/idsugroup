// Tempel seluruh isi file ini di Supabase > Edge Functions > create-employee, lalu Deploy
import { createClient } from 'npm:@supabase/supabase-js@2';
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-device-id',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const J = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: { user } } = await sb.auth.getUser((req.headers.get('Authorization') ?? '').replace('Bearer ', ''));
    const { data: me } = await sb.from('profiles').select('is_admin').eq('id', user?.id ?? '').maybeSingle();
    if (!me?.is_admin) return J({ error: 'Hanya Super Admin' }, 403);
    const key = Deno.env.get('APP_KEY'); if (!key) return J({ error: 'Rahasia APP_KEY belum diisi di Edge Functions > Secrets' }, 400);
    const b = await req.json(); const name = String(b.username ?? '').trim().toLowerCase();
    if (!name || !b.full_name) return J({ error: 'Username dan nama wajib diisi' }, 400);
    const { data, error } = await sb.auth.admin.createUser({ email: `${name}@idsu.local`, password: key, email_confirm: true });
    if (error) return J({ error: error.message }, 400);
    const { error: e2 } = await sb.from('profiles').insert({ id: data.user.id, username: name, full_name: b.full_name, unit: b.unit, is_head: !!b.is_head });
    if (e2) { await sb.auth.admin.deleteUser(data.user.id); return J({ error: e2.message }, 400); }
    return J({ ok: true });
  } catch (e) { return J({ error: String(e) }, 500); }
});
