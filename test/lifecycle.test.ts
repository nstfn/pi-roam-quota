import assert from "node:assert/strict";
import { channel } from "node:diagnostics_channel";
import { copyFile, mkdir, readdir, writeFile } from "node:fs/promises";
import { Session } from "node:inspector/promises";
import { join } from "node:path";
import { it, type TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";
import { BACKGROUND_CONTEXT as context, until } from "@earendil-works/pi-roam/v1";
import {
	builtInPlugin,
	owner,
	person,
	refused,
	type TestServer,
	testServer,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import { Quota, type Snapshot } from "../contract.ts";

const channelName = "nstfn.quota.test.read";
type Read = {
	generation: number;
	cli: string;
	signal: AbortSignal;
	stopped: Promise<void>;
	finish: (snapshot: Snapshot) => void;
	reader: WeakRef<object>;
};

// Only the providers are doubles. Pi builds the real server and contract in its disposable plugin directory.
async function apply(server: TestServer, generation: number) {
	const dir = join(server.userRoot, "quota");
	if (generation === 0) {
		await mkdir(join(dir, "providers"), { recursive: true });
		for (const file of ["package.json", "plugin.json", "plugin.ts", "contract.ts", "server.ts"])
			await copyFile(new URL(`../${file}`, import.meta.url), join(dir, file));
		await writeFile(
			join(dir, "providers/claude.ts"),
			'export function readClaude() { throw Error("unexpected read") }',
		);
	}
	await writeFile(
		join(dir, "providers/cli.ts"),
		`
import { channel } from "node:diagnostics_channel";
export function readCli(cli, signal) {
	const result = Promise.withResolvers();
	const stopped = new Promise(resolve => signal.addEventListener("abort", () => {
		resolve();
		result.resolve({ kind: "unavailable" });
	}, { once: true }));
	channel("${channelName}").publish({ generation: ${generation}, cli, signal, stopped, finish: result.resolve, reader: new WeakRef(readCli) });
	return result.promise;
}`,
	);
	const result = await server.apply(context);
	assert.equal(result.stopped, undefined);
	for (const step of result.steps) {
		for (const host of step.hosts) {
			assert.equal(host.kind, "reloaded");
			assert.deepEqual(host.report.failed, []);
			if (host.host === "server") assert.deepEqual(host.report.plugins[generation ? "changed" : "added"], ["quota"]);
		}
	}
}

// onLive and the client's get can settle in either order. Wait for the read itself, never a timer.
function observeReads(t: TestContext) {
	const starts: number[] = [];
	const reads = new ReadableStream<Read>({
		start(controller) {
			const events = channel(channelName);
			const capture = (message: unknown) => {
				const read = message as Read;
				starts.push(read.generation);
				controller.enqueue(read);
			};
			events.subscribe(capture);
			t.after(() => {
				events.unsubscribe(capture);
			});
		},
	}).getReader();
	async function next(generation: number) {
		const { value } = await reads.read();
		assert.ok(value);
		assert.equal(value.generation, generation);
		assert.equal(value.cli, "codex");
		assert.equal(value.signal.aborted, false);
		return value;
	}
	return { starts, next };
}

// Server-only counterpart of the SDK's browser probe: check a weak reference to each build's own reader.
async function collect() {
	const session = new Session();
	session.connect();
	try {
		await setImmediate(); // WeakRef targets live through the turn that read them.
		await session.post("HeapProfiler.collectGarbage");
	} finally {
		session.disconnect();
	}
}

it("admits only owners, cancels the last hold and replaces live reads across applies", async (t) => {
	const leaveOut = (await readdir(builtInPlugin(""), { withFileTypes: true }))
		.filter((entry) => entry.isDirectory())
		.map((entry) => entry.name);
	const server = await testServer({ leaveOut }, context);
	t.after(() => server.close(context));
	const reads = observeReads(t);
	await apply(server, 0);
	const guest = await server.client(await person(server, { name: "Guest" }, context), context);
	const client = await server.client(await owner(server, context), context);
	const params = { source: "codex" } as const;
	await refused(guest.get(Quota, params, context));
	assert.deepEqual(reads.starts, []);

	const first = await client.get(Quota, params, context);
	const pending = await reads.next(0);
	const second = await client.get(Quota, params, context);
	assert.equal(first.snapshot.value.kind, "loading");
	first.release();
	await refused(guest.get(Quota, params, context));
	assert.equal(pending.signal.aborted, false);
	assert.deepEqual(reads.starts, [0]);
	second.release();
	await pending.stopped;

	const held = await client.get(Quota, params, context);
	let active = await reads.next(0);
	const original = active.reader;
	await collect();
	assert.ok(original.deref());
	for (const generation of [1, 2]) {
		await apply(server, generation);
		await active.stopped;
		active = await reads.next(generation);
	}
	await collect();
	assert.equal(original.deref(), undefined, "the first generation should be collectible after two applies");
	assert.ok(active.reader.deref());
	active.finish({ kind: "ready", checked: 1, windows: [{ label: "", minutes: 300, used: 42, reset: null }] });
	await until(
		held.snapshot,
		(value) => value.kind === "ready" && value.windows[0].used === 42,
		within("new reading on the original hold", context),
	);
	held.release();
	await active.stopped;
	assert.deepEqual(reads.starts, [0, 0, 1, 2]);
	assert.deepEqual(server.errors, []);
});
