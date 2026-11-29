import { budgetColors } from "../../model/budget";
import { type Diagram, type Node, nodeColor } from "../../model/graph";
import { paletteColors } from "../../model/palettes";
import type { Palette } from "../../model/settings";
import { createBudgetItemColorResolver } from "../budget/colors";

export type NodeColorResolver = (node: Pick<Node, "id">) => string;

/**
 * Built fresh per caller rather than a module-level singleton, which would
 * leak state across app instances. Takes nodes and palette rather than a
 * State so the mutable domain state and the renderer's snapshot both fit.
 */
export function createNodeColorResolver(
	nodes: readonly Readonly<Node>[],
	palette: Palette,
): NodeColorResolver {
	// Resolve by id so layout nodes and editor swatches share the saved slot.
	const colors = new Map<string, string>();
	for (const node of nodes) {
		if (!colors.has(node.id)) colors.set(node.id, nodeColor(node, palette));
	}
	return (node) => colors.get(node.id) ?? paletteColors(palette)[0];
}

export function createDiagramNodeColorResolver(
	diagram: Diagram,
	mode = diagram.settings.mode,
): NodeColorResolver {
	if (mode === "flow") return createNodeColorResolver(diagram.nodes, diagram.settings.palette);
	return createBudgetItemColorResolver(diagram.links, budgetColors(diagram.budgetColors));
}
