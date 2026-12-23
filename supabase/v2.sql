-- Jalankan SETELAH schema.sql
create table leave_requests(id bigserial primary key, user_id uuid references profiles, day date not null, reason text not null,
  status text default 'MENUNGGU' check (status in ('MENUNGGU','DISETUJUI','DITOLAK')), created_at timestamptz default now());
alter table leave_requests enable row level security;
create policy lr_sel on leave_requests for select using (user_id=auth.uid() or is_admin());
create policy lr_ins on leave_requests for insert with check (user_id=auth.uid() and status='MENUNGGU');
create policy lr_adm on leave_requests for all using (is_admin()) with check (is_admin());
create table saved_reports(id bigserial primary key, name text, html text, created_at timestamptz default now());
alter table saved_reports enable row level security;
create policy sr_adm on saved_reports for all using (is_admin()) with check (is_admin());
-- karyawan boleh mencatat "pulang lebih awal" / "sakit ketika sedang bekerja" untuk dirinya
create policy ds_self on day_status for all
  using (user_id=auth.uid() and status in ('PULANG_AWAL','SAKIT_BEKERJA'))
  with check (user_id=auth.uid() and status in ('PULANG_AWAL','SAKIT_BEKERJA'));
create function is_basf_head() returns boolean language sql security definer stable as
$$ select coalesce((select is_head and unit='BASF' from profiles where id=auth.uid()),false) $$;
create policy p_prof_head on profiles for select using (is_basf_head() and unit='BASF');

create function group_roster(p_kind text) returns table(id uuid, full_name text, done boolean)
language sql security definer stable set search_path=public as $$
  select p.id, p.full_name, exists(select 1 from attendance a where a.user_id=p.id and a.kind=p_kind
         and a.work_date=(now() at time zone app_tz())::date)
  from profiles p where p.unit='IDSUCON' and p.active and not (p.is_head and p.exempt)
   and exists(select 1 from profiles m where m.id=auth.uid() and m.unit='IDSUCON') order by p.full_name $$;

create function record_group(p_kind text, p_captured timestamptz, p_photo text, p_lat float8, p_lng float8, p_ids uuid[])
returns int language plpgsql security definer set search_path=public as $$
declare d date; t time; n int:=0; uid uuid; ot int:=0; cls text:='NONE';
begin
  if not exists(select 1 from profiles where id=auth.uid() and active and not device_revoked and unit='IDSUCON') then raise exception 'Akses ditolak'; end if;
  if p_kind not in ('CHECK_IN','CHECK_OUT') then raise exception 'Jenis tidak valid'; end if;
  if abs(extract(epoch from (now()-p_captured)))>900 then raise exception 'Waktu foto tidak valid'; end if;
  d:=(p_captured at time zone app_tz())::date; t:=(p_captured at time zone app_tz())::time;
  if extract(dow from d)=0 or exists(select 1 from holidays where day=d) then raise exception 'Hari libur'; end if;
  if not exists(select 1 from periods where unit='IDSUCON' and status='OPEN' and d between starts_on and ends_on) then raise exception 'Tidak ada periode OPEN'; end if;
  if p_lat is null or not exists(select 1 from locations where unit='IDSUCON' and dist_m(lat,lng,p_lat,p_lng)<=radius_m) then raise exception 'Di luar radius 50 meter'; end if;
  if p_kind='CHECK_IN' and t>'08:10' then cls:='LATE'; end if;
  if p_kind='CHECK_OUT' and t>'17:00' then ot:=floor(extract(epoch from (t-'17:00'::time))/3600); end if;
  foreach uid in array p_ids loop
    if exists(select 1 from profiles where id=uid and unit='IDSUCON' and active and not (is_head and exempt))
       and (p_kind='CHECK_IN' or exists(select 1 from attendance where user_id=uid and work_date=d and kind='CHECK_IN')) then
      insert into attendance(user_id,work_date,kind,captured_at,photo_path,lat,lng,in_radius,allowance,overtime_hours)
      values(uid,d,p_kind,p_captured,p_photo,p_lat,p_lng,true,cls,ot) on conflict do nothing;
      if found then n:=n+1; end if;
    end if;
  end loop;
  return n;
end $$;
