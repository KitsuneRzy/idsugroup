alter table public.leave_requests
  drop constraint if exists leave_requests_type_check;

alter table public.leave_requests
  add constraint leave_requests_type_check
  check (type = any (array[
    'IZIN'::text,
    'SAKIT'::text,
    'PULANG_AWAL'::text,
    'CUTI'::text,
    'IZIN_KELUAR_KANTOR'::text
  ]));