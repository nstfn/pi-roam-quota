# How the quota meter works

A Pi connection selects a **source**, not an account. The source reads the subscription visible to the Pi server’s OS user. It cannot verify that this is the account signed in to Pi, and it does not measure API spending. All owners of the same Pi can read the same local sources. See the [security model](../SECURITY.md).

## From connection to footer

1. **Resolve the connection.** [web.tsx](../web.tsx) registers a composer footer part. For an owner in a conversation it follows `ConversationChoice` to the selected provider, checks the built-in provider kind against the Pi SDK and reads its sign-in status. Model names and display names do not select a source. Unsupported or signed-out connections show no meter.
2. **Opt in.** Versioned page slots remember the binding and preferred period by connection and sign-in method. The used/remaining preference is shared across connections. Until enabled, the footer does not hold the `Quota` remote. Opt-in is a UI preference, not access control.
3. **Read on the server.** [contract.ts](../contract.ts) accepts only a predefined `source`. [server.ts](../server.ts) enforces `admitOwner` and starts polling while the remote is held. Releasing the last hold cancels the live context, including any running CLI read. Neither the conversation nor the browser supplies a command, path or credentials.
4. **Render the snapshot.** [view.ts](../view.ts) drops expired windows and chooses the most used window of the requested duration, falling back to the most used overall. Warning colors always reflect usage, even in remaining mode. [figure.tsx](../figure.tsx) renders the footer and popover with Elanor’s `Button` and `Meter` controls. The page registers the English/French catalog in [messages.ts](../messages.ts) through `Translations` and reads Pi’s language setting with `useMessages`.

## Sources and freshness

| Built-in provider | Source on the Pi server | Normal poll | Maximum age |
| --- | --- | --- | --- |
| OpenAI / OpenAI Codex | [Codex](../providers/codex.ts): `codex app-server`, `account/rateLimits/read`, Codex bucket only | 5 min | 10 min |
| Anthropic | [Claude Code](claude.md) (beta): optional status-line helper writes a filtered cache; the server only reads it | 30 s | 24 h |
| Google | [Antigravity](antigravity.md) (experimental): `agy usage --json`, known model groups only | 5 min | 10 min |

A known reset can bring the next poll forward. `unavailable` retries back off to 15 minutes. A window expires at reset or at its age limit, whichever comes first. Claude windows can have different observation times: an old weekly reading must not hide a fresh five-hour reading. Polling the cache does not refresh either observation.

## Adding an adapter

1. **Establish the source.** Cite a documented, read-only interface and identify the eligible accounts, units and supported CLI versions. Do not scrape sessions, extract tokens or send a prompt. Document any side effects such as starting MCP servers.
2. **Normalize the data.** Add a reader or parser in `providers/`. Treat input as unknown and return only a `Snapshot`. A `ready` snapshot has 1–32 windows with fixed labels. For example, a five-hour window with a remaining fraction of `0.75` and no known reset becomes `{ label: "", minutes: 300, used: 25, reset: null }`. Validate `used` as 0–100 percent; preserve unknown durations and resets as `null`. Never copy account details, free-form output or errors into the snapshot.
3. **Preserve observation times.** Use epoch milliseconds for `reset` and `checked`. Set `snapshot.checked` to the observation time. For independently sampled windows, set `window.checked` on each and use the oldest visible observation for the snapshot.
4. **Handle gaps explicitly.** Use `setup` for a missing prerequisite, `unavailable` for a failed read, `missing` for no compatible quota and `expired` for stale data. The server starts at `loading`. Never substitute zero for missing usage.
5. **Connect the server.** Extend `Source` in the contract. Add server dispatch and polling in `server.ts` and expiry rules in `view.ts`. For a CLI, extend [providers/cli.ts](../providers/cli.ts) with fixed arguments, no shell, bounded output and runtime, and abort handling.
6. **Connect the page.** Extend the binding slot schema in `web.tsx`. Update `suggestion` and `names` in `view.ts`; the page filters the SDK’s `BUILT_IN_PROVIDERS` using `suggestion`. Add setup and error messages in both languages.
7. **Verify with synthetic data.** Cover zero, missing and malformed fields, unit conversion, reset and age boundaries, authentication failures and extra private fields. Test opt-in, unsupported connections and disconnect. Update the source table and setup instructions with coverage limits.

## Checks

Follow [Contributing](../CONTRIBUTING.md) for setup. Keep live provider accounts out of tests.

- `npm run check` checks types, style and the plugin.
- `npm test` runs adapter and selection tests, including independent Claude expiry. `test/lifecycle.test.ts` uses a real Pi test server with fake readers to check owner admission, non-owner refusal, cancellation on last release and Apply during an active read.
- `test/messages.test.ts` runs under `npm test`. Its local `checkCatalog` helper renders every message in both locales through Pi’s public API.
- `npm run test:page` exercises the footer with Pi page stand-ins. Switching between two Codex connections and Claude must not transfer consent; returning to the first connection restores its settings.
- `npm run coverage` measures the unit and page suites. `npm run test:visual` checks the rendered meter. The packed install test (`scripts/smoke.sh`) only checks loading.
