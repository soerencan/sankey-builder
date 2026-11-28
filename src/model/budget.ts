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
