import type { LinkCategory } from "../../model/budget";
import { isComplete, type Link, type Node } from "../../model/graph";

export const BUDGET_COLORS = {
	income: "#af85df",
	needs: "#528bed",
	wants: "#f39b50",
	savings: "#65b982",
	unallocated: "#96999e",
} as const;

export function cashFlowColor(category?: LinkCategory): string {
	return BUDGET_COLORS[category ?? "unallocated"];
}

export function createBudgetItemColorResolver(links: readonly Link[]) {
	const categoryByItem = new Map<string, LinkCategory | "unallocated">();
	const incomeSources = new Set<string>();
	for (const link of links) {
		if (!isComplete(link)) continue;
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
		if (incomeSources.has(node.id)) return BUDGET_COLORS.income;
		return BUDGET_COLORS[categoryByItem.get(node.id) ?? "unallocated"];
	};
}
