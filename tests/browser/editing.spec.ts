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
		[true, "Budget Details", "Budget Items", "Cash Flows", "Add budget item", "Add cash flow"],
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
	await row.getByRole("combobox", { name: "Category for link 1" }).selectOption("savings");
	await row.getByRole("textbox").fill("888888888.88");
	for (const width of [
		280, 320, 360, 390, 525, 526, 527, 600, 767, 768, 769, 1023, 1024, 1025, 1280, 1440,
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
				category: rect(".link-category"),
				remove: rect(".link-delete"),
			};
		});
		const { source, target, amount, frequency, category, remove } = positions;
		expect(category.top).toBe(remove.top);
		expect(category.right).toBeLessThan(remove.left);
		if (width < 526) {
			expect(source.bottom).toBeLessThan(target.top);
			expect(target.bottom).toBeLessThan(amount.top);
			expect(amount.bottom).toBeLessThan(frequency.top);
			expect(frequency.bottom).toBeLessThan(category.top);
			expect(amount.right).toBe(source.right);
		} else {
			expect(source.top).toBe(target.top);
			expect(Math.abs(source.width - target.width)).toBeLessThan(1);
			expect(amount.top).toBe(frequency.top);
			expect(frequency.top).toBe(category.top);
			expect(amount.right).toBeLessThan(frequency.left);
			expect(frequency.right).toBeLessThan(category.left);
			if (width < 768) expect(target.bottom).toBeLessThan(amount.top);
			else expect(source.top).toBe(amount.top);
		}
		const heading = await page.locator("#diagram-heading").evaluate((element) => ({
			height: element.getBoundingClientRect().height,
			lineHeight: Number.parseFloat(getComputedStyle(element).lineHeight),
			truncated: element.scrollWidth > element.clientWidth,
		}));
		expect(heading.height).toBe(heading.lineHeight);
		if (width >= 768) expect(heading.truncated).toBe(false);
		const switchBounds = await page.locator(".budget-mode-switch").boundingBox();
		const settingsBounds = await page
			.getByRole("button", { name: "Settings", exact: true })
			.boundingBox();
		const themeBounds = await page.locator("#theme-button").boundingBox();
		if (!switchBounds || !settingsBounds || !themeBounds) throw new Error("Missing header control");
		expect(switchBounds.x + switchBounds.width).toBeLessThan(settingsBounds.x);
		expect(settingsBounds.x + settingsBounds.width).toBeLessThan(themeBounds.x);
		expect(themeBounds.x + themeBounds.width).toBeLessThanOrEqual(width);
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
			width,
		);
	}
});

test.describe("currency amount editing", () => {
	test.use({ locale: "de-DE" });

	test("uses the currency precision in the editor, Budget Split, and diagram", async ({ page }) => {
		await page.goto("./");
		await page.getByRole("switch", { name: "Budget Mode" }).check();
		await page
			.getByRole("combobox", { name: "Category for link 1", exact: true })
			.selectOption("income");
		const settings = page.getByRole("button", { name: "Settings", exact: true });
		const amount = page.getByRole("textbox", { name: "Value for link 1", exact: true });
		const income = page.getByRole("region", { name: "Budget Split" }).getByRole("listitem").first();
		const salary = page.locator("#diagram text").filter({ hasText: "Salary" });
		for (const [currency, value] of [
			["JPY", 12],
			["KWD", 12.345],
		] as const) {
			await settings.click();
			await page.getByRole("combobox", { name: "Currency" }).selectOption(currency);
			await page.getByRole("switch", { name: "Show amounts" }).check();
			await page.keyboard.press("Escape");
			const formatted = await page.evaluate(
				([currency, value]) =>
					new Intl.NumberFormat("de-DE", {
						style: "currency",
						currency,
						currencyDisplay: "narrowSymbol",
					}).format(value),
				[currency, value] as const,
			);
			for (const separator of [",", "."]) {
				await amount.fill("");
				await amount.pressSequentially(`12${separator}3456`);
				await amount.blur();
				await expect(amount).toHaveValue(formatted);
				await expect(income).toHaveText(`Income ${formatted}`);
				await expect(salary).toHaveText(`Salary ${formatted}`);
			}
		}
	});

	test("preserves existing precision and edits currency amounts with either decimal separator", async ({
		page,
	}) => {
		await page.goto("./");
		const amount = page.getByRole("textbox", { name: "Value for link 1", exact: true });
		const mode = page.getByRole("switch", { name: "Budget Mode" });
		await amount.fill("1234,5678");
		await mode.check();
		await page.getByRole("button", { name: "Settings", exact: true }).click();
		await page.getByRole("combobox", { name: "Currency" }).selectOption("EUR");
		await page.keyboard.press("Escape");
		await expect(amount).toHaveValue(/^1\.234,57\s€$/);
		await amount.focus();
		await expect(amount).toHaveValue("1234,5678");
		await amount.blur();
		await page.reload();
		await amount.focus();
		await expect(amount).toHaveValue("1234,5678");
		for (const separator of [".", ","]) {
			await amount.fill("");
			await amount.pressSequentially(`9876${separator}543`);
			await expect(amount).toHaveValue(`9876${separator}54`);
			await amount.blur();
			await expect(amount).toHaveValue(/^9\.876,54\s€$/);
		}
		await amount.focus();
		await amount.press("ControlOrMeta+a");
		await amount.pressSequentially("asdf");
		await expect(amount).toHaveValue("9876,54");
		await expect(amount).not.toHaveAttribute("aria-invalid", "true");
		await amount.fill("0");
		await amount.press("Enter");
		await expect(amount).toBeFocused();
		await expect(amount).toHaveValue("0");
		await expect(amount).toHaveAttribute("aria-invalid", "true");
		await amount.blur();
		await expect(amount).toHaveValue(/^9\.876,54\s€$/);
		await mode.uncheck();
		await expect(amount).toHaveValue("9876.54");
		await amount.fill("12,3456");
		await page.reload();
		await expect(amount).toHaveValue("12.3456");
	});
});
