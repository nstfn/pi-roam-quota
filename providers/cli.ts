import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, isAbsolute, join } from "node:path";
import type { Snapshot } from "../contract.ts";
import { parseAntigravity } from "./antigravity.ts";
import { parseCodex } from "./codex.ts";

type Cli = "codex" | "agy";
const unavailable = { kind: "unavailable" } as const;

// Only the host's PATH and conventional, absolute per-user locations.
// No command string or working directory is supplied by the page or the session.
export function executable(cli: Cli): string | undefined {
	const home = homedir();
	const override = process.env[cli === "codex" ? "PI_QUOTA_CODEX_BIN" : "PI_QUOTA_AGY_BIN"];
	const windows = process.platform === "win32";
	if (override)
		return isAbsolute(override) && (!windows || /\.exe$/i.test(override)) && existsSync(override)
			? override
			: undefined;
	const names = [
		...(process.env.PATH ?? "").split(delimiter).filter((dir) => isAbsolute(dir)),
		join(home, ".local", "bin"),
		join(home, ".local", "share", "mise", "installs", cli, "latest", "bin"),
		join(home, ".antigravity", "bin"),
	];
	if (!windows) names.push("/opt/homebrew/bin", "/usr/local/bin");
	return names.map((dir) => join(dir, windows ? `${cli}.exe` : cli)).find((path) => existsSync(path));
}

export async function readCli(cli: Cli, signal?: AbortSignal): Promise<Snapshot> {
	if (signal?.aborted) return unavailable;
	const bin = executable(cli);
	if (!bin) return { kind: "setup" };
	const codex = cli === "codex";
	const child = spawn(bin, codex ? ["app-server"] : ["usage", "--json"], {
		cwd: homedir(),
		shell: false,
		windowsHide: true,
		stdio: ["pipe", "pipe", "ignore"],
	});
	return new Promise((resolve) => {
		let pending = "",
			bytes = 0,
			finished = false;
		let expected = 1;
		const finish = (answer: Snapshot) => {
			if (finished) return;
			finished = true;
			clearTimeout(timer);
			signal?.removeEventListener("abort", stop);
			child.stdin.end();
			if (child.exitCode === null && child.signalCode === null) {
				child.kill();
				const force = setTimeout(() => child.kill("SIGKILL"), 1500);
				force.unref();
				child.once("close", () => clearTimeout(force));
			}
			resolve(answer);
		};
		const stop = () => finish(unavailable);
		const timer = setTimeout(stop, 20000);
		signal?.addEventListener("abort", stop, { once: true });
		child.on("error", stop);
		child.stdin.on("error", stop);
		child.stdout.on("error", stop);
		const send = (request: object) => child.stdin.write(`${JSON.stringify(request)}\n`);
		child.stdout.setEncoding("utf8");
		child.stdout.on("data", (chunk: string) => {
			if (finished) return;
			bytes += Buffer.byteLength(chunk);
			if (bytes > 1024 * 1024) return stop();
			pending += chunk;
			if (!codex) return;
			const lines = pending.split("\n");
			pending = lines.pop() ?? "";
			for (const line of lines) {
				if (finished) return;
				try {
					const response = JSON.parse(line);
					if (response?.id !== expected) continue;
					if (response.error || !response.result) return stop();
					if (expected === 2) return finish(parseCodex(response.result));
					expected = 2;
					send({ method: "initialized", params: {} });
					send({ method: "account/rateLimits/read", id: 2, params: {} });
				} catch {
					stop();
				}
			}
		});
		child.on("close", (code) => {
			if (finished) return;
			if (codex || code !== 0) return stop();
			try {
				finish(parseAntigravity(JSON.parse(pending)));
			} catch {
				stop();
			}
		});
		if (codex)
			send({ method: "initialize", id: 1, params: { clientInfo: { name: "pi_roam_quota", version: "0.1.1" } } });
		else child.stdin.end();
	});
}
