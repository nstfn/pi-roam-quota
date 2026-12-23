# Contributing

Please follow the [code of conduct](CODE_OF_CONDUCT.md) and [report vulnerabilities privately](SECURITY.md). See the [architecture and adapter guide](docs/architecture.md#adding-an-adapter).

Use Node.js 26.15.1 or later and npm. Local checks do not require provider credentials.

```sh
npm ci --ignore-scripts
npm run format
npm run check
npm test
npm run test:page
npm pack --dry-run
```

Run `npm run coverage` to run both test suites with an 80% line threshold for each measured group: server/adapters/selection and page/catalog. The live-server test uses synthetic readers. The threshold does not cover every line of the shipped package.

For local browser tests, Chrome or Chromium must be installed. `npm run test:visual` uses Chrome by default (or set `CHROME_PATH` to a Chromium executable). It checks meter geometry, clipping and keyboard dismissal in both themes and languages, with screenshots in `coverage/visual/`. On macOS or Linux run `PI_ROAM_BROWSER_TESTS=1 CHROMIUM_BIN="/absolute/path/to/chrome" npm run test:swap` to apply the packed plugin twice on a disposable Pi using the SDK's test provider. These tests do not require your Pi to be running.

On macOS or Linux, run `bash scripts/smoke.sh` to install the packed source on an isolated Pi. For manual testing, use a disposable Pi with `pi-roam --dir /path/to/temporary-pi` and install the absolute path of a separate clean checkout (not a parent of the running Pi executable). Do not share the owner sign-in link. A watched directory needs Apply after edits. Stop that Pi with `pi-roam stop --dir /path/to/temporary-pi`.

## Changes

- `contract.ts` defines the remote wire format. Keep times in epoch **milliseconds**, consumption in **0–100 percent**, and window durations in minutes. Preserve unknown reset times. Never turn missing readings into zero.
- `providers/` contains the CLI runner and source adapters. Require a supported read-only interface and cite its documentation. No scraping browser sessions, extracting OAuth tokens or generating model responses. Keep external commands fixed and bounded.
- `server.ts` controls polling and owner admission. `web.tsx` resolves the connection, handles preferences and registers the footer. `figure.tsx` draws it with Elanor. Update both locales in `messages.ts` together. `view.ts` contains pure selection and formatting rules.
- Add synthetic input cases for invalid units, absent windows, expiry, auth failures and unexpected fields. Do not commit raw CLI output, secrets, account names, device paths or real customer screenshots.
- Describe the user-visible behavior and test evidence in pull requests. Include a light and dark preview for changes to the meter.

## Releases

1. Open a PR against `main`. Align the package, lock, plugin manifest and Codex client versions. Add a `## [version]` entry to [the changelog](CHANGELOG.md) and update all version-pinned install and helper links. Use the Biome version matching the SDK configuration, not an independent major/minor upgrade.
2. After CI and review, merge. From **Actions → Release**, run on `main` with the version number (no `v`). The workflow reruns CI, packs the tested commit, attests the tarball, helper and checksums, and creates the GitHub release. Verify the pinned Git installation on an isolated Pi. To verify a downloaded asset with GitHub CLI:

   ```sh
   gh attestation verify claude-statusline.mjs --repo nstfn/pi-roam-quota --signer-workflow nstfn/pi-roam-quota/.github/workflows/release.yml
   ```

3. npm is a **separate, optional** distribution channel. The scope owner must first establish the package on npm, then configure [trusted publishing](https://docs.npmjs.com/trusted-publishers/) for GitHub Actions, repository `nstfn/pi-roam-quota`, workflow `npm.yml`. Run **Publish verified release to npm** on `main` with the GitHub release version only after authorization. This workflow verifies and publishes the attested tarball, not a rebuild. No long-lived npm token belongs in GitHub or this repository.

See the [Pi Roam plugin guide](https://github.com/earendil-works/pi/blob/main/apps/roam/docs/writing-plugins.md).
