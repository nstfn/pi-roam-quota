import { Button, Meter } from "@earendil-works/elanor-react";
import { Popover, usePopup } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useState } from "react";
import type { Snapshot, Source, WindowReading } from "./contract.ts";
import type { Translate } from "./messages.ts";
import styles from "./quota.module.css";
import { choose, current, level, names, type Period } from "./view.ts";

export type Mode = "used" | "left";
type Controls = {
	t: Translate;
	period: Period;
	mode: Mode;
	setMode: (mode: Mode) => void;
	setPeriod: (period: Period) => void;
};
type Props = Controls & {
	source: Source;
	snapshot: Snapshot;
	enabled: boolean;
	apiKey: boolean;
	toggle: () => void;
};

function Gauge({ used, mode = "used" }: { used: number; mode?: Mode }) {
	const left = mode === "left";
	return (
		<Meter.Root render={<span />} aria-hidden="true" value={left ? 100 - used : used}>
			<Meter.Track render={<span />} className={styles.track}>
				<Meter.Indicator render={<span />} style={{ marginLeft: left ? "auto" : undefined }} />
			</Meter.Track>
		</Meter.Root>
	);
}

function windowName(t: Translate, w: WindowReading) {
	const time =
		w.minutes === 10080
			? t("week")
			: w.minutes === 300
				? t("short")
				: w.minutes
					? t("minutes", w.minutes)
					: t("allowance");
	return w.label ? `${w.label} · ${time}` : time;
}

function Reading({ w, now, t }: { w: WindowReading; now: number; t: Translate }) {
	return (
		<div className={styles.window} data-level={level(w.used)}>
			<div className={styles.row}>
				<strong>{windowName(t, w)}</strong>
				<span>{t("used", w.used)}</span>
			</div>
			<Gauge used={w.used} />
			<div className={styles.row}>
				<span>{t("left", 100 - w.used)}</span>
				{w.reset !== null && <span>{t("resetsIn", w.reset - now)}</span>}
			</div>
			{w.reset !== null && <span className={styles.note}>{t("reset", w.reset)}</span>}
		</div>
	);
}

function Options({
	t,
	period,
	mode,
	setPeriod,
	setMode,
	active,
	multiple,
}: Controls & { active: WindowReading; multiple: boolean }) {
	return (
		<>
			<strong>{t("meter")}</strong>
			{multiple && (
				<fieldset className={styles.options} aria-label={t("period")}>
					{(["week", "short", "highest"] as const).map((p) => (
						<Button
							hierarchy={p === period ? "primary" : "secondary"}
							aria-pressed={p === period}
							key={p}
							onClick={() => setPeriod(p)}
						>
							{t(p)}
						</Button>
					))}
				</fieldset>
			)}
			<fieldset className={styles.options} aria-label={t("percentage")}>
				<Button
					hierarchy={mode === "used" ? "primary" : "secondary"}
					aria-pressed={mode === "used"}
					onClick={() => setMode("used")}
				>
					{t("showUsed", active.used)}
				</Button>
				<Button
					hierarchy={mode === "left" ? "primary" : "secondary"}
					aria-pressed={mode === "left"}
					onClick={() => setMode("left")}
				>
					{t("showLeft", 100 - active.used)}
				</Button>
			</fieldset>
		</>
	);
}

function useNow(enabled: boolean) {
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
	return now;
}

export function Figure({ source, snapshot, enabled, apiKey, toggle, ...controls }: Props) {
	const { t, period, mode } = controls;
	const popup = usePopup();
	const now = useNow(enabled);
	const s = current(snapshot, source, now);
	const active = s.kind === "ready" ? choose(s.windows, period) : undefined;
	const name = names[source];
	const state = s.kind === "ready" ? "" : t(s.kind === "setup" && source === "claude" ? "setupClaude" : s.kind);
	const detail = active
		? `${windowName(t, active)} · ${mode === "left" ? t("left", 100 - active.used) : t("used", active.used)}`
		: state;
	const title = enabled ? t("title", name, detail) : t("setupTitle", name);
	return (
		<Popover.Root popup={popup}>
			<Popover.Trigger
				render={<Button hierarchy="tertiary" />}
				className={styles.trigger}
				data-level={level(active?.used ?? 0)}
				aria-label={title}
				title={title}
			>
				{enabled ? (
					<>
						{name}
						{active && <Gauge used={active.used} mode={mode} />}
						<span>
							{active
								? mode === "left"
									? t("left", 100 - active.used)
									: t("percent", active.used)
								: s.kind === "loading"
									? "…"
									: "—"}
						</span>
					</>
				) : (
					t("quota")
				)}
			</Popover.Trigger>
			<Popover.Portal>
				<Popover.Positioner side="top" align="start" sideOffset={4}>
					<Popover.Popup>
						<div className={styles.detail}>
							<Popover.Title>{t("localQuota", name)}</Popover.Title>
							{!enabled ? (
								<>
									<span>{t("consent")}</span>
									{source === "antigravity" && <span>{t("agy")}</span>}
								</>
							) : s.kind === "ready" ? (
								<>
									{s.windows.map((w, index) => (
										<Reading key={`${w.label}:${w.minutes}:${index}`} w={w} now={now} t={t} />
									))}
									<span className={styles.note}>{t("observed", s.checked)}</span>
									{active && <Options {...controls} active={active} multiple={s.windows.length > 1} />}
								</>
							) : (
								<output>{state}</output>
							)}
							{apiKey && <span className={styles.note}>{t("apiKey")}</span>}
							{source === "claude" && <span className={styles.note}>{t("statusLine")}</span>}
							<Button hierarchy="secondary" onClick={toggle}>
								{enabled ? t("disconnect") : t("enable", name)}
							</Button>
						</div>
					</Popover.Popup>
				</Popover.Positioner>
			</Popover.Portal>
		</Popover.Root>
	);
}
