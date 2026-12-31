import { useLayoutEffect } from "preact/hooks";
import { HandleMenu } from "../../shared/handle-menu";
import { useDialog } from "../../shared/use-dialog";

export interface ReorderMenuRequest {
	trigger: HTMLButtonElement;
	index: number;
	count: number;
	moveBy(offset: -1 | 1): void;
}

interface ReorderMenuProps {
	id: string;
	request: ReorderMenuRequest | null;
}

export function ReorderMenu({ id, request }: ReorderMenuProps) {
	const dialog = useDialog();
	const { open } = dialog;
	useLayoutEffect(() => {
		if (request) open(request.trigger);
	}, [open, request]);

	return (
		<HandleMenu
			id={id}
			heading="Reorder"
			handle={dialog}
			up="Move up"
			down="Move down"
			atMinimum={!request || request.index === 0}
			atMaximum={!request || request.index === request.count - 1}
			onStep={(direction) => request?.moveBy(direction)}
		/>
	);
}
