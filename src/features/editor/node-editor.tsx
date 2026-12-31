import { useRef } from "preact/hooks";
import type { Swatch } from "../../model/swatches";
import { Icon } from "../../shared/icon";
import { SwatchButton } from "../settings/swatch-picker";
import { ReorderFeedback } from "./reorder-feedback";
import { ReorderMenu } from "./reorder-menu";
import { useRowFocus } from "./use-row-focus";
import { useRowSortable } from "./use-row-sortable";

export interface NodeView {
	readonly id: string;
	readonly name: string;
	readonly swatchColor?: string;
}

export interface NodeEditorActions {
	addNode(): void;
	setNodeColor(id: string, color: Swatch): void;
	deleteNode(id: string): void;
	renameNode(id: string, name: string): void;
	moveNode(from: number, to: number): void;
}

export interface NodeEditorProps {
	isBudgetMode: boolean;
	nodes: readonly NodeView[];
	actions: NodeEditorActions;
}

export function NodeEditor({ isBudgetMode, nodes, actions }: NodeEditorProps) {
	const rowsRef = useRef<HTMLDivElement>(null);
	const focus = useRowFocus(nodes, true);
	const reorder = useRowSortable(rowsRef, {
		rowClass: "node-row",
		onMove: actions.moveNode,
		rowName: (index) => nodes[index].name || "Unnamed node",
	});

	return (
		<>
			<h3 id="node-editor-heading">{isBudgetMode ? "Budget Items" : "Nodes"}</h3>
			<ReorderFeedback id="node-reorder" {...reorder.feedback} />
			<ReorderMenu id="node-reorder-menu" request={reorder.menu} />
			<div class="node-rows" ref={rowsRef}>
				{nodes.map((node) => (
					<div class="node-row" key={node.id}>
						<button
							type="button"
							class="drag-handle"
							aria-label={`Reorder ${node.name}`}
							aria-describedby="node-reorder-help"
							aria-haspopup="dialog"
						>
							<Icon id="icon-grip-vertical" />
						</button>
						{node.swatchColor && (
							<SwatchButton
								label={`Color for ${node.name}`}
								value={node.swatchColor}
								onSelect={(color) => actions.setNodeColor(node.id, color)}
							/>
						)}
						<input
							type="text"
							class="node-name"
							aria-label={`Name for ${node.name}`}
							value={node.name}
							// Mirrored as an attribute so Sortable's cloneNode drag ghost is
							// not a blank field.
							ref={(el) => {
								focus.fieldRef(node.id)(el);
								el?.setAttribute("value", node.name);
							}}
							onInput={(event) => actions.renameNode(node.id, event.currentTarget.value)}
						/>
						<button
							type="button"
							class="icon-button node-delete"
							aria-label={`Delete ${node.name}`}
							title={`Delete ${node.name}`}
							onClick={() => focus.deleteRow(node.id, () => actions.deleteNode(node.id))}
						>
							<Icon id="icon-delete" />
						</button>
					</div>
				))}
			</div>
			<button
				type="button"
				class="add-node"
				ref={focus.addButtonRef}
				onClick={() => focus.addRow(actions.addNode)}
			>
				<Icon id="icon-plus" />
				{isBudgetMode ? "Add budget item" : "Add node"}
			</button>
		</>
	);
}
