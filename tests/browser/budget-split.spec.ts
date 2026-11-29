import { expect, test } from "./fixtures";

test("shows the monthly split of tagged income and wraps its legend on small screens", async ({
	page,
}) => {
	await page.goto("./");
	const mode = page.getByRole("switch", { name: "Budget Mode" });
	const panel = page.getByRole("region", { name: "Budget Split" });
	const legend = panel.getByRole("listitem");
	const category = (row: number) =>
		page.getByRole("combobox", { name: `Category for link ${row}` });
	const amount = (row: number) => page.getByRole("textbox", { name: `Value for link ${row}` });

	await mode.check();
	await category(3).selectOption("needs");
	await expect(panel).toHaveCount(0);
	await page.getByRole("button", { name: "Add cash flow" }).click();
	await category(6).selectOption("income");
	await expect(panel).toHaveCount(0);

	await category(1).selectOption("income");
	await category(2).selectOption("income");
	await amount(2).fill("1200");
	await page.getByRole("combobox", { name: "Frequency for link 2" }).selectOption("quarterly");
	await amount(3).fill("960");
	await category(4).selectOption("wants");
	await amount(4).fill("540");
	await category(5).selectOption("savings");

	const incomeTotal = legend.first();
	await expect(incomeTotal.locator("strong")).toHaveCSS("font-weight", "600");
	await expect(incomeTotal).toHaveCSS("font-weight", "400");
	await expect(incomeTotal.locator(".color-swatch")).toHaveCSS(
		"background-color",
		"rgb(88, 178, 163)",
	);
	await expect(legend).toHaveText([
		"Income 2,000.00",
		"Needs 960.00 (48%)",
		"Wants 540.00 (27%)",
		"Savings 400.00 (20%)",
		"Unallocated 100.00 (5%)",
	]);
	await expect(legend.locator("strong")).toHaveText([
		"Income",
		"Needs",
		"Wants",
		"Savings",
		"Unallocated",
	]);
	const bar = panel.locator(".budget-split-bar");
	const unallocated = legend.filter({ hasText: "Unallocated" });
	await expect(unallocated.getByRole("button")).toHaveCount(0);
	await expect(unallocated.locator(".color-swatch")).toHaveCount(0);
	const allocationBand = bar.locator(".budget-allocation-band");
	const allocatedFraction = await allocationBand.evaluate((band) => {
		const filledWidth = Array.from(band.children).reduce(
			(width, fill) => width + fill.getBoundingClientRect().width,
			0,
		);
		return filledWidth / band.getBoundingClientRect().width;
	});
	expect(allocatedFraction).toBeCloseTo(0.95, 3);
	const incomeBar = bar.locator('[data-category="income"]');
	for (const [category, color] of Object.entries({
		income: "rgb(88, 178, 163)",
		needs: "rgb(82, 139, 237)",
		wants: "rgb(175, 133, 223)",
		savings: "rgb(220, 178, 79)",
	})) {
		await expect(bar.locator(`[data-category="${category}"]`)).toHaveCSS("background-color", color);
	}
	const incomeWidthFraction = () =>
		incomeBar.evaluate((fill) => {
			const track = fill.parentElement;
			if (!track) throw new Error("Income bar is missing its track");
			return fill.getBoundingClientRect().width / track.getBoundingClientRect().width;
		});
	expect(await incomeWidthFraction()).toBeCloseTo(1, 3);
	for (const width of [1280, 280]) {
		await page.setViewportSize({ width, height: 900 });
		const income = await incomeBar.boundingBox();
		const allocation = await bar.locator('[data-category="needs"]').boundingBox();
		if (!income || !allocation) throw new Error("Missing budget split bands");
		expect(income.y + income.height).toBe(allocation.y);
		const positions = await legend.evaluateAll((items) =>
			items.map((item) => item.getBoundingClientRect().toJSON()),
		);
		expect(positions[0].top).toBeGreaterThan(allocation.y + allocation.height);
		expect(positions.every((rect) => rect.left >= 0 && rect.right <= width)).toBe(true);
		expect(positions.some((rect) => rect.top > positions[0].top)).toBe(width === 280);
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
	}

	await amount(5).fill("500");
	await expect(panel.locator('[data-category="unallocated"]')).toHaveCount(0);
	await amount(5).fill("504");
	await expect(panel.locator(".budget-income-marker")).toBeVisible();
	await amount(5).fill("752.01");
	await expect(legend).toHaveText([
		"Income 2,000.00",
		"Needs 960.00 (48%)",
		"Wants 540.00 (27%)",
		"Savings 752.01 (38%)",
	]);
	await expect(panel.getByText(/over income/i)).toHaveCount(0);
	const markerBox = await panel.locator(".budget-income-marker").boundingBox();
	const barBox = await bar.boundingBox();
	if (!markerBox || !barBox) throw new Error("Missing budget bar or income marker");
	expect(markerBox.y).toBe(barBox.y);
	expect(markerBox.height).toBe(barBox.height);
	const markerPosition = (markerBox.x + markerBox.width / 2 - barBox.x) / barBox.width;
	expect(markerPosition).toBeCloseTo(2000 / (960 + 540 + 752.01), 3);
	expect(await incomeWidthFraction()).toBeCloseTo(markerPosition, 3);
	await amount(5).fill("499.99");
	await expect(legend.last()).toHaveText("Unallocated 0.01 (<1%)");

	await mode.uncheck();
	await expect(panel).toHaveCount(0);
});

test("switching modes shows cash-flow colors in the category dropdown and restores Flow gradients", async ({
	page,
}) => {
	await page.goto("./");
	const settingsButton = page.getByRole("button", { name: "Settings" });
	const dialog = page.getByRole("dialog", { name: "Settings" });
	const linkColors = dialog.getByRole("combobox", { name: "Link colors" });
	await settingsButton.click();
	await linkColors.selectOption("gradient");
	await dialog.getByRole("button", { name: "Close" }).click();

	const mode = page.getByRole("switch", { name: "Budget Mode" });
	await mode.check();
	const category = (row: number) =>
		page.getByRole("combobox", { name: `Category for link ${row}` });
	await category(1).selectOption("income");
	await category(3).selectOption("needs");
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
	const transferStyle = await category(2).evaluate((select) => {
		const { color, backgroundImage } = getComputedStyle(select);
		return { color, backgroundImage };
	});
	expect(transferStyle.backgroundImage).toMatch(
		/radial-gradient\([^,]+, (transparent|rgba\(0, 0, 0, 0\))/,
	);
	expect(transferStyle.backgroundImage.split("radial-gradient")[1]).toContain(transferStyle.color);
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
	await expect(category(4)).toHaveCSS("background-image", transferStyle.backgroundImage);
	await expect(strokes.nth(3)).toHaveCSS("stroke", neutral);

	await settingsButton.click();
	await expect(dialog.getByRole("combobox", { name: "Color saturation" })).toHaveCount(0);
	await expect(linkColors.locator("option")).toHaveText(["Solid", "Gradient"]);
	await expect(linkColors).toHaveValue("solid");
	await linkColors.selectOption("gradient");
	const incomeGradient = diagram.locator("#link-grad-0 stop");
	await expect(incomeGradient.first()).toHaveCSS("stop-color", income);
	await expect(incomeGradient.last()).toHaveCSS("stop-color", neutral);
	await expect(strokes.first()).toHaveAttribute("stroke", "url(#link-grad-0)");
	await page.reload();
	await settingsButton.click();
	await expect(linkColors).toHaveValue("gradient");
	await linkColors.selectOption("solid");
	await expect(strokes.first()).toHaveCSS("stroke", income);
	await dialog.getByRole("button", { name: "Close" }).click();
	await mode.uncheck();
	await expect(page.locator(".node-row .color-swatch")).toHaveCount(6);
	await expect(strokes.first()).toHaveAttribute("stroke", "url(#link-grad-0)");
	await expect(diagram.locator("linearGradient")).toHaveCount(5);
	await settingsButton.click();
	await expect(linkColors).toHaveValue("gradient");
});
