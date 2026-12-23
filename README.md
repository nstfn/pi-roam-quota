# Pi Roam Quota

[![CI](https://github.com/nstfn/pi-roam-quota/actions/workflows/ci.yml/badge.svg)](https://github.com/nstfn/pi-roam-quota/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/nstfn/pi-roam-quota)](https://github.com/nstfn/pi-roam-quota/releases)
[Français](docs/fr.md) · [Architecture](docs/architecture.md) · [Contributing](CONTRIBUTING.md) · [Code of conduct](CODE_OF_CONDUCT.md) · [Security](SECURITY.md) · [MIT](LICENSE)

See your subscription usage next to the model picker in [Pi Roam](https://github.com/earendil-works/pi/tree/main/apps/roam). Click the meter for the remaining percentage, local reset time, countdown and last observation. Choose a weekly, five-hour or most-used window, then select **Used** or **Remaining**. Both buttons preview the percentage for that window. The meter fills from left to right in **Used** mode and empties from left to right in **Remaining** mode. The meter changes color at 80% and 95% **used**.

<p>
  <img src="docs/light.png" width="320" alt="Light theme: Codex quota with distinct 5-hour and weekly windows">
  <img src="docs/dark.png" width="320" alt="Dark theme: the same quota and reset controls">
</p>

*Component previews with synthetic readings. The source is a local CLI on the Pi server, not a token counter or an API billing estimate.*

## Install

**Upgrading from v0.1.x?** Remove the old pinned Git source in **Plugins**, then add the new one. The plugin keeps the same preference keys. The optional Claude Code helper has not changed.

In **Plugins → Add plugin**, paste the version-pinned source:

```text
git:github.com/nstfn/pi-roam-quota@v0.2.0
```

Or, with your Pi server running:

```sh
pi-roam plugin install git:github.com/nstfn/pi-roam-quota@v0.2.0
```

Open a session as a Pi **owner**. Select a supported built-in provider, click **Quota** in the composer footer, check the source, then choose **Enable local …**. Preferences are stored per person and browser. The opt-in follows the Pi connection and its sign-in method, not the model's name. Other connections start disabled. To stop monitoring, click the meter and choose **Disconnect meter**.

> **Check the account.** The CLI may use a different account from Pi Roam. This plugin cannot verify that they match. Switching accounts inside a CLI changes what you see for every linked connection on that Pi. If Pi uses an API key, the meter still refers to the separate local subscription.

## Sources

| Pi connection | Source on the server | Coverage |
| --- | --- | --- |
| OpenAI / OpenAI Codex | [Codex CLI](https://developers.openai.com/codex/app-server/) signed in with ChatGPT | Live, checked with CLI 0.179.0. Reads the Codex bucket, not other products or an API budget. |
| Anthropic | [Claude Code status line](docs/claude.md) | Beta. Requires the optional helper. Updates only after Claude Code supplies quota data; using Pi alone will not refresh it. |
| Google | [Antigravity CLI](docs/antigravity.md) ≥ 1.5.22, signed in with an eligible account | Experimental, fixture-tested. Reads Antigravity model groups, **not** Gemini API key usage or the Gemini app. Some CLI versions may start configured MCP servers. |

Only reported windows are shown. If several groups share the selected duration, the footer shows the most consumed one. If the requested duration is missing, it falls back to the most consumed available window. Hover or open the meter for details. An unavailable or expired reading is **not** zero. English and French follow Pi Roam’s language setting.

### Setup and troubleshooting

- Install CLIs on the machine **running the Pi server**, not just in a remote workspace or on the browser device. Use trusted binaries and configuration. No CLI is installed by this plugin.
- Check `codex login status` or `agy usage --json` as the server user. Do not share the output. If the desktop app has a different PATH, set `PI_QUOTA_CODEX_BIN` or `PI_QUOTA_AGY_BIN` to an absolute executable path in the server environment and restart Pi. On Windows use a native `.exe`, not a shell shim.
- [Claude setup](docs/claude.md) includes the helper, how to keep an existing renderer and how to uninstall it. Only use it with a trusted renderer.
- No button? Check owner access, the provider's sign-in and that a supported model is selected in a session. Custom gateways and unsupported providers intentionally show nothing. If migrating from a local prototype, turn it off to avoid duplicate gauges.
- The Git source above stays on v0.2.0. Use **Plugins** to switch off or remove the plugin; remove the optional Claude helper separately.

## Privacy and compatibility

The server runs fixed commands without a shell in the server user's home. Codex uses `account/rateLimits/read`; Antigravity uses `agy usage --json`. Neither adapter asks a model to generate text. The CLIs handle authentication and may contact their providers. No plugin telemetry, raw output logging, account IDs, or API tokens are included in quota snapshots. The Claude helper writes a local, filtered cache.

Quota reads are restricted to **Pi owners** on the server. All owners share access to the same server-side CLI accounts. Browser opt-in controls the UI, not isolation between owners. Use on a personal Pi or with mutually trusted owners. [Security model](SECURITY.md).

While a meter is held, CLI reads are normally five minutes apart with an earlier check near reset. The Claude cache is read every 30 seconds. Errors back off up to 15 minutes. CLI readings expire after 10 minutes without an update; Claude measurements after 24 hours without a change or at reset, whichever comes first.

Built against the Pi Roam v1 plugin API. Development uses Pi Roam 1.11.0 and Node.js 26.15.1. The minimum supported Pi Roam version is 1.10.0. No bundled runtime dependencies; the host supplies Pi Roam, React and the UI kit. [Contribute or run tests](CONTRIBUTING.md).

Independent community plugin. Not affiliated with or endorsed by Earendil, OpenAI, Anthropic or Google.
