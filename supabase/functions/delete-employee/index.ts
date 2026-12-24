// Tempel seluruh isi file ini di Supabase > Edge Functions > delete-employee, lalu Deploy
// Hapus permanen hanya berhasil jika karyawan belum punya riwayat. Jika sudah, nonaktifkan saja.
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
    const { id } = await req.json();
    if (id === user!.id) return J({ error: 'Tidak bisa menghapus akun sendiri' }, 400);
    const { data: t } = await sb.from('profiles').select('role').eq('id', id).maybeSingle();
    if (t && ['ADMIN', 'MANAGER'].includes(t.role) && me.role !== 'MANAGER') return J({ error: 'Hanya manager yang dapat menghapus akun admin atau manager' }, 403);
    const { error } = await sb.auth.admin.deleteUser(id);
    return error ? J({ error: error.message }, 400) : J({ ok: true });
  } catch (e) { return J({ error: String(e) }, 500); }
});
