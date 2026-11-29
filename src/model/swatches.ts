import { differenceEuclidean, modeOklab, modeRgb, useMode as registerColorSpace } from "culori/fn";

export const COLOR_FAMILIES = [
	["Red", "#e5a4ab", "#d46779", "#df435d", "#a24259"],
	["Coral", "#efa99b", "#df8273", "#f07056", "#b65849"],
	["Orange", "#efbe93", "#f39b50", "#e98530", "#ad692c"],
	["Gold", "#e5cc8b", "#dcb24f", "#e9ad22", "#a78126"],
	["Olive", "#bfcb93", "#a1ad61", "#99b243", "#707d3c"],
	["Green", "#a2cfac", "#65b982", "#41ad6c", "#3b8056"],
	["Teal", "#8ecbc0", "#58b2a3", "#1caa95", "#297c71"],
	["Cyan", "#93ccdf", "#5aacc7", "#259fc8", "#337794"],
	["Blue", "#a3bfea", "#528bed", "#3479df", "#3e60a4"],
	["Violet", "#c7b3e2", "#af85df", "#9964dd", "#7753a3"],
	["Rose", "#e3b1ce", "#d786b5", "#dc61aa", "#9b5180"],
	["Gray", "#bdc2ca", "#96999e", "#777f89", "#58616c"],
] as const;

export type Swatch = (typeof COLOR_FAMILIES)[number][1 | 2 | 3 | 4];
const swatches = COLOR_FAMILIES.flatMap(([, ...colors]) => colors);
const swatchSet = new Set<string>(swatches);
export function isSwatch(value: unknown): value is Swatch {
	return typeof value === "string" && swatchSet.has(value);
}

registerColorSpace(modeRgb);
registerColorSpace(modeOklab);
const distance = differenceEuclidean("oklab");

export function nextNodeSwatch(used: string[]): Swatch {
	if (used.length === 0) return "#528bed";
	const counts = new Map<string, number>();
	for (const color of used) counts.set(color, (counts.get(color) ?? 0) + 1);
	const leastUsed = Math.min(...swatches.map((color) => counts.get(color) ?? 0));
	let best = swatches[0];
	let bestDistance = -1;
	for (const color of swatches) {
		if ((counts.get(color) ?? 0) !== leastUsed) continue;
		// Among equally used swatches, maximize distance to the closest other node color.
		let nearest = Infinity;
		for (const other of counts.keys()) {
			if (other !== color) nearest = Math.min(nearest, distance(color, other));
		}
		if (nearest > bestDistance) {
			best = color;
			bestDistance = nearest;
		}
	}
	return best;
}
