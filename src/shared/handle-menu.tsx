import { ChoiceDialog } from "./choice-dialog";
import { Icon } from "./icon";
import type { DialogHandle } from "./use-dialog";

interface HandleMenuProps {
	id: string;
	heading: string;
	handle: DialogHandle;
	up: string;
	down: string;
	atMinimum: boolean;
	atMaximum: boolean;
	onStep(direction: -1 | 1): void;
}

export function HandleMenu({
	id,
	heading,
	handle,
	up,
	down,
	atMinimum,
	atMaximum,
	onStep,
}: HandleMenuProps) {
	function step(direction: -1 | 1) {
		handle.close();
		onStep(direction);
	}

	return (
		<ChoiceDialog id={id} heading={heading} handle={handle}>
			<div class="handle-actions">
				<button type="button" disabled={atMinimum} onClick={() => step(-1)}>
					<Icon id="icon-arrow-up" />
					{up}
				</button>
				<button type="button" disabled={atMaximum} onClick={() => step(1)}>
					<Icon id="icon-arrow-down" />
					{down}
				</button>
			</div>
		</ChoiceDialog>
	);
}
