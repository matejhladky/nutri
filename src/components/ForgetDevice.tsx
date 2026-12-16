"use client";
import { useEffect } from "react";

/**
 * Maintenance: forgets everything the app keeps in this browser (queued answers, the open study session, practice
 * ticks — all `nutri.*` keys), so nothing from before a data reset is sent or shown again once the app reopens.
 */
export function ForgetDevice() {
  useEffect(() => {
    try {
      for (const k of Object.keys(localStorage)) if (k.startsWith("nutri.")) localStorage.removeItem(k);
    } catch {
      /* storage unavailable */
    }
  }, []);
  return null;
}
