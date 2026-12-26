-- Staff documents: accept phone photos (HEIC/HEIF from iPhones and some Samsungs) and files a phone sends without a type.
-- The app already checks the file name and size before uploading.
update storage.buckets
set allowed_mime_types = array['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif',
  'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/octet-stream']
where id = 'staff-docs';
