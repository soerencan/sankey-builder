import { expect, test } from "./fixtures";

test.use({ viewport: { width: 390, height: 900 }, hasTouch: true });

test("adds a node and link, updates the diagram, and restores compact-screen edits", async ({
	page,
}) => {
	await page.goto("./");
	const diagram = page.getByRole("img", { name: "Sankey diagram" });
	await expect(diagram.locator("path")).toHaveCount(5);
	await page.getByRole("button", { name: "Add node", exact: true }).tap();
	const nodeName = page.getByRole("textbox", { name: "Name for Node 7", exact: true });
	await expect(nodeName).toBeFocused();
	await nodeName.fill("Emergency reserve");
	await expect(diagram.locator("text").filter({ hasText: /^Emergency reserve$/ })).toHaveCount(1);

	await page.getByRole("button", { name: "Add link", exact: true }).tap();
	const source = page.getByRole("combobox", { name: "Source for link 6", exact: true });
	const target = page.getByRole("combobox", { name: "Target for link 6", exact: true });
	const value = page.getByRole("textbox", { name: "Value for link 6", exact: true });
	await expect(source).toBeFocused();
	await source.selectOption({ label: "Budget" });
	await expect(diagram.locator("path")).toHaveCount(5);
	await target.selectOption({ label: "Emergency reserve" });
	await expect(diagram.locator("path")).toHaveCount(6);
	const link = diagram.locator("path").last();
	const widthBefore = Number(await link.getAttribute("stroke-width"));
	expect(widthBefore).toBeGreaterThan(0);
	await value.fill("400");
	await expect
		.poll(async () => Number(await link.getAttribute("stroke-width")))
		.toBeGreaterThan(widthBefore);
	const widthAfter = Number(await link.getAttribute("stroke-width"));

	await page.reload();
	await expect(
		page.getByRole("textbox", { name: "Name for Emergency reserve", exact: true }),
	).toHaveValue("Emergency reserve");
	await expect(source.locator("option:checked")).toHaveText("Budget");
	await expect(target.locator("option:checked")).toHaveText("Emergency reserve");
	await expect(value).toHaveValue("400");
	await expect(diagram.locator("path")).toHaveCount(6);
	await expect.poll(async () => Number(await link.getAttribute("stroke-width"))).toBe(widthAfter);
	expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("editor headings and add buttons follow the Budget Mode switch", async ({ page }) => {
	await page.goto("./");
	const mode = page.getByRole("switch", { name: "Budget Mode" });
	for (const [enabled, panel, nodes, links, addNode, addLink] of [
		[true, "Budget details", "Budget items", "Cash flows", "Add budget item", "Add cash flow"],
		[false, "Data", "Nodes", "Links", "Add node", "Add link"],
	] as const) {
		await mode.setChecked(enabled);
		const editor = page.getByRole("region", { name: panel, exact: true });
		await expect(editor.getByRole("heading")).toHaveText([panel, nodes, links]);
		await expect(editor.getByRole("button", { name: addNode, exact: true })).toBeVisible();
		await expect(editor.getByRole("button", { name: addLink, exact: true })).toBeVisible();
	}
});

test("Budget Mode keeps link fields and header actions usable through the layout breakpoints", async ({
	page,
}) => {
	await page.goto("./");
	await page.getByRole("switch", { name: "Budget Mode" }).check();
	const row = page.locator(".link-row").first();
	await row.getByRole("combobox", { name: "Frequency for link 1" }).selectOption("biannually");
	await row.getByRole("textbox").fill("888888.8888");
	for (const width of [
		280, 320, 360, 390, 600, 659, 660, 661, 768, 959, 960, 961, 1024, 1280, 1440,
	]) {
		await page.setViewportSize({ width, height: 900 });
		const positions = await row.evaluate((element) => {
			const rect = (selector: string) => {
				const field = element.querySelector(selector);
				if (!field) throw new Error(`Missing ${selector}`);
				return field.getBoundingClientRect().toJSON();
			};
			return {
				source: rect(".link-source"),
				target: rect(".link-target"),
				amount: rect(".link-value"),
				frequency: rect(".link-frequency"),
				remove: rect(".link-delete"),
			};
		});
		const { source, target, amount, frequency, remove } = positions;
		expect(frequency.top).toBe(remove.top);
		expect(frequency.right).toBeLessThan(remove.left);
		if (width < 660) {
			expect(source.bottom).toBeLessThan(target.top);
			expect(target.bottom).toBeLessThan(amount.top);
			expect(amount.bottom).toBeLessThan(frequency.top);
			expect(amount.right).toBe(source.right);
		} else {
			expect(source.top).toBe(frequency.top);
			expect(amount.right).toBeLessThan(frequency.left);
			expect(Math.abs(source.width - target.width)).toBeLessThan(1);
		}
		const heading = await page.locator("#diagram-heading").evaluate((element) => ({
			height: element.getBoundingClientRect().height,
			lineHeight: Number.parseFloat(getComputedStyle(element).lineHeight),
			truncated: element.scrollWidth > element.clientWidth,
		}));
		expect(heading.height).toBe(heading.lineHeight);
		if (width === 280) expect(heading.truncated).toBe(true);
		if (width >= 660) expect(heading.truncated).toBe(false);
		const switchBounds = await page.locator(".budget-mode-switch").boundingBox();
		const themeBounds = await page.locator("#theme-button").boundingBox();
		if (!switchBounds || !themeBounds) throw new Error("Missing header control");
		expect(switchBounds.x + switchBounds.width).toBeLessThan(themeBounds.x);
		expect(themeBounds.x + themeBounds.width).toBeLessThanOrEqual(width);
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
			width,
		);
	}
});
