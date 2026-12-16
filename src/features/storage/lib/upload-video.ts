"use client";

import { createClient } from "@/features/auth/client";
import { createSignedVideoUploadUrl, finalizeVideoUpload } from "../actions";

export interface UploadVideoResult {
  fileId?: string;
  error?: string;
}

interface UploadVideoOptions {
  onRetry?: (attempt: number, maxAttempts: number) => void;
}

const MAX_ATTEMPTS = 3;
const RETRY_DELAY_MS = 1500;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Uploads directly from the browser to Supabase Storage via a server-issued
 * signed URL, rather than buffering the whole file through a Next.js server
 * action first - that double-hop (browser -> Vercel function -> Supabase)
 * was unreliable on slow/mobile connections even for short clips. Retries
 * transient network failures so one dropped connection doesn't force
 * re-trimming from scratch; `upsert: true` makes a retry safe to repeat
 * against the same signed path.
 */
export async function uploadVideo(
  file: File,
  options: UploadVideoOptions = {},
): Promise<UploadVideoResult> {
  let prepared: Awaited<ReturnType<typeof createSignedVideoUploadUrl>>;
  try {
    prepared = await createSignedVideoUploadUrl(file.name);
  } catch (err) {
    // A Server Action invocation can itself throw (e.g. the browser loses
    // connectivity before the request completes) - this function's return
    // type promises to always resolve with { error }, never throw, so a
    // caller awaiting it can safely assume it's done when it resolves.
    console.error("Failed to prepare video upload:", err);
    return { error: "Failed to prepare upload. Please try again." };
  }

  if (prepared.error || !prepared.path || !prepared.token || !prepared.bucket) {
    return { error: prepared.error ?? "Failed to prepare upload" };
  }

  const { path, token, bucket } = prepared;
  const supabase = createClient();

  let lastError: unknown = null;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const { error: uploadError } = await supabase.storage
        .from(bucket)
        .uploadToSignedUrl(path, token, file, {
          contentType: file.type || "video/mp4",
          upsert: true,
        });

      if (uploadError) throw uploadError;

      const result = await finalizeVideoUpload({
        path,
        mimeType: file.type || "video/mp4",
        sizeBytes: file.size,
      });

      // finalizeVideoUpload reports failure by returning { error }, not by
      // throwing - that error has to be raised here too, or a transient
      // failure in verifying the upload (e.g. a brief eventual-consistency
      // delay right after the file lands in storage) would skip retrying
      // entirely and surface as a hard failure on the very first attempt.
      if (result.error) throw new Error(result.error);

      return result;
    } catch (err) {
      lastError = err;
      console.warn(`Video upload attempt ${attempt} failed:`, err);
      if (attempt < MAX_ATTEMPTS) {
        options.onRetry?.(attempt + 1, MAX_ATTEMPTS);
        await sleep(RETRY_DELAY_MS * attempt);
      }
    }
  }

  console.error("Video upload failed after retries:", lastError);
  const lastMessage = lastError instanceof Error ? lastError.message : null;
  return {
    error:
      lastMessage ??
      "Failed to upload video after several attempts. Please check your connection and try again.",
  };
}
