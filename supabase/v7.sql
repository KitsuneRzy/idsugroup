-- v7: denda bertingkat BIRUNI + catatan pembayaran denda + surat peringatan BASC. Jalankan setelah v6.sql

-- 1) Tarif denda BIRUNI (bisa diubah di Super Admin > Pengaturan)
insert into settings values ('fine_biruni_t1','10000'),('fine_biruni_t2','25000'),('fine_biruni_t3','50000'),('fine_biruni_all','0') on conflict do nothing;
-- 09.11-09.15 = tarif 1 | 09.16-09.30 = tarif 2 | 09.31 dan seterusnya = tarif 3
-- fine_biruni_all = 0: denda hanya saat allowance tidak menutup (merah). Ubah ke 1 jika denda juga berlaku saat memakai allowance.
create or replace function trg_att_fine() returns trigger language plpgsql security definer set search_path=public as $$
declare u text; lt time; all_ boolean;
begin
  if new.kind='CHECK_IN' then
    select unit into u from profiles where id=new.user_id;
    if u='BIRUNI' then
      all_ := coalesce((select value from settings where key='fine_biruni_all'),'0')='1';
      lt := (new.captured_at at time zone app_tz())::time;
      if lt > time '09:10' and (new.allowance='LATE' or (all_ and new.allowance in ('A1','A2'))) then
        new.fine := case
          when lt <= time '09:15:59' then coalesce((select value::numeric from settings where key='fine_biruni_t1'),10000)
          when lt <= time '09:30:59' then coalesce((select value::numeric from settings where key='fine_biruni_t2'),25000)
          else coalesce((select value::numeric from settings where key='fine_biruni_t3'),50000) end;
      end if;
    end if;
  end if;
  return new;
end $$;

-- 2) Buku denda: denda manual dan pembayaran masuk (diinput Super Admin)
create table fine_ledger(id bigserial primary key, user_id uuid not null references profiles on delete cascade,
  kind text not null check (kind in ('DENDA','BAYAR')), amount numeric not null check (amount > 0), note text,
  entry_date date not null default current_date, created_at timestamptz default now());
alter table fine_ledger enable row level security;
create policy fl_sel on fine_ledger for select using (user_id=auth.uid() or is_admin());
create policy fl_adm on fine_ledger for all using (is_admin()) with check (is_admin());
create view fine_balance with (security_invoker=true) as
  select p.id as user_id,
    coalesce((select sum(a.fine) from attendance a where a.user_id=p.id),0) + coalesce((select sum(l.amount) from fine_ledger l where l.user_id=p.id and l.kind='DENDA'),0) as total_denda,
    coalesce((select sum(l.amount) from fine_ledger l where l.user_id=p.id and l.kind='BAYAR'),0) as total_bayar
  from profiles p where p.unit='BIRUNI';

-- 3) Surat peringatan BASC: terbit otomatis jika terlambat setelah SEMUA allowance (2x + 2x) habis
create table warning_letters(id bigserial primary key, user_id uuid not null references profiles on delete cascade, work_date date not null,
  level int not null default 1, reason text, status text not null default 'BARU' check (status in ('BARU','DISERAHKAN')),
  issued_at timestamptz default now(), unique(user_id, work_date));
alter table warning_letters enable row level security;
create policy wl_sel on warning_letters for select using (user_id=auth.uid() or is_admin());
create policy wl_adm on warning_letters for all using (is_admin()) with check (is_admin());
create function trg_att_sp() returns trigger language plpgsql security definer set search_path=public as $$
declare u text; per periods; a1 int; a2 int; lvl int;
begin
  if new.kind='CHECK_IN' and new.allowance='LATE' then
    select unit into u from profiles where id=new.user_id;
    if u='BASC' then
      select * into per from periods where unit='BASC' and status='OPEN' and new.work_date between starts_on and ends_on limit 1;
      if found then
        select count(*) filter (where allowance='A1'), count(*) filter (where allowance='A2') into a1, a2
          from attendance where user_id=new.user_id and kind='CHECK_IN' and work_date between per.starts_on and per.ends_on;
        if a1 >= 2 and a2 >= 2 then
          select count(*)+1 into lvl from warning_letters where user_id=new.user_id and issued_at > now() - interval '12 months';
          insert into warning_letters(user_id, work_date, level, reason)
          values (new.user_id, new.work_date, least(lvl,3), 'Terlambat setelah seluruh allowance keterlambatan pada periode berjalan habis')
          on conflict do nothing;
        end if;
      end if;
    end if;
  end if;
  return new;
end $$;
create trigger att_sp after insert on attendance for each row execute function trg_att_sp();
create function trg_sp_notify() returns trigger language plpgsql security definer set search_path=public as $$
declare n text; adm uuid[];
begin
  select full_name into n from profiles where id=new.user_id; select array_agg(id) into adm from profiles where is_admin;
  perform push_to(array[new.user_id], 'Surat Peringatan SP-' || new.level, 'Anda terlambat setelah semua allowance habis. Hubungi Super Admin.');
  perform push_to(adm, 'Surat Peringatan diterbitkan', coalesce(n,'Karyawan') || ' · SP-' || new.level || ' · ' || new.work_date);
  return new;
end $$;
create trigger sp_notify after insert on warning_letters for each row execute function trg_sp_notify();
