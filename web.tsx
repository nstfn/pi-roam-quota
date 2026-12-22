import { defineFacet, idOf, oneOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { type BuiltInModelProvider, builtInKindOf, type ProviderId } from "@earendil-works/pi-roam/v1/providers";
import { ConversationChoice } from "@earendil-works/pi-roam/v1/sessions";
import {
	locatedThing,
	Popover,
	plugin,
	useHeld,
	useLocate,
	useMe,
	usePageSlot,
	usePopup,
	useThing,
} from "@earendil-works/pi-roam/v1/web";
import { type ComposerButtonProps, composerPart } from "@earendil-works/pi-roam/v1/web/transcript";
import { useEffect, useState } from "react";
import { Quota, type Snapshot, type Source, type WindowReading } from "./contract.ts";
import { quotaPlugin } from "./plugin.ts";
import styles from "./quota.module.css";
import { choose, current, level, names, type Period, remaining, type Selection, suggestion } from "./view.ts";

const web = plugin(quotaPlugin.name);
const binding = web.pageSlot<Selection>("binding", {
	initial: "off",
	stored: { version: 1, schema: oneOf("off", "codex", "antigravity", "claude") },
});
const preferred = web.pageSlot<Period>("period", {
	initial: "week",
	stored: { version: 1, schema: oneOf("week", "short", "highest") },
});
type Mode = "used" | "left";
const display = web.pageSlot<Mode>("display", {
	initial: "used",
	stored: { version: 1, schema: oneOf("used", "left") },
});

export default defineFacet((_host, self) => {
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

function Provider({ workspace, provider }: { workspace: WorkspaceId; provider: ProviderId }) {
	const located = useLocate({ kind: "thing", workspace, thing: provider });
	const row = located.kind === "ready" ? locatedThing(located) : undefined;
	if (!row || row.thing !== provider || !row.kind.startsWith("pi.providers.")) return null;
	const type = row.kind.slice("pi.providers.".length);
	const kind = suggestion(type) && builtInKindOf(type);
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
			fr={navigator.language.toLowerCase().startsWith("fr")}
		/>
	);
}

function Meter({ used, mode = "used" }: { used: number; mode?: Mode }) {
	const isRemaining = mode === "left";
	return (
		<span aria-hidden="true" className={styles.track}>
			<span style={{ width: `${isRemaining ? 100 - used : used}%`, marginLeft: isRemaining ? "auto" : undefined }} />
		</span>
	);
}

function windowName(w: WindowReading, fr: boolean) {
	const time =
		w.minutes === 10080
			? fr
				? "7 jours"
				: "7 days"
			: w.minutes === 300
				? "5 h"
				: w.minutes
					? `${w.minutes} min`
					: fr
						? "Quota"
						: "Allowance";
	return w.label ? `${w.label} · ${time}` : time;
}

type Props = {
	source: Source;
	snapshot: Snapshot;
	enabled: boolean;
	apiKey: boolean;
	period: Period;
	mode: Mode;
	fr: boolean;
	toggle: () => void;
	setMode: (mode: Mode) => void;
	setPeriod: (p: Period) => void;
};
export function Figure({ source, snapshot, enabled, apiKey, period, mode, fr, toggle, setMode, setPeriod }: Props) {
	const left = mode === "left";
	const popup = usePopup();
	const [now, setNow] = useState(Date.now);
	useEffect(() => {
		if (!enabled) return;
		const tick = () => setNow(Date.now());
		tick();
		const timer = setInterval(tick, 30000);
		document.addEventListener("visibilitychange", tick);
		return () => {
			clearInterval(timer);
			document.removeEventListener("visibilitychange", tick);
		};
	}, [enabled]);
	const s = current(snapshot, source, now);
	const active = s.kind === "ready" ? choose(s.windows, period) : undefined;
	const name = names[source];
	const locale = fr ? "fr-FR" : "en-US";
	const t = (en: string, french: string) => (fr ? french : en);
	const pct = (n: number) =>
		new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 }).format(n / 100);
	const date = (at: number) =>
		new Date(at).toLocaleString(locale, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
	const text = active ? pct(left ? 100 - active.used : active.used) : s.kind === "loading" ? "…" : "—";
	const state = {
		loading: t("Reading usage…", "Lecture du quota…"),
		setup:
			source === "claude"
				? t("Set up the Claude Code status line first.", "Configure d’abord la barre d’état de Claude Code.")
				: t("Install the CLI on the Pi server and sign in.", "Installe le CLI sur le serveur Pi et connecte-toi."),
		unavailable: t(
			"Could not read quota. Check the CLI and sign-in.",
			"Lecture impossible. Vérifie le CLI et la connexion.",
		),
		missing: t("No compatible quota was reported.", "Aucun quota compatible transmis."),
		expired: t("Reading expired. Waiting for new data.", "Relevé expiré. En attente de données."),
		ready: "",
	}[s.kind];
	const title = enabled
		? `${name}: ${active ? `${windowName(active, fr)} · ${text} ${left ? t("left", "restants") : t("used", "consommés")}` : state}`
		: t(`Set up ${name} quota`, `Configurer le quota ${name}`);
	const choices: [Period, string][] = [
		["week", t("7 days", "7 jours")],
		["short", "5 h"],
		["highest", t("Most used", "Le plus utilisé")],
	];
	return (
		<Popover.Root popup={popup}>
			<Popover.Trigger
				className={styles.trigger}
				data-level={level(active?.used ?? 0)}
				aria-label={title}
				title={title}
			>
				{enabled ? (
					<>
						{name}
						{active && <Meter used={active.used} mode={mode} />}
						<span>
							{text}
							{active && left ? t(" left", " restants") : ""}
						</span>
					</>
				) : (
					"Quota"
				)}
			</Popover.Trigger>
			<Popover.Portal>
				<Popover.Positioner side="top" align="start" sideOffset={4}>
					<Popover.Popup>
						<div className={styles.detail}>
							<Popover.Title>
								{name} · {t("Local quota", "Quota local")}
							</Popover.Title>
							{enabled ? (
								s.kind === "ready" ? (
									<>
										{s.windows.map((w, index) => (
											<div
												className={styles.window}
												key={`${w.label}:${w.minutes}:${index}`}
												data-level={level(w.used)}
											>
												<div className={styles.row}>
													<strong>{windowName(w, fr)}</strong>
													<span>
														{pct(w.used)} {t("used", "consommés")}
													</span>
												</div>
												<Meter used={w.used} />
												<div className={styles.row}>
													<span>
														{pct(100 - w.used)} {t("left", "restants")}
													</span>
													{w.reset !== null && (
														<span>
															{t("Resets in", "Renouvelé dans")} {remaining(w.reset - now, fr)}
														</span>
													)}
												</div>
												{w.reset !== null && (
													<span className={styles.note}>
														{t("Reset:", "Le")} {date(w.reset)}
													</span>
												)}
											</div>
										))}
										<span className={styles.note}>
											{t("Observed", "Relevé le")} {date(s.checked)}
										</span>
										<strong>{t("Meter next to the model", "Jauge à côté du modèle")}</strong>
										{s.windows.length > 1 && (
											<fieldset
												className={styles.options}
												aria-label={t("Quota period", "Période du quota")}
											>
												{choices.map(([p, label]) => (
													<button
														type="button"
														className={styles.option}
														aria-pressed={p === period}
														key={p}
														onClick={() => setPeriod(p)}
													>
														{label}
													</button>
												))}
											</fieldset>
										)}
										{active && (
											<fieldset
												className={styles.options}
												aria-label={t("Percentage shown", "Pourcentage affiché")}
											>
												<button
													type="button"
													className={styles.option}
													aria-pressed={!left}
													onClick={() => setMode("used")}
												>
													{t("Used", "Consommé")} · {pct(active.used)}
												</button>
												<button
													type="button"
													className={styles.option}
													aria-pressed={left}
													onClick={() => setMode("left")}
												>
													{t("Remaining", "Restant")} · {pct(100 - active.used)}
												</button>
											</fieldset>
										)}
									</>
								) : (
									<output>{state}</output>
								)
							) : (
								<>
									<span>
										{t(
											"Use the local account on the Pi server for this connection? It may differ from your Pi account.",
											"Utiliser le compte local du serveur Pi pour cette connexion ? Il peut différer du compte Pi.",
										)}
									</span>
									{source === "antigravity" && (
										<span>
											{t(
												"Runs agy usage every 5 min. Your CLI may also start configured MCP servers.",
												"Lance agy usage toutes les 5 min. Le CLI peut aussi démarrer ses serveurs MCP.",
											)}
										</span>
									)}
								</>
							)}
							{apiKey && (
								<span className={styles.note}>
									{t("Separate from API key usage.", "Indépendant de la consommation de la clé API.")}
								</span>
							)}
							{source === "claude" && (
								<span className={styles.note}>
									{t(
										"Updated by the Claude Code status line only.",
										"Actualisé uniquement par la barre d’état de Claude Code.",
									)}
								</span>
							)}
							<button type="button" className={styles.option} onClick={toggle}>
								{enabled
									? t("Disconnect meter", "Désactiver la jauge")
									: t(`Enable local ${name}`, `Activer ${name} local`)}
							</button>
						</div>
					</Popover.Popup>
				</Popover.Positioner>
			</Popover.Portal>
		</Popover.Root>
	);
}
