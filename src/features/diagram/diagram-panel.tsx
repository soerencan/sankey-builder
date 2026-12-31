import type { ComponentChildren, RefObject } from "preact";
import { useRef } from "preact/hooks";
import type { Diagram } from "../../model/graph";
import type { Settings } from "../../model/settings";
import { aspectRatioOption } from "../../model/settings";
import { menuFocusHandlers } from "../../shared/menu-focus";
import { PreviewResizer } from "./preview-resizer";
import { SankeySvg } from "./sankey-svg";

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
	const aspectRatio = aspectRatioOption(settings.aspectRatio);
	const diagramStyle = {
		"--diagram-aspect-ratio": `${aspectRatio.width} / ${aspectRatio.height}`,
		"--diagram-aspect-number": String(aspectRatio.width / aspectRatio.height),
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
							<SankeySvg diagram={diagram} settings={settings} />
						</div>
					</div>
				</section>
			</div>
			<div id="preview-resizer" class="preview-resizer" {...menuFocusHandlers}>
				<PreviewResizer
					diagramRef={diagramRef}
					previewRef={previewRef}
					aspectRatio={aspectRatio.width / aspectRatio.height}
				/>
			</div>
		</section>
	);
}
