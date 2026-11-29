import {
	type DiagramSettingKey,
	isSettingValue,
	SETTING_DOMAINS,
	type Settings,
} from "../../model/settings";
import { ChoiceDialog } from "../../shared/choice-dialog";
import { Icon } from "../../shared/icon";
import { useDialog } from "../../shared/use-dialog";
import { currencyLabel, SETTING_LABELS } from "./options";

export type SetDiagramSetting = <K extends DiagramSettingKey>(key: K, value: Settings[K]) => void;

export function SettingsControl({
	settings,
	onChange,
}: {
	settings: Readonly<Settings>;
	onChange: SetDiagramSetting;
}) {
	const dialog = useDialog();
	const isBudgetMode = settings.mode === "budget";

	function renderSetting<K extends DiagramSettingKey>(key: K, label: string) {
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
			<button
				id="settings-button"
				class="icon-button"
				type="button"
				aria-label="Settings"
				title="Settings"
				aria-haspopup="dialog"
				onClick={(event) => dialog.open(event.currentTarget)}
			>
				<Icon id="icon-settings" />
			</button>
			<ChoiceDialog
				id="settings-dialog"
				heading={isBudgetMode ? "Settings" : "Diagram Settings"}
				handle={dialog}
			>
				{isBudgetMode && (
					<>
						<h4 class="settings-section-heading">Budget</h4>
						{renderSetting("currency", "Currency")}
						<h4 class="settings-section-heading">Diagram</h4>
					</>
				)}
				{renderSetting(isBudgetMode ? "budgetLinkColor" : "linkColor", "Link colors")}
				{renderSetting("alignment", "Node alignment")}
				{renderSetting("aspectRatio", "Aspect ratio")}
				<label class="setting-field amounts-switch">
					Show amounts
					<input
						type="checkbox"
						role="switch"
						aria-checked={settings.showAmounts === "on"}
						checked={settings.showAmounts === "on"}
						onChange={(event) =>
							onChange("showAmounts", event.currentTarget.checked ? "on" : "off")
						}
					/>
				</label>
			</ChoiceDialog>
		</>
	);
}
