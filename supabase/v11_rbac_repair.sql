-- IDSU Absensi v11: RBAC hardening and account-role separation.
-- Run after the existing v10 schema. This migration has already been applied
-- to the connected production Supabase project on 2026-12-24.
begin;

alter table public.profiles drop constraint if exists profiles_unit_check;
alter table public.profiles add constraint profiles_unit_check
  check (unit = any (array['BIRUNI','BASF','BASC','IDSUCON','MANAGER']::text[]));
alter table public.profiles drop constraint if exists profiles_manager_unit_check;
alter table public.profiles add constraint profiles_manager_unit_check
  check ((role='manager' and unit='MANAGER') or (role<>'manager' and unit<>'MANAGER'));

create or replace function private.sync_profile_role_flags()
returns trigger language plpgsql set search_path=''
as $$
begin
  if new.role is null then new.role:='employee'; end if;
  new.is_admin := (new.role='admin');
  new.is_head := (new.role='unit_head');
  return new;
end;
$$;

update public.profiles
set is_admin=(role='admin'), is_head=(role='unit_head'),
    unit=case when role='manager' then 'MANAGER' else unit end;

create or replace function public.is_admin()
returns boolean language sql stable set search_path=''
as $$ select private.has_role('admin'); $$;

create or replace function public.is_manager()
returns boolean language sql stable set search_path=''
as $$ select private.has_role('manager'); $$;

-- Admin can manage employee/head accounts and promote an employee to admin/manager.
-- Existing admin and manager accounts are protected from modification here.
create or replace function private.admin_update_employee(
  p_user_id uuid,
  p_full_name text default null,
  p_active boolean default null,
  p_exempt boolean default null,
  p_device_revoked boolean default null,
  p_unit_codes text[] default null,
  p_role text default null
)
returns void language plpgsql security definer set search_path=''
as $$
declare
  v_actor_role text;
  v_target public.profiles%rowtype;
  v_primary text;
  v_codes text[];
  v_code text;
begin
  v_actor_role:=coalesce(private.current_user_role(),'');
  if v_actor_role<>'admin' then raise exception 'Hanya admin yang dapat mengelola akun'; end if;
  if p_user_id is null or p_user_id=auth.uid() then
    raise exception 'Perubahan akun sendiri tidak diizinkan melalui fungsi ini';
  end if;

  select * into v_target from public.profiles where id=p_user_id for update;
  if not found then raise exception 'Akun tidak ditemukan'; end if;
  if v_target.role in ('admin','manager') then
    raise exception 'Akun admin dan manager dilindungi dari perubahan melalui menu karyawan';
  end if;
  if p_role is not null and p_role not in ('employee','unit_head','admin','manager') then
    raise exception 'Role tidak valid';
  end if;

  v_primary:=v_target.unit;
  v_codes:=p_unit_codes;

  if p_role='manager' then
    if p_unit_codes is not null and p_unit_codes<>array['MANAGER']::text[] then
      raise exception 'Akun manager hanya menggunakan unit MANAGER';
    end if;
    delete from public.user_unit_access where user_id=p_user_id;
    v_primary:='MANAGER';
  else
    if p_role in ('employee','unit_head') and v_target.unit='MANAGER' and p_unit_codes is null then
      v_codes:=array['BIRUNI']::text[];
    end if;
    if p_role='admin' and v_target.unit='MANAGER' and p_unit_codes is null then
      v_primary:='BIRUNI';
    end if;

    if v_codes is not null then
      if cardinality(v_codes)=0 then raise exception 'Minimal satu unit harus ditetapkan'; end if;
      if exists (
        select 1 from unnest(v_codes) as x(code)
        where not exists (
          select 1 from public.units u
          where u.code=x.code and u.active is true and u.code<>'MANAGER'
        )
      ) then raise exception 'Terdapat unit tidak dikenal, tidak aktif, atau tidak dapat ditugaskan'; end if;
      if (select count(*) from unnest(v_codes))<>(select count(distinct x) from unnest(v_codes) as x) then
        raise exception 'Daftar unit tidak boleh duplikat';
      end if;
      v_primary:=case when v_target.unit=any(v_codes) then v_target.unit else v_codes[1] end;
      delete from public.user_unit_access where user_id=p_user_id;
      foreach v_code in array v_codes loop
        insert into public.user_unit_access(user_id,unit_code,is_primary,assigned_by)
        values(p_user_id,v_code,v_code=v_primary,auth.uid());
      end loop;
    end if;
  end if;

  update public.profiles
  set full_name=coalesce(nullif(trim(p_full_name),''),full_name),
      active=coalesce(p_active,active),
      exempt=case when coalesce(p_role,role)='manager' then false else coalesce(p_exempt,exempt) end,
      device_revoked=coalesce(p_device_revoked,device_revoked),
      unit=v_primary, role=coalesce(p_role,role)
  where id=p_user_id;

  if p_active is false or p_device_revoked is true then
    update public.devices set status='REVOKED' where user_id=p_user_id;
  elsif p_device_revoked is false then
    update public.devices set status='PENDING' where user_id=p_user_id and status='REVOKED';
  end if;
end;
$$;

update public.profiles set full_name='Admin'
where username='admin' and full_name='Super Admin';

-- Consolidated SELECT policies: admin and manager share read scope only.
drop policy if exists p_adv on public.advances;
drop policy if exists p_adv_w on public.advances;
create policy advances_select_scoped on public.advances for select to authenticated
using (((user_id=(select auth.uid())) and private.is_active_user()) or private.is_global_admin_or_manager());
create policy advances_admin_insert on public.advances for insert to authenticated with check (public.is_admin());
create policy advances_admin_update on public.advances for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy advances_admin_delete on public.advances for delete to authenticated using (public.is_admin());

drop policy if exists an_adm on public.announcements;
create policy announcements_admin_insert on public.announcements for insert to authenticated with check (public.is_admin());
create policy announcements_admin_update on public.announcements for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy announcements_admin_delete on public.announcements for delete to authenticated using (public.is_admin());

drop policy if exists p_att on public.attendance;
drop policy if exists p_att_w on public.attendance;
drop policy if exists attendance_head_select_assigned on public.attendance;
create policy attendance_select_scoped on public.attendance for select to authenticated
using (
  ((user_id=(select auth.uid())) and private.is_active_user())
  or private.is_global_admin_or_manager()
  or (private.has_role('unit_head') and exists (
    select 1 from public.user_unit_access a
    where a.user_id=attendance.user_id and private.can_access_unit(a.unit_code)
  ))
);
create policy attendance_admin_insert on public.attendance for insert to authenticated with check (public.is_admin());
create policy attendance_admin_update on public.attendance for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy attendance_admin_delete on public.attendance for delete to authenticated using (public.is_admin());

drop policy if exists ca_sel on public.cuti_adjust;
drop policy if exists ca_adm on public.cuti_adjust;
create policy cuti_adjust_select_scoped on public.cuti_adjust for select to authenticated
using (((user_id=(select auth.uid())) and private.is_active_user()) or private.is_global_admin_or_manager());
create policy cuti_adjust_admin_insert on public.cuti_adjust for insert to authenticated with check (public.is_admin());
create policy cuti_adjust_admin_update on public.cuti_adjust for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy cuti_adjust_admin_delete on public.cuti_adjust for delete to authenticated using (public.is_admin());

drop policy if exists p_ds on public.day_status;
drop policy if exists day_status_head_select_assigned on public.day_status;
create policy day_status_select_scoped on public.day_status for select to authenticated
using (
  ((user_id=(select auth.uid())) and private.is_active_user())
  or private.is_global_admin_or_manager()
  or (private.has_role('unit_head') and exists (
    select 1 from public.user_unit_access a
    where a.user_id=day_status.user_id and private.can_access_unit(a.unit_code)
  ))
);

drop policy if exists dv_sel on public.devices;
drop policy if exists dv_adm on public.devices;
create policy devices_select_scoped on public.devices for select to authenticated
using (((user_id=(select auth.uid())) and private.is_active_user()) or private.is_global_admin_or_manager());
create policy devices_admin_insert on public.devices for insert to authenticated with check (public.is_admin());
create policy devices_admin_update on public.devices for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy devices_admin_delete on public.devices for delete to authenticated using (public.is_admin());

drop policy if exists fl_sel on public.fine_ledger;
drop policy if exists fl_adm on public.fine_ledger;
create policy fine_ledger_select_scoped on public.fine_ledger for select to authenticated
using (((user_id=(select auth.uid())) and private.is_active_user()) or private.is_global_admin_or_manager());
create policy fine_ledger_admin_insert on public.fine_ledger for insert to authenticated with check (public.is_admin());
create policy fine_ledger_admin_update on public.fine_ledger for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy fine_ledger_admin_delete on public.fine_ledger for delete to authenticated using (public.is_admin());

drop policy if exists p_hol_w on public.holidays;
create policy holidays_admin_insert on public.holidays for insert to authenticated with check (public.is_admin());
create policy holidays_admin_update on public.holidays for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy holidays_admin_delete on public.holidays for delete to authenticated using (public.is_admin());

drop policy if exists p_loc_w on public.locations;
create policy locations_admin_insert on public.locations for insert to authenticated with check (public.is_admin());
create policy locations_admin_update on public.locations for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy locations_admin_delete on public.locations for delete to authenticated using (public.is_admin());

drop policy if exists p_per_w on public.periods;
drop policy if exists periods_head_select_assigned on public.periods;
create policy periods_admin_insert on public.periods for insert to authenticated with check (public.is_admin());
create policy periods_admin_update on public.periods for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy periods_admin_delete on public.periods for delete to authenticated using (public.is_admin());

drop policy if exists p_prof on public.profiles;
drop policy if exists p_prof_head on public.profiles;
drop policy if exists profiles_head_select_assigned on public.profiles;
create policy profiles_select_scoped on public.profiles for select to authenticated
using (
  ((id=(select auth.uid())) and private.is_active_user())
  or private.is_global_admin_or_manager()
  or (private.has_role('unit_head') and exists (
    select 1 from public.user_unit_access a
    where a.user_id=profiles.id and private.can_access_unit(a.unit_code)
  ))
);

drop policy if exists sr_adm on public.saved_reports;
drop policy if exists saved_reports_manager_select on public.saved_reports;
create policy saved_reports_select_global on public.saved_reports for select to authenticated
using (private.is_global_admin_or_manager());
create policy saved_reports_admin_insert on public.saved_reports for insert to authenticated with check (public.is_admin());
create policy saved_reports_admin_update on public.saved_reports for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy saved_reports_admin_delete on public.saved_reports for delete to authenticated using (public.is_admin());

drop policy if exists st_adm on public.settings;
create policy settings_admin_insert on public.settings for insert to authenticated with check (public.is_admin());
create policy settings_admin_update on public.settings for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy settings_admin_delete on public.settings for delete to authenticated using (public.is_admin());

drop policy if exists wl_sel on public.warning_letters;
drop policy if exists wl_adm on public.warning_letters;
create policy warning_letters_select_scoped on public.warning_letters for select to authenticated
using (((user_id=(select auth.uid())) and private.is_active_user()) or private.is_global_admin_or_manager());
create policy warning_letters_admin_insert on public.warning_letters for insert to authenticated with check (public.is_admin());
create policy warning_letters_admin_update on public.warning_letters for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy warning_letters_admin_delete on public.warning_letters for delete to authenticated using (public.is_admin());

drop policy if exists leave_requests_admin_select on public.leave_requests;
drop policy if exists pt_own on public.push_tokens;
create policy pt_own on public.push_tokens for all to authenticated
using ((user_id=(select auth.uid())) and private.is_active_user())
with check ((user_id=(select auth.uid())) and private.is_active_user());

-- Managers cannot run group attendance or employee leave workflows.
create or replace function public.group_roster(p_kind text)
returns table(id uuid,full_name text,done boolean)
language plpgsql stable set search_path=''
as $$
begin
  if auth.uid() is null or not (
    private.has_role('admin') or (private.has_role('unit_head') and private.can_access_unit('IDSUCON'))
  ) then raise exception 'Hanya admin atau kepala unit IDSUCON'; end if;
  if p_kind is null or p_kind not in ('CHECK_IN','CHECK_OUT') then raise exception 'Jenis absensi tidak valid'; end if;
  return query
  select p.id,p.full_name,exists(
    select 1 from public.attendance a where a.user_id=p.id and a.kind=p_kind
      and a.work_date=(now() at time zone public.app_tz())::date
  )
  from public.profiles p
  where p.active and p.role in ('employee','unit_head')
    and exists(select 1 from public.user_unit_access ua where ua.user_id=p.id and ua.unit_code='IDSUCON')
  order by p.full_name;
end;
$$;

create or replace function private.record_group(
  p_kind text,p_captured timestamptz,p_photo text,p_lat double precision,p_lng double precision,p_ids uuid[]
)
returns integer language plpgsql security definer set search_path=''
as $$
declare
  d date; t time; n integer:=0; uid uuid; ot integer:=0; cls text:='NONE';
  v_actor public.profiles%rowtype;
begin
  if auth.uid() is null then raise exception 'Sesi tidak valid'; end if;
  select * into v_actor from public.profiles where id=auth.uid() and active and not device_revoked;
  if not found then raise exception 'Akun tidak aktif atau perangkat dicabut'; end if;
  if not (private.has_role('admin') or (private.has_role('unit_head') and private.can_access_unit('IDSUCON'))) then
    raise exception 'Hanya admin atau kepala unit IDSUCON';
  end if;
  if p_kind not in ('CHECK_IN','CHECK_OUT') then raise exception 'Jenis tidak valid'; end if;
  if p_captured is null or abs(extract(epoch from (now()-p_captured)))>900 then raise exception 'Waktu foto tidak valid'; end if;
  if p_photo is null or split_part(p_photo,'/',1)<>auth.uid()::text then raise exception 'Foto harus diunggah ke folder akun petugas'; end if;
  if p_ids is null or cardinality(p_ids)=0 then raise exception 'Pilih minimal satu karyawan'; end if;

  d:=(p_captured at time zone public.app_tz())::date;
  t:=(p_captured at time zone public.app_tz())::time;
  if extract(dow from d)=0 or exists(select 1 from public.holidays h where h.day=d) then raise exception 'Hari libur'; end if;
  if not exists(select 1 from public.periods p where p.unit='IDSUCON' and p.status='OPEN' and d between p.starts_on and p.ends_on) then
    raise exception 'Tidak ada periode OPEN';
  end if;
  if p_lat is null or p_lng is null or not exists(
    select 1 from public.locations l where l.unit='IDSUCON' and public.dist_m(l.lat,l.lng,p_lat,p_lng)<=l.radius_m
  ) then raise exception 'Di luar radius 50 meter'; end if;
  if p_kind='CHECK_IN' and t>'08:10' then cls:='LATE'; end if;
  if p_kind='CHECK_OUT' and t>'17:00' then ot:=floor(extract(epoch from (t-'17:00'::time))/3600); end if;

  foreach uid in array p_ids loop
    if exists(
      select 1 from public.profiles p
      where p.id=uid and p.active and p.role in ('employee','unit_head') and not (p.is_head and p.exempt)
        and exists(select 1 from public.user_unit_access ua where ua.user_id=p.id and ua.unit_code='IDSUCON')
    ) and (p_kind='CHECK_IN' or exists(
      select 1 from public.attendance a where a.user_id=uid and a.work_date=d and a.kind='CHECK_IN'
    )) then
      insert into public.attendance(user_id,work_date,kind,captured_at,photo_path,lat,lng,in_radius,allowance,overtime_hours)
      values(uid,d,p_kind,p_captured,p_photo,p_lat,p_lng,true,cls,ot)
      on conflict(user_id,work_date,kind) do nothing;
      if found then n:=n+1; end if;
    end if;
  end loop;
  return n;
end;
$$;

create or replace function private.request_leave(
  p_type text,p_from date,p_to date,p_reason text,p_attachment text default null
)
returns integer language plpgsql security definer set search_path='public','pg_temp'
as $$
declare
  u public.profiles%rowtype; d date; n int:=0; days date[]:='{}';
  yr int; quota int; used int; att text;
begin
  select * into u from public.profiles where id=auth.uid() and active and not device_revoked;
  if not found then raise exception 'Akun tidak aktif'; end if;
  if u.role='manager' then raise exception 'Manager tidak memiliki alur pengajuan karyawan'; end if;
  if u.role<>'admin' and not public.device_ok() then raise exception 'Perangkat belum disetujui'; end if;
  if p_type not in ('IZIN','SAKIT','PULANG_AWAL','CUTI') then raise exception 'Jenis pengajuan tidak valid'; end if;
  if p_type='CUTI' and u.unit<>'BIRUNI' then raise exception 'Cuti tahunan hanya untuk unit BIRUNI'; end if;
  if coalesce(trim(p_reason),'')='' then raise exception 'Alasan wajib diisi'; end if;
  if p_to is null then p_to:=p_from; end if;
  if p_to<p_from or p_to-p_from>30 then raise exception 'Rentang tanggal tidak valid (maksimal 31 hari)'; end if;
  if extract(year from p_from)<>extract(year from p_to) then raise exception 'Pengajuan tidak boleh melewati pergantian tahun, pisahkan per tahun'; end if;
  att:=case when p_type='CUTI' or p_attachment is null or p_attachment not like u.id::text||'/%' then null else p_attachment end;
  for d in select generate_series(p_from,p_to,interval '1 day')::date loop
    if extract(dow from d)<>0 and not exists(select 1 from public.holidays where day=d) then days:=days||d; end if;
  end loop;
  if coalesce(array_length(days,1),0)=0 then raise exception 'Tidak ada hari kerja pada tanggal tersebut'; end if;
  if p_type='CUTI' then
    yr:=extract(year from p_from)::int;
    select coalesce((select value::int from public.settings where key='cuti_jatah_biruni'),12)
      +coalesce((select sum(delta) from public.cuti_adjust where user_id=u.id and year=yr),0) into quota;
    select (select count(*) from public.day_status where user_id=u.id and status='CUTI' and extract(year from work_date)=yr)
      +(select count(*) from public.leave_requests where user_id=u.id and type='CUTI' and status='MENUNGGU' and extract(year from day)=yr)
      into used;
    if used+array_length(days,1)>quota then raise exception 'Sisa cuti tidak cukup: sisa % hari, diajukan % hari',quota-used,array_length(days,1); end if;
  end if;
  foreach d in array days loop
    insert into public.leave_requests(user_id,day,type,reason,attachment_path)
    values(u.id,d,p_type,trim(p_reason),att) on conflict do nothing;
    if found then n:=n+1; end if;
  end loop;
  return n;
end;
$$;

create or replace function public.run_period_scheduler()
returns void language plpgsql set search_path=''
as $$
begin
  if auth.uid() is not null and not private.has_role('admin') then
    raise exception 'Hanya admin atau scheduler sistem yang dapat menjalankan penjadwalan periode';
  end if;
  update public.periods set status='CLOSED' where status<>'CLOSED' and closes_at<=now();
  update public.periods p set status='OPEN'
  where p.status='SCHEDULED' and p.opens_at<=now() and p.closes_at>now()
    and not exists(select 1 from public.periods o where o.unit=p.unit and o.status='OPEN');
end;
$$;

create or replace function private.validate_attendance_photo_owner()
returns trigger language plpgsql set search_path=''
as $$
begin
  if new.photo_path is not null and new.photo_path<>'' and split_part(new.photo_path,'/',1)<>new.user_id::text then
    if split_part(new.photo_path,'/',1)<>coalesce(auth.uid()::text,'')
       or not (
         private.has_role('admin')
         or (private.has_role('unit_head') and exists(
           select 1 from public.user_unit_access a
           where a.user_id=new.user_id and private.can_access_unit(a.unit_code)
         ))
       ) then
      raise exception 'Path foto harus berada di folder karyawan atau akun petugas yang berwenang';
    end if;
  end if;
  return new;
end;
$$;

alter table public.locations add column if not exists id bigserial;
do $$
begin
  if not exists(select 1 from pg_constraint where conrelid='public.locations'::regclass and contype='p') then
    alter table public.locations add constraint locations_pkey primary key(id);
  end if;
end $$;

create index if not exists advances_user_id_idx on public.advances(user_id);
create index if not exists attendance_correction_logs_actor_id_idx on public.attendance_correction_logs(actor_id);
create index if not exists attendance_correction_requests_decided_by_idx on public.attendance_correction_requests(decided_by);
create index if not exists cuti_adjust_user_id_idx on public.cuti_adjust(user_id);
create index if not exists fine_ledger_user_id_idx on public.fine_ledger(user_id);
create index if not exists leave_approval_logs_actor_id_idx on public.leave_approval_logs(actor_id);
create index if not exists leave_recommendations_unit_code_idx on public.leave_recommendations(unit_code);
create index if not exists leave_requests_admin_verified_by_idx on public.leave_requests(admin_verified_by);
create index if not exists leave_requests_manager_decided_by_idx on public.leave_requests(manager_decided_by);
create index if not exists leave_requests_unit_code_idx on public.leave_requests(unit_code);
create index if not exists user_unit_access_assigned_by_idx on public.user_unit_access(assigned_by);
create index if not exists user_unit_access_unit_code_idx on public.user_unit_access(unit_code);

commit;
