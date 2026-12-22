# Antigravity quota (experimental)

Use a trusted, signed-in Antigravity CLI **v1.5.22 or later**. Google's [usage guide](https://antigravity.google/docs/cli/commands/usage/) documents `agy usage --json` for checking quota without an interactive session. Gemini API key sign-in does not support this command. Some managed accounts have no quota bars. The CLI handles authentication; never share its raw output or credentials. [CLI issue #2169](https://github.com/google-antigravity/antigravity-cli/issues/2169) reports that some versions also start configured plugins and MCP servers during quota checks.

Google documents the command and [headless status fields](https://antigravity.google/docs/cli/headless/), but not a stable bucket schema. This parser is based on [a v1.5.25 report in Google's tracker](https://github.com/google-antigravity/antigravity-cli/issues/2278) and public captures for [starter](https://github.com/MediaPublishing/token-monitor/blob/d4e3611a1808cbccfa6eb18c9a20ab1990eb95dc/Tests/TokenMonitorCoreTests/Fixtures/antigravity-usage-starter.json) and [Ultra](https://github.com/MediaPublishing/token-monitor/blob/d4e3611a1808cbccfa6eb18c9a20ab1990eb95dc/Tests/TokenMonitorCoreTests/Fixtures/antigravity-usage-ultra.json) accounts. Tests use synthetic data, not a live account.

## Supported output

A shortened synthetic example showing **25% used**:

```json
{
  "status": "SUCCESS",
  "num_turns": 0,
  "command": {
    "name": "usage",
    "data": {
      "groups": [{
        "name": "Gemini Models",
        "buckets": [{
          "id": "gemini-5h",
          "window": "5h",
          "remaining_fraction": 0.75,
          "reset_time": "2030-06-01T11:00:00Z"
        }]
      }]
    }
  }
}
```

- Only a successful `usage` object is accepted. Errors, nonzero turns, arrays, text summaries and streaming events are not parsed as quota.
- `gemini-5h` and `gemini-weekly` are labeled **Gemini**; `3p-5h` and `3p-weekly` are **Claude/GPT**. The matching `window` must be `5h` (300 minutes) or `weekly` (10,080 minutes). No names, descriptions, IDs or other CLI strings are copied into the snapshot.
- Only numeric `remaining_fraction` values from 0 to 1 produce percentages. Unknown IDs, counts without fractions and disabled buckets are skipped. A disabled five-hour bucket can still report 100% remaining when the weekly limit is exhausted. [Empty groups](https://github.com/pingdotgg/t3code/issues/57424) or no applicable quotas mean `missing`, not zero usage.
- `reset_time` must be a UTC timestamp with whole seconds as above. At exactly 100% remaining, an [omitted reset](https://github.com/soliscode/sunbeam/issues/252) or [Unix epoch sentinel](https://github.com/CorentinLumineau/blackhole/issues/1714) means no countdown. Reset and check times are stored in milliseconds. Past or due windows are dropped; if none remain because of this, the snapshot is `expired`.
- Malformed active readings, duplicate supported IDs or mixed pools in a group make the result `unavailable`. The parser never infers percentages from counts, credits, reset intervals or display text.
