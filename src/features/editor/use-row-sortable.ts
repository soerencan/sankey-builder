import type { RefObject } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import Sortable from "sortablejs";
import type { ReorderMenuRequest } from "./reorder-menu";
import { destroySortable } from "./row-reorder";

export interface UseRowSortableOptions {
	/** Also the Sortable `group` name. */
	rowClass: string;
	onMove(from: number, to: number): void;
	rowName(index: number): string;
}

// Hold-to-lift on touch, so a scroll gesture that starts on a row still
// scrolls. touchStartThreshold only takes effect together with a delay:
// SortableJS consults it from the delayed-drag path alone.
const TOUCH_HOLD_DELAY_MS = 150;
const DRAG_THRESHOLD_PX = 4;

/**
 * The effect must run once per mount: Preact keeps the rows container and
 * diffs its keyed rows in place, so recreating the Sortable instance on
 * every render would be wasted work and would drop a drag in progress.
 * `onMove` is read through a ref so a new closure each render doesn't force
 * that either.
 */
export function useRowSortable(
	containerRef: RefObject<HTMLElement | null>,
	{ rowClass, onMove, rowName }: UseRowSortableOptions,
) {
	const onMoveRef = useRef(onMove);
	onMoveRef.current = onMove;
	const rowNameRef = useRef(rowName);
	rowNameRef.current = rowName;
	const [menu, setMenu] = useState<ReorderMenuRequest | null>(null);
	const [feedback, setFeedback] = useState({ message: "", sequence: 0 });

	function announce(message: string): void {
		setFeedback((previous) => ({ message, sequence: previous.sequence + 1 }));
	}

	// biome-ignore lint/correctness/useExhaustiveDependencies: containerRef.current is null during the first render pass and set afterwards; depending on it would recreate the Sortable instance on the very next render.
	useLayoutEffect(() => {
		const container = containerRef.current;
		if (!container) return;
		const rowSelector = `.${rowClass}`;

		function move(from: number, to: number, count: number, handle: HTMLElement | null) {
			const name = rowNameRef.current(from);
			if (to < 0 || to >= count) {
				announce(`${name} is already ${to < 0 ? "first" : "last"}.`);
				return;
			}
			announce(`${name} moved to position ${to + 1} of ${count}.`);
			onMoveRef.current(from, to);
			// The re-render is synchronous and keyed, so this is still the same handle.
			handle?.focus();
		}

		// Dropping onto the moved handle can produce a click from the same gesture.
		let dragged = false;
		const onPointerDown = () => {
			dragged = false;
		};
		const instance = new Sortable(container, {
			handle: ".drag-handle",
			group: rowClass,
			animation: 150,
			forceFallback: true,
			fallbackTolerance: DRAG_THRESHOLD_PX,
			onStart() {
				dragged = true;
			},
			ghostClass: "row-ghost",
			chosenClass: "row-chosen",
			fallbackClass: "row-fallback",
			delay: TOUCH_HOLD_DELAY_MS,
			delayOnTouchOnly: true,
			touchStartThreshold: DRAG_THRESHOLD_PX,
			onEnd(event) {
				const { item, oldIndex, newIndex } = event;
				if (oldIndex === undefined || newIndex === undefined || oldIndex === newIndex) return;
				// Some engines blur an element when an ancestor is moved in the
				// DOM, so a focused handle is captured before the edit below.
				const activeElement = item.ownerDocument.activeElement;
				const focusedHandle =
					activeElement instanceof HTMLElement && item.contains(activeElement)
						? activeElement
						: null;

				// Sortable has already moved `item` in the DOM. Put it back where
				// Preact last rendered it before dispatching, so the synchronous
				// re-render reconciles against the order it produced, not Sortable's.
				const siblings = Array.from(container.children).filter((child) => child !== item);
				container.insertBefore(item, siblings[oldIndex] ?? null);
				move(oldIndex, newIndex, siblings.length + 1, focusedHandle);
			},
		});

		const actionsFor = (target: EventTarget | null): ReorderMenuRequest | null => {
			if (!(target instanceof Element)) return null;
			const trigger = target.closest<HTMLButtonElement>(".drag-handle");
			const row = trigger?.closest(rowSelector);
			if (!trigger || !row) return null;
			const rows = Array.from(container.querySelectorAll(rowSelector));
			const index = rows.indexOf(row);
			if (index < 0) return null;
			const count = rows.length;
			return {
				trigger,
				index,
				count,
				moveBy: (offset) => move(index, index + offset, count, trigger),
			};
		};
		const onClick = (event: MouseEvent) => {
			if (dragged && event.detail > 0) return;
			const actions = actionsFor(event.target);
			if (actions) setMenu(actions);
		};
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
			const actions = actionsFor(event.target);
			if (!actions) return;
			event.preventDefault();
			actions.moveBy(event.key === "ArrowUp" ? -1 : 1);
		};
		container.addEventListener("pointerdown", onPointerDown);
		container.addEventListener("click", onClick);
		container.addEventListener("keydown", onKeyDown);

		return () => {
			container.removeEventListener("pointerdown", onPointerDown);
			container.removeEventListener("click", onClick);
			container.removeEventListener("keydown", onKeyDown);
			destroySortable(instance);
		};
	}, [rowClass]);

	return { feedback, menu };
}
