/**
 * The running release, e.g. "Version 1.1.0 · build a1b2c3d · 9 Dec 2026".
 * Values are fixed at build time (next.config.mjs), so this is safe anywhere.
 */
export function AppVersion({ className }: { className?: string }) {
  const release = process.env.NEXT_PUBLIC_RELEASE_VERSION;
  if (!release) return null;
  const commit = process.env.NEXT_PUBLIC_BUILD_COMMIT;
  const builtAt = process.env.NEXT_PUBLIC_BUILT_AT;
  const date = builtAt
    ? new Date(builtAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
    : null;
  return (
    <p className={className}>
      Version {release}
      {commit ? ` · build ${commit}` : ""}
      {date ? ` · ${date}` : ""}
    </p>
  );
}
