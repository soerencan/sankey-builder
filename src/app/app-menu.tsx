import type { RefObject } from "preact";
import { DiagramDownloads } from "../features/diagram/diagram-downloads";
import {
	type DataFileActions,
	ExportJsonButton,
	ImportJsonButton,
} from "../features/files/data-file-actions";
import {
	type SetBudgetColor,
	type SetSetting,
	SettingsFields,
} from "../features/settings/settings-fields";
import { budgetColors } from "../model/budget";
import type { State } from "../model/graph";
import { Button } from "../shared/button";
import { ChoiceDialog } from "../shared/choice-dialog";
import { Icon } from "../shared/icon";
import { menuFocusHandlers } from "../shared/menu-focus";
import { useDialog } from "../shared/use-dialog";

interface AppMenuProps {
	state: State;
	fileActions: DataFileActions;
	setSetting: SetSetting;
	onBudgetColorChange: SetBudgetColor;
	signal: AbortSignal;
	diagramRef: RefObject<HTMLDivElement | null>;
	triggerRef: RefObject<HTMLButtonElement | null>;
}

export function AppMenu({
	state,
	fileActions,
	setSetting,
	onBudgetColorChange,
	signal,
	diagramRef,
	triggerRef,
}: AppMenuProps) {
	const menu = useDialog("sidebar");

	return (
		<div class="menu-controls" {...menuFocusHandlers}>
			<Button
				id="app-menu-button"
				ref={triggerRef}
				class="icon-button"
				aria-label="Menu"
				aria-haspopup="dialog"
				onClick={(event) => menu.open(event.currentTarget)}
			>
				<Icon id="icon-menu" />
			</Button>
			<ChoiceDialog id="app-menu" heading="Menu" handle={menu}>
				<SettingsFields
					settings={state.settings}
					onChange={setSetting}
					colors={budgetColors(state.budgetColors)}
					onBudgetColorChange={onBudgetColorChange}
				/>
				<section class="data-files" aria-labelledby="data-files-heading">
					<h4 id="data-files-heading">Data</h4>
					<div class="file-buttons">
						<ImportJsonButton actions={fileActions} signal={signal} onDismiss={menu.close} />
						<ExportJsonButton state={state} actions={fileActions} onDismiss={menu.close} />
					</div>
				</section>
				<section aria-labelledby="image-heading">
					<h4 id="image-heading">
						{state.settings.mode === "budget" ? "Cash flow image" : "Diagram image"}
					</h4>
					<div class="file-buttons">
						<DiagramDownloads
							diagramRef={diagramRef}
							actions={fileActions}
							signal={signal}
							onDismiss={menu.close}
						/>
					</div>
				</section>
			</ChoiceDialog>
		</div>
	);
}
