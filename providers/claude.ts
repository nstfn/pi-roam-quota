import { lstat, readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import type { Snapshot, WindowReading } from "../contract.ts";

const MAX_AGE = 24 * 60 * 60 * 1000;
const periods = { five_hour: 300, seven_day: 10080 } as const;

function timestamp(value: unknown): value is number {
	return typeof value === "number" && Number.isSafeInteger(value) && value > 0 && value <= 8640000000000000;
}

export async function readClaude(home = homedir(), at?: number): Promise<Snapshot> {
	const dir = join(home, ".pi-roam-quota");
	const file = join(dir, "claude.json");
	try {
		if (!(await lstat(dir)).isDirectory()) return { kind: "unavailable" };
		const info = await lstat(file);
		if (!info.isFile() || info.size > 4096) return { kind: "unavailable" };
		const cache = JSON.parse(await readFile(file, "utf8"));
		if (!cache || typeof cache !== "object") return { kind: "unavailable" };
		const now = at ?? Date.now();
		const windows: WindowReading[] = [];
		let checked = now;
		let expired = false;
		for (const [key, minutes] of Object.entries(periods)) {
			const entry = cache[key];
			if (entry === null) continue;
			if (typeof entry !== "object") return { kind: "unavailable" };
			const { used, reset, checked: seen } = entry;
			if (!Number.isFinite(used) || used < 0 || used > 100 || !timestamp(reset) || !timestamp(seen) || seen > now) {
				return { kind: "unavailable" };
			}
			if (reset <= now || now - seen >= MAX_AGE) {
				expired = true;
				continue;
			}
			checked = Math.min(checked, seen);
			windows.push({ label: "", minutes, used, reset, checked: seen });
		}
		if (!windows.length) return { kind: expired ? "expired" : "missing" };
		return { kind: "ready", checked, windows };
	} catch (error) {
		return { kind: (error as NodeJS.ErrnoException).code === "ENOENT" ? "setup" : "unavailable" };
	}
}
