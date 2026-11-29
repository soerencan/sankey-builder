import type { Settings } from "../../model/settings";

const formatters = new Map<Settings["currency"], Intl.NumberFormat>();

export function getBudgetAmountFormatter(currency: Settings["currency"]): Intl.NumberFormat {
	const cached = formatters.get(currency);
	if (cached) return cached;

	const formatter = new Intl.NumberFormat(
		undefined,
		currency === "none"
			? { minimumFractionDigits: 2, maximumFractionDigits: 2 }
			: { style: "currency", currency, currencyDisplay: "narrowSymbol" },
	);
	formatters.set(currency, formatter);
	return formatter;
}
