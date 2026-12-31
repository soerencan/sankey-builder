import type { RefObject } from "preact";
import { useCallback, useLayoutEffect, useRef } from "preact/hooks";

export interface DialogHandle {
	ref: RefObject<HTMLDialogElement | null>;
	/** `trigger` is refocused on close. */
	open(trigger: HTMLElement): void;
	close(): void;
}

const FOCUSABLE_SELECTOR =
	':is(button, [href], input, select, textarea, [tabindex]):not(:disabled, [hidden], [tabindex="-1"])';

// WebKit can insert the dialog itself into the Tab cycle. Wrap directly between
// Close in the header and the last action, including when a move is disabled.
function wrapDialogFocus(this: HTMLDialogElement, event: KeyboardEvent): void {
	if (event.key !== "Tab" || event.defaultPrevented) return;
	const controls = this.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
	const first = controls[0];
	const last = controls[controls.length - 1];
	if (!first || !last) return;
	if (event.target !== this && event.target !== (event.shiftKey ? first : last)) return;
	event.preventDefault();
	(event.shiftKey ? last : first).focus();
}

/**
 * Open state is not Preact state: showModal()/close() run imperatively on
 * the ref so callers and tests stay synchronous.
 */
export function useDialog(layout: "anchored" | "sidebar" = "anchored"): DialogHandle {
	const dialogRef = useRef<HTMLDialogElement>(null);
	const triggerRef = useRef<HTMLElement | null>(null);

	const position = useCallback((event?: Event): void => {
		const dialog = dialogRef.current;
		const trigger = triggerRef.current;
		if (!dialog?.open || !trigger) return;
		// A breakpoint can hide the trigger and its dialog while the modal still blocks the page.
		if (event?.type === "resize" && !trigger.getClientRects().length) {
			dialog.close();
			return;
		}
		const bounds = trigger.getBoundingClientRect();
		const panel = dialog.getBoundingClientRect();
		const { innerWidth: width, innerHeight: height } = window;
		const left = Math.max(8, Math.min(bounds.left, width - panel.width - 8));
		const below = bounds.bottom + 8;
		const top = below + panel.height <= height - 8 ? below : bounds.top - panel.height - 8;
		dialog.style.setProperty("--panel-left", `${left}px`);
		dialog.style.setProperty(
			"--panel-top",
			`${Math.max(8, Math.min(top, height - panel.height - 8))}px`,
		);
	}, []);

	const stopPositioning = useCallback((): void => {
		window.removeEventListener("resize", position);
		window.removeEventListener("scroll", position, true);
	}, [position]);

	function close(): void {
		const dialog = dialogRef.current;
		if (!dialog?.open) return;
		stopPositioning();
		dialog.close();
	}

	const open = useCallback(
		(trigger: HTMLElement): void => {
			const dialog = dialogRef.current;
			if (!dialog) return;
			triggerRef.current = trigger;
			if (dialog.open) return;
			// Native dismissal restores the element focused before showModal(), even for pointer opens.
			trigger.focus({ preventScroll: true });
			if (layout === "sidebar") {
				// Locking page scroll should only reserve space for an existing scrollbar.
				dialog.toggleAttribute(
					"data-reserve-gutter",
					window.innerWidth > document.documentElement.clientWidth,
				);
			}
			dialog.showModal();
			if (layout === "sidebar") {
				const content = dialog.querySelector(".dialog-content");
				if (content) content.scrollTop = 0;
				// After a pointer open, Space must not activate an invisible default action.
				if (trigger.closest("[data-pointer-focus]")) dialog.focus();
				else dialog.querySelector<HTMLElement>(".dialog-close")?.focus();
				return;
			}
			position();
			window.addEventListener("resize", position);
			window.addEventListener("scroll", position, true);
			const pressed = dialog.querySelector<HTMLElement>('[aria-pressed="true"]');
			const initial =
				pressed ??
				dialog.querySelector(".dialog-content")?.querySelector<HTMLElement>(FOCUSABLE_SELECTOR) ??
				dialog.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
			initial?.focus();
		},
		[layout, position],
	);

	// biome-ignore lint/correctness/useExhaustiveDependencies: the dialog element is stable for the hook's lifetime and `close` reads dialogRef.current fresh each call.
	useLayoutEffect(() => {
		const dialog = dialogRef.current;
		if (!dialog) return;
		function handleClose(): void {
			if (!dialog || dialog.open) return;
			stopPositioning();
			const doc = dialog.ownerDocument;
			// The close event can arrive after the user has moved focus to another control.
			if (doc.activeElement === doc.body || dialog.contains(doc.activeElement)) {
				triggerRef.current?.focus();
			}
		}
		function handleClick(event: MouseEvent): void {
			if (event.target !== dialog || !dialog) return;
			const rect = dialog.getBoundingClientRect();
			if (
				event.clientX < rect.left ||
				event.clientX >= rect.right ||
				event.clientY < rect.top ||
				event.clientY >= rect.bottom
			)
				close();
		}
		dialog.addEventListener("close", handleClose);
		dialog.addEventListener("click", handleClick);
		dialog.addEventListener("keydown", wrapDialogFocus);
		return () => {
			stopPositioning();
			dialog.removeEventListener("close", handleClose);
			dialog.removeEventListener("click", handleClick);
			dialog.removeEventListener("keydown", wrapDialogFocus);
		};
	}, []);

	return { ref: dialogRef, open, close };
}
