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

	const amountFormat = new Intl.NumberFormat(
		undefined,
		currency === "none"
			? { minimumFractionDigits: 2, maximumFractionDigits: 2 }
			: { style: "currency", currency, currencyDisplay: "narrowSymbol" },
	);
	const allocated = allocationCategories.reduce((sum, category) => sum + totals[category], 0);
	const balance = totals.income - allocated;
	// Monthly conversion and summation can leave a rounding residue in a balanced budget.
	const balanced =
		Math.abs(balance) <= Number.EPSILON * Math.max(allocated, totals.income) * links.length;
	totals.unallocated = balanced ? 0 : Math.max(0, balance);
	const overIncome = !balanced && balance < 0;
	const scale = Math.max(allocated, totals.income);
	const incomeWidth = `${(totals.income / scale) * 100}%`;
	const legendCategories: BudgetCategory[] = ["income", ...allocationCategories];
	if (totals.unallocated > 0) legendCategories.push("unallocated");

	return (
		<section class="data-card budget-split" aria-labelledby="budget-split-heading">
			<header class="data-card-header">
				<h2 id="budget-split-heading">Budget Split</h2>
			</header>
			<div class="budget-split-body">
				<div class="budget-split-bar" aria-hidden="true">
					<span data-category="income" style={{ background: colors.income, width: incomeWidth }} />
					<div class="budget-allocation-band">
						{allocationCategories.map((category) => (
							<span
								key={category}
								data-category={category}
								style={{
									background: colors[category],
									width: `${(totals[category] / scale) * 100}%`,
								}}
							/>
						))}
					</div>
					{overIncome && <span class="budget-income-marker" style={{ left: incomeWidth }} />}
				</div>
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
								<strong>{labels[category]}</strong> {amountFormat.format(totals[category])}
								{category !== "income" && ` (${formatShare(totals[category] / totals.income)})`}
							</span>
						</li>
					))}
				</ul>
			</div>
		</section>
	);
}
