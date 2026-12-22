-- Absensi IdsuGroup: jalankan di Supabase > SQL Editor
create extension if not exists btree_gist;
create extension if not exists pg_cron;

create table profiles(
  id uuid primary key references auth.users on delete cascade,
  username text unique not null, full_name text not null,
  unit text not null check (unit in ('BIRUNI','BASF','BASC','IDSUCON')),
  is_head boolean default false, is_admin boolean default false,
  active boolean default true, exempt boolean default false, device_revoked boolean default false);
create function is_admin() returns boolean language sql security definer stable as
$$ select coalesce((select is_admin from profiles where id=auth.uid()),false) $$;

create table settings(key text primary key, value text not null);
alter table settings enable row level security;
create policy st_sel on settings for select using (true);
create policy st_adm on settings for all using (is_admin()) with check (is_admin());
insert into settings values ('tz','Asia/Jayapura'),('tz_offset','9');   -- WIT. Ubah lewat Super Admin > Pengaturan (WIB=Asia/Jakarta/7, WITA=Asia/Makassar/8)
create function app_tz() returns text language sql stable as $$ select coalesce((select value from settings where key='tz'),'Asia/Jayapura') $$;

create table locations(unit text, name text, lat float8, lng float8, radius_m int default 50);
create table periods(
  id bigserial primary key, unit text not null, starts_on date not null, ends_on date not null,
  status text not null default 'SCHEDULED' check (status in ('SCHEDULED','OPEN','CLOSED')),
  check (ends_on >= starts_on),
  exclude using gist (unit with =, daterange(starts_on,ends_on,'[]') with &&) where (status<>'CLOSED'));
create unique index one_open_period on periods(unit) where status='OPEN';
create table holidays(day date primary key, reason text not null, kind text default 'LIBUR' check (kind in ('LIBUR','ACARA')));
create table attendance(
  id bigserial primary key, user_id uuid not null references profiles, work_date date not null,
  kind text not null check (kind in ('CHECK_IN','MIDDAY','CHECK_OUT')),
  captured_at timestamptz not null, photo_path text, lat float8, lng float8, in_radius boolean, reason text,
  allowance text not null default 'NONE' check (allowance in ('NONE','A1','A2','LATE')),
  overtime_hours int default 0, unique(user_id,work_date,kind));
create table day_status(  -- BASF (diisi kepala unit), izin, sakit, dll
  user_id uuid references profiles, work_date date,
  status text not null check (status in ('HADIR','IZIN','SAKIT','CUTI','ALFA','PULANG_AWAL','SAKIT_BEKERJA')),
  note text, set_by uuid, primary key(user_id,work_date));
create table advances(id bigserial primary key, user_id uuid references profiles, kind text check (kind in ('MASUK','KELUAR')),
  amount numeric not null check (amount>0), note text, created_at timestamptz default now());
create view advance_balance with (security_invoker=true) as
  select user_id, sum(case kind when 'MASUK' then amount else -amount end) as saldo from advances group by user_id;

-- RLS
alter table profiles enable row level security; alter table locations enable row level security;
alter table periods enable row level security; alter table holidays enable row level security;
alter table attendance enable row level security; alter table day_status enable row level security;
alter table advances enable row level security;
create policy p_prof on profiles for select using (id=auth.uid() or is_admin());
create policy p_prof_w on profiles for all using (is_admin()) with check (is_admin());
create policy p_loc on locations for select using (true);
create policy p_loc_w on locations for all using (is_admin()) with check (is_admin());
create policy p_per on periods for select using (is_admin() or unit=(select unit from profiles where id=auth.uid()));
create policy p_per_w on periods for all using (is_admin()) with check (is_admin());
create policy p_hol on holidays for select using (true);
create policy p_hol_w on holidays for all using (is_admin()) with check (is_admin());
create policy p_att on attendance for select using (user_id=auth.uid() or is_admin());
create policy p_att_w on attendance for all using (is_admin()) with check (is_admin());
create policy p_ds on day_status for select using (user_id=auth.uid() or is_admin()
  or (select is_head and unit='BASF' from profiles where id=auth.uid()));
create policy p_ds_head on day_status for all using (is_admin() or exists(select 1 from profiles h, profiles t where h.id=auth.uid()
  and h.is_head and h.unit='BASF' and t.id=day_status.user_id and t.unit='BASF'))
  with check (is_admin() or exists(select 1 from profiles h, profiles t where h.id=auth.uid() and h.is_head and h.unit='BASF'
  and t.id=day_status.user_id and t.unit='BASF'));
create policy p_adv on advances for select using (user_id=auth.uid() or is_admin());
create policy p_adv_w on advances for all using (is_admin()) with check (is_admin());  -- hanya Super Admin

create function dist_m(a float8,b float8,c float8,d float8) returns float8 language sql immutable as
$$ select 6371000*2*asin(sqrt(sin(radians(c-a)/2)^2+cos(radians(a))*cos(radians(c))*sin(radians(d-b)/2)^2)) $$;

-- Satu-satunya jalan karyawan mencatat absen. Waktu = waktu jepret foto (captured_at), dicek wajar terhadap jam server.
create function record_attendance(p_kind text, p_captured timestamptz, p_photo text, p_lat float8, p_lng float8, p_reason text)
returns attendance language plpgsql security definer set search_path=public as $$
declare u profiles; d date; t time; per periods; a1 int; a2 int; l1 time; l2 time; q1 int; q2 int;
  cls text:='NONE'; inr boolean:=null; ot int:=0; dw int; r attendance;
begin
  select * into u from profiles where id=auth.uid() and active and not device_revoked;
  if not found then raise exception 'Akun tidak aktif atau perangkat dicabut'; end if;
  if u.unit in ('BASF') then raise exception 'Unit BASF diisi oleh kepala unit'; end if;
  if abs(extract(epoch from (now()-p_captured)))>900 then raise exception 'Waktu foto tidak valid'; end if;
  d:=(p_captured at time zone app_tz())::date; t:=(p_captured at time zone app_tz())::time; dw:=extract(dow from d);
  if dw=0 or exists(select 1 from holidays where day=d) then raise exception 'Hari libur: absensi tidak diperlukan'; end if;
  if u.exempt and u.unit='IDSUCON' then raise exception 'Anda dibebaskan dari absensi harian'; end if;
  select * into per from periods where unit=u.unit and status='OPEN' and d between starts_on and ends_on;
  if not found then raise exception 'Tidak ada periode OPEN'; end if;
  -- urutan
  if p_kind='MIDDAY' and (u.unit<>'BASC' or dw=6 or t<'12:00' or t>'14:00') then raise exception 'Absen siang tidak tersedia sekarang'; end if;
  if p_kind='CHECK_OUT' and u.unit='BIRUNI' then raise exception 'BIRUNI tidak ada absen pulang'; end if;
  if p_kind<>'CHECK_IN' and not exists(select 1 from attendance where user_id=u.id and work_date=d and kind='CHECK_IN') then raise exception 'Absen masuk dulu'; end if;
  if p_kind='CHECK_OUT' and u.unit='BASC' and dw<>6 and not exists(select 1 from attendance where user_id=u.id and work_date=d and kind='MIDDAY') then raise exception 'Absen siang dulu'; end if;
  -- GPS
  if (u.unit='IDSUCON') or (u.unit='BASC' and p_kind='MIDDAY') then
    if p_lat is null then raise exception 'GPS wajib'; end if;
    inr:=exists(select 1 from locations where unit=u.unit and dist_m(lat,lng,p_lat,p_lng)<=radius_m);
    if u.unit='IDSUCON' and not inr then raise exception 'Di luar radius 50 meter'; end if;
    if u.unit='BASC' and not inr and coalesce(trim(p_reason),'')='' then raise exception 'ALASAN_WAJIB'; end if;
  end if;
  -- allowance (kuota per periode)
  if p_kind='CHECK_IN' and u.unit in ('BIRUNI','BASC') then
    if u.unit='BIRUNI' then l1:='09:10'; l2:='09:30'; q1:=2; q2:=1; else l1:='08:10'; l2:='08:30'; q1:=2; q2:=2; end if;
    select count(*) filter (where allowance='A1'), count(*) filter (where allowance='A2') into a1,a2
      from attendance where user_id=u.id and kind='CHECK_IN' and work_date between per.starts_on and per.ends_on;
    if t<=l1 then cls:='NONE';
    elsif t<=l2 then cls:=case when a1<q1 then 'A1' else 'LATE' end;
    else cls:=case when a2<q2 then 'A2' else 'LATE' end; end if;
  elsif p_kind='CHECK_IN' and u.unit='IDSUCON' and t>'08:10' then cls:='LATE'; end if;
  -- lembur IDSUCON: hanya jam penuh setelah 17.00
  if p_kind='CHECK_OUT' and u.unit='IDSUCON' and t>'17:00' then ot:=floor(extract(epoch from (t-'17:00'::time))/3600); end if;
  insert into attendance(user_id,work_date,kind,captured_at,photo_path,lat,lng,in_radius,reason,allowance,overtime_hours)
  values(u.id,d,p_kind,p_captured,p_photo,p_lat,p_lng,inr,p_reason,cls,ot) returning * into r;
  return r;
exception when unique_violation then raise exception 'Sudah tercatat';
end $$;

-- Scheduler periode (tiap menit)
create function run_period_scheduler() returns void language sql security definer as $$
  update periods set status='CLOSED' where status<>'CLOSED' and ends_on < (now() at time zone app_tz())::date;
  update periods p set status='OPEN' where status='SCHEDULED' and starts_on <= (now() at time zone app_tz())::date
    and not exists(select 1 from periods o where o.unit=p.unit and o.status='OPEN');
$$;
select cron.schedule('periode','* * * * *','select run_period_scheduler()');

-- Foto absen
insert into storage.buckets(id,name,public) values('photos','photos',false) on conflict do nothing;
create policy ph_up on storage.objects for insert to authenticated with check (bucket_id='photos' and (storage.foldername(name))[1]=auth.uid()::text);
create policy ph_rd on storage.objects for select to authenticated using (bucket_id='photos' and (is_admin() or (storage.foldername(name))[1]=auth.uid()::text));

-- Contoh data awal (ganti koordinat dengan lokasi unit sebenarnya)
insert into locations(unit,name,lat,lng) values ('BASC','Kantor BASC',-0.8762,131.2558),('IDSUCON','Kantor IDSUCON',-0.8762,131.2558);
