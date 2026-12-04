-- Photos moved from Vercel Blob (blocked for going over the free plan) to
-- Cloudflare R2, served at media.thevoltv.com under the same keys. This points
-- every stored address at the new host. Data only; no schema change. Files
-- that never existed in R2 stay broken exactly as they already were.

UPDATE "Post" SET "coverImage" = replace("coverImage", 'https://fyvvtrt0je4i8rub.public.blob.vercel-storage.com/', 'https://media.thevoltv.com/')
  WHERE "coverImage" LIKE 'https://fyvvtrt0je4i8rub.public.blob.vercel-storage.com/%';
UPDATE "Post" SET "ogImage" = replace("ogImage", 'https://fyvvtrt0je4i8rub.public.blob.vercel-storage.com/', 'https://media.thevoltv.com/')
  WHERE "ogImage" LIKE 'https://fyvvtrt0je4i8rub.public.blob.vercel-storage.com/%';
UPDATE "MediaAsset" SET "url" = replace("url", 'https://fyvvtrt0je4i8rub.public.blob.vercel-storage.com/', 'https://media.thevoltv.com/')
  WHERE "url" LIKE 'https://fyvvtrt0je4i8rub.public.blob.vercel-storage.com/%';
UPDATE "User" SET "image" = replace("image", 'https://fyvvtrt0je4i8rub.public.blob.vercel-storage.com/', 'https://media.thevoltv.com/')
  WHERE "image" LIKE 'https://fyvvtrt0je4i8rub.public.blob.vercel-storage.com/%';

-- JSON columns: the URLs contain nothing JSON escapes, so a text replace and
-- re-parse is exact.
UPDATE "Post" SET "body" = replace("body"::text, 'https://fyvvtrt0je4i8rub.public.blob.vercel-storage.com/', 'https://media.thevoltv.com/')::jsonb
  WHERE "body"::text LIKE '%https://fyvvtrt0je4i8rub.public.blob.vercel-storage.com/%';
UPDATE "PostRevision" SET "body" = replace("body"::text, 'https://fyvvtrt0je4i8rub.public.blob.vercel-storage.com/', 'https://media.thevoltv.com/')::jsonb
  WHERE "body"::text LIKE '%https://fyvvtrt0je4i8rub.public.blob.vercel-storage.com/%';
UPDATE "SiteSetting" SET "value" = replace("value"::text, 'https://fyvvtrt0je4i8rub.public.blob.vercel-storage.com/', 'https://media.thevoltv.com/')::jsonb
  WHERE "value"::text LIKE '%https://fyvvtrt0je4i8rub.public.blob.vercel-storage.com/%';
UPDATE "User" SET "socialLinks" = replace("socialLinks"::text, 'https://fyvvtrt0je4i8rub.public.blob.vercel-storage.com/', 'https://media.thevoltv.com/')::jsonb
  WHERE "socialLinks"::text LIKE '%https://fyvvtrt0je4i8rub.public.blob.vercel-storage.com/%';
