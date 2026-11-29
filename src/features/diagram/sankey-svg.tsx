import { useMemo } from "preact/hooks";
import { type BudgetColors, budgetColors } from "../../model/budget";
import type { Diagram } from "../../model/graph";
import type { LinkColorMode, Settings } from "../../model/settings";
import { getBudgetAmountFormatter } from "../budget/amount-format";
import type { NodeColorResolver } from "./colors";
import { createDiagramNodeColorResolver } from "./colors";
import type { LayoutLink } from "./layout";
import { layoutDiagram } from "./layout";

const flowAmountFormatter = new Intl.NumberFormat(undefined, { maximumFractionDigits: 4 });

function linkStroke(
	mode: LinkColorMode | Settings["budgetLinkColor"],
	nodeColor: NodeColorResolver,
	colors: BudgetColors,
): (d: LayoutLink) => string {
	if (mode === "solid") return (link) => colors[link.category ?? "unallocated"];
	if (mode === "source") return (d) => nodeColor(d.source);
	if (mode === "target") return (d) => nodeColor(d.target);
	if (mode === "neutral") return () => "#aaa";
	return (d) => `url(#link-grad-${d.index})`;
}

export interface SankeySvgProps {
	diagram: Diagram | null;
	/** Display settings also apply while an invalid edit keeps the last valid graph on screen. */
	settings: Readonly<Pick<Settings, "mode" | "showAmounts" | "currency">>;
}

/**
 * Renders the pure layout `layoutDiagram` computes as an SVG vnode tree.
 * Memoizes on the diagram reference and display mode so re-renders that don't change
 * the diagram (notices, theme, edits to an invalid graph) skip d3-sankey.
 * The memo is only an optimization: the controller keeps the last valid
 * diagram on screen by leaving the reference unchanged, not by relying on it.
 */
export function SankeySvg({ diagram, settings }: SankeySvgProps) {
	const displayMode = settings.mode;
	const positioned = useMemo(() => {
		if (!diagram) return null;
		const layout = layoutDiagram(diagram, displayMode);
		if (!layout) return null;
		return { layout, nodeColor: createDiagramNodeColorResolver(diagram, displayMode) };
	}, [diagram, displayMode]);

	if (!diagram || !positioned) return null;
	const { layout, nodeColor } = positioned;
	const { width, height, nodes, links } = layout;
	const amountFormatter =
		displayMode === "budget" ? getBudgetAmountFormatter(settings.currency) : flowAmountFormatter;
	const linkColor =
		displayMode === "budget" ? diagram.settings.budgetLinkColor : diagram.settings.linkColor;
	const stroke = linkStroke(linkColor, nodeColor, budgetColors(diagram.budgetColors));

	return (
		// role="img" and aria-label name the svg without a <title>, which export.ts's clone would otherwise leak into exported files.
		<svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Sankey diagram">
			{/* One <g> per link so the gradient mode can nest a per-link
			    <linearGradient> next to its <path>. Gradient ids use d3-sankey's
			    `link.index`, unique within a render. */}
			<g fill="none" stroke-opacity={0.5}>
				{links.map((link) => (
					<g key={link.index}>
						{linkColor === "gradient" && (
							<linearGradient
								id={`link-grad-${link.index}`}
								gradientUnits="userSpaceOnUse"
								x1={link.source.x1}
								x2={link.target.x0}
							>
								<stop offset="0%" stop-color={nodeColor(link.source)} />
								<stop offset="100%" stop-color={nodeColor(link.target)} />
							</linearGradient>
						)}
						<path d={link.d} stroke={stroke(link)} stroke-width={Math.max(1, link.width)} />
					</g>
				))}
			</g>
			<g>
				{nodes.map((node) => (
					<rect
						key={node.id}
						x={node.x0}
						y={node.y0}
						width={node.x1 - node.x0}
						height={Math.max(1, node.y1 - node.y0)}
						fill={nodeColor(node)}
					/>
				))}
			</g>
			<g font-family="system-ui, sans-serif" font-size={10}>
				{nodes.map((node) => (
					<text
						key={node.id}
						x={node.x0 < width / 2 ? node.x1 + 6 : node.x0 - 6}
						y={(node.y0 + node.y1) / 2}
						dy="0.35em"
						text-anchor={node.x0 < width / 2 ? "start" : "end"}
						fill="currentColor"
					>
						{settings.showAmounts === "on" ? (
							<>
								<tspan font-weight="600">{node.name}</tspan>
								{` ${amountFormatter.format(node.value)}`}
							</>
						) : (
							node.name
						)}
					</text>
				))}
			</g>
		</svg>
	);
}
