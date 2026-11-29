import {
	type BudgetCategory,
	type BudgetColors,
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
const labels = { ...LINK_CATEGORIES, unallocated: "Unallocated" };
const allocationCategories = ["needs", "wants", "savings"] as const;

function formatShare(share: number): string {
	return share > 0 && share < 0.005
		? `<${percentFormat.format(0.01)}`
		: percentFormat.format(share);
}

function BudgetRings({
	totals,
	allocated,
	overIncome,
	colors,
}: {
	totals: Readonly<Record<BudgetCategory, number>>;
	allocated: number;
	overIncome: boolean;
	colors: BudgetColors;
}) {
	const incomeRadius = 44;
	const allocationRadius = 34;
	const strokeWidth = 9;
	const ringTotal = Math.max(allocated, totals.income);
	const incomeFraction = totals.income / ringTotal;
	let precedingAmount = 0;
	const allocationArcs = allocationCategories.map((category) => {
		const start = precedingAmount / ringTotal;
		precedingAmount += totals[category];
		return { category, start, share: totals[category] / ringTotal };
	});

	return (
		<div class="budget-ring-frame">
			<svg class="budget-rings" viewBox="-50 -50 100 100" aria-hidden="true">
				<g fill="none" stroke-width={strokeWidth} transform="rotate(-90)">
					<circle r={incomeRadius} stroke="var(--border)" />
					<circle r={allocationRadius} stroke="var(--border)" />
					<circle
						r={incomeRadius}
						pathLength="1"
						data-category="income"
						stroke={colors.income}
						stroke-dasharray={overIncome ? `${incomeFraction} 1` : undefined}
					/>
					{allocationArcs.map(({ category, share, start }) => (
						<circle
							key={category}
							r={allocationRadius}
							pathLength="1"
							data-category={category}
							stroke={colors[category]}
							stroke-dasharray={`${share} 1`}
							stroke-dashoffset={-start}
						/>
					))}
					{overIncome && (
						<line
							class="budget-income-marker"
							x1={allocationRadius - strokeWidth / 2}
							x2={incomeRadius + strokeWidth / 2}
							transform={`rotate(${incomeFraction * 360})`}
							stroke="var(--danger)"
							stroke-width="3"
							vector-effect="non-scaling-stroke"
						/>
					)}
				</g>
			</svg>
		</div>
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
	const totals = { income: 0, needs: 0, wants: 0, savings: 0, unallocated: 0 };
	for (const link of links) {
		if (link.category && isComplete(link)) {
			totals[link.category] += monthlyAverage(link.value, link.frequency);
		}
	}
	if (!totals.income) return null;

	const amountFormatter = getBudgetAmountFormatter(currency);
	const allocated = allocationCategories.reduce((sum, category) => sum + totals[category], 0);
	const balance = totals.income - allocated;
	// Monthly conversion and summation can leave a rounding residue in a balanced budget.
	const balanced =
		Math.abs(balance) <= Number.EPSILON * Math.max(allocated, totals.income) * links.length;
	totals.unallocated = balanced ? 0 : Math.max(0, balance);
	const overIncome = !balanced && balance < 0;
	const legendCategories: BudgetCategory[] = ["income", ...allocationCategories];
	if (totals.unallocated > 0) legendCategories.push("unallocated");

	return (
		<section class="budget-split data-section" aria-labelledby="budget-split-heading">
			<h3 id="budget-split-heading">Budget Split</h3>
			<div class="budget-split-body">
				<BudgetRings
					totals={totals}
					allocated={allocated}
					overIncome={overIncome}
					colors={colors}
				/>
				<ul class="budget-split-legend">
					{legendCategories.map((category) => (
						<li key={category} class="budget-split-total" data-category={category}>
							{category !== "unallocated" && (
								<SwatchButton
									label={`Color for ${labels[category]}`}
									value={colors[category]}
									onSelect={(color) => onColorChange(category, color)}
								/>
							)}
							<span>
								<strong>{labels[category]}</strong> {amountFormatter.format(totals[category])}
								{category !== "income" && ` (${formatShare(totals[category] / totals.income)})`}
							</span>
						</li>
					))}
				</ul>
			</div>
		</section>
	);
}
