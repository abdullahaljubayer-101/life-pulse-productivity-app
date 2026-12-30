-- Makes the private bucket for the photos of Life Pulse. Run it once in the SQL editor of the shared Supabase project.
-- A second run changes nothing, and the buckets of my other apps are not touched.
--
-- The API makes every photo small and turns it into WebP before it saves it, so nothing else is allowed here.
-- No policy is needed: only the API opens the bucket, with its secret key.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('life-pulse', 'life-pulse', false, 3145728, array['image/webp'])
on conflict (id) do nothing;
