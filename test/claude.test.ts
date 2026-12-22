import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type TestContext, test } from "node:test";
import { fileURLToPath } from "node:url";
import { readClaude } from "../providers/claude.ts";

const helper = fileURLToPath(new URL("../scripts/claude-statusline.mjs", import.meta.url));
function fixture(t: TestContext) {
	const home = mkdtempSync(join(tmpdir(), "quota-test-"));
	t.after(() => rmSync(home, { recursive: true, force: true }));
	const dir = join(home, ".pi-roam-quota");
	const file = join(dir, "claude.json");
	function run(input: string, ...args: string[]) {
		const result = spawnSync(process.execPath, [helper, ...args], {
			input,
			encoding: "utf8",
			env: { ...process.env, HOME: home, USERPROFILE: home },
		});
		assert.equal(result.stderr, "");
		assert.equal(result.status, 0);
		return result.stdout;
	}
	return { home, dir, file, run };
}

const seconds = Math.floor(Date.now() / 1000);
const five = { used_percentage: 0, resets_at: seconds + 3600 };
const seven = { used_percentage: 76.5, resets_at: seconds + 3600 * 48 };

test("Claude: helper only stores quota numbers and normalizes epoch seconds", async (t) => {
	const { home, dir, file, run } = fixture(t);
	assert.deepEqual(await readClaude(home), { kind: "setup" });
	const input = JSON.stringify({
		session_id: "private",
		cwd: "private",
		rate_limits: {
			five_hour: { ...five, other: "private" },
			seven_day: seven,
			spend_limit: { used_usd: 34 },
		},
	});
	const before = Date.now();
	assert.equal(run(input), "");
	const snapshot = await readClaude(home);
	assert.equal(snapshot.kind, "ready");
	const { checked } = snapshot;
	assert.ok(before <= checked && checked <= Date.now());
	assert.deepEqual(snapshot.windows, [
		{ label: "", minutes: 300, used: 0, reset: five.resets_at * 1000 },
		{ label: "", minutes: 10080, used: 76.5, reset: seven.resets_at * 1000 },
	]);
	assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), {
		five_hour: { used: 0, reset: five.resets_at * 1000, checked },
		seven_day: { used: 76.5, reset: seven.resets_at * 1000, checked },
	});
	assert.deepEqual(await readClaude(home, five.resets_at * 1000), {
		kind: "ready",
		checked,
		windows: [snapshot.windows[1]],
	});
	assert.deepEqual(readdirSync(dir), ["claude.json"]);
	if (process.platform !== "win32") {
		assert.equal(statSync(dir).mode & 0o077, 0);
		assert.equal(statSync(file).mode & 0o077, 0);
	}
});

test("Claude: passthrough preserves stdin for a renderer, even for malformed input", async (t) => {
	const { home, run } = fixture(t);
	const malformed = "{private";
	assert.equal(run(malformed), "");
	assert.equal(run(malformed, "--passthrough"), malformed);
	assert.deepEqual(await readClaude(home), { kind: "setup" });
	const input = '  {"model":{"display_name":"example"}}\n';
	assert.equal(run(input, "--passthrough"), input);
	assert.deepEqual(await readClaude(home), { kind: "missing" });
});

test("Claude: invalid windows are discarded independently, and passed resets expire", async (t) => {
	const { home, run } = fixture(t);
	run(JSON.stringify({ rate_limits: { five_hour: five, seven_day: { ...seven, used_percentage: "50" } } }));
	const result = await readClaude(home);
	assert.equal(result.kind, "ready");
	assert.deepEqual(result.windows, [{ label: "", minutes: 300, used: 0, reset: five.resets_at * 1000 }]);
	assert.deepEqual(await readClaude(home, five.resets_at * 1000), { kind: "expired" });
	run(
		JSON.stringify({
			rate_limits: { five_hour: { ...five, used_percentage: 101 }, seven_day: { ...seven, resets_at: null } },
		}),
	);
	assert.deepEqual(await readClaude(home), { kind: "missing" });
});

test("Claude: redraws don't refresh identical measurements, even as the other window changes", async (t) => {
	const { home, file, run } = fixture(t);
	const input = JSON.stringify({ rate_limits: { seven_day: seven } });
	run(input);
	const initial = JSON.parse(readFileSync(file, "utf8"));
	initial.seven_day.checked = Date.now() - 24 * 3600 * 1000;
	writeFileSync(file, JSON.stringify(initial));
	run(input);
	assert.deepEqual(await readClaude(home), { kind: "expired" });
	run(JSON.stringify({ rate_limits: { five_hour: five, seven_day: seven } }));
	const result = await readClaude(home);
	assert.equal(result.kind, "ready");
	assert.deepEqual(
		result.windows.map((w) => w.minutes),
		[300],
	);
	run(JSON.stringify({ rate_limits: { seven_day: { ...seven, used_percentage: 100 } } }));
	assert.equal((await readClaude(home)).kind, "ready");
});

test("Claude: unreadable or corrupt caches fail closed", async (t) => {
	const { home, file, run } = fixture(t);
	run("{}");
	for (const bad of [
		"{",
		"{}",
		"null",
		" ".repeat(4097),
		JSON.stringify({ five_hour: { used: -1, reset: five.resets_at * 1000, checked: Date.now() }, seven_day: null }),
	]) {
		writeFileSync(file, bad);
		assert.deepEqual(await readClaude(home), { kind: "unavailable" });
	}
});
