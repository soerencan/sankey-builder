import type { SankeyLink, SankeyNode } from "d3-sankey";
import {
	sankey,
	sankeyCenter,
	sankeyJustify,
	sankeyLeft,
	sankeyLinkHorizontal,
	sankeyRight,
} from "d3-sankey";
import { type LinkCategory, monthlyAverage } from "../../model/budget";
import { type CompleteLink, type Diagram, isActiveLink, type Node } from "../../model/graph";
import type { Alignment } from "../../model/settings";

export const LABEL_SIZE = 18;
export const LABEL_GAP = 8;
const NODE_WIDTH = 16;
const NODE_GAP = LABEL_SIZE + 6;
const INSET = 16;
const FLOW_HEIGHT = 400;

type LinkExtra = Pick<CompleteLink, "category">;

type SankeyGraphNode = SankeyNode<Node, LinkExtra>;
type SankeyGraphLink = SankeyLink<Node, LinkExtra>;

// @types/d3-sankey marks every layout-computed field optional. Post-layout
// they are always present, and `??` fallbacks would paper over a real
// layout bug.
type PositionedNode = SankeyGraphNode & {
	value: number;
	x0: number;
	x1: number;
	y0: number;
	y1: number;
};
type PositionedLink = Omit<SankeyGraphLink, "source" | "target"> & {
	source: PositionedNode;
	target: PositionedNode;
	width: number;
	index: number;
};

const ALIGN_FNS: Record<Alignment, typeof sankeyJustify> = {
	left: sankeyLeft,
	right: sankeyRight,
	center: sankeyCenter,
	justify: sankeyJustify,
};

export interface LayoutNode {
	value: number;
	id: string;
	name: string;
	labelOnRight: boolean;
	x0: number;
	x1: number;
	y0: number;
	y1: number;
}

export interface LayoutLink {
	category?: LinkCategory;
	index: number;
	source: LayoutNode;
	target: LayoutNode;
	width: number;
	d: string;
}

export interface SankeyLayout {
	width: number;
	height: number;
	nodes: LayoutNode[];
	links: LayoutLink[];
}

type MeasureLabel = (name: string, value: number) => number;

// D3 assigns columns on a unit interval. Keep the label direction tied to
// the column index even when a long name widens just one of the gaps.
function sizeColumns(nodes: PositionedNode[], measureLabel: MeasureLabel) {
	const columns = new Map<number, { count: number; labelWidth: number; x: number }>();
	let rows = 0;
	for (const node of nodes) {
		const column = columns.get(node.x0) ?? { count: 0, labelWidth: 0, x: 0 };
		column.labelWidth = Math.max(column.labelWidth, measureLabel(node.name, node.value));
		column.count++;
		rows = Math.max(rows, column.count);
		columns.set(node.x0, column);
	}

	// Give short chains room for curves without making every additional column equally wide.
	const minGap = Math.max(260, Math.ceil(1200 / columns.size));
	let x = LABEL_GAP;
	let previousLabelWidth = 0;
	for (const [position, column] of [...columns].sort(([a], [b]) => a - b)) {
		const labelOnRight = position <= 0.5;
		if (position > 0) {
			// Opposing labels share the space between the two middle columns.
			const labels = previousLabelWidth + (labelOnRight ? 0 : column.labelWidth);
			x += NODE_WIDTH + Math.max(minGap, Math.ceil(labels) + 4 * LABEL_GAP);
		}
		column.x = x;
		previousLabelWidth = labelOnRight ? column.labelWidth : 0;
	}

	return {
		columns,
		width: x + NODE_WIDTH + LABEL_GAP,
		height: FLOW_HEIGHT + (rows - 1) * NODE_GAP + 2 * INSET,
	};
}

/**
 * Positions nodes and links for the given diagram, returning plain data the
 * caller can draw without recomputing anything. `null` when there is nothing
 * to draw: d3-sankey throws a RangeError (`new Array(-1)`) on an empty node
 * list, and produces NaN geometry without a positive flow.
 */
export function layoutDiagram(
	diagram: Readonly<Diagram>,
	mode = diagram.settings.mode,
	measureLabel: MeasureLabel = (name) => name.length * LABEL_SIZE,
): SankeyLayout | null {
	if (diagram.nodes.length === 0) return null;
	const activeLinks = diagram.links.filter(isActiveLink);
	if (activeLinks.length === 0) return null;

	// d3-sankey mutates its input (rewrites link endpoints to node objects,
	// adds layout fields), hence the copies. `Node` and `Link` are flat, so a
	// spread is a full copy.
	const working = {
		nodes: diagram.nodes.map((n) => ({ ...n })),
		links: activeLinks.map((link) => ({
			...link,
			value: mode === "budget" ? monthlyAverage(link.value, link.frequency) : link.value,
		})),
	};
	const layout = sankey<Node, LinkExtra>()
		.nodeId((d) => d.id)
		.nodeAlign(ALIGN_FNS[diagram.settings.alignment])
		// Preserve editor order within each column while D3 computes positions.
		.nodeSort(null)
		// Preserve link editor order at both incoming and outgoing endpoints.
		.linkSort(null)
		.nodeWidth(0)
		.nodePadding(0);

	// Get actual column assignments and totals before reserving space for
	// labels. Only the final pass needs D3's vertical relaxation.
	const iterations = layout.iterations();
	const initial = layout.iterations(0)(working);
	const { columns, width, height } = sizeColumns(initial.nodes as PositionedNode[], measureLabel);
	const graph = layout
		.iterations(iterations)
		.nodePadding(NODE_GAP)
		.extent([
			[0, INSET],
			[1, height - INSET],
		])(working) as unknown as { nodes: PositionedNode[]; links: PositionedLink[] };

	// Links reference the same LayoutNode objects the nodes array exposes,
	// not fresh copies per endpoint, so consumers can compare a link's
	// endpoints to a node by identity.
	const byPositioned = new Map<PositionedNode, LayoutNode>();
	for (const node of graph.nodes) {
		const { id, name, value, y0, y1 } = node;
		const column = columns.get(node.x0);
		if (!column) throw new Error("Missing Sankey column");
		const labelOnRight = node.x0 <= 0.5;
		node.x0 = column.x;
		node.x1 = node.x0 + NODE_WIDTH;
		byPositioned.set(node, { id, name, value, y0, y1, x0: node.x0, x1: node.x1, labelOnRight });
	}
	const nodes = [...byPositioned.values()];

	function lookup(node: PositionedNode): LayoutNode {
		const found = byPositioned.get(node);
		if (!found) throw new Error("layoutDiagram: link endpoint missing from positioned nodes");
		return found;
	}

	const pathGenerator = sankeyLinkHorizontal<Node, LinkExtra>();
	return {
		width,
		height,
		nodes,
		links: graph.links.map((link) => ({
			index: link.index,
			category: link.category,
			source: lookup(link.source),
			target: lookup(link.target),
			width: link.width,
			// d3-shape declares `string | null`, but the horizontal curve
			// never yields an empty path, so the fallback only satisfies
			// the type; it is unreachable.
			d: pathGenerator(link) ?? "",
		})),
	};
}
