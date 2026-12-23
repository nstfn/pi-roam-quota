# Changelog

## [0.2.0] - 2026-12-23

- Follow Pi Roam's language setting, even while the meter is open. Use native Elanor buttons and meters, with the same **Used** and **Remaining** options.
- Identify provider kinds through the Pi SDK and preserve opt-in per connection. No new sources or permissions.
- Expire Claude Code readings independently. An old weekly reading no longer hides a fresh five-hour one. The optional helper is unchanged.
- For plugin developers: the `usage` remote contract is now **v2** (optional per-window observation time). Update consumers of the exported contract together. Browser preference keys and schemas are unchanged.
- Add native lifecycle, permission, hot-swap and browser tests, contribution templates and a guide to writing adapters.

## [0.1.2] - 2026-12-22

- In **Remaining** mode the composer meter now empties from left to right. The colored portion stays anchored to the right as quota is consumed. **Used** mode is unchanged.

## [0.1.1] - 2026-12-22

- Replace the ambiguous footer checkbox with **Used** and **Remaining** buttons. Each previews the percentage for the selected window. The existing display preference is preserved.
- Clarify the French labels for remaining quota and reset times.

## [0.1.0] - 2026-12-22

Initial public release.

- Owner-only composer meter, with opt-in per provider connection.
- Codex quota reads, optional Claude Code status-line bridge (beta), and Antigravity CLI support (experimental).
- Weekly, five-hour and most-used views, reset countdowns, English/French labels and light/dark styling.
