import type { BudgetCategory } from "../../model/budget";

interface Entry {
	category: BudgetCategory | "overallocated";
	value: number;
	amount: string;
	share: string;
	color: string;
}

const incomeRadius = 102;
const allocationRadius = 132;
const strokeWidth = 27;
const innerEdge = incomeRadius - strokeWidth / 2;
const outerEdge = allocationRadius + strokeWidth / 2;

function halfWidth(amounts: boolean) {
	return amounts ? 270 : 236;
}

type Point = [number, number];

function point(turn: number, radius: number): Point {
	const radians = turn * 2 * Math.PI;
	return [radius * Math.sin(radians), -radius * Math.cos(radians)];
}

interface Callout {
	entry: Entry;
	x: number;
	y: number;
	anchor: "start" | "middle" | "end";
	points: Point[];
}

function innerLabels(
	income: Entry,
	over: Entry | undefined,
	fraction: number,
	amounts: boolean,
): Callout[] {
	if (!over) return [{ entry: income, x: 0, y: 0, anchor: "middle", points: [] }];

	// The two midpoints are opposite one another. Keep the labels on the
	// same side of the horizontal axis as their arcs, even above 200% spent.
	const [incomeX, incomeY] = point(fraction / 2, innerEdge);
	// Slide the two labels past each other as the anchors approach twelve
	// and six, so neither connector needs to turn back on itself.
	const elbow = Math.min(50, incomeX);
	const offset = Math.min(43, 50 - elbow);
	const rowDistance = 31 - Math.max(0, offset - 14) / 5;
	return [over, income].map((entry, index) => {
		const side = index === 0 ? -1 : 1;
		const direction = fraction >= 0.5 ? side : -side;
		const x = -side * offset;
		const y = direction * rowDistance - (amounts ? 4 : 0);
		const lineY = amounts ? y - 8 : y;
		const points: Point[] = [
			[side * incomeX, side * incomeY],
			[side * elbow, lineY],
			[side * (elbow - (entry === income ? 9 : 12)), lineY],
		];
		return { entry, x, y, anchor: "middle", points };
	});
}

function outerLabels(arcs: { entry: Entry; mid: number }[], amounts: boolean): Callout[] {
	const placed: Callout[] = [];
	// Place the labels nearest 3 and 9 o'clock first. Adjacent small slices
	// can then fan out towards the top or bottom without moving their anchors.
	const ordered = arcs
		.map(({ entry, mid }) => ({ entry, mid, start: point(mid, outerEdge) }))
		.sort((a, b) => Math.abs(a.start[1]) - Math.abs(b.start[1]));
	for (const { entry, mid, start } of ordered) {
		const [sx, sy] = start;
		let side = mid <= 0.5 ? 1 : -1;
		const gap = amounts ? 50 : 34;
		const bend = Math.abs(sx) < (amounts && sy < 0 ? 98 : 78);
		let [x, y] = bend ? point(mid, amounts ? 174 : 166) : start;
		const neighbor = (direction: number) =>
			placed.find((label) => Math.sign(label.x) === direction && Math.abs(label.y - y) < gap);
		// Only the slice closest to the pole can switch sides without crossing another line.
		const closest = !ordered.some(
			({ start }) => Math.sign(start[1]) === Math.sign(sy) && Math.abs(start[0]) < Math.abs(sx),
		);
		if (closest && Math.abs(sx) < 20 && neighbor(side) && !neighbor(-side)) {
			side *= -1;
			x = side * 5;
		}
		for (const label of placed) {
			if (Math.sign(label.x) === side && Math.abs(label.y - y) < gap) {
				y = label.y + Math.sign(sy) * gap;
			}
		}
		const points: Point[] = [start];
		if (bend || sy !== y) points.push([x, y]);
		points.push([x + side * 23, y]);
		placed.push({ entry, x: x + side * 32, y, anchor: side === 1 ? "start" : "end", points });
	}
	return placed;
}

// Currency codes, grouping and the space before % differ across locales.
// Fit only labels that exceed their own available space.
let measureContext: CanvasRenderingContext2D | null = null;
function fitText(text: string, size: number, width: number, weight: number) {
	measureContext ??= document.createElement("canvas").getContext("2d");
	if (!measureContext) return size;
	measureContext.font = `${weight} ${size}px system-ui, sans-serif`;
	return size * Math.min(1, width / measureContext.measureText(text).width);
}

function BudgetLabel({ label, amounts }: { label: Callout; amounts: boolean }) {
	const { entry, x, y, anchor, points } = label;
	const center = anchor === "middle";
	const inside = center && points.length > 0;
	// Reserve space on both sides of a centered label as it moves toward the rim.
	const available = center
		? Math.min(inside ? 86 : 144, 144 - 2 * Math.abs(x))
		: halfWidth(amounts) - Math.abs(x) - 4;
	const stroke =
		entry.category === "overallocated" || entry.category === "unallocated"
			? "var(--balance-line)"
			: entry.color;
	return (
		<g text-anchor={anchor}>
			{points.length > 0 && (
				<polyline
					points={points.map((p) => p.join(",")).join(" ")}
					fill="none"
					stroke={stroke}
					stroke-width="2"
					stroke-linejoin="round"
					stroke-linecap="round"
				/>
			)}
			<text
				x={x}
				y={y + (amounts ? 0 : 8)}
				class="budget-share"
				font-size={fitText(entry.share, 24, inside ? Math.min(67, available) : available, 600)}
			>
				{entry.share}
			</text>
			{amounts && (
				<text
					x={x}
					y={y + 22}
					class="budget-amount"
					font-size={fitText(entry.amount, 18, available, 400)}
				>
					{entry.amount}
				</text>
			)}
		</g>
	);
}

export function BudgetRings({
	entries,
	allocated,
	showAmounts,
}: {
	entries: Entry[];
	allocated: number;
	showAmounts: boolean;
}) {
	const [income, ...rest] = entries;
	const total = Math.max(allocated, income.value);
	const fraction = income.value / total;
	const over = rest.find((entry) => entry.category === "overallocated");
	let sum = 0;
	const arcs = rest
		.filter((entry) => entry !== over && entry.value > 0)
		.map((entry) => {
			const mid = (sum + entry.value / 2) / total;
			sum += entry.value;
			return { entry, mid, end: sum / total };
		});
	const labels = [
		...innerLabels(income, over, fraction, showAmounts),
		...outerLabels(arcs, showAmounts),
	];
	const width = halfWidth(showAmounts);
	const height = Math.max(200, ...labels.map((label) => Math.abs(label.y) + 26));
	return (
		<svg
			class="budget-rings"
			viewBox={`-${width} -${height} ${2 * width} ${2 * height}`}
			aria-hidden="true"
		>
			<g fill="none" stroke-width={strokeWidth} transform="rotate(-90)">
				{over && <circle r={incomeRadius} stroke={over.color} />}
				<circle
					r={incomeRadius}
					pathLength="1"
					data-category="income"
					stroke={income.color}
					stroke-dasharray={over ? `${fraction} 1` : undefined}
				/>
				{/* Paint cumulative arcs back to front so neighboring colors meet on a solid stroke. */}
				{arcs.reverse().map(({ entry, end }, index) => (
					<circle
						key={entry.category}
						r={allocationRadius}
						pathLength="1"
						data-category={entry.category}
						stroke={entry.color}
						stroke-dasharray={index === 0 ? undefined : `${end} 1`}
					/>
				))}
			</g>
			{labels.map((label) => (
				<BudgetLabel key={label.entry.category} label={label} amounts={showAmounts} />
			))}
		</svg>
	);
}
