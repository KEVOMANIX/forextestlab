"use client";

import { RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";

const CURRENT_BUILD = process.env.NEXT_PUBLIC_BUILD_VERSION ?? "development";
const CHECK_INTERVAL_MS = 60_000;

interface VersionResponse {
  version?: string;
}

/**
 * Notices a deploy while the tab is open and offers a refresh.
 *
 * A tab from the previous build keeps working for reading, but its buttons
 * call server actions that no longer exist ("Failed to find Server Action"),
 * so a save or send silently does nothing. Reloading on its own would throw
 * away an unsaved replay or a half-written reply, so the person chooses when.
 * The check only works because every build now has its own version string.
 */
export function DeploymentRefresh() {
  const [available, setAvailable] = useState<string | null>(null);

  useEffect(() => {
    if (CURRENT_BUILD === "development") return;
    let stopped = false;
    let checking = false;
    const loadedUrl = new URL(window.location.href);
    if (loadedUrl.searchParams.has("_build")) {
      loadedUrl.searchParams.delete("_build");
      window.history.replaceState(null, "", loadedUrl.toString());
    }

    const check = async () => {
      if (stopped || checking || document.visibilityState === "hidden") return;
      checking = true;
      try {
        const response = await fetch(`/api/version?t=${Date.now()}`, {
          cache: "no-store",
          headers: { "Cache-Control": "no-cache" },
        });
        if (!response.ok) return;
        const data = (await response.json()) as VersionResponse;
        if (data.version && data.version !== CURRENT_BUILD) setAvailable(data.version);
      } catch {
        // Losing the update check must never interrupt an active replay.
      } finally {
        checking = false;
      }
    };

    const onVisible = () => {
      if (document.visibilityState === "visible") void check();
    };
    const timer = window.setInterval(() => void check(), CHECK_INTERVAL_MS);
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", onVisible);
    void check();

    return () => {
      stopped = true;
      window.clearInterval(timer);
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  if (!available) return null;

  const reload = () => {
    // The query string keeps the next document request from reusing HTML
    // cached from the previous deployment.
    const next = new URL(window.location.href);
    next.searchParams.set("_build", available);
    window.location.replace(next.toString());
  };

  return (
    <div
      role="status"
      className="fixed bottom-4 left-1/2 z-[100] flex w-[calc(100%-32px)] max-w-md -translate-x-1/2 items-center gap-3 rounded-xl border border-brand-400/30 bg-[#0b1a22] px-4 py-3 text-[13px] text-white shadow-2xl"
    >
      <span className="min-w-0 flex-1">A new version of ForexTestLab is ready. Refresh to keep saving your work.</span>
      <button
        type="button"
        onClick={reload}
        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-brand-500 px-3 py-1.5 text-xs font-bold text-surface-950 hover:bg-brand-400"
      >
        <RefreshCw size={13} aria-hidden />
        Refresh
      </button>
    </div>
  );
}
