import { readFile } from "node:fs/promises";
import type { Download, Page } from "@playwright/test";
import { expect, expectMode, openMenu, setMode, test } from "./fixtures";

async function downloadBytes(download: Download): Promise<Buffer> {
	const path = await download.path();
	if (!path) throw new Error("Download has no local file");
	return readFile(path);
}

async function exportFile(page: Page, format: "JSON" | "SVG" | "PNG"): Promise<Download> {
	const menu = await openMenu(page);
	const name = format === "JSON" ? "Export JSON" : format;
	const pending = page.waitForEvent("download");
	await menu.getByRole("button", { name, exact: true }).click();
	return pending;
}

test("downloads JSON and imports it through the file chooser", async ({ page }) => {
	await page.goto("./");
	const monthlyHeading = page.getByRole("heading", { name: "Monthly Average" });
	await setMode(page, "budget");
	await page.reload();
	await expectMode(page, "budget");
	await expect(monthlyHeading).toBeVisible();
	await page.getByRole("textbox", { name: "Name for Salary", exact: true }).fill("Exported wages");
	const download = await exportFile(page, "JSON");
	expect(download.suggestedFilename()).toBe("sankey.json");
	const data = await downloadBytes(download);
	await page.getByRole("textbox", { name: "Name for Exported wages", exact: true }).fill("Changed");
	await setMode(page, "flow");
	await expect(monthlyHeading).toHaveCount(0);
	const menu = await openMenu(page);
	const chooser = page.waitForEvent("filechooser");
	await menu.getByRole("button", { name: "Import JSON", exact: true }).click();
	await (await chooser).setFiles({
		name: "sankey.json",
		mimeType: "application/json",
		buffer: data,
	});
	await expect(
		page.getByRole("textbox", { name: "Name for Exported wages", exact: true }),
	).toHaveValue("Exported wages");
	await expectMode(page, "budget");
	await expect(monthlyHeading).toBeVisible();
});

test.describe("localized amounts", () => {
	test.use({ locale: "de-DE" });

	test("shows optional node totals in the diagram and SVG export", async ({ page }) => {
		await page.goto("./");

		const toggle = page.getByRole("switch", { name: "Show values" });
		const salary = page.locator("#diagram text").filter({ hasText: "Salary" });
		const name = salary.locator("tspan");
		await expect(name).toHaveCSS("font-weight", "700");
		await openMenu(page);
		await expect(toggle).not.toBeChecked();
		await toggle.check();
		await page.keyboard.press("Escape");
		await expect(salary).toHaveText("Salary 1.600");
		await expect(name).toHaveCSS("font-weight", "700");
		await expect(salary).toHaveCSS("font-weight", "400");
		await expect(page.locator("#diagram text").filter({ hasText: "Budget" })).toHaveText(
			"Budget 2.000",
		);
		await setMode(page, "budget");
		await page
			.getByRole("combobox", { name: "Frequency for link 1", exact: true })
			.selectOption("quarterly");
		await expect(salary).toHaveText("Salary 533,33 €");
		await page.reload();
		await expect(salary).toHaveText("Salary 533,33 €");
		const svg = await downloadBytes(await exportFile(page, "SVG"));
		await expect(salary).toHaveCSS("font-weight", "400");
		await expect(name).toHaveCSS("font-weight", "700");
		expect(svg.toString()).toMatch(/<tspan font-weight="700">Salary<\/tspan> 533,33\s€/);
		await setMode(page, "flow");
		await expect(salary).toHaveText("Salary 1.600");
		await openMenu(page);
		await toggle.uncheck();
		await page.keyboard.press("Escape");
		await expect(salary).toHaveText("Salary");
		await expect(name).toHaveCSS("font-weight", "700");
		const namesOnly = await downloadBytes(await exportFile(page, "SVG"));
		expect(namesOnly.toString()).toContain('<tspan font-weight="700">Salary</tspan></text>');
	});

	test("formats totals in the browser locale and restores currency from storage and JSON", async ({
		page,
	}) => {
		await page.goto("./");

		const currency = page.getByRole("combobox", { name: "Currency" });
		const income = page.getByRole("region", { name: "Budget Split" }).getByRole("listitem").first();
		await openMenu(page);
		await expect(currency).toHaveCount(0);
		await page.keyboard.press("Escape");
		await setMode(page, "budget");
		await page
			.getByRole("combobox", { name: "Category for link 2", exact: true })
			.selectOption({ label: "Transfer" });
		await expect(income).toHaveText("Income 1.600,00 € 100 %");
		await openMenu(page);
		await expect(currency).toHaveValue("EUR");
		expect(
			await currency.evaluate((select: HTMLSelectElement) =>
				Array.from(select.options, (option) => option.value),
			),
		).toEqual(await page.evaluate(() => Intl.supportedValuesOf("currency")));
		await expect(currency.locator('option[value="USD"]')).toHaveText(/USD — .*Dollar/i);
		await currency.selectOption("USD");
		await page.keyboard.press("Escape");
		await expect(income).toHaveText("Income 1.600,00 $ 100 %");
		await openMenu(page);
		await currency.selectOption("KWD");
		await page.keyboard.press("Escape");
		await expect(income).toHaveText("Income 1.600,000 KWD 100 %");
		await expect(page.getByRole("textbox", { name: "Amount for link 1", exact: true })).toHaveValue(
			/1\.600,000\sKWD/,
		);
		await setMode(page, "flow");
		await page.reload();
		await setMode(page, "budget");
		await expect(income).toHaveText("Income 1.600,000 KWD 100 %");

		const buffer = await downloadBytes(await exportFile(page, "JSON"));
		await openMenu(page);
		await currency.selectOption("EUR");
		await page.keyboard.press("Escape");
		await expect(income).toHaveText("Income 1.600,00 € 100 %");
		// Import into a browser whose currency picker omits the saved code.
		await page.addInitScript(() => {
			const supportedValuesOf = Intl.supportedValuesOf;
			Intl.supportedValuesOf = (key) => supportedValuesOf(key).filter((value) => value !== "KWD");
		});
		await page.reload();
		await openMenu(page);
		await expect(currency.locator('option[value="KWD"]')).toHaveCount(0);
		await page.keyboard.press("Escape");
		await page
			.locator("#import-file")
			.setInputFiles({ name: "budget.json", mimeType: "application/json", buffer });
		await expect(income).toHaveText("Income 1.600,000 KWD 100 %");
		await page.reload();
		await openMenu(page);
		await expect(currency).toHaveValue("KWD");
	});
});

test("node and budget category swatches survive reload, mode switches, and JSON import", async ({
	page,
}) => {
	await page.goto("./");
	const picker = page.getByRole("dialog", { name: /^Color for / });
	const node = page.getByRole("button", { name: "Color for Salary", exact: true });
	await node.click();
	await expect(picker.getByRole("button", { pressed: true })).toHaveAccessibleName("Blue");
	await picker.getByRole("button", { name: "Blue", exact: true }).press("ArrowRight");
	await expect(picker.getByRole("button", { name: "Violet", exact: true })).toBeFocused();
	for (const [name, key] of [
		["Soft Green", "ArrowUp"],
		["Deep Teal", "ArrowDown"],
	] as const) {
		const swatch = picker.getByRole("button", { name, exact: true });
		await swatch.press(key);
		await expect(swatch).toBeFocused();
	}
	await page.keyboard.press("Escape");
	await expect(node).toBeFocused();
	await node.click();
	await picker.getByRole("button", { name: "Deep Teal", exact: true }).click();
	await expect(page.locator("#diagram rect").first()).toHaveAttribute("fill", "#297c71");
	await setMode(page, "budget");
	const categoryButton = page.getByRole("button", { name: "Color for Income", exact: true });
	await page.setViewportSize({ width: 280, height: 360 });
	await openMenu(page);
	await categoryButton.click();
	const options = picker.locator(".swatch-option");
	await expect(options).toHaveCount(48);
	expect(await picker.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
	await picker.getByRole("button", { name: "Deep Rose", exact: true }).click();
	await expect(categoryButton).toBeFocused();
	await page.keyboard.press("Escape");
	const verifyIncome = async () => {
		await expect(
			page.locator('.budget-split-legend [data-category="income"] .color-swatch'),
		).toHaveCSS("background-color", "rgb(155, 81, 128)");
		await expect(page.locator(".budget-rings [data-category=income]")).toHaveCSS(
			"stroke",
			"rgb(155, 81, 128)",
		);
		await expect(page.locator(".link-category").first()).toHaveCSS(
			"background-image",
			/155, 81, 128/,
		);
		await expect(page.locator("#diagram rect").first()).toHaveAttribute("fill", "#9b5180");
		await expect(page.locator("#diagram path").first()).toHaveAttribute("stroke", "#9b5180");
	};
	await verifyIncome();
	await page.reload();
	await verifyIncome();
	const data = await downloadBytes(await exportFile(page, "JSON"));
	await page.locator("#import-file").setInputFiles({
		name: "empty.json",
		mimeType: "application/json",
		buffer: Buffer.from('{"nodes":[],"links":[]}'),
	});
	await expect(node).toHaveCount(0);
	await page
		.locator("#import-file")
		.setInputFiles({ name: "colors.json", mimeType: "application/json", buffer: data });
	await verifyIncome();
	await setMode(page, "flow");
	await expect(page.locator("#diagram rect").first()).toHaveAttribute("fill", "#297c71");
	const menu = await openMenu(page);
	await expect(menu.getByRole("button", { name: /^Color for / })).toHaveCount(0);
	await expect(menu.getByRole("combobox")).toHaveCount(3);
	await expect(menu.getByRole("combobox", { name: "Currency" })).toHaveCount(0);
});

test("dense diagrams keep every label and the same composition across preview sizes and exports", async ({
	page,
}) => {
	const names = [
		"Community arts programme",
		"Performances and educational projects",
		...Array.from({ length: 31 }, (_, i) => `Workshop ${i + 1}`),
	];
	const data = {
		settings: { mode: "budget", showAmounts: "on", aspectRatio: "3:1" },
		nodes: names.map((name, i) => ({ id: String(i), name })),
		links: names.slice(1).map((_, i) => ({
			source: i === 0 ? "0" : "1",
			target: String(i + 1),
			value: i === 0 ? 2030 : i === 1 ? 2000 : 1,
		})),
	};
	await page.goto("./");
	const svg = page.locator("#diagram svg");
	const initialHeight = await svg.evaluate((svg: SVGSVGElement) => svg.viewBox.baseVal.height);
	await page.locator("#import-file").setInputFiles({
		name: "workshops.json",
		mimeType: "application/json",
		buffer: Buffer.from(JSON.stringify(data)),
	});
	await expect(svg.locator("text")).toHaveCount(names.length);
	const inspect = () =>
		svg.evaluate((svg: SVGSVGElement) => {
			const { width, height } = svg.viewBox.baseVal;
			const labels = Array.from(svg.querySelectorAll("text"));
			const boxes = labels.map((label) => label.getBBox());
			return {
				width,
				height,
				text: labels.map((label) => label.textContent),
				clipped: boxes.some(
					(b) => b.x < 0 || b.y < 0 || b.x + b.width > width || b.y + b.height > height,
				),
				overlap: boxes.some((a, i) =>
					boxes
						.slice(0, i)
						.some(
							(b) =>
								a.x < b.x + b.width &&
								b.x < a.x + a.width &&
								a.y < b.y + b.height &&
								b.y < a.y + a.height,
						),
				),
			};
		});
	const preview = await inspect();
	expect(preview.clipped).toBe(false);
	expect(preview.overlap).toBe(false);
	expect(preview.height).toBeGreaterThan(initialHeight);
	expect(preview.text).toEqual(
		names.map((name) => expect.stringMatching(new RegExp(`^${name} .+`))),
	);
	const markup = await svg.innerHTML();
	await page.setViewportSize({ width: 390, height: 844 });
	expect(await svg.innerHTML()).toBe(markup);
	expect(await inspect()).toEqual(preview);
	const xml = (await downloadBytes(await exportFile(page, "SVG"))).toString("utf8");
	const exported = await page.evaluate((xml) => {
		const root = new DOMParser().parseFromString(xml, "image/svg+xml").documentElement;
		return {
			width: Number(root.getAttribute("width")),
			height: Number(root.getAttribute("height")),
			text: Array.from(root.querySelectorAll("text"), (label) => label.textContent),
		};
	}, xml);
	expect(exported).toEqual({ width: preview.width, height: preview.height, text: preview.text });
	const png = await downloadBytes(await exportFile(page, "PNG"));
	// The first two fields of the PNG header are the image dimensions.
	expect(png.readUInt32BE(16)).toBe(preview.width * 2);
	expect(png.readUInt32BE(20)).toBe(preview.height * 2);
});

for (const theme of ["Light", "Dark"]) {
	test(`SVG and PNG render transparent diagrams with gradients in ${theme}`, async ({ page }) => {
		await page.goto("./");
		await openMenu(page);
		await page.getByRole("combobox", { name: "Theme" }).selectOption({ label: theme });
		await page.getByRole("combobox", { name: "Link colors" }).selectOption("gradient");
		await page.getByRole("button", { name: "Close", exact: true }).click();
		const { width, height } = await page.locator("#diagram svg").evaluate((svg: SVGSVGElement) => {
			const { width, height } = svg.viewBox.baseVal;
			return { width, height };
		});
		const svgDownload = await exportFile(page, "SVG");
		expect(svgDownload.suggestedFilename()).toBe("sankey.svg");
		const xml = (await downloadBytes(svgDownload)).toString("utf8");
		const pngDownload = await exportFile(page, "PNG");
		expect(pngDownload.suggestedFilename()).toBe("sankey.png");
		const png = (await downloadBytes(pngDownload)).toString("base64");
		const expectedLabelColor = theme === "Light" ? [13, 15, 18] : [248, 249, 250];
		const rendered = await page.evaluate(
			async ({ xml, png, expectedLabelColor, width, height }) => {
				const svgDocument = new DOMParser().parseFromString(xml, "image/svg+xml");
				if (svgDocument.querySelector("parsererror"))
					throw new Error("Exported SVG is invalid XML");
				const path = svgDocument.querySelector("path");
				if (!path) throw new Error("Exported SVG has no link path");
				const samples = [0.25, 0.75].map((fraction) =>
					path.getPointAtLength(path.getTotalLength() * fraction),
				);
				async function pixels(source: string) {
					const image = new Image();
					image.src = source;
					await image.decode();
					const canvas = document.createElement("canvas");
					canvas.width = image.naturalWidth;
					canvas.height = image.naturalHeight;
					const context = canvas.getContext("2d", { willReadFrequently: true });
					if (!context) throw new Error("Canvas 2D is unavailable");
					context.drawImage(image, 0, 0);
					const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
					let painted = 0;
					let translucent = 0;
					let labelPixels = 0;
					let themedLabelPixels = 0;
					for (let index = 0; index < data.length; index += 4) {
						const alpha = data[index + 3];
						if (alpha > 0) painted++;
						if (alpha >= 120 && alpha <= 135) translucent++;
						if (
							alpha > 200 &&
							Math.max(data[index], data[index + 1], data[index + 2]) -
								Math.min(data[index], data[index + 1], data[index + 2]) <
								30
						) {
							labelPixels++;
						}
						if (
							alpha > 240 &&
							expectedLabelColor.every(
								(channel, offset) => Math.abs(data[index + offset] - channel) <= 5,
							)
						) {
							themedLabelPixels++;
						}
					}
					return {
						width: canvas.width,
						height: canvas.height,
						cornerAlpha: data[3],
						painted,
						translucent,
						labelPixels,
						themedLabelPixels,
						gradientSamples: samples.map(({ x, y }) =>
							Array.from(
								context.getImageData(
									Math.round((x * canvas.width) / width),
									Math.round((y * canvas.height) / height),
									1,
									1,
								).data,
							),
						),
					};
				}
				return {
					svg: await pixels(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`),
					png: await pixels(`data:image/png;base64,${png}`),
					labelColor: svgDocument.querySelector("text")?.getAttribute("fill"),
					haloColor: svgDocument.querySelector("text")?.parentElement?.getAttribute("stroke"),
					gradients: svgDocument.querySelectorAll("linearGradient").length,
				};
			},
			{ xml, png, expectedLabelColor, width, height },
		);
		expect(rendered.svg).toMatchObject({ width, height, cornerAlpha: 0 });
		expect(rendered.png).toMatchObject({ width: width * 2, height: height * 2, cornerAlpha: 0 });
		// Native-size SVG glyphs may be fully antialiased; the 2× PNG has solid label interiors.
		expect(rendered.png.themedLabelPixels).toBeGreaterThan(50);
		for (const output of [rendered.svg, rendered.png]) {
			expect(output.painted).toBeGreaterThan(1000);
			expect(output.translucent).toBeGreaterThan(1000);
			expect(output.labelPixels).toBeGreaterThan(50);
			const [start, end] = output.gradientSamples;
			expect(start[3]).toBeGreaterThanOrEqual(120);
			expect(end[3]).toBeGreaterThanOrEqual(120);
			expect(
				start
					.slice(0, 3)
					.reduce((difference, channel, index) => difference + Math.abs(channel - end[index]), 0),
			).toBeGreaterThan(20);
		}
		expect(rendered.gradients).toBe(5);
		expect(rendered.labelColor).toBe(`rgb(${expectedLabelColor.join(", ")})`);
		const surface = await page
			.locator(".sankey-canvas")
			.evaluate((canvas) => getComputedStyle(canvas).getPropertyValue("--surface").trim());
		expect(rendered.haloColor).toBe(surface);
	});
}

for (const savedMode of ["flow", "budget"] as const) {
	test(`remembers ${savedMode} mode, frequencies, and categories across reload and JSON round trip`, async ({
		page,
	}) => {
		const legacy = {
			settings: { currency: "none" },
			nodes: [
				{ id: "a", name: "Income" },
				{ id: "b", name: "Budget" },
			],
			links: [{ source: "a", target: "b", value: 121 }],
		};
		await page.goto("./");
		await page.evaluate(
			(data) => localStorage.setItem("sankey-builder", JSON.stringify(data)),
			legacy,
		);
		await page.reload();
		const firstCategory = page.getByRole("combobox", { name: "Category for link 1" });
		const secondCategory = page.getByRole("combobox", { name: "Category for link 2" });
		const firstFrequency = page.getByRole("combobox", { name: "Frequency for link 1" });
		const secondFrequency = page.getByRole("combobox", { name: "Frequency for link 2" });
		const amount = page.getByRole("textbox", { name: "Amount for link 1" });
		await expectMode(page, "flow");
		await setMode(page, "budget");
		await expect(firstFrequency).toHaveValue("monthly");
		await expect(firstCategory).toHaveValue("");
		await firstFrequency.selectOption("annually");
		await firstCategory.selectOption("income");
		await expect(page.locator("#diagram text")).toHaveText(["Income", "Budget"]);
		await expect(amount).toHaveValue("€121.00");

		await setMode(page, "flow");
		await expect(firstFrequency).toHaveCount(0);
		await expect(firstCategory).toHaveCount(0);
		await expect(page.locator("#diagram text").first()).toHaveText("Income");
		await page.getByRole("button", { name: "Add link" }).click();
		await page.getByRole("combobox", { name: "Source, link 2" }).selectOption("a");
		await page.getByRole("combobox", { name: "Target, link 2" }).selectOption("b");
		await setMode(page, savedMode);
		await page.reload();
		await expectMode(page, savedMode);
		await setMode(page, "budget");
		await expect(firstFrequency).toHaveValue("annually");
		await expect(secondFrequency).toHaveValue("monthly");
		await expect(firstCategory).toHaveValue("income");
		await expect(secondCategory).toHaveValue("");
		await setMode(page, savedMode);

		const buffer = await downloadBytes(await exportFile(page, "JSON"));
		expect(JSON.parse(buffer.toString())).toMatchObject({
			settings: { mode: savedMode, currency: "EUR" },
			links: [{ value: 121, frequency: "annually", category: "income" }, { value: 1 }],
		});

		// Loading an older file replaces the current mode and link selections.
		await setMode(page, "budget");
		await page.locator("#import-file").setInputFiles({
			name: "legacy.json",
			mimeType: "application/json",
			buffer: Buffer.from(JSON.stringify(legacy)),
		});
		await expectMode(page, "flow");
		await setMode(page, "budget");
		await expect(firstFrequency).toHaveValue("monthly");
		await expect(firstCategory).toHaveValue("");
		await setMode(page, savedMode === "budget" ? "flow" : "budget");
		await page
			.locator("#import-file")
			.setInputFiles({ name: "saved.json", mimeType: "application/json", buffer });
		await expectMode(page, savedMode);
		await setMode(page, "budget");
		await expect(firstFrequency).toHaveValue("annually");
		await expect(secondFrequency).toHaveValue("monthly");
		await expect(firstCategory).toHaveValue("income");
		await expect(secondCategory).toHaveValue("");
		await expect(amount).toHaveValue("€121.00");
	});
}
