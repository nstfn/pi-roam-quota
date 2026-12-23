import assert from "node:assert/strict";
import { it } from "node:test";
import { createLanguage, type MessageArgs, type MessagesOf } from "@earendil-works/pi-roam/v1";
import { messages } from "../messages.ts";

type Texts = MessagesOf<typeof messages>;
const samples: { [K in keyof Texts as Texts[K] extends string ? never : K]: MessageArgs<Texts[K]> } = {
	setupTitle: ["Codex"],
	title: ["Codex", "55%"],
	localQuota: ["Claude"],
	minutes: [30],
	percent: [12.5],
	used: [15],
	left: [85],
	resetsIn: [86400000],
	reset: [123456789],
	observed: [123456789],
	showUsed: [15],
	showLeft: [85],
	enable: ["Codex"],
};

// The monorepo's checkCatalog helper isn't shipped by the SDK. Exercise every
// message through the public translator, failing on fallback or a missing key.
function checkCatalog(catalog: typeof messages) {
	const locales = catalog.translations.map(({ locale }) => locale);
	assert.deepEqual(locales, ["en", "fr"]);
	const keys = Object.keys(catalog.translations[0]!.messages).sort();
	for (const { locale, messages: texts } of catalog.translations) {
		assert.deepEqual(Object.keys(texts).sort(), keys);
		const t = catalog.in(
			createLanguage(locale, { catalogs: new Map(), own: new Map(), locales }, (report) =>
				assert.fail(JSON.stringify(report)),
			),
		);
		for (const key of keys) {
			const params = typeof texts[key] === "function" ? samples[key as keyof typeof samples] : [];
			const result = t.render({ namespace: catalog.namespace, key, params });
			assert.ok(result.trim(), `${locale}.${key}`);
		}
	}
}

it("renders the complete English and French catalogs", () => checkCatalog(messages));
