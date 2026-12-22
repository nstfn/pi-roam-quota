import assert from "node:assert/strict";
import test from "node:test";
import { parseAntigravity } from "../providers/antigravity.ts";

const now = Date.parse("2030-06-01T10:00:00Z");
const weekly = { id: "gemini-weekly", window: "weekly", remaining_fraction: 0.125, reset_time: "2030-06-05T10:00:00Z" };
const short = { id: "gemini-5h", window: "5h", remaining_fraction: 0.75, reset_time: "2030-06-01T11:00:00Z" };
function usage(...groups: unknown[][]) {
	return {
		status: "SUCCESS",
		num_turns: 0,
		response: "private response",
		conversation_id: "private id",
		command: {
			name: "usage",
			data: {
				groups: groups.map((buckets) => ({ name: "private name", description: "private description", buckets })),
			},
		},
	};
}

const weeklyReading = { label: "Gemini", minutes: 10080, used: 87.5, reset: now + 4 * 86400000 };

test("keeps independent pools, converts remaining fractions and emits only fixed labels", () => {
	const input = usage(
		[
			{ ...weekly, id: "3p-weekly", remaining_fraction: 0.25 },
			{ ...short, id: "3p-5h", remaining_fraction: 0.5 },
		],
		[{ ...weekly, name: "private label" }, short],
	);
	assert.deepEqual(parseAntigravity(input, now), {
		kind: "ready",
		checked: now,
		windows: [
			{ label: "Gemini", minutes: 300, used: 25, reset: now + 3600000 },
			weeklyReading,
			{ label: "Claude/GPT", minutes: 300, used: 50, reset: now + 3600000 },
			{ ...weeklyReading, label: "Claude/GPT", used: 75 },
		],
	});
});

test("ignores a disabled 5h bucket even when it reports full availability", () => {
	const input = usage([
		{ ...weekly, remaining_fraction: 0 },
		{ id: "gemini-5h", window: "5h", disabled: true, remaining_fraction: 1 },
	]);
	assert.deepEqual(parseAntigravity(input, now), {
		kind: "ready",
		checked: now,
		windows: [{ ...weeklyReading, used: 100 }],
	});
});

test("unused windows with no countdown do not invent a reset", () => {
	for (const reset_time of [undefined, "1970-01-01T00:00:00Z"]) {
		const input = usage([{ ...weekly, remaining_fraction: 1, reset_time }]);
		assert.deepEqual(parseAntigravity(input, now), {
			kind: "ready",
			checked: now,
			windows: [{ ...weeklyReading, used: 0, reset: null }],
		});
	}
});

test("drops stale readings at the reset boundary without dropping fresh ones", () => {
	const expired = { ...short, reset_time: new Date(now).toISOString().replace(".000", "") };
	assert.deepEqual(parseAntigravity(usage([expired]), now), { kind: "expired" });
	assert.deepEqual(parseAntigravity(usage([expired, weekly]), now), {
		kind: "ready",
		checked: now,
		windows: [weeklyReading],
	});
});

test("empty, count-only, disabled or unsupported quotas yield no percentage", () => {
	for (const input of [
		usage(),
		usage([], []),
		usage([{ ...weekly, disabled: true }]),
		usage([{ ...weekly, id: "private" }]),
		usage([{ id: short.id, window: short.window, remaining_amount: 80 }]),
	]) {
		assert.deepEqual(parseAntigravity(input, now), { kind: "missing" });
	}
});

test("rejects unknown envelopes, errors, model turns and ambiguous groups", () => {
	const valid = usage([weekly]);
	for (const input of [
		null,
		[],
		[valid],
		valid.command.data,
		{ status: "SUCCESS", response: "95%" },
		{ ...valid, status: "ERROR" },
		{ ...valid, error: "private" },
		{ ...valid, num_turns: 1 },
		{ ...valid, command: { ...valid.command, name: "other" } },
		usage([null]),
		usage([weekly], [weekly]),
		usage([weekly, { ...short, id: "3p-5h" }]),
	]) {
		assert.deepEqual(parseAntigravity(input, now), { kind: "unavailable" });
	}
});

test("rejects malformed known buckets rather than guessing units or showing partial data", () => {
	for (const change of [
		{ window: "weekly" },
		{ disabled: "false" },
		...[null, undefined, "0.9", 90, -0.01, NaN, Infinity].map((remaining_fraction) => ({ remaining_fraction })),
		...[null, undefined, now, now / 1000, "1970-01-01T00:00:00Z", "2031-02-29T11:00:00Z", "2031-01-01"].map(
			(reset_time) => ({ reset_time }),
		),
	]) {
		assert.deepEqual(parseAntigravity(usage([weekly, { ...short, ...change }]), now), { kind: "unavailable" });
	}
});
