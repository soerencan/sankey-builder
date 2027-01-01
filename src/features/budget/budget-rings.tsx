import { useLayoutEffect, useRef } from "preact/hooks";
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
function labelFontSize(labels: Callout[], amounts: boolean) {
	const size = amounts ? 24 : 28;
	measureContext ??= document.createElement("canvas").getContext("2d");
	if (!measureContext) return size;
	// Measure the localized strings at their intended weights, then scale the whole chart's text together.
	let scale = 1;
	for (const { entry, available } of labels) {
		measureContext.font = `700 ${size}px system-ui, sans-serif`;
		scale = Math.min(scale, available / measureContext.measureText(entry.share).width);
		if (amounts) {
			measureContext.font = `400 ${size}px system-ui, sans-serif`;
			scale = Math.min(scale, available / measureContext.measureText(entry.amount).width);
		}
	}
	return size * scale;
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

// SVG font sizes are in viewBox units. Match the legend in CSS pixels and
// cap both at the surrounding text size when the chart has room to grow.
function useSplitFontSize(viewBoxWidth: number, maxSize: number) {
	const ref = useRef<SVGSVGElement>(null);
	useLayoutEffect(() => {
		const svg = ref.current;
		const body = svg?.parentElement;
		if (!svg || !body) return;
		const resize = (width: number) => {
			if (!width) return;
			const scale = width / viewBoxWidth;
			body.style.setProperty("--split-font-size", `min(1rem, ${maxSize * scale}px)`);
			svg.style.fontSize = `calc(var(--split-font-size) / ${scale})`;
		};
		resize(svg.getBoundingClientRect().width);
		let frame = 0;
		const observer = new ResizeObserver(([entry]) => {
			// A change in legend wrapping can resize the panel during layout.
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(() => resize(entry.contentRect.width));
		});
		observer.observe(svg);
		return () => {
			cancelAnimationFrame(frame);
			observer.disconnect();
			body.style.removeProperty("--split-font-size");
		};
	}, [viewBoxWidth, maxSize]);
	return ref;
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
	const ref = useSplitFontSize(2 * width, labelFontSize(labels, showAmounts));
	return (
		<svg
			ref={ref}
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
