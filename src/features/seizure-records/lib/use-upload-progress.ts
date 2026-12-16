"use client";

import { useEffect, useState } from "react";

// Supabase's upload-to-signed-URL call has no real byte-progress API (it's
// fetch-based internally), so this estimates how far along a slow upload
// probably is from the file size and a conservative assumed throughput -
// easing toward, but never reaching, 100% so it never claims to be done
// before the network call actually resolves. The caller snaps the UI to
// 100% itself once the real upload finishes.
const ASSUMED_UPLOAD_BYTES_PER_SECOND = 190 * 1024; // ~1.5 Mbps
const MIN_ESTIMATED_SECONDS = 3;
const MAX_SIMULATED_PROGRESS = 92;
const TICK_MS = 200;

export function useSimulatedUploadProgress(
  active: boolean,
  fileSizeBytes: number | null | undefined,
  attempt: number,
) {
  const [progress, setProgress] = useState(0);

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
    // `attempt` isn't read, but bumping it on each retry restarts this
    // effect so the estimate begins again from a fresh elapsed time.
  }, [active, fileSizeBytes, attempt]);

  // Inactive (not uploading) always reads as 0, regardless of whatever
  // value a previous attempt's interval left behind.
  return active ? progress : 0;
}
