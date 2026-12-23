import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { it, type TestContext } from "node:test";
import { readCli } from "../providers/cli.ts";

// Never call a developer's real CLIs, even on a failed assertion.
function override(t: TestContext, key: string, value: string) {
	const previous = process.env[key];
	process.env[key] = value;
	t.after(() => {
		if (previous === undefined) delete process.env[key];
		else process.env[key] = previous;
	});
}
// Use node(.exe) as the CLI: the first fixed argument selects a script inside
// the temporary home. This also exercises real Windows spawning without a shell.
function fixture(t: TestContext, name: "CODEX" | "AGY", body: string) {
	const dir = mkdtempSync(join(tmpdir(), "quota fixture "));
	t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));
	override(t, process.platform === "win32" ? "USERPROFILE" : "HOME", dir);
	assert.equal(homedir(), dir);
	const subcommand = name === "CODEX" ? "app-server" : "usage";
	writeFileSync(join(dir, subcommand), body);
	override(t, `PI_QUOTA_${name}_BIN`, process.execPath);
	return join(dir, subcommand);
}
it("rejects relative executable overrides and an already cancelled read", async (t) => {
	override(t, "PI_QUOTA_CODEX_BIN", "./codex");
	assert.deepEqual(await readCli("codex"), { kind: "setup" });
	assert.deepEqual(await readCli("codex", AbortSignal.abort()), { kind: "unavailable" });
});
it("requests only usage via Codex RPC and tolerates notifications and split lines", async (t) => {
	fixture(
		t,
		"CODEX",
		`
 if(process.argv.length!==2)process.exit(1);
 const methods=["initialize","initialized","account/rateLimits/read"];
 const lines=require("node:readline").createInterface({input:process.stdin});
 lines.on("line",line=>{
  const {id,method}=JSON.parse(line);
  if(method!==methods.shift())process.exit(1);
  if(id===1)console.log(JSON.stringify({id,result:{}}));
  if(id===2){
   console.log(JSON.stringify({method:"notification"}));
   const response=JSON.stringify({id,result:{rateLimits:{primary:{usedPercent:42,windowDurationMins:10080}}}});
   process.stdout.write(response.slice(0,8));
   setTimeout(()=>console.log(response.slice(8)),5);
  }
 });`,
	);
	const out = await readCli("codex");
	assert.equal(out.kind, "ready");
	assert.equal(out.windows[0].used, 42);
});
it("rejects invalid agy output", async (t) => {
	const path = fixture(
		t,
		"AGY",
		`if(process.argv.slice(2).join()!=="--json")process.exit(2);
 console.log(JSON.stringify({status:"SUCCESS",command:{name:"usage",data:{groups:[]}}}));`,
	);
	assert.deepEqual(await readCli("agy"), { kind: "missing" });
	writeFileSync(path, 'console.log("not JSON");');
	assert.deepEqual(await readCli("agy"), { kind: "unavailable" });
});
it("interrupts pending reads", async (t) => {
	fixture(t, "CODEX", "setInterval(()=>{},1000);");
	const c = new AbortController();
	const answer = readCli("codex", c.signal);
	c.abort();
	assert.deepEqual(await answer, { kind: "unavailable" });
});
it("rejects oversized CLI output even when it contains valid JSON", async (t) => {
	fixture(
		t,
		"AGY",
		'console.log(" ".repeat(1024 * 1024) + JSON.stringify({status:"SUCCESS",command:{name:"usage",data:{groups:[]}}}));',
	);
	assert.deepEqual(await readCli("agy"), { kind: "unavailable" });
});
