import type { Ref, TargetedEvent, TargetedInputEvent } from "preact";
import { useState } from "preact/hooks";
import type { Link } from "../../model/graph";
import type { Settings } from "../../model/settings";
import { MAX_LINK_VALUE } from "../../model/validation";
import { Icon } from "../../shared/icon";
import { getBudgetAmountFormatter } from "../budget/amount-format";
import { CategorySelect } from "../budget/category-select";
import { FrequencySelect } from "../budget/frequency-select";
import type { LinkEditorActions } from "./link-editor";
import {
	DEFAULT_MAX_FRACTION_DIGITS,
	exceedsFractionDigits,
	type LinkValueInvalidReason,
	parseLinkValue,
	truncateFractionDigits,
} from "./link-value";
import type { NodeView } from "./node-editor";

const editDecimalSeparator =
	new Intl.NumberFormat().formatToParts(1.1).find((part) => part.type === "decimal")?.value === ","
		? ","
		: ".";

function linkValueErrorId(id: string): string {
	return `link-value-error-${id}`;
}

function linkValueErrorMessage(reason: LinkValueInvalidReason, maxFractionDigits: number): string {
	switch (reason) {
		case "precision":
			if (maxFractionDigits === 0) return "Enter a whole number.";
			return `Enter a number with up to ${maxFractionDigits} decimal places.`;
		case "above-maximum":
			return `Enter a number no greater than ${MAX_LINK_VALUE}.`;
		case "format":
		case "non-positive":
			return "Enter a plain number greater than 0.";
	}
}

/**
 * The enclosing <select>'s `value` prop drives the live selection;
 * `selected`/`disabled` are also mirrored as attributes because
 * Sortable's cloneNode drag ghost copies attributes, not properties.
 */
function renderLinkOptions(
	nodes: readonly NodeView[],
	selectedId: string | null,
	excludedId: string | null,
	placeholder: string,
) {
	return (
		<>
			<option
				value=""
				disabled
				ref={(el) => {
					el?.toggleAttribute("selected", selectedId === null);
				}}
			>
				{placeholder}
			</option>
			{nodes.map((node) => (
				<option
					key={node.id}
					class="node-option"
					value={node.id}
					ref={(el) => {
						el?.toggleAttribute("disabled", node.id === excludedId);
						el?.toggleAttribute("selected", node.id === selectedId);
					}}
				>
					{node.name}
				</option>
			))}
		</>
	);
}

interface LinkValueDraft {
	readonly text: string;
	readonly currency: Settings["currency"];
	readonly message: string;
}

export interface LinkRowProps {
	categoryColor?: string;
	currency: Settings["currency"];
	isBudgetMode: boolean;
	sourceRef?: Ref<HTMLSelectElement>;
	link: Readonly<Link>;
	/** Display numbering only; actions take the link's id. */
	index: number;
	nodes: readonly NodeView[];
	actions: LinkEditorActions;
}

/**
 * The value field displays a row-local draft, not `link.value`, so a
 * re-render triggered by an unrelated action never clobbers text the user is
 * still typing.
 */
export function LinkRow({
	categoryColor,
	currency,
	isBudgetMode,
	link,
	index,
	nodes,
	actions,
	sourceRef,
}: LinkRowProps) {
	const [draft, setDraft] = useState<LinkValueDraft | null>(null);
	const activeDraft = draft?.currency === currency ? draft : null;
	const hasCurrency = currency !== "none";
	const currencyFormatter = hasCurrency ? getBudgetAmountFormatter(currency) : null;
	const maxFractionDigits =
		currencyFormatter?.resolvedOptions().maximumFractionDigits ?? DEFAULT_MAX_FRACTION_DIGITS;
	const valueText =
		activeDraft?.text ?? currencyFormatter?.format(link.value) ?? String(link.value);

	function commitDraft(text: string): void {
		const parsed = parseLinkValue(text, maxFractionDigits);
		const message =
			parsed.kind === "invalid" ? linkValueErrorMessage(parsed.reason, maxFractionDigits) : "";
		setDraft({ text, currency, message });
		if (parsed.kind === "valid") actions.updateLink(link.id, { value: parsed.value });
	}

	function handleInput(event: TargetedEvent<HTMLInputElement>): void {
		commitDraft(event.currentTarget.value);
	}

	// The precision cap is enforced maxlength-style, at the keystroke, instead
	// of through the aria-invalid path every other invalid input takes.
	function handleBeforeInput(event: TargetedInputEvent<HTMLInputElement>): void {
		const target = event.currentTarget;
		const inserted = event.data ?? event.dataTransfer?.getData("text/plain");
		if (!inserted) return;

		const start = target.selectionStart ?? target.value.length;
		const end = target.selectionEnd ?? target.value.length;
		const prospective = target.value.slice(0, start) + inserted + target.value.slice(end);
		if (!exceedsFractionDigits(prospective, maxFractionDigits)) return;

		if (event.inputType === "insertText") {
			event.preventDefault();
		} else if (event.inputType === "insertFromPaste" || event.inputType === "insertFromDrop") {
			event.preventDefault();
			const trimmed = truncateFractionDigits(prospective, maxFractionDigits);
			// Written to the DOM directly: going through draft state would leave
			// the field showing the untruncated text until Preact's next render.
			target.value = trimmed;
			const caret = Math.min(start + inserted.length, trimmed.length);
			target.setSelectionRange(caret, caret);
			commitDraft(trimmed);
		}
	}

	function restoreInvalidDraft(event: TargetedEvent<HTMLInputElement>): void {
		const parsed = parseLinkValue(event.currentTarget.value, maxFractionDigits);
		if (parsed.kind === "valid") return;
		setDraft(null);
	}

	return (
		<div class={isBudgetMode ? "link-row budget-link-row" : "link-row"}>
			<button
				type="button"
				class="drag-handle"
				aria-label={`Reorder link ${index + 1}`}
				aria-describedby="link-reorder-help"
			>
				<Icon id="icon-grip-vertical" />
			</button>
			<select
				ref={sourceRef}
				class="link-source"
				data-placeholder={link.source === null ? "true" : undefined}
				aria-label={`Source for link ${index + 1}`}
				value={link.source ?? ""}
				onChange={(event) =>
					actions.updateLink(link.id, { source: event.currentTarget.value || null })
				}
			>
				{renderLinkOptions(nodes, link.source, link.target, "Select source")}
			</select>
			<select
				class="link-target"
				data-placeholder={link.target === null ? "true" : undefined}
				aria-label={`Target for link ${index + 1}`}
				value={link.target ?? ""}
				onChange={(event) =>
					actions.updateLink(link.id, { target: event.currentTarget.value || null })
				}
			>
				{renderLinkOptions(nodes, link.target, link.source, "Select target")}
			</select>
			<input
				type="text"
				inputmode="decimal"
				class="link-value"
				aria-label={`Value for link ${index + 1}`}
				aria-describedby={linkValueErrorId(link.id)}
				aria-invalid={activeDraft?.message ? "true" : undefined}
				value={valueText}
				// Mirrored as an attribute so Sortable's cloneNode drag ghost is
				// not a blank field.
				ref={(el) => el?.setAttribute("value", valueText)}
				data-currency={hasCurrency || undefined}
				onFocus={(event) => {
					if (!hasCurrency) return;
					// Edit the stored amount, including any precision from before currency was enabled.
					const text = String(link.value).replace(".", editDecimalSeparator);
					event.currentTarget.value = text;
					event.currentTarget.select();
					setDraft({ text, currency, message: "" });
				}}
				onBlur={() => {
					if (hasCurrency) setDraft(null);
				}}
				onInput={handleInput}
				onBeforeInput={handleBeforeInput}
				// Enter can fire change while focused. Restore currency formatting only on blur.
				onChange={hasCurrency ? undefined : restoreInvalidDraft}
			/>
			{isBudgetMode && (
				<>
					<FrequencySelect
						linkNumber={index + 1}
						frequency={link.frequency}
						onChange={(frequency) => actions.updateLink(link.id, { frequency })}
					/>
					<CategorySelect
						color={categoryColor}
						linkNumber={index + 1}
						category={link.category}
						onChange={(category) => actions.updateLink(link.id, { category })}
					/>
				</>
			)}
			<button
				type="button"
				class="icon-button link-delete"
				aria-label={`Delete link ${index + 1}`}
				title={`Delete link ${index + 1}`}
				onClick={() => actions.deleteLink(link.id)}
			>
				<Icon id="icon-delete" />
			</button>
			{/*
				Last in DOM order so grid auto-placement gives it a fresh implicit
				row; placed earlier it would push Delete onto its own row whenever an
				error shows. Always present so aria-describedby has a stable target.
			*/}
			<span class="field-error" id={linkValueErrorId(link.id)}>
				{activeDraft?.message}
			</span>
		</div>
	);
}
