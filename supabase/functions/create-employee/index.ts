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

    const authHeader = req.headers.get('Authorization') ?? '';
    const token = authHeader.replace(/^Bearer\s+/i, '');
    if (!token) return json({ error: 'Sesi login diperlukan' }, 401);

    const adminClient = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: authData, error: authError } = await adminClient.auth.getUser(token);
    if (authError || !authData.user) return json({ error: 'Sesi login tidak valid' }, 401);

    const actorId = authData.user.id;
    const { data: actor, error: actorError } = await adminClient
      .from('profiles').select('role, active, device_revoked').eq('id', actorId).maybeSingle();

    if (actorError || !actor || actor.role !== 'admin' || actor.active !== true || actor.device_revoked === true) {
      return json({ error: 'Hanya admin aktif yang dapat membuat akun karyawan' }, 403);
    }

    const body = await req.json();
    const username = String(body.username ?? '').trim().toLowerCase();
    const fullName = String(body.full_name ?? '').trim();
    const rawRole = String(body.role ?? 'employee').trim();
    const roleMap: Record<string, string> = {
      employee: 'employee', karyawan: 'employee',
      unit_head: 'unit_head', kepala_unit: 'unit_head',
    };
    const role = roleMap[rawRole.toLowerCase()];
    if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
      return json({ error: 'Username harus 3–32 karakter: huruf kecil, angka, titik, garis bawah, atau tanda hubung' }, 400);
    }
    if (!fullName) return json({ error: 'Nama lengkap wajib diisi' }, 400);
    if (!role) return json({ error: 'Admin hanya dapat membuat akun employee atau unit_head' }, 400);

    const unitInput = Array.isArray(body.unit_codes) ? body.unit_codes : [body.unit];
    const unitCodes = [...new Set(unitInput.map((v: unknown) => String(v ?? '').trim().toUpperCase()).filter(Boolean))];
    if (unitCodes.length === 0 || unitCodes.length !== unitInput.filter((v: unknown) => String(v ?? '').trim()).length) {
      return json({ error: 'Pilih minimal satu unit dan pastikan tidak ada unit duplikat/kosong' }, 400);
    }
    if (unitCodes.includes('MANAGER')) return json({ error: 'Unit MANAGER hanya untuk akun manager' }, 400);

    const { data: units, error: unitsError } = await adminClient
      .from('units').select('code').in('code', unitCodes).eq('active', true);
    if (unitsError) return json({ error: unitsError.message }, 400);
    if ((units ?? []).length !== unitCodes.length) return json({ error: 'Ada unit yang tidak ditemukan atau tidak aktif' }, 400);

    const initialPassword = Deno.env.get('APP_KEY') ?? '';
    if (!initialPassword) return json({ error: 'APP_KEY belum diatur pada Edge Function Secrets' }, 500);

    const email = `${username}@idsu.local`;
    const { data: created, error: createError } = await adminClient.auth.admin.createUser({
      email,
      password: initialPassword,
      email_confirm: true,
      user_metadata: { username, full_name: fullName },
    });
    if (createError || !created.user) return json({ error: createError?.message ?? 'Gagal membuat akun autentikasi' }, 400);

    const primaryUnit = unitCodes[0];
    const { error: profileError } = await adminClient.from('profiles').insert({
      id: created.user.id,
      username,
      full_name: fullName,
      unit: primaryUnit,
      role,
      active: true,
      exempt: false,
      device_revoked: false,
    });
    if (profileError) {
      await adminClient.auth.admin.deleteUser(created.user.id);
      return json({ error: profileError.message }, 400);
    }

    const accessRows = unitCodes.map((unit_code: string, index: number) => ({
      user_id: created.user!.id,
      unit_code,
      is_primary: index === 0,
      assigned_by: actorId,
    }));
    const { error: accessError } = await adminClient.from('user_unit_access').insert(accessRows);
    if (accessError) {
      await adminClient.auth.admin.deleteUser(created.user.id);
      return json({ error: accessError.message }, 400);
    }

    return json({ ok: true, user_id: created.user.id, username, role, unit_codes: unitCodes });
  } catch (error) {
    return json({ error: String(error) }, 500);
  }
});