import assert from "node:assert/strict";
import { it } from "node:test";
import { allow, constant, BACKGROUND_CONTEXT as context, ordered } from "@earendil-works/pi-roam/v1";
import {
	builtInModelProvider,
	type ConfigRevision,
	DEFAULT_PROMPT_CACHE,
	ModelInfo,
	ModelProvider,
	type ModelProviderInfo,
} from "@earendil-works/pi-roam/v1/providers";
import { ConversationChoice } from "@earendil-works/pi-roam/v1/sessions";
import { ids } from "@earendil-works/pi-roam/v1/testing";
import { pageStandIns, standIn, standInRows, standInValue } from "@earendil-works/pi-roam/v1/testing/page";
import { Quota, type Snapshot } from "../contract.ts";
import { QuotaButton } from "../web.tsx";

it("follows the connection, not its name or model, and keeps opt-in per account", async () => {
	const provider = builtInModelProvider("openai");
	const thing = ids.thing("account", provider);
	const other = ids.thing("other", provider);
	const anthropic = builtInModelProvider("anthropic");
	const claude = ids.thing("claude", anthropic);
	const requests: string[] = [];
	const workspace = ids.workspace("pi");
	const model = { provider: thing, model: ids.model("unrelated"), thinking: "medium" as const };
	const choice = standInValue(model);
	const models = standInRows("model-rows", ordered(ModelInfo, { key: ["model"], order: ["name", "model"] }), []);
	const refuse = async () => {
		throw new Error("quota must never invoke provider methods");
	};
	const page = await pageStandIns(
		{
			as: { person: ids.person("owner"), name: "Owner", owner: true },
			tree: {
				workspace,
				kind: ids.kind("pi.things.pi"),
				name: "Root",
				things: [thing, other, claude].map((id) => ({
					thing: id,
					kind: id === claude ? anthropic.name : provider.name,
					implements: ModelProvider.name,
					name: "Renamed",
					ticks: ["read"],
				})),
			},
			kinds: [provider, anthropic],
			builtIns: ["things", "transcript", "mentions", "preferences"],
			serve: [
				{
					serve(host) {
						host.serve(
							Quota,
							({ source }) => {
								requests.push(source);
								return {
									snapshot: constant<Snapshot>({
										kind: "ready",
										checked: Date.now(),
										windows: [
											{ label: "", minutes: 300, used: 80, reset: null },
											{ label: "", minutes: 10080, used: 15, reset: null },
										],
									}),
								};
							},
							{ admit: () => constant(allow({})) },
						);
						host.serve(
							ConversationChoice,
							(_params, _principal, _admitted, self) => ({
								model: choice.watch(self),
								name: constant(null),
								archived: constant(false),
							}),
							{ admit: () => constant(allow({})) },
						);
					},
				},
				models,
				...[provider, anthropic].map((kind) =>
					standIn(kind, ({ self }) => ({
						config: () =>
							constant({
								connection: {},
								headers: [],
								models: [],
								modelOverrides: {},
								problems: [],
								revision: "" as ConfigRevision,
							}),
						source: constant({ kind: "stored" as const }),
						problem: constant(null),
						models: models.list(self, "models").value,
						modelsRefreshedAt: constant({ kind: "never" as const }),
						promptCache: constant(DEFAULT_PROMPT_CACHE),
						authorize: refuse,
						signInAgain: refuse,
						refreshModels: refuse,
						setPromptCache: refuse,
						model: refuse,
						setConnection: refuse,
						setHeader: refuse,
						setModel: refuse,
						setOverride: refuse,
						replaceConfig: refuse,
						signInAt: refuse,
						info: constant<ModelProviderInfo>({
							providerType: (kind === provider ? "openai" : "anthropic") as ModelProviderInfo["providerType"],
							providerName: "Renamed",
							method: "oauth",
							status: "signedIn",
							catalog: { kind: "listed" },
						}),
					})),
				),
			],
		},
		context,
	);
	try {
		page.render(
			<QuotaButton where={{ workspace, session: ids.session("s"), conversation: ids.conversation("1") }} />,
		);
		await page.user.click(await page.screen.findByRole("button", { name: "Set up Codex quota" }));
		await page.user.click(await page.screen.findByText("Enable local Codex"));
		await page.screen.findByRole("button", { name: /Codex.*7 days.*15% used/ });
		await page.user.click(await page.screen.findByRole("button", { name: "5 h" }));
		await page.user.click(await page.screen.findByRole("button", { name: "Remaining · 20%" }));
		await page.screen.findByRole("button", { name: /Codex.*5 h.*20% left/ });
		choice.set({ ...model, provider: other });
		await page.screen.findByRole("button", { name: "Set up Codex quota" });
		choice.set({ ...model, provider: claude });
		await page.screen.findByRole("button", { name: "Set up Claude quota" });
		assert.deepEqual(requests, ["codex"]);
		choice.set(model);
		await page.screen.findByRole("button", { name: /Codex.*5 h.*20% left/ });
		assert.deepEqual(page.errors, []);
	} finally {
		await page.close(context);
	}
});
