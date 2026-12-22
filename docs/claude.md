# Claude Code quota

This optional integration reads the five-hour and seven-day subscription windows from [Claude Code’s status line JSON](https://code.claude.com/docs/en/statusline#rate-limit-usage). It needs Claude Code and the Pi Roam server to share the same user home. Neither the helper nor the provider reads credentials, contacts an API, or sends a prompt.

## Install the helper

1. Download [claude-statusline.mjs from the v0.1.1 release](https://github.com/nstfn/pi-roam-quota/releases/download/v0.1.1/claude-statusline.mjs). **Review the file before running it**; compare it with the [source at that tag](https://github.com/nstfn/pi-roam-quota/blob/v0.1.1/scripts/claude-statusline.mjs). Save it as `~/.claude/claude-statusline.mjs`. It runs with Node.js alone; no package installation is needed. Make sure `node` is on Claude Code’s PATH.
2. Back up `~/.claude/settings.json`. Merge the following property into the existing JSON object, keeping unrelated settings. **Already have a status line?** Use the pipeline below instead.

```json
{
  "statusLine": {
    "type": "command",
    "command": "node \"$HOME/.claude/claude-statusline.mjs\""
  }
}
```

3. Restart Claude Code and use it normally. The helper is silent: it does not draw a line in Claude Code. The quota appears in Pi Roam after Claude Code supplies the data, typically after the first response in a session. No extra request is necessary.

**Windows:** Save the file in `%USERPROFILE%\.claude`. Claude Code can run the command in Git Bash or PowerShell. Use forward slashes and quote paths, for example `node "C:/Users/Example/.claude/claude-statusline.mjs"` (escape the quotes as `\"` inside JSON). Replace `Example` with your own profile directory. If running under WSL, make sure both programs use the same home.

## Keep an existing status line

Keep your renderer and all its options. In the `command` string, prepend the helper with `--passthrough` and a pipe. For example, if the existing command runs `render.mjs`:

```json
{
  "statusLine": {
    "type": "command",
    "command": "node \"$HOME/.claude/claude-statusline.mjs\" --passthrough | node \"$HOME/.claude/render.mjs\""
  }
}
```

The renderer must read JSON from standard input. **Only use `--passthrough` in a pipeline to a trusted renderer.** It forwards the full original input, which can include paths, session IDs and other private details. The helper refuses to forward directly to a TTY, but Claude Code captures stdout, so using the flag without a renderer could display raw JSON. Do not pipe to a logger or save the raw input.

## What the meter shows

- Claude Code can omit either window. Only `rate_limits.five_hour` and `rate_limits.seven_day` with a valid `used_percentage` and `resets_at` count. API billing, gateway spend limits and context usage are not subscription quotas. A session without applicable data can clear earlier readings.
- The helper atomically replaces `~/.pi-roam-quota/claude.json` with only the used percentages, reset times and local observation times. On Unix it creates a private directory (`0700`) and file (`0600`); on Windows keep the directory private using your profile permissions. All sessions using that home share this single cache.
- Each window expires at reset or after 24 hours without a changed measurement, whichever comes first. Redrawing the same numbers does not refresh them. The reported time is the oldest observation among visible windows. Resets do not imply zero usage; wait for new data from normal activity.
- No cache file? Check the command path, Node.js availability, home directory and write permissions. A corrupt cache can be deleted and recreated by the next status update.

## Remove

Restore the original `statusLine` setting (or remove it if there was none) and restart Claude Code. Then delete `~/.claude/claude-statusline.mjs` and `~/.pi-roam-quota/claude.json`. Removing the Pi Roam plugin alone does not undo the Claude Code setting.
