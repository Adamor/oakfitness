-- Production: creates the first admin so they can sign in and invite everyone
-- else from the Team screen. Run once in oak-checkin-prod's SQL Editor, after
-- the migrations. Replace the email and name first (in a local copy; keep real
-- addresses out of this public repo). No test data.
do $$
declare
  admin_email constant text := 'you@example.com';   -- ⬅ replace
  admin_name  constant text := 'Your Name';         -- ⬅ replace
  uid uuid;
begin
  select id into uid from auth.users where lower(email) = lower(admin_email);
  if uid is null then
    uid := gen_random_uuid();
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change
    ) values (
      '00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated',
      lower(admin_email), '', now(),
      '{"provider": "email", "providers": ["email"], "role": "admin"}'::jsonb,
      jsonb_build_object('full_name', admin_name),
      now(), now(), '', '', '', ''
    );
    insert into auth.identities (id, user_id, provider_id, provider, identity_data, created_at, updated_at)
    values (gen_random_uuid(), uid, uid::text, 'email',
            jsonb_build_object('sub', uid::text, 'email', lower(admin_email), 'email_verified', true), now(), now());
  end if;
  insert into public.profiles (id, email, full_name, role)
  values (uid, lower(admin_email), admin_name, 'admin')
  on conflict (id) do update set role = 'admin', full_name = excluded.full_name;
end $$;
