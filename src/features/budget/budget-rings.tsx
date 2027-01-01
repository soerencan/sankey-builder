import type { BudgetCategory } from "../../model/budget";

interface Entry {
	label: string;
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
const labelGap = 9;

function halfWidth(amounts: boolean) {
	return amounts ? 280 : 236;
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
	available: number;
	anchor: "start" | "middle" | "end";
	points: Point[];
}

function innerLabels(
	income: Entry,
	over: Entry | undefined,
	fraction: number,
	amounts: boolean,
): Callout[] {
	if (!over) return [{ entry: income, x: 0, y: 0, available: 144, anchor: "middle", points: [] }];

	// The two midpoints are opposite one another. Keep the labels on the
	// same side of the horizontal axis as their arcs, even above 200% spent.
	const [incomeX, incomeY] = point(fraction / 2, innerEdge);
	// Percentages can slide past each other near twelve and six. With amounts
	// reserve the full row width even for a sliver of overallocation.
	const elbow = amounts ? 63 : Math.min(50, incomeX);
	const lineEnd = elbow - 9;
	const textEdge = lineEnd - labelGap;
	const rowDistance = 31 - Math.max(0, 36 - elbow) / 5;
	return [over, income].map((entry, index) => {
		const side = index === 0 ? -1 : 1;
		const direction = fraction >= 0.5 ? side : -side;
		const x = side * textEdge;
		const y = direction * rowDistance - (amounts ? 4 : 0);
		const lineY = amounts ? y - 8 : y;
		const points: Point[] = [[side * incomeX, side * incomeY]];
		if (incomeX < elbow) {
			// Route around the text instead of cutting across the amount.
			points.push([side * elbow, direction * 52]);
		}
		points.push([side * elbow, lineY], [side * lineEnd, lineY]);
		// Leave room for the far corner of each two-line label inside the rim.
		const available = (amounts ? 63 : 69) + textEdge;
		return { entry, x, y, available, anchor: side === -1 ? "start" : "end", points };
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
		const gap = amounts ? 56 : 34;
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
		const lineEnd = x + side * (amounts ? 12 : 20);
		points.push([lineEnd, y]);
		const textEdge = lineEnd + side * labelGap;
		placed.push({
			entry,
			x: textEdge,
			y,
			available: halfWidth(amounts) - Math.abs(textEdge) - 4,
			anchor: side === 1 ? "start" : "end",
			points,
		});
	}
	return placed;
}

let measureContext: CanvasRenderingContext2D | null = null;
// Use the same unit for legend spacing and text measurements, independent of preview zoom.
function textWidthInEms(text: string, weight = 400) {
	measureContext ??= document.createElement("canvas").getContext("2d");
	if (!measureContext) return text.length * 0.6;
	const sampleSize = 24;
	measureContext.font = `${weight} ${sampleSize}px system-ui, sans-serif`;
	return measureContext.measureText(text).width / sampleSize;
}

function labelFontSize(labels: Callout[], amounts: boolean) {
	let size = amounts ? 24 : 28;
	for (const { entry, available } of labels) {
		size = Math.min(size, available / textWidthInEms(entry.share, 700));
		if (amounts) size = Math.min(size, available / textWidthInEms(entry.amount));
	}
	return size;
}

function BudgetLabel({ label, amounts }: { label: Callout; amounts: boolean }) {
	const { entry, x, y, anchor, points } = label;
	const stroke =
		entry.category === "overallocated" || entry.category === "unallocated"
			? "var(--balance-line)"
			: entry.color;
	return (
		<g data-label={entry.category} text-anchor={anchor}>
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
			<text x={x} y={y} dy={amounts ? 0 : "0.35em"} class="budget-share">
				{entry.share}
			</text>
			{amounts && (
				<text x={x} y={y} dy="1.1em" class="budget-amount">
					{entry.amount}
				</text>
			)}
		</g>
	);
}

// Keep legend rows independent of the preview width. A balance entry shares
// the second row with Savings instead of sitting on a line by itself.
function layoutLegend(entries: Entry[], width: number, maxSize: number) {
	const rows = entries.length === 4 ? [entries] : [entries.slice(0, 3), entries.slice(3)];
	const dot = 0.7;
	const textOffset = dot + 0.32;
	const gap = 0.8;
	const measured = rows.map((row) => {
		const items = row.map((entry) => ({
			entry,
			width: textOffset + textWidthInEms(entry.label),
		}));
		const length = items.reduce((sum, item) => sum + item.width, 0) + gap * (items.length - 1);
		return { items, length };
	});
	const fontSize = Math.min(maxSize, (width - 12) / Math.max(...measured.map((row) => row.length)));
	const items = measured.flatMap((row, index) => {
		let x = -row.length / 2;
		return row.items.map((item) => {
			const position = { entry: item.entry, x: x * fontSize, y: (0.8 + index * 1.5) * fontSize };
			x += item.width + gap;
			return position;
		});
	});
	return {
		fontSize,
		items,
		height: rows.length * 1.5 * fontSize,
		radius: (dot * fontSize) / 2,
		textOffset: textOffset * fontSize,
	};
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
	const height = Math.max(200, ...labels.map((label) => Math.abs(label.y) + 34));
	const legend = layoutLegend(entries, 2 * width, labelFontSize(labels, showAmounts));
	const totalHeight = 2 * height + legend.height;
	return (
		<svg
			class="budget-rings"
			viewBox={`-${width} -${height} ${2 * width} ${totalHeight}`}
			font-size={legend.fontSize}
			style={{ "--split-aspect-number": String((2 * width) / totalHeight) }}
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
			<g class="budget-split-legend" transform={`translate(0 ${height})`}>
				{legend.items.map(({ entry, x, y }) => (
					<g key={entry.category} data-category={entry.category} transform={`translate(${x} ${y})`}>
						<title>{`${entry.label} ${entry.amount} ${entry.share}`}</title>
						<circle cx={legend.radius} r={legend.radius} fill={entry.color} />
						<text class="budget-label" x={legend.textOffset} dy="0.35em">
							{entry.label}
						</text>
					</g>
				))}
			</g>
		</svg>
	);
}
