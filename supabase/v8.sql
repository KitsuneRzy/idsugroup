-- v8: denda hanya jika allowance tidak menutup (BIRUNI) + cuti tahunan otomatis (BIRUNI). Jalankan setelah v7.sql

-- 1) Denda BIRUNI: HANYA saat allowance tidak menutup (jam merah). Tarif: 09.11-09.15, 09.16-09.30, 09.31+
delete from settings where key='fine_biruni_all';
create or replace function trg_att_fine() returns trigger language plpgsql security definer set search_path=public as $$
declare u text; lt time;
begin
  if new.kind='CHECK_IN' and new.allowance='LATE' then
    select unit into u from profiles where id=new.user_id;
    if u='BIRUNI' then
      lt := (new.captured_at at time zone app_tz())::time;
      new.fine := case
        when lt <= time '09:15:59' then coalesce((select value::numeric from settings where key='fine_biruni_t1'),10000)
        when lt <= time '09:30:59' then coalesce((select value::numeric from settings where key='fine_biruni_t2'),25000)
        else coalesce((select value::numeric from settings where key='fine_biruni_t3'),50000) end;
    end if;
  end if;
  return new;
end $$;
-- buku denda hanya untuk karyawan BIRUNI
create function trg_ledger_biruni() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if not exists(select 1 from profiles where id=new.user_id and unit='BIRUNI') then raise exception 'Denda hanya berlaku untuk unit BIRUNI'; end if;
  return new;
end $$;
create trigger ledger_biruni before insert on fine_ledger for each row execute function trg_ledger_biruni();

-- 2) Cuti tahunan BIRUNI: 12 hari kerja per tahun, berkurang otomatis saat cuti disetujui
do $$ declare c text; begin
  for c in select conname from pg_constraint where conrelid='leave_requests'::regclass and contype='c' and pg_get_constraintdef(oid) ilike '%IZIN%' loop
    execute format('alter table leave_requests drop constraint %I', c); end loop; end $$;
alter table leave_requests add constraint leave_requests_type_check check (type in ('IZIN','SAKIT','PULANG_AWAL','CUTI'));
create unique index if not exists leave_one_per_day on leave_requests(user_id, day, type) where status <> 'DITOLAK';
insert into settings values ('cuti_jatah_biruni','12') on conflict do nothing;
create table cuti_adjust(id bigserial primary key, user_id uuid not null references profiles on delete cascade, year int not null, delta int not null, note text, created_at timestamptz default now());
alter table cuti_adjust enable row level security;
create policy ca_sel on cuti_adjust for select using (user_id=auth.uid() or is_admin());
create policy ca_adm on cuti_adjust for all using (is_admin()) with check (is_admin());
create view cuti_balance with (security_invoker=true) as
  select p.id as user_id, y.yr as year,
    coalesce((select value::int from settings where key='cuti_jatah_biruni'),12) + coalesce((select sum(a.delta) from cuti_adjust a where a.user_id=p.id and a.year=y.yr),0) as jatah,
    (select count(*) from day_status d where d.user_id=p.id and d.status='CUTI' and extract(year from d.work_date)=y.yr)::int as terpakai,
    (select count(*) from leave_requests l where l.user_id=p.id and l.type='CUTI' and l.status='MENUNGGU' and extract(year from l.day)=y.yr)::int as menunggu
  from profiles p, (select extract(year from (now() at time zone app_tz()))::int as yr) y where p.unit='BIRUNI';

-- Pengajuan (izin/sakit/pulang awal/cuti) dengan rentang tanggal. Hari Minggu dan libur dilewati. Cuti dicek terhadap sisa kuota.
create function request_leave(p_type text, p_from date, p_to date, p_reason text) returns int language plpgsql security definer set search_path=public as $$
declare u profiles; d date; n int:=0; days date[]:='{}'; yr int; quota int; used int;
begin
  select * into u from profiles where id=auth.uid() and active and not device_revoked;
  if not found then raise exception 'Akun tidak aktif'; end if;
  if not is_admin() and not device_ok() then raise exception 'Perangkat belum disetujui'; end if;
  if p_type not in ('IZIN','SAKIT','PULANG_AWAL','CUTI') then raise exception 'Jenis pengajuan tidak valid'; end if;
  if p_type='CUTI' and u.unit<>'BIRUNI' then raise exception 'Cuti tahunan hanya untuk unit BIRUNI'; end if;
  if coalesce(trim(p_reason),'')='' then raise exception 'Alasan wajib diisi'; end if;
  if p_to is null then p_to := p_from; end if;
  if p_to < p_from or p_to - p_from > 30 then raise exception 'Rentang tanggal tidak valid (maksimal 31 hari)'; end if;
  if extract(year from p_from) <> extract(year from p_to) then raise exception 'Pengajuan tidak boleh melewati pergantian tahun, pisahkan per tahun'; end if;
  for d in select generate_series(p_from, p_to, interval '1 day')::date loop
    if extract(dow from d) <> 0 and not exists(select 1 from holidays where day=d) then days := days || d; end if;
  end loop;
  if coalesce(array_length(days,1),0) = 0 then raise exception 'Tidak ada hari kerja pada tanggal tersebut'; end if;
  if p_type='CUTI' then
    yr := extract(year from p_from)::int;
    select coalesce((select value::int from settings where key='cuti_jatah_biruni'),12) + coalesce((select sum(delta) from cuti_adjust where user_id=u.id and year=yr),0) into quota;
    select (select count(*) from day_status where user_id=u.id and status='CUTI' and extract(year from work_date)=yr)
         + (select count(*) from leave_requests where user_id=u.id and type='CUTI' and status='MENUNGGU' and extract(year from day)=yr) into used;
    if used + array_length(days,1) > quota then raise exception 'Sisa cuti tidak cukup: sisa % hari, diajukan % hari', quota-used, array_length(days,1); end if;
  end if;
  foreach d in array days loop
    insert into leave_requests(user_id, day, type, reason) values (u.id, d, p_type, trim(p_reason)) on conflict do nothing;
    if found then n := n + 1; end if;
  end loop;
  return n;
end $$;
