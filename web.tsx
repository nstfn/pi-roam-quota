import { defineFacet, idOf, oneOf, Translations, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	BUILT_IN_PROVIDERS,
	type BuiltInModelProvider,
	builtInKindOf,
	type ProviderId,
} from "@earendil-works/pi-roam/v1/providers";
import { ConversationChoice } from "@earendil-works/pi-roam/v1/sessions";
import {
	locatedThing,
	plugin,
	useHeld,
	useLocate,
	useMe,
	useMessages,
	usePageSlot,
	useThing,
} from "@earendil-works/pi-roam/v1/web";
import { type ComposerButtonProps, composerPart } from "@earendil-works/pi-roam/v1/web/transcript";
import { Quota, type Snapshot, type Source } from "./contract.ts";
import { Figure, type Mode } from "./figure.tsx";
import { messages } from "./messages.ts";
import { quotaPlugin } from "./plugin.ts";
import { type Period, type Selection, suggestion } from "./view.ts";

const web = plugin(quotaPlugin.name);
const binding = web.pageSlot<Selection>("binding", {
	initial: "off",
	stored: { version: 1, schema: oneOf("off", "codex", "antigravity", "claude") },
});
const preferred = web.pageSlot<Period>("period", {
	initial: "week",
	stored: { version: 1, schema: oneOf("week", "short", "highest") },
});
const display = web.pageSlot<Mode>("display", {
	initial: "used",
	stored: { version: 1, schema: oneOf("used", "left") },
});

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	composerPart(self, { slot: "footer", part: quotaPlugin.id("meter"), component: QuotaButton });
});

const modelRead = ["model"] as const;
const infoRead = ["info"] as const;
const read = ["snapshot"] as const;
export function QuotaButton({ where }: Pick<ComposerButtonProps, "where">) {
	const me = useMe();
	const { session, conversation } = where;
	const params =
		me?.kind === "person" && me.owner && session !== undefined && conversation !== undefined
			? { session, conversation }
			: undefined;
	const choice = useHeld(ConversationChoice, params, modelRead);
	const provider = choice.kind === "ready" ? choice.held.data.model?.provider : undefined;
	if (!params || !provider) return null;
	return <Provider key={provider} workspace={where.workspace} provider={provider} />;
}

const supported = BUILT_IN_PROVIDERS.filter(({ providerType }) => suggestion(providerType))
	.map(({ providerType }) => builtInKindOf(providerType))
	.filter((kind) => kind !== undefined);

function Provider({ workspace, provider }: { workspace: WorkspaceId; provider: ProviderId }) {
	const located = useLocate({ kind: "thing", workspace, thing: provider });
	const row = located.kind === "ready" ? locatedThing(located) : undefined;
	if (!row || row.thing !== provider) return null;
	const kind = supported.find((candidate) => candidate.name === row.kind);
	if (!kind) return null;
	const thing = idOf(kind, row);
	if (!thing) return null;
	return <Account kind={kind} workspace={workspace} thing={thing} />;
}

function Account({
	kind,
	workspace,
	thing,
}: {
	kind: BuiltInModelProvider;
	workspace: WorkspaceId;
	thing: ReturnType<typeof idOf<BuiltInModelProvider>>;
}) {
	const hold = useThing(kind, workspace, thing, infoRead);
	if (hold.kind !== "ready" || !thing) return null;
	const info = hold.held.data.info;
	const suggested = suggestion(info.providerType);
	if (!suggested || info.status !== "signedIn") return null;
	return <BoundQuota suggested={suggested} account={`${thing}:${info.method}`} apiKey={info.method === "api_key"} />;
}

export function BoundQuota({ suggested, account, apiKey }: { suggested: Source; account: string; apiKey: boolean }) {
	const { t } = useMessages(messages);
	const [selected, setSelected] = usePageSlot(binding, account);
	const [period, setPeriod] = usePageSlot(preferred, account);
	const [mode, setMode] = usePageSlot(display);
	const enabled = selected === suggested;
	const hold = useHeld(Quota, enabled ? { source: suggested } : undefined, read);
	const snapshot: Snapshot =
		hold.kind === "ready" ? hold.held.data.snapshot : { kind: hold.kind === "loading" ? "loading" : "unavailable" };
	return (
		<Figure
			source={suggested}
			snapshot={snapshot}
			enabled={enabled}
			apiKey={apiKey}
			period={period}
			mode={mode}
			toggle={() => setSelected(enabled ? "off" : suggested)}
			setPeriod={setPeriod}
			setMode={setMode}
			t={t}
		/>
	);
}
