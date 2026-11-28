// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPngBlob, createSvgBlob } from "./export";

const SVG_NS = "http://www.w3.org/2000/svg";

// Arbitrary: export dimensions come from the visible SVG viewBox.
const FIXTURE_WIDTH = 960;
const FIXTURE_HEIGHT = 480;

// The shape SankeySvg produces, without depending on d3-sankey layout.
function buildFixture(): SVGSVGElement {
	const svg = document.createElementNS(SVG_NS, "svg") as SVGSVGElement;
	svg.setAttribute("viewBox", `0 0 ${FIXTURE_WIDTH} ${FIXTURE_HEIGHT}`);
	svg.style.color = "rgb(18, 52, 86)";

	const path = document.createElementNS(SVG_NS, "path");
	path.setAttribute("d", "M0,0L10,10");
	svg.appendChild(path);

	const text = document.createElementNS(SVG_NS, "text");
	text.setAttribute("fill", "currentColor");
	text.textContent = "Node A";
	svg.appendChild(text);

	document.body.appendChild(svg);
	return svg;
}

beforeEach(() => {
	document.body.innerHTML = "";
});

describe("createSvgBlob", () => {
	it("includes the xml declaration, xmlns, and explicit pixel dimensions", async () => {
		const svg = buildFixture();

		const blob = createSvgBlob(svg);
		expect(blob.type).toBe("image/svg+xml");
		const xml = await blob.text();

		expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n')).toBe(true);
		expect(xml).toContain(`xmlns="${SVG_NS}"`);
		expect(xml).toContain(`width="${FIXTURE_WIDTH}"`);
		expect(xml).toContain(`height="${FIXTURE_HEIGHT}"`);
	});

	it("takes export dimensions from the live svg viewBox", async () => {
		const svg = buildFixture();
		svg.setAttribute("viewBox", "0 0 1440 480");

		const xml = await createSvgBlob(svg).text();

		expect(xml).toContain('width="1440"');
		expect(xml).toContain('height="480"');
	});

	it("keeps the background transparent", async () => {
		const svg = buildFixture();

		const xml = await createSvgBlob(svg).text();

		const parsed = new DOMParser().parseFromString(xml, "image/svg+xml");
		expect(parsed.querySelector("rect")).toBeNull();
		expect(parsed.documentElement.firstElementChild?.tagName).toBe("path");
	});

	it("replaces currentColor fills with the resolved label color", async () => {
		const svg = buildFixture();

		const xml = await createSvgBlob(svg).text();

		expect(xml).not.toContain("currentColor");
		expect(xml).toContain('fill="rgb(18, 52, 86)"');
	});

	it("declares xmlns exactly once", async () => {
		// XMLSerializer's namespace handling is engine-dependent; a duplicate
		// attribute would be malformed XML.
		const svg = buildFixture();

		const xml = await createSvgBlob(svg).text();

		const declaration = `xmlns="${SVG_NS}"`;
		expect(xml).toContain(declaration);
		expect(xml.indexOf(declaration)).toBe(xml.lastIndexOf(declaration));
	});

	it("keeps nested gradient defs and their url() references intact", async () => {
		const svg = buildFixture();
		const gradient = document.createElementNS(SVG_NS, "linearGradient");
		gradient.setAttribute("id", "link-grad-0");
		svg.appendChild(gradient);
		const link = document.createElementNS(SVG_NS, "path");
		link.setAttribute("stroke", "url(#link-grad-0)");
		svg.appendChild(link);

		const xml = await createSvgBlob(svg).text();

		const parsed = new DOMParser().parseFromString(xml, "image/svg+xml");
		expect(parsed.querySelector("linearGradient")?.getAttribute("id")).toBe("link-grad-0");
		expect(parsed.querySelector('[stroke="url(#link-grad-0)"]')).not.toBeNull();
	});

	it("does not mutate the live input svg", () => {
		const svg = buildFixture();

		createSvgBlob(svg);

		expect(svg.hasAttribute("width")).toBe(false);
		expect(svg.hasAttribute("height")).toBe(false);
		expect(svg.querySelector("rect")).toBeNull();
		expect(svg.querySelector("text")?.getAttribute("fill")).toBe("currentColor");
	});
});

/** A settable-src, settable-onload/onerror stand-in — happy-dom's own `<img>` never fires a real load event. */
class FakeImg {
	onload: (() => void) | null = null;
	onerror: (() => void) | null = null;
	src = "";
}

class FakeCanvas {
	width = 0;
	height = 0;
	getContext() {
		return { drawImage: () => {} };
	}
	toBlob(callback: (blob: Blob | null) => void) {
		callback(new Blob(["fake-png-bytes"], { type: "image/png" }));
	}
}

/** happy-dom has no image loading or canvas adapter, so the img/canvas callbacks are driven by hand. `imgs` collects every `new Image()` in call order. */
function stubRasterizeGlobals() {
	const imgs: FakeImg[] = [];
	const canvases: FakeCanvas[] = [];
	class TrackedFakeImg extends FakeImg {
		constructor() {
			super();
			imgs.push(this);
		}
	}
	vi.stubGlobal("Image", TrackedFakeImg);
	const createObjectURL = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:fake-svg");
	const revokeObjectURL = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
	const originalCreateElement = document.createElement.bind(document);
	vi.spyOn(document, "createElement").mockImplementation((tag: string, options?: unknown) => {
		if (tag === "canvas") {
			const canvas = new FakeCanvas();
			canvases.push(canvas);
			return canvas as unknown as HTMLCanvasElement;
		}
		return originalCreateElement(tag, options as ElementCreationOptions | undefined);
	});
	return { imgs, canvases, createObjectURL, revokeObjectURL };
}

describe("createPngBlob", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
	});

	it("converts the themed SVG at twice its viewBox size and revokes the object URL once", async () => {
		const { imgs, canvases, createObjectURL, revokeObjectURL } = stubRasterizeGlobals();
		const controller = new AbortController();
		const svg = buildFixture();
		svg.setAttribute("viewBox", "0 0 1440 480");

		const promise = createPngBlob(svg, controller.signal);
		// Conversion captures the visible diagram before the async image load.
		svg.querySelector("text")?.remove();
		imgs[0].onload?.();

		const blob = await promise;
		expect(blob.type).toBe("image/png");
		expect(canvases[0].width).toBe(2880);
		expect(canvases[0].height).toBe(960);
		expect(createObjectURL).toHaveBeenCalledTimes(1);
		const input = createObjectURL.mock.calls[0][0] as Blob;
		expect(input.type).toBe("image/svg+xml");
		const xml = await input.text();
		expect(xml).toContain('width="1440"');
		expect(xml).toContain('height="480"');
		expect(xml).toContain('fill="rgb(18, 52, 86)"');
		expect(xml).toContain("Node A");
		expect(xml).not.toContain("<rect");
		expect(revokeObjectURL).toHaveBeenCalledTimes(1);
		expect(revokeObjectURL).toHaveBeenCalledWith("blob:fake-svg");
	});

	it("removes its abort listener once settled normally, so it can't leak on the long-lived app signal", async () => {
		const { imgs } = stubRasterizeGlobals();
		const controller = new AbortController();
		const removeEventListener = vi.spyOn(controller.signal, "removeEventListener");

		const promise = createPngBlob(buildFixture(), controller.signal);
		imgs[0].onload?.();
		await promise;

		expect(removeEventListener).toHaveBeenCalledWith("abort", expect.any(Function));
	});

	it("rejects without creating or revoking anything when the signal is already aborted", async () => {
		const { imgs, createObjectURL, revokeObjectURL } = stubRasterizeGlobals();
		const controller = new AbortController();
		controller.abort();

		await expect(createPngBlob(buildFixture(), controller.signal)).rejects.toMatchObject({
			name: "AbortError",
		});
		expect(imgs).toHaveLength(0);
		expect(createObjectURL).not.toHaveBeenCalled();
		expect(revokeObjectURL).not.toHaveBeenCalled();
	});

	it("aborting while pending detaches the img handlers, stops the load, and settles abnormally", async () => {
		const { imgs, revokeObjectURL } = stubRasterizeGlobals();
		const controller = new AbortController();

		const promise = createPngBlob(buildFixture(), controller.signal);
		controller.abort();

		await expect(promise).rejects.toMatchObject({ name: "AbortError" });
		expect(imgs[0].onload).toBeNull();
		expect(imgs[0].onerror).toBeNull();
		expect(imgs[0].src).toBe("");
		expect(revokeObjectURL).toHaveBeenCalledTimes(1);
	});

	it("a load that arrives after abort is inert: no second revoke, no change to the settled result", async () => {
		const { imgs, revokeObjectURL } = stubRasterizeGlobals();
		const controller = new AbortController();

		const promise = createPngBlob(buildFixture(), controller.signal);
		const onload = imgs[0].onload;
		controller.abort();
		await expect(promise).rejects.toMatchObject({ name: "AbortError" });

		// A load event already queued when abort ran must still be harmless.
		onload?.call(imgs[0]);

		expect(revokeObjectURL).toHaveBeenCalledTimes(1);
	});

	it("failure (image load error) still revokes exactly once and removes the abort listener", async () => {
		const { imgs, revokeObjectURL } = stubRasterizeGlobals();
		const controller = new AbortController();
		const removeEventListener = vi.spyOn(controller.signal, "removeEventListener");

		const promise = createPngBlob(buildFixture(), controller.signal);
		imgs[0].onerror?.();

		await expect(promise).rejects.toThrow("Could not load the diagram svg for rasterization.");
		expect(revokeObjectURL).toHaveBeenCalledTimes(1);
		expect(removeEventListener).toHaveBeenCalledWith("abort", expect.any(Function));
	});

	it("clears the img's onerror before clearing src, so a browser that fires error-on-clear can't re-enter it", async () => {
		const { revokeObjectURL } = stubRasterizeGlobals();

		// Mimics a browser that fires `error` synchronously when a pending
		// load's `src` is cleared, pinning that onAbort detaches handlers first.
		class FakeImgFiresErrorOnSrcClear {
			onload: (() => void) | null = null;
			#onerror: (() => void) | null = null;
			errorHandlerCalls = 0;
			get onerror(): (() => void) | null {
				return this.#onerror;
			}
			set onerror(fn: (() => void) | null) {
				this.#onerror = fn;
			}
			#src = "";
			get src(): string {
				return this.#src;
			}
			set src(value: string) {
				this.#src = value;
				if (value === "" && this.#onerror) {
					this.errorHandlerCalls++;
					this.#onerror();
				}
			}
		}
		let img: FakeImgFiresErrorOnSrcClear | undefined;
		class TrackedFakeImgFiresErrorOnSrcClear extends FakeImgFiresErrorOnSrcClear {
			constructor() {
				super();
				img = this;
			}
		}
		vi.stubGlobal("Image", TrackedFakeImgFiresErrorOnSrcClear);
		const controller = new AbortController();

		const promise = createPngBlob(buildFixture(), controller.signal);
		controller.abort();

		await expect(promise).rejects.toMatchObject({ name: "AbortError" });
		expect(img?.errorHandlerCalls).toBe(0);
		expect(revokeObjectURL).toHaveBeenCalledTimes(1);
	});
});
