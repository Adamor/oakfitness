-- Step 3: private storage for progress photos.
-- Files go in <client id>/<check-in id>/<file name>. Only the client, their
-- coach and admins can read them; the app shows them through links that expire.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'progress-photos',
  'progress-photos',
  false,
  10485760,  -- 10 MB per photo
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
)
on conflict (id) do nothing;

-- The client a photo belongs to: the first folder of its path, or null if
-- that isn't a valid id.
create function public.photo_client(object_name text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when split_part(object_name, '/', 1) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then split_part(object_name, '/', 1)::uuid
  end;
$$;

grant execute on function public.photo_client(text) to authenticated;

create policy "Progress photos: client, their coach and admins read"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'progress-photos'
    and public.can_see_client(public.photo_client(name))
  );

create policy "Progress photos: client uploads their own; coach or admin too"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'progress-photos'
    and (
      public.photo_client(name) = auth.uid()
      or public.can_manage_client(public.photo_client(name))
    )
  );

create policy "Progress photos: client deletes their own; coach or admin too"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'progress-photos'
    and (
      public.photo_client(name) = auth.uid()
      or public.can_manage_client(public.photo_client(name))
    )
  );
