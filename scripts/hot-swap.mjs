// Exercise both facets across real Pi applies. Only the SDK's synthetic provider is signed in.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { hotSwapProbe } from "@earendil-works/pi-roam/v1/testing";

assert.ok(process.env.CHROMIUM_BIN, "Set CHROMIUM_BIN to a local Chrome or Chromium executable");
const dir = await mkdtemp(join(tmpdir(), "quota-reload-"));
try {
	const name = execFileSync(
		process.execPath,
		[process.env.npm_execpath, "pack", "--silent", "--ignore-scripts", "--pack-destination", dir],
		{ encoding: "utf8" },
	).trim();
	execFileSync("tar", ["xzf", join(dir, name), "-C", dir]);
	const report = await hotSwapProbe({ lane: "together", plugins: [join(dir, "package")], applies: 2 }, context);
	assert.deepEqual(report.applyFailures, []);
	assert.deepEqual(report.retained, []);
	console.log("Server and page reloaded twice; no obsolete generations retained.");
} finally {
	await rm(dir, { recursive: true, force: true });
}
