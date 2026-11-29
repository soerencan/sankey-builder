export const COLOR_FAMILIES = {
	Red: ["#e5a4ab", "#d46779", "#df435d", "#a24259"],
	Coral: ["#efa99b", "#df8273", "#f07056", "#b65849"],
	Orange: ["#efbe93", "#f39b50", "#e98530", "#ad692c"],
	Gold: ["#e5cc8b", "#dcb24f", "#e9ad22", "#a78126"],
	Olive: ["#bfcb93", "#a1ad61", "#99b243", "#707d3c"],
	Green: ["#a2cfac", "#65b982", "#41ad6c", "#3b8056"],
	Teal: ["#8ecbc0", "#58b2a3", "#1caa95", "#297c71"],
	Cyan: ["#93ccdf", "#5aacc7", "#259fc8", "#337794"],
	Blue: ["#a3bfea", "#528bed", "#3479df", "#3e60a4"],
	Violet: ["#c7b3e2", "#af85df", "#9964dd", "#7753a3"],
	Rose: ["#e3b1ce", "#d786b5", "#dc61aa", "#9b5180"],
	Gray: ["#bdc2ca", "#96999e", "#777f89", "#58616c"],
} as const;

type ColorFamily = keyof typeof COLOR_FAMILIES;
export type Swatch = (typeof COLOR_FAMILIES)[ColorFamily][number];

const nodeFamilyOrder = [
	"Blue",
	"Orange",
	"Teal",
	"Violet",
	"Red",
	"Olive",
	"Rose",
	"Gold",
	"Cyan",
	"Green",
	"Coral",
	"Gray",
] as const satisfies readonly ColorFamily[];

// Use each family's base shade first, then its soft, vivid, and deep shades.
const nodeSwatchOrder = [1, 0, 2, 3].flatMap((shade) =>
	nodeFamilyOrder.map((family) => COLOR_FAMILIES[family][shade]),
);
const swatchSet = new Set<string>(Object.values(COLOR_FAMILIES).flat());

export function isSwatch(value: unknown): value is Swatch {
	return typeof value === "string" && swatchSet.has(value);
}

export function nextNodeSwatch(usedColors: readonly string[]): Swatch {
	const counts = new Map<string, number>();
	for (const color of usedColors) counts.set(color, (counts.get(color) ?? 0) + 1);

	let firstLeastUsed = nodeSwatchOrder[0];
	let lowestCount = Infinity;
	for (const swatch of nodeSwatchOrder) {
		const count = counts.get(swatch) ?? 0;
		if (count === 0) return swatch;
		if (count < lowestCount) {
			firstLeastUsed = swatch;
			lowestCount = count;
		}
	}
	return firstLeastUsed;
}
