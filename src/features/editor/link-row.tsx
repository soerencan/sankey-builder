import type { Ref, TargetedEvent, TargetedInputEvent } from "preact";
import { useRef, useState } from "preact/hooks";
import type { Link } from "../../model/graph";
import type { Settings } from "../../model/settings";
import { MAX_LINK_VALUE } from "../../model/validation";
import { Button } from "../../shared/button";
import { Icon } from "../../shared/icon";
import { getBudgetAmountFormatter } from "../budget/amount-format";
import { CategorySelect } from "../budget/category-select";
import { FrequencySelect } from "../budget/frequency-select";
import { EditorField } from "./editor-fields";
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

function stripUnsupportedCharacters(text: string): string {
	return text.replace(/[^0-9.,]/g, "");
}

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
			return "Enter a number of 0 or more.";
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
	readonly currency: Settings["currency"] | null;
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
	currency: budgetCurrency,
	isBudgetMode,
	link,
	index,
	nodes,
	actions,
	sourceRef,
}: LinkRowProps) {
	const [draft, setDraft] = useState<LinkValueDraft | null>(null);
	const selectOnClick = useRef(false);
	const valueLabel = isBudgetMode ? "Amount" : "Value";
	const currency = isBudgetMode ? budgetCurrency : null;
	const activeDraft = draft?.currency === currency ? draft : null;
	const currencyFormatter = currency ? getBudgetAmountFormatter(currency) : null;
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
		const field = event.currentTarget;
		const text = stripUnsupportedCharacters(field.value);
		// Some keyboards and autofill paths don't expose the inserted text in beforeinput.
		if (text !== field.value) {
			const caret = stripUnsupportedCharacters(
				field.value.slice(0, field.selectionStart ?? field.value.length),
			).length;
			field.value = text || valueText;
			field.setSelectionRange(caret, caret);
			if (!text || text === valueText) return;
		}
		commitDraft(text);
	}

	function handleBeforeInput(event: TargetedInputEvent<HTMLInputElement>): void {
		const target = event.currentTarget;
		const inserted = event.data ?? event.dataTransfer?.getData("text/plain");
		if (!inserted || !event.cancelable) return;

		const digitsAndSeparators = stripUnsupportedCharacters(inserted);
		if (!digitsAndSeparators) {
			event.preventDefault();
			return;
		}
		const start = target.selectionStart ?? target.value.length;
		const end = target.selectionEnd ?? target.value.length;
		const prospective =
			target.value.slice(0, start) + digitsAndSeparators + target.value.slice(end);
		const overPrecision = exceedsFractionDigits(prospective, maxFractionDigits);
		if (overPrecision && event.inputType === "insertText") {
			event.preventDefault();
			return;
		}
		const clipPaste =
			overPrecision &&
			(event.inputType === "insertFromPaste" || event.inputType === "insertFromDrop");
		if (digitsAndSeparators === inserted && !clipPaste) return;

		event.preventDefault();
		target.value = clipPaste ? truncateFractionDigits(prospective, maxFractionDigits) : prospective;
		const caret = Math.min(start + digitsAndSeparators.length, target.value.length);
		target.setSelectionRange(caret, caret);
		commitDraft(target.value);
	}

	function restoreInvalidDraft(event: TargetedEvent<HTMLInputElement>): void {
		const parsed = parseLinkValue(event.currentTarget.value, maxFractionDigits);
		if (parsed.kind === "valid") return;
		setDraft(null);
	}

	return (
		<div class={isBudgetMode ? "link-row budget-link-row" : "link-row"}>
			<Button
				class="drag-handle"
				aria-label={`Reorder link ${index + 1}`}
				aria-describedby="link-reorder-help"
				aria-haspopup="dialog"
			>
				<Icon id="icon-grip-vertical" />
			</Button>
			<EditorField label="Source">
				<select
					ref={sourceRef}
					class="link-source"
					data-placeholder={link.source === null ? "true" : undefined}
					aria-label={`Source, link ${index + 1}`}
					value={link.source ?? ""}
					onChange={(event) =>
						actions.updateLink(link.id, { source: event.currentTarget.value || null })
					}
				>
					{renderLinkOptions(nodes, link.source, link.target, "Select source")}
				</select>
			</EditorField>
			<EditorField label="Target">
				<select
					class="link-target"
					data-placeholder={link.target === null ? "true" : undefined}
					aria-label={`Target, link ${index + 1}`}
					value={link.target ?? ""}
					onChange={(event) =>
						actions.updateLink(link.id, { target: event.currentTarget.value || null })
					}
				>
					{renderLinkOptions(nodes, link.target, link.source, "Select target")}
				</select>
			</EditorField>
			<EditorField label={valueLabel}>
				<input
					type="text"
					inputmode="decimal"
					class="link-value"
					aria-label={`${valueLabel} for link ${index + 1}`}
					aria-describedby={linkValueErrorId(link.id)}
					aria-invalid={activeDraft?.message ? "true" : undefined}
					value={valueText}
					// Mirrored as an attribute so Sortable's cloneNode drag ghost is
					// not a blank field.
					ref={(el) => el?.setAttribute("value", valueText)}
					onPointerDown={(event) => {
						selectOnClick.current =
							isBudgetMode && event.button === 0 && !event.currentTarget.matches(":focus");
					}}
					onPointerCancel={() => {
						selectOnClick.current = false;
					}}
					onClick={(event) => {
						if (!selectOnClick.current) return;
						selectOnClick.current = false;
						const field = event.currentTarget;
						// WebKit places the caret after focus. Keep any selection made by dragging.
						if (field.selectionStart === field.selectionEnd) field.select();
					}}
					onFocus={(event) => {
						if (!isBudgetMode) return;
						// Edit the stored amount, including any precision from before currency was enabled.
						const text = String(link.value).replace(".", editDecimalSeparator);
						event.currentTarget.value = text;
						if (!selectOnClick.current) {
							event.currentTarget.select();
							// Selecting the draft can suppress WebKit's usual scroll on Tab.
							event.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" });
						}
						setDraft({ text, currency, message: "" });
					}}
					onBlur={() => {
						selectOnClick.current = false;
						if (isBudgetMode) setDraft(null);
					}}
					onInput={handleInput}
					onBeforeInput={handleBeforeInput}
					// Enter can fire change while focused. Restore currency formatting only on blur.
					onChange={isBudgetMode ? undefined : restoreInvalidDraft}
				/>
			</EditorField>
			{isBudgetMode && (
				<>
					<EditorField label="Frequency">
						<FrequencySelect
							linkNumber={index + 1}
							frequency={link.frequency}
							onChange={(frequency) => actions.updateLink(link.id, { frequency })}
						/>
					</EditorField>
					<EditorField label="Category">
						<CategorySelect
							color={categoryColor}
							linkNumber={index + 1}
							category={link.category}
							onChange={(category) => actions.updateLink(link.id, { category })}
						/>
					</EditorField>
				</>
			)}
			<Button
				class="icon-button link-delete"
				aria-label={`Delete link ${index + 1}`}
				title={`Delete link ${index + 1}`}
				onClick={() => actions.deleteLink(link.id)}
			>
				<Icon id="icon-delete" />
			</Button>
			<span hidden id={linkValueErrorId(link.id)}>
				{activeDraft?.message}
			</span>
		</div>
	);
}
