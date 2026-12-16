// Videos upload directly from the browser to Supabase Storage (not through
// a Next.js server action), so this is just a sanity cap, not tied to
// Next's server-action body parser.
export const MAX_VIDEO_FILE_SIZE_MB = 50;
