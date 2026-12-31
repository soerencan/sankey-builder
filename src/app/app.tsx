import { useRef } from "preact/hooks";
import { BudgetSplitPanel } from "../features/budget/budget-split-panel";
import { DiagramPanel } from "../features/diagram/diagram-panel";
import { DataPanel } from "../features/editor/data-panel";
import type { LinkEditorActions } from "../features/editor/link-editor";
import type { NodeEditorActions, NodeView } from "../features/editor/node-editor";
import type { DataFileActions } from "../features/files/data-file-actions";
import type { SetSetting } from "../features/settings/settings-fields";
import { SwatchPickerProvider } from "../features/settings/swatch-picker";
import { budgetColors, type LinkCategory } from "../model/budget";
import type { Diagram, State } from "../model/graph";
import type { Swatch } from "../model/swatches";
import type { Notice, NoticeKind } from "../shared/notice";
import { NoticeRegion } from "../shared/notice";
import { AppMenu } from "./app-menu";

export interface AppProps {
	state: State;
	nodes: readonly NodeView[];
	notices: Partial<Record<NoticeKind, Notice>>;
	onBudgetColorChange(category: LinkCategory, color: Swatch): void;
	lastValidDiagram: Diagram | null;
	setSetting: SetSetting;
	nodeActions: NodeEditorActions;
	linkActions: LinkEditorActions;
	fileActions: DataFileActions;
	/** Aborted on destroy; async work that completes afterwards must check it. */
	signal: AbortSignal;
}

export function App({
	state,
	nodes,
	notices,
	onBudgetColorChange,
	lastValidDiagram,
	setSetting,
	nodeActions,
	linkActions,
	fileActions,
	signal,
}: AppProps) {
	const diagramRef = useRef<HTMLDivElement>(null);
	const menuButtonRef = useRef<HTMLButtonElement>(null);
	return (
		<SwatchPickerProvider>
			<header class="app-header">
				<AppMenu
					state={state}
					fileActions={fileActions}
					signal={signal}
					setSetting={setSetting}
					diagramRef={diagramRef}
					triggerRef={menuButtonRef}
				/>
				<h1>Sankey Builder</h1>
			</header>

			<NoticeRegion
				notices={notices}
				dismissIo={(event) => {
					fileActions.clearIoNotice();
					if (event.detail === 0) menuButtonRef.current?.focus();
				}}
			/>

			<main class="app-layout">
				<DiagramPanel diagram={lastValidDiagram} settings={state.settings} diagramRef={diagramRef}>
					{state.settings.mode === "budget" && (
						<BudgetSplitPanel
							links={lastValidDiagram?.links ?? []}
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
					/>
				</section>
			</main>

			<footer class="app-footer">
				<a tabIndex={0} href="https://github.com/soerencan/sankey-builder">
					Source on GitHub
				</a>
				<a tabIndex={0} href="https://github.com/soerencan/sankey-builder/blob/main/LICENSE">
					MIT License
				</a>
				<a tabIndex={0} href="./third-party-licenses.html">
					Third-party licenses
				</a>
			</footer>
		</SwatchPickerProvider>
	);
}
