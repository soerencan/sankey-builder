import { COLOR_FAMILIES, type Swatch } from "./swatches";

export const LINK_FREQUENCIES = {
	monthly: { label: "Monthly", months: 1 },
	quarterly: { label: "Quarterly", months: 3 },
	biannually: { label: "Biannually", months: 6 },
	annually: { label: "Annually", months: 12 },
} as const;

export type LinkFrequency = keyof typeof LINK_FREQUENCIES;

export function isLinkFrequency(value: unknown): value is LinkFrequency {
	return typeof value === "string" && Object.hasOwn(LINK_FREQUENCIES, value);
}

export function monthlyAverage(value: number, frequency: LinkFrequency = "monthly"): number {
	return value / LINK_FREQUENCIES[frequency].months;
}

export const LINK_CATEGORIES = {
	income: "Income",
	needs: "Needs",
	wants: "Wants",
	savings: "Savings",
} as const;

export type LinkCategory = keyof typeof LINK_CATEGORIES;

export function isLinkCategory(value: unknown): value is LinkCategory {
	return typeof value === "string" && Object.hasOwn(LINK_CATEGORIES, value);
}

export type BudgetCategory = LinkCategory | "unallocated";
export type BudgetColors = Record<BudgetCategory, Swatch>;

export const DEFAULT_BUDGET_COLORS: BudgetColors = {
	income: COLOR_FAMILIES.Teal[1],
	needs: COLOR_FAMILIES.Blue[1],
	wants: COLOR_FAMILIES.Violet[1],
	savings: COLOR_FAMILIES.Gold[1],
	unallocated: COLOR_FAMILIES.Gray[1],
};

export function budgetColors(overrides?: Partial<BudgetColors>): BudgetColors {
	return { ...DEFAULT_BUDGET_COLORS, ...overrides };
}
