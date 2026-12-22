#!/usr/bin/env bash
# Test only the packed artifact. No provider credentials or browser required.
set -euo pipefail
tmp="$(mktemp -d)"
cli="$PWD/node_modules/.bin/pi-roam"
export PATH="$(dirname "$(node -p process.execPath)"):$PATH"
mkdir "$tmp/home"
export HOME="$tmp/home"
pi() { "$cli" --dir "$tmp/pi" "$@"; }
cleanup() {
  pi stop >/dev/null 2>&1 || true
  rm -rf "$tmp"
}
trap cleanup EXIT
npm pack --silent --pack-destination "$tmp"
tar xzf "$tmp"/*.tgz -C "$tmp"
# Starting Pi emits a private owner link. Never print it in CI.
pi start --port 0 >"$tmp/start.log" 2>&1
pi plugin install "$tmp/package" --yes
pi plugin list --json | node --input-type=module -e '
  import { readFileSync } from "node:fs";
  const list = JSON.parse(readFileSync(0, "utf8"));
  const quota = (list.plugins ?? list).find(p => p.name === "nstfn.quota");
  if (quota?.state !== "loaded") throw new Error("Quota plugin did not load");
  console.log("Quota plugin loaded.");
'
