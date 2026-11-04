// Must stay <= next.config.ts's experimental.serverActions.bodySizeLimit -
// a file under this check but over that limit gets silently rejected by
// Next's own body parser before the upload action ever runs, which looks
// like a stuck upload with no error.
export const MAX_VIDEO_FILE_SIZE_MB = 50;
