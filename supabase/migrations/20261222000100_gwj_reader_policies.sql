-- Keep the existing app policies and narrow them for OAuth sessions.
begin;

do $$
begin
  if not exists (
    select 1 from pg_class where oid = 'public.items'::regclass and relrowsecurity
  ) or not exists (
    select 1 from pg_class where oid = 'storage.objects'::regclass and relrowsecurity
  ) or not exists (
    select 1 from storage.buckets where id = 'photos' and public is false
  ) then
    raise exception 'Grow with Jonny requires RLS on items and storage.objects and a private photos bucket';
  end if;
end $$;

create policy gwj_oauth_items_read on public.items
as restrictive for select to authenticated using (
  auth.jwt()->>'client_id' is null or (
    user_id = auth.uid() and deleted is false
    and type in ('env', 'plant', 'log', 'roomClimate', 'roomLog', 'microscopy', 'harvestArchive')
  )
);
create policy gwj_oauth_items_insert on public.items
as restrictive for insert to authenticated with check (auth.jwt()->>'client_id' is null);
create policy gwj_oauth_items_update on public.items
as restrictive for update to authenticated using (auth.jwt()->>'client_id' is null)
with check (auth.jwt()->>'client_id' is null);
create policy gwj_oauth_items_delete on public.items
as restrictive for delete to authenticated using (auth.jwt()->>'client_id' is null);

create policy gwj_oauth_photo_read on storage.objects
as restrictive for select to authenticated using (
  auth.jwt()->>'client_id' is null or (
    bucket_id = 'photos'
    and name ~ ('^' || auth.uid()::text || '/[A-Za-z0-9_-]+[.]jpg$')
    and exists (
      select 1 from public.items i
      where i.user_id = auth.uid() and i.deleted is false
        and i.type in ('env', 'plant', 'log', 'microscopy', 'harvestArchive')
        and (
          i.data->>'cover' = split_part(split_part(name, '/', 2), '.', 1)
          or coalesce(i.data->'photos', '[]'::jsonb) ? split_part(split_part(name, '/', 2), '.', 1)
        )
    )
  )
);
create policy gwj_oauth_storage_insert on storage.objects
as restrictive for insert to authenticated with check (auth.jwt()->>'client_id' is null);
create policy gwj_oauth_storage_update on storage.objects
as restrictive for update to authenticated using (auth.jwt()->>'client_id' is null)
with check (auth.jwt()->>'client_id' is null);
create policy gwj_oauth_storage_delete on storage.objects
as restrictive for delete to authenticated using (auth.jwt()->>'client_id' is null);

commit;
