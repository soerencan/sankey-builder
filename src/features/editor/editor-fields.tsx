import type { ComponentChildren } from "preact";

export function EditorGrid({
	columns,
	children,
}: {
	columns: string[];
	children: ComponentChildren;
}) {
	return (
		<div class="editor-grid">
			<div class="editor-headings" aria-hidden="true">
				{columns.map((column) => (
					<span key={column}>{column}</span>
				))}
			</div>
			{children}
		</div>
	);
}

export function EditorField({ label, children }: { label: string; children: ComponentChildren }) {
	return (
		// biome-ignore lint/a11y/noLabelWithoutControl: Each field wraps its native control, including selects rendered by components.
		<label class="editor-field">
			<span>{label}</span>
			{children}
		</label>
	);
}
