import type { RefObject } from "preact";
import { DiagramDownloads } from "../features/diagram/diagram-downloads";
import {
	type DataFileActions,
	ExportJsonButton,
	ImportJsonButton,
} from "../features/files/data-file-actions";
import { type SetSetting, SettingsFields } from "../features/settings/settings-fields";
import type { State } from "../model/graph";
import { ChoiceDialog } from "../shared/choice-dialog";
import { Icon } from "../shared/icon";
import { useDialog } from "../shared/use-dialog";

interface AppMenuProps {
	state: State;
	fileActions: DataFileActions;
	setSetting: SetSetting;
	signal: AbortSignal;
	diagramRef: RefObject<HTMLDivElement | null>;
}

export function AppMenu({ state, fileActions, setSetting, signal, diagramRef }: AppMenuProps) {
	const menu = useDialog("sidebar");

	return (
		<div
			class="menu-controls"
			onClickCapture={(event) => {
				event.currentTarget.toggleAttribute("data-pointer-focus", event.detail > 0);
			}}
			onKeyDownCapture={(event) => event.currentTarget.removeAttribute("data-pointer-focus")}
			onBlurCapture={(event) => {
				if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
					event.currentTarget.removeAttribute("data-pointer-focus");
				}
			}}
		>
			<button
				type="button"
				id="app-menu-button"
				class="icon-button"
				aria-label="Menu"
				aria-haspopup="dialog"
				onClick={(event) => menu.open(event.currentTarget)}
			>
				<Icon id="icon-menu" />
			</button>
			<ChoiceDialog id="app-menu" heading="Settings" handle={menu}>
				<SettingsFields settings={state.settings} onChange={setSetting} />
				<section class="import-section" aria-labelledby="import-heading">
					<h4 id="import-heading">Import</h4>
					<div class="file-buttons">
						<ImportJsonButton actions={fileActions} signal={signal} onDismiss={menu.close} />
					</div>
				</section>
				<section aria-labelledby="export-heading">
					<h4 id="export-heading">Export</h4>
					<div class="file-buttons">
						<ExportJsonButton state={state} actions={fileActions} onDismiss={menu.close} />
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
