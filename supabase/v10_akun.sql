-- Membuat akun awal. Sandi sementara 123456, WAJIB diganti lewat Profil setelah login pertama.
-- Manager: rudy, sudirman | Admin: rizal, ace. (Jalankan setelah v10.sql. Aman dijalankan ulang.)
do $$
declare r record; uid uuid;
begin
  for r in select * from (values ('rudy','Rudy','MANAGER'),('sudirman','Sudirman','MANAGER'),('rizal','Rizal','ADMIN'),('ace','Ace','ADMIN')) as t(username, full_name, role) loop
    if not exists (select 1 from profiles where username = r.username) then
      uid := gen_random_uuid();
      insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token)
      values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', r.username || '@idsu.local', extensions.crypt('123456', extensions.gen_salt('bf')), now(),
              '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '');
      insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
      values (gen_random_uuid(), uid, uid::text, jsonb_build_object('sub', uid::text, 'email', r.username || '@idsu.local', 'email_verified', true), 'email', now(), now(), now());
      insert into profiles (id, username, full_name, unit, role) values (uid, r.username, r.full_name, null, r.role);
    end if;
  end loop;
end $$;
