#!/usr/bin/env bash
# Production deploy for the Lightsail server, with versioned releases.
#
#   scripts/deploy.sh            pull, build into the idle folder, switch, verify
#   scripts/deploy.sh rollback   switch back to the previous build (no rebuild)
#   scripts/deploy.sh status     the live version and recent releases
#
# The running server reads its build from one folder (.next-a or .next-b)
# while the next build is written to the other, so building never pulls files
# out from under live requests ("Failed to load chunk"). The previous build
# stays on disk, which is what makes rollback instant. The folder in use is
# set by .deploy/slot.env, which the systemd drop-in slot.conf loads.
set -euo pipefail

cd "$(dirname "$0")/.."
STATE=.deploy
mkdir -p "$STATE"
SERVICE=forextestlab
BRANCH=aws-lightsail
URL=http://127.0.0.1:3000/api/version

# Public pages are cached at Cloudflare; a release must clear them so no one
# gets HTML that points at the previous build's files. Needs a purge-only token
# in .deploy/cloudflare.env (CLOUDFLARE_ZONE_ID, CLOUDFLARE_PURGE_TOKEN).
purge_cdn() {
  [ -f "$STATE/cloudflare.env" ] || return 0
  # shellcheck disable=SC1091
  . "$STATE/cloudflare.env"
  if curl -fsS -X POST "https://api.cloudflare.com/client/v4/zones/$CLOUDFLARE_ZONE_ID/purge_cache"       -H "Authorization: Bearer $CLOUDFLARE_PURGE_TOKEN" -H "Content-Type: application/json"       --data '{"purge_everything":true}' >/dev/null; then
    echo "Cloudflare cache cleared"
  else
    echo "Warning: Cloudflare cache purge failed"
  fi
}

active_slot() { sed -n 's/^NEXT_DIST_DIR=//p' "$STATE/slot.env" 2>/dev/null || true; }
live_version() { curl -fsS --max-time 5 "$URL" 2>/dev/null | sed -n 's/.*"version":"\([^"]*\)".*/\1/p'; }

switch_to() {
  local slot="$1" expected="$2"
  echo "NEXT_DIST_DIR=$slot" > "$STATE/slot.env"
  sudo systemctl restart "$SERVICE"
  for _ in $(seq 1 45); do
    sleep 1
    if [ "$(live_version)" = "$expected" ]; then return 0; fi
  done
  return 1
}

case "${1:-deploy}" in
  status)
    echo "live: $(live_version) from $(active_slot || echo .next)"
    echo "previous: $(cat "$STATE/previous" 2>/dev/null || echo none)"
    tail -n 10 "$STATE/releases.log" 2>/dev/null || true
    ;;

  rollback)
    prev="$(cat "$STATE/previous" 2>/dev/null || true)"
    [ -n "$prev" ] || { echo "No previous build to roll back to."; exit 1; }
    slot="${prev%% *}"; version="${prev#* }"
    [ -d "$slot" ] || { echo "Previous build folder $slot is gone."; exit 1; }
    current="$(active_slot)"; current_version="$(live_version)"
    if switch_to "$slot" "$version"; then
      echo "$current $current_version" > "$STATE/previous"
      echo "$(date -u +%FT%TZ) rollback $version $slot" >> "$STATE/releases.log"
      purge_cdn
      echo "Rolled back to $version"
    else
      echo "Rollback did not come up as $version; check: journalctl -u $SERVICE -n 50"; exit 1
    fi
    ;;

  deploy)
    before="$(git rev-parse HEAD)"
    git pull -q --ff-only origin "$BRANCH"
    after="$(git rev-parse HEAD)"
    # Only real dependency changes count: a release bump edits the lockfile's
    # own version too, and reinstalling for that is wasted work on a live box.
    deps_of() { git show "$1:package-lock.json" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const l=JSON.parse(s);const p={...l.packages};if(p[""])p[""]={...p[""],version:0};process.stdout.write(JSON.stringify(p))})' | sha1sum; }
    if [ "$(deps_of "$before")" != "$(deps_of "$after")" ]; then
      echo "Dependencies changed: npm ci"
      npm ci --no-audit --no-fund >/tmp/npm-ci.log 2>&1
    fi
    if ! git diff --quiet "$before" "$after" -- prisma/migrations; then
      echo "Applying database migrations"
      npx prisma migrate deploy
    fi
    npx prisma generate >/dev/null

    current="$(active_slot)"
    if [ "$current" = ".next-a" ]; then target=.next-b; else target=.next-a; fi
    version="$(node -p "require('./package.json').version")+$(git rev-parse --short=7 HEAD)"
    echo "Building $version into $target (live stays on ${current:-.next})"
    rm -rf "$target"
    # tsconfig includes every build folder's generated route types. The other
    # folders describe older releases, so a removed route would fail this build's
    # type check. Those files are only for type checking; the server never reads them.
    for dir in .next .next-a .next-b; do
      if [ "$dir" != "$target" ] && [ -d "$dir/types" ]; then rm -rf "$dir/types"; fi
    done
    if ! NEXT_DIST_DIR="$target" npm run build >/tmp/build.log 2>&1; then
      echo "Build failed; the live site was not touched. See /tmp/build.log"; exit 1
    fi

    current_version="$(live_version)"
    if switch_to "$target" "$version"; then
      echo "${current:-.next} $current_version" > "$STATE/previous"
      echo "$(date -u +%FT%TZ) deploy $version $target" >> "$STATE/releases.log"
      purge_cdn
      echo "Live: $version"
    else
      echo "New build did not answer as $version; switching back."
      switch_to "${current:-.next}" "$current_version" || true
      exit 1
    fi
    ;;

  *) echo "usage: $0 [deploy|rollback|status]"; exit 2 ;;
esac
