"use client";

import { useEffect } from "react";

/**
 * Warns before a refresh/close/tab-navigation while `active` is true, via
 * the browser's own native confirmation prompt - the only thing that can
 * actually stop it, not just a warning label in the page. Intended for any
 * in-flight mutation whose loss the user would regret (e.g. a multi-step
 * form submission that includes an upload) - key it on a flag that covers
 * the FULL operation, not just one sub-step of it, or the window where the
 * flag is already false but the operation is still finishing stays
 * unprotected.
 */
export function useBeforeUnloadGuard(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [active]);
}
