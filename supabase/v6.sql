-- v6: pengajuan izin/sakit/pulang awal dengan persetujuan, alasan penolakan, denda BIRUNI, notifikasi. Jalankan setelah v5.sql
create extension if not exists pg_net;

-- 1) Pengajuan: jenis, alasan penolakan, siapa yang memutuskan
alter table leave_requests add column type text not null default 'IZIN' check (type in ('IZIN','SAKIT','PULANG_AWAL')),
  add column reject_reason text, add column decided_at timestamptz, add column decided_by uuid;
drop policy if exists ds_self on day_status;   -- karyawan tidak lagi mencatat status sendiri; semua lewat pengajuan

-- 2) "Sakit ketika bekerja" digabung menjadi "Sakit"
do $$ declare c text; begin
  for c in select conname from pg_constraint where conrelid='day_status'::regclass and contype='c' loop
    execute format('alter table day_status drop constraint %I', c); end loop; end $$;
update day_status set status='SAKIT' where status='SAKIT_BEKERJA';
alter table day_status add constraint day_status_status_check check (status in ('HADIR','IZIN','SAKIT','CUTI','ALFA','PULANG_AWAL'));

-- 3) Catatan penolakan yang bisa dilihat semua karyawan
create function rejection_log() returns table(full_name text, unit text, day date, type text, reason text, decided_at timestamptz)
language sql security definer stable set search_path=public as $$
  select p.full_name, p.unit, l.day, l.type, l.reject_reason, l.decided_at
  from leave_requests l join profiles p on p.id=l.user_id
  where l.status='DITOLAK' and l.decided_at > now() - interval '90 days'
  order by l.decided_at desc limit 100 $$;

-- 4) Denda keterlambatan BIRUNI (diatur di Super Admin > Pengaturan)
insert into settings values ('fine_biruni_fixed','0'),('fine_biruni_per_min','0') on conflict do nothing;
alter table attendance add column fine numeric not null default 0;
create function trg_att_fine() returns trigger language plpgsql security definer set search_path=public as $$
declare u text; fx numeric; pm numeric; mins int; lt time;
begin
  if new.kind='CHECK_IN' and new.allowance='LATE' then
    select unit into u from profiles where id=new.user_id;
    if u='BIRUNI' then
      fx:=coalesce((select value::numeric from settings where key='fine_biruni_fixed'),0);
      pm:=coalesce((select value::numeric from settings where key='fine_biruni_per_min'),0);
      lt:=(new.captured_at at time zone app_tz())::time;
      mins:=greatest(0, floor(extract(epoch from (lt - time '09:10'))/60)::int);
      new.fine:=fx + pm*mins;
    end if;
  end if;
  return new;
end $$;
create trigger att_fine before insert on attendance for each row execute function trg_att_fine();

-- 5) Notifikasi ke HP (push) lewat Expo. Aplikasi yang sedang terbuka juga menerima lewat Realtime.
create table push_tokens(user_id uuid references profiles on delete cascade, token text, updated_at timestamptz default now(), primary key(user_id, token));
alter table push_tokens enable row level security;
create policy pt_own on push_tokens for all using (user_id=auth.uid()) with check (user_id=auth.uid());
create function push_to(p_ids uuid[], p_title text, p_body text) returns void language plpgsql security definer set search_path=public as $$
declare msgs jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('to',token,'title',p_title,'body',p_body,'sound','default')),'[]'::jsonb) into msgs from push_tokens where user_id = any(p_ids);
  if jsonb_array_length(msgs) > 0 then
    perform net.http_post(url:='https://exp.host/--/api/v2/push/send', body:=msgs, headers:='{"Content-Type":"application/json"}'::jsonb);
  end if;
exception when others then null;   -- kegagalan notifikasi tidak boleh menggagalkan pengajuan
end $$;
create function trg_leave_notify() returns trigger language plpgsql security definer set search_path=public as $$
declare n text; adm uuid[];
begin
  if tg_op='INSERT' then
    select full_name into n from profiles where id=new.user_id; select array_agg(id) into adm from profiles where is_admin;
    perform push_to(adm, 'Pengajuan baru: ' || new.type, coalesce(n,'Karyawan') || ' · ' || new.day || ' · ' || new.reason);
  elsif new.status <> old.status and new.status in ('DISETUJUI','DITOLAK') then
    perform push_to(array[new.user_id], 'Pengajuan ' || lower(new.status),
      case when new.status='DITOLAK' then 'Ditolak: ' || coalesce(new.reject_reason,'-') || '. Dihitung alfa.' else 'Tanggal ' || new.day || ' disetujui.' end);
  end if;
  return new;
end $$;
create trigger leave_notify after insert or update on leave_requests for each row execute function trg_leave_notify();
alter publication supabase_realtime add table leave_requests;
