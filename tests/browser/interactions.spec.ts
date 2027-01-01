import { expect, openMenu, setMode, test } from "./fixtures";

test("loads the built app and restores edits after a reload", async ({ page }) => {
	await page.goto("./");
	await expect(page.getByRole("img", { name: "Sankey diagram" })).toBeVisible();
	await page.getByRole("textbox", { name: "Name for Salary", exact: true }).fill("Wages");
	await page.reload();
	await expect(page.getByRole("textbox", { name: "Name for Wages", exact: true })).toHaveValue(
		"Wages",
	);
	await page.getByRole("link", { name: "Third-party licenses" }).click();
	await expect(page.getByRole("heading", { name: "Third-Party Licenses" })).toBeVisible();
	await page.getByRole("link", { name: "Back to the app" }).click();
	await expect(page).toHaveURL(/\/sankey-builder\/$/);
});

test.describe("Menu pointer focus", () => {
	test.use({ hasTouch: true });

	for (const action of ["click", "tap"] as const) {
		test(`${action} opens and closes the menu without focus rings`, async ({ page }) => {
			if (action === "tap") await page.setViewportSize({ width: 390, height: 844 });
			await page.goto("./");
			const trigger = page.getByRole("button", { name: "Menu", exact: true });
			const menu = page.getByRole("dialog", { name: "Menu", exact: true });
			const close = menu.getByRole("button", { name: "Close", exact: true });
			await trigger[action]();
			await expect(menu).toBeFocused();
			await page.keyboard.press("Meta");
			await expect(menu).toHaveCSS("outline-style", "none");
			await expect(close).toHaveCSS("outline-style", "none");
			await page.keyboard.press("Space");
			await expect(menu).toBeVisible();
			await close[action]();
			await expect(trigger).toBeFocused();
			await page.keyboard.press("Meta");
			await expect(trigger).toHaveCSS("outline-style", "none");

			await trigger[action]();
			await page.keyboard.press("Tab");
			await expect(close).toBeFocused();
			await expect(close).toHaveCSS("outline-style", "solid");
			await page.keyboard.press("Space");
			await expect(menu).toBeHidden();
			await expect(trigger).toBeFocused();

			await trigger[action]();
			await page.keyboard.press("Escape");
			await expect(trigger).toBeFocused();
			await expect(trigger).toHaveCSS("outline-style", "solid");
		});
	}
});

test("Tab reaches the category colors after Currency and Escape returns to the menu", async ({
	page,
}) => {
	await page.goto("./");
	await setMode(page, "budget");
	const menu = await openMenu(page);
	await menu.getByRole("combobox", { name: "Currency" }).focus();
	for (const category of ["Income", "Needs", "Wants", "Savings"]) {
		const button = menu.getByRole("button", { name: `Color for ${category}`, exact: true });
		await page.keyboard.press("Tab");
		await expect(button).toBeFocused();
		await expect(button).toHaveCSS("outline-style", "solid");
		await page.keyboard.press("Space");
		const picker = page.getByRole("dialog", { name: `Color for ${category}` });
		await expect(picker.locator('[aria-pressed="true"]')).toBeFocused();
		await page.keyboard.press("Escape");
		await expect(picker).toBeHidden();
		await expect(button).toBeFocused();
	}
	await page.keyboard.press("Shift+Tab");
	await expect(page.getByRole("button", { name: "Color for Wants" })).toBeFocused();
});

test("dialogs set initial focus, leave the background inert during Tab, and restore focus on Escape", async ({
	page,
}) => {
	await page.goto("./");
	const trigger = page.getByRole("button", { name: "Menu", exact: true });
	const before = await page.locator(".diagram-panel").boundingBox();
	await trigger.focus();
	await page.keyboard.press("Enter");
	const dialog = page.getByRole("dialog");
	await expect(dialog).toBeVisible();
	expect(await page.locator(".diagram-panel").boundingBox()).toEqual(before);
	const close = dialog.getByRole("button", { name: "Close", exact: true });
	await expect(close).toBeFocused();
	await expect(close).toHaveCSS("outline-style", "solid");
	await page.keyboard.press("Tab");
	await expect(dialog.getByRole("combobox", { name: "Theme" })).toBeFocused();
	await page.keyboard.press("Shift+Tab");
	await expect(close).toBeFocused();
	await page.keyboard.press("Shift+Tab");
	await expect(dialog.getByRole("button", { name: "SVG" })).toBeFocused();
	await page.keyboard.press("Tab");
	await expect(close).toBeFocused();
	await page.keyboard.press("Escape");
	await expect(dialog).toBeHidden();
	await expect(trigger).toBeFocused();
	await expect(trigger).toHaveCSS("outline-style", "solid");
});

test("closing the sidebar preserves focus moved to a text field before the close event", async ({
	page,
}) => {
	await page.goto("./");
	const field = page.locator(".node-name").first();
	await openMenu(page);
	await field.evaluate(async (nextField) => {
		const dialog = document.querySelector("dialog[open]");
		if (!(dialog instanceof HTMLDialogElement)) throw new Error("Sidebar is missing");
		const closed = new Promise<void>((resolve) =>
			dialog.addEventListener("close", () => resolve(), { once: true }),
		);
		dialog.close();
		nextField.focus();
		await closed;
	});
	await expect(field).toBeFocused();
});

for (const kind of ["node", "link"]) {
	test(`clicking a ${kind} handle offers valid moves and keeps focus on the moved row`, async ({
		page,
	}) => {
		await page.goto("./");
		const handles = page.locator(`#${kind}-editor .drag-handle`);
		const menu = page.getByRole("dialog", { name: "Reorder", exact: true });
		const up = menu.getByRole("button", { name: "Move up" });
		const down = menu.getByRole("button", { name: "Move down" });
		await handles.first().click();
		await expect(up).toBeDisabled();
		await expect(down).toBeFocused();
		await expect(down).toHaveCSS("outline-style", "none");
		await down.click();
		await expect(menu).toBeHidden();
		await expect(handles.nth(1)).toBeFocused();
		await expect(page.locator(`#${kind}-reorder-status`)).toContainText("moved to position 2");

		await page.keyboard.press("Enter");
		await expect(up).toBeFocused();
		await expect(up).toHaveCSS("outline-style", "solid");
		await page.keyboard.press("Escape");
		await expect(handles.nth(1)).toBeFocused();
		await page.keyboard.press("ArrowUp");
		await expect(handles.first()).toBeFocused();
		await expect(menu).toBeHidden();

		await handles.last().click();
		await expect(down).toBeDisabled();
		await up.click();
		await expect(handles.nth(-2)).toBeFocused();
	});

	test(`mouse-drags a ${kind} row using Sortable's fallback clone`, async ({ page }) => {
		await page.goto("./");
		if (kind === "link") {
			await setMode(page, "budget");
			await page.getByRole("combobox", { name: "Frequency for link 1" }).selectOption("quarterly");
			await page.getByRole("combobox", { name: "Category for link 1" }).selectOption("income");
		}
		const rows = page.locator(`#${kind}-editor .${kind}-row:not(.row-fallback)`);
		const handles = rows.locator(".drag-handle");
		const originalNames = await handles.evaluateAll((elements) =>
			elements.map((element) => element.getAttribute("aria-label")),
		);
		// Keep the drop target away from the viewport edge so Sortable won't auto-scroll mid-drag.
		await handles.nth(1).evaluate((handle) => handle.scrollIntoView({ block: "center" }));
		const first = await handles.nth(0).boundingBox();
		const second = await handles.nth(1).boundingBox();
		if (!first || !second) throw new Error("Reorder handles have no layout");
		await page.mouse.move(first.x + first.width / 2, first.y + first.height / 2);
		await page.mouse.down();
		await page.mouse.move(first.x + first.width / 2, first.y + first.height / 2 + 8, { steps: 3 });
		const clone = page.locator(`.${kind}-row.row-fallback`);
		await expect(clone).toBeVisible();
		if (kind === "node") await expect(clone.locator("input")).toHaveValue("Salary");
		else {
			await expect(clone.locator(".link-source")).toHaveValue("n1");
			await expect(clone.locator(".link-target")).toHaveValue("n3");
			await expect(clone.locator(".link-value")).toHaveValue("€1,600.00");
			await expect(clone.locator(".link-frequency")).toHaveValue("quarterly");
			await expect(clone.locator(".link-category")).toHaveValue("income");
		}
		await page.mouse.move(second.x + second.width / 2, second.y + second.height - 2, { steps: 12 });
		await expect(rows.nth(1).locator(".drag-handle")).toHaveAttribute(
			"aria-label",
			originalNames[0] ?? "",
		);
		await page.mouse.up();
		await expect(page.locator(".row-fallback, .row-ghost")).toHaveCount(0);
		await expect(page.getByRole("dialog")).toBeHidden();
		if (kind === "node") {
			await expect(handles.nth(0)).toHaveAttribute("aria-label", originalNames[1] ?? "");
		} else {
			await expect(rows.nth(1).locator(".link-source")).toHaveValue("n1");
			await expect(rows.nth(1).locator(".link-frequency")).toHaveValue("quarterly");
			await expect(rows.nth(0).locator(".link-source")).toHaveValue("n2");
		}
		await page.reload();
		await expect(rows.nth(0).locator(kind === "node" ? ".node-name" : ".link-source")).toHaveValue(
			kind === "node" ? "Freelance" : "n2",
		);
	});
}

test.describe("touch reordering", () => {
	test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

	test("tapping a budget item or cash flow handle opens a bottom sheet", async ({ page }) => {
		await page.goto("./");
		await setMode(page, "budget");
		for (const kind of ["node", "link"]) {
			const handles = page.locator(`#${kind}-editor .drag-handle`);
			await handles.nth(1).tap();
			const menu = page.getByRole("dialog", { name: "Reorder", exact: true });
			await expect(menu).toBeVisible();
			expect(await menu.boundingBox()).toMatchObject({ x: 0, width: 390 });
			await menu.getByRole("button", { name: "Move up" }).tap();
			await expect(menu).toBeHidden();
			await expect(handles.first()).toBeFocused();
		}
	});
});

test("the preview handle matches the row grip and offers click-only resizing", async ({ page }) => {
	await page.goto("./");
	const handle = page.getByRole("separator", { name: "Resize diagram preview" });
	const row = page.getByRole("button", { name: "Reorder Salary" });
	const menu = page.getByRole("dialog", { name: "Resize", exact: true });
	const size = await row.boundingBox();
	expect(await handle.boundingBox()).toMatchObject({ width: size?.height, height: size?.width });
	await row.hover();
	const background = await row.evaluate((el) => getComputedStyle(el).backgroundColor);
	await handle.hover();
	await expect(handle).toHaveCSS("background-color", background);
	await expect(handle).toHaveCSS("cursor", "grab");
	await handle.click();
	const smaller = menu.getByRole("button", { name: "Make smaller" });
	const larger = menu.getByRole("button", { name: "Make larger" });
	await expect(smaller).toBeFocused();
	await expect(smaller).toHaveCSS("outline-style", "none");
	await larger.click();
	await expect(handle).toHaveAttribute("aria-valuenow", "400");
	await expect(handle).toBeFocused();
	await handle.press("Home");
	await handle.press("Enter");
	await expect(smaller).toBeDisabled();
	await expect(larger).toBeFocused();
	await page.setViewportSize({ width: 390, height: 844 });
	await expect(page.locator("dialog[open]")).toHaveCount(0);
	await expect(handle).toBeHidden();
});

test("the preview responds to real pointer capture and keyboard resizing", async ({ page }) => {
	await page.goto("./");
	const handle = page.getByRole("separator", { name: "Resize diagram preview" });
	const svg = page.getByRole("img", { name: "Sankey diagram" });
	const viewBox = await svg.getAttribute("viewBox");
	const heightBefore = (await svg.boundingBox())?.height ?? 0;
	const bounds = await handle.boundingBox();
	if (!bounds) throw new Error("Preview handle has no layout");
	await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
	await page.mouse.down();
	await expect(handle).toHaveCSS("cursor", "grabbing");
	await page.mouse.move(bounds.x + bounds.width / 2 + 100, bounds.y + bounds.height / 2 + 40, {
		steps: 10,
	});
	await page.mouse.up();
	await expect(page.getByRole("dialog")).toBeHidden();
	await expect(handle).toHaveAttribute("aria-valuenow", "400");
	expect((await svg.boundingBox())?.height).toBeGreaterThan(heightBefore);
	await handle.press("ArrowUp");
	await expect(handle).toHaveAttribute("aria-valuenow", "360");
	await handle.press("End");
	await expect(handle).toHaveAttribute(
		"aria-valuenow",
		(await handle.getAttribute("aria-valuemax")) ?? "",
	);
	await handle.press("Home");
	await expect(handle).toHaveAttribute(
		"aria-valuenow",
		(await handle.getAttribute("aria-valuemin")) ?? "",
	);
	await expect(svg).toHaveAttribute("viewBox", viewBox ?? "");
});
