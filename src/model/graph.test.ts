import { describe, expect, it } from "vitest";
import {
	addLink,
	addNode,
	defaultState,
	deleteLink,
	deleteNode,
	isComplete,
	type Link,
	moveLink,
	moveNode,
	type Node,
	nextLinkId,
	nextNodeId,
	replaceDiagram,
	type State,
	updateLink,
	withoutLinkId,
} from "./graph";
import { DEFAULT_SETTINGS, pickDiagramSettings } from "./settings";
import { COLOR_FAMILIES } from "./swatches";

describe("defaultState", () => {
	it("returns the starting graph and settings", () => {
		const state = defaultState();
		expect(state.nodes).toHaveLength(6);
		expect(state.links).toHaveLength(5);
		expect(state.settings).toEqual({
			mode: "flow",
			palette: "balanced",
			linkColor: "target",
			budgetLinkColor: "solid",
			showAmounts: "off",
			currency: "none",
			alignment: "left",
			aspectRatio: "16:9",
			theme: "auto",
		});
	});

	it("gives every link a non-empty, distinct id", () => {
		const state = defaultState();
		const ids = state.links.map((l) => l.id);
		expect(ids.every((id) => typeof id === "string" && id.length > 0)).toBe(true);
		expect(new Set(ids).size).toBe(ids.length);
	});
});

describe("nextLinkId", () => {
	it("never returns the same id twice", () => {
		const first = nextLinkId();
		const second = nextLinkId();
		expect(first).not.toBe(second);
	});
});

describe("nextNodeId", () => {
	it.each<[string, Node[], string]>([
		["returns n1 for an empty node list", [], "n1"],
		[
			"survives hydration with gappy ids",
			[
				{ id: "n1", name: "A", colorIndex: 0 },
				{ id: "n7", name: "B", colorIndex: 1 },
			],
			"n8",
		],
		[
			"ignores ids that don't match the n<number> pattern",
			[{ id: "custom", name: "Custom", colorIndex: 0 }],
			"n1",
		],
	])("%s", (_label, nodes, expected) => {
		const state: State = { nodes, links: [], settings: defaultState().settings };
		expect(nextNodeId(state)).toBe(expected);
	});

	it("increments past the highest existing numeric suffix", () => {
		const state = defaultState();
		expect(nextNodeId(state)).toBe("n7");
	});

	it("assigns ids via addNode using the same suffix logic", () => {
		const state: State = { nodes: [], links: [], settings: defaultState().settings };
		addNode(state);
		addNode(state);
		expect(state.nodes.map((n) => n.id)).toEqual(["n1", "n2"]);
	});
});

describe("deleteNode", () => {
	it("prunes links referencing the deleted node as source or target", () => {
		const state = defaultState();
		// n3 (Budget) merges both income sources and splits into three categories.
		deleteNode(state, "n3");
		expect(state.nodes.map((n) => n.id)).toEqual(["n1", "n2", "n4", "n5", "n6"]);
		expect(state.links).toEqual([]);
	});

	it("keeps links that don't reference the deleted node", () => {
		const state = defaultState();
		deleteNode(state, "n4");
		expect(state.links.map(withoutLinkId)).toEqual([
			{ source: "n1", target: "n3", value: 1600 },
			{ source: "n2", target: "n3", value: 400 },
			{ source: "n3", target: "n5", value: 600 },
			{ source: "n3", target: "n6", value: 400 },
		]);
	});

	it("prunes only links referencing the deleted id, leaving null endpoints untouched", () => {
		const state: State = {
			nodes: [
				{ id: "n1", name: "A", colorIndex: 0 },
				{ id: "n2", name: "B", colorIndex: 1 },
			],
			links: [
				{ id: "l1", source: "n1", target: null, value: 1 },
				{ id: "l2", source: "n2", target: null, value: 2 },
				{ id: "l3", source: null, target: null, value: 3 },
			],
			settings: defaultState().settings,
		};
		deleteNode(state, "n1");
		expect(state.links).toEqual([
			{ id: "l2", source: "n2", target: null, value: 2 },
			{ id: "l3", source: null, target: null, value: 3 },
		]);
	});
});

describe("addLink", () => {
	it("creates an unassigned null/null/value-1 link with a fresh id", () => {
		const state: State = {
			nodes: [
				{ id: "n1", name: "A", colorIndex: 0 },
				{ id: "n2", name: "B", colorIndex: 1 },
			],
			links: [],
			settings: defaultState().settings,
		};
		addLink(state);
		expect(state.links).toHaveLength(1);
		const [link] = state.links;
		expect(link.source).toBeNull();
		expect(link.target).toBeNull();
		expect(link.value).toBe(1);
		expect(typeof link.id).toBe("string");
	});

	it("works at any node count, including zero nodes", () => {
		const state: State = { nodes: [], links: [], settings: defaultState().settings };
		addLink(state);
		expect(state.links).toHaveLength(1);
	});

	it("assigns each added link a distinct id", () => {
		const state: State = { nodes: [], links: [], settings: defaultState().settings };
		addLink(state);
		addLink(state);
		const [first, second] = state.links;
		expect(first.id).not.toBe(second.id);
	});
});

describe("updateLink", () => {
	function twoLinkState(): State {
		const state: State = { nodes: [], links: [], settings: defaultState().settings };
		addLink(state);
		addLink(state);
		return state;
	}

	it("updates only the link matching the given id", () => {
		const state = twoLinkState();
		const [first, second] = state.links;
		updateLink(state, second.id, { value: 42 });
		expect(first.value).toBe(1);
		expect(second.value).toBe(42);
	});

	it("is a no-op for an unknown id", () => {
		const state = twoLinkState();
		const before = state.links.map((l) => l.value);
		updateLink(state, "no-such-id", { value: 42 });
		expect(state.links.map((l) => l.value)).toEqual(before);
	});

	it("rejects a patch that carries id at the type level", () => {
		const state = twoLinkState();
		// @ts-expect-error — id is not a patchable field
		updateLink(state, state.links[0].id, { id: "new-id" });
	});
});

describe("deleteLink", () => {
	function twoLinkState(): State {
		const state: State = { nodes: [], links: [], settings: defaultState().settings };
		addLink(state);
		addLink(state);
		return state;
	}

	it("removes only the link matching the given id", () => {
		const state = twoLinkState();
		const [first, second] = state.links;
		deleteLink(state, first.id);
		expect(state.links).toEqual([second]);
	});

	it("is a no-op for an unknown id", () => {
		const state = twoLinkState();
		deleteLink(state, "no-such-id");
		expect(state.links).toHaveLength(2);
	});
});

describe("moveNode", () => {
	function fourNodes(): State {
		const nodes: Node[] = [
			{ id: "n1", name: "A", colorIndex: 0 },
			{ id: "n2", name: "B", colorIndex: 1 },
			{ id: "n3", name: "C", colorIndex: 2 },
			{ id: "n4", name: "D", colorIndex: 3 },
		];
		return { nodes, links: [], settings: defaultState().settings };
	}
	const ids = (state: State) => state.nodes.map((n) => n.id);

	it.each<[string, number, number, string[]]>([
		["moves a node forward", 0, 2, ["n2", "n3", "n1", "n4"]],
		["moves a node backward", 3, 1, ["n1", "n4", "n2", "n3"]],
		["clamps a too-high destination to the last index", 0, 99, ["n2", "n3", "n4", "n1"]],
		["clamps a negative destination to the first index", 3, -5, ["n4", "n1", "n2", "n3"]],
		["clamps a too-high source", 99, 0, ["n4", "n1", "n2", "n3"]],
		[
			"is a no-op when source and destination resolve to the same index",
			1,
			1,
			["n1", "n2", "n3", "n4"],
		],
	])("%s", (_label, from, to, expected) => {
		const state = fourNodes();
		moveNode(state, from, to);
		expect(ids(state)).toEqual(expected);
	});

	it("is a no-op for a single-item array", () => {
		const state: State = {
			nodes: [{ id: "n1", name: "A", colorIndex: 0 }],
			links: [],
			settings: defaultState().settings,
		};
		moveNode(state, 0, 1);
		expect(ids(state)).toEqual(["n1"]);
	});

	it("is a no-op for an empty array", () => {
		const state: State = { nodes: [], links: [], settings: defaultState().settings };
		expect(() => moveNode(state, 0, 1)).not.toThrow();
		expect(state.nodes).toEqual([]);
	});
});

describe("moveLink", () => {
	it("reorders links, forward and backward", () => {
		const state = defaultState();
		moveLink(state, 0, 2);
		expect(state.links.map((l) => l.value)).toEqual([400, 1000, 1600, 600, 400]);
		moveLink(state, 2, 0);
		expect(state.links.map((l) => l.value)).toEqual([1600, 400, 1000, 600, 400]);
	});

	it("clamps out-of-range indices and no-ops on same index", () => {
		const state = defaultState();
		moveLink(state, 0, 99);
		expect(state.links.map((l) => l.value)).toEqual([400, 1000, 600, 400, 1600]);
		moveLink(state, 1, 1);
		expect(state.links.map((l) => l.value)).toEqual([400, 1000, 600, 400, 1600]);
	});
});

describe("replaceDiagram", () => {
	function diagram() {
		return {
			nodes: [{ id: "n1", name: "Replaced", colorIndex: 0 }],
			links: [{ id: "l1", source: "n1", target: null, value: 5 }],
			settings: {
				...pickDiagramSettings(DEFAULT_SETTINGS),
				palette: "muted" as const,
				linkColor: "neutral" as const,
				alignment: "center" as const,
				aspectRatio: "16:9" as const,
			},
		};
	}

	it("preserves the top-level State object and array references", () => {
		const state = defaultState();
		const stateRef = state;
		const nodesRef = state.nodes;
		const linksRef = state.links;
		replaceDiagram(state, diagram());
		expect(state).toBe(stateRef);
		expect(state.nodes).toBe(nodesRef);
		expect(state.links).toBe(linksRef);
	});

	it("replaces nodes and links", () => {
		const state = defaultState();
		replaceDiagram(state, diagram());
		expect(state.nodes).toEqual([{ id: "n1", name: "Replaced", colorIndex: 0 }]);
		expect(state.links).toEqual([{ id: "l1", source: "n1", target: null, value: 5 }]);
	});

	it("replaces the four diagram settings", () => {
		const state = defaultState();
		replaceDiagram(state, diagram());
		expect(state.settings.palette).toBe("muted");
		expect(state.settings.linkColor).toBe("neutral");
		expect(state.settings.alignment).toBe("center");
		expect(state.settings.aspectRatio).toBe("16:9");
	});

	it("leaves theme untouched", () => {
		const state = defaultState();
		state.settings.theme = "dark";
		replaceDiagram(state, diagram());
		expect(state.settings.theme).toBe("dark");
	});
});

describe("isComplete", () => {
	it.each<[string, Link, boolean]>([
		[
			"is true only when both endpoints are assigned",
			{ id: "l1", source: "n1", target: "n2", value: 1 },
			true,
		],
		["is false when the source is null", { id: "l1", source: null, target: "n2", value: 1 }, false],
		["is false when the target is null", { id: "l1", source: "n1", target: null, value: 1 }, false],
		[
			"is false when both endpoints are null",
			{ id: "l1", source: null, target: null, value: 1 },
			false,
		],
	])("%s", (_label, link, expected) => {
		expect(isComplete(link)).toBe(expected);
	});
});

describe("withoutLinkId", () => {
	it("drops the id, keeping source/target/value", () => {
		const link: Link = { id: "l1", source: "n1", target: "n2", value: 5 };
		expect(withoutLinkId(link)).toEqual({ source: "n1", target: "n2", value: 5 });
	});

	it("does not mutate the original link", () => {
		const link: Link = { id: "l1", source: "n1", target: "n2", value: 5 };
		withoutLinkId(link);
		expect(link.id).toBe("l1");
	});
});

describe("node color allocation", () => {
	it("visits all twelve families before moving to the next shade", () => {
		const state: State = { nodes: [], links: [], settings: { ...DEFAULT_SETTINGS } };
		const { Blue, Orange, Teal, Violet, Red, Olive, Rose, Gold, Cyan, Green, Coral, Gray } =
			COLOR_FAMILIES;
		const families = [Blue, Orange, Teal, Violet, Red, Olive, Rose, Gold, Cyan, Green, Coral, Gray];
		const expected = [...families.map((shades) => shades[1]), Blue[0]];
		for (let index = 0; index < expected.length; index++) addNode(state);
		expect(state.nodes.map((node) => node.swatch)).toEqual(expected);
	});

	it("keeps surviving colors after edits and exhausts all 48 swatches before repeating", () => {
		const state = defaultState();
		deleteNode(state, "n2");
		moveNode(state, 0, 2);
		const before = structuredClone(state.nodes);
		while (state.nodes.length < 48) addNode(state);
		expect(state.nodes.slice(0, before.length)).toEqual(before);
		expect(new Set(state.nodes.map((node) => node.swatch))).toEqual(
			new Set(Object.values(COLOR_FAMILIES).flat()),
		);
		addNode(state);
		addNode(state);
		expect(state.nodes[48].swatch).toBe("#528bed");
		expect(state.nodes[49].swatch).toBe("#f39b50");
		state.nodes[48].swatch = state.nodes[49].swatch;
		addNode(state);
		expect(state.nodes[50].swatch).toBe("#528bed");
	});
});
