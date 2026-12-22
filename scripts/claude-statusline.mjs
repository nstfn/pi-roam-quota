// Standalone Claude Code statusLine command. See docs/claude.md for piping to an existing renderer.
import { randomUUID } from "node:crypto";
import { lstatSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

function measurement(input, previous, now) {
	const used = input?.used_percentage;
	const seconds = input?.resets_at;
	if (!Number.isFinite(used) || used < 0 || used > 100) return null;
	if (!Number.isSafeInteger(seconds) || seconds <= 0 || seconds > 8640000000000) return null;
	const reset = seconds * 1000;
	// Status lines also run on redraws, timers and changes unrelated to usage.
	const unchanged = previous?.used === used && previous.reset === reset;
	const checked =
		unchanged && Number.isSafeInteger(previous.checked) && previous.checked > 0 && previous.checked <= now
			? previous.checked
			: now;
	return { used, reset, checked };
}

function record(status) {
	if (!status || typeof status !== "object" || Array.isArray(status)) return;
	const dir = join(homedir(), ".pi-roam-quota");
	mkdirSync(dir, { recursive: true, mode: 0o700 });
	if (!lstatSync(dir).isDirectory()) return;
	const file = join(dir, "claude.json");
	let old = "";
	let previous;
	try {
		const info = lstatSync(file);
		if (info.isFile() && info.size <= 4096) {
			old = readFileSync(file, "utf8");
			previous = JSON.parse(old);
		}
	} catch {
		// First run, or a corrupt cache. Never log the input or the cache.
	}
	const now = Date.now();
	const next = JSON.stringify({
		five_hour: measurement(status.rate_limits?.five_hour, previous?.five_hour, now),
		seven_day: measurement(status.rate_limits?.seven_day, previous?.seven_day, now),
	});
	if (next === old) return;
	const temp = `${file}.${randomUUID()}.tmp`;
	try {
		writeFileSync(temp, next, { flag: "wx", mode: 0o600 });
		renameSync(temp, file);
	} finally {
		rmSync(temp, { force: true });
	}
}

const input = readFileSync(0);
if (process.argv[2] === "--passthrough" && !process.stdout.isTTY) {
	process.stdout.write(input);
}
try {
	record(JSON.parse(input.toString("utf8")));
} catch {
	// Never disrupt the user's status line or expose a JSON parse error containing raw input.
}
