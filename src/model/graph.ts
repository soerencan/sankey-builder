import type { BudgetColors, LinkCategory, LinkFrequency } from "./budget";
import { paletteColors } from "./palettes";
import type { DiagramSettings, Palette, Settings } from "./settings";
import { DEFAULT_SETTINGS, pickDiagramSettings } from "./settings";
import { nextNodeSwatch, type Swatch } from "./swatches";

export interface Node {
	id: string;
	name: string;
	/** Stable palette slot; legacy omissions are repaired by the codec. */
	colorIndex: number;
	swatch?: Swatch;
}

/**
 * Link ids identify editor rows only. Normalization assigns fresh ids so
 * imported links cannot reuse a mounted row's draft; export/storage omit them.
 */
export interface Link {
	id: string;
	source: string | null;
	target: string | null;
	value: number;
	/** An omitted frequency represents Monthly in legacy files and new rows. */
	frequency?: LinkFrequency;
	category?: LinkCategory;
}

export type CompleteLink = Link & { source: string; target: string };

/**
 * Incomplete links are inert (validation skips them, rendering omits them)
 * so "Add link" never draws a flow the user didn't choose. Persistence keeps
 * them so an in-progress row survives a reload.
 */
export function isComplete(link: Link): link is CompleteLink {
	return link.source !== null && link.target !== null;
}

/** A zero-value link stays in the editor and JSON but carries no flow. */
export function isActiveLink(link: Link): link is CompleteLink {
	return isComplete(link) && link.value > 0;
}

export function withoutLinkId(link: Readonly<Link>): Omit<Link, "id"> {
	const { id: _id, ...data } = link;
	return data;
}

export interface State extends Diagram {
	settings: Settings;
}

let linkIdSequence = 0;

/**
 * A monotonic counter rather than nextNodeId's "max existing + 1": a
 * replaced diagram (import, storage load) must never reuse an id a
 * still-mounted LinkRow holds.
 */
export function nextLinkId(): string {
	linkIdSequence += 1;
	return `link-${linkIdSequence}`;
}

export function defaultState(): State {
	return {
		nodes: [
			{ id: "n1", name: "Salary", colorIndex: 0, swatch: "#528bed" },
			{ id: "n2", name: "Freelance", colorIndex: 1, swatch: "#f39b50" },
			{ id: "n3", name: "Budget", colorIndex: 2, swatch: "#58b2a3" },
			{ id: "n4", name: "Needs", colorIndex: 3, swatch: "#af85df" },
			{ id: "n5", name: "Wants", colorIndex: 4, swatch: "#d46779" },
			{ id: "n6", name: "Savings", colorIndex: 5, swatch: "#a1ad61" },
		],
		links: [
			{ id: nextLinkId(), source: "n1", target: "n3", value: 1600, category: "income" },
			{ id: nextLinkId(), source: "n2", target: "n3", value: 400, category: "income" },
			{ id: nextLinkId(), source: "n3", target: "n4", value: 1000, category: "needs" },
			{ id: nextLinkId(), source: "n3", target: "n5", value: 600, category: "wants" },
			{ id: nextLinkId(), source: "n3", target: "n6", value: 400, category: "savings" },
		],
		settings: { ...DEFAULT_SETTINGS },
	};
}

/** Derived from the current max suffix rather than a persisted counter, so it stays correct after localStorage hydration. */
export function nextNodeId(state: State): string {
	const maxSuffix = state.nodes.reduce((max, n) => {
		const match = /^n(\d+)$/.exec(n.id);
		return match ? Math.max(max, Number(match[1])) : max;
	}, 0);
	return `n${maxSuffix + 1}`;
}

export function nodeColor(node: Node, palette: Palette): string {
	const colors = paletteColors(palette);
	return node.swatch ?? colors[node.colorIndex % colors.length];
}

export function addNode(state: State): void {
	const id = nextNodeId(state);
	const swatch = nextNodeSwatch(state.nodes.map((node) => nodeColor(node, state.settings.palette)));
	state.nodes.push({ id, name: `Node ${id.slice(1)}`, colorIndex: state.nodes.length, swatch });
}

export function renameNode(state: State, id: string, name: string): void {
	const node = state.nodes.find((n) => n.id === id);
	if (node) node.name = name;
}

export function deleteNode(state: State, id: string): void {
	state.nodes = state.nodes.filter((n) => n.id !== id);
	// d3-sankey throws on a dangling reference during layout.
	state.links = state.links.filter((l) => l.source !== id && l.target !== id);
}

export function updateLink(state: State, id: string, patch: Partial<Omit<Link, "id">>): void {
	const link = state.links.find((l) => l.id === id);
	if (link) Object.assign(link, patch);
}

export function addLink(state: State): void {
	state.links.push({ id: nextLinkId(), source: null, target: null, value: 1 });
}

export function deleteLink(state: State, id: string): void {
	state.links = state.links.filter((l) => l.id !== id);
}

// Array order is row order everywhere downstream: editor rows, dropdown
// options, export, persistence.
function moveWithin<T>(items: T[], from: number, to: number): void {
	if (items.length < 2) return;
	const max = items.length - 1;
	const src = Math.max(0, Math.min(from, max));
	const dst = Math.max(0, Math.min(to, max));
	if (src === dst) return;
	const [moved] = items.splice(src, 1);
	items.splice(dst, 0, moved);
}

export function moveNode(state: State, from: number, to: number): void {
	moveWithin(state.nodes, from, to);
}

export function moveLink(state: State, from: number, to: number): void {
	moveWithin(state.links, from, to);
}

export interface Diagram {
	budgetColors?: Partial<BudgetColors>;
	nodes: Node[];
	links: Link[];
	settings: DiagramSettings;
}

/** Mutates in place rather than replacing `state`, so closures holding the State reference keep seeing live data. */
export function replaceDiagram(state: State, diagram: Diagram): void {
	state.nodes.length = 0;
	state.nodes.push(...diagram.nodes);
	state.links.length = 0;
	state.links.push(...diagram.links);
	state.budgetColors = diagram.budgetColors;
	Object.assign(state.settings, pickDiagramSettings(diagram.settings));
}
