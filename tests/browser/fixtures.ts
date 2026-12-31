import { test as base, expect, type Page } from "@playwright/test";

export const test = base.extend({
	page: async ({ page }, use) => {
		const errors: string[] = [];
		page.on("pageerror", (error) => errors.push(error.message));
		page.on("console", (message) => {
			if (["error", "warning"].includes(message.type())) errors.push(message.text());
		});
		page.on("requestfailed", (request) =>
			errors.push(`${request.url()}: ${request.failure()?.errorText}`),
		);
		page.on("response", (response) => {
			if (response.status() >= 400) errors.push(`${response.status()}: ${response.url()}`);
		});
		await use(page);
		expect(errors, "browser errors and failed requests").toEqual([]);
	},
});

export { expect };

export async function openMenu(page: Page) {
	await page.getByRole("button", { name: "Menu", exact: true }).click();
	return page.getByRole("dialog", { name: "Settings", exact: true });
}

export async function setMode(page: Page, mode: "flow" | "budget") {
	const menu = await openMenu(page);
	await menu.getByRole("switch", { name: "Budget Mode" }).setChecked(mode === "budget");
	await page.keyboard.press("Escape");
}

export async function expectMode(page: Page, mode: "flow" | "budget") {
	const menu = await openMenu(page);
	await expect(menu.getByRole("switch", { name: "Budget Mode" })).toBeChecked({
		checked: mode === "budget",
	});
	await page.keyboard.press("Escape");
}
