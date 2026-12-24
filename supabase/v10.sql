-- v10: 4 tingkat akun + persetujuan berjenjang. Jalankan setelah v9.sql
-- Tingkat: KARYAWAN (4) < KEPALA_UNIT (3) < ADMIN (2) < MANAGER (1)

-- 1) Kolom tingkat. Admin dan manager tidak punya unit (tidak ikut absensi, denda, cuti, laporan karyawan)
alter table profiles add column role text not null default 'KARYAWAN' check (role in ('KARYAWAN','KEPALA_UNIT','ADMIN','MANAGER'));
alter table profiles alter column unit drop not null;
drop index if exists only_one_admin;
create function is_manager() returns boolean language sql security definer stable set search_path=public as $$ select coalesce((select role='MANAGER' from profiles where id=auth.uid()),false) $$;
create function my_head_unit() returns text language sql security definer stable set search_path=public as $$ select unit from profiles where id=auth.uid() and role='KEPALA_UNIT' $$;
create function head_of(p_user uuid) returns boolean language sql security definer stable set search_path=public as
$$ select coalesce((select t.unit is not null and t.unit = my_head_unit() from profiles t where t.id=p_user), false) $$;
create function profiles_sync_role() returns trigger language plpgsql as $$
begin
  new.is_admin := new.role in ('ADMIN','MANAGER'); new.is_head := new.role = 'KEPALA_UNIT';
  if new.role in ('ADMIN','MANAGER') then new.unit := null;
  elsif new.unit is null then raise exception 'Unit wajib diisi untuk karyawan dan kepala unit'; end if;
  return new;
end $$;
create function trg_profile_guard() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null then return new; end if;   -- SQL Editor / service role
  if tg_op='INSERT' then
    if new.role in ('ADMIN','MANAGER') and not is_manager() then raise exception 'Hanya manager yang dapat membuat akun admin atau manager'; end if;
  else
    if (old.role in ('ADMIN','MANAGER') or new.role in ('ADMIN','MANAGER')) and old.id <> auth.uid() and not is_manager() then
      raise exception 'Hanya manager yang dapat mengubah akun admin atau manager'; end if;
    if old.id = auth.uid() and new.role <> old.role then raise exception 'Tingkat akun sendiri tidak dapat diubah'; end if;
  end if;
  return new;
end $$;
create trigger profiles_guard before insert or update on profiles for each row execute function trg_profile_guard();
create trigger profiles_sync before insert or update on profiles for each row execute function profiles_sync_role();
update profiles set role='MANAGER' where is_admin;                    -- akun "admin" lama menjadi manager (tingkat tertinggi)
update profiles set role='KEPALA_UNIT' where is_head and not is_admin;
create or replace function trg_att_role_guard() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if exists(select 1 from profiles where id=new.user_id and role in ('ADMIN','MANAGER')) then raise exception 'Akun admin/manager tidak memerlukan absensi'; end if;
  return new;
end $$;
create trigger att_role_guard before insert on attendance for each row execute function trg_att_role_guard();

-- 2) Hak akses data
create policy p_prof_head2 on profiles for select using (unit is not null and unit = my_head_unit());
create policy p_att_head on attendance for select using (head_of(user_id));
create policy p_ds_head_sel on day_status for select using (head_of(user_id));
-- koreksi data absensi hanya lewat persetujuan manager: admin tidak lagi menulis langsung
drop policy p_att_w on attendance;
create policy p_att_w on attendance for all using (is_manager()) with check (is_manager());
drop policy p_ds_head on day_status;
create policy p_ds_head on day_status for all
  using (is_manager() or exists(select 1 from profiles h, profiles t where h.id=auth.uid() and h.is_head and h.unit='BASF' and t.id=day_status.user_id and t.unit='BASF'))
  with check (is_manager() or exists(select 1 from profiles h, profiles t where h.id=auth.uid() and h.is_head and h.unit='BASF' and t.id=day_status.user_id and t.unit='BASF'));

-- 3) Pengajuan izin/sakit/pulang awal/cuti: karyawan -> (rekomendasi kepala unit, tidak wajib) -> admin meneruskan -> manager memutuskan
alter table leave_requests add column head_rec text check (head_rec in ('MENDUKUNG','TIDAK_MENDUKUNG')), add column head_note text, add column head_by uuid, add column head_at timestamptz,
  add column forwarded_by uuid, add column forwarded_at timestamptz;
do $$ declare c text; begin
  for c in select conname from pg_constraint where conrelid='leave_requests'::regclass and contype='c' and pg_get_constraintdef(oid) ilike '%DISETUJUI%' loop
    execute format('alter table leave_requests drop constraint %I', c); end loop; end $$;
alter table leave_requests add constraint leave_requests_status_check check (status in ('MENUNGGU','DITERUSKAN','DISETUJUI','DITOLAK'));
drop policy if exists lr_sel on leave_requests; drop policy if exists lr_ins on leave_requests; drop policy if exists lr_adm on leave_requests;
create policy lr_select on leave_requests for select using (user_id=auth.uid() or is_admin() or head_of(user_id));

-- 4) Pengajuan koreksi data absensi
create table correction_requests(id bigserial primary key, requester uuid not null, user_id uuid not null references profiles on delete cascade, work_date date not null,
  kind text not null check (kind in ('STATUS','LEMBUR','DENDA')), value text, reason text not null,
  status text not null default 'MENUNGGU' check (status in ('MENUNGGU','DITERUSKAN','DISETUJUI','DITOLAK')),
  head_rec text check (head_rec in ('MENDUKUNG','TIDAK_MENDUKUNG')), head_note text, head_by uuid, head_at timestamptz,
  forwarded_by uuid, forwarded_at timestamptz, reject_reason text, decided_by uuid, decided_at timestamptz, created_at timestamptz default now());
alter table correction_requests enable row level security;
create policy cr_select on correction_requests for select using (requester=auth.uid() or user_id=auth.uid() or is_admin() or head_of(user_id));
create function apply_correction(p_id bigint) returns void language plpgsql security definer set search_path=public as $$
declare c correction_requests;
begin
  select * into c from correction_requests where id=p_id;
  if c.kind='STATUS' then
    insert into day_status(user_id,work_date,status,note,set_by) values (c.user_id,c.work_date,c.value,'Koreksi: '||c.reason,c.decided_by)
    on conflict (user_id,work_date) do update set status=excluded.status, note=excluded.note, set_by=excluded.set_by;
  elsif c.kind='LEMBUR' then update attendance set overtime_hours=c.value::int where user_id=c.user_id and work_date=c.work_date and kind='CHECK_OUT';
  elsif c.kind='DENDA' then update attendance set fine=0 where user_id=c.user_id and work_date=c.work_date and kind='CHECK_IN';
  end if;
end $$;
create function request_correction(p_user uuid, p_date date, p_kind text, p_value text, p_reason text) returns bigint language plpgsql security definer set search_path=public as $$
declare me profiles; tgt profiles; st text; new_id bigint;
begin
  select * into me from profiles where id=auth.uid() and active and not device_revoked; if not found then raise exception 'Akun tidak aktif'; end if;
  if not is_admin() and not device_ok() then raise exception 'Perangkat belum disetujui'; end if;
  select * into tgt from profiles where id=p_user; if not found then raise exception 'Karyawan tidak ditemukan'; end if;
  if tgt.role in ('ADMIN','MANAGER') then raise exception 'Akun admin/manager tidak memerlukan absensi'; end if;
  if coalesce(trim(p_reason),'')='' then raise exception 'Alasan wajib diisi'; end if;
  if p_kind not in ('STATUS','LEMBUR','DENDA') then raise exception 'Jenis koreksi tidak valid'; end if;
  if p_kind='STATUS' and coalesce(p_value,'') not in ('HADIR','IZIN','SAKIT','CUTI','ALFA','PULANG_AWAL') then raise exception 'Status koreksi tidak valid'; end if;
  if p_kind='LEMBUR' and coalesce(p_value,'') !~ '^[0-9]{1,2}$' then raise exception 'Jam lembur tidak valid'; end if;
  if me.role='KARYAWAN' and p_user <> me.id then raise exception 'Karyawan hanya dapat mengoreksi data sendiri'; end if;
  if me.role='KEPALA_UNIT' and p_user <> me.id and tgt.unit is distinct from me.unit then raise exception 'Hanya untuk karyawan di unit Anda'; end if;
  if me.role in ('KARYAWAN','KEPALA_UNIT') and p_kind <> 'STATUS' then raise exception 'Hanya koreksi status harian yang dapat diajukan'; end if;
  st := case me.role when 'ADMIN' then 'DITERUSKAN' when 'MANAGER' then 'DISETUJUI' else 'MENUNGGU' end;   -- admin langsung ke manager; manager langsung berlaku
  insert into correction_requests(requester,user_id,work_date,kind,value,reason,status,forwarded_by,forwarded_at,decided_by,decided_at)
  values (me.id,p_user,p_date,p_kind,p_value,trim(p_reason),st, case when me.role='ADMIN' then me.id end, case when me.role='ADMIN' then now() end,
          case when me.role='MANAGER' then me.id end, case when me.role='MANAGER' then now() end) returning id into new_id;
  if st='DISETUJUI' then perform apply_correction(new_id); end if;
  return new_id;
end $$;
create function decide_leave(p_id bigint, p_action text, p_reason text default null) returns void language plpgsql security definer set search_path=public as $$
declare me profiles; r leave_requests; newst text;
begin
  select * into me from profiles where id=auth.uid() and active; if not found or me.role not in ('ADMIN','MANAGER') then raise exception 'Anda tidak berwenang'; end if;
  select * into r from leave_requests where id=p_id for update; if not found then raise exception 'Pengajuan tidak ditemukan'; end if;
  if p_action='REJECT' and coalesce(trim(p_reason),'')='' then raise exception 'Alasan penolakan wajib diisi'; end if;
  if me.role='ADMIN' then
    if r.status <> 'MENUNGGU' then raise exception 'Pengajuan ini sudah diproses'; end if;
    if p_action='FORWARD' then update leave_requests set status='DITERUSKAN', forwarded_by=me.id, forwarded_at=now() where id=p_id; return;
    elsif p_action='REJECT' then newst:='DITOLAK'; else raise exception 'Aksi tidak valid'; end if;
  else
    if p_action='APPROVE' then newst:='DISETUJUI'; elsif p_action='REJECT' then newst:='DITOLAK'; else raise exception 'Aksi tidak valid'; end if;
  end if;
  update leave_requests set status=newst, reject_reason=case when newst='DITOLAK' then trim(p_reason) end, decided_by=me.id, decided_at=now() where id=p_id;
  insert into day_status(user_id,work_date,status,note,set_by)
  values (r.user_id, r.day, case when newst='DISETUJUI' then r.type else 'ALFA' end,
          case when newst='DISETUJUI' then r.reason else 'Pengajuan ' || lower(replace(r.type,'_',' ')) || ' ditolak: ' || trim(p_reason) end, me.id)
  on conflict (user_id,work_date) do update set status=excluded.status, note=excluded.note, set_by=excluded.set_by;   -- ditolak dihitung alfa
end $$;
create function decide_correction(p_id bigint, p_action text, p_reason text default null) returns void language plpgsql security definer set search_path=public as $$
declare me profiles; c correction_requests;
begin
  select * into me from profiles where id=auth.uid() and active; if not found or me.role not in ('ADMIN','MANAGER') then raise exception 'Anda tidak berwenang'; end if;
  select * into c from correction_requests where id=p_id for update; if not found then raise exception 'Koreksi tidak ditemukan'; end if;
  if p_action='REJECT' and coalesce(trim(p_reason),'')='' then raise exception 'Alasan penolakan wajib diisi'; end if;
  if me.role='ADMIN' then
    if c.status <> 'MENUNGGU' then raise exception 'Koreksi ini sudah diproses'; end if;
    if p_action='FORWARD' then update correction_requests set status='DITERUSKAN', forwarded_by=me.id, forwarded_at=now() where id=p_id;
    elsif p_action='REJECT' then update correction_requests set status='DITOLAK', reject_reason=trim(p_reason), decided_by=me.id, decided_at=now() where id=p_id;
    else raise exception 'Aksi tidak valid'; end if;
  else
    if p_action='APPROVE' then update correction_requests set status='DISETUJUI', decided_by=me.id, decided_at=now() where id=p_id; perform apply_correction(p_id);
    elsif p_action='REJECT' then update correction_requests set status='DITOLAK', reject_reason=trim(p_reason), decided_by=me.id, decided_at=now() where id=p_id;
    else raise exception 'Aksi tidak valid'; end if;
  end if;
end $$;
-- rekomendasi kepala unit: tidak menentukan, hanya membantu admin dan manager
create function head_recommend(p_kind text, p_id bigint, p_rec text, p_note text default null) returns void language plpgsql security definer set search_path=public as $$
declare me profiles; uid uuid; st text;
begin
  select * into me from profiles where id=auth.uid() and active and role='KEPALA_UNIT'; if not found then raise exception 'Hanya kepala unit yang dapat merekomendasikan'; end if;
  if p_rec not in ('MENDUKUNG','TIDAK_MENDUKUNG') then raise exception 'Rekomendasi tidak valid'; end if;
  if p_kind='LEAVE' then select user_id, status into uid, st from leave_requests where id=p_id; else select user_id, status into uid, st from correction_requests where id=p_id; end if;
  if uid is null then raise exception 'Pengajuan tidak ditemukan'; end if;
  if uid = me.id or not head_of(uid) then raise exception 'Hanya untuk karyawan di unit Anda'; end if;
  if st not in ('MENUNGGU','DITERUSKAN') then raise exception 'Pengajuan sudah diputuskan'; end if;
  if p_kind='LEAVE' then update leave_requests set head_rec=p_rec, head_note=nullif(trim(p_note),''), head_by=me.id, head_at=now() where id=p_id;
  else update correction_requests set head_rec=p_rec, head_note=nullif(trim(p_note),''), head_by=me.id, head_at=now() where id=p_id; end if;
end $$;

-- 5) Notifikasi alur persetujuan (push + Realtime)
drop trigger if exists leave_notify on leave_requests; drop function if exists trg_leave_notify();
create function trg_flow_notify() returns trigger language plpgsql security definer set search_path=public as $$
declare j jsonb := to_jsonb(new); emp profiles; heads uuid[]; adm uuid[]; mgr uuid[]; label text; who text; dt text; own uuid[];
begin
  select * into emp from profiles where id=new.user_id;
  select coalesce(array_agg(id),'{}') into heads from profiles where role='KEPALA_UNIT' and active and unit=emp.unit;
  select coalesce(array_agg(id),'{}') into adm from profiles where role='ADMIN' and active;
  select coalesce(array_agg(id),'{}') into mgr from profiles where role='MANAGER' and active;
  label := case when tg_table_name='leave_requests' then 'Pengajuan ' || lower(replace(j->>'type','_',' ')) else 'Koreksi absensi' end;
  who := coalesce(emp.full_name,'Karyawan'); dt := coalesce(j->>'day', j->>'work_date');
  own := array[new.user_id]; if tg_table_name='correction_requests' then own := own || array[(j->>'requester')::uuid]; end if;
  if tg_op='INSERT' then
    if new.status='MENUNGGU' then perform push_to(adm || heads, label || ' baru', who || ' · ' || dt);
    elsif new.status='DITERUSKAN' then perform push_to(mgr, label || ' menunggu persetujuan Anda', who || ' · ' || dt); end if;
  elsif new.status is distinct from old.status then
    if new.status='DITERUSKAN' then
      perform push_to(mgr, label || ' menunggu persetujuan Anda', who || ' · ' || dt);
      perform push_to(own || heads, label || ' diteruskan ke manager', who || ' · ' || dt);
    elsif new.status in ('DISETUJUI','DITOLAK') then
      perform push_to(own || heads || adm, label || ' ' || lower(new.status), who || ' · ' || dt ||
        case when new.status='DITOLAK' then ' · Alasan: ' || coalesce(j->>'reject_reason','-') || case when tg_table_name='leave_requests' then ' · dihitung alfa' else '' end else '' end);
    end if;
  elsif new.head_rec is distinct from old.head_rec then
    perform push_to(adm || mgr, 'Rekomendasi kepala unit', who || ' · ' || label || ' · ' || case when new.head_rec='MENDUKUNG' then 'mendukung' else 'tidak mendukung' end);
  end if;
  return new;
end $$;
create trigger leave_flow after insert or update on leave_requests for each row execute function trg_flow_notify();
create trigger corr_flow after insert or update on correction_requests for each row execute function trg_flow_notify();
alter publication supabase_realtime add table correction_requests;

-- 6) Riwayat aktivitas (hanya dilihat manager): semua tindakan admin/manager + pengajuan karyawan
create table activity_log(id bigserial primary key, actor uuid, role text, action text, detail text, created_at timestamptz default now());
alter table activity_log enable row level security;
create policy al_sel on activity_log for select using (is_manager());
create function trg_log() returns trigger language plpgsql security definer set search_path=public as $$
declare r text; j jsonb;
begin
  select role into r from profiles where id=auth.uid();
  if r is not null and (r in ('ADMIN','MANAGER') or tg_table_name in ('leave_requests','correction_requests')) then
    j := to_jsonb(case when tg_op='DELETE' then old else new end);
    insert into activity_log(actor, role, action, detail) values (auth.uid(), r, tg_op || ' ' || tg_table_name, left(j::text, 400));
  end if;
  return null;
end $$;
do $$ declare t text; begin
  foreach t in array array['periods','holidays','advances','fine_ledger','cuti_adjust','settings','locations','announcements','devices','profiles','leave_requests','correction_requests','day_status','warning_letters'] loop
    execute format('create trigger log_%1$s after insert or update or delete on %1$I for each row execute function trg_log()', t);
  end loop; end $$;
create trigger log_attendance after update or delete on attendance for each row execute function trg_log();

-- 7) Keamanan fungsi internal: tidak boleh dipanggil langsung dari aplikasi
revoke all on function apply_correction(bigint) from public, anon, authenticated;
revoke all on function push_to(uuid[], text, text) from public, anon, authenticated;
