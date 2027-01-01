import type { RefObject, TargetedKeyboardEvent, TargetedPointerEvent } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { HandleMenu } from "../../shared/handle-menu";
import { Icon } from "../../shared/icon";
import { useDialog } from "../../shared/use-dialog";

export const PREVIEW_HEIGHT_STORAGE_KEY = "sankey-builder-preview-height";
export const MIN_PREVIEW_HEIGHT = 240;
export const MAX_PREVIEW_HEIGHT = 720;
export const DEFAULT_PREVIEW_HEIGHT = 360;
const PREVIEW_HEIGHT_STEP = 40;
const DRAG_THRESHOLD_PX = 4;

export function clampPreviewHeight(value: number): number {
	if (!Number.isFinite(value)) return DEFAULT_PREVIEW_HEIGHT;
	return Math.min(MAX_PREVIEW_HEIGHT, Math.max(MIN_PREVIEW_HEIGHT, Math.round(value)));
}

export function loadPreviewHeight(storage: Storage): number | null {
	try {
		const stored = storage.getItem(PREVIEW_HEIGHT_STORAGE_KEY);
		if (stored === null || stored.trim() === "") return null;
		const value = Number(stored);
		return Number.isFinite(value) ? clampPreviewHeight(value) : null;
	} catch {
		return null;
	}
}

function persistPreviewHeight(storage: Storage, value: number): void {
	try {
		storage.setItem(PREVIEW_HEIGHT_STORAGE_KEY, String(value));
	} catch {
		// Without storage the height simply resets next session.
	}
}

export interface PreviewResizerProps {
	diagramRef: RefObject<HTMLElement | null>;
	previewRef: RefObject<HTMLElement | null>;
	aspectRatio: number;
	diagramHeight?: number;
}

interface DragState {
	startX: number;
	startY: number;
	startHeight: number;
	stackedHeightLimit: number;
	pointerId: number;
}

function stackedHeightLimit(preview: HTMLElement | null, diagram: HTMLElement | null) {
	const split = preview?.querySelector<SVGSVGElement>(".budget-rings");
	if (!split?.parentElement || !diagram) return 0;
	if (split.getBoundingClientRect().bottom > diagram.getBoundingClientRect().top) return 0;
	const { width, height } = split.viewBox.baseVal;
	return (split.parentElement.clientWidth * height) / width;
}

function heightAfterDrag(drag: DragState, pointerY: number) {
	// In stacked layouts the handle moves by the sum of both height changes.
	// Once Budget Split fills its width, only the Sankey continues growing.
	const { startHeight, startY, stackedHeightLimit: limit } = drag;
	const total = startHeight + Math.min(startHeight, limit) + pointerY - startY;
	return Math.max(total / 2, total - limit);
}

/**
 * The preview height lives outside diagram State and is written straight to
 * `previewRef`: it changes only the displayed viewport, never the layout
 * extent or exported dimensions.
 *
 * `heightRef` mirrors `height` synchronously because Preact batches state
 * updates into a microtask: a second click or pointermove landing before the
 * flush would otherwise compute from a stale height.
 */
export function PreviewResizer({
	diagramRef,
	previewRef,
	aspectRatio,
	diagramHeight = 0,
}: PreviewResizerProps) {
	const splitterRef = useRef<HTMLDivElement>(null);
	const menu = useDialog();
	const dragged = useRef(false);
	const [preference, setPreference] = useState(() => loadPreviewHeight(localStorage));
	// Grow dense previews at the default zoom until the user chooses a height.
	const height =
		preference ?? Math.max(DEFAULT_PREVIEW_HEIGHT, clampPreviewHeight(diagramHeight * 0.75));
	const [availableWidth, setAvailableWidth] = useState(0);
	const heightRef = useRef(height);
	heightRef.current = height;
	const dragRef = useRef<DragState | null>(null);
	const maximum =
		availableWidth > 0
			? Math.min(MAX_PREVIEW_HEIGHT, Math.max(1, Math.floor(availableWidth / aspectRatio)))
			: MAX_PREVIEW_HEIGHT;
	const minimum = Math.min(MIN_PREVIEW_HEIGHT, maximum);
	const boundsRef = useRef({ minimum, maximum });
	boundsRef.current = { minimum, maximum };
	const displayedHeight = Math.min(maximum, Math.max(minimum, height));
	const adjustable = minimum < maximum;

	function currentHeight(): number {
		const bounds = boundsRef.current;
		return Math.min(bounds.maximum, Math.max(bounds.minimum, heightRef.current));
	}

	function apply(next: number): void {
		const bounds = boundsRef.current;
		const clamped = Math.min(bounds.maximum, Math.max(bounds.minimum, Math.round(next)));
		if (clamped === currentHeight()) return;
		heightRef.current = clamped;
		setPreference(clamped);
		persistPreviewHeight(localStorage, clamped);
	}

	useLayoutEffect(() => {
		const diagram = diagramRef.current;
		if (!diagram) return;
		setAvailableWidth(diagram.clientWidth);
		let frame = 0;
		const observer = new ResizeObserver(([entry]) => {
			if (!entry) return;
			const width = entry.borderBoxSize[0]?.inlineSize ?? entry.contentRect.width;
			// Applying the width limit can resize this same box. Let the observation finish first.
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(() => setAvailableWidth(width));
		});
		observer.observe(diagram, { box: "border-box" });
		return () => {
			observer.disconnect();
			cancelAnimationFrame(frame);
		};
	}, [diagramRef]);

	useLayoutEffect(() => {
		previewRef.current?.style.setProperty("--diagram-preview-height", `${displayedHeight}px`);
	}, [displayedHeight, previewRef]);

	// Window-level listeners, since a drag continues once the pointer leaves
	// the splitter.
	// biome-ignore lint/correctness/useExhaustiveDependencies: apply only touches refs and the stable setHeight, so a stale closure behaves identically to a fresh one.
	useLayoutEffect(() => {
		const onPointerMove = (event: PointerEvent) => {
			const drag = dragRef.current;
			if (!drag || drag.pointerId !== event.pointerId) return;
			if (!dragged.current) {
				const distance = Math.max(
					Math.abs(event.clientX - drag.startX),
					Math.abs(event.clientY - drag.startY),
				);
				if (distance < DRAG_THRESHOLD_PX) return;
				dragged.current = true;
			}
			const next = heightAfterDrag(drag, event.clientY);
			apply(next);
			const { minimum, maximum } = boundsRef.current;
			if (next < minimum || next > maximum) {
				drag.startY = event.clientY;
				drag.startHeight = currentHeight();
			}
		};

		// A canceled gesture keeps the height applied so far, like a pointerup
		// at that position would.
		const endDrag = (pointerId: number) => {
			if (dragRef.current?.pointerId !== pointerId) return;
			dragRef.current = null;
			splitterRef.current?.releasePointerCapture?.(pointerId);
		};

		const onPointerUp = (event: PointerEvent) => endDrag(event.pointerId);
		const onPointerCancel = (event: PointerEvent) => endDrag(event.pointerId);

		window.addEventListener("pointermove", onPointerMove);
		window.addEventListener("pointerup", onPointerUp);
		window.addEventListener("pointercancel", onPointerCancel);

		return () => {
			window.removeEventListener("pointermove", onPointerMove);
			window.removeEventListener("pointerup", onPointerUp);
			window.removeEventListener("pointercancel", onPointerCancel);
			// Unmount can land mid-drag.
			const drag = dragRef.current;
			if (drag) {
				splitterRef.current?.releasePointerCapture?.(drag.pointerId);
				dragRef.current = null;
			}
		};
	}, []);

	function onSplitterKeyDown(event: TargetedKeyboardEvent<HTMLDivElement>): void {
		if (!adjustable) return;
		if (event.key === "Enter" || event.key === " ") {
			event.preventDefault();
			menu.open(event.currentTarget);
			return;
		}
		let next: number | undefined;
		if (event.key === "ArrowUp") next = currentHeight() - PREVIEW_HEIGHT_STEP;
		else if (event.key === "ArrowDown") next = currentHeight() + PREVIEW_HEIGHT_STEP;
		else if (event.key === "Home") next = boundsRef.current.minimum;
		else if (event.key === "End") next = boundsRef.current.maximum;
		if (next === undefined) return;
		event.preventDefault();
		apply(next);
	}

	function onSplitterPointerDown(event: TargetedPointerEvent<HTMLDivElement>): void {
		if (!adjustable || event.button > 0 || dragRef.current) return;
		dragged.current = false;
		dragRef.current = {
			startX: event.clientX,
			startY: event.clientY,
			startHeight: currentHeight(),
			stackedHeightLimit: stackedHeightLimit(previewRef.current, diagramRef.current),
			pointerId: event.pointerId,
		};
		splitterRef.current?.setPointerCapture?.(event.pointerId);
		event.preventDefault();
	}

	return (
		<>
			{/* biome-ignore lint/a11y/useSemanticElements: An hr cannot contain the grip icon or act as an interactive resize handle. */}
			<div
				id="preview-splitter"
				class="drag-handle"
				ref={splitterRef}
				role="separator"
				aria-label="Resize diagram preview"
				aria-orientation="horizontal"
				aria-valuemin={minimum}
				aria-valuemax={maximum}
				aria-valuenow={displayedHeight}
				aria-valuetext={`${displayedHeight} pixels`}
				aria-disabled={!adjustable || undefined}
				tabIndex={adjustable ? 0 : -1}
				aria-haspopup="dialog"
				title="Drag or click to resize the preview"
				onClick={(event) => {
					if (!adjustable || (dragged.current && event.detail > 0)) return;
					menu.open(event.currentTarget);
				}}
				onKeyDown={onSplitterKeyDown}
				onPointerDown={onSplitterPointerDown}
			>
				<Icon id="icon-grip-horizontal" />
			</div>
			<HandleMenu
				id="preview-resize-menu"
				heading="Resize"
				handle={menu}
				up="Make smaller"
				down="Make larger"
				atMinimum={displayedHeight <= minimum}
				atMaximum={displayedHeight >= maximum}
				onStep={(direction) => apply(currentHeight() + direction * PREVIEW_HEIGHT_STEP)}
			/>
		</>
	);
}
