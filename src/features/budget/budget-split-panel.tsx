import { LINK_CATEGORIES, monthlyAverage } from "../../model/budget";
import { isComplete, type Link } from "../../model/graph";
import { BUDGET_COLORS } from "./colors";

const percent = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 0 });
const labels = { ...LINK_CATEGORIES, unallocated: "Unallocated" };
const categories = ["needs", "wants", "savings", "unallocated"] as const;

function formatShare(share: number): string {
	return share > 0 && share < 0.005 ? "<1%" : percent.format(share);
}

export function BudgetSplitPanel({ links }: { links: readonly Link[] }) {
	const totals = { income: 0, needs: 0, wants: 0, savings: 0, unallocated: 0 };
	for (const link of links) {
		if (link.category && isComplete(link)) {
			totals[link.category] += monthlyAverage(link.value, link.frequency);
		}
	}
	if (!totals.income) return null;

	const allocated = totals.needs + totals.wants + totals.savings;
	const balance = totals.income - allocated;
	// Monthly conversion and summation can leave a rounding residue in a balanced budget.
	const balanced =
		Math.abs(balance) <= Number.EPSILON * Math.max(allocated, totals.income) * links.length;
	totals.unallocated = balanced ? 0 : Math.max(0, balance);
	const overIncome = !balanced && balance < 0;
	const scale = Math.max(allocated, totals.income);
	const segments = categories.filter(
		(category) => category !== "unallocated" || totals.unallocated > 0,
	);

	return (
		<section class="data-card budget-split" aria-labelledby="budget-split-heading">
			<header class="data-card-header">
				<h2 id="budget-split-heading">Budget split</h2>
			</header>
			<div class="budget-split-body">
				<div class="budget-split-bar" aria-hidden="true">
					{segments.map((category) => (
						<span
							key={category}
							data-category={category}
							style={{
								background: BUDGET_COLORS[category],
								width: `${(totals[category] / scale) * 100}%`,
							}}
						/>
					))}
					{overIncome && (
						<span
							class="budget-income-marker"
							style={{ left: `${(totals.income / scale) * 100}%` }}
						/>
					)}
				</div>
				<ul class="budget-split-legend">
					{segments.map((category) => (
						<li
							key={category}
							data-category={category}
							style={{ "--category-color": BUDGET_COLORS[category] }}
						>
							{labels[category]} {formatShare(totals[category] / totals.income)}
						</li>
					))}
				</ul>
				{overIncome && (
					<p class="budget-over-income">{formatShare(-balance / totals.income)} over income</p>
				)}
			</div>
		</section>
	);
}
