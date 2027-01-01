import {
	type ComponentChildren,
	createContext,
	Fragment,
	type TargetedKeyboardEvent,
} from "preact";
import { useContext, useLayoutEffect, useState } from "preact/hooks";
import { COLOR_FAMILIES, isSwatch, type Swatch } from "../../model/swatches";
import { Button } from "../../shared/button";
import { ChoiceDialog } from "../../shared/choice-dialog";
import { useDialog } from "../../shared/use-dialog";

interface ColorChoice {
	label: string;
	value: string;
	onSelect(color: Swatch): void;
}

const OpenPicker = createContext<(choice: ColorChoice, trigger: HTMLButtonElement) => void>(
	() => {},
);
const tones = ["Soft", "", "Vivid", "Deep"];
const grays = ["Silver", "Gray", "Slate", "Charcoal"];

export function SwatchButton(
	choice: ColorChoice | (Pick<ColorChoice, "label" | "value"> & { disabled: true }),
) {
	const openPicker = useContext(OpenPicker);
	const disabled = "disabled" in choice;
	return (
		<Button
			class="color-button"
			aria-label={choice.label}
			disabled={disabled}
			aria-haspopup={disabled ? undefined : "dialog"}
			onClick={disabled ? undefined : (event) => openPicker(choice, event.currentTarget)}
		>
			<span aria-hidden="true" class="color-swatch" style={{ backgroundColor: choice.value }} />
		</Button>
	);
}

const columns = 6;
const pickerFamilies = Object.entries(COLOR_FAMILIES);
const groups = [pickerFamilies.slice(0, columns), pickerFamilies.slice(columns)].map(
	(families) => ({
		families,
		options: tones.flatMap((tone, row) =>
			families.map(([family, colors]) => ({
				color: colors[row],
				name: family === "Gray" ? grays[row] : [tone, family].filter(Boolean).join(" "),
			})),
		),
	}),
);

function navigateSwatches(event: TargetedKeyboardEvent<HTMLButtonElement>) {
	const options = Array.from(
		event.currentTarget.closest(".swatch-grid")?.querySelectorAll<HTMLButtonElement>("button") ??
			[],
	);
	const current = options.indexOf(event.currentTarget);
	const last = options.length - 1;
	let next: number;
	switch (event.key) {
		case "ArrowRight":
			next = current + 1;
			break;
		case "ArrowLeft":
			next = current - 1;
			break;
		case "ArrowDown":
			next = current + columns;
			break;
		case "ArrowUp":
			next = current - columns;
			break;
		case "Home":
			next = 0;
			break;
		case "End":
			next = last;
			break;
		default:
			return;
	}
	event.preventDefault();
	options[next]?.focus();
}

function SwatchGrid({
	selectedColor,
	onSelect,
}: {
	selectedColor: string;
	onSelect(color: Swatch): void;
}) {
	const [focused, setFocused] = useState(
		isSwatch(selectedColor) ? selectedColor : groups[0].options[0].color,
	);
	return (
		<div class="swatch-grid">
			{groups.map(({ families, options }) => (
				<Fragment key={families[0][0]}>
					{families.map(([name]) => (
						<span key={name} class="swatch-family" aria-hidden="true">
							{name}
						</span>
					))}
					{options.map(({ color, name }) => (
						<Button
							class="swatch-option"
							key={color}
							aria-label={name}
							title={name}
							aria-pressed={color === selectedColor}
							tabIndex={color === focused ? 0 : -1}
							onFocus={() => setFocused(color)}
							onKeyDown={navigateSwatches}
							onClick={() => onSelect(color)}
						>
							<span aria-hidden="true" style={{ backgroundColor: color }} />
						</Button>
					))}
				</Fragment>
			))}
		</div>
	);
}

export function SwatchPickerProvider({ children }: { children: ComponentChildren }) {
	const dialog = useDialog();
	const [request, setRequest] = useState<{
		choice: ColorChoice;
		trigger: HTMLButtonElement;
	} | null>(null);
	const { open } = dialog;
	useLayoutEffect(() => {
		// Each opening focuses the selected swatch after its buttons have rendered.
		if (request) open(request.trigger);
	}, [request, open]);
	const choice = request?.choice;
	return (
		<OpenPicker.Provider value={(choice, trigger) => setRequest({ choice, trigger })}>
			{children}
			<ChoiceDialog id="swatch-picker" heading={choice?.label ?? "Choose color"} handle={dialog}>
				{choice && (
					<SwatchGrid
						key={choice.label + choice.value}
						selectedColor={choice.value}
						onSelect={(color) => {
							choice.onSelect(color);
							dialog.close();
						}}
					/>
				)}
			</ChoiceDialog>
		</OpenPicker.Provider>
	);
}
