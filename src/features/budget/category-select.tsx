import { isLinkCategory, LINK_CATEGORIES, type LinkCategory } from "../../model/budget";
import { COLOR_FAMILIES } from "../../model/swatches";

const categoryOptions = Object.entries({ ...LINK_CATEGORIES, "": "Transfer" });

interface CategorySelectProps {
	color?: string;
	category?: LinkCategory;
	linkNumber: number;
	onChange(category: LinkCategory | undefined): void;
}

export function CategorySelect({ color, category, linkNumber, onChange }: CategorySelectProps) {
	const selected = category ?? "";
	return (
		<select
			class="link-category"
			style={{ "--category-color": color ?? COLOR_FAMILIES.Gray[0] }}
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
