import { isLinkCategory, LINK_CATEGORIES, type LinkCategory } from "../../model/budget";
import { BUDGET_COLORS } from "./colors";

const categoryOptions = Object.entries({ ...LINK_CATEGORIES, "": "Transfer" });

interface CategorySelectProps {
	category?: LinkCategory;
	linkNumber: number;
	onChange(category: LinkCategory | undefined): void;
}

export function CategorySelect({ category, linkNumber, onChange }: CategorySelectProps) {
	const selected = category ?? "";
	return (
		<select
			class="link-category"
			style={category ? { "--category-color": BUDGET_COLORS[category] } : undefined}
			aria-label={`Category for link ${linkNumber}`}
			value={selected}
			onChange={(event) => {
				const value = event.currentTarget.value;
				if (value === "") onChange(undefined);
				else if (isLinkCategory(value)) onChange(value);
			}}
		>
			{categoryOptions.map(([value, label]) => (
				<option
					key={value}
					value={value}
					// Sortable's floating clone reads the selected attribute.
					ref={(el) => {
						el?.toggleAttribute("selected", value === selected);
					}}
				>
					{label}
				</option>
			))}
		</select>
	);
}
