import { describe, expect, it } from "vitest";
import { MAX_LINK_VALUE } from "../../model/validation";
import { exceedsFractionDigits, parseLinkValue, truncateFractionDigits } from "./link-value";

describe("parseLinkValue", () => {
	it.each<[string, string, ReturnType<typeof parseLinkValue>]>([
		["empty string", "", { kind: "empty" }],
		["whitespace-only string", "   ", { kind: "empty" }],
		["plain integer", "42", { kind: "valid", value: 42 }],
		["decimal", "3.14", { kind: "valid", value: 3.14 }],
		["trailing-dot integer", "5.", { kind: "valid", value: 5 }],
		["leading-dot fraction", ".5", { kind: "valid", value: 0.5 }],
		["value with surrounding whitespace", "  7  ", { kind: "valid", value: 7 }],
		["exactly 4 fractional digits", "0.1234", { kind: "valid", value: 0.1234 }],
		["exactly the cap", "1000000000000000", { kind: "valid", value: MAX_LINK_VALUE }],
		["zero", "0", { kind: "invalid", reason: "non-positive" }],
		["all-zero decimal", "0.0000", { kind: "invalid", reason: "non-positive" }],
		// A sign isn't part of the plain-decimal format, so never non-positive.
		["negative value", "-1", { kind: "invalid", reason: "format" }],
		// Format wins over above-maximum.
		["exponent notation", "1e5", { kind: "invalid", reason: "format" }],
		["exponent notation above the cap", "1e20", { kind: "invalid", reason: "format" }],
		["more than 4 fractional digits", "0.12345", { kind: "invalid", reason: "precision" }],
		// Precision wins over non-positive.
		["all-zero decimal with excess precision", "0.00000", { kind: "invalid", reason: "precision" }],
		["decimal comma", "1,025", { kind: "valid", value: 1.025 }],
		["mixed separators", "1,000.50", { kind: "invalid", reason: "format" }],
		["inner whitespace", "1 0", { kind: "invalid", reason: "format" }],
		["non-numeric text", "abc", { kind: "invalid", reason: "format" }],
		["bare dot", ".", { kind: "invalid", reason: "format" }],
		["value above the cap", "1000000000000001", { kind: "invalid", reason: "above-maximum" }],
		// Excess precision wins over above-maximum too.
		[
			"value above the cap with excess precision",
			"1000000000000001.00001",
			{ kind: "invalid", reason: "precision" },
		],
	])("parses %s (%j) as %j", (_label, input, expected) => {
		expect(parseLinkValue(input)).toEqual(expected);
	});
});

describe("exceedsFractionDigits", () => {
	it.each<[string, boolean]>([
		["1.23456", true],
		["1.2345", false],
		["12345", false],
		["1.2.3456", false],
	])("%j exceeds 4 fraction digits: %s", (input, expected) => {
		expect(exceedsFractionDigits(input)).toBe(expected);
	});
});

describe("truncateFractionDigits", () => {
	it.each<[string, string]>([
		["1.23456789", "1.2345"],
		["1.23", "1.23"],
		["100", "100"],
	])("truncates %j to %j", (input, expected) => {
		expect(truncateFractionDigits(input)).toBe(expected);
	});
});

describe.each([".", ","])("currency precision with %s as the decimal separator", (separator) => {
	it("truncates a pasted whole-currency amount at the separator", () => {
		expect(truncateFractionDigits(`12${separator}345`, 0)).toBe("12");
	});

	it("applies the same two-digit cap to parsing, typing, and paste", () => {
		const valid = `12${separator}34`;
		const overPrecise = `${valid}56`;
		expect(parseLinkValue(valid, 2)).toEqual({ kind: "valid", value: 12.34 });
		expect(parseLinkValue(overPrecise, 2)).toEqual({ kind: "invalid", reason: "precision" });
		expect(exceedsFractionDigits(overPrecise, 2)).toBe(true);
		expect(truncateFractionDigits(overPrecise, 2)).toBe(valid);
	});
});
