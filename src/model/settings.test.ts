import { describe, expect, it } from "vitest";
import {
	ASPECT_RATIO_OPTIONS,
	aspectRatioOption,
	DEFAULT_SETTINGS,
	DIAGRAM_SETTING_KEYS,
	isSettingValue,
	pickDiagramSettings,
	SETTING_DOMAINS,
} from "./settings";

const SETTING_KEYS = Object.keys(SETTING_DOMAINS) as (keyof typeof SETTING_DOMAINS)[];

describe.each(SETTING_KEYS)("isSettingValue(%j, value)", (key) => {
	const values = SETTING_DOMAINS[key];
	const ownValues = new Set<string>(values);

	it.each(values.map((value) => [value] as const))("accepts %j", (value) => {
		expect(isSettingValue(key, value)).toBe(true);
	});

	it.each<[unknown]>([
		["not-a-real-value"],
		// Would resolve through Object.prototype on a naive `in` check.
		["toString"],
		[undefined],
		[null],
		[42],
		[{}],
	])("rejects %j", (value) => {
		expect(isSettingValue(key, value)).toBe(false);
	});

	// Filtered against this key's own domain so the assertion stays correct
	// should two settings ever share a value.
	const foreignValues = SETTING_KEYS.filter((otherKey) => otherKey !== key)
		.flatMap((otherKey): readonly string[] => SETTING_DOMAINS[otherKey])
		.filter((value) => !ownValues.has(value));

	it.each(foreignValues.map((value) => [value] as const))(
		"rejects %j from another setting's domain",
		(value) => {
			expect(isSettingValue(key, value)).toBe(false);
		},
	);
});

describe("aspectRatioOption", () => {
	it("returns the matching option for every value in ASPECT_RATIO_OPTIONS", () => {
		for (const option of ASPECT_RATIO_OPTIONS) {
			expect(aspectRatioOption(option.value)).toBe(option);
		}
	});

	it("covers exactly the aspect ratio domain, so a new value can't be added without a width/height entry", () => {
		expect(ASPECT_RATIO_OPTIONS.map((option) => option.value)).toEqual(SETTING_DOMAINS.aspectRatio);
	});
});

describe("DEFAULT_SETTINGS", () => {
	it("has the expected default value for every setting", () => {
		expect(DEFAULT_SETTINGS).toEqual({
			mode: "flow",
			palette: "balanced",
			linkColor: "target",
			budgetLinkColor: "solid",
			showAmounts: "off",
			currency: "none",
			alignment: "left",
			aspectRatio: "16:9",
			theme: "auto",
		});
	});

	it("has a default that is one of the domain's allowed values, for every setting", () => {
		for (const key of Object.keys(SETTING_DOMAINS) as (keyof typeof SETTING_DOMAINS)[]) {
			expect(SETTING_DOMAINS[key]).toContain(DEFAULT_SETTINGS[key]);
		}
	});
});

describe("DIAGRAM_SETTING_KEYS", () => {
	it("is every settings key except theme", () => {
		expect(new Set(DIAGRAM_SETTING_KEYS)).toEqual(
			new Set(Object.keys(SETTING_DOMAINS).filter((key) => key !== "theme")),
		);
	});
});

describe("pickDiagramSettings", () => {
	it("keeps the diagram keys and drops theme", () => {
		const picked = pickDiagramSettings(DEFAULT_SETTINGS);
		expect(picked).toEqual({
			mode: DEFAULT_SETTINGS.mode,
			palette: DEFAULT_SETTINGS.palette,
			linkColor: DEFAULT_SETTINGS.linkColor,
			budgetLinkColor: DEFAULT_SETTINGS.budgetLinkColor,
			showAmounts: DEFAULT_SETTINGS.showAmounts,
			currency: DEFAULT_SETTINGS.currency,
			alignment: DEFAULT_SETTINGS.alignment,
			aspectRatio: DEFAULT_SETTINGS.aspectRatio,
		});
		expect(picked).not.toHaveProperty("theme");
	});
});
