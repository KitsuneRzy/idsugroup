-- Izin keluar kantor: selfie kamera + koordinat GPS wajib
alter table public.leave_requests
  add column if not exists location_lat double precision,
  add column if not exists location_lng double precision,
  add column if not exists location_captured_at timestamptz;

alter table public.leave_requests
  drop constraint if exists leave_requests_location_lat_check,
  drop constraint if exists leave_requests_location_lng_check;

alter table public.leave_requests
  add constraint leave_requests_location_lat_check
    check (location_lat is null or location_lat between -90 and 90),
  add constraint leave_requests_location_lng_check
    check (location_lng is null or location_lng between -180 and 180);

create or replace function private.request_leave_with_location(
  p_from date,
  p_reason text,
  p_attachment text,
  p_lat double precision,
  p_lng double precision,
  p_location_captured_at timestamptz
) returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  u public.profiles%rowtype;
  inserted_count integer := 0;
begin
  select * into u
  from public.profiles
  where id = auth.uid() and active and not device_revoked;

  if not found then raise exception 'Akun tidak aktif'; end if;
  if u.role = 'manager' then raise exception 'Manager tidak memiliki alur pengajuan karyawan'; end if;
  if u.role <> 'admin' and not public.device_ok() then raise exception 'Perangkat belum disetujui'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'Tujuan dan alasan keluar kantor wajib diisi'; end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'Koordinat GPS wajib dan tidak valid';
  end if;
  if p_location_captured_at is null or abs(extract(epoch from (now() - p_location_captured_at))) > 900 then
    raise exception 'Waktu pengambilan GPS tidak valid';
  end if;
  if p_attachment is null or p_attachment not like u.id::text || '/%' then
    raise exception 'Selfie wajib diambil langsung sebelum mengirim pengajuan';
  end if;

  insert into public.leave_requests(
    user_id, day, type, reason, attachment_path,
    location_lat, location_lng, location_captured_at
  )
  values (
    u.id, p_from, 'IZIN_KELUAR_KANTOR', trim(p_reason), p_attachment,
    p_lat, p_lng, p_location_captured_at
  )
  on conflict do nothing;

  get diagnostics inserted_count = row_count;
  if inserted_count = 0 then
    raise exception 'Pengajuan izin keluar kantor untuk tanggal ini sudah pernah dikirim';
  end if;
  return inserted_count;
end;
$$;

create or replace function public.request_leave_with_location(
  p_from date,
  p_reason text,
  p_attachment text,
  p_lat double precision,
  p_lng double precision,
  p_location_captured_at timestamptz
) returns integer
language sql
security definer
set search_path = ''
as $$
  select private.request_leave_with_location($1, $2, $3, $4, $5, $6);
$$;

revoke all on function private.request_leave_with_location(date, text, text, double precision, double precision, timestamptz) from public;
grant execute on function private.request_leave_with_location(date, text, text, double precision, double precision, timestamptz) to authenticated;
revoke all on function public.request_leave_with_location(date, text, text, double precision, double precision, timestamptz) from public;
grant execute on function public.request_leave_with_location(date, text, text, double precision, double precision, timestamptz) to authenticated;
