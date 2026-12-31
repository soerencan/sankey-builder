import { useRef } from "preact/hooks";
import type { BudgetColors } from "../../model/budget";
import type { Link } from "../../model/graph";
import type { Settings } from "../../model/settings";
import { Button } from "../../shared/button";
import { Icon } from "../../shared/icon";
import { EditorGrid } from "./editor-fields";
import { LinkRow } from "./link-row";
import type { NodeView } from "./node-editor";
import { ReorderFeedback } from "./reorder-feedback";
import { ReorderMenu } from "./reorder-menu";
import { useRowFocus } from "./use-row-focus";
import { useRowSortable } from "./use-row-sortable";

export interface LinkEditorActions {
	addLink(): void;
	deleteLink(id: string): void;
	updateLink(id: string, patch: Partial<Omit<Link, "id">>): void;
	moveLink(from: number, to: number): void;
}

export interface LinkEditorProps {
	colors: BudgetColors;
	currency: Settings["currency"];
	isBudgetMode: boolean;
	links: readonly Readonly<Link>[];
	nodes: readonly NodeView[];
	actions: LinkEditorActions;
}

export function LinkEditor({
	colors,
	currency,
	isBudgetMode,
	links,
	nodes,
	actions,
}: LinkEditorProps) {
	const rowsRef = useRef<HTMLDivElement>(null);
	const focus = useRowFocus(links);
	const reorder = useRowSortable(rowsRef, {
		rowClass: "link-row",
		onMove: actions.moveLink,
		rowName: (index) => {
			const link = links[index];
			const source = nodes.find((node) => node.id === link.source)?.name || "unassigned source";
			const target = nodes.find((node) => node.id === link.target)?.name || "unassigned target";
			return `Link from ${source} to ${target}`;
		},
	});
	const rowActions: LinkEditorActions = {
		...actions,
		deleteLink: (id) => focus.deleteRow(id, () => actions.deleteLink(id)),
	};

	return (
		<>
			<h2 id="link-editor-heading">{isBudgetMode ? "Cash Flows" : "Links"}</h2>
			<ReorderFeedback id="link-reorder" {...reorder.feedback} />
			<ReorderMenu id="link-reorder-menu" request={reorder.menu} />
			<EditorGrid
				columns={
					isBudgetMode
						? ["Source", "Target", "Amount", "Frequency", "Category"]
						: ["Source", "Target", "Value"]
				}
			>
				<div class="link-rows" ref={rowsRef}>
					{links.map((link, index) => (
						<LinkRow
							key={link.id}
							isBudgetMode={isBudgetMode}
							currency={currency}
							link={link}
							categoryColor={link.category && colors[link.category]}
							index={index}
							nodes={nodes}
							actions={rowActions}
							sourceRef={focus.fieldRef(link.id)}
						/>
					))}
				</div>
			</EditorGrid>
			<Button
				class="add-link"
				ref={focus.addButtonRef}
				onClick={() => focus.addRow(actions.addLink)}
			>
				<Icon id="icon-plus" />
				{isBudgetMode ? "Add cash flow" : "Add link"}
			</Button>
		</>
	);
}
