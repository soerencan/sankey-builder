import { useLayoutEffect, useRef } from "preact/hooks";
import {
	type BudgetColors,
	isLinkCategory,
	LINK_CATEGORIES,
	type LinkCategory,
	monthlyAverage,
} from "../../model/budget";
import { isComplete, type Link } from "../../model/graph";
import type { Settings } from "../../model/settings";
import type { Swatch } from "../../model/swatches";
import { SwatchButton } from "../settings/swatch-picker";
import { getBudgetAmountFormatter } from "./amount-format";

const percentFormat = new Intl.NumberFormat(undefined, {
	style: "percent",
	maximumFractionDigits: 0,
});
const labels = { ...LINK_CATEGORIES, unallocated: "Unallocated", overallocated: "Overallocated" };
type SplitCategory = keyof typeof labels;
const allocationCategories = ["needs", "wants", "savings"] as const;

function formatShare(share: number): string {
	return share > 0 && share < 0.005
		? `<${percentFormat.format(0.01)}`
		: percentFormat.format(share);
}

// Fit all rows together. The widest category, amount and percentage can belong
// to different rows, and currency formatting changes their combined width.
function fitLegend(legend: HTMLUListElement) {
	delete legend.dataset.layout;
	for (const layout of ["stacked", "compact", "vertical"]) {
		if (legend.scrollWidth <= legend.clientWidth) break;
		legend.dataset.layout = layout;
	}
}

function useLegendLayout() {
	const ref = useRef<HTMLUListElement>(null);
	const previousText = useRef("");
	useLayoutEffect(() => {
		const legend = ref.current;
		if (!legend || legend.textContent === previousText.current) return;
		previousText.current = legend.textContent;
		fitLegend(legend);
	});
	useLayoutEffect(() => {
		const legend = ref.current;
		if (!legend) return;
		let width = legend.clientWidth;
		let frame = 0;
		const observer = new ResizeObserver(() => {
			if (legend.clientWidth === width) return;
			width = legend.clientWidth;
			// A change of layout can change the observed height.
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(() => fitLegend(legend));
		});
		observer.observe(legend);
		return () => {
			observer.disconnect();
			cancelAnimationFrame(frame);
		};
	}, []);
	return ref;
}

function BudgetRings({
	totals,
	allocated,
	colors,
}: {
	totals: Readonly<Record<SplitCategory, number>>;
	allocated: number;
	colors: BudgetColors;
}) {
	const incomeRadius = 44;
	const allocationRadius = 34;
	const strokeWidth = 9;
	const ringTotal = Math.max(allocated, totals.income);
	const incomeFraction = totals.income / ringTotal;
	let allocatedSoFar = 0;
	const allocationArcs = allocationCategories
		.filter((category) => totals[category] > 0)
		.map((category) => {
			allocatedSoFar += totals[category];
			return { category, end: allocatedSoFar / ringTotal };
		})
		.reverse();

	return (
		<svg class="budget-rings" viewBox="-50 -50 100 100" aria-hidden="true">
			<g fill="none" stroke-width={strokeWidth} transform="rotate(-90)">
				<circle r={incomeRadius} stroke="var(--border)" />
				<circle r={allocationRadius} stroke="var(--border)" />
				<circle
					r={incomeRadius}
					pathLength="1"
					data-category="income"
					stroke={colors.income}
					stroke-dasharray={totals.overallocated > 0 ? `${incomeFraction} 1` : undefined}
				/>
				{/* Paint cumulative arcs back to front so neighboring colors meet on a solid stroke. */}
				{allocationArcs.map(({ category, end }, index) => (
					<circle
						key={category}
						r={allocationRadius}
						pathLength="1"
						data-category={category}
						stroke={colors[category]}
						stroke-dasharray={index === 0 && totals.unallocated === 0 ? undefined : `${end} 1`}
					/>
				))}
			</g>
		</svg>
	);
}

export function BudgetSplitPanel({
	links,
	currency,
	colors,
	onColorChange,
}: {
	links: readonly Link[];
	currency: Settings["currency"];
	colors: BudgetColors;
	onColorChange(category: LinkCategory, color: Swatch): void;
}) {
	const legendRef = useLegendLayout();
	const totals = { income: 0, needs: 0, wants: 0, savings: 0, unallocated: 0, overallocated: 0 };
	for (const link of links) {
		if (link.category && isComplete(link)) {
			totals[link.category] += monthlyAverage(link.value, link.frequency);
		}
	}
	const hasIncome = totals.income > 0;
	const amountFormatter = getBudgetAmountFormatter(currency);
	const allocated = allocationCategories.reduce((sum, category) => sum + totals[category], 0);
	const balance = totals.income - allocated;
	// Monthly conversion and summation can leave a rounding residue in a balanced budget.
	const balanced =
		Math.abs(balance) <= Number.EPSILON * Math.max(allocated, totals.income) * links.length;
	const legendCategories: SplitCategory[] = ["income", ...allocationCategories];
	if (hasIncome && !balanced) {
		const category = balance > 0 ? "unallocated" : "overallocated";
		totals[category] = Math.abs(balance);
		legendCategories.push(category);
	}

	return (
		<section class="budget-split data-section" aria-labelledby="budget-split-heading">
			<h3 id="budget-split-heading">Budget Split</h3>
			<div class="budget-split-body">
				{hasIncome ? (
					<BudgetRings totals={totals} allocated={allocated} colors={colors} />
				) : (
					<p class="budget-split-hint">
						Add an Income cash flow with a positive amount to display the budget split.
					</p>
				)}
				<ul class="budget-split-legend" ref={legendRef}>
					{legendCategories.map((category) => (
						<li key={category} class="budget-split-total" data-category={category}>
							{isLinkCategory(category) && (
								<SwatchButton
									label={`Color for ${labels[category]}`}
									value={colors[category]}
									onSelect={(color) => onColorChange(category, color)}
								/>
							)}
							<span class="budget-label">{labels[category]}</span>{" "}
							<span class="budget-amount">{amountFormatter.format(totals[category])}</span>
							{hasIncome && (
								<>
									{" "}
									<strong class="budget-share">
										{formatShare(totals[category] / totals.income)}
									</strong>
								</>
							)}
						</li>
					))}
				</ul>
			</div>
		</section>
	);
}
