import type { Snapshot, WindowReading } from "../contract.ts";

function record(input: unknown) {
	return input !== null && typeof input === "object" ? (input as Record<string, unknown>) : undefined;
}

// Only the Codex bucket. The primary window may be a week rather than five hours.
export function parseCodex(result: unknown, now = Date.now()): Snapshot {
	const body = record(result);
	const limits = record(record(body?.rateLimitsByLimitId)?.codex ?? body?.rateLimits);
	if (!limits || (limits.limitId != null && limits.limitId !== "codex")) return { kind: "missing" };
	const windows: WindowReading[] = [];
	for (const raw of [limits.primary, limits.secondary]) {
		const item = record(raw);
		if (!item) continue;
		const { usedPercent: used, windowDurationMins: minutes, resetsAt: seconds } = item;
		if (typeof used !== "number" || !Number.isFinite(used) || used < 0 || used > 100) continue;
		if (minutes != null && (typeof minutes !== "number" || !Number.isSafeInteger(minutes) || minutes <= 0)) continue;
		if (
			seconds != null &&
			(typeof seconds !== "number" || !Number.isSafeInteger(seconds) || seconds <= 0 || seconds > 8640000000000)
		)
			continue;
		const reset = seconds == null ? null : seconds * 1000;
		if (reset !== null && reset <= now) continue;
		windows.push({ label: "", minutes: minutes ?? null, used, reset });
	}
	return windows.length ? { kind: "ready", windows, checked: now } : { kind: "missing" };
}
