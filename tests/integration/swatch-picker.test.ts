// @vitest-environment happy-dom

import { expect, it } from "vitest";
import { byRole, click, getStoredState, mountApp, tick } from "../helpers/mount-app";

it("recolors only the selected node and reuses its freed swatch for the next node", async () => {
	mountApp();
	const trigger = byRole(document, "button", "Color for Salary");
	click(trigger);
	await tick();
	const picker = document.querySelector("#swatch-picker") as HTMLDialogElement;
	expect(picker.open).toBe(true);
	expect(picker.querySelectorAll(".swatch-option")).toHaveLength(48);
	expect(document.activeElement).toBe(byRole(picker, "button", "Blue"));
	click(byRole(picker, "button", "Deep Violet"));
	await tick();
	expect(picker.open).toBe(false);
	expect(getStoredState().nodes[0].swatch).toBe("#7753a3");
	expect(document.querySelector("#diagram rect")?.getAttribute("fill")).toBe("#7753a3");
	expect(document.querySelectorAll("#diagram rect")[1].getAttribute("fill")).toBe("#f39b50");
	click(byRole(document, "button", "Add node"));
	await tick();
	expect(getStoredState().nodes.at(-1)?.swatch).toBe("#528bed");
});
