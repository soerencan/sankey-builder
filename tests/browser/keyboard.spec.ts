import type { Locator, Page } from "@playwright/test";
import { expect, setMode, test } from "./fixtures";

// Check against the enabled controls in document order, independently of tabindex.
// Using locator.focus() or Option+Tab would mask skipped controls in macOS WebKit.
async function checkTabOrder(page: Page, root: Locator) {
	const controls = await root
		.locator(
			':is(button, input, select, a[href], [role="separator"]):visible:not(:disabled, [aria-disabled="true"])',
		)
		.all();
	await expect(controls[0]).toBeFocused();
	for (const key of ["Tab", "Shift+Tab"]) {
		const order = key === "Tab" ? controls : [...controls].reverse();
		for (const control of order.slice(1)) {
			await page.keyboard.press(key);
			await expect(control).toBeFocused();
			await expect(control).toHaveCSS("outline-style", "solid");
		}
	}
}

for (const mode of ["flow", "budget"] as const) {
	test(`Tab and Shift+Tab reach every menu and page control in ${mode} mode`, async ({ page }) => {
		await page.goto("./");
		if (mode === "budget") await setMode(page, mode);
		else await page.keyboard.press("Tab");
		const trigger = page.getByRole("button", { name: "Menu", exact: true });
		await expect(trigger).toBeFocused();
		await page.keyboard.press("Enter");
		await checkTabOrder(page, page.getByRole("dialog", { name: "Menu", exact: true }));
		await page.keyboard.press("Escape");
		await checkTabOrder(page, page.locator("body"));
	});
}

test("Space toggles settings and Tab follows the currency field as it appears", async ({
	page,
}) => {
	await page.goto("./");
	await page.keyboard.press("Tab");
	await page.keyboard.press("Enter");
	const menu = page.getByRole("dialog");
	const budget = menu.getByRole("switch", { name: "Budget Mode" });
	await page.keyboard.press("Tab");
	await page.keyboard.press("Tab");
	await expect(budget).toBeFocused();
	await page.keyboard.press("Space");
	await expect(budget).toBeChecked();
	await page.keyboard.press("Tab");
	await expect(menu.getByRole("combobox", { name: "Currency" })).toBeFocused();
	await page.keyboard.press("Shift+Tab");
	await page.keyboard.press("Space");
	await expect(budget).not.toBeChecked();
	await page.keyboard.press("Tab");
	await expect(menu.getByRole("switch", { name: "Show values" })).toBeFocused();
	await page.keyboard.press("Tab");
	await expect(menu.getByRole("combobox", { name: "Link colors" })).toBeFocused();
});

test("tabbing into an offscreen budget amount reveals the selected field", async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 600 });
	await page.goto("./");
	await setMode(page, "budget");
	const target = page.getByRole("combobox", { name: "Target, link 1" });
	await target.focus();
	await target.evaluate((field) => field.scrollIntoView({ block: "end" }));
	await page.keyboard.press("Tab");
	const amount = page.getByRole("textbox", { name: "Amount for link 1" });
	await expect(amount).toBeFocused();
	await expect(amount).toBeInViewport({ ratio: 1 });
});

test("dismissing a failed keyboard import returns focus to Menu", async ({ page }) => {
	await page.goto("./");
	await page.keyboard.press("Tab");
	await page.keyboard.press("Enter");
	const chooser = page.waitForEvent("filechooser");
	await page.getByRole("button", { name: "Import JSON" }).press("Enter");
	await (await chooser).setFiles({
		name: "invalid.json",
		mimeType: "application/json",
		buffer: Buffer.from("{"),
	});
	const dismiss = page.getByRole("button", { name: "Dismiss" });
	await expect(dismiss).toBeVisible();
	await page.keyboard.press("Tab");
	await expect(dismiss).toBeFocused();
	await page.keyboard.press("Space");
	await expect(dismiss).toBeHidden();
	await expect(page.getByRole("button", { name: "Menu", exact: true })).toBeFocused();
});

async function checkHandleOrder(page: Page, first: string, second: string) {
	const button = (name: string) => page.getByRole("dialog").getByRole("button", { name });
	await expect(button(first)).toBeFocused();
	for (const name of [second, "Close", first]) {
		await page.keyboard.press("Tab");
		await expect(button(name)).toBeFocused();
	}
	for (const name of ["Close", second]) {
		await page.keyboard.press("Shift+Tab");
		await expect(button(name)).toBeFocused();
	}
}

test("Resize cycles through the available actions and Close", async ({ page }) => {
	await page.goto("./");
	const handle = page.getByRole("separator", { name: "Resize diagram preview" });
	await handle.press("Enter");
	await checkHandleOrder(page, "Make smaller", "Make larger");
	await page.keyboard.press("Space");
	await expect(handle).toBeFocused();
	await page.keyboard.press("Home");
	await page.keyboard.press("Enter");
	await expect(page.getByRole("button", { name: "Make larger" })).toBeFocused();
	await page.keyboard.press("Tab");
	await expect(page.getByRole("button", { name: "Close" })).toBeFocused();
	await page.keyboard.press("Tab");
	await expect(page.getByRole("button", { name: "Make larger" })).toBeFocused();
});

for (const kind of ["node", "link"] as const) {
	test(`keyboard users can add, reorder and delete a ${kind}`, async ({ page }) => {
		await page.goto("./");
		const editor = page.locator(`#${kind}-editor`);
		const rows = editor.locator(`.${kind}-row`);
		const count = await rows.count();
		const field = kind === "node" ? ".node-name" : ".link-source";
		await editor.locator(`.add-${kind}`).press("Enter");
		await expect(rows).toHaveCount(count + 1);
		await expect(rows.last().locator(field)).toBeFocused();
		if (kind === "node") await page.keyboard.press("Shift+Tab");
		await page.keyboard.press("Shift+Tab");
		await expect(rows.last().locator(".drag-handle")).toBeFocused();
		await page.keyboard.press("ArrowUp");
		await expect(rows.nth(count - 1).locator(".drag-handle")).toBeFocused();
		await page.keyboard.press("Enter");
		await checkHandleOrder(page, "Move up", "Move down");
		await page.keyboard.press("Space");
		await expect(rows.last().locator(".drag-handle")).toBeFocused();
		await editor.locator(`.add-${kind}`).press("Shift+Tab");
		await expect(rows.last().locator(`.${kind}-delete`)).toBeFocused();
		await page.keyboard.press("Space");
		await expect(rows).toHaveCount(count);
		await expect(rows.last().locator(field)).toBeFocused();
	});
}
