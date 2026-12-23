#!/usr/bin/env bash
# Package the tag's source without installing or running package lifecycle scripts.
set -euo pipefail
[[ "${VERSION:?Set VERSION to the release version}" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]
test "$(node -p "require('./package.json').version")" = "$VERSION"
test "$(node -p "require('./plugin.json').version")" = "$VERSION"
mkdir release
npm pack --ignore-scripts --pack-destination release
cp scripts/claude-statusline.mjs release/
awk -v heading="[$VERSION]" '
  /^## / { if (inside) exit; inside = ($2 == heading); next }
  inside { print }
' CHANGELOG.md > release/notes.md
grep -q '[^[:space:]]' release/notes.md
cat >> release/notes.md <<EOF

In **Plugins → Add plugin**, paste \`git:github.com/nstfn/pi-roam-quota@v$VERSION\`.
If pinned to an earlier tag, remove that source first.

[Setup](https://github.com/nstfn/pi-roam-quota/blob/v$VERSION/README.md) · [Guide en français](https://github.com/nstfn/pi-roam-quota/blob/v$VERSION/docs/fr.md)
EOF
cd release
shasum -a 256 *.tgz claude-statusline.mjs > SHA256SUMS
shasum -a 256 -c SHA256SUMS
