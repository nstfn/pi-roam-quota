import assert from "node:assert/strict";
import { it } from "node:test";
import { parseCodex } from "../providers/codex.ts";
import { nextDelay } from "../server.ts";
import { choose, current, level, remaining, suggestion } from "../view.ts";

const week = { usedPercent: 54, windowDurationMins: 10080, resetsAt: 5000 };
const short = { usedPercent: 96, windowDurationMins: 300, resetsAt: 1000 };
const now = 1234;
it("reads either Codex position and never forwards account metadata", () => {
	for (const limits of [
		{ primary: week, secondary: short },
		{ primary: short, secondary: week },
	]) {
		const s = parseCodex(
			{ accountId: "private", rateLimitsByLimitId: { other: { primary: week }, codex: limits } },
			now,
		);
		assert.ok(s.kind === "ready");
		assert.deepEqual(choose(s.windows, "week"), { used: 54, label: "", reset: 5000000, minutes: 10080 });
		assert.equal(choose(s.windows, "short")?.used, 96);
		assert.equal(choose(s.windows, "highest")?.used, 96);
		assert.ok(!JSON.stringify(s).includes("private"));
	}
});
it("distinguishes zero from missing, unknown, malformed, expired or unrelated", () => {
	for (const primary of [
		null,
		{ ...week, usedPercent: -1 },
		{ ...week, usedPercent: 101 },
		{ ...week, resetsAt: 1 },
		{ ...week, usedPercent: "5" },
	])
		assert.equal(parseCodex({ rateLimits: { primary } }, now).kind, "missing");
	assert.equal(parseCodex({ rateLimits: { limitId: "other", primary: week } }, now).kind, "missing");
	assert.deepEqual(parseCodex({ rateLimits: { primary: { usedPercent: 0 } } }, now), {
		kind: "ready",
		checked: now,
		windows: [{ label: "", minutes: null, used: 0, reset: null }],
	});
});
it("expires windows independently and backs off after failures", () => {
	const snapshot = parseCodex(
		{ rateLimits: { primary: { ...week, resetsAt: 40 }, secondary: { ...short, resetsAt: 3 } } },
		now,
	);
	assert.equal(nextDelay("codex", snapshot, 0, now), 2766);
	const fresh = current(snapshot, "codex", 3000);
	assert.ok(fresh.kind === "ready");
	assert.equal(fresh.windows.length, 1);
	assert.equal(current(fresh, "codex", 40000).kind, "expired");
	assert.equal(nextDelay("codex", { kind: "unavailable" }, 7), 900000);
	assert.equal(nextDelay("claude", { kind: "setup" }, 0), 30000);
});
it("uses the snapshot timestamp when a window has no observation time", () => {
	const reading = { label: "", minutes: 10080, used: 42, reset: null };
	const snapshot = { kind: "ready" as const, checked: now, windows: [reading] };
	for (const source of ["codex", "antigravity", "claude"] as const) {
		const expires = now + (source === "claude" ? 86_400_000 : 600_000);
		assert.deepEqual(current(snapshot, source, expires - 1), snapshot);
		assert.deepEqual(current(snapshot, source, expires), { kind: "expired" });
	}
});
it("sources use provider types, never model names", () => {
	assert.equal(suggestion("openai"), "codex");
	assert.equal(suggestion("google"), "antigravity");
	assert.equal(suggestion("anthropic"), "claude");
	for (const name of ["xai", "github-copilot", "gpt-4", "compatible"]) assert.equal(suggestion(name), undefined);
});
it("shows boundaries and rounds countdown up to one minute", () => {
	assert.deepEqual([0, 79, 80, 94.9, 95, 100].map(level), [
		"normal",
		"normal",
		"warning",
		"warning",
		"critical",
		"critical",
	]);
	assert.equal(remaining(86400001, true), "1 j 1 min");
	assert.equal(remaining(3600000, false), "1 h");
});
