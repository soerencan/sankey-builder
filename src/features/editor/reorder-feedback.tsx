export interface ReorderFeedbackProps {
	id: string;
	message: string;
	sequence: number;
}

export function ReorderFeedback({ id, message, sequence }: ReorderFeedbackProps) {
	return (
		<>
			<span hidden id={`${id}-help`}>
				Reorder with Up or Down.
			</span>
			<div
				id={`${id}-status`}
				class="visually-hidden"
				role="status"
				aria-live="polite"
				aria-atomic="true"
			>
				{/* Replace even repeated boundary messages so each keypress updates the live region. */}
				<span key={sequence}>{message}</span>
			</div>
		</>
	);
}
