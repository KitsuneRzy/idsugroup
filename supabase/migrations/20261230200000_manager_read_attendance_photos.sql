-- Allow managers to view attendance photos across all units.
-- Keep employee uploads restricted to each user's own folder.
drop policy if exists ph_rd on storage.objects;
create policy ph_rd on storage.objects
for select to authenticated
using (
  bucket_id = 'photos'
  and (
    public.is_admin()
    or public.is_manager()
    or (storage.foldername(name))[1] = auth.uid()::text
  )
);
