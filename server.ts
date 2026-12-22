import { defineFacet, sleep } from "@earendil-works/pi-roam/v1";
import { admitOwner } from "@earendil-works/pi-roam/v1/server";
import { Quota, type Snapshot, type Source } from "./contract.ts";
import { readClaude } from "./providers/claude.ts";
import { readCli } from "./providers/cli.ts";

async function sample(source: Source, signal?: AbortSignal): Promise<Snapshot> {
	switch (source) {
		case "codex":
			return readCli("codex", signal);
		case "antigravity":
			return readCli("agy", signal);
		case "claude":
			return readClaude();
		default:
			return { kind: "unavailable" };
	}
}

export function nextDelay(source: Source, s: Snapshot, failures: number, now = Date.now()) {
	if (s.kind === "unavailable") return Math.min(900000, 60000 * 2 ** Math.min(4, Math.max(0, failures - 1)));
	const interval = source === "claude" ? 30000 : 300000;
	if (s.kind !== "ready") return interval;
	return Math.min(interval, ...s.windows.map((w) => (w.reset && w.reset > now ? w.reset - now + 1000 : interval)));
}

// A held object belongs to an admitted owner and a fixed source, not a session.
// Pi ends its live context when the last reference is released.
export default defineFacet((host) => {
	host.serve(
		Quota,
		({ source }, _principal, _admitted, self) => {
			const snapshot = self.writable<Snapshot>({ kind: "loading" });
			self.onLive(async (ctx) => {
				let failures = 0;
				while (!ctx.abortSignal?.aborted) {
					const value = await sample(source, ctx.abortSignal).catch(() => ({ kind: "unavailable" }) as const);
					if (ctx.abortSignal?.aborted) return;
					failures = value.kind === "unavailable" ? failures + 1 : 0;
					snapshot.set(value);
					await sleep(nextDelay(source, value, failures), ctx);
				}
			});
			return { snapshot: self.derive([snapshot], ([s]) => s) };
		},
		{ admit: admitOwner },
	);
});
