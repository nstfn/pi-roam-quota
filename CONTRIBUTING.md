# Contributing

Use Node.js 26.15.1 or later and npm. Local checks do not require provider credentials.

```sh
npm ci --ignore-scripts
npm run format
npm run check
npm test
npm run test:page
npm pack --dry-run
```

On macOS or Linux, run `bash scripts/smoke.sh` to install the packed source on an isolated Pi. For manual testing, use a disposable Pi with `pi-roam --dir /path/to/temporary-pi` and install the absolute path of a separate clean checkout (not a parent of the running Pi executable). Do not share the owner sign-in link. A watched directory needs Apply after edits. Stop that Pi with `pi-roam stop --dir /path/to/temporary-pi`.

## Changes

- `contract.ts` defines the remote wire format. Keep times in epoch **milliseconds**, consumption in **0–100 percent**, and window durations in minutes. Preserve unknown reset times. Never turn missing readings into zero.
- `providers/` contains the CLI runner and source adapters. Require a supported read-only interface and cite its documentation. No scraping browser sessions, extracting OAuth tokens or generating model responses. Keep external commands fixed and bounded.
- `server.ts` controls polling and owner admission. `web.tsx` resolves the connection, handles preferences and renders the footer. `view.ts` contains pure selection and formatting rules.
- Add synthetic input cases for invalid units, absent windows, expiry, auth failures and unexpected fields. Do not commit raw CLI output, secrets, account names, device paths or real customer screenshots.
- Describe the user-visible behavior and test evidence in pull requests. Include a light and dark preview for changes to the meter.

## Releases

Keep package.json and plugin.json versions aligned, update the changelog and pinned documentation links, and run CI. Verify the clean packaged file list. Tag the tested commit, test installation using the pinned Git source on an isolated Pi, and attach the standalone Claude helper, npm tarball and checksums to the release. Publish on npm only from an authorized account for the configured scope. See the [Pi Roam plugin guide](https://github.com/earendil-works/pi/blob/main/apps/roam/docs/writing-plugins.md).
