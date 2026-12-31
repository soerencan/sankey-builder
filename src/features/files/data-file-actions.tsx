import type { TargetedMouseEvent } from "preact";
import { useRef } from "preact/hooks";
import type { Diagram, State } from "../../model/graph";
import { Icon } from "../../shared/icon";
import type { IoNoticeActions } from "../../shared/notice";
import { parseImport, serializeDiagramExport } from "./diagram-file";
import { download } from "./download";

export interface DataFileActions extends IoNoticeActions {
	importDiagram(imported: Diagram, repairs: string[]): void;
}

export function ImportJsonButton({
	actions,
	signal,
	onDismiss,
}: {
	actions: DataFileActions;
	signal: AbortSignal;
	onDismiss(): void;
}) {
	const fileInputRef = useRef<HTMLInputElement>(null);

	async function handleFileChange(): Promise<void> {
		const input = fileInputRef.current;
		if (!input) return;
		const file = input.files?.[0];
		// Reset before the read so re-picking the same file still fires 'change'.
		input.value = "";
		if (!file) return;
		actions.clearIoNotice();

		let text: string;
		try {
			text = await file.text();
		} catch {
			if (signal.aborted) return;
			actions.reportIoError("Could not read the selected file. Please try again.");
			return;
		}
		// File.text() isn't cancellable, so a read that completes after
		// destroy() must do nothing user-visible.
		if (signal.aborted) return;

		const result = parseImport(text);
		if (result.ok) actions.importDiagram(result.diagram, result.repairs);
		else actions.reportIoError(result.error);
	}

	return (
		<>
			<button
				type="button"
				aria-label="Import JSON"
				title="Import JSON"
				onClick={() => {
					onDismiss();
					fileInputRef.current?.click();
				}}
			>
				<Icon id="icon-import" />
				JSON
			</button>
			<input
				type="file"
				id="import-file"
				aria-label="Import data (JSON)"
				accept=".json,application/json"
				hidden
				ref={fileInputRef}
				onChange={handleFileChange}
			/>
		</>
	);
}

export function ExportJsonButton({
	state,
	actions,
	onDismiss,
}: {
	state: State;
	actions: IoNoticeActions;
	onDismiss(): void;
}) {
	function handleExport(event: TargetedMouseEvent<HTMLButtonElement>): void {
		onDismiss();
		actions.clearIoNotice();
		const blob = new Blob([serializeDiagramExport(state)], { type: "application/json" });
		download(event.currentTarget.ownerDocument, blob, "sankey.json");
	}

	return (
		<button
			id="export-button"
			type="button"
			aria-label="Export JSON"
			title="Export JSON"
			onClick={handleExport}
		>
			<Icon id="icon-export" />
			JSON
		</button>
	);
}
