import type { Diagram, Node } from "../../model/graph";
import type { Palette } from "../../model/settings";
import { createBudgetItemColorResolver } from "../budget/colors";
import { paletteColors } from "../settings/palettes";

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
	const colors = paletteColors(palette);
	const index = new Map<string, number>();
	for (const node of nodes) {
		if (!index.has(node.id)) index.set(node.id, node.colorIndex);
	}
	return (node) => colors[(index.get(node.id) ?? 0) % colors.length];
}

export function createDiagramNodeColorResolver(
	diagram: Diagram,
	mode = diagram.settings.mode,
): NodeColorResolver {
	if (mode === "flow") return createNodeColorResolver(diagram.nodes, diagram.settings.palette);
	return createBudgetItemColorResolver(diagram.links);
}
