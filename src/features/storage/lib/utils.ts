export function generateVideoPath(filename: string, prefix = "videos") {
  const ext = getVideoExtension(filename);
  const timestamp = Date.now();
  const random = Math.random().toString(36).slice(2, 10);
  return `${prefix}/${timestamp}-${random}${ext}`;
}

export function getVideoExtension(filename: string) {
  const match = filename.match(/\.[^.]+$/);
  if (match) return match[0];
  return ".mp4";
}

export function isVideoFile(file: File) {
  return file.type.startsWith("video/");
}
