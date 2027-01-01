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
import { BudgetRings } from "./budget-rings";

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

export function BudgetSplitPanel({
	links,
	currency,
	showAmounts,
	colors,
	onColorChange,
}: {
	links: readonly Link[];
	currency: Settings["currency"];
	showAmounts: boolean;
	colors: BudgetColors;
	onColorChange(category: LinkCategory, color: Swatch): void;
}) {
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

	const entries = legendCategories.map((category) => ({
		category,
		value: totals[category],
		amount: amountFormatter.format(totals[category]),
		share: hasIncome ? formatShare(totals[category] / totals.income) : "",
		color: isLinkCategory(category) ? colors[category] : "var(--balance-color)",
	}));

	return (
		<section class="budget-split data-section" aria-labelledby="budget-split-heading">
			<h3 id="budget-split-heading">Budget Split</h3>
			<div class="budget-split-body">
				{hasIncome ? (
					<BudgetRings entries={entries} allocated={allocated} showAmounts={showAmounts} />
				) : (
					<p class="budget-split-hint">
						Add an Income cash flow with a positive amount to display the budget split.
					</p>
				)}
				<ul class="budget-split-legend">
					{entries.map(({ category, color, amount, share }) => (
						<li
							key={category}
							class="budget-split-total"
							data-category={category}
							title={hasIncome ? `${labels[category]} ${amount} ${share}` : undefined}
						>
							{isLinkCategory(category) ? (
								<SwatchButton
									label={`Color for ${labels[category]}`}
									value={color}
									onSelect={(swatch) => onColorChange(category, swatch)}
								/>
							) : (
								<SwatchButton label={`Color for ${labels[category]}`} value={color} disabled />
							)}
							<span class="budget-label">{labels[category]}</span>{" "}
							<span class={hasIncome ? "visually-hidden" : "budget-amount"}>
								{amount}
								{share && ` ${share}`}
							</span>
						</li>
					))}
				</ul>
			</div>
		</section>
	);
}
