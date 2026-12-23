import type { Snapshot, Source, WindowReading } from "./contract.ts";

export const names = { codex: "Codex", claude: "Claude", antigravity: "Antigravity" } as const;
export type Selection = Source | "off";
export type Period = "week" | "short" | "highest";

export function suggestion(type: string): Source | undefined {
	switch (type) {
		case "openai":
		case "openai-codex":
			return "codex";
		case "anthropic":
			return "claude";
		case "google":
		case "google-ai-ultra":
			return "antigravity";
		default:
			return undefined;
	}
}

export function remaining(ms: number, fr: boolean) {
	const minutes = Math.ceil(ms / 60000);
	const days = Math.floor(minutes / 1440);
	const hours = Math.floor(minutes / 60) % 24;
	return [days && `${days} ${fr ? "j" : "d"}`, hours && `${hours} h`, minutes % 60 && `${minutes % 60} min`]
		.filter(Boolean)
		.join(" ");
}

export function current(snapshot: Snapshot, source: Source, now: number): Snapshot {
	if (snapshot.kind !== "ready") return snapshot;
	const ttl = source === "claude" ? 86_400_000 : 600_000;
	const observed = (w: WindowReading) => w.checked ?? snapshot.checked;
	const windows = snapshot.windows.filter((w) => (w.reset === null || w.reset > now) && now - observed(w) < ttl);
	if (!windows.length) return { kind: "expired" };
	return { ...snapshot, windows, checked: Math.min(...windows.map(observed)) };
}

export function choose(windows: WindowReading[], period: Period) {
	const minutes = period === "week" ? 10080 : period === "short" ? 300 : undefined;
	const matching = windows.filter((w) => w.minutes === minutes);
	const candidates = matching.length ? matching : windows;
	return candidates.reduce<WindowReading | undefined>(
		(best, w) => (!best || w.used > best.used ? w : best),
		undefined,
	);
}
export function level(used: number) {
	return used >= 95 ? "critical" : used >= 80 ? "warning" : "normal";
}
