import assert from "node:assert/strict";
import { it } from "node:test";
import { allow, constant, BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { ids } from "@earendil-works/pi-roam/v1/testing";
import { pageStandIns } from "@earendil-works/pi-roam/v1/testing/page";
import { Quota, type Snapshot } from "../contract.ts";
import { BoundQuota, Figure, QuotaButton } from "../web.tsx";

const tree = { workspace: ids.workspace("pi"), kind: ids.kind("pi.things.pi"), name: "Root" };
const builtIns = ["things", "transcript", "mentions", "preferences"] as const;
function reading(): Snapshot {
	const checked = Date.now();
	return {
		kind: "ready",
		checked,
		windows: [
			{ label: "", minutes: 300, used: 96, reset: checked + 3600000 },
			{ label: "", minutes: 10080, used: 55, reset: checked + 86400000 },
		],
	};
}
it("does not hold a source until explicitly enabled; switches period and used/remaining", async () => {
	const requests: string[] = [];
	const page = await pageStandIns(
		{
			tree,
			builtIns,
			as: { person: ids.person("owner"), name: "Owner", owner: true },
			serve: [
				{
					serve(host) {
						host.serve(
							Quota,
							({ source }) => {
								requests.push(source);
								return { snapshot: constant(reading()) };
							},
							{ admit: () => constant(allow({})) },
						);
					},
				},
			],
		},
		context,
	);
	try {
		page.render(<BoundQuota account="one" suggested="codex" apiKey={false} />);
		await page.user.click(await page.screen.findByRole("button", { name: /Set up Codex/ }));
		assert.deepEqual(requests, []);
		await page.user.click(await page.screen.findByText("Enable local Codex"));
		await page.screen.findByRole("button", { name: /Codex.*55% used/ });
		assert.deepEqual(requests, ["codex"]);
		await page.user.click(await page.screen.findByRole("button", { name: "Most used" }));
		const button = await page.screen.findByRole("button", { name: /Codex.*96% used/ });
		assert.equal(button.getAttribute("data-level"), "critical");
		await page.user.click(await page.screen.findByRole("checkbox"));
		await page.screen.findByRole("button", { name: /Codex.*4% left/ });
		await page.user.click(await page.screen.findByText("Disconnect meter"));
		await page.screen.findByRole("button", { name: /Set up Codex/ });
		assert.deepEqual(page.errors, []);
	} finally {
		await page.close(context);
	}
});
it("shows a French unavailable state, not a fabricated zero", async () => {
	const page = await pageStandIns({ tree, builtIns }, context);
	try {
		page.render(
			<Figure
				source="claude"
				snapshot={{ kind: "missing" }}
				enabled
				apiKey={false}
				fr
				period="week"
				left={false}
				toggle={() => {}}
				flip={() => {}}
				setPeriod={() => {}}
			/>,
		);
		await page.user.click(await page.screen.findByRole("button", { name: /Claude.*Aucun quota/ }));
		await page.screen.findByText("Aucun quota compatible transmis.");
		assert.equal(page.screen.queryByText(/0.*%/), null);
		assert.deepEqual(page.errors, []);
	} finally {
		await page.close(context);
	}
});
it("does not render a quota control to a guest", async () => {
	const page = await pageStandIns({ tree, builtIns }, context);
	try {
		page.render(
			<QuotaButton
				where={{ workspace: tree.workspace, session: ids.session("s"), conversation: ids.conversation("1") }}
			/>,
		);
		assert.equal(page.screen.queryByRole("button"), null);
		assert.deepEqual(page.errors, []);
	} finally {
		await page.close(context);
	}
});
