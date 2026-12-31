import {
	ArrowDown,
	ArrowUp,
	Download,
	GripHorizontal,
	GripVertical,
	Menu,
	Plus,
	Trash2,
	Upload,
	X,
} from "lucide-preact";

const ICONS = {
	"icon-arrow-up": ArrowUp,
	"icon-arrow-down": ArrowDown,
	"icon-menu": Menu,
	"icon-import": Upload,
	"icon-export": Download,
	"icon-plus": Plus,
	"icon-close": X,
	"icon-delete": Trash2,
	"icon-grip-horizontal": GripHorizontal,
	"icon-grip-vertical": GripVertical,
} as const;

export type IconId = keyof typeof ICONS;

export function Icon({ id }: { id: IconId }) {
	const IconComponent = ICONS[id];
	return (
		<IconComponent
			class={`icon ${id}`}
			size={20}
			strokeWidth={2}
			aria-hidden="true"
			focusable="false"
		/>
	);
}
