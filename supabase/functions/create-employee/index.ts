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
    const { data: actor, error: actorError } = await sb.from('profiles')
      .select('role,active,device_revoked').eq('id', actorId).maybeSingle();
    if (actorError || !actor || actor.role !== 'admin' || actor.active !== true || actor.device_revoked === true) {
      return json({ error: 'Hanya admin aktif yang dapat membuat akun' }, 403);
    }

    const body = await req.json();
    const username = String(body.username ?? '').trim().toLowerCase();
    const fullName = String(body.full_name ?? '').trim();
    const rawRole = String(body.role ?? 'employee').trim().toLowerCase();
    const roleMap: Record<string, string> = {
      employee: 'employee', karyawan: 'employee',
      admin: 'admin', manager: 'manager',
    };
    const role = roleMap[rawRole];

    if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
      return json({ error: 'Username harus 3–32 karakter: huruf kecil, angka, titik, garis bawah, atau tanda hubung' }, 400);
    }
    if (!fullName) return json({ error: 'Nama lengkap wajib diisi' }, 400);
    const employmentStartDate = body.employment_start_date == null ? '' : String(body.employment_start_date).trim();
    if (role === 'employee' && !/^\d{4}-\d{2}-\d{2}$/.test(employmentStartDate)) return json({ error: 'Tanggal pertama masuk kerja wajib diisi dengan format YYYY-MM-DD' }, 400);
    if (role === 'employee') {
      const parsedHireDate = new Date(employmentStartDate + 'T00:00:00Z');
      if (Number.isNaN(parsedHireDate.getTime()) || parsedHireDate.toISOString().slice(0, 10) !== employmentStartDate) {
        return json({ error: 'Tanggal pertama masuk kerja tidak valid' }, 400);
      }
      const { data: tzSetting } = await sb.from('settings').select('value').eq('key', 'tz').maybeSingle();
      const companyToday = new Intl.DateTimeFormat('en-CA', {
        timeZone: tzSetting?.value || 'Asia/Jayapura', year: 'numeric', month: '2-digit', day: '2-digit',
      }).format(new Date());
      if (employmentStartDate > companyToday) return json({ error: 'Tanggal masuk kerja tidak boleh di masa depan' }, 400);
    }
    if (!role || role === 'unit_head') return json({ error: 'Tingkat akun tidak valid. Gunakan employee, admin, atau manager.' }, 400);

    let unitCodes: string[];
    if (role === 'manager') {
      unitCodes = ['MANAGER'];
    } else {
      const input = Array.isArray(body.unit_codes) ? body.unit_codes : [body.unit ?? (role === 'admin' ? 'BIRUNI' : '')];
      unitCodes = [...new Set(input.map((v: unknown) => String(v ?? '').trim().toUpperCase()).filter(Boolean))];
      if (!unitCodes.length || unitCodes.length !== input.filter((v: unknown) => String(v ?? '').trim()).length) {
        return json({ error: 'Pilih minimal satu unit dan pastikan tidak ada unit duplikat/kosong' }, 400);
      }
      if (unitCodes.includes('MANAGER')) return json({ error: 'Unit MANAGER hanya untuk akun manager' }, 400);
    }

    const { data: units, error: unitsError } = await sb.from('units')
      .select('code').in('code', unitCodes).eq('active', true);
    if (unitsError) return json({ error: unitsError.message }, 400);
    if ((units ?? []).length !== unitCodes.length) return json({ error: 'Ada unit yang tidak ditemukan atau tidak aktif' }, 400);

    let initialPassword = '';
    if (role === 'admin' || role === 'manager') {
      initialPassword = String(body.password ?? '');
      if (initialPassword.length < 6) return json({ error: 'Password akun admin/manager minimal 6 karakter' }, 400);
    } else {
      initialPassword = Deno.env.get('APP_KEY') ?? '';
      if (!initialPassword) return json({ error: 'APP_KEY belum diatur pada Edge Function Secrets' }, 500);
    }

    const email = `${username}@idsu.local`;
    const { data: created, error: createError } = await sb.auth.admin.createUser({
      email,
      password: initialPassword,
      email_confirm: true,
      user_metadata: { username, full_name: fullName },
    });
    if (createError || !created.user) return json({ error: createError?.message ?? 'Gagal membuat akun autentikasi' }, 400);

    const primaryUnit = unitCodes[0];
    const { error: profileError } = await sb.from('profiles').insert({
      id: created.user.id,
      username,
      full_name: fullName,
      unit: primaryUnit,
      role,
      active: true,
      exempt: false,
      device_revoked: false,
      employment_start_date: role === 'employee' ? employmentStartDate : null,
    });
    if (profileError) {
      await sb.auth.admin.deleteUser(created.user.id);
      return json({ error: profileError.message }, 400);
    }

    if (role === 'employee' || role === 'unit_head') {
      const accessRows = unitCodes.map((unit_code: string, index: number) => ({
        user_id: created.user!.id,
        unit_code,
        is_primary: index === 0,
        assigned_by: actorId,
      }));
      const { error: accessError } = await sb.from('user_unit_access').insert(accessRows);
      if (accessError) {
        await sb.auth.admin.deleteUser(created.user.id);
        return json({ error: accessError.message }, 400);
      }
    }

    return json({ ok: true, user_id: created.user.id, username, role, unit_codes: unitCodes });
  } catch (error) {
    return json({ error: String(error) }, 500);
  }
});