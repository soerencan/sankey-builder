import { describe, expect, it } from "vitest";
import type { Diagram } from "../../model/graph";
import { defaultState, moveLink, moveNode } from "../../model/graph";
import { layoutDiagram } from "./layout";

function diagramOf(state: ReturnType<typeof defaultState>): Diagram {
	return { nodes: state.nodes, links: state.links, settings: state.settings };
}

describe("layoutDiagram", () => {
	it.each([
		["monthly", 1],
		["quarterly", 3],
		["biannually", 6],
		["annually", 12],
	] as const)(
		"draws a %s link at its full-precision monthly average only in Budget Mode",
		(frequency, months) => {
			const state = defaultState();
			state.links[0].value = 123.4567;
			state.links[0].frequency = frequency;
			for (const mode of ["budget", "flow"] as const) {
				state.settings.mode = mode;
				const links = layoutDiagram(state)?.links;
				if (!links) throw new Error("Expected the default diagram to draw");
				const expected = mode === "budget" ? 123.4567 / months : 123.4567;
				expect(links[0].width / links[1].width).toBeCloseTo(expected / state.links[1].value, 12);
				expect(state.links[0].value).toBe(123.4567);
			}
		},
	);

	it("preserves link editor order at shared endpoints, including links that skip columns", () => {
		const state = defaultState();
		state.nodes = ["a", "b", "c", "d"].map((id, colorIndex) => ({ id, name: id, colorIndex }));
		state.links = [
			{ id: "l1", source: "a", target: "c", value: 2 },
			{ id: "draft", source: null, target: "c", value: 1 },
			{ id: "l2", source: "b", target: "c", value: 3 },
			{ id: "l3", source: "a", target: "b", value: 4 },
			{ id: "l4", source: "d", target: "c", value: 1 },
		];

		const endpointOrder = (endpoint: "source" | "target", id: string) => {
			const links = layoutDiagram(diagramOf(state))?.links ?? [];
			// Horizontal paths are M x,y C x,y,x,y,x,y: inspect actual drawn endpoints.
			const y = (d: string) => {
				const coordinates = d.split(/[MC,]/).filter(Boolean).map(Number);
				return coordinates[endpoint === "source" ? 1 : 7];
			};
			return links
				.filter((link) => link[endpoint].id === id)
				.sort((a, b) => y(a.d) - y(b.d))
				.map((link) => `${link.source.id}->${link.target.id}`);
		};

		expect(endpointOrder("source", "a")).toEqual(["a->c", "a->b"]);
		expect(endpointOrder("target", "c")).toEqual(["a->c", "b->c", "d->c"]);
		moveLink(state, 0, 4);
		expect(endpointOrder("source", "a")).toEqual(["a->b", "a->c"]);
		expect(endpointOrder("target", "c")).toEqual(["b->c", "d->c", "a->c"]);
	});

	it.each(["left", "right", "center", "justify"] as const)(
		"preserves node editor order within each column with %s alignment",
		(alignment) => {
			const state = defaultState();
			state.settings.alignment = alignment;
			state.nodes = ["a", "b", "c", "d"].map((id, colorIndex) => ({ id, name: id, colorIndex }));
			state.links = [
				{ id: "l1", source: "a", target: "d", value: 1 },
				{ id: "l2", source: "b", target: "c", value: 1 },
			];

			const columnOrder = () => {
				const nodes = layoutDiagram(diagramOf(state))?.nodes ?? [];
				return nodes.sort((a, b) => a.x0 - b.x0 || a.y0 - b.y0).map((node) => node.id);
			};

			expect(columnOrder()).toEqual(["a", "b", "c", "d"]);
			moveNode(state, 1, 0);
			expect(columnOrder()).toEqual(["b", "a", "c", "d"]);
		},
	);

	it("returns null for zero nodes", () => {
		const state = defaultState();
		state.nodes = [];
		state.links = [];

		expect(layoutDiagram(diagramOf(state))).toBeNull();
	});

	it("returns null when every link is incomplete", () => {
		const state = defaultState();
		state.links = [
			{ id: "l1", source: "n1", target: null, value: 1 },
			{ id: "l2", source: null, target: null, value: 1 },
		];

		expect(layoutDiagram(diagramOf(state))).toBeNull();
	});

	it("returns null for zero links", () => {
		const state = defaultState();
		state.links = [];

		expect(layoutDiagram(diagramOf(state))).toBeNull();
	});

	it.each(["flow", "budget"] as const)("omits zero-value links from the %s layout", (mode) => {
		const state = defaultState();
		state.links[0].value = 0;
		const withoutFirst = { ...state, links: state.links.slice(1) };
		expect(layoutDiagram(state, mode)).toEqual(layoutDiagram(withoutFirst, mode));

		for (const link of state.links) link.value = 0;
		expect(layoutDiagram(state, mode)).toBeNull();
	});

	it("positions every node and every complete link for the default graph", () => {
		const state = defaultState();

		const layout = layoutDiagram(diagramOf(state));

		expect(layout?.nodes).toHaveLength(state.nodes.length);
		expect(layout?.links).toHaveLength(state.links.length);
	});

	it("plots only complete links when the graph mixes complete and incomplete ones", () => {
		const state = defaultState();
		state.links.push({ id: "l4", source: "n1", target: null, value: 1 });

		const layout = layoutDiagram(diagramOf(state));

		expect(layout?.nodes).toHaveLength(6);
		expect(layout?.links).toHaveLength(5);
	});

	it("gives every link a positive width in proportion to its value", () => {
		const state = defaultState();

		const layout = layoutDiagram(diagramOf(state));
		const links = layout?.links ?? [];

		for (const link of links) {
			expect(link.width).toBeGreaterThan(0);
		}
		// One scale factor maps value to width.
		expect(links[2].width / links[1].width).toBeCloseTo(
			state.links[2].value / state.links[1].value,
			5,
		);
	});

	it("keeps each link's source and target as the same node objects the nodes array exposes", () => {
		const state = defaultState();

		const layout = layoutDiagram(diagramOf(state));
		const nodes = layout?.nodes ?? [];
		const links = layout?.links ?? [];

		expect(links.length).toBeGreaterThan(0);
		for (const link of links) {
			expect(nodes).toContain(link.source);
			expect(nodes).toContain(link.target);
		}
	});

	it("gives every link a non-empty path starting with a moveto command", () => {
		const state = defaultState();

		const layout = layoutDiagram(diagramOf(state));

		for (const link of layout?.links ?? []) {
			expect(link.d.length).toBeGreaterThan(0);
			expect(link.d.startsWith("M")).toBe(true);
		}
	});

	it("grows vertically for a busy column without squeezing the flows", () => {
		const state = defaultState();
		const before = layoutDiagram(state);
		if (!before) throw new Error("Missing layout");
		for (let i = 0; i < 50; i++) {
			const id = `extra-${i}`;
			state.nodes.push({ id, name: id, colorIndex: 0 });
			state.links.push({ id, source: "n3", target: id, value: 0.01 });
		}
		const after = layoutDiagram(state);
		if (!after) throw new Error("Missing layout");
		expect(after.height).toBeGreaterThan(before.height);
		expect(after.width).toBe(before.width);
		expect(after.links[0].width).toBeCloseTo(before.links[0].width, 0);
		const targets = after.nodes.slice(3);
		for (const [i, node] of targets.entries()) {
			expect(node.y1).toBeGreaterThan(node.y0);
			if (i > 0) expect(node.y0 - targets[i - 1].y1).toBeGreaterThanOrEqual(23.99);
		}
	});

	it("reserves space for both labels when columns face each other", () => {
		const state = defaultState();
		const layout = layoutDiagram(state, "flow", () => 350);
		if (!layout) throw new Error("Missing layout");
		const [source, , middle, target] = layout.nodes;
		expect(middle.labelOnRight).toBe(true);
		expect(target.labelOnRight).toBe(false);
		expect(target.x0 - middle.x1).toBeGreaterThan(700);
		expect(middle.x0 - source.x1).toBeLessThan(700);
		expect(target.x1).toBeLessThan(layout.width);
	});

	it("selects the node-alignment function from the alignment setting", () => {
		// A -> B -> C -> E is the deepest chain (depth 0..3); A -> D -> F is a
		// shorter one (D at depth 1, F at depth 2). D has an outgoing link, so
		// "justify" places it by depth like "left" does (column 1). "right"
		// places it by height-from-sink instead (column 2), distinguishing it
		// from both. F has no outgoing links, so "justify" places it at the
		// last column (3) like "right" does, distinguishing it from "left"
		// (column 2).
		const state = defaultState();
		const diagram: Diagram = {
			nodes: [
				{ id: "a", name: "A", colorIndex: 0 },
				{ id: "b", name: "B", colorIndex: 1 },
				{ id: "c", name: "C", colorIndex: 2 },
				{ id: "e", name: "E", colorIndex: 3 },
				{ id: "d", name: "D", colorIndex: 4 },
				{ id: "f", name: "F", colorIndex: 5 },
			],
			links: [
				{ id: "l1", source: "a", target: "b", value: 1 },
				{ id: "l2", source: "b", target: "c", value: 1 },
				{ id: "l3", source: "c", target: "e", value: 1 },
				{ id: "l4", source: "a", target: "d", value: 1 },
				{ id: "l5", source: "d", target: "f", value: 1 },
			],
			settings: { ...state.settings, alignment: "left" },
		};

		const x0For = (alignment: Diagram["settings"]["alignment"], id: string) => {
			const layout = layoutDiagram({ ...diagram, settings: { ...diagram.settings, alignment } });
			return layout?.nodes.find((n) => n.id === id)?.x0;
		};

		const dLeft = x0For("left", "d");
		const dRight = x0For("right", "d");
		const dJustify = x0For("justify", "d");

		expect(dLeft).not.toBeUndefined();
		expect(dLeft).toBeLessThan(dRight ?? Number.NaN);
		expect(dLeft).toBeCloseTo(dJustify ?? Number.NaN);
		expect(dRight).not.toBeCloseTo(dJustify ?? Number.NaN);

		const fLeft = x0For("left", "f");
		const fJustify = x0For("justify", "f");

		expect(fLeft).not.toBeUndefined();
		expect(fLeft).toBeLessThan(fJustify ?? Number.NaN);
	});

	it("places every link's source column left of its target column", () => {
		const state = defaultState();

		const layout = layoutDiagram(diagramOf(state));

		for (const link of layout?.links ?? []) {
			expect(link.source.x1).toBeLessThan(link.target.x0);
		}
	});

	it("leaves the input deep-unchanged, since d3-sankey mutates its input in place", () => {
		const state = defaultState();
		const diagram = diagramOf(state);
		const before = structuredClone(diagram);

		layoutDiagram(diagram);

		expect(diagram).toStrictEqual(before);
	});
});
