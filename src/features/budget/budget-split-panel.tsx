import { LINK_CATEGORIES, monthlyAverage } from "../../model/budget";
import { isComplete, type Link } from "../../model/graph";
import { BUDGET_COLORS } from "./colors";

const percentFormat = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 0 });
const amountFormat = new Intl.NumberFormat("en", {
	minimumFractionDigits: 2,
	maximumFractionDigits: 2,
	useGrouping: false,
});
const labels = { ...LINK_CATEGORIES, unallocated: "Unallocated" };
const categories = ["needs", "wants", "savings", "unallocated"] as const;

function formatShare(share: number): string {
	return share > 0 && share < 0.005 ? "<1%" : percentFormat.format(share);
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
	const incomeWidth = `${(totals.income / scale) * 100}%`;
	const visibleCategories = categories.filter(
		(category) => category !== "unallocated" || totals.unallocated > 0,
	);

	return (
		<section class="data-card budget-split" aria-labelledby="budget-split-heading">
			<header class="data-card-header">
				<h2 id="budget-split-heading">Budget Split</h2>
			</header>
			<div class="budget-split-body">
				<p class="budget-split-total" style={{ "--category-color": BUDGET_COLORS.income }}>
					<span>
						<strong>{labels.income}</strong> {amountFormat.format(totals.income)}
					</span>
				</p>
				<div class="budget-split-bar" aria-hidden="true">
					<span
						data-category="income"
						style={{ background: BUDGET_COLORS.income, width: incomeWidth }}
					/>
					<div class="budget-allocation-band">
						{visibleCategories.map((category) => (
							<span
								key={category}
								data-category={category}
								style={{
									background: BUDGET_COLORS[category],
									width: `${(totals[category] / scale) * 100}%`,
								}}
							/>
						))}
					</div>
					{overIncome && <span class="budget-income-marker" style={{ left: incomeWidth }} />}
				</div>
				<ul class="budget-split-legend">
					{visibleCategories.map((category) => (
						<li
							key={category}
							class="budget-split-total"
							data-category={category}
							style={{ "--category-color": BUDGET_COLORS[category] }}
						>
							<span>
								<strong>{labels[category]}</strong> {amountFormat.format(totals[category])} (
								{formatShare(totals[category] / totals.income)})
							</span>
						</li>
					))}
				</ul>
			</div>
		</section>
	);
}
