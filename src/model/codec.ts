import {
	type BudgetCategory,
	type BudgetColors,
	DEFAULT_BUDGET_COLORS,
	isLinkCategory,
	isLinkFrequency,
} from "./budget";
import type { Diagram, Link, Node, State } from "./graph";
import { defaultState, nextLinkId } from "./graph";
import type { DiagramSettingKey, DiagramSettings } from "./settings";
import { assignSetting, DEFAULT_SETTINGS, DIAGRAM_SETTING_KEYS, isSettingValue } from "./settings";
import { isSwatch } from "./swatches";
import { MAX_LINK_VALUE } from "./validation";

export interface RawDiagram {
	nodes: unknown[];
	links: unknown[];
	settings?: unknown;
	budgetColors?: unknown;
}

export function isRawDiagram(value: unknown): value is RawDiagram {
	if (!value || typeof value !== "object") return false;
	const v = value as Record<string, unknown>;
	return Array.isArray(v.nodes) && Array.isArray(v.links);
}

export const SETTING_NAMES: Record<DiagramSettingKey, string> = {
	mode: "mode",
	palette: "palette",
	linkColor: "link color",
	budgetLinkColor: "budget link color",
	showAmounts: "show amounts",
	currency: "currency",
	alignment: "alignment",
	aspectRatio: "aspect ratio",
};

function asRecord(value: unknown): Record<string, unknown> {
	return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

function normalizeSettings(settings: unknown, repairs?: string[]): DiagramSettings {
	const s = asRecord(settings);
	const result = {} as DiagramSettings;

	for (const key of DIAGRAM_SETTING_KEYS) {
		// Older budgets used "none" before a currency was required.
		const value = key === "currency" && s[key] === "none" ? DEFAULT_SETTINGS.currency : s[key];
		if (isSettingValue(key, value)) {
			assignSetting(result, key, value);
		} else {
			assignSetting(result, key, DEFAULT_SETTINGS[key]);
			if (value !== undefined) {
				repairs?.push(`settings: unknown ${SETTING_NAMES[key]} — using default`);
			}
		}
	}

	// colorMode is a legacy setting; only its "manual" value is worth a
	// repair notice, since the user loses per-node colors.
	if (s.colorMode === "manual") {
		repairs?.push("settings: legacy manual colors replaced with palette colors");
	}

	return result;
}

function isRawNode(value: unknown): value is { id: string; name: string } {
	if (!value || typeof value !== "object") return false;
	const v = value as Record<string, unknown>;
	return typeof v.id === "string" && typeof v.name === "string";
}

function isRawLink(value: unknown): value is Record<string, unknown> {
	return Boolean(value) && typeof value === "object";
}

function normalizeNodes(rawNodes: unknown[], repairs?: string[]): Node[] {
	const nodes: Node[] = [];
	const slots = new Map<string, number>();
	rawNodes.forEach((value, index) => {
		if (!isRawNode(value)) {
			repairs?.push(`node ${index + 1}: missing id or name — dropped`);
			return;
		}
		const savedIndex = asRecord(value).colorIndex;
		const validIndex =
			typeof savedIndex === "number" && Number.isSafeInteger(savedIndex) && savedIndex >= 0;
		if (savedIndex !== undefined && !validIndex) {
			repairs?.push(`node ${index + 1}: invalid color index — using default`);
		}
		const colorIndex = slots.get(value.id) ?? (validIndex ? savedIndex : slots.size);
		slots.set(value.id, colorIndex);
		const node: Node = { id: value.id, name: value.name, colorIndex };
		const swatch = asRecord(value).swatch;
		if (isSwatch(swatch)) node.swatch = swatch;
		else if (swatch !== undefined)
			repairs?.push(`node ${index + 1}: unknown swatch — using saved palette`);
		nodes.push(node);
	});
	return nodes;
}

/**
 * Repair invalid fields rather than dropping the link so recoverable parts
 * of a hand-edited row survive.
 */
function normalizeLinks(rawLinks: unknown[], nodeIds: Set<string>, repairs?: string[]): Link[] {
	const links: Link[] = [];
	rawLinks.forEach((value, index) => {
		if (!isRawLink(value)) {
			repairs?.push(`link ${index + 1}: not an object — dropped`);
			return;
		}
		const source = normalizeEndpoint(value.source, nodeIds);
		if (source === null && value.source != null) {
			repairs?.push(`link ${index + 1}: unknown source — left unassigned`);
		}
		const target = normalizeEndpoint(value.target, nodeIds);
		if (target === null && value.target != null) {
			repairs?.push(`link ${index + 1}: unknown target — left unassigned`);
		}
		if (value.value !== undefined && !isValidLinkValue(value.value)) {
			repairs?.push(`link ${index + 1}: invalid value — set to 1`);
		}
		const link: Link = { id: nextLinkId(), source, target, value: normalizeLinkValue(value.value) };
		if (isLinkFrequency(value.frequency)) {
			link.frequency = value.frequency;
		} else if (value.frequency !== undefined) {
			repairs?.push(`link ${index + 1}: unknown frequency — using Monthly`);
		}
		if (isLinkCategory(value.category)) {
			link.category = value.category;
		} else if (value.category !== undefined) {
			repairs?.push(`link ${index + 1}: unknown category — using Transfer`);
		}
		links.push(link);
	});
	return links;
}

/**
 * The storage load path (`normalizeState`) calls this silently; the import
 * path passes a repair collector after its own structural gate.
 */
export function normalizeDiagram(raw: RawDiagram, repairs?: string[]): Diagram {
	const nodes = normalizeNodes(raw.nodes, repairs);
	const nodeIds = new Set(nodes.map((n) => n.id));
	const links = normalizeLinks(raw.links, nodeIds, repairs);
	const settings = normalizeSettings(raw.settings, repairs);
	const diagram: Diagram = { nodes, links, settings };
	if (raw.budgetColors !== undefined) {
		const saved = asRecord(raw.budgetColors);
		const overrides: Partial<BudgetColors> = {};
		for (const category of Object.keys(DEFAULT_BUDGET_COLORS) as BudgetCategory[]) {
			const swatch = saved[category];
			if (isSwatch(swatch)) overrides[category] = swatch;
			else if (swatch !== undefined)
				repairs?.push(`budget colors: unknown ${category} swatch — using default`);
		}
		if (Object.keys(overrides).length) diagram.budgetColors = overrides;
	}
	return diagram;
}

/** `theme` is never reported in repairs: the import path drops it and the load path keeps it. */
export function normalizeState(parsed: unknown): State {
	if (!isRawDiagram(parsed)) return defaultState();
	const diagram = normalizeDiagram(parsed);
	const rawSettings = asRecord(parsed.settings);
	const theme = isSettingValue("theme", rawSettings.theme)
		? rawSettings.theme
		: DEFAULT_SETTINGS.theme;
	return { ...diagram, settings: { ...diagram.settings, theme } };
}

function normalizeEndpoint(value: unknown, nodeIds: Set<string>): string | null {
	return typeof value === "string" && nodeIds.has(value) ? value : null;
}

function isValidLinkValue(value: unknown): value is number {
	return typeof value === "number" && value >= 0 && value <= MAX_LINK_VALUE;
}

function normalizeLinkValue(value: unknown): number {
	return isValidLinkValue(value) ? value : 1;
}
