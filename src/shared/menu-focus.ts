import type { TargetedFocusEvent, TargetedKeyboardEvent, TargetedMouseEvent } from "preact";

const navigationKeys = new Set([
	"Tab",
	"Escape",
	"Enter",
	" ",
	"ArrowUp",
	"ArrowDown",
	"Home",
	"End",
]);

// Keep the input method across focus transfers between a menu and its trigger.
export const menuFocusHandlers = {
	onClickCapture(event: TargetedMouseEvent<HTMLElement>) {
		event.currentTarget.toggleAttribute("data-pointer-focus", event.detail > 0);
	},
	onKeyDownCapture(event: TargetedKeyboardEvent<HTMLElement>) {
		if (event.metaKey || event.ctrlKey || !navigationKeys.has(event.key)) return;
		event.currentTarget.removeAttribute("data-pointer-focus");
	},
	onBlurCapture(event: TargetedFocusEvent<HTMLElement>) {
		const next = event.relatedTarget;
		if (next instanceof Node && event.currentTarget.contains(next)) return;
		event.currentTarget.removeAttribute("data-pointer-focus");
	},
};
