import { type BudgetCategory, type BudgetColors, DEFAULT_BUDGET_COLORS } from "../../model/budget";
import { isActiveLink, type Link, type Node } from "../../model/graph";

export function createBudgetItemColorResolver(
	links: readonly Link[],
	colors: BudgetColors = DEFAULT_BUDGET_COLORS,
) {
	const categoryByItem = new Map<string, BudgetCategory>();
	const incomeSources = new Set<string>();
	for (const link of links) {
		if (!isActiveLink(link)) continue;
		if (link.category === "income") incomeSources.add(link.source);
		const category = link.category ?? "unallocated";
		for (const id of [link.source, link.target]) {
			const previous = categoryByItem.get(id);
			const mixed = previous !== undefined && previous !== category;
			categoryByItem.set(id, mixed ? "unallocated" : category);
		}
	}
	return (node: Pick<Node, "id">) => {
		// An income source stays recognizable even when it also has other cash flows.
		if (incomeSources.has(node.id)) return colors.income;
		return colors[categoryByItem.get(node.id) ?? "unallocated"];
	};
}
