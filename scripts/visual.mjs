// Check layout against geometry, not platform-dependent font rasterization.
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import { chromium } from "playwright-core";

const output = "coverage/visual";
async function fixture(dir) {
	await build({
		stdin: {
			contents: `
import "@earendil-works/design-tokens/pi.css";
import "@earendil-works/elanor-fonts/niphra-sans.css";
import "@earendil-works/elanor-react/elanor.min.css";
import "./test/visual/preview.tsx";
`,
			resolveDir: process.cwd(),
		},
		bundle: true,
		jsx: "automatic",
		outfile: join(dir, "preview.js"),
		loader: { ".woff2": "file", ".woff": "file", ".ttf": "file", ".svg": "file" },
		define: { "process.env.NODE_ENV": '"production"' },
	});
	for (const locale of ["en", "fr"])
		await writeFile(
			join(dir, `${locale}.html`),
			`<!doctype html>
<html lang="${locale}"><meta charset="utf-8"><link rel="stylesheet" href="preview.css">
<style>
:root {--semantic-font-family-ui:var(--primitive-font-family-sans-serif)}
* { box-sizing:border-box }
body { margin:0; background:var(--semantic-color-background-canvas); color:var(--semantic-color-text-primary); font:var(--semantic-typography-ui-primary) }
main { position:absolute; bottom:16px; left:max(12px,50% - 168px) }
</style><main></main><script src="preview.js"></script></html>`,
		);
}

// The left edge stays fixed in Used; the right edge stays fixed in Remaining.
async function assertMeter(trigger, start, end) {
	await trigger.evaluate(async (el) => {
		await Promise.all(el.getAnimations({ subtree: true }).map((animation) => animation.finished));
	});
	const range = await trigger.locator('[role="meter"] > span > span').evaluate((el) => {
		const bar = el.getBoundingClientRect();
		const track = el.parentElement.getBoundingClientRect();
		return [bar.left, bar.right].map((x) => Math.round(((x - track.left) * 100) / track.width));
	});
	assert.deepEqual(range, [start, end]);
}

async function check(browser, dir, width, locale, theme) {
	const page = await browser.newPage({
		viewport: { width, height: 760 },
		deviceScaleFactor: 2,
		colorScheme: theme,
		timezoneId: "UTC",
		hasTouch: width === 320,
	});
	page.setDefaultTimeout(5000);
	const errors = [];
	page.on("pageerror", (error) => errors.push(error.message));
	try {
		await page.goto(pathToFileURL(join(dir, `${locale}.html`)).href);
		const trigger = page.locator("main button");
		await trigger.click();
		const dialog = page.getByRole("dialog");
		await dialog.waitFor();
		await page.evaluate(() => document.fonts.ready);
		await assertMeter(trigger, 0, 61);
		const remaining = page.getByRole("button", { name: locale === "fr" ? /Restant · 39/ : /Remaining · 39/ });
		const shot = async (mode) => {
			const box = await dialog.boundingBox();
			assert.ok(box && box.x >= 0 && box.x + box.width <= width + 1 && box.y >= 0, "Popover exceeds viewport");
			const clipped = await dialog
				.locator("button")
				.evaluateAll((nodes) =>
					nodes
						.filter((n) => n.scrollWidth > n.clientWidth + 1 || n.scrollHeight > n.clientHeight + 1)
						.map((n) => n.textContent),
				);
			assert.deepEqual(clipped, []);
			const y = Math.max(0, Math.floor(box.y) - 24);
			await page.screenshot({
				path: `${output}/${locale}-${theme}-${width}-${mode}.png`,
				animations: "disabled",
				clip: { x: 0, y, width, height: 760 - y },
			});
		};
		await shot("used");
		await remaining.click();
		await assertMeter(trigger, 61, 100);
		await shot("remaining");
		await page.getByRole("button", { name: "5 h", exact: true }).click();
		await assertMeter(trigger, 24, 100);
		await page.keyboard.press("Escape");
		await dialog.waitFor({ state: "hidden" });
		assert.deepEqual(errors, []);
		console.log("OK", locale, theme, width);
	} finally {
		await page.close();
	}
}

const dir = await mkdtemp(join(tmpdir(), "quota-visual-"));
try {
	await mkdir(output, { recursive: true });
	await fixture(dir);
	const browser = await chromium.launch(
		process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" },
	);
	try {
		for (const locale of ["en", "fr"])
			for (const theme of ["light", "dark"])
				for (const width of [320, 392]) await check(browser, dir, width, locale, theme);
	} finally {
		await browser.close();
	}
} finally {
	await rm(dir, { recursive: true, force: true });
}
