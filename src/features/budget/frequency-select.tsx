import { isLinkFrequency, LINK_FREQUENCIES, type LinkFrequency } from "../../model/budget";

interface FrequencySelectProps {
	frequency?: LinkFrequency;
	linkNumber: number;
	onChange(frequency: LinkFrequency): void;
}

export function FrequencySelect({
	frequency = "monthly",
	linkNumber,
	onChange,
}: FrequencySelectProps) {
	return (
		<select
			class="link-frequency"
			aria-label={`Frequency for link ${linkNumber}`}
			value={frequency}
			onChange={(event) => {
				const selected = event.currentTarget.value;
				if (isLinkFrequency(selected)) onChange(selected);
			}}
		>
			{Object.entries(LINK_FREQUENCIES).map(([value, { label }]) => (
				<option
					key={value}
					value={value}
					// Sortable's floating clone reads the selected attribute.
					ref={(el) => {
						el?.toggleAttribute("selected", value === frequency);
					}}
				>
					{label}
				</option>
			))}
		</select>
	);
}
