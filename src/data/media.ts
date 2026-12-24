export const MEDIA_ORIGIN = "https://gxzkhesuxzpyniomwzyf.supabase.co";

export const media = (path: string) =>
  `${MEDIA_ORIGIN}/storage/v1/object/public/media/${path}`;
