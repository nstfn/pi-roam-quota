import type { Snapshot, WindowReading } from "../contract.ts";

// Fixed display order and labels. Never forward the CLI's free-form strings.
const limits = [
	{ id: "gemini-5h", label: "Gemini", window: "5h", minutes: 300 },
	{ id: "gemini-weekly", label: "Gemini", window: "weekly", minutes: 10080 },
	{ id: "3p-5h", label: "Claude/GPT", window: "5h", minutes: 300 },
	{ id: "3p-weekly", label: "Claude/GPT", window: "weekly", minutes: 10080 },
];

function record(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function resetTime(value: unknown, remaining: number): number | null | undefined {
	// Unused windows can have no countdown or the Unix epoch sentinel.
	if (remaining === 1 && (value === undefined || value === "1970-01-01T00:00:00Z")) return null;
	if (typeof value !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(value)) return;
	const ms = Date.parse(value);
	// Reject JS date normalization, e.g. February 31 or 24:00.
	if (ms > 0 && new Date(ms).toISOString() === value.replace("Z", ".000Z")) return ms;
}

/** Parse only the structured result of `agy usage --json`; see docs/antigravity.md. */
export function parseAntigravity(input: unknown, now = Date.now()): Snapshot {
	if (
		!Number.isSafeInteger(now) ||
		now <= 0 ||
		!record(input) ||
		input.status !== "SUCCESS" ||
		input.error !== undefined ||
		(input.num_turns !== undefined && input.num_turns !== 0) ||
		!record(input.command) ||
		input.command.name !== "usage" ||
		!record(input.command.data) ||
		!Array.isArray(input.command.data.groups)
	)
		return { kind: "unavailable" };

	const seen = new Set<string>();
	const readings = new Map<string, WindowReading>();
	let expired = false;
	for (const group of input.command.data.groups) {
		if (!record(group) || !Array.isArray(group.buckets)) return { kind: "unavailable" };
		let groupLabel: string | undefined;
		for (const bucket of group.buckets) {
			if (!record(bucket) || typeof bucket.id !== "string") return { kind: "unavailable" };
			const limit = limits.find(({ id }) => id === bucket.id);
			if (!limit) continue;
			if (
				seen.has(limit.id) ||
				bucket.window !== limit.window ||
				(groupLabel !== undefined && groupLabel !== limit.label) ||
				(bucket.disabled !== undefined && typeof bucket.disabled !== "boolean")
			)
				return { kind: "unavailable" };
			groupLabel = limit.label;
			seen.add(limit.id);
			if (bucket.disabled) continue;

			const remaining = bucket.remaining_fraction;
			if (remaining === undefined && typeof bucket.remaining_amount === "number") continue;
			if (typeof remaining !== "number" || !Number.isFinite(remaining) || remaining < 0 || remaining > 1)
				return { kind: "unavailable" };
			const reset = resetTime(bucket.reset_time, remaining);
			if (reset === undefined) return { kind: "unavailable" };
			if (reset !== null && reset <= now) {
				expired = true;
				continue;
			}
			readings.set(limit.id, { label: limit.label, minutes: limit.minutes, used: 100 - remaining * 100, reset });
		}
	}
	if (!readings.size) return { kind: expired ? "expired" : "missing" };
	const windows = limits.flatMap(({ id }) => readings.get(id) ?? []);
	return { kind: "ready", checked: now, windows };
}
