import { MAX_LINK_VALUE } from "../../model/validation";

export type LinkValueInvalidReason = "format" | "precision" | "non-positive" | "above-maximum";

export type LinkValueParse =
	| { kind: "empty" }
	| { kind: "valid"; value: number }
	| { kind: "invalid"; reason: LinkValueInvalidReason };

// Either separator is decimal. Grouping, signs and exponents are not part of the edit format.
const LINK_VALUE_RE = /^(\d+([.,]\d*)?|[.,]\d+)$/;
export const DEFAULT_MAX_FRACTION_DIGITS = 4;

/**
 * The fractional-digit cap is an input-format rule, counted on the raw
 * string, so excess precision cannot disappear through numeric conversion.
 * Check precision before positivity and magnitude so an input that violates
 * several rules gets a consistent error.
 */
export function parseLinkValue(
	raw: string,
	maxFractionDigits = DEFAULT_MAX_FRACTION_DIGITS,
): LinkValueParse {
	const trimmed = raw.trim();
	if (trimmed === "") return { kind: "empty" };
	if (!LINK_VALUE_RE.test(trimmed)) return { kind: "invalid", reason: "format" };

	// Still reachable despite the editor's beforeinput interception:
	// whitespace-padded pastes, composition input, and insertReplacementText
	// bypass it.
	if (exceedsFractionDigits(trimmed, maxFractionDigits))
		return { kind: "invalid", reason: "precision" };

	const value = Number(trimmed.replace(",", "."));
	if (!(value > 0)) return { kind: "invalid", reason: "non-positive" };
	if (value > MAX_LINK_VALUE) return { kind: "invalid", reason: "above-maximum" };
	return { kind: "valid", value };
}

/** Not trimmed: inspects the prospective field value verbatim. */
export function exceedsFractionDigits(
	raw: string,
	maxFractionDigits = DEFAULT_MAX_FRACTION_DIGITS,
): boolean {
	if (!LINK_VALUE_RE.test(raw)) return false;
	const separator = raw.search(/[.,]/);
	return separator !== -1 && raw.length - separator - 1 > maxFractionDigits;
}

export function truncateFractionDigits(
	raw: string,
	maxFractionDigits = DEFAULT_MAX_FRACTION_DIGITS,
): string {
	const separator = raw.search(/[.,]/);
	if (separator === -1) return raw;
	if (maxFractionDigits === 0) return raw.slice(0, separator);
	return raw.slice(0, separator + 1 + maxFractionDigits);
}
