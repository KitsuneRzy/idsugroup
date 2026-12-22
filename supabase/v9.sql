-- v9: foto profil, lampiran foto pada pengajuan (opsional), penyimpanan foto. Jalankan setelah v8.sql
alter table profiles add column avatar_path text;
create function set_avatar(p_path text) returns void language sql security definer set search_path=public as
$$ update profiles set avatar_path = p_path where id = auth.uid() and p_path like auth.uid()::text || '/%' $$;

insert into storage.buckets(id,name,public) values ('avatars','avatars',true), ('attachments','attachments',false) on conflict do nothing;
create policy av_ins on storage.objects for insert to authenticated with check (bucket_id='avatars' and (storage.foldername(name))[1]=auth.uid()::text);
create policy av_upd on storage.objects for update to authenticated using (bucket_id='avatars' and (storage.foldername(name))[1]=auth.uid()::text);
create policy av_del on storage.objects for delete to authenticated using (bucket_id='avatars' and (storage.foldername(name))[1]=auth.uid()::text);
create policy at_ins on storage.objects for insert to authenticated with check (bucket_id='attachments' and (storage.foldername(name))[1]=auth.uid()::text);
create policy at_upd on storage.objects for update to authenticated using (bucket_id='attachments' and (storage.foldername(name))[1]=auth.uid()::text);
create policy at_sel on storage.objects for select to authenticated using (bucket_id='attachments' and (is_admin() or (storage.foldername(name))[1]=auth.uid()::text));
create policy ph_upd on storage.objects for update to authenticated using (bucket_id='photos' and (storage.foldername(name))[1]=auth.uid()::text);

alter table leave_requests add column attachment_path text;
drop function if exists request_leave(text,date,date,text);
create function request_leave(p_type text, p_from date, p_to date, p_reason text, p_attachment text default null) returns int language plpgsql security definer set search_path=public as $$
declare u profiles; d date; n int:=0; days date[]:='{}'; yr int; quota int; used int; att text;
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
  att := case when p_type='CUTI' or p_attachment is null or p_attachment not like u.id::text || '/%' then null else p_attachment end;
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
    insert into leave_requests(user_id, day, type, reason, attachment_path) values (u.id, d, p_type, trim(p_reason), att) on conflict do nothing;
    if found then n := n + 1; end if;
  end loop;
  return n;
end $$;
