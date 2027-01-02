-- Run once in Byggteknik project uhigxoptxrembqjxuuia, NOT Container13.
-- The bucket is intentionally public for images explicitly intended for the public website.
begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('bt-media','bt-media',true,4194304,array['image/jpeg','image/png'])
on conflict (id) do nothing;
do $ begin
if not exists(select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='bt_media_member_insert') then
create policy bt_media_member_insert on storage.objects for insert to authenticated
with check (bucket_id='bt-media' and name ~ '^site/[0-9a-f-]{36}\.(jpg|png)
commit;
-- Only INSERT is authorized. Public downloads work by URL, no public object listing.
-- No service key needed by the site. Delete of unused uploaded files is a separate support operation.

and exists(select 1 from public.bt_members where user_id=(select auth.uid())));
end if; end $;
commit;
-- Only INSERT is authorized. Public downloads work by URL, no public object listing.
-- No service key needed by the site. Delete of unused uploaded files is a separate support operation.

select id,public,file_size_limit,allowed_mime_types from storage.buckets where id='bt-media';
