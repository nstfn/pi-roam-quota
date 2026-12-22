import { arr, int, lit, nul, num, obj, oneOf, Server, type Static, str, union } from "@earendil-works/pi-roam/v1";
import { quotaPlugin } from "./plugin.ts";

export const Source = oneOf("codex", "claude", "antigravity");
export type Source = Static<typeof Source>;
const WindowReading = obj({
	label: str({ max: 80 }),
	minutes: union([int({ min: 1 }), nul()]),
	used: num({ min: 0, max: 100 }),
	reset: union([int({ min: 1 }), nul()]),
});
export type WindowReading = Static<typeof WindowReading>;
const Snapshot = union([
	obj({ kind: oneOf("loading", "unavailable", "missing", "expired", "setup") }),
	obj({ kind: lit("ready"), windows: arr(WindowReading, { min: 1, max: 32 }), checked: int({ min: 1 }) }),
]);
export type Snapshot = Static<typeof Snapshot>;
export const Quota = quotaPlugin.remote("usage", {
	version: 1,
	params: { source: Source },
	hostAddress: () => Server(),
	admission: obj({}),
	state: { snapshot: Snapshot },
});
