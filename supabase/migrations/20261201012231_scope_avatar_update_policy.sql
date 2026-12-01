-- Applied to the live project on 2026-12-01.
-- This policy had no bucket condition, so users could overwrite or move their own
-- files in any bucket, including identity documents already under review. Avatar
-- and banner updates remain covered by their bucket-scoped policies.
drop policy if exists "Authenticated users can update their own avatar." on storage.objects;
