import type { Settings } from "../../model/settings";
import { SETTING_LABELS } from "../settings/options";

interface BudgetModeSwitchProps {
	mode: Settings["mode"];
	onChange(mode: Settings["mode"]): void;
}

export function BudgetModeSwitch({ mode, onChange }: BudgetModeSwitchProps) {
	const isBudgetMode = mode === "budget";
	return (
		<label class="budget-mode-switch">
			<input
				type="checkbox"
				role="switch"
				aria-checked={isBudgetMode}
				checked={isBudgetMode}
				onChange={(event) => onChange(event.currentTarget.checked ? "budget" : "flow")}
			/>
			{SETTING_LABELS.mode.budget}
		</label>
	);
}
