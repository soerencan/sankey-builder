// @vitest-environment happy-dom

import { describe, expect, it } from "vitest";
import { SETTING_LABELS } from "../../src/features/settings/options";
import { defaultState } from "../../src/model/graph";
import { SETTING_DOMAINS } from "../../src/model/settings";
import {
	byRole,
	chooseSetting,
	click,
	fireChange,
	getStoredState,
	mountApp,
	requireElement,
	settle,
	tick,
} from "../helpers/mount-app";

/**
 * In the default graph, every node either has outgoing links or already sits
 * in the last column, so every alignment agrees on where it goes: the align
 * functions only differ on a node with neither. Adding one gives alignment
 * something to disagree on (justify pushes it to the last column; left keeps
 * it at column 0), so a redraw is visible in markup.
 */
function addIsolatedNode(): void {
	click(byRole<HTMLButtonElement>(document, "button", "Add node"));
}

describe("settings menu", () => {
	it("stays open while editing native selects and restores focus on close", () => {
		mountApp();
		click(byRole(document, "button", "Menu"));
		const dialog = requireElement<HTMLDialogElement>("#app-menu");
		expect(dialog.open).toBe(true);
		chooseSetting("Node alignment", "justify");
		chooseSetting("Aspect ratio", "3:1");
		chooseSetting("Link colors", "neutral");
		expect(dialog.open).toBe(true);
		expect(getStoredState().settings).toMatchObject({
			alignment: "justify",
			aspectRatio: "3:1",
			linkColor: "neutral",
		});
		for (const path of Array.from(document.querySelectorAll("#diagram svg path"))) {
			expect(path.getAttribute("stroke")).toBe("#aaa");
		}
		expect(document.querySelector("#diagram svg")?.getAttribute("viewBox")).toBe("0 0 1440 480");
		click(byRole(dialog, "button", "Close"));
		expect(dialog.open).toBe(false);
		expect(document.activeElement).toBe(byRole(document, "button", "Menu"));
	});

	it("groups JSON actions separately from the image available in each mode", async () => {
		mountApp();
		click(byRole(document, "button", "Menu"));
		const dialog = requireElement<HTMLDialogElement>("#app-menu");
		const headingFor = (action: string) =>
			byRole(dialog, "button", action).closest("section")?.querySelector("h4")?.textContent;
		for (const action of ["Import JSON", "Export JSON"]) {
			const button = byRole(dialog, "button", action);
			expect(headingFor(action)).toBe("Data");
			expect(button.textContent).toBe("JSON");
			expect(button.title).toBe(action);
		}
		expect(headingFor("PNG")).toBe("Diagram image");
		expect(headingFor("SVG")).toBe("Diagram image");

		byRole<HTMLInputElement>(requireElement(".budget-settings", dialog), "switch").click();
		await tick();
		expect(headingFor("PNG")).toBe("Cash flow image");
		expect(headingFor("SVG")).toBe("Cash flow image");
	});

	it("switching back to gradient re-renders per-link gradients", () => {
		mountApp();
		chooseSetting("Link colors", "neutral");
		chooseSetting("Link colors", "gradient");
		expect(getStoredState().settings.linkColor).toBe("gradient");
		expect(document.querySelectorAll("#diagram linearGradient").length).toBeGreaterThan(0);
		expect(document.querySelector('#diagram path[stroke="url(#link-grad-0)"]')).not.toBeNull();
	});

	it("changing aspect ratio preserves the resized preview height", async () => {
		mountApp();
		click(byRole(document, "separator", "Resize diagram preview"));
		click(byRole(document, "button", "Make larger"));
		await tick();
		chooseSetting("Aspect ratio", "3:1");
		const diagram = document.getElementById("diagram");
		const preview = document.querySelector<HTMLElement>(".diagram-views");
		expect(preview?.style.getPropertyValue("--diagram-preview-height")).toBe("400px");
		expect(diagram?.style.getPropertyValue("--diagram-aspect-ratio")).toBe("1440 / 480");
		expect(diagram?.style.getPropertyValue("--diagram-aspect-number")).toBe("3");
	});

	it("uses the current aspect ratio for the preview while an invalid graph retains the last valid SVG", () => {
		mountApp();
		const diagram = document.getElementById("diagram");
		const svg = diagram?.querySelector("svg");
		const svgBefore = svg?.outerHTML;
		expect(svg).not.toBeNull();

		const target = byRole<HTMLSelectElement>(document, "combobox", "Target for link 3");
		target.value = "n1";
		fireChange(target);
		chooseSetting("Aspect ratio", "3:1");

		expect(document.getElementById("error")?.textContent).toContain("cycle");
		expect(document.getElementById("diagram")).toBe(diagram);
		expect(diagram?.style.getPropertyValue("--diagram-aspect-ratio")).toBe("1440 / 480");
		expect(diagram?.style.getPropertyValue("--diagram-aspect-number")).toBe("3");
		expect(diagram?.querySelector("svg")).toBe(svg);
		expect(svg?.outerHTML).toBe(svgBefore);
	});

	it("choosing Light persists it and leaves the sidebar open", () => {
		mountApp();

		click(byRole(document, "button", "Menu"));

		const dialog = requireElement<HTMLDialogElement>("#app-menu");
		expect(dialog.open).toBe(true);
		byRole<HTMLSelectElement>(dialog, "combobox", "Theme").focus();
		const theme = chooseSetting("Theme", "light");
		expect(document.documentElement.getAttribute("data-theme")).toBe("light");
		expect(getStoredState().settings.theme).toBe("light");
		expect(theme.value).toBe("light");
		expect(document.activeElement).toBe(theme);
		expect(dialog.open).toBe(true);
	});

	it("choosing System in the sidebar removes data-theme entirely", () => {
		mountApp();

		// Start from Light so the System transition actually removes the attribute
		// rather than it never having been set.
		click(byRole(document, "button", "Menu"));
		chooseSetting("Theme", "light");
		expect(document.documentElement.getAttribute("data-theme")).toBe("light");

		chooseSetting("Theme", "auto");

		expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
		const stored = getStoredState();
		expect(stored.settings.theme).toBe("auto");
	});
});

// Diagram-only settings redraw and persist without touching either editor.
describe("diagram-only settings redraw and persist", () => {
	it("changing link color redraws the diagram and persists", () => {
		mountApp();

		const svgHtmlBefore = document.querySelector("#diagram svg")?.outerHTML;

		chooseSetting("Link colors", "neutral");

		expect(document.querySelector("#diagram svg")?.outerHTML).not.toBe(svgHtmlBefore);
		expect(getStoredState().settings.linkColor).toBe("neutral");
	});

	it("changing alignment redraws the diagram and persists", () => {
		mountApp();
		addIsolatedNode();

		const svgHtmlBefore = document.querySelector("#diagram svg")?.outerHTML;

		chooseSetting("Node alignment", "justify");

		expect(document.querySelector("#diagram svg")?.outerHTML).not.toBe(svgHtmlBefore);
		expect(getStoredState().settings.alignment).toBe("justify");
	});

	it("changing aspect ratio redraws the diagram and persists", () => {
		mountApp();

		const svgHtmlBefore = document.querySelector("#diagram svg")?.outerHTML;

		chooseSetting("Aspect ratio", "3:1");

		expect(document.querySelector("#diagram svg")?.outerHTML).not.toBe(svgHtmlBefore);
		expect(getStoredState().settings.aspectRatio).toBe("3:1");
	});
});

describe("a diagram-setting change made while the graph is invalid", () => {
	it("persists and updates controls but leaves the last-valid SVG element and markup untouched", () => {
		mountApp();
		addIsolatedNode();

		// Retargeting the third link to n1 closes a 2-node cycle.
		const target = byRole<HTMLSelectElement>(document, "combobox", "Target for link 3");
		target.value = "n1";
		fireChange(target);
		expect(document.getElementById("error")?.textContent).toContain("cycle");

		const svgBefore = document.querySelector("#diagram svg");
		const svgHtmlBefore = svgBefore?.outerHTML;

		const alignment = chooseSetting("Node alignment", "justify");

		expect(getStoredState().settings.alignment).toBe("justify");
		expect(alignment.value).toBe("justify");
		expect(document.getElementById("error")?.textContent).toContain("cycle");

		// Identity alone can't tell no redraw from an identical one; markup can.
		expect(document.querySelector("#diagram svg")).toBe(svgBefore);
		expect(document.querySelector("#diagram svg")?.outerHTML).toBe(svgHtmlBefore);
	});
});

describe("theme changes leave the diagram and its notices unchanged", () => {
	it("on a valid graph: persists, applies data-theme, and leaves a seeded I/O notice and the rendered SVG untouched", async () => {
		mountApp();

		// Seed #io-notice via a repaired import so "still there" below is a
		// real assertion, not two empty strings.
		const payload = {
			nodes: [
				{ id: "n1", name: "X" },
				{ id: "n2", name: "Y" },
			],
			links: [{ source: "n1", target: "n2", value: 3 }],
			// Repaired to the default, which installs the warning. The link stays
			// complete so an svg still renders.
			settings: { palette: "not-a-real-palette" },
		};
		const file = new File([JSON.stringify(payload)], "sankey.json", { type: "application/json" });
		const input = document.getElementById("import-file") as HTMLInputElement;
		Object.defineProperty(input, "files", { value: [file], configurable: true, writable: true });
		fireChange(input);
		await settle();

		expect(document.getElementById("io-notice")?.textContent).toBe(
			"Imported 2 nodes, 1 links. Adjustments: settings: unknown palette — using default.",
		);

		const svgBefore = document.querySelector("#diagram svg");
		expect(svgBefore).not.toBeNull();
		const svgHtmlBefore = svgBefore?.outerHTML;

		click(byRole(document, "button", "Menu"));
		chooseSetting("Theme", "light");

		expect(document.documentElement.getAttribute("data-theme")).toBe("light");
		expect(getStoredState().settings.theme).toBe("light");
		expect(document.getElementById("io-notice")?.textContent).toBe(
			"Imported 2 nodes, 1 links. Adjustments: settings: unknown palette — using default.",
		);
		expect(document.querySelector("#diagram svg")).toBe(svgBefore);
		expect(document.querySelector("#diagram svg")?.outerHTML).toBe(svgHtmlBefore);
	});

	it("on an invalid graph (cycle): leaves the error banner and the last valid diagram untouched", () => {
		mountApp();

		// Retargeting the third link to n1 closes a 2-node cycle.
		const target = byRole<HTMLSelectElement>(document, "combobox", "Target for link 3");
		target.value = "n1";
		fireChange(target);

		const errorBefore = document.getElementById("error")?.textContent;
		expect(errorBefore).toContain("cycle");
		const svgBefore = document.querySelector("#diagram svg");
		const svgHtmlBefore = svgBefore?.outerHTML;

		click(byRole(document, "button", "Menu"));
		chooseSetting("Theme", "light");

		expect(document.getElementById("error")?.textContent).toBe(errorBefore);
		expect(document.querySelector("#diagram svg")).toBe(svgBefore);
		expect(document.querySelector("#diagram svg")?.outerHTML).toBe(svgHtmlBefore);

		expect(document.documentElement.getAttribute("data-theme")).toBe("light");
		expect(getStoredState().settings.theme).toBe("light");
	});
});

describe("dialog markup vs settings metadata contract", () => {
	it.each([
		["theme", "Theme"],
		["alignment", "Node alignment"],
		["aspectRatio", "Aspect ratio"],
		["linkColor", "Link colors"],
	] as const)("%s exposes every preset with its saved value", (key, label) => {
		mountApp();
		const select = byRole<HTMLSelectElement>(document, "combobox", label);
		expect(select.value).toBe(defaultState().settings[key]);
		expect(Array.from(select.options).map((option) => option.value)).toEqual(SETTING_DOMAINS[key]);
		expect(Array.from(select.options).map((option) => option.textContent)).toEqual(
			SETTING_DOMAINS[key].map((value) => (SETTING_LABELS[key] as Record<string, string>)[value]),
		);
	});
});
