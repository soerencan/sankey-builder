import { type BudgetColors, LINK_CATEGORIES, type LinkCategory } from "../../model/budget";
import { isSettingValue, SETTING_DOMAINS, type Settings } from "../../model/settings";
import type { Swatch } from "../../model/swatches";
import { currencyLabel, SETTING_LABELS } from "./options";
import { SwatchButton } from "./swatch-picker";

export type SetSetting = <K extends keyof Settings>(key: K, value: Settings[K]) => void;

export type SetBudgetColor = (category: LinkCategory, color: Swatch) => void;

const categories = Object.keys(LINK_CATEGORIES) as LinkCategory[];

function SettingSwitch({
	label,
	checked,
	onChange,
}: {
	label: string;
	checked: boolean;
	onChange(checked: boolean): void;
}) {
	return (
		<label class="setting-field setting-switch">
			{label}
			<input
				type="checkbox"
				tabIndex={0}
				role="switch"
				aria-checked={checked}
				checked={checked}
				onChange={(event) => onChange(event.currentTarget.checked)}
			/>
		</label>
	);
}

export function SettingsFields({
	settings,
	onChange,
	colors,
	onBudgetColorChange,
}: {
	settings: Readonly<Settings>;
	onChange: SetSetting;
	colors: BudgetColors;
	onBudgetColorChange: SetBudgetColor;
}) {
	const isBudgetMode = settings.mode === "budget";

	function renderSelect<K extends keyof Settings>(key: K, label: string) {
		return (
			<label class="setting-field">
				<span id={`setting-${key}-label`}>{label}</span>
				<select
					aria-labelledby={`setting-${key}-label`}
					value={settings[key]}
					onChange={(event) => {
						const value = event.currentTarget.value;
						if (isSettingValue(key, value)) onChange(key, value);
					}}
				>
					{SETTING_DOMAINS[key].map((value) => (
						<option key={value} value={value}>
							{SETTING_LABELS[key][value as Settings[K]]}
						</option>
					))}
					{key === "currency" && !SETTING_DOMAINS.currency.includes(settings.currency) && (
						<option value={settings.currency}>{currencyLabel(settings.currency)}</option>
					)}
				</select>
			</label>
		);
	}

	return (
		<>
			<section>{renderSelect("theme", "Theme")}</section>
			<section class="budget-settings">
				<SettingSwitch
					label={SETTING_LABELS.mode.budget}
					checked={isBudgetMode}
					onChange={(checked) => onChange("mode", checked ? "budget" : "flow")}
				/>
				{isBudgetMode && renderSelect("currency", "Currency")}
			</section>
			{isBudgetMode && (
				<section class="category-colors" aria-labelledby="category-colors-heading">
					<h4 id="category-colors-heading">Category colors</h4>
					{categories.map((category) => (
						<label class="setting-field" key={category} for={`color-${category}`}>
							{LINK_CATEGORIES[category]}
							<SwatchButton
								id={`color-${category}`}
								label={`Color for ${LINK_CATEGORIES[category]}`}
								value={colors[category]}
								onSelect={(color) => onBudgetColorChange(category, color)}
							/>
						</label>
					))}
				</section>
			)}
			<section class="diagram-settings">
				<h4>Diagrams</h4>
				<SettingSwitch
					label={isBudgetMode ? "Show amounts" : "Show values"}
					checked={settings.showAmounts === "on"}
					onChange={(checked) => onChange("showAmounts", checked ? "on" : "off")}
				/>
				{isBudgetMode
					? renderSelect("budgetLinkColor", "Cash flow colors")
					: renderSelect("linkColor", "Link colors")}
				{renderSelect("alignment", isBudgetMode ? "Item alignment" : "Node alignment")}
			</section>
		</>
	);
}
