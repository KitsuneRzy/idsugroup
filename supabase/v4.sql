-- Jalankan SETELAH v3.sql
create table announcements(id bigserial primary key, title text not null, body text,
  unit text check (unit in ('BIRUNI','BASF','BASC','IDSUCON')), created_at timestamptz default now());  -- unit kosong = semua unit
alter table announcements enable row level security;
create policy an_sel on announcements for select using (is_admin() or unit is null or unit=(select unit from profiles where id=auth.uid()));
create policy an_adm on announcements for all using (is_admin()) with check (is_admin());
