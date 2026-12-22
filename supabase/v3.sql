-- Jalankan SETELAH schema.sql dan v2.sql
create unique index only_one_admin on profiles(is_admin) where is_admin;   -- hanya 1 Super Admin

create or replace view advance_balance with (security_invoker=true) as
  select user_id, sum(case kind when 'MASUK' then amount else -amount end) as saldo,
         coalesce(sum(amount) filter (where kind='MASUK'),0) as total_masuk,
         coalesce(sum(amount) filter (where kind='KELUAR'),0) as total_keluar
  from advances group by user_id;

-- Perangkat: perangkat pertama otomatis disetujui, perangkat tambahan menunggu persetujuan Super Admin, bisa dicabut
create table devices(id bigserial primary key, user_id uuid not null references profiles on delete cascade, device_id text not null, label text,
  status text not null default 'PENDING' check (status in ('PENDING','APPROVED','REVOKED')),
  first_seen timestamptz default now(), last_seen timestamptz default now(), unique(user_id,device_id));
alter table devices enable row level security;
create policy dv_sel on devices for select using (user_id=auth.uid() or is_admin());
create policy dv_adm on devices for all using (is_admin()) with check (is_admin());
create function req_device() returns text language sql stable as
$$ select nullif(current_setting('request.headers',true),'')::json->>'x-device-id' $$;
create function device_ok() returns boolean language sql security definer stable set search_path=public as
$$ select exists(select 1 from devices where user_id=auth.uid() and device_id=req_device() and status='APPROVED') $$;
create function register_device(p_label text) returns text language plpgsql security definer set search_path=public as $$
declare r devices; is_first boolean;
begin
  if req_device() is null then raise exception 'Perangkat tidak dikenali'; end if;
  is_first:=not exists(select 1 from devices where user_id=auth.uid());
  insert into devices(user_id,device_id,label,status)
  values(auth.uid(),req_device(),p_label,case when is_admin() or is_first then 'APPROVED' else 'PENDING' end)
  on conflict(user_id,device_id) do update set last_seen=now(), label=excluded.label returning * into r;
  return r.status;
end $$;

-- Penjaga data absensi: foto wajib dan perangkat harus sah (berlaku juga untuk absen kelompok)
create function trg_att_guard() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if is_admin() then return new; end if;
  if coalesce(new.photo_path,'')='' then raise exception 'Foto wajib'; end if;
  if not device_ok() then raise exception 'Perangkat belum disetujui atau akses dicabut'; end if;
  return new;
end $$;
create trigger att_guard before insert on attendance for each row execute function trg_att_guard();

-- Penjaga status harian (BASF dan lainnya): alasan wajib, hari libur terkunci, hanya pada periode OPEN
create function trg_ds_guard() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if is_admin() then return new; end if;
  if new.status in ('IZIN','SAKIT') and coalesce(trim(new.note),'')='' then raise exception 'Alasan wajib diisi'; end if;
  if extract(dow from new.work_date)=0 or exists(select 1 from holidays where day=new.work_date) then raise exception 'Hari libur tidak dapat diisi'; end if;
  if not exists(select 1 from periods pe join profiles t on t.unit=pe.unit where t.id=new.user_id and pe.status='OPEN'
                and new.work_date between pe.starts_on and pe.ends_on) then raise exception 'Periode sudah ditutup atau belum dibuka'; end if;
  return new;
end $$;
create trigger ds_guard before insert or update on day_status for each row execute function trg_ds_guard();
