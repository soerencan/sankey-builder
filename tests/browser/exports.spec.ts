import { readFile } from "node:fs/promises";
import type { Download, Page } from "@playwright/test";
import { expect, test } from "./fixtures";

async function downloadBytes(download: Download): Promise<Buffer> {
	const path = await download.path();
	if (!path) throw new Error("Download has no local file");
	return readFile(path);
}

async function exportDiagram(page: Page, format: "SVG" | "PNG"): Promise<Download> {
	await page.getByRole("button", { name: "Export diagram", exact: true }).click();
	const pending = page.waitForEvent("download");
	await page.getByRole("button", { name: format, exact: true }).click();
	return pending;
}

test("downloads JSON and imports it through the file chooser", async ({ page }) => {
	await page.goto("./");
	const mode = page.getByRole("switch", { name: "Budget Mode" });
	const monthlyHeading = page.getByRole("heading", { name: "Average Monthly Cash Flow" });
	await mode.check();
	await page.reload();
	await expect(mode).toBeChecked();
	await expect(monthlyHeading).toBeVisible();
	await page.getByRole("textbox", { name: "Name for Salary", exact: true }).fill("Exported wages");
	const pending = page.waitForEvent("download");
	await page.getByRole("button", { name: "Export JSON", exact: true }).click();
	const download = await pending;
	expect(download.suggestedFilename()).toBe("sankey.json");
	const data = await downloadBytes(download);
	await page.getByRole("textbox", { name: "Name for Exported wages", exact: true }).fill("Changed");
	await mode.uncheck();
	await expect(monthlyHeading).toHaveCount(0);
	const chooser = page.waitForEvent("filechooser");
	await page.getByRole("button", { name: "Import JSON", exact: true }).click();
	await (await chooser).setFiles({
		name: "sankey.json",
		mimeType: "application/json",
		buffer: data,
	});
	await expect(
		page.getByRole("textbox", { name: "Name for Exported wages", exact: true }),
	).toHaveValue("Exported wages");
	await expect(mode).toBeChecked();
	await expect(monthlyHeading).toBeVisible();
});

test.describe("localized amounts", () => {
	test.use({ locale: "de-DE" });

	test("shows optional node totals in the diagram and SVG export", async ({ page }) => {
		await page.goto("./");
		const mode = page.getByRole("switch", { name: "Budget Mode" });
		const settings = page.getByRole("button", { name: "Settings", exact: true });
		const toggle = page.getByRole("switch", { name: "Show amounts" });
		const salary = page.locator("#diagram text").filter({ hasText: "Salary" });
		await settings.click();
		await expect(toggle).not.toBeChecked();
		await toggle.check();
		await page.keyboard.press("Escape");
		await expect(salary).toHaveText("Salary 1.600");
		await expect(page.locator("#diagram text").filter({ hasText: "Budget" })).toHaveText(
			"Budget 2.000",
		);
		await mode.check();
		await page
			.getByRole("combobox", { name: "Frequency for link 1", exact: true })
			.selectOption("quarterly");
		await expect(salary).toHaveText("Salary 533,33");
		await settings.click();
		await page.getByRole("combobox", { name: "Currency" }).selectOption("EUR");
		await page.keyboard.press("Escape");
		await page.reload();
		await expect(salary).toHaveText("Salary 533,33 €");
		const svg = await downloadBytes(await exportDiagram(page, "SVG"));
		await expect(salary).toHaveCSS("font-weight", "400");
		await expect(salary.locator("tspan")).toHaveCSS("font-weight", "600");
		expect(svg.toString()).toMatch(/<tspan font-weight="600">Salary<\/tspan> 533,33\s€/);
		await mode.uncheck();
		await expect(salary).toHaveText("Salary 1.600");
		await settings.click();
		await toggle.uncheck();
		await page.keyboard.press("Escape");
		await expect(salary).toHaveText("Salary");
	});

	test("formats totals in the browser locale and restores currency from storage and JSON", async ({
		page,
	}) => {
		await page.goto("./");
		const settings = page.getByRole("banner").getByRole("button", { name: "Settings" });
		const mode = page.getByRole("switch", { name: "Budget Mode" });
		const currency = page.getByRole("combobox", { name: "Currency" });
		const income = page.getByRole("region", { name: "Budget Split" }).getByRole("listitem").first();
		await settings.click();
		await expect(currency).toHaveCount(0);
		await page.keyboard.press("Escape");
		await mode.check();
		await page
			.getByRole("combobox", { name: "Category for link 1", exact: true })
			.selectOption("income");
		await expect(income).toHaveText("Income 1.600,00");
		await settings.click();
		await expect(currency).toHaveValue("none");
		expect(
			await currency.evaluate((select: HTMLSelectElement) =>
				Array.from(select.options, (option) => option.value),
			),
		).toEqual(await page.evaluate(() => ["none", ...Intl.supportedValuesOf("currency")]));
		await expect(currency.locator('option[value="USD"]')).toHaveText(/USD — .*Dollar/i);
		await currency.selectOption("USD");
		await page.keyboard.press("Escape");
		await expect(income).toHaveText("Income 1.600,00 $");
		await settings.click();
		await currency.selectOption("KWD");
		await page.keyboard.press("Escape");
		await expect(income).toHaveText("Income 1.600,000 KWD");
		await expect(page.getByRole("textbox", { name: "Value for link 1", exact: true })).toHaveValue(
			/1\.600,000\sKWD/,
		);
		await mode.uncheck();
		await page.reload();
		await mode.check();
		await expect(income).toHaveText("Income 1.600,000 KWD");

		const pending = page.waitForEvent("download");
		await page.getByRole("button", { name: "Export JSON" }).click();
		const buffer = await downloadBytes(await pending);
		await settings.click();
		await currency.selectOption("none");
		await page.keyboard.press("Escape");
		await expect(income).toHaveText("Income 1.600,00");
		// Import into a browser whose currency picker omits the saved code.
		await page.addInitScript(() => {
			const supportedValuesOf = Intl.supportedValuesOf;
			Intl.supportedValuesOf = (key) => supportedValuesOf(key).filter((value) => value !== "KWD");
		});
		await page.reload();
		await settings.click();
		await expect(currency.locator('option[value="KWD"]')).toHaveCount(0);
		await page.keyboard.press("Escape");
		await page
			.locator("#import-file")
			.setInputFiles({ name: "budget.json", mimeType: "application/json", buffer });
		await expect(income).toHaveText("Income 1.600,000 KWD");
		await page.reload();
		await settings.click();
		await expect(currency).toHaveValue("KWD");
	});
});

test("node and budget category swatches survive reload, mode switches, and JSON import", async ({
	page,
}) => {
	await page.goto("./");
	const picker = page.getByRole("dialog");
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
	await page.getByRole("switch", { name: "Budget Mode" }).check();
	await page
		.getByRole("combobox", { name: "Category for link 1", exact: true })
		.selectOption("income");
	const categoryButton = page.getByRole("button", { name: "Color for Income", exact: true });
	await page.setViewportSize({ width: 280, height: 360 });
	await categoryButton.click();
	const options = picker.locator(".swatch-option");
	await expect(options).toHaveCount(48);
	expect(await picker.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
	await picker.getByRole("button", { name: "Deep Rose", exact: true }).click();
	const verifyIncome = async () => {
		await expect(page.locator(".budget-split-bar [data-category=income]")).toHaveCSS(
			"background-color",
			"rgb(155, 81, 128)",
		);
		await expect(page.locator(".link-category").first()).toHaveCSS(
			"background-image",
			/155, 81, 128/,
		);
		await expect(page.locator("#diagram rect").first()).toHaveAttribute("fill", "#9b5180");
		await expect(page.locator("#diagram path").first()).toHaveAttribute("stroke", "#9b5180");
	};
	await page.reload();
	await verifyIncome();
	const pending = page.waitForEvent("download");
	await page.getByRole("button", { name: "Export JSON" }).click();
	const data = await downloadBytes(await pending);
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
	await page.getByRole("switch", { name: "Budget Mode" }).uncheck();
	await expect(page.locator("#diagram rect").first()).toHaveAttribute("fill", "#297c71");
	await page.getByRole("button", { name: "Settings", exact: true }).click();
	await expect(picker.getByRole("combobox")).toHaveCount(3);
});

for (const theme of ["Light", "Dark"]) {
	test(`SVG and PNG render transparent diagrams with gradients in ${theme}`, async ({ page }) => {
		await page.goto("./");
		await page.getByRole("button", { name: "Theme: System", exact: true }).click();
		await page.getByRole("button", { name: theme, exact: true }).click();
		await page.getByRole("button", { name: "Settings", exact: true }).click();
		await page.getByRole("combobox", { name: "Link colors" }).selectOption("gradient");
		await page.getByRole("button", { name: "Close", exact: true }).click();
		const svgDownload = await exportDiagram(page, "SVG");
		expect(svgDownload.suggestedFilename()).toBe("sankey.svg");
		const xml = (await downloadBytes(svgDownload)).toString("utf8");
		const pngDownload = await exportDiagram(page, "PNG");
		expect(pngDownload.suggestedFilename()).toBe("sankey.png");
		const png = (await downloadBytes(pngDownload)).toString("base64");
		const expectedLabelColor = theme === "Light" ? [13, 15, 18] : [248, 249, 250];
		const rendered = await page.evaluate(
			async ({ xml, png, expectedLabelColor }) => {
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
									Math.round((x * canvas.width) / 853),
									Math.round((y * canvas.height) / 480),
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
					gradients: svgDocument.querySelectorAll("linearGradient").length,
				};
			},
			{ xml, png, expectedLabelColor },
		);
		expect(rendered.svg).toMatchObject({ width: 853, height: 480, cornerAlpha: 0 });
		expect(rendered.png).toMatchObject({ width: 1706, height: 960, cornerAlpha: 0 });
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
	});
}

for (const savedMode of ["flow", "budget"] as const) {
	test(`remembers ${savedMode} mode, frequencies, and categories across reload and JSON round trip`, async ({
		page,
	}) => {
		const legacy = {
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
		const mode = page.getByRole("switch", { name: "Budget Mode" });
		const firstCategory = page.getByRole("combobox", { name: "Category for link 1" });
		const secondCategory = page.getByRole("combobox", { name: "Category for link 2" });
		const firstFrequency = page.getByRole("combobox", { name: "Frequency for link 1" });
		const secondFrequency = page.getByRole("combobox", { name: "Frequency for link 2" });
		const amount = page.getByRole("textbox", { name: "Value for link 1" });
		await expect(mode).not.toBeChecked();
		await mode.check();
		await expect(firstFrequency).toHaveValue("monthly");
		await expect(firstCategory).toHaveValue("");
		await firstFrequency.selectOption("annually");
		await firstCategory.selectOption("income");
		await expect(page.locator("#diagram text")).toHaveText(["Income", "Budget"]);
		await expect(amount).toHaveValue("121");

		await mode.uncheck();
		await expect(firstFrequency).toHaveCount(0);
		await expect(firstCategory).toHaveCount(0);
		await expect(page.locator("#diagram text").first()).toHaveText("Income");
		await page.getByRole("button", { name: "Add link" }).click();
		await page.getByRole("combobox", { name: "Source for link 2" }).selectOption("a");
		await page.getByRole("combobox", { name: "Target for link 2" }).selectOption("b");
		await mode.setChecked(savedMode === "budget");
		await page.reload();
		await expect(mode).toBeChecked({ checked: savedMode === "budget" });
		await mode.check();
		await expect(firstFrequency).toHaveValue("annually");
		await expect(secondFrequency).toHaveValue("monthly");
		await expect(firstCategory).toHaveValue("income");
		await expect(secondCategory).toHaveValue("");
		await mode.setChecked(savedMode === "budget");

		const pending = page.waitForEvent("download");
		await page.getByRole("button", { name: "Export JSON" }).click();
		const buffer = await downloadBytes(await pending);
		expect(JSON.parse(buffer.toString())).toMatchObject({
			settings: { mode: savedMode },
			links: [{ value: 121, frequency: "annually", category: "income" }, { value: 1 }],
		});

		// Loading an older file replaces the current mode and link selections.
		await mode.check();
		await page.locator("#import-file").setInputFiles({
			name: "legacy.json",
			mimeType: "application/json",
			buffer: Buffer.from(JSON.stringify(legacy)),
		});
		await expect(mode).not.toBeChecked();
		await mode.check();
		await expect(firstFrequency).toHaveValue("monthly");
		await expect(firstCategory).toHaveValue("");
		await mode.setChecked(savedMode !== "budget");
		await page
			.locator("#import-file")
			.setInputFiles({ name: "saved.json", mimeType: "application/json", buffer });
		await expect(mode).toBeChecked({ checked: savedMode === "budget" });
		await mode.check();
		await expect(firstFrequency).toHaveValue("annually");
		await expect(secondFrequency).toHaveValue("monthly");
		await expect(firstCategory).toHaveValue("income");
		await expect(secondCategory).toHaveValue("");
		await expect(amount).toHaveValue("121");
	});
}
