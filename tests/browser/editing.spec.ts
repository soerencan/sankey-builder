import { expect, openMenu, setMode, test } from "./fixtures";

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
	const source = page.getByRole("combobox", { name: "Source, link 6", exact: true });
	const target = page.getByRole("combobox", { name: "Target, link 6", exact: true });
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

test("editor headings and add buttons follow the selected editor mode", async ({ page }) => {
	await page.goto("./");
	for (const [enabled, panel, nodes, links, addNode, addLink] of [
		[true, "Budget Details", "Budget Items", "Cash Flows", "Add budget item", "Add cash flow"],
		[false, "Data", "Nodes", "Links", "Add node", "Add link"],
	] as const) {
		await setMode(page, enabled ? "budget" : "flow");
		const editor = page.getByRole("region", { name: panel, exact: true });
		await expect(editor.getByRole("heading")).toHaveText([nodes, links]);
		await expect(editor.getByRole("button", { name: addNode, exact: true })).toBeVisible();
		await expect(editor.getByRole("button", { name: addLink, exact: true })).toBeVisible();
	}
});

test("only links have labels and the first link aligns with the second node on wide screens", async ({
	page,
}) => {
	await page.goto("./");
	const editor = page.locator("#link-editor");
	const rows = editor.locator(".link-row");
	for (const mode of ["flow", "budget"] as const) {
		await setMode(page, mode);
		const labels =
			mode === "budget"
				? ["Source", "Target", "Amount", "Frequency", "Category"]
				: ["Source", "Target", "Value"];
		for (const width of [390, 526, 767, 768, 1023, 1024, 1280]) {
			await page.setViewportSize({ width, height: 900 });
			await expect(page.locator("#node-editor :is(.editor-headings, label):visible")).toHaveCount(
				0,
			);
			const nodes = page.locator(".node-name");
			const start = await page
				.locator("#node-editor-heading")
				.evaluate(
					(el) => el.getBoundingClientRect().bottom + parseFloat(getComputedStyle(el).marginBottom),
				);
			expect((await nodes.first().boundingBox())?.y).toBe(start);
			const headings = editor.locator(".editor-headings span:visible");
			const mobileLabels = editor.locator(".editor-field > span:visible");
			if (width < 768) {
				await expect(headings).toHaveCount(0);
				const count = await rows.count();
				await expect(mobileLabels).toHaveText(Array(count).fill(labels).flat());
			} else {
				await expect(mobileLabels).toHaveCount(0);
				await expect(headings).toHaveText([...labels]);
				const heading = await headings.first().boundingBox();
				const source = await page.locator(".link-source").first().boundingBox();
				if (!heading || !source) throw new Error("Missing source heading or field");
				expect(source.y - heading.y - heading.height).toBe(8);
				if (width >= 1024) expect((await nodes.nth(1).boundingBox())?.y).toBe(source.y);
			}
			const visibleLabels = width < 768 ? mobileLabels : headings;
			const labelStarts = await visibleLabels.evaluateAll((elements) =>
				elements.map((label) => {
					const text = document.createRange();
					text.selectNodeContents(label);
					return text.getBoundingClientRect().x;
				}),
			);

			const fields = (width < 768 ? rows : rows.last()).locator(
				".editor-field > :is(button,input,select)",
			);
			expect(
				await fields.evaluateAll((elements) => elements.map((e) => e.getBoundingClientRect().x)),
			).toEqual(labelStarts);
		}
	}
});

test("Budget Mode keeps link fields and header actions usable through the layout breakpoints", async ({
	page,
}) => {
	await page.goto("./");
	await setMode(page, "budget");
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
		const menuBounds = await page.getByRole("button", { name: "Menu", exact: true }).boundingBox();
		const title = await page.getByRole("heading", { name: "Sankey Builder" }).boundingBox();
		if (!menuBounds || !title) throw new Error("Missing header controls");
		expect(menuBounds.x + menuBounds.width).toBeLessThan(title.x);
		expect(title.x + title.width).toBeLessThanOrEqual(width);
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
			width,
		);
	}
});

for (const action of ["click", "tap"] as const) {
	test(`only the first ${action} selects a Budget Mode amount`, async ({ page }) => {
		await page.goto("./");
		const amount = page.getByRole("textbox", { name: /^(Value|Amount) for link 1$/ });
		const selection = () =>
			amount.evaluate((input: HTMLInputElement) => [input.selectionStart, input.selectionEnd]);
		const left = { position: { x: 5, y: 16 } };
		await amount[action](left);
		expect(await selection()).toEqual([0, 0]);

		await setMode(page, "budget");
		const width = await amount.evaluate((input) => input.clientWidth);
		await amount[action]({ position: { x: width - 25, y: 16 } });
		await expect(amount).toHaveValue("1600");
		expect(await selection()).toEqual([0, 4]);
		await page.keyboard.type("25");
		await expect(amount).toHaveValue("25");
		await amount[action](left);
		expect(await selection()).toEqual([0, 0]);

		await amount.blur();
		await amount[action](left);
		expect(await selection()).toEqual([0, 2]);
	});
}

test("Budget Mode preserves drag selection and selects the whole amount on Tab", async ({
	page,
}) => {
	await page.goto("./");
	await setMode(page, "budget");
	const amount = page.getByRole("textbox", { name: "Amount for link 1", exact: true });
	await amount.scrollIntoViewIfNeeded();
	const box = await amount.boundingBox();
	if (!box) throw new Error("Missing amount field");
	const y = box.y + box.height / 2;
	await page.mouse.move(box.x + 5, y);
	await page.mouse.down();
	await page.mouse.move(box.x + box.width - 28, y, { steps: 8 });
	await page.mouse.up();
	const selected = () =>
		amount.evaluate((input: HTMLInputElement) =>
			input.value.slice(input.selectionStart ?? 0, input.selectionEnd ?? 0),
		);
	expect(["1", "16", "160"]).toContain(await selected());
	await page.keyboard.press("Tab");
	await page.keyboard.press("Shift+Tab");
	await expect(amount).toBeFocused();
	expect(await selected()).toBe("1600");
});

test("zero amounts survive reloads and only positive flows appear in the diagram", async ({
	page,
}) => {
	await page.goto("./");
	const amounts = page.getByRole("textbox", { name: /^(Value|Amount) for link / });
	const diagram = page.locator("#diagram svg");
	const first = amounts.first();
	await first.fill("0");
	await first.blur();
	await expect(diagram.locator("path")).toHaveCount(4);
	await page.reload();
	await expect(first).toHaveValue("0");

	await setMode(page, "budget");
	await page
		.getByRole("combobox", { name: "Category for link 2" })
		.selectOption({ label: "Transfer" });
	await expect(first).toHaveValue("€0.00");
	await expect(page.locator(".budget-rings")).toHaveCount(0);
	const splitHint = page.getByText(
		"Add an Income cash flow with a positive amount to display the budget split.",
	);
	const cashFlowHint = page.getByText(
		"Add a cash flow with a positive amount to display the diagram.",
	);
	await expect(splitHint).toBeVisible();
	await expect(cashFlowHint).toHaveCount(0);
	for (const field of await amounts.all()) await field.fill("0");
	await page.reload();
	await expect(amounts).toHaveCount(5);
	await expect(amounts.last()).toHaveValue("€0.00");
	await expect(diagram).toHaveCount(0);
	await expect(cashFlowHint).toBeVisible();
	await expect(splitHint).toBeVisible();

	await first.fill("0.50");
	await first.blur();
	await expect(first).toHaveValue("€0.50");
	await expect(diagram.locator("path")).toHaveCount(1);
	await expect(page.locator(".budget-rings")).toBeVisible();
	await expect(cashFlowHint).toHaveCount(0);
	await expect(splitHint).toHaveCount(0);
	await setMode(page, "flow");
	await expect(first).toHaveValue("0.5");
	await first.fill("0");
	await expect(diagram).toHaveCount(0);
	await expect(
		page.getByText("Add a link with a positive value to display the diagram."),
	).toBeVisible();
});

test("invalid amounts keep the usual focus styling and restore on blur in both modes", async ({
	page,
}) => {
	await page.goto("./");
	const amount = page.getByRole("textbox", { name: /^(Value|Amount) for link 1$/ });
	const appearance = () =>
		amount.evaluate((input) => {
			const { borderColor, boxShadow, outline } = getComputedStyle(input);
			return { borderColor, boxShadow, outline, rowHeight: input.parentElement?.offsetHeight };
		});
	for (const mode of ["flow", "budget"] as const) {
		if (mode === "budget") await setMode(page, mode);
		const original = await amount.inputValue();
		await amount.focus();
		const focused = await appearance();
		await amount.fill("1..2");
		await expect(amount).toHaveAccessibleDescription("Enter a number of 0 or more.");
		await expect(page.getByText("Enter a number of 0 or more.")).toBeHidden();
		expect(await appearance()).toEqual(focused);
		await amount.blur();
		await expect(amount).toHaveValue(original);
	}
});

test.describe("currency amount editing", () => {
	test.use({ locale: "de-DE" });

	test("uses the currency precision in the editor, Budget Split, and diagram", async ({ page }) => {
		await page.goto("./");
		await setMode(page, "budget");
		await page
			.getByRole("combobox", { name: "Category for link 2", exact: true })
			.selectOption({ label: "Transfer" });

		const amount = page.getByRole("textbox", { name: "Amount for link 1", exact: true });
		const income = page.getByRole("region", { name: "Budget Split" }).getByRole("listitem").first();
		const salary = page.locator("#diagram text").filter({ hasText: "Salary" });
		for (const [currency, value] of [
			["JPY", 12],
			["KWD", 12.345],
		] as const) {
			await openMenu(page);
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
				await expect(income).toHaveText(`Income ${formatted} 100 %`);
				await expect(salary).toHaveText(`Salary ${formatted}`);
			}
		}
	});

	test("preserves existing precision and edits currency amounts with either decimal separator", async ({
		page,
	}) => {
		await page.goto("./");
		const amount = page.getByRole("textbox", { name: /^(Value|Amount) for link 1$/ });
		await amount.fill("1234,5678");
		await setMode(page, "budget");
		await openMenu(page);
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
		await amount.fill("1..2");
		await amount.press("Enter");
		await expect(amount).toBeFocused();
		await expect(amount).toHaveValue("1..2");
		await expect(amount).toHaveAttribute("aria-invalid", "true");
		await amount.blur();
		await expect(amount).toHaveValue(/^9\.876,54\s€$/);
		await setMode(page, "flow");
		await expect(amount).toHaveValue("9876.54");
		await amount.fill("12,3456");
		await page.reload();
		await expect(amount).toHaveValue("12.3456");
	});
});
