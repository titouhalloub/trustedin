-- Run this only AFTER the code that opens chat attachments through signed links is
-- live. Running it earlier breaks attachments on the old version of the app.
update storage.buckets set public = false where id = 'chat_media';
