# Product image uploads

The Admin product form accepts phone/computer image files and optional external image URLs. Browser uploads are resized and compressed to JPEG, PNG, or WebP (at most 1,600 px on the longest edge and 600 KiB per image). The product image bytes and MIME type are stored in the existing PostgreSQL `product_images` table; storefront pages use the generated `/api/product-images/<token>` URL, so uploaded files survive refreshes and are not kept on an ephemeral application filesystem.

The database schema adds nullable `image_data` (`bytea`) and `content_type` columns. This repository uses Drizzle's push workflow rather than checked-in SQL migrations. Before deploying this code to an environment, configure its existing `DATABASE_URL` and apply the schema:

```sh
npm run db:push
```

Do not replace or print the database URL. Existing URL-backed product images remain supported and do not need to be re-uploaded. Uploaded-image requests are limited to 600 KiB per file and 4 MiB total; source files above 20 MiB are rejected in the Admin form.
