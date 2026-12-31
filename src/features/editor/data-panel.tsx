import { budgetColors } from "../../model/budget";
import type { State } from "../../model/graph";
import { menuFocusHandlers } from "../../shared/menu-focus";
import type { LinkEditorActions } from "./link-editor";
import { LinkEditor } from "./link-editor";
import type { NodeEditorActions, NodeView } from "./node-editor";
import { NodeEditor } from "./node-editor";

interface DataPanelProps {
	state: State;
	nodes: readonly NodeView[];
	nodeActions: NodeEditorActions;
	linkActions: LinkEditorActions;
}

export function DataPanel({ state, nodes, nodeActions, linkActions }: DataPanelProps) {
	const isBudgetMode = state.settings.mode === "budget";
	return (
		<section
			id="data-panel"
			class="data-card"
			aria-label={isBudgetMode ? "Budget Details" : "Data"}
			data-budget-mode={isBudgetMode || undefined}
			{...menuFocusHandlers}
		>
			<section id="node-editor" class="data-section" aria-labelledby="node-editor-heading">
				<NodeEditor isBudgetMode={isBudgetMode} nodes={nodes} actions={nodeActions} />
			</section>

			<section id="link-editor" class="data-section" aria-labelledby="link-editor-heading">
				<LinkEditor
					colors={budgetColors(state.budgetColors)}
					currency={state.settings.currency}
					isBudgetMode={isBudgetMode}
					links={state.links}
					nodes={nodes}
					actions={linkActions}
				/>
			</section>
		</section>
	);
}
