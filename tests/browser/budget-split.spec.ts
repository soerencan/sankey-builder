import { expect, openMenu, setMode, test } from "./fixtures";

test("keeps monthly amounts in the legend and category colors in the menu without income", async ({
	page,
}) => {
	await page.goto("./");
	await setMode(page, "budget");
	const panel = page.getByRole("region", { name: "Budget Split", exact: true });
	const hint = panel.getByText(
		"Add an Income cash flow with a positive amount to display the budget split.",
	);
	const rings = panel.locator(".budget-rings");
	const category = (row: number) =>
		page.getByRole("combobox", { name: `Category for link ${row}` });
	const categories = ["Income", "Needs", "Wants", "Savings"];
	const legend = panel.getByRole("listitem");

	// A saved copy of the old example has the same links, all set to Transfer.
	for (const field of await page.getByRole("combobox", { name: /Category for link/ }).all()) {
		await field.selectOption({ label: "Transfer" });
	}
	await page.reload();
	await expect(hint).toBeVisible();
	await expect(legend).toHaveText(categories.map((name) => `${name} €0.00`));
	const legendRight = await panel
		.getByRole("list")
		.evaluate((list) => list.getBoundingClientRect().right);
	expect(
		await legend
			.first()
			.locator(".budget-amount")
			.evaluate((el) => el.getBoundingClientRect().right),
	).toBeCloseTo(legendRight, 0);
	await expect(panel.getByRole("button")).toHaveCount(0);
	const menu = await openMenu(page);
	for (const name of categories) {
		await expect(menu.getByRole("button", { name: `Color for ${name}` })).toBeEnabled();
	}
	const income = menu.getByRole("button", { name: "Color for Income" });
	await income.click();
	await page.getByRole("button", { name: "Deep Rose", exact: true }).click();
	await expect(income).toBeFocused();
	await expect(income.locator(".color-swatch")).toHaveCSS("background-color", "rgb(155, 81, 128)");
	await page.keyboard.press("Escape");

	await category(3).selectOption("needs");
	await page.getByRole("combobox", { name: "Frequency for link 3" }).selectOption("quarterly");
	const amounts = ["Income €0.00", "Needs €333.33", "Wants €0.00", "Savings €0.00"];
	await page.getByRole("button", { name: "Add cash flow" }).click();
	await category(6).selectOption("income");
	await expect(hint).toBeVisible();
	await expect(rings).toHaveCount(0);
	await expect(legend).toHaveText(amounts);
	const hintSize = await hint.evaluate((el) => [el.clientWidth, el.clientHeight]);

	await category(1).selectOption("income");
	await expect(hint).toHaveCount(0);
	const chartSize = await rings.evaluate((svg: SVGSVGElement) => {
		const viewBox = svg.viewBox.baseVal;
		const scale = svg.getBoundingClientRect().width / viewBox.width;
		return [svg.clientWidth, Math.round(-2 * viewBox.y * scale)];
	});
	expect(chartSize).toEqual(hintSize);
	await expect(rings.locator('circle[data-category="income"]')).toHaveCSS(
		"stroke",
		"rgb(155, 81, 128)",
	);
	await category(1).selectOption({ label: "Transfer" });
	await expect(hint).toBeVisible();
	await expect(rings).toHaveCount(0);
	await expect(legend).toHaveText(amounts);
	await expect(panel.locator(".color-swatch").first()).toHaveCSS(
		"background-color",
		"rgb(155, 81, 128)",
	);
});

test("shows the default 50/30/20 split and updates monthly totals at every width", async ({
	page,
}) => {
	await page.goto("./");
	const monthlyAverage = page.getByRole("region", { name: "Monthly Average", exact: true });
	const panel = monthlyAverage.getByRole("region", { name: "Budget Split", exact: true });
	const legend = panel.getByRole("listitem");
	const amount = (row: number) => page.getByRole("textbox", { name: `Amount for link ${row}` });

	await setMode(page, "budget");
	await expect(legend).toHaveText([
		"Income €2,000.00 100%",
		"Needs €1,000.00 50%",
		"Wants €600.00 30%",
		"Savings €400.00 20%",
	]);
	await amount(2).fill("1200");
	await page.getByRole("combobox", { name: "Frequency for link 2" }).selectOption("quarterly");
	await amount(3).fill("960");
	await amount(4).fill("540");

	await expect(monthlyAverage.getByRole("heading", { level: 2 })).toHaveText("Monthly Average");
	await expect(monthlyAverage.getByRole("heading", { level: 3 })).toHaveText([
		"Budget Split",
		"Cash Flow",
	]);
	const rings = panel.locator(".budget-rings");
	const key = rings.locator(".budget-split-legend");
	const incomeTotal = key.locator('[data-category="income"]');
	await expect(incomeTotal.locator(".budget-label")).toHaveCSS("font-weight", "400");
	const shares = rings.locator(".budget-share");
	const amounts = rings.locator(".budget-amount");
	await expect(shares.first()).toHaveCSS("font-weight", "700");
	await expect(amounts).toHaveCount(0);
	await expect(shares.first()).toHaveText("100%");
	await expect(rings.locator("polyline")).toHaveCount(4);
	await expect(incomeTotal.locator("circle")).toHaveCSS("fill", "rgb(88, 178, 163)");
	await expect(legend).toHaveText([
		"Income €2,000.00 100%",
		"Needs €960.00 48%",
		"Wants €540.00 27%",
		"Savings €400.00 20%",
		"Unallocated €100.00 5%",
	]);
	await expect(key.locator(".budget-label")).toHaveText([
		"Income",
		"Needs",
		"Wants",
		"Savings",
		"Unallocated",
	]);
	const arc = (category: string) => rings.locator(`circle[data-category="${category}"]`);
	const unallocated = key.locator('[data-category="unallocated"]');
	await expect(panel.getByRole("button")).toHaveCount(0);
	await expect(unallocated.locator("circle")).toHaveCSS(
		"fill",
		await arc("unallocated").evaluate((el) => getComputedStyle(el).stroke),
	);
	await expect(shares.filter({ hasText: "5%" })).toHaveCount(1);
	await expect(arc("income")).toHaveCSS("stroke", "rgb(88, 178, 163)");
	await expect(arc("income")).toHaveCSS("stroke-dasharray", "none");
	const incomeRadius = Number(await arc("income").getAttribute("r"));
	for (const [category, end, color] of [
		["needs", 0.48, "rgb(82, 139, 237)"],
		["wants", 0.75, "rgb(175, 133, 223)"],
		["savings", 0.95, "rgb(220, 178, 79)"],
	] as const) {
		expect(Number(await arc(category).getAttribute("r"))).toBeGreaterThan(incomeRadius);
		await expect(arc(category)).toHaveAttribute("stroke-dasharray", `${end} 1`);
		await expect(arc(category)).toHaveCSS("stroke", color);
	}
	const cashFlow = monthlyAverage.getByRole("region", { name: "Cash Flow", exact: true });
	const budgetItems = page.getByRole("region", { name: "Budget Items", exact: true });
	const handle = page.getByRole("separator", { name: "Resize diagram preview" });
	const initialViewBox = await rings.getAttribute("viewBox");
	for (const width of [1280, 1024, 1023, 768, 390, 280]) {
		await page.setViewportSize({ width, height: 900 });
		const bodyWidth = await panel.locator(".budget-split-body").evaluate((el) => el.clientWidth);
		const ringBox = await rings.boundingBox();
		if (!ringBox) throw new Error("Missing chart");
		expect(ringBox.width).toBeLessThanOrEqual(bodyWidth + 1);
		const chart = await cashFlow.boundingBox();
		const split = await panel.boundingBox();
		const items = await budgetItems.boundingBox();
		if (!chart || !split || !items) throw new Error("Missing budget section");
		expect(split.x).toBe(items.x);
		expect(split.width).toBe(items.width);
		if (width >= 1024) expect(chart.x).toBe(split.x + split.width);
		else expect(chart.y).toBeGreaterThanOrEqual(split.y + split.height - 1);
		if (width >= 768) {
			const controls = await handle.boundingBox();
			expect(controls?.y).toBeGreaterThanOrEqual(chart.y + chart.height);
		} else await expect(handle).toBeHidden();
		const positions = await key
			.locator("g")
			.evaluateAll((rows) => rows.map((row) => row.getBoundingClientRect().toJSON()));
		for (const [index, rect] of positions.entries()) {
			expect(rect.top).toBeGreaterThan(ringBox.y + ringBox.height / 2);
			expect(rect.bottom).toBeLessThanOrEqual(ringBox.y + ringBox.height + 1);
			expect(rect.left).toBeGreaterThanOrEqual(ringBox.x);
			expect(rect.right).toBeLessThanOrEqual(ringBox.x + ringBox.width + 1);
			for (const other of positions.slice(index + 1)) {
				expect(other.top >= rect.bottom || other.left >= rect.right).toBe(true);
			}
		}
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
	}
	await page.setViewportSize({ width: 1280, height: 900 });
	const canvas = cashFlow.locator(".sankey-canvas");
	const initialWidth = (await canvas.boundingBox())?.width ?? 0;
	await handle.press("End");
	await expect
		.poll(async () => (await canvas.boundingBox())?.width ?? 0)
		.toBeGreaterThan(initialWidth);
	expect(await rings.getAttribute("viewBox")).toBe(initialViewBox);

	await amount(5).fill("500");
	await expect(arc("savings")).toHaveCSS("stroke-dasharray", "none");
	await expect(legend).toHaveCount(4);
	await expect(arc("income")).toHaveCSS("stroke-dasharray", "none");
	await amount(5).fill("504");
	await expect(legend.last()).toHaveText("Overallocated €4.00 <1%");
	await expect(arc("savings")).toHaveCSS("stroke-dasharray", "none");
	await expect(arc("income")).toHaveAttribute("stroke-dasharray", `${2000 / 2004} 1`);
	await amount(5).fill("752.01");
	await expect(legend).toHaveText([
		"Income €2,000.00 100%",
		"Needs €960.00 48%",
		"Wants €540.00 27%",
		"Savings €752.01 38%",
		"Overallocated €252.01 13%",
	]);
	await expect(panel.getByRole("button")).toHaveCount(0);
	await expect(key.locator('[data-category="overallocated"] circle')).toBeVisible();
	const incomeShare = 2000 / (960 + 540 + 752.01);
	await expect(arc("income")).toHaveAttribute("stroke-dasharray", `${incomeShare} 1`);
	await expect(rings.locator("polyline")).toHaveCount(5);
	expect(await shares.allTextContents()).toEqual(
		expect.arrayContaining(["13%", "100%", "48%", "27%", "38%"]),
	);
	await openMenu(page);
	await page.getByRole("switch", { name: "Show amounts" }).check();
	await page.keyboard.press("Escape");
	for (const [share, formatted] of [
		["13%", "€252.01"],
		["100%", "€2,000.00"],
		["48%", "€960.00"],
		["27%", "€540.00"],
		["38%", "€752.01"],
	]) {
		const percentage = rings.getByText(share, { exact: true });
		const amountLabel = percentage.locator("..").locator(".budget-amount");
		await expect(amountLabel).toHaveText(formatted);
		await expect(percentage).toHaveCSS("font-weight", "700");
		await expect(amountLabel).toHaveCSS("font-weight", "400");
		await expect(amountLabel).toHaveCSS(
			"fill",
			await percentage.evaluate((el) => getComputedStyle(el).fill),
		);
	}
	await amount(5).fill("499.99");
	await expect(legend.last()).toHaveText("Unallocated €0.01 <1%");
	await expect(arc("income")).toHaveCSS("stroke-dasharray", "none");

	await setMode(page, "flow");
	await expect(panel).toHaveCount(0);
});

test("the handle scales the whole Budget Split without reflowing its labels or legend", async ({
	page,
}) => {
	await page.goto("./");
	await setMode(page, "budget");
	const rings = page.locator(".budget-rings");
	const handle = page.getByRole("separator", { name: "Resize diagram preview" });
	const layout = () =>
		rings.evaluate((svg: SVGSVGElement) => ({
			viewBox: svg.getAttribute("viewBox"),
			fontSizes: Array.from(
				new Set(
					Array.from(svg.querySelectorAll("text"), (text) => getComputedStyle(text).fontSize),
				),
			),
			positions: Array.from(svg.querySelectorAll(".budget-split-legend g"), (item) =>
				item.getAttribute("transform"),
			),
			connectors: Array.from(svg.querySelectorAll("polyline"), (line) =>
				line.getAttribute("points"),
			),
		}));
	for (const showAmounts of [false, true]) {
		await page.setViewportSize({ width: 1440, height: 900 });
		await openMenu(page);
		await page.getByRole("switch", { name: "Show amounts" }).setChecked(showAmounts);
		await page.keyboard.press("Escape");
		await handle.press("Home");
		const initial = await layout();
		expect(initial.positions).toHaveLength(4);
		expect(initial.fontSizes).toHaveLength(1);
		const height = () => rings.evaluate((svg) => svg.getBoundingClientRect().height);
		await expect.poll(height).toBeCloseTo(240, 0);
		await handle.press("End");
		await expect.poll(height).toBeGreaterThan(240);
		expect(await layout()).toEqual(initial);
		for (const width of [768, 1024, 1280, 390, 280]) {
			await page.setViewportSize({ width, height: 900 });
			expect(await layout()).toEqual(initial);
			if (width < 768) {
				const body = page.locator(".budget-split-body");
				expect((await rings.boundingBox())?.width).toBe((await body.boundingBox())?.width);
			}
		}
	}
});

test("the handle follows the pointer while both stacked charts grow", async ({ page }) => {
	await page.setViewportSize({ width: 900, height: 1250 });
	await page.goto("./");
	await setMode(page, "budget");
	const handle = page.getByRole("separator", { name: "Resize diagram preview" });
	await handle.press("Home");
	await expect(handle).toHaveAttribute("aria-valuenow", "240");
	const start = await handle.boundingBox();
	if (!start) throw new Error("Missing preview handle");
	const x = start.x + start.width / 2;
	const y = start.y + start.height / 2;
	await page.mouse.move(x, y);
	await page.mouse.down();
	await page.mouse.move(x, y + 80, { steps: 8 });
	await page.mouse.up();
	await expect(handle).toHaveAttribute("aria-valuenow", "280");
	expect((await handle.boundingBox())?.y).toBeCloseTo(start.y + 80, 0);
});

test("inner connectors start at each arc midpoint and end horizontally beside the label", async ({
	page,
}) => {
	await page.goto("./");
	await setMode(page, "budget");
	const rings = page.locator(".budget-rings");
	const wants = page.getByRole("textbox", { name: "Amount for link 4" });
	for (const showAmounts of [false, true]) {
		await openMenu(page);
		await page.getByRole("switch", { name: "Show amounts" }).setChecked(showAmounts);
		await page.keyboard.press("Escape");
		for (const value of [600.01, 800, 1100, 2600]) {
			await wants.fill(String(value));
			const sizes = await rings
				.locator("text")
				.evaluateAll((labels) => labels.map((label) => getComputedStyle(label).fontSize));
			expect(new Set(sizes).size).toBe(1);
			const fraction = 2000 / (1400 + value);
			for (const [index, category] of ["overallocated", "income"].entries()) {
				const label = rings.locator(`[data-label="${category}"]`);
				const anchor = category === "overallocated" ? "start" : "end";
				await expect(label).toHaveAttribute("text-anchor", anchor);
				const points = await label
					.locator("polyline")
					.evaluate((line: SVGPolylineElement) =>
						Array.from(line.points, ({ x, y }) => ({ x, y })),
					);
				const start = points[0];
				const [approach, bend, end] = points.slice(-3);
				const angle = Math.PI * (fraction + 1 - index);
				const radius = Math.hypot(start.x, start.y);
				expect(start.x).toBeCloseTo(Math.sin(angle) * radius);
				expect(start.y).toBeCloseTo(-Math.cos(angle) * radius);
				expect(end.y).toEqual(bend.y);
				if (showAmounts && Math.abs(start.x) < Math.abs(bend.x)) {
					expect(points).toHaveLength(4);
					expect(approach.x).toEqual(bend.x);
					expect(Math.abs(approach.y)).toBeGreaterThan(Math.abs(bend.y));
				} else expect(points).toHaveLength(3);
				expect((bend.x - approach.x) * (end.x - bend.x)).toBeGreaterThanOrEqual(0);
				const edge = Number(await label.locator(".budget-share").getAttribute("x"));
				expect(anchor === "start" ? edge > end.x : edge < end.x).toBe(true);
				if (showAmounts)
					await expect(label.locator(".budget-amount")).toHaveAttribute("x", String(edge));
			}
		}
	}
});

test("switching modes shows cash-flow colors in the category dropdown and restores Flow gradients", async ({
	page,
}) => {
	await page.goto("./");

	const dialog = await openMenu(page);
	const linkColors = dialog.getByRole("combobox", { name: "Link colors" });
	await linkColors.selectOption("gradient");
	await dialog.getByRole("button", { name: "Close" }).click();

	await setMode(page, "budget");
	const category = (row: number) =>
		page.getByRole("combobox", { name: `Category for link ${row}` });
	await category(2).selectOption({ label: "Transfer" });
	const diagram = page.getByRole("img", { name: "Sankey diagram" });
	const fills = diagram.locator("rect");
	const strokes = diagram.locator("path");
	const income = "rgb(88, 178, 163)";
	const neutral = "rgb(150, 153, 158)";
	await expect(strokes.nth(0)).toHaveCSS("stroke", income);
	await expect(fills.nth(0)).toHaveCSS("fill", income);
	await expect(page.locator(".node-row .color-swatch")).toHaveCount(0);
	await expect(category(2).locator("option").last()).toHaveText("Transfer");
	await expect(category(2).locator("option:checked")).toHaveText("Transfer");
	await expect(category(1)).toHaveCSS("background-image", /radial-gradient.*88, 178, 163/);
	const silverDot = /radial-gradient\([^,]+, rgb\(189, 194, 202\) 94%/;
	await expect(category(2)).toHaveCSS("background-image", silverDot);
	await expect(category(3)).toHaveCSS("background-image", /radial-gradient.*82, 139, 237/);
	await expect(strokes.nth(1)).toHaveCSS("stroke", neutral);
	await expect(fills.nth(2)).toHaveCSS("fill", neutral);
	await expect(diagram.locator("linearGradient")).toHaveCount(0);

	// Budget already has mixed flows. Making it an income source takes precedence.
	await category(4).selectOption("income");
	await expect(fills.nth(2)).toHaveCSS("fill", income);
	await expect(category(4)).toHaveCSS("background-image", /radial-gradient.*88, 178, 163/);
	await expect(strokes.nth(2)).toHaveCSS("stroke", "rgb(82, 139, 237)");
	await category(4).selectOption({ label: "Transfer" });
	await expect(category(4)).toHaveValue("");
	await expect(category(4)).toHaveCSS("background-image", silverDot);
	await expect(strokes.nth(3)).toHaveCSS("stroke", neutral);

	await openMenu(page);
	await expect(dialog.getByRole("combobox", { name: "Color saturation" })).toHaveCount(0);
	await expect(dialog.getByRole("combobox", { name: "Item alignment" })).toBeVisible();
	const cashFlowColors = dialog.getByRole("combobox", { name: "Cash flow colors" });
	await expect(cashFlowColors.locator("option")).toHaveText(["Solid", "Gradient"]);
	await expect(cashFlowColors).toHaveValue("solid");
	await cashFlowColors.selectOption("gradient");
	const incomeGradient = diagram.locator("#link-grad-0 stop");
	await expect(incomeGradient.first()).toHaveCSS("stop-color", income);
	await expect(incomeGradient.last()).toHaveCSS("stop-color", neutral);
	await expect(strokes.first()).toHaveAttribute("stroke", "url(#link-grad-0)");
	await page.reload();
	await openMenu(page);
	await expect(cashFlowColors).toHaveValue("gradient");
	await cashFlowColors.selectOption("solid");
	await expect(strokes.first()).toHaveCSS("stroke", income);
	await dialog.getByRole("button", { name: "Close" }).click();
	await setMode(page, "flow");
	await expect(page.locator(".node-row .color-swatch")).toHaveCount(6);
	await expect(strokes.first()).toHaveAttribute("stroke", "url(#link-grad-0)");
	await expect(diagram.locator("linearGradient")).toHaveCount(5);
	await openMenu(page);
	await expect(dialog.getByRole("combobox", { name: "Node alignment" })).toBeVisible();
	await expect(linkColors).toHaveValue("gradient");
});
