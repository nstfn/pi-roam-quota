import assert from "node:assert/strict";
import { it } from "node:test";
import { allow, constant, BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { ids } from "@earendil-works/pi-roam/v1/testing";
import { pageStandIns } from "@earendil-works/pi-roam/v1/testing/page";
import { Quota, type Snapshot } from "../contract.ts";
import { quotaPlugin } from "../plugin.ts";
import facet, { BoundQuota, QuotaButton } from "../web.tsx";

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
async function quotaPage(snapshot: Snapshot, requests: string[] = []) {
	return pageStandIns(
		{
			tree,
			builtIns,
			facets: [{ name: quotaPlugin.name, facet }],
			as: { person: ids.person("owner"), name: "Owner", owner: true },
			serve: [
				{
					serve(host) {
						host.serve(
							Quota,
							({ source }) => {
								requests.push(source);
								return { snapshot: constant(snapshot) };
							},
							{ admit: () => constant(allow({})) },
						);
					},
				},
			],
		},
		context,
	);
}

it("does not hold a source until explicitly enabled; switches period and used/remaining", async () => {
	const requests: string[] = [];
	const page = await quotaPage(reading(), requests);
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
		const fill = button.querySelector<HTMLElement>('[role="meter"] > span > span');
		assert.ok(fill);
		assert.equal(fill.style.width, "96%");
		assert.equal(fill.style.marginLeft, "");
		const used = await page.screen.findByRole("button", { name: "Used · 96%", pressed: true });
		const left = await page.screen.findByRole("button", { name: "Remaining · 4%", pressed: false });
		await page.user.click(left);
		await page.screen.findByRole("button", { name: /Codex.*4% left/ });
		assert.equal(fill.style.width, "4%");
		assert.equal(fill.style.marginLeft, "auto");
		assert.equal(button.getAttribute("data-level"), "critical");
		assert.equal(left.getAttribute("aria-pressed"), "true");
		await page.user.click(left);
		assert.equal(left.getAttribute("aria-pressed"), "true");
		await page.user.click(used);
		await page.screen.findByRole("button", { name: /Codex.*96% used/ });
		assert.equal(fill.style.width, "96%");
		assert.equal(fill.style.marginLeft, "");
		await page.user.click(await page.screen.findByText("Disconnect meter"));
		await page.screen.findByRole("button", { name: /Set up Codex/ });
		assert.deepEqual(page.errors, []);
	} finally {
		await page.close(context);
	}
});
it("follows live changes to Pi's language and previews both percentages in French", async () => {
	const page = await quotaPage(reading());
	try {
		page.render(<BoundQuota account="one" suggested="codex" apiKey={false} />);
		await page.user.click(await page.screen.findByRole("button", { name: /Set up Codex/ }));
		await page.user.click(await page.screen.findByText("Enable local Codex"));
		await page.screen.findByRole("button", { name: /Codex.*55% used/ });
		page.behavior.setLanguage("fr");
		await page.screen.findByRole("group", { name: "Pourcentage affiché" });
		await page.screen.findByRole("button", { name: /Consommé · 55\s%/, pressed: true });
		await page.user.click(await page.screen.findByRole("button", { name: /Restant · 45\s%/, pressed: false }));
		await page.screen.findByRole("button", { name: /Codex.*45\s% restants/ });
		page.behavior.setLanguage("en");
		await page.screen.findByRole("button", { name: /Codex.*45% left/ });
		assert.deepEqual(page.errors, []);
	} finally {
		await page.close(context);
	}
});
it("shows a French unavailable state, not a fabricated zero", async () => {
	const page = await quotaPage({ kind: "missing" });
	try {
		page.behavior.setLanguage("fr");
		page.render(<BoundQuota account="one" suggested="claude" apiKey={false} />);
		await page.user.click(await page.screen.findByRole("button", { name: "Configurer le quota Claude" }));
		await page.user.click(await page.screen.findByText("Activer Claude local"));
		await page.screen.findByRole("button", { name: /Claude.*Aucun quota/ });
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
