import { useMemo } from "preact/hooks";
import { type BudgetColors, budgetColors } from "../../model/budget";
import type { Diagram } from "../../model/graph";
import type { LinkColorMode, Settings } from "../../model/settings";
import { getBudgetAmountFormatter } from "../budget/amount-format";
import type { NodeColorResolver } from "./colors";
import { createDiagramNodeColorResolver } from "./colors";
import type { LayoutLink } from "./layout";
import { LABEL_GAP, LABEL_SIZE, layoutDiagram } from "./layout";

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

const LABEL_FONT = "system-ui, sans-serif";

function labelMeasurer(formatter: Intl.NumberFormat | null) {
	// WebKit uses proportionally wider system glyphs at small sizes. Measure
	// at a compact size and scale back to SVG units, independently of zoom.
	const sampleSize = 6;
	const scale = LABEL_SIZE / sampleSize;
	const context = document.createElement("canvas").getContext("2d");
	return (name: string, value: number) => {
		const amount = formatter ? ` ${formatter.format(value)}` : "";
		if (!context) return (name.length + amount.length) * LABEL_SIZE;
		context.font = `${formatter ? 600 : 400} ${sampleSize}px ${LABEL_FONT}`;
		const width = context.measureText(name).width;
		if (!formatter) return width * scale;
		context.font = `${sampleSize}px ${LABEL_FONT}`;
		return (width + context.measureText(amount).width) * scale;
	};
}

// Display settings still apply to the last valid graph during an invalid edit.
export function useSankeyDiagram(
	diagram: Diagram | null,
	{ mode, showAmounts, currency }: Pick<Settings, "mode" | "showAmounts" | "currency">,
) {
	return useMemo(() => {
		if (!diagram) return null;
		const formatter =
			showAmounts === "off"
				? null
				: mode === "budget"
					? getBudgetAmountFormatter(currency)
					: flowAmountFormatter;
		const layout = layoutDiagram(diagram, mode, labelMeasurer(formatter));
		if (!layout) return null;
		const nodeColor = createDiagramNodeColorResolver(diagram, mode);
		const linkColor =
			mode === "budget" ? diagram.settings.budgetLinkColor : diagram.settings.linkColor;
		const stroke = linkStroke(linkColor, nodeColor, budgetColors(diagram.budgetColors));
		return { layout, nodeColor, linkColor, stroke, formatter };
	}, [diagram, mode, showAmounts, currency]);
}

export function SankeySvg({
	layout,
	nodeColor,
	linkColor,
	stroke,
	formatter,
}: NonNullable<ReturnType<typeof useSankeyDiagram>>) {
	const { width, height, nodes, links } = layout;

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
			{/* Keep Chromium from rounding label metrics to whole pixels in small previews. */}
			<g
				font-family={LABEL_FONT}
				font-size={LABEL_SIZE}
				text-rendering="geometricPrecision"
				paint-order="stroke"
				stroke="var(--surface)"
				stroke-width="2.5"
				stroke-opacity="0.6"
				stroke-linejoin="round"
			>
				{nodes.map((node) => (
					<text
						key={node.id}
						x={node.labelOnRight ? node.x1 + LABEL_GAP : node.x0 - LABEL_GAP}
						y={(node.y0 + node.y1) / 2}
						dy="0.35em"
						text-anchor={node.labelOnRight ? "start" : "end"}
						fill="currentColor"
					>
						{formatter ? (
							<>
								<tspan font-weight="600">{node.name}</tspan>
								{` ${formatter.format(node.value)}`}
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
