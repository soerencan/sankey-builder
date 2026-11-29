import type { ComponentChildren } from "preact";
import { useRef } from "preact/hooks";
import type { Diagram } from "../../model/graph";
import type { Settings } from "../../model/settings";
import { aspectRatioOption } from "../../model/settings";
import type { AccessibleName } from "../../shared/accessible-name";
import { ChoiceDialog } from "../../shared/choice-dialog";
import { Icon } from "../../shared/icon";
import type { IoNoticeActions } from "../../shared/notice";
import { useDialog } from "../../shared/use-dialog";
import { download } from "../files/download";
import { createPngBlob, createSvgBlob } from "./export";
import { PreviewResizer } from "./preview-resizer";
import { SankeySvg } from "./sankey-svg";

const EXPORT_SVG_FILENAME = "sankey.svg";
const EXPORT_PNG_FILENAME = "sankey.png";

export interface DiagramPanelProps {
	children?: ComponentChildren;
	/** Last valid snapshot; settings may already reflect edits to an invalid graph. */
	diagram: Diagram | null;
	settings: Readonly<Settings>;
	actions: IoNoticeActions;
	signal: AbortSignal;
}

type ExportOptionsProps = {
	onExportSvg(): void;
	onExportPng(): void;
} & AccessibleName;

function ExportOptions({ onExportSvg, onExportPng, label, labelledBy }: ExportOptionsProps) {
	return (
		// biome-ignore lint/a11y/useSemanticElements: These are export actions, not form controls requiring a fieldset.
		<div class="export-options" role="group" aria-label={label} aria-labelledby={labelledBy}>
			<button type="button" class="choice-option" onClick={onExportSvg}>
				SVG
			</button>
			<button type="button" class="choice-option" onClick={onExportPng}>
				PNG
			</button>
		</div>
	);
}

export function DiagramPanel({ diagram, settings, actions, signal, children }: DiagramPanelProps) {
	const diagramRef = useRef<HTMLDivElement>(null);
	const previewRef = useRef<HTMLDivElement>(null);

	const isBudgetMode = settings.mode === "budget";
	const aspectRatio = aspectRatioOption(settings.aspectRatio);
	const diagramStyle = {
		"--diagram-aspect-ratio": `${aspectRatio.width} / ${aspectRatio.height}`,
		"--diagram-aspect-number": String(aspectRatio.width / aspectRatio.height),
	};

	const diagramExportDialog = useDialog();

	function withVisibleDiagram(fn: (svg: SVGSVGElement) => void): void {
		actions.clearIoNotice();
		const diagramElement = diagramRef.current;
		if (diagramElement) {
			const svg = diagramElement.querySelector("svg");
			if (svg) fn(svg);
			else actions.reportIoError("Nothing to export — the diagram is empty.");
		}
		diagramExportDialog.close();
	}

	function exportSvg(): void {
		withVisibleDiagram((svg) => {
			download(svg.ownerDocument, createSvgBlob(svg), EXPORT_SVG_FILENAME);
		});
	}

	function exportPng(): void {
		withVisibleDiagram((svg) => {
			createPngBlob(svg, signal)
				.then((blob) => {
					// Conversion rejects on abort; this guards a resolve that raced
					// destroy() in the same tick.
					if (signal.aborted) return;
					download(svg.ownerDocument, blob, EXPORT_PNG_FILENAME);
				})
				.catch((err) => {
					if (signal.aborted) return;
					console.error(err);
					actions.reportIoError("PNG export failed. Try the SVG export instead.");
				});
		});
	}

	return (
		<section class="diagram-panel" aria-labelledby="diagram-heading">
			<header class="diagram-toolbar">
				<h2 id="diagram-heading" class={isBudgetMode ? undefined : "visually-hidden"}>
					{isBudgetMode ? "Monthly Average" : "Diagram"}
				</h2>
				<button
					type="button"
					id="diagram-export-button"
					aria-label="Export diagram"
					title="Export diagram"
					class="icon-button"
					aria-haspopup="dialog"
					onClick={(event) => diagramExportDialog.open(event.currentTarget)}
				>
					<Icon id="icon-export" />
				</button>
			</header>

			<ChoiceDialog
				id="diagram-export-dialog"
				heading="Export diagram"
				handle={diagramExportDialog}
			>
				<ExportOptions
					label="Export diagram format"
					onExportSvg={exportSvg}
					onExportPng={exportPng}
				/>
			</ChoiceDialog>

			<div class="diagram-views" ref={previewRef}>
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
				{children}
			</div>
			{/* biome-ignore lint/a11y/useSemanticElements: These controls resize the viewport, not a form field. */}
			<div
				id="preview-resizer"
				class="preview-resizer"
				role="group"
				aria-label="Diagram preview size controls"
			>
				<PreviewResizer
					diagramRef={diagramRef}
					previewRef={previewRef}
					aspectRatio={aspectRatio.width / aspectRatio.height}
				/>
			</div>
		</section>
	);
}
