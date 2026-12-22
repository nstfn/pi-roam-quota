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
import { pageStandIns, standIn, standInRows } from "@earendil-works/pi-roam/v1/testing/page";
import { QuotaButton } from "../web.tsx";

it("resolves the connection, not the model or the provider's display name", async () => {
	const provider = builtInModelProvider("openai");
	const thing = ids.thing("account", provider);
	const workspace = ids.workspace("pi");
	const model = { provider: thing, model: ids.model("unrelated"), thinking: "medium" as const };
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
				things: [{ thing, kind: provider.name, implements: ModelProvider.name, name: "Renamed", ticks: ["read"] }],
			},
			kinds: [provider],
			builtIns: ["things", "transcript", "mentions", "preferences"],
			serve: [
				{
					serve(host) {
						host.serve(
							ConversationChoice,
							() => ({ model: constant(model), name: constant(null), archived: constant(false) }),
							{ admit: () => constant(allow({})) },
						);
					},
				},
				models,
				standIn(provider, ({ self }) => ({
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
						providerType: "openai" as ModelProviderInfo["providerType"],
						providerName: "OpenAI",
						method: "oauth",
						status: "signedIn",
						catalog: { kind: "listed" },
					}),
				})),
			],
		},
		context,
	);
	try {
		page.render(
			<QuotaButton where={{ workspace, session: ids.session("s"), conversation: ids.conversation("1") }} />,
		);
		await page.screen.findByRole("button", { name: "Set up Codex quota" });
		assert.deepEqual(page.errors, []);
	} finally {
		await page.close(context);
	}
});
