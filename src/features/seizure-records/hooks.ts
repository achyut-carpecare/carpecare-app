"use client";

import { useEffect, useState } from "react";
import { toast } from "@/components/ui/sonner";
import {
  uploadVideo,
  type UploadVideoResult,
} from "@/features/storage/lib/upload-video";

// Supabase's upload-to-signed-URL call has no real byte-progress API (it's
// fetch-based internally), so this estimates how far along a slow upload
// probably is from the file size and a conservative assumed throughput -
// easing toward, but never reaching, 100% so it never claims to be done
// before the network call actually resolves.
const ASSUMED_UPLOAD_BYTES_PER_SECOND = 190 * 1024; // ~1.5 Mbps
const MIN_ESTIMATED_SECONDS = 3;
const MAX_SIMULATED_PROGRESS = 92;
const TICK_MS = 200;

function useSimulatedUploadProgress(
  active: boolean,
  fileSizeBytes: number | null,
  attempt: number,
) {
  // Resets synchronously during render (not in an effect) whenever a new
  // attempt starts, or a fresh upload begins in an already-mounted
  // component - otherwise the bar would briefly flash the previous run's
  // leftover value before the new interval's first tick corrects it.
  const resetKey = `${active}:${attempt}`;
  const [prevResetKey, setPrevResetKey] = useState(resetKey);
  const [progress, setProgress] = useState(0);

  if (resetKey !== prevResetKey) {
    setPrevResetKey(resetKey);
    setProgress(0);
  }

  useEffect(() => {
    if (!active || !fileSizeBytes) return;

    const estimatedSeconds = Math.max(
      MIN_ESTIMATED_SECONDS,
      fileSizeBytes / ASSUMED_UPLOAD_BYTES_PER_SECOND,
    );
    const start = Date.now();

    const interval = setInterval(() => {
      const elapsed = (Date.now() - start) / 1000;
      const eased =
        MAX_SIMULATED_PROGRESS * (1 - Math.exp(-elapsed / estimatedSeconds));
      setProgress(eased);
    }, TICK_MS);

    return () => clearInterval(interval);
  }, [active, fileSizeBytes, attempt]);

  return active ? progress : 0;
}

/**
 * Shared upload state/behaviour for the video attach flows (create and
 * edit) - previously copy-pasted between both call sites, which risked a
 * fix (or the stale-progress bug this hook fixes) having to land twice and
 * drifting out of sync. Bundles the simulated progress bar and the
 * retry-with-backoff wiring (including surfacing a retry toast).
 *
 * Does NOT include a beforeunload guard - `isUploading` only covers the
 * video upload itself, not the create/update server action that actually
 * persists the record afterward, so gating "don't refresh" on this flag
 * alone would leave that final save window unprotected. Callers should use
 * useBeforeUnloadGuard keyed on their own full-submission flag instead.
 */
export function useVideoUpload() {
  const [isUploading, setIsUploading] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [retryMessage, setRetryMessage] = useState<string | null>(null);
  const [fileSizeBytes, setFileSizeBytes] = useState<number | null>(null);
  const progress = useSimulatedUploadProgress(
    isUploading,
    fileSizeBytes,
    attempt,
  );

  async function upload(file: File): Promise<UploadVideoResult> {
    setIsUploading(true);
    setAttempt(1);
    setRetryMessage(null);
    setFileSizeBytes(file.size);

    try {
      return await uploadVideo(file, {
        onRetry: (nextAttempt, maxAttempts) => {
          setAttempt(nextAttempt);
          const message = `Upload interrupted, retrying (${nextAttempt}/${maxAttempts})...`;
          setRetryMessage(message);
          toast.info(message);
        },
      });
    } catch (err) {
      // uploadVideo's own return type promises never to throw, but if
      // something upstream did anyway, isUploading has to come back down
      // regardless - UploadProgressDialog can't be dismissed by the user,
      // so leaving this stuck true would trap them on the loading screen
      // with no way out short of a full page reload.
      console.error("Video upload failed unexpectedly:", err);
      return {
        error:
          "Failed to upload video. Please check your connection and try again.",
      };
    } finally {
      setIsUploading(false);
    }
  }

  return { isUploading, progress, retryMessage, upload };
}
