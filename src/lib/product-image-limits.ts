export const MAX_PRODUCT_IMAGE_SOURCE_BYTES = 20 * 1024 * 1024;
// Browser-only guard against pathological decoded sources before canvas allocation.
// The server has independent, authoritative image-byte and pixel validation.
export const MAX_PRODUCT_IMAGE_CLIENT_SOURCE_DIMENSION = 12_000;
export const MAX_PRODUCT_IMAGE_CLIENT_SOURCE_PIXELS = 24_000_000;
export const MAX_PRODUCT_IMAGE_UPLOAD_BYTES = 600 * 1024;
export const MAX_PRODUCT_IMAGE_TOTAL_UPLOAD_BYTES = 4 * 1024 * 1024;
export const MAX_PRODUCT_IMAGE_DIMENSION = 1600;
export const MAX_PRODUCT_IMAGE_TOTAL_PIXELS = 2_400_000;

// Vercel's function request payload ceiling is 4.5 MB. Leave headroom for it while
// allowing the full 4 MiB image payload plus bounded JSON and multipart framing.
export const MAX_PRODUCT_IMAGE_REQUEST_BYTES = 4_400_000;
export const MAX_PRODUCT_REQUEST_JSON_BYTES = 128 * 1024;
export const MAX_PRODUCT_IMAGE_FILE_COUNT = 7;
export const MAX_PRODUCT_MULTIPART_FIELD_COUNT = 1;
export const MAX_PRODUCT_MULTIPART_PART_COUNT =
  MAX_PRODUCT_IMAGE_FILE_COUNT + MAX_PRODUCT_MULTIPART_FIELD_COUNT;
