# Security

Report vulnerabilities privately through [GitHub private vulnerability reporting](https://github.com/nstfn/pi-roam-quota/security/advisories/new). Do not post tokens, raw status-line input, command output, account identifiers or owner links in public issues. Only the latest release is maintained.

## Trust boundaries

- Pi Roam plugins are trusted code. Review the version you install and prefer a tag or exact commit. The server-side interface is owner-only. Every owner of a shared Pi can request the quota of its local CLI accounts. Browser preferences are not a security boundary.
- The server executes local CLIs with its own OS user and environment. These programs, their PATH entries, settings, plugins, and any MCP servers they launch must be trusted. The browser only chooses a predefined source. The plugin does not accept a path, shell command, account secret, or working directory from a conversation.
- The plugin only exposes filtered readings. Provider CLIs may manage credentials, network requests and logs independently. The Claude helper sees the full status-line payload, writes only quota fields to the local cache, and can pass input to an existing trusted renderer when explicitly requested. Remove the cache after changing accounts.
- A stale reading cannot establish whether a request would be allowed or charged. This plugin is not a spending cap or billing control.
