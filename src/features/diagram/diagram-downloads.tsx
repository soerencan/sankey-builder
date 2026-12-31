import type { RefObject } from "preact";
import { Button } from "../../shared/button";
import { Icon } from "../../shared/icon";
import type { IoNoticeActions } from "../../shared/notice";
import { download } from "../files/download";
import { createPngBlob, createSvgBlob } from "./export";

export function DiagramDownloads({
	diagramRef,
	actions,
	signal,
	onDismiss,
}: {
	diagramRef: RefObject<HTMLDivElement | null>;
	actions: IoNoticeActions;
	signal: AbortSignal;
	onDismiss(): void;
}) {
	function withVisibleDiagram(fn: (svg: SVGSVGElement) => void): void {
		actions.clearIoNotice();
		const diagramElement = diagramRef.current;
		if (diagramElement) {
			const svg = diagramElement.querySelector("svg");
			if (svg) fn(svg);
			else actions.reportIoError("Nothing to export — the diagram is empty.");
		}
		onDismiss();
	}

	function exportSvg(): void {
		withVisibleDiagram((svg) => {
			download(svg.ownerDocument, createSvgBlob(svg), "sankey.svg");
		});
	}

	function exportPng(): void {
		withVisibleDiagram((svg) => {
			createPngBlob(svg, signal)
				.then((blob) => {
					// Conversion rejects on abort; this guards a resolve that raced
					// destroy() in the same tick.
					if (signal.aborted) return;
					download(svg.ownerDocument, blob, "sankey.png");
				})
				.catch((err) => {
					if (signal.aborted) return;
					console.error(err);
					actions.reportIoError("PNG export failed. Try the SVG export instead.");
				});
		});
	}

	return (
		<>
			<Button onClick={exportPng}>
				<Icon id="icon-export" />
				PNG
			</Button>
			<Button onClick={exportSvg}>
				<Icon id="icon-export" />
				SVG
			</Button>
		</>
	);
}
