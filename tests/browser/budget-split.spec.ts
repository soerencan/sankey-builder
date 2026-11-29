import { expect, test } from "./fixtures";

test("shows the monthly split of tagged income and wraps its legend on small screens", async ({
	page,
}) => {
	await page.goto("./");
	const mode = page.getByRole("switch", { name: "Budget Mode" });
	const panel = page.getByRole("region", { name: "Budget split" });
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

	await expect(legend).toHaveText(["Needs 48%", "Wants 27%", "Savings 20%", "Unallocated 5%"]);
	for (const width of [1280, 280]) {
		await page.setViewportSize({ width, height: 900 });
		const positions = await legend.evaluateAll((items) =>
			items.map((item) => item.getBoundingClientRect().toJSON()),
		);
		expect(positions.every((rect) => rect.left >= 0 && rect.right <= width)).toBe(true);
		expect(positions[3].top > positions[0].top).toBe(width === 280);
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
	}

	await amount(5).fill("500");
	await expect(legend).toHaveText(["Needs 48%", "Wants 27%", "Savings 25%"]);
	await amount(5).fill("504");
	await expect(panel.getByText("<1% over income")).toBeVisible();
	await amount(5).fill("752");
	await expect(legend).toHaveText(["Needs 48%", "Wants 27%", "Savings 38%"]);
	await expect(panel.getByText("13% over income")).toBeVisible();
	const markerPosition = await panel.locator(".budget-income-marker").evaluate((marker) => {
		const bar = marker.parentElement?.getBoundingClientRect();
		if (!bar) throw new Error("Income marker is missing its bar");
		const tick = marker.getBoundingClientRect();
		return (tick.left + tick.width / 2 - bar.left) / bar.width;
	});
	expect(markerPosition).toBeCloseTo(1 / 1.126, 3);

	await mode.uncheck();
	await expect(panel).toHaveCount(0);
});
