import type { ComponentChildren, RefObject } from "preact";
import { useRef } from "preact/hooks";
import type { Diagram } from "../../model/graph";
import type { Settings } from "../../model/settings";
import { menuFocusHandlers } from "../../shared/menu-focus";
import { PreviewResizer } from "./preview-resizer";
import { SankeySvg, useSankeyDiagram } from "./sankey-svg";

export interface DiagramPanelProps {
	children?: ComponentChildren;
	/** Last valid snapshot; settings may already reflect edits to an invalid graph. */
	diagram: Diagram | null;
	settings: Readonly<Settings>;
	diagramRef: RefObject<HTMLDivElement | null>;
}

export function DiagramPanel({ diagram, settings, diagramRef, children }: DiagramPanelProps) {
	const previewRef = useRef<HTMLDivElement>(null);

	const isBudgetMode = settings.mode === "budget";
	const drawing = useSankeyDiagram(diagram, settings);
	const { width, height } = drawing?.layout ?? { width: 16, height: 9 };
	const diagramStyle = {
		"--diagram-aspect-ratio": `${width} / ${height}`,
		"--diagram-aspect-number": String(width / height),
	};

	return (
		<section class="diagram-panel" aria-labelledby="diagram-heading">
			<header class={isBudgetMode ? "diagram-header" : "visually-hidden"}>
				<h2 id="diagram-heading">{isBudgetMode ? "Monthly Average" : "Diagram"}</h2>
			</header>

			<div class="diagram-views" ref={previewRef}>
				{children}
				<section
					class={isBudgetMode ? "cash-flow-view data-section" : "cash-flow-view"}
					aria-labelledby={isBudgetMode ? "cash-flow-heading" : undefined}
				>
					{isBudgetMode && <h3 id="cash-flow-heading">Cash Flow</h3>}
					<div id="diagram" ref={diagramRef} style={diagramStyle}>
						<div class="sankey-canvas">
							{drawing && <SankeySvg {...drawing} />}
							{diagram && !drawing && (
								<p class="diagram-hint">
									{isBudgetMode
										? "Add a cash flow with a positive amount to display the diagram."
										: "Add a link with a positive value to display the diagram."}
								</p>
							)}
						</div>
					</div>
				</section>
			</div>
			<div id="preview-resizer" class="preview-resizer" {...menuFocusHandlers}>
				<PreviewResizer
					diagramRef={diagramRef}
					previewRef={previewRef}
					aspectRatio={width / height}
					diagramHeight={drawing?.layout.height}
				/>
			</div>
		</section>
	);
}
