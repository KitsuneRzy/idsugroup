-- v5: periode memakai TANGGAL dan JAM. Jalankan setelah v4.sql
alter table periods add column opens_at timestamptz, add column closes_at timestamptz;
update periods set opens_at = starts_on::timestamp at time zone app_tz(),
                   closes_at = (ends_on + 1)::timestamp at time zone app_tz();   -- periode lama: buka 00:00, tutup akhir hari
alter table periods alter column opens_at set not null, alter column closes_at set not null;

-- ganti aturan "tidak boleh bertumpang tindih" dari tanggal menjadi tanggal+jam
do $$ declare c text; begin
  for c in select conname from pg_constraint where conrelid='periods'::regclass and contype='x' loop
    execute format('alter table periods drop constraint %I', c);
  end loop; end $$;
alter table periods add constraint periods_no_overlap
  exclude using gist (unit with =, tstzrange(opens_at,closes_at,'[)') with &&) where (status<>'CLOSED');
alter table periods add constraint periods_time_ok check (closes_at > opens_at);

-- kolom tanggal lama tetap dipakai fungsi lain; diisi otomatis dari jam buka/tutup
create function periods_sync_dates() returns trigger language plpgsql as $$
begin
  new.starts_on := (new.opens_at at time zone app_tz())::date;
  new.ends_on   := ((new.closes_at - interval '1 second') at time zone app_tz())::date;
  return new;
end $$;
create trigger periods_sync before insert or update of opens_at, closes_at on periods
  for each row execute function periods_sync_dates();
update periods set opens_at = opens_at;

-- Scheduler (jalan tiap menit): tutup yang lewat jam tutup, buka yang sudah jam buka
create or replace function run_period_scheduler() returns void language sql security definer as $$
  update periods set status='CLOSED' where status<>'CLOSED' and closes_at <= now();
  update periods p set status='OPEN' where status='SCHEDULED' and opens_at <= now() and closes_at > now()
    and not exists(select 1 from periods o where o.unit=p.unit and o.status='OPEN');
$$;
select run_period_scheduler();
