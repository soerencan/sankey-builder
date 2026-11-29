import { BudgetModeSwitch } from "../features/budget/budget-mode-switch";
import { BudgetSplitPanel } from "../features/budget/budget-split-panel";
import { DiagramPanel } from "../features/diagram/diagram-panel";
import type { DataPanelActions } from "../features/editor/data-panel";
import { DataPanel } from "../features/editor/data-panel";
import type { LinkEditorActions } from "../features/editor/link-editor";
import type { NodeEditorActions, NodeView } from "../features/editor/node-editor";
import { type SetDiagramSetting, SettingsControl } from "../features/settings/settings-control";
import { SwatchPickerProvider } from "../features/settings/swatch-picker";
import type { ThemeControlActions } from "../features/settings/theme-control";
import { ThemeControl } from "../features/settings/theme-control";
import { budgetColors, type LinkCategory } from "../model/budget";
import type { Diagram, State } from "../model/graph";
import type { Swatch } from "../model/swatches";
import type { IoNoticeActions, Notice, NoticeKind } from "../shared/notice";
import { NoticeRegion } from "../shared/notice";

export interface AppProps {
	state: State;
	nodes: readonly NodeView[];
	notices: Partial<Record<NoticeKind, Notice>>;
	onBudgetColorChange(category: LinkCategory, color: Swatch): void;
	lastValidDiagram: Diagram | null;
	themeActions: ThemeControlActions;
	setDiagramSetting: SetDiagramSetting;
	ioNoticeActions: IoNoticeActions;
	nodeActions: NodeEditorActions;
	linkActions: LinkEditorActions;
	dataActions: DataPanelActions;
	/** Aborted on destroy; async work that completes afterwards must check it. */
	signal: AbortSignal;
}

export function App({
	state,
	nodes,
	notices,
	onBudgetColorChange,
	lastValidDiagram,
	themeActions,
	setDiagramSetting,
	ioNoticeActions,
	nodeActions,
	linkActions,
	dataActions,
	signal,
}: AppProps) {
	return (
		<SwatchPickerProvider>
			<header class="app-header">
				<h1>Sankey Builder</h1>
				<BudgetModeSwitch
					mode={state.settings.mode}
					onChange={(mode) => setDiagramSetting("mode", mode)}
				/>
				<SettingsControl settings={state.settings} onChange={setDiagramSetting} />
				<ThemeControl theme={state.settings.theme} actions={themeActions} />
			</header>

			<NoticeRegion notices={notices} dismissIo={ioNoticeActions.clearIoNotice} />

			<main class="app-layout">
				<DiagramPanel
					diagram={lastValidDiagram}
					settings={state.settings}
					actions={ioNoticeActions}
					signal={signal}
				>
					{state.settings.mode === "budget" && lastValidDiagram && (
						<BudgetSplitPanel
							links={lastValidDiagram.links}
							currency={state.settings.currency}
							colors={budgetColors(state.budgetColors)}
							onColorChange={onBudgetColorChange}
						/>
					)}
				</DiagramPanel>

				<section id="data-panel" class="data-card" aria-labelledby="data-heading">
					<DataPanel
						state={state}
						nodes={nodes}
						nodeActions={nodeActions}
						linkActions={linkActions}
						actions={dataActions}
						signal={signal}
					/>
				</section>
			</main>

			<footer class="app-footer">
				<a href="https://github.com/soerencan/sankey-builder">Source on GitHub</a>
				<a href="https://github.com/soerencan/sankey-builder/blob/main/LICENSE">MIT License</a>
				<a href="./third-party-licenses.html">Third-party licenses</a>
			</footer>
		</SwatchPickerProvider>
	);
}
