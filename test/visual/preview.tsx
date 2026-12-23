// Isolated, synthetic readings. No server, page slots or account.
import { createLanguage } from "@earendil-works/pi-roam/v1";
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { Figure, type Mode } from "../../figure.tsx";
import { messages } from "../../messages.ts";
import type { Period } from "../../view.ts";

const language = createLanguage(
	document.documentElement.lang,
	{ catalogs: new Map(), own: new Map(), locales: ["en", "fr"] },
	console.warn,
);
const checked = Date.UTC(2026, 11, 1, 10);
Date.now = () => checked;

function Preview() {
	const [mode, setMode] = useState<Mode>("used");
	const [period, setPeriod] = useState<Period>("week");
	return (
		<Figure
			t={messages.in(language)}
			source="codex"
			snapshot={{
				kind: "ready",
				checked,
				windows: [
					{ label: "", minutes: 300, used: 24, reset: checked + 8100000 },
					{ label: "", minutes: 10080, used: 61, reset: checked + 288000000 },
				],
			}}
			enabled
			apiKey={false}
			mode={mode}
			setMode={setMode}
			period={period}
			setPeriod={setPeriod}
			toggle={() => {}}
		/>
	);
}
const root = document.querySelector("main");
if (root) createRoot(root).render(<Preview />);
