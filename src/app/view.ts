import { createNodeColorResolver } from "../features/diagram/colors";
import type { NodeView } from "../features/editor/node-editor";
import type { State } from "../model/graph";

export function projectNodes(state: State): readonly NodeView[] {
	if (state.settings.mode === "budget") return state.nodes;
	const nodeColor = createNodeColorResolver(state.nodes, state.settings.palette);
	return state.nodes.map((node) => ({
		id: node.id,
		name: node.name,
		swatchColor: nodeColor(node),
	}));
}
