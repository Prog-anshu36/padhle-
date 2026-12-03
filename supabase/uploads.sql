-- Enable Anonymous Sign-Ins in Authentication before using the uploader.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('study-videos', 'study-videos', true, 52428800, array['video/mp4','video/webm'])
on conflict (id) do nothing;

drop policy if exists "study video uploads" on storage.objects;
create policy "study video uploads" on storage.objects
for insert to authenticated with check (
  bucket_id = 'study-videos'
  and name ~ '^[0-9a-f-]{36}\.(mp4|webm)$'
);
